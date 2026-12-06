import { describe, expect, it } from "vitest";
import { alertasDoSistema, alertasPara } from "./alertas";
import type { Despesa, Tarefa } from "@/types/domain";

const base = { id: "", criadoEm: "", atualizadoEm: "" };
const vazio = { pagamentos: [], vendas: [], compromissos: [], empreitadas: [], publicacoes: [] };
const tarefa = (id: string, data: string, responsavel: string) => ({ ...base, id, titulo: id, area: "Comercial", prioridade: "media", responsavel, data, status: "pendente" }) as Tarefa;
const conta = (id: string, vencimento: string) => ({ ...base, id, codigo: id, descricao: id, categoria: "Outras", valor: 10000, competencia: vencimento, vencimento, valorPago: 0, responsavel: "", historico: [] }) as Despesa;

describe("alertas do sistema", () => {
  const d = "2026-12-05";
  const lista = alertasDoSistema({ ...vazio, tarefas: [tarefa("t1", "2026-12-01", "Ana"), tarefa("t2", d, "Bruno")], despesas: [conta("c1", "2026-12-01"), conta("c2", "2026-12-20")] }, d);
  it("gera alertas de várias abas, críticos primeiro", () => {
    expect(lista.map((a) => a.chave).sort()).toEqual(["pag-venc-c1", "tar-atr-t1", "tar-hoje-t2"]);
  });
  it("filtra por pessoa e por permissão de tela", () => {
    expect(alertasPara(lista, { nome: "Bruno", papel: "operacional" }).map((a) => a.chave)).toEqual(["tar-hoje-t2"]);
    expect(alertasPara(lista, { nome: "Chefe", papel: "gestor" })).toHaveLength(3);
  });
});
