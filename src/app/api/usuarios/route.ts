// Cria (ou redefine) o login de um usuário com senha temporária. Só quem gerencia acessos pode chamar.
// A chave secreta do Supabase fica apenas no servidor (variável SUPABASE_SECRET_KEY na Vercel).
const URL_SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLICA = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRETA = process.env.SUPABASE_SECRET_KEY;

export const dynamic = "force-dynamic";

const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });
const admin = (caminho: string, init: RequestInit = {}) =>
  fetch(`${URL_SUPABASE}${caminho}`, { ...init, cache: "no-store", headers: { apikey: SECRETA!, Authorization: `Bearer ${SECRETA}`, "Content-Type": "application/json", ...init.headers } });

export async function POST(req: Request) {
  if (!SECRETA) return erro("Servidor sem a chave de administração configurada.", 500);
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return erro("Faça login novamente.", 401);

  // Quem está pedindo?
  const quem = await fetch(`${URL_SUPABASE}/auth/v1/user`, { headers: { apikey: PUBLICA, Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!quem.ok) return erro("Sessão expirada. Faça login novamente.", 401);
  const meuEmail = String((await quem.json()).email ?? "").toLowerCase();
  const membros = (await (await admin("/rest/v1/usuarios?select=dados")).json()) as { dados: { email: string; papel: string; ativo?: boolean; permissoes?: { acoes?: string[] } } }[];
  const eu = membros.find((m) => m.dados.email?.toLowerCase() === meuEmail)?.dados;
  if (!eu || eu.ativo === false || !(eu.papel === "admin" || eu.permissoes?.acoes?.includes("acessos.gerenciar")))
    return erro("Seu usuário não pode gerenciar acessos.", 403);

  const { email: bruto, senha } = (await req.json()) as { email?: string; senha?: string };
  const email = String(bruto ?? "").trim().toLowerCase();
  if (!email || !membros.some((m) => m.dados.email?.toLowerCase() === email)) return erro("Cadastre o usuário antes de criar o acesso.", 400);
  if (!senha || senha.length < 8) return erro("A senha temporária precisa ter pelo menos 8 caracteres.", 400);

  const dados = { password: senha, email_confirm: true, user_metadata: { trocar_senha: true } };
  const criado = await admin("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email, ...dados }) });
  if (criado.ok) return Response.json({ ok: true, acao: "criado" });

  // Já existe: redefine a senha temporária.
  const lista = (await (await admin(`/auth/v1/admin/users?per_page=1000`)).json()) as { users: { id: string; email: string }[] };
  const existente = lista.users?.find((u) => u.email?.toLowerCase() === email);
  if (!existente) return erro("Não foi possível criar o acesso.", 502);
  const r = await admin(`/auth/v1/admin/users/${existente.id}`, { method: "PUT", body: JSON.stringify(dados) });
  return r.ok ? Response.json({ ok: true, acao: "redefinido" }) : erro("Não foi possível redefinir a senha.", 502);
}
