import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import MonConsultant from '../components/MonConsultant'
import { lireCodeEnAttente, oublierCodeEnAttente } from '../lib/invitation'
import { ConfirmDialog, PageTitle, buttonPrimary, buttonSecondary } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { cheminRetour } from '../lib/retour'

const ROLES = { beneficiaire: 'Bénéficiaire', consultant: 'Consultant·e', admin: 'Administrateur' }

const champ =
  'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30'

function Conditions() {
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
      <li>Vos réponses (portrait, panier de métiers) sont enregistrées dans une base hébergée à Paris.</li>
      <li>
        Elles ne sont visibles par votre consultant·e que si vous vous liez à lui ou à elle avec son code, et vous
        pouvez retirer cet accès à tout moment.
      </li>
      <li>
        Le texte libre que vous soumettez à l’analyse IA est transmis à Anthropic (Claude) pour être traduit en
        critères, sans votre nom ni votre e-mail ; il n’est pas conservé par CORE Explore. N’y indiquez pas
        d’informations de santé ou de situation personnelle sensible.
      </li>
      <li>
        Vous pouvez télécharger vos données et supprimer votre compte. Sans connexion pendant 24 mois, votre compte est
        supprimé, après un e-mail de rappel.
      </li>
      <li>CORE Explore ouvre des pistes d’exploration : il ne remplace pas l’accompagnement de votre consultant·e.</li>
    </ul>
  )
}

function PremiereConnexion({ retour }) {
  const { majProfil, profil, supabase } = useAuth()
  const navigate = useNavigate()
  const [nom, setNom] = useState(profil?.nom ?? '')
  const [accepte, setAccepte] = useState(false)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  // Arrivée par un lien d'invitation : la liaison est proposée ici, avec son propre accord.
  const [code] = useState(() => (profil?.role === 'beneficiaire' ? lireCodeEnAttente() : ''))
  const [consultant, setConsultant] = useState('')
  const [partage, setPartage] = useState(false)

  useEffect(() => {
    if (!code) return
    supabase.rpc('consultant_par_code', { code }).then(({ data }) => setConsultant(data || ''))
  }, [code, supabase])

  async function valider(e) {
    e.preventDefault()
    setEnvoi(true)
    const err = await majProfil({ nom: nom.trim() || null, conditions_acceptees_le: new Date().toISOString() })
    if (err) {
      setEnvoi(false)
      setErreur('L’enregistrement a échoué. Réessayez dans un instant.')
      return
    }
    if (consultant && partage) {
      const { error } = await supabase.rpc('rejoindre_consultant', { code })
      if (!error) oublierCodeEnAttente()
    }
    setEnvoi(false)
    // Sans accord de partage, la proposition reste visible dans Mon compte.
    navigate(consultant && !partage ? '/mon-compte' : retour, { replace: true })
  }

  return (
    <form onSubmit={valider} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Bienvenue ! Deux informations avant de commencer</h2>
      <label className="block">
        <span className="text-sm font-medium text-slate-700">Votre prénom et nom (facultatif)</span>
        <span className="block text-xs text-slate-500">Affiché à votre consultant·e si vous vous liez à lui ou à elle.</span>
        <input type="text" maxLength={120} autoComplete="name" value={nom} onChange={(e) => setNom(e.target.value)} className={champ} />
      </label>
      <div>
        <p className="text-sm font-medium text-slate-700">Comment vos données sont utilisées</p>
        <div className="mt-2">
          <Conditions />
        </div>
      </div>
      <label className="flex items-start gap-3 text-sm text-slate-800">
        <input type="checkbox" required checked={accepte} onChange={(e) => setAccepte(e.target.checked)} className="mt-0.5 size-4 accent-teal-700" />
        <span>J’ai lu ces informations et j’accepte que mes réponses soient enregistrées dans ces conditions.</span>
      </label>
      {consultant && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 p-4">
          <p className="text-sm font-medium text-teal-900">Invitation de {consultant}</p>
          <p className="mt-1 text-sm text-teal-900">
            En acceptant, {consultant} pourra consulter, sans les modifier, votre portrait, vos pistes de métiers et
            votre panier (avec vos notes), ainsi que le nombre d’analyses par IA utilisées. Vous pourrez retirer cet accès
            à tout moment depuis Mon compte.
          </p>
          <label className="mt-3 flex items-start gap-3 text-sm text-slate-800">
            <input type="checkbox" checked={partage} onChange={(e) => setPartage(e.target.checked)} className="mt-0.5 size-4 accent-teal-700" />
            <span>J’accepte de partager mon dossier avec {consultant}.</span>
          </label>
        </div>
      )}
      {erreur && (
        <p className="text-sm text-red-700" role="alert">
          {erreur}
        </p>
      )}
      <button type="submit" className={buttonPrimary} disabled={!accepte || envoi}>
        {envoi ? 'Enregistrement…' : 'Commencer'}
      </button>
    </form>
  )
}

