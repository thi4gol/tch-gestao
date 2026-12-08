// Estoque: saldo = entradas − saídas manuais ± ajustes − o que foi vendido.
// A baixa das vendas é calculada (não gravada): editar ou cancelar a venda devolve o estoque sozinho.
import type { ItemValor, MovimentoEstoque, ProdutoServico, Venda } from "@/types/domain";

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
  saldo: number;
  baixo: boolean;
}

export function saldoDoProduto(p: ProdutoServico, movimentos: MovimentoEstoque[], vendas: Venda[]): SaldoEstoque {
  const meus = movimentos.filter((m) => m.produtoId === p.id);
  const soma = (t: MovimentoEstoque["tipo"]) => meus.filter((m) => m.tipo === t).reduce((s, m) => s + m.quantidade, 0);
  const vendido = vendas.filter(vendaBaixaEstoque).reduce((s, v) => s + v.itens.filter((i) => itemDoProduto(i, p)).reduce((t, i) => t + (i.quantidade || 0), 0), 0);
  const entradas = soma("entrada"), saidasManuais = soma("saida"), ajustes = soma("ajuste");
  const saldo = arred(entradas - saidasManuais + ajustes - vendido);
  return { produto: p, entradas, saidasManuais, ajustes, vendido, saldo, baixo: p.estoqueMinimo != null && saldo <= p.estoqueMinimo };
}

export const saldosEstoque = (produtos: ProdutoServico[], movimentos: MovimentoEstoque[], vendas: Venda[]) =>
  produtos.filter((p) => p.controlaEstoque).map((p) => saldoDoProduto(p, movimentos, vendas));

/** Histórico de um produto: movimentos manuais e baixas de vendas, mais recentes primeiro. */
export function extratoDoProduto(p: ProdutoServico, movimentos: MovimentoEstoque[], vendas: Venda[]) {
  const linhas = [
    ...movimentos.filter((m) => m.produtoId === p.id).map((m) => ({ data: m.data, texto: m.tipo === "entrada" ? "Entrada" : m.tipo === "saida" ? "Saída" : "Ajuste de inventário", detalhe: [m.motivo, m.responsavel].filter(Boolean).join(" · "), quantidade: m.tipo === "saida" ? -m.quantidade : m.quantidade, movimentoId: m.id as string | undefined, vendaId: undefined as string | undefined })),
    ...vendas.filter(vendaBaixaEstoque).flatMap((v) => {
      const q = v.itens.filter((i) => itemDoProduto(i, p)).reduce((t, i) => t + (i.quantidade || 0), 0);
      return q ? [{ data: v.data, texto: `Venda ${v.codigo}`, detalhe: "", quantidade: -q, movimentoId: undefined, vendaId: v.id }] : [];
    }),
  ];
  return linhas.sort((a, b) => b.data.localeCompare(a.data));
}

const arred = (n: number) => Math.round(n * 1000) / 1000;
