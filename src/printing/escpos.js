// Mise en forme ESC/POS : texte 42 colonnes (imprimante 80 mm, police A) + octets bruts.
export const WIDTH = 42;

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

// Page de code PC858 (= CP850 + €) : caractères français utiles
const CP858 = {
  Ç: 0x80, ü: 0x81, é: 0x82, â: 0x83, ä: 0x84, à: 0x85, ç: 0x87, ê: 0x88, ë: 0x89, è: 0x8a, ï: 0x8b, î: 0x8c,
  É: 0x90, ô: 0x93, ö: 0x94, û: 0x96, ù: 0x97, Â: 0xb6, À: 0xb7, Ê: 0xd2, Ë: 0xd3, È: 0xd4, '€': 0xd5, Î: 0xd7, Ô: 0xe2, '°': 0xf8,
};

/** Remplace ce que l'imprimante ne sait pas afficher (ligatures, apostrophes typographiques, espaces insécables). */
export const normalize = (s) =>
  String(s)
    .replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
    .replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/·/g, '-')
    .replace(/[  ]/g, ' ');

export function encodeCp858(s) {
  return [...normalize(s)].map((c) => {
    const code = c.charCodeAt(0);
    return code < 0x80 ? code : CP858[c] ?? 0x3f; // « ? » si inconnu
  });
}

const money = (c) => (c / 100).toFixed(2).replace('.', ',');
const center = (s) => ' '.repeat(Math.max(0, Math.floor((WIDTH - s.length) / 2))) + s;
const lr = (l, r) => l + ' '.repeat(Math.max(1, WIDTH - l.length - r.length)) + r;
const rule = (c = '-') => c.repeat(WIDTH);

/** Coupe en lignes de `width` caractères max, au mot si possible. */
export function wrap(text, width) {
  const out = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > width) {
      if (line) out.push(line), (line = '');
      out.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += ` ${word}`;
    else out.push(line), (line = word);
  }
  if (line) out.push(line);
  return out;
}

/** Lignes du ticket : { text, bold? } avec text ≤ 42 caractères. */
export function ticketLines(t) {
  const L = [];
  const add = (text, bold = false) => L.push({ text: normalize(text), bold });
  wrap(normalize(t.restaurant.name.toUpperCase()), WIDTH).forEach((s) => add(center(s), true));
  wrap(normalize(t.restaurant.address), WIDTH).forEach((s) => add(center(s)));
  add(center(`Tel. ${t.restaurant.phone}`));
  add(rule('='));
  const [d, h] = t.printedAt.split(' ');
  add(lr(`Table ${t.table ?? '-'} - ${t.covers} couv.`, `${d.split('-').reverse().join('/')} ${h}`));
  add(`Addition n° ${t.number}`);
  add(rule());
  for (const it of t.items) {
    const amount = money(it.total);
    const [first, ...rest] = wrap(normalize(`${it.qty} x ${it.name}`), WIDTH - amount.length - 1);
    add(lr(first, amount));
    rest.forEach((s) => add(`    ${s}`.slice(0, WIDTH)));
    if (it.options.length) wrap(normalize(it.options.join(', ')), WIDTH - 6).forEach((s) => add(`    > ${s}`));
    if (it.qty > 1) add(`    ${it.qty} x ${money(it.unit)}`);
  }
  add(rule());
  add(lr('TOTAL TTC', `${money(t.total)} EUR`), true);
  add(rule());
  const col = (a, b, c, e) => `${a.padEnd(10)}${b.padStart(10)}${c.padStart(11)}${e.padStart(11)}`;
  add(col('TVA', 'HT', 'TVA', 'TTC'));
  t.vat.forEach((v) => add(col(`${v.rate},0 %`, money(v.ht), money(v.tva), money(v.ttc))));
  add(rule());
  add(center('Merci de votre visite !'));
  add(center('Ticket sans valeur de paiement'));
  return L;
}

export const ticketText = (t) => ticketLines(t).map((l) => l.text).join('\n');

/** Octets ESC/POS : init, page de code PC858, gras sur les lignes marquées, avance + coupe. */
export function encodeEscPos(t) {
  const bytes = [ESC, 0x40, ESC, 0x74, 19];
  for (const l of ticketLines(t)) {
    if (l.bold) bytes.push(ESC, 0x45, 1);
    bytes.push(...encodeCp858(l.text));
    if (l.bold) bytes.push(ESC, 0x45, 0);
    bytes.push(LF);
  }
  bytes.push(ESC, 0x64, 4, GS, 0x56, 0x42, 0x00);
  return Uint8Array.from(bytes);
}
