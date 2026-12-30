import { execFileSync } from 'node:child_process';
import { moveEntry, trashDirectory, version } from '../../scripts/admin/trash.mjs';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { test, expect } from 'vitest';
import { configure, inspect, release, repository } from '../../scripts/admin/publish.mjs';

test('rejects template and malformed repositories', () => {
  for (const name of [
    'HansMartensDev/Astro-Rocket',
    '../foo',
    'https://github.com/x/y',
    '--force',
    'a/b.git',
  ])
    expect(() => repository(name)).toThrow();
});
test('publishes the inspected files, retries and withdraws without exposing drafts', async () => {
  const root = mkdtempSync(join(tmpdir(), 'studio-test-'));
  const work = join(root, 'local'),
    remote = join(root, 'target.git');
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: work,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  const write = (path: string, data: string) => {
    mkdirSync(dirname(join(work, path)), { recursive: true });
    writeFileSync(join(work, path), data);
  };
  const post = 'src/content/blog/zh/public.md',
    draft = 'src/content/blog/zh/private.md',
    cfg = 'src/config/editor.json';
  const inline = 'src/assets/blog/10000000-0000-0000-0000-000000000001.webp';
  const asset = 'src/assets/blog/00000000-0000-0000-0000-000000000000.webp';
  const steps = {
    build: async () => {},
    push: async (_root: string, _repo: string, sha: string) => {
      git('push', remote, sha + ':refs/heads/main');
    },
  };
  try {
    mkdirSync(work);
    git('init', '-b', 'main');
    git('init', '--bare', remote);
    git('config', 'user.name', 'Local test');
    git('config', 'user.email', 'local@example.invalid');
    write(cfg, '{}');
    git('add', cfg);
    git('commit', '-m', 'Initial');
    await configure(work, 'owner/blog');
    write(
      post,
      '---\ndraft: false\nimage: ../../../' +
        asset.slice(4) +
        '\n---\nPublic\n\n![Example](../../../' +
        inline.slice(4) +
        ')'
    );
    write(inline, 'Inline');
    write(asset, 'Image');
    write(draft, '---\ndraft: true\n---\nPrivate');
    write('.env', 'private');
    write('secret.txt', 'private');
    const plan = await inspect(work);
    expect(plan.paths.sort()).toEqual([post, asset, inline].sort());
    await release(work, plan, false, steps);
    expect(git('rev-parse', 'HEAD')).toBe(plan.head);
    await expect(
      release(work, plan, true, {
        ...steps,
        build: async () => {
          throw Error('failed');
        },
      })
    ).rejects.toThrow('failed');
    expect(git('rev-parse', 'HEAD')).toBe(plan.head);
    await expect(
      release(work, plan, true, {
        ...steps,
        push: async () => {
          throw Error('offline');
        },
      })
    ).rejects.toThrow('offline');
    const first = await inspect(work);
    expect(first.paths).toEqual([]);
    await release(work, first, true, steps);
    expect(git('rev-parse', 'HEAD')).toBe(first.head);
    expect(
      git('--git-dir=' + remote, 'ls-tree', '-r', '--name-only', 'main')
        .split('\n')
        .sort()
    ).toEqual([cfg, asset, inline, post].sort());
    const trash = trashDirectory(work);
    const saved = readFileSync(join(work, post), 'utf8');
    const item = { type: 'blog', slug: 'public', rev: version(saved) };
    expect(() => moveEntry(work, trash, { ...item, slug: '../private' })).toThrow();
    expect(() => moveEntry(work, trash, { ...item, rev: 'old' })).toThrow();
    moveEntry(work, trash, item);
    const deletion = await inspect(work);
    expect(deletion.deleted).toEqual([post]);
    await release(work, deletion, true, steps);
    expect(
      git('--git-dir=' + remote, 'ls-tree', '-r', '--name-only', 'main')
        .split('\n')
        .sort()
    ).toEqual([cfg, asset, inline].sort());
    moveEntry(work, trash, item, true);
    expect(readFileSync(join(work, post), 'utf8')).toBe(saved);
    await release(work, await inspect(work), true, steps);
    rmSync(join(work, post));
    await expect(inspect(work)).rejects.toThrow('人工核对');
    write(post, '---\ndraft: true\n---\nPrivate update');
    await expect(release(work, first, true, steps)).rejects.toThrow('变化');
    const next = await inspect(work);
    expect(next.withdraw).toEqual([post]);
    await release(work, next, true, steps);
    expect(readFileSync(join(work, post), 'utf8')).toContain('Private update');
    expect(git('--git-dir=' + remote, 'ls-tree', '-r', '--name-only', 'main')).not.toContain(post);
    git('add', 'secret.txt');
    await expect(inspect(work)).rejects.toThrow('暂存区');
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}, 120000);
