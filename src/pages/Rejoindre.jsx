import { Navigate, useParams } from 'react-router'
import { CLE_CODE_EN_ATTENTE } from '../components/MonConsultant'

/** Lien d'invitation d'un consultant (/rejoindre/CODE) : le code est gardé le temps de se connecter. */
export default function Rejoindre() {
  const { code } = useParams()
  try {
    if (/^[A-Z2-9]{4}-[A-Z2-9]{4}$/i.test(code || '')) window.sessionStorage.setItem(CLE_CODE_EN_ATTENTE, code.toUpperCase())
  } catch {
    // stockage indisponible : la personne saisira le code à la main
  }
  return <Navigate to="/mon-compte" replace />
}
