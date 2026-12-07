import { describe, expect, it } from "vitest";
import { alertasPara } from "./alertas";
import { alertaDoEvento } from "./eventos";
import type { Cliente, Pagamento, Tarefa, Venda } from "@/types/domain";

const venda = { id: "v1", codigo: "V0012", clienteId: "c1", status: "confirmada", itens: [{ id: "i", categoria: "x", descricao: "x", quantidade: 1, unidade: "un", valorUnitario: 1000000, desconto: 0 }], acrescimos: 0, frete: 0, instalacao: 0 } as unknown as Venda;
const cliente = { id: "c1", nome: "Savana", cidade: "Goiânia" } as Cliente;

describe("avisos de lançamento", () => {
  it("nova venda traz cliente, valor e quem lançou; rascunho não avisa", () => {
    const a = alertaDoEvento("vendas", "criado", venda, "Brayan", { cliente })!;
    expect([a.texto, a.detalhe, a.href]).toEqual(["Nova venda V0012", "Savana · R$ 10.000,00 · por Brayan", "/vendas/v1"]);
    expect(alertaDoEvento("vendas", "criado", { ...venda, status: "rascunho" }, "Brayan")).toBeNull();
  });

  it("pagamento só avisa quando entra dinheiro, com o valor do último recebimento", () => {
    const p = { id: "p1", vendaId: "v1", forma: "Pix", recebimentos: [{ id: "r", valor: 250000, em: "2026-12-07", taxa: 0, forma: "Cartão de crédito" }] } as unknown as Pagamento;
    expect(alertaDoEvento("pagamentos", "criado", p, "")).toBeNull();
    expect(alertaDoEvento("pagamentos", "recebido", p, "", { venda, cliente })!.detalhe).toBe("R$ 2.500,00 via Cartão de crédito · Savana");
  });

  it("tarefa nova chega só para os responsáveis (e gestores)", () => {
    const a = alertaDoEvento("tarefas", "criado", { id: "t1", titulo: "Medir deck", responsavel: "Ana", responsaveis: ["Ana"] } as Tarefa, "Brayan")!;
    expect(alertasPara([a], { nome: "Ana", papel: "membro" } as never)).toHaveLength(1);
    expect(alertasPara([a], { nome: "Bia", papel: "membro" } as never)).toHaveLength(0);
  });
});
