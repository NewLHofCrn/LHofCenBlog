import { execFile } from 'node:child_process';
import { promisify, stripVTControlCharacters } from 'node:util';
import { mkdtemp, mkdir, rm, symlink, unlink, readFile, lstat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import YAML from 'yaml';
import { bodyAssets } from './markdown.mjs';
import { trashDirectory } from './trash.mjs';

const run = promisify(execFile);
const remote = 'blog-publish';
const configKey = 'remote.' + remote + '.url';
const lines = (raw) => raw.split('\0').filter(Boolean);
const gitEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
const git = async (cwd, args, env = gitEnv) =>
  (
    await run('git', args, { cwd, env, timeout: 120000, maxBuffer: 8 * 1024 * 1024 })
  ).stdout.trimEnd();
export function repository(input) {
  if (
    typeof input !== 'string' ||
    !/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_-][a-z0-9._-]{0,99}$/i.test(input) ||
    /\.git$/i.test(input) ||
    /^hansmartensdev\//i.test(input)
  )
    throw Error('请填写自己的 GitHub 用户名/仓库名，不能使用模板作者的仓库。');
  return input;
}
export async function destination(root) {
  const value = await git(root, ['config', '--local', '--get', configKey]).catch((e) => {
    if (e.code === 1) return '';
    throw e;
  });
  if (!value) return '';
  const repo = repository(value.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''));
  const resolved = await git(root, ['remote', 'get-url', '--push', '--all', remote]);
  if (resolved !== 'https://github.com/' + repo + '.git')
    throw Error('Git 推送地址与指定仓库不同，请检查 blog-publish 配置。');
  return repo;
}
export async function configure(root, value) {
  await git(root, [
    'config',
    '--local',
    configKey,
    'https://github.com/' + repository(value) + '.git',
  ]);
}
async function guard(root) {
  if ((await git(root, ['branch', '--show-current'])) !== 'main')
    throw Error('请在主工作区 main 分支发布。');
  if (await git(root, ['diff', '--cached', '--name-only']))
    throw Error('暂存区有其他改动，请先处理后再发布。');
  for (const name of [
    'MERGE_HEAD',
    'CHERRY_PICK_HEAD',
    'REVERT_HEAD',
    'rebase-merge',
    'rebase-apply',
  ]) {
    const path = await git(root, ['rev-parse', '--git-path', name]);
    if (await lstat(resolve(root, path)).catch(() => null))
      throw Error('请先完成正在进行的 Git 操作。');
  }
  return git(root, ['rev-parse', 'HEAD']);
}

