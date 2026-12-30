import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, like, idParam } from '../utils/http.js'; import { audit, notify } from '../utils/log.js'; import { getHabboUser, NICK_RE } from '../utils/habbo.js'; import { ensureProfile, isBlacklisted } from '../utils/profile.js'
export const KINDS = ['promocoes', 'rebaixamentos', 'advertencias', 'contratos', 'demissoes', 'lista-negra', 'vendas-cargos']
const LABEL = { promocoes: 'Promoção', rebaixamentos: 'Rebaixamento', advertencias: 'Advertência', contratos: 'Contrato', demissoes: 'Demissão', 'lista-negra': 'Exoneração', 'vendas-cargos': 'Venda de cargo' }
const nick = z.string().trim().regex(NICK_RE, 'Nickname inválido.'); const comment = z.string().trim().min(3, 'Escreva uma justificativa.').max(500)
const rank = z.string().trim().min(1, 'Escolha a patente.').max(40)
const S = { promocoes: z.object({ nick, rank, comment }), rebaixamentos: z.object({ nick, rank, comment }), advertencias: z.object({ nick, type: z.enum(['Verbal', 'Escrita', 'Grave']), comment }), contratos: z.object({ nick, rank, comment }),
  demissoes: z.object({ nick, comment }), 'lista-negra': z.object({ nick, comment }), 'vendas-cargos': z.object({ nick, name: z.string().trim().min(2).max(60), role: z.string().trim().min(2).max(40), price: z.string().trim().min(1).max(30), comment }) }
const rankByName = async (c, name) => { const { rows: [r] } = await c.query('select id,name,sort_order from ranks where name=$1', [name]); if (!r) throw new AppError(400, 'Patente inválida.'); return r }
// Perfil de carreira: o militar pode ser alvo mesmo sem conta (contratado com cadastro pendente), desde que tenha contrato ativo.
const CAREER = ['ativo', 'suspenso', 'pendente']
const target = async (c, n, ok = ['ativo', 'suspenso']) => { const { rows: [t] } = await c.query('select u.id,u.nick,u.status,u.rank_id,u.password_hash is null "semSenha",rk.name rank,rk.sort_order from users u left join ranks rk on rk.id=u.rank_id where u.nick=$1 for update of u', [n]); if (!t) throw new AppError(404, 'Militar não encontrado.')
  t.profileOnly = t.semSenha && ['pendente', 'sem_conta'].includes(t.status) // perfil sem conta: pode receber qualquer registro
  if (t.profileOnly) return t
  if (!ok.includes(t.status)) throw new AppError(409, ({ pendente: 'Esse cadastro ainda não foi aprovado.', recusado: 'Esse cadastro foi recusado.', desligado: 'Essa pessoa foi desligada da corporação.', bloqueado: 'O acesso dessa pessoa está bloqueado.', sem_conta: 'Essa pessoa ainda não tem cadastro no System.' })[t.status] ?? 'Militar não encontrado.')
  if (t.status === 'pendente' && !(await c.query("select 1 from operations where target_user_id=$1 and kind='contratos' and annulled_at is null", [t.id])).rowCount) throw new AppError(409, 'Esse cadastro ainda não foi aprovado.'); return t }
