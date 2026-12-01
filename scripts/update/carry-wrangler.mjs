// Used by scripts/update/update.sh. When a repository made with the Deploy to Cloudflare button is
// brought to another release, its wrangler.jsonc is replaced by that release's, and this carries
// over what the installer and Cloudflare had written into the old one.
//
//   node carry-wrangler.mjs <current> <the release's> [<base>]   … rewrites the release's file
//
// `base` is the file the current one started from: the release the repository was last brought to,
// or else the file of the commit the button made. It tells what the installer changed from what an
// earlier release wrote:
//   - the Worker's name, the values of `vars` the release still has and what the ASSETS bucket was
//     given are always the installer's (the button's form asks for them), and are carried;
//   - a rate limit is carried when it differs from the base, so a release can change a default;
//   - a `vars` entry or a top-level key the release does not have is carried when the base did not
//     have it either (the installer added it), and dropped when it did (the release removed it);
//   - anything else that differs from the base (a binding, a cron, observability…) is not carried.
//     Their top-level keys are printed, one a line, and update.sh opens a pull request instead of
//     replacing the file unseen.
// Everything else (bindings, migrations, compatibility) comes from the release.
//
// The release's file keeps its comments: only the lines with values are rewritten, which relies on
// how apps/cloudflare/wrangler.jsonc is written. The result is checked, and a value that could not
// be carried stops the update instead of deploying a Worker that answers no one.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

/** Parses JSON with comments and trailing commas. */
export function parseJsonc(text) {
  // Comments out first, strings kept as they are (// and /* inside one are not comments).
  let bare = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      const end = stringEnd(text, i);
      bare += text.slice(i, end + 1);
      i = end;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      bare += '\n';
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) throw new SyntaxError('wrangler.jsonc: a /* comment is never closed');
      i = end + 1;
    } else {
      bare += c;
    }
  }
  // Then the commas before a closing bracket, again outside strings.
  let out = '';
  for (let i = 0; i < bare.length; i++) {
    const c = bare[i];
    if (c === '"') {
      const end = stringEnd(bare, i);
      out += bare.slice(i, end + 1);
      i = end;
    } else if (c === ',' && /^\s*[}\]]/.test(bare.slice(i + 1))) {
      continue;
    } else {
      out += c;
    }
  }
  return JSON.parse(out);
}

/** The index of the quote that closes the string opened at `start`. */
function stringEnd(text, start) {
  let i = start + 1;
  while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
  if (i >= text.length) throw new SyntaxError('wrangler.jsonc: a string is never closed');
  return i;
}

const str = (value) => JSON.stringify(value);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const assets = (config) => (config.r2_buckets ?? []).find((bucket) => bucket.binding === 'ASSETS');
const limiter = (config, name) => (config.ratelimits ?? []).find((limit) => limit.name === name);

/** What of `current` this carries into the release, given the base it started from. */
function plan(current, next, base) {
  const vars = Object.entries(current.vars ?? {}).filter(
    ([name]) => name in (next.vars ?? {}) || !(name in (base.vars ?? {}))
  );
  const limits = (current.ratelimits ?? []).filter((limit) => {
    const before = limiter(base, limit.name);
    return (
      limit.simple && limiter(next, limit.name)?.simple && before && !isDeepStrictEqual(limit.simple, before.simple)
    );
  });
  const extra = Object.entries(current).filter(([key]) => !(key in next) && !(key in base));
  return { vars, limits, extra };
}

/** A config without what `plan` carries, to find what else the installer changed. */
function rest(config, base) {
  const out = {};
  for (const [key, value] of Object.entries(config)) {
    if (key === 'name' || key === 'vars' || !(key in base)) continue;
    if (key === 'ratelimits') out[key] = value.map(({ simple: _simple, ...others }) => others);
    else if (key === 'r2_buckets')
      out[key] = value.map((bucket) => (bucket.binding === 'ASSETS' ? { binding: 'ASSETS' } : bucket));
    else out[key] = value;
  }
  return out;
}

