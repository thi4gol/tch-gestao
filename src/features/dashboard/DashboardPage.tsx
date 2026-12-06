"use client";
// A página inicial responde três perguntas: como estão os resultados, o que vem a seguir e o que resolver hoje.
// Análises detalhadas (ticket médio, recortes por período) ficam em Relatórios e Financeiro.
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, CalendarClock, ChevronRight, CircleAlert, Clapperboard, FileText, HardHat, ListChecks, Wallet, type LucideIcon } from "lucide-react";
import { LinkBotao, LoadingState, PageHeader, classeCard } from "@/components/common";
import { cn } from "@/lib/utils";
import { emAberto, formatarDecimos, indicadores, pagamentoVencido, totalFinal, vendaContada } from "@/lib/calc";
import { agora, dataExtenso, diaDaSemana, fimDoMes, formatarBRL, formatarData, hoje, horaDoDia, inicioDoMes, mesCurto, nomeMes, somarDias, somarMeses } from "@/lib/format";
import { useConfig, useDados, useUsuarioAtual } from "@/services/repository";
import { STATUS_PUBLICACAO, TIPOS_COMPROMISSO } from "@/types/domain";

interface Item { id: string; titulo: string; detalhe?: string; lado?: string; href: string; alerta?: boolean; icone: LucideIcon }

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const quando = (data: string, hora: string | undefined, d: string) => `${data === d ? "Hoje" : formatarData(data)}${hora ? `, ${hora}` : ""}`;

