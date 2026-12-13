import assert from 'node:assert/strict';
import { availableSlots, createReservation, defaultOptions, menuItem, removeLine, removeItem, lateReservations, freeTable, sendToKitchen, addItem, orderTotal, setStatus, slotsFor, tableState } from './booking.js';
import { makeSeed } from './data/seed.js';

const now = new Date(2026, 10, 24, 9, 0); // mardi 24/11/2026, 9h
const data = makeSeed(now);
data.reservations = [];

// Horaires : lundi fermé, mardi midi + soir
assert.deepEqual(slotsFor('2026-11-23', data.restaurant.hours), []);
assert.deepEqual(slotsFor('2026-11-24', data.restaurant.hours).slice(0, 4), ['12:00', '12:30', '13:00', '13:30']);

// Pas de créneau dans le passé, pas plus de couverts que la plus grande table
assert.deepEqual(availableSlots(data, '2026-11-23', 2, now), []);
assert.deepEqual(availableSlots(data, '2026-11-24', 9, now), []);
assert.ok(availableSlots(data, '2026-11-24', 2, now).includes('12:00'));
assert.deepEqual(availableSlots(data, '2026-11-24', 2, new Date(2026, 10, 24, 21, 0)), ['21:30']);

// Attribution : plus petite table adaptée ; la grande table (8) prise => plus de créneau pour 8 couverts
const r = createReservation(data, { date: '2026-11-24', time: '20:00', covers: 7, name: 'Test', phone: '0612345678' }, now);
assert.equal(r.tableId, 't8');
assert.ok(!availableSlots(data, '2026-11-24', 8, now).includes('21:00')); // chevauche 20:00
assert.ok(availableSlots(data, '2026-11-24', 8, now).includes('12:00'));
assert.throws(() => createReservation(data, { date: '2026-11-24', time: '20:30', covers: 8, name: 'X', phone: '0612345678' }, now), /plus disponible/);
assert.throws(() => createReservation(data, { date: '2026-11-24', time: '12:00', covers: 2, name: 'X', phone: '12' }, now), /téléphone/);

// État des tables selon le statut
assert.equal(tableState(data, 't8', '2026-11-24', '20:30').state, 'reservee');
setStatus(data, r.id, 'arrivée');
assert.equal(tableState(data, 't8', '2026-11-24', '20:30').state, 'service');
setStatus(data, r.id, 'annulée');
assert.equal(tableState(data, 't8', '2026-11-24', '20:30').state, 'libre');
assert.equal(freeTable(data, '2026-11-24', '20:00', 8).id, 't8');

// Commande : total + envoi en cuisine des seules lignes non envoyées
addItem(data, r.id, 'p1');
addItem(data, r.id, 'p1');
addItem(data, r.id, 'd1');
assert.equal(orderTotal(data, r.id), 52);
assert.equal(sendToKitchen(data, r.id, 'T8', now).items.length, 2);
assert.equal(sendToKitchen(data, r.id, 'T8', now), null);
addItem(data, r.id, 'p1');
assert.deepEqual(sendToKitchen(data, r.id, 'T8', now).items, [{ name: data.menu.plats[0].name, qty: 1, options: ['Purée'] }]);

// Options : défaut = premier choix des groupes uniques ; options différentes = lignes distinctes
const r2 = createReservation(data, { date: '2026-11-24', time: '12:00', covers: 2, name: 'Opt', phone: '0612345678' }, now);
assert.deepEqual(defaultOptions(menuItem(data, 'p5')), ['À point', 'Purée']);
addItem(data, r2.id, 'p5');
addItem(data, r2.id, 'p5', ['Saignant', 'Frites maison']);
addItem(data, r2.id, 'p5', ['Saignant', 'Frites maison']);
assert.deepEqual(data.orders[r2.id].map((l) => [l.qty, l.options.join('/')]), [[1, 'À point/Purée'], [2, 'Saignant/Frites maison']]);
removeItem(data, r2.id, 'p5'); // retire du dernier ajout
assert.deepEqual(data.orders[r2.id].map((l) => l.qty), [1, 1]);
removeLine(data, r2.id, 0);
assert.deepEqual(data.orders[r2.id].map((l) => l.options[0]), ['Saignant']);
assert.ok(Object.values(data.menu).flat().every((m) => [10, 20].includes(m.vat)));

// Retards : confirmée + 15 min dépassées ; « arrivée » la traite définitivement
const late = makeSeed(now);
late.reservations = [];
const lr = createReservation(late, { date: '2026-11-24', time: '12:00', covers: 2, name: 'Retard', phone: '0612345678' }, now);
assert.deepEqual(lateReservations(late, new Date(2026, 10, 24, 12, 14)), []);
assert.deepEqual(lateReservations(late, new Date(2026, 10, 24, 12, 15)).map((x) => x.id), [lr.id]);
assert.deepEqual(lateReservations(late, new Date(2026, 10, 25, 12, 30)), []); // pas le lendemain
setStatus(late, lr.id, 'arrivée');
assert.deepEqual(lateReservations(late, new Date(2026, 10, 24, 12, 30)), []);
setStatus(late, lr.id, 'confirmée'); // retour arrière : l'alerte ne revient pas
assert.deepEqual(lateReservations(late, new Date(2026, 10, 24, 12, 30)), []);

// Seed : des réservations sur le jour de démo
assert.ok(makeSeed(now).reservations.some((x) => x.date === '2026-11-24'));

console.log('booking: ok');
