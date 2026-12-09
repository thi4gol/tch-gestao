// Estoque: saldo = entradas − saídas manuais ± ajustes − o que foi vendido.
// A baixa das vendas é calculada (não gravada): editar ou cancelar a venda devolve o estoque sozinho.
import type { Despesa, ItemValor, MovimentoEstoque, ProdutoServico, Venda } from "@/types/domain";

/** Vendas que tiram do estoque: a partir de confirmada (rascunho, negociação e cancelada não contam). */
export const vendaBaixaEstoque = (v: Venda) => v.status !== "rascunho" && v.status !== "negociacao" && v.status !== "cancelada";

const norm = (s?: string) => (s ?? "").trim().toLowerCase();

/** O item da venda é deste produto? Pelo vínculo do catálogo; em itens antigos, pelo código ou pelo nome. */
export function itemDoProduto(i: ItemValor, p: ProdutoServico): boolean {
  if (i.produtoId) return i.produtoId === p.id;
  if (i.codigo && p.codigo) return norm(i.codigo) === norm(p.codigo);
  return norm(i.descricao) === norm(p.nome);
}

export interface SaldoEstoque {
  produto: ProdutoServico;
  entradas: number;
  saidasManuais: number;
  ajustes: number;
  vendido: number;
  /** Entradas pelas notas de compra (contas a pagar com itens). */
  comprado: number;
  saldo: number;
  baixo: boolean;
}

const qtdNaNota = (d: Despesa, p: ProdutoServico) => (d.cancelada ? 0 : (d.itens ?? []).filter((i) => i.produtoId === p.id).reduce((t, i) => t + (i.quantidade || 0), 0));

export function saldoDoProduto(p: ProdutoServico, movimentos: MovimentoEstoque[], vendas: Venda[], despesas: Despesa[] = []): SaldoEstoque {
  const meus = movimentos.filter((m) => m.produtoId === p.id);
  const soma = (t: MovimentoEstoque["tipo"]) => meus.filter((m) => m.tipo === t).reduce((s, m) => s + m.quantidade, 0);
  const vendido = vendas.filter(vendaBaixaEstoque).reduce((s, v) => s + v.itens.filter((i) => itemDoProduto(i, p)).reduce((t, i) => t + (i.quantidade || 0), 0), 0);
  const entradas = soma("entrada"), saidasManuais = soma("saida"), ajustes = soma("ajuste");
  const comprado = despesas.reduce((t, d) => t + qtdNaNota(d, p), 0);
  const saldo = arred(entradas + comprado - saidasManuais + ajustes - vendido);
  return { produto: p, entradas, saidasManuais, ajustes, vendido, comprado, saldo, baixo: p.estoqueMinimo != null && saldo <= p.estoqueMinimo };
}

export const saldosEstoque = (produtos: ProdutoServico[], movimentos: MovimentoEstoque[], vendas: Venda[], despesas: Despesa[] = []) =>
  produtos.filter((p) => p.controlaEstoque).map((p) => saldoDoProduto(p, movimentos, vendas, despesas));

/** Histórico de um produto: movimentos manuais e baixas de vendas, mais recentes primeiro. */
export function extratoDoProduto(p: ProdutoServico, movimentos: MovimentoEstoque[], vendas: Venda[], despesas: Despesa[] = []) {
  const linhas = [
    ...movimentos.filter((m) => m.produtoId === p.id).map((m) => ({ data: m.data, texto: m.tipo === "entrada" ? "Entrada" : m.tipo === "saida" ? "Saída" : "Ajuste de inventário", detalhe: [m.motivo, m.responsavel].filter(Boolean).join(" · "), quantidade: m.tipo === "saida" ? -m.quantidade : m.quantidade, movimentoId: m.id as string | undefined, vendaId: undefined as string | undefined })),
    ...vendas.filter(vendaBaixaEstoque).flatMap((v) => {
      const q = v.itens.filter((i) => itemDoProduto(i, p)).reduce((t, i) => t + (i.quantidade || 0), 0);
      return q ? [{ data: v.data, texto: `Venda ${v.codigo}`, detalhe: "", quantidade: -q, movimentoId: undefined, vendaId: v.id as string | undefined }] : [];
    }),
    ...despesas.flatMap((d) => {
      const q = qtdNaNota(d, p);
      return q ? [{ data: d.competencia, texto: `Compra ${d.codigo}`, detalhe: [d.numeroNota && `NF ${d.numeroNota}`, d.fornecedor].filter(Boolean).join(" · "), quantidade: q, movimentoId: undefined, vendaId: undefined }] : [];
    }),
  ];
  return linhas.sort((a, b) => b.data.localeCompare(a.data));
}

const arred = (n: number) => Math.round(n * 1000) / 1000;
