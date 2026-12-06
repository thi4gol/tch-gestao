-- Tabela de fornecedores (mesmo formato das outras coleções) com a regra de acesso de membros.
create table if not exists public.fornecedores (id text primary key, dados jsonb not null, criado_em timestamptz not null default now());
alter table public.fornecedores enable row level security;
drop policy if exists "fornecedores: membros" on public.fornecedores;
create policy "fornecedores: membros" on public.fornecedores for all to authenticated using (public.eh_membro()) with check (public.eh_membro());
do $$ begin alter publication supabase_realtime add table public.fornecedores; exception when duplicate_object then null; end $$;
