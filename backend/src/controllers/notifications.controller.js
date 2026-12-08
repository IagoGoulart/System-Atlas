import { q } from '../config/database.js'; import { wrap, idParam } from '../utils/http.js'
export const list = wrap(async (req, res) => res.json(await q('select id,text,link,created_at "at",read_at is null unread from notifications where user_id=$1 order by created_at desc limit 50', [req.user.id])))
export const read = wrap(async (req, res) => { await q('update notifications set read_at=now() where id=$1 and user_id=$2 and read_at is null', [idParam(req), req.user.id]); res.json({ ok: true }) })
export const readAll = wrap(async (req, res) => { await q('update notifications set read_at=now() where user_id=$1 and read_at is null', [req.user.id]); res.json({ ok: true }) })
