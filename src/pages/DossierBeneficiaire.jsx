import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import Synthese from '../components/portrait/Synthese'
import { ConfirmDialog, DataGate, PageTitle, buttonPrimary, buttonSecondary } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { useMetiers } from '../lib/MetiersContext'
import { normalizePortrait } from '../lib/portrait/model'
import { quotasDe } from '../lib/quotas'
import { clean } from '../lib/text'
import { STATUTS } from '../lib/statuts'

const dateFr = (d) => (d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : '')
const rien = () => {}

function Panier({ panier }) {
  const { byCode } = useMetiers()
  const favoris = Object.entries(panier?.favoris ?? {}).sort((a, b) => (a[1].date < b[1].date ? 1 : -1))
  const ecartes = Object.keys(panier?.ecartes ?? {})
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Panier de métiers ({favoris.length})</h2>
      {!favoris.length ? (
        <p className="mt-2 text-sm text-slate-600">Aucun métier gardé pour l’instant.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {favoris.map(([code, info]) => (
            <li key={code} className="text-sm">
              <Link to={`/metier/${code}`} className="font-medium text-teal-800 hover:underline">
                {byCode[code] ? clean(byCode[code].intitule) : code}
              </Link>
              {info.note?.trim() && <p className="mt-0.5 whitespace-pre-line text-slate-600">Sa note : {info.note.trim()}</p>}
            </li>
          ))}
        </ul>
      )}
      {ecartes.length > 0 && (
        <p className="mt-3 text-xs text-slate-500">
          Métiers écartés : {ecartes.map((c) => (byCode[c] ? clean(byCode[c].intitule) : c)).join(', ')}
        </p>
      )}
    </section>
  )
}

