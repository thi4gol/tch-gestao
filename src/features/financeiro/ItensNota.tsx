"use client";
// Itens da nota de compra: produto do estoque, quantidade e valor unitário. Ao salvar a conta, entram no estoque.
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/common";
import { formatarBRL } from "@/lib/format";
import { repos, useConfig, useDados } from "@/services/repository";
import type { ItemNota } from "@/types/domain";

const classe = "h-9 w-full rounded-md border bg-background px-2 text-sm";

export const somaItens = (itens: ItemNota[]) => itens.reduce((s, i) => s + Math.round((i.quantidade || 0) * (i.valorUnitario || 0)), 0);

export function ItensNota({ itens, mudar, valorNota, usarSoma }: { itens: ItemNota[]; mudar: (i: ItemNota[]) => void; valorNota?: number; usarSoma?: (v: number) => void }) {
  const { produtos } = useDados();
  const config = useConfig();
  const [cadastrando, setCadastrando] = useState<number | null>(null);
  const ordem = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, "pt-BR");
  const opcoes = produtos.filter((p) => p.controlaEstoque).sort(ordem);
  const outros = produtos.filter((p) => !p.controlaEstoque).sort(ordem);
  const categorias = [...new Set([...(config.categorias ?? []), ...produtos.map((p) => p.categoria)])];
  // Produto do catálogo ainda sem estoque: escolher na nota já passa a controlar o estoque dele.
  const escolher = async (n: number, id: string) => {
    if (id === "__novo") return setCadastrando(n);
    const q = produtos.find((x) => x.id === id);
    if (q && !q.controlaEstoque) await repos.produtos.update(q.id, { controlaEstoque: true });
    trocar(n, { produtoId: id, valorUnitario: itens[n].valorUnitario || q?.custoReferencia || 0 });
  };
  const soma = somaItens(itens);
  const trocar = (n: number, parte: Partial<ItemNota>) => mudar(itens.map((i, k) => (k === n ? { ...i, ...parte } : i)));

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium text-title">Itens da nota (entram no estoque)</div>
        <Button type="button" variant="outline" size="sm" onClick={() => mudar([...itens, { produtoId: "", quantidade: 1, valorUnitario: 0 }])}><Plus className="size-4" /> Adicionar item</Button>
      </div>
      {cadastrando != null && <NovoProduto categorias={categorias} unidades={config.unidades ?? ["un"]} cancelar={() => setCadastrando(null)} criado={(id, custo) => { trocar(cadastrando, { produtoId: id, valorUnitario: itens[cadastrando].valorUnitario || custo }); setCadastrando(null); }} />}
      {itens.map((i, n) => {
        const p = produtos.find((x) => x.id === i.produtoId);
        return (
          <div key={n} className="grid grid-cols-[1fr_5rem_7.5rem_2rem] items-end gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-[13px] text-muted-foreground">{n === 0 && "Produto"}
              <select aria-label="Produto" className={classe} value={i.produtoId} onChange={(e) => void escolher(n, e.target.value)}>
                <option value="">Escolha…</option>
                <option value="__novo">+ Cadastrar novo produto…</option>
                {opcoes.length > 0 && <optgroup label="No estoque">{opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</optgroup>}
                {outros.length > 0 && <optgroup label="Outros do catálogo (passa a controlar estoque)">{outros.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</optgroup>}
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

/** Cadastro rápido: o produto vai para o catálogo já com estoque controlado e fica escolhido no item. */
function NovoProduto({ categorias, unidades, cancelar, criado }: { categorias: string[]; unidades: string[]; cancelar: () => void; criado: (id: string, custo: number) => void }) {
  const [nome, setNome] = useState("");
  const [codigo, setCodigo] = useState("");
  const [categoria, setCategoria] = useState(categorias[0] ?? "Outros");
  const [unidade, setUnidade] = useState(unidades[0] ?? "un");
  const [custo, setCusto] = useState(0);
  const [preco, setPreco] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    if (!nome.trim()) return void toast.error("Informe o nome do produto.");
    setSalvando(true);
    try {
      const p = await repos.produtos.create({ nome: nome.trim(), codigo: codigo.trim() || undefined, categoria, unidade, custoReferencia: custo || undefined, precoReferencia: preco, precoAprovado: preco > 0, controlaEstoque: true });
      toast.success(`${p.nome} cadastrado no catálogo e no estoque.`);
      criado(p.id, custo);
    } catch (e) { toast.error(`Não foi possível cadastrar: ${(e as Error).message}`); } finally { setSalvando(false); }
  };
  const rotulo = "flex flex-col gap-1 text-[13px] text-muted-foreground";
  return (
    <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 sm:grid-cols-2">
      <div className="text-sm font-medium text-title sm:col-span-2">Novo produto</div>
      <label className={`${rotulo} sm:col-span-2`}>Nome<input autoFocus className={classe} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Chaise (tricô) — verde" /></label>
      <label className={rotulo}>Categoria<input className={classe} list="nota-categorias" value={categoria} onChange={(e) => setCategoria(e.target.value)} /><datalist id="nota-categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist></label>
      <label className={rotulo}>Unidade<select className={classe} value={unidade} onChange={(e) => setUnidade(e.target.value)}>{unidades.map((u) => <option key={u}>{u}</option>)}</select></label>
      <label className={rotulo}>Custo unitário<MoneyInput value={custo} onChange={setCusto} /></label>
      <label className={rotulo}>Preço de venda (opcional)<MoneyInput value={preco} onChange={setPreco} /></label>
      <label className={rotulo}>Código (opcional)<input className={classe} value={codigo} onChange={(e) => setCodigo(e.target.value)} /></label>
      <div className="flex items-end justify-end gap-2">
        <Button type="button" variant="ghost" onClick={cancelar}>Cancelar</Button>
        <Button type="button" onClick={() => void salvar()} disabled={salvando}>Cadastrar</Button>
      </div>
    </div>
  );
}
