// Cases are kept in this browser only (localStorage), so a user can reopen
// them later. No login, nothing sent to a server. Sensitive data is masked
// before it ever reaches a case.

const KEY = 'arzi.cases.v1';

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeAll(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    /* storage full or blocked: the app still works for this session */
  }
}

export function listCases() {
  return readAll().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function saveCase(c) {
  if (!c?.id) return;
  const list = readAll().filter((x) => x.id !== c.id);
  list.unshift({ ...c, updatedAt: new Date().toISOString() });
  writeAll(list);
}

export function deleteCase(id) {
  writeAll(readAll().filter((x) => x.id !== id));
}

export function newId() {
  return 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function getCase(id) {
  return readAll().find((x) => x.id === id) || null;
}

// The case the user is working on, so a reload (or the browser's Back button)
// returns to it instead of starting over.
const CURRENT = 'arzi.current';
export function setCurrentId(id) {
  try {
    if (id) localStorage.setItem(CURRENT, id);
    else localStorage.removeItem(CURRENT);
  } catch {
    /* ignore */
  }
}
export function getCurrentId() {
  try {
    return localStorage.getItem(CURRENT);
  } catch {
    return null;
  }
}
