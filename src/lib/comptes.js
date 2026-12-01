// Comptes utilisateurs (V2, en préparation sur une branche dédiée).
// Tout le code des comptes est inactif tant que VITE_COMPTES_ACTIFS ne vaut pas « oui » :
// la V1 en ligne fonctionne alors exactement comme avant, sans charger Supabase.
//
// Variables d'environnement (Vercel > Settings > Environment Variables, environnement Preview d'abord) :
// - VITE_COMPTES_ACTIFS : « oui » pour activer les comptes
// - VITE_SUPABASE_URL : « Project URL » du projet Supabase (région Paris)
// - VITE_SUPABASE_ANON_KEY : clé publique « anon » / « publishable » (sans danger côté navigateur :
//   les règles d'accès de la base protègent les données)
// La clé secrète « service_role » ne doit JAMAIS avoir le préfixe VITE_ ni être utilisée dans le navigateur.

const env = import.meta.env

export const COMPTES_ACTIFS = env.VITE_COMPTES_ACTIFS === 'oui'

const URL = env.VITE_SUPABASE_URL
const ANON_KEY = env.VITE_SUPABASE_ANON_KEY

/** true si les comptes sont activés et que le projet Supabase est configuré. */
export const comptesDisponibles = () => Boolean(COMPTES_ACTIFS && URL && ANON_KEY)

let clientPromise = null

/**
 * Client Supabase, chargé à la demande (la bibliothèque n'est pas téléchargée quand les comptes sont désactivés).
 * Renvoie null si les comptes ne sont pas disponibles.
 */
export function getSupabase() {
  if (!comptesDisponibles()) return Promise.resolve(null)
  clientPromise ||= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL, ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } }),
  )
  return clientPromise
}
