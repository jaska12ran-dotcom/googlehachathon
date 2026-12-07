/**
 * Validates that every relative import in src/ resolves to a real file.
 * Run: node scripts/check-imports.mjs
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const EXT = ['.jsx', '.js', '.tsx', '.ts', '.css', '.json', '.mjs'];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function resolveImport(fromFile, spec) {
  const base = resolve(dirname(fromFile), spec);
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const e of EXT) if (existsSync(base + e)) return base + e;
  for (const e of EXT) if (existsSync(join(base, 'index' + e))) return join(base, 'index' + e);
  return null;
}

const files = walk(root);
const problems = [];
let checked = 0;

for (const file of files) {
  if (!/\.(jsx?|tsx?|mjs)$/.test(file)) continue;
  const src = readFileSync(file, 'utf8');
  const re = /(?:import[\s\S]*?from\s*|import\s*\(\s*|require\(\s*)['"](\.[^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src))) {
    const spec = m[1];
    if (spec.startsWith('./') || spec.startsWith('../')) {
      checked++;
      if (!resolveImport(file, spec)) {
        problems.push(`${file.replace(root, 'src')}  ->  ${spec}`);
      }
    }
  }
}

console.log(`Checked ${checked} relative imports across ${files.length} files.`);
if (problems.length) {
  console.log(`\nUNRESOLVED (${problems.length}):`);
  problems.forEach((p) => console.log('  ' + p));
  process.exit(1);
}
console.log('All relative imports resolve. ✓');
