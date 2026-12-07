// Regras de negócio puras: sem React nem armazenamento, para testar e reaproveitar no backend.
import type { Centavos, CustosEmpreitada, Data, Despesa, Empreitada, ItemValor, Pagamento, Recebimento, StatusFinanceiro, Valores, Venda } from "@/types/domain";
import { fimDoMes, inicioDoMes, somarDias, somarMeses } from "./format";

/** Quantidade pode ter até 3 casas (m², m); o resultado volta a ser centavo inteiro. */
export function totalItem(i: Pick<ItemValor, "quantidade" | "valorUnitario" | "desconto">): Centavos {
  const milesimos = Math.round(i.quantidade * 1000);
  return Math.max(0, Math.round((milesimos * i.valorUnitario) / 1000) - i.desconto);
}

export function subtotal(itens: ItemValor[]): Centavos {
  return itens.reduce((s, i) => s + Math.round((Math.round(i.quantidade * 1000) * i.valorUnitario) / 1000), 0);
}

export const descontoTotal = (itens: ItemValor[]): Centavos => itens.reduce((s, i) => s + i.desconto, 0);

export function totalFinal(v: Valores): Centavos {
  return v.itens.reduce((s, i) => s + totalItem(i), 0) + v.acrescimos + v.frete + v.instalacao;
}

export const custoEstimado = (itens: ItemValor[]): Centavos => itens.reduce((s, i) => s + (i.custoEstimado ?? 0), 0);

/** Só estas situações contam como venda. Rascunho, negociação e cancelada ficam fora dos totais. */
const CONTADAS: Venda["status"][] = ["confirmada", "producao", "pronta", "entregue"];
export const vendaContada = (v: Pick<Venda, "status">): boolean => CONTADAS.includes(v.status);

export const valorRecebido = (p: Pagamento): Centavos => (p.estornado ? 0 : p.valorRecebido);
/** O que a parcela vale de fato: previsto + multa/juros − desconto concedido. */
export const devido = (p: Pick<Pagamento, "valor" | "juros" | "desconto">): Centavos => p.valor + (p.juros ?? 0) - (p.desconto ?? 0);
export const emAberto = (p: Pagamento): Centavos => (p.estornado ? 0 : Math.max(0, devido(p) - p.valorRecebido));
export const pagamentoVencido = (p: Pagamento, dia: Data): boolean => emAberto(p) > 0 && p.vencimento < dia;

export interface ResumoFinanceiro {
  contratado: Centavos;
  recebido: Centavos;
  saldo: Centavos;
  vencido: Centavos;
  credito: Centavos;
  status: StatusFinanceiro;
}

export function resumoFinanceiro(v: Venda, pagamentos: Pagamento[], dia: Data): ResumoFinanceiro {
  const dela = pagamentos.filter((p) => p.vendaId === v.id);
  const contratado = totalFinal(v);
  const recebido = dela.reduce((s, p) => s + valorRecebido(p), 0);
  // Juros e descontos de parcela mudam o que o cliente deve, sem alterar o valor da venda.
  const ajustes = dela.filter((p) => !p.estornado).reduce((s, p) => s + (p.juros ?? 0) - (p.desconto ?? 0), 0);
  const saldo = Math.max(0, contratado + ajustes - recebido);
  const vencido = dela.filter((p) => pagamentoVencido(p, dia)).reduce((s, p) => s + emAberto(p), 0);
  let status: StatusFinanceiro = "nao_pago";
  if (dela.some((p) => p.estornado) && recebido === 0) status = "reembolsado";
  else if (contratado > 0 && saldo === 0) status = "pago";
  else if (vencido > 0) status = "vencido";
  else if (recebido > 0) status = "parcial";
  return { contratado, recebido, saldo, vencido, credito: Math.max(0, recebido - contratado - ajustes), status };
}

