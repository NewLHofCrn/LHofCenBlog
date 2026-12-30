import { test, expect } from 'vitest';
import { renderBody, bodyAssets } from '../../scripts/admin/markdown.mjs';
import { writing } from '../../integrations/writing.mjs';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';

const path = 'assets/blog/10000000-0000-0000-0000-000000000001.webp';
const example = [
  '## 测试',
  '行内 $x^2$',
  '$$\n\\frac{1}{2}\n$$',
  '```mermaid 发布流程\nflowchart LR\n A[编写] --> B[发布]\n```',
  '```mermaid\nsequenceDiagram\n A->>B: Hello\n```',
  '```mermaid\nclassDiagram\n Author --> Article\n```',
].join('\n\n');
test('the studio and Astro render the same diagrams and math without external fonts', async () => {
  const preview = await renderBody(example);
  const astro = await createMarkdownProcessor({
    ...writing,
    syntaxHighlight: { type: 'shiki', excludeLangs: ['math'] },
  });
  const post = await astro.render(example);
  for (const html of [preview.html, post.code]) {
    expect(html.match(/<math\b/g)).toHaveLength(2);
    expect(html).toContain('<mfrac>');
    expect(html).toContain('alt="发布流程"');
    const svgs = [...html.matchAll(/data:image\/svg\+xml;base64,([^"]+)/g)];
    expect(svgs).toHaveLength(3);
    for (const [, encoded] of svgs) {
      const svg = Buffer.from(encoded, 'base64').toString();
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('fonts.googleapis.com');
    }
  }
});
test('nested cases preserve individual pt gaps and ordinary line breaks', async () => {
  const body = [
    '$$',
    '\\begin{cases}',
    'A\\begin{cases}a\\\\[12pt]\\textbf{需求分析}\\\\c\\end{cases}\\\\[16pt]',
    'B\\begin{cases}d\\\\[6pt]e\\end{cases}',
    '\\end{cases}',
    '$$',
  ].join('\n');
  const astro = await createMarkdownProcessor({
    ...writing,
    syntaxHighlight: { type: 'shiki', excludeLangs: ['math'] },
  });
  for (const html of [(await renderBody(body)).html, (await astro.render(body)).code]) {
    expect([...html.matchAll(/<mspace height="(\d+)pt"/g)].map((m) => m[1])).toEqual([
      '12',
      '16',
      '6',
    ]);
    expect(html).toContain('mathvariant="bold"');
  }
});

test('preview skips raw HTML, external image URLs and invalid diagram markup', async () => {
  const { html, warnings } = await renderBody(
    '<script>alert(1)</script>\n\n![image](https://example.com/image.jpg)\n\n```mermaid\nunsupported diagram\n```'
  );
  expect(html).not.toContain('<script');
  expect(html).not.toContain('https://example.com');
  expect(warnings.length).toBeGreaterThan(0);
  expect(html).toContain('unsupported diagram');
});
test('collects referenced uploads but excludes code samples and unused definitions', async () => {
  const md = '![图](../../../' + path + ')';
  const ref = '![示例][diagram]\n\n[diagram]: ../../../' + path;
  expect(bodyAssets(md + '\n\n' + ref)).toEqual(['src/' + path]);
  expect(bodyAssets(ref)).toEqual(['src/' + path]);
  expect(bodyAssets('```md\n' + md + '\n```\n\n[unused]: ../../../' + path)).toEqual([]);
  expect((await renderBody(md)).html).toContain('/media/blog/');
});
