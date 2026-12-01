import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { coutUsd, debutsPeriode, quotasDe } from '../src/lib/quotas.js'

// Base Supabase simulée : tables en mémoire, filtres eq / gte.
const base = { profils: [], usage_ia: [] }
const inserts = []
function requete(table) {
  const filtres = []
  const q = {
    select: () => q,
    eq: (c, v) => (filtres.push((r) => r[c] === v), q),
    gte: (c, v) => (filtres.push((r) => r[c] >= v), q),
    maybeSingle: () => Promise.resolve({ data: base[table].filter((r) => filtres.every((f) => f(r)))[0] ?? null, error: null }),
    insert: (ligne) => (inserts.push({ table, ligne }), Promise.resolve({ error: null })),
    then: (ok) => ok({ data: base[table].filter((r) => filtres.every((f) => f(r))), error: null }),
  }
  return q
}
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: requete,
    auth: { getUser: async (j) => (j === 'jeton-b1' ? { data: { user: { id: 'b1' } }, error: null } : { data: null, error: { message: 'invalide' } }) },
  }),
}))
const { verifierQuota } = await import('./_lib/quotas.js')
const req = (jeton) => ({ headers: jeton ? { authorization: `Bearer ${jeton}` } : {} })
const ilYa = (min) => new Date(Date.now() - min * 60e3).toISOString()

describe('quotas d’analyses IA', () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://x.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret'
    base.profils = [{ id: 'b1', role: 'beneficiaire', quota_jour: null, quota_mois: null }]
    base.usage_ia = []
    inserts.length = 0
  })
  afterEach(() => delete process.env.PLAFOND_MENSUEL_USD)

  it('refuse sans connexion', async () => {
    expect((await verifierQuota(req())).status).toBe(401)
    expect((await verifierQuota(req('faux'))).status).toBe(401)
  })

  it('accepte et décompte, puis enregistre la consommation', async () => {
    base.usage_ia = [{ utilisateur_id: 'b1', cree_le: ilYa(1), cout_usd: 0.001 }]
    const q = await verifierQuota(req('jeton-b1'))
    expect(q.ok).toBe(true)
    expect(q.restant.jour).toBe(8) // 10 - 1 déjà faite - celle-ci
    await q.enregistrer('analyser-pitch', 'claude-haiku-5-5', { input_tokens: 100, output_tokens: 50 }, 0.00004)
    expect(inserts[0].ligne).toMatchObject({ utilisateur_id: 'b1', tokens_entree: 100, tokens_sortie: 50 })
  })

  it('bloque au-delà de 10 analyses dans la journée', async () => {
    base.usage_ia = Array.from({ length: 10 }, () => ({ utilisateur_id: 'b1', cree_le: ilYa(1), cout_usd: 0 }))
    const q = await verifierQuota(req('jeton-b1'))
    expect(q).toMatchObject({ ok: false, status: 429, code: 'jour' })
  })

  it('un quota relevé par le consultant s’applique', async () => {
    base.profils[0].quota_jour = 20
    base.usage_ia = Array.from({ length: 10 }, () => ({ utilisateur_id: 'b1', cree_le: ilYa(1), cout_usd: 0 }))
    expect((await verifierQuota(req('jeton-b1'))).ok).toBe(true)
  })

  it('coupe l’IA pour tous au-delà du plafond mensuel', async () => {
    process.env.PLAFOND_MENSUEL_USD = '5'
    base.usage_ia = [{ utilisateur_id: 'autre', cree_le: ilYa(5), cout_usd: 5.2 }]
    expect(await verifierQuota(req('jeton-b1'))).toMatchObject({ ok: false, code: 'plafond' })
  })
})

describe('outils de quota', () => {
  it('calcule le coût Haiku 5.5', () => {
    expect(coutUsd({ input_tokens: 1e6, output_tokens: 1e6 })).toBeCloseTo(0.6)
    expect(coutUsd({ cache_read_input_tokens: 1e6 })).toBeCloseTo(0.01)
  })
  it('début du jour et du mois à l’heure de Paris', () => {
    const d = debutsPeriode(new Date('2026-12-01T22:30:00Z')) // 23 h 30 à Paris
    expect(d.jour).toBe('2026-11-30T23:00:00.000Z')
    expect(d.mois).toBe('2026-11-30T23:00:00.000Z')
    expect(debutsPeriode(new Date('2026-07-15T23:30:00Z')).jour).toBe('2026-07-15T22:00:00.000Z') // 1 h 30 le 16 juillet
  })
  it('quotas par rôle', () => {
    expect(quotasDe({ role: 'consultant' })).toEqual({ jour: null, mois: 500 })
    expect(quotasDe(null)).toEqual({ jour: 10, mois: 50 })
  })
})
