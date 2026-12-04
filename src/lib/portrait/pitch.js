import { getSupabase } from '../comptes'
// Analyse du pitch libre, sans service externe : extraction par mots-clés, synonymes et négations.
//
// Architecture : `analyserPitch(texte, { fournisseur })` accepte un fournisseur d'analyse.
// Le fournisseur local (`analyseLocale`) est utilisé par défaut ; un fournisseur IA pourra être
// branché plus tard avec la même signature. Il devra seulement renvoyer des identifiants du
// référentiel : il structure la demande, il n'invente ni métier ni caractéristique de métier.
//
// Règle : on ne déduit jamais qu'une personne maîtrise un savoir-faire parce qu'elle aime
// l'activité correspondante. Les savoir-faire détectés sont « à confirmer », sans état.
import { normalize } from '../text'
import { normaliserMotsCles } from './model'
import { AIME_FAMILLES, CONTRIBUTIONS, INTERETS, MOTIVATIONS, SAVOIR_FAMILLES } from './referentiel'

const NEGATIONS = new Set(['pas', 'ne', 'n', 'jamais', 'eviter', 'sans', 'plus', 'aucun', 'aucune', 'refuse', 'deteste', 'fuir', 'marre'])
const ATTENUATIONS = new Set(['moins', 'peu', 'limiter', 'limite', 'reduire', 'trop'])
// Mots trop ambigus pour être reconnus seuls dans un texte libre.
const AMBIGUS = new Set(['mode', 'art', 'ia', 'cr', 'jeu', 'plan', 'plans', 'lien', 'outil', 'outils', 'besoins', 'resultats', 'objectifs', 'evaluer', 'site', 'code', 'demo', 'trace', 'tracer', 'monter', 'lettre', 'tableau', 'reseau', 'contenu', 'objet', 'produit', 'espace', 'interieur', 'protection', 'controles', 'securite', 'qualite', 'culture', 'loi', 'normes', 'mesures', 'vin'])

// Marqueur de fin de phrase : une négation ne porte pas au-delà.
const FIN = 'zzfin'

/** Découpe un texte normalisé en mots (les fins de phrase deviennent un marqueur). */
const tokens = (t) => t.replace(/[.!?;:]+/g, ` ${FIN} `).split(/[^a-z0-9]+/).filter(Boolean)

/**
 * Positions (index de mot) où une forme apparaît.
 * Forme « mot » : mot exact ; « pref* » : préfixe ; « deux mots » : expression.
 */
function positions(toks, forme) {
  const out = []
  if (forme.includes(' ')) {
    const parts = forme.split(' ')
    for (let i = 0; i + parts.length <= toks.length; i++)
      if (parts.every((p, k) => (p.endsWith('*') ? toks[i + k].startsWith(p.slice(0, -1)) : toks[i + k] === p))) out.push(i)
    return out
  }
  if (forme.endsWith('*')) {
    const pref = forme.slice(0, -1)
    toks.forEach((t, i) => t.startsWith(pref) && out.push(i))
    return out
  }
  if (AMBIGUS.has(forme)) return out
  toks.forEach((t, i) => t === forme && out.push(i))
  return out
}

/** Le mot en position i est-il précédé d'une négation (dans la même proposition) ? */
function contexte(toks, i, fenetre = 8) {
  let negation = false
  let attenuation = false
  for (let k = Math.max(0, i - fenetre); k < i; k++) {
    if ([FIN, 'mais', 'et', 'ou', 'puis', 'car', 'donc'].includes(toks[k])) {
      negation = false
      attenuation = false
    }
    if (NEGATIONS.has(toks[k])) negation = true
    if (ATTENUATIONS.has(toks[k])) attenuation = true
  }
  return { negation, attenuation }
}

/** Première occurrence d'une des formes : { negation, attenuation } ou null. */
function trouve(toks, formes) {
  let res = null
  for (const f of formes)
    for (const i of positions(toks, f)) {
      const c = contexte(toks, i)
      if (!res || (res.negation && !c.negation)) res = c
    }
  return res
}

const affirme = (toks, formes) => {
  const r = trouve(toks, formes)
  return r && !r.negation ? r : null
}

