// Loads TypeScript modules from lib/ and app/ for plain-node checks, resolving './x' and '@/x' imports.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const nodeRequire = createRequire(path.join(root, 'package.json'));
const cache = new Map();

export function load(file, mocks = {}) {
  const full = path.resolve(root, file);
  const key = full + JSON.stringify(Object.keys(mocks));
  if (cache.has(key)) return cache.get(key);
  const exports = {};
  cache.set(key, exports);
  const code = ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const req = name => {
    if (name in mocks) return mocks[name];
    const local = name.startsWith('@/') ? path.join(root, name.slice(2)) : name.startsWith('.') ? path.resolve(path.dirname(full), name) : null;
    if (local) return load(path.relative(root, local + (fs.existsSync(local + '.ts') ? '.ts' : '.tsx')), mocks);
    return nodeRequire(name);
  };
  vm.runInNewContext(code, { exports, module: { exports }, require: req, process, Response, Request, URL, console, crypto, Buffer, setTimeout, clearTimeout, Date, Intl });
  return exports;
}
