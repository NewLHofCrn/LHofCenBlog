export function setupRelease(request, canPublish) {
  const get = (id) => document.getElementById(id);
  const dialog = get('publish-panel'),
    repo = get('repository'),
    result = get('release-result');
  let plan,
    working = false;
  function controls() {
    get('configure').disabled = working || !repo.value.trim() || repo.value.trim() === plan?.repo;
    get('dismiss').disabled = working;
    repo.disabled = working;
    get('dry-run').disabled = working || !plan;
    get('send').disabled = working || !plan?.repo || plan.repo !== repo.value.trim();
  }
  function summary() {
    const box = get('summary');
    box.replaceChildren();
    if (!plan) return;
    const title = document.createElement('h2');
    title.textContent =
      'main · ' + plan.head.slice(0, 8) + '  /  ' + plan.paths.length + ' 个文件待提交';
    box.append(title);
    const items = document.createElement('pre');
    items.textContent =
      plan.paths
        .map(
          (p) =>
            (plan.deleted.includes(p)
              ? '删除并保留本地备份  '
              : plan.withdraw.includes(p)
                ? '下架并保留本地稿件  '
                : '') + p
        )
        .join('\n') || '没有新的文件改动，发布时将推送当前提交。';
    const hint = document.createElement('p');
    hint.textContent =
      '跳过 ' + plan.skipped.length + ' 份草稿。仅添加站点设置、可发布的中文内容及其封面。';
    box.append(items, hint);
  }
  async function run(path) {
    if (working) return;
    const send = path === '/publish';
    if (
      send &&
      !confirm(
        '确认将 main 分支及已有提交历史推送至 github.com/' +
          plan.repo +
          '？连接 Vercel 后会触发部署。'
      )
    )
      return;
    working = true;
    controls();
    result.className = '';
    result.textContent = send
      ? '正在构建、检查并准备推送，请保持窗口打开…'
      : path === '/check'
        ? '正在构建独立的生产预览并检查链接…'
        : '正在读取发布清单…';
    try {
      if (path === '/plan' || path === '/destination') {
        plan = await request(path, { repo: repo.value.trim() });
        repo.value = plan.repo;
        result.textContent = plan.repo
          ? '目标已设为 ' + plan.repo + ' / main'
          : '尚未连接自己的仓库，可先运行仅检查。';
        summary();
      } else {
        const response = await request(path, plan);
        result.textContent = response.message;
        result.className = 'ok';
        if (send) {
          plan = await request('/plan', {});
          summary();
        }
      }
    } catch (e) {
      result.textContent = e.message;
      result.className = 'error';
      if (send || path === '/plan') {
        plan = null;
        summary();
      }
    } finally {
      working = false;
      controls();
    }
  }
  get('publish-open').onclick = () => {
    if (!canPublish()) {
      alert('请先保存当前编辑，再打开发布面板。');
      return;
    }
    plan = null;
    summary();
    repo.value = '';
    dialog.showModal();
    run('/plan');
  };
  dialog.oncancel = (e) => {
    if (working) e.preventDefault();
  };
  get('dismiss').onclick = () => dialog.close();
  repo.oninput = controls;
  get('configure').onclick = () => run('/destination');
  get('dry-run').onclick = () => run('/check');
  get('send').onclick = () => run('/publish');
}
