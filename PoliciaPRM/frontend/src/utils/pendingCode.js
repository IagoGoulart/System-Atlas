// Guarda o código do CADASTRO (nunca a senha) para a tela voltar se o celular recarregar ou fechar a aba.
const KEY = 'atlas:cadastro-codigo'
export const savePendingCode = data => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* sem armazenamento: segue só na memória */ } }
export const clearPendingCode = () => { try { localStorage.removeItem(KEY) } catch { /* nada a limpar */ } }
export const loadPendingCode = () => {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.nick && d.code && d.expiresAt > Date.now() - 3600e3) return d } catch { /* dado inválido */ }
  clearPendingCode(); return null
}
