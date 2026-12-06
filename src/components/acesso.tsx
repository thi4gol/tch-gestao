"use client";
// No modo nuvem, só entra quem fez login com e-mail confirmado e está cadastrado e ativo em Usuários.
import { podeVer } from "@/lib/permissoes";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/common";
import { sair, useAcesso, useDados, useUsuarioAtual } from "@/services/repository";
import { supabase } from "@/services/supabase";

export function Acesso({ children }: { children: React.ReactNode }) {
  const acesso = useAcesso();
  const { pronto } = useDados();
  const usuario = useUsuarioAtual();
  const router = useRouter();
  const caminho = usePathname();
  const semLogin = acesso.nuvem && acesso.carregado && !acesso.email;
  const [trocarSenha, setTrocarSenha] = useState(false);

  useEffect(() => {
    if (semLogin) router.replace("/entrar");
  }, [semLogin, router]);

  // Quem ainda está com a senha provisória volta para a tela de definir a senha definitiva.
  useEffect(() => {
    if (!acesso.email || !supabase) return;
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user?.user_metadata?.trocar_senha) { setTrocarSenha(true); router.replace("/entrar"); }
    });
  }, [acesso.email, router]);

  const restrito = (
    <div className="p-8">
      <EmptyState titulo="Acesso restrito" descricao="Seu usuário não tem permissão para esta tela. Peça a liberação a quem gerencia os acessos." />
    </div>
  );
  if (!acesso.nuvem) return pronto && !podeVer(usuario, caminho) ? restrito : children;
  if (semLogin || trocarSenha || !pronto) return <div className="p-8"><LoadingState /></div>;
  const encerrar = async () => { await sair(); router.replace("/entrar"); };
  if (acesso.erro) {
    return (
      <div className="p-8">
        <EmptyState titulo="Não foi possível carregar os dados" descricao={acesso.erro}>
          <Button variant="outline" onClick={() => location.reload()}>Tentar de novo</Button>
        </EmptyState>
      </div>
    );
  }
  if (!usuario || usuario.ativo === false) {
    return (
      <div className="p-8">
        <EmptyState titulo="Acesso aguardando liberação" descricao={`O e-mail ${acesso.email} ainda não está cadastrado ou está inativo. Peça a um administrador para cadastrá-lo em Configurações > Usuários.`}>
          <Button variant="outline" onClick={encerrar}>Sair</Button>
        </EmptyState>
      </div>
    );
  }
  if (!podeVer(usuario, caminho)) return restrito;
  return children;
}
