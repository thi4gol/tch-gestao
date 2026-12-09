"use client";
// Itens da nota de compra: produto do estoque, quantidade e valor unitário. Ao salvar a conta, entram no estoque.
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/common";
import { formatarBRL } from "@/lib/format";
import { useDados } from "@/services/repository";
import type { ItemNota } from "@/types/domain";

const classe = "h-9 w-full rounded-md border bg-background px-2 text-sm";

export const somaItens = (itens: ItemNota[]) => itens.reduce((s, i) => s + Math.round((i.quantidade || 0) * (i.valorUnitario || 0)), 0);

export function ItensNota({ itens, mudar, valorNota, usarSoma }: { itens: ItemNota[]; mudar: (i: ItemNota[]) => void; valorNota?: number; usarSoma?: (v: number) => void }) {
  const { produtos } = useDados();
  const opcoes = produtos.filter((p) => p.controlaEstoque).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const soma = somaItens(itens);
  const trocar = (n: number, parte: Partial<ItemNota>) => mudar(itens.map((i, k) => (k === n ? { ...i, ...parte } : i)));

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium text-title">Itens da nota (entram no estoque)</div>
        <Button type="button" variant="outline" size="sm" disabled={!opcoes.length} onClick={() => mudar([...itens, { produtoId: "", quantidade: 1, valorUnitario: 0 }])}><Plus className="size-4" /> Adicionar item</Button>
      </div>
      {!opcoes.length && <p className="text-xs text-muted-foreground">Nenhum produto com estoque controlado. Adicione produtos em Operações → Estoque.</p>}
      {itens.map((i, n) => {
        const p = produtos.find((x) => x.id === i.produtoId);
        return (
          <div key={n} className="grid grid-cols-[1fr_5rem_7.5rem_2rem] items-end gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-[13px] text-muted-foreground">{n === 0 && "Produto"}
              <select aria-label="Produto" className={classe} value={i.produtoId} onChange={(e) => {
                const q = produtos.find((x) => x.id === e.target.value);
                trocar(n, { produtoId: e.target.value, valorUnitario: i.valorUnitario || q?.custoReferencia || 0 });
              }}>
                <option value="">Escolha…</option>
                {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">{n === 0 && "Qtd."}
              <input aria-label="Quantidade" type="number" min={0} step="any" className={classe} value={i.quantidade} onChange={(e) => trocar(n, { quantidade: Number(e.target.value) })} />
            </label>
            <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">{n === 0 && `Valor unit.${p ? ` (${p.unidade})` : ""}`}
              <MoneyInput aria-label="Valor unitário" value={i.valorUnitario} onChange={(v) => trocar(n, { valorUnitario: v })} />
            </label>
            <Button type="button" variant="ghost" size="icon" aria-label="Remover item" onClick={() => mudar(itens.filter((_, k) => k !== n))}><Trash2 className="size-4" /></Button>
          </div>
        );
      })}
      {itens.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">Soma dos itens: <strong className="text-title">{formatarBRL(soma)}</strong>{valorNota != null && valorNota !== soma && soma > 0 && <> · valor da conta {formatarBRL(valorNota)} (diferença {formatarBRL(valorNota - soma)}: frete, impostos…)</>}</span>
          {usarSoma && soma > 0 && valorNota !== soma && <Button type="button" variant="link" size="sm" onClick={() => usarSoma(soma)}>Usar a soma como valor da conta</Button>}
        </div>
      )}
    </div>
  );
}
