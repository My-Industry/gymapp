// The phone app uses `import * as api`, so a missing function only fails on the phone, not when the app is built.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('every api.something the phone app uses is exported by mobile/src/lib/api.js', () => {
  const src = 'mobile/src';
  const api = readFileSync(`${src}/lib/api.js`, 'utf8');
  const exported = new Set([...api.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]));
  const missing = [];
  for (const file of readdirSync(src, { recursive: true }).filter((f) => /\.jsx?$/.test(f))) {
    const code = readFileSync(`${src}/${file}`, 'utf8');
    if (!/import \* as api from/.test(code)) continue;
    for (const [, name] of code.matchAll(/\bapi\.(\w+)/g)) if (!exported.has(name)) missing.push(`${file}: api.${name}`);
  }
  assert.deepEqual(missing, []);
});
