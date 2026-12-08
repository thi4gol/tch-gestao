"use client";
// Itens e valores: usado por Nova venda e por Propostas, para não duplicar cálculo nem layout.
import { Fragment, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campos, MoneyInput, classeCampo } from "@/components/common";
import { cn } from "@/lib/utils";
import { descontoTotal, subtotal, totalFinal, totalItem } from "@/lib/calc";
import { formatarBRL } from "@/lib/format";
import { novoId, useConfig, useDados } from "@/services/repository";
import type { ItemValor, Valores } from "@/types/domain";

/** Desconto do item em % do bruto, para mostrar no campo ao lado do valor. */
const percentual = (i: ItemValor) => { const bruto = i.quantidade * i.valorUnitario; return bruto && i.desconto ? Math.round((i.desconto / bruto) * 1000) / 10 : ""; };

export const itemVazio = (categoria = ""): ItemValor => ({ id: novoId(), categoria, descricao: "", quantidade: 1, unidade: "un", valorUnitario: 0, desconto: 0 });

export function ItensEditor({ itens, aoMudar, erros = {}, mostrarCusto = true }: { itens: ItemValor[]; aoMudar: (i: ItemValor[]) => void; erros?: Record<string, string>; mostrarCusto?: boolean }) {
  const { categorias, unidades } = useConfig();
  const { produtos } = useDados();
  const mudar = (id: string, parte: Partial<ItemValor>) => aoMudar(itens.map((i) => (i.id === id ? { ...i, ...parte } : i)));
  const rotulo = "flex min-w-0 flex-col gap-1 text-[13px] text-muted-foreground";
  return (
    <div className="flex flex-col gap-4">
      {itens.map((i, n) => (
        <Fragment key={i.id}>
        {/* Lista de produtos de cada item: só os da categoria escolhida (todos, se não houver categoria). */}
        <datalist id={`produtos-${i.id}`}>{produtos.filter((p) => !i.categoria || p.categoria === i.categoria).map((p) => <option key={p.id} value={p.nome} />)}</datalist>
        <fieldset key={i.id} className="grid grid-cols-2 gap-3 border-t border-strong pt-3 lg:grid-cols-6">
          <legend className="sr-only">Item {n + 1}</legend>
          <label className={rotulo}>Categoria
            <select className={classeCampo} value={i.categoria} onChange={(e) => mudar(i.id, { categoria: e.target.value })} aria-invalid={!!erros[`${n}.categoria`] || undefined}>
              <option value="">Selecionar</option>
              {categorias.map((c) => <option key={c}>{c}</option>)}
            </select>
            {erros[`${n}.categoria`] && <span role="alert" className="text-xs text-destructive">{erros[`${n}.categoria`]}</span>}
          </label>
          <label className={cn(rotulo, "col-span-2 lg:col-span-3")}>Produto ou serviço
            <input list={`produtos-${i.id}`} className={classeCampo} value={i.descricao} aria-invalid={!!erros[`${n}.descricao`] || undefined} onChange={(e) => {
              const p = produtos.find((x) => x.nome === e.target.value);
              mudar(i.id, p ? { produtoId: p.id, descricao: p.nome, categoria: p.categoria, unidade: p.unidade, valorUnitario: p.precoReferencia, custoEstimado: p.custoReferencia ?? i.custoEstimado, codigo: p.codigo ?? i.codigo, especificacoes: p.descricao ?? i.especificacoes, imagem: p.imagem ?? i.imagem, ...(p.opcoes?.length ? { acabamento: p.opcoes[0].nome, valorUnitario: p.opcoes[0].preco } : {}) } : { descricao: e.target.value, produtoId: undefined });
            }} />
            {erros[`${n}.descricao`] && <span role="alert" className="text-xs text-destructive">{erros[`${n}.descricao`]}</span>}
          </label>
          {(() => {
            const opcoes = produtos.find((x) => x.nome === i.descricao)?.opcoes;
            return opcoes?.length ? (
              <label className={cn(rotulo, "col-span-2 lg:col-span-6")}>Opção (madeira)
                <select className={classeCampo} value={i.acabamento ?? ""} onChange={(e) => { const o = opcoes.find((x) => x.nome === e.target.value); mudar(i.id, { acabamento: e.target.value, ...(o ? { valorUnitario: o.preco } : {}) }); }}>
                  {opcoes.map((o) => <option key={o.nome} value={o.nome}>{o.nome} · {o.preco ? `${formatarBRL(o.preco)}/${i.unidade}` : "a consultar"}</option>)}
                </select>
              </label>
            ) : null;
          })()}
          <label className={rotulo}>Quantidade
            <input type="number" min="0" step="any" className={classeCampo} value={Number.isNaN(i.quantidade) ? "" : i.quantidade} onChange={(e) => mudar(i.id, { quantidade: e.target.valueAsNumber })} />
            {erros[`${n}.quantidade`] && <span role="alert" className="text-xs text-destructive">{erros[`${n}.quantidade`]}</span>}
          </label>
          <label className={rotulo}>Unidade
            <select className={classeCampo} value={i.unidade} onChange={(e) => mudar(i.id, { unidade: e.target.value })}>
              {unidades.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
          <label className={rotulo}>Valor unitário
            <MoneyInput value={i.valorUnitario} onChange={(v) => mudar(i.id, { valorUnitario: v })} />
          </label>
          <label className={rotulo}>Desconto
            <div className="flex gap-1">
              <input
                type="number" min="0" max="100" step="0.5" placeholder="%" aria-label="Desconto em %" className={cn(classeCampo, "w-16 shrink-0")}
                value={percentual(i)}
                onChange={(e) => { const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0)); mudar(i.id, { desconto: Math.round((i.quantidade * i.valorUnitario * pct) / 100) }); }}
              />
              <MoneyInput value={i.desconto} onChange={(v) => mudar(i.id, { desconto: v })} invalido={!!erros[`${n}.desconto`]} />
            </div>
            {erros[`${n}.desconto`] && <span role="alert" className="text-xs text-destructive">{erros[`${n}.desconto`]}</span>}
          </label>
          {mostrarCusto && (
            <label className={rotulo}>Custo estimado
              <MoneyInput value={i.custoEstimado} onChange={(v) => mudar(i.id, { custoEstimado: v })} />
            </label>
          )}
          <label className={cn(rotulo, "col-span-2")}>Descrição
            <input className={classeCampo} value={i.detalhes ?? ""} onChange={(e) => mudar(i.id, { detalhes: e.target.value })} />
          </label>
          <details className="col-span-2 text-[13px] text-muted-foreground lg:col-span-6">
            <summary className="cursor-pointer py-1 hover:text-foreground">Referência, especificações, acabamento e imagem (para propostas)</summary>
            <div className="grid grid-cols-2 gap-3 pt-2 lg:grid-cols-6">
              <label className={rotulo}>Referência<input className={classeCampo} value={i.codigo ?? ""} onChange={(e) => mudar(i.id, { codigo: e.target.value || undefined })} /></label>
              <label className={cn(rotulo, "lg:col-span-2")}>Acabamento<input className={classeCampo} value={i.acabamento ?? ""} onChange={(e) => mudar(i.id, { acabamento: e.target.value || undefined })} /></label>
              <label className={cn(rotulo, "col-span-2 lg:col-span-3")}>Endereço da imagem (URL)<input type="text" className={classeCampo} value={i.imagem ?? ""} onChange={(e) => mudar(i.id, { imagem: e.target.value || undefined })} /></label>
              <label className={cn(rotulo, "col-span-2 lg:col-span-6")}>Especificações técnicas<textarea rows={2} className={cn(classeCampo, "py-2")} value={i.especificacoes ?? ""} onChange={(e) => mudar(i.id, { especificacoes: e.target.value || undefined })} /></label>
            </div>
          </details>
          <div className={cn(rotulo, "justify-end")}>Total
            <span className="flex min-h-10 items-center text-sm font-medium text-foreground">{formatarBRL(totalItem(i))}</span>
          </div>
          <div className="flex items-end justify-end">
            <Button type="button" variant="ghost" size="icon" aria-label={`Remover item ${n + 1}`} onClick={() => aoMudar(itens.filter((x) => x.id !== i.id))}><Trash2 /></Button>
          </div>
        </fieldset>
        </Fragment>
      ))}
      <Button type="button" variant="outline" className="self-start" onClick={() => aoMudar([...itens, itemVazio()])}>Adicionar item</Button>
    </div>
  );
}

