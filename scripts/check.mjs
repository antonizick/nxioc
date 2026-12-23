// NXI check.mjs: policy gates (forbidden APIs, fetch placement, CSP, link attrs, storage keys, layout).
// Node built-ins only. One line per check; exit 1 on any failure.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const root = new URL('..', import.meta.url).pathname;
const srcDir = join(root, 'src');
const jsFiles = readdirSync(srcDir).filter((f) => f.endsWith('.js')).sort();
const read = (p) => readFileSync(p, 'utf8');
const html = read(join(root, 'index.html'));
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src https:; base-uri 'none'; form-action 'none'";

let failed = 0;
function report(name, problems) {
  if (problems.length === 0) { console.log(`ok   ${name}`); return; }
  failed++;
  console.log(`FAIL ${name}`);
  for (const p of problems) console.log(`       ${p}`);
}

// Strip comments and string/regex-free noise enough for line-level scanning. Keeps line numbers.
function stripJsComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}
function stripHtmlComments(code) {
  return code.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
}

const sources = jsFiles.map((f) => ({ name: `src/${f}`, code: stripJsComments(read(join(srcDir, f))), file: f }));
sources.push({ name: 'index.html', code: stripHtmlComments(html), file: 'index.html' });

function scan(patterns, targets = sources) {
  const hits = [];
  for (const { name, code } of targets) {
    code.split('\n').forEach((line, i) => {
      for (const [label, re] of patterns) if (re.test(line)) hits.push(`${name}:${i + 1} ${label}`);
    });
  }
  return hits;
}

report('forbidden APIs absent', scan([
  ['innerHTML', /\binnerHTML\b/], ['outerHTML', /\bouterHTML\b/], ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['document.write', /\bdocument\.write\b/], ['eval(', /\beval\s*\(/], ['new Function', /\bnew\s+Function\b/],
  ['import statement', /^\s*import\s[^(]/], ['export statement', /^\s*export\s/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/], ['WebSocket', /\bWebSocket\b/], ['sendBeacon', /\bsendBeacon\b/],
  ['console.log', /\bconsole\.log\b/],
  ['console.warn/error without NXI.debug', /\bconsole\.(warn|error)\b(?!.*NXI\.debug)/],
], sources.filter((s) => s.file !== 'index.html')));

report('fetch( only in src/lookup.js', scan([['fetch(', /\bfetch\s*\(/]], sources.filter((s) => s.file !== 'lookup.js')));

{
  const problems = [];
  const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/g)];
  if (metas.length !== 1) problems.push(`expected exactly one CSP meta tag, found ${metas.length}`);
  else if (metas[0][1] !== CSP) problems.push(`CSP differs from the approved policy: ${metas[0][1]}`);
  const body = stripHtmlComments(html);
  for (const m of body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc="/.test(m[1])) problems.push('inline <script> without src');
    if (m[2].trim()) problems.push('inline <script> content');
  }
  if (/\sstyle\s*=/i.test(body)) problems.push('inline style= attribute');
  if (/<style\b/i.test(body)) problems.push('inline <style> element');
  if (/\son[a-z]+\s*=/i.test(body)) problems.push('inline on*= handler');
  if (/\b(?:src|href)\s*=\s*"https?:/i.test(body)) problems.push('external http(s) src/href');
  report('index.html: CSP, no inline code, no external assets', problems);
}

{
  const problems = [];
  for (const { name, code } of sources) {
    if (name === 'index.html') {
      for (const m of code.matchAll(/<[^>]*target="_blank"[^>]*>/gi)) {
        if (!/rel="[^"]*noopener[^"]*noreferrer[^"]*"|rel="[^"]*noreferrer[^"]*noopener[^"]*"/.test(m[0])) problems.push(`${name}: ${m[0]}`);
      }
    } else {
      // Per function: split on "function" / arrow-ish boundaries is brittle, so check per top-level block of lines.
      const blocks = code.split(/\n(?=\s*(?:async\s+)?function\b|\s*[A-Za-z_$][\w$]*\s*\([^)]*\)\s*\{)/);
      blocks.forEach((b) => {
        if (/\.target\s*=\s*['"]_blank['"]/.test(b) && !/\.rel\s*=\s*['"]noopener noreferrer['"]/.test(b)) problems.push(`${name}: target _blank without rel noopener noreferrer`);
      });
    }
  }
  report('target="_blank" always has rel="noopener noreferrer"', problems);
}

{
  const allowed = new Set(['nxi.theme', 'nxi.sound', 'nxi.live', 'nxi.auto']); // nxi.auto: Phase 08a (ADR-0024)
  const problems = [];
  for (const { name, code } of sources.filter((s) => s.file !== 'index.html')) {
    // Raw text (comments kept off) of every nxi.* string literal that looks like a storage key.
    for (const m of code.matchAll(/['"](nxi\.[\w.-]+)['"]/g)) if (!allowed.has(m[1])) problems.push(`${name}: key ${m[1]}`);
    for (const m of code.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*(['"])([^'"]+)\1/g)) if (!allowed.has(m[2])) problems.push(`${name}: key ${m[2]}`);
    if (/\b(?:session|local)Storage\[|\bindexedDB\b|\bdocument\.cookie\b/.test(code)) problems.push(`${name}: other storage API`);
  }
  report('localStorage keys limited to nxi.theme, nxi.sound, nxi.live, nxi.auto', problems);
}

{
  const problems = [];
  for (const f of jsFiles) {
    try { new vm.Script(read(join(srcDir, f)), { filename: `src/${f}` }); } catch (e) { problems.push(`src/${f}: ${e.message}`); }
  }
  const pkgPath = join(root, 'package.json');
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(read(pkgPath));
    for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) if (pkg[k] && Object.keys(pkg[k]).length) problems.push(`package.json has ${k}`);
  }
  report('src/*.js compile as classic scripts; no package dependencies', problems);
}

{
  const order = ['tlds', 'extract', 'links', 'lookup', 'card', 'audio', 'app', 'fx'].map((n) => `src/${n}.js`);
  const found = [...html.matchAll(/<script\s+src="([^"]+)"\s+defer>/g)].map((m) => m[1]);
  const problems = [];
  if (found.join() !== order.join()) problems.push(`script order is ${found.join(', ')}; expected ${order.join(', ')}`);
  for (const f of jsFiles) if (!order.includes(`src/${f}`)) problems.push(`src/${f} is not loaded by index.html`);
  report('index.html loads every src script in the documented order', problems);
}

const lines = jsFiles.reduce((n, f) => n + read(join(srcDir, f)).split('\n').length, 0);
console.log(`info src/*.js total lines: ${lines}`);
process.exit(failed ? 1 : 0);
