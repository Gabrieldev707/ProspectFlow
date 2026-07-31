import { createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import yauzl from "yauzl";

/**
 * Download e descompactação dos Dados Abertos do CNPJ (Receita Federal).
 *
 * ATENÇÃO AO HISTÓRICO: a RFB mudou o layout de publicação no fim de
 * janeiro/2026. O antigo `dadosabertos.rfb.gov.br/CNPJ/{AAAA-MM}/` está MORTO
 * (connect timeout). Hoje os arquivos ficam num compartilhamento Nextcloud
 * exposto por WebDAV:
 *
 *   https://arquivos.receitafederal.gov.br/public.php/dav/files/{token}/{AAAA-MM}/{arquivo}.zip
 *
 * Duas consequências de projeto:
 *
 *   1. Os nomes dos arquivos NÃO são chutados — são descobertos por PROPFIND.
 *      Hardcodar "Estabelecimentos0.zip" quebraria de novo na próxima mudança.
 *   2. O `shareToken` é configurável: se a RFB rotacionar o link, é um
 *      parâmetro, não um deploy.
 *
 * Tudo por stream: os arquivos somam vários GB e não cabem em memória.
 * O download é retomável — arquivo já baixado é pulado.
 */

const WEBDAV_BASE = "https://arquivos.receitafederal.gov.br/public.php/dav/files";

/** Token público do compartilhamento da RFB. Pode mudar; por isso é parâmetro. */
export const DEFAULT_SHARE_TOKEN = "YggdBLfdninEJX9";

/**
 * Conjuntos que usamos. Sócios, Simples, Países etc. são ignorados.
 *
 * `Cnaes` é pequeno (~1.300 linhas) mas essencial: é a tabela OFICIAL de
 * código → descrição. Sem ela, escolher CNAE vira adivinhação — e código errado
 * não dá erro, dá ZERO resultado (falha silenciosa, a pior de todas).
 */
const WANTED_FILE_PATTERN = /^(Estabelecimentos|Empresas|Municipios|Cnaes)/i;

export interface DownloadOptions {
  dataDir: string;
  competencia?: string;
  shareToken?: string;
  /** WebDAV do gov costuma ser lento; 30s é mais realista que os 10s padrão. */
  timeoutMs?: number;
  onLog?: (message: string) => void;
}

function baseUrl(shareToken: string): string {
  return `${WEBDAV_BASE}/${shareToken}`;
}

async function webdavList(
  url: string,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: "PROPFIND",
      headers: { Depth: "1" },
      signal: controller.signal
    });
    if (!response.ok && response.status !== 207) {
      throw new Error(`PROPFIND falhou (HTTP ${response.status}) em ${url}`);
    }
    const xml = await response.text();
    // O multistatus devolve um <d:href> por entrada. O primeiro é o próprio
    // diretório; os demais são os filhos.
    return [...xml.matchAll(/<[a-z]*:?href>([^<]+)<\/[a-z]*:?href>/gi)]
      .map((match) => decodeURIComponent(match[1]!.trim()))
      .map((href) => href.replace(/\/$/, "").split("/").pop() ?? "")
      .filter((name) => name.length > 0);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Descobre a competência mais recente publicada, em vez de fixar uma data que
 * envelheceria em 30 dias.
 */
export async function resolveLatestCompetencia(
  shareToken: string = DEFAULT_SHARE_TOKEN,
  timeoutMs = 30_000,
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const entries = await webdavList(`${baseUrl(shareToken)}/`, timeoutMs, fetchImpl);
  const competencias = entries
    .filter((entry) => /^\d{4}-\d{2}$/.test(entry))
    .sort();

  const latest = competencias.at(-1);
  if (!latest) {
    throw new Error(
      "Nenhuma competência (AAAA-MM) encontrada. O share token pode ter mudado — " +
        "confira https://www.gov.br/receitafederal/dados e passe --share-token=<novo>."
    );
  }
  return latest;
}

/** Lista os ZIPs de uma competência. Os nomes vêm do servidor, não de chute. */
export async function listCompetenciaFiles(
  competencia: string,
  shareToken: string = DEFAULT_SHARE_TOKEN,
  timeoutMs = 30_000,
  fetchImpl: typeof fetch = fetch
): Promise<string[]> {
  const entries = await webdavList(
    `${baseUrl(shareToken)}/${competencia}/`,
    timeoutMs,
    fetchImpl
  );
  return entries
    .filter((entry) => entry.toLowerCase().endsWith(".zip"))
    .filter((entry) => WANTED_FILE_PATTERN.test(entry))
    .sort();
}

