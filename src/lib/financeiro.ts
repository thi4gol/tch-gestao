// Regras de caixa, contas a pagar e resultado. Puras como calc.ts: os relatórios e o dashboard
// derivam tudo daqui, então os totais de um módulo sempre batem com os de outro.
//
// Vocabulário (o mesmo dos tooltips da interface):
// - Venda: compromisso comercial (calc.vendaContada). Não é dinheiro.
// - Receita prevista: parcelas em aberto de vendas contadas.
// - Receita recebida: cada recebimento, pela própria data, menos estornos.
// - Despesa prevista: conta a pagar em aberto. Despesa paga: saída registrada.
// - Saldo: saldo inicial + entradas efetivas − saídas efetivas.
// - Resultado operacional: competência (vendas pela data da venda, despesas pela competência),
//   nunca confundido com caixa.
import type { Centavos, Data, Despesa, Pagamento, Venda } from "@/types/domain";
import { devido, emAberto, noPeriodo, subtotal, totalFinal, vendaContada, type Periodo } from "./calc";
import { diasEntre, fimDoMes, somarDias } from "./format";

export interface Movimento {
  id: string;
  data: Data;
  tipo: "entrada" | "saida";
  origem: "recebimento" | "taxa" | "estorno" | "despesa";
  descricao: string;
  categoria: string;
  valor: Centavos;
  href: string;
  conciliado: boolean;
  ref: { tipo: "pagamento"; id: string; recebimentoId?: string } | { tipo: "despesa"; id: string };
}

export const sinal = (m: Movimento) => (m.tipo === "entrada" ? m.valor : -m.valor);

