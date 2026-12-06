import { describe, expect, it } from "vitest";
import { etapa, linkWhatsapp, mensagemCobranca } from "./cobranca";
import type { Cliente, Pagamento } from "@/types/domain";

const parcela = (vencimento: string, recebido = 0): Pagamento => ({
  id: "p", criadoEm: "", atualizadoEm: "", vendaId: "v", forma: "Pix", valor: 100000, vencimento, valorRecebido: recebido, recebimentos: [], historico: [],
});
const cliente = { nome: "Thiago Gomes Delgado", telefone: "(21) 99999-0000" } as Cliente;

describe("cobrança", () => {
  it("classifica a parcela pelo vencimento", () => {
    expect(etapa(parcela("2026-12-01"), "2026-12-04")).toBe("atrasado");
    expect(etapa(parcela("2026-12-04"), "2026-12-04")).toBe("hoje");
    expect(etapa(parcela("2026-12-06"), "2026-12-04")).toBe("breve");
    expect(etapa(parcela("2026-12-20"), "2026-12-04")).toBe("aberto");
    expect(etapa(parcela("2026-12-01", 100000), "2026-12-04")).toBe("pago");
  });
  it("monta a mensagem de atraso com nome, valor e dias", () => {
    const m = mensagemCobranca(parcela("2026-12-01"), undefined, cliente, {}, "2026-12-04")!;
    expect(m).toContain("Olá, Thiago!");
    expect(m).toContain("R$ 1.000,00");
    expect(m).toContain("há 3 dias");
    expect(mensagemCobranca(parcela("2026-12-01", 100000), undefined, cliente, {}, "2026-12-04")).toBeNull();
  });
  it("gera o link do WhatsApp com DDI", () => {
    expect(linkWhatsapp(cliente, "oi")).toBe("https://wa.me/5521999990000?text=oi");
  });
});
