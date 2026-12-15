import { z } from 'zod'; import { q } from '../config/database.js'; import { AppError, wrap, like, idParam } from '../utils/http.js'
import { isKnownProxyIpSql } from '../utils/proxy-ip.js'
// Lista de membros do Dashboard, com dados PRIVADOS (IP, datas, quem aprovou). Exige a permissão "admin.members".
// Mostra ativos, suspensos, bloqueados, desligados e perfis sem conta (criados por promoção, advertência ou lista negra). Pendentes e recusados ficam só em Solicitações.
const STATUS = ['ativo', 'suspenso', 'bloqueado', 'desligado', 'sem_conta']; const IN = "('ativo','suspenso','bloqueado','desligado','sem_conta')"; const PAGE = 20
const BASE = `select u.id,u.nick,u.real_name name,u.status,rk.name rank,dv.division,dv.role "divisionRole",u.created_at "createdAt",to_char(u.joined_at,'DD/MM/YYYY') joined,u.approved_at "approvedAt",ab.nick "approvedBy",
    u.last_login_at "lastLoginAt",case when ${isKnownProxyIpSql('u.last_login_ip')} then null else host(u.last_login_ip) end "lastIp",coalesce(st.ips,0) "ipCount",coalesce(st.vpn,false) vpn,coalesce(sh.n,0) "sharedWith",
    u.status_reason "statusReason",u.status_changed_at "statusChangedAt",sb.nick "statusBy",u.failed_attempts "failedAttempts",u.locked_until "lockedUntil",
    exists(select 1 from user_roles ur join roles ro on ro.id=ur.role_id where ur.user_id=u.id and ro.is_super) "isAdmin"
  from users u left join ranks rk on rk.id=u.rank_id left join users ab on ab.id=u.approved_by left join users sb on sb.id=u.status_changed_by
  left join lateral (select d.name division,dr.name role from user_divisions ud join divisions d on d.id=ud.division_id join division_roles dr on dr.id=ud.division_role_id where ud.user_id=u.id order by dr.sort_order limit 1) dv on true
  left join lateral (
    select count(distinct l.ip)::int ips,
      (select l2.is_vpn from access_logs l2 where l2.user_id=u.id and l2.success and l2.created_at>now()-interval '90 days' and not ${isKnownProxyIpSql('l2.ip')} order by l2.created_at desc,l2.id desc limit 1) vpn
    from access_logs l where l.user_id=u.id and l.success and l.created_at>now()-interval '90 days' and not ${isKnownProxyIpSql('l.ip')}
  ) st on true
  left join lateral (select count(distinct l2.user_id)::int n from access_logs l join access_logs l2 on l2.ip=l.ip and l2.user_id<>l.user_id and l2.success and l2.created_at>now()-interval '30 days' and not ${isKnownProxyIpSql('l2.ip')} where l.user_id=u.id and l.success and l.created_at>now()-interval '30 days' and not ${isKnownProxyIpSql('l.ip')}) sh on true`
export const list = wrap(async (req, res) => {
  const s = z.object({ q: z.string().trim().max(30).optional(), status: z.enum(STATUS).optional(), rank: z.string().max(40).optional(), division: z.string().max(60).optional(), page: z.coerce.number().int().min(1).max(10000).default(1) }).parse(req.query)
  const p = [s.q ? `%${like(s.q)}%` : null, s.status ?? null, s.rank ?? null, s.division ?? null]
  const W = `u.status in ${IN} and ($2::text is null or u.status=$2) and ($1::text is null or u.nick::text ilike $1 or u.real_name ilike $1) and ($3::text is null or rk.name=$3)
    and ($4::text is null or exists(select 1 from user_divisions ud join divisions d on d.id=ud.division_id where ud.user_id=u.id and d.name=$4))`
  const [{ n }] = await q(`select count(*)::int n from users u left join ranks rk on rk.id=u.rank_id where ${W}`, p)
  const items = await q(`${BASE} where ${W} order by rk.sort_order desc nulls last,u.nick limit ${PAGE} offset $5`, [...p, (s.page - 1) * PAGE])
  const counts = Object.fromEntries(STATUS.map(x => [x, 0])); for (const r of await q(`select status,count(*)::int n from users where status in ${IN} group by status`)) counts[r.status] = r.n
  res.json({ items, total: n, pages: Math.max(1, Math.ceil(n / PAGE)), page: s.page, counts })
})
export const detail = wrap(async (req, res) => { const id = idParam(req)
  const [m] = await q(`${BASE} where u.id=$1 and u.status in ${IN}`, [id]); if (!m) throw new AppError(404, 'Membro não encontrado.')
  const ips = await q(`select host(ip) ip,count(*)::int n,min(created_at) "firstAt",max(created_at) "lastAt",bool_or(is_vpn) vpn from access_logs where user_id=$1 and success and created_at>now()-interval '90 days' and not ${isKnownProxyIpSql('ip')} group by ip order by max(created_at) desc limit 20`, [id])
  const recent = await q(`select host(ip) ip,success,created_at "at" from access_logs where user_id=$1 and created_at>now()-interval '90 days' and (ip is null or not ${isKnownProxyIpSql('ip')}) order by created_at desc limit 10`, [id])
  const linked = await q(`select u2.nick,host(l.ip) ip from access_logs l join access_logs l2 on l2.ip=l.ip and l2.user_id<>l.user_id and l2.success and l2.created_at>now()-interval '30 days' join users u2 on u2.id=l2.user_id where l.user_id=$1 and l.success and l.created_at>now()-interval '30 days' and not ${isKnownProxyIpSql('l.ip')} and not ${isKnownProxyIpSql('l2.ip')} group by u2.nick,l.ip order by u2.nick limit 30`, [id])
  const roles = await q('select r.name from user_roles ur join roles r on r.id=ur.role_id where ur.user_id=$1 order by r.name', [id])
  const warnings = await q("select o.detail,o.comment,o.created_at \"at\",a.nick \"by\" from operations o join users a on a.id=o.created_by where o.target_user_id=$1 and o.kind='advertencias' and o.annulled_at is null order by o.created_at desc limit 10", [id])
  res.json({ ...m, ips, recent, linked, roles: roles.map(r => r.name), warnings }) })
