import { defineConfig, loadEnv } from 'vite';
import { printApi } from './src/printing/server.js';
import { resolve } from 'node:path';

// /restaurateur (sans slash final) -> /restaurateur/ en dev comme en preview
const redirectRestaurateur = {
  name: 'redirect-restaurateur',
  configureServer(server) { server.middlewares.use(redirect); },
  configurePreviewServer(server) { server.middlewares.use(redirect); },
};
function redirect(req, res, next) {
  if (req.url === '/restaurateur' || req.url.startsWith('/restaurateur?')) {
    res.statusCode = 301;
    res.setHeader('Location', req.url.replace('/restaurateur', '/restaurateur/'));
    return res.end();
  }
  next();
}

export default defineConfig(({ mode }) => ({
  // TPE_HOST / TPE_PORT lus depuis .env ou l'environnement (cf. .env.example)
  plugins: [redirectRestaurateur, printApi(loadEnv(mode, process.cwd(), ''))],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        restaurateur: resolve(import.meta.dirname, 'restaurateur/index.html'),
      },
    },
  },
}));
