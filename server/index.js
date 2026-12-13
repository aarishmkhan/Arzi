// Arzi server: serves the built React app and proxies AI calls so that
// API keys stay on the server. Starts with no keys and no .env file.

import { config, hasSttKey, hasSttBackup, hasLlmKey, hasTtsKey, providerName } from './config.js';
import { app } from './app.js';

app.listen(config.port, '0.0.0.0', () => {
  console.log(`Arzi running on http://localhost:${config.port}`);
  console.log(`  speech-to-text key: ${hasSttKey() ? 'set' : 'not set (demo/typing only)'}`);
  if (hasSttBackup()) console.log(`  speech-to-text backup: ${providerName(config.sttBackup.baseUrl)} ${config.sttBackup.model}`);
  console.log(`  LLM key:            ${hasLlmKey() ? 'set' : 'not set (template letters)'}`);
  console.log(`  voice (TTS):        ${hasTtsKey() ? config.tts.model : 'browser voice (free)'}`);
});
