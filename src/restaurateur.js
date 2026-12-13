import {
  STATUSES, addDays, addItem, createReservation, menuItem, nextOpenDay, orderTotal, parseDate, removeItem, removeLine,
  lateReservations, sendToKitchen, serviceOf, setStatus, slotsFor, tableState, toMin, ymd,
} from './booking.js';
import { occupancy } from './stats/occupancy.js';
import { buildTicket, printTicket } from './printing/index.js';
import { GRID, SEAT_OPTIONS, addTable, canPlace, deleteTable, findByNumber, moveTable, updateTable } from './floorplan.js';
import { hasFeature } from './plans.js';
import { getPlan, load, onExternalChange, resetDemo, save, setPlan } from './store.js';
import { bindReservationForm, esc, euro, fmtDate, statusClass } from './ui.js';

const $ = (s) => document.querySelector(s);
const today = ymd(new Date());

let data = load();
let plan = getPlan();
const view = { mode: 'week', date: today, service: 'all' };
let occView = 'bars';
const floor = { date: nextOpenDay(data.restaurant.hours, today), time: '' };
floor.time = nearestSlot(floor.date);
let openTableId = null;
let editing = false; // mode « Modifier le plan »
let hitId = null; // table trouvée par la recherche

const can = (feature) => hasFeature(plan, feature);
// garde le focus clavier sur le même contrôle après un re-rendu (sélecteur construit depuis ses data-*)
const focusKey = (el) =>
  el && el !== document.body && el.dataset && Object.keys(el.dataset).length
    ? Object.entries(el.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${CSS.escape(v)}"]`).join('')
    : '';
function keepFocus(fn) {
  const key = focusKey(document.activeElement);
  fn();
  if (key) document.querySelector(key)?.focus({ preventScroll: true });
}
const commit = () => keepFocus(() => {
  save(data);
  render();
});

function nearestSlot(date) {
  const slots = slotsFor(date, data.restaurant.hours);
  if (!slots.length) return '';
  const now = new Date();
  const target = date === ymd(now) ? now.getHours() * 60 + now.getMinutes() : toMin(slots[0]);
  return slots.reduce((a, b) => (Math.abs(toMin(b) - target) < Math.abs(toMin(a) - target) ? b : a));
}

const statusSelect = (r) =>
  `<select class="status-select ${statusClass(r.status)}" data-status="${r.id}" aria-label="Statut de la réservation ${esc(r.name)}">${STATUSES.map(
    (s) => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`,
  ).join('')}</select>`;

const inService = (r) => view.service === 'all' || serviceOf(r.time) === view.service;
const dayReservations = (date) => data.reservations.filter((r) => r.date === date && inService(r)).sort((a, b) => a.time.localeCompare(b.time));
const coversOf = (rs) => rs.filter((r) => r.status !== 'annulée').reduce((s, r) => s + r.covers, 0);
const tableName = (id) => String(data.tables.find((t) => t.id === id)?.num ?? '—');

// ---------- Formule ----------
function applyPlan() {
  $('#plan-toggle').checked = plan === 'pro';
  document.body.dataset.plan = plan;
  document.querySelectorAll('[data-feature]').forEach((el) => {
    const off = !can(el.dataset.feature);
    el.classList.toggle('locked', off);
    el.inert = off;
  });
  document.querySelectorAll('[data-locked-note]').forEach((el) => (el.hidden = can(el.dataset.lockedNote)));
}

// ---------- Agenda ----------
const mondayOf = (d) => addDays(d, -((parseDate(d).getDay() + 6) % 7));

function renderAgenda() {
  renderOccupancy();
  const el = $('#agenda');
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view.mode));

  if (view.mode === 'day') {
    const rs = dayReservations(view.date);
    $('#agenda-title').textContent = fmtDate(view.date);
    const closed = !slotsFor(view.date, data.restaurant.hours).length;
    el.innerHTML = `
      <p class="muted">${closed ? 'Restaurant fermé ce jour. ' : ''}${rs.length} réservation(s) · ${coversOf(rs)} couverts attendus</p>
      ${rs.length ? `<div class="table-scroll"><table class="day-table">
        <thead><tr><th>Heure</th><th>Nom</th><th>Couverts</th><th>Table</th><th>Téléphone</th><th>Statut</th></tr></thead>
        <tbody>${rs.map((r) => `<tr class="${statusClass(r.status)}">
          <td><strong>${r.time}</strong></td><td>${esc(r.name)}${r.source === 'vitrine' ? ' <span class="tag">en ligne</span>' : ''}</td>
          <td>${r.covers}</td><td>${tableName(r.tableId)}</td><td><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a></td>
          <td>${statusSelect(r)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Aucune réservation.</p>'}`;
    return;
  }

  const monday = mondayOf(view.date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  $('#agenda-title').textContent = `Semaine du ${fmtDate(days[0], { day: 'numeric', month: 'short' })} au ${fmtDate(days[6], { day: 'numeric', month: 'short' })}`;
  el.innerHTML = `<div class="week">${days.map((d) => {
    const rs = dayReservations(d);
    const closed = !slotsFor(d, data.restaurant.hours).length;
    return `<div class="day-col ${d === today ? 'is-today' : ''} ${closed ? 'is-closed' : ''}">
      <button class="day-head" data-goto="${d}">
        <span>${fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <small>${closed ? 'Fermé' : `${coversOf(rs)} couv.`}</small>
      </button>
      <ul>${rs.map((r) => `<li><button class="chip ${statusClass(r.status)}" data-goto="${d}" title="${r.status}">
        <b>${r.time}</b> ${esc(r.name)} <span>${r.covers}&nbsp;p.</span></button></li>`).join('')}</ul>
    </div>`;
  }).join('')}</div>
  <ul class="legend"><li><i class="dot reservee"></i>Confirmée</li><li><i class="dot service"></i>Arrivée</li><li><i class="dot annulee"></i>Annulée</li></ul>`;
}

// ---------- Taux d'occupation ----------
const HEAT = ['#eef4f0', '#c9e0d2', '#98c4ab', '#5e9c7c', '#2f6150']; // séquentiel une teinte, clair -> foncé
const pct = (r) => `${Math.round(r * 100)} %`;
const shortDay = (d) => fmtDate(d, { weekday: 'short', day: 'numeric' });

function renderOccupancy() {
  document.querySelectorAll('[data-occ]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.occ === occView));
  const from = view.mode === 'week' ? mondayOf(view.date) : view.date;
  const to = view.mode === 'week' ? addDays(from, 6) : view.date;
  const o = occupancy(data, { from, to, service: view.service });
  const svc = { all: 'tous services', midi: 'service du midi', soir: 'service du soir' }[view.service];
  $('#occ-sub').textContent = `${from === to ? fmtDate(from) : `Semaine du ${fmtDate(from, { day: 'numeric', month: 'short' })}`} · ${svc} · capacité ${o.capacity} couverts`;
  const el = $('#occ-chart');
  if (!o.hours.length) {
    el.innerHTML = '<p class="empty">Restaurant fermé sur cette période.</p>';
    return;
  }

  if (occView === 'bars') {
    // semaine : une barre par jour ; journée : une barre par heure
    const bars = from === to
      ? o.cells.map((c) => ({ x: `${c.hour} h`, full: `${fmtDate(c.date)}, ${c.hour} h`, rate: c.rate, covers: c.covers, cap: o.capacity }))
      : o.days.map((d) => ({ x: shortDay(d.date), full: fmtDate(d.date), rate: d.rate, covers: d.covers, cap: d.capacity }));
    el.innerHTML = `<div class="bars">${bars.map((b) => {
      const tip = b.rate === null ? `${b.full} : fermé` : `${b.full} : ${pct(b.rate)} (${b.covers} / ${b.cap} couverts)`;
      return `<div class="bar-col ${b.rate === null ? 'closed' : ''}" role="img" aria-label="${tip}" title="${tip}">
        <span class="bar-val">${b.rate === null ? '—' : pct(b.rate)}</span>
        <div class="bar-track"><div class="bar" style="height:${Math.min(100, (b.rate ?? 0) * 100)}%"></div></div>
        <span class="bar-x">${b.x}</span></div>`;
    }).join('')}</div>`;
    return;
  }

  const cell = new Map(o.cells.map((c) => [`${c.date} ${c.hour}`, c]));
  el.innerHTML = `<div class="heat-scroll"><div class="heat" style="grid-template-columns: auto repeat(${o.hours.length}, minmax(44px, 1fr))">
    <span></span>${o.hours.map((h) => `<span class="heat-h">${h} h</span>`).join('')}
    ${o.days.map((d) => `<span class="heat-d">${shortDay(d.date)}</span>${o.hours.map((h) => {
      const c = cell.get(`${d.date} ${h}`);
      if (c.rate === null) return `<span class="heat-c off" title="${fmtDate(d.date)}, ${h} h : fermé"></span>`;
      const tip = `${fmtDate(d.date)}, ${h} h : ${pct(c.rate)} (${c.covers} / ${o.capacity} couverts)`;
      return `<span class="heat-c ${c.rate >= 0.6 ? 'dark' : ''}" style="background:${HEAT[Math.min(4, Math.floor(c.rate * 5))]}" title="${tip}" aria-label="${tip}">${pct(c.rate)}</span>`;
    }).join('')}`).join('')}
  </div></div>
  <div class="heat-legend" aria-hidden="true"><span>0 %</span>${HEAT.map((c) => `<i style="background:${c}"></i>`).join('')}<span>100 %</span><span class="heat-off-key"><i class="off"></i>fermé</span></div>`;
}

// ---------- Plan de salle ----------
function renderFloor() {
  $('#floor-date').value = floor.date;
  const slots = slotsFor(floor.date, data.restaurant.hours);
  const sel = $('#floor-time');
  sel.replaceChildren(...(slots.length ? slots.map((s) => new Option(s, s)) : [new Option('Fermé', '')]));
  sel.value = floor.time;

  if (!can('editionPlan')) editing = false;
  const interactive = can('planInteractif');
  const editBtn = $('#edit-plan');
  editBtn.setAttribute('aria-pressed', editing);
  editBtn.textContent = editing ? 'Terminer l’édition' : 'Modifier le plan';
  $('#add-table').hidden = !editing;
  $('#edit-hint').hidden = !editing;

  const area = (o) => `grid-area:${o.y} / ${o.x} / span ${o.h} / span ${o.w}`;
  const el = $('#floor');
  el.classList.toggle('readonly', !interactive && !editing);
  el.classList.toggle('editing', editing);
  if (!slots.length && !editing) {
    el.innerHTML = '<p class="floor-closed">Restaurant fermé ce jour.</p>';
    return;
  }
  el.innerHTML =
    data.decor.map((d) => `<div class="decor" style="${area(d)}">${d.label}</div>`).join('') +
    data.tables.map((t) => {
      const { state, reservation: r } = editing ? { state: 'libre', reservation: null } : tableState(data, t.id, floor.date, floor.time);
      const label = { libre: 'libre', reservee: 'réservée', service: 'en service' }[state];
      return `<button class="table ${state} ${t.w === 1 ? 'sq' : ''} ${t.id === hitId ? 'hit' : ''}" style="${area(t)}" data-table="${t.id}"
        ${interactive || editing ? '' : 'disabled'}
        aria-label="Table ${t.num}, ${t.seats} places${editing ? ', glisser ou flèches pour déplacer' : `, ${label}${r ? `, ${esc(r.name)}` : ''}`}">
        <strong>${t.num}</strong><small>${t.seats} pl.</small>${r ? `<span>${esc(r.name)} · ${r.covers}</span>` : ''}</button>`;
    }).join('');
}

// Glisser-déposer (souris et tactile) en mode édition
const floorEl = $('#floor');
let drag = null;
let dragEndAt = 0;
function cellAt(e) {
  const r = floorEl.getBoundingClientRect();
  const cs = getComputedStyle(floorEl);
  const pad = parseFloat(cs.paddingLeft);
  const cw = (r.width - 2 * pad + parseFloat(cs.columnGap)) / GRID.cols;
  const ch = (r.height - 2 * pad + parseFloat(cs.rowGap)) / GRID.rows;
  return { x: Math.floor((e.clientX - r.left - pad) / cw) + 1, y: Math.floor((e.clientY - r.top - pad) / ch) + 1 };
}
floorEl.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-table]');
  if (!editing || !el || e.button !== 0) return;
  const t = data.tables.find((o) => o.id === el.dataset.table);
  const c = cellAt(e);
  drag = { t, el, x0: e.clientX, y0: e.clientY, dx: c.x - t.x, dy: c.y - t.y, moved: false };
  el.setPointerCapture(e.pointerId);
});
floorEl.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const mx = e.clientX - drag.x0;
  const my = e.clientY - drag.y0;
  if (!drag.moved && Math.hypot(mx, my) < 6) return;
  drag.moved = true;
  drag.el.classList.add('dragging');
  drag.el.style.translate = `${mx}px ${my}px`;
  const c = cellAt(e);
  drag.el.classList.toggle('invalid', !canPlace(data, { ...drag.t, x: c.x - drag.dx, y: c.y - drag.dy }, drag.t.id));
});
floorEl.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const { t, dx, dy, moved } = drag;
  drag = null;
  if (!moved) return;
  dragEndAt = performance.now();
  const c = cellAt(e);
  if (moveTable(data, t.id, c.x - dx, c.y - dy)) commit();
  else renderFloor(); // position refusée : la table revient à sa place
});
floorEl.addEventListener('pointercancel', () => {
  drag = null;
  renderFloor();
});
floorEl.addEventListener('keydown', (e) => {
  const el = e.target.closest('[data-table]');
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!editing || !el || !dir) return;
  e.preventDefault();
  const t = data.tables.find((o) => o.id === el.dataset.table);
  if (moveTable(data, t.id, t.x + dir[0], t.y + dir[1])) commit();
  $(`[data-table="${t.id}"]`)?.focus();
});

