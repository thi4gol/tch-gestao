-- Tabela de demandas do Painel do Gestor, no mesmo formato das demais (id + dados em JSON).
-- Rode no SQL Editor do Supabase. Ajuste as políticas para espelhar as da tabela "tarefas".
create table if not exists public.demandas (
  id uuid primary key,
  dados jsonb not null,
  criado_em timestamptz not null default now()
);
alter table public.demandas enable row level security;
create policy "demandas: usuários autenticados leem" on public.demandas for select to authenticated using (true);
create policy "demandas: usuários autenticados gravam" on public.demandas for all to authenticated using (true) with check (true);
alter publication supabase_realtime add table public.demandas;
