import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam } from '../utils/http.js'; import { audit } from '../utils/log.js'; import { rankParams, checkRank } from '../utils/rank-access.js'
const has = (u, ...actions) => actions.some(a => u.permissions.includes(`avaliacoes.${a}`))
const isStaff = u => has(u, 'create', 'edit', 'delete', 'manage') // vê rascunhos e encerradas
const question = z.object({ prompt: z.string().trim().min(3, 'Escreva o enunciado de cada questão.').max(1000), options: z.array(z.string().trim().min(1, 'Preencha todas as alternativas.').max(300)).min(2, 'Cada questão precisa de 2 alternativas ou mais.').max(6), correct: z.number().int().min(0) }).refine(x => x.correct < x.options.length, 'Marque a resposta correta de cada questão.')
const body = z.object({ title: z.string().trim().min(3, 'Informe um título com pelo menos 3 letras.').max(120), description: z.string().trim().max(500).default(''), minRankId: z.number().int().positive('Escolha a patente mínima.'), status: z.enum(['rascunho', 'publicada', 'encerrada']), maxAttempts: z.number().int().min(1).max(10), passPercent: z.number().int().min(0).max(100), questions: z.array(question).min(1, 'Inclua pelo menos uma questão.').max(60) })
// $1 = gerencia tudo, $2 = patente do militar, $3 = equipe (vê não publicadas)
const VISIBLE = "e.deleted_at is null and ($1::boolean or r.sort_order <= $2::int) and ($3::boolean or e.status='publicada')"
const params = u => [...rankParams(u, 'avaliacoes'), isStaff(u)]
const find = async (run, user, id, lock = '') => { const [e] = await run(`select e.*,r.name min_rank from exams e join ranks r on r.id=e.min_rank_id where ${VISIBLE} and e.id=$4 ${lock}`, [...params(user), id]); if (!e) throw new AppError(404, 'Avaliação não encontrada.'); return e }
export const list = wrap(async (req, res) => res.json(await q(`select e.id,e.title,e.description,e.status,e.max_attempts "maxAttempts",e.pass_percent "passPercent",r.name "minRank",
  (select count(*)::int from exam_questions x where x.exam_id=e.id) questions,
  (select count(*)::int from exam_attempts a where a.exam_id=e.id and a.user_id=$4) used,
  (select max(round(100.0*a.score/a.total))::int from exam_attempts a where a.exam_id=e.id and a.user_id=$4) best
  from exams e join ranks r on r.id=e.min_rank_id where ${VISIBLE} order by e.created_at desc`, [...params(req.user), req.user.id])))
export const get = wrap(async (req, res) => { const e = await find(q, req.user, idParam(req))
  const editing = req.query.edit === '1'
  if (editing && !has(req.user, 'edit', 'manage')) throw new AppError(403, 'Você não tem permissão para editar avaliações.')
  if (!editing && e.status !== 'publicada') throw new AppError(409, 'Esta avaliação não está disponível para responder.')
  const questions = await q('select id,prompt,options,correct from exam_questions where exam_id=$1 order by position', [e.id])
  res.json({ id: e.id, title: e.title, description: e.description, status: e.status, minRankId: e.min_rank_id, maxAttempts: e.max_attempts, passPercent: e.pass_percent,
    questions: editing ? questions : questions.map(({ correct, ...x }) => x) }) }) // o gabarito nunca vai para quem responde
const saveQuestions = async (c, examId, list) => { await c.query('delete from exam_questions where exam_id=$1', [examId])
  for (const [i, x] of list.entries()) await c.query('insert into exam_questions(exam_id,position,prompt,options,correct) values($1,$2,$3,$4,$5)', [examId, i, x.prompt, JSON.stringify(x.options), x.correct]) }
export const create = wrap(async (req, res) => { const b = body.parse(req.body); await checkRank(req.user, 'avaliacoes', b.minRankId)
  const out = await tx(async c => { const { rows: [x] } = await c.query('insert into exams(title,description,min_rank_id,status,max_attempts,pass_percent,author_id) values($1,$2,$3,$4,$5,$6,$7) returning id', [b.title, b.description, b.minRankId, b.status, b.maxAttempts, b.passPercent, req.user.id])
    await saveQuestions(c, x.id, b.questions); await audit(c, { req, type: 'Avaliação', action: 'Criou avaliação', target: b.title }); return x })
  res.status(201).json(out) })