function renderTableEditor(t) {
  $('#panel-title').textContent = `Modifier la table ${t.num}`;
  $('#panel-body').innerHTML = `<form class="table-form" id="table-form" novalidate>
    <label>Numéro <input name="num" type="number" min="1" max="999" inputmode="numeric" value="${t.num}" required /></label>
    <label>Capacité <select name="seats">${SEAT_OPTIONS.map((s) => `<option value="${s}" ${s === t.seats ? 'selected' : ''}>${s} places</option>`).join('')}</select></label>
    <p class="muted">Pour déplacer la table : glissez-la sur la grille, ou sélectionnez-la et utilisez les flèches du clavier.</p>
    <div class="form-actions">
      <button class="btn" type="submit">Enregistrer</button>
      <button class="btn btn-danger" type="button" data-delete-table="${t.id}">Supprimer la table</button>
    </div>
    <p class="form-msg" role="status" aria-live="polite"></p>
  </form>`;
}

// ---------- Panneau table ----------
function renderPanel() {
  const t = data.tables.find((x) => x.id === openTableId);
  if (!t) return;
  if (editing) return renderTableEditor(t);
  const { reservation: r } = tableState(data, t.id, floor.date, floor.time);
  $('#panel-title').textContent = `Table ${t.num} · ${t.seats} places`;
  const body = $('#panel-body');
  if (!r) {
    body.innerHTML = `<p class="empty">Table libre le ${fmtDate(floor.date)} à ${floor.time}.</p>`;
    return;
  }
  const lines = data.orders[r.id] ?? [];
  const hasPending = lines.some((l) => !l.sent);
  const cats = { entrees: 'Entrées', plats: 'Plats', desserts: 'Desserts', boissons: 'Boissons' };
  body.innerHTML = `
    <div class="resa-info card">
      <p><strong>${esc(r.name)}</strong> · ${r.covers} couverts · ${r.time}</p>
      <p class="muted"><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a></p>
      <label>Statut ${statusSelect(r)}</label>
    </div>
    <section class="lockable order" data-feature="commandes" aria-label="Prise de commande">
      <span class="pro-badge">Disponible en Pro</span>
      <h3>Commande</h3>
      ${Object.entries(cats).map(([k, title]) => `<h4>${title}</h4><div class="menu-buttons">${data.menu[k].map(
        (m) => `<button class="add-item" data-add="${m.id}"><span>${esc(m.name)}</span><b>${euro(m.price)}</b></button>`,
      ).join('')}</div>`).join('')}
      <ul class="order-lines">${lines.length ? lines.map((l, i) => {
        const m = menuItem(data, l.itemId);
        return `<li><span>${l.qty} × ${esc(m.name)}${l.options?.length ? `<small class="muted"> (${esc(l.options.join(', '))})</small>` : ''}</span><span>${euro(l.qty * m.price)}</span>
          ${l.sent ? '<span class="tag">envoyé</span>' : `<button class="btn-icon" data-remove="${i}" aria-label="Retirer un ${esc(m.name)}">−</button>`}</li>`;
      }).join('') : '<li class="muted">Aucun plat pour l’instant.</li>'}</ul>
      <p class="order-total">Total <strong>${euro(orderTotal(data, r.id))}</strong></p>
      <div class="form-actions">
        <button class="btn" data-send="${r.id}" data-feature="cuisine" ${hasPending ? '' : 'disabled'}>Envoyer en cuisine</button>
        <button class="btn btn-ghost" data-print="${r.id}" data-feature="addition" ${lines.length ? '' : 'disabled'}>Imprimer l’addition</button>
      </div>
    </section>`;
}

