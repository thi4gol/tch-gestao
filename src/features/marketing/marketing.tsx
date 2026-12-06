"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Clapperboard, GalleryHorizontal, Image as ImageIcon, RectangleVertical, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Abas, ConfirmDialog, EmptyState, FileUploader, LoadingState, MetricStrip, PageHeader, StatusBadge, classeCampo, useUrlAnexo } from "@/components/common";
import { CalendarView, type VisaoCal } from "@/components/calendar-view";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer, type Campo } from "@/components/form-drawer";
import { cn } from "@/lib/utils";
import { fimDoMes, formatarData, hoje, inicioDoMes } from "@/lib/format";
import { limpar, publicacaoSchema } from "@/features/schemas";
import { repos, useDados, useUsuarioAtual, type NovoRegistro } from "@/services/repository";
import { CATEGORIAS_EDITORIAIS, FORMATOS, REDES, STATUS_PUBLICACAO, type Data, type Publicacao, type StatusPublicacao } from "@/types/domain";

const ICONES = { Reels: Clapperboard, Carrossel: GalleryHorizontal, Imagem: ImageIcon, Stories: RectangleVertical, "Vídeo": Video };

const CAMPOS: Campo[] = [
  { nome: "titulo", rotulo: "Título" },
  { nome: "tema", rotulo: "Tema", largura: "meia" },
  { nome: "objetivo", rotulo: "Objetivo", largura: "meia" },
  { nome: "rede", rotulo: "Rede social", tipo: "select", opcoes: REDES, largura: "meia" },
  { nome: "formato", rotulo: "Formato", tipo: "select", opcoes: FORMATOS, largura: "meia" },
  { nome: "categoria", rotulo: "Categoria editorial", tipo: "select", opcoes: CATEGORIAS_EDITORIAIS, largura: "meia" },
  { nome: "status", rotulo: "Status", tipo: "select", opcoes: STATUS_PUBLICACAO, largura: "meia" },
  { nome: "data", rotulo: "Data planejada", tipo: "data", largura: "meia" },
  { nome: "hora", rotulo: "Horário planejado", tipo: "hora", largura: "meia" },
  { nome: "responsavel", rotulo: "Responsável" },
  { nome: "legenda", rotulo: "Legenda", tipo: "area" },
  { nome: "cta", rotulo: "CTA", largura: "meia" },
  { nome: "hashtags", rotulo: "Hashtags", largura: "meia" },
  { nome: "observacoes", rotulo: "Observações", tipo: "area" },
  { tipo: "secao", rotulo: "Resultados manuais", quando: (v) => v.status === "publicado" },
  { nome: "url", rotulo: "Link da publicação", tipo: "url", quando: (v) => v.status === "publicado" },
  ...(["visualizacoes:Visualizações", "alcance:Alcance", "curtidas:Curtidas", "comentarios:Comentários", "compartilhamentos:Compartilhamentos", "salvamentos:Salvamentos", "visitasPerfil:Visitas ao perfil", "seguidoresGanhos:Seguidores ganhos", "cliquesLink:Cliques no link", "conversas:Conversas (WhatsApp ou Direct)"].map((s) => {
    const [nome, rotulo] = s.split(":");
    return { nome, rotulo, tipo: "numero", largura: "meia", quando: (v) => v.status === "publicado" } as Campo;
  })),
  { nome: "duracaoSegundos", rotulo: "Duração do vídeo (segundos)", tipo: "numero", largura: "meia", quando: (v) => v.status === "publicado" && (v.formato === "Reels" || v.formato === "Vídeo") },
  { nome: "tempoMedioSegundos", rotulo: "Tempo médio assistido (segundos)", tipo: "numero", largura: "meia", quando: (v) => v.status === "publicado" && (v.formato === "Reels" || v.formato === "Vídeo"), ajuda: "Nos Insights do reels, \"Tempo médio de visualização\"." },
  { nome: "publicoLocal", rotulo: "Público por localização", quando: (v) => v.status === "publicado", ajuda: "Copie as principais cidades dos Insights, ex.: Teresópolis 18%, Rio de Janeiro 32%." },
];