export const update = wrap(async (req, res) => { const id = idParam(req); const b = body.parse(req.body); await checkRank(req.user, 'avaliacoes', b.minRankId)
  await tx(async c => { await find((t, p) => c.query(t, p).then(r => r.rows), req.user, id, 'for update of e')
    await c.query('update exams set title=$1,description=$2,min_rank_id=$3,status=$4,max_attempts=$5,pass_percent=$6,updated_at=now() where id=$7', [b.title, b.description, b.minRankId, b.status, b.maxAttempts, b.passPercent, id])
    await saveQuestions(c, id, b.questions); await audit(c, { req, type: 'Avaliação', action: 'Editou avaliação', target: b.title, after: { status: b.status } }) })
  res.json({ ok: true }) })
// Exclusão lógica: o histórico de quem já respondeu continua.
export const remove = wrap(async (req, res) => { const e = await find(q, req.user, idParam(req)); await q('update exams set deleted_at=now() where id=$1', [e.id]); await audit(null, { req, type: 'Avaliação', action: 'Excluiu avaliação', target: e.title }); res.json({ ok: true }) })
export const answer = wrap(async (req, res) => { const id = idParam(req)
  const b = z.object({ answers: z.array(z.object({ questionId: z.number().int(), choice: z.number().int().min(0).max(5) })).min(1).max(60) }).parse(req.body)
  const out = await tx(async c => { const run = (t, p) => c.query(t, p).then(r => r.rows)
    const e = await find(run, req.user, id, 'for update of e') // o bloqueio impede envio em dobro
    if (e.status !== 'publicada') throw new AppError(409, 'Esta avaliação não está disponível para responder.')
    const [{ n }] = await run('select count(*)::int n from exam_attempts where exam_id=$1 and user_id=$2', [id, req.user.id])
    if (n >= e.max_attempts) throw new AppError(409, 'Você já usou todas as tentativas desta avaliação.')
    const qs = await run('select id,prompt,options,correct from exam_questions where exam_id=$1 order by position', [id])
    const given = new Map(b.answers.map(a => [a.questionId, a.choice]))
    if (given.size !== qs.length || qs.some(x => !given.has(x.id) || given.get(x.id) >= x.options.length)) throw new AppError(409, 'A avaliação mudou ou há questões sem resposta. Abra novamente.')
    const snapshot = qs.map(x => ({ prompt: x.prompt, options: x.options, correct: x.correct, choice: given.get(x.id) }))
    const score = snapshot.filter(x => x.choice === x.correct).length, total = qs.length, passed = score * 100 >= e.pass_percent * total
    await c.query('insert into exam_attempts(exam_id,user_id,answers,score,total,passed) values($1,$2,$3,$4,$5,$6)', [id, req.user.id, JSON.stringify(snapshot), score, total, passed])
    return { score, total, passed, left: e.max_attempts - n - 1 } })
  res.status(201).json(out) })
const ATT = 'a.id,e.title,u.nick,a.score,a.total,a.passed,a.created_at "date" from exam_attempts a join exams e on e.id=a.exam_id join users u on u.id=a.user_id'
export const history = wrap(async (req, res) => res.json(await q(`select ${ATT} where a.user_id=$1 order by a.created_at desc limit 200`, [req.user.id])))
export const results = wrap(async (req, res) => { const e = await find(q, req.user, idParam(req)); res.json(await q(`select ${ATT} where a.exam_id=$1 order by a.created_at desc limit 500`, [e.id])) })
export const attempt = wrap(async (req, res) => { const all = has(req.user, 'manage')
  const [a] = await q(`select a.answers,${ATT} where a.id=$1 and ($2::boolean or a.user_id=$3)`, [idParam(req), all, req.user.id]); if (!a) throw new AppError(404, 'Resultado não encontrado.')
  if (!all) a.answers = a.answers.map(({ correct, ...x }) => x) // quem respondeu revê as próprias marcações, sem gabarito
  res.json(a) })
