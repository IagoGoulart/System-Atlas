import bcrypt from 'bcryptjs'; import jwt from 'jsonwebtoken'; import crypto from 'node:crypto'; import { z } from 'zod'
import { q, tx } from '../config/database.js'; import { env } from '../config/env.js'; import { AppError, wrap } from '../utils/http.js'; import { getHabboUser, NICK_RE } from '../utils/habbo.js'
import { audit } from '../utils/log.js'; import { checkVpn } from '../utils/vpn.js'; import { COOKIE, cookieOptions, loadUser } from '../middlewares/auth.js'
const clientIp = req => req.clientIp || null
const nick = z.string().trim().regex(NICK_RE, 'Nickname inválido.')
const password = z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.').max(72, 'Senha muito longa.').regex(/[A-Za-z]/, 'A senha precisa ter letras.').regex(/\d/, 'A senha precisa ter números.')
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const newCode = () => 'ATLAS-' + Array.from(crypto.randomBytes(8), b => ALPHA[b % ALPHA.length]).join('')
const DUMMY = bcrypt.hashSync('senha-falsa-para-igualar-o-tempo', 12)
const BLOCKED = { pendente: ['PENDENTE', 'Seu cadastro ainda está em análise.'], recusado: ['RECUSADO', 'Seu cadastro não foi aprovado.'], suspenso: ['SUSPENSO', 'Sua conta está suspensa.'], desligado: ['DESLIGADO', 'Você não faz mais parte da corporação.'], bloqueado: ['BLOQUEADO', 'Seu acesso está bloqueado.'] }
const NO_CODE = 'Não encontramos o código na sua missão. Confira e tente de novo.'
export async function sessionUser(u) {
  const [r] = await q('select u.nick,u.real_name name,rk.name rank from users u left join ranks rk on rk.id=u.rank_id where u.id=$1', [u.id])
  const [d] = await q('select d.name division,dr.name role from user_divisions ud join divisions d on d.id=ud.division_id join division_roles dr on dr.id=ud.division_role_id where ud.user_id=$1 order by dr.sort_order limit 1', [u.id])
  const ids = await q('select division_id from user_divisions where user_id=$1', [u.id])
  return { id: u.id, divisionIds: ids.map(x => x.division_id), nick: r.nick, name: r.name, rank: r.rank, division: d?.division ?? null, divisionRole: d?.role ?? null, permissions: u.permissions, isSuper: u.isSuper }
}
export const register = wrap(async (req, res) => {
  const b = z.object({ nick, password }).parse(req.body)
  const habbo = await getHabboUser(b.nick); if (!habbo) throw new AppError(404, 'Não encontramos esse nickname no Habbo.')
  const [bl] = await q('select 1 from blacklist where active and (nick=$1 or habbo_unique_id=$2)', [b.nick, habbo.uniqueId]); if (bl) throw new AppError(403, 'Não foi possível concluir o cadastro.')
  const hash = await bcrypt.hash(b.password, 12); const code = newCode()
  await tx(async c => {
    const { rows: found } = await c.query(`select id,habbo_unique_id,(status='pendente' and habbo_verified_at is null and updated_at<now()-interval '30 minutes') or (status='recusado' and status_changed_at<now()-interval '7 days') can_retry,
      status='sem_conta' and not (status_reason='Cadastro recusado' and status_changed_at>now()-interval '7 days') can_claim from users where nick=$1 or habbo_unique_id=$2 for update`, [habbo.name, habbo.uniqueId])
    const ex = found[0]; let id
    // O vínculo é pelo ID do Habbo (o nick pode mudar). Nick de uma pessoa e ID de outra = conflito: nunca mexe no cadastro alheio.
    if (found.length > 1 || (ex && ex.habbo_unique_id !== habbo.uniqueId)) throw new AppError(409, 'Já existe um cadastro para este nickname.')
    if (!ex) id = (await c.query("insert into users(nick,habbo_unique_id,password_hash,status) values($1,$2,$3,'pendente') returning id", [habbo.name, habbo.uniqueId, hash])).rows[0].id
    else if (ex.can_claim) { id = ex.id // perfil criado por uma operação (sem conta): continua 'sem_conta' até a missão ser confirmada; o histórico fica no mesmo perfil
      await c.query("update users set password_hash=$1,nick=$3,habbo_verified_at=null,updated_at=now() where id=$2", [hash, id, habbo.name]) }
    else if (ex.can_retry) { id = ex.id; await c.query("update users set password_hash=$1,status='pendente',habbo_verified_at=null,updated_at=now() where id=$2", [hash, id]) }
    else throw new AppError(409, 'Já existe um cadastro para este nickname.')
    await c.query("delete from verification_codes where user_id=$1 and purpose='cadastro'", [id])
    await c.query("insert into verification_codes(user_id,purpose,code,expires_at) values($1,'cadastro',$2,now()+interval '15 minutes')", [id, code])
  })
  res.status(201).json({ nick: habbo.name, code, expiresInMinutes: 15 })
})
export const verify = wrap(async (req, res) => {
  const b = z.object({ nick, purpose: z.enum(['cadastro', 'recuperacao']) }).parse(req.body)
  const [u] = await q('select id,habbo_unique_id,token_version from users where nick=$1', [b.nick]); if (!u) throw new AppError(400, NO_CODE)
  const [row] = await q('select id,code,attempts from verification_codes where user_id=$1 and purpose=$2 and used_at is null and expires_at>now() order by id desc limit 1', [u.id, b.purpose])
  if (!row) throw new AppError(400, 'O código expirou. Volte e gere um novo.'); if (row.attempts >= 5) throw new AppError(429, 'Muitas tentativas. Volte e gere um novo código.')
  await q('update verification_codes set attempts=attempts+1 where id=$1', [row.id])
  const habbo = await getHabboUser(b.nick); if (!habbo || habbo.uniqueId !== u.habbo_unique_id || !habbo.motto.includes(row.code)) throw new AppError(400, NO_CODE)
  await q('update verification_codes set used_at=now() where id=$1', [row.id])
  if (b.purpose === 'cadastro') { await q("update users set habbo_verified_at=now(),status=case when status='sem_conta' then 'pendente' else status end,updated_at=now() where id=$1", [u.id]); return res.json({ ok: true }) }
  res.json({ ok: true, resetToken: jwt.sign({ sub: u.id, purpose: 'reset', tv: u.token_version }, env.JWT_SECRET, { expiresIn: '10m', algorithm: 'HS256' }) })
})
export const login = wrap(async (req, res) => {
  const b = z.object({ nick, password: z.string().min(1).max(72) }).parse(req.body); const ua = (req.get('user-agent') || '').slice(0, 200)
  const [u] = await q('select id,password_hash,status,locked_until,token_version from users where nick=$1', [b.nick])
  if (u?.locked_until && u.locked_until > new Date()) throw new AppError(429, 'Muitas tentativas. Tente novamente em alguns minutos.')
  const ok = (await bcrypt.compare(b.password, u?.password_hash || DUMMY)) && u?.status !== 'sem_conta' // sempre compara (tempo igual); perfil sem conta responde como senha errada
  if (!u || !ok) {
    if (u) await q("update users set failed_attempts=case when locked_until is not null and locked_until<now() then 1 else failed_attempts+1 end,locked_until=case when (case when locked_until is not null and locked_until<now() then 1 else failed_attempts+1 end)>=5 then now()+interval '15 minutes' else locked_until end where id=$1", [u.id])
    await q('insert into access_logs(user_id,nick,ip,user_agent,success) values($1,$2,$3,$4,false)', [u?.id ?? null, b.nick, clientIp(req), ua]); throw new AppError(401, 'Nickname ou senha incorretos.')
  }
  if (u.status !== 'ativo') { const [code, msg] = BLOCKED[u.status]; throw new AppError(403, msg, code) }
  const ip = clientIp(req)
  await q('update users set failed_attempts=0,locked_until=null,last_login_at=now(),last_login_ip=$2 where id=$1', [u.id, ip])
  const [log] = await q('insert into access_logs(user_id,nick,ip,user_agent,success) values($1,$2,$3,$4,true) returning id', [u.id, b.nick, ip, ua])
  if (ip) checkVpn(ip).then(v => v !== null && q('update access_logs set is_vpn=$1 where id=$2', [v, log.id]))
    .catch(error => console.error(JSON.stringify({ event: 'vpn_check_result_persist_failed', message: error.message })))
  res.cookie(COOKIE, jwt.sign({ sub: u.id, tv: u.token_version }, env.JWT_SECRET, { expiresIn: '8h', algorithm: 'HS256' }), { ...cookieOptions, maxAge: 8 * 3600e3 })
  res.json(await sessionUser(await loadUser(u.id)))
})
export const logout = (req, res) => { res.clearCookie(COOKIE, cookieOptions); res.json({ ok: true }) }
export const me = wrap(async (req, res) => res.json(await sessionUser(req.user)))
export const forgot = wrap(async (req, res) => { // resposta idêntica exista o nick ou não (não revela quem tem conta)
  const b = z.object({ nick }).parse(req.body); const code = newCode()
  const [u] = await q("select id from users where nick=$1 and status in ('ativo','suspenso')", [b.nick])
  if (u) { await q("delete from verification_codes where user_id=$1 and purpose='recuperacao'", [u.id]); await q("insert into verification_codes(user_id,purpose,code,expires_at) values($1,'recuperacao',$2,now()+interval '15 minutes')", [u.id, code]) }
  res.json({ nick: b.nick, code, expiresInMinutes: 15 })
})
export const reset = wrap(async (req, res) => {
  const b = z.object({ resetToken: z.string().min(10), password }).parse(req.body); let p
  try { p = jwt.verify(b.resetToken, env.JWT_SECRET, { algorithms: ['HS256'] }) } catch { throw new AppError(400, 'A recuperação expirou. Comece de novo.') }
  if (p.purpose !== 'reset') throw new AppError(400, 'A recuperação expirou. Comece de novo.')
  const hash = await bcrypt.hash(b.password, 12)
  await tx(async c => { const r = await c.query('update users set password_hash=$1,token_version=token_version+1,failed_attempts=0,locked_until=null,updated_at=now() where id=$2 and token_version=$3', [hash, p.sub, p.tv]) // token de uso único
    if (r.rowCount !== 1) throw new AppError(400, 'A recuperação expirou. Comece de novo.'); await audit(c, { req: { user: { id: p.sub }, clientIp: clientIp(req) }, type: 'Segurança', action: 'Redefiniu a senha', target: String(p.sub) }) })
  res.json({ ok: true })
})