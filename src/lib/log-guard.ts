/**
 * NO SESSION, TOKEN OR EMAIL REACHES THE SERVER LOGS (2026-12-16).
 *
 * A torn session cookie made auth-js throw `Cannot create property 'user' on
 * string '<the whole session JSON>'`, and auth-js ITSELF printed it with
 * `console.error(err)`. No catch block of ours was involved, so guarding our
 * call sites could not have stopped it. The guard therefore wraps `console`
 * in the process, once, and is installed by the three modules every session
 * passes through on the server: src/lib/supabase/{server,middleware,route}.ts.
 *
 * An argument with nothing to hide is passed on untouched (same reference, so
 * the `kf-usage` lines and ordinary errors read as before). An Error holding a
 * secret becomes a string: its redacted stack (name and message) and fields.
 *
 * Runs on the edge runtime too (the middleware): plain strings, no Node API.
 * Held by scripts/verify-torn-session.mjs.
 */
const SECRET_KEY = /^(access_token|refresh_token|provider_token|provider_refresh_token|id_token|token_hash|authorization|cookie|set-cookie|apikey|password|email)$/i;
// `"refresh_token":` in JSON, also when the JSON is itself inside a JSON string.
const SESSION_FIELD = /\\*"(?:access_token|refresh_token|provider_token|provider_refresh_token|id_token)\\*"\s*:/;

const PATTERNS: [RegExp, string][] = [
  [/base64-[A-Za-z0-9_-]{16,}/g, '[cookie]'],
  [/eyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*){0,2}/g, '[jwt]'],
  [/ya29\.[A-Za-z0-9._-]+/g, '[provider token]'],
  [/\b1\/\/[A-Za-z0-9_-]{20,}/g, '[provider token]'],
  [/\bBearer\s+[^\s"',]+/gi, 'Bearer [redacted]'],
  [/([?&](?:code|token|token_hash|access_token|refresh_token)=)[^&\s"']+/gi, '$1[redacted]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, '[email]'],
];

/** A session holds a refresh token of no recognisable shape, a name and ids: the whole object goes, not its parts. */
function dropSession(line: string): string {
  const at = line.search(SESSION_FIELD);
  if (at < 0) return line;
  const open = line.indexOf('{');
  return line.slice(0, open >= 0 && open < at ? open : at) + '[session redacted]';
}

export function redactText(text: string): string {
  let out = SESSION_FIELD.test(text) ? text.split('\n').map(dropSession).join('\n') : text;
  for (const [pattern, to] of PATTERNS) out = out.replace(pattern, to);
  return out;
}

const MAX_DEPTH = 6;

export function redactForLog(value: unknown, depth = 0, seen: unknown[] = []): unknown {
  if (typeof value === 'string') return redactText(value);
  if (!value || typeof value !== 'object') return value;
  if (seen.includes(value)) return value;
  if (depth > MAX_DEPTH) return '[nested]';
  const path = [...seen, value];

  if (value instanceof Error) {
    const head = `${value.name}: ${value.message}`;
    const raw = value.stack?.includes(value.message) ? value.stack : `${head}\n${value.stack ?? ''}`;
    const text = redactText(raw);
    const fields: Record<string, unknown> = { ...value };
    if (value.cause !== undefined) fields.cause = value.cause;
    const safe = redactForLog(fields, depth + 1, path);
    if (text === raw && safe === fields) return value;
    let rest = '';
    try {
      if (Object.keys(safe as object).length > 0) rest = ' ' + redactText(JSON.stringify(safe));
    } catch {
      // Circular or unserialisable fields: the stack alone is enough.
    }
    return text + rest;
  }

  if (Array.isArray(value)) {
    const next = value.map((v) => redactForLog(v, depth + 1, path));
    return next.some((v, i) => v !== value[i]) ? next : value;
  }

  // A session object goes whole, as in text: its user carries a name and ids.
  if (['access_token', 'refresh_token', 'provider_token'].some((k) => typeof (value as Record<string, unknown>)[k] === 'string')) {
    return '[session redacted]';
  }

  const next: Record<string, unknown> = {};
  let changed = false;
  for (const [key, v] of Object.entries(value)) {
    next[key] = SECRET_KEY.test(key) && v !== null && v !== undefined && v !== '' ? '[redacted]' : redactForLog(v, depth + 1, path);
    if (next[key] !== v) changed = true;
  }
  return changed ? next : value;
}

const INSTALLED = Symbol.for('kf.log-guard');

/** Idempotent across bundles: the mark is on `console`, not in this module. */
export function installLogGuard(): void {
  const target = console as unknown as Record<string | symbol, unknown>;
  if (target[INSTALLED]) return;
  target[INSTALLED] = true;
  for (const level of ['error', 'warn', 'log', 'info', 'debug'] as const) {
    const write = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      let safe: unknown[];
      try {
        safe = args.map((a) => redactForLog(a));
      } catch {
        // A value that cannot be read cannot be shown to be safe.
        safe = ['[log-guard] unreadable log arguments dropped'];
      }
      write(...safe);
    };
  }
}
