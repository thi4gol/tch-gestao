"use client";
// Entrar, criar acesso e recuperar senha pelo Supabase Auth.
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { classeCampo } from "@/components/common";
import { supabase } from "@/services/supabase";

type Modo = "entrar" | "criar" | "recuperar" | "nova";

const TITULOS: Record<Modo, string> = { entrar: "Entrar", criar: "Criar acesso", recuperar: "Recuperar senha", nova: "Definir nova senha" };

function traduzir(m: string): string {
  if (/invalid login credentials/i.test(m)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(m)) return "Confirme o e-mail pelo link que enviamos antes de entrar.";
  if (/already registered/i.test(m)) return "Este e-mail já tem acesso. Use Entrar ou Recuperar senha.";
  if (/password should be/i.test(m)) return "A senha precisa ter pelo menos 8 caracteres.";
  if (/rate limit/i.test(m)) return "Muitas tentativas. Aguarde alguns minutos.";
  return m;
}

export default function Entrar() {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!supabase) { router.replace("/dashboard"); return; }
    // Link de recuperação abre esta página com sessão temporária para trocar a senha.
    const { data } = supabase.auth.onAuthStateChange((evento) => { if (evento === "PASSWORD_RECOVERY") setModo("nova"); });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (!s.session || location.hash.includes("type=recovery")) return;
      // Senha provisória: obriga a definir a definitiva antes de usar o sistema.
      if (s.session.user.user_metadata?.trocar_senha) setModo("nova");
      else router.replace("/dashboard");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || enviando) return;
    setEnviando(true);
    setAviso("");
    const volta = `${location.origin}/entrar`;
    try {
      if (modo === "entrar") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        if (data.user?.user_metadata?.trocar_senha) { setSenha(""); setModo("nova"); setAviso("Primeiro acesso: defina sua senha definitiva."); }
        else router.replace("/dashboard");
      } else if (modo === "criar") {
        if (senha.length < 8) throw new Error("Password should be at least 8");
        const { data, error } = await supabase.auth.signUp({ email, password: senha, options: { emailRedirectTo: volta } });
        if (error) throw error;
        if (data.session) router.replace("/dashboard");
        else setAviso("Enviamos um link de confirmação para o seu e-mail. Confirme e depois entre aqui.");
      } else if (modo === "recuperar") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: volta });
        if (error) throw error;
        setAviso("Se o e-mail tiver acesso, você vai receber um link para definir uma nova senha.");
      } else {
        if (senha.length < 8) throw new Error("Password should be at least 8");
        const { error } = await supabase.auth.updateUser({ password: senha, data: { trocar_senha: false } });
        if (error) throw error;
        toast.success("Senha atualizada.");
        router.replace("/dashboard");
      }
    } catch (erro) {
      toast.error(traduzir(erro instanceof Error ? erro.message : String(erro)));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted px-4 py-10">
      <form onSubmit={enviar} className="flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-6">
        <Image src="/tch-logo-claro.png" alt="TCH Experiência" width={72} height={64} className="dark:hidden" priority />
        <Image src="/tch-logo.png" alt="TCH Experiência" width={72} height={64} className="hidden dark:block" priority />
        <h1 className="text-xl font-semibold text-title">{TITULOS[modo]}</h1>
        {modo !== "nova" && (
          <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">E-mail
            <input type="email" required autoComplete="email" className={classeCampo} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {modo !== "recuperar" && (
          <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">{modo === "entrar" ? "Senha" : "Nova senha (mínimo 8 caracteres)"}
            <input type="password" required minLength={modo === "entrar" ? 1 : 8} autoComplete={modo === "entrar" ? "current-password" : "new-password"} className={classeCampo} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
        )}
        {aviso && <p role="status" className="text-sm text-muted-foreground">{aviso}</p>}
        <Button type="submit" disabled={enviando}>{enviando ? "Aguarde…" : TITULOS[modo]}</Button>
        {modo !== "nova" && (
          <div className="flex flex-wrap justify-between gap-2 text-[13px]">
            {modo !== "entrar" && <button type="button" className="text-link hover:underline" onClick={() => { setModo("entrar"); setAviso(""); }}>Já tenho acesso</button>}
            {modo !== "recuperar" && <button type="button" className="text-link hover:underline" onClick={() => { setModo("recuperar"); setAviso(""); }}>Esqueci a senha</button>}
          </div>
        )}
        {modo === "criar" && <p className="text-xs text-muted-foreground">Use o e-mail cadastrado pelo administrador em Configurações &gt; Usuários.</p>}
      </form>
    </main>
  );
}
