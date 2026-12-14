/**
 * Minimal in-memory Firestore for unit tests: documents by path, transactions
 * (reads before writes), auto IDs, serverTimestamp / delete / arrayUnion.
 */
export const DELETE = Symbol('delete');

export const FieldValue = {
  serverTimestamp: () => 'ts',
  delete: () => DELETE,
  arrayUnion: (...items) => ({ arrayUnion: items }),
};

export function fakeDb(initial = {}) {
  const store = new Map(Object.entries(initial));
  let nextId = 1;
  const ref = (path) => ({
    path,
    id: path.split('/').pop(),
    collection: (name) => collection(`${path}/${name}`),
  });
  const collection = (name) => ({
    doc: (id) => ref(`${name}/${id ?? `auto${nextId++}`}`),
  });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const apply = (path, data, merge) => {
    const next = merge ? { ...(store.get(path) || {}) } : {};
    for (const [k, v] of Object.entries(data)) {
      if (v === DELETE) delete next[k];
      else if (v && v.arrayUnion) {
        const list = [...(next[k] || [])];
        for (const item of v.arrayUnion) if (!list.some((x) => same(x, item))) list.push(item);
        next[k] = list;
      } else next[k] = v;
    }
    store.set(path, next);
  };
  return {
    store,
    collection,
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        get: async (r) => {
          if (writes.length) throw new Error('read after write');
          const data = store.get(r.path);
          return { exists: data !== undefined, data: () => data };
        },
        set: (r, d) => writes.push(() => apply(r.path, d, false)),
        update: (r, d) => writes.push(() => {
          if (!store.has(r.path)) throw new Error(`no doc ${r.path}`);
          apply(r.path, d, true);
        }),
        delete: (r) => writes.push(() => store.delete(r.path)),
      };
      const result = await fn(tx);
      writes.forEach((w) => w());
      return result;
    },
  };
}

export const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };
