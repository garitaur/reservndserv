import { menuItem, pad, ymd } from '../booking.js';

const cents = (euros) => Math.round(euros * 100);

/**
 * Détail de l'addition d'une réservation (montants en centimes, prix TTC).
 * Aucun paiement n'est traité : c'est seulement le ticket.
 */
export function buildTicket(data, resId, now = new Date()) {
  const r = data.reservations.find((x) => x.id === resId);
  if (!r) throw new Error('Réservation introuvable.');
  const table = data.tables.find((t) => t.id === r.tableId);

  // regroupe les lignes par plat + options (envoyées ou non en cuisine)
  const grouped = new Map();
  for (const l of data.orders[resId] ?? []) {
    const m = menuItem(data, l.itemId);
    if (!m) continue;
    const options = l.options ?? [];
    const key = `${l.itemId}|${options.join('|')}`;
    const it = grouped.get(key) ?? { name: m.name, options, qty: 0, unit: cents(m.price), vat: m.vat ?? 10 };
    it.qty += l.qty;
    grouped.set(key, it);
  }
  const items = [...grouped.values()].map((it) => ({ ...it, total: it.unit * it.qty }));
  if (!items.length) throw new Error('Aucun article à facturer.');

  // TVA incluse dans le TTC : tva = ttc × taux / (100 + taux)
  const rates = [...new Set(items.map((i) => i.vat))].sort((a, b) => a - b);
  const vat = rates.map((rate) => {
    const ttc = items.filter((i) => i.vat === rate).reduce((s, i) => s + i.total, 0);
    const tva = Math.round((ttc * rate) / (100 + rate));
    return { rate, ht: ttc - tva, tva, ttc };
  });

  const hhmm = `${pad(now.getHours())}${pad(now.getMinutes())}`;
  return {
    number: `${ymd(now).replaceAll('-', '')}-${hhmm}-T${table?.num ?? 0}`,
    restaurant: { name: data.restaurant.name, address: data.restaurant.address, phone: data.restaurant.phone },
    table: table?.num ?? null,
    covers: r.covers,
    printedAt: `${ymd(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    items,
    vat,
    total: items.reduce((s, i) => s + i.total, 0),
  };
}
