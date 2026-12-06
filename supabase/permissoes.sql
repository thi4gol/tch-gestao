-- Só quem gerencia acessos (administrador, ou quem recebeu "acessos.gerenciar") altera usuários e permissões.
create or replace function public.gerencia_acessos() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios u
    where lower(u.dados->>'email') = lower(coalesce(auth.jwt()->>'email', ''))
      and coalesce((u.dados->>'ativo')::boolean, true)
      and (u.dados->>'papel' = 'admin' or coalesce(u.dados->'permissoes'->'acoes', '[]'::jsonb) ? 'acessos.gerenciar'));
$$;
drop policy if exists "usuarios: membros" on public.usuarios;
drop policy if exists "usuarios: leitura" on public.usuarios;
drop policy if exists "usuarios: gestao" on public.usuarios;
create policy "usuarios: leitura" on public.usuarios for select to authenticated using (public.eh_membro());
create policy "usuarios: gestao" on public.usuarios for all to authenticated using (public.gerencia_acessos()) with check (public.gerencia_acessos());
