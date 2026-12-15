import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  ChevronsDown,
  ChevronsUp,
  FileSignature,
  GraduationCap,
  ImagePlus,
  TrendingDown,
  TrendingUp,
  UserSearch,
  UserX,
} from 'lucide-react'
import { Avatar, Badge, Breadcrumb, Button, CopyButton, Empty, Modal, Tabs, useToast } from '../../components/ui/index.js'
import AsyncView from '../../components/AsyncView.jsx'
import { useApi } from '../../hooks/useApi.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useSettings } from '../../context/SettingsContext.jsx'
import { api } from '../../services/api.js'
import { fmt, fmtDate } from '../../utils/format.js'

const EVENT_TYPES = {
  promotion: ['green', ChevronsUp, 'Promoção'],
  demotion: ['amber', ChevronsDown, 'Rebaixamento'],
  warning: ['orange', AlertTriangle, 'Advertência'],
  join: ['green', BadgeCheck, 'Ingresso'],
  lesson: ['blue', GraduationCap, 'Formação'],
  contract: ['blue', FileSignature, 'Contrato'],
}
const STATUS = {
  ativo: ['green', 'Ativo'],
  suspenso: ['amber', 'Suspenso'],
  desligado: ['red', 'Desligado'],
  bloqueado: ['red', 'Bloqueado'],
  sem_conta: ['gray', 'Não cadastrado'],
}
const CAREER_EVENTS = new Set(['join', 'promotion', 'demotion', 'lesson'])

