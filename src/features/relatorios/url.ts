// Filtros do relatório na URL: a prévia do documento reconstrói exatamente o que estava na tela.
import type { FiltrosRel, IdRelatorio } from "./montar";
import { RELATORIOS } from "./montar";

export function urlDocumentoRelatorio(id: IdRelatorio, f: FiltrosRel, colunas?: string[]): string {
  const q = new URLSearchParams({ tipo: "relatorio", rel: id, de: f.periodo.de, ate: f.periodo.ate });
  if (f.categoria) q.set("categoria", f.categoria);
  if (f.responsavel) q.set("responsavel", f.responsavel);
  if (f.clienteId) q.set("cliente", f.clienteId);
  if (f.forma) q.set("forma", f.forma);
  if (colunas) q.set("colunas", colunas.join("|"));
  return `/documentos/visualizar?${q}`;
}

export function lerFiltros(q: URLSearchParams, padrao: FiltrosRel): { id: IdRelatorio; filtros: FiltrosRel; colunas?: string[] } {
  const rel = q.get("rel");
  const id = (RELATORIOS.some((r) => r.id === rel) ? rel : "vendas") as IdRelatorio;
  const de = q.get("de");
  const ate = q.get("ate");
  return {
    id,
    filtros: {
      periodo: de && ate ? { de, ate } : padrao.periodo,
      categoria: q.get("categoria") ?? "", responsavel: q.get("responsavel") ?? "", clienteId: q.get("cliente") ?? "", forma: q.get("forma") ?? "",
    },
    colunas: q.get("colunas")?.split("|"),
  };
}
