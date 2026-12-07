"use client";
// Liga as notificações do sistema neste aparelho (iPhone, Android ou computador).
// No iPhone (iOS 16.4+) só funciona com o app adicionado à Tela de Início e aberto por lá.
import { useEffect, useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/services/supabase";

const CHAVE_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "BO2sssXhc5P8DTiHYEqePsk0fbK3_Zf7_eXWaHKn3UUiuMtqH33VF49UeJi8uyIYQXO65FWNEp3mhGE_9r66moc";

function base64ParaBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export function registrarServiceWorker() {
  if (typeof window !== "undefined" && "serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
}

type Estado = "carregando" | "sem-suporte" | "instalar-iphone" | "desligado" | "ligado" | "bloqueado";

export function AtivarNotificacoes() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const instalado = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setEstado(ios && !instalado ? "instalar-iphone" : "sem-suporte");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.register("/sw.js");
      setEstado((await reg.pushManager.getSubscription()) ? "ligado" : "desligado");
    })();
  }, []);

  async function ligar() {
    if (!supabase || !CHAVE_PUBLICA) return toast.error("Notificações indisponíveis neste ambiente.");
    setOcupado(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setEstado("bloqueado"); return; }
      const reg = await navigator.serviceWorker.ready;
      const inscricao = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(CHAVE_PUBLICA) }));
      const { data } = await supabase.auth.getUser();
      const json = inscricao.toJSON();
      const { error } = await supabase.from("push_inscricoes").upsert({ endpoint: json.endpoint, email: data.user?.email?.toLowerCase(), inscricao: json, aparelho: navigator.userAgent.slice(0, 200) });
      if (error) throw error;
      setEstado("ligado");
      toast.success("Notificações ativadas neste aparelho.");
    } catch (e) {
      toast.error(`Não foi possível ativar: ${(e as Error).message}`);
    } finally { setOcupado(false); }
  }

  async function desligar() {
    setOcupado(true);
    const reg = await navigator.serviceWorker.ready;
    const inscricao = await reg.pushManager.getSubscription();
    if (inscricao) { await supabase?.from("push_inscricoes").delete().eq("endpoint", inscricao.endpoint); await inscricao.unsubscribe(); }
    setEstado("desligado"); setOcupado(false);
  }

  async function testar() {
    setOcupado(true);
    const token = (await supabase?.auth.getSession())?.data.session?.access_token;
    const r = await fetch("/api/notificar", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    setOcupado(false);
    if (r.ok) toast.success(`Teste enviado para ${j.enviados} aparelho(s).`); else toast.error(j.erro ?? "Falha no envio de teste.");
  }

  return (
    <div className="space-y-3 text-sm">
      {estado === "instalar-iphone" && (
        <p className="text-muted-foreground">No iPhone: abra este site no <b>Safari</b>, toque em <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>, abra o app pelo ícone e volte aqui para ativar.</p>
      )}
      {estado === "sem-suporte" && <p className="text-muted-foreground">Este navegador não aceita notificações. No iPhone é preciso iOS 16.4 ou mais recente.</p>}
      {estado === "bloqueado" && <p className="text-muted-foreground">As notificações estão bloqueadas. No iPhone: Ajustes → Notificações → TCH Gestão → Permitir. No PC: clique no cadeado ao lado do endereço do site → Notificações → Permitir.</p>}
      {estado === "desligado" && <Button onClick={ligar} disabled={ocupado}><Bell className="size-4" /> Ativar notificações neste aparelho</Button>}
      {estado === "ligado" && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={testar} disabled={ocupado}><Send className="size-4" /> Enviar notificação de teste</Button>
          <Button variant="ghost" onClick={desligar} disabled={ocupado}><BellOff className="size-4" /> Desativar neste aparelho</Button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Ative em cada aparelho que quiser receber: iPhone, Android e PC (Chrome ou Edge; no PC o aviso aparece no canto da tela mesmo com o site fechado, desde que o navegador esteja aberto ou rodando em segundo plano). Na hora: nova venda, cliente, proposta, pagamento recebido, conta a pagar, compromisso, demanda, tarefa e empreitada lançados por outra pessoa da equipe. Todo dia às 8h: vencimentos e atrasos (pagamentos, contas, tarefas, agenda, demandas, obras, propostas e marketing), sem repetir o mesmo aviso no dia. Só chega o que é das telas que você pode ver.</p>
    </div>
  );
}
