import { q } from '../config/database.js'; import { wrap } from '../utils/http.js'; import { hiredPending, pendingProfile } from '../utils/military.js'
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']; const LEAVE_END = "decided_at+make_interval(days=>(payload->>'days')::int)"
export const stats = wrap(async (req, res) => {
  // "total" usa a mesma regra da página Militares (ativos, suspensos, contratados pendentes) + desligados e bloqueados; cadastro solto sem contrato nem registro não é militar.
  const [k] = await q(`select count(*) filter (where u.status in ('ativo','suspenso','desligado','bloqueado') or ${pendingProfile('u')})::int total,count(*) filter (where u.status='ativo')::int ativos,count(*) filter (where u.status='desligado')::int desligados,count(*) filter (where u.status='pendente' and u.habbo_verified_at is not null)::int cadastros,count(*) filter (where ${hiredPending('u')})::int "contratadosPendentes" from users u where u.status<>'recusado'`)
  const ops = Object.fromEntries((await q('select kind,count(*)::int n from operations where annulled_at is null group by kind')).map(r => [r.kind, r.n]))
  const [{ n: rq }] = await q("select count(*)::int n from requests where status='pendente'"); const [{ n: emAval }] = await q(`select count(distinct user_id)::int n from requests where type='aval' and status='aprovado' and ${LEAVE_END}>now()`)
  const [{ n: aulas }] = await q('select count(*)::int n from lesson_records where annulled_at is null')
  const now = new Date(); const keys = Array.from({ length: 6 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MES[d.getMonth()] } })
  const per = async kind => { const rows = await q("select to_char(created_at,'YYYY-MM') m,count(*)::int n from operations where kind=$1 and annulled_at is null group by 1", [kind]); return keys.map(x => rows.find(r => r.m === x.key)?.n ?? 0) }
  const lrows = await q("select to_char(taught_at,'YYYY-MM') m,count(*)::int n from lesson_records where annulled_at is null group by 1")
  const joins = await q("select to_char(approved_at,'YYYY-MM') m,count(*)::int n from users where approved_at is not null group by 1 order by 1")
  let acc = 0; const growth = []; for (const j of joins) { acc += j.n; const i = keys.findIndex(x => x.key === j.m); if (i >= 0) growth[i] = acc }
  let last = joins.filter(j => j.m < keys[0].key).reduce((s, j) => s + j.n, 0); const g = keys.map((x, i) => { last = growth[i] ?? last; return last })
  const byDivision = (await q("select d.slug,d.name,count(*)::int n from user_divisions ud join divisions d on d.id=ud.division_id join users u on u.id=ud.user_id where u.status in ('ativo','suspenso') group by d.slug,d.name order by n desc")).map(r => [r.name, r.n, r.slug])
  const byLesson = (await q('select l.id,l.name,count(*)::int n from lesson_records r join lessons l on l.id=r.lesson_id where r.annulled_at is null group by l.id,l.name order by n desc limit 8')).map(r => [r.name, r.n, r.id])
  const activities = await q("select o.kind,coalesce(tu.nick::text,o.target_nick::text) target,a.nick \"by\",o.detail text,o.created_at \"at\" from operations o join users a on a.id=o.created_by left join users tu on tu.id=o.target_user_id where o.annulled_at is null order by o.created_at desc limit 8")
  res.json({ ...k, promocoes: ops.promocoes ?? 0, demissoes: ops.demissoes ?? 0, advertencias: ops.advertencias ?? 0, solicitacoes: k.cadastros + rq, emAval, aulas, months: keys.map(x => x.label), monthKeys: keys.map(x => x.key), growth: g,
    promos: await per('promocoes'), fires: await per('demissoes'), lessonsMonthly: keys.map(x => lrows.find(r => r.m === x.key)?.n ?? 0), byDivision, byLesson, activities })
})
