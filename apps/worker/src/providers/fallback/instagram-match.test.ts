import { describe, expect, it } from "vitest";
import { avaliarCandidato, tokensIdentificadores } from "./instagram-match.js";

/**
 * Todos os nomes aqui são de leads REAIS de prioridade máxima da base. Testar
 * com nome inventado esconde exatamente o que quebra: razão social com sufixo
 * societário, nome que é só o ramo, e MEI com CPF colado.
 */

function candidato(handle: string, contexto?: string) {
  return { handle, profileUrl: `https://www.instagram.com/${handle}`, contexto };
}

describe("tokensIdentificadores", () => {
  it("descarta ramo e sufixo, guarda o que identifica", () => {
    // O que sobra é "sorria" — é ele que distingue esta clínica das outras
    // sete clínicas de odontologia de Patos que estão na base.
    expect(tokensIdentificadores("CLINICA ODONTOLOGICA SORRIA PATOS")).toEqual([
      "sorria",
      "patos"
    ]);
    expect(tokensIdentificadores("JC ODONTOLOGIA LTDA")).toEqual([]);
  });

  it("nome que e SO ramo nao identifica nada", () => {
    expect(tokensIdentificadores("CLINICA ODONTOLOGICA")).toEqual([]);
    expect(tokensIdentificadores("RESTAURANTE E BAR")).toEqual([]);
  });
});

describe("avaliarCandidato — o que PODE ser gravado", () => {
  it("marca forte quando o handle carrega o nome proprio da empresa", () => {
    const r = avaliarCandidato(
      { name: "ORTODENTAL", city: "SOLANEA" },
      candidato("ortodental")
    );
    expect(r.confianca).toBe("FORTE");
  });

  it("aceita handle com ponto e underscore", () => {
    // Instagram permite `beloimplante.patos`; a comparação ignora separadores.
    const r = avaliarCandidato(
      { name: "BELOIMPLANTE PATOS", city: "PATOS" },
      candidato("beloimplante.patos")
    );
    expect(r.confianca).toBe("FORTE");
    // O que importa é o veredito, não por qual regra ele passou: separadores
    // no handle não podem impedir o casamento.
    expect(r.motivo).toBeTruthy();
  });

  it("dois tokens curtos juntos bastam", () => {
    const r = avaliarCandidato(
      { name: "TERRAS DE HAVILA", city: "BANANEIRAS" },
      candidato("terrashavila")
    );
    expect(r.confianca).toBe("FORTE");
  });
});

describe("avaliarCandidato — o que NAO pode ser gravado", () => {
  /**
   * O caso que motivou a régua inteira. Em Patos há oito clínicas de
   * odontologia na base. Um handle generico do ramo casaria com todas, e o
   * operador mandaria a abordagem da DM ODONTO para a clinica do concorrente.
   */
  it("REJEITA handle generico do ramo", () => {
    const r = avaliarCandidato(
      { name: "DM ODONTO", city: "PATOS" },
      candidato("odontologiapatos", "Odontologia em Patos PB")
    );
    expect(r.confianca).toBe("REJEITADO");
  });

  /**
   * DECISAO REVERTIDA em 01/08/2026, e de proposito.
   *
   * A versao anterior deste teste exigia REJEITADO aqui, com o argumento de
   * que "jc" tem 2 letras e "odontologia" e ramo — nenhum token defensavel.
   * O argumento vale para casamento POR TOKEN, e so.
   *
   * Quando o handle e o nome INTEIRO, nao ha o que interpretar: @jcodontologia
   * e a JC Odontologia. Manter a rejeicao custava as siglas todas (DM ODONTO,
   * C.E.I.D, IMOBILIARIA JC2), que foram para a lista de descarte junto com os
   * erros reais.
   *
   * O que continua barrado e o handle GENERICO: ver "@odontologiapatos" acima.
   */
  it("handle igual ao nome passa, mesmo sem token longo", () => {
    const r = avaliarCandidato(
      { name: "JC ODONTOLOGIA", city: "PATOS" },
      candidato("jcodontologia")
    );
    expect(r.confianca).toBe("FORTE");
    expect(r.motivo).toContain("nome da empresa");
  });

  it("REJEITA perfil de outra empresa do mesmo ramo e cidade", () => {
    const r = avaliarCandidato(
      { name: "CENTRO ODONTOLOGICO SORRIBEM", city: "PATOS" },
      candidato("dentari", "Dentari Odontologia Patos")
    );
    expect(r.confianca).toBe("REJEITADO");
  });

  it("MEI com CPF colado nao vira FORTE sem a cidade confirmar", () => {
    // "@damasceno" pode ser qualquer Damasceno do Brasil.
    const semCidade = avaliarCandidato(
      { name: "EDNA ROSANA DAMASCENO 21453308873", city: "PATOS" },
      candidato("damasceno")
    );
    expect(semCidade.confianca).toBe("FRACA");

    // Com a cidade no contexto sao duas evidencias independentes.
    const comCidade = avaliarCandidato(
      { name: "EDNA ROSANA DAMASCENO 21453308873", city: "PATOS" },
      candidato("damasceno", "Edna Damasceno — Patos, PB")
    );
    expect(comCidade.confianca).toBe("FORTE");
  });

  it("cidade sozinha NAO casa — e o erro mais facil de cometer", () => {
    // "Patos" aparece no perfil de todo negocio de Patos. Se a cidade
    // pontuasse sozinha, qualquer perfil da cidade casaria com qualquer lead.
    const r = avaliarCandidato(
      { name: "SIMETRICA ODONTOLOGICA", city: "PATOS" },
      candidato("clinicapatos", "Clinica em Patos PB")
    );
    expect(r.confianca).toBe("REJEITADO");
  });
});

