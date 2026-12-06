"use client";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type ColumnFiltersState, type FilterFn, type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, EllipsisVertical } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { EmptyState, classeCampo, classeCard } from "./common";

export type Coluna<T> = ColumnDef<T, unknown> & {
  meta?: {
    direita?: boolean; secundaria?: boolean; larga?: boolean; media?: boolean;
    /** Tipo do filtro da coluna: texto (padrão), data (de/até), valor (mín/máx, em centavos), opcoes (lista), ou false para não filtrar. */
    filtro?: "texto" | "data" | "valor" | "opcoes" | false;
  };
};

export interface Filtro<T> {
  rotulo: string;
  opcoes: readonly string[] | Record<string, string>;
  valor: (linha: T) => string | undefined;
}

export function acoes<T>(itens: (linha: T) => { rotulo: string; aoClicar: () => void; perigo?: boolean }[]): Coluna<T> {
  return {
    id: "acoes",
    header: "",
    enableSorting: false,
    cell: ({ row }) => (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Ações do registro" onClick={(e) => e.stopPropagation()} />}>
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {itens(row.original).map((a) => (
            <DropdownMenuItem key={a.rotulo} onClick={(e) => { e.stopPropagation(); a.aoClicar(); }} variant={a.perigo ? "destructive" : "default"}>{a.rotulo}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  };
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const isoParaBR = (s: string) => (/^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s);
const filtroTexto: FilterFn<unknown> = (row, id, f: string) => {
  const v = row.getValue(id);
  const t = v === undefined || v === null ? "" : String(v);
  return semAcento(`${t} ${isoParaBR(t)}`).includes(semAcento(f));
};
const filtroIntervalo: FilterFn<unknown> = (row, id, [de, ate]: [string?, string?]) => {
  const v = row.getValue(id);
  if (v === undefined || v === null || v === "") return !de && !ate;
  return (!de || (v as string | number) >= de) && (!ate || (v as string | number) <= ate);
};
const filtroValor: FilterFn<unknown> = (row, id, [min, max]: [string?, string?]) => {
  const v = Number(row.getValue(id) ?? 0) / 100;
  const n = (x?: string) => (x ? Number(x.replace(/\./g, "").replace(",", ".")) : NaN);
  return (isNaN(n(min)) || v >= n(min)) && (isNaN(n(max)) || v <= n(max));
};
const filtroOpcao: FilterFn<unknown> = (row, id, f: string) => String(row.getValue(id) ?? "") === f;
const FILTROS_FN = { texto: filtroTexto, data: filtroIntervalo, valor: filtroValor, opcoes: filtroOpcao };

export function DataTable<T>({ colunas, dados, busca, filtros = [], aoAbrir, vazio, tamanho = 10, acima, filtrosColuna }: {
  colunas: Coluna<T>[];
  dados: T[];
  /** Texto pesquisável de cada linha; ausente = sem campo de busca. */
  busca?: (linha: T) => string;
  filtros?: Filtro<T>[];
  aoAbrir?: (linha: T) => void;
  vazio: React.ReactNode;
  tamanho?: number;
  acima?: React.ReactNode;
  /** Mostra o painel "Filtrar por coluna" com um filtro para cada coluna. */
  filtrosColuna?: boolean;
}) {
  const [colFiltros, setColFiltros] = useState<ColumnFiltersState>([]);
  const [painel, setPainel] = useState(false);
  const colunasComFiltro = useMemo(() => colunas.map((c) => {
    const tipo = (c.meta as Coluna<T>["meta"])?.filtro ?? "texto";
    return tipo === false ? { ...c, enableColumnFilter: false } : { ...c, filterFn: FILTROS_FN[tipo] as FilterFn<T> };
  }), [colunas]);
  const [q, setQ] = useState("");
  const [selecao, setSelecao] = useState<Record<string, string>>({});
  const [sorting, setSorting] = useState<SortingState>([]);

  const filtradas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return dados.filter((d) => (!t || busca?.(d).toLowerCase().includes(t)) && filtros.every((f) => !selecao[f.rotulo] || f.valor(d) === selecao[f.rotulo]));
  }, [dados, q, selecao, busca, filtros]);

  // eslint-disable-next-line react-hooks/incompatible-library -- API do TanStack Table
  const tabela = useReactTable({
    data: filtradas,
    columns: colunasComFiltro,
    state: { sorting, columnFilters: colFiltros },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColFiltros,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: tamanho } },
    // Reset automático da TanStack dispara a cada novo array de dados; como as telas recriam
    // busca/filtros a cada render, isso virava um laço infinito e travava a página. Reset manual abaixo.
    autoResetPageIndex: false,
  });

  // Volta à primeira página ao buscar/filtrar; se a lista encolher, não fica numa página vazia.
  useEffect(() => { tabela.setPageIndex(0); }, [q, selecao, colFiltros, tabela]);
  const totalFiltrado = tabela.getFilteredRowModel().rows.length;
  const paginas = Math.max(1, Math.ceil(totalFiltrado / tabela.getState().pagination.pageSize));
  const paginaAtual = tabela.getState().pagination.pageIndex;
  useEffect(() => { if (paginaAtual >= paginas) tabela.setPageIndex(paginas - 1); }, [paginaAtual, paginas, tabela]);

  if (!dados.length) return <>{acima}{vazio}</>;
  const { pageIndex, pageSize } = tabela.getState().pagination;
  const total = totalFiltrado;
  const filtraveis = tabela.getAllLeafColumns().filter((c) => c.getCanFilter() && typeof c.columnDef.header === "string" && c.columnDef.header);
  const ativos = colFiltros.filter((f) => (Array.isArray(f.value) ? f.value.some(Boolean) : !!f.value)).length;
  const campoFiltro = (c: (typeof filtraveis)[number]) => {
    const tipo = (c.columnDef.meta as Coluna<T>["meta"])?.filtro ?? "texto";
    const v = c.getFilterValue();
    const rot = String(c.columnDef.header);
    const cls = cn(classeCampo, "min-h-9");
    if (tipo === "data" || tipo === "valor") {
      const [de, ate] = (v as [string?, string?]) ?? [];
      const tp = tipo === "data" ? "date" : "text";
      return (
        <div key={c.id} className="flex flex-col gap-1 text-[13px] text-muted-foreground sm:col-span-2">{rot}{tipo === "valor" ? " (R$)" : ""} <span className="sr-only">de / até</span>
          <div className="flex items-center gap-1">
            <input type={tp} inputMode={tipo === "valor" ? "decimal" : undefined} aria-label={`${rot} de`} placeholder={tipo === "valor" ? "mín." : undefined} className={cn(cls, "min-w-0 flex-1")} value={de ?? ""} onChange={(e) => c.setFilterValue([e.target.value || undefined, ate])} />
            <input type={tp} inputMode={tipo === "valor" ? "decimal" : undefined} aria-label={`${rot} até`} placeholder={tipo === "valor" ? "máx." : undefined} className={cn(cls, "min-w-0 flex-1")} value={ate ?? ""} onChange={(e) => c.setFilterValue([de, e.target.value || undefined])} />
          </div>
        </div>
      );
    }
    if (tipo === "opcoes") {
      const valores = [...new Set(tabela.getCoreRowModel().rows.map((r) => String(r.getValue(c.id) ?? "")).filter(Boolean))].sort();
      return (
        <label key={c.id} className="flex flex-col gap-1 text-[13px] text-muted-foreground">{rot}
          <select className={cls} value={(v as string) ?? ""} onChange={(e) => c.setFilterValue(e.target.value || undefined)}>
            <option value="">Todos</option>{valores.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      );
    }
    return (
      <label key={c.id} className="flex flex-col gap-1 text-[13px] text-muted-foreground">{rot}
        <input className={cls} value={(v as string) ?? ""} onChange={(e) => c.setFilterValue(e.target.value || undefined)} />
      </label>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {acima}
      <div className={cn(classeCard, "flex min-w-0 flex-col gap-4")}>
      {(busca || filtros.length > 0 || filtrosColuna) && (
        <div className="flex flex-wrap items-end gap-3">
          {busca && (
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-[13px] text-muted-foreground">Buscar
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className={classeCampo} />
            </label>
          )}
          {filtros.map((f) => (
            <label key={f.rotulo} className="flex flex-col gap-1 text-[13px] text-muted-foreground">{f.rotulo}
              <select className={classeCampo} value={selecao[f.rotulo] ?? ""} onChange={(e) => setSelecao({ ...selecao, [f.rotulo]: e.target.value })}>
                <option value="">Todos</option>
                {(Array.isArray(f.opcoes) ? f.opcoes.map((o) => [o, o]) : Object.entries(f.opcoes)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          ))}
          {filtrosColuna && (
            <Button type="button" variant={ativos ? "default" : "outline"} onClick={() => setPainel(!painel)} aria-expanded={painel}>
              Filtrar por coluna{ativos ? ` (${ativos})` : ""}
            </Button>
          )}
        </div>
      )}
      {filtrosColuna && painel && (
        <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{filtraveis.map(campoFiltro)}</div>
          {ativos > 0 && <Button type="button" variant="ghost" className="self-start" onClick={() => setColFiltros([])}>Limpar filtros das colunas</Button>}
        </div>
      )}
      {total === 0 ? (
        <EmptyState titulo="Sem resultados para estes filtros" descricao="Ajuste a busca ou limpe os filtros." />
      ) : (
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              {tabela.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b">
                  {hg.headers.map((h) => {
                    const meta = h.column.columnDef.meta as Coluna<T>["meta"];
                    const ordem = h.column.getIsSorted();
                    return (
                      <th key={h.id} scope="col" aria-sort={ordem === "asc" ? "ascending" : ordem === "desc" ? "descending" : undefined} className={cn("py-2.5 pr-4 text-left text-[13px] font-medium whitespace-nowrap text-muted-foreground last:pr-0", meta?.direita && "text-right", meta?.secundaria && "hidden lg:table-cell", meta?.larga && "hidden 2xl:table-cell", meta?.media && "hidden md:table-cell")}>
                        {h.column.getCanSort() ? (
                          <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex min-h-6 items-center gap-1 hover:text-foreground">
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {ordem === "asc" && <ArrowUp className="size-3" />}
                            {ordem === "desc" && <ArrowDown className="size-3" />}
                          </button>
                        ) : flexRender(h.column.columnDef.header, h.getContext())}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {tabela.getRowModel().rows.map((r) => (
                <tr key={r.id} onClick={aoAbrir ? () => aoAbrir(r.original) : undefined} className={cn("border-b last:border-0", aoAbrir && "cursor-pointer hover:bg-muted")}>
                  {r.getVisibleCells().map((c) => {
                    const meta = c.column.columnDef.meta as Coluna<T>["meta"];
                    return (
                      <td key={c.id} className={cn("h-12 py-1.5 pr-4 whitespace-nowrap last:pr-0", meta?.direita && "text-right", meta?.secundaria && "hidden lg:table-cell", meta?.larga && "hidden 2xl:table-cell", meta?.media && "hidden md:table-cell")}>
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 0 && (
        <div className="flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <span>{pageIndex * pageSize + 1}–{Math.min(total, (pageIndex + 1) * pageSize)} de {total}</span>
          {total > pageSize && (
            <span className="flex gap-1">
              <Button variant="ghost" disabled={!tabela.getCanPreviousPage()} onClick={() => tabela.previousPage()}>Anterior</Button>
              <Button variant="ghost" disabled={!tabela.getCanNextPage()} onClick={() => tabela.nextPage()}>Próxima</Button>
            </span>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
