"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { EmptyState, LinkBotao, LoadingState } from "@/components/common";
import { modoNuvem, sair } from "@/services/repository";

export default function Sair() {
  const router = useRouter();
  useEffect(() => {
    if (modoNuvem) void sair().then(() => router.replace("/entrar"));
  }, [router]);
  if (modoNuvem) return <LoadingState />;
  return (
    <EmptyState titulo="Modo demonstração" descricao="Sem Supabase configurado não há sessão para encerrar.">
      <LinkBotao href="/dashboard" variant="outline">Voltar para a Visão Geral</LinkBotao>
    </EmptyState>
  );
}