function openTable(id) {
  if (!(editing ? can('editionPlan') : can('planInteractif'))) return; // Essentiel : plan en lecture seule
  openTableId = id;
  renderPanel();
  applyPlan();
  $('#table-panel').showModal();
}

// ---------- Cuisine ----------
function renderKitchen() {
  const pending = data.kitchen.filter((k) => !k.done);
  $('#kitchen-count').textContent = can('cuisine') && pending.length ? pending.length : '';
  $('#kitchen').innerHTML = pending.length
    ? `<div class="tickets">${pending.map((k) => `<article class="ticket card">
        <header><strong>${esc(k.table)}</strong><span class="muted">${k.at}</span></header>
        <ul>${k.items.map((i) => `<li><b>${i.qty}×</b> ${esc(i.name)}${i.options?.length ? `<br><small>${esc(i.options.join(', '))}</small>` : ''}</li>`).join('')}</ul>
        <button class="btn btn-small" data-done="${k.id}">Prêt ✓</button></article>`).join('')}</div>`
    : '<p class="empty">Aucune commande en attente. Les commandes envoyées depuis une table apparaissent ici.</p>';
}

// ---------- Mode serveur (téléphone) ----------
const CATS = { entrees: 'Entrée', plats: 'Plat', desserts: 'Dessert', boissons: 'Boisson' };
const srv = { tableId: null, cat: 'entrees', open: null, sel: {} }; // sel[itemId][groupe] = choix | [choix]

