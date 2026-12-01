import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import PanierLecture from '../components/PanierLecture'
import Synthese from '../components/portrait/Synthese'
import { DataGate, PageTitle, buttonPrimary, buttonSecondary } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { normalizePortrait } from '../lib/portrait/model'
import { STATUTS } from '../lib/statuts'

const rien = () => {}
const dateFr = (d) => (d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : '—')

/** Droit d'accès et de portabilité : toutes les données du compte, imprimables en PDF et téléchargeables en JSON. */
export default function MesDonnees() {
  const { supabase, session, email } = useAuth()
  const [d, setD] = useState(null)

  useEffect(() => {
    let annule = false
    const id = session.user.id
    Promise.all([
      supabase.from('profils').select('role, nom, conditions_acceptees_le, derniere_connexion, cree_le, quota_jour, quota_mois').eq('id', id).maybeSingle(),
      supabase.from('portraits').select('donnees, maj_le').eq('beneficiaire_id', id).maybeSingle(),
      supabase.from('paniers').select('donnees, maj_le').eq('beneficiaire_id', id).maybeSingle(),
      supabase.rpc('mon_consultant'),
      supabase.from('liaisons').select('statut, debut, consentement_le, cloture_demandee_le, suivi_autorise_le, suivi_jusqu_au, fin').eq('beneficiaire_id', id).order('debut'),
      supabase.from('journal_acces').select('action, cree_le').eq('beneficiaire_id', id).order('cree_le', { ascending: false }),
      supabase.from('usage_ia').select('cree_le, fonction, modele, tokens_entree, tokens_sortie').eq('utilisateur_id', id).order('cree_le', { ascending: false }),
    ]).then(([profil, portrait, panier, consultant, liaisons, journal, usage]) => {
      if (annule) return
      setD({
        export: {
          exporte_le: new Date().toISOString(),
          compte: { email, ...profil.data },
          portrait: portrait.data,
          panier: panier.data,
          consultant_actuel: consultant.data?.[0] ?? null,
          liaisons: liaisons.data ?? [],
          consultations_du_dossier: journal.data ?? [],
          analyses_ia: usage.data ?? [],
        },
      })
    })
    return () => {
      annule = true
    }
  }, [supabase, session, email])

  if (!d) return <p className="py-12 text-center text-slate-500">Chargement de vos données…</p>
  const x = d.export

  function telecharger() {
    const blob = new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `core-explore-mes-donnees-${x.exporte_le.slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="space-y-6">
      <Link to="/mon-compte" className="text-sm font-medium text-teal-700 hover:underline print:hidden">
        ← Mon compte
      </Link>
      <PageTitle title="Mes données">
        <p>Tout ce que CORE Explore conserve sur vous, au {dateFr(x.exporte_le)}.</p>
      </PageTitle>
      <div className="flex flex-col gap-2 sm:flex-row print:hidden">
        <button type="button" className={buttonPrimary} onClick={() => window.print()}>
          Imprimer ou enregistrer en PDF
        </button>
        <button type="button" className={buttonSecondary} onClick={telecharger}>
          Télécharger le fichier complet (JSON)
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
        <h2 className="font-semibold text-slate-900">Mon compte</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[14rem_1fr]">
          <dt className="text-slate-500">Adresse e-mail</dt>
          <dd>{x.compte.email}</dd>
          <dt className="text-slate-500">Nom</dt>
          <dd>{x.compte.nom || '—'}</dd>
          <dt className="text-slate-500">Compte créé le</dt>
          <dd>{dateFr(x.compte.cree_le)}</dd>
          <dt className="text-slate-500">Conditions acceptées le</dt>
          <dd>{dateFr(x.compte.conditions_acceptees_le)}</dd>
          <dt className="text-slate-500">Dernière connexion</dt>
          <dd>{dateFr(x.compte.derniere_connexion)}</dd>
        </dl>
      </section>

      <DataGate>
        <Synthese portrait={normalizePortrait(x.portrait?.donnees)} setPortrait={rien} onEdit={rien} onReset={rien} onResultats={rien} lectureSeule />
        <PanierLecture panier={x.panier?.donnees} titre="Mon panier de métiers" />
      </DataGate>

      <section className="rounded-xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
        <h2 className="font-semibold text-slate-900">Partage avec un consultant</h2>
        {!x.liaisons.length ? (
          <p className="mt-2 text-sm text-slate-600">Vous n’avez jamais partagé votre dossier.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm text-slate-700">
            {x.consultant_actuel && (
              <li>
                Actuellement : <strong>{x.consultant_actuel.nom_public}</strong> ({STATUTS[x.consultant_actuel.statut]?.libelle})
              </li>
            )}
            {x.liaisons.map((l) => (
              <li key={l.debut}>
                Accord donné le {dateFr(l.consentement_le)}
                {l.fin ? `, accès fermé le ${dateFr(l.fin)}` : ''}
                {l.suivi_autorise_le ? `, suivi autorisé le ${dateFr(l.suivi_autorise_le)}` : ''}
              </li>
            ))}
          </ul>
        )}
        <h3 className="mt-4 text-sm font-semibold text-slate-800">Consultations de mon dossier ({x.consultations_du_dossier.length})</h3>
        <ul className="mt-1 text-sm text-slate-600">
          {x.consultations_du_dossier.slice(0, 50).map((j) => (
            <li key={j.cree_le}>{dateFr(j.cree_le)}</li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
        <h2 className="font-semibold text-slate-900">Analyses par IA</h2>
        <p className="mt-2 text-sm text-slate-600">
          {x.analyses_ia.length} analyse(s) enregistrée(s). Seuls la date et le nombre de tokens sont conservés, jamais votre texte.
        </p>
      </section>
    </div>
  )
}
