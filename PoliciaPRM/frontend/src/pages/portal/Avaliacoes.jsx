import { useState } from 'react'
import { ClipboardCheck, Plus, Pencil, Trash2, BarChart3, ArrowLeft } from 'lucide-react'
import { Badge, Button, ConfirmModal, Empty, Field, Modal, PageHeader, Tabs, useToast } from '../../components/ui/index.js'
import AsyncView from '../../components/AsyncView.jsx'
import { useApi } from '../../hooks/useApi.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { api } from '../../services/api.js'
import { fmtDate } from '../../utils/format.js'

const STATUS = { rascunho: ['Rascunho', 'amber'], publicada: ['Publicada', 'green'], encerrada: ['Encerrada', 'red'] }
const newQuestion = () => ({ prompt: '', options: ['', ''], correct: 0 })
const newExam = () => ({ title: '', description: '', minRankId: '', status: 'rascunho', maxAttempts: 1, passPercent: 70, questions: [newQuestion()] })

export default function Avaliacoes() {
  const { user } = useAuth()
  const toast = useToast()
  const can = a => user.permissions.includes(`avaliacoes.${a}`) || user.permissions.includes('avaliacoes.manage')
  const manage = user.permissions.includes('avaliacoes.manage')
  const { data, loading, error, reload } = useApi('/avaliacoes')
  const history = useApi('/avaliacoes/historico')
  const [tab, setTab] = useState('lista')
  const [form, setForm] = useState(null)
  const [exam, setExam] = useState(null)
  const [del, setDel] = useState(null)
  const [results, setResults] = useState(null)
  const [attempt, setAttempt] = useState(null)

  const fail = e => toast(e.message, 'error')
  const refresh = () => { reload(); history.reload() }
  const start = e => api(`/avaliacoes/${e.id}`).then(setExam).catch(fail)
  const edit = e => api(`/avaliacoes/${e.id}?edit=1`).then(setForm).catch(fail)
  const showResults = e => api(`/avaliacoes/${e.id}/resultados`).then(rows => setResults({ title: e.title, rows })).catch(fail)
  const showAttempt = a => api(`/avaliacoes/tentativas/${a.id}`).then(setAttempt).catch(fail)
  const remove = async () => {
    try { await api(`/avaliacoes/${del.id}`, { method: 'DELETE' }); toast('Avaliação excluída.'); refresh() } catch (e) { fail(e) }
    setDel(null)
  }

  if (exam) return <TakeExam exam={exam} onClose={() => { setExam(null); refresh() }} />
  if (form) return <ExamEditor initial={form} onClose={() => { setForm(null); refresh() }} />

  const attempts = rows => (
    <div className="card flush">
      {rows.map(a => (
        <div className="list-item" key={a.id}>
          <div className="grow"><strong>{a.title}</strong><div className="meta">{a.nick} · {fmtDate(a.date)}</div></div>
          <Badge tone={a.passed ? 'green' : 'red'}>{a.score}/{a.total} · {a.passed ? 'Aprovado' : 'Reprovado'}</Badge>
          <Button onClick={() => showAttempt(a)}>Ver respostas</Button>
        </div>
      ))}
    </div>
  )

  return (
    <>
      <PageHeader title="Avaliações" desc="Provas e testes de conhecimento."
        actions={can('create') && <Button variant="primary" icon={Plus} onClick={() => setForm(newExam())}>Nova avaliação</Button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'lista', label: 'Avaliações' }, { id: 'historico', label: 'Meu histórico' }]} />
      {tab === 'lista' ? (
        <AsyncView loading={loading && !data} error={error} reload={reload}>
          {data?.length ? (
            <div className="card flush">
              {data.map(e => (
                <div className="list-item" key={e.id}>
                  <span className="ic"><ClipboardCheck size={20} strokeWidth={1.75} /></span>
                  <div className="grow">
                    <strong>{e.title}</strong>
                    <div className="meta">{e.questions} {e.questions === 1 ? 'questão' : 'questões'} · {e.minRank} ou acima · mínimo {e.passPercent}% · tentativas {e.used}/{e.maxAttempts}{e.best !== null && ` · melhor nota ${e.best}%`}</div>
                    {e.description && <div className="meta">{e.description}</div>}
                  </div>
                  {e.status !== 'publicada' && <Badge tone={STATUS[e.status][1]}>{STATUS[e.status][0]}</Badge>}
                  {e.status === 'publicada' && (e.used < e.maxAttempts ? <Button variant="primary" onClick={() => start(e)}>Responder</Button> : <span className="meta">Tentativas esgotadas</span>)}
                  {manage && <Button variant="ghost" title="Resultados" aria-label={`Resultados de ${e.title}`} icon={BarChart3} onClick={() => showResults(e)} />}
                  {can('edit') && <Button variant="ghost" title="Editar" aria-label={`Editar ${e.title}`} icon={Pencil} onClick={() => edit(e)} />}
                  {can('delete') && <Button variant="ghost" title="Excluir" aria-label={`Excluir ${e.title}`} icon={Trash2} onClick={() => setDel(e)} />}
                </div>
              ))}
            </div>
          ) : <Empty icon={ClipboardCheck} title="Nenhuma avaliação disponível" text="As avaliações liberadas para você aparecerão aqui." />}
        </AsyncView>
      ) : (
        <AsyncView loading={history.loading && !history.data} error={history.error} reload={history.reload}>
          {history.data?.length ? attempts(history.data) : <Empty icon={ClipboardCheck} title="Sem histórico" text="Suas respostas enviadas aparecerão aqui." />}
        </AsyncView>
      )}

      <Modal wide open={!!results} onClose={() => setResults(null)} title={`Resultados: ${results?.title || ''}`}>
        {results?.rows.length ? attempts(results.rows) : <p className="meta">Ninguém respondeu ainda.</p>}
      </Modal>
      <Modal wide open={!!attempt} onClose={() => setAttempt(null)} title={attempt ? `${attempt.title} · ${attempt.nick}` : ''}>
        {attempt?.answers.map((a, i) => (
          <div key={i} style={{ marginBottom: 16 }}>
            <strong>{i + 1}. {a.prompt}</strong>
            <div>Resposta: {a.options[a.choice]}</div>
            {a.correct !== undefined && a.correct !== a.choice && <div className="meta">Correta: {a.options[a.correct]}</div>}
          </div>
        ))}
      </Modal>
      <ConfirmModal open={!!del} onClose={() => setDel(null)} tone="danger" title="Excluir avaliação" confirmLabel="Excluir" onConfirm={remove}>
        <p style={{ margin: 0 }}>Excluir <strong>{del?.title}</strong>? O histórico de quem já respondeu é mantido.</p>
      </ConfirmModal>
    </>
  )
}

