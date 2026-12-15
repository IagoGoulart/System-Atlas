import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam } from '../utils/http.js'; import { audit } from '../utils/log.js'
import { isKnownProxyIpSql } from '../utils/proxy-ip.js'
// Indicadores para análise. NÃO são provas automáticas.
export const alerts = wrap(async (req, res) => {
  const vpn = await q(`select distinct on (l.user_id) l.user_id id,u.nick,'VPN/Proxy' type,l.ip::text ip,l.created_at "at" from access_logs l join users u on u.id=l.user_id where l.success and l.is_vpn and l.created_at>now()-interval '30 days' and not ${isKnownProxyIpSql('l.ip')} order by l.user_id,l.created_at desc`)
  const shared = await q(`select x.id,x.nick,x.ip,x.at,x.n,case when x.n>=3 then '3+ contas no mesmo IP' else 'IP compartilhado' end type from (
    select u.id,u.nick,l.ip::text ip,max(l.created_at) at,(select count(distinct l2.user_id)::int from access_logs l2 where l2.ip=l.ip and l2.success and l2.created_at>now()-interval '30 days' and not ${isKnownProxyIpSql('l2.ip')}) n
    from access_logs l join users u on u.id=l.user_id where l.success and l.created_at>now()-interval '30 days' and not ${isKnownProxyIpSql('l.ip')} group by u.id,u.nick,l.ip) x where x.n>1`)
  res.json([...vpn, ...shared].sort((a, b) => b.at - a.at)) })
export const investigation = wrap(async (req, res) => { const id = idParam(req); const [u] = await q('select id,nick,status from users where id=$1', [id]); if (!u) throw new AppError(404, 'Usuário não encontrado.')
  const ips = await q(`select ip::text ip,max(created_at) "at",bool_or(is_vpn) vpn from access_logs where user_id=$1 and success and created_at>now()-interval '90 days' and not ${isKnownProxyIpSql('ip')} group by ip order by max(created_at) desc limit 20`, [id])
  const linked = await q(`select distinct u.nick from access_logs l join access_logs l2 on l2.ip=l.ip and l2.user_id<>l.user_id and l2.success and l2.created_at>now()-interval '30 days' join users u on u.id=l2.user_id where l.user_id=$1 and l.success and l.created_at>now()-interval '30 days' and not ${isKnownProxyIpSql('l.ip')} and not ${isKnownProxyIpSql('l2.ip')}`, [id])
  const [vpnStatus] = await q(`select is_vpn vpn from access_logs where user_id=$1 and success and created_at>now()-interval '90 days' and not ${isKnownProxyIpSql('ip')} order by created_at desc,id desc limit 1`, [id])
  const occurrences = await q("select kind,detail,created_at \"at\" from operations where target_user_id=$1 and kind in ('advertencias','rebaixamentos') order by created_at desc limit 10", [id])
  const roleChanges = await q("select created_at \"at\",actor_nick \"by\",action from audit_log where type='Alteração de cargo' and target=$1 order by created_at desc limit 10", [u.nick])
  res.json({ user: u, ips, vpn: vpnStatus?.vpn ?? null, linked: linked.map(l => l.nick), occurrences, roleChanges }) })
export const setStatus = wrap(async (req, res) => { const id = idParam(req); const b = z.object({ action: z.enum(['suspend', 'block', 'reactivate']), reason: z.string().trim().min(3).max(300) }).parse(req.body)
  await tx(async c => { const { rows: [t] } = await c.query('select id,nick,status,password_hash is null "noAccount" from users where id=$1 for update', [id]); if (!t) throw new AppError(404, 'Usuário não encontrado.'); if (t.id === req.user.id) throw new AppError(403, 'Você não pode fazer isso na própria conta.')
    const sup = (await c.query('select 1 from user_roles ur join roles r on r.id=ur.role_id where ur.user_id=$1 and r.is_super', [id])).rowCount > 0; if (sup && !req.user.isSuper) throw new AppError(403, 'Apenas a Administração Máxima pode agir sobre outro administrador máximo.')
    const next = b.action === 'reactivate' && t.noAccount ? 'sem_conta' : { suspend: 'suspenso', block: 'bloqueado', reactivate: 'ativo' }[b.action] // perfil sem conta nunca vira 'ativo'
    if (b.action === 'reactivate' ? !['suspenso', 'bloqueado'].includes(t.status) : !['ativo', 'suspenso'].includes(t.status)) throw new AppError(409, 'Essa ação não se aplica ao status atual.')
    await c.query('update users set status=$1,status_reason=$2,status_changed_at=now(),status_changed_by=$3,token_version=token_version+1,updated_at=now() where id=$4', [next, b.reason, req.user.id, id])
    await audit(c, { req, type: 'Segurança', action: { suspend: 'Suspendeu conta', block: 'Bloqueou acesso', reactivate: 'Reativou conta' }[b.action], target: t.nick, before: { status: t.status }, after: { status: next, motivo: b.reason } }) }); res.json({ ok: true }) })
