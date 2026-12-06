import { describe, expect, it } from "vitest";
import type { Demanda } from "@/types/domain";
import { cargaPorPessoa, demandaAtrasada, montarRelatorio, ordenarDemandas, periodoDoRelatorio, relatorioEmTexto } from "./gestao";

const base = { criadoEm: "2026-12-01T08:00", atualizadoEm: "2026-12-01T08:00", solicitante: "Jair", area: "Comercial" as const };
const dem = (id: string, extra: Partial<Demanda>): Demanda => ({
  ...base, id, titulo: `Demanda ${id}`, recebidaEm: "2026-12-01", responsavel: "Thiago", prioridade: "media", status: "nova", ...extra,
});
const DIA = "2026-12-02";

describe("demandas", () => {
  it("só conta como atrasada a aberta com prazo vencido", () => {
    expect(demandaAtrasada(dem("a", { prazo: "2026-12-01" }), DIA)).toBe(true);
    expect(demandaAtrasada(dem("b", { prazo: "2026-12-01", status: "concluida" }), DIA)).toBe(false);
    expect(demandaAtrasada(dem("c", { prazo: DIA }), DIA)).toBe(false);
    expect(demandaAtrasada(dem("d", {}), DIA)).toBe(false);
  });

  it("ordena por prazo e depois por prioridade, sem prazo no fim", () => {
    const l = ordenarDemandas([dem("x", {}), dem("y", { prazo: DIA, prioridade: "baixa" }), dem("z", { prazo: DIA, prioridade: "urgente" })]);
    expect(l.map((d) => d.id)).toEqual(["z", "y", "x"]);
  });

  it("calcula a carga de cada pessoa", () => {
    const c = cargaPorPessoa(["Thiago", "João"], [dem("a", { prazo: "2026-11-30" }), dem("b", { prazo: DIA }), dem("c", { status: "concluida", concluidaEm: DIA })], [], DIA, { de: DIA, ate: DIA });
    expect(c[0]).toEqual({ pessoa: "Thiago", abertas: 2, atrasadas: 1, hoje: 1, concluidasPeriodo: 1 });
    expect(c[1].abertas).toBe(0);
  });
});

describe("relatório", () => {
  it("semana vai de domingo a sábado", () => {
    expect(periodoDoRelatorio("semanal", DIA)).toEqual({ de: "2026-11-29", ate: "2026-12-05" });
  });

  it("separa concluídas, atrasadas e sem retorno ao solicitante", () => {
    const r = montarRelatorio("diario", DIA, {
      demandas: [
        dem("a", { prazo: "2026-11-30" }),
        dem("b", { status: "concluida", concluidaEm: DIA, retorno: "Feito" }),
        dem("c", { status: "concluida", concluidaEm: DIA, retornoDado: true }),
        dem("d", { prazo: "2026-12-03", status: "andamento" }),
      ],
      vendas: [], pagamentos: [], propostas: [], empreitadas: [],
    });
    expect(r.demandas.atrasadas.map((d) => d.id)).toEqual(["a"]);
    expect(r.demandas.concluidas).toHaveLength(2);
    expect(r.demandas.semRetorno.map((d) => d.id)).toEqual(["b"]);
    expect(r.proximos.map((d) => d.id)).toEqual(["d"]);
    const texto = relatorioEmTexto(r);
    expect(texto).toContain("Relatório do dia 02/12/2026");
    expect(texto).toContain("Demanda b — Thiago: Feito");
  });
});
