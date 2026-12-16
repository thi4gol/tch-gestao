import type { Centavos, Data, DataHora } from "@/types/domain";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** O ponto de entrada de dinheiro: tudo depois daqui é centavo inteiro. */
export function formatarBRL(centavos: Centavos): string {
  return brl.format(centavos / 100).replace(/ /g, " ");
}

/** "1.234,56", "1234.5" ou "R$ 10" viram centavos, sem passar por ponto flutuante. */
export function lerBRL(texto: string): Centavos | null {
  const limpo = texto.replace(/[^\d,.-]/g, "");
  if (!limpo || limpo === "-") return null;
  const negativo = limpo.startsWith("-");
  const corpo = limpo.replace(/-/g, "");
  const ultimo = Math.max(corpo.lastIndexOf(","), corpo.lastIndexOf("."));
  const temDecimal = ultimo >= 0 && corpo.length - ultimo - 1 <= 2;
  const inteiro = (temDecimal ? corpo.slice(0, ultimo) : corpo).replace(/[,.]/g, "") || "0";
  const decimal = temDecimal ? corpo.slice(ultimo + 1).padEnd(2, "0") : "00";
  const total = Number(inteiro) * 100 + Number(decimal);
  if (!Number.isSafeInteger(total)) return null;
  return negativo ? -total : total;
}

export function centavosParaTexto(centavos: Centavos): string {
  return (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const ZONA = "America/Sao_Paulo";

function partesAgora(): Record<string, string> {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  return Object.fromEntries(partes.map((p) => [p.type, p.value]));
}

export function hoje(): Data {
  const p = partesAgora();
  return `${p.year}-${p.month}-${p.day}`;
}

export function agora(): DataHora {
  const p = partesAgora();
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function horaDoDia(): number {
  return Number(partesAgora().hour);
}

// Aritmética de calendário em UTC: as strings já estão no fuso da empresa.
const paraUTC = (d: Data) => new Date(`${d}T00:00:00Z`);
const deUTC = (d: Date): Data => d.toISOString().slice(0, 10);

export const somarDias = (d: Data, n: number): Data => deUTC(new Date(paraUTC(d).getTime() + n * 86400000));
export const diaDaSemana = (d: Data): number => paraUTC(d).getUTCDay();
export const inicioDoMes = (d: Data): Data => `${d.slice(0, 7)}-01`;

export function fimDoMes(d: Data): Data {
  const u = paraUTC(d);
  return deUTC(new Date(Date.UTC(u.getUTCFullYear(), u.getUTCMonth() + 1, 0)));
}

export function somarMeses(d: Data, n: number): Data {
  const u = paraUTC(d);
  return deUTC(new Date(Date.UTC(u.getUTCFullYear(), u.getUTCMonth() + n, 1)));
}

/** Mesmo dia, n meses depois (dia 31 vira o último dia do mês quando ele não existe). Para vencimentos de parcelas. */
export function somarMesesMesmoDia(d: Data, n: number): Data {
  const u = paraUTC(d);
  const ultimo = new Date(Date.UTC(u.getUTCFullYear(), u.getUTCMonth() + n + 1, 0)).getUTCDate();
  return deUTC(new Date(Date.UTC(u.getUTCFullYear(), u.getUTCMonth() + n, Math.min(u.getUTCDate(), ultimo))));
}

export const inicioDaSemana = (d: Data): Data => somarDias(d, -diaDaSemana(d));
export const diasEntre = (de: Data, ate: Data): number => Math.round((paraUTC(ate).getTime() - paraUTC(de).getTime()) / 86400000);
export const inicioDoTrimestre = (d: Data): Data => `${d.slice(0, 5)}${String(Math.floor((Number(d.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;

/** Semanas inteiras que cobrem o mês, de domingo a sábado. */
export function gradeDoMes(d: Data): Data[] {
  const inicio = inicioDaSemana(inicioDoMes(d));
  const fim = somarDias(inicioDaSemana(fimDoMes(d)), 6);
  const dias: Data[] = [];
  for (let c = inicio; c <= fim; c = somarDias(c, 1)) dias.push(c);
  return dias;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...opts });

/** DD/MM/AAAA */
export const formatarData = (d?: Data): string => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
export const formatarDiaMes = (d: Data): string => d.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
export const formatarDataHora = (d: DataHora): string => `${formatarData(d)} ${d.slice(11, 16)}`;
export const nomeMes = (d: Data): string => fmt({ month: "long", year: "numeric" }).format(paraUTC(d));
export const mesCurto = (d: Data): string => fmt({ month: "short" }).format(paraUTC(d)).replace(".", "");
export const diaCurto = (d: Data): string => fmt({ weekday: "short", day: "numeric" }).format(paraUTC(d)).replace(".", "");
export const dataExtenso = (d: Data): string => fmt({ weekday: "long", day: "numeric", month: "long" }).format(paraUTC(d));

const digitos = (v: string) => v.replace(/\D/g, "");

export function mascaraTelefone(v: string): string {
  const d = digitos(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  const meio = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
}

export function mascaraCep(v: string): string {
  const d = digitos(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function mascaraDocumento(v: string): string {
  const d = digitos(v).slice(0, 14);
  if (d.length <= 11) return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  return d.replace(/(\d{2})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1/$2").replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function digitoVerificador(base: string, pesos: number[]): number {
  const soma = pesos.reduce((s, p, i) => s + Number(base[i]) * p, 0);
  const r = soma % 11;
  return r < 2 ? 0 : 11 - r;
}

export function documentoValido(v: string): boolean {
  const d = digitos(v);
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) {
    const p1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
    return digitoVerificador(d, p1) === Number(d[9]) && digitoVerificador(d, [11, ...p1]) === Number(d[10]);
  }
  if (d.length === 14) {
    const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    return digitoVerificador(d, p1) === Number(d[12]) && digitoVerificador(d, [6, ...p1]) === Number(d[13]);
  }
  return false;
}

export function formatarBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/** Prazo de boleto digitado como "7-14-21", "30/60/90" ou "28 35 42": dias contados a partir da data da nota.
 *  Devolve null se estiver vazio ou mal escrito (fora de ordem, zero, mais de 60 parcelas). */
export function lerPrazos(texto?: string | null): number[] | null {
  const dias = (texto ?? "").split(/[^0-9]+/).filter(Boolean).map(Number);
  if (!dias.length || dias.length > 60 || dias.some((x, i) => x < 0 || x > 3650 || (i > 0 && x <= dias[i - 1]))) return null;
  return dias;
}
