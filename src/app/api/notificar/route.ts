// Envia ao celular os mesmos avisos do sino. GET: agendamento diário da Vercel (protegido por CRON_SECRET).
// POST: "enviar teste" para os aparelhos de quem está logado.
// PUT: aviso na hora de um lançamento (venda, cliente, recebimento...) para a equipe, menos quem lançou.
// Precisa, na Vercel: SUPABASE_SECRET_KEY, VAPID_PRIVATE_KEY e CRON_SECRET.
import * as webpush from "web-push";
import { alertasDoSistema, alertasPara, type BaseAlertas } from "@/lib/alertas";
import { TABELAS_EVENTO, alertaDoEvento, type TabelaEvento, type TipoEvento } from "@/lib/eventos";
import type { Cliente, Usuario, Venda } from "@/types/domain";

const URL_SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://inkaoaruplybbnaggcwv.supabase.co";
const PUBLICA = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SECRETA = process.env.SUPABASE_SECRET_KEY;
const VAPID_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "BO2sssXhc5P8DTiHYEqePsk0fbK3_Zf7_eXWaHKn3UUiuMtqH33VF49UeJi8uyIYQXO65FWNEp3mhGE_9r66moc";
const VAPID_PRIVADA = process.env.VAPID_PRIVATE_KEY;

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Inscricao = { endpoint: string; email: string; inscricao: webpush.PushSubscription };
const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });
const db = (caminho: string, init: RequestInit = {}) =>
  fetch(`${URL_SUPABASE}/rest/v1/${caminho}`, { ...init, cache: "no-store", headers: { apikey: SECRETA!, Authorization: `Bearer ${SECRETA}`, "Content-Type": "application/json", ...init.headers } });
const lerColecao = async <T,>(t: string) => ((await (await db(`${t}?select=dados`)).json()) as { dados: T }[]).map((l) => l.dados);

function configurar() {
  if (!SECRETA || !VAPID_PRIVADA) return false;
  webpush.setVapidDetails("https://tch-gestao-seven.vercel.app", VAPID_PUBLICA, VAPID_PRIVADA);
  return true;
}

async function enviar(alvos: Inscricao[], msg: { titulo: string; corpo: string; href: string; tag: string }) {
  let enviados = 0;
  for (const a of alvos) {
    try { await webpush.sendNotification(a.inscricao, JSON.stringify(msg), { TTL: 60 * 60 * 12 }); enviados++; }
    catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db(`push_inscricoes?endpoint=eq.${encodeURIComponent(a.endpoint)}`, { method: "DELETE" });
    }
  }
  return enviados;
}

const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return erro("Não autorizado.", 401);
  if (!configurar()) return erro("Servidor sem as chaves de notificação.", 500);
  const inscricoes = (await (await db("push_inscricoes?select=endpoint,email,inscricao")).json()) as Inscricao[];
  if (!inscricoes.length) return Response.json({ enviados: 0 });

  const d = hojeSP();
  const [usuarios, pagamentos, vendas, compromissos, tarefas, empreitadas, publicacoes, despesas, demandas, propostas, produtos, estoque] = await Promise.all(
    ["usuarios", "pagamentos", "vendas", "compromissos", "tarefas", "empreitadas", "publicacoes", "despesas", "demandas", "propostas", "produtos", "estoque"].map((t) => lerColecao<unknown>(t)),
  );
  const todos = alertasDoSistema({ pagamentos, vendas, compromissos, tarefas, empreitadas, publicacoes, despesas, demandas, propostas, produtos, estoque } as BaseAlertas, d);
  const jaEnviados = new Set(((await (await db(`push_enviados?select=email,chave&dia=eq.${d}`)).json()) as { email: string; chave: string }[]).map((x) => `${x.email}|${x.chave}`));

  let enviados = 0;
  const registrar: { email: string; chave: string; dia: string }[] = [];
  for (const u of usuarios as Usuario[]) {
    const email = u.email?.toLowerCase();
    const aparelhos = inscricoes.filter((i) => i.email === email);
    if (!email || u.ativo === false || !aparelhos.length) continue;
    const novos = alertasPara(todos, u).filter((a) => !jaEnviados.has(`${email}|${a.chave}`));
    if (!novos.length) continue;
    // Até 3 avisos individuais (os mais importantes) e, se houver mais, um resumo.
    for (const a of novos.slice(0, 3)) enviados += await enviar(aparelhos, { titulo: a.texto, corpo: a.detalhe, href: a.href, tag: a.chave });
    if (novos.length > 3) {
      const criticos = novos.filter((a) => a.critico).length;
      enviados += await enviar(aparelhos, { titulo: `Mais ${novos.length - 3} avisos no TCH Gestão`, corpo: criticos ? `${criticos} crítico(s) no total. Toque para ver.` : "Toque para ver.", href: "/", tag: `resumo-${d}` });
    }
    registrar.push(...novos.map((a) => ({ email, chave: a.chave, dia: d })));
  }
  if (registrar.length) await db("push_enviados", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify(registrar) });
  await db(`push_enviados?dia=lt.${d}`, { method: "DELETE" });
  return Response.json({ enviados, avisos: registrar.length });
}