function HistoryTimeline({ events, emptyTitle, emptyText }) {
  if (!events.length) return <Empty icon={GraduationCap} title={emptyTitle} text={emptyText} />

  return (
    <div className="tl">
      {events.map((event, index) => {
        const [tone, Icon, label] = EVENT_TYPES[event.type]
        return (
          <article className="tl-i" key={`${event.type}-${event.at}-${index}`}>
            <span className={`tl-n badge-${tone}`}><Icon size={16} strokeWidth={1.75} /></span>
            <div className="row profile-event-meta">
              <Badge tone={tone}>{label}</Badge>
              <time className="meta" dateTime={event.at}>{fmt(event.at)}</time>
            </div>
            <h3 className="profile-event-title">{event.title}</h3>
            {event.comment && <p className="profile-event-comment">{event.comment}</p>}
            {event.by && (
              <div className="row profile-event-author">
                <Avatar nick={event.by} size={24} />
                <span className="meta">Registrado por {event.by}</span>
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}

export default function Profile() {
  const nick = useParams().nick
  const { user } = useAuth()
  const { profileBanners } = useSettings()
  const toast = useToast()
  const { data: profile, loading, error, reload } = useApi(`/users/${encodeURIComponent(nick)}`)
  const [activeTab, setActiveTab] = useState('career')
  const [bannerDialog, setBannerDialog] = useState(false)
  const [selectedBanner, setSelectedBanner] = useState(null)
  const [savingBanner, setSavingBanner] = useState(false)

  if (error && /não encontrado/i.test(error)) {
    return <Empty icon={UserSearch} title="Militar não encontrado" text="Confira o nickname ou use a pesquisa." action={<Link className="btn" to="/pesquisar">Pesquisar militar</Link>} />
  }

  const permissions = user.permissions
  const ownProfile = profile && profile.nick === user.nick
  const openBannerPicker = () => {
    setSelectedBanner(profile.banner?.id ?? null)
    setBannerDialog(true)
  }
  const saveBanner = async () => {
    setSavingBanner(true)
    try {
      await api('/users/me/profile-banner', { method: 'PUT', body: { bannerId: selectedBanner } })
      setBannerDialog(false)
      await reload()
      toast('Banner do perfil atualizado.')
    } catch (e) { toast(e.message, 'error') } finally { setSavingBanner(false) }
  }
  const operationsQuery = profile ? `?nick=${encodeURIComponent(profile.nick)}` : ''
  const actions = [
    ['/promocoes/nova', TrendingUp, 'Promover militar', 'hr.operations'],
    ['/rebaixamentos/nova', TrendingDown, 'Registrar rebaixamento', 'hr.operations'],
    ['/advertencias/nova', AlertTriangle, 'Registrar advertência', 'hr.operations'],
    ['/demissoes/nova', UserX, 'Demitir militar', 'hr.dismiss', true],
  ].filter(action => permissions.includes(action[3]))

  return (
    <AsyncView loading={loading} error={error} reload={reload}>
      {profile && (() => {
        const events = profile.history || []
        const careerEvents = events.filter(event => CAREER_EVENTS.has(event.type))
        const otherEvents = events.filter(event => !CAREER_EVENTS.has(event.type))
        const promotions = events.filter(event => event.type === 'promotion').length
        const lessonsAttended = events.filter(event => event.type === 'lesson').length
        const status = STATUS[profile.status] || STATUS.ativo
        const divisionAssignments = profile.divisions || []

        return (
          <>
            <Breadcrumb items={[[ 'Militares', '/militares' ], [profile.nick]]} />
            <section className="profile-hero" style={profile.banner?.imageUrl ? {
              backgroundImage: `linear-gradient(90deg, rgba(7,16,12,.9) 0%, rgba(7,16,12,.72) 58%, rgba(7,16,12,.42) 100%), url("${profile.banner.imageUrl}")`,
              backgroundPosition: 'center',
              backgroundSize: 'cover',
            } : undefined}>
              <div className="profile-hero-copy">
                <span className="profile-eyebrow">PERFIL DO MILITAR</span>
                <h1>{profile.nick}</h1>
                {profile.name && <p className="profile-real-name">{profile.name}</p>}
                <div className="badges profile-hero-badges">
                  <Badge tone="blue">{profile.rank || 'Sem patente'}</Badge>
                  <Badge tone={status[0]}>{status[1]}</Badge>
                  {profile.leave && <Badge tone="amber" icon={CalendarClock}>Em aval até {fmtDate(profile.leave.endsAt)}</Badge>}
                </div>
                <div className="profile-hero-divisions">
                  {divisionAssignments.length
                    ? divisionAssignments.map((division, index) => (
                      <Badge tone="blue" key={`${division.name}-${division.role}-${index}`}>
                        {division.name}{division.role ? ` · ${division.role}` : ''}
                      </Badge>
                    ))
                    : <span className="profile-hero-secondary">Sem divisão atribuída</span>}
                </div>
                <div className="profile-hero-bottom">
                  {profile.online === null
                    ? <span className="hab"><i />Status do Habbo indisponível</span>
                    : <span className={`hab ${profile.online ? 'on' : ''}`}>
                      <i />{profile.online ? 'Online no Habbo' : profile.lastAccess ? `Offline · Último acesso ${fmt(profile.lastAccess)}` : 'Offline no Habbo'}
                    </span>}
                  {ownProfile && <Button icon={ImagePlus} onClick={openBannerPicker}>Personalizar banner</Button>}
                  <CopyButton label="Copiar identificação" text={`${profile.name || profile.nick} - ${profile.joined || 'sem data'} - ${profile.rank || 'sem patente'}`} />
                </div>
              </div>
              <div className="profile-hero-avatar"><Avatar nick={profile.nick} variant="full" /></div>
            </section>

            {profile.status === 'sem_conta' && (
              <div className="card" role="note" style={{ marginBottom: 16 }}>
                <strong>Perfil sem conta no System Atlas.</strong>
                <p className="meta" style={{ margin: '4px 0 0' }}>Este perfil foi criado a partir de um registro da corporação. Quando {profile.nick} criar a conta, ela será vinculada a este perfil e todo o histórico abaixo será mantido.</p>
              </div>
            )}

            <div className="profile-metrics">
              {[
                ['Ingresso na corporação', profile.joined || 'Não registrado'],
                ['Promoções registradas', promotions],
                ['Formações frequentadas', lessonsAttended],
                ['Aulas ministradas', profile.lessonsTaught],
              ].map(([label, value]) => (
                <div className="card profile-metric" key={label}>
                  <span className="meta">{label}</span>
                  <strong>{value ?? 0}</strong>
                </div>
              ))}
            </div>

            <div className="layout2 profile-content">
              <section className="card profile-records">
                <div className="profile-section-heading">
                  <div>
                    <h2>Trajetória</h2>
                    <p className="meta">Promoções e formações registradas no sistema.</p>
                  </div>
                </div>
                <Tabs
                  value={activeTab}
                  onChange={setActiveTab}
                  tabs={[
                    { id: 'career', label: 'Carreira', count: careerEvents.length },
                    { id: 'history', label: 'Outros registros', count: otherEvents.length },
                  ]}
                />
                <div role="tabpanel">
                  {activeTab === 'career'
                    ? <HistoryTimeline events={careerEvents} emptyTitle="Nenhuma etapa registrada" emptyText="Promoções e formações confirmadas aparecerão aqui." />
                    : <HistoryTimeline events={otherEvents} emptyTitle="Nenhum outro registro" emptyText="Advertências e contratos aparecerão aqui quando registrados." />}
                </div>
              </section>
              {actions.length > 0 && !ownProfile && (
                <aside className="card profile-hr-actions">
                  <h2>Operações de RH</h2>
                  <p className="meta">A ação já abrirá com {profile.nick} selecionado.</p>
                  <div className="stack">
                    {actions.map(([to, Icon, label, , danger]) => (
                      <Link key={to} to={to + operationsQuery} className={`btn ${danger ? 'danger-link' : ''}`}>
                        <Icon size={16} strokeWidth={1.75} />{label}
                      </Link>
                    ))}
                  </div>
                </aside>
              )}
            </div>
            {ownProfile && <Modal
              open={bannerDialog}
              onClose={() => setBannerDialog(false)}
              title="Escolha o banner do seu perfil"
              wide
              footer={<>
                <Button onClick={() => setBannerDialog(false)}>Cancelar</Button>
                <Button variant="primary" icon={ImagePlus} loading={savingBanner} disabled={savingBanner || selectedBanner === (profile.banner?.id ?? null)} onClick={saveBanner}>Salvar banner</Button>
              </>}
            >
              <p className="meta profile-banner-help">Sua escolha fica no perfil até você mudar. A administração disponibiliza as opções; o banner padrão decorado sempre pode ser restaurado.</p>
              <div className="profile-banner-options" role="radiogroup" aria-label="Banners disponíveis">
                <label className={`profile-banner-choice ${selectedBanner === null ? 'selected' : ''}`}>
                  <input type="radio" name="profile-banner" checked={selectedBanner === null} onChange={() => setSelectedBanner(null)} />
                  <span className="profile-banner-choice-preview profile-banner-default-preview" aria-hidden="true" />
                  <span className="profile-banner-choice-copy"><strong>Padrão decorado do System</strong><span>Visual institucional original</span></span>
                </label>
                {profileBanners.map(banner => <label className={`profile-banner-choice ${selectedBanner === banner.id ? 'selected' : ''}`} key={banner.id}>
                  <input type="radio" name="profile-banner" checked={selectedBanner === banner.id} onChange={() => setSelectedBanner(banner.id)} />
                  <img className="profile-banner-choice-preview" src={banner.imageUrl} alt="" />
                  <span className="profile-banner-choice-copy"><strong>{banner.name}</strong><span>Banner disponibilizado pela administração</span></span>
                </label>)}
              </div>
            </Modal>}
          </>
        )
      })()}
    </AsyncView>
  )
}