function TakeExam({ exam, onClose }) {
  const toast = useToast()
  const [answers, setAnswers] = useState({})
  const [confirm, setConfirm] = useState(null) // 'enviar' | 'sair'
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const done = Object.keys(answers).length
  const total = exam.questions.length

  const send = async () => {
    setConfirm(null)
    setBusy(true)
    try {
      setResult(await api(`/avaliacoes/${exam.id}/responder`, { method: 'POST', body: { answers: Object.entries(answers).map(([id, choice]) => ({ questionId: Number(id), choice })) } }))
    } catch (e) { toast(e.message, 'error') } finally { setBusy(false) }
  }

  if (result) return (
    <div className="card empty">
      <ClipboardCheck size={32} strokeWidth={1.75} />
      <h2>{result.passed ? 'Aprovado' : 'Não foi dessa vez'}</h2>
      <p style={{ margin: 0 }}>Você acertou {result.score} de {result.total}. {result.left > 0 ? `Restam ${result.left} tentativa(s).` : 'Não há mais tentativas.'}</p>
      <Button variant="primary" onClick={onClose}>Voltar às avaliações</Button>
    </div>
  )

  return (
    <>
      <PageHeader title={exam.title} desc={exam.description || 'Responda todas as questões.'} actions={<Button icon={ArrowLeft} onClick={() => (done ? setConfirm('sair') : onClose())}>Voltar</Button>} />
      <div className="stack">
        {exam.questions.map((q, i) => (
          <fieldset className="card exam-q" key={q.id}>
            <legend className="sr-only">Questão {i + 1}</legend>
            <strong>{i + 1}. {q.prompt}</strong>
            {q.options.map((o, k) => (
              <label className="chk" key={k}><input type="radio" name={`q${q.id}`} checked={answers[q.id] === k} onChange={() => setAnswers(a => ({ ...a, [q.id]: k }))} />{o}</label>
            ))}
          </fieldset>
        ))}
        <div className="row between">
          <span className="meta" role="status">{done} de {total} respondidas</span>
          <Button variant="primary" loading={busy} disabled={done < total} onClick={() => setConfirm('enviar')}>Enviar respostas</Button>
        </div>
      </div>
      <ConfirmModal open={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'sair' ? 'Sair sem enviar?' : 'Enviar respostas?'} confirmLabel={confirm === 'sair' ? 'Sair' : 'Enviar'} onConfirm={confirm === 'sair' ? onClose : send}>
        <p style={{ margin: 0 }}>{confirm === 'sair' ? 'As respostas marcadas serão perdidas.' : 'O envio usa uma tentativa e não pode ser desfeito.'}</p>
      </ConfirmModal>
    </>
  )
}