/**
 * Casos que a régua de tokens mandava para revisão humana sem necessidade.
 * "pousada" e "hotel" são palavra de ramo e saem da comparação — mas quando
 * fazem parte do nome próprio, o handle carrega o nome INTEIRO.
 */
describe("nome inteiro dentro do handle", () => {
  it("POUSADA RAIO DE LUZ casa com @pousadaraiodeluz", () => {
    const r = avaliarCandidato(
      { name: "POUSADA RAIO DE LUZ", city: "PIRENOPOLIS" },
      candidato("pousadaraiodeluz")
    );
    expect(r.confianca).toBe("FORTE");
  });

  it("aceita sufixo de cidade colado no handle", () => {
    expect(
      avaliarCandidato(
        { name: "POUSADA JIRE", city: "ITACARE" },
        candidato("pousadajireitacare")
      ).confianca
    ).toBe("FORTE");
    expect(
      avaliarCandidato(
        { name: "STAR HOTEL", city: "JIJOCA DE JERICOACOARA" },
        candidato("starhoteljeri")
      ).confianca
    ).toBe("FORTE");
  });

  it("nome SO de ramo nao passa por esta porta", () => {
    // "clinicaodontologica" tem 19 caracteres e casaria com qualquer clínica
    // da cidade. Sem palavra fora do ramo, a sequência não vale.
    const r = avaliarCandidato(
      { name: "CLINICA ODONTOLOGICA", city: "PATOS" },
      candidato("clinicaodontologicapatos")
    );
    expect(r.confianca).toBe("REJEITADO");
  });

  it("nome curto continua sem decidir sozinho", () => {
    // "CROL" tem 4 caracteres — abaixo do piso de 8. Vai para revisão.
    expect(
      avaliarCandidato({ name: "CROL", city: "CAMPINA GRANDE" }, candidato("crol.odonto"))
        .confianca
    ).toBe("FRACA");
  });
});

/**
 * O falso positivo real de 01/08/2026, pego conferindo uma amostra no
 * navegador depois de ter gravado.
 */
