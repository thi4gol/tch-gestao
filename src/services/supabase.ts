// Cliente do Supabase. Endereço e chave publicável são públicos por natureza (vão para o navegador);
// quem protege os dados são as regras de acesso do banco. Variáveis de ambiente sobrescrevem os padrões,
// e defini-las vazias (NEXT_PUBLIC_SUPABASE_URL=) liga o modo demonstração, com dados no navegador.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://inkaoaruplybbnaggcwv.supabase.co";
const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_mg1KG1-TSBpWgyfsAxi-fQ_u0W6TCS6";

export const supabase = url && chave && typeof window !== "undefined" ? createClient(url, chave) : null;
export const modoNuvem = !!url && !!chave;
export const BUCKET_ANEXOS = "anexos";
