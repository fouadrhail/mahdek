// Load a browser script from js/ into Node (no DOM) and return what it puts on window.
import fs from 'fs';
import vm from 'vm';

export function load(file, name) {
  const code = fs.readFileSync(new URL('../js/' + file, import.meta.url), 'utf8');
  const window = {};
  const ctx = vm.createContext({ window, TextDecoder, Uint8Array, Date, Math, JSON, Map, Set, console });
  vm.runInContext(code, ctx, { filename: file });
  return window[name];
}

// Plain copies of objects made inside the script's context, so deepStrictEqual compares values only
export const plain = x => JSON.parse(JSON.stringify(x));
