"use client";
// Exclusão definitiva de lançamentos, com confirmação e limpeza do que depende do registro
// (ex.: excluir uma venda leva junto as parcelas e os anexos dela).
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common";
import { repos, useDados, useUsuarioAtual, type Dados } from "@/services/repository";
import { pode } from "@/lib/permissoes";
import { BUCKET_ANEXOS, supabase } from "@/services/supabase";
import type { ID } from "@/types/domain";

export type Excluivel = "clientes" | "vendas" | "pagamentos" | "despesas" | "empreitadas" | "compromissos" | "propostas" | "vendedores";

const NOMES: Record<Excluivel, string> = {
  clientes: "este cliente", vendas: "esta venda", pagamentos: "esta parcela", despesas: "esta conta",
  empreitadas: "esta empreitada", compromissos: "este compromisso", propostas: "esta proposta", vendedores: "este vendedor",
};

/** Motivo para não excluir (registro com vínculos que se perderiam), ou null se pode. */
export function impedimento(tipo: Excluivel, id: ID, d: Dados): string | null {
  if (tipo === "clientes") {
    const n = d.vendas.filter((v) => v.clienteId === id).length + d.propostas.filter((p) => p.clienteId === id).length;
    return n ? `Este cliente tem ${n} venda(s) ou proposta(s). Exclua-as antes, ou use Arquivar.` : null;
  }
  if (tipo === "vendedores") {
    const n = d.vendas.filter((v) => v.vendedorId === id).length;
    return n ? `Este vendedor está em ${n} venda(s). Troque o vendedor dessas vendas antes, ou use Inativar.` : null;
  }
  return null;
}

async function removerAnexos(d: Dados, de: string, id: ID) {
  for (const a of d.anexos.filter((x) => x.de === de && x.deId === id)) {
    if (a.caminho && supabase) await supabase.storage.from(BUCKET_ANEXOS).remove([a.caminho]);
    await repos.anexos.remove(a.id);
  }
}

export async function excluirRegistro(tipo: Excluivel, id: ID, d: Dados) {
  if (tipo === "vendas") {
    for (const p of d.pagamentos.filter((x) => x.vendaId === id)) { await removerAnexos(d, "pagamento", p.id); await repos.pagamentos.remove(p.id); }
    for (const p of d.propostas.filter((x) => x.vendaId === id)) await repos.propostas.update(p.id, { vendaId: undefined });
  }
  if (tipo === "propostas") for (const v of d.vendas.filter((x) => x.propostaId === id)) await repos.vendas.update(v.id, { propostaId: undefined });
  const de = { vendas: "venda", pagamentos: "pagamento", despesas: "despesa", empreitadas: "empreitada", clientes: "cliente" }[tipo as string];
  if (de) await removerAnexos(d, de, id);
  await repos[tipo].remove(id);
}

/** Uso: const ex = useExclusao(); … ex.pedir("vendas", v.id, v.codigo) … {ex.dialogo} */
export function useExclusao(aoExcluir?: () => void) {
  const dados = useDados();
  const usuario = useUsuarioAtual();
  const [alvo, setAlvo] = useState<{ tipo: Excluivel; id: ID; rotulo?: string } | null>(null);
  const pedir = (tipo: Excluivel, id: ID, rotulo?: string) => {
    if (!pode(usuario, "registros.excluir")) { toast.error("Seu usuário não tem permissão para excluir lançamentos."); return; }
    const motivo = impedimento(tipo, id, dados);
    if (motivo) { toast.error(motivo); return; }
    setAlvo({ tipo, id, rotulo });
  };
  const extra = alvo?.tipo === "vendas" ? " As parcelas e anexos desta venda também serão excluídos." : "";
  const dialogo = (
    <ConfirmDialog
      aberto={!!alvo} titulo={`Excluir ${alvo ? NOMES[alvo.tipo] : ""}?`} confirmar="Excluir definitivamente"
      descricao={`${alvo?.rotulo ? `${alvo.rotulo}. ` : ""}Esta ação não pode ser desfeita.${extra}`}
      aoCancelar={() => setAlvo(null)}
      aoConfirmar={() => {
        const a = alvo!; setAlvo(null);
        void excluirRegistro(a.tipo, a.id, dados).then(() => { toast.success("Excluído."); aoExcluir?.(); }, () => toast.error("Não foi possível excluir. Verifique sua permissão."));
      }}
    />
  );
  return { pedir, dialogo };
}