/**
 * Carries the installer's values from the current file's text into the release's text. Returns the
 * new text and the top-level keys the installer changed that are not carried. Without a base, the
 * current file is taken to hold no such changes and nothing an earlier release wrote.
 */
export function carry(currentText, nextText, baseText) {
  const current = parseJsonc(currentText);
  const next = parseJsonc(nextText);
  const base = baseText === undefined ? {} : parseJsonc(baseText);
  const { vars, limits, extra } = plan(current, next, base);
  let out = nextText;

  if (current.name) out = out.replace(/^( {2}"name": )"[^"]*"/m, (_, key) => key + str(current.name));

  for (const [name, value] of vars) {
    if (!(name in (next.vars ?? {}))) continue;
    out = out.replace(
      new RegExp(`^( {4}${escapeRegExp(str(name))}: ).*?(,?)$`, 'm'),
      (_, key, comma) => key + str(value) + comma
    );
  }
  // The ones the installer added go in together, in their own order, so that running again changes nothing.
  const added = vars.filter(([name]) => !(name in (next.vars ?? {})));
  if (added.length > 0) {
    const lines = added.map(([name, value]) => `    ${str(name)}: ${str(value)},\n`).join('');
    out = out.replace(/^( {2}"vars": \{\n)/m, (_, open) => open + lines);
  }

  const bucket = assets(current);
  if (bucket) {
    const body = Object.entries({ ...assets(next), ...bucket })
      .map(([key, value]) => `${str(key)}: ${str(value)}`)
      .join(', ');
    out = out.replace(/\{\s*"binding":\s*"ASSETS"[^}]*\}/, () => `{ ${body} }`);
  }

  for (const limit of limits) {
    out = out.replace(
      new RegExp(`("name": ${escapeRegExp(str(limit.name))},[^}]*?"simple": )\\{[^}]*\\}`),
      (_, head) => `${head}{ "limit": ${str(limit.simple.limit)}, "period": ${str(limit.simple.period)} }`
    );
  }

  if (extra.length > 0) {
    const lines = extra.map(([key, value]) => `  ${str(key)}: ${str(value)},\n`).join('');
    out = out.replace(/(,?)(\s*)\}\s*$/, (_, comma, space) => `${comma || ','}${space || '\n'}${lines}}\n`);
  }

  const result = parseJsonc(out);
  const missing = [];
  const same = (label, a, b) => {
    if (!isDeepStrictEqual(a, b)) missing.push(label);
  };
  if (current.name) same('name', result.name, current.name);
  for (const [name, value] of vars) same(`vars.${name}`, result.vars?.[name], value);
  for (const [key, value] of Object.entries(bucket ?? {}))
    same(`r2_buckets.ASSETS.${key}`, assets(result)?.[key], value);
  for (const limit of limits) same(`ratelimits.${limit.name}`, limiter(result, limit.name)?.simple, limit.simple);
  for (const [key, value] of extra) same(key, result[key], value);
  if (missing.length > 0) throw new Error(`wrangler.jsonc: could not carry ${missing.join(', ')}`);

  let uncarried = [];
  if (baseText !== undefined) {
    const mine = rest(current, base);
    const theirs = rest(base, base);
    uncarried = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter(
      (key) => !isDeepStrictEqual(mine[key], theirs[key])
    );
    // A key the installer added that the release now has too: the release's value wins, so say so.
    for (const [key, value] of Object.entries(current)) {
      if (key !== 'name' && key !== 'vars' && !(key in base) && key in next && !isDeepStrictEqual(value, next[key]))
        uncarried.push(key);
    }
  }
  return { text: out, uncarried };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [currentPath, nextPath, basePath] = process.argv.slice(2);
  const read = (path) => readFileSync(path, 'utf8');
  const { text, uncarried } = carry(read(currentPath), read(nextPath), basePath ? read(basePath) : undefined);
  writeFileSync(nextPath, text);
  for (const key of uncarried) console.log(key);
}
