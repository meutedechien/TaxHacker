// Moyens de paiement sans numéro de carte : le champ « Carte » est masqué pour eux.
export const SANS_CARTE = ["Espèces", "Virement", "TWINT", "Facture", "Payé par un tiers"]
export const carteInutile = (moyen: unknown) => SANS_CARTE.includes(String(moyen ?? ""))