function Notes({ beneficiaireId, liaisonId }) {
  const { supabase, session } = useAuth()
  const [notes, setNotes] = useState([])
  const [texte, setTexte] = useState('')
  const lire = useCallback(
    () => supabase.from('notes_consultant').select('id, texte, cree_le').eq('beneficiaire_id', beneficiaireId).order('cree_le', { ascending: false }),
    [supabase, beneficiaireId],
  )
  useEffect(() => {
    let annule = false
    lire().then(({ data }) => !annule && setNotes(data ?? []))
    return () => {
      annule = true
    }
  }, [lire])

  async function ajouter(e) {
    e.preventDefault()
    const { error } = await supabase
      .from('notes_consultant')
      .insert({ liaison_id: liaisonId, consultant_id: session.user.id, beneficiaire_id: beneficiaireId, texte: texte.trim() })
    if (!error) {
      setTexte('')
      lire().then(({ data }) => setNotes(data ?? []))
    }
  }
  async function supprimer(id) {
    await supabase.from('notes_consultant').delete().eq('id', id)
    setNotes((n) => n.filter((x) => x.id !== id))
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Mes notes de séance</h2>
      <p className="mt-1 text-xs text-slate-500">
        Visibles par vous seul·e. Supprimées si le bénéficiaire retire l’accès ou refuse le suivi à la clôture du bilan.
      </p>
      <form onSubmit={ajouter} className="mt-3 space-y-2">
        <label htmlFor="note" className="sr-only">
          Nouvelle note
        </label>
        <textarea
          id="note"
          rows={3}
          maxLength={20000}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          placeholder="Nouvelle note…"
        />
        <button type="submit" className={buttonSecondary} disabled={!texte.trim()}>
          Ajouter la note
        </button>
      </form>
      <ul className="mt-4 space-y-3">
        {notes.map((n) => (
          <li key={n.id} className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="text-xs text-slate-500">{dateFr(n.cree_le)}</p>
            <p className="mt-1 whitespace-pre-line text-slate-800">{n.texte}</p>
            <button type="button" className="mt-1 text-xs text-slate-500 underline" onClick={() => supprimer(n.id)}>
              Supprimer
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Quota({ beneficiaire, onChange }) {
  const { supabase } = useAuth()
  const q = quotasDe({ role: 'beneficiaire', quota_jour: beneficiaire.quota_jour, quota_mois: beneficiaire.quota_mois })
  const [jour, setJour] = useState(q.jour)
  const [mois, setMois] = useState(q.mois)
  const [ok, setOk] = useState(false)
  async function enregistrer(e) {
    e.preventDefault()
    const { error } = await supabase.rpc('ajuster_quota', { b: beneficiaire.beneficiaire_id, par_jour: Number(jour), par_mois: Number(mois) })
    setOk(!error)
    if (!error) onChange()
  }
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Analyses par IA</h2>
      <p className="mt-1 text-sm text-slate-600">{beneficiaire.analyses_ia_mois} utilisée(s) ce mois-ci.</p>
      <form onSubmit={enregistrer} className="mt-3 flex flex-wrap items-end gap-3 text-sm">
        <label>
          <span className="block text-slate-600">Par jour</span>
          <input type="number" min={0} max={200} value={jour} onChange={(e) => setJour(e.target.value)} className="mt-1 w-24 rounded-lg border border-slate-300 px-2 py-1.5" />
        </label>
        <label>
          <span className="block text-slate-600">Par mois</span>
          <input type="number" min={0} max={1000} value={mois} onChange={(e) => setMois(e.target.value)} className="mt-1 w-24 rounded-lg border border-slate-300 px-2 py-1.5" />
        </label>
        <button type="submit" className={buttonSecondary}>
          Enregistrer
        </button>
        {ok && <span className="text-teal-700">Enregistré.</span>}
      </form>
    </section>
  )
}

export default function DossierBeneficiaire() {
  const { id } = useParams()
  const { supabase } = useAuth()
  const [etat, setEtat] = useState({ statut: 'chargement' })
  const [confirmer, setConfirmer] = useState(false)

  const lire = useCallback(async () => {
    const [liste, liaison, portrait, panier] = await Promise.all([
      supabase.rpc('mes_beneficiaires'),
      supabase.from('liaisons').select('id').eq('beneficiaire_id', id).neq('statut', 'close').maybeSingle(),
      supabase.from('portraits').select('donnees, maj_le').eq('beneficiaire_id', id).maybeSingle(),
      supabase.from('paniers').select('donnees').eq('beneficiaire_id', id).maybeSingle(),
    ])
    const b = (liste.data ?? []).find((x) => x.beneficiaire_id === id)
    if (!b || b.statut === 'cloture_demandee') return { statut: b ? 'suspendu' : 'introuvable', b }
    return { statut: 'pret', b, liaisonId: liaison.data?.id, portrait: normalizePortrait(portrait.data?.donnees), panier: panier.data?.donnees }
  }, [supabase, id])

  useEffect(() => {
    let annule = false
    // Chaque ouverture du dossier est journalisée (visible par le bénéficiaire).
    supabase.rpc('journaliser_consultation', { b: id }).then(() => lire()).then((r) => !annule && setEtat(r))
    return () => {
      annule = true
    }
  }, [supabase, id, lire])

  const retour = (
    <Link to="/consultant" className="text-sm font-medium text-teal-700 hover:underline">
      ← Mes bénéficiaires
    </Link>
  )
  if (etat.statut === 'chargement') return <p className="py-12 text-center text-slate-500">Chargement…</p>
  if (etat.statut !== 'pret')
    return (
      <div className="space-y-4">
        {retour}
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          {etat.statut === 'suspendu'
            ? 'Vous avez clôturé ce bilan : l’accès au dossier est suspendu jusqu’à ce que le bénéficiaire autorise (ou non) le suivi.'
            : 'Ce dossier n’est pas accessible : le bénéficiaire n’est pas lié à vous, ou a retiré son accord.'}
        </p>
      </div>
    )

  const { b } = etat
  return (
    <div className="space-y-6">
      {retour}
      <PageTitle title={b.nom || 'Bénéficiaire sans nom'}>
        <p>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUTS[b.statut]?.ton}`}>{STATUTS[b.statut]?.libelle}</span>
          <span className="ml-2 text-sm">Lecture seule. Votre consultation est visible par le bénéficiaire.</span>
        </p>
      </PageTitle>
      <DataGate>
        <Synthese portrait={etat.portrait} setPortrait={rien} onEdit={rien} onReset={rien} onResultats={rien} lectureSeule />
        <Panier panier={etat.panier} />
      </DataGate>
      <Notes beneficiaireId={id} liaisonId={etat.liaisonId} />
      <Quota beneficiaire={b} onChange={() => lire().then(setEtat)} />
      {b.statut === 'active' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Fin du bilan</h2>
          <p className="mt-1 text-sm text-slate-600">
            À la clôture, le bénéficiaire choisit s’il vous autorise à garder l’accès et vos notes pour le suivi (3 ans
            maximum). Sinon, l’accès est fermé et vos notes sont supprimées.
          </p>
          <button type="button" className={`${buttonPrimary} mt-3`} onClick={() => setConfirmer(true)}>
            Clôturer le bilan
          </button>
        </section>
      )}
      <ConfirmDialog
        open={confirmer}
        title="Clôturer le bilan ?"
        confirmLabel="Clôturer"
        onCancel={() => setConfirmer(false)}
        onConfirm={async () => {
          setConfirmer(false)
          await supabase.rpc('cloturer_bilan', { b: id })
          setEtat(await lire())
        }}
      >
        Votre accès au dossier sera suspendu jusqu’à la réponse du bénéficiaire.
      </ConfirmDialog>
    </div>
  )
}
