import { q } from '../config/database.js'; import { AppError } from './http.js'
// Regra única de patente (Apostila e Avaliações): vê o que é da própria patente ou abaixo. "Gerenciar" vê tudo.
export const rankParams = (user, module) => [user.permissions.includes(`${module}.manage`), user.rank_order ?? null]
// Antes de gravar: a patente precisa existir e, sem "gerenciar", não pode estar acima da de quem grava.
export async function checkRank(user, module, rankId) {
  const [r] = await q('select sort_order from ranks where id=$1', [rankId]); if (!r) throw new AppError(400, 'Patente inválida.')
  const [all, mine] = rankParams(user, module)
  if (!all && !(mine !== null && r.sort_order <= mine)) throw new AppError(403, 'Você não pode escolher uma patente acima da sua.')
}
