"use client";
// Painel do gestor: tudo o que está acontecendo na empresa numa tela só.
// Painel (visão geral) · Demandas (pedidos da direção, delegados à equipe) · Produção (fabricação, montagem e instalação) · Relatório (diário/semanal).
import { VisaoEmpresa } from "./VisaoEmpresa";
import { PainelRelatorio } from "@/features/relatorios/RelatoriosPage";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Abas, ConfirmDialog, EmptyState, LoadingState, MetricStrip, PageHeader, StatusBadge, Vinculo, classeCampo, classeCard } from "@/components/common";
import { FormDrawer, type Campo } from "@/components/form-drawer";
import { cn } from "@/lib/utils";
import { indicadores, totalFinal } from "@/lib/calc";
import { dataExtenso, fimDoMes, formatarBRL, formatarData, hoje, inicioDoMes } from "@/lib/format";
import {
  ETAPAS_PRODUCAO, PROXIMA_ETAPA, ROTULO_ETAPA, cargaPorPessoa, demandaAberta, demandaAtrasada, demandaVenceHoje, empreitadaAtiva,
  montarRelatorio, ordenarDemandas, periodoDoRelatorio, relatorioEmTexto,
} from "@/lib/gestao";
import { demandaSchema, limpar } from "@/features/schemas";
import { gerarPdf } from "@/documentos/pdf";
import { documentoRelatorio } from "@/documentos/templates";
import { repos, useConfig, useDados, useUsuarioAtual, type NovoRegistro } from "@/services/repository";
import { AREAS_DEMANDA, EQUIPE, PRIORIDADES, STATUS_DEMANDA, STATUS_EMPREITADA, STATUS_VENDA, type Demanda, type StatusDemanda } from "@/types/domain";

type Aba = "painel" | "empresa" | "comissoes" | "demandas" | "producao" | "relatorio";
const ABAS: Aba[] = ["painel", "empresa", "comissoes", "demandas", "producao", "relatorio"];

const CAMPOS: Campo[] = [
  { nome: "titulo", rotulo: "O que precisa ser feito" },
  { nome: "descricao", rotulo: "Detalhes", tipo: "area" },
  { nome: "responsavel", rotulo: "Responsável", largura: "meia", sugestoes: [...EQUIPE] },
  { nome: "prazo", rotulo: "Prazo", tipo: "data", largura: "meia" },
  { nome: "prioridade", rotulo: "Prioridade", tipo: "select", opcoes: PRIORIDADES, largura: "meia" },
  { nome: "area", rotulo: "Área", tipo: "select", opcoes: AREAS_DEMANDA, largura: "meia" },
  { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STATUS_DEMANDA, largura: "meia" },
  { nome: "solicitante", rotulo: "Quem pediu", largura: "meia", sugestoes: ["Jair", "Brayan", "Cliente"] },
  { nome: "recebidaEm", rotulo: "Pedido em", tipo: "data", largura: "meia", mais: true },
  { nome: "clienteId", rotulo: "Cliente relacionado", tipo: "cliente", largura: "meia", mais: true },
  { nome: "vendaId", rotulo: "Venda relacionada", tipo: "venda", largura: "meia", mais: true },
  { nome: "retorno", rotulo: "O que foi feito (retorno para quem pediu)", tipo: "area", quando: (v) => v.status === "concluida" },
  { nome: "retornoDado", rotulo: "Já dei o retorno para quem pediu", tipo: "check", quando: (v) => v.status === "concluida" },
];

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const tomPrioridade = (p: Demanda["prioridade"]) => (p === "urgente" || p === "alta" ? "alerta" : "neutro");

/** Inicial do nome num círculo: identifica a pessoa sem poluir a linha. */
function Pessoa({ nome }: { nome: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
      <span aria-hidden className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-title ring-1 ring-border">{nome.slice(0, 1).toUpperCase()}</span>
      {nome}
    </span>
  );
}

type TomLinha = "ok" | "alerta" | "neutro" | "andamento";
const PONTO: Record<TomLinha, string> = { ok: "bg-ok", alerta: "bg-destructive", neutro: "bg-muted-foreground/40", andamento: "bg-primary" };