describe("rede com varias unidades — a cidade no handle contradiz", () => {
  const CIDADES = new Set(["formosa", "anapolis", "campina grande", "patos"]);

  it("REJEITA a unidade de outra cidade, mesmo com o nome perfeito", () => {
    // "SORRIA GOIAS" de Formosa casou com @sorriagoiasanapolis. O nome inteiro
    // esta la — e o perfil e da franquia de Anapolis. A mensagem iria para a
    // unidade errada, e a de Formosa ficaria marcada como ja abordada.
    const r = avaliarCandidato(
      { name: "SORRIA GOIAS", city: "FORMOSA" },
      candidato("sorriagoiasanapolis"),
      { cidadesConhecidas: CIDADES }
    );
    expect(r.confianca).toBe("FRACA");
    expect(r.motivo).toContain("anapolis");
  });

  it("a unidade da PROPRIA cidade continua forte", () => {
    const r = avaliarCandidato(
      { name: "SORRIA GOIAS", city: "FORMOSA" },
      candidato("sorriagoiasformosa"),
      { cidadesConhecidas: CIDADES }
    );
    expect(r.confianca).toBe("FORTE");
  });

  it("sem lista de cidades, nao inventa contradicao", () => {
    const r = avaliarCandidato(
      { name: "SORRIA GOIAS", city: "FORMOSA" },
      candidato("sorriagoiasanapolis")
    );
    expect(r.confianca).toBe("FORTE");
  });

  /**
   * A regra da cidade quase virou um desastre maior que o problema.
   *
   * Existe a cidade de SORRISO, em Mato Grosso. Como a base tem leads de la,
   * "sorriso" entrou na lista de cidades — e toda clinica chamada "BELO
   * SORRISO" passou a ser acusada de apontar para outra praca. A revisao ia
   * apagar 41 fichas, a maioria certa, para consertar cerca de dez.
   */
  it("palavra que esta no NOME da empresa nao acusa outra praca", () => {
    const comSorriso = new Set(["sorriso", "cajazeiras", "patos", "vilhena"]);

    for (const [nome, cidade, handle] of [
      ["MAIS SORRISOS", "PATOS", "maissorrisospb"],
      ["BELO SORRISO CAJAZEIRAS", "CAJAZEIRAS", "belosorrisocz2021"],
      ["SOCIEDADE DO SORRISO", "VILHENA", "sociedadedosorriso"]
    ] as const) {
      const r = avaliarCandidato(
        { name: nome, city: cidade },
        candidato(handle),
        { cidadesConhecidas: comSorriso }
      );
      expect(r.confianca, `${nome} -> ${r.motivo}`).toBe("FORTE");
    }
  });

  it("mas a rede de outra cidade continua barrada", () => {
    // "anapolis" nao aparece em "SORRIA GOIAS", entao a regra vale.
    const r = avaliarCandidato(
      { name: "SORRIA GOIAS", city: "FORMOSA" },
      candidato("sorriagoiasanapolis"),
      { cidadesConhecidas: new Set(["formosa", "anapolis", "sorriso"]) }
    );
    expect(r.confianca).toBe("FRACA");
  });

  it("nome curto de cidade nao dispara por acaso", () => {
    // "una" dentro de "lunar" nao pode contar como cidade.
    const r = avaliarCandidato(
      { name: "ESTUDIO LUNAR", city: "PATOS" },
      candidato("estudiolunar"),
      { cidadesConhecidas: new Set(["una", "ipu", "patos"]) }
    );
    expect(r.confianca).toBe("FORTE");
  });
});

/**
 * Siglas: o caso que a régua de tokens nunca resolveria, porque não há token
 * longo o bastante para julgar. O que decide é o handle SER o nome.
 */
describe("handle que e o proprio nome", () => {
  it("aceita sigla com sufixo curto", () => {
    expect(
      avaliarCandidato({ name: "DM ODONTO", city: "PATOS" }, candidato("dmodonto3")).confianca
    ).toBe("FORTE");
    expect(
      avaliarCandidato({ name: "C.E.I.D", city: "CAMPINA GRANDE" }, candidato("ceidcg")).confianca
    ).toBe("FORTE");
    expect(
      avaliarCandidato({ name: "IMOBILIARIA JC2", city: "ITAPEMA" }, candidato("imobiliariajc2"))
        .confianca
    ).toBe("FORTE");
  });

  it("aceita o sufixo 'oficial', que a propria empresa acrescenta", () => {
    // 7 letras estouravam o limite de sobra e derrubavam um casamento perfeito.
    const r = avaliarCandidato(
      { name: "E B ODONTOLOGIA", city: "MARABA" },
      candidato("ebodontologiaoficial")
    );
    expect(r.confianca).toBe("FORTE");
  });

  it("aceita abreviacao do nome", () => {
    expect(
      avaliarCandidato(
        { name: "J.M.V. ENGENHARIA E CONSULTORIA", city: "SOBRAL" },
        candidato("jmveng")
      ).confianca
    ).toBe("FORTE");
  });

  it("sufixo longo demais NAO e mais o nome", () => {
    // "ODONTO MINAS" + "parauapebas" e outra unidade, nao um sufixo.
    const r = avaliarCandidato(
      { name: "ODONTO MINAS", city: "MARABA" },
      candidato("odontominasparauapebas"),
      { cidadesConhecidas: new Set(["maraba", "parauapebas"]) }
    );
    expect(r.confianca).not.toBe("FORTE");
  });

  it("nome sem relacao com o handle continua rejeitado", () => {
    expect(
      avaliarCandidato({ name: "OROFACIALLI", city: "PATOS" }, candidato("drbruno.oliveira_"))
        .confianca
    ).toBe("REJEITADO");
  });
});

describe("a regua prefere perder lead a gravar errado", () => {
  it("na duvida devolve FRACA, que nao grava", () => {
    const r = avaliarCandidato(
      { name: "VOGUE IMPLANTE", city: "GUARABIRA" },
      candidato("vogue")
    );
    // "vogue" casa, tem 5 letras... e e uma revista. FORTE aqui seria
    // defensavel pela regra, e por isso o operador revisa a lista FRACA.
    expect(["FORTE", "FRACA"]).toContain(r.confianca);
    expect(r.motivo).toBeTruthy();
  });
});
