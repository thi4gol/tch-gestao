import { EmptyState, LinkBotao } from "@/components/common";

export default function NaoEncontrado() {
  return (
    <main className="p-10">
      <EmptyState titulo="Página não encontrada" descricao="O endereço não existe ou o registro foi removido.">
        <LinkBotao href="/dashboard" variant="outline">Ir para a Visão Geral</LinkBotao>
      </EmptyState>
    </main>
  );
}
