// Tests of the update a Deploy button's repository runs (workflow.yml, update.sh and
// carry-wrangler.mjs), against real git repositories in a temporary directory: an upstream made from
// this working tree, and a repository holding one app's directory at its root, as a Deploy button
// leaves it. The workflow's own `run:` script is what is run, with `gh` replaced by a stub and
// github.com/<upstream> rewritten to the temporary upstream.
//
//   node --test scripts/update/update.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { carry, parseJsonc } from './carry-wrangler.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const releaseConfig = readFileSync(join(root, 'apps/cloudflare/wrangler.jsonc'), 'utf8');
const subject = (tag) => `chore: update to udonarium_axe_backend ${tag}`;

const gitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: 'test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' }).trim();

/** The `run:` script of the workflow's one step that has one. */
function workflowScript() {
  const lines = readFileSync(join(here, 'workflow.yml'), 'utf8').split('\n');
  const start = lines.findIndex((line) => /^\s+run: \|$/.test(line));
  const indent = lines[start + 1].match(/^ */)[0].length;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== '' && line.match(/^ */)[0].length < indent) break;
    body.push(line.slice(indent));
  }
  return body.join('\n');
}

describe('carry-wrangler', () => {
  const edited = (edit) => JSON.stringify(edit(parseJsonc(releaseConfig)));

  it('reads JSON with comments and trailing commas, and leaves strings alone', () => {
    assert.deepEqual(parseJsonc('{ // a\n "url": "http://x/*y*/", /* b */ "odd": "a,]x", "list": [1, 2,], }'), {
      url: 'http://x/*y*/',
      odd: 'a,]x',
      list: [1, 2],
    });
  });

  it('refuses a comment or a string that is never closed', () => {
    assert.throws(() => parseJsonc('{ "name": "x" /* never closed }'), /never closed/);
    assert.throws(() => parseJsonc('{ "name": "x }'), /never closed/);
  });

  it("keeps the release's file as it is when the current one holds the same values", () => {
    assert.deepEqual(carry(releaseConfig, releaseConfig, releaseConfig), { text: releaseConfig, uncarried: [] });
  });

  it('carries the name, the vars, the bucket and what the installer added', () => {
    const current = edited((config) => ({
      ...config,
      name: 'my-rooms',
      account_id: 'abc',
      r2_buckets: [{ binding: 'ASSETS', bucket_name: 'my-rooms-assets' }],
      vars: {
        ACCESS_CONTROL_ALLOW_ORIGIN: 'https://axe.example.com,https://b.example.com',
        ROOM_RETENTION_HOURS: '48',
        EXTRA: 'x',
      },
    }));
    const { text, uncarried } = carry(current, releaseConfig, releaseConfig);
    const result = parseJsonc(text);
    const release = parseJsonc(releaseConfig);

    assert.deepEqual(uncarried, []);
    assert.equal(result.name, 'my-rooms');
    assert.equal(result.account_id, 'abc');
    assert.deepEqual(result.r2_buckets, [{ binding: 'ASSETS', bucket_name: 'my-rooms-assets' }]);
    assert.deepEqual(result.vars, {
      EXTRA: 'x',
      ACCESS_CONTROL_ALLOW_ORIGIN: 'https://axe.example.com,https://b.example.com',
      ROOM_RETENTION_HOURS: '48',
    });
    // What the installer does not own comes from the release, comments and all.
    assert.deepEqual(result.migrations, release.migrations);
    assert.deepEqual(result.durable_objects, release.durable_objects);
    assert.match(text, /\/\/ To add classes, add a tag\./);
  });

  it('puts the vars the installer added in the same place every time', () => {
    const current = edited((config) => ({ ...config, vars: { ...config.vars, MINE_A: 'a', MINE_B: 'b' } }));
    const once = carry(current, releaseConfig, releaseConfig).text;

    assert.equal(carry(once, releaseConfig, releaseConfig).text, once);
    assert.deepEqual(Object.keys(parseJsonc(once).vars).slice(0, 2), ['MINE_A', 'MINE_B']);
  });

  it('carries the vars the button wrote, which the base already holds', () => {
    const current = edited((config) => ({
      ...config,
      name: 'my-rooms',
      vars: { ...config.vars, ACCESS_CONTROL_ALLOW_ORIGIN: 'https://axe.example.com' },
    }));
    const result = parseJsonc(carry(current, releaseConfig, current).text);

    assert.equal(result.name, 'my-rooms');
    assert.equal(result.vars.ACCESS_CONTROL_ALLOW_ORIGIN, 'https://axe.example.com');
  });

  it('carries a rate limit the installer changed, and takes a default the release changed', () => {
    const withLimit = (limit) => (config) => ({
      ...config,
      ratelimits: config.ratelimits.map((entry) =>
        entry.name === 'ROOM_LIMITER' ? { ...entry, simple: { limit, period: 60 } } : entry
      ),
    });
    const next = releaseConfig.replace(
      '"simple": { "limit": 30, "period": 60 }',
      '"simple": { "limit": 120, "period": 60 }'
    );
    assert.notEqual(next, releaseConfig);
    const room = (text) => parseJsonc(text).ratelimits.find((entry) => entry.name === 'ROOM_LIMITER').simple;

    assert.deepEqual(room(carry(edited(withLimit(90)), next, releaseConfig).text), { limit: 90, period: 60 });
    assert.deepEqual(room(carry(releaseConfig, next, releaseConfig).text), { limit: 120, period: 60 });
  });

  it('drops what the release removed, and does not take a newer key back to an older release', () => {
    const base = edited((config) => ({ ...config, queues: { producers: [] }, vars: { ...config.vars, GONE: '1' } }));
    const result = parseJsonc(carry(base, releaseConfig, base).text);

    assert.equal('queues' in result, false);
    assert.equal('GONE' in result.vars, false);
  });

  it('names what the installer changed that it does not carry', () => {
    const current = edited((config) => ({
      ...config,
      observability: { enabled: false },
      triggers: { crons: ['0 3 * * *'] },
      r2_buckets: [...config.r2_buckets, { binding: 'MINE', bucket_name: 'mine' }],
    }));

    assert.deepEqual(carry(current, releaseConfig, releaseConfig).uncarried.sort(), [
      'observability',
      'r2_buckets',
      'triggers',
    ]);
  });

  it('stops when a value has nowhere to go', () => {
    assert.throws(() => carry(JSON.stringify({ name: 'my-rooms' }), '{\n"name": "x"\n}\n'), /could not carry name/);
  });
});

