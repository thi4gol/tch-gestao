import { describe, expect, it } from "vitest";
import { somarMesesMesmoDia } from "./format";
describe("somarMesesMesmoDia", () => {
  it("mantém o dia e ajusta fim de mês", () => {
    expect(somarMesesMesmoDia("2026-12-07", 1)).toBe("2027-01-07");
    expect(somarMesesMesmoDia("2027-01-31", 1)).toBe("2027-02-28");
    expect(somarMesesMesmoDia("2026-12-07", 0)).toBe("2026-12-07");
  });
});
