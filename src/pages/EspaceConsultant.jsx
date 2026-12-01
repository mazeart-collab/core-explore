import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ConfirmDialog, PageTitle, buttonSecondary } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { STATUTS } from '../lib/statuts'

const dateFr = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

function CodeInvitation() {
  const { supabase, session } = useAuth()
  const [code, setCode] = useState(null)
  const [copie, setCopie] = useState('')
  const [confirmer, setConfirmer] = useState(false)

  useEffect(() => {
    let annule = false
    supabase
      .from('consultants')
      .select('code_invitation')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data }) => !annule && setCode(data?.code_invitation ?? ''))
    return () => {
      annule = true
    }
  }, [supabase, session])

  if (code === null) return null
  const lien = `${window.location.origin}/rejoindre/${code}`
  const copier = async (texte, quoi) => {
    try {
      await navigator.clipboard.writeText(texte)
      setCopie(quoi)
    } catch {
      setCopie('')
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="titre-code">
      <h2 id="titre-code" className="font-semibold text-slate-900">
        Mon code d’invitation
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Donnez ce code (ou le lien) à vos bénéficiaires : ils le saisissent dans « Mon compte » et acceptent de partager leur portrait avec vous.
      </p>
      <p className="mt-3 font-mono text-2xl font-semibold tracking-widest text-slate-900">{code}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" className={buttonSecondary} onClick={() => copier(code, 'code')}>
          {copie === 'code' ? 'Code copié' : 'Copier le code'}
        </button>
        <button type="button" className={buttonSecondary} onClick={() => copier(lien, 'lien')}>
          {copie === 'lien' ? 'Lien copié' : 'Copier le lien d’invitation'}
        </button>
        <button type="button" className="text-sm font-medium text-slate-600 underline" onClick={() => setConfirmer(true)}>
          Générer un nouveau code
        </button>
      </div>
      <ConfirmDialog
        open={confirmer}
        title="Générer un nouveau code ?"
        confirmLabel="Nouveau code"
        onCancel={() => setConfirmer(false)}
        onConfirm={async () => {
          setConfirmer(false)
          const { data } = await supabase.rpc('regenerer_code_invitation')
          if (data) setCode(data)
        }}
      >
        L’ancien code et l’ancien lien ne fonctionneront plus. Les bénéficiaires déjà liés le restent.
      </ConfirmDialog>
    </section>
  )
}

export default function EspaceConsultant() {
  const { supabase } = useAuth()
  const [liste, setListe] = useState(null)

  useEffect(() => {
    let annule = false
    supabase.rpc('mes_beneficiaires').then(({ data }) => !annule && setListe(data ?? []))
    return () => {
      annule = true
    }
  }, [supabase])

  return (
    <div className="space-y-6">
      <PageTitle title="Espace consultant">
        <p>
          Vos bénéficiaires liés, leur avancement et leurs dossiers, en lecture seule.{' '}
          <Link to="/mon-compte" className="font-medium text-teal-700 hover:underline">
            Mon compte
          </Link>
        </p>
      </PageTitle>
      <CodeInvitation />
      <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="titre-liste">
        <h2 id="titre-liste" className="font-semibold text-slate-900">
          Mes bénéficiaires {liste && <span className="font-normal text-slate-500">({liste.length})</span>}
        </h2>
        {liste === null ? (
          <p className="mt-3 text-sm text-slate-500">Chargement…</p>
        ) : !liste.length ? (
          <p className="mt-3 text-sm text-slate-600">Aucun bénéficiaire lié pour l’instant.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {liste.map((b) => (
              <li key={b.beneficiaire_id}>
                <Link
                  to={`/consultant/${b.beneficiaire_id}`}
                  className="flex flex-col gap-1 rounded-lg px-2 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span>
                    <span className="font-medium text-slate-900">{b.nom || 'Bénéficiaire sans nom'}</span>
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${STATUTS[b.statut]?.ton}`}>{STATUTS[b.statut]?.libelle}</span>
                  </span>
                  <span className="text-xs text-slate-500">
                    Lié le {dateFr(b.debut)} · portrait mis à jour : {dateFr(b.portrait_maj_le)} · analyses IA ce mois : {b.analyses_ia_mois}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
