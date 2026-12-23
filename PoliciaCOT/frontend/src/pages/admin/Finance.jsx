import { useState } from 'react'
import { CircleDollarSign, Coins, Download, Info, Pencil, Plus, Receipt, ShoppingCart, Wallet } from 'lucide-react'
import { Avatar, Button, Empty, Field, Modal, PageHeader, Pagination, Select, Tabs, useToast } from '../../components/ui/index.js'
import AsyncView from '../../components/AsyncView.jsx'
import { BarChart } from '../../components/Charts.jsx'
import { useApi, useDebounced } from '../../hooks/useApi.js'
import { api, downloadFile } from '../../services/api.js'

const CATEGORIES = [
  { id: 'pagamentos', label: 'Pagamentos' },
  { id: 'eventos', label: 'Eventos' },
  { id: 'premiacoes', label: 'Premiações' },
  { id: 'mobis', label: 'Mobis e decoração' },
  { id: 'outros', label: 'Outros' }
]

const GROUPS = [
  { id: 'day', label: 'Por dia' },
  { id: 'week', label: 'Por semana' },
  { id: 'month', label: 'Por mês' }
]

const NICK_RE = /^[A-Za-z0-9._=?!@:,-]{1,30}$/

const money = cents => Number.isFinite(Number(cents))
  ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(cents) / 100)
  : '—'

const count = value => new Intl.NumberFormat('pt-BR').format(Number(value) || 0)
const categoryLabel = value => CATEGORIES.find(category => category.id === value)?.label || value

function parseCents(value) {
  const text = value.trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null

  const [whole, fraction = ''] = text.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))

  return Number.isSafeInteger(cents) ? cents : null
}

function centsInput(value) {
  return value ? (Number(value) / 100).toFixed(2).replace('.', ',') : ''
}

/**
 * Converte datas da API para uma data local válida.
 * Aceita YYYY-MM-DD, ISO completo, instância de Date ou timestamp numérico.
 * Retorna null quando a data está ausente ou inválida.
 */
function localDate(value) {
  if (value == null || value === '') return null

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate())
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime())
      ? null
      : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
  }

  const normalized = String(value).trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null

  const [year, month, day] = normalized.split('-').map(Number)
  const date = new Date(year, month - 1, day)

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }

  return date
}

function dateInputValue(value) {
  const date = localDate(value)
  if (!date) return today()

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function periodLabel(value, groupBy) {
  const date = localDate(value)
  if (!date) return '—'

  if (groupBy === 'month') {
    return date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
  }

  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`
}

// Ano sob o primeiro mês e sob cada janeiro.
function periodYear(value, groupBy, index) {
  const date = localDate(value)
  if (!date || groupBy !== 'month') return ''
  return index === 0 || date.getMonth() === 0 ? String(date.getFullYear()) : ''
}

// Texto completo mostrado ao passar o mouse ou focar a barra.
function periodTip(value, groupBy) {
  const date = localDate(value)
  if (!date) return '—'

  if (groupBy === 'month') {
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  }

  if (groupBy === 'week') {
    const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 6)
    return `${periodLabel(value, 'day')} a ${periodLabel(end, 'day')}`
  }

  return date.toLocaleDateString('pt-BR')
}

function formatDate(value) {
  const date = localDate(value)
  return date ? date.toLocaleDateString('pt-BR') : '—'
}

const periodDescription = {
  day: 'Últimos 14 dias',
  week: 'Últimas 12 semanas',
  month: 'Últimos 12 meses'
}

const comparisonDescription = {
  day: 'vs. 14 dias anteriores',
  week: 'vs. 12 semanas anteriores',
  month: 'vs. 12 meses anteriores'
}

function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function Change({ current, previous, label }) {
  if (current == null || previous == null) {
    return <span className="finance-delta neutral">Sem base comparável</span>
  }

  const now = Number(current) || 0
  const before = Number(previous) || 0

  if (before === 0) {
    return (
      <span className={`finance-delta ${now === 0 ? 'neutral' : 'up'}`}>
        {now === 0 ? 'Sem gastos nos períodos' : `Novo gasto ${label}`}
      </span>
    )
  }

  const delta = (now - before) / before * 100

  const text = `${delta > 0 ? '+' : ''}${new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 1
  }).format(delta)}% ${label}`

  return (
    <span className={`finance-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral'}`}>
      {text}
    </span>
  )
}

