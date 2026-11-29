// Histórico linear de instantâneos. Escritas seguidas com a mesma chave agrupam-se numa só entrada.
export function createHistory({ limit = 100, window = 800, now = () => Date.now() } = {}) {
  let entries = [];
  let index = -1;
  let lastKey = null;
  let lastTime = 0;
  return {
    reset(base) {
      entries = [base];
      index = 0;
      lastKey = null;
    },
    push(snapshot, { key = null } = {}) {
      const time = now();
      entries.length = index + 1;
      if (key !== null && key === lastKey && time - lastTime <= window && index > 0) entries[index] = snapshot;
      else {
        entries.push(snapshot);
        if (entries.length > limit) entries.shift();
        index = entries.length - 1;
      }
      lastKey = key;
      lastTime = time;
    },
    undo() {
      if (index <= 0) return null;
      lastKey = null;
      return entries[--index];
    },
    redo() {
      if (index >= entries.length - 1) return null;
      lastKey = null;
      return entries[++index];
    },
    get canUndo() { return index > 0; },
    get canRedo() { return index < entries.length - 1; },
    get current() { return entries[index]; },
  };
}
