-- Movimentos de estoque (entradas, saídas manuais e ajustes). As vendas dão baixa pelo cálculo, sem gravar aqui.
create table if not exists public.estoque (id text primary key, dados jsonb not null, criado_em timestamptz not null default now());
alter table public.estoque enable row level security;
drop policy if exists "estoque: membros" on public.estoque;
create policy "estoque: membros" on public.estoque for all to authenticated using (public.eh_membro()) with check (public.eh_membro());
do $$ begin alter publication supabase_realtime add table public.estoque; exception when duplicate_object then null; end $$;
