import { responsaveisDe } from "@/lib/tarefas";
// Regras do painel de gestão: situação das demandas, carga por pessoa e o relatório diário/semanal.
// Funções puras: a tela, a impressão e o texto para WhatsApp saem do mesmo objeto.
import type { Data, Demanda, Empreitada, Pagamento, Proposta, Tarefa, Venda } from "@/types/domain";
import { STATUS_DEMANDA, STATUS_EMPREITADA, STATUS_VENDA } from "@/types/domain";
import { noPeriodo, recebidoNoPeriodo, totalFinal, vendaContada, type Periodo } from "./calc";
import { formatarBRL, formatarData, inicioDaSemana, somarDias } from "./format";

export const PESO_PRIORIDADE = { urgente: 0, alta: 1, media: 2, baixa: 3 } as const;

export const demandaAberta = (d: Pick<Demanda, "status">) => d.status === "nova" || d.status === "andamento" || d.status === "aguardando";
export const demandaAtrasada = (d: Pick<Demanda, "status" | "prazo">, dia: Data) => demandaAberta(d) && !!d.prazo && d.prazo < dia;
export const demandaVenceHoje = (d: Pick<Demanda, "status" | "prazo">, dia: Data) => demandaAberta(d) && d.prazo === dia;

/** Ordem de trabalho: atrasadas primeiro, depois por prazo e prioridade; sem prazo vai para o fim. */
export function ordenarDemandas<T extends Pick<Demanda, "prazo" | "prioridade">>(lista: T[]): T[] {
  return [...lista].sort((a, b) => (a.prazo ?? "9").localeCompare(b.prazo ?? "9") || PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade]);
}

export interface CargaPessoa {
  pessoa: string;
  abertas: number;
  atrasadas: number;
  hoje: number;
  concluidasPeriodo: number;
}

/** Quanto cada pessoa tem em mãos: ajuda a delegar sem sobrecarregar ninguém. */
export function cargaPorPessoa(equipe: readonly string[], demandas: Demanda[], tarefas: Tarefa[], dia: Data, periodo: Periodo): CargaPessoa[] {
  const tarefaAberta = (t: Tarefa) => t.status === "pendente" || t.status === "andamento";
  return equipe.map((pessoa) => {
    const dm = demandas.filter((d) => d.responsavel === pessoa);
    const tf = tarefas.filter((t) => responsaveisDe(t).includes(pessoa));
    return {
      pessoa,
      abertas: dm.filter(demandaAberta).length + tf.filter(tarefaAberta).length,
      atrasadas: dm.filter((d) => demandaAtrasada(d, dia)).length + tf.filter((t) => tarefaAberta(t) && !!t.data && t.data < dia).length,
      hoje: dm.filter((d) => demandaVenceHoje(d, dia)).length + tf.filter((t) => tarefaAberta(t) && t.data === dia).length,
      concluidasPeriodo: dm.filter((d) => d.status === "concluida" && noPeriodo(d.concluidaEm, periodo)).length
        + tf.filter((t) => t.status === "concluida" && noPeriodo(t.atualizadoEm.slice(0, 10), periodo)).length,
    };
  });
}

/** Etapas da produção a partir do status da venda: confirmada → em produção → pronta → entregue. */
export const ETAPAS_PRODUCAO = ["confirmada", "producao", "pronta"] as const;
export const ROTULO_ETAPA: Record<(typeof ETAPAS_PRODUCAO)[number], string> = {
  confirmada: "Aguardando fabricação",
  producao: "Em fabricação",
  pronta: "Pronto para entrega/montagem",
};
export const PROXIMA_ETAPA: Record<(typeof ETAPAS_PRODUCAO)[number], Venda["status"]> = { confirmada: "producao", producao: "pronta", pronta: "entregue" };

export const empreitadaAtiva = (e: Pick<Empreitada, "status">) => e.status !== "concluida" && e.status !== "cancelada";

export interface Relatorio {
  tipo: "diario" | "semanal";
  periodo: Periodo;
  comercial: { vendas: number; valorVendas: number; recebido: number; propostasAbertas: number; valorPropostas: number };
  demandas: { recebidas: Demanda[]; concluidas: Demanda[]; atrasadas: Demanda[]; emAndamento: Demanda[]; semRetorno: Demanda[] };
  producao: { fabricacao: Venda[]; prontas: Venda[]; entregues: Venda[]; obras: Empreitada[] };
  proximos: Demanda[];
}

export function periodoDoRelatorio(tipo: "diario" | "semanal", dia: Data): Periodo {
  return tipo === "diario" ? { de: dia, ate: dia } : { de: inicioDaSemana(dia), ate: somarDias(inicioDaSemana(dia), 6) };
}

