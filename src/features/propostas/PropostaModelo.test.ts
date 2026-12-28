import { describe, expect, it } from "vitest";
import { condicoesProposta, nomeArquivoProposta, tituloProjeto } from "./propostaCalculo";

describe("modelo de proposta TCH", () => {
  it("reproduz os valores da proposta-modelo (sauna R$ 23.900 + deck 10 m² a R$ 743)", () => {
    const c = condicoesProposta(3133000);
    expect(c.avista).toBe(2976350);
    // Sem percentual cadastrado, não inventa parcela; a entrada de 50% não tem desconto (5% é só à vista).
    expect(c.doze).toBeNull();
    expect(c.entrada).toBe(1566500);
    expect([c.saldoBase, c.saldo]).toEqual([1566500, null]);
  });
  it("12x com juros usa o acréscimo cadastrado e não mexe no preço à vista", () => {
    const c = condicoesProposta(100000, 15);
    expect(c.avista).toBe(95000);
    expect(c.doze).toEqual({ parcela: 9583, total: 114996 });
    expect(c.saldo).toEqual({ parcela: 4792, total: 57504 });
  });
  it("nomeia o arquivo com o cliente", () => {
    expect(nomeArquivoProposta("João  Paulo")).toBe("Proposta - João Paulo");
    expect(nomeArquivoProposta("Casa A/B: Ltda.")).toBe("Proposta - Casa A B Ltda");
    expect(nomeArquivoProposta(undefined)).toBe("Proposta - Cliente");
  });
  it("divide o nome do item principal em título e complemento", () => {
    expect(tituloProjeto("Sauna a vapor rústica — 3 lugares")).toEqual(["Sauna a vapor", "rústica · 3 lugares"]);
    expect(tituloProjeto("Spa Ravena")).toEqual(["Spa Ravena", ""]);
  });
});
