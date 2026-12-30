import { renderMermaidSVG } from 'beautiful-mermaid';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export function walk(node, fn) {
  fn(node);
  for (const child of node.children || []) walk(child, fn);
}

function diagrams() {
  return (tree, file) => {
    walk(tree, (node) => {
      if (node.type !== 'code' || node.lang !== 'mermaid') return;
      try {
        if (node.value.length > 16000) throw Error('图表过长，请拆成多幅图。');
        if (
          !/^(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|xychart(?:-beta)?)\b/i.test(
            node.value.replace(/^\s*%%[^\n]*/gm, '').trim()
          )
        )
          throw Error('请检查图表类型或第一行语法。');
        const svg = renderMermaidSVG(node.value, {
          bg: '#f6f7fc',
          fg: '#202338',
          accent: '#6941d8',
          font: 'sans-serif',
        }).replace(/@import\s+url\([^)]+\);/g, '');
        const src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
        // Keep SVG in image context. Never inject diagram markup into the page.
        node.type = 'paragraph';
        node.data = {
          hName: 'figure',
          hProperties: { className: ['writing-diagram'] },
          hChildren: [
            {
              type: 'element',
              tagName: 'img',
              properties: { src, alt: node.meta || 'Mermaid 示意图', loading: 'lazy' },
              children: [],
            },
          ],
        };
        node.children = [];
      } catch (error) {
        file.message('Mermaid 图表无法渲染，已显示源码。' + error.message.slice(0, 100), node);
        node.lang = 'text';
      }
    });
  };
}
// KaTeX emits one uniform MathML rowspacing, losing individual \\[12pt] gaps.
// Match nested cases in source order and leave unfamiliar layouts untouched.
function caseSpacing() {
  return (tree) => {
    walk(tree, (math) => {
      if (math.tagName !== 'math') return;
      const tables = [];
      let source = '';
      walk(math, (node) => {
        if (node.tagName === 'mtable') tables.push(node);
        if (node.tagName === 'annotation') source = node.children[0]?.value || '';
      });
      if (!tables.length || !source.includes('\\\\[')) return;
      const groups = [],
        stack = [];
      const tokens = /\\(begin|end)\{([^}]+)\}|\\\\(?:\[(\d+(?:\.\d+)?)pt\])?/g;
      for (const [, action, name, size] of source.replace(/%[^\n]*/g, '').matchAll(tokens)) {
        if (action && name !== 'cases') return;
        if (action === 'begin') {
          const gaps = [];
          groups.push(gaps);
          stack.push(gaps);
        } else if (action === 'end') stack.pop();
        else stack.at(-1)?.push(Number(size) || 0);
      }
      if (stack.length || groups.length !== tables.length) return;
      const element = (tagName, properties, ...children) => ({
        type: 'element',
        tagName,
        properties,
        children,
      });
      tables.forEach((table, i) => {
        const gaps = groups[i];
        if (gaps.length !== table.children.length - 1) return;
        table.children = table.children.flatMap((row, j) => {
          if (!gaps[j]) return [row];
          const space = element('mspace', { height: Math.min(gaps[j], 200) + 'pt' });
          const cell = element('mtd', { className: ['case-gap'] }, space);
          return [row, element('mtr', { ariaHidden: 'true' }, cell)];
        });
      });
    });
  };
}

export const mathOptions = {
  output: 'mathml',
  trust: false,
  maxExpand: 500,
  maxSize: 20,
  strict: 'ignore',
};
export const writing = {
  remarkPlugins: [remarkMath, diagrams],
  rehypePlugins: [[rehypeKatex, mathOptions], caseSpacing],
};
