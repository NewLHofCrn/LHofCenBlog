import { unified } from 'unified';
import parse from 'remark-parse';
import gfm from 'remark-gfm';
import toHtml from 'remark-rehype';
import stringify from 'rehype-stringify';
import { walk, writing } from '../../integrations/writing.mjs';

const syntax = unified().use(parse).use(gfm).use(writing.remarkPlugins);
const uploads = /^\.\.\/\.\.\/\.\.\/assets\/((?:blog|projects)\/[0-9a-f-]{36}\.webp)$/;
export const mediaPath = /^\/media\/((?:blog|projects)\/[0-9a-f-]{36}\.webp)$/;
export function bodyAssets(body) {
  const tree = syntax.parse(body);
  const result = new Set(),
    refs = new Set();
  walk(tree, (node) => {
    if (node.type === 'imageReference') refs.add(node.identifier);
  });
  walk(tree, (node) => {
    if (node.type !== 'image' && !(node.type === 'definition' && refs.has(node.identifier))) return;
    const path = node.url.match(uploads)?.[1];
    if (path) result.add('src/assets/' + path);
  });
  return [...result];
}
const renderer = syntax()
  .use(toHtml)
  .use(writing.rehypePlugins)
  .use(() => (tree) => {
    walk(tree, (node) => {
      if (node.type !== 'element') return;
      if (node.tagName === 'a') delete node.properties.href;
      if (node.tagName === 'img') {
        const src = node.properties.src || '';
        const local = src.match(uploads);
        if (local) node.properties.src = '/media/' + local[1];
        else if (!src.startsWith('data:image/svg+xml;base64,')) {
          delete node.properties.src;
          node.properties.alt = '[图片需保存后在网站预览中查看] ' + (node.properties.alt || '');
        }
      }
    });
  })
  .use(stringify);
export async function renderBody(body) {
  if (typeof body !== 'string' || body.length > 500000) throw Error('正文最多 50 万字');
  const file = await renderer.process(body);
  return { html: String(file), warnings: file.messages.map((m) => m.reason) };
}
