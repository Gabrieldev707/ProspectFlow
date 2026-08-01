/**
 * Decide se um perfil de Instagram é MESMO da empresa.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POR QUE ISTO É O CORAÇÃO DA BUSCA, E NÃO A BUSCA
 *
 * Achar perfis de Instagram é fácil: qualquer busca por "odontologia patos"
 * devolve dezenas. O difícil é saber qual deles é a empresa da nossa base — e
 * errar aqui é pior do que não achar nada.
 *
 * Um Instagram errado gravado na ficha não dá erro em lugar nenhum. Ele vira
 * um canal de contato que o operador usa achando que é o cliente, manda a
 * abordagem para um estranho, e o lead bom fica marcado como "já abordado".
 * É o mesmo modo de falha do "sem site" que erra 45%: silencioso, plausível,
 * e caro.
 *
 * Por isso a régua aqui é DELIBERADAMENTE severa. Preferimos deixar de gravar
 * um perfil legítimo a gravar um errado: o primeiro custa uma oportunidade, o
 * segundo custa o lead E a credibilidade do painel.
 * ─────────────────────────────────────────────────────────────────────────
 */

/**
 * Sufixos societários e ruído do cadastro. Nenhuma empresa põe "LTDA" no
 * handle, então mantê-los na comparação só afasta nomes que deveriam casar.
 */
const RUIDO_RAZAO_SOCIAL = new Set([
  "ltda", "me", "epp", "eireli", "sa", "s", "a", "cia", "e",
  "sociedade", "simples", "empresarial", "individual", "responsabilidade",
  "limitada", "servicos", "servico", "comercio", "comercial", "industria",
  "de", "da", "do", "das", "dos", "em", "para", "com", "o", "as", "os"
]);

/**
 * Palavras que descrevem o RAMO, não a empresa. "odontologia" casa com
 * milhares de perfis e não identifica ninguém — deixá-las pontuar faria
 * @odontologiapatos casar com qualquer clínica da cidade.
 */
const PALAVRAS_DE_RAMO = new Set([
  "odontologia", "odonto", "odontologica", "odontologico", "dental", "dentista",
  "clinica", "clinicas", "medica", "medico", "saude", "estetica", "estetico",
  "hotel", "pousada", "hostel", "hospedagem",
  "restaurante", "bar", "pizzaria", "lanchonete", "churrascaria", "cafe",
  "imobiliaria", "imoveis", "corretor",
  "advocacia", "advogado", "advogados", "juridico",
  "contabilidade", "contabil", "escritorio",
  "escola", "colegio", "curso", "cursos", "ensino",
  "academia", "fitness", "studio", "estudio",
  "barbearia", "barber", "salao", "beleza", "cabeleireiro",
  "fotografia", "foto", "fotografo", "filmagem",
  "joalheria", "joias", "otica", "relojoaria",
  "loja", "lojas", "center", "centro"
]);

export interface CompanhiaParaCasar {
  name: string;
  city: string | null;
}

export interface CandidatoInstagram {
  handle: string;
  profileUrl: string;
  /** Título e/ou descrição que o índice de busca devolveu para o perfil. */
  contexto?: string | null;
}

export type ConfiancaMatch = "FORTE" | "FRACA" | "REJEITADO";

export interface ResultadoMatch {
  confianca: ConfiancaMatch;
  /** Por que decidiu assim — vai para o log e para a revisão humana. */
  motivo: string;
  /** Tokens do nome que aparecem no handle. */
  tokensCasados: string[];
}