/** Verbes de la dimension 1 reconnus dans un texte court (utilisé aussi pour les verbes ajoutés librement). */
export function detecterVerbes(texte) {
  const toks = tokens(normalize(texte))
  return AIME_FAMILLES.flatMap((f) => f.verbes).filter((v) => affirme(toks, [normalize(v.libelle), ...v.mots])).map((v) => v.id)
}

// Règles des conditions de travail : formes reconnues, position si affirmé, position si nié ou atténué.
const REGLES_CURSEURS = [
  { id: 'ecrans', formes: ['ecran', 'ecrans', 'ordinateur', 'ordinateurs', 'ordi', 'pc'], oui: 4, non: 2 },
  { id: 'manuel', formes: ['manuel', 'manuelle', 'manuels', 'concret', 'concrete', 'concrets', 'de mes mains', 'avec mes mains', 'fabriqu*', 'bricol*'], oui: 4, non: 1 },
  { id: 'lieu', formes: ['terrain'], oui: 4, non: 2 },
  { id: 'lieu', formes: ['bureau', 'bureaux'], oui: 2, non: 4 },
  { id: 'environnement', formes: ['dehors', 'exterieur', 'plein air', 'nature'], oui: 5, non: 1 },
  { id: 'deplacements', formes: ['deplacement*', 'deplacer', 'voyager', 'bouger', 'sillonner', 'itinerant*'], oui: 4, non: 1 },
  { id: 'teletravail', formes: ['teletravail', 'a distance', 'de chez moi', 'a la maison', 'remote'], oui: 4, non: 1 },
  { id: 'collectif', formes: ['en equipe', 'une equipe', 'collectif', 'collegues'], oui: 4, non: 2 },
  { id: 'collectif', formes: ['seul', 'seule', 'solitaire'], oui: 2, non: 4 },
  { id: 'autonomie', formes: ['autonom*'], oui: 5, non: 2 },
  { id: 'contact', formes: ['contact', 'contacts', 'les gens', 'du monde', 'le public', 'relationnel', 'humain', 'humains'], oui: 4, non: 1 },
  { id: 'management', formes: ['manager', 'encadrer', 'diriger une equipe', 'chef d equipe', 'management'], oui: 5, non: 1 },
  { id: 'diversite', formes: ['varie', 'variee', 'variees', 'varies', 'diversite', 'diversifie*'], oui: 5, non: 1 },
  { id: 'diversite', formes: ['routine', 'repetitif', 'repetitive'], oui: 1, non: 5 },
  { id: 'physique', formes: ['physique', 'sportif', 'sportive'], oui: 4, non: 1 },
  { id: 'intensite', formes: ['stress', 'pression', 'rush'], oui: 4, non: 1 },
]

const REGLES_CHOIX = [
  { groupe: 'temps', option: 'temps_partiel', formes: ['temps partiel', 'mi temps'] },
  { groupe: 'temps', option: 'temps_plein', formes: ['temps plein', 'plein temps'] },
  { groupe: 'horaires', option: 'nuit', formes: ['nuit', 'nuits', 'de nuit'] },
  { groupe: 'horaires', option: 'weekend', formes: ['week end', 'weekend', 'week ends', 'weekends', 'dimanche', 'samedi'] },
  { groupe: 'horaires', option: 'reguliers', formes: ['horaires reguliers', 'horaires fixes'] },
  { groupe: 'horaires', option: 'flexibles', formes: ['horaires flexibles', 'horaires souples', 'flexibilite'] },
  { groupe: 'horaires', option: 'decales', formes: ['horaires decales', 'decale', 'decales'] },
  { groupe: 'horaires', option: 'astreintes', formes: ['astreinte', 'astreintes'] },
  { groupe: 'statut', option: 'independant', formes: ['independant', 'independante', 'a mon compte', 'freelance', 'liberal', 'liberale'] },
  { groupe: 'statut', option: 'entrepreneur', formes: ['entrepreneur', 'entrepreneuse', 'mon entreprise', 'ma propre entreprise', 'ma boite'] },
  { groupe: 'statut', option: 'public', formes: ['fonction publique', 'fonctionnaire', 'service public'] },
  { groupe: 'structure', option: 'association', formes: ['association', 'associatif', 'associative'] },
  { groupe: 'structure', option: 'grande', formes: ['grand groupe', 'grande entreprise', 'multinationale'] },
  { groupe: 'structure', option: 'tpe', formes: ['petite structure', 'petite entreprise', 'tpe'] },
  { groupe: 'cadre', option: 'atelier', formes: ['atelier', 'usine'] },
  { groupe: 'cadre', option: 'chantier', formes: ['chantier', 'chantiers'] },
  { groupe: 'cadre', option: 'laboratoire', formes: ['laboratoire', 'labo'] },
  { groupe: 'cadre', option: 'restaurant', formes: ['restaurant', 'restauration'] },
  { groupe: 'cadre', option: 'vehicule', formes: ['volant', 'conduire'] },
]

