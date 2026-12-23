import { describe, expect, it } from "vitest";
import { gravarComCodigo, proximoCodigo } from "./codigos";

const repetido = { code: "23505", message: 'duplicate key value violates unique constraint "vendas_codigo_unico"' };

describe("códigos sem repetição", () => {
  const banco = (inicial: string[]) => {
    const usados = [...inicial];
    return {
      usados,
      inserir: async (v: { codigo: string }) => (usados.includes(v.codigo) ? { error: repetido } : (usados.push(v.codigo), { error: null })),
      lista: async () => usados.map((codigo) => ({ codigo })),
    };
  };
  it("segue a sequência", () => expect(proximoCodigo("V", [{ codigo: "V-0009" }, { codigo: "V-0020" }])).toBe("V-0021"));
  it("tela desatualizada recebe o próximo número livre", async () => {
    const b = banco(["V-0020", "V-0021"]);
    expect((await gravarComCodigo({ codigo: "V-0020" }, b.inserir, b.lista)).item.codigo).toBe("V-0022");
  });
  it("dois lançamentos ao mesmo tempo ficam com códigos diferentes", async () => {
    const b = banco(["V-0020"]);
    const r = await Promise.all([1, 2, 3].map(() => gravarComCodigo({ codigo: "V-0021" }, b.inserir, b.lista)));
    expect(r.map((x) => x.item.codigo).sort()).toEqual(["V-0021", "V-0022", "V-0023"]);
  });
  it("avança mesmo se a lista do banco não mostrar o código usado", async () => {
    const b = banco(["V-0021", "V-0022"]);
    expect((await gravarComCodigo({ codigo: "V-0021" }, b.inserir, async () => [])).item.codigo).toBe("V-0023");
  });
  it("outro erro não é repetido", async () => {
    let n = 0;
    const r = await gravarComCodigo({ codigo: "V-0001" }, async () => { n++; return { error: { code: "42501", message: "rls" } }; }, async () => []);
    expect([n, r.error?.code]).toEqual([1, "42501"]);
  });
});
