const CLE_CODE_EN_ATTENTE = 'core-explore:code-invitation'

// Code reçu par lien d'invitation, gardé 30 jours dans le navigateur : il survit au lien de connexion
// ouvert dans un nouvel onglet.
const DUREE_CODE_MS = 30 * 24 * 3600 * 1000
export function memoriserCodeEnAttente(code) {
  try {
    window.localStorage.setItem(CLE_CODE_EN_ATTENTE, JSON.stringify({ code, le: Date.now() }))
  } catch {
    // stockage indisponible : la personne saisira le code à la main
  }
}
export function lireCodeEnAttente() {
  try {
    const v = JSON.parse(window.localStorage.getItem(CLE_CODE_EN_ATTENTE) || 'null')
    return v && Date.now() - v.le < DUREE_CODE_MS ? v.code : ''
  } catch {
    return ''
  }
}
export function oublierCodeEnAttente() {
  try {
    window.localStorage.removeItem(CLE_CODE_EN_ATTENTE)
  } catch {
    // rien à faire
  }
}