/**
 * Mots-clés libres (dimension 7), version locale : sujets cités après « j'aime », « passionné par »,
 * « intéressé par »… et qui ne sont ni une activité (verbe), ni déjà reconnus ailleurs dans le portrait.
 * L'IA fait bien mieux (elle comprend le texte et propose des termes proches) ; ceci est le repli sans service externe.
 */
const DECLENCHEURS =
  /(?:j aime(?: bien| beaucoup)?|j adore|je suis (?:passionne|passionnee|fan|curieux|curieuse|attire|attiree|interesse|interessee)(?: de| par)?|passionne(?:e)? par|interesse(?:e)? par|m interesse|me passionne|fan d[eu]|curieux de|curieuse de)\s+([a-z0-9][a-z0-9 ,-]{1,90}?)(?=\s*(?:[.;:!?]|\bmais\b|\bparce\b|\bcar\b|\bpour\b|\bsurtout\b)|\s*$)/g
const ARTICLES = /^(?:(?:le|la|les|l|un|une|des|du|de|d|mon|ma|mes|en|au|aux|tout ce qui touche a|tout ce qui concerne)\s+)+/
const INFINITIF = /(?:er|ir|re|oir)$/

export function motsClesLocaux(texte, dejaReconnus = []) {
  const brut = texte.toLowerCase().normalize('NFC')
  const norm = normalize(texte)
  // normalize() garde la longueur des textes en caractères précomposés : on récupère alors les accents d'origine.
  const memeLongueur = norm.length === brut.length
  const out = []
  const vus = new Set(dejaReconnus.map((x) => normalize(x)))
  for (const m of norm.matchAll(DECLENCHEURS)) {
    const debut = m.index + m[0].length - m[1].length
    const liste = memeLongueur ? brut.slice(debut, debut + m[1].length) : m[1]
    for (const morceau of liste.split(/\s+(?:et|ou)\s+|,/)) {
      const sansArticle = normalize(morceau).replace(ARTICLES, '')
      const retire = normalize(morceau).length - sansArticle.length
      const mot = morceau.slice(retire).replace(/\s+/g, ' ').replace(/^[ '’-]+|[ '’-]+$/g, '')
      const cle = normalize(mot)
      if (cle.length < 2 || vus.has(cle) || cle.split(' ').length > 4) continue
      if (INFINITIF.test(cle.split(' ')[0]) && cle.length > 3) continue // une activité, pas un sujet
      vus.add(cle)
      out.push({ mot, variantes: [] })
    }
  }
  return out
}

