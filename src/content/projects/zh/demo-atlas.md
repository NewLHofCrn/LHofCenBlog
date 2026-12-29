---
title: "代码地图"
description: "示例项目 · 从一个入口文件出发，沿着模块依赖关系，找到一次改动可能影响的页面。"
category: open-source
year: 2026
tone: violet
featured: true
order: 1
tags: ["TypeScript","可视化"]
draft: true
locale: zh
---

## 从入口开始

选择一个页面，先展开它直接引用的模块。点击其中一个节点，再看下一层依赖，避免把整个仓库挤在一张图上。

## 反向查找

修改公共组件前，沿反方向查找使用它的页面，把这些页面加入回归检查清单。
