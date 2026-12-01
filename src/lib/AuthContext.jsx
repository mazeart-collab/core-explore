import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { comptesDisponibles, effacerDonneesLocales, getSupabase } from './comptes'

// Session de l'utilisateur connecté et son profil (rôle, nom, acceptation des conditions).
// Quand les comptes sont désactivés, `actif` vaut false et rien n'est chargé : la V1 est inchangée.
const AuthContext = createContext({ actif: false, statut: 'pret', session: null, profil: null })

export function AuthProvider({ children }) {
  const actif = comptesDisponibles()
  const [statut, setStatut] = useState(actif ? 'chargement' : 'pret')
  const [session, setSession] = useState(null)
  const [profil, setProfil] = useState(undefined) // undefined : en cours de chargement ; null : introuvable
  const [supabase, setSupabase] = useState(null)

  const chargerProfil = useCallback(async (sb, s) => {
    if (!s) return setProfil(null)
    const { data, error } = await sb.from('profils').select('id, role, nom, conditions_acceptees_le').eq('id', s.user.id).maybeSingle()
    setProfil(error ? null : (data ?? null))
  }, [])

  useEffect(() => {
    if (!actif) return
    let annule = false
    let abonnement
    getSupabase().then(async (sb) => {
      if (annule || !sb) return
      setSupabase(sb)
      const { data } = await sb.auth.getSession()
      if (annule) return
      setSession(data.session)
      await chargerProfil(sb, data.session)
      // Chaque visite compte comme une connexion (suppression après 24 mois sans connexion).
      if (data.session)
        sb.from('profils').update({ derniere_connexion: new Date().toISOString() }).eq('id', data.session.user.id).then(() => {})
      if (!annule) setStatut('pret')
      abonnement = sb.auth.onAuthStateChange((evenement, s) => {
        setSession(s)
        // Différé : un appel à la base dans ce rappel bloquerait la session (recommandation Supabase).
        setTimeout(() => {
          chargerProfil(sb, s)
          if (evenement === 'SIGNED_IN' && s)
            sb.from('profils').update({ derniere_connexion: new Date().toISOString() }).eq('id', s.user.id).then(() => {})
        }, 0)
      }).data.subscription
    })
    return () => {
      annule = true
      abonnement?.unsubscribe()
    }
  }, [actif, chargerProfil])

  const value = useMemo(
    () => ({
      actif,
      statut,
      session,
      profil,
      supabase,
      email: session?.user?.email ?? null,
      conditionsAcceptees: Boolean(profil?.conditions_acceptees_le),
      envoyerLien: async (email, retour = '/mon-compte') => {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}${retour}` },
        })
        return error
      },
      // Comptes de test créés dans Supabase (Authentication > Users > Add user), sans e-mail.
      connexionMotDePasse: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return error
      },
      supprimerCompte: async () => {
        const { error } = await supabase.rpc('supprimer_mon_compte')
        if (error) return error
        await supabase.auth.signOut().catch(() => {})
        effacerDonneesLocales()
        window.location.assign('/?compte-supprime')
        return null
      },
      deconnexion: async () => {
        await supabase.auth.signOut()
        // Appareil partagé : on ne laisse ni le portrait ni le panier derrière soi.
        effacerDonneesLocales()
        window.location.assign('/')
      },
      majProfil: async (champs) => {
        const { error } = await supabase.from('profils').update(champs).eq('id', session.user.id)
        if (!error) await chargerProfil(supabase, session)
        return error
      },
    }),
    [actif, statut, session, profil, supabase, chargerProfil],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export const useAuth = () => useContext(AuthContext)
