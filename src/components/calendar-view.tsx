"use client";
// Calendário próprio: grade CSS e arrastar nativo, nos tokens da marca, sem biblioteca externa.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { diaCurto, formatarData, gradeDoMes, hoje, inicioDaSemana, nomeMes, somarDias, somarMeses } from "@/lib/format";
import type { Data } from "@/types/domain";

export interface EventoCal {
  id: string;
  data: Data;
  hora: string;
  /** Fim em HH:mm: define a altura na visão de horas. */
  fim?: string;
  titulo: string;
  detalhe?: string;
  icone?: React.ReactNode;
  apagado?: boolean;
  /** Eventos de outras origens (ex.: empreitadas) não se movem aqui. */
  fixo?: boolean;
}

export type VisaoCal = "mes" | "semana" | "dia";

const HORA_INICIO = 7;
const HORA_FIM = 20;
const ALTURA = 44;
const paraHoras = (h: string) => Number(h.slice(0, 2)) + Number(h.slice(3, 5)) / 60;

function Cartao({ e, aoAbrir, aoMover, className, style }: { e: EventoCal; aoAbrir: (id: string) => void; aoMover?: (id: string, data: Data) => void; className?: string; style?: React.CSSProperties }) {
  return (
    <button
      type="button" draggable={!!aoMover && !e.fixo} style={style}
      onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.id)}
      onClick={() => aoAbrir(e.id)}
      title={[e.hora, e.titulo, e.detalhe].filter(Boolean).join(" · ")}
      className={cn("flex min-h-6 min-w-0 items-start gap-1 overflow-hidden rounded-md border-l-2 border-primary bg-secondary p-1 text-left text-xs leading-tight text-foreground hover:bg-bar", e.apagado && "line-through opacity-60", className)}
    >
      {e.icone}
      <span className="min-w-0"><span className="font-medium">{e.hora}</span> {e.titulo}{e.detalhe && <span className="block text-muted-foreground">{e.detalhe}</span>}</span>
    </button>
  );
}

function aoSoltar(data: Data, aoMover?: (id: string, data: Data) => void) {
  return aoMover ? {
    onDragOver: (ev: React.DragEvent) => ev.preventDefault(),
    onDrop: (ev: React.DragEvent) => { ev.preventDefault(); aoMover(ev.dataTransfer.getData("text/plain"), data); },
  } : {};
}

export function CalendarView({ visao, data, aoMudarData, eventos, aoAbrir, aoMover, aoCriar }: {
  visao: VisaoCal;
  data: Data;
  aoMudarData: (d: Data) => void;
  eventos: EventoCal[];
  aoAbrir: (id: string) => void;
  aoMover?: (id: string, data: Data) => void;
  aoCriar?: (d: Data) => void;
}) {
  const dia = hoje();
  const passo = (n: number) => aoMudarData(visao === "mes" ? somarMeses(data, n) : somarDias(data, visao === "semana" ? 7 * n : n));
  const semana = inicioDaSemana(data);
  const titulo = visao === "mes" ? nomeMes(data) : visao === "semana" ? `${formatarData(semana)} a ${formatarData(somarDias(semana, 6))}` : formatarData(data);
  const doDia = (d: Data) => eventos.filter((e) => e.data === d).sort((a, b) => a.hora.localeCompare(b.hora));

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl bg-card p-4 border sm:p-5">
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Anterior" onClick={() => passo(-1)}><ChevronLeft /></Button>
        <Button variant="ghost" size="icon" aria-label="Próximo" onClick={() => passo(1)}><ChevronRight /></Button>
        <Button variant="ghost" onClick={() => aoMudarData(dia)}>Hoje</Button>
        <span className="ml-2 font-medium text-title first-letter:uppercase">{titulo}</span>
      </div>

      {visao === "mes" && (
        <div className="overflow-x-auto">
          <div className="grid min-w-[660px] grid-cols-7 overflow-hidden rounded-2xl border-t border-l">
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((n) => <div key={n} className="border-r border-b px-2 py-1.5 text-[13px] text-muted-foreground">{n}</div>)}
            {gradeDoMes(data).map((d) => {
              const fora = d.slice(0, 7) !== data.slice(0, 7);
              return (
                <div key={d} {...aoSoltar(d, aoMover)} className={cn("flex min-h-28 min-w-0 flex-col gap-1 border-r border-b p-1.5", d === dia && "bg-ok-soft/50")}>
                  <button type="button" onClick={() => aoCriar?.(d)} aria-label={`Criar em ${formatarData(d)}`} className={cn("self-start px-1 text-[13px]", fora ? "text-muted-foreground" : "text-foreground", d === dia && "font-semibold text-title")}>{Number(d.slice(8))}</button>
                  {doDia(d).map((e) => <Cartao key={e.id} e={e} aoAbrir={aoAbrir} aoMover={aoMover} />)}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {visao !== "mes" && (
        <div className="overflow-x-auto">
          <div className={cn("grid", visao === "semana" ? "min-w-[760px] grid-cols-[48px_repeat(7,minmax(0,1fr))]" : "grid-cols-[48px_minmax(0,1fr)]")}>
            <div className="border-b border-strong" />
            {(visao === "semana" ? Array.from({ length: 7 }, (_, i) => somarDias(semana, i)) : [data]).map((d) => (
              <div key={d} className={cn("border-b border-strong px-2 py-1.5 text-[13px] first-letter:uppercase", d === dia ? "font-semibold text-title" : "text-muted-foreground")}>{diaCurto(d)}</div>
            ))}
            <div className="relative" style={{ height: (HORA_FIM - HORA_INICIO) * ALTURA }}>
              {Array.from({ length: HORA_FIM - HORA_INICIO }, (_, i) => <span key={i} className="absolute left-0 text-xs text-muted-foreground" style={{ top: i * ALTURA }}>{HORA_INICIO + i}h</span>)}
            </div>
            {(visao === "semana" ? Array.from({ length: 7 }, (_, i) => somarDias(semana, i)) : [data]).map((d) => (
              <div key={d} {...aoSoltar(d, aoMover)} className="relative border-l" style={{ height: (HORA_FIM - HORA_INICIO) * ALTURA }}>
                {Array.from({ length: HORA_FIM - HORA_INICIO }, (_, i) => <span key={i} aria-hidden className="absolute inset-x-0 border-t" style={{ top: i * ALTURA }} />)}
                {doDia(d).map((e) => {
                  const ini = Math.max(paraHoras(e.hora), HORA_INICIO);
                  const fim = e.fim ? paraHoras(e.fim) : ini + 1;
                  return <Cartao key={e.id} e={e} aoAbrir={aoAbrir} aoMover={aoMover} className="absolute inset-x-0.5" style={{ top: (ini - HORA_INICIO) * ALTURA, height: Math.max(26, (fim - ini) * ALTURA - 2) }} />;
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
