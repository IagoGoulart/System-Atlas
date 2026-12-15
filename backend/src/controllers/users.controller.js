import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam, like } from '../utils/http.js'; import { getHabboUser } from '../utils/habbo.js'; import { audit } from '../utils/log.js'
export const search = wrap(async (req, res) => { const s = z.object({ q: z.string().trim().min(1).max(30) }).parse(req.query)
  res.json(await q("select u.nick,rk.name rank,u.status from users u left join ranks rk on rk.id=u.rank_id where u.status in ('ativo','suspenso','sem_conta') and u.nick::text ilike $1 order by u.nick limit 8", [`%${like(s.q)}%`])) })
export const list = wrap(async (req, res) => {
  const s = z.object({
    q: z.string().trim().max(30).optional(),
    rank: z.string().max(40).optional(),
    division: z.string().max(60).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(['rank', 'nick', 'joined', 'promotion']).default('rank'),
    direction: z.enum(['asc', 'desc']).default('desc'),
    situacao: z.enum(['ativos', 'todos', 'nao-cadastrados', 'desativados']).default('ativos'),
  }).parse(req.query)
  // Desligados e bloqueados (lista negra) só aparecem para quem tem acesso às operações de RH; para os demais a lista segue como era (ativos e suspensos) + perfis sem conta.
  const canSeeDisabled = req.user.permissions.includes('operations.view')
  if (s.situacao === 'desativados' && !canSeeDisabled) throw new AppError(403, 'Você não tem permissão para isso.')
  const SITUACAO = { ativos: ['ativo', 'suspenso'], 'nao-cadastrados': ['sem_conta'], desativados: ['desligado', 'bloqueado'], todos: canSeeDisabled ? ['ativo', 'suspenso', 'sem_conta', 'desligado', 'bloqueado'] : ['ativo', 'suspenso', 'sem_conta'] }
  const where = `u.status = any($4::text[]) and ($1::text is null or u.nick::text ilike $1) and ($2::text is null or rk.name=$2)
    and ($3::text is null or exists(select 1 from user_divisions ud join divisions d on d.id=ud.division_id where ud.user_id=u.id and d.name=$3))`
  const params = [s.q ? `%${like(s.q)}%` : null, s.rank ?? null, s.division ?? null, SITUACAO[s.situacao]]
  const [{ total }] = await q(`select count(*)::int total from users u left join ranks rk on rk.id=u.rank_id where ${where}`, params)
  const orderBy = { rank: 'rk.sort_order', nick: 'u.nick', joined: 'u.joined_at', promotion: 'last_promotion.created_at' }[s.sort]
  const items = await q(`select u.nick,u.real_name name,u.status,rk.name rank,rk.sort_order "rankOrder",u.joined_at "joinedAt",to_char(u.joined_at,'DD/MM/YYYY') joined,
      exists(select 1 from requests r where r.user_id=u.id and r.type='aval' and r.status='aprovado' and r.decided_at+make_interval(days=>(r.payload->>'days')::int)>now()) "onLeave",
      (select d.name from user_divisions ud join divisions d on d.id=ud.division_id join division_roles dr on dr.id=ud.division_role_id where ud.user_id=u.id order by dr.sort_order limit 1) division,
      coalesce((select json_agg(json_build_object('name',d.name,'role',dr.name) order by dr.sort_order) from user_divisions ud join divisions d on d.id=ud.division_id join division_roles dr on dr.id=ud.division_role_id where ud.user_id=u.id),'[]'::json) divisions,
      last_promotion.created_at "lastPromotionAt"
    from users u left join ranks rk on rk.id=u.rank_id
    left join lateral (select o.created_at from operations o where o.target_user_id=u.id and o.kind='promocoes' and o.annulled_at is null order by o.created_at desc limit 1) last_promotion on true
    where ${where} order by ${orderBy} ${s.direction} nulls last,u.nick asc limit $5 offset $6`,
  [...params, s.pageSize, (s.page - 1) * s.pageSize])
  const [c] = await q("select count(*) filter (where status in ('ativo','suspenso'))::int ativos,count(*) filter (where status='sem_conta')::int \"naoCadastrados\",count(*) filter (where status in ('desligado','bloqueado'))::int desativados from users")
  res.json({ items, total, page: s.page, pageSize: s.pageSize, pages: Math.max(1, Math.ceil(total / s.pageSize)), canSeeDisabled, counts: { ativos: c.ativos, naoCadastrados: c.naoCadastrados, ...(canSeeDisabled && { desativados: c.desativados }) } })
})
const TYPE = { promocoes: 'promotion', rebaixamentos: 'demotion', advertencias: 'warning', contratos: 'contract' }
export const profile = wrap(async (req, res) => {
  const [u] = await q("select u.id,u.nick,u.real_name name,u.status,to_char(u.joined_at,'DD/MM/YYYY') joined,u.approved_at,rk.name rank,u.profile_banner_id \"bannerId\",pb.name \"bannerName\",pb.image_url \"bannerUrl\" from users u left join ranks rk on rk.id=u.rank_id left join profile_banners pb on pb.id=u.profile_banner_id where u.nick=$1 and u.status not in ('pendente','recusado')", [req.params.nick])
  if (!u) throw new AppError(404, 'Militar não encontrado.')
  const divisions = await q('select d.name,dr.name role from user_divisions ud join divisions d on d.id=ud.division_id join division_roles dr on dr.id=ud.division_role_id where ud.user_id=$1 order by dr.sort_order', [u.id])
  const ops = await q("select o.kind,o.detail title,o.comment,o.created_at \"at\",a.nick \"by\" from operations o join users a on a.id=o.created_by where o.target_user_id=$1 and o.annulled_at is null and o.kind in ('promocoes','rebaixamentos','advertencias','contratos') order by o.created_at desc", [u.id])
  const history = ops.map(o => ({ type: TYPE[o.kind], title: o.title, comment: o.comment, by: o.by, at: o.at })); // eventos de divisão nunca entram no histórico militar
  if (u.approved_at) history.push({ type: 'join', title: 'Cadastro aprovado', at: u.approved_at })
  // aulas que a pessoa assistiu aparecem no histórico, como as demais operações (o responsável é quem ministrou)
  const att = await q('select l.name title,r.notes comment,r.taught_at "at",t.nick "by" from lesson_attendees a join lesson_records r on r.id=a.record_id and r.annulled_at is null join lessons l on l.id=r.lesson_id join users t on t.id=r.taught_by where a.user_id=$1 or a.nick=$2::citext', [u.id, u.nick])
  for (const x of att) history.push({ type: 'lesson', title: x.title, comment: x.comment, by: x.by, at: x.at }); history.sort((a, b) => new Date(b.at) - new Date(a.at))
  const [leave] = await q("select r.decided_at \"startsAt\",r.decided_at+make_interval(days=>(r.payload->>'days')::int) \"endsAt\" from requests r where r.user_id=$1 and r.type='aval' and r.status='aprovado' and r.decided_at+make_interval(days=>(r.payload->>'days')::int)>now() order by 2 desc limit 1", [u.id])
  const [{ n: lessonsTaught }] = await q('select count(*)::int n from lesson_records where taught_by=$1 and annulled_at is null', [u.id])
  const h = await getHabboUser(u.nick)
  const roleIds = req.user.isSuper ? (await q('select role_id from user_roles where user_id=$1', [u.id])).map(r => r.role_id) : undefined
  res.json({ id: u.id, roleIds, leave: leave ?? null, lessonsTaught, nick: u.nick, name: u.name, status: u.status, rank: u.rank, joined: u.joined, division: divisions[0]?.name ?? null, divisionRole: divisions[0]?.role ?? null, divisions, banner: u.bannerId ? { id: u.bannerId, name: u.bannerName, imageUrl: u.bannerUrl } : null, online: h?.online ?? null, lastAccess: h?.lastAccessTime ?? null, history })
})
export const setProfileBanner = wrap(async (req, res) => {
  const b = z.object({ bannerId: z.number().int().positive().nullable() }).parse(req.body)
  if (b.bannerId !== null) {
    const [banner] = await q('select id from profile_banners where id=$1', [b.bannerId])
    if (!banner) throw new AppError(404, 'Esse banner não está disponível.')
  }
  await q('update users set profile_banner_id=$1 where id=$2', [b.bannerId, req.user.id])
  res.json({ ok: true })
})
export const setDivisions = wrap(async (req, res) => {
  const id = idParam(req); const b = z.object({ assignments: z.array(z.object({ divisionId: z.number().int(), divisionRoleId: z.number().int() })).max(20) }).parse(req.body)
  await tx(async c => {
    const { rows: [t] } = await c.query("select id,nick from users where id=$1 and status in ('ativo','suspenso') for update", [id]); if (!t) throw new AppError(404, 'Militar não encontrado.')
    const before = (await c.query('select division_id,division_role_id from user_divisions where user_id=$1', [id])).rows
    for (const a of b.assignments) { const { rows: [r] } = await c.query('select kind from division_roles where id=$1', [a.divisionRoleId]); if (!r) throw new AppError(400, 'Cargo inválido.')
      if (r.kind === 'lider' || r.kind === 'vice') { const { rowCount } = await c.query('select 1 from user_divisions ud join division_roles dr on dr.id=ud.division_role_id where ud.division_id=$1 and dr.kind=$2 and ud.user_id<>$3', [a.divisionId, r.kind, id]); if (rowCount) throw new AppError(409, `Essa divisão já tem ${r.kind === 'lider' ? 'um Líder' : 'um Vice-líder'}.`) } }
    await c.query('delete from user_divisions where user_id=$1', [id])
    for (const a of b.assignments) await c.query('insert into user_divisions(user_id,division_id,division_role_id) values($1,$2,$3)', [id, a.divisionId, a.divisionRoleId])
    await audit(c, { req, type: 'Divisão', action: 'Alterou divisões do militar', target: t.nick, before, after: b.assignments })
  }); res.json({ ok: true })
})
