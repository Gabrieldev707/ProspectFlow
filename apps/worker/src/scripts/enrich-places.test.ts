import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * O script de enriquecimento é o que gasta dinheiro nesta base, e o `--dry-run`
 * é o modo que o operador usa justamente para NÃO gastar.
 *
 * Ele chamava o Serper normalmente — só pulava a escrita no banco. Uma
 * conferência de 2.500 empresas custava os 2.500 créditos antes da rodada de
 * verdade começar, e como a reserva de orçamento ficava fora do caminho de dry
 * run, esse gasto não aparecia nem no contador do dia.
 *
 * Testar isto de verdade exigiria subir banco e um Serper falso. O que importa
 * aqui é mais simples e mais durável: garantir que o dry run SAI da função
 * antes da linha que consulta. É uma checagem estrutural, e ela é honesta
 * sobre o que é — o comentário existe para que ninguém a confunda com um teste
 * de comportamento.
 */
const ARQUIVO = path.resolve(__dirname, "enrich-places.ts");

describe("enrich-places: --dry-run não pode gastar", () => {
  it("sai antes da consulta paga", async () => {
    const fonte = await readFile(ARQUIVO, "utf8");

    const saidaDryRun = fonte.indexOf("if (args.dryRun) {");
    const consulta = fonte.indexOf("await enricher.enrich(");

    expect(saidaDryRun).toBeGreaterThan(-1);
    expect(consulta).toBeGreaterThan(-1);
    expect(saidaDryRun).toBeLessThan(consulta);

    // E o bloco precisa mesmo terminar a execução, não só imprimir.
    const bloco = fonte.slice(saidaDryRun, consulta);
    expect(bloco).toContain("return;");
  });

  it("toda consulta paga passa pela reserva de orçamento", async () => {
    const fonte = await readFile(ARQUIVO, "utf8");
    const reserva = fonte.indexOf("budget.reserveGlobal(1)");
    const consulta = fonte.indexOf("await enricher.enrich(");

    // A reserva vem ANTES da consulta: reservar depois significaria gastar
    // primeiro e pedir licença em seguida, que é o oposto de um teto.
    expect(reserva).toBeGreaterThan(-1);
    expect(reserva).toBeLessThan(consulta);
  });

  it("a documentação do --dry-run não promete o que o código não faz", async () => {
    const fonte = await readFile(ARQUIVO, "utf8");
    const cabecalho = fonte.slice(0, fonte.indexOf("import "));

    // A versão antiga dizia "SEM consumir crédito extra" enquanto consumia.
    // Promessa no comentário é o que fez o operador confiar no modo errado.
    expect(cabecalho).toMatch(/--dry-run/);
    expect(cabecalho).toMatch(/nao gasta credito|não gasta crédito/i);
  });
});
