import { describe, expect, it } from "vitest";
import type { Despesa, Pagamento, Venda } from "@/types/domain";
import { conflitos, dividirParcelas, indicadores, metaDoPeriodo, resumoFinanceiro, totalFinal, totalItem, validarRecebimento, custosRealizados, datasReais, parcelasDeCondicao, taxaPadrao } from "./calc";
import { documentoValido, formatarBRL, gradeDoMes, lerBRL, mascaraTelefone } from "./format";
import { celulaCsv } from "@/features/relatorios/exportar";
import { clienteSchema, compromissoSchema, vendaConfirmacaoSchema } from "@/features/schemas";
import { pessoaDe } from "@/features/clientes/ClientesPage";

const base = { id: "x", criadoEm: "", atualizadoEm: "" };
const item = (valorUnitario: number, desconto = 0, quantidade = 1) => ({ id: "i", categoria: "Saunas", descricao: "Item", quantidade, unidade: "un", valorUnitario, desconto });
const venda = (id: string, status: Venda["status"], valor: number, data = "2026-11-10"): Venda => ({
  ...base, id, codigo: id, clienteId: "c", tipo: "produto", data, status, responsavel: "B", itens: [item(valor)], acrescimos: 0, frete: 0, instalacao: 0,
});
const pag = (id: string, vendaId: string, valor: number, recebido = 0, recebidoEm?: string, vencimento = "2026-11-20"): Pagamento => ({
  ...base, id, vendaId, forma: "Pix", valor, vencimento, valorRecebido: recebido, recebidoEm, historico: [],
  recebimentos: recebido > 0 ? [{ id: `${id}-r`, valor: recebido, em: recebidoEm ?? vencimento, taxa: 0 }] : [],
});
const novembro = { de: "2026-11-01", ate: "2026-11-30" };

