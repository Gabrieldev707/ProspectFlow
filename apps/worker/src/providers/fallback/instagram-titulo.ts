/**
 * Confere se o perfil de Instagram é MESMO da empresa, lendo o título da
 * página num navegador de verdade.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POR QUE PRECISA DE NAVEGADOR
 *
 * `curl https://instagram.com/{perfil}` devolve `<title>Instagram</title>` e
 * mais nada: a Meta serve o login wall para requisição não autenticada. Um
 * navegador de verdade recebe o título real —
 *
 *     "DENTISTA | Campina Grande (@eydentalpb) • Fotos e vídeos do Instagram"
 *
 * — que já traz o nome comercial e frequentemente a cidade. É exatamente o
 * necessário para confirmar, e não exige login nem raspar conteúdo.
 *
 * NÃO É SCRAPING DE CONTEÚDO. Lemos só o `<title>`, que é o mesmo dado que a
 * Meta publica para prévia em link. Nenhuma foto, post ou seguidor é coletado.
 *
 * PERFIL INEXISTENTE dá título genérico ou 404 — e é isso que impede gravar
 * um handle que alguém deduziu e nunca existiu.
 * ─────────────────────────────────────────────────────────────────────────
 */

import type * as PlaywrightCore from "playwright-core";

export interface TituloPerfil {
  /** Título bruto da página, como o navegador recebeu. */
  titulo: string;
  /** Nome comercial extraído do título, antes do "(@handle)". */
  nomeExibido: string | null;
  existe: boolean;
}

/** "Fulano | Cidade (@handle) • Fotos e vídeos do Instagram" -> "Fulano | Cidade" */
export function extrairNomeExibido(titulo: string): string | null {
  const match = /^(.*?)\s*\(@[A-Za-z0-9._]+\)/.exec(titulo.trim());
  const nome = match?.[1]?.trim();
  return nome && nome.length > 0 ? nome : null;
}

/**
 * Título sem "(@handle)" significa que o navegador não chegou ao perfil —
 * login wall puro, erro de rede ou perfil inexistente. Tratar isso como
 * "verificado" seria repetir o erro do HTTP 200: resposta não é conteúdo.
 */
export function pareceperfilReal(titulo: string): boolean {
  return /\(@[A-Za-z0-9._]+\)/.test(titulo);
}

export interface VerificadorOptions {
  timeoutMs?: number;
}

export class VerificadorInstagram {
  private browser: PlaywrightCore.Browser | null = null;
  private readonly timeoutMs: number;

  constructor(options: VerificadorOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  async iniciar(): Promise<void> {
    const playwright = await import("playwright-core");
    // Navegador já instalado na máquina primeiro — zero download.
    const canais = ["chrome", "msedge", undefined] as const;
    let ultimoErro: unknown = null;
    for (const channel of canais) {
      try {
        this.browser = await playwright.chromium.launch({
          headless: true,
          ...(channel ? { channel } : {})
        });
        return;
      } catch (erro) {
        ultimoErro = erro;
      }
    }
    throw new Error(
      `Nenhum navegador disponível para verificar perfis: ${String(ultimoErro)}`
    );
  }

  async verificar(profileUrl: string): Promise<TituloPerfil | null> {
    if (!this.browser) throw new Error("Chame iniciar() antes de verificar.");

    const context = await this.browser.newContext({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
    });
    const page = await context.newPage();

    try {
      await page.goto(profileUrl, { waitUntil: "domcontentloaded", timeout: this.timeoutMs });
      const titulo = (await page.title()).trim();
      return {
        titulo,
        nomeExibido: extrairNomeExibido(titulo),
        existe: pareceperfilReal(titulo)
      };
    } catch {
      return null;
    } finally {
      await context.close();
    }
  }

  async encerrar(): Promise<void> {
    await this.browser?.close();
    this.browser = null;
  }
}
