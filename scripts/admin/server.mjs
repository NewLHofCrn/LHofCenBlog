import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { version, trashDirectory, entryPath, moveEntry } from './trash.mjs';
import {
  existsSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  renameSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import sharp from 'sharp';
import YAML from 'yaml';
import { summarizeTags } from '../../src/lib/tags.ts';
import { inspect, configure, release } from './publish.mjs';
import { mediaPath, renderBody, bodyAssets } from './markdown.mjs';

const site = resolve(import.meta.dirname, '../..');
const content = site;
const trash = trashDirectory(site);
let writing = false;
const host = '127.0.0.1:4590';
const config = 'src/config/editor.json';
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);
function check(condition, message = '请检查填写的内容') {
  if (!condition) throw Error(message);
}
function choice(value, options) {
  check(options.includes(value), '选项无效');
  return value;
}
function str(value, max, required = false) {
  check(
    typeof value === 'string' && value.trim().length <= max && (!required || value.trim()),
    '请填写必填项，并检查文字长度'
  );
  return value.trim();
}
function url(value) {
  const u = new URL(value);
  check(
    ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password,
    '请输入有效的 HTTP 或 HTTPS 链接'
  );
  return u.href;
}
function settings(d) {
  const data = {};
  for (const [key, max] of Object.entries({
    name: 10,
    author: 32,
    description: 200,
    role: 36,
    lead: 160,
    badge: 18,
    primary: 10,
    secondary: 10,
  })) {
    data[key] = str(d[key], max, ['description', 'badge', 'primary', 'secondary'].includes(key));
  }
  data.links = [...new Set(d.links.map(url))];
  data.color = choice(d.color, ['violet', 'blue']);
  data.mode = choice(d.mode, ['dark', 'light', 'system']);
  for (const key of ['motion', 'readingProgress', 'backToTop'])
    data[key] = choice(d[key], [true, false]);
  for (const key of ['postCount', 'projectCount']) data[key] = choice(d[key], [0, 1, 2, 3]);
  return data;
}
function replace(file, data) {
  if (data === null) {
    if (existsSync(file)) unlinkSync(file);
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(tmp, data, { flag: 'wx' });
  renameSync(tmp, file);
}
function save(root, path, rev, data) {
  const file = join(root, path);
  const old = read(file);
  check(version(old) === rev, '内容已变化或短名已存在，请刷新后再试');
  replace(file, data);
}
function parse(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  check(match, 'Markdown 文件缺少头部信息');
  const doc = YAML.parseDocument(match[1]);
  check(!doc.errors.length, 'Markdown 头部格式有误');
  return { doc, body: raw.slice(match[0].length).replace(/^\r?\n/, '') };
}
function list(type, root = content) {
  const dir = join(root, 'src/content', type, 'zh');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((file) => {
      const raw = read(join(dir, file));
      const { doc, body } = parse(raw);
      return { type, slug: file.slice(0, -3), rev: version(raw), body, data: doc.toJS() };
    })
    .sort((a, b) =>
      type === 'blog'
        ? String(b.data.publishedAt).localeCompare(String(a.data.publishedAt))
        : (a.data.order || 0) - (b.data.order || 0)
    );
}
function state() {
  const raw = read(join(site, config));
  return {
    settings: JSON.parse(raw),
    rev: version(raw),
    blog: list('blog'),
    projects: list('projects'),
    trash: Object.fromEntries(
      ['blog', 'projects'].map((type) => [
        type,
        list(type, trash).map(({ slug, rev, data }) => ({ type, slug, rev, title: data.title })),
      ])
    ),
  };
}
async function entry({ type, slug, rev, data: d, body, upload, removeImage }) {
  const path = entryPath(type, slug);
  check(!existsSync(join(trash, path)), '回收站已有此短名，请先恢复原稿或更换短名。');
  const raw = read(join(content, path));
  check(
    !existsSync(join(content, path + 'x')) && version(raw) === rev,
    '短名已被使用或文件已变化，请刷新后再试'
  );
  const doc = raw === null ? new YAML.Document({}) : parse(raw).doc;
  const post = type === 'blog';
  const fields = {
    title: str(d.title, 100, true),
    description: str(d.description, 200, true),
    locale: 'zh',
    draft: choice(d.draft, [true, false]),
    featured: choice(d.featured, [true, false]),
    tags: [...new Set(d.tags.map((t) => str(t, 40, true).normalize('NFC')))],
  };
  check(!slug.startsWith('demo-') || fields.draft, '示例保留为草稿，请另建真实内容');
  summarizeTags([
    ...list(type)
      .filter((e) => e.slug !== slug)
      .map((e) => e.data.tags || []),
    fields.tags,
  ]);
  if (post) {
    check(
      /^\d{4}-\d\d-\d\d$/.test(d.publishedAt) &&
        new Date(d.publishedAt).toISOString().startsWith(d.publishedAt),
      '日期无效'
    );
    fields.publishedAt = d.publishedAt;
    fields.author = str(d.author, 64, true);
    fields.category = choice(d.category, ['product', 'engineering', 'writing']);
    fields.cover = str(d.cover, 30) || undefined;
  } else {
    fields.category = choice(d.category, ['website', 'product', 'open-source']);
    fields.tone = choice(d.tone, ['violet', 'emerald', 'magenta']);
    check(
      Number.isInteger(d.year) && d.year >= 1900 && d.year <= 2100 && Number.isSafeInteger(d.order),
      '请检查年份和排序'
    );
    fields.year = d.year;
    fields.order = d.order;
    for (const k of ['url', 'repo']) fields[k] = d[k] ? url(d[k]) : undefined;
  }
  check(
    typeof body === 'string' && body.trim() && body.length <= 500000,
    '请输入正文，最多 50 万字'
  );
  for (const path of bodyAssets(body))
    check(existsSync(join(site, path)), '正文图片不存在，请重新上传。');
  const image = post ? 'image' : 'cover',
    alt = image + 'Alt';
  if (removeImage) {
    doc.delete(image);
    doc.delete(alt);
  }
  if (upload || doc.has(image)) fields[alt] = str(d[alt], 180, true);
  if (upload) fields[image] = await savePicture(type, upload);
  for (const [key, v] of Object.entries(fields)) {
    if (v === undefined) doc.delete(key);
    else doc.set(key, v);
  }
  save(
    content,
    path,
    rev,
    '---\n' + doc.toString({ lineWidth: 0 }) + '---\n\n' + body.trimEnd() + '\n'
  );
}
async function savePicture(type, upload) {
  choice(type, ['blog', 'projects']);
  check(typeof upload === 'string' && upload.length > 0, '请选择图片');
  const src = Buffer.from(upload, 'base64');
  check(src.length <= 5 * 1024 * 1024, '图片不能超过 5 MB');
  const pipeline = sharp(src, { limitInputPixels: 30000000 });
  check(
    ['jpeg', 'webp', 'png'].includes((await pipeline.metadata()).format),
    '支持 JPG、PNG 和 WebP'
  );
  const bytes = await pipeline
    .rotate()
    .resize({ width: 2000, withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer();
  const file = 'assets/' + type + '/' + randomUUID() + '.webp';
  replace(join(content, 'src', file), bytes);
  return '../../../' + file;
}
const pages = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/release.js': ['release.js', 'text/javascript'],
  '/writer.js': ['writer.js', 'text/javascript'],
  '/covers.js': ['covers.js', 'text/javascript'],
  '/gradients.js': ['gradients.js', 'text/javascript'],
};
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-src http://127.0.0.1:4587; frame-ancestors 'none'; img-src 'self' blob: data:; base-uri 'none'; form-action 'none'"
  );
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    check(
      req.headers.host === host && (!req.headers.origin || req.headers.origin === 'http://' + host),
      '仅允许本机后台访问'
    );
    const media = req.url.match(mediaPath);
    if (req.method === 'GET' && media) {
      res.setHeader('Content-Type', 'image/webp');
      return res.end(readFileSync(join(site, 'src/assets', media[1])));
    }
    if (req.method === 'GET' && Object.hasOwn(pages, req.url)) {
      const [file, mime] = pages[req.url];
      res.setHeader('Content-Type', mime + '; charset=utf-8');
      return res.end(readFileSync(join(import.meta.dirname, file)));
    }
    if (req.method === 'POST') {
      check(
        req.headers.origin === 'http://' + host &&
          req.headers['content-type'] === 'application/json',
        '请求来源不正确'
      );
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        check(size <= 9 * 1024 * 1024, '文件过大');
        chunks.push(chunk);
      }
      const input = JSON.parse(Buffer.concat(chunks).toString());
      if (req.url === '/preview') return res.end(JSON.stringify(await renderBody(input.body)));
      check(!writing, '正在保存或发布，请稍候。');
      writing = true;
      try {
        if (req.url === '/picture')
          return res.end(JSON.stringify({ path: await savePicture(input.type, input.upload) }));
        if (req.url === '/plan' || req.url === '/destination') {
          if (req.url === '/destination') await configure(site, input.repo);
          return res.end(JSON.stringify(await inspect(site)));
        }
        if (req.url === '/check' || req.url === '/publish') {
          const result = await release(site, input, req.url === '/publish');
          return res.end(JSON.stringify(result));
        }
        if (req.url === '/settings')
          save(site, config, input.rev, JSON.stringify(settings(input.data), null, 2) + '\n');
        else if (req.url === '/entry') await entry(input);
        else if (req.url === '/trash' || req.url === '/restore') {
          if (req.url === '/restore') {
            const item = list(input.type === 'blog' ? 'blog' : 'projects', trash).find(
              (e) => e.slug === input.slug
            );
            if (item)
              summarizeTags([
                ...list(item.type).map((e) => e.data.tags || []),
                item.data.tags || [],
              ]);
          }
          moveEntry(content, trash, input, req.url === '/restore');
        } else throw Error('未知请求');
      } finally {
        writing = false;
      }
    } else check(req.method === 'GET' && req.url === '/state');
    res.end(JSON.stringify(state()));
  } catch (error) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: error.message }));
  }
}).listen(4590, '127.0.0.1', () => console.log('http://' + host));