// Build an independent index. The editor never stages unrelated workspace files.
async function prepare(root, index) {
  const head = await guard(root);
  const env = { ...gitEnv, GIT_INDEX_FILE: index };
  const staged = (...args) => git(root, args, env);
  await staged('read-tree', head);
  const entries = /^src\/content\/(blog|projects)\/zh\/([a-z][a-z0-9-]*)\.md$/;
  const assets = /^src\/assets\/(blog|projects)\/[0-9a-f-]{36}\.webp$/;
  const config = 'src/config/editor.json';
  const tracked = lines(await staged('ls-files', '-z'));
  const updates = lines(await git(root, ['diff', '--no-renames', '--name-only', '-z', head]));
  const unknown = updates.filter((p) => p !== config && !entries.test(p));
  if (unknown.length)
    throw Error(
      '存在后台范围外的代码改动，请先单独提交或处理。\n' + unknown.slice(0, 5).join('\n')
    );
  const files = lines(
    await staged(
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '-z',
      '--',
      'src/content/blog/zh',
      'src/content/projects/zh'
    )
  );
  const add = new Set([config]),
    deleted = [],
    withdraw = [],
    skipped = [];
  for (const file of files) {
    const match = file.match(entries);
    if (!match) continue;
    const path = join(root, file);
    const stat = await lstat(path).catch((e) => {
      if (e.code === 'ENOENT') return null;
      throw e;
    });
    if (
      !stat &&
      tracked.includes(file) &&
      (await lstat(join(trashDirectory(root), file)).catch(() => null))?.isFile()
    ) {
      deleted.push(file);
      continue;
    }
    if (!stat?.isFile()) throw Error('文件已删除或不是普通文件，请人工核对 ' + file);
    const raw = await readFile(path, 'utf8');
    const header = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!header) throw Error('无法读取文章头部 ' + file);
    const data = YAML.parse(header[1]);
    if (data.draft === true) {
      skipped.push(file);
      if (tracked.includes(file) && updates.includes(file)) {
        const old = await git(root, ['show', head + ':' + file]);
        const wasDraft = YAML.parse(old.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]).draft;
        if (!wasDraft) withdraw.push(file);
      }
      continue;
    }
    if (match[2].startsWith('demo-') || data.draft !== false)
      throw Error('示例不可发布，正式内容需明确设置 draft 为 false。' + file);
    add.add(file);
    for (const asset of bodyAssets(raw.slice(header[0].length))) {
      if (!(await lstat(join(root, asset)).catch(() => null))?.isFile())
        throw Error('正文图片缺失 ' + file + ' ' + asset);
      add.add(asset);
    }
    const image = match[1] === 'blog' ? data.image : data.cover;
    if (image) {
      const asset = 'src/' + String(image).replace(/^\.\.\/\.\.\/\.\.\//, '');
      if (!tracked.includes(asset)) {
        if (
          !assets.test(asset) ||
          !asset.startsWith('src/assets/' + match[1] + '/') ||
          !(await lstat(join(root, asset))).isFile()
        )
          throw Error('请检查封面图片 ' + file);
        add.add(asset);
      }
    }
  }
  if (!(await lstat(join(root, config))).isFile()) throw Error('缺少站点设置');
  await staged('add', '--', ...add);
  if (withdraw.length || deleted.length)
    await staged('update-index', '--force-remove', '--', ...withdraw, ...deleted);
  const paths = lines(await staged('diff', '--cached', '--name-only', '--no-renames', '-z', head));
  const tree = await staged('write-tree');
  return { head, tree, paths, skipped, withdraw, deleted, repo: await destination(root) };
}
async function workspace(root, fn) {
  // Keep the Astro build on the same drive as its dependencies on Windows.
  const dir = await mkdtemp(
    join(await git(root, ['rev-parse', '--absolute-git-dir']), 'astro-publish-')
  );
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
export const inspect = (root) =>
  workspace(root, (dir) => prepare(root, join(dir, 'preview.index')));

async function build(root, dir, env) {
  const cwd = join(dir, 'snapshot');
  await mkdir(cwd);
  await git(root, ['checkout-index', '--all', '--prefix=' + cwd.replaceAll('\\', '/') + '/'], env);
  // Reuse the locked installation without copying local config, .env or generated pages.
  const link = join(cwd, 'node_modules');
  await symlink(join(root, 'node_modules'), link, 'junction');
  try {
    for (const args of [
      ['node_modules/astro/bin/astro.mjs', 'build'],
      ['scripts/check-agent.mjs'],
    ]) {
      await run(process.execPath, args, {
        cwd,
        env: { ...process.env, DEPLOY_TARGET: 'node', ASTRO_TELEMETRY_DISABLED: '1' },
        timeout: 240000,
        maxBuffer: 8 * 1024 * 1024,
      });
    }
  } catch (e) {
    throw Error(
      '生产构建或站点检查失败\n' +
        stripVTControlCharacters(
          [e.stdout, e.stderr].filter(Boolean).join('\n') || e.message
        ).slice(0, 1700),
      { cause: e }
    );
  } finally {
    await unlink(link);
  }
}
async function push(root, repo, sha) {
  if ((await destination(root)) !== repository(repo)) throw Error('发布目标已改变，未推送。');
  try {
    await git(root, ['push', '--porcelain', '--no-follow-tags', remote, sha + ':refs/heads/main']);
  } catch (e) {
    throw Error(
      '未确认推送成功。本地提交 ' +
        sha.slice(0, 8) +
        ' 已保留，请核对 GitHub 登录、仓库权限及远端 main 后重试。\n' +
        (e.stderr || '').slice(-500),
      { cause: e }
    );
  }
}
export async function release(root, expected, send = false, steps = { build, push }) {
  return workspace(root, async (dir) => {
    const index = join(dir, 'publish.index');
    const env = { ...gitEnv, GIT_INDEX_FILE: index };
    const plan = await prepare(root, index);
    const matches = (p) => p.head === plan.head && p.tree === plan.tree && p.repo === plan.repo;
    if (!matches(expected)) throw Error('发布内容或目标已变化，请重新打开发布面板。');
    if (send) repository(plan.repo);
    await steps.build(root, dir, env);
    if (!send) return { message: '生产构建和站点检查通过。没有提交或推送。' };
    if (!matches(await prepare(root, join(dir, 'final.index'))))
      throw Error('检查期间文件发生变化，请重新核对。');
    let sha = plan.head;
    if (plan.paths.length) {
      await git(root, ['commit', '-m', 'Publish blog updates from local editor'], env);
      sha = await git(root, ['rev-parse', 'HEAD']);
      if ((await git(root, ['rev-parse', 'HEAD^{tree}'])) !== plan.tree)
        throw Error('提交内容与检查结果不同，未推送。');
      // The temporary index moved HEAD. Align just our paths in the normal index.
      await git(root, ['restore', '--staged', '--source=' + sha, '--', ...plan.paths]);
    }
    await steps.push(root, plan.repo, sha);
    return {
      message:
        '已推送到 ' +
        plan.repo +
        ' 的 main 分支，提交 ' +
        sha.slice(0, 8) +
        '。请在 Vercel 查看部署状态。',
    };
  });
}
