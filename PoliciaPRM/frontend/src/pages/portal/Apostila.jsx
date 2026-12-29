import { useState } from 'react'
import { BookOpen, Plus, Pencil, Trash2, Download, SearchX } from 'lucide-react'
import { Badge, Button, ConfirmModal, Empty, Field, Modal, PageHeader, SearchInput, useToast } from '../../components/ui/index.js'
import AsyncView from '../../components/AsyncView.jsx'
import { useApi } from '../../hooks/useApi.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { api, downloadFile } from '../../services/api.js'

const CATS = ['Apostila', 'Teórico', 'Complementar', 'Instrução']
const EMPTY = { title: '', description: '', category: 'Apostila', minRankId: '', content: '', file: null, removeFile: false }

export default function Apostila() {
  const { user } = useAuth()
  const toast = useToast()
  const can = a => user.permissions.includes(`apostila.${a}`) || user.permissions.includes('apostila.manage')
  const { data, loading, error, reload } = useApi('/apostilas')
  const { data: ranks } = useApi('/ranks')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [form, setForm] = useState(null)
  const [view, setView] = useState(null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const all = data || []
  const list = all.filter(d => (!cat || d.category === cat) && `${d.title} ${d.description}`.toLowerCase().includes(q.trim().toLowerCase()))
  // Só oferece patentes que o usuário pode usar; o servidor confere de novo.
  const mine = ranks?.find(r => r.name === user.rank)?.order
  const options = (ranks || []).filter(r => user.permissions.includes('apostila.manage') || r.order <= mine)

  const open = async doc => {
    try { setView(await api(`/apostilas/${doc.id}`)) } catch (e) { toast(e.message, 'error'); reload() }
  }
  const edit = async doc => {
    setErr('')
    if (!doc) return setForm(EMPTY)
    try {
      const d = await api(`/apostilas/${doc.id}`)
      setForm({ ...EMPTY, id: d.id, title: d.title, description: d.description, category: d.category, minRankId: d.minRankId, content: d.content, fileName: d.fileName })
    } catch (e) { toast(e.message, 'error') }
  }
  const download = doc => downloadFile(`/apostilas/${doc.id}/arquivo`, doc.fileName).catch(e => toast(e.message, 'error'))
  const set = patch => setForm(f => ({ ...f, ...patch }))

  const save = async () => {
    if (form.title.trim().length < 3) return setErr('Informe um título com pelo menos 3 letras.')
    if (!form.minRankId) return setErr('Escolha a patente mínima.')
    if (form.file && form.file.size > 4 * 1024 * 1024) return setErr('PDF muito grande (máximo 4 MB).')
    const body = new FormData()
    for (const k of ['title', 'description', 'category', 'minRankId', 'content', 'removeFile']) body.append(k, String(form[k]))
    if (form.file) body.append('file', form.file)
    setBusy(true)
    setErr('')
    try {
      await api(form.id ? `/apostilas/${form.id}` : '/apostilas', { method: form.id ? 'PUT' : 'POST', body })
      toast('Documento salvo.')
      setForm(null)
      reload()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const remove = async () => {
    try { await api(`/apostilas/${del.id}`, { method: 'DELETE' }); toast('Documento excluído.'); reload() } catch (e) { toast(e.message, 'error') }
    setDel(null)
  }

  return (
    <>
      <PageHeader title="Apostila" desc="Materiais de estudo liberados para a sua patente."
        actions={can('create') && <Button variant="primary" icon={Plus} onClick={() => edit(null)}>Novo documento</Button>} />
      <div className="toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar material" />
        <select className="form-select" aria-label="Categoria" value={cat} onChange={e => setCat(e.target.value)}>
          <option value="">Todas as categorias</option>
          {CATS.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      <AsyncView loading={loading && !data} error={error} reload={reload}>
        {list.length ? (
          <div className="card flush">
            {list.map(d => (
              <div className="list-item" key={d.id}>
                <span className="ic"><BookOpen size={20} strokeWidth={1.75} /></span>
                <div className="grow">
                  <strong>{d.title}</strong>
                  <div className="meta">{d.category}{d.description && ` · ${d.description}`}</div>
                </div>
                <Badge tone="blue">{d.minRank} ou acima</Badge>
                <Button onClick={() => open(d)}>Abrir</Button>
                {can('edit') && <Button variant="ghost" aria-label={`Editar ${d.title}`} title="Editar" icon={Pencil} onClick={() => edit(d)} />}
                {can('delete') && <Button variant="ghost" aria-label={`Excluir ${d.title}`} title="Excluir" icon={Trash2} onClick={() => setDel(d)} />}
              </div>
            ))}
          </div>
        ) : q || cat ? (
          <Empty icon={SearchX} title="Nenhum material encontrado" text="Tente outro termo ou categoria." action={<Button onClick={() => { setQ(''); setCat('') }}>Limpar filtros</Button>} />
        ) : (
          <Empty icon={BookOpen} title="Nenhum material disponível" text="Os materiais liberados para a sua patente aparecerão aqui." />
        )}
      </AsyncView>

      <Modal wide open={!!view} onClose={() => setView(null)} title={view?.title || ''}
        footer={view?.fileName && <Button variant="primary" icon={Download} onClick={() => download(view)}>Baixar PDF</Button>}>
        {view?.description && <p className="meta">{view.description}</p>}
        {view?.content && <div className="study-text">{view.content}</div>}
      </Modal>

      <Modal wide open={!!form} onClose={() => !busy && setForm(null)} title={form?.id ? 'Editar documento' : 'Novo documento'}
        footer={<><Button onClick={() => setForm(null)}>Cancelar</Button><Button variant="primary" loading={busy} onClick={save}>Salvar</Button></>}>
        {form && (
          <>
            <Field id="ap-title" label="Título" maxLength={120} value={form.title} onChange={e => set({ title: e.target.value })} />
            <Field id="ap-desc" label="Descrição (opcional)" maxLength={500} value={form.description} onChange={e => set({ description: e.target.value })} />
            <div className="field"><label htmlFor="ap-cat">Categoria</label>
              <select id="ap-cat" className="form-select" value={form.category} onChange={e => set({ category: e.target.value })}>{CATS.map(c => <option key={c}>{c}</option>)}</select></div>
            <div className="field"><label htmlFor="ap-rank">Patente mínima</label>
              <select id="ap-rank" className="form-select" value={form.minRankId} onChange={e => set({ minRankId: e.target.value })}>
                <option value="">Escolha…</option>{options.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
            <div className="field"><label htmlFor="ap-file">Arquivo PDF (até 4 MB)</label>
              <input id="ap-file" type="file" accept="application/pdf" onChange={e => set({ file: e.target.files[0] || null })} />
              {form.fileName && <label className="chk"><input type="checkbox" checked={form.removeFile} onChange={e => set({ removeFile: e.target.checked })} />Remover o PDF atual ({form.fileName})</label>}</div>
            <div className="field"><label htmlFor="ap-content">Texto (opcional se houver PDF)</label>
              <textarea id="ap-content" className="textarea" rows="8" maxLength={50000} value={form.content} onChange={e => set({ content: e.target.value })} /></div>
            {err && <p className="err" role="alert">{err}</p>}
          </>
        )}
      </Modal>

      <ConfirmModal open={!!del} onClose={() => setDel(null)} tone="danger" title="Excluir documento" confirmLabel="Excluir" onConfirm={remove}>
        <p style={{ margin: 0 }}>Excluir <strong>{del?.title}</strong>? Essa ação não pode ser desfeita.</p>
      </ConfirmModal>
    </>
  )
}