const atrasada = (p: Publicacao, d: Data) => p.data < d && p.status !== "publicado" && p.status !== "cancelado";

function PublicacaoDrawer({ editar, aoFechar }: { editar: Partial<Publicacao> | null; aoFechar: () => void }) {
  return (
    <FormDrawer
      aberto={!!editar} aoFechar={aoFechar} titulo={editar?.id ? "Editar publicação" : "Nova publicação"} schema={publicacaoSchema} campos={CAMPOS} valores={editar ?? {}}
      salvar={async (x) => {
        const dados = limpar(x) as unknown as NovoRegistro<Publicacao>;
        if (editar?.id) await repos.publicacoes.update(editar.id, dados);
        else await repos.publicacoes.create(dados);
      }}
      extra={editar?.id ? <FileUploader de="publicacao" deId={editar.id} categorias={["Imagem", "Vídeo", "Arte", "Referência", "Roteiro"]} aceitar={["image/*", "video/*", "application/pdf"]} /> : <p className="text-[13px] text-muted-foreground">Salve a publicação para anexar arquivos.</p>}
    />
  );
}

const novaPublicacao = (responsavel: string, data: Data = hoje()): Partial<Publicacao> => ({ titulo: "", rede: "Instagram", formato: "Reels", categoria: "Produtos", status: "ideia", data, hora: "18:00", responsavel });

function Miniatura({ p, grande }: { p: Publicacao; grande?: boolean }) {
  const { anexos } = useDados();
  const imagem = anexos.find((a) => a.de === "publicacao" && a.deId === p.id && a.mime.startsWith("image/"));
  const url = useUrlAnexo(imagem);
  const Icone = ICONES[p.formato];
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden bg-accent text-muted-foreground", grande ? "h-14 w-11" : "h-5 w-4")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- pré-visualização de arquivo enviado */}
      {url ? <img src={url} alt="" className="size-full object-cover" /> : <Icone className={grande ? "size-5" : "size-3"} strokeWidth={1.5} />}
    </span>
  );
}

function colunasLista(setEditar: (p: Publicacao) => void, setExcluir: (p: Publicacao) => void, d: Data): Coluna<Publicacao>[] {
  return [
    { id: "thumb", header: "", enableSorting: false, cell: ({ row }) => <Miniatura p={row.original} grande /> },
    { accessorKey: "titulo", header: "Título", cell: ({ row }) => <span className="font-medium">{row.original.titulo}</span> },
    { accessorKey: "formato", header: "Formato" },
    { accessorKey: "data", header: "Data", cell: ({ row }) => `${formatarData(row.original.data)} ${row.original.hora}` },
    { accessorKey: "rede", header: "Plataforma", meta: { secundaria: true } },
    { accessorKey: "categoria", header: "Categoria", meta: { secundaria: true } },
    { accessorKey: "status", header: "Status", cell: ({ row }) => <StatusBadge texto={atrasada(row.original, d) ? `${STATUS_PUBLICACAO[row.original.status]}, atrasada` : STATUS_PUBLICACAO[row.original.status]} tom={atrasada(row.original, d) ? "alerta" : row.original.status === "publicado" ? "ok" : "neutro"} /> },
    acoes<Publicacao>((p) => [
      { rotulo: "Editar", aoClicar: () => setEditar(p) },
      { rotulo: "Duplicar", aoClicar: () => { const { id: _i, criadoEm: _c, atualizadoEm: _a, url: _u, ...resto } = p; void repos.publicacoes.create({ ...resto, titulo: `${p.titulo} (cópia)`, status: "ideia" }); toast.success("Conteúdo duplicado."); } },
      { rotulo: "Excluir", perigo: true, aoClicar: () => setExcluir(p) },
    ]),
  ];
}

const FILTROS_PUB = [
  { rotulo: "Plataforma", opcoes: REDES, valor: (p: Publicacao) => p.rede },
  { rotulo: "Formato", opcoes: FORMATOS, valor: (p: Publicacao) => p.formato },
  { rotulo: "Status", opcoes: STATUS_PUBLICACAO, valor: (p: Publicacao) => p.status },
  { rotulo: "Categoria", opcoes: CATEGORIAS_EDITORIAIS, valor: (p: Publicacao) => p.categoria },
];

