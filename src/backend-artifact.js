// Used when the page is published as a Claude artifact: data is kept in the artifact's own database.
export function createArtifactBackend(db) {
  const user = { uid: 'me', displayName: '', email: '' };
  const queue = {}; // one write at a time per document
  const run = (path, fn) => { const p = (queue[path] || Promise.resolve()).catch(() => {}).then(fn); queue[path] = p; return p; };
  const plain = (o) => JSON.parse(JSON.stringify(o));
  const api = {
    mode: 'artifact',
    init(cb) { setTimeout(() => cb({ user, family: null, members: [] }), 0); },
    subscribe(coll, cb, onErr) {
      let live = false; // an empty cached answer does not mean nothing is stored
      return db.collection(coll).onSnapshot((qs) => { if (!qs.metadata?.fromCache) live = true; if (live) cb(qs.docs.map((d) => plain(d.data()))); }, onErr);
    },
    put: (coll, o) => run(`${coll}/${o.id}`, () => db.doc(`${coll}/${o.id}`).set(plain(o))),
    async putMany(coll, os) { for (const o of os) await api.put(coll, o); },
    del: (coll, id) => run(`${coll}/${id}`, () => db.doc(`${coll}/${id}`).delete()),
  };
  return api;
}
