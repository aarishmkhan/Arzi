// Arzi server: serves the built React app and proxies AI calls so that
// API keys stay on the server. Starts with no keys and no .env file.

import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, hasSttKey, hasSttBackup, hasLlmKey, hasTtsKey, providerName, sttHealth } from './config.js';
import { apiRouter } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist');

const app = express();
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

app.listen(config.port, '0.0.0.0', () => {
  console.log(`Arzi running on http://localhost:${config.port}`);
  console.log(`  speech-to-text key: ${hasSttKey() ? 'set' : 'not set (demo/typing only)'}`);
  if (hasSttBackup()) console.log(`  speech-to-text backup: ${providerName(config.sttBackup.baseUrl)} ${config.sttBackup.model}`);
  console.log(`  LLM key:            ${hasLlmKey() ? 'set' : 'not set (template letters)'}`);
  console.log(`  voice (TTS):        ${hasTtsKey() ? config.tts.model : 'browser voice (free)'}`);
});
