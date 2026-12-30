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
export const mathOptions = {
  output: 'mathml',
  trust: false,
  maxExpand: 500,
  maxSize: 20,
  strict: 'ignore',
};
export const writing = {
  remarkPlugins: [remarkMath, diagrams],
  rehypePlugins: [[rehypeKatex, mathOptions]],
};
