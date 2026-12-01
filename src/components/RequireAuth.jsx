import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../lib/AuthContext'

/**
 * Réserve les pages de l'outil aux personnes connectées ayant accepté les conditions
 * (décision du 01/12/2026 : pas de mode sans compte). Sans effet quand les comptes sont désactivés.
 */
export default function RequireAuth() {
  const { actif, statut, session, conditionsAcceptees, profil } = useAuth()
  const { pathname, search } = useLocation()
  if (!actif) return <Outlet />
  if (statut === 'chargement' || (session && profil === undefined)) return <p className="py-12 text-center text-slate-500">Chargement…</p>
  if (!session) return <Navigate to={pathname === '/' ? '/connexion' : `/connexion?retour=${encodeURIComponent(pathname + search)}`} replace />
  if (!conditionsAcceptees) return <Navigate to={`/mon-compte?retour=${encodeURIComponent(pathname + search)}`} replace />
  return <Outlet />
}
