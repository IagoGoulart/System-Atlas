import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam, uploadUrl } from '../utils/http.js'; import { audit, notify } from '../utils/log.js'; import { media } from '../services/media.js'; import { NICK_RE } from '../utils/habbo.js'
const isLead = k => k === 'lider' || k === 'vice'
// Pode gerenciar os membros: administração, ou quem tem, NESTA divisão, um cargo com a permissão "division.members" (por padrão Líder e Vice-líder).
const canMembers = async (run, user, id) => user.permissions.includes('divisions.manage') || (await run("select 1 from user_divisions ud join division_role_perms p on p.division_id=ud.division_id and p.division_role_id=ud.division_role_id where ud.user_id=$1 and ud.division_id=$2 and p.permission_key='division.members'", [user.id, id])).length > 0
export const list = wrap(async (req, res) => res.json(await q(`select d.id,d.slug,d.name,d.description,d.image_url image,
  (select count(*)::int from user_divisions ud join users u on u.id=ud.user_id where ud.division_id=d.id and u.status in ('ativo','suspenso')) members,
  (select u.nick from user_divisions ud join users u on u.id=ud.user_id join division_roles dr on dr.id=ud.division_role_id where ud.division_id=d.id and dr.kind='lider' limit 1) leader from divisions d order by d.id`)))
export const get = wrap(async (req, res) => { const [d] = await q('select id,slug,name,description,image_url image from divisions where slug=$1', [req.params.slug]); if (!d) throw new AppError(404, 'Divisão não encontrada.')
  d.members = await q("select u.nick,rk.name rank,dr.name role,dr.kind from user_divisions ud join users u on u.id=ud.user_id join division_roles dr on dr.id=ud.division_role_id left join ranks rk on rk.id=u.rank_id where ud.division_id=$1 and u.status in ('ativo','suspenso') order by dr.sort_order,u.nick", [d.id])
  d.canManageMembers = await canMembers(q, req.user, d.id); res.json(d) })
export const update = wrap(async (req, res) => { const id = idParam(req); const b = z.object({ description: z.string().trim().max(300).optional(), imageUrl: uploadUrl.nullable().optional() }).parse(req.body)
  const changed = b.imageUrl !== undefined
  const out = await tx(async c => { const { rows: [o] } = await c.query('select name,description,image_url,image_public_id from divisions where id=$1 for update', [id]); if (!o) throw new AppError(404, 'Divisão não encontrada.')
    const img = changed ? await media.resolve(b.imageUrl, c) : null
    await c.query('update divisions set description=coalesce($1,description),image_url=case when $2::boolean then $3 else image_url end,image_public_id=case when $2::boolean then $5 else image_public_id end where id=$4', [b.description ?? null, changed, img?.url ?? null, id, img?.publicId ?? null])
    await audit(c, { req, type: 'Divisão', action: 'Editou divisão', target: o.name, before: { name: o.name, description: o.description, image_url: o.image_url }, after: b })
    return changed ? { old: media.idsOf(o.image_public_id), now: media.idsOf(img.publicId) } : null })
  if (out) await media.releaseRemoved(out.old, out.now) // só depois do commit; nunca derruba a requisição
  res.json({ ok: true }) })
const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'divisao'
export const create = wrap(async (req, res) => { const b = z.object({ name: z.string().trim().min(2, 'Informe o nome da divisão.').max(60), description: z.string().trim().max(300).default(''), apostila: z.boolean().default(false), avaliacoes: z.boolean().default(false) }).parse(req.body)
  const r = await tx(async c => { const base = slugify(b.name); let slug = base, n = 1; while ((await c.query('select 1 from divisions where slug=$1', [slug])).rowCount) slug = `${base}-${++n}`
    const { rows: [x] } = await c.query('insert into divisions(slug,name,description) values($1,$2,$3) returning id,slug', [slug, b.name, b.description])
    await c.query("insert into division_role_perms select $1,id,'division.members' from division_roles where kind in ('lider','vice')", [x.id]) // Líder e Vice-líder gerenciam os membros
    for (const m of ['apostila', 'avaliacoes']) if (b[m]) await setTeaching(c, x.id, m, true)
    await audit(c, { req, type: 'Divisão', action: 'Criou divisão', target: b.name, after: b }); return x }); res.status(201).json(r) })
