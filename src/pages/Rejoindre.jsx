import { Navigate, useParams } from 'react-router'
import { useAuth } from '../lib/AuthContext'
import { memoriserCodeEnAttente } from '../lib/invitation'

/**
 * Lien d'invitation d'un consultant (/rejoindre/CODE) : le code est gardé, puis la personne se connecte
 * (ou crée son compte) et la liaison lui est proposée dès son arrivée.
 */
export default function Rejoindre() {
  const { code } = useParams()
  const { statut, session } = useAuth()
  if (/^[A-Z2-9]{4}-[A-Z2-9]{4}$/i.test(code || '')) memoriserCodeEnAttente(code.toUpperCase())
  if (statut === 'chargement') return <p className="py-12 text-center text-slate-500">Chargement…</p>
  return <Navigate to={session ? '/mon-compte' : '/connexion?invitation&retour=%2Fmon-compte'} replace />
}
