import { useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext'
import { signalerErreurSauvegarde } from './comptes'
import { useStoredState } from './useStoredState'

// Clé qui retient à qui appartiennent les données gardées sur l'appareil.
export const CLE_PROPRIETAIRE = 'core-explore:proprietaire'
const DELAI_ENVOI = 800 // ms : regroupe les clics rapides en un seul enregistrement

function lireProprietaire() {
  try {
    return window.localStorage.getItem(CLE_PROPRIETAIRE)
  } catch {
    return null
  }
}
function ecrireProprietaire(id) {
  try {
    window.localStorage.setItem(CLE_PROPRIETAIRE, id)
  } catch {
    // stockage indisponible : sans conséquence, la base reste la référence
  }
}

/**
 * Comme useStoredState (copie sur l'appareil), plus, quand la personne est connectée,
 * un enregistrement dans la table `table` (portraits ou paniers) de son compte.
 * - À la connexion : la version en base l'emporte. S'il n'y en a pas encore, ce qui a été saisi
 *   sur cet appareil sans compte est récupéré (jamais les données d'une autre personne).
 * - Ensuite, chaque modification est enregistrée en base après un court délai.
 * Sans comptes actifs, le comportement est exactement celui de la V1.
 */
export function useSyncedState(table, key, initial, revive, { session: sessionStorage = false, estVide } = {}) {
  const [value, setValue] = useStoredState(key, initial, revive, { session: sessionStorage })
  const { actif, session, supabase } = useAuth()
  const userId = actif ? session?.user?.id : null
  const [pretPour, setPretPour] = useState(null) // id de l'utilisateur dont les données sont chargées
  const valeurRef = useRef(value)
  useEffect(() => {
    valeurRef.current = value
  }, [value])

  // Chargement depuis la base à la connexion.
  useEffect(() => {
    if (!userId || !supabase) return
    let annule = false
    ;(async () => {
      const { data, error } = await supabase.from(table).select('donnees').eq('beneficiaire_id', userId).maybeSingle()
      if (annule) return
      if (error) {
        signalerErreurSauvegarde(error)
        return
      }
      const proprietaire = lireProprietaire()
      if (data) {
        setValue(revive(data.donnees))
      } else if (proprietaire && proprietaire !== userId) {
        setValue(initial) // données d'une autre personne sur cet appareil : on ne les reprend pas
      } else if (!estVide?.(valeurRef.current)) {
        const r = await supabase.from(table).upsert({ beneficiaire_id: userId, donnees: valeurRef.current })
        if (r.error) signalerErreurSauvegarde(r.error)
      }
      if (annule) return
      ecrireProprietaire(userId)
      setPretPour(userId)
    })()
    return () => {
      annule = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un seul chargement par utilisateur
  }, [userId, supabase, table])

  // Enregistrement en base de chaque modification, une fois les données chargées.
  const premierPassage = useRef(true)
  useEffect(() => {
    if (!userId || pretPour !== userId) return
    if (premierPassage.current) {
      premierPassage.current = false // la valeur vient d'être chargée : rien à renvoyer
      return
    }
    const t = setTimeout(async () => {
      const { error } = await supabase
        .from(table)
        .upsert({ beneficiaire_id: userId, donnees: value, maj_le: new Date().toISOString() })
      if (error) signalerErreurSauvegarde(error)
    }, DELAI_ENVOI)
    return () => clearTimeout(t)
  }, [value, userId, pretPour, supabase, table])

  return [value, setValue]
}
