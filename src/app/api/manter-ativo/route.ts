// Chamado uma vez por dia pelo agendamento da Vercel (vercel.json): o plano gratuito do Supabase
// pausa o banco após alguns dias sem uso. Só faz uma leitura leve e pública (a mesma que a chave
// publicável já permite), por isso não exige segredo.
const URL_SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://inkaoaruplybbnaggcwv.supabase.co";
const CHAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_mg1KG1-TSBpWgyfsAxi-fQ_u0W6TCS6";

export const dynamic = "force-dynamic";

export async function GET() {
  const r = await fetch(`${URL_SUPABASE}/rest/v1/config?select=id&limit=1`, { headers: { apikey: CHAVE }, cache: "no-store" });
  return Response.json({ supabase: r.status }, { status: r.ok ? 200 : 502 });
}