function BudgetLine({ label, spent, limit, formatter }) {
  const total = Number(limit) || 0
  if (!total) return null

  const used = Number(spent) || 0
  const percent = used / total * 100

  const status = percent > 100
    ? 'Limite ultrapassado'
    : percent >= 100
      ? 'Limite atingido'
      : percent >= 80
        ? 'Atenção: perto do limite'
        : null

  return (
    <div className="finance-budget-line">
      <div className="row between">
        <span>{label}</span>
        <strong>{formatter(used)} / {formatter(total)}</strong>
      </div>

      <div
        className={`finance-budget-track ${percent >= 100 ? 'over' : ''}`}
        role="progressbar"
        aria-label={`${label}: ${formatter(used)} de ${formatter(total)}`}
        aria-valuemin="0"
        aria-valuemax={total}
        aria-valuenow={Math.min(used, total)}
      >
        <span style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      </div>

      {status && (
        <span className={`finance-budget-status ${percent >= 100 ? 'over' : ''}`}>
          {status}
        </span>
      )}
    </div>
  )
}

function BudgetPanel({ budgets, onEdit }) {
  return (
    <section className="card finance-budgets">
      <div className="row between finance-section-head">
        <div>
          <h2>Limites mensais</h2>
          <p className="meta">Gastos deste mês comparados aos limites por motivo.</p>
        </div>

        <Button icon={Wallet} onClick={onEdit}>
          {budgets.length ? 'Editar limites' : 'Definir limites'}
        </Button>
      </div>

      {budgets.length
        ? (
          <div className="finance-budget-list">
            {budgets.map(item => (
              <article className="finance-budget-item" key={item.category}>
                <strong>{categoryLabel(item.category)}</strong>

                <BudgetLine
                  label="Reais"
                  spent={item.cashSpent}
                  limit={item.cashLimitCents}
                  formatter={money}
                />

                <BudgetLine
                  label="Câmbios"
                  spent={item.coinsSpent}
                  limit={item.coinLimit}
                  formatter={count}
                />
              </article>
            ))}
          </div>
        )
        : (
          <p className="meta">
            Nenhum limite definido. O orçamento é opcional e não representa o saldo do baú.
          </p>
        )}
    </section>
  )
}

