// Contas do modelo de proposta TCH (separadas da página para poderem ser testadas).
/** Divide o valor em 12 parcelas iguais; a última absorve o arredondamento (como no modelo). */
export function dozeVezes(total: number): { parcela: number; ultima: number } {
  const parcela = Math.round(total / 12);
  return { parcela, ultima: total - parcela * 11 };
}

/** Os três cenários do modelo: à vista com 5%, 12x sem juros e 50% + 50% (entrada com 5%). */
export function condicoesProposta(total: number) {
  const avista = Math.round(total * 0.95);
  const metade = Math.round(total / 2);
  return { avista, doze: dozeVezes(total), entrada: Math.round(metade * 0.95), saldo: dozeVezes(total - metade) };
}

/** "Sauna a vapor rústica — 3 lugares" → ["Sauna a vapor", "rústica · 3 lugares"]. */
export function tituloProjeto(descricao: string): [string, string] {
  const [a, ...resto] = descricao.split(/\s+—\s+|,\s+/);
  const palavras = a.trim().split(/\s+/);
  const base = palavras.slice(0, 3).join(" ");
  const extra = [palavras.slice(3).join(" "), ...resto].filter(Boolean).join(" · ");
  return [base, extra];
}


/** Forma de pagamento que liga o quadro "Condição especial · 50% + 50%" na proposta. */
export const CONDICAO_ESPECIAL = "Condição especial (50% + 50%)";