type Visao = VisaoCal | "lista" | "quadro";

export default function CalendarioEditorial() {
  const { pronto, publicacoes } = useDados();
  const usuario = useUsuarioAtual();
  const nova = (data?: Data) => novaPublicacao(usuario?.nome ?? "", data);
  const [visao, setVisao] = useState<Visao>("mes");
  const [data, setData] = useState(hoje());
  const [editar, setEditar] = useState<Partial<Publicacao> | null>(null);
  const [excluir, setExcluir] = useState<Publicacao | null>(null);
  const [formato, setFormato] = useState("");
  const [rede, setRede] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [sobre, setSobre] = useState<string | null>(null);
  if (!pronto) return <LoadingState />;
  const d = hoje();
  const filtradas = publicacoes.filter((p) => (!formato || p.formato === formato) && (!rede || p.rede === rede) && (!responsavel || p.responsavel === responsavel));
  const mes = publicacoes.filter((p) => p.data >= inicioDoMes(d) && p.data <= fimDoMes(d));
  const eventos = filtradas.map((p) => ({ id: p.id, data: p.data, hora: p.hora, titulo: p.titulo, detalhe: `${p.formato} · ${STATUS_PUBLICACAO[p.status]}`, apagado: p.status === "cancelado", icone: <Miniatura p={p} /> }));
  const responsaveis = [...new Set(publicacoes.map((p) => p.responsavel))];
  const seletor = (rotulo: string, valor: string, mudar: (v: string) => void, opcoes: readonly string[]) => (
    <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">{rotulo}
      <select className={classeCampo} value={valor} onChange={(e) => mudar(e.target.value)}>
        <option value="">Todos</option>{opcoes.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <PageHeader titulo="Calendário Editorial" subtitulo="Planejamento interno: a publicação é feita manualmente na rede."><Button onClick={() => setEditar(nova())}>Nova publicação</Button></PageHeader>
      <MetricStrip itens={[
        { rotulo: "Planejados no mês", valor: String(mes.filter((p) => p.status !== "cancelado").length) },
        { rotulo: "Publicados no mês", valor: String(mes.filter((p) => p.status === "publicado").length) },
        { rotulo: "Atrasados", valor: String(publicacoes.filter((p) => atrasada(p, d)).length) },
        { rotulo: "Aguardando revisão", valor: String(publicacoes.filter((p) => p.status === "revisao").length) },
      ]} />
      <Abas ativa={visao} aoMudar={setVisao} abas={[{ id: "mes", label: "Mês" }, { id: "semana", label: "Semana" }, { id: "lista", label: "Lista" }, { id: "quadro", label: "Quadro por status" }]} />
      {visao !== "lista" && (
        <div className="flex flex-wrap gap-3">
          {seletor("Plataforma", rede, setRede, REDES)}
          {seletor("Formato", formato, setFormato, FORMATOS)}
          {seletor("Responsável", responsavel, setResponsavel, responsaveis)}
        </div>
      )}
      {(visao === "mes" || visao === "semana" || visao === "dia") && (
        <CalendarView
          visao={visao} data={data} aoMudarData={setData} eventos={eventos} aoAbrir={(id) => setEditar(publicacoes.find((p) => p.id === id) ?? null)} aoCriar={(x) => setEditar(nova(x))}
          aoMover={(id, x) => { void repos.publicacoes.update(id, { data: x }); toast.success(`Movido para ${formatarData(x)}.`); }}
        />
      )}
      {visao === "lista" && (
        <DataTable colunas={colunasLista(setEditar, setExcluir, d)} dados={[...publicacoes].sort((a, b) => b.data.localeCompare(a.data))} busca={(p) => `${p.titulo} ${p.tema ?? ""}`} filtros={FILTROS_PUB}
          vazio={<EmptyState titulo="Nenhuma publicação planejada"><Button onClick={() => setEditar(nova())}>Planejar publicação</Button></EmptyState>} />
      )}
      {visao === "quadro" && (
        <div className="overflow-x-auto">
          <div className="grid min-w-[1180px] grid-cols-8 gap-3">
            {(Object.entries(STATUS_PUBLICACAO) as [StatusPublicacao, string][]).map(([k, l]) => {
              const itens = filtradas.filter((p) => p.status === k);
              return (
                <div
                  key={k} className={cn("flex min-h-64 min-w-0 flex-col", sobre === k && "bg-muted")}
                  onDragOver={(e) => { e.preventDefault(); setSobre(k); }} onDragLeave={() => setSobre(null)}
                  onDrop={(e) => { e.preventDefault(); setSobre(null); void repos.publicacoes.update(e.dataTransfer.getData("text/plain"), { status: k }); }}
                >
                  <div className="flex justify-between border-b border-strong pb-2 text-sm font-medium text-title"><span>{l}</span><span className="font-normal text-muted-foreground">{itens.length}</span></div>
                  {itens.map((p) => (
                    <button key={p.id} type="button" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)} onClick={() => setEditar(p)} className="flex gap-2 border-b py-2.5 text-left hover:bg-muted">
                      <Miniatura p={p} grande />
                      <span className="min-w-0 text-sm"><span className="block font-medium">{p.titulo}</span><span className={cn("text-[13px]", atrasada(p, d) ? "text-destructive" : "text-muted-foreground")}>{p.formato} · {formatarData(p.data)}</span></span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[13px] text-muted-foreground">Arraste entre colunas, ou abra o conteúdo e altere o status pelo teclado.</p>
        </div>
      )}
      <ConfirmDialog aberto={!!excluir} titulo="Excluir este conteúdo?" descricao={excluir?.titulo} confirmar="Excluir" aoCancelar={() => setExcluir(null)} aoConfirmar={() => { void repos.publicacoes.remove(excluir!.id); setExcluir(null); }} />
      <PublicacaoDrawer editar={editar} aoFechar={() => setEditar(null)} />
    </>
  );
}

export function ConteudosPage() {
  const { pronto, publicacoes } = useDados();
  const usuario = useUsuarioAtual();
  const nova = (data?: Data) => novaPublicacao(usuario?.nome ?? "", data);
  const [editar, setEditar] = useState<Partial<Publicacao> | null>(null);
  const [excluir, setExcluir] = useState<Publicacao | null>(null);
  if (!pronto) return <LoadingState />;
  const d = hoje();
  const porCategoria = CATEGORIAS_EDITORIAIS.map((c) => [c, publicacoes.filter((p) => p.categoria === c).length] as const).filter(([, n]) => n);
  const porFormato = FORMATOS.map((f) => [f, publicacoes.filter((p) => p.formato === f).length] as const).filter(([, n]) => n);
  return (
    <>
      <PageHeader titulo="Conteúdos"><Button onClick={() => setEditar(nova())}>Novo conteúdo</Button></PageHeader>
      {publicacoes.length > 0 && (
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
          {porCategoria.map(([c, n]) => <span key={c}>{c} <strong className="font-medium text-foreground">{n}</strong></span>)}
          <span aria-hidden>·</span>
          {porFormato.map(([c, n]) => <span key={c}>{c} <strong className="font-medium text-foreground">{n}</strong></span>)}
        </p>
      )}
      <DataTable
        colunas={colunasLista(setEditar, setExcluir, d)} dados={[...publicacoes].sort((a, b) => b.data.localeCompare(a.data))} busca={(p) => `${p.titulo} ${p.tema ?? ""} ${p.legenda ?? ""}`} filtros={FILTROS_PUB} tamanho={12}
        vazio={<EmptyState titulo="Biblioteca vazia" descricao="Os conteúdos do calendário aparecem aqui."><Button onClick={() => setEditar(nova())}>Criar conteúdo</Button></EmptyState>}
      />
      <ConfirmDialog aberto={!!excluir} titulo="Excluir este conteúdo?" descricao={excluir?.titulo} confirmar="Excluir" aoCancelar={() => setExcluir(null)} aoConfirmar={() => { void repos.publicacoes.remove(excluir!.id); setExcluir(null); }} />
      <PublicacaoDrawer editar={editar} aoFechar={() => setEditar(null)} />
    </>
  );
}
