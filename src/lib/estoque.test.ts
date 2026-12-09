import { describe, expect, it } from "vitest";
import { saldoDoProduto } from "./estoque";
import type { MovimentoEstoque, ProdutoServico, Venda } from "@/types/domain";

const base = { criadoEm: "", atualizadoEm: "" };
const prod = { ...base, id: "p1", nome: "Banheira Ravena", codigo: "BAN-RAV", categoria: "Banheiras", unidade: "un", precoReferencia: 100, precoAprovado: true, controlaEstoque: true, estoqueMinimo: 2 } as ProdutoServico;
const mov = (tipo: MovimentoEstoque["tipo"], quantidade: number) => ({ ...base, id: tipo + quantidade, produtoId: "p1", tipo, quantidade, data: "2026-12-01", responsavel: "X" }) as MovimentoEstoque;
const venda = (status: Venda["status"], itens: Partial<Venda["itens"][number]>[]) => ({ ...base, id: status, codigo: "V", status, data: "2026-12-02", itens }) as unknown as Venda;

describe("estoque", () => {
  it("entradas, saídas, ajustes e baixa das vendas confirmadas", () => {
    const s = saldoDoProduto(prod, [mov("entrada", 10), mov("saida", 1), mov("ajuste", -1)], [
      venda("confirmada", [{ produtoId: "p1", quantidade: 3 }]),
      venda("entregue", [{ codigo: "ban-rav", descricao: "x", quantidade: 1 }]),
      venda("cancelada", [{ produtoId: "p1", quantidade: 5 }]),
      venda("negociacao", [{ produtoId: "p1", quantidade: 5 }]),
    ]);
    expect(s).toMatchObject({ vendido: 4, saldo: 4, baixo: false });
  });
  it("notas de compra com itens entram no estoque; canceladas não", () => {
    const nota = (cancelada: boolean) => ({ id: String(cancelada), codigo: "D", cancelada, itens: [{ produtoId: "p1", quantidade: 4, valorUnitario: 10 }] }) as never;
    expect(saldoDoProduto(prod, [], [], [nota(false), nota(true)])).toMatchObject({ comprado: 4, saldo: 4 });
  });
  it("avisa quando chega no mínimo", () => {
    expect(saldoDoProduto(prod, [mov("entrada", 2)], []).baixo).toBe(true);
  });
});
