-- Só e-mails cadastrados e ativos em Usuários acessam os dados (não basta ter conta no Auth).
create or replace function public.eh_membro() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios u
    where lower(u.dados->>'email') = lower(coalesce(auth.jwt()->>'email', ''))
      and coalesce((u.dados->>'ativo')::boolean, true));
$$;

do $$
declare t text;
begin
  foreach t in array array['clientes','vendas','pagamentos','despesas','documentos','anexos','empreitadas',
    'compromissos','publicacoes','tarefas','demandas','propostas','atividades','usuarios','produtos','config']
  loop
    execute format('drop policy if exists "%s: autenticados" on public.%I', t, t);
    execute format('drop policy if exists "%s: membros" on public.%I', t, t);
    execute format('create policy "%s: membros" on public.%I for all to authenticated using (public.eh_membro()) with check (public.eh_membro())', t, t);
  end loop;
  drop policy if exists "anexos: autenticados" on storage.objects;
  drop policy if exists "anexos: membros" on storage.objects;
  create policy "anexos: membros" on storage.objects for all to authenticated
    using (bucket_id = 'anexos' and public.eh_membro()) with check (bucket_id = 'anexos' and public.eh_membro());
end $$;
