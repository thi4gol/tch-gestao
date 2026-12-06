// Ponte entre o relatório da tela e o documento impresso: mesma fonte, mesmos números.
import { textoPeriodo } from "@/components/common";
import { documentoRelatorio, type DadosRelatorio } from "@/documentos/templates";
import type { Documento } from "@/documentos/modelo";
import type { Dados } from "@/services/repository";
import type { Config } from "@/types/domain";
import { celulaTexto, comColunas, type FiltrosRel, type Relatorio } from "./montar";

export function filtrosAtivos(f: FiltrosRel, dados: Dados): [string, string][] {
  return [
    ["Período", textoPeriodo(f.periodo)],
    ...(f.categoria ? [["Categoria", f.categoria] as [string, string]] : []),
    ...(f.responsavel ? [["Responsável", f.responsavel] as [string, string]] : []),
    ...(f.clienteId ? [["Cliente", dados.clientes.find((c) => c.id === f.clienteId)?.nome ?? "—"] as [string, string]] : []),
    ...(f.forma ? [["Forma de pagamento", f.forma] as [string, string]] : []),
  ];
}

export function documentoDoRelatorio(r: Relatorio, f: FiltrosRel, dados: Dados & { demonstracao: boolean }, cfg: Config, opcoes: { colunas?: string[]; resumido?: boolean; observacoes?: string; por: string }): Documento {
  const blocos = (opcoes.resumido ? r.blocos.slice(0, 1) : r.blocos).map((b, i) => {
    const t = i === 0 ? comColunas(b, opcoes.colunas) : b;
    const moeda = new Set(t.moeda ?? []);
    return {
      titulo: t.titulo, colunas: t.colunas, direita: [...moeda, ...(t.direita ?? [])],
      linhas: t.linhas.map((l) => l.map((c, j) => celulaTexto(c, moeda.has(j)))),
      total: t.total?.map((c, j) => celulaTexto(c, moeda.has(j))),
    };
  });
  const dadosDoc: DadosRelatorio = {
    titulo: r.titulo, periodo: textoPeriodo(f.periodo), filtros: filtrosAtivos(f, dados), resumo: r.resumo.map(({ rotulo, valor }) => ({ rotulo, valor })),
    blocos, observacoes: [r.nota, opcoes.observacoes].filter(Boolean).join("\n\n") || undefined,
  };
  return documentoRelatorio(dadosDoc, cfg, dados.demonstracao, opcoes.por);
}