function Compte() {
  const { email, profil, majProfil, deconnexion, supprimerCompte } = useAuth()
  const [supprimer, setSupprimer] = useState(false)
  const [erreurSuppr, setErreurSuppr] = useState('')
  const [nom, setNom] = useState(profil?.nom ?? '')
  const [message, setMessage] = useState('')

  async function enregistrer(e) {
    e.preventDefault()
    const err = await majProfil({ nom: nom.trim() || null })
    setMessage(err ? 'L’enregistrement a échoué.' : 'Enregistré.')
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-slate-500">Adresse e-mail</dt>
          <dd className="font-medium text-slate-900">{email}</dd>
          <dt className="text-slate-500">Type de compte</dt>
          <dd className="font-medium text-slate-900">{ROLES[profil?.role] ?? '—'}</dd>
        </dl>
        <form onSubmit={enregistrer} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1">
            <span className="text-sm font-medium text-slate-700">Prénom et nom</span>
            <input type="text" maxLength={120} value={nom} onChange={(e) => setNom(e.target.value)} className={champ} />
          </label>
          <button type="submit" className={buttonSecondary}>
            Enregistrer
          </button>
        </form>
        {message && (
          <p className="mt-2 text-sm text-slate-600" role="status">
            {message}
          </p>
        )}
      </section>
      {profil?.role === 'beneficiaire' && <MonConsultant />}
      {['consultant', 'admin'].includes(profil?.role) && (
        <Link to="/consultant" className={buttonPrimary}>
          Ouvrir mon espace consultant
        </Link>
      )}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Vos données</h2>
        <div className="mt-3">
          <Conditions />
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Link to="/mes-donnees" className={buttonSecondary}>
            Voir et télécharger mes données
          </Link>
          <button type="button" className="text-sm font-medium text-rose-700 underline" onClick={() => setSupprimer(true)}>
            Supprimer mon compte
          </button>
          <Link to="/confidentialite" className="text-sm text-slate-600 underline">
            Politique de confidentialité
          </Link>
        </div>
        {erreurSuppr && (
          <p className="mt-2 text-sm text-red-700" role="alert">
            {erreurSuppr}
          </p>
        )}
      </section>
      <ConfirmDialog
        open={supprimer}
        title="Supprimer définitivement votre compte ?"
        confirmLabel="Supprimer mon compte"
        onCancel={() => setSupprimer(false)}
        onConfirm={async () => {
          setSupprimer(false)
          const err = await supprimerCompte()
          if (err) setErreurSuppr('La suppression a échoué. Réessayez, ou contactez votre consultant·e.')
        }}
      >
        Votre portrait, votre panier, vos notes et le partage avec votre consultant·e seront effacés immédiatement et ne
        pourront pas être récupérés. Pensez à télécharger vos données avant, si vous souhaitez les garder.
      </ConfirmDialog>
      <button type="button" className={buttonSecondary} onClick={deconnexion}>
        Se déconnecter
      </button>
    </div>
  )
}

export default function MonCompte() {
  const { actif, statut, session, profil, conditionsAcceptees } = useAuth()
  const [params] = useSearchParams()
  const retour = cheminRetour(params.get('retour'))

  if (!actif) return <Navigate to="/" replace />
  if (statut === 'chargement' || (session && profil === undefined)) return <p className="py-12 text-center text-slate-500">Chargement…</p>
  if (!session) return <Navigate to="/connexion?retour=%2Fmon-compte" replace />
  if (profil === null)
    return (
      <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        Votre compte n’a pas pu être chargé. Rechargez la page ; si le problème continue, contactez votre consultant·e.
      </p>
    )

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Mon compte" />
      {conditionsAcceptees ? <Compte /> : <PremiereConnexion retour={retour} />}
    </div>
  )
}
