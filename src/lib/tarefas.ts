// Repetição de tarefas: em que dia cai a próxima vez e como descrever a regra.
import { diaDaSemana, somarDias } from "@/lib/format";
import type { Data, Tarefa } from "@/types/domain";

export const REPETICOES = {
  unica: "Não repete",
  diaria: "Todos os dias",
  alternada: "Dia sim, dia não",
  semanal: "Somente em dias específicos da semana",
} as const;
export const DIAS_SEMANA = { "0": "Dom", "1": "Seg", "2": "Ter", "3": "Qua", "4": "Qui", "5": "Sex", "6": "Sáb" } as const;

/** Próxima data da tarefa depois de `apos` (normalmente a data em que ela foi concluída). Sem próxima: undefined. */
export function proximaData(t: Pick<Tarefa, "repeticao" | "diasSemana" | "repetirAte" | "data">, apos: Data): Data | undefined {
  const base = t.data && t.data > apos ? t.data : apos;
  let prox: Data | undefined;
  if (t.repeticao === "diaria") prox = somarDias(base, 1);
  else if (t.repeticao === "alternada") prox = somarDias(base, 2);
  else if (t.repeticao === "semanal" && t.diasSemana?.length) {
    for (let n = 1; n <= 7 && !prox; n++) if (t.diasSemana.includes(String(diaDaSemana(somarDias(base, n))))) prox = somarDias(base, n);
  }
  return prox && (!t.repetirAte || prox <= t.repetirAte) ? prox : undefined;
}

export function descreverRepeticao(t: Pick<Tarefa, "repeticao" | "diasSemana">): string {
  if (!t.repeticao || t.repeticao === "unica") return "";
  if (t.repeticao === "semanal") return (t.diasSemana ?? []).map((d) => DIAS_SEMANA[d as keyof typeof DIAS_SEMANA]).join(", ");
  return REPETICOES[t.repeticao];
}

/** Lista de responsáveis da tarefa (aceita tarefas antigas, com um só nome). */
export const responsaveisDe = (t: Pick<Tarefa, "responsavel" | "responsaveis">): string[] =>
  t.responsaveis?.length ? t.responsaveis : t.responsavel ? t.responsavel.split(",").map((s) => s.trim()).filter(Boolean) : [];
