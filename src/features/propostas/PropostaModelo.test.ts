import { describe, expect, it } from "vitest";
import { condicoesProposta, tituloProjeto } from "./propostaCalculo";

describe("modelo de proposta TCH", () => {
  it("reproduz os valores da proposta-modelo (sauna R$ 23.900 + deck 10 m² a R$ 743)", () => {
    const c = condicoesProposta(3133000);
    expect(c.avista).toBe(2976350);
    expect(c.doze).toEqual({ parcela: 261083, ultima: 261087 });
    expect(c.entrada).toBe(1488175);
    expect(c.saldo).toEqual({ parcela: 130542, ultima: 130538 });
  });
  it("divide o nome do item principal em título e complemento", () => {
    expect(tituloProjeto("Sauna a vapor rústica — 3 lugares")).toEqual(["Sauna a vapor", "rústica · 3 lugares"]);
    expect(tituloProjeto("Spa Ravena")).toEqual(["Spa Ravena", ""]);
  });
});
