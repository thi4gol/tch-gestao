// Cobrança: em que pé está cada parcela e a mensagem pronta para avisar o cliente no WhatsApp.
import { emAberto } from "@/lib/calc";
import { diasEntre, formatarBRL, formatarData } from "@/lib/format";
import type { Cliente, Config, Data, Pagamento, Venda } from "@/types/domain";

export type Etapa = "pago" | "atrasado" | "hoje" | "breve" | "aberto" | "estornado";
export const ETAPAS: Record<Etapa, string> = { atrasado: "Atrasado", hoje: "Vence hoje", breve: "Vence em breve", aberto: "A vencer", pago: "Pago", estornado: "Estornado" };

export const PIX_TCH = "CNPJ 70.078.584/0001-01 (TCH EXPERIENCIA MOVEIS E MADEIRAS LTDA)";

export const MENSAGENS_PADRAO = {
  mensagemLembrete: "Olá, {cliente}! Tudo bem? Aqui é da TCH Experiência. Passando para lembrar que a parcela de {valor} referente à {venda} vence em {dias} ({vencimento}), via {forma}. Chave Pix: {pix}. Qualquer dúvida, estamos à disposição!",
  mensagemHoje: "Olá, {cliente}! Aqui é da TCH Experiência. A parcela de {valor} referente à {venda} vence hoje ({vencimento}), via {forma}. Chave Pix: {pix}. Se já pagou, pode desconsiderar e, se puder, nos envie o comprovante. Obrigado!",
  mensagemAtraso: "Olá, {cliente}! Aqui é da TCH Experiência. Identificamos que a parcela de {valor} referente à {venda}, com vencimento em {vencimento}, está em aberto há {dias}. Chave Pix: {pix}. Se já realizou o pagamento, por favor nos envie o comprovante; se precisar, podemos combinar uma nova data. Obrigado!",
};

/** Etapa da parcela no dia `d`. `diasLembrete` = antecedência do aviso de "vence em breve". */
export function etapa(p: Pagamento, d: Data, diasLembrete = 3): Etapa {
  if (p.estornado) return "estornado";
  if (emAberto(p) === 0) return "pago";
  const falta = diasEntre(d, p.vencimento);
  if (falta < 0) return "atrasado";
  if (falta === 0) return "hoje";
  return falta <= diasLembrete ? "breve" : "aberto";
}

const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

/** Texto da mensagem já com os dados da parcela. Retorna null para parcela paga ou estornada. */
export function mensagemCobranca(p: Pagamento, venda: Venda | undefined, cliente: Cliente | undefined, cfg: Partial<Config>, d: Data): string | null {
  const e = etapa(p, d, cfg.diasLembrete);
  if (e === "pago" || e === "estornado") return null;
  const modelo = e === "atrasado" ? cfg.mensagemAtraso || MENSAGENS_PADRAO.mensagemAtraso
    : e === "hoje" ? cfg.mensagemHoje || MENSAGENS_PADRAO.mensagemHoje
    : cfg.mensagemLembrete || MENSAGENS_PADRAO.mensagemLembrete;
  const primeiroNome = (cliente?.nome ?? "").trim().split(/\s+/)[0] || "tudo bem";
  const valores: Record<string, string> = {
    cliente: primeiroNome, nome: cliente?.nome ?? "", valor: formatarBRL(emAberto(p)), vencimento: formatarData(p.vencimento),
    venda: venda ? `compra ${venda.codigo}` : "sua compra", forma: p.forma, pix: PIX_TCH, dias: dias(Math.abs(diasEntre(d, p.vencimento))),
  };
  return modelo.replace(/\{(\w+)\}/g, (m, k: string) => valores[k] ?? m);
}

/** Link do WhatsApp com a mensagem pronta. Sem telefone, abre o WhatsApp para escolher o contato. */
export function linkWhatsapp(cliente: Cliente | undefined, texto: string): string {
  let n = (cliente?.whatsapp || cliente?.telefone || "").replace(/\D/g, "");
  if (n && n.length <= 11) n = `55${n}`;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}
