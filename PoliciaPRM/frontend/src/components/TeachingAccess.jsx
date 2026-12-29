import { useState } from 'react'
import { ConfirmModal, useToast } from './ui/index.js'
import { api } from '../services/api.js'

const MODULES = [['apostila', 'Apostila'], ['avaliacoes', 'Avaliações']]

// Atalho para a divisão de ensino. Só preenche as permissões dos cargos, que continuam editáveis abaixo.
export default function TeachingAccess({ divisionId, roles, onChange }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [off, setOff] = useState(null)
  const lead = roles?.find(r => r.kind === 'lider')

  const save = async (module, enabled) => {
    setBusy(true)
    try {
      await api(`/divisions/${divisionId}/teaching`, { method: 'PUT', body: { module, enabled } })
      toast(enabled ? 'Acesso liberado.' : 'Acesso removido.')
      onChange()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
      setOff(null)
    }
  }

  return (
    <div className="card" style={{ marginTop: 24 }}>
      <h2 style={{ fontSize: 16, marginBottom: 4 }}>Ensino</h2>
      <p className="meta" style={{ margin: '0 0 12px' }}>Líder e Vice-líder passam a gerenciar; Integrante passa a acessar a página. Ajuste cada cargo abaixo, se precisar.</p>
      <div className="stack" style={{ gap: 8 }}>
        {MODULES.map(([key, label]) => (
          <label className="chk" key={key}>
            <input type="checkbox" disabled={busy || !roles} checked={!!lead?.permissions.includes(`${key}.manage`)}
              onChange={e => (e.target.checked ? save(key, true) : setOff([key, label]))} />
            Esta divisão administra: {label}
          </label>
        ))}
      </div>
      <ConfirmModal open={!!off} onClose={() => setOff(null)} tone="danger" title="Remover acesso" confirmLabel="Remover" onConfirm={() => save(off[0], false)}>
        <p style={{ margin: 0 }}>Todos os cargos desta divisão perdem as permissões de {off?.[1]}.</p>
      </ConfirmModal>
    </div>
  )
}
