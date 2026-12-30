const $ = (q) => document.querySelector(q);
const tools = [
  ['heading', 'H2', '二级标题', '## ', '', '小标题'],
  ['bold', 'B', '加粗 · Ctrl+B', '**', '**', '重点'],
  ['italic', 'I', '斜体 · Ctrl+I', '*', '*', '强调'],
  ['quote', '❝', '引用', '> ', '', '引用内容'],
  ['list', '列表', '无序列表', '- ', '', '列表项'],
  ['link', '链接', '插入链接 · Ctrl+K', '[', '](https://)', '链接文字'],
  ['table', '表格', '插入表格', '', '', '| 名称 | 说明 |\n| --- | --- |\n| 示例 | 内容 |'],
  ['code', '代码', '代码块', '```js\n', '\n```', 'console.log("Hello")'],
  ['photo', '＋ 图片', '上传图片'],
  [
    'mermaid',
    '流程图',
    'Mermaid 流程图',
    '```mermaid 流程示意图\n',
    '\n```',
    'flowchart TD\n  A[编辑文章] --> B{确认发布？}\n  B -->|是| C[部署网站]\n  B -->|否| D[保存草稿]',
  ],
  [
    'sequence',
    '时序图',
    'Mermaid 时序图',
    '```mermaid 请求时序\n',
    '\n```',
    'sequenceDiagram\n  浏览器->>服务端: 请求文章\n  服务端-->>浏览器: 返回正文',
  ],
  [
    'class',
    '类图',
    'Mermaid 类图',
    '```mermaid 类的关系\n',
    '\n```',
    'classDiagram\n  Author "1" --> "*" Article\n  Article : +String title',
  ],
  ['inline', '行内公式', '行内 LaTeX 公式', '$', '$', 'x^2'],
  ['math', '∑ 公式', '独立 LaTeX 公式', '$$\n', '\n$$', '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}'],
];
export function writerFields() {
  return (
    '<div class="writer">' +
    '<div class="writer-label"><label for="markdown">正文 · Markdown</label><small id="count"></small></div>' +
    '<div class="pen-tools" role="group" aria-label="Markdown 工具栏">' +
    tools
      .map(
        ([id, text, t]) =>
          '<button type="button" title="' +
          t +
          '" aria-label="' +
          t +
          '" data-tool="' +
          id +
          '">' +
          text +
          '</button>'
      )
      .join('') +
    '</div><textarea name="body" id="markdown" rows="16" maxlength="500000" required placeholder="## 小标题\n\n写下你的想法，或直接粘贴截图…" spellcheck="false"></textarea>' +
    '<input hidden type="file" id="inline-image" accept="image/png,image/jpeg,image/webp" multiple>' +
    '<small>可粘贴或拖入图片 · 每张 ≤ 5 MB · 方括号内可改图片说明</small></div>'
  );
}
export function mountWriter({ form, request, base64, type, status, lock, showSite }) {
  const body = form.elements.body,
    title = form.elements.title,
    upload = $('#inline-image');
  const paper = $('#paper'),
    screen = $('#screen'),
    note = $('.note'),
    notice = $('#paper-status'),
    article = $('#paper-body');
  const oldNote = note.textContent;
  let timer,
    revision = 0,
    disposed = false,
    uploading = false;
  $('#site-label').hidden = true;
  $('#view-mode').hidden = false;
  $('main').classList.add('writing');
  function view(live) {
    paper.hidden = !live;
    screen.hidden = live;
    $('#body-mode').classList.toggle('active', live);
    $('#site-mode').classList.toggle('active', !live);
    note.textContent = live
      ? '未保存的正文也会显示 · 外部图片和 HTML 请在网站预览中查看'
      : '网站预览只显示已保存的内容，新建稿件请先保存。';
  }
  function refresh() {
    clearTimeout(timer);
    const id = ++revision;
    $('#paper-title').textContent = title.value || '未命名';
    $('#count').textContent = body.value.length.toLocaleString() + ' 字符';
    timer = setTimeout(async () => {
      try {
        const result = await request('/preview', { body: body.value });
        if (id !== revision || disposed) return;
        const top = paper.scrollTop;
        const atEnd =
          paper.scrollHeight > paper.clientHeight &&
          top + paper.clientHeight >= paper.scrollHeight - 30;
        // The preview processor drops raw HTML and removes link destinations.
        article.innerHTML = result.html || '<p class="empty">从左侧输入正文，预览将自动更新。</p>';
        notice.textContent = result.warnings.join(' · ');
        paper.scrollTop = atEnd ? paper.scrollHeight : top;
      } catch (e) {
        if (id === revision && !disposed) notice.textContent = e.message;
      }
    }, 230);
  }
  function input() {
    if (paper.hidden) view(true);
    refresh();
  }
  body.oninput = title.oninput = input;
  $('#body-mode').onclick = () => {
    view(true);
    refresh();
  };
  $('#site-mode').onclick = () => {
    view(false);
    showSite();
  };
  function insert(text, offset = text.length, len = 0) {
    if (
      body.value.length - body.selectionEnd + body.selectionStart + text.length >
      body.maxLength
    ) {
      status('内容太长，无法插入', true);
      return;
    }
    const start = body.selectionStart;
    body.focus();
    if (!document.execCommand('insertText', false, text)) {
      body.setRangeText(text, start, body.selectionEnd, 'end');
      body.dispatchEvent(new Event('input', { bubbles: true }));
    }
    body.setSelectionRange(start + offset, start + offset + len);
  }
  function block(before, inner, after, select = true) {
    const start = body.value.slice(0, body.selectionStart),
      end = body.value.slice(body.selectionEnd);
    const left = start && !start.endsWith('\n\n') ? (start.endsWith('\n') ? '\n' : '\n\n') : '';
    const right = end.startsWith('\n\n') ? '' : end.startsWith('\n') ? '\n' : '\n\n';
    const text = left + before + inner + after + right;
    if (select) insert(text, left.length + before.length, inner.length);
    else insert(text);
  }
  function apply(id) {
    if (uploading) return;
    if (id === 'photo') {
      upload.click();
      return;
    }
    const [, , , before, after, fallback] = tools.find((t) => t[0] === id);
    let inner = body.value.slice(body.selectionStart, body.selectionEnd) || fallback;
    if (['bold', 'italic', 'link', 'inline'].includes(id))
      insert(before + inner + after, before.length, inner.length);
    else {
      if (id === 'list' || id === 'quote') inner = inner.split('\n').join('\n' + before);
      block(before, inner, after);
    }
  }
  for (const button of document.querySelectorAll('[data-tool]')) {
    button.onclick = () => apply(button.dataset.tool);
  }
  body.onkeydown = (e) => {
    const id = { b: 'bold', i: 'italic', k: 'link' }[e.key.toLowerCase()];
    if (id && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      apply(id);
    }
  };
  async function images(files) {
    if (uploading || !files.length) return;
    uploading = true;
    lock(true);
    body.readOnly = true;
    const start = body.selectionStart,
      end = body.selectionEnd,
      links = [];
    try {
      for (const file of files) {
        if (file.size > 5242880 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
          throw Error('请选择不超过 5 MB 的 PNG、JPG 或 WebP 图片。');
        status('正在处理图片 ' + (links.length + 1) + ' / ' + files.length);
        const result = await request('/picture', { type, upload: await base64(file) });
        const alt =
          file.name
            .replace(/\.[^.]+$/, '')
            .replace(/[\n\r[\]\\*_~<>]/g, ' ')
            .trim() || '图片说明';
        links.push('![' + alt + '](' + result.path + ')');
      }
      body.readOnly = false;
      body.setSelectionRange(start, end);
      block('', links.join('\n\n'), '', false);
    } catch (e) {
      status(e.message, true);
    } finally {
      body.readOnly = false;
      uploading = false;
      lock(false);
      upload.value = '';
    }
  }
  upload.onchange = () => images([...upload.files]);
  body.onpaste = (e) => {
    const files = [...e.clipboardData.files];
    if (files.length) {
      e.preventDefault();
      images(files);
    }
  };
  body.ondragover = (e) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      body.classList.add('dropping');
    }
  };
  body.ondragleave = () => body.classList.remove('dropping');
  body.ondrop = (e) => {
    body.classList.remove('dropping');
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      images([...e.dataTransfer.files]);
    }
  };
  view(true);
  refresh();
  return {
    refresh,
    live: () => !paper.hidden,
    showSaved: () => view(false),
    dispose() {
      disposed = true;
      clearTimeout(timer);
      view(false);
      $('main').classList.remove('writing');
      $('#site-label').hidden = false;
      $('#view-mode').hidden = true;
      $('#body-mode').onclick = $('#site-mode').onclick = null;
      article.replaceChildren();
      notice.textContent = '';
      note.textContent = oldNote;
    },
  };
}
