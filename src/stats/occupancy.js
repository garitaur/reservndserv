import { DURATION, addDays, parseDate, serviceOf, toMin } from '../booking.js';

const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

/**
 * Taux d'occupation (couverts réservés / capacité) sur une période, fonction pure.
 * @param {object} data   données de l'app (tables, reservations, restaurant.hours)
 * @param {{from: string, to?: string, service?: 'all'|'midi'|'soir'}} sel  dates incluses (YYYY-MM-DD)
 * @returns {{capacity: number, days: object[], hours: number[], cells: object[]}}
 *   days  : par jour, couverts / (capacité × nombre de services ouverts) ; rate = null si fermé
 *   cells : par jour × heure, couverts présents à table pendant l'heure / capacité ; rate = null hors service
 */
export function occupancy(data, { from, to = from, service = 'all' }) {
  const capacity = data.tables.reduce((s, t) => s + t.seats, 0);
  const inService = (time) => service === 'all' || serviceOf(time) === service;
  const active = data.reservations.filter((r) => r.status !== 'annulée' && r.date >= from && r.date <= to && inService(r.time));
  const sum = (rs) => rs.reduce((s, r) => s + r.covers, 0);
  const rate = (covers, cap) => (cap ? covers / cap : null);

  const dates = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);

  const days = dates.map((date) => {
    const services = (data.restaurant.hours[parseDate(date).getDay()]?.services ?? []).filter(([open]) => inService(open));
    const hours = services.flatMap(([open, close]) => range(Math.floor(toMin(open) / 60), Math.floor((toMin(close) - 1) / 60)));
    const covers = sum(active.filter((r) => r.date === date));
    const cap = capacity * services.length;
    return { date, covers, capacity: cap, rate: rate(covers, cap), hours };
  });

  const hours = [...new Set(days.flatMap((d) => d.hours))].sort((a, b) => a - b);
  const cells = days.flatMap((d) =>
    hours.map((hour) => {
      if (!d.hours.includes(hour)) return { date: d.date, hour, covers: 0, rate: null };
      // une réservation occupe [heure, heure + DURATION[ ; on compte celles qui chevauchent [h:00, h+1:00[
      const covers = sum(active.filter((r) => r.date === d.date && toMin(r.time) < (hour + 1) * 60 && toMin(r.time) + DURATION > hour * 60));
      return { date: d.date, hour, covers, rate: rate(covers, capacity) };
    }),
  );

  return { capacity, days: days.map(({ hours: _h, ...d }) => d), hours, cells };
}
