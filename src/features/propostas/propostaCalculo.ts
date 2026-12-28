// Contas do modelo de proposta TCH (separadas da página para poderem ser testadas).
export interface DozeVezes { parcela: number; total: number }

/** 12x no cartão, com juros: `jurosPct` é o acréscimo total em 12x (Configurações → Empresa).
 *  Sem o percentual cadastrado devolve null: o documento diz "com juros" sem inventar o valor da parcela. */
export function dozeVezes(valor: number, jurosPct?: number): DozeVezes | null {
  if (!jurosPct || jurosPct <= 0) return null;
  const parcela = Math.round((valor * (1 + jurosPct / 100)) / 12);
  return { parcela, total: parcela * 12 };
}

/** Os cenários do modelo: à vista com 5% (o único com desconto), 12x com juros e 50% + 50% (saldo em 12x com juros). */
export function condicoesProposta(total: number, jurosPct?: number) {
  const entrada = Math.round(total / 2);
  return { avista: Math.round(total * 0.95), doze: dozeVezes(total, jurosPct), entrada, saldoBase: total - entrada, saldo: dozeVezes(total - entrada, jurosPct) };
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

/** Nome do arquivo da proposta: "Proposta - Nome do cliente" (sem os caracteres que o Windows e o iPhone recusam). */
export function nomeArquivoProposta(cliente?: string): string {
  const nome = (cliente ?? "").replace(/[\\/:*?"<>|\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().replace(/\.+$/, "");
  return `Proposta - ${nome || "Cliente"}`;
}
