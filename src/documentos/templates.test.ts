import { describe, expect, it } from "vitest";
import type { Dados } from "@/services/repository";
import { configPadrao } from "@/services/seed";
import type { Proposta } from "@/types/domain";
import { formatarBRL } from "@/lib/format";
import { totalFinal } from "@/lib/calc";
import { OPCOES_PADRAO, documentoProposta } from "./templates";
import type { Bloco } from "./modelo";

const base = { id: "p", criadoEm: "", atualizadoEm: "" };
const item = (id: string, categoria: string, valor: number, desconto = 0, quantidade = 1) => ({ id, categoria, descricao: id, quantidade, unidade: "un", valorUnitario: valor, desconto });
const proposta: Proposta = {
  ...base, codigo: "P-0001", clienteId: "c", data: "2026-11-01", validade: "2026-11-15", tipo: "produto_servico", responsavel: "B", status: "aprovada",
  itens: [item("Sauna", "Saunas", 1000000, 50000), item("Banheira", "Banheiras", 500000, 0, 2), item("Montagem", "Serviços", 80000, 10000)],
  acrescimos: 0, frete: 30000, instalacao: 20000,
};
const dados = { clientes: [{ ...base, id: "c", pessoa: "fisica", nome: "Cliente", tipo: "Outro" }] } as unknown as Dados;
const cfg = configPadrao();
const centavos = (t: string) => Number(t.replace(/[^\d-]/g, ""));

describe("documento de proposta", () => {
  for (const descontos of [true, false]) {
    it(`fecha o total com a coluna de desconto ${descontos ? "visível" : "oculta"}`, () => {
      const doc = documentoProposta(proposta, dados, cfg, { ...OPCOES_PADRAO, descontos }, false, false);
      const resumo = doc.blocos.find((b): b is Extract<Bloco, { tipo: "resumo" }> => b.tipo === "resumo")!;
      const total = resumo.linhas.find((l) => l.destaque)!.valor;
      expect(total).toBe(formatarBRL(totalFinal(proposta)));
      const parcelas = resumo.linhas.filter((l) => !l.destaque).reduce((s, l) => s + centavos(l.valor), 0);
      expect(parcelas).toBe(totalFinal(proposta));
      const produtos = doc.blocos.find((b): b is Extract<Bloco, { tipo: "tabela" }> => b.tipo === "tabela")!;
      const somaLinhas = produtos.linhas.reduce((s, l) => s + centavos(String(l.at(-1))), 0);
      expect(somaLinhas).toBe(descontos ? 950000 + 1000000 : 1000000 + 1000000);
    });
  }

  it("não inventa dados da empresa nem condições", () => {
    const doc = documentoProposta(proposta, dados, { ...cfg, empresaCnpj: undefined }, OPCOES_PADRAO, false, false);
    expect(doc.empresa.linhas.join(" ")).not.toMatch(/CNPJ/);
    expect(doc.blocos.some((b) => b.tipo === "titulo" && b.texto === "Condições")).toBe(false);
  });
});
