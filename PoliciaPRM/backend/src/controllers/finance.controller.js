import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam, like } from '../utils/http.js'; import { audit } from '../utils/log.js'; import { NICK_RE } from '../utils/habbo.js'

const PAGE_SIZE = 20
const CATEGORIES = ['pagamentos','eventos','premiacoes','mobis','outros']
// O banco roda em UTC: depois das 21h em Brasília, current_date já seria o dia seguinte.
const TODAY = "(now() at time zone 'America/Sao_Paulo')::date"
const PERIODS = {
  day: { start: `(${TODAY} - 13)::date`, end: `${TODAY}::date`, step: "interval '1 day'", shift: "interval '14 days'" },
  week: { start: `(date_trunc('week',${TODAY})::date - 77)`, end: `date_trunc('week',${TODAY})::date`, step: "interval '1 week'", shift: "interval '84 days'" },
  month: { start: `(date_trunc('month',${TODAY})-interval '11 months')::date`, end: `date_trunc('month',${TODAY})::date`, step: "interval '1 month'", shift: "interval '12 months'" }
}
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}, 'Data inválida.')
const noteSchema = z.string().trim().max(300).optional().default('')
const reasonSchema = z.string().trim().min(3, 'Explique o motivo da alteração.').max(300)
const buyerSchema = z.string().trim().min(1, 'Informe quem fez a compra.').max(30).regex(NICK_RE, 'Nickname Habbo inválido.')
const expenseFields = z.object({
  category: z.enum(CATEGORIES),
  buyerNick: buyerSchema,
  amountCents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  coins: z.number().int().min(0).max(2147483647),
  occurredOn: dateSchema,
  note: noteSchema
})
const expenseSchema = expenseFields.refine(value => value.amountCents > 0 || value.coins > 0, { message: 'Informe um valor em reais ou em câmbios.' })

const periodWhere = period => `occurred_on >= ${period.start} and occurred_on <= ${TODAY}`
const previousPeriodWhere = period => `occurred_on >= (${period.start} - ${period.shift})::date and occurred_on <= (${TODAY} - ${period.shift})::date`

export const summary = wrap(async (req, res) => {
  const { groupBy } = z.object({ groupBy: z.enum(['day','week','month']).default('month') }).parse(req.query)
  const period = PERIODS[groupBy]
  const current = periodWhere(period)
  const previous = previousPeriodWhere(period)
  const [totals] = await q(`select
      coalesce(sum(cash_cents) filter (where ${current}),0)::bigint "cashCents",
      coalesce(sum(coins) filter (where ${current}),0)::bigint coins,
      count(*) filter (where ${current})::int "expenseCount",
      round(coalesce(sum(cash_cents) filter (where ${current} and coins>0),0)::numeric * 1000 /
        nullif(sum(coins) filter (where ${current} and cash_cents>0),0))::bigint "averageCostPer1000Cents",
      coalesce(sum(cash_cents) filter (where ${previous}),0)::bigint "previousCashCents",
      coalesce(sum(coins) filter (where ${previous}),0)::bigint "previousCoins",
      count(*) filter (where ${previous})::int "previousExpenseCount",
      round(coalesce(sum(cash_cents) filter (where ${previous} and coins>0),0)::numeric * 1000 /
        nullif(sum(coins) filter (where ${previous} and cash_cents>0),0))::bigint "previousAverageCostPer1000Cents"
    from finance_expenses
    where cancelled_at is null and ((${current}) or (${previous}))`)
  const periods = await q(`with periods as (
      select generate_series(${period.start},${period.end},${period.step})::date period_start
    )
    select to_char(p.period_start,'YYYY-MM-DD') period,
      coalesce(sum(e.cash_cents),0)::bigint "cashCents",
      coalesce(sum(e.coins),0)::bigint coins
    from periods p left join finance_expenses e
      on e.occurred_on>=p.period_start and e.occurred_on<(p.period_start+${period.step})::date
      and e.cancelled_at is null
    group by p.period_start order by p.period_start`)
  const categories = await q(`select category,coalesce(sum(cash_cents),0)::bigint "cashCents",
      coalesce(sum(coins),0)::bigint coins
    from finance_expenses where ${current} and cancelled_at is null
    group by category order by sum(cash_cents) desc,category`)
  const people = await q(`select min(buyer_nick) "buyerNick",coalesce(sum(cash_cents),0)::bigint "cashCents",
      coalesce(sum(coins),0)::bigint coins,count(*)::int "expenseCount"
    from finance_expenses where ${current} and cancelled_at is null and buyer_nick is not null
    group by lower(buyer_nick) order by sum(cash_cents) desc,sum(coins) desc,lower(buyer_nick)`)
  const [{ unassignedExpenseCount }] = await q(`select count(*)::int "unassignedExpenseCount"
    from finance_expenses where ${current} and cancelled_at is null and buyer_nick is null`)
  const budgets = await q(`select b.category,b.cash_limit_cents "cashLimitCents",b.coin_limit "coinLimit",
      coalesce(a."cashSpent",0)::bigint "cashSpent",coalesce(a."coinsSpent",0)::bigint "coinsSpent"
    from finance_budgets b left join (
      select category,sum(cash_cents)::bigint "cashSpent",sum(coins)::bigint "coinsSpent"
      from finance_expenses
      where occurred_on>=date_trunc('month',${TODAY})::date and occurred_on<=${TODAY} and cancelled_at is null
      group by category
    ) a on a.category=b.category
    order by b.category`)
  const {
    previousCashCents, previousCoins, previousExpenseCount, previousAverageCostPer1000Cents,
    ...currentTotals
  } = totals
  res.json({
    groupBy,
    ...currentTotals,
    comparison: { cashCents: previousCashCents, coins: previousCoins, expenseCount: previousExpenseCount, averageCostPer1000Cents: previousAverageCostPer1000Cents },
    periods, categories, people, budgets, unassignedExpenseCount
  })
})