describe('the update workflow', () => {
  const script = workflowScript();
  let work;
  let upstream;
  let count = 0;

  before(() => {
    work = mkdtempSync(join(tmpdir(), 'axe-update-'));
    // The upstream: the two apps of this working tree as v8.0.0, the update scripts added as v9.0.0,
    // then two more releases that change files.
    upstream = join(work, 'upstream');
    mkdirSync(upstream, { recursive: true });
    for (const app of ['cloudflare', 'vercel']) {
      const tracked = execFileSync('git', ['ls-files', '-z', `apps/${app}`], { cwd: root, encoding: 'utf8' })
        .split('\0')
        .filter(Boolean);
      for (const file of tracked) {
        if (!existsSync(join(root, file))) continue;
        mkdirSync(dirname(join(upstream, file)), { recursive: true });
        cpSync(join(root, file), join(upstream, file));
      }
    }
    const release = (tag) => {
      git(upstream, 'add', '-A');
      git(upstream, 'commit', '-q', '-m', `release ${tag}`);
      git(upstream, 'tag', tag);
    };
    git(upstream, 'init', '-q', '-b', 'main');
    release('v8.0.0');
    cpSync(here, join(upstream, 'scripts/update'), { recursive: true });
    release('v9.0.0');
    for (const app of ['cloudflare', 'vercel']) {
      writeFileSync(join(upstream, `apps/${app}/src/new-in-9-1.ts`), 'export const added = true;\n');
      rmSync(join(upstream, `apps/${app}/tsconfig.json`));
    }
    release('v9.1.0');
    writeFileSync(join(upstream, 'apps/vercel/src/new-in-9-2.ts'), 'export const more = true;\n');
    writeFileSync(join(upstream, 'apps/cloudflare/src/new-in-9-2.ts'), 'export const more = true;\n');
    release('v9.2.0');
  });

  after(() => rmSync(work, { recursive: true, force: true }));

  /** A repository as a Deploy button makes it from a release, with a bare origin to push to. */
  function install(app, { tag = 'v9.0.0', branch = 'main' } = {}) {
    const dir = join(work, `install-${++count}`);
    const repo = join(dir, 'repo');
    mkdirSync(repo, { recursive: true });
    execFileSync('sh', [
      '-c',
      `git -C "${upstream}" archive ${tag} apps/${app} | tar -x --strip-components=2 -C "${repo}"`,
    ]);
    mkdirSync(join(repo, '.github/workflows'), { recursive: true });
    cpSync(join(here, 'workflow.yml'), join(repo, '.github/workflows/update.yml'));
    git(repo, 'init', '-q', '-b', branch);
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'Initial commit');
    git(dir, 'init', '-q', '--bare', '-b', branch, 'origin.git');
    git(repo, 'remote', 'add', 'origin', join(dir, 'origin.git'));
    git(repo, 'push', '-q', 'origin', branch);
    return { dir, repo, origin: join(dir, 'origin.git'), branch };
  }

  /** Commits a change in the installed repository and pushes it. */
  function change(made, file, edit, message = 'My change') {
    writeFileSync(join(made.repo, file), edit(readFileSync(join(made.repo, file), 'utf8')));
    git(made.repo, 'commit', '-q', '-am', message);
    git(made.repo, 'push', '-q', 'origin', made.branch);
  }

  /** Runs the workflow's script as Actions would. `version` is what the person typed (empty: the latest). */
  function update(
    made,
    version = '9.1.0',
    { ref = made.branch, prFails = false, openPr = '', latest = 'v9.2.0' } = {}
  ) {
    const { dir, repo } = made;
    const bin = join(dir, 'bin');
    const temp = join(dir, 'temp');
    mkdirSync(bin, { recursive: true });
    mkdirSync(temp, { recursive: true });
    for (const file of ['gh.log', 'summary.md']) rmSync(join(dir, file), { force: true });
    // `gh release view` answers the latest release; `gh pr list` an open pull request's URL, if the
    // test says there is one; `gh pr create` records its arguments and answers a URL, or fails.
    const stub = [
      '#!/bin/sh',
      `if [ "$1 $2" = "release view" ]; then echo "${latest}"; exit 0; fi`,
      `if [ "$1 $2" = "pr list" ]; then echo "${openPr}"; exit 0; fi`,
      `printf '%s\\n' "$@" >> "${join(dir, 'gh.log')}"`,
      prFails ? 'exit 1' : 'echo https://github.com/someone/my-rooms/pull/7',
      '',
    ];
    writeFileSync(join(bin, 'gh'), stub.join('\n'), { mode: 0o755 });
    git(repo, 'checkout', '-q', ref);
    git(repo, 'reset', '-q', '--hard', `origin/${ref}`);
    const run = spawnSync('bash', ['-e', '-c', script], {
      cwd: repo,
      encoding: 'utf8',
      // No author in the environment: Actions sets none, and the script's own choice is under test.
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_SYSTEM: '/dev/null',
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: `url.${upstream}.insteadOf`,
        GIT_CONFIG_VALUE_0: 'https://github.com/Xelltis/udonarium_axe_backend.git',
        PATH: `${bin}:${process.env.PATH}`,
        UPSTREAM: 'Xelltis/udonarium_axe_backend',
        WANT: version,
        GH_TOKEN: 'x',
        RUNNER_TEMP: temp,
        GITHUB_STEP_SUMMARY: join(dir, 'summary.md'),
        GITHUB_REPOSITORY: 'someone/my-rooms',
        GITHUB_REF_NAME: ref,
        GITHUB_ACTOR: 'someone',
        GITHUB_ACTOR_ID: '1234',
      },
    });
    git(repo, 'fetch', '-q', 'origin');
    const read = (file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '');
    return { status: run.status, output: run.stdout + run.stderr, summary: read('summary.md'), gh: read('gh.log') };
  }

  const files = (repo, ref) => git(repo, 'ls-tree', '-r', '--name-only', ref).split('\n');
  const ownFiles = (made) =>
    files(made.origin, made.branch)
      .filter((file) => !file.startsWith('.github/'))
      .sort();
  const releaseFiles = (app, tag) =>
    git(upstream, 'ls-tree', '-r', '--name-only', `${tag}:apps/${app}`).split('\n').sort();
  const head = (made, format = '%s') => git(made.origin, 'log', '-1', `--format=${format}`, made.branch);

  it('replaces a Cloudflare repository with the release and keeps what the installer set', () => {
    const made = install('cloudflare');
    change(made, 'wrangler.jsonc', (text) =>
      text
        .replace('"name": "udonarium-axe-backend"', '"name": "my-rooms"')
        .replace('"http://localhost:4200"', '"https://axe.example.com"')
    );

    const result = update(made);

    assert.equal(result.status, 0, result.output);
    assert.match(result.summary, /v9\.1\.0 を取り込みました/);
    assert.equal(head(made), subject('v9.1.0'));
    assert.deepEqual(ownFiles(made), releaseFiles('cloudflare', 'v9.1.0'));
    assert.ok(files(made.origin, 'main').includes('.github/workflows/update.yml'));
    const carried = parseJsonc(git(made.origin, 'show', 'main:wrangler.jsonc'));
    assert.equal(carried.name, 'my-rooms');
    assert.equal(carried.vars.ACCESS_CONTROL_ALLOW_ORIGIN, 'https://axe.example.com');
    assert.equal(result.gh, '');
  });

  it('commits as the person who ran the workflow, so that Vercel deploys it', () => {
    const made = install('vercel');

    assert.equal(update(made).status, 0);

    assert.equal(head(made, '%an <%ae>'), 'someone <1234+someone@users.noreply.github.com>');
  });

  it('takes the latest release when no version is given', () => {
    const made = install('vercel');

    const result = update(made, '');

    assert.equal(result.status, 0, result.output);
    assert.equal(head(made), subject('v9.2.0'));
    assert.deepEqual(ownFiles(made), releaseFiles('vercel', 'v9.2.0'));
  });

  it('changes nothing when the repository already holds the release', () => {
    const made = install('vercel');
    assert.equal(update(made).status, 0);
    const before = git(made.origin, 'rev-parse', 'main');

    const again = update(made);

    assert.equal(again.status, 0, again.output);
    assert.match(again.summary, /すでに v9\.1\.0 と同じ中身です/);
    assert.equal(git(made.origin, 'rev-parse', 'main'), before);
  });

  it('goes on from the last update without a pull request, and back to an earlier release', () => {
    const made = install('cloudflare');
    assert.equal(update(made).status, 0);

    const forward = update(made, '9.2.0');
    assert.equal(forward.status, 0, forward.output);
    assert.equal(head(made), subject('v9.2.0'));
    assert.equal(forward.gh, '');

    const back = update(made, 'v9.1.0');
    assert.equal(back.status, 0, back.output);
    assert.deepEqual(ownFiles(made), releaseFiles('cloudflare', 'v9.1.0'));
  });

  it('leaves code the installer changed alone and opens a pull request', () => {
    const made = install('cloudflare');
    change(made, 'src/index.ts', () => '// mine\n');
    const before = git(made.origin, 'rev-parse', 'main');

    const result = update(made);

    assert.equal(result.status, 1);
    assert.match(result.output, /update\/v9\.1\.0 のブランチにしました/);
    assert.equal(git(made.origin, 'rev-parse', 'main'), before);
    assert.equal(git(made.origin, 'log', '-1', '--format=%s', 'update/v9.1.0'), subject('v9.1.0'));
    assert.match(result.gh, /^pr\ncreate\n--base\nmain\n--head\nupdate\/v9\.1\.0\n/);
  });

  it('tells how to open the pull request by hand when Actions may not', () => {
    const made = install('vercel');
    change(made, 'package.json', (text) => `${text}\n`);

    const result = update(made, '9.1.0', { prFails: true });

    assert.equal(result.status, 1);
    assert.match(
      result.output,
      /https:\/\/github\.com\/someone\/my-rooms\/compare\/main\.\.\.update\/v9\.1\.0\?expand=1/
    );
    assert.match(result.output, /Allow GitHub Actions to create and approve pull requests/);
    assert.equal(git(made.origin, 'log', '-1', '--format=%s', 'update/v9.1.0'), subject('v9.1.0'));
  });

  it('still sees a change that was squashed into the last update', () => {
    const made = install('vercel');
    change(made, 'package.json', (text) => `${text}\n`);
    assert.equal(update(made).status, 1);
    // The installer puts the change back on the update's branch and squash-merges the pull request.
    git(made.repo, 'checkout', '-q', '-B', 'main', 'origin/update/v9.1.0');
    writeFileSync(join(made.repo, 'package.json'), `${readFileSync(join(made.repo, 'package.json'), 'utf8')}\n`);
    git(made.repo, 'commit', '-q', '-a', '--amend', '-m', `${subject('v9.1.0')} (#1)`);
    git(made.repo, 'push', '-q', '--force', 'origin', 'main');
    const before = git(made.origin, 'rev-parse', 'main');

    const result = update(made, '9.2.0');

    assert.equal(result.status, 1, result.output);
    assert.equal(git(made.origin, 'rev-parse', 'main'), before);
    assert.match(result.gh, /--head\nupdate\/v9\.2\.0\n/);
  });

  it('opens a pull request for a part of wrangler.jsonc it does not carry', () => {
    const made = install('cloudflare');
    change(made, 'wrangler.jsonc', (text) =>
      text.replace('"observability": { "enabled": true }', '"observability": { "enabled": false }')
    );
    const before = git(made.origin, 'rev-parse', 'main');

    const result = update(made);

    assert.equal(result.status, 1);
    assert.match(result.output, /wrangler\.jsoncの次のところが.*observability/);
    assert.equal(git(made.origin, 'rev-parse', 'main'), before);
  });

  it('keeps a file the installer added, without a pull request', () => {
    const made = install('vercel');
    writeFileSync(join(made.repo, 'README.md'), 'mine\n');
    git(made.repo, 'add', 'README.md');
    git(made.repo, 'commit', '-q', '-m', 'Add a README');
    git(made.repo, 'push', '-q', 'origin', 'main');

    const result = update(made);

    assert.equal(result.status, 0, result.output);
    assert.equal(head(made), subject('v9.1.0'));
    assert.equal(git(made.origin, 'show', 'main:README.md'), 'mine');
    assert.equal(git(made.origin, 'show', 'main:src/new-in-9-1.ts'), 'export const added = true;');
  });

  it('does not trust a first commit the upstream never had', () => {
    const dir = join(work, `install-${++count}`);
    const repo = join(dir, 'repo');
    mkdirSync(repo, { recursive: true });
    execFileSync('sh', [
      '-c',
      `git -C "${upstream}" archive v9.0.0 apps/vercel | tar -x --strip-components=2 -C "${repo}"`,
    ]);
    writeFileSync(join(repo, 'src/custom.ts'), 'export const mine = true;\n');
    writeFileSync(join(repo, 'package.json'), `${readFileSync(join(repo, 'package.json'), 'utf8')}\n`);
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'Copied by hand, with changes');
    git(dir, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
    git(repo, 'remote', 'add', 'origin', join(dir, 'origin.git'));
    git(repo, 'push', '-q', 'origin', 'main');
    const made = { dir, repo, origin: join(dir, 'origin.git'), branch: 'main' };

    const result = update(made);

    assert.equal(result.status, 1);
    assert.match(result.output, /最初のコミットが、元のリポジトリのどの時点とも一致しない/);
    assert.equal(head(made), 'Copied by hand, with changes');
    assert.equal(git(made.origin, 'log', '-1', '--format=%s', 'update/v9.1.0'), subject('v9.1.0'));
  });

  it('never overwrites what the installer put on the update branch', () => {
    const made = install('vercel');
    change(made, 'package.json', (text) => `${text}\n`);
    assert.equal(update(made).status, 1);
    git(made.repo, 'checkout', '-q', '-B', 'work', 'origin/update/v9.1.0');
    writeFileSync(join(made.repo, 'KEEP.md'), 'keep\n');
    git(made.repo, 'add', 'KEEP.md');
    git(made.repo, 'commit', '-q', '-m', 'Put my change back');
    git(made.repo, 'push', '-q', 'origin', 'work:update/v9.1.0');
    const tip = git(made.origin, 'rev-parse', 'update/v9.1.0');

    const again = update(made);

    assert.equal(again.status, 1);
    assert.match(again.output, /update\/v9\.1\.0 のブランチがすでにあり、今回の更新と中身が違います/);
    assert.equal(git(made.origin, 'rev-parse', 'update/v9.1.0'), tip);
  });

  it('points at the pull request that is already open instead of making another', () => {
    const made = install('vercel');
    change(made, 'package.json', (text) => `${text}\n`);
    assert.equal(update(made).status, 1);

    const again = update(made, '9.1.0', { openPr: 'https://github.com/someone/my-rooms/pull/3' });

    assert.equal(again.status, 1);
    assert.match(again.output, /Pull Request（https:\/\/github\.com\/someone\/my-rooms\/pull\/3）/);
    assert.doesNotMatch(again.output, /Pull Requestを作れませんでした/);
    assert.equal(again.gh, '');
  });

  it('knows the release it is at whatever the merged pull request was called', () => {
    const made = install('vercel');
    change(made, 'package.json', (text) => `${text}\n`);
    assert.equal(update(made).status, 1);
    // The installer merges the update as it is, squashed under GitHub's default title.
    git(made.repo, 'checkout', '-q', '-B', 'main', 'origin/update/v9.1.0');
    git(made.repo, 'commit', '-q', '--amend', '-m', 'Update/v9.1.0 (#1)');
    git(made.repo, 'push', '-q', '--force', 'origin', 'main');

    const result = update(made, '9.2.0');

    assert.equal(result.status, 0, result.output);
    assert.equal(head(made), subject('v9.2.0'));
    assert.equal(git(made.origin, 'show', 'main:.github/udonarium-axe-backend-version'), 'v9.2.0');
  });

  it('takes a version typed with spaces around it', () => {
    const made = install('vercel');

    const result = update(made, ' 9.1.0 ');

    assert.equal(result.status, 0, result.output);
    assert.equal(head(made), subject('v9.1.0'));
  });

  it('pushes to the default branch whatever it is called', () => {
    const made = install('vercel', { branch: 'master' });

    const result = update(made);

    assert.equal(result.status, 0, result.output);
    assert.equal(head(made), subject('v9.1.0'));
    assert.equal(git(made.origin, 'branch', '--list', 'main'), '');
  });

  it('refuses to run from a branch that is not the default one', () => {
    const made = install('vercel');
    git(made.repo, 'push', '-q', 'origin', 'main:other');

    const result = update(made, '9.1.0', { ref: 'other' });

    assert.equal(result.status, 1);
    assert.match(result.output, /既定のブランチ（main）を選んで/);
    assert.equal(head(made), 'Initial commit');
  });

  it('refuses a repository that is not one a Deploy button made', () => {
    const dir = join(work, 'fork');
    mkdirSync(dir);
    execFileSync('git', ['clone', '-q', upstream, join(dir, 'repo')], { env: gitEnv });

    const result = update({ dir, repo: join(dir, 'repo'), branch: 'main' });

    assert.equal(result.status, 1);
    assert.match(result.output, /Deployボタンで作ったリポジトリではありません/);
  });

  it('says so when the version does not exist, has no update scripts, or is not a version', () => {
    const made = install('vercel');

    assert.match(update(made, '9.9.9').output, /v9\.9\.9 という版は見つかりません/);
    assert.match(update(made, '8.0.0').output, /v8\.0\.0 には更新のしくみが入っていない/);
    assert.match(update(made, 'latest').output, /版の形が違います/);
    assert.equal(head(made), 'Initial commit');
  });
});
