import { gradients } from './gradients.js';

const series = { aperture: '光谱', ink: '墨色', surface: '纸纹', studio: '自然', vapor: '雾光' };
export const coverFields = `
<section class="cover-picker">
<div class="cover-actions">
<button type="button" class="primary" id="shuffle">随机封面</button>
<button type="button" id="gallery-toggle" aria-expanded="false" aria-controls="gallery">渐变图库 · 41</button>
</div>
<div id="gallery" hidden>
<select aria-label="筛选渐变系列"><option value="">全部系列</option></select>
<div id="swatches"></div>
</div>
<div id="composition" hidden>
<canvas width="1600" height="900" aria-label="渐变封面预览"></canvas>
<div class="cover-actions"><small id="palette-name"></small><label><input type="checkbox" checked id="lettering">叠加标题</label><button type="button" id="clear-gradient">取消选择</button></div>
<small>保存时生成固定图片，以后修改标题需重新生成。</small>
</div></section>`;

function draw(canvas, g, title, post) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const angle = (g.deg * Math.PI) / 180,
    x = Math.sin(angle),
    y = -Math.cos(angle);
  const radius = (Math.abs(w * x) + Math.abs(h * y)) / 2;
  const fill = ctx.createLinearGradient(
    w / 2 - radius * x,
    h / 2 - radius * y,
    w / 2 + radius * x,
    h / 2 + radius * y
  );
  for (const [pos, color] of g.stops) fill.addColorStop(pos / 100, color);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  if (!title) return;
  ctx.save();
  const shade = ctx.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, 'rgba(9,8,32,.74)');
  shade.addColorStop(0.63, 'rgba(9,8,32,.56)');
  shade.addColorStop(1, 'rgba(9,8,32,.06)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 20; i++) {
    ctx.beginPath();
    ctx.ellipse(1390, 466, 250 + i * 5, 410, i * 0.079, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'white';
  ctx.font = '600 28px monospace';
  ctx.fillText(post ? '//  TECH NOTES' : '//  PROJECT', 130, 164);
  let lines = [],
    size = 108;
  for (; size >= 40; size -= 4) {
    ctx.font = '700 ' + size + 'px "Microsoft YaHei", sans-serif';
    const width = ctx.measureText(title).width;
    if (size > 80 && width > 980 && (width * 80) / size <= 980) continue;
    const limit = Math.min(980, width / Math.ceil(width / 980) + size * 0.65);
    lines = [''];
    for (const word of title.match(/[a-zA-Z0-9._+#-]+|./gu) || []) {
      for (const token of ctx.measureText(word).width > limit ? [...word] : [word]) {
        if (ctx.measureText(lines.at(-1) + token).width > limit && lines.at(-1)) lines.push('');
        if (!lines.at(-1) && !token.trim()) continue;
        lines[lines.length - 1] += token;
      }
    }
    if (lines.length * size * 1.3 < 510 && (size <= 80 || lines.at(-1).trim().length > 1)) break;
  }
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) =>
    ctx.fillText(line, 126, 460 + (i - (lines.length - 1) / 2) * size * 1.3)
  );
  ctx.fillRect(130, 746, 90, 7);
  ctx.restore();
}

export function mountCovers(form, image, changed) {
  const $ = (s) => form.querySelector(s);
  const canvas = $('#composition canvas'),
    panel = $('#composition'),
    file = $('#file'),
    alt = form.elements[image + 'Alt'],
    title = form.elements.title,
    remove = form.elements.removeImage;
  const gallery = $('#gallery'),
    filter = $('#gallery select'),
    toggle = $('#gallery-toggle'),
    grid = $('#swatches'),
    letters = $('#lettering');
  let selected = null,
    oldAlt = '',
    autoAlt = '';
  for (const [key, name] of Object.entries(series)) filter.add(new Option(name, key));
  const choices = () => gradients.filter((g) => !filter.value || g.series === filter.value);
  function paint() {
    if (!selected) return;
    const text = title.value.trim();
    draw(canvas, selected, letters.checked ? text || '未命名' : null, image === 'image');
    if (alt.value === autoAlt) {
      autoAlt = letters.checked && text ? text + ' · 渐变封面' : selected.name + ' 渐变背景';
      alt.value = autoAlt;
    }
  }
  function clear() {
    if (!selected) return;
    selected = null;
    panel.hidden = true;
    alt.value = oldAlt;
    grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
    changed();
  }
  function choose(g) {
    if (!selected) oldAlt = autoAlt = alt.value;
    selected = g;
    file.value = '';
    const preview = $('#uploadPreview');
    if (preview.src.startsWith('blob:')) URL.revokeObjectURL(preview.src);
    preview.hidden = true;
    if (remove) remove.checked = false;
    $('#palette-name').textContent = series[g.series] + ' · ' + g.name;
    panel.hidden = false;
    paint();
    highlight();
    changed();
  }
  function highlight() {
    for (const b of grid.children)
      b.setAttribute('aria-pressed', String(b.title === selected?.name));
  }
  function list() {
    grid.replaceChildren();
    for (const g of choices()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = g.name;
      b.setAttribute('aria-label', g.name);
      b.style.backgroundImage = g.css;
      b.onclick = () => choose(g);
      grid.append(b);
    }
    highlight();
  }
  toggle.onclick = () => {
    gallery.hidden = !gallery.hidden;
    toggle.setAttribute('aria-expanded', String(!gallery.hidden));
    if (!gallery.hidden) list();
  };
  filter.oninput = (e) => e.stopPropagation();
  filter.onchange = list;
  $('#shuffle').onclick = () => {
    const pool = choices().filter((g) => g !== selected);
    choose(pool[Math.floor(Math.random() * pool.length)]);
  };
  $('#clear-gradient').onclick = clear;
  letters.oninput = paint;
  title.addEventListener('input', paint);
  file.addEventListener('change', () => {
    if (file.files.length) clear();
  });
  remove?.addEventListener('change', () => {
    if (remove.checked) {
      clear();
      file.value = '';
      $('#uploadPreview').hidden = true;
    }
  });
  return () => (selected ? canvas.toDataURL('image/png').split(',')[1] : null);
}
