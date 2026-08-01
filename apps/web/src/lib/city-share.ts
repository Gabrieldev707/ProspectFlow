/**
 * Participação de cada cidade na base — e o escopo dessa conta.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * O gráfico de cidades mostra as 7 maiores e calculava a porcentagem sobre a
 * soma DESSAS SETE, com o rótulo "da base". Manaus aparecia como "16% da base"
 * quando era 4,6%: o número certo para uma pergunta que ninguém fez.
 *
 * Enquanto a prospecção era de poucas cidades vizinhas os dois valores quase
 * coincidiam, e o erro ficou invisível. Assim que a base virou nacional — 25
 * cidades, 9.335 oportunidades — a tela passou a errar por um fator de três.
 *
 * É a mesma classe de erro que já apareceu aqui antes: "19 sem site" ao lado
 * de "1.782 sem site" em outra tela. Os dois estavam certos; um era da página
 * e não dizia isso.
 * ─────────────────────────────────────────────────────────────────────────
 */

export interface CitySlice {
  label: string;
  count: number;
}

export interface CityShare extends CitySlice {
  /** Percentual sobre a base INTEIRA, não sobre as fatias exibidas. */
  percentOfBase: number;
}

export interface CityShareResult {
  slices: CityShare[];
  /** Quanto as fatias exibidas somam, em % da base. Nunca deve ser omitido. */
  coveragePercent: number;
}

function percent(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

/**
 * `baseTotal` é a base inteira. Quando ele não vem (ou vem zerado), caímos na
 * soma das fatias — a conta antiga — porque é melhor do que dividir por zero.
 * O `coveragePercent` de 100% nesse caso é honesto: sem a base, tudo o que
 * sabemos é o que está na tela.
 */
export function cityShares(slices: CitySlice[], baseTotal: number): CityShareResult {
  const somaExibida = slices.reduce((soma, fatia) => soma + fatia.count, 0);
  const total = baseTotal > 0 ? baseTotal : somaExibida;

  return {
    slices: slices.map((fatia) => ({
      ...fatia,
      percentOfBase: percent(fatia.count, total)
    })),
    coveragePercent: percent(somaExibida, total)
  };
}
