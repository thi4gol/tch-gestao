// Avisos na hora em que alguém lança algo (venda, cliente, recebimento...). Puro, para o servidor de push.
// Vencimentos e atrasos continuam no resumo diário das 8h (alertas.ts).
import { totalFinal } from "./calc";
import { formatarBRL, formatarData } from "./format";
import { responsaveisDe } from "./tarefas";
import type { Alerta } from "./alertas";
import type { Cliente, Compromisso, Demanda, Despesa, Empreitada, Pagamento, Proposta, Tarefa, Venda } from "@/types/domain";

export const TABELAS_EVENTO = ["vendas", "clientes", "propostas", "pagamentos", "despesas", "compromissos", "demandas", "tarefas", "empreitadas"] as const;
export type TabelaEvento = (typeof TABELAS_EVENTO)[number];
export type TipoEvento = "criado" | "recebido";

/** `cliente` e `venda` vêm do banco quando o registro aponta para eles. null = não avisa. */
export function alertaDoEvento(tabela: TabelaEvento, evento: TipoEvento, item: unknown, autor: string, rel: { cliente?: Cliente; venda?: Venda } = {}): Alerta | null {
  const por = autor ? ` · por ${autor}` : "";
  const cli = rel.cliente?.nome ?? "Cliente";
  const chave = `ev-${tabela}-${evento}-${(item as { id: string }).id}`;
  const a = (texto: string, detalhe: string, href: string, para?: string[]): Alerta => ({ chave, texto, detalhe, href, critico: false, para });

  if (tabela === "pagamentos") {
    const p = item as Pagamento;
    const ultimo = p.recebimentos.at(-1);
    if (evento !== "recebido" || !ultimo) return null;
    return a(`Pagamento recebido: ${rel.venda?.codigo ?? "venda"}`, `${formatarBRL(ultimo.valor)} via ${ultimo.forma ?? p.forma} · ${cli}${por}`, `/vendas/${p.vendaId}`);
  }
  if (evento !== "criado") return null;
  switch (tabela) {
    case "vendas": {
      const v = item as Venda;
      if (v.status === "rascunho") return null;
      return a(`Nova venda ${v.codigo}`, `${cli} · ${formatarBRL(totalFinal(v))}${por}`, `/vendas/${v.id}`);
    }
    case "clientes": {
      const c = item as Cliente;
      return a(`Novo cliente: ${c.nome}`, [c.cidade, autor && `cadastrado por ${autor}`].filter(Boolean).join(" · ") || "Cadastro novo", `/clientes/${c.id}`);
    }
    case "propostas": {
      const p = item as Proposta;
      return a(`Nova proposta ${p.codigo}`, `${cli} · ${formatarBRL(totalFinal(p))}${por}`, "/propostas");
    }
    case "despesas": {
      const d = item as Despesa & { vencimento: string };
      return a(`Nova conta a pagar: ${d.descricao}`, `${formatarBRL(d.valor)} · vence ${formatarData(d.vencimento)}${por}`, "/financeiro?aba=pagar");
    }
    case "compromissos": {
      const c = item as Compromisso;
      return a(`Novo compromisso: ${c.titulo}`, `${formatarData(c.data)} às ${c.inicio}${por}`, "/agenda", c.responsavel ? [c.responsavel] : undefined);
    }
    case "demandas": {
      const d = item as Demanda;
      return a(`Nova demanda: ${d.titulo}`, `Para ${d.responsavel}${por}`, "/gestao?aba=demandas", [d.responsavel]);
    }
    case "tarefas": {
      const t = item as Tarefa;
      return a(`Nova tarefa: ${t.titulo}`, `Para ${t.responsavel}${por}`, "/tarefas", responsaveisDe(t));
    }
    case "empreitadas": {
      const e = item as Empreitada;
      return a(`Nova empreitada ${e.codigo}`, `${e.titulo} · ${cli}${por}`, `/empreitadas/${e.id}`);
    }
  }
}
