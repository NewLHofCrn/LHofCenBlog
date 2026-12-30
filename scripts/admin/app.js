import { setupRelease } from './release.js';
import { coverFields, mountCovers } from './covers.js';
import { mountWriter, writerFields } from './writer.js';
const $ = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const form = $('#form'),
  fields = $('#fields'),
  stage = $('#stage');
let frame = $('iframe');
let writer;
let renderedCover;
const origin = 'http://127.0.0.1:4587';
let state,
  tab = 'profile',
  current = null,
  dirty = false,
  busy = false,
  width = 1280,
  target = '/',
  timer;
const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const row = (...values) => '<div class="row">' + values.join('') + '</div>';
const checks = (...values) => '<div class="checks">' + values.join('') + '</div>';
const title = (name, hint, extra = '') =>
  '<div class="heading"><h1>' + name + '</h1>' + extra + '</div><p>' + hint + '</p>';
function input(key, label, max, placeholder = '', type = 'text', required = false) {
  return (
    '<label>' +
    label +
    '<input name="' +
    key +
    '" type="' +
    type +
    '" maxlength="' +
    max +
    '" placeholder="' +
    esc(placeholder) +
    '" ' +
    (required ? 'required' : '') +
    '></label>'
  );
}
const area = (key, label, rows, max, placeholder = '') =>
  '<label>' +
  label +
  '<textarea name="' +
  key +
  '" rows="' +
  rows +
  '" maxlength="' +
  max +
  '" placeholder="' +
  esc(placeholder) +
  '"></textarea></label>';
const select = (key, label, options) =>
  '<label>' +
  label +
  '<select name="' +
  key +
  '">' +
  Object.entries(options)
    .map(([v, t]) => '<option value="' + v + '">' + t + '</option>')
    .join('') +
  '</select></label>';
const check = (key, label) =>
  '<label><input type="checkbox" name="' + key + '">' + label + '</label>';
