// Quotas d'analyses IA (plan du 01/12/2026). Partagé par la fonction serveur et l'interface.
// Un quota personnalisé (colonnes quota_jour / quota_mois du profil, réglables par le consultant) l'emporte.
export const QUOTAS_PAR_DEFAUT = {
  beneficiaire: { jour: 10, mois: 50 },
  consultant: { jour: null, mois: 500 }, // null : pas de limite
  admin: { jour: null, mois: 500 },
}

// Prix Claude Haiku 5.5 en dollars par million de tokens (cache : lecture 0,1×, écriture 1,25× l'entrée).
const PRIX = { entree: 0.1, sortie: 0.5 }

export function coutUsd(usage = {}) {
  const m = 1e6
  return (
    ((usage.input_tokens || 0) * PRIX.entree +
      (usage.cache_read_input_tokens || 0) * PRIX.entree * 0.1 +
      (usage.cache_creation_input_tokens || 0) * PRIX.entree * 1.25 +
      (usage.output_tokens || 0) * PRIX.sortie) /
    m
  )
}

/** Début du jour et du mois en cours, heure de Paris, en ISO (UTC). */
export function debutsPeriode(maintenant = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(maintenant)
      .map((p) => [p.type, p.value]),
  )
  // Décalage Paris/UTC à cet instant (1 ou 2 h).
  const decalageH = (Number(parts.hour) - maintenant.getUTCHours() + 24) % 24
  const iso = (y, mo, d) => new Date(Date.UTC(+y, +mo - 1, +d) - decalageH * 3600e3).toISOString()
  return { jour: iso(parts.year, parts.month, parts.day), mois: iso(parts.year, parts.month, 1) }
}

export function quotasDe(profil) {
  const def = QUOTAS_PAR_DEFAUT[profil?.role] ?? QUOTAS_PAR_DEFAUT.beneficiaire
  return { jour: profil?.quota_jour ?? def.jour, mois: profil?.quota_mois ?? def.mois }
}
