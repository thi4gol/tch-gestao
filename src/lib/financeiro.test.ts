import { describe, expect, it } from "vitest";
import type { Despesa, Pagamento, Recebimento, Venda } from "@/types/domain";
import { comRecebimento, dividirParcelas, emAberto, recebidoNoPeriodo, resumoFinanceiro, validarRecebimento } from "./calc";
import { contasAReceber, despesaAberta, faixasAtraso, fluxoDeCaixa, movimentos, resultadoOperacional, situacaoDespesa, validarPagamentoDespesa } from "./financeiro";

const base = { criadoEm: "", atualizadoEm: "" };
const venda = (id: string, status: Venda["status"], valor: number, data = "2026-11-02", desconto = 0): Venda => ({
  ...base, id, codigo: id.toUpperCase(), clienteId: "c", tipo: "produto", data, status, responsavel: "B", acrescimos: 0, frete: 0, instalacao: 0,
  itens: [{ id: "i", categoria: "Saunas", descricao: "Item", quantidade: 1, unidade: "un", valorUnitario: valor, desconto }],
});
const parcela = (id: string, vendaId: string, valor: number, vencimento: string, extra: Partial<Pagamento> = {}): Pagamento => ({
  ...base, id, vendaId, forma: "Pix", valor, vencimento, valorRecebido: 0, recebimentos: [], historico: [], ...extra,
});
const receber = (p: Pagamento, valor: number, em: string, taxa = 0): Pagamento => ({ ...p, ...comRecebimento(p, { id: `${p.id}-${em}-${valor}`, valor, em, taxa }) });
const despesa = (id: string, valor: number, vencimento: string, extra: Partial<Despesa> = {}): Despesa => ({
  ...base, id, codigo: id, descricao: "Conta", categoria: "Aluguel", valor, competencia: vencimento, vencimento, valorPago: 0, responsavel: "B", historico: [], ...extra,
});
const novembro = { de: "2026-11-01", ate: "2026-11-30" };
const dia = "2026-11-15";

describe("vendas e parcelas", () => {
  it("venda paga integralmente fica quitada e entra uma vez no caixa", () => {
    const v = venda("v1", "confirmada", 100000);
    const p = receber(parcela("p", "v1", 100000, "2026-11-05"), 100000, "2026-11-05");
    expect(resumoFinanceiro(v, [p], dia)).toMatchObject({ saldo: 0, status: "pago" });
    expect(movimentos([v], [p], []).filter((m) => m.tipo === "entrada").reduce((s, m) => s + m.valor, 0)).toBe(100000);
  });

  it("venda em dez parcelas: cronograma soma o total e cada parcela é quitada à parte", () => {
    const v = venda("v1", "confirmada", 1000001);
    const valores = dividirParcelas(1000001, 10);
    expect(valores.reduce((a, b) => a + b)).toBe(1000001);
    let ps = valores.map((x, i) => parcela(`p${i}`, "v1", x, `2026-${String(11 + Math.floor(i / 2)).padStart(2, "0")}-10`));
    ps = ps.map((p, i) => (i < 3 ? receber(p, p.valor, p.vencimento) : p));
    const abertas = contasAReceber([v], ps, dia);
    expect(abertas.map((a) => a.numero)).toContain("10/10");
    expect(abertas.filter((a) => a.aberto === 0)).toHaveLength(3);
    expect(resumoFinanceiro(v, ps, dia).saldo).toBe(1000001 - valores[0] - valores[1] - valores[2]);
  });

  it("pagamentos parciais em datas diferentes contam cada um no próprio período", () => {
    let p = parcela("p", "v1", 100000, "2026-10-20");
    p = receber(p, 30000, "2026-10-25");
    p = receber(p, 50000, "2026-11-03");
    expect(p.valorRecebido).toBe(80000);
    expect(emAberto(p)).toBe(20000);
    expect(recebidoNoPeriodo([p], novembro)).toBe(50000);
    expect(recebidoNoPeriodo([p], { de: "2026-10-01", ate: "2026-10-31" })).toBe(30000);
  });

  it("parcela atrasada aparece com dias de atraso e na faixa certa", () => {
    const v = venda("v1", "confirmada", 100000);
    const abertas = contasAReceber([v], [parcela("p", "v1", 100000, "2026-10-01")], dia);
    expect(abertas[0].diasAtraso).toBe(45);
    expect(faixasAtraso(abertas)[1]).toMatchObject({ quantidade: 1, valor: 100000 });
    expect(resumoFinanceiro(v, [parcela("p", "v1", 100000, "2026-10-01")], dia).status).toBe("vencido");
  });

  it("venda cancelada sai de contas a receber e do resultado", () => {
    const v = venda("v1", "cancelada", 100000);
    expect(contasAReceber([v], [parcela("p", "v1", 100000, "2026-10-01")], dia)).toHaveLength(0);
    expect(resultadoOperacional([v], [], [], novembro).receitaLiquida).toBe(0);
  });

  it("reembolso gera saída na data do estorno e zera o recebido", () => {
    const v = venda("v1", "confirmada", 100000);
    const p = { ...receber(parcela("p", "v1", 100000, "2026-11-02"), 100000, "2026-11-02"), estornado: true, estornadoEm: "2026-11-10" };
    const movs = movimentos([v], [p], []);
    expect(movs.find((m) => m.origem === "estorno")).toMatchObject({ valor: 100000, data: "2026-11-10" });
    expect(recebidoNoPeriodo([p], novembro)).toBe(0);
    expect(resumoFinanceiro(v, [p], dia).status).toBe("reembolsado");
  });

  it("juros aumentam e desconto reduz o que o cliente deve, sem mudar o valor da venda", () => {
    const v = venda("v1", "confirmada", 100000);
    const p = parcela("p", "v1", 100000, "2026-10-01", { juros: 2000, desconto: 500 });
    expect(emAberto(p)).toBe(101500);
    expect(resumoFinanceiro(v, [p], dia)).toMatchObject({ contratado: 100000, saldo: 101500 });
  });

  it("taxa de cartão vira saída separada: bruto, taxa e líquido conferem", () => {
    const v = venda("v1", "confirmada", 100000);
    const p = receber(parcela("p", "v1", 100000, "2026-11-02"), 100000, "2026-11-02", 3500);
    const movs = movimentos([v], [p], []);
    const entrada = movs.filter((m) => m.tipo === "entrada").reduce((s, m) => s + m.valor, 0);
    const taxa = movs.filter((m) => m.origem === "taxa").reduce((s, m) => s + m.valor, 0);
    expect([entrada, taxa, entrada - taxa]).toEqual([100000, 3500, 96500]);
    expect(resultadoOperacional([v], [], movs, novembro)).toMatchObject({ taxas: 3500, resultado: 96500 });
  });

  it("bloqueia recebimento repetido no mesmo dia e valor sem confirmação", () => {
    const existentes: Recebimento[] = [{ id: "r", valor: 5000, em: "2026-11-02", taxa: 0 }];
    expect(validarRecebimento(5000, 100000, false, { existentes, em: "2026-11-02" })).toMatch(/Já existe/);
    expect(validarRecebimento(5000, 100000, true, { existentes, em: "2026-11-02" })).toBeNull();
    expect(validarRecebimento(5000, 100000, false, { existentes, em: "2026-11-03" })).toBeNull();
  });
});

