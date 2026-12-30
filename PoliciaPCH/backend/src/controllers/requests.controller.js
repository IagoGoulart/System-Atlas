import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap } from '../utils/http.js'; import { audit, notify } from '../utils/log.js'; import { getHabboUser, NICK_RE } from '../utils/habbo.js'
// Contrato ativo (não anulado) da pessoa, achado pelo identificador do Habbo (e não pelo nick). O mais recente vale.
const CONTRACT = `select o.id,r2.id rank_id,r2.name rank from operations o left join ranks rk on rk.name=o.extra->>'Patente inicial' join ranks r2 on r2.id=coalesce(o.to_rank_id,rk.id)
  where o.kind='contratos' and o.annulled_at is null and o.target_habbo_id=`
export const list = wrap(async (req, res) => {
  const regs = await q(`select 'u:'||u.id ref,'cadastro' type,u.nick,'Solicitou cadastro no System. Identidade verificada pela missão.' text,u.updated_at "at",ct.rank "contractRank",(select name from ranks where is_default) "defaultRank"
    from users u left join lateral (${CONTRACT}u.habbo_unique_id and (o.target_user_id is null or o.target_user_id=u.id) order by o.created_at desc limit 1) ct on true where u.status='pendente' and u.habbo_verified_at is not null`)
  const reqs = (await q("select 'r:'||r.id ref,r.type,u.nick,r.payload,r.created_at \"at\" from requests r join users u on u.id=r.user_id where r.status='pendente'")).map(r => ({ ref: r.ref, type: r.type, nick: r.nick, at: r.at,
    text: r.type === 'aval' ? `Pede ${r.payload.days} dias. Motivo: ${r.payload.reason}` : `Novo nick solicitado: ${r.payload.newNick}. Motivo: ${r.payload.reason}` }))
  // Contratados que já iniciaram o cadastro mas ainda não confirmaram a identidade pela missão: aparecem aqui só para a administração SABER
  // (não dá para aprovar antes da verificação). Sem isso, o contratado "sumia" depois de se cadastrar.
  const waiting = await q(`select 'w:'||u.id ref,'aguardando' type,u.nick,'Foi contratado(a) e já iniciou o cadastro, mas ainda não confirmou a identidade pela missão do Habbo. Só dá para aprovar depois disso.' text,u.updated_at "at",ct.rank "contractRank",null "defaultRank"
    from users u join lateral (${CONTRACT}u.habbo_unique_id and (o.target_user_id is null or o.target_user_id=u.id) order by o.created_at desc limit 1) ct on true
    where u.status='pendente' and u.password_hash is not null and u.habbo_verified_at is null`)
  res.json([...regs, ...reqs, ...waiting].sort((x, y) => x.at - y.at)) })
const reason = z.string().trim().min(3, 'Escreva o motivo.').max(500)
export const create = wrap(async (req, res) => { const b = z.discriminatedUnion('type', [z.object({ type: z.literal('aval'), days: z.number().int().min(1).max(60), reason }), z.object({ type: z.literal('nick'), newNick: z.string().trim().regex(NICK_RE, 'Nickname inválido.'), reason })]).parse(req.body)
  const { type, ...payload } = b; const [{ n }] = await q("select count(*)::int n from requests where user_id=$1 and type=$2 and status='pendente'", [req.user.id, type]); if (n >= 3) throw new AppError(429, 'Você já tem pedidos pendentes demais deste tipo.')
  const [r] = await q('insert into requests(type,user_id,payload) values($1,$2,$3) returning id', [type, req.user.id, JSON.stringify(payload)]); res.status(201).json(r) })
