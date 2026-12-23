-- Código (V-0001, P-0001, D-0001, E-0001) nunca se repete: renumera as repetições existentes (a mais nova recebe o próximo número)
-- e cria um índice único, que faz o banco recusar um código já usado. O sistema então tenta o número seguinte.
begin;
do $$
declare t text; r record; prefixo text; prox int;
begin
  foreach t in array array['vendas', 'propostas', 'despesas', 'empreitadas'] loop
    execute format('lock table public.%I in share row exclusive mode', t);
    for r in execute format('select id, codigo from (select id, dados->>''codigo'' codigo, row_number() over (partition by dados->>''codigo'' order by criado_em, id) n from public.%I where dados->>''codigo'' <> '''') x where n > 1', t) loop
      prefixo := split_part(r.codigo, '-', 1);
      execute format('select coalesce(max(substring(dados->>''codigo'' from ''-(\d+)$'')::int), 0) + 1 from public.%I', t) into prox;
      execute format('update public.%I set dados = jsonb_set(dados, ''{codigo}'', to_jsonb($1)) where id = $2', t) using prefixo || '-' || lpad(prox::text, 4, '0'), r.id;
    end loop;
    execute format('create unique index if not exists %I on public.%I ((dados->>''codigo''))', t || '_codigo_unico', t);
  end loop;
end $$;
commit;
