// Alertas do sistema: a mesma lista alimenta o sino do topo e as notificações no celular.
// Puro (sem React), para rodar também no servidor que envia as notificações.
import { emAberto, pagamentoVencido } from "./calc";
import { despesaAberta } from "./financeiro";
import { demandaAtrasada, demandaVenceHoje } from "./gestao";
import { formatarBRL, formatarData, somarDias } from "./format";
import { podeVer } from "./permissoes";
import { saldosEstoque } from "./estoque";
import { responsaveisDe } from "./tarefas";
import type { MovimentoEstoque, ProdutoServico, Compromisso, Data, Demanda, Despesa, Empreitada, Pagamento, Proposta, Publicacao, Tarefa, Usuario, Venda } from "@/types/domain";

export interface Alerta {
  /** Identifica o alerta no dia, para não notificar a mesma coisa duas vezes. */
  chave: string;
  texto: string;
  detalhe: string;
  href: string;
  critico: boolean;
  /** Pessoas a quem o alerta diz respeito; vazio = todos que podem ver a tela. */
  para?: string[];
}

export interface BaseAlertas {
  pagamentos: Pagamento[]; vendas: Venda[]; compromissos: Compromisso[]; tarefas: Tarefa[]; empreitadas: Empreitada[];
  publicacoes: Publicacao[]; despesas?: Despesa[]; demandas?: Demanda[]; propostas?: Proposta[]; produtos?: ProdutoServico[]; estoque?: MovimentoEstoque[];
}