describe("dinheiro", () => {
  it("lê valores brasileiros sem erro de ponto flutuante", () => {
    expect(lerBRL("1.234,56")).toBe(123456);
    expect(lerBRL("R$ 0,07")).toBe(7);
    expect(lerBRL("1234.5")).toBe(123450);
    expect(lerBRL("1.000")).toBe(100000);
    expect(lerBRL("19,99")).toBe(1999);
    expect(lerBRL("")).toBeNull();
    expect(formatarBRL(123456)).toBe("R$ 1.234,56");
  });

  it("calcula item com quantidade decimal e desconto em centavos exatos", () => {
    expect(totalItem(item(1999, 0, 3))).toBe(5997);
    expect(totalItem(item(1000, 100, 2.5))).toBe(2400);
    expect(totalItem(item(100, 500))).toBe(0);
  });

  it("soma acréscimos, frete e instalação ao total", () => {
    expect(totalFinal({ itens: [item(10000, 1000)], acrescimos: 100, frete: 200, instalacao: 300 })).toBe(9600);
  });

  it("divide parcelas sem perder centavo", () => {
    expect(dividirParcelas(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(dividirParcelas(10000, 3).reduce((a, b) => a + b)).toBe(10000);
  });
});

describe("financeiro", () => {
  it("permite múltiplos pagamentos parciais e calcula saldo", () => {
    const v = venda("v", "confirmada", 100000);
    const r = resumoFinanceiro(v, [pag("a", "v", 40000, 40000, "2026-11-02"), pag("b", "v", 60000, 10000, "2026-11-03")], "2026-11-05");
    expect(r).toMatchObject({ contratado: 100000, recebido: 50000, saldo: 50000, vencido: 0, status: "parcial" });
  });

  it("separa vencido de saldo e identifica pago", () => {
    const v = venda("v", "confirmada", 100000);
    expect(resumoFinanceiro(v, [pag("a", "v", 100000, 0, undefined, "2026-11-01")], "2026-11-05")).toMatchObject({ vencido: 100000, status: "vencido" });
    expect(resumoFinanceiro(v, [pag("a", "v", 100000, 100000, "2026-11-01")], "2026-11-05").status).toBe("pago");
  });

  it("informar uma parcela prevista não conta como recebido", () => {
    expect(resumoFinanceiro(venda("v", "confirmada", 1000), [pag("a", "v", 1000)], "2026-11-05").recebido).toBe(0);
  });

  it("estorno deixa de contar como recebido", () => {
    const p = { ...pag("a", "v", 1000, 1000, "2026-11-01"), estornado: true };
    expect(resumoFinanceiro(venda("v", "confirmada", 1000), [p], "2026-11-05")).toMatchObject({ recebido: 0, status: "reembolsado" });
  });

  it("bloqueia recebimento acima do saldo sem ajuste explícito", () => {
    expect(validarRecebimento(2000, 1000, false)).toMatch(/ultrapassa/);
    expect(validarRecebimento(2000, 1000, true)).toBeNull();
    expect(validarRecebimento(0, 1000, false)).toMatch(/maior que zero/);
    const r = resumoFinanceiro(venda("v", "confirmada", 1000), [pag("a", "v", 2000, 2000, "2026-11-01")], "2026-11-05");
    expect(r.credito).toBe(1000);
  });
});

describe("indicadores", () => {
  const vendas = [venda("a", "confirmada", 100000), venda("b", "entregue", 50000), venda("c", "negociacao", 999999), venda("d", "rascunho", 999999), venda("e", "cancelada", 999999), venda("f", "confirmada", 70000, "2026-10-10")];

  it("não conta negociação, rascunho nem cancelada, e não duplica valores", () => {
    const pags = [pag("p", "a", 50000, 50000, "2026-11-05"), pag("q", "c", 999999, 999999, "2026-11-05"), pag("r", "f", 70000, 70000, "2026-11-06")];
    const r = indicadores(vendas, pags, novembro, 200000, "2026-11-15");
    expect(r.vendasConfirmadas).toBe(150000);
    expect(r.quantidade).toBe(2);
    expect(r.ticketMedio).toBe(75000);
    expect(r.percentualDecimos).toBe(750);
    // Caixa não depende da situação da venda: o sinal recebido na negociação também entrou.
    expect(r.recebidoPeriodo).toBe(50000 + 999999 + 70000);
    expect(r.saldoReceber).toBe(100000);
  });

  it("sem vendas, ticket fica vazio em vez de zero", () => {
    expect(indicadores([], [], novembro, 200000, "2026-11-15").ticketMedio).toBeNull();
  });

  it("meta só existe para meses inteiros no período", () => {
    expect(metaDoPeriodo(novembro, 100)).toBe(100);
    expect(metaDoPeriodo({ de: "2026-10-01", ate: "2026-11-30" }, 100)).toBe(200);
    expect(metaDoPeriodo({ de: "2026-11-03", ate: "2026-11-20" }, 100)).toBeNull();
  });
});

describe("agenda e formatos", () => {
  const c = { id: "1", data: "2026-11-05", inicio: "10:00", fim: "11:00", status: "agendado" };
  it("detecta conflito de horário, ignorando cancelados e horários contíguos", () => {
    expect(conflitos({ data: "2026-11-05", inicio: "10:30", fim: "12:00" }, [c])).toHaveLength(1);
    expect(conflitos({ data: "2026-11-05", inicio: "11:00", fim: "12:00" }, [c])).toHaveLength(0);
    expect(conflitos({ data: "2026-11-05", inicio: "10:30", fim: "12:00" }, [{ ...c, status: "cancelado" }])).toHaveLength(0);
    expect(conflitos({ id: "1", data: "2026-11-05", inicio: "10:30", fim: "12:00" }, [c])).toHaveLength(0);
  });

  it("monta a grade do mês em semanas inteiras", () => {
    const g = gradeDoMes("2026-11-15");
    expect(g[0]).toBe("2026-11-01");
    expect(g.length % 7).toBe(0);
    expect(g).toContain("2026-11-30");
  });

  it("valida CPF/CNPJ e aplica máscara", () => {
    expect(documentoValido("529.982.247-25")).toBe(true);
    expect(documentoValido("111.111.111-11")).toBe(false);
    expect(documentoValido("11.222.333/0001-81")).toBe(true);
    expect(mascaraTelefone("21999998888")).toBe("(21) 99999-8888");
  });

  it("neutraliza fórmulas em células de CSV", () => {
    expect(celulaCsv("=SOMA(A1)")).toBe(`"'=SOMA(A1)"`);
    expect(celulaCsv('a"b')).toBe('"a""b"');
  });
});

describe("formulários", () => {
  it("cliente exige nome e documento válido quando informado", () => {
    expect(clienteSchema.safeParse({ pessoa: "fisica", nome: "", tipo: "Outro" }).success).toBe(false);
    expect(clienteSchema.safeParse({ pessoa: "fisica", nome: "A", tipo: "Outro", documento: "123" }).success).toBe(false);
    expect(clienteSchema.safeParse({ pessoa: "fisica", nome: "A", tipo: "Outro" }).success).toBe(true);
  });

  it("venda só confirma com cliente, data e item válido", () => {
    expect(vendaConfirmacaoSchema.safeParse({ clienteId: "", data: "2026-11-01", itens: [] }).success).toBe(false);
    expect(vendaConfirmacaoSchema.safeParse({ clienteId: "c", data: "2026-11-01", itens: [item(100, 500)] }).success).toBe(false);
    expect(vendaConfirmacaoSchema.safeParse({ clienteId: "c", data: "2026-11-01", itens: [item(100, 50)] }).success).toBe(true);
  });

  it("compromisso exige término após início e resultado para concluir", () => {
    const v = { titulo: "A", tipo: "reuniao", data: "2026-11-05", inicio: "10:00", fim: "11:00", responsavel: "B", status: "agendado" };
    expect(compromissoSchema.safeParse(v).success).toBe(true);
    expect(compromissoSchema.safeParse({ ...v, fim: "09:00" }).success).toBe(false);
    expect(compromissoSchema.safeParse({ ...v, status: "concluido" }).success).toBe(false);
    expect(compromissoSchema.safeParse({ ...v, status: "concluido", resultado: "Fechado" }).success).toBe(true);
    // Título e término em branco: a Agenda completa antes de salvar.
    expect(compromissoSchema.safeParse({ ...v, titulo: "", fim: "" }).success).toBe(true);
  });

  it("pessoa vem do documento: 14 dígitos é jurídica, 11 é física, sem documento mantém", () => {
    expect(pessoaDe({ documento: "11.222.333/0001-81" })).toBe("juridica");
    expect(pessoaDe({ documento: "529.982.247-25", pessoa: "juridica" })).toBe("fisica");
    expect(pessoaDe({ pessoa: "juridica" })).toBe("juridica");
    expect(pessoaDe({})).toBe("fisica");
  });

  it("condição da proposta vira parcelas: entrada no dia, resto em mensais que fecham o total", () => {
    const l = parcelasDeCondicao(100000, { entrada: 30000, parcelas: 3 }, "2026-11-03");
    expect(l.map((x) => x.valor)).toEqual([30000, 23334, 23333, 23333]);
    expect(l.map((x) => x.vencimento)).toEqual(["2026-11-03", "2026-12-03", "2027-01-02", "2027-02-01"]);
    expect(parcelasDeCondicao(50000, {}, "2026-11-03")).toEqual([{ valor: 50000, vencimento: "2026-11-03" }]);
    expect(parcelasDeCondicao(50000, { entrada: 90000 }, "2026-11-03")).toEqual([{ valor: 50000, vencimento: "2026-11-03" }]);
  });

  it("cartão de crédito parcelado vira uma cobrança só: quem parcela é a operadora", () => {
    expect(parcelasDeCondicao(100000, { parcelas: 10, formaPagamento: "Cartão de crédito" }, "2026-11-03")).toEqual([{ valor: 100000, vencimento: "2026-11-03" }]);
    expect(parcelasDeCondicao(100000, { entrada: 30000, parcelas: 6, formaPagamento: "Cartão de crédito (link)" }, "2026-11-03").map((x) => x.valor)).toEqual([30000, 70000]);
  });

  it("datas reais da empreitada só preenchem o que está vazio", () => {
    expect(datasReais("andamento", {}, "2026-11-03")).toEqual({ inicioReal: "2026-11-03", fimReal: undefined });
    expect(datasReais("concluida", { inicioReal: "2026-11-01" }, "2026-11-03")).toEqual({ inicioReal: "2026-11-01", fimReal: "2026-11-03" });
    expect(datasReais("planejada", {}, "2026-11-03")).toEqual({ inicioReal: undefined, fimReal: undefined });
  });

  it("custo realizado soma contas vinculadas por linha de custo e o ajuste manual; canceladas ficam fora", () => {
    const zero = { maoDeObra: 0, materiais: 0, deslocamento: 0, outras: 0 };
    const conta = (categoria: string, valor: number, extra: object = {}): Despesa => ({ id: categoria, empreitadaId: "e1", categoria, valor, ...extra }) as Despesa;
    const r = custosRealizados({ id: "e1", realizado: { ...zero, outras: 1000 } }, [
      conta("Equipe", 5000), conta("Compras de produtos", 3000), conta("Fretes", 700), conta("Aluguel", 200),
      conta("Fornecedores", 9999, { cancelada: true }), { ...conta("Equipe", 4000), empreitadaId: "e2" },
    ]);
    expect(r).toEqual({ maoDeObra: 5000, materiais: 3000, deslocamento: 700, outras: 1200 });
  });

  it("taxa padrão usa o percentual da forma; sem configuração, não sugere", () => {
    expect(taxaPadrao(100000, "Cartão de crédito", { "Cartão de crédito": 299 })).toBe(2990);
    expect(taxaPadrao(100000, "Pix", { "Cartão de crédito": 299 })).toBeNull();
    expect(taxaPadrao(100000, "Pix")).toBeNull();
  });
});
