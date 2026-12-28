// Used until Firebase is configured: data stays in this browser only.
const K = (c) => `myplate-${c}`;
const read = (c) => { try { return JSON.parse(localStorage.getItem(K(c)) || '[]'); } catch { return []; } };
const write = (c, a) => localStorage.setItem(K(c), JSON.stringify(a));

export function createLocalBackend() {
  const user = { uid: 'me', displayName: '', email: '' };
  return {
    mode: 'local',
    init(cb) { setTimeout(() => cb({ user, family: null, members: [] }), 0); },
    subscribe(coll, cb) { cb(read(coll)); return () => {}; },
    async put(coll, o) { write(coll, [...read(coll).filter((x) => x.id !== o.id), o]); },
    async putMany(coll, os) { const ids = new Set(os.map((o) => o.id)); write(coll, [...read(coll).filter((x) => !ids.has(x.id)), ...os]); },
    async del(coll, id) { write(coll, read(coll).filter((x) => x.id !== id)); },
  };
}
