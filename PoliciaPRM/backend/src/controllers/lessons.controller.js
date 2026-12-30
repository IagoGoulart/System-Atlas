import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam, like } from '../utils/http.js'; import { audit } from '../utils/log.js'; import { NICK_RE } from '../utils/habbo.js'; import { lookupHabbo, ensureProfile, isBlacklisted } from '../utils/profile.js'
// ===== Catálogo de aulas (Dashboard). Quem ministra uma aula são DIVISÕES. =====
const LESSON = z.object({ name: z.string().trim().min(2, 'Informe o nome da aula.').max(80), description: z.string().trim().max(500).default(''), divisionIds: z.array(z.number().int()).min(1, 'Escolha pelo menos uma divisão responsável.').max(30) })
const setDivs = async (c, lessonId, ids) => { const u = [...new Set(ids)]; const { rows: [{ n }] } = await c.query('select count(*)::int n from divisions where id=any($1)', [u]); if (n !== u.length) throw new AppError(400, 'Divisão inválida.')
  await c.query('delete from lesson_divisions where lesson_id=$1', [lessonId]); await c.query('insert into lesson_divisions select $1,x from unnest($2::int[]) x', [lessonId, u]) }
export const list = wrap(async (req, res) => res.json(await q(`select l.id,l.name,l.description,
  coalesce((select json_agg(json_build_object('id',d.id,'name',d.name) order by d.name) from lesson_divisions ld join divisions d on d.id=ld.division_id where ld.lesson_id=l.id),'[]'::json) divisions,
  (select count(*)::int from scripts s where s.lesson_id=l.id) scripts,(select count(*)::int from lesson_records r where r.lesson_id=l.id and r.annulled_at is null) taught from lessons l order by l.name`)))
export const create = wrap(async (req, res) => { const b = LESSON.parse(req.body)
  const r = await tx(async c => { const { rows: [x] } = await c.query('insert into lessons(name,description) values($1,$2) returning id', [b.name, b.description]); await setDivs(c, x.id, b.divisionIds); await audit(c, { req, type: 'Aula', action: 'Criou aula', target: b.name, after: b }); return x }); res.status(201).json(r) })
export const update = wrap(async (req, res) => { const id = idParam(req); const b = LESSON.parse(req.body)
  await tx(async c => { const { rows: [o] } = await c.query('select name,description from lessons where id=$1 for update', [id]); if (!o) throw new AppError(404, 'Aula não encontrada.'); await c.query('update lessons set name=$1,description=$2 where id=$3', [b.name, b.description, id]); await setDivs(c, id, b.divisionIds); await audit(c, { req, type: 'Aula', action: 'Editou aula', target: b.name, before: o, after: b }) }); res.json({ ok: true }) })
export const remove = wrap(async (req, res) => { const id = idParam(req)
  await tx(async c => { const { rows: [l] } = await c.query('select name,(select count(*)::int from lesson_records where lesson_id=lessons.id) recs,(select count(*)::int from scripts where lesson_id=lessons.id) scr from lessons where id=$1 for update', [id]); if (!l) throw new AppError(404, 'Aula não encontrada.')
    if (l.recs || l.scr) throw new AppError(409, `Exclusão bloqueada: esta aula tem ${l.recs} registros e ${l.scr} avaliações. Mova ou exclua as avaliações antes (registros de aula ficam guardados).`)
    await c.query('delete from lessons where id=$1', [id]); await audit(c, { req, type: 'Aula', action: 'Excluiu aula', target: l.name }) }); res.json({ ok: true }) })
// ===== Registro de aulas (portal). O System NÃO avalia aulas: só registra que aconteceu, quem deu e quem assistiu. =====
export const records = wrap(async (req, res) => { const s = z.object({ q: z.string().max(40).optional(), month: z.string().regex(/^\d{4}-\d{2}$/).optional(), lesson: z.coerce.number().int().optional(), page: z.coerce.number().int().min(1).default(1) }).parse(req.query)
  res.json(await q(`select r.id,l.id "lessonId",l.name lesson,t.nick teacher,r.taught_at "at",r.notes,
    coalesce((select json_agg(json_build_object('nick',coalesce(au.nick::text,a.nick::text),'rank',coalesce(rk.name,'Civil')) order by a.id) from lesson_attendees a left join users au on au.id=a.user_id left join ranks rk on rk.id=au.rank_id where a.record_id=r.id),'[]'::json) attendees,
    r.annulled_at "annulledAt",r.annul_reason "annulReason"
    from lesson_records r join lessons l on l.id=r.lesson_id join users t on t.id=r.taught_by
    where ($1::text is null or l.name ilike $1 or t.nick::text ilike $1 or exists(select 1 from lesson_attendees a2 where a2.record_id=r.id and a2.nick::text ilike $1)) and ($2::text is null or to_char(r.taught_at,'YYYY-MM')=$2) and ($3::int is null or r.lesson_id=$3)
    order by r.taught_at desc limit 20 offset $4`, [s.q ? `%${like(s.q)}%` : null, s.month ?? null, s.lesson ?? null, (s.page - 1) * 20])) })
