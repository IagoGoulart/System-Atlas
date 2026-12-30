import { getHabboUser } from './habbo.js'
// Perfil de militar para quem ainda não está no System: fica 'pendente', sem senha, identificado pelo Habbo ID.
// Quando a pessoa fizer o cadastro, ele se liga a este mesmo perfil (auth.controller.js).

// Consulta o Habbo em lotes (fora de transação). Devolve Map nick em minúsculas -> usuário do Habbo (ou null).
export async function lookupHabbo(nicks, size = 10) {
  const found = new Map()
  for (let i = 0; i < nicks.length; i += size) await Promise.all(nicks.slice(i, i + size).map(async n => found.set(n.toLowerCase(), await getHabboUser(n))))
  return found
}

export const isBlacklisted = async (c, nick, habboId) => (await c.query('select 1 from blacklist where active and (nick=$1 or habbo_unique_id=$2)', [nick, habboId])).rowCount > 0

// Devolve o perfil existente (pelo Habbo ID ou pelo nick) ou cria um novo. Aulas já registradas só pelo nick passam a ficar ligadas a ele.
export async function ensureProfile(c, habbo, typedNick = habbo.name) {
  const find = async () => (await c.query('select id,nick::text nick from users where habbo_unique_id=$1 or nick=$2 order by (habbo_unique_id=$1) desc limit 1', [habbo.uniqueId, habbo.name])).rows[0]
  const existing = await find(); if (existing) return { ...existing, created: false }
  const { rows: [row] } = await c.query("insert into users(nick,habbo_unique_id,password_hash,status) values($1,$2,null,'pendente') on conflict do nothing returning id,nick::text nick", [habbo.name, habbo.uniqueId])
  if (!row) return { ...(await find()), created: false } // outra requisição criou ao mesmo tempo
  await c.query('update lesson_attendees set user_id=$1 where user_id is null and (nick=$2 or nick=$3)', [row.id, row.nick, typedNick])
  return { ...row, created: true }
}
