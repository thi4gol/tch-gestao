"use client";
import { useExclusao } from "@/services/exclusao";
import { Building2, CalendarClock, HardHat, MapPin, MessageSquare, Wrench } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Abas, Campos, EmptyState, LoadingState, PageHeader, StatusBadge, Vinculo } from "@/components/common";
import { CalendarView, type EventoCal, type VisaoCal } from "@/components/calendar-view";
import { FormDrawer, type Campo, type Valores } from "@/components/form-drawer";
import { conflitos } from "@/lib/calc";
import { formatarData, hoje } from "@/lib/format";
import { compromissoSchema, limpar } from "@/features/schemas";
import { repos, useDados, useUsuarioAtual, type NovoRegistro } from "@/services/repository";
import { STATUS_COMPROMISSO, TIPOS_COMPROMISSO, type Compromisso, type Data } from "@/types/domain";

const compromissoTarefa = z.object({ titulo: z.string().trim().min(1, "Descreva a próxima ação."), data: z.string().min(1, "Informe o prazo.") });

const ICONES = { visita_comercial: MapPin, visita_tecnica: Wrench, showroom: Building2, reuniao: MessageSquare, interno: CalendarClock };

const CAMPOS: Campo[] = [
  { nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: TIPOS_COMPROMISSO, largura: "meia" },
  { nome: "clienteId", rotulo: "Cliente", tipo: "cliente", largura: "meia" },
  { nome: "data", rotulo: "Data", tipo: "data", largura: "meia" },
  { nome: "inicio", rotulo: "Início", tipo: "hora", largura: "meia" },
  { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STATUS_COMPROMISSO, largura: "meia", quando: (v) => !!v.id },
  { nome: "resultado", rotulo: "Resultado", tipo: "area", quando: (v) => v.status === "concluido", ajuda: "Obrigatório para concluir." },
  { nome: "titulo", rotulo: "Título", mais: true, ajuda: "Em branco: tipo e nome do cliente." },
  { nome: "fim", rotulo: "Término", tipo: "hora", largura: "meia", mais: true, ajuda: "Em branco: 1 hora após o início." },
  { nome: "responsavel", rotulo: "Responsável", largura: "meia", mais: true },
  { nome: "endereco", rotulo: "Local ou endereço", mais: true, ajuda: "Em branco: endereço do cliente." },
  { nome: "local", rotulo: "Local (registro anterior)", mais: true, quando: (v) => !!v.local },
  { nome: "vendaId", rotulo: "Venda relacionada", tipo: "venda", largura: "meia", mais: true },
  { nome: "descricao", rotulo: "Finalidade e observações", tipo: "area", mais: true },
  { nome: "observacoes", rotulo: "Observações (registro anterior)", tipo: "area", mais: true, quando: (v) => !!v.observacoes },
];

