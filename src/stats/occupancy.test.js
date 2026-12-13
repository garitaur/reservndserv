import assert from 'node:assert/strict';
import { occupancy } from './occupancy.js';

const hours = Array.from({ length: 7 }, () => ({ services: [] }));
hours[2] = { services: [['12:00', '14:00'], ['19:00', '22:00']] }; // mardi
hours[3] = { services: [['12:00', '14:30']] }; // mercredi midi seulement
const data = {
  restaurant: { hours },
  tables: [{ seats: 4 }, { seats: 6 }], // capacité 10
  reservations: [
    { date: '2026-11-24', time: '12:00', covers: 4, status: 'confirmée' },
    { date: '2026-11-24', time: '13:30', covers: 2, status: 'arrivée' },
    { date: '2026-11-24', time: '20:00', covers: 6, status: 'confirmée' },
    { date: '2026-11-24', time: '20:00', covers: 3, status: 'annulée' }, // ignorée
    { date: '2026-11-25', time: '12:30', covers: 5, status: 'confirmée' },
    { date: '2026-11-30', time: '12:30', covers: 9, status: 'confirmée' }, // hors période
  ],
};

// Semaine (lun. 23 → dim. 29) : un jour par date, fermé = null
const week = occupancy(data, { from: '2026-11-23', to: '2026-11-29' });
assert.equal(week.capacity, 10);
assert.equal(week.days.length, 7);
assert.equal(week.days[0].rate, null); // lundi fermé
assert.deepEqual(week.days[1], { date: '2026-11-24', covers: 12, capacity: 20, rate: 0.6 }); // 2 services
assert.equal(week.days[2].rate, 0.5); // 5 / 10, un service
assert.deepEqual(week.hours, [12, 13, 14, 19, 20, 21]);

// Heatmap jour × heure : présence à table pendant l'heure (durée 2 h)
const cell = (o, date, hour) => o.cells.find((c) => c.date === date && c.hour === hour);
assert.equal(cell(week, '2026-11-24', 12).covers, 4);
assert.equal(cell(week, '2026-11-24', 13).covers, 6); // 12:00 encore à table + 13:30
assert.equal(cell(week, '2026-11-24', 14).rate, null); // 14 h n'est dans le service que mercredi…
assert.equal(cell(week, '2026-11-25', 14).rate, 0.5); // …où la réservation de 12:30 est encore à table
assert.equal(cell(week, '2026-11-24', 21).covers, 6);
assert.equal(cell(week, '2026-11-23', 12).rate, null); // fermé

// Journée seule
const day = occupancy(data, { from: '2026-11-24' });
assert.equal(day.days.length, 1);
assert.deepEqual(day.hours, [12, 13, 19, 20, 21]);

// Service : la période se réduit au soir
const soir = occupancy(data, { from: '2026-11-24', service: 'soir' });
assert.deepEqual(soir.hours, [19, 20, 21]);
assert.deepEqual(soir.days[0], { date: '2026-11-24', covers: 6, capacity: 10, rate: 0.6 });
assert.equal(occupancy(data, { from: '2026-11-25', service: 'soir' }).days[0].rate, null);

// Sans table : pas de division par zéro
assert.equal(occupancy({ ...data, tables: [] }, { from: '2026-11-24' }).days[0].rate, null);
