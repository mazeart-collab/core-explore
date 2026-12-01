import { MOTS_CLES_MAX, VARIANTES_MAX } from '../../lib/portrait/referentiel'
import { normaliserMotsCles } from '../../lib/portrait/model'
import { normalize } from '../../lib/text'
import { AjoutLibre, Pastille } from './controls'

/** Dimension 7 : mots libres de la personne, cherchés dans l'intitulé et la fiche des métiers. */
export default function DimMotsCles({ portrait, setPortrait }) {
  const liste = portrait.motsCles
  const complet = liste.length >= MOTS_CLES_MAX
  const ajouter = (t) => setPortrait((p) => ({ ...p, motsCles: normaliserMotsCles([...p.motsCles, { mot: t, variantes: [] }]) }))
  const retirer = (mot) => setPortrait((p) => ({ ...p, motsCles: p.motsCles.filter((x) => normalize(x.mot) !== normalize(mot)) }))
  const retirerVariante = (mot, v) =>
    setPortrait((p) => ({
      ...p,
      motsCles: p.motsCles.map((x) => (x.mot === mot ? { ...x, variantes: x.variantes.filter((y) => y !== v) } : x)),
    }))

  return (
    <div className="space-y-5">
      {liste.length > 0 ? (
        <ul className="space-y-3">
          {liste.map((k) => (
            <li key={k.mot} className="rounded-2xl border border-violet-200 bg-white p-4">
              <Pastille actif couleur="violet" onClick={() => retirer(k.mot)} onRemove={() => retirer(k.mot)} title="Retirer ce mot-clé">
                {k.mot}
              </Pastille>
              {k.variantes.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Cherché aussi sous ces formes</p>
                  <div className="flex flex-wrap gap-1.5">
                    {k.variantes.map((v) => (
                      <span key={v} className="inline-flex items-center gap-1 rounded-full bg-violet-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-violet-900 ring-1 ring-violet-200">
                        {v}
                        <button
                          type="button"
                          onClick={() => retirerVariante(k.mot, v)}
                          aria-label={`Ne plus chercher « ${v} » pour « ${k.mot} »`}
                          className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-white"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-violet-300 bg-violet-50/40 p-4 text-sm text-slate-600">
          Aucun mot-clé pour l’instant. Ils sont proposés automatiquement quand vous décrivez votre projet (« Je décris mon projet »), et vous pouvez aussi les saisir ici.
        </p>
      )}

      <div className="rounded-2xl border border-dashed border-violet-300 bg-violet-50/40 p-4">
        <h3 className="mb-1 text-sm font-semibold text-slate-800">Ajouter un mot-clé</h3>
        <p className="mb-3 text-xs text-slate-600">
          Un mot ou une courte expression : un sujet, un animal, un outil, un lieu… {complet ? `Vous avez atteint la limite de ${MOTS_CLES_MAX} mots-clés.` : `Jusqu’à ${MOTS_CLES_MAX} mots-clés${liste.some((k) => k.variantes.length) ? `, et ${VARIANTES_MAX} formes proches par mot proposées à partir de votre description` : ''}.`}
        </p>
        {!complet && <AjoutLibre label="Ajouter un mot-clé" placeholder="Par exemple : intelligence artificielle, poissons, cinéma…" onAdd={ajouter} />}
      </div>
    </div>
  )
}
