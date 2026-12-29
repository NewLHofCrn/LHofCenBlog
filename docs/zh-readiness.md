# 简体中文首版适配清单

基于 `blog/site` 的 `10192f0` 核对。模板当前启用英文，尚未实施以下改动。先完成语言和内容类型，再调整页面与入口，最后用真实资料和隔离的测试内容分别验收。

## 1. 启用简体中文

| 文件 | 需要调整的内容 |
| --- | --- |
| `src/config/aurora.config.mjs` | 扩展语言类型，将 `aurora.language` 设为 `zh`，保留项目，关闭 `docs`、`showcase`、`announcement.show`、`newsletter`，保持 `comments.enabled` 关闭 |
| `src/i18n/locales.mjs` | 在 `defaultLocale` 和 `locales` 的两处类型声明中加入 `zh`，仍只启用站点语言 |
| `src/content.config.ts` | 在共享的 `locale` 枚举中加入 `zh` |
| `src/config/collections.ts` | 在项目的 `locale` 枚举中加入 `zh` |
| `src/i18n/translations/zh.ts` | 参照 `nl.ts` 使用 `SiteStrings & UIStrings`，覆盖现有英文站点文案和 `ui.ts` 的通用键，包含导航、搜索、404、日期和无障碍标签。新键同步到原有四个语言文件 |
| `src/i18n/privacy/zh.astro` | 按实际上线功能说明数据使用情况。同步核对 `PrivacyView.astro` 的托管方和更新时间，避免沿用演示站的地域和表单说明 |

单语站继续用英文栏目路径，无需增加 `/zh/` 前缀。`src/i18n/config.ts` 中的 `getLocaleTag('zh')` 只取语言与地区，预期 HTML 标记为 `zh-CN`。`SEO.astro` 的 Open Graph 映射为 `zh_CN`。中文文章与项目分别放入 `src/content/blog/zh/` 和 `src/content/projects/zh/`。

## 2. 首页与个人资料

- 在 `src/config/site.config.ts` 替换站名、作者、简介、标志替代文本与个人链接。开发前需要作者的昵称、技术方向、读者和愿意公开的联系方式。未提供的经历、数字与评价不展示。
- 在 `PortfolioHomeView.astro` 依次展示个人介绍、精选项目和最新文章。移除服务、接单、评价和演示数据。项目已按精选优先和 `order` 排序，须先筛选 `data.featured` 再取前三项，避免普通项目补位。文章按 `publishedAt` 取最新三篇，空区块隐藏。
- 核对首页和 `AboutView.astro` 从英文翻译数组读取的长度与图标。删减展示区块时同时核对视图引用，避免中文内容缺项。个人链接集中到关于页，页脚保留主题署名。

## 3. 清理入口与旧地址

| 位置 | 联动检查 |
| --- | --- |
| `src/config/nav.config.ts`、`src/pages/` 及 `src/pages/[lang]/` | 同步处理服务与联系路由、页面及 `navItems`，更新 `headerConfig.cta`。检查页眉、手机菜单及 `NotFoundView.astro` 生成的快捷链接 |
| `SiteFooter.astro`、`ClosingCta.astro`、`ProjectView.astro` 和 `ProjectsIndexView.astro` | 页脚有独立的页面清单、邮箱和社交链接。通用页尾按钮和项目页按钮都可能指向联系页，改到有效的项目、文章或关于入口 |
| `BlogIndexView.astro` 与 `BlogLayout.astro` | 两处按钮写死了 `/blog/getting-started-with-astro-rocket/`，清理演示文章前替换，并提供 RSS 入口 |
| `src/pages/llms.txt.ts` | 菜单之外还独立生成联系页地址、邮箱与社交链接。同步改为关于页，避免失效链接或公开未确认的资料 |
| `src/pages/newsletter.astro`、`src/pages/api/newsletter.ts`、`src/actions/index.ts` | 订阅开关无法单独关闭确认页、确认 API 和两项表单 Action。与 release 核对停用方式、隐私文案、站点地图与直接访问结果 |
| `src/config/redirects.mjs` 和演示内容 | 核对旧跳转、英文示例项目和文章、作者、FAQ、项目图片。切换语言后仍需清理失效地址 |

## 4. 集成验收

1. 核对 `pnpm validate`、`pnpm build`、`pnpm test:e2e` 和 `pnpm check:agent --strict`。单语时 `i18n/untranslated` 跳过默认语言，仍需用类型检查和成品页面查找缺键及英文回退。
2. 逐页检查手机和桌面、亮色和暗色、键盘导航与减少动态效果。首屏只出现真实资料，代码块不撑宽页面，无严重无障碍问题或 CSP 报错。
3. 验证生产站点无服务、联系、订阅、主题文档和组件演示入口。核对 404、站点地图、`/llms.txt` 和 `/rss.xml` 的链接。
4. 与 content 验证中文标签、阅读时长、精选不足与空内容。与 release 验证中文搜索、分享图字形和草稿隔离。发布前再确认真实文章与项目、托管方、适用地区、隐私联系渠道及正式 `SITE_URL`。
