// Load ./.env (KEY=value lines) into process.env without overriding variables that are already set.
// Zero-dependency stand-in for dotenv / `node --env-file` (which Node 18 lacks).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export function parseEnv(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trimStart().startsWith('#')) continue;
    let v = m[2];
    // KEY="value" # comment → value (a quoted value may itself contain " #"); unquoted: drop " # comment"
    const q = v.match(/^(['"])(.*?)\1(?:\s+#.*)?$/);
    if (q) v = q[2];
    else v = v.replace(/(^|\s+)#.*$/, '');
    if (v !== '') out[m[1]] = v;
  }
  return out;
}

const file = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
let text = '';
try { text = readFileSync(file, 'utf8'); } catch { /* no .env — fine */ }
for (const [k, v] of Object.entries(parseEnv(text))) if (process.env[k] === undefined) process.env[k] = v;
