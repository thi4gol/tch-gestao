import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/supabase", () => ({ supabase: null, modoNuvem: false, BUCKET_ANEXOS: "anexos" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/catalogo", useSearchParams: () => new URLSearchParams() }));

afterEach(cleanup);

describe("Catálogo", () => {
  it("cria um catálogo novo, cadastra item nele e salva", async () => {
    const { default: CatalogoPage } = await import("./CatalogoPage");
    const u = userEvent.setup();
    render(<CatalogoPage />);
    await u.click(await screen.findByRole("button", { name: "Catálogos e unidades" }));
    await u.type(screen.getByLabelText("Adicionar em Catálogos (categorias)"), "Ofurôs");
    await u.click(within(screen.getByLabelText("Adicionar em Catálogos (categorias)").closest("form")!).getByRole("button", { name: "Adicionar" }));
    const aba = await screen.findByRole("tab", { name: /Ofurôs \(0\)/ });
    await u.click(aba);
    await u.click(screen.getAllByRole("button", { name: "Novo item" })[0]);
    await u.type(await screen.findByLabelText("Nome"), "Ofurô redondo");
    await u.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.getByRole("tab", { name: /Ofurôs \(1\)/ })).toBeTruthy());
    expect(screen.getByText("Ofurô redondo")).toBeTruthy();
  }, 30000);
});
