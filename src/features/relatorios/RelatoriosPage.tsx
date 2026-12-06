"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FiltroPeriodo, LoadingState, PageHeader, classeCampo, periodoDoPreset } from "@/components/common";
import { gerarPdf } from "@/documentos/pdf";
import { cn } from "@/lib/utils";
import { hoje } from "@/lib/format";
import { pode } from "@/lib/permissoes";
import { useFormas } from "@/features/pagamentos/pagamentos";
import { repos, useConfig, useDados, useUsuarioAtual, type Dados } from "@/services/repository";
import { CATEGORIAS_DESPESA } from "@/types/domain";
import { documentoDoRelatorio } from "./documento";
import { exportarTabela } from "./exportar";
import { RELATORIOS, comColunas, montarRelatorio, type FiltrosRel, type IdRelatorio, type Relatorio } from "./montar";
import { RelatorioView, useColunas } from "./RelatorioView";
import { lerFiltros, urlDocumentoRelatorio } from "./url";

const FINANCEIROS: IdRelatorio[] = ["despesas", "pagar", "fluxo", "gerencial"];

/** Filtros e ações de um relatório: compartilhado pela página de Relatórios e pelas abas do Financeiro. */
export function PainelRelatorio({ id, filtrosIniciais, colunasIniciais }: { id: IdRelatorio; filtrosIniciais?: FiltrosRel; colunasIniciais?: string[] }) {
  const dados = useDados();
  const cfg = useConfig();
  const usuario = useUsuarioAtual();
  const formas = useFormas();
  const router = useRouter();
  const [f, setF] = useState<FiltrosRel>(() => filtrosIniciais ?? { periodo: periodoDoPreset("mes"), categoria: "", responsavel: "", clienteId: "", forma: "" });
  const r: Relatorio = montarRelatorio(id, dados, cfg, f, hoje());
  const colunas = useColunas(r, colunasIniciais);
  const podeExportar = pode(usuario, "relatorios.exportar");
  const categorias = FINANCEIROS.includes(id) ? [...CATEGORIAS_DESPESA, ...cfg.categoriasDespesa] : cfg.categorias;
  const nomeArq = `${id}-${f.periodo.de}-a-${f.periodo.ate}`;

  const exportar = async (formato: "pdf" | "csv" | "xlsx") => {
    if (!r.blocos[0]?.linhas.length && formato !== "pdf") { toast.error("Não há linhas para exportar com estes filtros."); return; }
    try {
      if (formato === "pdf") {
        await gerarPdf(documentoDoRelatorio(r, f, dados, cfg, { colunas: colunas.visiveis, por: usuario?.nome ?? "" }));
        await repos.documentos.create({ tipo: "relatorio", titulo: r.titulo, acao: "PDF", por: usuario?.nome ?? "", href: urlDocumentoRelatorio(id, f, colunas.visiveis) });
      } else await exportarTabela(nomeArq, comColunas(r.blocos[0], colunas.visiveis), formato, dados.demonstracao);
      toast.success("Arquivo gerado no seu dispositivo.");
    } catch {
      toast.error("Não foi possível gerar o arquivo.");
    }
  };
  const seletor = (rotulo: string, valor: string, mudar: (v: string) => void, opcoes: [string, string][]) => (
    <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">{rotulo}
      <select className={cn(classeCampo, "w-auto")} value={valor} onChange={(e) => mudar(e.target.value)}>
        <option value="">Todos</option>{opcoes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
  const usaCliente = !["despesas", "pagar", "marketing"].includes(id);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <FiltroPeriodo periodo={f.periodo} aoMudar={(periodo) => setF({ ...f, periodo })} />
          {!["visitas", "marketing", "empreitadas", "inadimplencia"].includes(id) && seletor("Categoria", f.categoria, (categoria) => setF({ ...f, categoria }), categorias.map((c) => [c, c]))}
          {seletor("Responsável", f.responsavel, (responsavel) => setF({ ...f, responsavel }), dados.usuarios.map((u) => [u.nome, u.nome]))}
          {usaCliente && seletor("Cliente", f.clienteId, (clienteId) => setF({ ...f, clienteId }), dados.clientes.map((c) => [c.id, c.nome]))}
          {["vendas", "receitas", "receber", "inadimplencia", "pagar", "despesas"].includes(id) && seletor("Forma", f.forma, (forma) => setF({ ...f, forma }), formas.map((x) => [x, x]))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => router.push(urlDocumentoRelatorio(id, f, colunas.visiveis))}>Visualizar e imprimir</Button>
          <Button variant="outline" disabled={!podeExportar} onClick={() => exportar("pdf")}>PDF</Button>
          <Button variant="outline" disabled={!podeExportar} onClick={() => exportar("xlsx")}>XLSX</Button>
          <Button variant="outline" disabled={!podeExportar} onClick={() => exportar("csv")}>CSV</Button>
        </div>
      </div>
      {!podeExportar && <p className="text-[13px] text-muted-foreground">Seu perfil não exporta relatórios financeiros.</p>}
      <RelatorioView r={r} visiveis={colunas.visiveis} aoMudarColunas={colunas.mudar} />
    </>
  );
}

function Conteudo() {
  const dados: Dados & { pronto: boolean } = useDados();
  const q = useSearchParams();
  const router = useRouter();
  if (!dados.pronto) return <LoadingState />;
  const lido = lerFiltros(new URLSearchParams(q.toString()), { periodo: periodoDoPreset("mes"), categoria: "", responsavel: "", clienteId: "", forma: "" });
  const grupos = [...new Set(RELATORIOS.map((r) => r.grupo))];
  return (
    <>
      <PageHeader titulo="Relatórios" subtitulo="Números derivados dos lançamentos. Não substitui contabilidade nem emissão fiscal.">
        <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Relatório
          <select className={cn(classeCampo, "min-w-64")} value={lido.id} onChange={(e) => router.replace(`/relatorios?rel=${e.target.value}`)}>
            {grupos.map((g) => <optgroup key={g} label={g}>{RELATORIOS.filter((r) => r.grupo === g).map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}</optgroup>)}
          </select>
        </label>
      </PageHeader>
      <PainelRelatorio key={lido.id} id={lido.id} filtrosIniciais={lido.filtros} colunasIniciais={lido.colunas} />
    </>
  );
}

export default function RelatoriosPage() {
  return <Suspense fallback={<LoadingState />}><Conteudo /></Suspense>;
}