const REG = z.object({ lessonId: z.number().int('Escolha a aula.'), takenAt: z.string().datetime({ offset: true }).optional(), attendees: z.array(z.string().trim().regex(NICK_RE, 'Nickname de aluno inválido.')).min(1, 'Adicione pelo menos um aluno.').max(60, 'No máximo 60 alunos.'), notes: z.string().trim().max(500).default('') })
export const register = wrap(async (req, res) => { const b = REG.parse(req.body); const a = req.user; const when = b.takenAt ? new Date(b.takenAt) : new Date()
  if (when.getTime() > Date.now() + 5 * 60e3) throw new AppError(400, 'A data da aula não pode estar no futuro.'); if (Date.now() - when.getTime() > 60 * 86400e3) throw new AppError(400, 'Só dá para registrar aulas dos últimos 60 dias.')
  const nicks = [...new Map(b.attendees.map(n => [n.toLowerCase(), n])).values()]
  // Alunos que ainda não estão no System: consulta o Habbo antes da transação para poder criar o perfil.
  const known = new Set((await q('select nick::text nick from users where nick = any($1::citext[])', [nicks])).map(u => u.nick.toLowerCase()))
  const habbos = await lookupHabbo(nicks.filter(n => !known.has(n.toLowerCase())))
  const criados = [], semPerfil = []
  const rec = await tx(async c => { const { rows: [l] } = await c.query('select id,name from lessons where id=$1', [b.lessonId]); if (!l) throw new AppError(404, 'Aula não encontrada.')
    const { rows: ld } = await c.query('select division_id from lesson_divisions where lesson_id=$1', [l.id]) // só quem é de uma divisão responsável pela aula pode registrar
    if (!a.isSuper && ld.length) { const m = await c.query('select 1 from user_divisions where user_id=$1 and division_id=any($2)', [a.id, ld.map(x => x.division_id)]); if (!m.rowCount) throw new AppError(403, 'Só quem é de uma das divisões responsáveis por esta aula pode registrá-la.') }
    if (nicks.some(n => n.toLowerCase() === String(a.nick).toLowerCase())) throw new AppError(400, 'Você não pode ser aluno da própria aula.')
    const { rows: us } = await c.query('select id,nick::text nick from users where nick = any($1::citext[])', [nicks])
    const { rows: [r] } = await c.query('insert into lesson_records(lesson_id,taught_by,taught_at,notes) values($1,$2,$3,$4) returning id', [l.id, a.id, when, b.notes])
    const added = new Set()
    for (const n of nicks) {
      let u = us.find(x => x.nick.toLowerCase() === n.toLowerCase())
      const habbo = habbos.get(n.toLowerCase())
      // exonerados não ganham perfil: ficam só com o nick no registro
      if (!u && habbo && !(await isBlacklisted(c, n, habbo.uniqueId))) { u = await ensureProfile(c, habbo, n); if (u.created) criados.push(u.nick) }
      if (!u) semPerfil.push(n)
      if (u?.id === a.id) throw new AppError(400, 'Você não pode ser aluno da própria aula.')
      const key = u ? u.id : n.toLowerCase(); if (added.has(key)) continue; added.add(key)
      await c.query('insert into lesson_attendees(record_id,user_id,nick) values($1,$2,$3)', [r.id, u?.id ?? null, u?.nick ?? n])
    }
    await audit(c, { req, type: 'Aula', action: 'Registrou aula', target: l.name, after: { alunos: added.size, perfisCriados: criados.length } }); return r }); res.status(201).json({ id: rec.id, criados, semPerfil }) })
export const annul = wrap(async (req, res) => { const id = idParam(req); const b = z.object({ reason: z.string().trim().min(3, 'Explique o motivo da anulação.').max(300) }).parse(req.body)
  await tx(async c => { const { rows: [r] } = await c.query('select r.id,r.annulled_at,l.name from lesson_records r join lessons l on l.id=r.lesson_id where r.id=$1 for update of r', [id]); if (!r) throw new AppError(404, 'Registro não encontrado.'); if (r.annulled_at) throw new AppError(409, 'Este registro já foi anulado.')
    await c.query('update lesson_records set annulled_at=now(),annulled_by=$1,annul_reason=$2 where id=$3', [req.user.id, b.reason, id]); await audit(c, { req, type: 'Anulação', action: 'Anulou registro de aula', target: r.name, after: { motivo: b.reason } }) }); res.json({ ok: true }) })
