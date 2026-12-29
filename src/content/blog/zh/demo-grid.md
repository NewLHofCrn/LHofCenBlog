---
title: "用 CSS Grid 让导航真正居中"
description: "示例文章 · 左右两侧宽度不同时，如何让中间的导航始终对准页面中线？"
category: engineering
cover: "网格布局"
publishedAt: 2026-12-28
author: "示例作者"
comments: false
tags: ["CSS","布局"]
draft: true
locale: zh
---

## 为什么会偏移

假设左侧站名宽 120 像素，右侧按钮宽 80 像素。用等间距排列三组元素时，导航中心会向右偏 20 像素。

## 给两侧相同的空间

```css
header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
}

header > :last-child {
  justify-self: end;
}
```

两侧都有足够空间时，等宽轨道会把导航放在正中间。缩小窗口，观察最长的站名何时碰到导航，在此之前切换为折叠菜单。