export function normalizar(valor: string): string {
  return valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Tokens que IDENTIFICAM a empresa: sem sufixo societário, sem palavra de
 * ramo, sem palavra curta demais para distinguir.
 *
 * "CLINICA ODONTOLOGICA SORRIA PATOS" reduz a ["sorria", "patos"]. É "sorria"
 * que identifica — as outras casariam com meia cidade.
 */
export function tokensIdentificadores(nome: string): string[] {
  return normalizar(nome)
    .split(" ")
    .filter((t) => t.length >= 4 && !RUIDO_RAZAO_SOCIAL.has(t) && !PALAVRAS_DE_RAMO.has(t));
}

/** Handle sem pontos e underscores: `dm.odonto_patos` -> `dmodontopatos`. */
function handleCompacto(handle: string): string {
  return handle.toLowerCase().replace(/[._]/g, "");
}

/** Só o que nenhuma empresa põe no handle. Conectivos NÃO entram aqui. */
const SUFIXOS_SOCIETARIOS = new Set([
  "ltda", "me", "epp", "eireli", "sa", "cia", "sociedade", "simples",
  "empresarial", "individual", "responsabilidade", "limitada"
]);

const CONECTIVOS = new Set(["de", "da", "do", "das", "dos", "e", "em", "para", "com"]);

/**
 * O nome colado, como uma empresa costuma virar handle.
 *
 * Devolve DUAS formas porque as duas aparecem na prática:
 *   "POUSADA RAIO DE LUZ" → @pousadaraiodeluz  (com conectivo)
 *                         → @pousadaraioluz    (sem)
 *
 * A primeira versão só gerava a forma sem conectivo e não casava com o handle
 * real, que era justamente o caso que motivou a regra.
 *
 * Palavra de ramo ENTRA: aqui ela é parte do nome próprio, não ruído. O que
 * impede o casamento genérico é exigir ao menos uma palavra fora do ramo —
 * sem isso "CLINICA ODONTOLOGICA" casaria com qualquer clínica da cidade.
 */
function sequenciaDeNome(nome: string): { formas: string[]; tokens: string[] } | null {
  const palavras = normalizar(nome)
    .split(" ")
    .filter((p) => p.length > 0 && !SUFIXOS_SOCIETARIOS.has(p) && !/^\d+$/.test(p));

  if (palavras.length === 0) return null;
  if (!palavras.some((p) => !PALAVRAS_DE_RAMO.has(p) && !CONECTIVOS.has(p) && p.length >= 3)) {
    return null;
  }

  const comConectivo = palavras.join("");
  const semConectivo = palavras.filter((p) => !CONECTIVOS.has(p)).join("");

  const formas = [...new Set([comConectivo, semConectivo])].filter((f) => f.length >= 8);
  return formas.length > 0 ? { formas, tokens: palavras } : null;
}

/**
 * MEI aparece na Receita como "NOME DA PESSOA 12345678900" — o CPF colado no
 * nome. Não dá para rejeitar de saída: fotógrafo, arquiteto e dentista quase
 * sempre são MEI, e o nome da pessoa É a marca ("SANDRO SILVA FOTOGRAFIA").
 *
 * Mas é mais arriscado. "@damasceno" pode ser qualquer Damasceno do Brasil,
 * enquanto "@ortodental" só pode ser a Ortodental. Por isso o CPF no nome
 * REBAIXA a confiança em vez de decidir sozinho.
 */
function temCpfColado(nome: string): boolean {
  return /\d{11}/.test(nome.replace(/\D/g, ""));
}

/**
 * A régua.
 *
 * FORTE   — dá para gravar sem revisão: o handle contém um token identificador
 *           da empresa com pelo menos 5 letras, ou dois tokens de 4+.
 * FRACA   — parece, mas não basta. Fica registrado para revisão humana e NÃO
 *           é gravado na ficha.
 * REJEITADO — não há relação defensável.
 */
export interface OpcoesMatch {
  /**
   * Cidades conhecidas (normalizadas, sem acento). Serve para detectar quando
   * o handle aponta para OUTRA praça — ver `cidadeContradiz`.
   */
  cidadesConhecidas?: ReadonlySet<string>;
}

/**
 * Cidade no handle que NÃO é a da empresa é evidência CONTRA, não neutra.
 *
 * Caso real: "SORRIA GOIAS", de Formosa/GO, casou com @sorriagoiasanapolis —
 * o nome inteiro está lá, e a régua aprovou. Só que o perfil é da unidade de
 * ANÁPOLIS da mesma rede. A mensagem chegaria na franquia errada, e a de
 * Formosa ficaria marcada como já abordada.
 *
 * Rede com várias unidades é exatamente onde o nome casa perfeito e a empresa
 * está errada. Sem esta checagem, quanto maior a rede, maior o estrago.
 */
function cidadeContradiz(
  handleCompactado: string,
  cidadeDaEmpresa: string,
  nomeDaEmpresa: string,
  cidadesConhecidas: ReadonlySet<string> | undefined
): string | null {
  if (!cidadesConhecidas || cidadesConhecidas.size === 0) return null;

  const cidadeEmpresa = cidadeDaEmpresa.replace(/\s+/g, "");
  /**
   * O nome da empresa desarma a regra — e sem isso ela vira um desastre.
   *
   * Existe uma cidade chamada SORRISO, em Mato Grosso. Como a base tem leads
   * de lá, "sorriso" entrou na lista de cidades conhecidas, e toda clínica
   * chamada "BELO SORRISO", "MAIS SORRISOS" ou "SOCIEDADE DO SORRISO" passou
   * a ser acusada de apontar para outra praça. A revisão ia apagar 41 fichas,
   * a maioria correta, para consertar umas dez.
   *
   * Se a palavra está no nome da empresa, ela está no handle por causa do
   * nome — não por causa de geografia.
   */
  const nomeCompacto = normalizar(nomeDaEmpresa).replace(/\s+/g, "");

  for (const cidade of cidadesConhecidas) {
    const compacta = cidade.replace(/\s+/g, "");
    // Nomes curtos ("ipu", "una") aparecem dentro de palavras por acaso.
    if (compacta.length < 6) continue;
    if (compacta === cidadeEmpresa) continue;
    if (nomeCompacto.includes(compacta)) continue;
    if (handleCompactado.includes(compacta)) return cidade;
  }
  return null;
}

export function avaliarCandidato(
  empresa: CompanhiaParaCasar,
  candidato: CandidatoInstagram,
  opcoes: OpcoesMatch = {}
): ResultadoMatch {
  const tokens = tokensIdentificadores(empresa.name);
  const compacto = handleCompacto(candidato.handle);

  /**
   * O NOME INTEIRO dentro do handle é evidência mais forte que qualquer token
   * isolado, e a régua de tokens não a enxergava.
   *
   * "POUSADA RAIO DE LUZ" → @pousadaraiodeluz é obviamente a empresa. Mas
   * "pousada" é palavra de ramo e sai da lista, sobrando "raio" — curto demais
   * para decidir. O resultado era mandar para revisão humana um caso que não
   * tem dúvida nenhuma.
   *
   * A sequência precisa ter 8+ caracteres E conter ao menos uma palavra que
   * não seja de ramo: sem isso "CLINICA ODONTOLOGICA" casaria com qualquer
   * @clinicaodontologica... da cidade, que é o erro que a régua existe para
   * impedir.
   */
  const cidadeNormalizada = empresa.city ? normalizar(empresa.city) : "";
  const outraPraca = cidadeContradiz(
    compacto,
    cidadeNormalizada,
    empresa.name,
    opcoes.cidadesConhecidas
  );

  /**
   * Handle que É o nome, com no máximo um sufixo curto.
   *
   * Sigla não passa pela régua de tokens: "DM ODONTO" vira lista vazia ("dm"
   * tem 2 letras, "odonto" é ramo), e "C.E.I.D" também. Mas @dmodonto3 e
   * @ceidcg são obviamente as empresas — o handle é o nome inteiro mais um
   * "3" ou a sigla da cidade.
   *
   * A revisão ia apagar essas fichas junto com os erros de verdade. O que as
   * distingue não é o tamanho do token, é o handle ser o nome.
   */
  const nomeParaPrefixo = normalizar(empresa.name)
    .split(" ")
    .filter((p) => p.length > 0 && !SUFIXOS_SOCIETARIOS.has(p) && !/^\d{11,}$/.test(p))
    .join("");

  /**
   * Sufixos que a empresa acrescenta ao PRÓPRIO nome, não outra entidade.
   * "@ebodontologiaoficial" é a E B Odontologia — o "oficial" tem 7 letras e
   * estourava o limite de sobra, derrubando um casamento perfeito.
   */
  const SUFIXOS_DE_MARCA = ["oficial", "official", "oficialbr", "brasil", "matriz"];

  if (nomeParaPrefixo.length >= 4 && !outraPraca) {
    const resto = compacto.startsWith(nomeParaPrefixo)
      ? compacto.slice(nomeParaPrefixo.length)
      : null;
    const sobra =
      resto !== null && SUFIXOS_DE_MARCA.includes(resto) ? 0 : compacto.length - nomeParaPrefixo.length;

    if (compacto.startsWith(nomeParaPrefixo) && sobra <= 4) {
      return {
        confianca: "FORTE",
        motivo: `handle é o nome da empresa${sobra > 0 ? ` + "${compacto.slice(nomeParaPrefixo.length)}"` : " exatamente"}`,
        tokensCasados: [nomeParaPrefixo]
      };
    }
    // Handle abreviado: "JMV ENGENHARIA E CONSULTORIA" → @jmv.eng
    if (compacto.length >= 5 && nomeParaPrefixo.startsWith(compacto)) {
      return {
        confianca: "FORTE",
        motivo: `handle é abreviação do nome ("${compacto}")`,
        tokensCasados: [compacto]
      };
    }
  }

  /**
   * A partir daqui tudo depende de token identificador. Sigla e nome só de
   * ramo não têm nenhum — e é por isso que as duas regras acima (handle É o
   * nome, handle é abreviação) vêm ANTES desta porta: elas julgam pela forma
   * do handle, não pelo tamanho das palavras.
   */
  if (tokens.length === 0) {
    return {
      confianca: "REJEITADO",
      motivo: "nome so tem palavras de ramo ou sufixo societario — nao identifica ninguem",
      tokensCasados: []
    };
  }

  const sequencia = sequenciaDeNome(empresa.name);
  const formaCasada = sequencia?.formas.find((forma) => compacto.includes(forma));
  if (sequencia && formaCasada) {
    if (outraPraca) {
      return {
        confianca: "FRACA",
        motivo: `nome casa, mas o handle aponta para ${outraPraca} e a empresa é de ${cidadeNormalizada || "cidade desconhecida"}`,
        tokensCasados: sequencia.tokens
      };
    }
    return {
      confianca: "FORTE",
      motivo: `nome inteiro no handle ("${formaCasada}")`,
      tokensCasados: sequencia.tokens
    };
  }

  const casados = tokens.filter((t) => compacto.includes(t));

  if (casados.length === 0) {
    return { confianca: "REJEITADO", motivo: "nenhum token do nome aparece no handle", tokensCasados: [] };
  }

  const maiorCasado = casados.reduce((a, b) => (b.length > a.length ? b : a));

  /**
   * A cidade no contexto do resultado é confirmação ADICIONAL, nunca a
   * evidência principal: "Patos" aparece no perfil de qualquer negócio de
   * Patos, e sozinha casaria a clínica errada.
   */
  const contexto = normalizar(candidato.contexto ?? "");
  const cidadeConfere =
    cidadeNormalizada.length >= 4 && contexto.includes(cidadeNormalizada);

  // Mesma armadilha da rede com várias unidades, agora no caminho por tokens.
  if (outraPraca) {
    return {
      confianca: "FRACA",
      motivo: `handle aponta para ${outraPraca}, e a empresa é de ${cidadeNormalizada || "cidade desconhecida"}`,
      tokensCasados: casados
    };
  }

  /**
   * MEI com CPF colado nunca chega a FORTE sozinho: o token é o sobrenome da
   * pessoa, e sobrenome é de muita gente. Com a cidade confirmando no contexto
   * do resultado, passa — aí são duas evidências independentes.
   */
  const forteBastante = maiorCasado.length >= 5 || casados.length >= 2;
  if (forteBastante && temCpfColado(empresa.name) && !cidadeConfere) {
    return {
      confianca: "FRACA",
      motivo: `"${maiorCasado}" casa, mas o nome é de pessoa (MEI) e a cidade não confirma`,
      tokensCasados: casados
    };
  }

  if (maiorCasado.length >= 5) {
    return {
      confianca: "FORTE",
      motivo: `token "${maiorCasado}" no handle${cidadeConfere ? " + cidade confere" : ""}`,
      tokensCasados: casados
    };
  }

  if (casados.length >= 2) {
    return {
      confianca: "FORTE",
      motivo: `dois tokens no handle (${casados.join(", ")})`,
      tokensCasados: casados
    };
  }

  return {
    confianca: "FRACA",
    motivo: `apenas "${maiorCasado}" (curto demais para decidir sozinho)`,
    tokensCasados: casados
  };
}
