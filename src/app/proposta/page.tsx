import { Acesso } from "@/components/acesso";
import PropostaModelo from "@/features/propostas/PropostaModelo";

// Fora do AppShell: a página é só o documento, pronta para imprimir ou salvar em PDF.
export default function Page() {
  return <Acesso><PropostaModelo /></Acesso>;
}
