// Côté Node (serveur Vite dev/preview) : relais HTTP -> TPE en TCP brut (port 9100).
import net from 'node:net';

const MAX_BYTES = 64 * 1024;

export function sendToPrinter(bytes, { host, port = 9100, timeout = 5000 }) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port: Number(port) });
    socket.setTimeout(timeout, () => socket.destroy(new Error('délai dépassé')));
    socket.once('error', reject);
    socket.once('connect', () => socket.end(Buffer.from(bytes)));
    socket.once('close', (hadError) => !hadError && resolve());
  });
}

/** Retourne { status, body }. Sans TPE_HOST : mode simulation, rien n'est envoyé. */
export async function handlePrint(bytes, env = {}) {
  if (!bytes.length || bytes.length > MAX_BYTES) return { status: 400, body: { ok: false, simulated: false, message: 'Ticket vide ou trop volumineux.' } };
  const host = env.TPE_HOST;
  const port = env.TPE_PORT || 9100;
  if (!host) {
    return { status: 200, body: { ok: true, simulated: true, message: `Simulation : ${bytes.length} octets ESC/POS prêts, aucun TPE configuré (TPE_HOST vide).` } };
  }
  try {
    await sendToPrinter(bytes, { host, port });
    return { status: 200, body: { ok: true, simulated: false, message: `Ticket envoyé au TPE ${host}:${port}.` } };
  } catch (err) {
    return { status: 502, body: { ok: false, simulated: false, message: `TPE injoignable (${host}:${port}) : ${err.message}` } };
  }
}

/** Plugin Vite : POST /api/print (corps = octets ESC/POS). */
export function printApi(env) {
  const middleware = (req, res, next) => {
    if (req.url !== '/api/print') return next();
    const reply = (status, body) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return reply(405, { ok: false, message: 'POST attendu.' });
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BYTES) {
        reply(413, { ok: false, message: 'Ticket trop volumineux.' });
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', async () => {
      if (size > MAX_BYTES) return;
      const { status, body } = await handlePrint(Buffer.concat(chunks), env);
      reply(status, body);
    });
  };
  return {
    name: 'print-api',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}