function Cartao({ titulo, acao, className, children }: { titulo: string; acao?: { href: string; rotulo: string }; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn(classeCard, "flex min-w-0 flex-col gap-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-title">{titulo}</h2>
        {acao && (
          <Link href={acao.href} aria-label={acao.rotulo} title={acao.rotulo} className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <ArrowUpRight className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Linha({ i }: { i: Item }) {
  return (
    <li>
      <Link href={i.href} className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-accent">
        <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg border", i.alerta ? "border-transparent bg-danger-soft text-destructive" : "bg-muted text-primary")}>
          <i.icone className="size-[18px]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-medium", i.alerta && "text-destructive")}>{i.titulo}</span>
          <span className="flex gap-2 text-[13px] text-muted-foreground">
            {i.detalhe && <span className="min-w-0 flex-1 truncate">{i.detalhe}</span>}
            {i.lado && <span className="ml-auto shrink-0 font-medium text-foreground/80">{i.lado}</span>}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

/** Uma série só (vendas confirmadas por mês): sem legenda, o título nomeia; o mês atual ganha o verde cheio. */
function GraficoMeses({ meses }: { meses: { rotulo: string; valor: number; atual: boolean }[] }) {
  const max = Math.max(1, ...meses.map((m) => m.valor));
  return (
    <figure className="flex flex-col gap-2">
      <div role="img" aria-label={`Vendas confirmadas por mês: ${meses.map((m) => `${m.rotulo} ${formatarBRL(m.valor)}`).join("; ")}`} className="relative mt-8 flex h-48 items-end gap-2 border-b border-border sm:gap-4">
        {[0.25, 0.5, 0.75].map((f) => <div key={f} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${f * 100}%` }} />)}
        {meses.map((m) => (
          <div key={m.rotulo} className="group relative flex h-full flex-1 items-end justify-center">
            <div className={cn("w-full max-w-14 rounded-t-[6px] transition-colors", m.atual ? "bg-bar-now" : "bg-bar group-hover:bg-primary/60")} style={{ height: `${Math.max(2, (m.valor / max) * 100)}%` }} />
            <div className={cn("pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 -translate-y-2 rounded-lg bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background shadow", m.atual ? "block" : "hidden group-hover:block")} style={{ bottom: `${Math.max(2, (m.valor / max) * 100)}%` }}>
              {formatarBRL(m.valor)}
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden className="flex gap-2 sm:gap-4">
        {meses.map((m) => <span key={m.rotulo} className={cn("flex-1 text-center text-xs capitalize", m.atual ? "font-medium text-title" : "text-muted-foreground")}>{m.rotulo}</span>)}
      </div>
    </figure>
  );
}

function AnelMeta({ percentual }: { percentual: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="size-36 -rotate-90" aria-hidden>
      <circle cx="64" cy="64" r={r} fill="none" strokeWidth="14" className="stroke-bar" />
      <circle cx="64" cy="64" r={r} fill="none" strokeWidth="14" strokeLinecap="round" className="stroke-bar-now" strokeDasharray={`${(Math.min(100, percentual) / 100) * c} ${c}`} />
    </svg>
  );
}

export default function DashboardPage() {
  const { pronto, vendas, pagamentos, compromissos, empreitadas, publicacoes, tarefas, propostas, clientes } = useDados();
  const eu = useUsuarioAtual();
  const { metaMensal } = useConfig();
  const [dia, setDia] = useState<string | null>(null);
  if (!pronto) return <LoadingState />;

  const d = hoje();
  const instante = agora();
  const mes = { de: inicioDoMes(d), ate: fimDoMes(d) };
  const ind = indicadores(vendas, pagamentos, mes, metaMensal, d);
  const anterior = somarMeses(d, -1);
  const indAnterior = indicadores(vendas, pagamentos, { de: anterior, ate: fimDoMes(anterior) }, metaMensal, d);
  const variacao = indAnterior.vendasConfirmadas > 0 ? Math.round(((ind.vendasConfirmadas - indAnterior.vendasConfirmadas) / indAnterior.vendasConfirmadas) * 100) : null;
  const nomeCliente = (id?: string) => clientes.find((c) => c.id === id)?.nome;
  const saudacao = horaDoDia() < 12 ? "Bom dia" : horaDoDia() < 18 ? "Boa tarde" : "Boa noite";
  const comMeta = metaMensal > 0 && ind.percentualDecimos !== null;

  const meses = Array.from({ length: 6 }, (_, k) => {
    const inicio = somarMeses(d, k - 5);
    return { rotulo: mesCurto(inicio), valor: indicadores(vendas, pagamentos, { de: inicio, ate: fimDoMes(inicio) }, 0, d).vendasConfirmadas, atual: k === 5 };
  });

  // Só o que ainda vai acontecer: compromissos de hoje que já passaram ficam de fora.
  const agenda = [
    ...compromissos.filter((c) => c.status === "agendado" && `${c.data}T${c.inicio}` >= instante).map((c) => ({
      data: c.data, ordem: `${c.data}T${c.inicio}`, id: c.id, titulo: c.titulo, lado: quando(c.data, c.inicio, d),
      detalhe: [TIPOS_COMPROMISSO[c.tipo], nomeCliente(c.clienteId)].filter(Boolean).join(" · "), href: "/agenda", icone: CalendarClock,
    })),
    ...empreitadas.filter((e) => e.inicioPrevisto && e.inicioPrevisto >= d && e.status !== "cancelada" && e.status !== "concluida").map((e) => ({
      data: e.inicioPrevisto!, ordem: `${e.inicioPrevisto}T${e.horaInicio ?? "00:00"}`, id: e.id, titulo: e.titulo, lado: quando(e.inicioPrevisto!, e.horaInicio, d),
      detalhe: ["Serviço programado", nomeCliente(e.clienteId)].filter(Boolean).join(" · "), href: `/empreitadas/${e.id}`, icone: HardHat,
    })),
  ].sort((a, b) => a.ordem.localeCompare(b.ordem));
  const semana = Array.from({ length: 7 }, (_, k) => somarDias(d, k));
  const agendaVisivel = (dia ? agenda.filter((a) => a.data === dia) : agenda).slice(0, 4);

  // Urgência primeiro (a ordem dos grupos), depois a data mais antiga dentro de cada grupo.
  const contadas = new Set(vendas.filter(vendaContada).map((v) => v.id));
  const porData = <T,>(f: (x: T) => string) => (a: T, b: T) => f(a).localeCompare(f(b));
  const pendencias: Item[] = [
    ...pagamentos.filter((p) => contadas.has(p.vendaId) && pagamentoVencido(p, d)).sort(porData((p) => p.vencimento)).map((p) => ({
      id: p.id, titulo: `Pagamento vencido · ${vendas.find((v) => v.id === p.vendaId)?.codigo}`, detalhe: `${p.forma}, venceu em ${formatarData(p.vencimento)}`, lado: formatarBRL(emAberto(p)), href: `/vendas/${p.vendaId}`, alerta: true, icone: Wallet,
    })),
    ...tarefas.filter((t) => t.data && t.data < d && (t.status === "pendente" || t.status === "andamento")).sort(porData((t) => t.data!)).map((t) => ({
      id: t.id, titulo: `Tarefa atrasada · ${t.titulo}`, detalhe: `${t.area}, prazo ${formatarData(t.data)}`, lado: t.responsavel, href: "/tarefas", alerta: true, icone: ListChecks,
    })),
    ...empreitadas.filter((e) => e.fimPrevisto && e.fimPrevisto < d && e.status !== "concluida" && e.status !== "cancelada").sort(porData((e) => e.fimPrevisto!)).map((e) => ({
      id: e.id, titulo: `Empreitada atrasada · ${e.codigo}`, detalhe: `${e.titulo}, previsto para ${formatarData(e.fimPrevisto)}`, href: `/empreitadas/${e.id}`, alerta: true, icone: CircleAlert,
    })),
    ...propostas.filter((p) => p.status === "aguardando").sort(porData((p) => p.data)).map((p) => ({
      id: p.id, titulo: `Proposta aguardando · ${p.codigo}`, detalhe: nomeCliente(p.clienteId), lado: formatarBRL(totalFinal(p)), href: "/propostas", icone: FileText,
    })),
  ];

  const proxima = publicacoes
    .filter((p) => p.status !== "publicado" && p.status !== "cancelado" && `${p.data}T${p.hora}` >= instante)
    .sort(porData((p) => `${p.data}T${p.hora}`))[0];

  return (
    <>
      <PageHeader titulo="Visão Geral" subtitulo={`${saudacao}, ${eu?.nome.split(" ")[0] ?? ""}. ${dataExtenso(d).replace(/^./, (l) => l.toUpperCase())}.`}>
        <LinkBotao href="/agenda" variant="outline">Agendar visita</LinkBotao>
        <LinkBotao href="/vendas/nova">Nova venda</LinkBotao>
      </PageHeader>

      <section aria-label={`Resumo de ${nomeMes(d)}`} className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 xl:grid-cols-4">
        {[
          { rotulo: <>Vendas confirmadas · <span className="capitalize">{mesCurto(d)}</span></>, valor: formatarBRL(ind.vendasConfirmadas), nota: `${ind.quantidade} ${ind.quantidade === 1 ? "venda" : "vendas"}${variacao !== null ? ` · ${variacao >= 0 ? "+" : "−"}${Math.abs(variacao)}% vs ${mesCurto(anterior)}` : ""}` },
          { rotulo: "Recebido no mês", valor: formatarBRL(ind.recebidoPeriodo), nota: "Entradas confirmadas" },
          { rotulo: "Saldo a receber", valor: formatarBRL(ind.saldoReceber), nota: "Acumulado de vendas" },
          { rotulo: "Pendências abertas", valor: String(pendencias.length), nota: `${pendencias.filter((p) => p.alerta).length} urgentes`, alerta: pendencias.some((p) => p.alerta) },
        ].map((k, i) => (
          <div key={i} className="flex min-w-0 flex-col gap-1.5 bg-card p-5">
            <div className="text-sm text-muted-foreground">{k.rotulo}</div>
            <div className={cn("text-[24px] leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap text-title tabular-nums", k.alerta && "text-destructive")}>{k.valor}</div>
            <div className="text-xs text-muted-foreground first-letter:uppercase">{k.nota}</div>
          </div>
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao titulo="Vendas confirmadas, últimos 6 meses" acao={{ href: "/relatorios", rotulo: "Abrir relatórios" }} className="xl:col-span-2">
          <GraficoMeses meses={meses} />
        </Cartao>
        <Cartao titulo="Meta do mês" acao={{ href: "/configuracoes", rotulo: "Configurar meta" }}>
          {comMeta ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4">
              <div role="progressbar" aria-label="Progresso da meta mensal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, ind.percentualDecimos! / 10))} className="relative">
                <AnelMeta percentual={ind.percentualDecimos! / 10} />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-medium text-title">{formatarDecimos(ind.percentualDecimos!)}</span>
                  <span className="text-xs text-muted-foreground">atingido</span>
                </div>
              </div>
              <div className="grid w-full grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg border bg-muted p-3"><div className="text-xs text-muted-foreground">Meta</div><div className="font-medium">{formatarBRL(metaMensal)}</div></div>
                <div className="rounded-lg border bg-muted p-3"><div className="text-xs text-muted-foreground">Falta</div><div className="font-medium">{formatarBRL(Math.max(0, metaMensal - ind.vendasConfirmadas))}</div></div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Meta mensal não configurada. <Link href="/configuracoes" className="font-medium text-link hover:underline">Definir meta</Link></p>
          )}
        </Cartao>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao titulo="Próximos compromissos" acao={{ href: "/agenda", rotulo: "Ver agenda" }}>
          <div className="grid grid-cols-7 gap-1" role="group" aria-label="Filtrar por dia">
            {semana.map((s) => {
              const ativo = dia === s;
              const tem = agenda.some((a) => a.data === s);
              return (
                <button key={s} type="button" aria-pressed={ativo} onClick={() => setDia(ativo ? null : s)} className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs", ativo ? "bg-primary text-primary-foreground" : "hover:bg-accent")}>
                  <span className="text-sm font-medium">{s.slice(8)}</span>
                  <span className={ativo ? "opacity-80" : "text-muted-foreground"}>{SEMANA[diaDaSemana(s)]}</span>
                  <span aria-hidden className={cn("size-1 rounded-full", tem ? (ativo ? "bg-primary-foreground" : "bg-primary") : "bg-transparent")} />
                </button>
              );
            })}
          </div>
          {agendaVisivel.length ? (
            <ul className="flex flex-col gap-0.5">{agendaVisivel.map((i) => <Linha key={i.id} i={i} />)}</ul>
          ) : <p className="py-4 text-sm text-muted-foreground">{dia ? "Nada marcado neste dia." : "Nenhum compromisso à frente."}</p>}
        </Cartao>

        <Cartao titulo="Pendências prioritárias" acao={{ href: "/tarefas", rotulo: "Ver tarefas" }}>
          {pendencias.length ? (
            <ul className="flex flex-col gap-0.5">{pendencias.slice(0, 4).map((i) => <Linha key={i.id} i={i} />)}</ul>
          ) : <p className="py-4 text-sm text-muted-foreground">Nada para resolver agora.</p>}
          {pendencias.length > 4 && <p className="text-[13px] text-muted-foreground">Mais {pendencias.length - 4} nos módulos de origem.</p>}
        </Cartao>

        <Cartao titulo="Próxima publicação" acao={{ href: "/marketing/calendario", rotulo: "Calendário Editorial" }}>
          {proxima ? (
            <Link href="/marketing/calendario" className="flex flex-1 flex-col justify-between gap-6 rounded-lg border bg-muted p-5 hover:bg-accent">
              <span aria-hidden className="flex size-10 items-center justify-center rounded-lg border bg-card text-primary"><Clapperboard className="size-5" /></span>
              <span className="flex flex-col gap-1">
                <span className="text-lg leading-snug font-medium">{proxima.titulo}</span>
                <span className="text-sm text-muted-foreground">{quando(proxima.data, proxima.hora, d)} · {proxima.formato}</span>
              </span>
              <span className="w-fit rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">{STATUS_PUBLICACAO[proxima.status]}</span>
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhuma publicação planejada. <Link href="/marketing/calendario" className="font-medium text-link hover:underline">Criar conteúdo</Link></p>
          )}
        </Cartao>
      </div>
    </>
  );
}
