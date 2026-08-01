import { type Prisma } from "@prospectflow/database";

/**
 * Busca tolerante para os filtros da interface.
 *
 * O PROBLEMA QUE ISTO RESOLVE
 *
 * Os filtros usavam `equals` com `mode: "insensitive"`. Isso exige o texto
 * EXATO: digitar "campina" não encontra "CAMPINA GRANDE", uma palavra a mais
 * zera o resultado, e o `insensitive` do Postgres trata caixa mas NÃO acento —
 * a Receita grava "SOLANEA" e quem digita "Solânea" não acha nada.
 *
 * O efeito é pior que inconveniência: a tela devolve lista vazia sem erro, e
 * quem usa conclui que não existe lead naquela cidade. É a mesma falha
 * silenciosa que já apareceu na descoberta.
 *
 * A ABORDAGEM
 *
 * Sem depender de extensão do Postgres (`unaccent` não está instalada), a
 * tolerância vem de tentar as duas grafias: a que o usuário digitou e a versão
 * sem acento. Uma delas casa com o dado guardado, seja ele acentuado (Geoapify)
 * ou não (Receita).
 *
 * LIMITE HONESTO: se o usuário digitar SEM acento um valor guardado COM acento
 * ("Solanea" para "Solânea"), nenhuma das duas grafias casa. Resolver os dois
 * sentidos exige `unaccent` no banco ou uma coluna normalizada — ver
 * `AGENTE.md`. Na base atual isso é raro, porque a maioria vem da Receita, que
 * já é sem acento.
 */

export function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function variants(value: string): string[] {
  const trimmed = value.trim();
  const stripped = stripAccents(trimmed);
  return trimmed === stripped ? [trimmed] : [trimmed, stripped];
}

/**
 * Cidade: parcial, tolerante a acento — e procura no BAIRRO também.
 *
 * Quem prospecta pensa em lugar, não em divisão administrativa. "Pipa" é o
 * nome que todo mundo usa, mas o município é Tibau do Sul; "Morro de São
 * Paulo" é Cairu; "Jericoacoara" é Jijoca. Procurar só em `city` devolvia zero
 * para o nome que a pessoa realmente conhece.
 */
export function cityBranches(city: string): Prisma.CompanyWhereInput[] {
  return variants(city).flatMap((form) => [
    { city: { contains: form, mode: "insensitive" as const } },
    { district: { contains: form, mode: "insensitive" as const } }
  ]);
}

/**
 * Busca livre: o campo diz "Empresa, segmento ou cidade", então precisa
 * procurar nos três. Antes olhava só o nome, e quem digitava a cidade recebia
 * lista vazia — o placeholder prometia o que a consulta não fazia.
 */
export function textSearchBranches(term: string): Prisma.CompanyWhereInput[] {
  return variants(term).flatMap((form) => [
    { name: { contains: form, mode: "insensitive" as const } },
    { category: { contains: form, mode: "insensitive" as const } },
    { city: { contains: form, mode: "insensitive" as const } }
  ]);
}