const expenseFilters = z.object({
  category: z.enum(CATEGORIES).optional(),
  buyer: z.string().trim().max(30).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1)
})
const expenseListQuery = `select e.id,e.category,e.buyer_nick "buyerNick",to_char(e.occurred_on,'YYYY-MM-DD') "occurredOn",
    e.cash_cents "cashCents",e.coins,e.note,a.nick "createdBy",e.created_at "createdAt",
    e.cancelled_at "cancelledAt",e.cancel_reason "cancelReason",c.nick "cancelledBy"
  from finance_expenses e
  left join users a on a.id=e.created_by
  left join users c on c.id=e.cancelled_by`

export const expenses = wrap(async (req, res) => {
  const filters = expenseFilters.parse(req.query)
  const buyerSearch = filters.buyer ? `%${like(filters.buyer)}%` : null
  const params = [filters.category ?? null, buyerSearch]
  const where = '($1::text is null or e.category=$1) and ($2::text is null or e.buyer_nick ilike $2)'
  const [{ total }] = await q(`select count(*)::int total from finance_expenses e where ${where}`, params)
  const items = await q(`${expenseListQuery}
    where ${where} order by e.occurred_on desc,e.id desc limit $3 offset $4`,
  [...params, PAGE_SIZE, (filters.page - 1) * PAGE_SIZE])
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), page: filters.page })
})

const selectedExport = z.object({
  groupBy: z.enum(['day','week','month']).default('month'),
  category: z.enum(CATEGORIES).optional(),
  buyer: z.string().trim().max(30).optional()
})
const csvCell = value => {
  const text = String(value ?? '')
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}
const csvMoney = cents => {
  const value = BigInt(cents || 0)
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}

