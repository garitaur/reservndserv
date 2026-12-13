import assert from 'node:assert/strict';
import net from 'node:net';
import { addItem, createReservation } from '../booking.js';
import { makeSeed } from '../data/seed.js';
import { networkAdapter, previewAdapter } from './adapters.js';
import { WIDTH, encodeCp858, encodeEscPos, ticketText, wrap } from './escpos.js';
import { buildTicket, getAdapter, printTicket } from './index.js';
import { handlePrint } from './server.js';

const now = new Date(2026, 10, 24, 13, 5);
const data = makeSeed(now);
data.reservations = [];
const r = createReservation(data, { date: '2026-11-24', time: '12:00', covers: 3, name: 'Client', phone: '0612345678' }, new Date(2026, 10, 24, 9));
addItem(data, r.id, 'p1'); // 22 €, TVA 10
addItem(data, r.id, 'p1');
addItem(data, r.id, 'p5', ['Saignant', 'Frites maison']); // 27 €
addItem(data, r.id, 'b4'); // bière 5 €, TVA 20
data.orders[r.id][0].sent = true; // envoyé en cuisine ou non : tout est facturé

// Détail : articles, quantités, prix, TVA, total (centimes)
const t = buildTicket(data, r.id, now);
assert.equal(t.total, 7600);
assert.deepEqual(t.items.map((i) => [i.qty, i.unit, i.total]), [[2, 2200, 4400], [1, 2700, 2700], [1, 500, 500]]);
assert.deepEqual(t.vat, [
  { rate: 10, ht: 6455, tva: 645, ttc: 7100 },
  { rate: 20, ht: 417, tva: 83, ttc: 500 },
]);
assert.equal(t.vat.reduce((s, v) => s + v.ht + v.tva, 0), t.total);
assert.throws(() => buildTicket({ ...data, orders: {} }, r.id, now), /Aucun article/);

// Texte : 42 colonnes max, contenu attendu, tout est encodable en PC858
const text = ticketText(t);
for (const line of text.split('\n')) assert.ok(line.length <= WIDTH, `ligne trop longue : « ${line} »`);
assert.match(text, /TOTAL TTC\s+76,00 EUR/);
assert.match(text, /2 x Boeuf bourguignon/); // ligature œ remplacée
assert.match(text, /> Saignant, Frites maison/);
assert.match(text, /10,0 %\s+64,55\s+6,45\s+71,00/);
assert.ok(!encodeCp858(text).includes(0x3f), 'caractère non imprimable');
assert.deepEqual(encodeCp858('é€à'), [0x82, 0xd5, 0x85]);
assert.deepEqual(wrap('abc defghij', 5), ['abc', 'defgh', 'ij']);

// Octets : init + page PC858 au début, avance + coupe à la fin
const bytes = encodeEscPos(t);
assert.deepEqual([...bytes.slice(0, 5)], [0x1b, 0x40, 0x1b, 0x74, 19]);
assert.deepEqual([...bytes.slice(-7)], [0x1b, 0x64, 4, 0x1d, 0x56, 0x42, 0]);

// Adaptateurs : aperçu par défaut, réseau via variable d'environnement
assert.equal(getAdapter({}).name, 'aperçu');
assert.equal(getAdapter({ VITE_PRINT_ADAPTER: 'network' }).name, 'réseau');
const preview = await printTicket(t, previewAdapter);
assert.equal(preview.ok, true);
assert.equal(preview.text, text);

// Réseau en simulation (pas de TPE_HOST) : le serveur répond sans rien envoyer
const fakeFetch = async (_url, { body }) => {
  const { status, body: json } = await handlePrint(Buffer.from(body), {});
  return { ok: status < 400, status, json: async () => json };
};
const sim = await printTicket(t, networkAdapter('/api/print', fakeFetch));
assert.equal(sim.ok, true);
assert.equal(sim.simulated, true);
assert.match(sim.message, /Simulation/);
assert.equal((await handlePrint(Buffer.alloc(0), {})).status, 400);

// Réseau réel : un faux TPE TCP reçoit exactement les octets
const received = [];
const tpe = net.createServer((s) => s.on('data', (c) => received.push(c)));
await new Promise((ok) => tpe.listen(0, '127.0.0.1', ok));
const sent = await handlePrint(Buffer.from(bytes), { TPE_HOST: '127.0.0.1', TPE_PORT: tpe.address().port });
await new Promise((ok) => setTimeout(ok, 50));
tpe.close();
assert.equal(sent.body.simulated, false);
assert.deepEqual(Buffer.concat(received), Buffer.from(bytes));
