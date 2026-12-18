import { useCallback, useEffect, useState } from 'react'; import { api } from '../services/api.js'
// useApi('/caminho') busca os dados e devolve { data, loading, error, reload }. Passe null para não buscar.
export function useApi(path) {
  const [tick, setTick] = useState(0); const [s, set] = useState({ data: null, loading: !!path, error: '' }); const reload = useCallback(() => setTick(t => t + 1), [])
  useEffect(() => { if (!path) { set({ data: null, loading: false, error: '' }); return } let alive = true; set(x => ({ ...x, loading: true, error: '' }))
    api(path).then(d => alive && set({ data: d, loading: false, error: '' })).catch(e => alive && set({ data: null, loading: false, error: e.message })); return () => { alive = false } }, [path, tick])
  return { ...s, reload }
}
export function useDebounced(value, ms = 300) { const [v, setV] = useState(value); useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms]); return v }
