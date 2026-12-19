// Fonte única de "quem é militar" para Dashboard (stats) e listagem (Militares).
// Perfil pendente de contratação = usuário 'pendente' com contrato ativo (não anulado).
export const hiredPending = a => `(${a}.status='pendente' and exists(select 1 from operations ho where ho.target_user_id=${a}.id and ho.kind='contratos' and ho.annulled_at is null))`
// Aparece na página Militares: ativos, suspensos e contratados que ainda não concluíram o cadastro.
export const listed = a => `(${a}.status in ('ativo','suspenso') or ${hiredPending(a)})`