export function montarRelatorio(
  tipo: "diario" | "semanal",
  dia: Data,
  d: { demandas: Demanda[]; vendas: Venda[]; pagamentos: Pagamento[]; propostas: Proposta[]; empreitadas: Empreitada[] },
): Relatorio {
  const periodo = periodoDoRelatorio(tipo, dia);
  const vendasPeriodo = d.vendas.filter((v) => vendaContada(v) && noPeriodo(v.data, periodo));
  const propostasAbertas = d.propostas.filter((p) => p.status === "aguardando" || p.status === "aprovada" || p.status === "enviada");
  const horizonte = somarDias(periodo.ate, tipo === "diario" ? 1 : 7);
  return {
    tipo,
    periodo,
    comercial: {
      vendas: vendasPeriodo.length,
      valorVendas: vendasPeriodo.reduce((s, v) => s + totalFinal(v), 0),
      recebido: recebidoNoPeriodo(d.pagamentos, periodo),
      propostasAbertas: propostasAbertas.length,
      valorPropostas: propostasAbertas.reduce((s, p) => s + totalFinal(p), 0),
    },
    demandas: {
      recebidas: d.demandas.filter((x) => noPeriodo(x.recebidaEm, periodo)),
      concluidas: d.demandas.filter((x) => x.status === "concluida" && noPeriodo(x.concluidaEm, periodo)),
      atrasadas: ordenarDemandas(d.demandas.filter((x) => demandaAtrasada(x, dia))),
      emAndamento: ordenarDemandas(d.demandas.filter((x) => x.status === "andamento" || x.status === "aguardando")),
      semRetorno: d.demandas.filter((x) => x.status === "concluida" && !x.retornoDado),
    },
    producao: {
      fabricacao: d.vendas.filter((v) => v.status === "confirmada" || v.status === "producao"),
      prontas: d.vendas.filter((v) => v.status === "pronta"),
      entregues: d.vendas.filter((v) => v.status === "entregue" && noPeriodo(v.execucao?.data ?? v.atualizadoEm.slice(0, 10), periodo)),
      obras: d.empreitadas.filter(empreitadaAtiva),
    },
    proximos: ordenarDemandas(d.demandas.filter((x) => demandaAberta(x) && !!x.prazo && x.prazo >= dia && x.prazo <= horizonte)),
  };
}

/** Texto simples para colar no WhatsApp. */
export function relatorioEmTexto(r: Relatorio, empresa = "TCH Experiência"): string {
  const titulo = r.tipo === "diario" ? `Relatório do dia ${formatarData(r.periodo.de)}` : `Relatório da semana ${formatarData(r.periodo.de)} a ${formatarData(r.periodo.ate)}`;
  const item = (x: Demanda) => `• ${x.titulo} — ${x.responsavel}${x.prazo ? ` (prazo ${formatarData(x.prazo)})` : ""}`;
  const bloco = (t: string, l: string[]) => (l.length ? [`*${t}*`, ...l, ""] : []);
  const c = r.comercial;
  return [
    `*${empresa} — ${titulo}*`, "",
    "*Comercial*",
    `• Vendas fechadas: ${c.vendas} (${formatarBRL(c.valorVendas)})`,
    `• Recebido: ${formatarBRL(c.recebido)}`,
    `• Propostas em aberto: ${c.propostasAbertas} (${formatarBRL(c.valorPropostas)})`, "",
    ...bloco(`Demandas concluídas (${r.demandas.concluidas.length})`, r.demandas.concluidas.map((x) => `• ${x.titulo} — ${x.responsavel}${x.retorno ? `: ${x.retorno}` : ""}`)),
    ...bloco(`Em andamento (${r.demandas.emAndamento.length})`, r.demandas.emAndamento.map((x) => `${item(x)} · ${STATUS_DEMANDA[x.status]}`)),
    ...bloco(`Atrasadas (${r.demandas.atrasadas.length})`, r.demandas.atrasadas.map(item)),
    ...bloco("Produção", [
      ...r.producao.fabricacao.map((v) => `• ${v.codigo}: ${STATUS_VENDA[v.status]}`),
      ...r.producao.prontas.map((v) => `• ${v.codigo}: pronta para entrega/montagem`),
      ...r.producao.obras.map((e) => `• ${e.codigo} ${e.titulo}: ${STATUS_EMPREITADA[e.status]}`),
    ]),
    ...bloco(r.tipo === "diario" ? "Vencem hoje e amanhã" : "Vencem nos próximos 7 dias", r.proximos.map(item)),
  ].join("\n").trim();
}
