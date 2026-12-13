import { makeSeed, SEED_VERSION } from './data/seed.js';

const DATA_KEY = 'reservnserv:data';
const PLAN_KEY = 'reservnserv:plan';

export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(DATA_KEY));
    if (d?.version === SEED_VERSION) return d;
  } catch {
    // données corrompues : on repart du seed
  }
  const d = makeSeed();
  save(d);
  return d;
}

export const save = (data) => localStorage.setItem(DATA_KEY, JSON.stringify(data));

export function resetDemo() {
  localStorage.removeItem(DATA_KEY);
  return load();
}

export const getPlan = () => (localStorage.getItem(PLAN_KEY) === 'pro' ? 'pro' : 'essentiel');
export const setPlan = (plan) => localStorage.setItem(PLAN_KEY, plan);

/** Appelle `fn` quand les données changent dans un autre onglet (ex. réservation depuis la vitrine). */
export const onExternalChange = (fn) =>
  window.addEventListener('storage', (e) => {
    if (e.key === DATA_KEY || e.key === PLAN_KEY || e.key === null) fn();
  });
