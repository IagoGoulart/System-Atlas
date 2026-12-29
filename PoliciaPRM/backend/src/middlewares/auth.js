import jwt from 'jsonwebtoken'; import { q } from '../config/database.js'; import { env } from '../config/env.js'; import { AppError, wrap } from '../utils/http.js'
export const COOKIE = env.NODE_ENV === 'production' ? '__Host-atlas_token' : 'atlas_token' // o prefixo __Host- impede que outro subdomínio sobrescreva o cookie
// O navegador só fala com o domínio da Vercel (as chamadas /api passam pelo proxy), então o cookie é "same-site": SameSite=Strict.
// Secure é obrigatório em produção (e exigido pelo prefixo __Host-); no seu computador (http://localhost) fica desligado.
export const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'strict', path: '/' }
// Carrega o usuário e as permissões (união de todos os cargos). Quem tem cargo "super" recebe todas.
export async function loadUser(id) {
  const [u] = await q('select u.id,u.nick,u.status,u.token_version,rk.sort_order rank_order from users u left join ranks rk on rk.id=u.rank_id where u.id=$1', [id]); if (!u) return null
  const rows = await q('select ro.is_super,rp.permission_key k from user_roles ur join roles ro on ro.id=ur.role_id left join role_permissions rp on rp.role_id=ro.id where ur.user_id=$1', [id])
  u.isSuper = rows.some(r => r.is_super)
  u.permissions = u.isSuper ? (await q('select key from permissions')).map(r => r.key) : [...new Set(rows.map(r => r.k).filter(Boolean))]
  if (!u.permissions.includes('portal.view')) u.permissions.push('portal.view')
  // Cargo de base ("Todos os militares"). to_jsonb evita erro no login se a migração 012 ainda não rodou.
  const base = await q("select rp.permission_key k from roles ro join role_permissions rp on rp.role_id=ro.id where to_jsonb(ro)->>'is_base'='true'")
  for (const r of base) if (!u.permissions.includes(r.k)) u.permissions.push(r.k)
  // Permissões do cargo que a pessoa tem DENTRO de cada divisão: valem só enquanto ela estiver na divisão.
  const dp = await q("select distinct p.permission_key k from user_divisions ud join division_role_perms p on p.division_id=ud.division_id and p.division_role_id=ud.division_role_id where ud.user_id=$1 and p.permission_key<>'division.members'", [id])
  for (const r of dp) if (!u.permissions.includes(r.k)) u.permissions.push(r.k)
  // Quem pode cadastrar, editar, excluir ou gerenciar também acessa a página.
  for (const m of ['apostila', 'avaliacoes']) if (u.permissions.some(k => k.startsWith(`${m}.`)) && !u.permissions.includes(`${m}.view`)) u.permissions.push(`${m}.view`)
  return u
}
export const authenticate = wrap(async (req, res, next) => {
  const fail = () => new AppError(401, 'Sessão expirada. Entre novamente.')
  const t = req.cookies?.[COOKIE]; if (!t) throw fail()
  let p; try { p = jwt.verify(t, env.JWT_SECRET, { algorithms: ['HS256'] }) } catch { throw fail() }
  if (p.purpose) throw fail()
  const u = await loadUser(p.sub)
  if (!u || u.status !== 'ativo' || u.token_version !== p.tv) throw fail() // suspensão, demissão ou troca de senha derrubam as sessões na hora
  req.user = u; next()
})
export const requirePermission = (...keys) => (req, res, next) => keys.some(k => req.user.permissions.includes(k)) ? next() : next(new AppError(403, 'Você não tem permissão para isso.'))
export const requireSuper = (req, res, next) => req.user.isSuper ? next() : next(new AppError(403, 'Apenas a Administração Máxima pode fazer isso.'))
