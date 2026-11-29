export const DB_NAME = "template-space-personalizador";
export const DB_VERSION = 1;
const STORE = "projects";

export class StorageUnavailable extends Error { name = "StorageUnavailable"; }
export class StorageQuota extends Error { name = "StorageQuota"; }
export class StorageConflict extends Error { name = "StorageConflict"; }

function normalize(error) {
  if (error instanceof StorageUnavailable || error instanceof StorageQuota || error instanceof StorageConflict) return error;
  if (error?.name === "QuotaExceededError" || error?.code === 22) return new StorageQuota("Sem espaço para guardar o projeto.");
  return error instanceof Error ? error : new Error(String(error?.message ?? error));
}

function upgrade(db, oldVersion) {
  switch (oldVersion) {
    case 0: {
      const store = db.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("template", "template");
    }
    // Versões futuras: acrescentar `case 1:` etc. (cumulativo, sem break).
  }
}

export function openStore() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new StorageUnavailable("O armazenamento do browser não está disponível."));
      return;
    }
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(new StorageUnavailable(error.message));
      return;
    }
    request.onupgradeneeded = event => upgrade(request.result, event.oldVersion);
    request.onblocked = () => reject(new StorageUnavailable("O armazenamento está bloqueado por outro separador."));
    request.onerror = () => reject(new StorageUnavailable(request.error?.message ?? "Falha ao abrir o armazenamento."));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(createStore(db));
    };
  });
}

function createStore(db) {
  // Uma transação por operação; `work(store, done, fail)` corre dentro dela.
  const run = (mode, work) => new Promise((resolve, reject) => {
    let result;
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(normalize(error));
    };
    let tx;
    try {
      tx = db.transaction(STORE, mode);
    } catch (error) {
      fail(error);
      return;
    }
    tx.oncomplete = () => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };
    tx.onabort = () => fail(tx.error);
    tx.onerror = () => fail(tx.error);
    try {
      work(tx.objectStore(STORE), value => { result = value; }, error => {
        fail(error);
        try { tx.abort(); } catch { /* já terminada */ }
      });
    } catch (error) {
      fail(error);
      try { tx.abort(); } catch { /* já terminada */ }
    }
  });
  const onSuccess = (request, handler, fail) => {
    request.onsuccess = () => {
      try {
        handler(request.result);
      } catch (error) {
        fail(error);
      }
    };
  };
  return {
    list: template => run("readonly", (store, done) => {
      const request = store.index("template").getAll(template);
      request.onsuccess = () => done(request.result);
    }),
    get: id => run("readonly", (store, done) => {
      const request = store.get(id);
      request.onsuccess = () => done(request.result);
    }),
    // `expectedRevision` é null para registos novos; um registo mais recente não é substituído.
    put: (value, expectedRevision = null) => run("readwrite", (store, done, fail) => {
      onSuccess(store.get(value.id), existing => {
        if ((existing?.revision ?? null) !== expectedRevision) {
          fail(new StorageConflict("O projeto foi alterado noutro separador."));
          return;
        }
        store.put(value);
        done(value);
      }, fail);
    }),
    delete: id => run("readwrite", store => { store.delete(id); }),
    clearAll: () => run("readwrite", store => { store.clear(); }),
    async estimate() {
      try {
        const { usage, quota } = await navigator.storage.estimate();
        return Number.isFinite(usage) && Number.isFinite(quota) ? { usage, quota } : null;
      } catch {
        return null;
      }
    },
    close: () => db.close(),
  };
}