export function alertasDoSistema(b: BaseAlertas, d: Data): Alerta[] {
  const ativos = new Set(b.vendas.filter((v) => v.status !== "cancelada" && v.status !== "rascunho").map((v) => v.id));
  const lista: Alerta[] = [];
  const add = (a: Alerta) => lista.push(a);

  for (const p of b.pagamentos) {
    if (!ativos.has(p.vendaId) || emAberto(p) === 0) continue;
    const venda = b.vendas.find((v) => v.id === p.vendaId);
    if (pagamentoVencido(p, d)) add({ chave: `rec-venc-${p.id}`, texto: `Pagamento vencido: ${venda?.codigo}`, detalhe: `${formatarBRL(emAberto(p))}, venceu em ${formatarData(p.vencimento)}`, href: `/vendas/${p.vendaId}`, critico: true });
    else if (p.vencimento <= somarDias(d, 7)) add({ chave: `rec-prox-${p.id}`, texto: p.vencimento === d ? `Pagamento vence hoje: ${venda?.codigo}` : `Pagamento próximo: ${venda?.codigo}`, detalhe: `${formatarBRL(emAberto(p))}, vence em ${formatarData(p.vencimento)}`, href: `/vendas/${p.vendaId}`, critico: false });
  }
  for (const x of b.despesas ?? []) {
    if (despesaAberta(x) === 0) continue;
    if (x.vencimento < d) add({ chave: `pag-venc-${x.id}`, texto: `Conta a pagar vencida: ${x.descricao}`, detalhe: `${formatarBRL(despesaAberta(x))}, venceu em ${formatarData(x.vencimento)}`, href: "/financeiro?aba=pagar", critico: true });
    else if (x.vencimento <= somarDias(d, 3)) add({ chave: `pag-prox-${x.id}`, texto: x.vencimento === d ? `Conta vence hoje: ${x.descricao}` : `Conta a pagar próxima: ${x.descricao}`, detalhe: `${formatarBRL(despesaAberta(x))}, vence em ${formatarData(x.vencimento)}`, href: "/financeiro?aba=pagar", critico: x.vencimento === d });
  }
  for (const c of b.compromissos) if (c.status === "agendado" && c.data >= d && c.data <= somarDias(d, 2))
    add({ chave: `comp-${c.id}`, texto: `Compromisso: ${c.titulo}`, detalhe: `${formatarData(c.data)} às ${c.inicio}`, href: "/agenda", critico: false, para: c.responsavel ? [c.responsavel] : undefined });
  for (const t of b.tarefas) {
    if (!t.data || !(t.status === "pendente" || t.status === "andamento")) continue;
    const para = responsaveisDe(t);
    if (t.data < d) add({ chave: `tar-atr-${t.id}`, texto: `Tarefa atrasada: ${t.titulo}`, detalhe: `Prazo ${formatarData(t.data)}`, href: "/tarefas", critico: true, para });
    else if (t.data === d) add({ chave: `tar-hoje-${t.id}`, texto: `Tarefa para hoje: ${t.titulo}`, detalhe: t.hora ? `Às ${t.hora}` : "Hoje", href: "/tarefas", critico: false, para });
  }
  for (const x of b.demandas ?? []) {
    if (demandaAtrasada(x, d)) add({ chave: `dem-atr-${x.id}`, texto: `Demanda atrasada: ${x.titulo}`, detalhe: `${x.responsavel} · prazo ${formatarData(x.prazo)}`, href: "/gestao?aba=demandas", critico: true });
    else if (demandaVenceHoje(x, d)) add({ chave: `dem-hoje-${x.id}`, texto: `Demanda vence hoje: ${x.titulo}`, detalhe: x.responsavel, href: "/gestao?aba=demandas", critico: false });
  }
  for (const e of b.empreitadas) if (e.fimPrevisto && e.fimPrevisto < d && e.status !== "concluida" && e.status !== "cancelada")
    add({ chave: `obra-${e.id}`, texto: `Prazo crítico: ${e.codigo}`, detalhe: `${e.titulo}, previsto ${formatarData(e.fimPrevisto)}`, href: `/empreitadas/${e.id}`, critico: true });
  for (const p of b.propostas ?? []) {
    if (p.status === "aguardando") add({ chave: `prop-apr-${p.id}`, texto: `Proposta aguardando aprovação: ${p.codigo}`, detalhe: "Aprovar o preço para poder enviar", href: "/propostas", critico: false });
    else if (p.status === "enviada" && p.validade >= d && p.validade <= somarDias(d, 2)) add({ chave: `prop-val-${p.id}`, texto: `Proposta vence em breve: ${p.codigo}`, detalhe: `Validade ${formatarData(p.validade)}`, href: "/propostas", critico: false });
  }
  for (const p of b.publicacoes) {
    if (p.status === "revisao") add({ chave: `pub-rev-${p.id}`, texto: `Aguardando revisão: ${p.titulo}`, detalhe: formatarData(p.data), href: "/marketing/calendario", critico: false });
    if (p.data < d && p.status !== "publicado" && p.status !== "cancelado") add({ chave: `pub-atr-${p.id}`, texto: `Publicação atrasada: ${p.titulo}`, detalhe: formatarData(p.data), href: "/marketing/calendario", critico: true });
  }
  for (const e of saldosEstoque(b.produtos ?? [], b.estoque ?? [], b.vendas, b.despesas ?? [])) {
    if (e.saldo < 0) add({ chave: `est-neg-${e.produto.id}`, texto: `Estoque negativo: ${e.produto.nome}`, detalhe: `${e.saldo} ${e.produto.unidade}: vendido mais do que há em estoque`, href: "/estoque", critico: true });
    else if (e.baixo) add({ chave: `est-baixo-${e.produto.id}`, texto: e.saldo === 0 ? `Sem estoque: ${e.produto.nome}` : `Estoque baixo: ${e.produto.nome}`, detalhe: `${e.saldo} ${e.produto.unidade} (mínimo ${e.produto.estoqueMinimo})`, href: "/estoque", critico: false });
  }
  return lista.sort((a, b2) => Number(b2.critico) - Number(a.critico));
}

/** Só o que a pessoa pode ver (telas liberadas) e o que é dela (tarefas e compromissos). */
export function alertasPara(lista: Alerta[], u: Pick<Usuario, "nome" | "papel" | "permissoes">): Alerta[] {
  const gestor = u.papel === "admin" || u.papel === "gestor";
  return lista.filter((a) => podeVer(u, a.href.split("?")[0]) && (!a.para?.length || gestor || a.para.includes(u.nome)));
}
