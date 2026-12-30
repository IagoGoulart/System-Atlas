// Fonte única de "quem é militar" para Dashboard (stats) e listagem (Militares).
// Perfil pendente de contratação = usuário 'pendente' com contrato ativo (não anulado).
export const hiredPending = a => `(${a}.status='pendente' and exists(select 1 from operations ho where ho.target_user_id=${a}.id and ho.kind='contratos' and ho.annulled_at is null))`
// Perfil sem conta criado por um registro (operação ou aula não anulada) para quem ainda não se cadastrou.
export const recorded = a => `(${a}.status='pendente' and ${a}.password_hash is null and (exists(select 1 from operations ro where ro.target_user_id=${a}.id and ro.annulled_at is null)
  or exists(select 1 from lesson_attendees ra join lesson_records rr on rr.id=ra.record_id where ra.user_id=${a}.id and rr.annulled_at is null)))`
export const pendingProfile = a => `(${hiredPending(a)} or ${recorded(a)})`
// Aparece na página Militares: ativos, suspensos e perfis pendentes (contratados ou criados por um registro).
export const listed = a => `(${a}.status in ('ativo','suspenso') or ${pendingProfile(a)})`
