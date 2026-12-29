---
title: "Astro 草稿如何只在本地显示"
description: "示例文章 · 给 Markdown 加一个草稿开关，在写作时预览真实排版，发布时过滤未完成的内容。"
category: product
cover: "草稿预览"
publishedAt: 2026-12-26
author: "示例作者"
comments: false
tags: ["Astro","Markdown"]
draft: true
locale: zh
---

## 给文章加上状态

在集合的 schema 中声明布尔字段 `draft`，然后在文章头部写入 `draft: true`。

## 统一读取入口

```ts
const posts = await getCollection('blog', ({ data }) =>
  import.meta.env.DEV || !data.draft
);
```

让首页、标签页、详情路由和 RSS 共用过滤后的列表。发布前检查构建产物，确认草稿地址也没有生成。
