// Adaptateurs d'impression. Interface commune :
//   adapter.name : string
//   adapter.print({ ticket, text, bytes }) -> Promise<{ ok: boolean, simulated: boolean, message: string }>

/** Par défaut : pas d'envoi, le ticket est prévisualisé à l'écran et exportable en .bin ESC/POS. */
export const previewAdapter = {
  name: 'aperçu',
  async print({ bytes }) {
    return { ok: true, simulated: true, message: `Aperçu prêt (${bytes.length} octets ESC/POS). Aucun TPE configuré.` };
  },
};

/**
 * Réseau : le navigateur ne peut pas ouvrir de socket TCP, il poste les octets au serveur Vite
 * (/api/print, cf. server.js) qui les relaie au TPE sur le port 9100, ou simule si TPE_HOST est vide.
 */
export const networkAdapter = (endpoint = '/api/print', fetchFn = globalThis.fetch) => ({
  name: 'réseau',
  async print({ bytes }) {
    try {
      const res = await fetchFn(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes });
      const body = await res.json();
      return res.ok ? body : { ok: false, simulated: false, message: body.message ?? `Erreur ${res.status}` };
    } catch (err) {
      return { ok: false, simulated: false, message: `Impression impossible : ${err.message}` };
    }
  },
});
