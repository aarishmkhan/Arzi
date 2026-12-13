// Vercel entry point. Vercel serves the built front end (dist/) from its CDN and
// sends every /api/* request here, to the same Express app Docker runs.
// vercel.json rewrites /api/<path> to /api?__path=<path>; put the original path
// back so the Express routes match whichever URL Vercel hands us.

import { app } from '../server/app.js';

export default function handler(req, res) {
  const url = new URL(req.url, 'http://local');
  const original = url.searchParams.get('__path');
  if (original !== null) {
    url.searchParams.delete('__path');
    const query = url.searchParams.toString();
    req.url = `/api/${original.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
  }
  return app(req, res);
}