const EXTRAS = [["acrescimos", "Taxas ou acréscimos"], ["frete", "Frete"], ["instalacao", "Instalação"]] as const;

/** Frete, instalação e acréscimos só aparecem quando têm valor ou quando o usuário pede. */
export function ValoresEditor({ valores, aoMudar }: { valores: Valores; aoMudar: (p: Partial<Valores>) => void }) {
  const rotulo = "flex flex-col gap-1 text-[13px] text-muted-foreground";
  const [abertos, setAbertos] = useState<string[]>([]);
  const visivel = (k: string) => valores[k as (typeof EXTRAS)[number][0]] > 0 || abertos.includes(k);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        {EXTRAS.some(([k]) => visivel(k)) && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {EXTRAS.filter(([k]) => visivel(k)).map(([k, l]) => <label key={k} className={rotulo}>{l}<MoneyInput value={valores[k]} onChange={(v) => aoMudar({ [k]: v })} /></label>)}
          </div>
        )}
        <div className="flex flex-wrap gap-1">
          {EXTRAS.filter(([k]) => !visivel(k)).map(([k, l]) => <Button key={k} type="button" variant="ghost" onClick={() => setAbertos([...abertos, k])}>+ {l}</Button>)}
        </div>
      </div>
      <ResumoValores valores={valores} />
    </div>
  );
}

export function ResumoValores({ valores }: { valores: Valores }) {
  return (
    <Campos linhas={[
      ["Subtotal", formatarBRL(subtotal(valores.itens))],
      ["Desconto total", formatarBRL(descontoTotal(valores.itens))],
      ["Taxas ou acréscimos", formatarBRL(valores.acrescimos)],
      ["Frete", formatarBRL(valores.frete)],
      ["Instalação", formatarBRL(valores.instalacao)],
      ["Total final", <span key="t" className="text-base text-title">{formatarBRL(totalFinal(valores))}</span>],
    ]} />
  );
}
