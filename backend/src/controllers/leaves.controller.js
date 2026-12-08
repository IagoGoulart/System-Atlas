import { z } from 'zod'; import { q } from '../config/database.js'; import { wrap } from '../utils/http.js'
// Avais aprovados: o aval começa na aprovação e dura os dias pedidos. O motivo só aparece para quem pode ver operações.
export const list = wrap(async (req, res) => { const s = z.object({ status: z.enum(['andamento', 'encerrados']).default('andamento') }).parse(req.query); const seeReason = req.user.permissions.includes('operations.view')
  const rows = await q(`select * from (select u.nick,(r.payload->>'days')::int days,r.decided_at "startsAt",r.decided_at+make_interval(days=>(r.payload->>'days')::int) "endsAt",r.payload->>'reason' reason,d.nick "approvedBy"
    from requests r join users u on u.id=r.user_id left join users d on d.id=r.decided_by where r.type='aval' and r.status='aprovado') x
    where ($1='andamento' and x."endsAt">now()) or ($1='encerrados' and x."endsAt"<=now()) order by x."endsAt" ${s.status === 'andamento' ? 'asc' : 'desc'} limit 100`, [s.status])
  res.json(rows.map(r => ({ ...r, reason: seeReason ? r.reason : null }))) })
export const nickChanges = wrap(async (req, res) => res.json(await q('select h.id,u.nick,h.old_nick "from",h.new_nick "to",h.changed_at "at",b.nick "by" from user_nick_history h join users u on u.id=h.user_id left join users b on b.id=h.changed_by order by h.changed_at desc limit 100')))