export default function Finance() {
  const toast = useToast()

  const [groupBy, setGroupBy] = useState('month')
  const [category, setCategory] = useState('all')
  const [buyerFilter, setBuyerFilter] = useState('')
  const [page, setPage] = useState(1)
  const [expenseDialog, setExpenseDialog] = useState(null)
  const [cancelTarget, setCancelTarget] = useState(null)
  const [budgetDialog, setBudgetDialog] = useState(false)
  const [exporting, setExporting] = useState(false)

  const debouncedBuyer = useDebounced(buyerFilter.trim())

  const summaryApi = useApi(`/finance/summary?groupBy=${groupBy}`)

  const expenseQuery = new URLSearchParams({ page: String(page) })
  if (category !== 'all') expenseQuery.set('category', category)
  if (debouncedBuyer) expenseQuery.set('buyer', debouncedBuyer)

  const expensesApi = useApi(`/finance/expenses?${expenseQuery.toString()}`)

  const summary = summaryApi.data?.groupBy === groupBy
    ? summaryApi.data
    : null

  const saved = () => {
    setExpenseDialog(null)
    setCancelTarget(null)
    setBudgetDialog(false)

    summaryApi.reload()

    if (page === 1) {
      expensesApi.reload()
    } else {
      setPage(1)
    }
  }

  const exportCsv = async () => {
    const query = new URLSearchParams({ groupBy })
    if (category !== 'all') query.set('category', category)
    if (buyerFilter.trim()) query.set('buyer', buyerFilter.trim())

    setExporting(true)

    try {
      await downloadFile(
        `/finance/expenses/export?${query.toString()}`,
        `finance-${groupBy}-${today()}.csv`
      )
      toast('CSV exportado.')
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setExporting(false)
    }
  }

  const totalCash = Number(summary?.cashCents) || 0
  const totalCoins = Number(summary?.coins) || 0

  const categories = summary?.categories || []
  const people = summary?.people || []
  const budgets = summary?.budgets || []

  const maxCategoryCash = Math.max(
    1,
    ...categories.map(item => Number(item.cashCents) || 0)
  )

  return (
    <>
      <PageHeader
        title="Finanças"
        desc="Entenda quanto a corporação investe em câmbios e outras despesas."
        actions={
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => setExpenseDialog({ mode: 'create', expense: null })}
          >
            Registrar gasto
          </Button>
        }
      />

      <div className="note finance-note">
        <Info size={18} />
        <span>
          Registre cada compra ou verba uma vez, identificando quem comprou.
          O baú controla o saldo e faz os pagamentos; não é necessário anotar cada membro.
        </span>
      </div>

      <Tabs tabs={GROUPS} value={groupBy} onChange={setGroupBy} />

      <AsyncView
        loading={summaryApi.loading && !summary}
        error={summaryApi.error}
        reload={summaryApi.reload}
      >
        {summary && (
          <div key={groupBy}>
            <p className="meta finance-period-label">
              {periodDescription[groupBy]}
            </p>

            <div className="kpis finance-kpis">
              <article className="card kpi">
                <span className="ic"><CircleDollarSign size={20} /></span>
                <div>
                  <b>{money(totalCash)}</b>
                  <span className="meta">Gasto em reais</span>
                  <Change
                    current={summary.cashCents}
                    previous={summary.comparison?.cashCents}
                    label={comparisonDescription[groupBy]}
                  />
                </div>
              </article>

              <article className="card kpi">
                <span className="ic"><Coins size={20} /></span>
                <div>
                  <b>{count(totalCoins)}</b>
                  <span className="meta">Câmbios comprados/depositados</span>
                  <Change
                    current={summary.coins}
                    previous={summary.comparison?.coins}
                    label={comparisonDescription[groupBy]}
                  />
                </div>
              </article>

              <article className="card kpi">
                <span className="ic"><ShoppingCart size={20} /></span>
                <div>
                  <b>
                    {summary.averageCostPer1000Cents == null
                      ? '—'
                      : money(summary.averageCostPer1000Cents)}
                  </b>
                  <span className="meta">Custo médio por 1.000 câmbios</span>
                  <Change
                    current={summary.averageCostPer1000Cents}
                    previous={summary.comparison?.averageCostPer1000Cents}
                    label={comparisonDescription[groupBy]}
                  />
                </div>
              </article>

              <article className="card kpi">
                <span className="ic"><Receipt size={20} /></span>
                <div>
                  <b>{count(summary.expenseCount)}</b>
                  <span className="meta">Compras e despesas</span>
                  <Change
                    current={summary.expenseCount}
                    previous={summary.comparison?.expenseCount}
                    label={comparisonDescription[groupBy]}
                  />
                </div>
              </article>
            </div>

            <BudgetPanel
              budgets={budgets}
              onEdit={() => setBudgetDialog(true)}
            />

            <div className="grid2 finance-charts">
              <section className="card">
                <h2>Gastos em reais</h2>
                <p className="meta finance-chart-desc">{periodDescription[groupBy]}</p>

                <BarChart
                  color="var(--secondary)"
                  labels={(summary.periods || []).map(item => periodLabel(item.period, groupBy))}
                  values={(summary.periods || []).map(item => Number(item.cashCents) / 100 || 0)}
                  maxAxisLabels={groupBy === 'month' ? 12 : 7}
                  subLabels={(summary.periods || []).map((item, index) => periodYear(item.period, groupBy, index))}
                  tips={(summary.periods || []).map(item => `${periodTip(item.period, groupBy)}: ${money(item.cashCents)}`)}
                  formatValue={value => money(value * 100)}
                  hideZeros
                  emptyText="Sem gastos neste período."
                />
              </section>

              <section className="card">
                <h2>Câmbios depositados</h2>
                <p className="meta finance-chart-desc">{periodDescription[groupBy]}</p>

                <BarChart
                  labels={(summary.periods || []).map(item => periodLabel(item.period, groupBy))}
                  values={(summary.periods || []).map(item => Number(item.coins) || 0)}
                  color="var(--secondary)"
                  maxAxisLabels={groupBy === 'month' ? 12 : 7}
                  subLabels={(summary.periods || []).map((item, index) => periodYear(item.period, groupBy, index))}
                  tips={(summary.periods || []).map(item => `${periodTip(item.period, groupBy)}: ${count(item.coins)} câmbios`)}
                  formatValue={count}
                  hideZeros
                  emptyText="Sem câmbios neste período."
                />
              </section>
            </div>

            <section className="card finance-categories">
              <h2>Gastos por motivo</h2>
              <p className="meta finance-chart-desc">{periodDescription[groupBy]}</p>

              {categories.length
                ? (
                  <div className="finance-category-list">
                    {categories.map(item => {
                      const cash = Number(item.cashCents) || 0
                      const width = cash > 0
                        ? Math.max(3, cash / maxCategoryCash * 100)
                        : 0

                      return (
                        <div className="finance-category" key={item.category}>
                          <div className="row between">
                            <div>
                              <strong>{categoryLabel(item.category)}</strong>
                              <div className="meta">{count(item.coins)} câmbios</div>
                            </div>

                            <strong>{money(cash)}</strong>
                          </div>

                          <div
                            className="finance-category-track"
                            role="img"
                            aria-label={`${categoryLabel(item.category)}: ${money(cash)}`}
                          >
                            <span style={{ width: `${width}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
                : (
                  <p className="meta">Ainda não há despesas nesse período.</p>
                )}
            </section>

            <section className="card finance-people">
              <h2>Totais por comprador</h2>
              <p className="meta finance-chart-desc">
                {periodDescription[groupBy]}. O avatar ajuda a identificar; o nick é a referência.
              </p>

              {people.length
                ? (
                  <div className="scroll-x">
                    <table className="tbl finance-people-table">
                      <thead>
                        <tr>
                          <th>Comprador</th>
                          <th>Total em reais</th>
                          <th>Câmbios</th>
                          <th>Compras</th>
                          <th />
                        </tr>
                      </thead>

                      <tbody>
                        {people.map(person => (
                          <tr key={person.buyerNick}>
                            <td>
                              <div className="finance-person-cell">
                                <Avatar nick={person.buyerNick} variant="full" />
                                <strong>{person.buyerNick}</strong>
                              </div>
                            </td>

                            <td>{money(person.cashCents)}</td>
                            <td>{count(person.coins)}</td>
                            <td>{count(person.expenseCount)}</td>

                            <td>
                              <Button
                                variant="ghost"
                                onClick={() => {
                                  setBuyerFilter(person.buyerNick)
                                  setPage(1)
                                }}
                              >
                                Ver histórico
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
                : (
                  <p className="meta">
                    Ainda não há compras com comprador identificado nesse período.
                  </p>
                )}

              {Number(summary.unassignedExpenseCount) > 0 && (
                <p className="hint finance-unassigned">
                  {count(summary.unassignedExpenseCount)} lançamento(s) antigo(s)
                  deste período sem comprador identificado; permanecem nos totais gerais.
                </p>
              )}
            </section>

            <section className="card finance-history">
              <div className="row between finance-history-head">
                <div>
                  <h2>Histórico de gastos</h2>
                  <p className="meta">
                    Inclui lançamentos cancelados e fora do período do gráfico.
                    O CSV exporta lançamentos ativos do período selecionado.
                  </p>
                </div>

                <div className="finance-history-tools">
                  <Button
                    icon={Download}
                    loading={exporting}
                    onClick={exportCsv}
                  >
                    Exportar CSV
                  </Button>

                  <Select
                    id="finance-category-filter"
                    label="Filtrar por motivo"
                    options={[
                      'Todos os motivos',
                      ...CATEGORIES.map(item => item.label)
                    ]}
                    value={category === 'all' ? 'Todos os motivos' : categoryLabel(category)}
                    onChange={value => {
                      const found = CATEGORIES.find(item => item.label === value)
                      setCategory(value === 'Todos os motivos' || !found ? 'all' : found.id)
                      setPage(1)
                    }}
                  />

                  <Field
                    id="finance-buyer-filter"
                    label="Filtrar comprador"
                    placeholder="Nick Habbo"
                    value={buyerFilter}
                    maxLength="30"
                    onChange={event => {
                      setBuyerFilter(event.target.value)
                      setPage(1)
                    }}
                  />
                </div>
              </div>

              {buyerFilter && (
                <div className="finance-active-filter">
                  Filtrando por <strong>{buyerFilter}</strong>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setBuyerFilter('')
                      setPage(1)
                    }}
                  >
                    Limpar
                  </Button>
                </div>
              )}

              <AsyncView
                loading={expensesApi.loading && !expensesApi.data}
                error={expensesApi.error}
                reload={expensesApi.reload}
              >
                {expensesApi.data?.items?.length
                  ? (
                    <div className="scroll-x">
                      <table className="tbl finance-table">
                        <thead>
                          <tr>
                            <th>Data</th>
                            <th>Comprador</th>
                            <th>Motivo</th>
                            <th>Valor em R$</th>
                            <th>Câmbios</th>
                            <th>Registrado por</th>
                            <th>Ações</th>
                          </tr>
                        </thead>

                        <tbody>
                          {expensesApi.data.items.map(expense => (
                            <ExpenseRow
                              key={expense.id}
                              expense={expense}
                              onEdit={() => setExpenseDialog({ mode: 'edit', expense })}
                              onCancel={() => setCancelTarget(expense)}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                  : (
                    <Empty
                      icon={Receipt}
                      title="Nenhum gasto registrado"
                      text="Registre a primeira compra ou verba para começar a acompanhar os custos."
                    />
                  )}
              </AsyncView>

              {expensesApi.data && (
                <Pagination
                  page={expensesApi.data.page}
                  total={expensesApi.data.pages}
                  onChange={setPage}
                />
              )}
            </section>
          </div>
        )}
      </AsyncView>

      {expenseDialog && (
        <ExpenseModal
          key={expenseDialog.expense?.id || 'new-expense'}
          mode={expenseDialog.mode}
          expense={expenseDialog.expense}
          onClose={() => setExpenseDialog(null)}
          onSaved={saved}
        />
      )}

      {cancelTarget && (
        <CancelModal
          expense={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSaved={saved}
        />
      )}

      {budgetDialog && (
        <BudgetModal
          key="budget-editor"
          budgets={budgets}
          onClose={() => setBudgetDialog(false)}
          onSaved={saved}
        />
      )}
    </>
  )
}

function ExpenseRow({ expense, onEdit, onCancel }) {
  const cash = Number(expense.cashCents) || 0
  const coins = Number(expense.coins) || 0
  const cancelled = !!expense.cancelledAt

  return (
    <tr className={cancelled ? 'finance-cancelled-row' : ''}>
      <td className="nowrap">{formatDate(expense.occurredOn)}</td>

      <td>
        <div className="finance-history-person">
          <Avatar nick={expense.buyerNick} size={32} />
          <span>{expense.buyerNick || 'Não informado'}</span>
        </div>
      </td>

      <td>
        <strong>{categoryLabel(expense.category)}</strong>

        {expense.note && (
          <div className="meta finance-row-detail">{expense.note}</div>
        )}

        {cancelled && (
          <div className="finance-cancel-reason">
            <strong>Cancelado:</strong> {expense.cancelReason}
            {expense.cancelledBy && (
              <span className="meta"> — {expense.cancelledBy}</span>
            )}
          </div>
        )}
      </td>

      <td>{cash ? money(cash) : '—'}</td>
      <td>{coins ? count(coins) : '—'}</td>
      <td>{expense.createdBy || '—'}</td>

      <td>
        {cancelled
          ? <span className="badge badge-red">Cancelado</span>
          : (
            <div className="finance-row-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onEdit}
                aria-label={`Corrigir gasto de ${expense.buyerNick}`}
                title="Corrigir"
              >
                <Pencil size={16} />
              </button>

              <button
                type="button"
                className="btn btn-ghost finance-cancel-button"
                onClick={onCancel}
                aria-label={`Cancelar gasto de ${expense.buyerNick}`}
                title="Cancelar"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
          )}
      </td>
    </tr>
  )
}

function ExpenseModal({ mode, expense, onClose, onSaved }) {
  const toast = useToast()
  const editing = mode === 'edit'

  const [busy, setBusy] = useState(false)
  const [category, setCategory] = useState(expense?.category || 'pagamentos')
  const [buyerNick, setBuyerNick] = useState(expense?.buyerNick || '')
  const [amount, setAmount] = useState(expense ? centsInput(expense.cashCents) : '')
  const [coins, setCoins] = useState(expense ? String(expense.coins || '') : '')
  const [occurredOn, setOccurredOn] = useState(
    expense?.occurredOn ? dateInputValue(expense.occurredOn) : today()
  )
  const [note, setNote] = useState(expense?.note || '')
  const [reason, setReason] = useState('')

  const submit = async event => {
    event.preventDefault()

    const amountCents = amount.trim()
      ? parseCents(amount)
      : 0

    const quantity = coins.trim()
      ? Number(coins)
      : 0

    if (!buyerNick.trim() || !NICK_RE.test(buyerNick.trim())) {
      return toast(
        'Informe um nickname Habbo válido para quem fez a compra.',
        'error'
      )
    }

    if (
      amountCents == null ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      quantity > 2147483647 ||
      (amountCents === 0 && quantity === 0)
    ) {
      return toast(
        'Informe um valor em reais, uma quantidade de câmbios ou ambos.',
        'error'
      )
    }

    if (editing && reason.trim().length < 3) {
      return toast('Explique o motivo da correção.', 'error')
    }

    setBusy(true)

    try {
      const body = {
        category,
        buyerNick: buyerNick.trim(),
        amountCents,
        coins: quantity,
        occurredOn,
        note
      }

      if (editing) {
        await api(`/finance/expenses/${expense.id}`, {
          method: 'PUT',
          body: { ...body, reason: reason.trim() }
        })
      } else {
        await api('/finance/expenses', {
          method: 'POST',
          body
        })
      }

      toast(editing ? 'Lançamento corrigido.' : 'Gasto registrado.')
      onSaved()
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const selectedCategory = CATEGORIES.find(item => item.id === category) || CATEGORIES[0]

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? 'Corrigir lançamento' : 'Registrar gasto'}
      footer={
        <>
          <Button type="button" onClick={onClose}>Cancelar</Button>
          <Button
            type="submit"
            form="finance-expense-form"
            variant="primary"
            loading={busy}
          >
            {editing ? 'Salvar correção' : 'Salvar gasto'}
          </Button>
        </>
      }
    >
      <form id="finance-expense-form" onSubmit={submit}>
        <Field
          id="finance-buyer"
          label="Comprado por (nick Habbo)"
          placeholder="Ex.: HabboNick"
          value={buyerNick}
          onChange={event => setBuyerNick(event.target.value)}
          maxLength="30"
          required
        />

        <Select
          id="finance-category"
          label="Motivo do gasto"
          options={CATEGORIES.map(item => item.label)}
          value={selectedCategory.label}
          onChange={value => {
            const found = CATEGORIES.find(item => item.label === value)
            if (found) setCategory(found.id)
          }}
        />

        <Field
          id="finance-amount"
          label="Valor gasto em reais"
          type="text"
          inputMode="decimal"
          placeholder="Ex.: 100,00"
          value={amount}
          onChange={event => setAmount(event.target.value)}
          hint="Opcional se o gasto foi somente em câmbios."
        />

        <Field
          id="finance-coins"
          label="Câmbios comprados/depositados no baú"
          type="number"
          min="0"
          step="1"
          value={coins}
          onChange={event => setCoins(event.target.value)}
          hint="Para uma verba de pagamentos, informe o total depositado, não cada membro."
        />

        <Field
          id="finance-date"
          label="Data"
          type="date"
          value={occurredOn}
          onChange={event => setOccurredOn(event.target.value)}
          required
        />

        <div className="field">
          <label htmlFor="finance-note">Detalhes (opcional)</label>
          <textarea
            id="finance-note"
            className="textarea"
            rows="3"
            maxLength="300"
            value={note}
            onChange={event => setNote(event.target.value)}
            placeholder="Ex.: verba de pagamentos da semana"
          />
        </div>

        {editing && (
          <div className="field">
            <label htmlFor="finance-edit-reason">Motivo da correção</label>
            <textarea
              id="finance-edit-reason"
              className="textarea"
              rows="2"
              maxLength="300"
              value={reason}
              onChange={event => setReason(event.target.value)}
              required
            />
          </div>
        )}
      </form>
    </Modal>
  )
}

function CancelModal({ expense, onClose, onSaved }) {
  const toast = useToast()

  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const cancel = async () => {
    if (reason.trim().length < 3) {
      return toast('Explique o motivo do cancelamento.', 'error')
    }

    setBusy(true)

    try {
      await api(`/finance/expenses/${expense.id}/cancel`, {
        method: 'POST',
        body: { reason: reason.trim() }
      })

      toast('Lançamento cancelado e mantido no histórico.')
      onSaved()
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Cancelar lançamento"
      footer={
        <>
          <Button type="button" onClick={onClose}>Voltar</Button>
          <Button
            type="button"
            className="btn-danger"
            loading={busy}
            onClick={cancel}
          >
            Cancelar gasto
          </Button>
        </>
      }
    >
      <p>
        O lançamento de <strong>{expense.buyerNick}</strong> deixará de contar
        nos totais, mas continuará visível no histórico.
      </p>

      <div className="field">
        <label htmlFor="finance-cancel-reason">Motivo do cancelamento</label>
        <textarea
          id="finance-cancel-reason"
          className="textarea"
          rows="3"
          maxLength="300"
          value={reason}
          onChange={event => setReason(event.target.value)}
          required
        />
      </div>
    </Modal>
  )
}

function BudgetModal({ budgets, onClose, onSaved }) {
  const toast = useToast()

  const initial = Object.fromEntries(
    CATEGORIES.map(item => {
      const budget = budgets.find(entry => entry.category === item.id)

      return [
        item.id,
        {
          cash: centsInput(budget?.cashLimitCents),
          coins: budget?.coinLimit ? String(budget.coinLimit) : ''
        }
      ]
    })
  )

  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)

  const change = (categoryId, field, value) => {
    setValues(current => ({
      ...current,
      [categoryId]: {
        ...current[categoryId],
        [field]: value
      }
    }))
  }

  const submit = async event => {
    event.preventDefault()

    const result = []

    for (const item of CATEGORIES) {
      const value = values[item.id]

      const cashLimitCents = value.cash.trim()
        ? parseCents(value.cash)
        : 0

      const coinLimit = value.coins.trim()
        ? Number(value.coins)
        : 0

      if (
        cashLimitCents == null ||
        !Number.isSafeInteger(coinLimit) ||
        coinLimit < 0 ||
        coinLimit > 2147483647
      ) {
        return toast(`Revise os limites de ${item.label}.`, 'error')
      }

      result.push({
        category: item.id,
        cashLimitCents,
        coinLimit
      })
    }

    setBusy(true)

    try {
      await api('/finance/budgets', {
        method: 'PUT',
        body: { budgets: result }
      })

      toast('Limites mensais atualizados.')
      onSaved()
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Limites mensais por motivo"
      footer={
        <>
          <Button type="button" onClick={onClose}>Cancelar</Button>
          <Button
            type="submit"
            form="finance-budget-form"
            variant="primary"
            loading={busy}
          >
            Salvar limites
          </Button>
        </>
      }
    >
      <p className="meta">
        Deixe os dois campos vazios para remover o limite daquele motivo.
        Limites não alteram o saldo do baú nem os gastos registrados.
      </p>

      <form
        id="finance-budget-form"
        className="finance-budget-form"
        onSubmit={submit}
      >
        {CATEGORIES.map(item => (
          <fieldset className="finance-budget-fields" key={item.id}>
            <legend>{item.label}</legend>

            <Field
              id={`budget-cash-${item.id}`}
              label="Limite em reais"
              type="text"
              inputMode="decimal"
              placeholder="Opcional"
              value={values[item.id].cash}
              onChange={event => change(item.id, 'cash', event.target.value)}
            />

            <Field
              id={`budget-coins-${item.id}`}
              label="Limite em câmbios"
              type="number"
              min="0"
              step="1"
              placeholder="Opcional"
              value={values[item.id].coins}
              onChange={event => change(item.id, 'coins', event.target.value)}
            />
          </fieldset>
        ))}
      </form>
    </Modal>
  )
}