const srvRes = () => (srv.tableId ? tableState(data, srv.tableId, floor.date, floor.time).reservation : null);
/** Options choisies pour un plat, dans l'ordre des groupes (défaut : premier choix des groupes uniques). */
const srvOptions = (m) => (m.options ?? []).flatMap((g) => {
  const v = srv.sel[m.id]?.[g.label];
  return g.multi ? v ?? [] : [v ?? g.choices[0]];
});

function renderServer() {
  const slots = slotsFor(floor.date, data.restaurant.hours);
  $('#srv-when').textContent = fmtDate(floor.date, { weekday: 'short', day: 'numeric', month: 'short' });
  const sel = $('#srv-time');
  sel.replaceChildren(...(slots.length ? slots.map((s) => new Option(s, s)) : [new Option('Fermé', '')]));
  sel.value = floor.time;

  const r = srvRes();
  if (!r || !can('commandes')) srv.tableId = null; // réservation annulée, formule changée…
  $('#srv-tables-view').hidden = !!srv.tableId;
  $('#srv-order-view').hidden = !srv.tableId;

  if (!srv.tableId) {
    $('#srv-grid').innerHTML = [...data.tables].sort((a, b) => a.num - b.num).map((t) => {
      const { state, reservation: res } = slots.length ? tableState(data, t.id, floor.date, floor.time) : { state: 'libre', reservation: null };
      const label = { libre: 'libre', reservee: 'réservée', service: 'en service' }[state];
      return `<button class="srv-table ${state}" data-srv-table="${t.id}" ${res && can('commandes') ? '' : 'disabled'}
        aria-label="Table ${t.num}, ${label}${res ? `, ${esc(res.name)}, ${res.covers} couverts` : ''}">
        <strong>${t.num}</strong><span>${res ? `${esc(res.name)} · ${res.covers}` : label}</span></button>`;
    }).join('');
    return;
  }

  const t = data.tables.find((x) => x.id === srv.tableId);
  const lines = data.orders[r.id] ?? [];
  const pending = lines.filter((l) => !l.sent).reduce((s, l) => s + l.qty, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  $('#srv-order-view').innerHTML = `
    <div class="srv-order-head">
      <button class="btn-icon" data-srv-back aria-label="Retour aux tables">‹</button>
      <div class="srv-order-title"><strong>Table ${t.num}</strong><span>${esc(r.name)} · ${r.covers} couv.</span></div>
      ${r.status === 'confirmée' ? `<button class="btn btn-small" data-arrived="${r.id}">Arrivé</button>` : '<span class="tag">en service</span>'}
    </div>
    <div class="srv-cats" role="tablist" aria-label="Catégories">${Object.entries(CATS).map(([k, label]) =>
      `<button role="tab" aria-selected="${k === srv.cat}" data-srv-cat="${k}">${label}</button>`).join('')}</div>
    <ul class="srv-items">${data.menu[srv.cat].map((m) => {
      const mine = lines.filter((l) => l.itemId === m.id);
      const qty = mine.reduce((s, l) => s + l.qty, 0);
      const open = srv.open === m.id;
      return `<li class="srv-item ${open ? 'open' : ''} ${qty ? 'has' : ''}">
        <div class="srv-row">
          <button class="srv-name" data-srv-open="${m.id}" aria-expanded="${open}" aria-controls="opts-${m.id}">
            <span>${esc(m.name)}</span><small>${euro(m.price)}${m.options?.length ? ' · options' : ''}</small>
          </button>
          <div class="stepper">
            <button data-srv-minus="${m.id}" aria-label="Retirer ${esc(m.name)}" ${mine.some((l) => !l.sent) ? '' : 'disabled'}>−</button>
            <output aria-label="Quantité">${qty}</output>
            <button data-srv-plus="${m.id}" aria-label="Ajouter ${esc(m.name)}">+</button>
          </div>
        </div>
        <div class="srv-opts" id="opts-${m.id}"><div>
          ${(m.options ?? []).map((g) => `<fieldset><legend>${esc(g.label)}</legend>${g.choices.map((c) => {
            const v = srv.sel[m.id]?.[g.label];
            const on = g.multi ? (v ?? []).includes(c) : (v ?? g.choices[0]) === c;
            return `<button class="opt" data-srv-opt="${m.id}" data-group="${esc(g.label)}" data-choice="${esc(c)}" aria-pressed="${on}">${esc(c)}</button>`;
          }).join('')}</fieldset>`).join('') || '<p class="muted">Pas d’option pour ce plat.</p>'}
          ${mine.length ? `<ul class="srv-lines">${mine.map((l) => `<li>${l.qty}× ${esc(l.options?.join(', ') || 'standard')}${l.sent ? ' <span class="tag">envoyé</span>' : ''}</li>`).join('')}</ul>` : ''}
        </div></div>
      </li>`;
    }).join('')}</ul>
    <div class="srv-footer">
      <div class="srv-total"><small>${count} article${count > 1 ? 's' : ''}</small><strong>${euro(orderTotal(data, r.id))}</strong></div>
      <button class="btn btn-ghost btn-small" data-print="${r.id}" data-feature="addition" aria-label="Imprimer l’addition" ${count ? '' : 'disabled'}>Addition</button>
      <button class="btn btn-small" data-send="${r.id}" data-feature="cuisine" ${pending ? '' : 'disabled'}>Envoyer${pending ? ` (${pending})` : ''}</button>
    </div>`;
}

$('#srv-time').addEventListener('change', (e) => {
  floor.time = e.target.value;
  render();
});

function serverClick(d) {
  const r = srvRes();
  if (d.srvTable && can('commandes')) {
    srv.tableId = d.srvTable;
    srv.open = null;
    renderServer();
    window.scrollTo({ top: 0 });
    $('#srv-order-view [data-srv-back]')?.focus({ preventScroll: true });
  } else if ('srvBack' in d) {
    const back = srv.tableId;
    srv.tableId = null;
    renderServer();
    $(`[data-srv-table="${back}"]`)?.focus();
  } else if (d.srvCat) {
    srv.cat = d.srvCat;
    srv.open = null;
    keepFocus(renderServer);
  } else if (d.srvOpen) {
    srv.open = srv.open === d.srvOpen ? null : d.srvOpen;
    keepFocus(renderServer);
  } else if (d.srvOpt) {
    const g = menuItem(data, d.srvOpt).options.find((x) => x.label === d.group);
    const s = (srv.sel[d.srvOpt] ??= {});
    if (g.multi) {
      const v = s[g.label] ?? [];
      s[g.label] = v.includes(d.choice) ? v.filter((c) => c !== d.choice) : g.choices.filter((c) => c === d.choice || v.includes(c));
    } else s[g.label] = d.choice;
    keepFocus(renderServer);
  } else if (d.srvPlus && r && can('commandes')) {
    addItem(data, r.id, d.srvPlus, srvOptions(menuItem(data, d.srvPlus)));
    commit();
  } else if (d.srvMinus && r && can('commandes')) {
    removeItem(data, r.id, d.srvMinus);
    commit();
  } else return false;
  return true;
}

// ---------- Addition ----------
let billUrls = [];
async function showBill(resId) {
  const status = $('#print-status');
  let res;
  try {
    const ticket = buildTicket(data, resId);
    res = await printTicket(ticket);
    billUrls.forEach(URL.revokeObjectURL);
    billUrls = [new Blob([res.bytes], { type: 'application/octet-stream' }), new Blob([res.text], { type: 'text/plain;charset=utf-8' })].map((b) => URL.createObjectURL(b));
    Object.assign($('#ticket-bin'), { href: billUrls[0], download: `addition-${ticket.number}.bin` });
    Object.assign($('#ticket-txt'), { href: billUrls[1], download: `addition-${ticket.number}.txt` });
    $('#ticket-preview').textContent = res.text;
  } catch (err) {
    res = { ok: false, message: err.message };
    $('#ticket-preview').textContent = '';
  }
  status.className = `form-msg ${res.ok ? 'ok' : 'error'}`;
  status.textContent = res.adapter ? `${res.message} (adaptateur : ${res.adapter})` : res.message;
  $('#print-dialog').showModal();
}

// ---------- Rappels de retard ----------
function renderAlerts() {
  $('#alerts').innerHTML = lateReservations(data).map((r) => `<div class="alert">
    <p><strong>/!\\ ${esc(r.name)} toujours pas arrivé !</strong>
      <span>Réservé à ${r.time} · ${r.covers} couv. · table ${tableName(r.tableId)}</span></p>
    <div class="alert-actions">
      <a class="btn btn-small" href="tel:${esc(r.phone.replace(/[^\d+]/g, ''))}">Appeler</a>
      <button class="btn btn-small btn-ghost" data-arrived="${r.id}">Il est arrivé</button>
    </div></div>`).join('');
}
setInterval(renderAlerts, 60_000);

function render() {
  $('#resto-name').textContent = data.restaurant.name;
  renderAlerts();
  renderAgenda();
  renderFloor();
  renderKitchen();
  renderServer();
  if ($('#table-panel').open) renderPanel();
  applyPlan();
}

// ---------- Événements ----------
$('#plan-toggle').addEventListener('change', (e) => {
  plan = e.target.checked ? 'pro' : 'essentiel';
  setPlan(plan);
  if (!can('planInteractif')) $('#table-panel').close();
  render();
});

$('#reset').addEventListener('click', () => {
  if (!confirm('Réinitialiser toutes les données de la démo ?')) return;
  data = resetDemo();
  $('#table-panel').close();
  render();
});

function selectTab(name) {
  document.querySelectorAll('.tabs [role="tab"]').forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === name));
  document.querySelectorAll('.app-main > [role="tabpanel"]').forEach((p) => (p.hidden = p.id !== `tab-${name}`));
  history.replaceState(null, '', `#/${name}`); // « #/ » : ne pas sauter vers l'élément d'id identique
}
document.querySelectorAll('.tabs [role="tab"]').forEach((tab) => tab.addEventListener('click', () => selectTab(tab.dataset.tab)));
const TABS = ['agenda', 'salle', 'cuisine', 'serveur'];
const fromHash = location.hash.replace(/^#\/?/, '');
selectTab(TABS.includes(fromHash) ? fromHash : matchMedia('(max-width: 700px)').matches ? 'serveur' : 'agenda');

document.querySelectorAll('[data-view]').forEach((b) =>
  b.addEventListener('click', () => {
    view.mode = b.dataset.view;
    renderAgenda();
  }),
);
const shift = (n) => {
  view.date = addDays(view.date, view.mode === 'week' ? 7 * n : n);
  renderAgenda();
};
$('#service-filter').addEventListener('change', (e) => {
  view.service = e.target.value;
  renderAgenda();
});
document.querySelectorAll('[data-occ]').forEach((b) =>
  b.addEventListener('click', () => {
    occView = b.dataset.occ;
    renderOccupancy();
  }),
);
$('#prev').addEventListener('click', () => shift(-1));
$('#next').addEventListener('click', () => shift(1));
$('#today').addEventListener('click', () => {
  view.date = today;
  renderAgenda();
});

$('#floor-date').addEventListener('change', (e) => {
  if (!e.target.value) return;
  floor.date = e.target.value;
  floor.time = nearestSlot(floor.date);
  renderFloor();
});
$('#floor-time').addEventListener('change', (e) => {
  floor.time = e.target.value;
  renderFloor();
});

document.addEventListener('click', (e) => {
  const s = e.target.closest('[data-srv-table], [data-srv-back], [data-srv-cat], [data-srv-open], [data-srv-opt], [data-srv-plus], [data-srv-minus]');
  if (s && serverClick(s.dataset)) return;
  const t = e.target.closest('[data-goto], [data-table], [data-delete-table], [data-print], [data-add], [data-remove], [data-send], [data-done], [data-arrived], [data-close]');
  if (!t) return;
  const d = t.dataset;
  const resId = () => tableState(data, openTableId, floor.date, floor.time).reservation?.id;
  if (d.goto) {
    view.mode = 'day';
    view.date = d.goto;
    renderAgenda();
  } else if (d.table) {
    if (performance.now() - dragEndAt > 300) openTable(d.table); // pas d'ouverture à la fin d'un glisser
  } else if (d.deleteTable && can('editionPlan')) {
    const t = data.tables.find((x) => x.id === d.deleteTable);
    if (!t || !confirm(`Supprimer la table ${t.num} ? Ses réservations seront replacées sur une autre table si possible.`)) return;
    deleteTable(data, t.id);
    $('#table-panel').close();
    commit();
  } else if (d.add && can('commandes') && resId()) {
    addItem(data, resId(), d.add);
    commit();
  } else if (d.remove && can('commandes') && resId()) {
    removeLine(data, resId(), Number(d.remove));
    commit();
  } else if (d.send && can('cuisine')) {
    if (sendToKitchen(data, d.send, `Table ${tableName(data.reservations.find((r) => r.id === d.send)?.tableId)}`)) commit();
  } else if (d.done) {
    const k = data.kitchen.find((x) => x.id === d.done);
    if (k) k.done = true;
    commit();
  } else if (d.print && can('addition')) {
    showBill(d.print);
  } else if (d.arrived) {
    setStatus(data, d.arrived, 'arrivée');
    commit();
  } else if ('close' in d) t.closest('dialog').close();
});

document.addEventListener('change', (e) => {
  const id = e.target.dataset?.status;
  if (!id) return;
  setStatus(data, id, e.target.value);
  commit();
});

$('#edit-plan').addEventListener('click', () => {
  if (!can('editionPlan')) return;
  editing = !editing;
  renderFloor();
});
$('#add-table').addEventListener('click', () => {
  const t = can('editionPlan') && addTable(data, 2);
  $('#search-msg').textContent = t ? `Table ${t.num} ajoutée.` : 'Plus de place libre sur le plan.';
  if (!t) return;
  commit();
  openTable(t.id);
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'table-form') return;
  e.preventDefault();
  const f = e.target;
  const msg = f.querySelector('.form-msg');
  try {
    updateTable(data, openTableId, { num: f.elements.num.value, seats: f.elements.seats.value });
    $('#table-panel').close();
    commit();
  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = err.message;
  }
});

