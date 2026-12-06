"use client";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common";

export default function Erro({ reset }: { reset: () => void }) {
  return (
    <EmptyState titulo="Falha ao carregar" descricao="Algo deu errado nesta tela. Seus dados não foram alterados.">
      <Button variant="outline" onClick={reset}>Tentar novamente</Button>
    </EmptyState>
  );
}
