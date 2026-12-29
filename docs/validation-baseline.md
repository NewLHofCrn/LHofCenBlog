# 验证与发布准备基线

## 环境与 CI

在 `blog/release` 的 `10192f0` 版本核对了环境和源码。三个工作树仍使用英文演示模板。当前终端的 Node 22.15.1 低于 `package.json` 要求的 22.23.4，找不到 pnpm，工作树也未安装依赖。已确认有 Corepack、npm 及锁文件。未发现默认 Playwright 浏览器缓存，需核实实际安装状态。项目构建、单元测试、端到端测试及下表验收均未运行。

`.github/workflows/deploy.yml` 在推送到 main 或向 main 发起 PR 时运行。它按 `.nvmrc` 和 `packageManager` 选择 Node 24 与 pnpm 10.28.2，按锁文件安装依赖，依次执行 lint、类型检查、单元测试、生产构建、站点检查及 Chromium 端到端测试。该流程不部署，也未开启严格检查。正式构建需配置 `SITE_URL`，否则会沿用演示域名。

## 本地复验

准备指定版本后，逐行执行命令。若本机缺少 Chromium，需在浏览器测试前单独安排安装。使用 Node 适配器构建，Playwright 会启动 `dist/server/entry.mjs`。

```powershell
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm validate
pnpm build
pnpm test:e2e
pnpm check:agent --strict
```

## 测试缺口

- 在 `integrations/og-images.mjs` 核对中文字体和长标题。现有分享图测试检查 PNG 格式、尺寸和部分像素，无法证明中文字体可读。
- `integrations/pagefind.mjs` 在构建后生成索引。用文章正文词核对检索结果，另查 `src/views/SearchView.astro` 中传给 `getPostTagUrl` 的 `tag.slug` 是否被二次处理。
- `tests/e2e/site.ts` 和 `tests/e2e/projects.spec.ts` 过滤草稿来选择测试对象。用单独的测试内容检查草稿是否从产物中消失。单语言和空内容时，部分测试会跳过，需为这些情况单独写断言。
- `src/lib/utils.ts` 以空白分词，长中文段落的估时偏低。补充连续汉字、中英混合和英文回归用例。

## 生产验收表

| 场景 | 通过条件 | 状态与阻塞 |
| --- | --- | --- |
| 首次访问 | 手机与桌面可读作者介绍，先了解作者，再接项目与文章，无演示客户、虚构数字和占位符 | 未运行，当前为英文演示内容 |
| 中文分享图 | 首页、文章、项目、中文标签页的 `og:image` 返回 PNG，中文标题、摘要、站名无缺字、意外裁切或溢出，长中文标题在桌面手机尺寸下可读，标签 URL 图片存在 | 未运行，`integrations/og-images.mjs` 无 CJK 字体 |
| 中文搜索 | 正文中文词与英文技术名词命中正确详情，摘要高亮正确，无草稿结果，用不存在词验证空结果提示，零文章时搜索页可打开，索引不含主题文档与组件展示 | 未运行，缺中文夹具，`tests/e2e/search.spec.ts` 用英文 slug |
| 草稿隔离 | dev 可预览草稿，生产列表、详情、标签、搜索、RSS、sitemap 均不含草稿，未来日期非草稿仍发布，草稿不进入分享图生成列表 | 未运行，无测试，`src/lib/blog.ts` 与 `src/lib/projects.ts` 仅在 `import.meta.env.PROD` 过滤，需用隔离夹具验证各产物 |
| 标签 | “缓存”“数据库”各自生成独立地址并命中正确内容，同名标签在文章与项目栏目分别列出，地址编码稳定，空标签或名称冲突明确报错不静默合并 | 未运行，中文 slug 阻塞，`getPostTagSlug` 与 `getTagSlug` 会清空中文，NFC 等价名称与标签页 `og:image` 需一并验证 |
| RSS | `/rss.xml` 返回 200 XML 与正确 `Content-Type`，文章绝对地址以正式 `SITE_URL` 为根，倒序，无草稿和演示域名，中文转义正确，包含摘要与原文链接，零文章仍为有效频道 | 未运行，`src/pages/rss.xml.ts` 无测试，需验证 `<link rel=alternate>` 可达 |
| 列表分页 | 13 篇普通文章加 1 篇精选，普通列表首页 12 篇、第二页 1 篇，无重复遗漏，翻页链接可达，项目分页同样正确 | 未运行，无边界测试 |
| 空内容 | 零文章、零项目可构建，列表显示空状态，首页隐藏空区块，搜索、RSS、sitemap 正常，无演示死链 | 未运行，现有测试以跳过或零循环规避，`src/views/BlogIndexView.astro` 与 `src/layouts/BlogLayout.astro` 硬编码演示链接 `/blog/getting-started-with-astro-rocket/`，`tests/e2e/forms.spec.ts` 硬编码 `/contact` 与 `/blog/the-colour/` |
| 互动范围 | 无接单、联系表单、评论、订阅、公告、组件展示和主题文档入口，保留主题署名，关于页可访问确认过的个人链接 | 未运行，评论已关闭，模板仍有接单、订阅与演示入口 |
| 页面质量 | 明暗两种模式在手机与桌面通过 axe A/AA 严重级别检查，键盘可用，减少动态效果生效，无横向滚动、多 h1 或 CSP 报错，中文 404 正常 | 未运行，`tests/e2e/pages.spec.ts` 仍含英文 `toggle theme` 与字体预加载断言 |
| 发布配置 | 正式 `SITE_URL`、sitemap、分享图、RSS 地址与隐私页托管方一致，无演示身份，适配器确定，CI 在 Node 24 与 pnpm 10.28.2 下通过并记录回退版本 | 未运行，域名与托管平台未定，隐私页需写明实际托管方与适用地区 |