export const exportExpenses = wrap(async (req, res) => {
  const filters = selectedExport.parse(req.query)
  const period = PERIODS[filters.groupBy]
  const buyerSearch = filters.buyer ? `%${like(filters.buyer)}%` : null
  const rows = await q(`${expenseListQuery}
    where e.occurred_on >= ${period.start} and e.occurred_on <= ${TODAY}
      and e.cancelled_at is null
      and ($1::text is null or e.category=$1) and ($2::text is null or e.buyer_nick ilike $2)
    order by e.occurred_on desc,e.id desc`, [filters.category ?? null, buyerSearch])
  const header = ['Data','Motivo','Comprador','Valor em reais','Câmbios','Observação','Registrado por']
  const lines = rows.map(row => [
    row.occurredOn, row.category, row.buyerNick, csvMoney(row.cashCents), row.coins, row.note, row.createdBy
  ].map(csvCell).join(','))
  const date = new Date().toISOString().slice(0, 10)
  res.set('Content-Type', 'text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="finance-${filters.groupBy}-${date}.csv"`)
    .send(`\uFEFF${[header.map(csvCell).join(','), ...lines].join('\r\n')}`)
})

export const createExpense = wrap(async (req, res) => {
  const body = expenseSchema.parse(req.body)
  const expense = await tx(async c => {
    const { rows: [created] } = await c.query(`insert into finance_expenses(category,buyer_nick,occurred_on,cash_cents,coins,note,created_by)
      values($1,$2,$3,$4,$5,$6,$7) returning id`,
    [body.category, body.buyerNick, body.occurredOn, body.amountCents, body.coins, body.note, req.user.id])
    await audit(c, { req, type: 'Financeiro', action: 'Registrou despesa', target: body.buyerNick, after: { ...body, id: created.id } })
    return created
  })
  res.status(201).json(expense)
})

export const updateExpense = wrap(async (req, res) => {
  const id = idParam(req)
  const body = expenseFields.extend({ reason: reasonSchema })
    .refine(value => value.amountCents > 0 || value.coins > 0, { message: 'Informe um valor em reais ou em câmbios.' })
    .parse(req.body)
  await tx(async c => {
    const { rows: [before] } = await c.query('select * from finance_expenses where id=$1 for update', [id])
    if (!before) throw new AppError(404, 'Despesa não encontrada.')
    if (before.cancelled_at) throw new AppError(409, 'Não é possível editar um lançamento cancelado.')
    await c.query(`update finance_expenses
      set category=$1,buyer_nick=$2,occurred_on=$3,cash_cents=$4,coins=$5,note=$6
      where id=$7`,
    [body.category, body.buyerNick, body.occurredOn, body.amountCents, body.coins, body.note, id])
    await audit(c, {
      req, type: 'Financeiro', action: 'Corrigiu despesa', target: body.buyerNick,
      before: { category: before.category, buyerNick: before.buyer_nick, occurredOn: before.occurred_on instanceof Date ? before.occurred_on.toISOString().slice(0, 10) : before.occurred_on, amountCents: before.cash_cents, coins: before.coins, note: before.note },
      after: { ...body, id }
    })
  })
  res.json({ ok: true })
})

export const cancelExpense = wrap(async (req, res) => {
  const id = idParam(req)
  const { reason } = z.object({ reason: reasonSchema }).parse(req.body)
  await tx(async c => {
    const { rows: [before] } = await c.query('select * from finance_expenses where id=$1 for update', [id])
    if (!before) throw new AppError(404, 'Despesa não encontrada.')
    if (before.cancelled_at) throw new AppError(409, 'Este lançamento já foi cancelado.')
    await c.query('update finance_expenses set cancelled_at=now(),cancelled_by=$1,cancel_reason=$2 where id=$3', [req.user.id, reason, id])
    await audit(c, {
      req, type: 'Financeiro', action: 'Cancelou despesa', target: before.buyer_nick,
      before: { category: before.category, buyerNick: before.buyer_nick, amountCents: before.cash_cents, coins: before.coins },
      after: { id, reason }
    })
  })
  res.json({ ok: true })
})

const budgetSchema = z.object({
  category: z.enum(CATEGORIES),
  cashLimitCents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  coinLimit: z.number().int().min(0).max(2147483647)
})

export const updateBudgets = wrap(async (req, res) => {
  const { budgets } = z.object({
    budgets: z.array(budgetSchema).min(1).max(CATEGORIES.length)
      .refine(items => new Set(items.map(item => item.category)).size === items.length, 'Motivo duplicado.')
  }).parse(req.body)
  const result = await tx(async c => {
    const { rows: before } = await c.query('select category,cash_limit_cents "cashLimitCents",coin_limit "coinLimit" from finance_budgets order by category')
    for (const budget of budgets) {
      if (budget.cashLimitCents === 0 && budget.coinLimit === 0) {
        await c.query('delete from finance_budgets where category=$1', [budget.category])
      } else {
        await c.query(`insert into finance_budgets(category,cash_limit_cents,coin_limit,updated_by,updated_at)
          values($1,$2,$3,$4,now()) on conflict(category) do update
          set cash_limit_cents=excluded.cash_limit_cents,coin_limit=excluded.coin_limit,updated_by=excluded.updated_by,updated_at=now()`,
        [budget.category, budget.cashLimitCents, budget.coinLimit, req.user.id])
      }
    }
    const { rows: after } = await c.query('select category,cash_limit_cents "cashLimitCents",coin_limit "coinLimit" from finance_budgets order by category')
    await audit(c, { req, type: 'Financeiro', action: 'Atualizou limites mensais', target: 'Orçamento mensal', before, after })
    return after
  })
  res.json({ budgets: result })
})
