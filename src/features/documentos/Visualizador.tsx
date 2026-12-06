"use client";
// Visualizador de documentos: prévia paginada à esquerda, opções e ações à direita.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState, PageHeader, classeCampo, classeCard, periodoDoPreset, textoPeriodo } from "@/components/common";
import { DocumentoPaginado } from "@/documentos/Paginas";
import { gerarPdf } from "@/documentos/pdf";
import { OPCOES_PADRAO, documentoEntrega, documentoProposta, documentoRecibo, documentoResumoVenda, type Opcoes } from "@/documentos/templates";
import type { Documento } from "@/documentos/modelo";
import { pode } from "@/lib/permissoes";
import { hoje } from "@/lib/format";
import { cn } from "@/lib/utils";
import { podeEnviar } from "@/features/propostas/PropostasPage";
import { documentoDoRelatorio } from "@/features/relatorios/documento";
import { exportarTabela } from "@/features/relatorios/exportar";
import { RELATORIOS, comColunas, montarRelatorio } from "@/features/relatorios/montar";
import { lerFiltros } from "@/features/relatorios/url";
import { repos, useConfig, useDados, useUsuarioAtual } from "@/services/repository";
import { TIPOS_DOCUMENTO, type TipoDocumento } from "@/types/domain";

const ZOOMS = [0.5, 0.65, 0.8, 1, 1.25];

/** O título da aba vira o nome sugerido quando a pessoa escolhe “Salvar como PDF”. */
function imprimirComo(nome: string) {
  const anterior = document.title;
  document.title = nome;
  window.print();
  document.title = anterior;
}

