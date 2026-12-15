import { AppError } from '../utils/http.js'
// Perfil de militar. Quem ainda não tem conta ganha um perfil (status "sem_conta") criado na hora, ligado ao ID do Habbo.
// Idempotente: o mesmo ID do Habbo nunca gera dois perfis (índices únicos em habbo_unique_id e nick + ON CONFLICT DO NOTHING + nova leitura).
export const PROFILE_SELECT = 'select u.id,u.nick,u.status,u.rank_id,u.habbo_unique_id "habboId",rk.name rank,rk.sort_order from users u left join ranks rk on rk.id=u.rank_id'
export const ALL_STATUSES = ['ativo', 'suspenso', 'pendente', 'recusado', 'desligado', 'bloqueado', 'sem_conta']
export const WORKING = ['ativo', 'suspenso', 'sem_conta'] // perfis sobre os quais promoção/advertência fazem sentido
// c = cliente da transação. nick = o que foi digitado. habbo = resposta da API do Habbo (ou null). create = pode criar o perfil.
export async function profileFor(c, nick, habbo, { create = false, ok = WORKING } = {}) {
  let { rows: [t] } = await c.query(`${PROFILE_SELECT} where u.nick=$1 for update of u`, [nick])
  if (!t && habbo) ({ rows: [t] } = await c.query(`${PROFILE_SELECT} where u.habbo_unique_id=$1 for update of u`, [habbo.uniqueId])) // mesma pessoa que trocou de nick
  if (!t && create && habbo) {
    await c.query("insert into users(nick,habbo_unique_id,status,auto_created_at) values($1,$2,'sem_conta',now()) on conflict do nothing", [habbo.name, habbo.uniqueId])
    ;({ rows: [t] } = await c.query(`${PROFILE_SELECT} where u.habbo_unique_id=$1 for update of u`, [habbo.uniqueId])) // pega o criado agora OU o criado por outra requisição ao mesmo tempo
    if (!t) throw new AppError(409, 'Já existe um perfil com esse nickname ligado a outra conta do Habbo.')
  }
  if (!t || !ok.includes(t.status)) throw new AppError(404, 'Militar não encontrado.')
  return t
}
// Quem ainda não tem patente nem conta é tratado como civil: qualquer patente superior pode agir sobre ele.
export const isCivilProfile = t => t.status === 'sem_conta' && t.sort_order == null
