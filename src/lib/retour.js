/** Chemin interne sûr pour un paramètre ?retour= (refuse les adresses externes). */
export function cheminRetour(valeur, defaut = '/ce-qui-m-anime') {
  return typeof valeur === 'string' && valeur.startsWith('/') && !valeur.startsWith('//') && !valeur.includes('\\')
    ? valeur
    : defaut
}
