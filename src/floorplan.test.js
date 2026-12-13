import assert from 'node:assert/strict';
import { addTable, canPlace, deleteTable, findByNumber, moveTable, sizeFor, updateTable } from './floorplan.js';
import { createReservation } from './booking.js';
import { makeSeed } from './data/seed.js';

const now = new Date(2026, 10, 24, 9, 0);
const data = makeSeed(now);
data.reservations = [];

// Formes : carrées ≤ 4 places, rectangles au-delà ; plan du seed sans chevauchement
assert.deepEqual([2, 4, 6, 8].map((s) => sizeFor(s).w), [1, 1, 2, 3]);
data.tables.forEach((t) => {
  assert.deepEqual({ w: t.w, h: t.h }, sizeFor(t.seats), `taille T${t.num}`);
  assert.ok(canPlace(data, t, t.id), `T${t.num} chevauche`);
});

// Ajout : première place libre, numéro suivant
const t = addTable(data, 4);
assert.equal(t.num, 10);
assert.ok(canPlace(data, t, t.id));

// Déplacement : refusé hors grille / sur une autre table / sur le décor
assert.equal(moveTable(data, t.id, 0, 1), false);
assert.equal(moveTable(data, t.id, 11, 1), false);
assert.equal(moveTable(data, t.id, 1, 1), false); // T1
assert.equal(moveTable(data, t.id, 10, 1), false); // bar
assert.equal(moveTable(data, t.id, 9, 6), true);
assert.deepEqual([t.x, t.y], [9, 6]);

// Numéro modifiable et unique ; capacité qui ne tient pas -> erreur
assert.throws(() => updateTable(data, t.id, { num: 5, seats: 4 }), /existe déjà/);
updateTable(data, t.id, { num: 42, seats: 4 });
assert.equal(findByNumber(data, ' 42 ').id, t.id);
assert.throws(() => updateTable(data, t.id, { num: 42, seats: 8 }), /Pas assez de place/);

// Recherche par numéro, pas par position
assert.equal(findByNumber(data, '5').num, 5);
assert.equal(findByNumber(data, '99'), null);
assert.equal(findByNumber(data, 'abc'), null);

// Suppression : la réservation part sur une autre table adaptée
const r = createReservation(data, { date: '2026-11-24', time: '20:00', covers: 4, name: 'A', phone: '0612345678' }, now);
const before = r.tableId;
deleteTable(data, before);
assert.ok(!data.tables.some((x) => x.id === before));
assert.ok(r.tableId && r.tableId !== before);
assert.ok(data.tables.find((x) => x.id === r.tableId).seats >= 4);

// Capacité réduite sous le nombre de couverts : réattribution aussi
updateTable(data, r.tableId, { num: data.tables.find((x) => x.id === r.tableId).num, seats: 2 });
assert.ok(data.tables.find((x) => x.id === r.tableId).seats >= 4);
