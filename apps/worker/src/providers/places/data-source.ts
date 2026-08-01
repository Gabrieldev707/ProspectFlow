import { SearchDataSource } from "@prospectflow/shared";

/**
 * Traduz o nome do provedor para a FONTE gravada na pesquisa.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POR QUE ISTO É UM MÓDULO, E NÃO UM OBJETO SOLTO DENTRO DO PROCESSADOR
 *
 * O mapa existia duplicado em três arquivos, e em dois deles faltava o
 * provedor `receita` — que caía num `?? "MOCK"` silencioso. As empresas eram
 * reais; o rótulo é que mentia. E o rótulo decide duas coisas sérias:
 *
 *   · `insights.service` só olha pesquisas com `isDemoData: false`. As 84
 *     pesquisas da Receita ficavam fora da tela de Aprendizado inteira.
 *   · `clearMarketRadarHistory` APAGA pesquisa marcada como demo e as empresas
 *     que só pertencem a ela. Medido em 01/08/2026: um clique em "limpar
 *     histórico do radar" levaria 3.229 empresas, incluindo os 203 leads de
 *     prioridade máxima e 1.541 de prioridade alta.
 *
 * Duplicata é como o buraco apareceu: alguém adicionou `RECEITA_FEDERAL` ao
 * enum e atualizou uma cópia do mapa. Com um módulo só, isso não se repete.
 * ─────────────────────────────────────────────────────────────────────────
 */
const FONTE_POR_PROVEDOR: Record<string, SearchDataSource> = {
  google: SearchDataSource.GOOGLE_PLACES,
  geoapify: SearchDataSource.GEOAPIFY,
  receita: SearchDataSource.RECEITA_FEDERAL,
  mock: SearchDataSource.MOCK
};

/**
 * Provedor sem fonte mapeada FALHA — não vira MOCK.
 *
 * O padrão silencioso é o que criou o problema: rebaixar o desconhecido a
 * "dado de demonstração" transforma um esquecimento de uma linha em perda de
 * dados, e nada na tela indica que aconteceu. Erro alto custa um deploy;
 * rótulo errado custou quase toda a base.
 */
export function dataSourceForProvider(providerName: string): SearchDataSource {
  const fonte = FONTE_POR_PROVEDOR[providerName];
  if (!fonte) {
    throw new Error(
      `Provedor "${providerName}" não tem fonte de dados mapeada em data-source.ts. ` +
        "Sem isso a pesquisa seria gravada como MOCK e apagada pela limpeza de dados demo."
    );
  }
  return fonte;
}

/** Só o mock é dado de demonstração. Todo o resto é lead de verdade. */
export function isDemoSource(dataSource: SearchDataSource): boolean {
  return dataSource === SearchDataSource.MOCK;
}