function Conteudo() {
  const q = useSearchParams();
  const router = useRouter();
  const dados = useDados();
  const cfg = useConfig();
  const usuario = useUsuarioAtual();
  const [opcoes, setOpcoes] = useState<Opcoes>(OPCOES_PADRAO);
  const [zoomEscolhido, setZoom] = useState<number | null>(null);
  const [paginas, setPaginas] = useState(1);
  const [pagina, setPagina] = useState(0);
  const [observacoes, setObservacoes] = useState("");
  const [gerando, setGerando] = useState(false);
  if (!dados.pronto) return <LoadingState />;

  const tipo = q.get("tipo") as TipoDocumento | null;
  const id = q.get("id") ?? undefined;
  let doc: Documento | null = null;
  let voltar = "/documentos";
  let bloqueio: string | null = null;
  let relatorio: ReturnType<typeof montarRelatorio> | null = null;
  const lido = lerFiltros(new URLSearchParams(q.toString()), { periodo: periodoDoPreset("mes"), categoria: "", responsavel: "", clienteId: "", forma: "" });

  if (tipo === "proposta") {
    const p = dados.propostas.find((x) => x.id === id);
    if (p) {
      const liberada = podeEnviar(p);
      doc = documentoProposta(p, dados, cfg, opcoes, dados.demonstracao, !liberada);
      voltar = "/propostas";
      if (!liberada) bloqueio = "Preço ainda não aprovado internamente: a proposta só pode ser impressa ou exportada depois da aprovação.";
    }
  } else if (tipo === "recibo") {
    const p = dados.pagamentos.find((x) => x.id === id);
    if (p) {
      doc = documentoRecibo(p, dados, cfg, dados.demonstracao);
      voltar = `/vendas/${p.vendaId}`;
      if (p.valorRecebido === 0) bloqueio = "Esta parcela ainda não tem recebimento registrado.";
      if (p.estornado) bloqueio = "Pagamento estornado: recibo sem validade.";
    }
  } else if (tipo === "resumo_venda" || tipo === "entrega") {
    const v = dados.vendas.find((x) => x.id === id);
    if (v) {
      doc = tipo === "entrega" ? documentoEntrega(v, dados, cfg, opcoes, dados.demonstracao) : documentoResumoVenda(v, dados, cfg, opcoes, dados.demonstracao);
      voltar = `/vendas/${v.id}`;
      if (tipo === "entrega" && v.status === "cancelada") bloqueio = "Venda cancelada: não gere ordem de entrega.";
    }
  } else if (tipo === "relatorio") {
    relatorio = montarRelatorio(lido.id, dados, cfg, lido.filtros, hoje());
    doc = documentoDoRelatorio(relatorio, lido.filtros, dados, cfg, { colunas: lido.colunas, resumido: opcoes.detalhe === "resumido", observacoes, por: usuario?.nome ?? "" });
    voltar = `/relatorios?${new URLSearchParams({ rel: lido.id })}`;
    if (!pode(usuario, "relatorios.exportar")) bloqueio = "Seu perfil não pode imprimir ou exportar relatórios financeiros.";
  }

  if (!tipo || !doc) {
    return <EmptyState titulo="Documento não encontrado" descricao="O registro pode ter sido excluído."><Link href="/documentos" className="text-sm font-medium text-link hover:underline">Ir para Documentos</Link></EmptyState>;
  }
  const documento = doc;
  // Folha deitada (relatórios largos) abre um passo menor para caber inteira na tela.
  const zoom = zoomEscolhido ?? (documento?.paisagem ? 1 : 2);
  if (!pode(usuario, "documentos.gerar")) bloqueio = "Seu perfil não gera documentos.";

  const registrar = (acao: "impressão" | "PDF") => repos.documentos.create({
    tipo, titulo: `${documento.titulo}${documento.numero ? ` ${documento.numero}` : ""}`, refId: id, acao, por: usuario?.nome ?? "", href: `/documentos/visualizar?${q.toString()}`,
  });
  const imprimir = () => { void registrar("impressão"); imprimirComo(documento.nomeArquivo); };
  const pdf = async () => {
    setGerando(true);
    try { await gerarPdf(documento); await registrar("PDF"); toast.success("PDF gerado no seu dispositivo."); } catch { toast.error("Não foi possível gerar o PDF."); } finally { setGerando(false); }
  };
  const irPara = (i: number) => {
    const alvo = Math.max(0, Math.min(paginas - 1, i));
    setPagina(alvo);
    const area = document.querySelector(".doc-area");
    const folha = document.getElementById(`doc-pagina-${alvo}`);
    if (area && folha) area.scrollTo({ top: area.scrollTop + folha.getBoundingClientRect().top - area.getBoundingClientRect().top - 16, behavior: "smooth" });
  };
  const opcao = (k: keyof Opcoes, rotulo: string) => (
    <label className="flex min-h-9 items-center gap-2 text-sm">
      <input type="checkbox" checked={!!opcoes[k]} onChange={(e) => setOpcoes({ ...opcoes, [k]: e.target.checked })} />{rotulo}
    </label>
  );
  const comercial = tipo === "proposta" || tipo === "resumo_venda" || tipo === "entrega";

  return (
    <>
      <div className="no-print"><PageHeader titulo="Pré-visualização" subtitulo={TIPOS_DOCUMENTO[tipo]} /></div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
              <Button variant="ghost" size="icon-sm" aria-label="Página anterior" disabled={pagina === 0} onClick={() => irPara(pagina - 1)}><ChevronLeft /></Button>
              <span className="px-2 text-sm tabular-nums">Página {pagina + 1} de {paginas}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Próxima página" disabled={pagina >= paginas - 1} onClick={() => irPara(pagina + 1)}><ChevronRight /></Button>
            </div>
            <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
              <Button variant="ghost" size="icon-sm" aria-label="Diminuir zoom" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}><Minus /></Button>
              <span className="w-12 text-center text-sm tabular-nums">{Math.round(ZOOMS[zoom] * 100)}%</span>
              <Button variant="ghost" size="icon-sm" aria-label="Aumentar zoom" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}><Plus /></Button>
            </div>
          </div>
          <div onScroll={(e) => {
            // Página atual acompanha a rolagem: a primeira folha cujo fim ainda está visível.
            const area = e.currentTarget;
            const topo = area.getBoundingClientRect().top;
            const folhas = [...area.querySelectorAll(".doc-folha")];
            const i = folhas.findIndex((f) => f.getBoundingClientRect().bottom > topo + 80);
            if (i >= 0 && i !== pagina) setPagina(i);
          }} className="doc-area max-h-[calc(100vh-11rem)] overflow-auto rounded-xl bg-muted p-4 sm:p-8 print:max-h-none">
            <DocumentoPaginado doc={documento} zoom={ZOOMS[zoom]} aoPaginar={(n) => { setPaginas(n); setPagina((p) => Math.min(p, n - 1)); }} />
          </div>
        </div>

        <aside className={cn(classeCard, "no-print flex flex-col gap-4 self-start lg:sticky lg:top-4")}>
          <div>
            <div className="text-[13px] text-muted-foreground">Documento</div>
            <div className="font-medium">{documento.titulo}{documento.numero ? ` ${documento.numero}` : ""}</div>
            {tipo === "relatorio" && <div className="text-[13px] text-muted-foreground">Período {textoPeriodo(lido.filtros.periodo)}</div>}
          </div>
          <div className="flex flex-col border-t pt-3">
            <div className="pb-1 text-[13px] font-medium text-muted-foreground">Apresentação</div>
            {(comercial || tipo === "relatorio") && (
              <label className="flex flex-col gap-1 pb-2 text-[13px] text-muted-foreground">Nível de detalhe
                <select className={classeCampo} value={opcoes.detalhe} onChange={(e) => setOpcoes({ ...opcoes, detalhe: e.target.value as Opcoes["detalhe"] })}>
                  <option value="completo">Completo</option>
                  <option value="resumido">{tipo === "relatorio" ? "Só a tabela principal" : "Resumido (sem especificações)"}</option>
                </select>
              </label>
            )}
            {comercial && opcao("imagens", "Imagens dos produtos")}
            {tipo === "proposta" && opcao("descontos", "Coluna de desconto por item")}
            {tipo === "proposta" && opcao("condicoes", "Condições comerciais")}
            {tipo === "proposta" && opcao("assinatura", "Área de assinatura")}
            {tipo === "relatorio" && (
              <label className="flex flex-col gap-1 pt-1 text-[13px] text-muted-foreground">Observações gerenciais
                <textarea rows={3} className={cn(classeCampo, "py-2")} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
              </label>
            )}
          </div>
          {bloqueio && <p className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-destructive">{bloqueio}</p>}
          <div className="flex flex-col gap-2 border-t pt-3">
            <Button disabled={!!bloqueio} onClick={imprimir}>Imprimir</Button>
            <Button variant="outline" disabled={!!bloqueio || gerando} onClick={pdf}>{gerando ? "Gerando PDF…" : "Exportar PDF"}</Button>
            {tipo === "relatorio" && relatorio && (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" disabled={!!bloqueio} onClick={() => void exportarTabela(`${lido.id}-${lido.filtros.periodo.de}-a-${lido.filtros.periodo.ate}`, comColunas(relatorio!.blocos[0], lido.colunas), "xlsx", dados.demonstracao)}>Baixar XLSX</Button>
                <Button variant="outline" disabled={!!bloqueio} onClick={() => void exportarTabela(`${lido.id}-${lido.filtros.periodo.de}-a-${lido.filtros.periodo.ate}`, comColunas(relatorio!.blocos[0], lido.colunas), "csv", dados.demonstracao)}>Baixar CSV</Button>
              </div>
            )}
            <Button variant="ghost" onClick={() => router.push(voltar)}>Voltar à edição</Button>
          </div>
          <p className="text-xs text-muted-foreground">{tipo === "relatorio" ? RELATORIOS.find((r) => r.id === lido.id)?.nome : TIPOS_DOCUMENTO[tipo]} em A4. A impressão usa as mesmas páginas da prévia; escolha “Salvar como PDF” no destino para um PDF do navegador.</p>
        </aside>
      </div>
    </>
  );
}

export default function Visualizador() {
  return <Suspense fallback={<LoadingState />}><Conteudo /></Suspense>;
}
