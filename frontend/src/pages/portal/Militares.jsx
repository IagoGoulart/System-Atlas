import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, SearchX } from 'lucide-react'
import { Avatar, Badge, Button, Empty, PageHeader, Pagination, SearchInput, Select, Tabs } from '../../components/ui/index.js'
import AsyncView from '../../components/AsyncView.jsx'
import { useApi, useDebounced } from '../../hooks/useApi.js'
import { fmtDate, prof } from '../../utils/format.js'

const PAGE_SIZE = 20
const STATUS = {
  ativo: ['green', 'Ativo'],
  suspenso: ['amber', 'Suspenso'],
  sem_conta: ['gray', 'Não cadastrado'], // perfil criado por promoção/advertência; a pessoa ainda não criou conta
  desligado: ['red', 'Desligado'],
  bloqueado: ['red', 'Bloqueado'],
}
const SORT_OPTIONS = [
  ['rank:desc', 'Patente: maior primeiro'],
  ['rank:asc', 'Patente: menor primeiro'],
  ['nick:asc', 'Nickname: A a Z'],
  ['nick:desc', 'Nickname: Z a A'],
  ['joined:desc', 'Ingresso: mais recente'],
  ['joined:asc', 'Ingresso: mais antigo'],
  ['promotion:desc', 'Promoção: mais recente'],
  ['promotion:asc', 'Promoção: mais antiga'],
]

function DivisionBadges({ divisions }) {
  if (!divisions?.length) return <span className="meta">Sem divisão</span>

  return (
    <div className="directory-divisions">
      {divisions.map((division, index) => (
        <Badge tone="blue" key={`${division.name}-${division.role}-${index}`}>
          {division.name}{division.role ? ` · ${division.role}` : ''}
        </Badge>
      ))}
    </div>
  )
}

function MemberStatus({ member }) {
  const [tone, label] = STATUS[member.status] || STATUS.ativo

  return (
    <div className="badges">
      <Badge tone={tone}>{label}</Badge>
      {member.onLeave && <Badge tone="amber">Em aval</Badge>}
    </div>
  )
}

export default function Militares() {
  const [query, setQuery] = useState('')
  const [rank, setRank] = useState('')
  const [division, setDivision] = useState('')
  const [page, setPage] = useState(1)
  const [situacao, setSituacao] = useState('ativos')
  const [sortValue, setSortValue] = useState('rank:desc')
  const debouncedQuery = useDebounced(query.trim(), 300)
  const [sort, direction] = sortValue.split(':')
  const params = new URLSearchParams({
    ...(debouncedQuery && { q: debouncedQuery }),
    ...(rank && { rank }),
    ...(division && { division }),
    situacao,
    page: String(page),
    pageSize: String(PAGE_SIZE),
    sort,
    direction,
  })
  const { data, loading, error, reload } = useApi(`/users?${params}`)
  const { data: ranks } = useApi('/ranks')
  const { data: divisions } = useApi('/divisions')
  const members = data?.items || []
  const filtered = Boolean(query || rank || division || situacao !== 'ativos')
  const filter = setter => value => {
    setter(value)
    setPage(1)
  }
  const counts = data?.counts || {}
  const clearFilters = () => {
    setQuery('')
    setRank('')
    setDivision('')
    setSituacao('ativos')
    setPage(1)
  }
  const countStart = data?.total ? (data.page - 1) * data.pageSize + 1 : 0
  const countEnd = data ? Math.min(data.page * data.pageSize, data.total) : 0

  return (
    <>
      <PageHeader title="Militares" desc="Consulte os militares da corporação e o histórico de cada um, mesmo de quem ainda não criou conta." />
      <Tabs value={situacao} onChange={filter(setSituacao)} tabs={[
        { id: 'ativos', label: 'Ativos', count: counts.ativos },
        { id: 'todos', label: 'Todos' },
        { id: 'nao-cadastrados', label: 'Não cadastrados', count: counts.naoCadastrados },
        ...(data?.canSeeDisabled ? [{ id: 'desativados', label: 'Desativados', count: counts.desativados }] : []),
      ]} />
      <div className="directory-toolbar">
        <SearchInput value={query} onChange={filter(setQuery)} placeholder="Buscar por nickname" />
        <Select id="military-rank" label="Patente" placeholder="Todas as patentes" options={(ranks || []).map(item => item.name)} value={rank} onChange={filter(setRank)} />
        <Select id="military-division" label="Divisão" placeholder="Todas as divisões" options={(divisions || []).map(item => item.name)} value={division} onChange={filter(setDivision)} />
        <div className="field directory-sort-field">
          <label htmlFor="military-sort">Ordenar por</label>
          <div className="input select">
            <select id="military-sort" value={sortValue} onChange={event => { setSortValue(event.target.value); setPage(1) }}>
              {SORT_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
            <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
          </div>
        </div>
      </div>

      <AsyncView loading={loading && !data} error={error} reload={reload}>
        {members.length ? (
          <>
            <div className="directory-results">
              <p className="meta">{data.total} {data.total === 1 ? 'militar encontrado' : 'militares encontrados'}</p>
              <p className="meta">Mostrando {countStart}–{countEnd}</p>
            </div>
            <div className="card flush scroll-x directory-table-wrap">
              <table className="tbl directory-table">
                <thead>
                  <tr><th scope="col">Militar</th><th scope="col">Patente</th><th scope="col">Divisão</th><th scope="col">Última promoção</th><th scope="col">Situação</th></tr>
                </thead>
                <tbody>
                  {members.map(member => (
                    <tr key={member.nick}>
                      <td>
                        <Link className="directory-member" to={prof(member.nick)}>
                          <span className="directory-avatar"><Avatar nick={member.nick} variant="full" /></span>
                          <span className="directory-member-copy"><strong>{member.nick}</strong>{member.name && <span className="mem-sub">{member.name}</span>}</span>
                        </Link>
                      </td>
                      <td><Badge tone="blue">{member.rank || 'Sem patente'}</Badge></td>
                      <td><DivisionBadges divisions={member.divisions} /></td>
                      <td>{member.lastPromotionAt ? fmtDate(member.lastPromotionAt) : <span className="meta">Sem registro</span>}</td>
                      <td><MemberStatus member={member} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="directory-mobile">
              {members.map(member => (
                <li key={member.nick}>
                  <Link className="card directory-card" to={prof(member.nick)}>
                    <Avatar nick={member.nick} variant="full" />
                    <div className="directory-card-content">
                      <div className="directory-card-head"><strong>{member.nick}</strong><MemberStatus member={member} /></div>
                      <div className="directory-card-rank">{member.rank || 'Sem patente'}</div>
                      <DivisionBadges divisions={member.divisions} />
                      <div className="directory-card-last-promotion">Última promoção: {member.lastPromotionAt ? fmtDate(member.lastPromotionAt) : 'Sem registro'}</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} total={data.pages} onChange={setPage} />
          </>
        ) : (
          <Empty
            icon={SearchX}
            title={filtered ? 'Nenhum militar encontrado' : 'Nenhum militar ainda'}
            text={filtered ? 'Tente remover algum filtro ou ajustar a busca.' : 'Os militares aprovados aparecerão aqui.'}
            action={filtered && <Button onClick={clearFilters}>Limpar filtros</Button>}
          />
        )}
      </AsyncView>
    </>
  )
}
