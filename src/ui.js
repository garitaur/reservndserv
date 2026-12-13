import { availableSlots, ymd } from './booking.js';

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmtEuro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const euro = (n) => fmtEuro.format(n);

export const fmtDate = (s, opts = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Date(`${s}T00:00:00`).toLocaleDateString('fr-FR', opts);

export const statusClass = (s) => ({ confirmée: 'st-confirmee', arrivée: 'st-arrivee', annulée: 'st-annulee' })[s];

/**
 * Branche un formulaire de réservation (champs date, time, covers, name, phone).
 * Les créneaux proposés dépendent de l'agenda courant. Retourne `refresh` pour recalculer les créneaux.
 */
export function bindReservationForm(form, { getData, onSubmit }) {
  const { date, time, covers } = form.elements;
  const maxSeats = Math.max(...getData().tables.map((t) => t.seats));
  covers.replaceChildren(...Array.from({ length: maxSeats }, (_, i) => new Option(`${i + 1} ${i ? 'personnes' : 'personne'}`, i + 1)));
  covers.value = '2';
  date.min = ymd(new Date());
  if (!date.value) date.value = date.min;

  const refresh = () => {
    const prev = time.value;
    const slots = availableSlots(getData(), date.value, Number(covers.value));
    time.replaceChildren(...(slots.length ? slots.map((s) => new Option(s, s)) : [new Option('Aucun créneau disponible', '')]));
    if (slots.includes(prev)) time.value = prev;
  };
  date.addEventListener('change', refresh);
  covers.addEventListener('change', refresh);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onSubmit(Object.fromEntries(new FormData(form)));
  });
  refresh();
  return refresh;
}
