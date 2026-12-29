# 写作准备

本文只提供写作约定、字段速查和草稿模板，不含真实文章或项目。字段以当前源码 `src/content.config.ts` 和 `src/config/collections.ts` 为准。首版计划仅启用 `zh`，当前工作树仍为 `en` 模板。

## 路径与命名

| 内容 | 计划路径 | 计划地址 |
| --- | --- | --- |
| 文章 | `src/content/blog/zh/<english-slug>.md` 或 `.mdx` | `/blog/<english-slug>/` |
| 项目 | `src/content/projects/zh/<english-slug>.md` 或 `.mdx` | `/projects/<english-slug>/` |
| 文章标签 | 由 frontmatter 的 `tags` 生成 | `/blog/tag/<中文标签>/` |
| 项目标签 | 由 frontmatter 的 `tags` 生成 | `/projects/tag/<中文标签>/` |

- 文件名就是地址的一部分，没有独立 `slug` 字段。使用固定英文短名，建议只用小写字母、数字和连字符，发布后保持文件名不变，标题可以修改。
- 中文标签保留原文，例如 `缓存`、`数据库`。文章和项目的同名标签分别成页，互不合并。
- `locale` 字段区分两种情况。显式写 `locale: zh` 当前会校验失败，枚举只接受 `en`、`es`、`fr`、`nl`。只把目录命名为 `zh` 而 `locale` 省略或沿用现有值能通过字段校验，但 `zh` 不被识别为语言，内容会按 frontmatter 的 `locale` 或当前站点语言归类，不会按中文收录。需 `site` 工作树加入 `zh` 后才能使用。

## 字段速查

### 文章（`blog`）

| 字段 | 类型与限制 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `title` | 字符串，≤100 | 是 | — | 标题 |
| `description` | 字符串，≤200 | 是 | — | 摘要，用于卡片、页面和搜索描述 |
| `publishedAt` | 可转日期 | 是 | — | 发布日期，如 `2026-12-30` |
| `updatedAt` | 可转日期 | 否 | — | 更新日期 |
| `author` | 字符串 | 否 | `Team` | 填作者确认的署名，不要依赖默认值 |
| `tags` | 字符串数组 | 否 | `[]` | 中文标签，当前未支持 |
| `draft` | 布尔 | 否 | `false` | 写作和预览期间保持 `true` |
| `featured` | 布尔 | 否 | `false` | 在文章列表第一页精选区单独展示，不占每页 12 篇位置 |
| `locale` | `en`、`es`、`fr`、`nl` | 否 | 当前站点语言 | 合入 `zh` 后改为 `zh` |
| `category` | `product`、`engineering`、`writing` | 否 | `product` | 决定绘制封面的颜色 |
| `cover` | 字符串，≤30 | 否 | — | 绘制封面短词，省略时用分类名 |
| `icon` | 字符串 | 否 | — | Lucide 图标名或 `brand-*`，省略时用分类图标 |
| `image` | 图片 | 否 | — | 用图片替代绘制封面 |
| `imageAlt` | 字符串 | 否 | — | 图片说明 |
| `comments` | 布尔 | 否 | — | 单篇关闭评论，首版计划关闭评论 |

### 项目（`projects`）

没有 `publishedAt`，排序由 `featured` 和 `order` 决定。

