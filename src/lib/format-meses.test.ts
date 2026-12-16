import { describe, expect, it } from "vitest";
import { somarMesesMesmoDia } from "./format";
describe("somarMesesMesmoDia", () => {
  it("mantém o dia e ajusta fim de mês", () => {
    expect(somarMesesMesmoDia("2026-12-07", 1)).toBe("2027-01-07");
    expect(somarMesesMesmoDia("2027-01-31", 1)).toBe("2027-02-28");
    expect(somarMesesMesmoDia("2026-12-07", 0)).toBe("2026-12-07");
  });
});

import { lerPrazos } from "./format";
describe("lerPrazos", () => {
  it("aceita vários formatos e recusa fora de ordem", () => {
    expect(lerPrazos("7-14-21")).toEqual([7, 14, 21]);
    expect(lerPrazos("30/60/90")).toEqual([30, 60, 90]);
    expect(lerPrazos(" 28 35 ")).toEqual([28, 35]);
    expect(lerPrazos("14-7")).toBeNull();
    expect(lerPrazos("")).toBeNull();
  });
});