function ExamEditor({ initial, onClose }) {
  const { user } = useAuth()
  const toast = useToast()
  const { data: ranks } = useApi('/ranks')
  const [v, setV] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [leave, setLeave] = useState(false)
  const mine = ranks?.find(r => r.name === user.rank)?.order
  const options = (ranks || []).filter(r => user.permissions.includes('avaliacoes.manage') || r.order <= mine)
  const set = patch => setV(x => ({ ...x, ...patch }))
  const setQ = (i, patch) => set({ questions: v.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) })

  const save = async () => {
    if (!v.minRankId) return setErr('Escolha a patente mínima.')
    setBusy(true)
    setErr('')
    const { id, questions, ...rest } = v
    const body = { ...rest, minRankId: Number(v.minRankId), maxAttempts: Number(v.maxAttempts), passPercent: Number(v.passPercent),
      questions: questions.map(q => ({ prompt: q.prompt, options: q.options, correct: q.correct })) }
    try {
      await api(id ? `/avaliacoes/${id}` : '/avaliacoes', { method: id ? 'PUT' : 'POST', body })
      toast('Avaliação salva.')
      onClose()
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  return (
    <>
      <PageHeader title={v.id ? 'Editar avaliação' : 'Nova avaliação'} desc="Marque a alternativa correta de cada questão." actions={<Button icon={ArrowLeft} onClick={() => setLeave(true)}>Voltar</Button>} />
      <div className="stack">
        <div className="card">
          <Field id="ex-title" label="Título" maxLength={120} value={v.title} onChange={e => set({ title: e.target.value })} />
          <Field id="ex-desc" label="Descrição (opcional)" maxLength={500} value={v.description} onChange={e => set({ description: e.target.value })} />
          <div className="field"><label htmlFor="ex-rank">Patente mínima</label>
            <select id="ex-rank" className="form-select" value={v.minRankId} onChange={e => set({ minRankId: e.target.value })}>
              <option value="">Escolha…</option>{options.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
          <div className="field"><label htmlFor="ex-status">Situação</label>
            <select id="ex-status" className="form-select" value={v.status} onChange={e => set({ status: e.target.value })}>
              {Object.entries(STATUS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select></div>
          <Field id="ex-att" label="Tentativas por militar (1 a 10)" type="number" min="1" max="10" value={v.maxAttempts} onChange={e => set({ maxAttempts: e.target.value })} />
          <Field id="ex-pass" label="Nota mínima para aprovação (%)" type="number" min="0" max="100" value={v.passPercent} onChange={e => set({ passPercent: e.target.value })} />
        </div>
        {v.questions.map((q, i) => (
          <div className="card exam-q" key={i}>
            <div className="field"><label htmlFor={`p${i}`}>Questão {i + 1}</label>
              <textarea id={`p${i}`} className="textarea" rows="2" maxLength={1000} value={q.prompt} onChange={e => setQ(i, { prompt: e.target.value })} /></div>
            {q.options.map((o, k) => (
              <div className="row" key={k}>
                <input type="radio" name={`c${i}`} aria-label={`Alternativa ${k + 1} é a correta`} checked={q.correct === k} onChange={() => setQ(i, { correct: k })} />
                <div className="input grow"><input aria-label={`Alternativa ${k + 1}`} maxLength={300} value={o} onChange={e => setQ(i, { options: q.options.map((x, n) => (n === k ? e.target.value : x)) })} /></div>
                {q.options.length > 2 && <Button variant="ghost" aria-label={`Remover alternativa ${k + 1}`} icon={Trash2} onClick={() => setQ(i, { options: q.options.filter((_, n) => n !== k), correct: q.correct > k ? q.correct - 1 : q.correct === k ? 0 : q.correct })} />}
              </div>
            ))}
            <div className="row between">
              <Button icon={Plus} disabled={q.options.length >= 6} onClick={() => setQ(i, { options: [...q.options, ''] })}>Alternativa</Button>
              {v.questions.length > 1 && <Button variant="ghost" icon={Trash2} onClick={() => set({ questions: v.questions.filter((_, k) => k !== i) })}>Remover questão</Button>}
            </div>
          </div>
        ))}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row between">
          <Button icon={Plus} disabled={v.questions.length >= 60} onClick={() => set({ questions: [...v.questions, newQuestion()] })}>Questão</Button>
          <Button variant="primary" loading={busy} onClick={save}>Salvar avaliação</Button>
        </div>
      </div>
      <ConfirmModal open={leave} onClose={() => setLeave(false)} title="Sair sem salvar?" confirmLabel="Sair" onConfirm={onClose}>
        <p style={{ margin: 0 }}>As alterações não salvas serão perdidas.</p>
      </ConfirmModal>
    </>
  )
}
