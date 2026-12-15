// NXI helpers.mjs: load classic src/ scripts into one fresh node:vm context and return its NXI namespace.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const srcDir = new URL('../src/', import.meta.url);

// `globals` (optional) are copied into the context first, e.g. a fake fetch and fake timers for lookup.js.
export function loadNXI(files, globals = {}) {
  const context = vm.createContext({ ...globals });
  context.globalThis = context;
  for (const file of files) {
    vm.runInContext(readFileSync(new URL(file, srcDir), 'utf8'), context, { filename: `src/${file}` });
  }
  return context.NXI;
}
