// Édition du plan de salle : fonctions pures sur `data` (tables, decor, reservations).
import { freeTable } from './booking.js';

export const GRID = { cols: 10, rows: 6 };
export const SEAT_OPTIONS = [2, 4, 6, 8];

/** Tables carrées jusqu'à 4 places, rectangulaires au-delà (6 -> 2 cases, 8 -> 3 cases). */
export const sizeFor = (seats) => ({ w: seats <= 4 ? 1 : seats / 2 - 1, h: 1 });

const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const canPlace = (data, rect, ignoreId = null) =>
  rect.x >= 1 && rect.y >= 1 && rect.x + rect.w - 1 <= GRID.cols && rect.y + rect.h - 1 <= GRID.rows &&
  ![...data.tables.filter((t) => t.id !== ignoreId), ...data.decor].some((o) => hit(rect, o));

/** Réattribue une table aux réservations actives qui n'ont plus de table adaptée. */
function reassign(data, tableId) {
  const table = data.tables.find((t) => t.id === tableId);
  data.reservations
    .filter((r) => r.tableId === tableId && r.status !== 'annulée' && (!table || r.covers > table.seats))
    .forEach((r) => {
      r.tableId = null;
      r.tableId = freeTable(data, r.date, r.time, r.covers, r.id)?.id ?? null;
    });
}

/** Ajoute une table à la première place libre (haut-gauche). Retourne la table ou null si la salle est pleine. */
export function addTable(data, seats = 2) {
  const { w, h } = sizeFor(seats);
  for (let y = 1; y <= GRID.rows; y++) {
    for (let x = 1; x <= GRID.cols; x++) {
      if (!canPlace(data, { x, y, w, h })) continue;
      const t = {
        id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        num: Math.max(0, ...data.tables.map((o) => o.num)) + 1,
        seats, x, y, w, h,
      };
      data.tables.push(t);
      return t;
    }
  }
  return null;
}

export function moveTable(data, id, x, y) {
  const t = data.tables.find((o) => o.id === id);
  if (!t || !canPlace(data, { ...t, x, y }, id)) return false;
  Object.assign(t, { x, y });
  return true;
}

/** Modifie numéro et capacité. Lève une Error en français si invalide. */
export function updateTable(data, id, { num, seats }) {
  const t = data.tables.find((o) => o.id === id);
  if (!t) throw new Error('Table introuvable.');
  num = Number(num);
  seats = Number(seats);
  if (!Number.isInteger(num) || num < 1 || num > 999) throw new Error('Numéro invalide (1 à 999).');
  if (data.tables.some((o) => o.id !== id && o.num === num)) throw new Error(`La table ${num} existe déjà.`);
  if (!SEAT_OPTIONS.includes(seats)) throw new Error('Capacité invalide.');
  const size = sizeFor(seats);
  if (!canPlace(data, { ...t, ...size }, id)) throw new Error('Pas assez de place ici pour cette capacité : déplacez la table d’abord.');
  Object.assign(t, { num, seats, ...size });
  reassign(data, id);
}

export function deleteTable(data, id) {
  data.tables = data.tables.filter((t) => t.id !== id);
  reassign(data, id);
}

/** Recherche par numéro (pas par position). */
export const findByNumber = (data, query) => {
  const n = Number(String(query).trim());
  return Number.isInteger(n) ? data.tables.find((t) => t.num === n) ?? null : null;
};
