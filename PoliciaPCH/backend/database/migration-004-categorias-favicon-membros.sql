-- SYSTEM ATLAS | MIGRAÇÃO 004. Rode UMA vez no banco que você JÁ tem (depois da migration-002 e 003). Pode rodar de novo sem estragar nada.
-- O que faz: (1) categorias de patente criáveis, (2) permissão "Dashboard: membros".
-- O contrato ligado à pessoa e o favicon NÃO precisam de tabela nova (usam colunas e configurações que já existem).

-- 1) Categorias de patente. As três antigas viram categorias comuns; qualquer outra que já exista nas patentes também é incluída.
create table if not exists rank_categories (
  id int generated always as identity primary key, name text not null unique,
  sort_order int not null default 100, created_at timestamptz not null default now());
insert into rank_categories(name,sort_order) values ('Praças',1),('Oficiais',2),('Alto Comando',3) on conflict (name) do nothing;
insert into rank_categories(name,sort_order) select distinct category,100 from ranks on conflict (name) do nothing;
-- Tira a regra antiga que só aceitava as 3 categorias fixas
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid='ranks'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%category%' loop
    execute format('alter table ranks drop constraint %I', c.conname);
  end loop;
end $$;
-- A patente passa a apontar para a categoria pelo nome. Renomear a categoria atualiza as patentes sozinho.
do $$ begin
  if not exists (select 1 from pg_constraint where conname='ranks_category_fk') then
    alter table ranks add constraint ranks_category_fk foreign key (category) references rank_categories(name) on update cascade;
  end if;
end $$;

-- 2) Permissão da lista de membros (mostra IP e outros dados privados). Por padrão só a Administração Máxima tem.
-- Para liberar a outro cargo: Dashboard > Cargos e Permissões > marque "Dashboard: membros".
insert into permissions(key,label) values ('admin.members','Dashboard: membros') on conflict (key) do nothing;
