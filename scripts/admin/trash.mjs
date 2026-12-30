import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, mkdirSync, linkSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const version = (text) =>
  text === null ? '' : createHash('sha256').update(text).digest('hex');
export function trashDirectory(root) {
  const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  return join(gitDir, 'studio-trash');
}
export function entryPath(type, slug) {
  if (
    !['blog', 'projects'].includes(type) ||
    typeof slug !== 'string' ||
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 72 ||
    /^(?:index|page|tag|con|aux|nul|prn|com\d|lpt\d)$/.test(slug)
  )
    throw Error('栏目或短名无效。短名需以小写字母开头，可使用数字和单个连字符。');
  return 'src/content/' + type + '/zh/' + slug + '.md';
}
export function moveEntry(root, trash, { type, slug, rev }, restore = false) {
  const path = entryPath(type, slug);
  const source = join(restore ? trash : root, path);
  const dest = join(restore ? root : trash, path);
  if (
    !lstatSync(source, { throwIfNoEntry: false })?.isFile() ||
    version(readFileSync(source)) !== rev
  )
    throw Error('内容已变化，请刷新后再试。');
  if (existsSync(dest) || existsSync(dest + 'x')) throw Error('目标中已有同名内容，未覆盖。');
  mkdirSync(dirname(dest), { recursive: true });
  // Create the destination exclusively before removing the source name.
  linkSync(source, dest);
  try {
    unlinkSync(source);
  } catch (error) {
    unlinkSync(dest);
    throw error;
  }
}