| 字段 | 类型与限制 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `title` | 字符串，≤100 | 是 | — | 项目名称 |
| `description` | 字符串，≤200 | 是 | — | 一句话说明，用于卡片、页面和搜索描述 |
| `category` | `website`、`product`、`open-source` | 是 | — | 项目分类 |
| `year` | 整数 | 是 | — | 作者确认的年份 |
| `tone` | `violet`、`magenta`、`emerald` | 否 | `violet` | 无图片时绘制封面的颜色 |
| `icon` | 字符串 | 否 | — | 省略时按分类取 `globe`、`package` 或 `code` |
| `cover` | 图片 | 否 | — | 卡片封面图 |
| `coverAlt` | 字符串 | 否 | — | 封面图说明 |
| `hero` | 图片 | 否 | — | 项目页大图，没有 `gallery` 时优先使用，缺失时回退到 `cover` |
| `gallery` | 数组 | 否 | `[]` | 图库，每项为 `src` 加 `alt`，或 `video` 加 `poster` 加 `alt` |
| `client` | 字符串 | 否 | — | 客户或归属方，显示在事实栏 |
| `services` | 字符串数组 | 否 | `[]` | 本人实际贡献，显示在事实栏 |
| `tags` | 字符串数组 | 否 | `[]` | 中文标签，当前未支持 |
| `url` | URL | 否 | — | 可公开的项目链接 |
| `urlLabel` | 字符串 | 否 | — | 第一个按钮文字，省略时用界面默认文案 |
| `repo` | URL | 否 | — | 可公开的代码链接 |
| `featured` | 布尔 | 否 | `false` | 精选项目排在前面 |
| `order` | 数字 | 否 | `0` | 同组内越小越靠前 |
| `draft` | 布尔 | 否 | `false` | 写作和预览期间保持 `true` |
| `locale` | `en`、`es`、`fr`、`nl` | 否 | 当前站点语言 | 合入 `zh` 后改为 `zh` |

## 草稿模板

复制到计划路径，保持 `draft: true`，把占位符和示例日期、年份替换为作者确认的事实，不要编造署名、日期、项目或正文。

文章 `src/content/blog/zh/<english-slug>.md`

```md
---
title: "[[placeholder: 文章标题]]"
description: "[[placeholder: 一句话摘要]]"
publishedAt: 2026-01-01 # 改为作者确认的发布日期
author: "[[placeholder: 作者署名]]"
tags: ["[[placeholder: 中文标签]]"]
category: writing
cover: "[[placeholder: 封面短词，最多 30 个字符]]"
# icon: pen-line
featured: false
draft: true
locale: zh
---

[[placeholder: 文章正文。正文标题从二级标题 `##` 开始。]]

## [[placeholder: 小节标题]]

[[placeholder: 小节正文]]
```

项目 `src/content/projects/zh/<english-slug>.md`

```md
---
title: "[[placeholder: 项目名称]]"
description: "[[placeholder: 一句话项目说明]]"
category: website
year: 2026 # 改为作者确认的年份
client: "[[placeholder: 客户或归属方，可删除]]"
services: ["[[placeholder: 本人实际贡献]]"]
tags: ["[[placeholder: 中文标签]]"]
# url: "https://"
# urlLabel: "查看项目"
# repo: "https://"
featured: false
order: 0
draft: true
locale: zh
---

## [[placeholder: 项目背景]]

[[placeholder: 作者亲自确认的背景、本人贡献和结果。]]
```

图片字段可选，路径相对内容文件。`cover`、`hero`、`gallery` 的 `src` 和 `poster` 指向 `src/assets/` 中的图片，`gallery` 的 `video` 指向 `public/` 下以 `/` 开头的文件，每张图都要写清 `alt`。

## 精选与发布检查

- 在文章中设置 `featured: true` 会将文章放在列表第一页的精选区，不占普通列表的 12 个位置。首页按 `publishedAt` 取最新 3 篇，包含精选文章。
- 项目列表优先显示精选项，同组按 `order` 从小到大排列，每页 12 个。模板首页直接取前 3 个，精选不足时会用普通项目补位。首版将改成只展示精选项目。
- 用 `draft: true` 预览草稿。只有准备发布时才改为 `false`。将发布日期设为未来日期不会推迟发布。
- 发布前检查署名、日期、分类和占位符，逐个打开所填的链接，核对图片说明。修改标题后仍要用旧地址打开正文。

## 中文支持进度

当前模板尚未启用 `zh`。文章与项目的标签处理都会丢弃中文，阅读时长只按空格等空白字符分词。上线前需验证纯中文标签不会冲突，中文长文估时合理，正文可以检索，分享图字形完整，且草稿不会进入搜索、RSS、分享图或站点地图。
