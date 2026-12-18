-- Rode UMA vez (depois da migration-002-completa). Pode repetir sem problema.
-- Quem ministra cada aula passa a ser DIVISÃO (e não patente).
create table if not exists lesson_divisions (lesson_id int not null references lessons(id) on delete cascade, division_id int not null references divisions(id) on delete cascade, primary key (lesson_id, division_id));
-- Aulas que já existiam: liberadas para as divisões que já podiam registrar aulas, para nada deixar de funcionar
insert into lesson_divisions select distinct l.id, p.division_id from lessons l cross join (select distinct division_id from division_role_perms where permission_key='lessons.register') p on conflict do nothing;
alter table lessons drop column if exists min_rank_id;
create index if not exists lesson_attendees_nick_idx on lesson_attendees(nick);
create index if not exists lesson_attendees_user_idx on lesson_attendees(user_id);