/** Início + 1 hora, sem passar de 23:59. */
const umaHoraDepois = (h: string) => {
  const [hh, mm] = h.split(":").map(Number);
  const t = Math.min(hh * 60 + mm + 60, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

export default function AgendaPage() {
  return <Suspense fallback={<LoadingState />}><Agenda /></Suspense>;
}

function Agenda() {
  const { pronto, compromissos, clientes, empreitadas, tarefas } = useDados();
  const usuario = useUsuarioAtual();
  const router = useRouter();
  const ex = useExclusao();
  const busca = useSearchParams();
  const [visao, setVisao] = useState<VisaoCal | "lista">("mes");
  const [data, setData] = useState(hoje());
  // "Agendar" no cliente, na venda ou na empreitada chega aqui com os vínculos prontos.
  const [editar, setEditar] = useState<Partial<Compromisso> | null>(() => (busca.get("novo") ? {
    tipo: busca.get("empreitada") ? "visita_tecnica" : "visita_comercial", status: "agendado", data: hoje(), inicio: "09:00", titulo: "",
    clienteId: busca.get("cliente") ?? undefined, vendaId: busca.get("venda") ?? undefined, empreitadaId: busca.get("empreitada") ?? undefined,
  } : null));
  const [sel, setSel] = useState<string | null>(null);
  const [seguir, setSeguir] = useState<Compromisso | null>(null);
  if (!pronto) return <LoadingState />;

  const nomeCliente = (id?: string) => clientes.find((c) => c.id === id)?.nome;
  const eventos: EventoCal[] = [
    ...compromissos.map((c) => {
      const Icone = ICONES[c.tipo];
      return { id: c.id, data: c.data, hora: c.inicio, fim: c.fim, titulo: c.titulo, detalhe: TIPOS_COMPROMISSO[c.tipo], apagado: c.status === "cancelado", icone: <Icone className="mt-px size-3 shrink-0" strokeWidth={1.5} /> };
    }),
    ...empreitadas.filter((e) => e.inicioPrevisto && e.status !== "cancelada" && e.status !== "concluida").map((e) => ({
      id: `obra-${e.id}`, data: e.inicioPrevisto!, hora: e.horaInicio ?? "08:00", fim: e.horaFim, titulo: e.titulo, detalhe: "Empreitada", fixo: true, icone: <HardHat className="mt-px size-3 shrink-0" strokeWidth={1.5} />,
    })),
  ];
  const novo = (d: Data = data) => setEditar({ tipo: "visita_comercial", status: "agendado", data: d, inicio: "09:00", responsavel: usuario?.nome ?? "", titulo: "" });
  // Campos deixados em branco são completados a partir do tipo, do cliente e do horário.
  const completar = (v: Valores): Valores => {
    const cli = clientes.find((c) => c.id === v.clienteId);
    const obra = empreitadas.find((e) => e.id === v.empreitadaId);
    const enderecoObra = obra && [obra.endereco, obra.cidade, obra.estado].filter(Boolean).join(", ");
    const enderecoCliente = enderecoObra || (cli && [cli.rua, cli.numero, cli.bairro, cli.cidade, cli.estado].filter(Boolean).join(", "));
    return {
      ...v,
      titulo: v.titulo?.trim() || [TIPOS_COMPROMISSO[v.tipo as keyof typeof TIPOS_COMPROMISSO], cli?.nome].filter(Boolean).join(" · "),
      fim: v.fim || (v.inicio ? umaHoraDepois(v.inicio) : v.fim),
      endereco: v.endereco?.trim() || enderecoCliente || undefined,
    };
  };
  const atual = compromissos.find((c) => c.id === sel);
  const reagendar = (id: string, d: Data) => {
    if (id.startsWith("obra-")) return;
    const c = compromissos.find((x) => x.id === id);
    if (!c || c.data === d) return;
    void repos.compromissos.update(id, { data: d });
    const conf = conflitos({ ...c, data: d }, compromissos);
    if (conf.length) toast.warning(`Reagendado para ${formatarData(d)}, com conflito de horário: ${conf[0].titulo}.`);
    else toast.success(`Reagendado para ${formatarData(d)}.`);
  };
  const lista = [...compromissos].sort((a, b) => `${a.data}${a.inicio}`.localeCompare(`${b.data}${b.inicio}`));

  return (
    <>
      <PageHeader titulo="Agenda"><Button onClick={() => novo()}>Novo compromisso</Button></PageHeader>
      <Abas ativa={visao} aoMudar={setVisao} abas={[{ id: "mes", label: "Mês" }, { id: "semana", label: "Semana" }, { id: "dia", label: "Dia" }, { id: "lista", label: "Lista" }]} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {visao === "lista" ? (
            lista.length ? (
              <div className="flex flex-col rounded-xl bg-card px-5 py-2 border">
                {lista.map((c) => (
                  <button key={c.id} type="button" onClick={() => setSel(c.id)} className="grid min-h-11 grid-cols-[90px_minmax(0,1fr)] gap-x-4 border-b py-2.5 text-left text-sm hover:bg-muted sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)_150px]">
                    <span className="text-muted-foreground">{formatarData(c.data)}<span className="block text-foreground">{c.inicio}</span></span>
                    <span className="font-medium">{c.titulo}<span className="block font-normal text-muted-foreground">{nomeCliente(c.clienteId)}</span></span>
                    <span className="hidden text-muted-foreground sm:block">{c.local ?? c.endereco}</span>
                    <span className="hidden text-[13px] sm:block">{TIPOS_COMPROMISSO[c.tipo]}</span>
                  </button>
                ))}
              </div>
            ) : <EmptyState titulo="Nenhuma visita agendada" descricao="Agende visitas, reuniões e compromissos internos."><Button onClick={() => novo()}>Agendar</Button></EmptyState>
          ) : (
            <CalendarView
              visao={visao} data={data} aoMudarData={setData} eventos={eventos} aoCriar={novo} aoMover={reagendar}
              aoAbrir={(id) => { if (id.startsWith("obra-")) router.push(`/empreitadas/${id.slice(5)}`); else setSel(id); }}
            />
          )}
          <p className="mt-2 text-[13px] text-muted-foreground">Arraste um compromisso para outro dia para reagendar, ou use Editar.</p>
        </div>
        <aside className="flex flex-col gap-3 self-start rounded-xl bg-card p-5 border">
          {atual ? (
            <>
              <div><h2 className="text-lg font-medium text-title">{atual.titulo}</h2><div className="text-sm text-muted-foreground">{formatarData(atual.data)}, {atual.inicio} às {atual.fim}</div></div>
              <StatusBadge texto={STATUS_COMPROMISSO[atual.status]} tom={atual.status === "concluido" ? "ok" : "neutro"} />
              <Campos linhas={[
                ["Tipo", TIPOS_COMPROMISSO[atual.tipo]],
                ["Cliente", <Vinculo key="c" href={atual.clienteId && `/clientes/${atual.clienteId}`}>{nomeCliente(atual.clienteId) ?? "—"}</Vinculo>],
                ["Responsável", atual.responsavel], ["Local", atual.local ?? atual.endereco], ["Finalidade", atual.descricao], ["Resultado", atual.resultado],
              ]} />
              {conflitos(atual, compromissos).length > 0 && <p className="text-sm"><strong className="font-medium text-destructive">Conflito de horário: </strong>{conflitos(atual, compromissos).map((c) => c.titulo).join(", ")}</p>}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setEditar(atual)}>Editar ou reagendar</Button>
                {atual.status === "agendado" && <Button onClick={() => setEditar({ ...atual, status: "concluido" })}>Concluir</Button>}
                <Button variant="ghost" onClick={() => setSeguir(atual)}>Criar tarefa</Button>
                {atual.endereco && <a className="inline-flex min-h-10 items-center px-3 text-sm underline-offset-2 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(atual.endereco)}`}>Abrir no mapa</a>}
                {atual.status !== "cancelado" && <Button variant="ghost" onClick={() => void repos.compromissos.update(atual.id, { status: "cancelado" })}>Cancelar</Button>}
                <Button variant="ghost" className="text-destructive" onClick={() => ex.pedir("compromissos", atual.id, atual.titulo)}>Excluir</Button>
              </div>
            </>
          ) : <p className="text-sm text-muted-foreground">Selecione um compromisso para ver os detalhes. Clique no número de um dia para criar.</p>}
        </aside>
      </div>

      {ex.dialogo}
      <FormDrawer
        aberto={!!editar} aoFechar={() => { setEditar(null); if (busca.get("novo")) router.replace("/agenda"); }} titulo={editar?.id ? "Editar compromisso" : "Novo compromisso"} schema={compromissoSchema} campos={[
          ...CAMPOS,
          { nome: "empreitadaId", rotulo: "Empreitada relacionada", tipo: "select", largura: "meia", mais: true, opcoes: { "": "Nenhuma", ...Object.fromEntries(empreitadas.map((e) => [e.id, e.codigo])) } },
          { nome: "tarefaId", rotulo: "Tarefa relacionada", tipo: "select", largura: "meia", mais: true, opcoes: { "": "Nenhuma", ...Object.fromEntries(tarefas.map((t) => [t.id, t.titulo])) } },
        ]} valores={editar ? { responsavel: usuario?.nome ?? "", ...editar } : {}}
        aviso={(v) => {
          const fim = completar(v).fim;
          if (!v.data || !v.inicio || !fim || v.status === "cancelado") return null;
          const c = conflitos({ id: editar?.id, data: v.data, inicio: v.inicio, fim }, compromissos);
          return c.length ? `Conflito de horário com “${c[0].titulo}”. Você pode salvar mesmo assim.` : null;
        }}
        salvar={async (d) => {
          const dados = limpar(completar(d)) as unknown as NovoRegistro<Compromisso>;
          if (editar?.id) await repos.compromissos.update(editar.id, dados);
          else setSel((await repos.compromissos.create(dados)).id);
        }}
      />
      <FormDrawer
        aberto={!!seguir} aoFechar={() => setSeguir(null)} titulo="Tarefa de acompanhamento" schema={compromissoTarefa} rotuloSalvar="Criar tarefa"
        campos={[{ nome: "titulo", rotulo: "Próxima ação" }, { nome: "data", rotulo: "Prazo", tipo: "data", largura: "meia" }]}
        valores={{ titulo: seguir ? `Acompanhar: ${seguir.titulo}` : "", data: hoje() }}
        salvar={async (d) => { await repos.tarefas.create({ titulo: d.titulo, data: d.data, area: "Comercial", prioridade: "media", status: "pendente", responsavel: seguir!.responsavel, clienteId: seguir!.clienteId, vendaId: seguir!.vendaId }); }}
      />
    </>
  );
}