/** Fournisseur d'analyse local (sans réseau). */
export function analyseLocale(texte) {
  const toks = tokens(normalize(texte))
  const nf = (l) => normalize(l).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

  const aime = detecterVerbes(texte)

  // Savoir-faire à confirmer : un mot-clé spécifique (6 lettres ou plus, ou une expression).
  const specifique = (m) => m.includes(' ') || m.replace('*', '').length >= 6
  const savoirs = SAVOIR_FAMILLES.flatMap((f) => f.savoirs)
    .filter((s) => affirme(toks, s.mots.filter(specifique)))
    .map((s) => s.id)

  const interets = INTERETS.filter((x) => affirme(toks, x.mots)).map((x) => x.id)
  const sens = CONTRIBUTIONS.filter((x) => affirme(toks, x.mots.filter(specifique))).map((x) => x.id)
  const motivations = MOTIVATIONS.filter((x) => affirme(toks, x.mots)).map((x) => x.id)

  const curseurs = {}
  for (const r of REGLES_CURSEURS) {
    if (curseurs[r.id]) continue
    const t = trouve(toks, r.formes.map(nf))
    if (!t) continue
    curseurs[r.id] = { pos: t.negation || t.attenuation ? r.non : r.oui, importance: 'souhaitable' }
  }

  const choix = {}
  for (const r of REGLES_CHOIX) {
    const t = trouve(toks, r.formes.map(nf))
    if (!t) continue
    choix[r.groupe] ||= { valeurs: {}, importance: 'souhaitable' }
    choix[r.groupe].valeurs[r.option] = t.negation ? 'eviter' : 'oui'
  }

  // Mots-clés libres : ce qui est déjà un critère du référentiel n'y est pas répété.
  const reconnus = [
    ...INTERETS.filter((x) => interets.includes(x.id)).flatMap((x) => [x.libelle, ...x.mots]),
    ...MOTIVATIONS.filter((x) => motivations.includes(x.id)).flatMap((x) => [x.libelle, ...x.mots]),
    ...CONTRIBUTIONS.filter((x) => sens.includes(x.id)).flatMap((x) => [x.libelle, ...x.mots]),
  ].map((x) => x.replace('*', ''))
  const motsCles = motsClesLocaux(texte, reconnus).filter((k) => !interets.some((id) => INTERETS.find((x) => x.id === id).mots.some((w) => normalize(k.mot).startsWith(w.replace('*', '')))))

  return { aime, savoirs, interets, sens, motivations, curseurs, choix, motsCles }
}

/**
 * Fournisseur IA : /api/analyser-pitch (Claude). Le texte est envoyé à un service externe :
 * la page en informe la personne avant l'envoi. Lève une erreur si le service est indisponible
 * (clé absente, réseau…) : l'appelant revient alors à l'analyse locale.
 */
export async function analyseIA(texte) {
  const headers = { 'Content-Type': 'application/json' }
  const sb = await getSupabase()
  if (sb) {
    const { data } = await sb.auth.getSession()
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`
  }
  const r = await fetch('/api/analyser-pitch', {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: texte }),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok || !data?.propositions) {
    const e = new Error(data?.error || `HTTP ${r.status}`)
    e.raison = `${r.status}${data?.code ? ` ${data.code}` : ''}${data?.error ? ` : ${data.error}` : ''}`
    if (r.status === 429) e.quota = true // quota atteint : message à montrer à la personne
    throw e
  }
  return { ...data.propositions, motsCles: normaliserMotsCles(data.propositions.motsCles), resume: data.resume || '', restant: data.restant ?? null }
}

/**
 * Analyse un pitch et renvoie des critères proposés (identifiants du référentiel), à faire confirmer.
 * `fournisseur` : fonction (texte) => propositions | Promise<propositions>. Par défaut : analyse locale.
 */
export async function analyserPitch(texte, { fournisseur = analyseLocale } = {}) {
  const vide = { aime: [], savoirs: [], interets: [], sens: [], motivations: [], curseurs: {}, choix: {}, motsCles: [], resume: '' }
  if (!texte?.trim()) return { ...vide, source: 'locale' }
  if (fournisseur !== analyseLocale) {
    try {
      return { ...vide, ...(await fournisseur(texte)), source: 'ia' }
    } catch (e) {
      // Service indisponible ou quota atteint : analyse locale, sans rien envoyer.
      if (e?.quota) return { ...vide, ...analyseLocale(texte), source: 'locale', repli: e.message }
      return { ...vide, ...analyseLocale(texte), source: 'locale', panne: e?.raison || e?.message || 'réseau' }
    }
  }
  return { ...vide, ...analyseLocale(texte), source: 'locale' }
}

/** Nombre de propositions. */
export const countPropositions = (pr) =>
  pr.aime.length +
  pr.savoirs.length +
  pr.interets.length +
  pr.sens.length +
  pr.motivations.length +
  (pr.motsCles?.length || 0) +
  Object.keys(pr.curseurs).length +
  Object.values(pr.choix).reduce((n, c) => n + Object.keys(c.valeurs).length, 0)