describe("despesas e caixa", () => {
  it("despesa pendente é prevista, paga vira saída; cancelada some", () => {
    const pendente = despesa("d1", 40000, "2026-11-20");
    const paga = despesa("d2", 25000, "2026-11-05", { valorPago: 25000, pagoEm: "2026-11-05" });
    const cancelada = despesa("d3", 99999, "2026-11-05", { cancelada: true, valorPago: 99999, pagoEm: "2026-11-05" });
    expect(situacaoDespesa(pendente, dia).texto).toBe("A pagar");
    expect(situacaoDespesa(paga, dia).texto).toBe("Paga");
    expect(despesaAberta(cancelada)).toBe(0);
    const movs = movimentos([], [], [pendente, paga, cancelada]);
    expect(movs).toHaveLength(1);
    expect(validarPagamentoDespesa(50000, despesaAberta(pendente), false)).toMatch(/ultrapassa/);
  });

  it("fluxo de caixa: saldo inicial + entradas − saídas, e projeção separada", () => {
    const v = venda("v1", "confirmada", 300000, "2026-10-20");
    const pagas = [receber(parcela("p1", "v1", 100000, "2026-10-20"), 100000, "2026-10-20"), receber(parcela("p2", "v1", 100000, "2026-11-05"), 100000, "2026-11-05")];
    const ps = [...pagas, parcela("p3", "v1", 100000, "2026-11-25")];
    const desp = [despesa("d1", 30000, "2026-11-06", { valorPago: 30000, pagoEm: "2026-11-06" }), despesa("d2", 20000, "2026-11-28")];
    const movs = movimentos([v], ps, desp);
    const caixa = fluxoDeCaixa(movs, contasAReceber([v], ps, dia), desp, { saldoInicial: 50000, saldoInicialEm: "2026-10-01" }, novembro);
    expect(caixa).toEqual({
      saldoInicial: 150000, entradas: 100000, saidas: 30000, saldoFinal: 220000,
      entradasPrevistas: 100000, saidasPrevistas: 20000, projecao: 300000,
    });
  });

  it("resultado operacional usa competência e não confunde com caixa", () => {
    const v = venda("v1", "confirmada", 100000, "2026-11-02", 10000);
    const desp = [despesa("d1", 30000, "2026-12-10", { competencia: "2026-11-01" }), despesa("d2", 5000, "2026-11-10", { competencia: "2026-10-01" })];
    const r = resultadoOperacional([v], desp, [], novembro);
    expect(r).toMatchObject({ receitaBruta: 100000, descontos: 10000, receitaLiquida: 90000, despesas: 30000, resultado: 60000 });
  });
});
