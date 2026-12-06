-- Esquema completo do TCH Gestão. Cada coleção do app é uma tabela id + dados (JSON) + criado_em.
-- Acesso: só usuários autenticados. Idempotente: pode rodar de novo sem quebrar.
do $$
declare t text;
begin
  foreach t in array array['clientes','vendas','pagamentos','despesas','documentos','anexos','empreitadas',
    'compromissos','publicacoes','tarefas','demandas','propostas','atividades','usuarios','produtos','config']
  loop
    execute format('create table if not exists public.%I (id text primary key, dados jsonb not null, criado_em timestamptz not null default now())', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: autenticados" on public.%I', t, t);
    execute format('create policy "%s: autenticados" on public.%I for all to authenticated using (true) with check (true)', t, t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Leitura pública mínima usada pela rotina diária da Vercel (/api/manter-ativo) para o banco não pausar.
drop policy if exists "config: ping publico" on public.config;
create policy "config: ping publico" on public.config for select to anon using (false);

-- Arquivos anexos (comprovantes, documentos): bucket privado, só autenticados.
insert into storage.buckets (id, name, public) values ('anexos', 'anexos', false) on conflict (id) do nothing;
drop policy if exists "anexos: autenticados" on storage.objects;
create policy "anexos: autenticados" on storage.objects for all to authenticated
  using (bucket_id = 'anexos') with check (bucket_id = 'anexos');
