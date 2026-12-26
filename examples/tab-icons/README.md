# 工作台标签页图标

每组包含可编辑的 SVG 矢量源文件和 64 × 64 的透明 PNG。用 16 × 16 和 32 × 32 两种尺寸检查了标签栏辨识度。图形由路径和基本几何图元构成，不依赖字体或外部图片。

| 入口 | 预览 | 文件 |
| --- | --- | --- |
| 总入口 | ![风车](hub.png) | [SVG](hub.svg) · [PNG](hub.png) |
| 物理教学 | ![原子](physics.png) | [SVG](physics.svg) · [PNG](physics.png) |
| 英语学习 | ![书签](english.png) | [SVG](english.svg) · [PNG](english.png) |
| 自媒体 | ![播放星](media.png) | [SVG](media.svg) · [PNG](media.png) |
| 内容工作室 | ![心形星球](studio.png) | [SVG](studio.svg) · [PNG](studio.png) |
| 公司管理 | ![关系网络](company.png) | [SVG](company.svg) · [PNG](company.png) |
| 行情研究 | ![K 线](market.png) | [SVG](market.svg) · [PNG](market.png) |
| 演示文稿 | ![投影屏](slides.png) | [SVG](slides.svg) · [PNG](slides.png) |

## 使用

将所需 PNG 放到站点静态目录，在 HTML 的 head 中保留一条图标声明。以自媒体为例，复制 media.png 后使用以下标签。

```html
<link rel="icon" type="image/png" sizes="64x64" href="/media.png">
```

服务需返回正确的图片类型。使用资源白名单的站点可参考总入口首页的内联 SVG 写法。图标更新时更换资源版本，避免浏览器复用旧缓存。

以上原创图标采用仓库的 [MIT 许可证](../../LICENSE)。已有私人品牌图不包含在本目录中。
