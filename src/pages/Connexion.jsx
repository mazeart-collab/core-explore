import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { PageTitle, buttonPrimary } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { cheminRetour } from '../lib/retour'

export default function Connexion() {
  const { actif, statut, session, envoyerLien, connexionMotDePasse } = useAuth()
  const [params] = useSearchParams()
  const retour = cheminRetour(params.get('retour'), '/')
  const [email, setEmail] = useState('')
  const [etat, setEtat] = useState('saisie') // saisie | envoi | envoye | erreur
  const [message, setMessage] = useState('')
  // Secours : mot de passe, pour les comptes auxquels l'équipe a donné un mot de passe dans Supabase.
  const [modeTest, setModeTest] = useState(params.has('mot-de-passe'))
  const [motDePasse, setMotDePasse] = useState('')

  if (!actif) return <Navigate to="/" replace />
  if (statut === 'chargement') return <p className="py-12 text-center text-slate-500">Chargement…</p>
  if (session) return <Navigate to={retour} replace />

  async function envoyer(e) {
    e.preventDefault()
    setEtat('envoi')
    if (modeTest) {
      const erreur = await connexionMotDePasse(email.trim(), motDePasse)
      if (erreur) {
        setEtat('erreur')
        setMessage('E-mail ou mot de passe incorrect.')
      }
      return
    }
    const erreur = await envoyerLien(email.trim(), retour)
    if (erreur) {
      setEtat('erreur')
      setMessage(
        erreur.status === 429
          ? 'Trop de demandes en peu de temps. Patientez quelques minutes puis réessayez.'
          : 'L’envoi du lien a échoué. Vérifiez l’adresse e-mail et réessayez.',
      )
    } else setEtat('envoye')
  }

  return (
    <div className="mx-auto max-w-md">
      <img src="/logo-core.svg" alt="CORE – Bilans, ateliers, retraites" className="mx-auto mb-8 h-20 w-auto" />
      <PageTitle title="Se connecter ou créer un compte">
        <p>
          CORE Explore est réservé aux personnes accompagnées par un·e consultant·e CORE. Indiquez votre adresse e-mail :
          vous recevrez un lien de connexion. Si vous n’avez pas encore de compte, il sera créé à ce moment-là.
        </p>
      </PageTitle>
      {params.has('invitation') && (
        <p className="mb-4 rounded-lg border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900" role="status">
          Votre consultant·e vous invite à partager votre dossier. Connectez-vous ou créez votre compte : l’invitation vous
          sera proposée juste après.
        </p>
      )}
      {etat === 'envoye' ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-5 text-sm text-teal-900" role="status">
          <p className="font-semibold">Vérifiez votre boîte mail.</p>
          <p className="mt-2">
            Un lien de connexion a été envoyé à <strong>{email.trim()}</strong>. Ouvrez-le sur cet appareil. Pensez à
            regarder dans les courriers indésirables.
          </p>
          <button type="button" className="mt-4 font-medium text-teal-800 underline" onClick={() => setEtat('saisie')}>
            Utiliser une autre adresse
          </button>
        </div>
      ) : (
        <form onSubmit={envoyer} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Adresse e-mail</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
            />
          </label>
          {modeTest && (
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Mot de passe</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
              />
            </label>
          )}
          {etat === 'erreur' && (
            <p className="text-sm text-red-700" role="alert">
              {message}
            </p>
          )}
          <button type="submit" className={`${buttonPrimary} w-full`} disabled={etat === 'envoi' || !email.trim()}>
            {etat === 'envoi' ? 'Envoi…' : modeTest ? 'Se connecter' : 'Recevoir mon lien de connexion'}
          </button>
          <button
            type="button"
            className="w-full text-sm font-medium text-teal-800 underline"
            onClick={() => {
              setModeTest(!modeTest)
              setEtat('saisie')
            }}
          >
            {modeTest ? 'Recevoir plutôt un lien par e-mail' : 'Se connecter avec un mot de passe'}
          </button>
          {modeTest && (
            <p className="text-xs text-slate-500">
              Pas de mot de passe ? Demandez-en un à votre consultant·e, ou recevez un lien par e-mail.
            </p>
          )}
        </form>
      )}
    </div>
  )
}