/** Livro de caixa: só o que efetivamente entrou ou saiu. Previsões ficam em `previstos`. */
export function movimentos(vendas: Venda[], pagamentos: Pagamento[], despesas: Despesa[]): Movimento[] {
  const codigo = (id: string) => vendas.find((v) => v.id === id)?.codigo ?? "venda";
  const lista: Movimento[] = [];
  for (const p of pagamentos) {
    for (const r of p.recebimentos) {
      const base = { href: `/vendas/${p.vendaId}`, ref: { tipo: "pagamento" as const, id: p.id, recebimentoId: r.id } };
      lista.push({ ...base, id: `r-${r.id}`, data: r.em, tipo: "entrada", origem: "recebimento", descricao: `Recebimento ${codigo(p.vendaId)} · ${r.forma ?? p.forma}`, categoria: "Vendas", valor: r.valor, conciliado: !!r.conciliado });
      if (r.taxa > 0) lista.push({ ...base, id: `t-${r.id}`, data: r.liquidacao ?? r.em, tipo: "saida", origem: "taxa", descricao: `Taxa ${r.forma ?? p.forma} · ${codigo(p.vendaId)}`, categoria: "Taxas de pagamento", valor: r.taxa, conciliado: !!r.conciliado });
    }
    if (p.estornado && p.estornadoEm && p.valorRecebido > 0) {
      lista.push({ id: `e-${p.id}`, data: p.estornadoEm, tipo: "saida", origem: "estorno", descricao: `Estorno ${codigo(p.vendaId)}`, categoria: "Estornos", valor: p.valorRecebido, href: `/vendas/${p.vendaId}`, conciliado: false, ref: { tipo: "pagamento", id: p.id } });
    }
  }
  for (const d of despesas) {
    if (d.cancelada || !d.pagoEm || d.valorPago <= 0) continue;
    lista.push({ id: `d-${d.id}`, data: d.pagoEm, tipo: "saida", origem: "despesa", descricao: `${d.codigo} · ${d.descricao}`, categoria: d.categoria, valor: d.valorPago, href: "/financeiro?aba=pagar", conciliado: !!d.conciliado, ref: { tipo: "despesa", id: d.id } });
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
}

export const despesaAberta = (d: Despesa): Centavos => (d.cancelada ? 0 : Math.max(0, d.valor - d.valorPago));

export function situacaoDespesa(d: Despesa, dia: Data): { texto: string; tom: "ok" | "alerta" | "neutro" } {
  if (d.cancelada) return { texto: "Cancelada", tom: "neutro" };
  if (despesaAberta(d) === 0) return { texto: "Paga", tom: "ok" };
  if (d.vencimento < dia) return { texto: "Vencida", tom: "alerta" };
  return { texto: d.valorPago > 0 ? "Parcial" : "A pagar", tom: "neutro" };
}

export function validarPagamentoDespesa(valor: Centavos, aberto: Centavos, ajuste: boolean): string | null {
  if (valor <= 0) return "Informe um valor maior que zero.";
  if (valor > aberto && !ajuste) return "O valor ultrapassa o saldo da conta. Marque o ajuste para confirmar.";
  return null;
}

export interface ParcelaAberta {
  pagamento: Pagamento;
  venda: Venda;
  numero: string;
  original: Centavos;
  recebido: Centavos;
  aberto: Centavos;
  diasAtraso: number;
}

/** Contas a receber: parcelas em aberto de vendas contadas, numeradas dentro da venda (1/3, 2/3…). */
export function contasAReceber(vendas: Venda[], pagamentos: Pagamento[], dia: Data): ParcelaAberta[] {
  const contadas = new Map(vendas.filter(vendaContada).map((v) => [v.id, v]));
  const porVenda = new Map<string, Pagamento[]>();
  for (const p of pagamentos) if (contadas.has(p.vendaId) && !p.estornado) porVenda.set(p.vendaId, [...(porVenda.get(p.vendaId) ?? []), p]);
  const lista: ParcelaAberta[] = [];
  for (const [vendaId, ps] of porVenda) {
    const ordenadas = [...ps].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    ordenadas.forEach((p, i) => {
      lista.push({
        pagamento: p, venda: contadas.get(vendaId)!, numero: `${i + 1}/${ordenadas.length}`, original: devido(p), recebido: p.valorRecebido, aberto: emAberto(p),
        diasAtraso: emAberto(p) > 0 && p.vencimento < dia ? diasEntre(p.vencimento, dia) : 0,
      });
    });
  }
  return lista.sort((a, b) => a.pagamento.vencimento.localeCompare(b.pagamento.vencimento));
}

/** Parcelas vencidas agrupadas por faixa de atraso. */
export function faixasAtraso(abertas: ParcelaAberta[]) {
  const faixas = [{ rotulo: "1 a 30 dias", ate: 30 }, { rotulo: "31 a 60 dias", ate: 60 }, { rotulo: "61 a 90 dias", ate: 90 }, { rotulo: "Mais de 90 dias", ate: Infinity }];
  let de = 1;
  return faixas.map((f) => {
    const nela = abertas.filter((a) => a.aberto > 0 && a.diasAtraso >= de && a.diasAtraso <= f.ate);
    de = f.ate + 1;
    return { rotulo: f.rotulo, quantidade: nela.length, valor: nela.reduce((s, a) => s + a.aberto, 0) };
  });
}

export interface Caixa {
  saldoInicial: Centavos;
  entradas: Centavos;
  saidas: Centavos;
  saldoFinal: Centavos;
  entradasPrevistas: Centavos;
  saidasPrevistas: Centavos;
  /** Estimativa: saldo final + o que vence no período e ainda não entrou/saiu. */
  projecao: Centavos;
}

export interface BaseCaixa {
  saldoInicial: Centavos;
  saldoInicialEm?: Data;
}

/** Saldo no início do dia `data`. Movimentos anteriores a `saldoInicialEm` já estão no saldo inicial. */
export function saldoEm(movs: Movimento[], base: BaseCaixa, data: Data): Centavos {
  // ponytail: varre o livro inteiro a cada chamada; trocar por saldo acumulado se passar de alguns milhares de lançamentos.
  return movs.reduce((s, m) => (m.data < data && (!base.saldoInicialEm || m.data >= base.saldoInicialEm) ? s + sinal(m) : s), base.saldoInicial);
}

export function fluxoDeCaixa(movs: Movimento[], abertas: ParcelaAberta[], despesas: Despesa[], base: BaseCaixa, p: Periodo): Caixa {
  const doPeriodo = movs.filter((m) => noPeriodo(m.data, p) && (!base.saldoInicialEm || m.data >= base.saldoInicialEm));
  const entradas = doPeriodo.filter((m) => m.tipo === "entrada").reduce((s, m) => s + m.valor, 0);
  const saidas = doPeriodo.filter((m) => m.tipo === "saida").reduce((s, m) => s + m.valor, 0);
  const saldoInicial = saldoEm(movs, base, p.de);
  const saldoFinal = saldoInicial + entradas - saidas;
  const entradasPrevistas = abertas.filter((a) => noPeriodo(a.pagamento.vencimento, p)).reduce((s, a) => s + a.aberto, 0);
  const saidasPrevistas = despesas.filter((d) => noPeriodo(d.vencimento, p)).reduce((s, d) => s + despesaAberta(d), 0);
  return { saldoInicial, entradas, saidas, saldoFinal, entradasPrevistas, saidasPrevistas, projecao: saldoFinal + entradasPrevistas - saidasPrevistas };
}

/** Uma linha por mês do período, para os gráficos de evolução. */
export function serieMensal(movs: Movimento[], base: BaseCaixa, meses: Data[]) {
  return meses.map((m) => {
    const p = { de: m, ate: fimDoMes(m) };
    const dele = movs.filter((x) => noPeriodo(x.data, p));
    return {
      mes: m,
      entradas: dele.filter((x) => x.tipo === "entrada").reduce((s, x) => s + x.valor, 0),
      saidas: dele.filter((x) => x.tipo === "saida").reduce((s, x) => s + x.valor, 0),
      saldo: saldoEm(movs, base, somarDias(p.ate, 1)),
    };
  });
}

export interface Resultado {
  receitaBruta: Centavos;
  descontos: Centavos;
  receitaLiquida: Centavos;
  despesas: Centavos;
  taxas: Centavos;
  resultado: Centavos;
  despesasPorCategoria: [string, Centavos][];
}

/** Competência: vendas contadas pela data da venda, despesas pela competência, taxas pela data do recebimento. */
export function resultadoOperacional(vendas: Venda[], despesas: Despesa[], movs: Movimento[], p: Periodo): Resultado {
  const doPeriodo = vendas.filter((v) => vendaContada(v) && noPeriodo(v.data, p));
  const receitaLiquida = doPeriodo.reduce((s, v) => s + totalFinal(v), 0);
  const receitaBruta = doPeriodo.reduce((s, v) => s + subtotal(v.itens) + v.acrescimos + v.frete + v.instalacao, 0);
  const deps = despesas.filter((d) => !d.cancelada && noPeriodo(d.competencia, p));
  const porCat = new Map<string, Centavos>();
  for (const d of deps) porCat.set(d.categoria, (porCat.get(d.categoria) ?? 0) + d.valor);
  const despesasTotal = deps.reduce((s, d) => s + d.valor, 0);
  const taxas = movs.filter((m) => m.origem === "taxa" && noPeriodo(m.data, p)).reduce((s, m) => s + m.valor, 0);
  return {
    receitaBruta, descontos: receitaBruta - receitaLiquida, receitaLiquida, despesas: despesasTotal, taxas,
    resultado: receitaLiquida - despesasTotal - taxas, despesasPorCategoria: [...porCat.entries()].sort((a, b) => b[1] - a[1]),
  };
}
