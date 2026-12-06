import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FormDrawer } from "./form-drawer";

afterEach(cleanup);

const schema = z.object({ nome: z.string().min(1, "Informe o nome."), valor: z.number().min(1, "Informe o valor.") });
const campos = [{ nome: "nome", rotulo: "Nome" }, { nome: "valor", rotulo: "Valor", tipo: "dinheiro" as const }];

describe("FormDrawer", () => {
  it("mostra erro de validação e não salva", async () => {
    const salvar = vi.fn();
    render(<FormDrawer aberto aoFechar={() => {}} titulo="T" schema={schema} campos={campos} valores={{ nome: "", valor: 0 }} salvar={salvar} />);
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Informe o nome.")).toBeTruthy();
    expect(salvar).not.toHaveBeenCalled();
  });

  it("salva dinheiro em centavos", async () => {
    const salvar = vi.fn();
    const fechar = vi.fn();
    render(<FormDrawer aberto aoFechar={fechar} titulo="T" schema={schema} campos={campos} valores={{ nome: "", valor: 0 }} salvar={salvar} />);
    await userEvent.type(screen.getByLabelText("Nome"), "Sauna");
    const valor = screen.getByLabelText("Valor");
    await userEvent.clear(valor);
    await userEvent.type(valor, "1.234,56");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ nome: "Sauna", valor: 123456 })));
    expect(fechar).toHaveBeenCalled();
  });

  it("pede confirmação ao fechar com alterações", async () => {
    const fechar = vi.fn();
    render(<FormDrawer aberto aoFechar={fechar} titulo="T" schema={schema} campos={campos} valores={{ nome: "", valor: 0 }} salvar={() => {}} />);
    await userEvent.type(screen.getByLabelText("Nome"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(await screen.findByText("Descartar alterações?")).toBeTruthy();
    expect(fechar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(fechar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText("Descartar alterações?")).toBeNull());
  });
});
