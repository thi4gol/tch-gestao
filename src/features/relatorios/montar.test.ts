import { describe, expect, it } from "vitest";
import type { Dados } from "@/services/repository";
import { configPadrao } from "@/services/seed";
import type { Cliente, Proposta, Publicacao, Tarefa, Venda } from "@/types/domain";
import { celulaTexto, montarRelatorio } from "./montar";

const vazio = { clientes: [], vendas: [], pagamentos: [], despesas: [], documentos: [], anexos: [], empreitadas: [], compromissos: [], publicacoes: [], tarefas: [], demandas: [], propostas: [], atividades: [], usuarios: [], produtos: [], config: [], vendedores: [], fornecedores: [], estoque: [] } as Dados;
const pub = (id: string, data: string, x: Partial<Publicacao>) => ({ id, criadoEm: "", atualizadoEm: "", titulo: id, rede: "Instagram", formato: "Reels", categoria: "Produtos", data, hora: "10:00", responsavel: "A", status: "publicado", ...x }) as Publicacao;

describe("relatório de marketing", () => {
  const dados: Dados = {
    ...vazio,
    publicacoes: [
      pub("reel", "2026-11-07", { alcance: 1000, curtidas: 80, comentarios: 5, salvamentos: 10, compartilhamentos: 5, seguidoresGanhos: 4, visitasPerfil: 7, conversas: 2, duracaoSegundos: 32, tempoMedioSegundos: 8 }),
      pub("carrossel", "2026-11-06", { formato: "Carrossel", alcance: 500, curtidas: 20, seguidoresGanhos: 1 }),
      pub("sem-insights", "2026-11-05", { formato: "Carrossel" }),
    ],
    tarefas: [{ id: "t", publicacaoId: "reel" } as Tarefa],
    clientes: [{ id: "c1", publicacaoId: "reel" } as Cliente, { id: "c2", publicacaoId: "reel" } as Cliente, { id: "c3" } as Cliente],
    propostas: [{ id: "p1", clienteId: "c1" } as Proposta, { id: "p3", clienteId: "c3" } as Proposta],
    vendas: [
      { id: "v1", clienteId: "c1", status: "confirmada", itens: [{ id: "i", categoria: "x", descricao: "x", quantidade: 1, unidade: "un", valorUnitario: 500000, desconto: 0 }], acrescimos: 0, frete: 0, instalacao: 0 } as unknown as Venda,
      { id: "v2", clienteId: "c2", status: "negociacao", itens: [{ id: "i", categoria: "x", descricao: "x", quantidade: 1, unidade: "un", valorUnitario: 900000, desconto: 0 }], acrescimos: 0, frete: 0, instalacao: 0 } as unknown as Venda,
    ],
  };
  const r = montarRelatorio("marketing", dados, configPadrao(), { periodo: { de: "2026-11-01", ate: "2026-11-30" }, categoria: "", responsavel: "", clienteId: "", forma: "" }, "2026-11-08");
  const resumo = Object.fromEntries(r.resumo.map((x) => [x.rotulo, x.valor]));

  it("frequência conta só as semanas já decorridas do período", () => {
    // 3 publicações em 8 dias (01 a 08/11) = 2,6 por semana, não 0,7 sobre o mês inteiro.
    expect(resumo["Frequência"]).toBe("2,6 por semana");
  });

  it("engajamento soma as interações e divide pelo alcance; posts sem alcance ficam fora", () => {
    expect(resumo["Alcance registrado"]).toBe("1.500");
    expect(resumo["Engajamento médio"]).toBe("8,0%"); // (100 + 20) / 1500
    expect(resumo["Seguidores ganhos"]).toBe("5");
    const linhaReel = r.blocos[0].linhas.find((l) => l[0] === "reel")!;
    expect(linhaReel[5]).toBe("10,0%");
    expect(linhaReel[7]).toBe(1); // contato gerado pela tarefa
    expect(r.blocos[0].linhas.find((l) => l[0] === "sem-insights")![5]).toBe("—");
  });

  it("números aparecem com separador de milhar", () => {
    expect(celulaTexto(14711, false)).toBe("14.711");
    expect(celulaTexto(150000, true)).toBe("R$ 1.500,00");
  });

  it("funil liga o post aos clientes que vieram dele, suas propostas e vendas contadas", () => {
    const funil = r.blocos.find((b) => b.titulo === "Funil por publicação")!;
    const reel = funil.linhas.find((l) => l[0] === "reel")!;
    // visitas, cliques, conversas, clientes, propostas, vendas, valor
    expect(reel.slice(1)).toEqual([7, "—", 2, 2, 1, 1, 500000]);
    expect(resumo["Clientes vindos dos posts"]).toBe("2");
  });

  it("retenção do vídeo = tempo médio / duração", () => {
    const ret = r.blocos.find((b) => b.titulo === "Retenção dos vídeos")!;
    expect(ret.linhas).toEqual([["reel", "32 s", "8 s", "25,0%"]]);
  });
});

describe("relatório de comissões por vendedor", () => {
  const venda = (id: string, x: Partial<Venda>) => ({ id, codigo: id, clienteId: "c", data: "2026-11-10", status: "confirmada", itens: [{ id: "i", categoria: "x", descricao: "x", quantidade: 1, unidade: "un", valorUnitario: 100000, desconto: 0 }], acrescimos: 0, frete: 0, instalacao: 0, ...x }) as unknown as Venda;
  const dados: Dados = {
    ...vazio,
    vendedores: [{ id: "ana", nome: "Ana", empresa: "TCH Experiência", comissaoBps: 500, ativo: true } as Dados["vendedores"][number]],
    vendas: [
      venda("V1", { vendedorId: "ana", comissao: { valor: 5000, paga: true, pagaEm: "2026-11-20" } }),
      venda("V2", { vendedorId: "ana", comissao: { valor: 5000, paga: false } }),
      venda("V3", {}),
      venda("V4", { vendedorId: "ana", status: "cancelada", comissao: { valor: 9999, paga: false } }),
    ],
  };
  const r = montarRelatorio("vendedores", dados, configPadrao(), { periodo: { de: "2026-11-01", ate: "2026-11-30" }, categoria: "", responsavel: "", clienteId: "", forma: "" }, "2026-11-30");

  it("soma a comissão real de cada venda, separando paga e a pagar, sem contar cancelada", () => {
    expect(r.blocos[0].linhas).toEqual([
      ["Ana", "TCH Experiência", "2", 200000, 10000, 5000, 5000],
      ["Sem vendedor", "—", "1", 100000, 0, 0, 0],
    ]);
    expect(r.blocos[0].total).toEqual(["Total", "", "3", 300000, 10000, 5000, 5000]);
    expect(r.blocos[1].linhas.map((l) => l[7])).toEqual(["Paga em 20/11/2026", "A pagar", "Sem vendedor"]);
  });
});