// Recherche par numéro de table (pas par position)
const search = $('#table-search');
search.addEventListener('input', () => {
  const q = search.value.trim();
  const t = q ? findByNumber(data, q) : null;
  hitId = t?.id ?? null;
  $('#search-msg').textContent = !q ? '' : t ? `Table ${t.num} trouvée` : `Aucune table ${q}`;
  renderFloor();
  if (!t) return;
  $(`[data-table="${t.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  // attend si un numéro plus long peut encore correspondre (« 1 » avant « 12 ») ; Entrée ouvre quand même
  if (!data.tables.some((o) => o.id !== t.id && String(o.num).startsWith(q))) openTable(t.id);
});
search.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && hitId) openTable(hitId);
});

$('#table-panel').addEventListener('close', () => (openTableId = null));

// Réservation manuelle
const resaDialog = $('#resa-dialog');
const resaForm = $('#resa-form');
const resaMsg = $('#resa-msg');
const refreshSlots = bindReservationForm(resaForm, {
  getData: () => data,
  onSubmit(input) {
    try {
      const r = createReservation(data, { ...input, source: 'manuelle' });
      view.date = r.date;
      resaForm.reset();
      resaDialog.close();
      commit();
    } catch (err) {
      resaMsg.className = 'form-msg error';
      resaMsg.textContent = err.message;
    }
  },
});
$('#add-resa').addEventListener('click', () => {
  resaForm.elements.date.value = view.date >= today ? view.date : today;
  resaForm.elements.covers.value = '2';
  resaMsg.textContent = '';
  refreshSlots();
  resaDialog.showModal();
});

onExternalChange(() => {
  data = load();
  plan = getPlan();
  render();
});

render();
