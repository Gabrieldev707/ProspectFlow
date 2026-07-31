import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SHARE_TOKEN,
  downloadFile,
  dryRunReceitaDownload,
  listCompetenciaFiles,
  resolveLatestCompetencia
} from "./receita-downloader.js";

/** Resposta real de um multistatus WebDAV (Nextcloud), simplificada. */
function multistatus(hrefs: string[]): Response {
  const body = `<?xml version="1.0"?>
<d:multistatus xmlns:d="DAV:">
${hrefs.map((href) => `  <d:response><d:href>${href}</d:href></d:response>`).join("\n")}
</d:multistatus>`;
  return new Response(body, { status: 207, headers: { "Content-Type": "application/xml" } });
}

const BASE = `/public.php/dav/files/${DEFAULT_SHARE_TOKEN}`;

describe("resolveLatestCompetencia", () => {
  it("descobre a competência mais recente em vez de fixar data no código", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      multistatus([`${BASE}/`, `${BASE}/2026-04/`, `${BASE}/2026-06/`, `${BASE}/2026-05/`])
    );

    await expect(resolveLatestCompetencia(DEFAULT_SHARE_TOKEN, 5_000, fetchFn)).resolves.toBe(
      "2026-06"
    );
    expect(fetchFn.mock.calls[0]?.[1]).toMatchObject({ method: "PROPFIND" });
  });

  it("erro claro quando o share token mudou (a RFB já rotacionou antes)", async () => {
    const fetchFn = vi.fn().mockResolvedValue(multistatus([`${BASE}/`]));

    await expect(
      resolveLatestCompetencia(DEFAULT_SHARE_TOKEN, 5_000, fetchFn)
    ).rejects.toThrow(/share token/i);
  });
});

describe("listCompetenciaFiles", () => {
  it("descobre os nomes no servidor (não hardcoda 'Estabelecimentos0.zip')", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      multistatus([
        `${BASE}/2026-06/`,
        `${BASE}/2026-06/Estabelecimentos0.zip`,
        `${BASE}/2026-06/Estabelecimentos1.zip`,
        `${BASE}/2026-06/Empresas0.zip`,
        `${BASE}/2026-06/Municipios.zip`
      ])
    );

    const files = await listCompetenciaFiles("2026-06", DEFAULT_SHARE_TOKEN, 5_000, fetchFn);

    expect(files).toEqual([
      "Empresas0.zip",
      "Estabelecimentos0.zip",
      "Estabelecimentos1.zip",
      "Municipios.zip"
    ]);
  });

  it("ignora conjuntos que não usamos (Socios, Simples, Cnaes...)", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      multistatus([
        `${BASE}/2026-06/`,
        `${BASE}/2026-06/Estabelecimentos0.zip`,
        `${BASE}/2026-06/Socios0.zip`,
        `${BASE}/2026-06/Simples.zip`,
        `${BASE}/2026-06/Paises.zip`
      ])
    );

    const files = await listCompetenciaFiles("2026-06", DEFAULT_SHARE_TOKEN, 5_000, fetchFn);
    expect(files).toEqual(["Estabelecimentos0.zip"]);
  });
});

describe("download de arquivo grande — as proteções que faltavam", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "receita-test-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("RETOMA por Range em vez de refazer o download do zero", async () => {
    // O caso real: 1,37 GB baixados, conexão morreu. Recomeçar do zero porque
    // a rede piscou é inaceitável.
    const destination = path.join(dir, "Grande.zip");
    await writeFile(`${destination}.part`, Buffer.alloc(1000, 1));

    const fetchFn = vi.fn().mockResolvedValue(
      new Response(Buffer.alloc(500, 2), {
        status: 206,
        headers: { "content-length": "500" }
      })
    );

    await downloadFile(`${BASE}/Grande.zip`, destination, undefined, fetchFn);

    const init = fetchFn.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toMatchObject({ Range: "bytes=1000-" });

    // Anexou ao que já existia: 1000 + 500.
    expect((await stat(destination)).size).toBe(1500);
  });

  it("se o servidor ignorar o Range (200), reinicia do zero em vez de corromper", async () => {
    const destination = path.join(dir, "Grande.zip");
    await writeFile(`${destination}.part`, Buffer.alloc(1000, 1));

    // 200 = mandou o arquivo inteiro. Anexar aqui geraria um ZIP corrompido.
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(Buffer.alloc(700, 3), {
        status: 200,
        headers: { "content-length": "700" }
      })
    );

    await downloadFile(`${BASE}/Grande.zip`, destination, undefined, fetchFn);

    expect((await stat(destination)).size).toBe(700);
  });

  it("WATCHDOG: aborta quando o servidor para de enviar sem fechar a conexão", async () => {
    // Foi exatamente isto que travou: o arquivo parou em 1,37 GB, o mtime
    // congelou, e o processo ficou pendurado indefinidamente porque o stream
    // não tinha timeout.
    const destination = path.join(dir, "Travado.zip");

    const neverEnds = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(10));
        // E nunca mais nada: nem dado, nem close, nem erro.
      }
    });

    const fetchFn = vi.fn().mockResolvedValue(
      new Response(neverEnds, { status: 200, headers: { "content-length": "999999" } })
    );

    // stallTimeout curto para o teste não demorar.
    await expect(
      downloadFile(`${BASE}/Travado.zip`, destination, undefined, fetchFn, 150)
    ).rejects.toThrow(/tentativas/i);

    // Tentou de novo em vez de desistir na primeira.
    expect(fetchFn.mock.calls.length).toBeGreaterThan(1);
  }, 30_000);

  it("pula arquivo já baixado", async () => {
    const destination = path.join(dir, "Pronto.zip");
    await writeFile(destination, Buffer.alloc(100, 9));

    const fetchFn = vi.fn();
    await downloadFile(`${BASE}/Pronto.zip`, destination, undefined, fetchFn);

    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("dryRunReceitaDownload", () => {
  it("confere tudo sem baixar um byte", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(multistatus([`${BASE}/`, `${BASE}/2026-06/`]))
      .mockResolvedValueOnce(
        multistatus([`${BASE}/2026-06/`, `${BASE}/2026-06/Estabelecimentos0.zip`])
      );

    const result = await dryRunReceitaDownload({}, fetchFn);

    expect(result.reachable).toBe(true);
    expect(result.competencia).toBe("2026-06");
    expect(result.files).toContain("Estabelecimentos0.zip");
    expect(result.error).toBeNull();
    // Nenhum GET: dry-run não gasta banda.
    expect(fetchFn.mock.calls.every((call) => call[1]?.method === "PROPFIND")).toBe(true);
  });

  it("falha de rede vira MENSAGEM, não stack trace", async () => {
    // Foi exatamente isso que quebrou na primeira tentativa do usuário: a
    // exceção escapava e o CLI cuspia UnhandledPromiseRejection.
    const fetchFn = vi.fn().mockRejectedValue(new Error("Connect Timeout Error"));

    const result = await dryRunReceitaDownload({}, fetchFn);

    expect(result.reachable).toBe(false);
    expect(result.error).toMatch(/Connect Timeout/);
  });
});