export const remove = wrap(async (req, res) => { const id = idParam(req)
  const old = await tx(async c => { const { rows: [d] } = await c.query('select name,image_public_id from divisions where id=$1 for update', [id]); if (!d) throw new AppError(404, 'Divisão não encontrada.')
    const { rowCount } = await c.query('delete from user_divisions where division_id=$1', [id]); await c.query('delete from divisions where id=$1', [id]); await audit(c, { req, type: 'Divisão', action: 'Excluiu divisão', target: d.name, before: { membros: rowCount } }); return media.idsOf(d.image_public_id) })
  await media.release(old); res.json({ ok: true }) })
// ===== Cargos dentro da divisão e as permissões de cada um (só nesta divisão) =====
const OK_KEYS = "key not like 'admin.%' and key not in ('divisions.manage','portal.view')"
export const permCatalog = wrap(async (req, res) => res.json(await q(`select key,label from permissions where ${OK_KEYS} order by key`)))
export const listRoles = wrap(async (req, res) => { const id = idParam(req)
  res.json(await q("select r.id,r.name,r.kind,(r.division_id is not null) scoped,coalesce(array_agg(p.permission_key) filter (where p.permission_key is not null),'{}') permissions from division_roles r left join division_role_perms p on p.division_role_id=r.id and p.division_id=$1 where r.division_id is null or r.division_id=$1 group by r.id order by r.sort_order,r.id", [id])) })
const keysOk = async (c, keys) => { const u = [...new Set(keys)]; const { rows: [{ n }] } = await c.query(`select count(*)::int n from permissions where key=any($1) and ${OK_KEYS}`, [u]); if (n !== u.length) throw new AppError(400, 'Permissão inválida para um cargo de divisão.'); return u }
const setPerms = async (c, did, rid, keys) => { await c.query('delete from division_role_perms where division_id=$1 and division_role_id=$2', [did, rid]); if (keys.length) await c.query('insert into division_role_perms select $1,$2,k from unnest($3::text[]) k', [did, rid, keys]) }
const body = z.object({ name: z.string().trim().min(2, 'Informe o nome do cargo.').max(40), permissions: z.array(z.string().max(60)).max(30) })
export const createRole = wrap(async (req, res) => { const id = idParam(req); const b = body.parse(req.body)
  const r = await tx(async c => { const { rows: [d] } = await c.query('select name from divisions where id=$1', [id]); if (!d) throw new AppError(404, 'Divisão não encontrada.'); const keys = await keysOk(c, b.permissions)
    const { rows: [x] } = await c.query("insert into division_roles(name,kind,division_id,sort_order) values($1,'custom',$2,100) returning id", [b.name, id]); await setPerms(c, id, x.id, keys)
    await audit(c, { req, type: 'Divisão', action: 'Criou cargo na divisão', target: `${d.name}: ${b.name}`, after: { permissions: keys } }); return x }); res.status(201).json(r) })
export const updateRole = wrap(async (req, res) => { const id = idParam(req), rid = idParam(req, 'roleId'); const b = body.parse(req.body)
  await tx(async c => { const { rows: [r] } = await c.query('select id,name,kind,division_id from division_roles where id=$1 and (division_id is null or division_id=$2) for update', [rid, id]); if (!r) throw new AppError(404, 'Cargo não encontrado nesta divisão.')
    const keys = await keysOk(c, b.permissions); if (r.division_id === id) await c.query('update division_roles set name=$1 where id=$2', [b.name, rid]) // só cargos criados nesta divisão podem ser renomeados
    await setPerms(c, id, rid, keys); await audit(c, { req, type: 'Divisão', action: 'Editou permissões de cargo da divisão', target: `${r.name}`, after: { permissions: keys } }) }); res.json({ ok: true }) })
export const removeRole = wrap(async (req, res) => { const id = idParam(req), rid = idParam(req, 'roleId')
  await tx(async c => { const { rows: [r] } = await c.query("select name,kind from division_roles where id=$1 and division_id=$2 for update", [rid, id]); if (!r || r.kind !== 'custom') throw new AppError(409, 'Só cargos criados nesta divisão podem ser excluídos. Líder, Vice-líder e Integrante são fixos.')
    const { rows: [{ n }] } = await c.query('select count(*)::int n from user_divisions where division_role_id=$1', [rid]); if (n) throw new AppError(409, `Há ${n} militares com esse cargo. Mude o cargo deles antes.`)
    await c.query('delete from division_roles where id=$1', [rid]); await audit(c, { req, type: 'Divisão', action: 'Excluiu cargo da divisão', target: r.name }) }); res.json({ ok: true }) })
