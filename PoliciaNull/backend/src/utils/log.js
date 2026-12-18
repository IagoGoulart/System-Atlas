import { pool } from '../config/database.js'
// Registro de auditoria. `c` é o client da transação (ou null).
export const audit = (c, { req, type, action, target = null, before = null, after = null }) => (c || pool).query(
  'insert into audit_log(actor_id,actor_nick,type,action,target,before,after,ip) values($1,$2,$3,$4,$5,$6,$7,$8)',
  [req.user?.id ?? null, req.user?.nick ?? null, type, action, target, before && JSON.stringify(before), after && JSON.stringify(after), req.clientIp || null])
export const notify = (c, userId, text, link = null) => (c || pool).query('insert into notifications(user_id,text,link) values($1,$2,$3)', [userId, text, link])
