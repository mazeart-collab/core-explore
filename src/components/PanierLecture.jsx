import { Link } from 'react-router'
import { useMetiers } from '../lib/MetiersContext'
import { clean } from '../lib/text'

/** Panier de métiers en lecture seule (dossier consultant, export des données). */
export default function PanierLecture({ panier, titre = 'Panier de métiers' }) {
  const { byCode } = useMetiers()
  const favoris = Object.entries(panier?.favoris ?? {}).sort((a, b) => (a[1].date < b[1].date ? 1 : -1))
  const ecartes = Object.keys(panier?.ecartes ?? {})
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">
        {titre} ({favoris.length})
      </h2>
      {!favoris.length ? (
        <p className="mt-2 text-sm text-slate-600">Aucun métier gardé pour l’instant.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {favoris.map(([code, info]) => (
            <li key={code} className="text-sm">
              <Link to={`/metier/${code}`} className="font-medium text-teal-800 hover:underline">
                {byCode[code] ? clean(byCode[code].intitule) : code}
              </Link>
              {info.note?.trim() && <p className="mt-0.5 whitespace-pre-line text-slate-600">Note : {info.note.trim()}</p>}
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
