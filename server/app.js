// The Express app: /api routes plus the built React app. Shared by
// server/index.js (Docker, npm start) and api/index.js (Vercel).

import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, hasLlmKey, hasTtsKey, providerName, sttHealth } from './config.js';
import { apiRouter } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist');

export const app = express();
app.disable('x-powered-by');

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'arzi',
    stt: sttHealth(),
    llm: { keySet: hasLlmKey(), provider: providerName(config.llm.baseUrl), model: config.llm.model },
    tts: { keySet: hasTtsKey(), provider: providerName(config.tts.baseUrl), model: config.tts.model },
  });
});

app.use('/api', apiRouter);
app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  // Single-page app: every non-API route returns the app shell.
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
} else {
  app.get('*', (_req, res) =>
    res
      .status(503)
      .type('text')
      .send('Arzi front end is not built yet. Run "npm run build", or use "docker compose up --build".'),
  );
}