/** null = pode receber. Acima do saldo, ou repetindo um recebimento já lançado, exige ajuste explícito. */
export function validarRecebimento(valor: Centavos, saldo: Centavos, ajuste: boolean, repetido?: { existentes: Recebimento[]; em: Data }): string | null {
  if (valor <= 0) return "Informe um valor maior que zero.";
  if (valor > saldo && !ajuste) return "O valor ultrapassa o saldo da venda. Marque como crédito ou ajuste para continuar.";
  if (repetido && !ajuste && repetido.existentes.some((r) => r.valor === valor && r.em === repetido.em)) {
    return "Já existe um recebimento deste valor nesta data para esta parcela. Se for outro pagamento, marque o ajuste para confirmar.";
  }
  return null;
}

/** Acrescenta um recebimento mantendo `valorRecebido` igual à soma: a única forma de dinheiro entrar numa parcela. */
export function comRecebimento(p: Pagamento, r: Recebimento): Pick<Pagamento, "recebimentos" | "valorRecebido" | "recebidoEm"> {
  const recebimentos = [...p.recebimentos, r];
  return { recebimentos, valorRecebido: recebimentos.reduce((s, x) => s + x.valor, 0), recebidoEm: r.em };
}

/** Divide sem perder centavos: a diferença de arredondamento fica nas primeiras parcelas. */
export function dividirParcelas(total: Centavos, n: number): Centavos[] {
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

/** No cartão de crédito quem parcela é a operadora: para a TCH a venda entra inteira, numa cobrança só. */
export const cartaoDeCredito = (forma?: string): boolean => !!forma?.startsWith("Cartão de crédito");

/** Parcelas previstas a partir de uma condição (entrada + n parcelas mensais). A entrada vence no dia. */
export function parcelasDeCondicao(total: Centavos, c: { entrada?: Centavos; parcelas?: number; formaPagamento?: string }, d: Data): { valor: Centavos; vencimento: Data }[] {
  const entrada = Math.min(Math.max(0, c.entrada ?? 0), total);
  const resto = total - entrada;
  const lista = entrada > 0 ? [{ valor: entrada, vencimento: d }] : [];
  if (resto > 0) dividirParcelas(resto, cartaoDeCredito(c.formaPagamento) ? 1 : Math.max(1, c.parcelas ?? 1)).forEach((valor, i) => lista.push({ valor, vencimento: somarDias(d, 30 * (entrada > 0 ? i + 1 : i)) }));
  return lista;
}

/** Parte da venda que vira serviço: itens da categoria Serviços mais a instalação. */
export const valorDeServicos = (v: Pick<Valores, "itens" | "instalacao">): Centavos =>
  v.itens.filter((i) => i.categoria === "Serviços").reduce((s, i) => s + totalItem(i), 0) + v.instalacao;

/** Mudar a situação da empreitada registra início e conclusão reais, se ainda vazios. */
export function datasReais(status: string, e: { inicioReal?: Data; fimReal?: Data }, d: Data): { inicioReal?: Data; fimReal?: Data } {
  return {
    inicioReal: e.inicioReal || (status === "andamento" || status === "concluida" ? d : undefined),
    fimReal: e.fimReal || (status === "concluida" ? d : undefined),
  };
}

export interface Periodo {
  de: Data;
  ate: Data;
}

export const noPeriodo = (d: Data | undefined, p: Periodo): boolean => !!d && d >= p.de && d <= p.ate;

/** Soma a meta dos meses inteiros dentro do período. Sem mês inteiro não há meta comparável. */
export function metaDoPeriodo(p: Periodo, metaMensal: Centavos): Centavos | null {
  let meses = 0;
  for (let m = inicioDoMes(p.de); m <= p.ate; m = somarMeses(m, 1)) {
    if (m >= p.de && fimDoMes(m) <= p.ate) meses++;
  }
  return meses > 0 ? meses * metaMensal : null;
}

export interface Indicadores {
  vendasConfirmadas: Centavos;
  quantidade: number;
  meta: Centavos | null;
  /** Em décimos de ponto percentual, para não formatar a partir de float. */
  percentualDecimos: number | null;
  recebidoPeriodo: Centavos;
  saldoReceber: Centavos;
  ticketMedio: Centavos | null;
}

export function indicadores(vendas: Venda[], pagamentos: Pagamento[], p: Periodo, metaMensal: Centavos, dia: Data): Indicadores {
  const contadas = vendas.filter(vendaContada);
  const doPeriodo = contadas.filter((v) => noPeriodo(v.data, p));
  const vendasConfirmadas = doPeriodo.reduce((s, v) => s + totalFinal(v), 0);
  const meta = metaDoPeriodo(p, metaMensal);
  return {
    vendasConfirmadas,
    quantidade: doPeriodo.length,
    meta,
    percentualDecimos: meta ? Math.round((vendasConfirmadas * 1000) / meta) : null,
    // Recebido é regime de caixa: conta cada recebimento pela própria data, menos estornos no período.
    // Vale para qualquer venda (um sinal na negociação também é dinheiro que entrou), como no fluxo de caixa.
    recebidoPeriodo: recebidoNoPeriodo(pagamentos, p),
    saldoReceber: contadas.reduce((s, v) => s + resumoFinanceiro(v, pagamentos, dia).saldo, 0),
    ticketMedio: doPeriodo.length ? Math.round(vendasConfirmadas / doPeriodo.length) : null,
  };
}

export function recebidoNoPeriodo(pagamentos: Pagamento[], p: Periodo): Centavos {
  return pagamentos.reduce((s, x) => {
    const entrou = x.recebimentos.filter((r) => noPeriodo(r.em, p)).reduce((t, r) => t + r.valor, 0);
    const saiu = x.estornado && noPeriodo(x.estornadoEm, p) ? x.valorRecebido : 0;
    return s + entrou - saiu;
  }, 0);
}

export const custoTotal = (c: CustosEmpreitada): Centavos => c.maoDeObra + c.materiais + c.deslocamento + c.outras;

/** Em que linha de custo da empreitada entra cada categoria de conta a pagar. */
const LINHA_DE_CUSTO: Record<string, keyof CustosEmpreitada> = {
  Equipe: "maoDeObra", "Instalações": "maoDeObra", Comissões: "maoDeObra",
  Fornecedores: "materiais", "Compras de produtos": "materiais",
  Fretes: "deslocamento",
};

/**
 * Custo realizado = contas a pagar vinculadas (pela competência, canceladas fora) + o que foi
 * lançado à mão na empreitada, que vira ajuste para custos fora do financeiro.
 */
export function custosRealizados(e: Pick<Empreitada, "id" | "realizado">, despesas: Despesa[]): CustosEmpreitada {
  const r = { ...e.realizado };
  for (const d of despesas) if (d.empreitadaId === e.id && !d.cancelada) r[LINHA_DE_CUSTO[d.categoria] ?? "outras"] += d.valor;
  return r;
}

/** Taxa padrão da operadora para a forma, ou null se não houver taxa configurada. */
export function taxaPadrao(valor: Centavos, forma: string, taxas?: Record<string, number>): Centavos | null {
  const bps = taxas?.[forma];
  return bps === undefined ? null : Math.round((valor * bps) / 10000);
}

export const formatarDecimos = (d: number): string => `${(d / 10).toFixed(1).replace(".", ",")}%`;

/** Compromissos na mesma data com horários que se sobrepõem. */
export function conflitos<T extends { id: string; data: Data; inicio: string; fim: string; status: string }>(
  novo: Pick<T, "data" | "inicio" | "fim"> & { id?: string },
  todos: T[],
): T[] {
  return todos.filter((c) => c.id !== novo.id && c.status !== "cancelado" && c.data === novo.data && novo.inicio < c.fim && c.inicio < novo.fim);
}
