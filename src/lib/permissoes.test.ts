import { describe, expect, it } from "vitest";
import { pode, podeVer } from "./permissoes";

describe("permissões por usuário", () => {
  it("admin pode tudo; papel define o padrão", () => {
    expect(pode("admin", "acessos.gerenciar")).toBe(true);
    expect(pode("gestor", "acessos.gerenciar")).toBe(false);
    expect(podeVer({ papel: "operacional" }, "/financeiro")).toBe(false);
    expect(podeVer({ papel: "gestor" }, "/vendas/123")).toBe(true);
  });
  it("permissões próprias substituem o padrão", () => {
    const u = { papel: "gestor" as const, permissoes: { telas: ["/vendas"], acoes: ["acessos.gerenciar" as const] } };
    expect(podeVer(u, "/vendas/abc")).toBe(true);
    expect(podeVer(u, "/financeiro")).toBe(false);
    expect(pode(u, "acessos.gerenciar")).toBe(true);
    expect(pode(u, "financeiro.ver")).toBe(false);
    expect(podeVer(u, "/configuracoes")).toBe(true);
  });
});