interface LinhaRel { id: string; titulo: string; detalhe?: string; pessoa?: string; lado?: string; tom: TomLinha }

/** Bloco do relatório: título com contador e linhas limpas (ponto de status, título, pessoa e data). */
function BlocoRel({ titulo, linhas, vazio, destaque }: { titulo: string; linhas: LinhaRel[]; vazio: string; destaque?: boolean }) {
  return (
    <section className="flex min-w-0 flex-col break-inside-avoid">
      <div className="flex items-baseline justify-between border-b pb-2">
        <h3 className={cn("text-[13px] font-semibold tracking-wide uppercase", destaque && linhas.length ? "text-destructive" : "text-muted-foreground")}>{titulo}</h3>
        <span className="text-[13px] text-muted-foreground tabular-nums">{linhas.length}</span>
      </div>
      {linhas.length === 0 ? <p className="py-3 text-sm text-muted-foreground">{vazio}</p> : (
        <ul className="flex flex-col">
          {linhas.map((l) => (
            <li key={l.id} className="flex items-start gap-3 border-b border-dashed py-2.5 last:border-0">
              <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", PONTO[l.tom])} />
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug text-title">{l.titulo}</p>
                {(l.pessoa || l.detalhe) && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">{l.pessoa && <Pessoa nome={l.pessoa} />}{l.detalhe && <span className="text-[13px] text-muted-foreground">{l.detalhe}</span>}</div>}
              </div>
              {l.lado && <span className={cn("shrink-0 text-[13px] tabular-nums", l.tom === "alerta" ? "font-medium text-destructive" : "text-muted-foreground")}>{l.lado}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Número grande do resumo, sem caixa: só rótulo, valor e nota. */
function Numero({ rotulo, valor, nota, alerta }: { rotulo: string; valor: string; nota?: string; alerta?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[13px] text-muted-foreground">{rotulo}</span>
      <span className={cn("text-2xl font-semibold tracking-[-0.02em] tabular-nums lg:text-[28px]", alerta ? "text-destructive" : "text-title")}>{valor}</span>
      {nota && <span className="text-xs text-muted-foreground">{nota}</span>}
    </div>
  );
}

export default function GestaoPage() {
  const dados = useDados();
  const config = useConfig();
  const usuario = useUsuarioAtual();
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const router = useRouter();
  const busca = useSearchParams();
  const abaUrl = busca.get("aba") as Aba | null;
  const aba: Aba = abaUrl && ABAS.includes(abaUrl) ? abaUrl : "painel";
  const mudarAba = (a: Aba) => router.replace(a === "painel" ? "/gestao" : `/gestao?aba=${a}`, { scroll: false });
  const [editar, setEditar] = useState<Partial<Demanda> | null>(null);
  const [excluir, setExcluir] = useState<Demanda | null>(null);
  const [pessoa, setPessoa] = useState("");
  const [visao, setVisao] = useState<"abertas" | "atrasadas" | "concluidas" | "todas">("abertas");
  const [tipoRel, setTipoRel] = useState<"diario" | "semanal">("diario");
  if (!dados.pronto) return <LoadingState />;

  const d = hoje();
  const { demandas, tarefas, vendas, pagamentos, propostas, empreitadas, clientes } = dados;
  const equipe = [...EQUIPE, ...new Set(demandas.map((x) => x.responsavel).filter((r) => !(EQUIPE as readonly string[]).includes(r)))];
  const nomeCliente = (id?: string) => clientes.find((c) => c.id === id)?.nome;

  const nova = (extra: Partial<Demanda> = {}) => setEditar({ titulo: "", solicitante: "Jair", recebidaEm: d, area: "Comercial", responsavel: "", prioridade: "media", status: "nova", ...extra });
  const mudarStatus = (x: Demanda, status: StatusDemanda) => {
    if (status === "concluida") { setEditar({ ...x, status, concluidaEm: d }); return; }
    void repos.demandas.update(x.id, { status, concluidaEm: undefined });
  };

  // ---------- Linha de demanda (usada no painel e na lista) ----------
  const linhaDemanda = (x: Demanda) => {
    const atrasada = demandaAtrasada(x, d);
    const venda = vendas.find((v) => v.id === x.vendaId);
    return (
      <div key={x.id} className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b py-2 last:border-0 md:grid-cols-[minmax(0,1fr)_96px_96px_118px_160px]">
        <div className="min-w-0">
          <button type="button" onClick={() => setEditar(x)} className={cn("block min-h-6 text-left text-sm font-medium hover:underline", x.status === "concluida" && "text-muted-foreground line-through")}>{x.titulo}</button>
          <div className="truncate text-[13px] text-muted-foreground">
            {x.area} · pedido por {x.solicitante} em {formatarData(x.recebidaEm)}
            {venda && <> · <Vinculo href={`/vendas/${venda.id}`}>{venda.codigo}</Vinculo></>}
            {x.clienteId && <> · {nomeCliente(x.clienteId)}</>}
            {x.status === "concluida" && !x.retornoDado && <span className="font-medium text-destructive"> · falta dar retorno</span>}
          </div>
        </div>
        <span className="hidden text-sm md:block">{x.responsavel}</span>
        <span className="hidden md:block"><StatusBadge texto={PRIORIDADES[x.prioridade]} tom={tomPrioridade(x.prioridade)} /></span>
        <span className={cn("text-right text-[13px] md:text-left", atrasada ? "font-medium text-destructive" : "text-muted-foreground")}>
          {atrasada ? "Atrasada · " : demandaVenceHoje(x, d) ? "Hoje · " : ""}{formatarData(x.prazo)}
        </span>
        <select aria-label={`Situação de ${x.titulo}`} className={cn(classeCampo, "hidden min-h-9 md:block")} value={x.status} onChange={(e) => mudarStatus(x, e.target.value as StatusDemanda)}>
          {Object.entries(STATUS_DEMANDA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
    );
  };

  // ---------- Painel ----------
  const mes = { de: inicioDoMes(d), ate: fimDoMes(d) };
  const ind = indicadores(vendas, pagamentos, mes, config.metaMensal, d);
  const abertas = demandas.filter(demandaAberta);
  const atrasadas = demandas.filter((x) => demandaAtrasada(x, d));
  const paraHoje = demandas.filter((x) => demandaVenceHoje(x, d));
  const semRetorno = demandas.filter((x) => x.status === "concluida" && !x.retornoDado);
  const semana = periodoDoRelatorio("semanal", d);
  const carga = cargaPorPessoa(equipe, demandas, tarefas, d, semana);
  const emFabricacao = vendas.filter((v) => v.status === "confirmada" || v.status === "producao");
  const obras = empreitadas.filter(empreitadaAtiva);

  const painel = (
    <>
      <MetricStrip itens={[
        { rotulo: "Demandas atrasadas", valor: String(atrasadas.length), nota: atrasadas.length ? "Resolver ou renegociar prazo" : "Nada atrasado" },
        { rotulo: "Vencem hoje", valor: String(paraHoje.length), nota: `${abertas.length} demandas em aberto` },
        { rotulo: "Falta dar retorno", valor: String(semRetorno.length), nota: "Concluídas sem aviso a quem pediu" },
        { rotulo: "Vendas no mês", valor: formatarBRL(ind.vendasConfirmadas), nota: ind.meta ? `${Math.round((ind.vendasConfirmadas * 100) / ind.meta)}% da meta de ${formatarBRL(ind.meta)}` : plural(ind.quantidade, "venda", "vendas") },
      ]} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className={cn(classeCard, "flex min-w-0 flex-col gap-3")}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-title">Prioridades de hoje</h2>
            <Button variant="outline" onClick={() => mudarAba("demandas")}>Ver todas</Button>
          </div>
          {[...atrasadas, ...paraHoje].length === 0
            ? <p className="text-sm text-muted-foreground">Nenhuma demanda atrasada ou vencendo hoje.</p>
            : <div className="flex flex-col">{ordenarDemandas([...atrasadas, ...paraHoje]).map((x) => linhaDemanda(x))}</div>}
        </section>
        <section className={cn(classeCard, "flex min-w-0 flex-col gap-3")}>
          <h2 className="text-lg font-medium text-title">Equipe</h2>
          <p className="-mt-2 text-[13px] text-muted-foreground">Demandas e tarefas em aberto por pessoa. Concluídas contam a semana atual.</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[13px] text-muted-foreground"><th className="py-1 font-normal">Pessoa</th><th className="font-normal">Abertas</th><th className="font-normal">Hoje</th><th className="font-normal">Atrasadas</th><th className="font-normal">Feitas</th></tr></thead>
            <tbody>
              {carga.map((c) => (
                <tr key={c.pessoa} className="border-t">
                  <td className="py-2"><button type="button" className="font-medium hover:underline" onClick={() => { setPessoa(c.pessoa); setVisao("abertas"); mudarAba("demandas"); }}>{c.pessoa}</button></td>
                  <td className="tabular-nums">{c.abertas}</td>
                  <td className="tabular-nums">{c.hoje}</td>
                  <td className={cn("tabular-nums", c.atrasadas > 0 && "font-medium text-destructive")}>{c.atrasadas}</td>
                  <td className="tabular-nums">{c.concluidasPeriodo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className={cn(classeCard, "flex min-w-0 flex-col gap-3")}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-title">Fabricação e montagem</h2>
            <Button variant="outline" onClick={() => mudarAba("producao")}>Abrir</Button>
          </div>
          <ul className="flex flex-col text-sm">
            {emFabricacao.map((v) => <li key={v.id} className="flex justify-between gap-2 border-b py-2 last:border-0"><Vinculo href={`/vendas/${v.id}`}>{v.codigo} · {nomeCliente(v.clienteId)}</Vinculo><span className="text-muted-foreground">{STATUS_VENDA[v.status]}</span></li>)}
            {obras.map((e) => <li key={e.id} className="flex justify-between gap-2 border-b py-2 last:border-0"><Vinculo href={`/empreitadas/${e.id}`}>{e.codigo} · {e.titulo}</Vinculo><span className="text-muted-foreground">{STATUS_EMPREITADA[e.status]}</span></li>)}
            {emFabricacao.length + obras.length === 0 && <li className="text-muted-foreground">Nada em fabricação ou obra.</li>}
          </ul>
        </section>
        <section className={cn(classeCard, "flex min-w-0 flex-col gap-3")}>
          <h2 className="text-lg font-medium text-title">Comercial do mês</h2>
          <ul className="flex flex-col text-sm">
            {[
              ["Vendas confirmadas", `${ind.quantidade} · ${formatarBRL(ind.vendasConfirmadas)}`],
              ["Recebido no mês", formatarBRL(ind.recebidoPeriodo)],
              ["Saldo a receber", formatarBRL(ind.saldoReceber)],
              ["Comissões a pagar", formatarBRL(vendas.filter((v) => v.comissao && !v.comissao.paga && v.status !== "cancelada").reduce((s, v) => s + v.comissao!.valor, 0))],
              ["Propostas em aberto", (() => { const p = propostas.filter((x) => ["aguardando", "aprovada", "enviada"].includes(x.status)); return `${p.length} · ${formatarBRL(p.reduce((s, x) => s + totalFinal(x), 0))}`; })()],
            ].map(([r, v]) => <li key={r} className="flex justify-between gap-2 border-b py-2 last:border-0"><span className="text-muted-foreground">{r}</span><span className="font-medium tabular-nums">{v}</span></li>)}
          </ul>
          <Link href="/relatorios" className="text-sm font-medium text-link hover:underline">Relatórios comerciais completos</Link>
        </section>
      </div>
    </>
  );

  // ---------- Demandas ----------
  const FILTRO = {
    abertas: demandaAberta,
    atrasadas: (x: Demanda) => demandaAtrasada(x, d),
    concluidas: (x: Demanda) => x.status === "concluida",
    todas: () => true,
  };
  const daPessoa = (x: Demanda) => !pessoa || x.responsavel === pessoa;
  const conta = (v: keyof typeof FILTRO) => demandas.filter((x) => daPessoa(x) && FILTRO[v](x)).length;
  const lista = ordenarDemandas(demandas.filter((x) => daPessoa(x) && FILTRO[visao](x)));
  const listaDemandas = (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Abas ativa={visao} aoMudar={setVisao} abas={[
          { id: "abertas", label: "Em aberto", n: conta("abertas") }, { id: "atrasadas", label: "Atrasadas", n: conta("atrasadas") },
          { id: "concluidas", label: "Concluídas", n: conta("concluidas") }, { id: "todas", label: "Todas", n: conta("todas") },
        ]} />
        <label className="flex w-48 flex-col gap-1 text-[13px] text-muted-foreground">Responsável
          <select className={classeCampo} value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
            <option value="">Todos</option>{equipe.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
      </div>
      {lista.length === 0
        ? <EmptyState titulo="Nenhuma demanda aqui" descricao="Registre cada pedido assim que receber: quem faz, até quando e com que prioridade."><Button onClick={() => nova({ responsavel: pessoa })}>Registrar demanda</Button></EmptyState>
        : <div className="flex flex-col rounded-xl border bg-card px-5 py-1">{lista.map((x) => linhaDemanda(x))}</div>}
    </>
  );

  // ---------- Produção ----------
  const producao = (
    <>
      <p className="text-sm text-muted-foreground">Vendas confirmadas passam por estas etapas. Avance com um clique; a venda é atualizada junto.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {ETAPAS_PRODUCAO.map((etapa) => {
          const itens = vendas.filter((v) => v.status === etapa);
          return (
            <section key={etapa} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-muted/50 p-3">
              <h2 className="px-1 text-sm font-medium text-title">{ROTULO_ETAPA[etapa]} ({itens.length})</h2>
              {itens.length === 0 && <p className="px-1 text-[13px] text-muted-foreground">Vazio</p>}
              {itens.map((v) => (
                <article key={v.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm">
                  <div className="flex justify-between gap-2"><Vinculo href={`/vendas/${v.id}`}>{v.codigo}</Vinculo><span className="text-muted-foreground">{formatarData(v.data)}</span></div>
                  <div className="font-medium">{nomeCliente(v.clienteId)}</div>
                  <div className="text-[13px] text-muted-foreground">{v.itens.map((i) => i.descricao).join(", ")}</div>
                  {v.execucao?.responsavel && <div className="text-[13px]">Responsável: {v.execucao.responsavel}{v.execucao.data ? ` · ${formatarData(v.execucao.data)}` : ""}</div>}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => { void repos.vendas.update(v.id, { status: PROXIMA_ETAPA[etapa] }); toast.success(`${v.codigo}: ${STATUS_VENDA[PROXIMA_ETAPA[etapa]]}`); }}>
                      {etapa === "pronta" ? "Marcar entregue" : etapa === "confirmada" ? "Iniciar fabricação" : "Marcar pronto"}
                    </Button>
                    <Button variant="ghost" onClick={() => nova({ area: etapa === "pronta" ? "Montagem e instalação" : "Fabricação", vendaId: v.id, clienteId: v.clienteId, titulo: `${etapa === "pronta" ? "Montar/instalar" : "Fabricar"} ${v.codigo}`, solicitante: "Brayan" })}>Delegar</Button>
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>
      <section className={cn(classeCard, "flex flex-col gap-3")}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium text-title">Obras, montagens e instalações</h2>
          <Link href="/empreitadas" className="text-sm font-medium text-link hover:underline">Gerenciar</Link>
        </div>
        {obras.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma obra ativa.</p> : (
          <ul className="flex flex-col text-sm">
            {obras.map((e) => (
              <li key={e.id} className="grid gap-1 border-b py-2 last:border-0 md:grid-cols-[minmax(0,1fr)_140px_160px_150px]">
                <Vinculo href={`/empreitadas/${e.id}`}>{e.codigo} · {e.titulo}</Vinculo>
                <span className="text-muted-foreground">{e.responsavel}{e.equipe ? ` / ${e.equipe}` : ""}</span>
                <span className={cn("text-muted-foreground", e.fimPrevisto && e.fimPrevisto < d && "font-medium text-destructive")}>{formatarData(e.inicioPrevisto)} a {formatarData(e.fimPrevisto)}</span>
                <span>{STATUS_EMPREITADA[e.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );

  // ---------- Relatório ----------
  const rel = montarRelatorio(tipoRel, d, dados);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(relatorioEmTexto(rel, config.empresaNome)); toast.success("Relatório copiado. Cole no WhatsApp."); }
    catch { toast.error("Não foi possível copiar."); }
  };
  const prazoRel = (x: Demanda) => (x.prazo ? formatarData(x.prazo).slice(0, 5) : undefined);
  // Atrasada em andamento conta só como atrasada, para a barra não contar duas vezes.
  const emDia = rel.demandas.emAndamento.filter((x) => !demandaAtrasada(x, d));
  const totalDem = rel.demandas.concluidas.length + emDia.length + rel.demandas.atrasadas.length;
  const fatia = (n: number) => (totalDem ? `${(n * 100) / totalDem}%` : "0%");
  const tituloRel = tipoRel === "diario" ? "Relatório do dia" : "Relatório da semana";
  const periodoRel = tipoRel === "diario" ? dataExtenso(d) : `${formatarData(rel.periodo.de)} a ${formatarData(rel.periodo.ate)}`;
  // Uma frase que o Jair lê em 5 segundos antes de olhar o resto.
  const resumo = [
    `${plural(rel.demandas.concluidas.length, "demanda concluída", "demandas concluídas")}`,
    rel.demandas.atrasadas.length ? `${plural(rel.demandas.atrasadas.length, "atrasada", "atrasadas")}` : "nada atrasado",
    rel.comercial.vendas ? `${formatarBRL(rel.comercial.valorVendas)} em vendas` : "sem vendas fechadas no período",
  ].join(" · ");
  /** PDF de verdade (arquivo A4), no mesmo modelo visual dos outros documentos do sistema. */
  const baixarPdf = async (imprimir = false) => {
    setGerandoPdf(true);
    const dem = (x: Demanda) => [x.titulo, x.responsavel, formatarData(x.prazo)];
    try {
      await gerarPdf(documentoRelatorio({
        titulo: tituloRel, periodo: periodoRel.charAt(0).toUpperCase() + periodoRel.slice(1), filtros: [],
        resumo: [
          { rotulo: "Vendas fechadas", valor: formatarBRL(rel.comercial.valorVendas) },
          { rotulo: "Recebido", valor: formatarBRL(rel.comercial.recebido) },
          { rotulo: "Propostas em aberto", valor: formatarBRL(rel.comercial.valorPropostas) },
          { rotulo: "Demandas atrasadas", valor: String(rel.demandas.atrasadas.length) },
        ],
        blocos: [
          { titulo: `Atrasadas (${rel.demandas.atrasadas.length})`, colunas: ["Demanda", "Responsável", "Prazo"], linhas: rel.demandas.atrasadas.map(dem) },
          { titulo: `Concluídas (${rel.demandas.concluidas.length})`, colunas: ["Demanda", "Responsável", "O que foi feito"], linhas: rel.demandas.concluidas.map((x) => [x.titulo, x.responsavel, x.retorno ?? "—"]) },
          { titulo: `Em andamento (${emDia.length})`, colunas: ["Demanda", "Responsável", "Situação", "Prazo"], linhas: emDia.map((x) => [x.titulo, x.responsavel, STATUS_DEMANDA[x.status], formatarData(x.prazo)]) },
          { titulo: tipoRel === "diario" ? "Vencem hoje e amanhã" : "Próximos 7 dias", colunas: ["Demanda", "Responsável", "Prazo"], linhas: rel.proximos.map(dem) },
          { titulo: "Produção e obras", colunas: ["Pedido / obra", "Detalhe", "Situação"], linhas: [
            ...rel.producao.fabricacao.map((v) => [`${v.codigo} · ${nomeCliente(v.clienteId) ?? ""}`, v.itens.map((i) => i.descricao).join(", "), STATUS_VENDA[v.status]]),
            ...rel.producao.prontas.map((v) => [`${v.codigo} · ${nomeCliente(v.clienteId) ?? ""}`, v.itens.map((i) => i.descricao).join(", "), "Pronta p/ entrega"]),
            ...rel.producao.obras.map((e) => [`${e.codigo} · ${e.titulo}`, e.responsavel, STATUS_EMPREITADA[e.status]]),
          ] },
        ],
        observacoes: resumo.charAt(0).toUpperCase() + resumo.slice(1),
      }, config, dados.demonstracao, usuario?.nome ?? ""), imprimir);
      if (!imprimir) toast.success("PDF baixado.");
    } catch { toast.error("Não foi possível gerar o PDF."); } finally { setGerandoPdf(false); }
  };
  const relatorio = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Abas ativa={tipoRel} aoMudar={setTipoRel} abas={[{ id: "diario", label: "Diário" }, { id: "semanal", label: "Semanal" }]} />
        <div className="flex gap-2">
          <Button variant="outline" disabled={gerandoPdf} onClick={() => void baixarPdf(true)}>Imprimir</Button>
          <Button variant="outline" disabled={gerandoPdf} onClick={() => void baixarPdf()}>{gerandoPdf ? "Gerando…" : "Baixar PDF"}</Button>
          <Button onClick={() => void copiar()}>Copiar para WhatsApp</Button>
        </div>
      </div>
      <article className="mx-auto flex w-full max-w-5xl flex-col gap-10 rounded-2xl border bg-card px-6 py-8 shadow-sm sm:px-10 sm:py-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-6">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">{config.empresaNome}</span>
            <h2 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-title">{tituloRel}</h2>
            <span className="text-sm text-muted-foreground first-letter:uppercase">{periodoRel}</span>
          </div>
          <p className="max-w-md text-sm text-muted-foreground sm:text-right">{resumo}</p>
        </header>

        <section aria-label="Resumo" className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
          <Numero rotulo="Vendas fechadas" valor={formatarBRL(rel.comercial.valorVendas)} nota={plural(rel.comercial.vendas, "venda", "vendas")} />
          <Numero rotulo="Recebido" valor={formatarBRL(rel.comercial.recebido)} nota="Entradas no caixa" />
          <Numero rotulo="Propostas em aberto" valor={formatarBRL(rel.comercial.valorPropostas)} nota={plural(rel.comercial.propostasAbertas, "proposta", "propostas")} />
          <Numero rotulo="Demandas atrasadas" valor={String(rel.demandas.atrasadas.length)} nota={`${plural(rel.demandas.recebidas.length, "nova recebida", "novas recebidas")} no período`} alerta={rel.demandas.atrasadas.length > 0} />
        </section>

        <section aria-label="Situação das demandas" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">Situação das demandas</h3>
            <span className="text-[13px] text-muted-foreground">{plural(totalDem, "demanda", "demandas")}</span>
          </div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${rel.demandas.concluidas.length} concluídas, ${emDia.length} em andamento, ${rel.demandas.atrasadas.length} atrasadas`}>
            <span className="bg-ok" style={{ width: fatia(rel.demandas.concluidas.length) }} />
            <span className="bg-primary/70" style={{ width: fatia(emDia.length) }} />
            <span className="bg-destructive" style={{ width: fatia(rel.demandas.atrasadas.length) }} />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ok" />Concluídas {rel.demandas.concluidas.length}</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary/70" />Em andamento {emDia.length}</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-destructive" />Atrasadas {rel.demandas.atrasadas.length}</span>
          </div>
        </section>

        <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
          <BlocoRel titulo="Atrasadas" destaque vazio="Nada atrasado." linhas={rel.demandas.atrasadas.map((x) => ({ id: x.id, titulo: x.titulo, pessoa: x.responsavel, lado: prazoRel(x), tom: "alerta" }))} />
          <BlocoRel titulo="Concluídas" vazio="Nenhuma concluída no período." linhas={rel.demandas.concluidas.map((x) => ({ id: x.id, titulo: x.titulo, pessoa: x.responsavel, detalhe: x.retorno, lado: x.concluidaEm ? formatarData(x.concluidaEm).slice(0, 5) : undefined, tom: "ok" }))} />
          <BlocoRel titulo="Em andamento" vazio="Nada em andamento." linhas={emDia.map((x) => ({ id: x.id, titulo: x.titulo, pessoa: x.responsavel, detalhe: STATUS_DEMANDA[x.status], lado: prazoRel(x), tom: "andamento" }))} />
          <BlocoRel titulo={tipoRel === "diario" ? "Vencem hoje e amanhã" : "Próximos 7 dias"} vazio="Nada programado." linhas={rel.proximos.map((x) => ({ id: x.id, titulo: x.titulo, pessoa: x.responsavel, lado: prazoRel(x), tom: "neutro" }))} />
        </div>

        <BlocoRel titulo="Produção e obras" vazio="Nada em produção." linhas={[
          ...rel.producao.fabricacao.map((v) => ({ id: v.id, titulo: `${v.codigo} · ${nomeCliente(v.clienteId) ?? ""}`, detalhe: v.itens.map((i) => i.descricao).join(", "), lado: STATUS_VENDA[v.status], tom: "andamento" as const })),
          ...rel.producao.prontas.map((v) => ({ id: v.id, titulo: `${v.codigo} · ${nomeCliente(v.clienteId) ?? ""}`, detalhe: v.itens.map((i) => i.descricao).join(", "), lado: "Pronta p/ entrega", tom: "ok" as const })),
          ...rel.producao.obras.map((e) => ({ id: e.id, titulo: `${e.codigo} · ${e.titulo}`, pessoa: e.responsavel, lado: STATUS_EMPREITADA[e.status], tom: (e.fimPrevisto && e.fimPrevisto < d ? "alerta" : "neutro") as TomLinha })),
        ]} />

        <footer className="flex flex-wrap justify-between gap-2 border-t pt-4 text-xs text-muted-foreground">
          <span>Gerado pelo TCH Gestão</span>
          <span>{formatarData(d)}</span>
        </footer>
      </article>
    </>
  );

  return (
    <>
      <PageHeader titulo="Painel do Gestor" subtitulo={<span className="capitalize">{dataExtenso(d)}</span>}>
        <Button onClick={() => nova()}>Nova demanda</Button>
      </PageHeader>
      <div className="print:hidden">
        <Abas ativa={aba} aoMudar={mudarAba} abas={[
          { id: "painel", label: "Visão do dia" },
          { id: "empresa", label: "Empresa (todas as áreas)" },
          { id: "comissoes", label: "Comissões" },
          { id: "demandas", label: "Demandas", n: abertas.length },
          { id: "producao", label: "Produção e montagem", n: emFabricacao.length + vendas.filter((v) => v.status === "pronta").length },
          { id: "relatorio", label: "Relatório" },
        ]} />
      </div>
      {aba === "painel" && painel}
      {aba === "empresa" && <VisaoEmpresa />}
      {aba === "comissoes" && <div className="flex flex-col gap-6"><PainelRelatorio id="vendedores" /></div>}
      {aba === "demandas" && listaDemandas}
      {aba === "producao" && producao}
      {aba === "relatorio" && relatorio}
      <FormDrawer
        aberto={!!editar} aoFechar={() => setEditar(null)} titulo={editar?.id ? "Editar demanda" : "Nova demanda"} schema={demandaSchema}
        campos={CAMPOS} valores={editar ?? {}}
        aviso={(v) => (!v.prazo && v.status !== "concluida" ? "Sem prazo a demanda não aparece como atrasada. Defina uma data sempre que puder." : null)}
        salvar={async (x) => {
          const dados = limpar(x) as unknown as NovoRegistro<Demanda>;
          const concluidaEm = dados.status === "concluida" ? (editar?.concluidaEm ?? d) : undefined;
          if (editar?.id) await repos.demandas.update(editar.id, { ...dados, concluidaEm });
          else await repos.demandas.create({ ...dados, concluidaEm });
          toast.success(editar?.id ? "Demanda atualizada." : `Demanda registrada para ${dados.responsavel}.`);
        }}
        extra={editar?.id ? <Button variant="ghost" onClick={() => { setExcluir(editar as Demanda); setEditar(null); }}>Excluir demanda</Button> : undefined}
      />
      <ConfirmDialog aberto={!!excluir} titulo="Excluir esta demanda?" descricao={excluir?.titulo} confirmar="Excluir" aoCancelar={() => setExcluir(null)} aoConfirmar={() => { void repos.demandas.remove(excluir!.id); setExcluir(null); }} />
    </>
  );
}