// Regra de hierarquia: ninguém age sobre si mesmo, e só age sobre patente inferior (a Administração Máxima é exceção).
const superior = (a, t) => { if (a.id === t.id) throw new AppError(403, 'Você não pode aplicar operações em si mesmo.'); const civil = (t.profileOnly || t.semSenha) && t.sort_order == null; if (!a.isSuper && !civil && !(a.rank_order != null && t.sort_order != null && a.rank_order > t.sort_order)) throw new AppError(403, 'Você só pode agir sobre militares de patente inferior à sua.') }
const capRank = (a, nr) => { if (!a.isSuper && (a.rank_order == null || nr.sort_order >= a.rank_order)) throw new AppError(403, 'Você não pode atribuir uma patente igual ou maior que a sua.') }
export const create = wrap(async (req, res) => {
  const kind = req.params.kind; if (!KINDS.includes(kind)) throw new AppError(404, 'Operação inexistente.')
  if (!req.user.permissions.includes(['demissoes', 'lista-negra'].includes(kind) ? 'hr.dismiss' : 'hr.operations')) throw new AppError(403, 'Você não tem permissão para isso.')
  const b = S[kind].parse(req.body); const a = req.user; const [known] = await q('select 1 from users where nick=$1', [b.nick])
  const habbo = !known || ['contratos', 'lista-negra'].includes(kind) ? await getHabboUser(b.nick) : null // consulta externa antes da transação
  // Exoneração aceita registrar mesmo se o Habbo não responder (entra só o nick); o resto precisa identificar a pessoa.
  if (!habbo && (kind === 'contratos' || (!known && kind !== 'lista-negra'))) throw new AppError(404, 'Não encontramos esse nickname no Habbo.')
  const rec = await tx(async c => {
    let t = null, detail, extra = {}, label = null, msg = null, fromRank = null, toRank = null, nickAlvo = b.nick, perfilCriado = false
    // Militar que ainda não está no System: o perfil nasce junto com o registro (se algo falhar adiante, a transação desfaz tudo).
    if (!known && habbo && kind !== 'contratos') {
      if (kind !== 'lista-negra' && await isBlacklisted(c, b.nick, habbo.uniqueId)) throw new AppError(403, 'Esse nickname está na lista de Exonerados.')
      const p = await ensureProfile(c, habbo, b.nick); nickAlvo = p.nick; perfilCriado = p.created
    }
    if (kind === 'promocoes' || kind === 'rebaixamentos') { t = await target(c, nickAlvo, CAREER); superior(a, t); const nr = await rankByName(c, b.rank); const up = kind === 'promocoes'
      const semPatente = t.sort_order == null
      if (semPatente && !t.semSenha) throw new AppError(409, 'O militar ainda não tem patente.')
      if (!semPatente && (up ? nr.sort_order <= t.sort_order : nr.sort_order >= t.sort_order)) throw new AppError(400, up ? 'A nova patente precisa ser maior que a atual.' : 'A nova patente precisa ser menor que a atual.')
      if (up || semPatente) capRank(a, nr); await c.query('update users set rank_id=$1,updated_at=now() where id=$2', [nr.id, t.id]); fromRank = t.rank_id; toRank = nr.id; detail = `${t.rank ?? 'Sem patente'} → ${nr.name}`; label = nr.name; msg = up ? `Você foi promovido a ${nr.name}.` : `Você foi rebaixado para ${nr.name}.` }
    else if (kind === 'advertencias') { t = await target(c, nickAlvo, CAREER); superior(a, t); detail = `Advertência ${b.type.toLowerCase()}`; extra = { Tipo: b.type }; label = t.rank; msg = 'Você recebeu uma advertência.' }
    else if (kind === 'demissoes') { t = await target(c, nickAlvo); superior(a, t); await c.query("update users set status='desligado',status_reason=$1,status_changed_at=now(),status_changed_by=$2,token_version=token_version+1,updated_at=now() where id=$3", [b.comment, a.id, t.id]); await c.query('delete from user_divisions where user_id=$1', [t.id]); detail = 'Demissão com bloqueio de acesso'; label = t.rank }
    else if (kind === 'lista-negra') { const { rows: [x] } = await c.query('select u.id,u.nick,u.status,u.password_hash is null "semSenha",rk.name rank,rk.sort_order from users u left join ranks rk on rk.id=u.rank_id where u.nick=$1 for update of u', [nickAlvo])
      if (x) { superior(a, x); await c.query("update users set status='bloqueado',status_reason=$1,status_changed_at=now(),status_changed_by=$2,token_version=token_version+1,updated_at=now() where id=$3", [b.comment, a.id, x.id]); t = x }
      await c.query('insert into blacklist(nick,habbo_unique_id,reason,created_by) values($1,$2,$3,$4) on conflict (nick) do update set active=true,reason=excluded.reason', [b.nick, habbo?.uniqueId ?? null, b.comment, a.id]); detail = 'Exoneração'; label = t?.rank ?? 'Civil' }
    else if (kind === 'contratos') { const { rows: found } = await c.query('select id,nick,status from users where nick=$1 or habbo_unique_id=$2 for update', [b.nick, habbo.uniqueId]); const ex = found[0]
      if (found.length > 1 || (ex && !['pendente', 'sem_conta'].includes(ex.status))) throw new AppError(409, 'Esse nickname já tem cadastro.') // quem já tem perfil pendente (com ou sem conta) ainda pode ser contratado
      const bl = await c.query('select 1 from blacklist where active and (nick=$1 or habbo_unique_id=$2)', [b.nick, habbo.uniqueId]); if (bl.rowCount) throw new AppError(403, 'Esse nickname está na lista de Exonerados.')
      const open = await c.query("select 1 from operations o left join users u on u.id=o.target_user_id where o.kind='contratos' and o.annulled_at is null and o.target_habbo_id=$1 and (o.target_user_id is null or u.status='pendente')", [habbo.uniqueId]); if (open.rowCount) throw new AppError(409, 'Já existe um contrato ativo para essa pessoa. Anule-o antes de registrar outro.')
      const nr = await rankByName(c, b.rank); capRank(a, nr)
      // A contratação NUNCA cria conta: cria (ou reaproveita) o perfil de militar PENDENTE, sem senha, identificado pelo Habbo ID.
      // O cadastro futuro da pessoa se liga a este mesmo perfil, e a aprovação só muda o status para 'ativo'.
      if (ex) await c.query("update users set rank_id=$1,status='pendente',updated_at=now() where id=$2", [nr.id, ex.id]) // 'sem_conta' (perfil sem login) também vira pendente
      const profile = ex ?? (await c.query("insert into users(nick,habbo_unique_id,password_hash,status,rank_id) values($1,$2,null,'pendente',$3) returning id,nick,status", [habbo.name, habbo.uniqueId, nr.id])).rows[0]
      if (!ex) await c.query('update lesson_attendees set user_id=$1 where user_id is null and nick=$2', [profile.id, profile.nick]) // aulas que a pessoa já assistiu (registradas só pelo nick) passam a ficar ligadas ao perfil
      t = { id: profile.id, nick: profile.nick, status: 'pendente' }; toRank = nr.id; detail = `Contratado como ${nr.name}`; extra = { 'Patente inicial': nr.name }; label = 'Civil'
      msg = `Você foi contratado como ${nr.name}. Quando seu cadastro for aprovado, você entra com essa patente.` }
    else { // vendas-cargos: só para quem já é do System; a patente escolhida na postagem passa a valer na hora
      t = await target(c, nickAlvo, ['ativo']); superior(a, t); const nr = await rankByName(c, b.role); capRank(a, nr)
      if (t.rank_id === nr.id) throw new AppError(400, 'O militar já tem esse cargo.')
      await c.query('update users set rank_id=$1,updated_at=now() where id=$2', [nr.id, t.id]); fromRank = t.rank_id; toRank = nr.id
      detail = `Cargo vendido: ${t.rank ?? 'Sem patente'} → ${nr.name}`; extra = { Nome: b.name, Preço: b.price }; label = nr.name; msg = `Seu cargo foi alterado para ${nr.name} (venda de cargo).` }
    const { rows: [o] } = await c.query('insert into operations(kind,target_user_id,target_nick,target_habbo_id,target_rank_label,detail,comment,extra,created_by,from_rank_id,to_rank_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id,created_at', [kind, t?.id ?? null, t?.nick ?? b.nick, habbo?.uniqueId ?? null, label, detail, b.comment, JSON.stringify(extra), a.id, fromRank, toRank])
    await audit(c, { req, type: LABEL[kind], action: `Registrou ${LABEL[kind].toLowerCase()}`, target: t?.nick ?? b.nick, before: t ? { rank: t.rank, status: t.status } : null, after: { detail } })
    if (t && msg) await notify(c, t.id, msg, '/militares/' + encodeURIComponent(t.nick)); return { ...o, perfilCriado: perfilCriado || (kind === 'contratos' && !known) } })
  res.status(201).json({ id: rec.id, at: rec.created_at, perfilCriado: rec.perfilCriado })
})
export const list = wrap(async (req, res) => { const kind = req.params.kind; if (!KINDS.includes(kind)) throw new AppError(404, 'Operação inexistente.')
  const s = z.object({ q: z.string().max(40).optional(), month: z.string().regex(/^\d{4}-\d{2}$/).optional(), page: z.coerce.number().int().min(1).default(1) }).parse(req.query)
  res.json(await q(`select o.id,o.kind,coalesce(tu.nick::text,o.target_nick::text) target,coalesce(o.target_rank_label,'Civil') rank,o.detail,o.comment,a.nick "by",o.created_at "at",o.extra,o.annulled_at "annulledAt",o.annul_reason "annulReason"
    from operations o join users a on a.id=o.created_by left join users tu on tu.id=o.target_user_id
    where o.kind=$1 and ($2::text is null or coalesce(tu.nick::text,o.target_nick::text) ilike $2 or o.comment ilike $2) and ($4::text is null or to_char(o.created_at,'YYYY-MM')=$4) order by o.created_at desc limit 20 offset $3`,
    [kind, s.q ? `%${like(s.q)}%` : null, (s.page - 1) * 20, s.month ?? null])) })

