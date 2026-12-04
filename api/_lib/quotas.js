// Contrôle des quotas d'analyses IA côté serveur, quand les comptes sont actifs.
// Variables : VITE_COMPTES_ACTIFS=oui, SUPABASE_URL (ou VITE_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY (secrète),
// PLAFOND_MENSUEL_USD (facultatif, 20 par défaut : au-delà, l'IA se coupe pour tout le monde).
import { createClient } from '@supabase/supabase-js'
import { debutsPeriode, quotasDe } from '../../src/lib/quotas.js'

export const comptesActifs = () => process.env.VITE_COMPTES_ACTIFS === 'oui'

let admin = null
function clientAdmin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !cle) return null
  admin ||= createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false } })
  return admin
}

const refus = (status, error, code) => ({ ok: false, status, error, code })

/**
 * Vérifie la connexion et les quotas. Renvoie { ok: true, utilisateur, restant, enregistrer(fonction, modele, usage, cout) }
 * ou { ok: false, status, error, code }.
 */
export async function verifierQuota(req) {
  const sb = clientAdmin()
  if (!sb) return refus(503, 'Service non configuré', 'config')
  const jeton = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '')
  if (!jeton) return refus(401, 'Connexion requise', 'connexion')
  const { data: u, error: errU } = await sb.auth.getUser(jeton)
  if (errU || !u?.user) {
    console.error('quotas getUser', errU?.status, errU?.message)
    return refus(401, 'Connexion requise', 'connexion')
  }
  const id = u.user.id

  const { jour, mois } = debutsPeriode()
  const [profil, usageMois, global] = await Promise.all([
    sb.from('profils').select('role, quota_jour, quota_mois').eq('id', id).maybeSingle(),
    sb.from('usage_ia').select('cree_le').eq('utilisateur_id', id).gte('cree_le', mois),
    sb.from('usage_ia').select('cout_usd').gte('cree_le', mois),
  ])
  if (profil.error || usageMois.error || global.error) {
    const err = profil.error || usageMois.error || global.error
    console.error('quotas base', err.code, err.message)
    return refus(503, 'Service momentanément indisponible', 'base')
  }

  const plafond = Number(process.env.PLAFOND_MENSUEL_USD || 20)
  const depense = global.data.reduce((s, r) => s + Number(r.cout_usd), 0)
  if (depense >= plafond) return refus(429, 'L’analyse par IA est en pause jusqu’au mois prochain.', 'plafond')

  const q = quotasDe(profil.data)
  const nMois = usageMois.data.length
  const nJour = usageMois.data.filter((r) => r.cree_le >= jour).length
  if (q.jour !== null && nJour >= q.jour) return refus(429, `Vous avez utilisé vos ${q.jour} analyses par IA du jour.`, 'jour')
  if (q.mois !== null && nMois >= q.mois) return refus(429, `Vous avez utilisé vos ${q.mois} analyses par IA du mois.`, 'mois')

  return {
    ok: true,
    utilisateur: id,
    restant: { jour: q.jour === null ? null : q.jour - nJour - 1, mois: q.mois === null ? null : q.mois - nMois - 1 },
    enregistrer: async (fonction, modele, usage, cout) => {
      const { error } = await sb.from('usage_ia').insert({
        utilisateur_id: id,
        fonction,
        modele,
        tokens_entree: (usage?.input_tokens || 0) + (usage?.cache_read_input_tokens || 0) + (usage?.cache_creation_input_tokens || 0),
        tokens_sortie: usage?.output_tokens || 0,
        cout_usd: cout,
      })
      if (error) console.error('usage_ia', error.code, error.message)
    },
  }
}
