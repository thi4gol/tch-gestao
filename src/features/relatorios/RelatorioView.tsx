"use client";
// Exibição de um relatório montado: indicadores, barras e tabelas. Usado em Relatórios e no Financeiro.
import { useState } from "react";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { EmptyState, MetricStrip, Secao } from "@/components/common";
import { cn } from "@/lib/utils";
import { celulaTexto, comColunas, type Relatorio, type TabelaRel } from "./montar";

function Tabela({ t }: { t: TabelaRel }) {
  const moeda = new Set(t.moeda ?? []);
  const direita = new Set([...moeda, ...(t.direita ?? [])]);
  // ponytail: mostra até 200 linhas na tela; os arquivos exportados levam todas.
  const linhas = t.linhas.slice(0, 200);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b">{t.colunas.map((c, i) => <th key={c} scope="col" className={cn("py-2 pr-4 text-left text-[13px] font-medium whitespace-nowrap text-muted-foreground last:pr-0", direita.has(i) && "text-right")}>{c}</th>)}</tr></thead>
        <tbody>
          {linhas.map((l, i) => <tr key={i} className="border-b last:border-0">{l.map((c, j) => <td key={j} className={cn("py-2 pr-4 whitespace-nowrap last:pr-0", direita.has(j) && "text-right tabular-nums")}>{celulaTexto(c, moeda.has(j))}</td>)}</tr>)}
        </tbody>
        {t.total && <tfoot><tr className="border-t-2 border-border font-medium">{t.total.map((c, j) => <td key={j} className={cn("py-2 pr-4 whitespace-nowrap last:pr-0", direita.has(j) && "text-right tabular-nums")}>{celulaTexto(c, moeda.has(j))}</td>)}</tr></tfoot>}
      </table>
      {t.linhas.length > 200 && <p className="pt-2 text-[13px] text-muted-foreground">Mostrando 200 de {t.linhas.length} linhas. Exporte para ver todas.</p>}
    </div>
  );
}

export function SeletorColunas({ colunas, visiveis, aoMudar }: { colunas: string[]; visiveis: string[]; aoMudar: (v: string[]) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>Colunas ({visiveis.length}/{colunas.length})</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {colunas.map((c, i) => (
          <DropdownMenuCheckboxItem key={c} checked={visiveis.includes(c)} disabled={i === 0} onCheckedChange={(v) => aoMudar(v ? colunas.filter((x) => x === c || visiveis.includes(x)) : visiveis.filter((x) => x !== c))}>{c}</DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function useColunas(r: Relatorio, iniciais?: string[]) {
  const todas = r.blocos[0]?.colunas ?? [];
  const chave = r.titulo;
  const [ocultas, setOcultas] = useState<Record<string, string[]>>(() => (iniciais ? { [chave]: todas.filter((c) => !iniciais.includes(c)) } : {}));
  const visiveis = todas.filter((c) => !(ocultas[chave] ?? []).includes(c));
  return { todas, visiveis, mudar: (v: string[]) => setOcultas({ ...ocultas, [chave]: todas.filter((c) => !v.includes(c)) }) };
}

export function RelatorioView({ r, visiveis, aoMudarColunas }: { r: Relatorio; visiveis: string[]; aoMudarColunas: (v: string[]) => void }) {
  const comDados = r.blocos.filter((b) => b.linhas.length);
  return (
    <>
      <MetricStrip itens={r.resumo} />
      {r.nota && <p className="text-[13px] text-muted-foreground">{r.nota}</p>}
      {!comDados.length && <EmptyState titulo="Sem registros para estes filtros" descricao="Ajuste o período ou os filtros. O relatório usa apenas o que está cadastrado." />}
      <div className="grid gap-4 xl:grid-cols-2">
        {r.blocos.map((b, i) => {
          if (!b.linhas.length) return null;
          const t = i === 0 ? comColunas(b, visiveis) : b;
          const max = Math.max(1, ...(b.barras ?? []).map((x) => x.valor));
          return (
            <Secao key={b.titulo} titulo={b.titulo} className={i === 0 || b.colunas.length > 3 ? "xl:col-span-2" : undefined}
              acao={i === 0 && b.colunas.length > 3 ? <SeletorColunas colunas={b.colunas} visiveis={visiveis} aoMudar={aoMudarColunas} /> : undefined}>
              {b.barras && b.barras.length > 0 && (
                <div className="flex flex-col gap-2">
                  {b.barras.slice(0, 8).map((x) => (
                    <div key={x.rotulo} className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)_auto] items-center gap-3 text-[13px]" title={`${x.rotulo}: ${x.texto}`}>
                      <span className="truncate text-muted-foreground">{x.rotulo}</span>
                      <span aria-hidden className="h-2.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${(x.valor / max) * 100}%` }} /></span>
                      <span className="tabular-nums">{x.texto}</span>
                    </div>
                  ))}
                </div>
              )}
              <Tabela t={t} />
            </Secao>
          );
        })}
      </div>
    </>
  );
}
