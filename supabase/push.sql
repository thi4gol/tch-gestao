-- Aparelhos inscritos para receber notificações (iPhone/Android/computador). Cada pessoa só vê e mexe nas suas.
create table if not exists public.push_inscricoes (
  endpoint text primary key,
  email text not null,
  inscricao jsonb not null,
  aparelho text,
  criado_em timestamptz not null default now()
);
alter table public.push_inscricoes enable row level security;
drop policy if exists "push: proprias" on public.push_inscricoes;
create policy "push: proprias" on public.push_inscricoes for all to authenticated
  using (public.eh_membro() and lower(email) = lower(auth.jwt() ->> 'email'))
  with check (public.eh_membro() and lower(email) = lower(auth.jwt() ->> 'email'));
-- Registro do que já foi avisado, para não repetir a mesma notificação no mesmo dia (só o servidor usa).
create table if not exists public.push_enviados (email text not null, chave text not null, dia date not null, primary key (email, chave, dia));
alter table public.push_enviados enable row level security;
