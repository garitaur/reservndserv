import { addDays, createReservation, nextOpenDay, slotsFor, ymd } from '../booking.js';

export const SEED_VERSION = 3;

const restaurant = {
  name: 'Le Bistrot des Halles',
  tagline: 'Cuisine de marché, vins de vignerons',
  description:
    'Au cœur du quartier des Halles, notre bistrot sert une cuisine de saison préparée chaque matin avec les produits du marché. ' +
    'Une carte courte, des plats généreux et une belle sélection de vins au verre, dans une salle de 34 couverts.',
  address: '12 rue des Halles, 75001 Paris',
  phone: '01 23 45 67 89',
  // index 0 = dimanche ; services = [ouverture, fermeture]
  hours: [
    { day: 'Dimanche', services: [['12:00', '14:30']] },
    { day: 'Lundi', services: [] },
    { day: 'Mardi', services: [['12:00', '14:00'], ['19:00', '22:00']] },
    { day: 'Mercredi', services: [['12:00', '14:00'], ['19:00', '22:00']] },
    { day: 'Jeudi', services: [['12:00', '14:00'], ['19:00', '22:00']] },
    { day: 'Vendredi', services: [['12:00', '14:00'], ['19:00', '22:30']] },
    { day: 'Samedi', services: [['12:00', '14:30'], ['19:00', '22:30']] },
  ],
};

// Options des plats (accordéon du mode serveur). Groupe à choix unique : le premier choix est le défaut.
const ACCOMP = { label: 'Accompagnement', choices: ['Purée', 'Frites maison', 'Salade verte'] };
const CUISSON = { label: 'Cuisson', choices: ['À point', 'Saignant', 'Bleu', 'Bien cuit'] };
const SG = { label: 'Régime', choices: ['Sans gluten'], multi: true };
const SGL = { label: 'Régime', choices: ['Sans gluten', 'Sans lactose'], multi: true };

// vat : taux de TVA en % (10 % restauration sur place, 20 % boissons alcoolisées)
const menu = {
  entrees: [
    { id: 'e1', name: 'Œuf parfait, crème de champignons', price: 9, vat: 10, options: [SG] },
    { id: 'e2', name: 'Velouté de potimarron, noisettes torréfiées', price: 8, vat: 10, options: [{ label: 'Régime', choices: ['Sans lactose'], multi: true }] },
    { id: 'e3', name: 'Terrine de campagne maison, pickles', price: 10, vat: 10 },
    { id: 'e4', name: 'Poireaux vinaigrette, œuf mimosa', price: 9, vat: 10, options: [SG] },
  ],
  plats: [
    { id: 'p1', name: 'Bœuf bourguignon, purée à l’ancienne', price: 22, vat: 10, options: [ACCOMP, SG] },
    { id: 'p2', name: 'Filet de lieu jaune, beurre blanc, poireaux', price: 24, vat: 10, options: [SGL] },
    { id: 'p3', name: 'Volaille fermière rôtie, jus corsé', price: 21, vat: 10, options: [ACCOMP] },
    { id: 'p4', name: 'Risotto de petit épeautre aux cèpes', price: 19, vat: 10, options: [SGL] },
    { id: 'p5', name: 'Entrecôte 300 g, sauce au poivre', price: 27, vat: 10, options: [CUISSON, ACCOMP] },
  ],
  desserts: [
    { id: 'd1', name: 'Mousse au chocolat noir', price: 8, vat: 10, options: [SG] },
    { id: 'd2', name: 'Tarte fine aux pommes, crème crue', price: 9, vat: 10 },
    { id: 'd3', name: 'Île flottante, pralines roses', price: 8, vat: 10 },
    { id: 'd4', name: 'Assiette de fromages affinés', price: 11, vat: 10 },
  ],
  boissons: [
    { id: 'b1', name: 'Eau minérale 50 cl', price: 4.5, vat: 10, options: [{ label: 'Type', choices: ['Plate', 'Gazeuse'] }] },
    { id: 'b2', name: 'Limonade artisanale', price: 4.5, vat: 10 },
    { id: 'b3', name: 'Café', price: 2.5, vat: 10, options: [{ label: 'Type', choices: ['Expresso', 'Allongé', 'Décaféiné'] }] },
    { id: 'b4', name: 'Bière pression 25 cl', price: 5, vat: 20 },
    { id: 'b5', name: 'Verre de côtes-du-rhône', price: 6, vat: 20 },
    { id: 'b6', name: 'Verre de chablis', price: 8, vat: 20 },
  ],
};

// x, y, w, h : position sur une grille de 10 × 6 cases (taille déduite de la capacité, cf. floorplan.js)
const tables = [
  { id: 't1', num: 1, seats: 2, x: 1, y: 1, w: 1, h: 1 },
  { id: 't2', num: 2, seats: 2, x: 3, y: 1, w: 1, h: 1 },
  { id: 't3', num: 3, seats: 4, x: 5, y: 1, w: 1, h: 1 },
  { id: 't4', num: 4, seats: 4, x: 7, y: 1, w: 1, h: 1 },
  { id: 't5', num: 5, seats: 4, x: 1, y: 3, w: 1, h: 1 },
  { id: 't6', num: 6, seats: 4, x: 3, y: 3, w: 1, h: 1 },
  { id: 't7', num: 7, seats: 6, x: 5, y: 3, w: 2, h: 1 },
  { id: 't8', num: 8, seats: 8, x: 1, y: 5, w: 3, h: 1 },
  { id: 't9', num: 9, seats: 2, x: 8, y: 3, w: 1, h: 1 },
];
const decor = [
  { label: 'Bar', x: 10, y: 1, w: 1, h: 3 },
  { label: 'Entrée', x: 10, y: 5, w: 1, h: 2 },
];

const NAMES = ['Martin', 'Bernard', 'Dubois', 'Leroy', 'Moreau', 'Laurent', 'Garnier', 'Rousseau', 'Fontaine', 'Chevalier', 'Mercier', 'Blanc'];
// [index de créneau, couverts]
const PATTERN = [[0, 2], [1, 4], [2, 2], [3, 6], [5, 4], [6, 2], [7, 8], [8, 3], [9, 2]];

/** Génère des données de démo autour du prochain jour d'ouverture (dates relatives à aujourd'hui). */
export function makeSeed(now = new Date()) {
  const data = { version: SEED_VERSION, restaurant, menu, tables, decor, reservations: [], orders: {}, kitchen: [] };
  const demoDay = nextOpenDay(restaurant.hours, ymd(now));
  const past = new Date(2000, 0, 1); // autorise la création de réservations passées dans la démo
  let n = 0;
  for (let offset = -2; offset <= 6; offset++) {
    const date = addDays(demoDay, offset);
    const slots = slotsFor(date, restaurant.hours);
    if (!slots.length) continue;
    PATTERN.filter((_, k) => (k + offset + 7) % 4 !== 0).forEach(([i, covers]) => {
      const time = slots[i % slots.length];
      try {
        const r = createReservation(data, { date, time, covers, name: NAMES[n % NAMES.length], phone: `06 12 34 ${String(10 + (n % 90))} ${String(20 + (n % 70))}`, source: 'démo' }, past);
        r.id = `seed${n}`;
        r.status = n % 7 === 3 ? 'annulée' : date < demoDay || (date === demoDay && time < '15:00') ? 'arrivée' : 'confirmée';
      } catch {
        // créneau complet : on saute
      }
      n++;
    });
  }
  return structuredClone(data);
}
