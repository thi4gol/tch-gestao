import { describe, expect, it } from "vitest";
import { proximaData, responsaveisDe } from "./tarefas";

describe("repetição de tarefas", () => {
  it("todos os dias e dia sim, dia não", () => {
    expect(proximaData({ repeticao: "diaria", data: "2026-12-04" }, "2026-12-04")).toBe("2026-12-05");
    expect(proximaData({ repeticao: "alternada", data: "2026-12-04" }, "2026-12-04")).toBe("2026-12-06");
  });
  it("dias da semana (sexta 04/12 → segunda e quarta)", () => {
    expect(proximaData({ repeticao: "semanal", diasSemana: ["1", "3"], data: "2026-12-04" }, "2026-12-04")).toBe("2026-12-07");
  });
  it("respeita a data final e a tarefa única", () => {
    expect(proximaData({ repeticao: "diaria", repetirAte: "2026-12-04", data: "2026-12-04" }, "2026-12-04")).toBeUndefined();
    expect(proximaData({ repeticao: "unica", data: "2026-12-04" }, "2026-12-04")).toBeUndefined();
  });
  it("lê responsáveis antigos e novos", () => {
    expect(responsaveisDe({ responsavel: "Ana, Bruno" })).toEqual(["Ana", "Bruno"]);
    expect(responsaveisDe({ responsavel: "x", responsaveis: ["Caio"] })).toEqual(["Caio"]);
  });
});
