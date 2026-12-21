import { useMemo } from 'react'
import { fitDocument } from '../utils/fitDocument.js'
import '../styles/doc-body.css'

// Corpo de documento/script. Recebe SOMENTE HTML que já passou pelo sanitizador do servidor.
export default function DocBody({ html, className = '', ...props }) {
  const doc = useMemo(() => fitDocument(html), [html])
  return <div {...props} className={`card prose ${doc.bleed ? 'prose--bleed' : ''} ${className}`} dangerouslySetInnerHTML={{ __html: doc.html }} />
}