// Anulação: só a Administração Máxima. Desfaz o efeito quando dá (patente, demissão, lista negra) e deixa tudo registrado. Nunca apaga a operação.
export const annul = wrap(async (req, res) => {
  const id = idParam(req); const b = z.object({ reason: z.string().trim().min(3, 'Explique o motivo da anulação.').max(300) }).parse(req.body); const notes = []
  await tx(async c => {
    const { rows: [o] } = await c.query('select * from operations where id=$1 for update', [id]); if (!o) throw new AppError(404, 'Operação não encontrada.'); if (o.annulled_at) throw new AppError(409, 'Esta operação já foi anulada.')
    let t = null; if (o.target_user_id) t = (await c.query('select id,nick,status,rank_id,status_reason from users where id=$1 for update', [o.target_user_id])).rows[0]
    if (t && (o.kind === 'promocoes' || o.kind === 'rebaixamentos' || o.kind === 'vendas-cargos')) { if (t.rank_id !== o.to_rank_id) throw new AppError(409, 'A patente do militar mudou depois desta operação. Anule primeiro as operações mais recentes.'); await c.query('update users set rank_id=$1,updated_at=now() where id=$2', [o.from_rank_id, t.id]) }
    if (t && o.kind === 'demissoes' && t.status === 'desligado') { await c.query("update users set status=case when password_hash is null then 'pendente' else 'ativo' end,status_reason=null,status_changed_at=now(),status_changed_by=$1,token_version=token_version+1,updated_at=now() where id=$2", [req.user.id, t.id]); notes.push('A demissão foi desfeita. Se a pessoa tinha divisão, coloque-a de volta.') }
    if (o.kind === 'contratos' && t && t.status !== 'pendente') notes.push('O contrato foi anulado, mas a patente que a pessoa já recebeu continua. Ajuste com uma promoção ou rebaixamento, se precisar.')
    if (o.kind === 'contratos' && t && t.status === 'pendente' && t.rank_id === o.to_rank_id) await c.query('update users set rank_id=null,updated_at=now() where id=$1', [t.id]) // perfil ainda pendente: a patente do contrato sai junto
    if (o.kind === 'lista-negra') { await c.query('update blacklist set active=false where nick=$1 or habbo_unique_id=$2', [o.target_nick, o.target_habbo_id]); if (t && t.status === 'bloqueado' && t.status_reason === o.comment) await c.query("update users set status=case when password_hash is null then 'pendente' else 'ativo' end,status_reason=null,status_changed_at=now(),status_changed_by=$1,token_version=token_version+1,updated_at=now() where id=$2", [req.user.id, t.id]); else if (t) notes.push('A conta continua bloqueada por outro motivo.') }
    await c.query('update operations set annulled_at=now(),annulled_by=$1,annul_reason=$2 where id=$3', [req.user.id, b.reason, id])
    await audit(c, { req, type: 'Anulação', action: `Anulou ${LABEL[o.kind].toLowerCase()}`, target: o.target_nick, before: { detail: o.detail }, after: { motivo: b.reason } })
    if (t) await notify(c, t.id, 'Uma operação registrada sobre você foi anulada.', '/militares/' + encodeURIComponent(t.nick)) })
  res.json({ ok: true, notes })
})