/** E-mail de quem chamou, validado no Supabase Auth; null = sessão inválida. */
async function emailDe(req: Request): Promise<string | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const quem = token && (await fetch(`${URL_SUPABASE}/auth/v1/user`, { headers: { apikey: PUBLICA, Authorization: `Bearer ${token}` }, cache: "no-store" }));
  if (!quem || !quem.ok) return null;
  return String((await quem.json()).email ?? "").toLowerCase() || null;
}

const lerUm = async <T,>(t: string, id?: string) =>
  id ? ((await (await db(`${t}?select=dados&id=eq.${encodeURIComponent(id)}`)).json()) as { dados: T }[])[0]?.dados : undefined;

export async function PUT(req: Request) {
  if (!configurar()) return erro("Servidor sem as chaves de notificação configuradas.", 500);
  const autorEmail = await emailDe(req);
  if (!autorEmail) return erro("Faça login novamente.", 401);
  const { tabela, id, evento } = (await req.json().catch(() => ({}))) as { tabela?: string; id?: string; evento?: string };
  if (!TABELAS_EVENTO.includes(tabela as TabelaEvento) || !id || (evento !== "criado" && evento !== "recebido")) return erro("Evento inválido.", 400);

  // O texto sai do registro gravado no banco, nunca do que o navegador mandou.
  const item = await lerUm<{ id: string; clienteId?: string; vendaId?: string }>(tabela!, id);
  if (!item) return erro("Registro não encontrado.", 404);
  const venda = await lerUm<Venda>("vendas", item.vendaId);
  const cliente = await lerUm<Cliente>("clientes", item.clienteId ?? venda?.clienteId);
  const usuarios = await lerColecao<Usuario>("usuarios");
  const autor = usuarios.find((u) => u.email?.toLowerCase() === autorEmail)?.nome ?? "";
  const alerta = alertaDoEvento(tabela as TabelaEvento, evento as TipoEvento, item, autor, { cliente, venda });
  if (!alerta) return Response.json({ enviados: 0 });

  const inscricoes = (await (await db("push_inscricoes?select=endpoint,email,inscricao")).json()) as Inscricao[];
  let enviados = 0;
  for (const u of usuarios) {
    const email = u.email?.toLowerCase();
    if (!email || email === autorEmail || u.ativo === false || !alertasPara([alerta], u).length) continue;
    const aparelhos = inscricoes.filter((i) => i.email === email);
    if (aparelhos.length) enviados += await enviar(aparelhos, { titulo: alerta.texto, corpo: alerta.detalhe, href: alerta.href, tag: alerta.chave });
  }
  return Response.json({ enviados });
}

export async function POST(req: Request) {
  if (!configurar()) return erro("Servidor sem as chaves de notificação configuradas.", 500);
  const email = await emailDe(req);
  if (!email) return erro("Faça login novamente.", 401);
  const aparelhos = (await (await db(`push_inscricoes?select=endpoint,email,inscricao&email=eq.${encodeURIComponent(email)}`)).json()) as Inscricao[];
  if (!aparelhos.length) return erro("Nenhum aparelho ativado para o seu usuário.", 404);
  const enviados = await enviar(aparelhos, { titulo: "TCH Gestão", corpo: "Notificações funcionando neste aparelho.", href: "/", tag: "teste" });
  return Response.json({ enviados });
}
