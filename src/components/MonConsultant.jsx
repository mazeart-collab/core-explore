import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import { ConfirmDialog, buttonPrimary, buttonSecondary } from './ui'

export const CLE_CODE_EN_ATTENTE = 'core-explore:code-invitation'
const dateFr = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

function lireCodeEnAttente() {
  try {
    return window.sessionStorage.getItem(CLE_CODE_EN_ATTENTE) || ''
  } catch {
    return ''
  }
}
function oublierCodeEnAttente() {
  try {
    window.sessionStorage.removeItem(CLE_CODE_EN_ATTENTE)
  } catch {
    // rien à faire
  }
}

const PARTAGE = ['votre portrait et sa synthèse', 'vos pistes de métiers et votre panier (avec vos notes)', 'le nombre d’analyses par IA utilisées']

/** Section « Mon consultant » de la page Mon compte (bénéficiaire). */
export default function MonConsultant() {
  const { supabase } = useAuth()
  const [liaison, setLiaison] = useState(undefined) // undefined : chargement ; null : aucun consultant
  const [journal, setJournal] = useState([])
  const [code, setCode] = useState(lireCodeEnAttente)
  const [apercu, setApercu] = useState(null) // nom du consultant trouvé pour le code
  const [accord, setAccord] = useState(false)
  const [erreur, setErreur] = useState('')
  const [confirmer, setConfirmer] = useState(false)
  const [occupe, setOccupe] = useState(false)

  const lire = useCallback(
    () =>
      Promise.all([
        supabase.rpc('mon_consultant'),
        supabase.from('journal_acces').select('cree_le').order('cree_le', { ascending: false }).limit(10),
      ]),
    [supabase],
  )
  const appliquer = ([l, j]) => {
    setLiaison(l.error ? null : (l.data?.[0] ?? null))
    setJournal(j.data ?? [])
  }
  const charger = () => lire().then(appliquer)

  useEffect(() => {
    let annule = false
    const rafraichir = () => document.visibilityState === 'visible' && lire().then((r) => !annule && appliquer(r))
    rafraichir()
    // Mise à jour au retour sur l'onglet (ex. : le consultant vient de clôturer le bilan).
    document.addEventListener('visibilitychange', rafraichir)
    window.addEventListener('focus', rafraichir)
    return () => {
      annule = true
      document.removeEventListener('visibilitychange', rafraichir)
      window.removeEventListener('focus', rafraichir)
    }
  }, [lire])

  // Un code reçu par lien (/rejoindre/CODE) est vérifié automatiquement.
  useEffect(() => {
    if (code && liaison === null && !apercu) verifier()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule vérification à l'ouverture
  }, [liaison])

  async function verifier(e) {
    e?.preventDefault()
    setErreur('')
    const { data, error } = await supabase.rpc('consultant_par_code', { code: code.trim() })
    if (error || !data) setErreur('Ce code ne correspond à aucun consultant. Vérifiez-le auprès de votre consultant·e.')
    else setApercu(data)
  }

  async function action(fn, args) {
    setOccupe(true)
    setErreur('')
    const { error } = await supabase.rpc(fn, args)
    setOccupe(false)
    if (error) setErreur('L’opération a échoué. Réessayez dans un instant.')
    return !error
  }

  async function lier() {
    if (await action('rejoindre_consultant', { code: code.trim() })) {
      oublierCodeEnAttente()
      setApercu(null)
      setCode('')
      setAccord(false)
      charger()
    }
  }

  if (liaison === undefined) return null

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="titre-consultant">
      <h2 id="titre-consultant" className="font-semibold text-slate-900">
        Mon consultant·e
      </h2>

      {liaison?.statut === 'active' && (
        <div className="mt-3 space-y-3 text-sm text-slate-700">
          <p>
            Vous êtes lié·e à <strong>{liaison.nom_public}</strong> depuis le {dateFr(liaison.debut)}. Il ou elle voit{' '}
            {PARTAGE.join(', ')}, sans pouvoir les modifier.
          </p>
          <button type="button" className={buttonSecondary} onClick={() => setConfirmer(true)}>
            Retirer l’accès
          </button>
        </div>
      )}

      {liaison?.statut === 'cloture_demandee' && (
        <div className="mt-3 space-y-3 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
          <p>
            <strong>{liaison.nom_public}</strong> a clôturé votre bilan de compétences. Son accès à votre dossier est
            suspendu en attendant votre réponse.
          </p>
          <p className="font-medium">
            Autorisez-vous {liaison.nom_public} à garder l’accès à votre dossier et à ses notes de séance, pour l’entretien
            de suivi (3 ans maximum, retirable à tout moment) ?
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className={buttonPrimary} disabled={occupe} onClick={async () => (await action('repondre_cloture', { autoriser_suivi: true })) && charger()}>
              Oui, j’autorise le suivi
            </button>
            <button type="button" className={buttonSecondary} disabled={occupe} onClick={async () => (await action('repondre_cloture', { autoriser_suivi: false })) && charger()}>
              Non, fermer l’accès et supprimer ses notes
            </button>
          </div>
        </div>
      )}

      {liaison?.statut === 'suivi' && (
        <div className="mt-3 space-y-3 text-sm text-slate-700">
          <p>
            Votre bilan est terminé. Vous avez autorisé <strong>{liaison.nom_public}</strong> à garder l’accès pour votre
            suivi, jusqu’au {dateFr(liaison.suivi_jusqu_au)}.
          </p>
          <button type="button" className={buttonSecondary} onClick={() => setConfirmer(true)}>
            Retirer cette autorisation
          </button>
        </div>
      )}

      {liaison === null && (
        <div className="mt-3 space-y-3 text-sm text-slate-700">
          <p>Si votre consultant·e vous a donné un code, saisissez-le pour partager votre portrait avec lui ou elle.</p>
          {!apercu ? (
            <form onSubmit={verifier} className="flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="code-invitation">
                Code d’invitation
              </label>
              <input
                id="code-invitation"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="ABCD-EFGH"
                maxLength={12}
                autoComplete="off"
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tracking-widest text-slate-900 sm:w-48"
              />
              <button type="submit" className={buttonSecondary} disabled={code.trim().length < 9}>
                Vérifier le code
              </button>
            </form>
          ) : (
            <div className="space-y-3 rounded-lg border border-teal-200 bg-teal-50 p-4">
              <p>
                Code de <strong>{apercu}</strong>. En vous liant, vous lui donnez accès, en lecture seule, à :
              </p>
              <ul className="list-disc pl-5">
                {PARTAGE.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p>Chaque consultation de votre dossier est enregistrée et visible ici. Vous pourrez retirer l’accès à tout moment.</p>
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={accord} onChange={(e) => setAccord(e.target.checked)} className="mt-0.5 size-4 accent-teal-700" />
                <span>J’accepte que {apercu} voie ces informations.</span>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" className={buttonPrimary} disabled={!accord || occupe} onClick={lier}>
                  Me lier à {apercu}
                </button>
                <button
                  type="button"
                  className={buttonSecondary}
                  onClick={() => {
                    setApercu(null)
                    oublierCodeEnAttente()
                  }}
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {erreur && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {erreur}
        </p>
      )}

      {journal.length > 0 && (
        <details className="mt-4 text-sm text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">Consultations de votre dossier ({journal.length})</summary>
          <ul className="mt-2 space-y-1 pl-4">
            {journal.map((j) => (
              <li key={j.cree_le}>
                {new Date(j.cree_le).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}
              </li>
            ))}
          </ul>
        </details>
      )}

      <ConfirmDialog
        open={confirmer}
        title="Retirer l’accès de votre consultant·e ?"
        confirmLabel="Retirer l’accès"
        onCancel={() => setConfirmer(false)}
        onConfirm={async () => {
          setConfirmer(false)
          if (await action('se_delier')) charger()
        }}
      >
        Il ou elle ne verra plus votre portrait ni votre panier, et ses notes de séance seront supprimées. Vous gardez
        toutes vos données.
      </ConfirmDialog>
    </section>
  )
}