export const decide = wrap(async (req, res) => {
  const { ref } = z.object({ ref: z.string().regex(/^[ur]:\d+$/) }).parse(req.params); const { approve } = z.object({ approve: z.boolean() }).parse(req.body); const [kind, sid] = ref.split(':'); const id = Number(sid); const a = req.user
  if (kind === 'u') { await tx(async c => { const { rows: [u] } = await c.query("select id,nick,habbo_unique_id,habbo_verified_at,rank_id from users where id=$1 and status='pendente' for update", [id]); if (!u || !u.habbo_verified_at) throw new AppError(404, 'Solicitação não encontrada.')
    let entry = null
    if (approve) { const { rows: [def] } = await c.query('select id,name from ranks where is_default'); if (!def) throw new AppError(500, 'Patente inicial não configurada.')
      // Contratado entra com a patente do contrato; sem contrato, com a patente inicial.
      const { rows: [ct] } = await c.query(`${CONTRACT}$1 and (o.target_user_id is null or o.target_user_id=$2) order by o.created_at desc limit 1`, [u.habbo_unique_id, id]); // A patente do PERFIL manda (ela pode ter mudado por promoção/rebaixamento antes do cadastro); sem contrato ativo, patente inicial.
      if (ct && u.rank_id && u.rank_id !== ct.rank_id) { const { rows: [cur] } = await c.query('select name from ranks where id=$1', [u.rank_id]); entry = { id: u.rank_id, name: cur.name, contractId: ct.id } }
      else if (ct) entry = { id: ct.rank_id, name: ct.rank, contractId: ct.id }
      else if (u.rank_id) { const { rows: [cur] } = await c.query('select name from ranks where id=$1', [u.rank_id]); entry = { id: u.rank_id, name: cur.name } } // promovido antes de se cadastrar
      else entry = def
      await c.query("update users set status='ativo',rank_id=$1,joined_at=current_date,approved_at=now(),approved_by=$2,status_changed_at=now(),status_changed_by=$2,updated_at=now() where id=$3", [entry.id, a.id, id])
      if (ct) await c.query('update operations set target_user_id=$1 where id=$2 and target_user_id is null', [id, ct.id]) // liga o contrato à pessoa (aparece no histórico)
      await notify(c, id, ct ? `Seu cadastro foi aprovado. Você entra como ${entry.name}. Bem-vindo!` : 'Seu cadastro foi aprovado. Bem-vindo!', '/') }
    else await c.query("update users set status='recusado',status_changed_at=now(),status_changed_by=$1,updated_at=now() where id=$2", [a.id, id])
    await audit(c, { req, type: 'Aprovação', action: approve ? 'Aprovou cadastro' : 'Recusou cadastro', target: u.nick, before: { status: 'pendente' }, after: { status: approve ? 'ativo' : 'recusado', ...(entry ? { patente: entry.name, contrato: !!entry.contractId } : {}) } }) }); return res.json({ ok: true }) }
  const [r] = await q("select r.id,r.type,r.user_id,r.payload,u.nick,u.habbo_unique_id from requests r join users u on u.id=r.user_id where r.id=$1 and r.status='pendente'", [id]); if (!r) throw new AppError(404, 'Solicitação não encontrada.')
  if (r.user_id === a.id) throw new AppError(403, 'Você não pode decidir o seu próprio pedido.')
  if (approve && r.type === 'nick') { const h = await getHabboUser(r.payload.newNick); if (!h || h.uniqueId !== r.habbo_unique_id) throw new AppError(409, 'O novo nickname não existe no Habbo ou pertence a outra conta.') }
  await tx(async c => { const { rows: [x] } = await c.query("select id from requests where id=$1 and status='pendente' for update", [id]); if (!x) throw new AppError(409, 'Solicitação já decidida.')
    if (approve && r.type === 'nick') { await c.query('insert into user_nick_history(user_id,old_nick,new_nick,changed_by) values($1,$2,$3,$4)', [r.user_id, r.nick, r.payload.newNick, a.id]); await c.query('update users set nick=$1,updated_at=now() where id=$2', [r.payload.newNick, r.user_id]) }
    await c.query('update requests set status=$1,decided_by=$2,decided_at=now() where id=$3', [approve ? 'aprovado' : 'recusado', a.id, id])
    await notify(c, r.user_id, `Seu pedido de ${r.type === 'aval' ? 'aval' : 'troca de nick'} foi ${approve ? 'aprovado' : 'recusado'}.`, '/')
    await audit(c, { req, type: 'Aprovação', action: `${approve ? 'Aprovou' : 'Recusou'} pedido de ${r.type === 'aval' ? 'aval' : 'troca de nick'}`, target: r.nick, after: r.payload }) }); res.json({ ok: true }) })
