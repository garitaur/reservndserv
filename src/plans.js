// Source unique des règles de formule : modifier ici pour changer ce qui est inclus.
export const FEATURES = {
  vitrine: 'Site vitrine',
  reservations: 'Prise de rendez-vous',
  agenda: 'Agenda',
  planInteractif: 'Plan de salle interactif',
  editionPlan: 'Édition du plan de salle',
  commandes: 'Prise de commande à table',
  cuisine: 'Envoi en cuisine',
  addition: 'Impression de l’addition',
};

export const PLANS = {
  essentiel: {
    label: 'Essentiel',
    features: ['vitrine', 'reservations', 'agenda'],
  },
  pro: {
    label: 'Pro',
    features: ['vitrine', 'reservations', 'agenda', 'planInteractif', 'editionPlan', 'commandes', 'cuisine', 'addition'],
  },
};

export const hasFeature = (plan, feature) => PLANS[plan]?.features.includes(feature) ?? false;
