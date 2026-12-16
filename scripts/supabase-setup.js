// Prepares the Supabase backend from CI, so nothing has to be done by hand in the dashboard:
//   1. applies any new SQL files in supabase/migrations (each one only once),
//   2. turns on guest (anonymous) sign-ins, which is how the app creates accounts,
//   3. looks up the project's public key and hands URL + key to the next workflow step.
// Needs SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF (the ref, or the project URL).
const fs = require('fs');
const path = require('path');

const API = 'https://api.supabase.com/v1';
const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const refInput = process.env.SUPABASE_PROJECT_REF?.trim() ?? '';
const ref = refInput.match(/^(?:https?:\/\/)?([a-z0-9]{20})(?:\.supabase\.co)?/i)?.[1]
  ?? refInput.match(/project\/([a-z0-9]{20})/i)?.[1];

if (!token || !ref) {
  console.error('::error::SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF are needed. SUPABASE_PROJECT_REF is the 20-letter id in your Supabase project URL.');
  process.exit(1);
}

async function api(method, route, body) {
  const res = await fetch(`${API}${route}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${route} failed (${res.status}): ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}

const sql = (query) => api('POST', `/projects/${ref}/database/query`, { query });

async function migrate() {
  await sql(`
    create schema if not exists app_private;
    create table if not exists app_private.migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
  `);
  const applied = new Set((await sql('select name from app_private.migrations')).map((r) => r.name));
  const dir = path.join(__dirname, '..', 'supabase', 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const body = fs.readFileSync(path.join(dir, file), 'utf8');
    const name = file.replace(/'/g, "''");
    console.log(`Applying ${file}`);
    await sql(`begin;\n${body}\ninsert into app_private.migrations (name) values ('${name}');\ncommit;`);
  }
  console.log(`Database is up to date (${files.length} migration files).`);
}

async function enableGuestSignIn() {
  await api('PATCH', `/projects/${ref}/config/auth`, { external_anonymous_users_enabled: true });
  console.log('Guest sign-in is on.');
}

async function publicKey() {
  const keys = await api('GET', `/projects/${ref}/api-keys?reveal=true`);
  const key =
    keys.find((k) => k.type === 'publishable')?.api_key ??
    keys.find((k) => k.type === 'legacy' && k.name === 'anon')?.api_key;
  if (!key) throw new Error('Could not find the project’s publishable (anon) key.');
  return key;
}

(async () => {
  await migrate();
  await enableGuestSignIn();
  const key = await publicKey();
  const out = process.env.GITHUB_ENV;
  const lines = `EXPO_PUBLIC_SUPABASE_URL=https://${ref}.supabase.co\nEXPO_PUBLIC_SUPABASE_KEY=${key}\n`;
  if (out) fs.appendFileSync(out, lines);
  console.log('Supabase is ready.');
})().catch((e) => {
  console.error(`::error::${e.message}`);
  process.exit(1);
});
