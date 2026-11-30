// AI proxy routes. Filled in at Stage 3; for now each answers "key not set"
// when no key is configured.
import express from 'express';
import { hasSttKey, hasLlmKey } from './config.js';

export const apiRouter = express.Router();

const keyNotSet = (res, which) =>
  res.status(503).json({ error: 'key_not_set', which, message: `${which} key not set. Use the demo or type instead.` });

apiRouter.post('/transcribe', (_req, res) => (hasSttKey() ? res.status(501).json({ error: 'not_ready' }) : keyNotSet(res, 'speech-to-text')));
apiRouter.post('/extract', (_req, res) => (hasLlmKey() ? res.status(501).json({ error: 'not_ready' }) : keyNotSet(res, 'LLM')));
apiRouter.post('/draft', (_req, res) => (hasLlmKey() ? res.status(501).json({ error: 'not_ready' }) : keyNotSet(res, 'LLM')));
