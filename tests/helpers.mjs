// NXI helpers.mjs: load classic src/ scripts into one fresh node:vm context and return its NXI namespace.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const srcDir = new URL('../src/', import.meta.url);

export function loadNXI(files) {
  const context = vm.createContext({});
  context.globalThis = context;
  for (const file of files) {
    vm.runInContext(readFileSync(new URL(file, srcDir), 'utf8'), context, { filename: `src/${file}` });
  }
  return context.NXI;
}
