import { describe, expect, it } from "vitest";
import {
  assemblePhone,
  normalizeName,
  parseEmpresa,
  parseEstabelecimento,
  parseMunicipio,
  parseReceitaDate,
  splitCsvLine,
  SITUACAO_ATIVA
} from "./receita-parser.js";

/** Monta uma linha de ESTABELECIMENTOS no layout oficial (30 colunas). */
function estabelecimentoLine(overrides: Record<number, string> = {}): string {
  const fields = Array.from({ length: 30 }, () => "");
  fields[0] = "12345678"; // CNPJ_BASICO
  fields[1] = "0001"; // ORDEM
  fields[2] = "95"; // DV
  fields[4] = "BARBEARIA DO ZE"; // NOME_FANTASIA
  fields[5] = "02"; // SITUACAO (ativa)
  fields[6] = "20180312"; // DATA_SITUACAO
  fields[11] = "9602501"; // CNAE (barbearia)
  fields[13] = "RUA";
  fields[14] = "AUGUSTA";
  fields[15] = "1200";
  fields[17] = "CONSOLACAO";
  fields[18] = "01305100";
  fields[19] = "SP";
  fields[20] = "7107"; // MUNICIPIO (código)
  fields[21] = "11";
  fields[22] = "999998888";
  fields[27] = "CONTATO@BARBEARIADOZE.COM.BR";
  for (const [index, value] of Object.entries(overrides)) {
    fields[Number(index)] = value;
  }
  return fields.map((value) => `"${value}"`).join(";");
}

const barbeariaFilter = { cnaes: new Set(["9602501"]) };

describe("splitCsvLine", () => {
  it("respeita aspas e separador ponto-e-vírgula", () => {
    expect(splitCsvLine('"A";"B;C";"D"')).toEqual(["A", "B;C", "D"]);
  });

  it("lida com campos vazios", () => {
    expect(splitCsvLine('"A";"";"C"')).toEqual(["A", "", "C"]);
  });
});

describe("parseEstabelecimento — o filtro que evita carregar 60M de linhas", () => {
  it("extrai o registro completo de uma barbearia ativa", () => {
    const record = parseEstabelecimento(estabelecimentoLine(), barbeariaFilter);

    expect(record).not.toBeNull();
    expect(record!.cnpj).toBe("12345678000195");
    expect(record!.cnaePrincipal).toBe("9602501");
    expect(record!.situacaoCadastral).toBe(SITUACAO_ATIVA);
    expect(record!.nomeFantasia).toBe("BARBEARIA DO ZE");
    expect(record!.uf).toBe("SP");
    expect(record!.logradouro).toBe("RUA AUGUSTA");
    expect(record!.bairro).toBe("CONSOLACAO");
    expect(record!.municipioCodigo).toBe("7107");
  });

  it("extrai TELEFONE e EMAIL — o dado que o OpenStreetMap não tem", () => {
    const record = parseEstabelecimento(estabelecimentoLine(), barbeariaFilter);
    expect(record!.telefone1).toBe("(11) 99999-8888");
    expect(record!.email).toBe("contato@barbeariadoze.com.br");
  });

  it("descarta CNAE fora do recorte", () => {
    // 5611201 = restaurante; o filtro só quer barbearia.
    const line = estabelecimentoLine({ 11: "5611201" });
    expect(parseEstabelecimento(line, barbeariaFilter)).toBeNull();
  });

  it("descarta empresa BAIXADA (resolve o 'não sei se ainda tá rodando')", () => {
    const line = estabelecimentoLine({ 5: "08" }); // 08 = baixada
    expect(parseEstabelecimento(line, barbeariaFilter)).toBeNull();
  });

  it("descarta linha malformada em vez de quebrar a carga", () => {
    expect(parseEstabelecimento('"12345678";"0001"', barbeariaFilter)).toBeNull();
    expect(parseEstabelecimento("", barbeariaFilter)).toBeNull();
  });

  it("aceita CNAE com zero à esquerda", () => {
    const filter = { cnaes: new Set(["0111301"]) };
    const line = estabelecimentoLine({ 11: "111301" });
    expect(parseEstabelecimento(line, filter)?.cnaePrincipal).toBe("0111301");
  });
});

describe("assemblePhone", () => {
  it("monta celular e fixo", () => {
    expect(assemblePhone("11", "999998888")).toBe("(11) 99999-8888");
    expect(assemblePhone("11", "33334444")).toBe("(11) 3333-4444");
  });

  it("descarta lixo da base", () => {
    expect(assemblePhone("11", "00000000")).toBeNull();
    expect(assemblePhone("", "999998888")).toBeNull();
    expect(assemblePhone("11", "123")).toBeNull();
    expect(assemblePhone(null, null)).toBeNull();
  });
});

describe("parseReceitaDate", () => {
  it("converte AAAAMMDD", () => {
    expect(parseReceitaDate("20180312")?.toISOString().slice(0, 10)).toBe("2018-03-12");
  });

  it("trata os marcadores de 'sem data'", () => {
    expect(parseReceitaDate("00000000")).toBeNull();
    expect(parseReceitaDate("0")).toBeNull();
    expect(parseReceitaDate(null)).toBeNull();
  });
});

describe("parseEmpresa / parseMunicipio (2ª passada)", () => {
  it("lê a razão social, que NÃO existe no arquivo de estabelecimentos", () => {
    expect(parseEmpresa('"12345678";"JOSE DA SILVA BARBEARIA LTDA";"2062"')).toEqual({
      cnpjBasico: "12345678",
      razaoSocial: "JOSE DA SILVA BARBEARIA LTDA"
    });
  });

  it("resolve o nome do município (o CSV traz só o código)", () => {
    expect(parseMunicipio('"7107";"SAO PAULO"')).toEqual({
      codigo: "7107",
      nome: "SAO PAULO"
    });
  });
});

describe("normalizeName", () => {
  it("normaliza para o match reverso contra empresas já descobertas", () => {
    expect(normalizeName("Barbearia do Zé")).toBe("barbearia do ze");
    expect(normalizeName("CLÍNICA SORRISO LTDA.")).toBe("clinica sorriso ltda");
  });
});
