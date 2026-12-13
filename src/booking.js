// Logique métier pure (sans DOM ni localStorage) : testable avec node.

export const DURATION = 120; // minutes pendant lesquelles une réservation occupe sa table
export const STATUSES = ['confirmée', 'arrivée', 'annulée'];

export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s) => new Date(`${s}T00:00:00`);
export const addDays = (s, n) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export const toMin = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const toTime = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const overlaps = (a, b) => Math.abs(toMin(a) - toMin(b)) < DURATION;
/** Service d'un horaire : midi avant 16 h, soir ensuite. */
export const serviceOf = (time) => (toMin(time) < 16 * 60 ? 'midi' : 'soir');

/** Créneaux de 30 min d'un jour, d'après les horaires (index 0 = dimanche). */
export function slotsFor(date, hours) {
  const services = hours[parseDate(date).getDay()]?.services ?? [];
  const slots = [];
  for (const [open, close] of services) {
    // dernier créneau 30 min avant la fermeture
    for (let m = toMin(open); m < toMin(close); m += 30) slots.push(toTime(m));
  }
  return slots;
}

export function nextOpenDay(hours, from) {
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i);
    if (slotsFor(d, hours).length) return d;
  }
  return from;
}

const active = (r) => r.status !== 'annulée';

/** Plus petite table libre pouvant accueillir `covers` à date/heure. */
export function freeTable(data, date, time, covers, ignoreId = null) {
  const busy = new Set(
    data.reservations
      .filter((r) => r.id !== ignoreId && active(r) && r.tableId && r.date === date && overlaps(r.time, time))
      .map((r) => r.tableId),
  );
  return data.tables.filter((t) => t.seats >= covers && !busy.has(t.id)).sort((a, b) => a.seats - b.seats)[0] ?? null;
}

export function availableSlots(data, date, covers, now = new Date()) {
  if (!date || !(covers > 0)) return [];
  const today = ymd(now);
  if (date < today) return [];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return slotsFor(date, data.restaurant.hours).filter(
    (t) => !(date === today && toMin(t) <= nowMin) && freeTable(data, date, t, covers),
  );
}

/** Valide puis ajoute la réservation (mutation de `data`). Lève une Error en français si invalide. */
export function createReservation(data, input, now = new Date()) {
  const name = String(input.name ?? '').trim();
  const phone = String(input.phone ?? '').trim();
  const covers = Number(input.covers);
  const { date, time } = input;
  if (!name) throw new Error('Merci d’indiquer un nom.');
  if (phone.replace(/\D/g, '').length < 10) throw new Error('Numéro de téléphone invalide (10 chiffres minimum).');
  if (!Number.isInteger(covers) || covers < 1) throw new Error('Nombre de couverts invalide.');
  if (!availableSlots(data, date, covers, now).includes(time)) throw new Error('Ce créneau n’est plus disponible.');
  const r = {
    id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    date,
    time,
    covers,
    name,
    phone,
    status: 'confirmée',
    tableId: freeTable(data, date, time, covers).id,
    source: input.source ?? 'vitrine',
  };
  data.reservations.push(r);
  return r;
}

export function setStatus(data, id, status) {
  const r = data.reservations.find((x) => x.id === id);
  if (!r || !STATUSES.includes(status)) return;
  // une réservation « dés-annulée » reprend une table libre (l'ancienne a pu être réattribuée)
  if (r.status === 'annulée' && status !== 'annulée') r.tableId = freeTable(data, r.date, r.time, r.covers, r.id)?.id ?? null;
  r.status = status;
  // toute décision (arrivée, annulée) traite l'éventuelle alerte de retard : elle ne réapparaît plus
  if (status !== 'confirmée') markAlertHandled(data, id);
}

export const LATE_AFTER = 15; // minutes

const markAlertHandled = (data, id) => {
  data.handledAlerts ??= [];
  if (!data.handledAlerts.includes(id)) data.handledAlerts.push(id);
};

/** Réservations du jour encore « confirmée » 15 min après l'heure prévue, et pas encore traitées. */
export function lateReservations(data, now = new Date()) {
  const today = ymd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const handled = data.handledAlerts ?? [];
  return data.reservations
    .filter((r) => r.status === 'confirmée' && r.date === today && nowMin - toMin(r.time) >= LATE_AFTER && !handled.includes(r.id))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** État d'une table à un instant : libre | reservee | service. */
export function tableState(data, tableId, date, time) {
  const rs = data.reservations.filter((r) => r.tableId === tableId && r.date === date && active(r) && overlaps(r.time, time));
  const reservation = rs.find((r) => r.status === 'arrivée') ?? rs[0] ?? null;
  const state = !reservation ? 'libre' : reservation.status === 'arrivée' ? 'service' : 'reservee';
  return { state, reservation };
}

// --- Commandes ---
const lines = (data, resId) => (data.orders[resId] ??= []);

/** Options par défaut d'un plat : premier choix de chaque groupe à choix unique. */
export const defaultOptions = (item) => (item?.options ?? []).filter((g) => !g.multi).map((g) => g.choices[0]);
const sameOptions = (a = [], b = []) => a.join('|') === b.join('|');

/** Ajoute une unité ; même plat + mêmes options non envoyés = même ligne. */
export function addItem(data, resId, itemId, options = defaultOptions(menuItem(data, itemId))) {
  const l = lines(data, resId).find((x) => x.itemId === itemId && !x.sent && sameOptions(x.options, options));
  if (l) l.qty++;
  else lines(data, resId).push({ itemId, qty: 1, options: [...options], sent: false });
}

/** Retire une unité d'une ligne non envoyée. */
export function removeLine(data, resId, index) {
  const ls = lines(data, resId);
  const l = ls[index];
  if (!l || l.sent) return;
  if (--l.qty <= 0) ls.splice(index, 1);
}

/** Retire une unité du dernier ajout non envoyé de ce plat. */
export function removeItem(data, resId, itemId) {
  const i = lines(data, resId).findLastIndex((x) => x.itemId === itemId && !x.sent);
  if (i >= 0) removeLine(data, resId, i);
}

export const menuItem = (data, id) => Object.values(data.menu).flat().find((m) => m.id === id);

export const orderTotal = (data, resId) =>
  (data.orders[resId] ?? []).reduce((s, l) => s + l.qty * (menuItem(data, l.itemId)?.price ?? 0), 0);

/** Envoie en cuisine les lignes pas encore envoyées. Retourne le ticket ou null. */
export function sendToKitchen(data, resId, tableName, now = new Date()) {
  const pending = (data.orders[resId] ?? []).filter((l) => !l.sent);
  if (!pending.length) return null;
  const ticket = {
    id: `k${now.getTime().toString(36)}`,
    table: tableName,
    at: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    items: pending.map((l) => ({ name: menuItem(data, l.itemId)?.name ?? '?', qty: l.qty, options: l.options ?? [] })),
    done: false,
  };
  pending.forEach((l) => (l.sent = true));
  data.kitchen.unshift(ticket);
  return ticket;
}