// ===== Colocar, trocar o cargo ou remover um militar da divisão (divisionRoleId = null remove) =====
export const setMember = wrap(async (req, res) => {
  const id = idParam(req); const b = z.object({ nick: z.string().trim().regex(NICK_RE, 'Nickname inválido.'), divisionRoleId: z.number().int().nullable() }).parse(req.body)
  await tx(async c => { const run = (t, p) => c.query(t, p).then(r => r.rows)
    const { rows: [d] } = await c.query('select id,name from divisions where id=$1', [id]); if (!d) throw new AppError(404, 'Divisão não encontrada.')
    const { rows: [u] } = await c.query("select id,nick from users where nick=$1 and status in ('ativo','suspenso') for update", [b.nick]); if (!u) throw new AppError(404, 'Militar não encontrado.')
    if (!(await canMembers(run, req.user, id))) throw new AppError(403, 'Você não tem permissão para gerenciar os membros desta divisão.')
    const admin = req.user.permissions.includes('divisions.manage')
    if (!admin) { if (u.id === req.user.id) throw new AppError(403, 'Você não pode alterar o seu próprio cargo na divisão.')
      const cur = (await run('select dr.kind from user_divisions ud join division_roles dr on dr.id=ud.division_role_id where ud.user_id=$1 and ud.division_id=$2', [u.id, id]))[0]?.kind; if (isLead(cur)) throw new AppError(403, 'Apenas a administração pode alterar o Líder e o Vice-líder.') }
    if (b.divisionRoleId === null) { await c.query('delete from user_divisions where user_id=$1 and division_id=$2', [u.id, id]); await audit(c, { req, type: 'Divisão', action: 'Removeu militar da divisão', target: u.nick, after: { divisao: d.name } }); return }
    const { rows: [r] } = await c.query('select kind,name,division_id from division_roles where id=$1', [b.divisionRoleId]); if (!r || (r.division_id !== null && r.division_id !== id)) throw new AppError(400, 'Cargo inválido para esta divisão.')
    if (!admin && isLead(r.kind)) throw new AppError(403, 'Apenas a administração pode definir o Líder e o Vice-líder.')
    if (isLead(r.kind)) { const t = await c.query('select 1 from user_divisions ud join division_roles dr on dr.id=ud.division_role_id where ud.division_id=$1 and dr.kind=$2 and ud.user_id<>$3', [id, r.kind, u.id]); if (t.rowCount) throw new AppError(409, `Esta divisão já tem ${r.kind === 'lider' ? 'um Líder' : 'um Vice-líder'}. Troque o cargo dele antes.`) }
    await c.query('insert into user_divisions(user_id,division_id,division_role_id) values($1,$2,$3) on conflict (user_id,division_id) do update set division_role_id=excluded.division_role_id', [u.id, id, b.divisionRoleId])
    await audit(c, { req, type: 'Divisão', action: 'Definiu cargo na divisão', target: u.nick, after: { divisao: d.name, cargo: r.name } }); await notify(c, u.id, `Você agora é ${r.name} em ${d.name}.`, '/divisoes') })
  res.json({ ok: true })
})
// ===== Ensino: liga/desliga Apostila e Avaliações na divisão. Só preenche division_role_perms (o mesmo mecanismo dos cargos). =====
const ACTIONS = ['view', 'create', 'edit', 'delete', 'manage']
const setTeaching = async (c, divisionId, module, on) => {
  await c.query('delete from division_role_perms where division_id=$1 and permission_key like $2', [divisionId, `${module}.%`])
  if (!on) return
  await c.query("insert into division_role_perms select $1,r.id,k from division_roles r cross join unnest($2::text[]) k where r.kind in ('lider','vice')", [divisionId, ACTIONS.map(a => `${module}.${a}`)])
  await c.query("insert into division_role_perms select $1,id,$2 from division_roles where kind='membro'", [divisionId, `${module}.view`])
}
export const teaching = wrap(async (req, res) => { const id = idParam(req)
  const b = z.object({ module: z.enum(['apostila', 'avaliacoes']), enabled: z.boolean() }).parse(req.body)
  await tx(async c => { const { rows: [d] } = await c.query('select name from divisions where id=$1 for update', [id]); if (!d) throw new AppError(404, 'Divisão não encontrada.')
    await setTeaching(c, id, b.module, b.enabled)
    await audit(c, { req, type: 'Divisão', action: b.enabled ? 'Liberou administração de ensino' : 'Removeu administração de ensino', target: d.name, after: b }) })
  res.json({ ok: true })
})
