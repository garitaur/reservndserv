import { createReservation } from './booking.js';
import { load, onExternalChange, save } from './store.js';
import { bindReservationForm, esc, euro, fmtDate } from './ui.js';

const $ = (s) => document.querySelector(s);
const data = load();
const { restaurant, menu } = data;

$('#tagline').textContent = restaurant.tagline;
$('#description').textContent = restaurant.description;
$('#contact').textContent = `${restaurant.address} · ${restaurant.phone}`;

// Horaires du lundi au dimanche
$('#hours').innerHTML = [1, 2, 3, 4, 5, 6, 0]
  .map((i) => restaurant.hours[i])
  .map((h) => `<tr><th scope="row">${h.day}</th><td>${h.services.length ? h.services.map(([a, b]) => `${a} – ${b}`).join(' · ') : 'Fermé'}</td></tr>`)
  .join('');

const SECTIONS = { entrees: 'Entrées', plats: 'Plats', desserts: 'Desserts', boissons: 'Boissons' };
$('#menu').innerHTML = Object.entries(SECTIONS)
  .map(
    ([key, title]) => `<div class="menu-col"><h3>${title}</h3><ul>${menu[key]
      .map((m) => `<li><span>${esc(m.name)}</span><span class="dots"></span><span class="price">${euro(m.price)}</span></li>`)
      .join('')}</ul></div>`,
  )
  .join('');

const form = $('#resa-form');
const msg = $('#resa-msg');
const refresh = bindReservationForm(form, {
  getData: load,
  onSubmit(input) {
    const fresh = load(); // relit le stockage : un autre onglet a pu réserver entre-temps
    try {
      const r = createReservation(fresh, input);
      save(fresh);
      msg.className = 'form-msg ok';
      msg.textContent = `Merci ${r.name} ! Table réservée pour ${r.covers} le ${fmtDate(r.date)} à ${r.time}.`;
      form.elements.name.value = '';
      form.elements.phone.value = '';
    } catch (err) {
      msg.className = 'form-msg error';
      msg.textContent = err.message;
    }
    refresh();
  },
});
onExternalChange(refresh);