function status(text, error = false) {
  $('#status').textContent = text;
  $('#status').classList.toggle('error', error);
}
setupRelease(request, () => !busy && !dirty && !!state);
async function request(path, data) {
  const response = await fetch(
    path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function scale() {
  const phone = width === 390;
  const factor = Math.min(stage.clientWidth / width, phone ? stage.clientHeight / 844 : 1);
  if (!factor) return;
  const height = phone ? 844 : Math.round(stage.clientHeight / factor);
  $('#screen').classList.toggle('phone', phone);
  $('#paper').classList.toggle('phone', phone);
  $('#screen').style.width = width * factor + 'px';
  $('#screen').style.height = height * factor + 'px';
  frame.width = width;
  frame.height = height;
  frame.style.transform = 'scale(' + factor + ')';
  all('[data-width]').forEach((b) =>
    b.classList.toggle('active', Number(b.dataset.width) === width)
  );
}
new ResizeObserver(scale).observe(stage);
function preview(path, delay = 0) {
  target = path;
  clearTimeout(timer);
  timer = setTimeout(() => {
    // A fresh frame avoids cross-document transitions while an animated preview is loading.
    const next = frame.cloneNode(false);
    next.src = origin + path;
    frame.replaceWith(next);
    frame = next;
  }, delay);
}
$('#refresh').onclick = () => (writer?.live() ? writer.refresh() : preview(target));
all('[data-width]').forEach(
  (b) =>
    (b.onclick = () => {
      width = Number(b.dataset.width);
      scale();
    })
);
function assign(data) {
  for (const el of form.elements) {
    if (!el.name || !Object.hasOwn(data, el.name)) continue;
    if (el.type === 'checkbox') el.checked = !!data[el.name];
    else el.value = data[el.name] ?? '';
  }
}
function profile() {
  fields.innerHTML =
    title('个人资料', '站名和个人介绍会同步显示在首页与关于页。') +
    row(input('name', '站名', 10, '站名待补'), input('author', '作者昵称', 32, '作者昵称待补')) +
    input('role', '技术方向', 36, '例如，前端工程师') +
    area('lead', '个人介绍', 3, 160, '介绍一下自己，以及你想分享的内容') +
    '<h2>网站信息</h2>' +
    area('description', '网站描述', 2, 200) +
    area('links', '公开链接 · 每行一个', 3, 3000, 'https://github.com/…') +
    '<p>只填写愿意公开的个人主页链接。</p>';
  assign({ ...state.settings, links: state.settings.links.join('\n') });
}
function design() {
  const counts = { 0: '隐藏', 1: '1 张卡片', 2: '2 张卡片', 3: '3 张卡片' };
  fields.innerHTML =
    title('首页设计', '调整首页文案、内容数量和全站外观。') +
    '<strong>主题色</strong><input type="hidden" name="color"><div class="chips"><button type="button" data-color="violet"><i></i>紫罗兰</button><button type="button" data-color="blue"><i class="blue"></i>深空蓝</button></div>' +
    select('mode', '默认明暗模式', { dark: '深色', light: '浅色', system: '跟随系统' }) +
    '<small>访客手动选择的模式优先，首屏始终使用深色背景。</small>' +
    checks(
      check('motion', '入场动画'),
      check('readingProgress', '阅读进度'),
      check('backToTop', '回到顶部')
    ) +
    '<h2>首页首屏</h2>' +
    input('badge', '顶部标签', 18, '', 'text', true) +
    row(
      input('primary', '项目按钮', 10, '', 'text', true),
      input('secondary', '文章按钮', 10, '', 'text', true)
    ) +
    '<h2>首页栏目</h2>' +
    row(select('projectCount', '精选项目', counts), select('postCount', '最新文章', counts)) +
    '<p>按项目排序和文章日期选取，隐藏栏目仍可从顶部导航访问。</p>';
  assign(state.settings);
  const paint = (color) =>
    all('[data-color]').forEach((b) => b.classList.toggle('active', b.dataset.color === color));
  paint(state.settings.color);
  all('[data-color]').forEach(
    (b) =>
      (b.onclick = () => {
        form.elements.color.value = b.dataset.color;
        paint(b.dataset.color);
        changed();
      })
  );
}
async function moveItem(item, restore = false) {
  if (busy) return;
  const { type, slug, rev } = item;
  const name = type === 'blog' ? '文章' : '项目';
  const label = '《' + (restore ? item.title : item.data.title) + '》';
  const message = restore
    ? '恢复' + name + label + '？将保留原来的草稿或发布状态。'
    : '将' +
      name +
      label +
      '移到本地回收站？\n' +
      (dirty ? '未保存的编辑将丢失。\n' : '') +
      '封面会保留。已上线的内容将在下次发布后下架。';
  if (!confirm(message)) return;
  busy = true;
  fields.inert = true;
  try {
    state = await request(restore ? '/restore' : '/trash', { type, slug, rev });
    busy = false;
    navigate(type, null, true);
    $('#notice').textContent = label + (restore ? ' 已恢复。' : ' 已移入本地回收站。');
    preview('/' + type + '/', 450);
  } catch (error) {
    alert(error.message);
  } finally {
    busy = false;
    fields.inert = false;
  }
}
function library() {
  const post = tab === 'blog',
    name = post ? '文章' : '项目',
    items = state[tab];
  fields.innerHTML =
    title(
      name + '管理',
      '共 ' + items.length + ' 项，含 ' + items.filter((e) => e.data.draft).length + ' 份草稿。',
      '<button type="button" class="primary" id="new">＋ 新建' + name + '</button>'
    ) +
    input('filter', '搜索' + name, 100, '输入标题、短名或标签') +
    '<div id="notice" role="status"></div><div id="list"></div>' +
    '<details class="trash"><summary>回收站（' +
    state.trash[tab].length +
    '）</summary>' +
    state.trash[tab]
      .map(
        (item) =>
          '<div class="entry-row"><span>' +
          esc(item.title) +
          '<small>' +
          esc(item.slug) +
          '</small></span><button type="button" class="restore outline">恢复</button></div>'
      )
      .join('') +
    '</details>';
  all('.restore').forEach((el, i) => (el.onclick = () => moveItem(state.trash[tab][i], true)));
  $('#new').onclick = () =>
    navigate(tab, {
      type: tab,
      slug: '',
      rev: '',
      body: '',
      data: {
        category: post ? 'engineering' : 'website',
        draft: true,
        featured: !post,
        order: 0,
        tone: 'violet',
        year: new Date().getFullYear(),
        publishedAt: new Date().toLocaleDateString('sv-SE'),
        author: state.settings.author,
        tags: [],
      },
    });
  function filter() {
    const q = form.elements.filter.value.toLowerCase();
    const matches = items.filter((e) =>
      [e.slug, e.data.title, ...(e.data.tags || [])].join(' ').toLowerCase().includes(q)
    );
    $('#list').innerHTML =
      matches
        .map(({ data: d, slug }) => {
          const tone = post
            ? { engineering: 'emerald', writing: 'magenta' }[d.category] || 'violet'
            : d.tone;
          return (
            '<div class="entry-row"><button type="button" class="item"><span class="tile ' +
            esc(tone) +
            '">' +
            esc(d.title.slice(0, 1)) +
            '</span><span class="copy">' +
            esc(d.title) +
            '<small>' +
            (d.featured ? '精选 · ' : '') +
            esc(post ? d.publishedAt : d.year) +
            ' · ' +
            esc(slug) +
            '</small></span><span class="tag ' +
            (d.draft ? '' : 'ready') +
            '">' +
            (d.draft ? '草稿' : '可发布') +
            '</span></button><button type="button" class="remove" aria-label="删除' +
            esc(d.title) +
            '">删除</button></div>'
          );
        })
        .join('') || '<p>暂无匹配内容</p>';
    all('.item').forEach((el, i) => (el.onclick = () => navigate(tab, matches[i])));
    all('#list .remove').forEach((el, i) => (el.onclick = () => moveItem(matches[i])));
  }
  form.elements.filter.oninput = filter;
  filter();
}
function edit() {
  const post = tab === 'blog',
    image = post ? 'image' : 'cover',
    d = current.data;
  fields.innerHTML =
    '<div class="entry-row edit-tools"><button type="button" class="back">← 返回列表</button>' +
    (current.rev
      ? '<button type="button" class="remove">删除' + (post ? '文章' : '项目') + '</button>'
      : '') +
    '</div>' +
    title(
      (current.rev ? '编辑' : '新建') + (post ? '文章' : '项目'),
      '正文实时预览，保存后可切换到网站查看完整页面。'
    ) +
    input('title', '标题', 100, '', 'text', true) +
    writerFields() +
    '<details id="metadata" ' +
    (current.rev ? '' : 'open') +
    '><summary>发布设置 · 摘要、标签与封面</summary>' +
    input('slug', '英文短名', 72, '例如 cache-notes', 'text', true) +
    area('description', '卡片摘要', 3, 200) +
    (post
      ? row(
          input('publishedAt', '发布日期', 10, '', 'date', true),
          input('author', '作者', 64, '', 'text', true)
        ) +
        row(
          select('category', '分类', { engineering: '工程', product: '产品', writing: '写作' }),
          input('cover', '封面文字', 30)
        )
      : row(
          select('category', '类型', { website: '网站', product: '产品', 'open-source': '开源' }),
          select('tone', '封面颜色', { violet: '紫罗兰', emerald: '翡翠绿', magenta: '品红' })
        ) +
        row(
          input('year', '年份', 4, '', 'number', true),
          input('order', '排序 · 小数值在前', 8, '', 'number', true)
        ) +
        input('url', '项目地址', 500, 'https://', 'url') +
        input('repo', '代码仓库', 500, 'https://', 'url')) +
    input('tags', '标签 · 逗号分隔', 500, 'Astro，性能') +
    checks(check('draft', '草稿'), check('featured', post ? '文章列表置顶' : '首页精选')) +
    '<h2>封面图片</h2>' +
    (d[image]
      ? (/^\.\.\/\.\.\/\.\.\/assets\/(blog|projects)\/[0-9a-f-]{36}\.webp$/.test(d[image])
          ? '<img class="saved-cover" alt="已保存的封面" src="/media/' +
            esc(d[image].split('/assets/')[1]) +
            '">'
          : '<p>当前图片 ' + esc(d[image].split('/').pop()) + '</p>') +
        checks(check('removeImage', '移除封面，恢复默认图案'))
      : '') +
    coverFields +
    '<label>上传自定义图片 · JPG、PNG、WebP，最大 5 MB<input id="file" type="file" accept="image/png,image/jpeg,image/webp"></label><img hidden alt="新封面预览" id="uploadPreview">' +
    input(image + 'Alt', '图片说明', 180, '使用图片时必填') +
    '</details>';
  $('.back').onclick = () => navigate(tab);
  if (current.rev) $('.remove').onclick = () => moveItem(current);
  assign({ ...d, tags: (d.tags || []).join('，'), body: current.body, slug: current.slug });
  writer = mountWriter({
    form,
    request,
    base64,
    type: tab,
    status,
    lock(value) {
      busy = value;
      $('#save').disabled = value;
    },
    showSite: () => preview(target),
  });
  form.elements.slug.readOnly = !!current.rev;
  renderedCover = mountCovers(form, image, changed);
  if (current.slug.startsWith('demo-')) form.elements.draft.disabled = true;
  $('#file').onchange = () => {
    const f = $('#file').files[0],
      img = $('#uploadPreview');
    if (img.src) URL.revokeObjectURL(img.src);
    img.hidden = true;
    if (!f) return;
    if (f.size > 5242880) {
      $('#file').value = '';
      status('图片不能超过 5 MB', true);
      return;
    }
    if (form.elements.removeImage) form.elements.removeImage.checked = false;
    img.src = URL.createObjectURL(f);
    img.hidden = false;
  };
}
function navigate(next, item = null, saved = false) {
  if (busy || (dirty && !saved && !confirm('放弃未保存的更改？'))) return;
  writer?.dispose();
  renderedCover = null;
  writer = null;
  dirty = false;
  tab = next;
  current = item;
  all('[data-tab]').forEach((el) => el.classList.toggle('active', el.dataset.tab === tab));
  const settings = ['profile', 'design'].includes(tab);
  $('#actions').hidden = !settings && !item;
  if (settings) (tab === 'profile' ? profile : design)();
  else if (item) edit();
  else library();
  fields.scrollTop = 0;
  status(saved ? '已保存到本机' : '更改仅保存在本机');
  target = settings ? '/' : '/' + tab + '/' + (item?.slug ? item.slug + '/' : '');
  if (!item || saved) preview(target, saved ? 1200 : 0);
  if (item && saved) writer.showSaved();
  scale();
}
function changed() {
  dirty = true;
  status('有未保存的更改');
}
form.oninput = (e) => {
  if (e.target.name !== 'filter') changed();
};
form.addEventListener(
  'invalid',
  (e) => {
    const panel = e.target.closest('details');
    if (panel) panel.open = true;
  },
  true
);
window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
all('[data-tab]').forEach(
  (el) =>
    (el.onclick = () => {
      if (state) navigate(el.dataset.tab);
    })
);
function base64(file) {
  return new Promise((ok, fail) => {
    const reader = new FileReader();
    reader.onload = () => ok(reader.result.split(',')[1]);
    reader.onerror = () => fail(Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
}
form.onsubmit = async (event) => {
  event.preventDefault();
  if (busy || $('#actions').hidden || !state) return;
  const data = Object.fromEntries(new FormData(form));
  for (const el of form.elements) {
    if (el.type === 'checkbox') data[el.name] = el.checked;
    if (el.type === 'number' || ['projectCount', 'postCount'].includes(el.name))
      data[el.name] = Number(el.value);
  }
  if (
    current &&
    !data.draft &&
    current.data.draft &&
    !confirm('将此内容纳入下次正式构建？本次保存不会部署网站。')
  )
    return;
  busy = true;
  fields.inert = true;
  $('#save').disabled = true;
  status('正在保存…');
  try {
    if (!current) {
      if (tab === 'profile')
        data.links = data.links
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
      state = await request('/settings', { rev: state.rev, data: { ...state.settings, ...data } });
    } else {
      data.tags = data.tags
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const file = $('#file').files[0];
      const upload = file ? await base64(file) : renderedCover();
      state = await request('/entry', {
        type: tab,
        slug: data.slug,
        rev: current.rev,
        body: data.body,
        data,
        upload,
        removeImage: data.removeImage,
      });
      current = state[tab].find((e) => e.slug === data.slug);
    }
    busy = false;
    navigate(tab, current, true);
  } catch (error) {
    status(error.message, true);
  } finally {
    busy = false;
    fields.inert = false;
    $('#save').disabled = false;
  }
};
try {
  state = await request('/state');
  navigate('profile');
} catch (error) {
  fields.textContent = '读取失败，请刷新页面。' + error.message;
}