export interface DryRunResult {
  competencia: string;
  files: string[];
  reachable: boolean;
  error: string | null;
}

/**
 * Confere competência e arquivos SEM baixar nada. Vale muito a pena rodar
 * antes de comprometer vários GB: se a RFB mudar o layout de novo (já mudou em
 * jan/2026), o erro aparece aqui em segundos.
 */
export async function dryRunReceitaDownload(
  options: Pick<DownloadOptions, "competencia" | "shareToken" | "timeoutMs" | "onLog"> = {},
  fetchImpl: typeof fetch = fetch
): Promise<DryRunResult> {
  const shareToken = options.shareToken ?? DEFAULT_SHARE_TOKEN;
  const timeoutMs = options.timeoutMs ?? 30_000;

  try {
    const competencia =
      options.competencia ?? (await resolveLatestCompetencia(shareToken, timeoutMs, fetchImpl));
    options.onLog?.(`Competência mais recente: ${competencia}`);

    const files = await listCompetenciaFiles(competencia, shareToken, timeoutMs, fetchImpl);
    options.onLog?.(`Arquivos encontrados: ${files.length}`);
    for (const file of files) options.onLog?.(`  · ${file}`);

    return { competencia, files, reachable: files.length > 0, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { competencia: options.competencia ?? "?", files: [], reachable: false, error: message };
  }
}

/**
 * Manifesto de arquivos já baixados E extraídos.
 *
 * Sem isto o retomar seria uma armadilha: apagamos o ZIP depois de extrair
 * (são muitos GB), então uma checagem que olhasse só o ZIP concluiria "não
 * baixei" e refaria 5 GB de download. O manifesto lembra o que já foi feito.
 */
const MANIFEST = ".receita-manifest.json";

async function readManifest(dataDir: string): Promise<Set<string>> {
  try {
    const raw = await readFile(path.join(dataDir, MANIFEST), "utf8");
    const parsed = JSON.parse(raw) as { extracted?: string[] };
    return new Set(parsed.extracted ?? []);
  } catch {
    return new Set();
  }
}

async function writeManifest(dataDir: string, extracted: Set<string>): Promise<void> {
  await writeFile(
    path.join(dataDir, MANIFEST),
    JSON.stringify({ extracted: [...extracted] }, null, 2),
    "utf8"
  );
}

async function alreadyDownloaded(filePath: string): Promise<boolean> {
  try {
    const info = await stat(filePath);
    return info.size > 0;
  } catch {
    return false;
  }
}

/**
 * Baixa SÓ a tabela de CNAE (código → descrição). São poucos KB — não faz
 * sentido esperar 5 GB para poder pesquisar um código.
 */
export async function downloadCnaeTable(
  dataDir: string,
  options: { shareToken?: string; timeoutMs?: number; onLog?: (message: string) => void } = {},
  fetchImpl: typeof fetch = fetch
): Promise<string[]> {
  const shareToken = options.shareToken ?? DEFAULT_SHARE_TOKEN;
  const timeoutMs = options.timeoutMs ?? 30_000;

  await mkdir(dataDir, { recursive: true });

  const competencia = await resolveLatestCompetencia(shareToken, timeoutMs, fetchImpl);
  const files = (await webdavList(
    `${baseUrl(shareToken)}/${competencia}/`,
    timeoutMs,
    fetchImpl
  )).filter((name) => /^Cnaes.*\.zip$/i.test(name));

  if (files.length === 0) {
    throw new Error(`Cnaes.zip não encontrado na competência ${competencia}`);
  }

  const extracted: string[] = [];
  for (const file of files) {
    const zipPath = path.join(dataDir, file);
    options.onLog?.(`Baixando ${file}...`);
    await downloadFile(
      `${baseUrl(shareToken)}/${competencia}/${file}`,
      zipPath,
      options.onLog,
      fetchImpl
    );
    extracted.push(...(await extractZip(zipPath, dataDir)));
    await unlink(zipPath).catch(() => undefined);
  }

  return extracted;
}

/** Sem receber um byte por este tempo, consideramos a conexão morta. */
const STALL_TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 5;

function humanSize(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

async function fileSize(filePath: string): Promise<number> {
  try {
    return (await stat(filePath)).size;
  } catch {
    return 0;
  }
}

/**
 * Baixa um arquivo grande com as quatro proteções que arquivos de GB exigem:
 *
 *   1. PROGRESSO   — sem isso, 20 minutos de silêncio parecem travamento.
 *   2. WATCHDOG    — o servidor da RFB para de enviar sem fechar a conexão. Um
 *                    stream sem timeout fica pendurado para sempre.
 *   3. RANGE       — retoma do ponto onde parou. Refazer 1,4 GB porque a rede
 *                    piscou é inaceitável.
 *   4. RETRY       — a queda é esperada, não excepcional.
 */
export async function downloadFile(
  url: string,
  destination: string,
  onLog: DownloadOptions["onLog"],
  fetchImpl: typeof fetch,
  stallTimeoutMs = STALL_TIMEOUT_MS
): Promise<void> {
  const name = path.basename(destination);

  if (await alreadyDownloaded(destination)) {
    onLog?.(`  · ${name} já baixado, pulando`);
    return;
  }

  const partial = `${destination}.part`;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const alreadyHave = await fileSize(partial);

    try {
      await downloadAttempt({
        url,
        partial,
        alreadyHave,
        name,
        attempt,
        onLog,
        fetchImpl,
        stallTimeoutMs
      });

      await rename(partial, destination);
      onLog?.(`\r  · ${name} concluído (${humanSize(await fileSize(destination))})          `);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const recovered = await fileSize(partial);

      if (attempt === MAX_ATTEMPTS) {
        throw new Error(`Falha ao baixar ${name} após ${MAX_ATTEMPTS} tentativas: ${message}`);
      }

      onLog?.(
        `\n  ! ${name}: ${message}. Retomando de ${humanSize(recovered)} ` +
          `(tentativa ${attempt + 1}/${MAX_ATTEMPTS})...`
      );
      // Backoff curto: a rede costuma voltar sozinha.
      await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
    }
  }
}

async function downloadAttempt(input: {
  url: string;
  partial: string;
  alreadyHave: number;
  name: string;
  attempt: number;
  onLog: DownloadOptions["onLog"];
  fetchImpl: typeof fetch;
  stallTimeoutMs: number;
}): Promise<void> {
  const { url, partial, alreadyHave, name, onLog, fetchImpl, stallTimeoutMs } = input;

  const controller = new AbortController();
  const response = await fetchImpl(url, {
    signal: controller.signal,
    // Retomada: pede só o que falta.
    headers: alreadyHave > 0 ? { Range: `bytes=${alreadyHave}-` } : {}
  });

  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status}`);
  }

  // 206 = o servidor aceitou retomar. 200 = ignorou o Range e vai mandar tudo
  // de novo; nesse caso precisamos sobrescrever, não anexar.
  const resuming = response.status === 206 && alreadyHave > 0;
  const remaining = Number(response.headers.get("content-length") ?? 0);
  const total = resuming ? alreadyHave + remaining : remaining;

  if (alreadyHave > 0 && !resuming) {
    onLog?.(`\n  ! ${name}: servidor não aceitou retomada — reiniciando do zero.`);
  }

  const sink = createWriteStream(partial, resuming ? { flags: "a" } : { flags: "w" });
  let received = resuming ? alreadyHave : 0;
  let lastBytesAt = Date.now();
  let lastPrintAt = 0;

  // Watchdog: o servidor da RFB às vezes para de enviar sem fechar a conexão.
  // Sem isto o processo fica pendurado indefinidamente — foi exatamente o que
  // aconteceu (arquivo parado em 1,37 GB, mtime congelado).
  const watchdog = setInterval(() => {
    if (Date.now() - lastBytesAt > stallTimeoutMs) {
      controller.abort(new Error(`sem dados por ${Math.round(stallTimeoutMs / 1000)}s`));
    }
  }, 5_000);

  const monitor = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.length;
      lastBytesAt = Date.now();

      const now = Date.now();
      if (now - lastPrintAt > 1_000) {
        lastPrintAt = now;
        const pctText = total > 0 ? ` (${Math.floor((received / total) * 100)}%)` : "";
        const totalText = total > 0 ? ` / ${humanSize(total)}` : "";
        onLog?.(`\r  · ${name}: ${humanSize(received)}${totalText}${pctText}      `);
      }
      callback(null, chunk);
    }
  });

  try {
    // O signal vai para o PIPELINE, não só para o fetch. Abortar apenas o
    // controller do fetch depende de o corpo da resposta escutar o signal —
    // se ele não escutar, o stream continua pendurado e o watchdog não serve
    // para nada. O pipeline destrói os streams de forma determinística.
    await pipeline(Readable.fromWeb(response.body as never), monitor, sink, {
      signal: controller.signal
    });
  } finally {
    clearInterval(watchdog);
  }
}

/** Extrai um ZIP entrada por entrada, por stream. */
export function extractZip(zipPath: string, targetDir: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const extracted: string[] = [];

    yauzl.open(zipPath, { lazyEntries: true }, (openError, zipfile) => {
      if (openError || !zipfile) return reject(openError ?? new Error("ZIP inválido"));

      zipfile.on("error", reject);
      zipfile.on("end", () => resolve(extracted));

      zipfile.readEntry();
      zipfile.on("entry", (entry: yauzl.Entry) => {
        if (/\/$/.test(entry.fileName)) {
          zipfile.readEntry();
          return;
        }

        zipfile.openReadStream(entry, (streamError, readStream) => {
          if (streamError || !readStream) {
            return reject(streamError ?? new Error("Stream inválido"));
          }

          const destination = path.join(targetDir, path.basename(entry.fileName));
          const writeStream = createWriteStream(destination);

          readStream.on("error", reject);
          writeStream.on("error", reject);
          writeStream.on("close", () => {
            extracted.push(destination);
            zipfile.readEntry();
          });
          readStream.pipe(writeStream);
        });
      });
    });
  });
}

export async function downloadReceitaData(
  options: DownloadOptions,
  fetchImpl: typeof fetch = fetch
): Promise<{ competencia: string; extracted: string[] }> {
  const { dataDir, onLog } = options;
  const shareToken = options.shareToken ?? DEFAULT_SHARE_TOKEN;
  const timeoutMs = options.timeoutMs ?? 30_000;

  await mkdir(dataDir, { recursive: true });

  const competencia =
    options.competencia ?? (await resolveLatestCompetencia(shareToken, timeoutMs, fetchImpl));
  const files = await listCompetenciaFiles(competencia, shareToken, timeoutMs, fetchImpl);

  if (files.length === 0) {
    throw new Error(`Nenhum arquivo utilizável na competência ${competencia}`);
  }

  // O manifesto é o que torna o retomar confiável: como apagamos o ZIP após
  // extrair, olhar só o ZIP faria o script concluir "não baixei" e refazer
  // 5 GB de download.
  const done = await readManifest(dataDir);
  const pending = files.filter((file) => !done.has(file));

  onLog?.(`Competência: ${competencia}`);
  onLog?.(`Destino: ${dataDir}`);
  if (done.size > 0) {
    onLog?.(`Já processados anteriormente: ${done.size} arquivo(s) — pulando.`);
  }

  if (pending.length === 0) {
    onLog?.("\nTodos os arquivos já foram baixados e extraídos.");
    return { competencia, extracted: [] };
  }

  onLog?.(`\nBaixando ${pending.length} arquivo(s) (pode demorar)...`);

  for (const file of pending) {
    await downloadFile(
      `${baseUrl(shareToken)}/${competencia}/${file}`,
      path.join(dataDir, file),
      onLog,
      fetchImpl
    );
  }

  onLog?.("\nDescompactando...");
  const extracted: string[] = [];
  for (const file of pending) {
    const zipPath = path.join(dataDir, file);
    const produced = await extractZip(zipPath, dataDir);
    extracted.push(...produced);
    onLog?.(`  · ${file} → ${produced.length} arquivo(s)`);

    // Só marca como concluído DEPOIS de extrair com sucesso. Uma queda entre o
    // download e a extração deixa o ZIP no disco e o arquivo fora do manifesto
    // — a próxima execução retoma corretamente.
    done.add(file);
    await writeManifest(dataDir, done);

    // O ZIP já cumpriu seu papel; libera o disco (são muitos GB).
    await unlink(zipPath).catch(() => undefined);
  }

  return { competencia, extracted };
}

/** CSVs já extraídos (permite retomar sem rebaixar tudo). */
export async function listExtractedFiles(dataDir: string): Promise<string[]> {
  try {
    const entries = await readdir(dataDir);
    return entries.filter((entry) => !entry.endsWith(".zip") && !entry.endsWith(".part"));
  } catch {
    return [];
  }
}
