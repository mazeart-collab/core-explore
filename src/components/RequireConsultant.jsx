import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../lib/AuthContext'

/** Pages réservées aux consultants (et à l'administrateur). */
export default function RequireConsultant() {
  const { actif, profil } = useAuth()
  if (!actif) return <Navigate to="/" replace />
  if (!['consultant', 'admin'].includes(profil?.role)) return <Navigate to="/mon-compte" replace />
  return <Outlet />
}
