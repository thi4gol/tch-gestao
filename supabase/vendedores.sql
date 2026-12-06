-- Tabela de vendedores (mesmo formato das outras coleções) com a regra de acesso de membros.
create table if not exists public.vendedores (id text primary key, dados jsonb not null, criado_em timestamptz not null default now());
alter table public.vendedores enable row level security;
drop policy if exists "vendedores: membros" on public.vendedores;
create policy "vendedores: membros" on public.vendedores for all to authenticated using (public.eh_membro()) with check (public.eh_membro());
do $$ begin alter publication supabase_realtime add table public.vendedores; exception when duplicate_object then null; end $$;
