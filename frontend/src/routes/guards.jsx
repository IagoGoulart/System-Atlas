import { Navigate } from 'react-router-dom'; import { useAuth } from '../context/AuthContext.jsx'; import AccessDenied from '../components/AccessDenied.jsx'
export function RequireAuth({ children }) { const { loading, user } = useAuth(); if (loading) return <div className="empty" style={{ minHeight: '60vh' }}>Carregando</div>; return user ? children : <Navigate to="/login" replace /> }
export function RequirePermission({ perm, children }) { const { user } = useAuth(); return user?.permissions.includes(perm) ? children : <AccessDenied /> }
