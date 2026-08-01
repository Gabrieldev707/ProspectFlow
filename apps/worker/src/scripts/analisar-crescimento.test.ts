import { describe, expect, it } from "vitest";
import { ranquear } from "./analisar-crescimento.js";

/**
 * Molde de linha vinda do SQL. Os testes só sobrescrevem o que importa para o
 * caso — o resto fica plausível para não distrair.
 */
function linha(over: Partial<Record<string, string | bigint>> = {}) {
  return {
    uf: "PB",
    cnae: "4781400",
    recentes: 400n,
    base: 600n,
    total: 1_000n,
    comTelefone: 900n,
    ...over
  } as never;
}

describe("ranquear", () => {
  it("mede aceleração por ANO, não por total — janelas são desiguais", () => {
    // 4 anos recentes (2023..2026) vs 6 de referência (2017..2022).
    // 400/4 = 100/ano contra 600/6 = 100/ano: exatamente estável.
    // Comparar 400 com 600 diria "caiu 33%", que é falso.
    const [ramo] = ranquear([linha()], 10);
    expect(ramo!.aceleracao).toBeCloseTo(1, 5);
  });

  /**
   * A correção que motivou o índice.
   *
   * `dataSituacao` sobe para TODO ramo — o varejo inteiro "cresce" 6x entre
   * 2013 e 2025, porque cadastro alterado ganha data nova e empresa fechada
   * não está na base. A primeira versão media cada ramo contra o próprio
   * passado e coroava o artefato: jornais e revistas "crescendo 8x" na PB.
   */
  it("desconta a subida que TODOS os ramos têm — senão mede o artefato", () => {
    // Dois ramos do mesmo estado, ambos com a mesma aceleração bruta (3x).
    // Se um deles "cresce", os dois crescem: é o campo, não o mercado.
    const entrada = [
      linha({ cnae: "4781400", recentes: 900n, base: 450n, comTelefone: 5_000n }),
      linha({ cnae: "4744001", recentes: 900n, base: 450n, comTelefone: 5_000n })
    ];

    const resultado = ranquear(entrada, 10);
    for (const ramo of resultado) {
      expect(ramo.aceleracao).toBeCloseTo(3, 5); // sobe junto com todo mundo
      expect(ramo.indice).toBeCloseTo(1, 5); //    e não se destaca de ninguém
    }
  });

  it("destaca só quem cresce ACIMA do varejo do próprio estado", () => {
    const entrada = [
      // Mercado do estado: massa grande crescendo 2x.
      linha({ cnae: "4781400", recentes: 8_000n, base: 6_000n, comTelefone: 9_000n }),
      // Este cresce 4x — o dobro do mercado dele.
      linha({ cnae: "4744001", recentes: 1_000n, base: 375n, comTelefone: 900n })
    ];

    const destaque = ranquear(entrada, 10).find((r) => r.cnae === "4744001")!;
    expect(destaque.indice).toBeGreaterThan(1.5);
    expect(destaque.indice).toBeLessThan(2.5);
  });

  it("cada estado é medido pela própria régua, não por uma média nacional", () => {
    // PB e SP formalizam em ritmos diferentes. O mesmo ramo, crescendo
    // exatamente como o mercado local, tem de dar índice 1 nos dois — comparar
    // com uma média nacional o faria parecer forte num e fraco no outro.
    const entrada = [
      linha({ uf: "PB", cnae: "4781400", recentes: 300n, base: 300n, comTelefone: 900n }),
      linha({ uf: "SP", cnae: "4781400", recentes: 9_000n, base: 3_000n, comTelefone: 9_000n })
    ];

    for (const ramo of ranquear(entrada, 10)) {
      expect(ramo.indice).toBeCloseTo(1, 5);
    }
  });

  it("exclui ramo com amostra pequena, por mais que a razão pareça alta", () => {
    // 3 empresas com telefone, todas abertas agora: razão altíssima, sinal zero.
    // Sem este piso, o ranking de cada estado seria encabeçado por ruído.
    const ruido = linha({ comTelefone: 3n, total: 3n, recentes: 3n, base: 1n });
    expect(ranquear([ruido], 10)).toEqual([]);
  });

  it("exclui denominador pequeno — é ele que fabrica múltiplo grande", () => {
    // Muitos telefones (passa no piso de amostra), mas a janela de referência
    // tem 8 empresas: "5x" aqui é aritmética de número pequeno, não mercado.
    const denominadorMagro = linha({ comTelefone: 4_000n, recentes: 300n, base: 8n });
    expect(ranquear([denominadorMagro], 10)).toEqual([]);
  });

  it("exige TELEFONE, não só empresa cadastrada", () => {
    // Ramo enorme, mas ninguém deixou contato: o operador não tem como falar
    // com essas empresas, então o ramo não é acionável.
    const semContato = linha({ total: 5_000n, comTelefone: 2n });
    expect(ranquear([semContato], 10)).toEqual([]);
  });

  it("não deixa base zero virar Infinity", () => {
    const semHistorico = linha({ base: 0n, recentes: 300n });
    const resultado = ranquear([semHistorico], 10);
    // Ou fica de fora, ou tem número finito — o que não pode é encabeçar o
    // ranking de todo estado com Infinity, empatando com qualquer outro zero.
    for (const ramo of resultado) {
      expect(Number.isFinite(ramo.aceleracao)).toBe(true);
    }
  });

  it("o corte é POR ESTADO — SP não pode consumir a lista inteira", () => {
    // O pedido é "10 ramos por estado". Ordenar tudo junto e cortar no topo
    // devolveria só os estados grandes, e PB (o mercado do operador) sumiria.
    const entrada = [
      ...Array.from({ length: 5 }, (_, i) =>
        linha({ uf: "SP", cnae: `47000${i}0`, recentes: 900n, base: 100n })
      ),
      linha({ uf: "PB", cnae: "4781400", recentes: 100n, base: 900n })
    ];

    const resultado = ranquear(entrada, 2);
    expect(resultado.filter((r) => r.uf === "SP")).toHaveLength(2);
    // PB cresce muito menos que qualquer linha de SP e ainda assim aparece.
    expect(resultado.filter((r) => r.uf === "PB")).toHaveLength(1);
  });

  it("ordena por aceleração dentro do estado", () => {
    const entrada = [
      linha({ uf: "BA", cnae: "4711301", recentes: 200n, base: 600n }),
      linha({ uf: "BA", cnae: "4781400", recentes: 800n, base: 300n })
    ];
    const resultado = ranquear(entrada, 10);
    expect(resultado[0]!.cnae).toBe("4781400");
    expect(resultado[0]!.aceleracao).toBeGreaterThan(resultado[1]!.aceleracao);
  });
});
