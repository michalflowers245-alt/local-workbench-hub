# 本机工作台总入口

一个本机运行的项目目录页，可检查本地服务、启动已配置的工作台，也可打开外部项目链接。各项目仍使用自己的服务和数据目录。

**当前状态：可运行的通用本机模板。** 它不是云端管理平台，也不包含任何人的真实工作台配置。默认使用 Node.js 内置模块，不需要第三方 npm 依赖；源码仓库不提供在线托管服务。

## 启动

需要 Node.js 20 或更高版本。

~~~sh
cp workbenches.example.json workbenches.json
~~~

编辑 workbenches.json，填写你自己的项目名称、地址、健康检查路径和启动方式，然后运行：

~~~sh
npm start
~~~

默认只监听 127.0.0.1:4190。使用浏览器打开 http://127.0.0.1:4190/。更换端口时可设置 PORT 环境变量。

## 配置本机工作台

workbenches.json 不会提交到 Git。它可包含本机路径、服务地址和启动命令，请只在自己的设备上填写。公开仓库仅提供示例配置。

支持的分组名称：

- 教学与学习
- 内容与创作
- 经营与协作
- 投资研究
- 项目链接

本机服务使用 kind=workbench，需要指定回环地址 URL、healthPath 和可选 start。healthPath 用于优先检查项目健康接口；接口不可用时，总入口会再检查首页。

启动方式支持：

- launchctl：在 macOS 上启动已有 LaunchAgent。
- command：直接启动配置好的命令和参数。命令以 shell=false 运行，不会把字符串交给 shell 解析。

外部网站使用 kind=external，只能打开链接，不参与状态检查或启动。

## 工作方式

- 首页显示配置中的工作台名称、用途、分组和本机运行状态；状态优先请求 `healthPath`，失败后再检查项目首页。
- 点击单个项目可按配置启动，并打开其本机页面；“启动全部”只启动当前已配置且支持启动的项目，不会自动打开多个窗口。
- 外部网站只作为链接展示，不会被本服务检测或启动。
- `workbenches.json` 是唯一的本机项目清单；实际项目数据继续保存在各个工作台自己的数据目录中。

配置必须是 `workbenches` 数组。每项至少要有唯一 `id`、`kind`、`name`、允许的 `group` 和 `url`。本机项目使用 `kind: "workbench"`，地址必须是 `localhost`、`127.0.0.1` 或 `::1`，并提供以单个 `/` 开头的 `healthPath`；外部项目使用 `kind: "external"` 和 HTTP(S) 链接，不可设置启动命令。可以从 [`workbenches.example.json`](workbenches.example.json) 开始修改。

## 本地验证

运行 `npm test` 可在临时目录验证首页响应、安全来源检查、离线/在线状态、命令启动、重复启动和外部链接条目。验证使用合成配置与临时本机服务，不读取仓库旁边的 `workbenches.json`，也不会运行你配置的真实启动命令。修改页面样式后，还应在窄屏和桌面浏览器中目视检查布局。

## 常见问题

- **页面打不开：** 确认 Node.js 20 或更高版本，检查终端是否提示 `EADDRINUSE`。默认端口是 `4190`；可通过 `PORT=4191 npm start` 临时换端口。
- **所有项目显示离线：** 总入口只读取配置中写明的本机地址，不会自动发现应用。确认对应服务已启动、URL 端口正确，并把 `healthPath` 改成项目实际存在的健康检查路径。
- **启动按钮报错或服务未响应：** 检查 `command`、`args`、`cwd` 和必要环境变量。日志保存在本机 `logs/`；命令不会通过 shell 解析，因此不要把 `&&`、管道或整段 shell 脚本写进 `command`。
- **外部链接没有状态标记：** 这是预期行为；`kind: "external"` 只负责打开网页。

## 安全与数据

总入口只监听回环地址，并检查请求来源；本机工作台 URL 也必须指向 localhost、127.0.0.1 或 ::1。只把你信任的项目路径和命令写进本机配置，不要把服务代理到局域网或公网。应用日志保存在 logs/，配置文件和日志都已加入 Git 忽略清单。

仓库中的示例 URL、路径、命令和数据均为模板值。不要把本机 `workbenches.json`、日志、账号凭据或含个人路径的截图提交到公开仓库。

## 维护与反馈

- 变更记录见 [CHANGELOG.md](CHANGELOG.md)。
- 修改和安全检查流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。运行 `node --check server.mjs`、`node --check app.js` 和 `npm test` 做语法及隔离冒烟验证。
- 同类项目与借鉴边界见 [DESIGN_REFERENCES.md](DESIGN_REFERENCES.md)。没有复制它们的代码、图标或素材。
- 问题请提交到 [GitHub Issues](https://github.com/michalflowers245-alt/local-workbench-hub/issues)，附 Node/macOS 版本、配置中已脱敏的相关字段、复现步骤与日志错误；不要上传完整 `workbenches.json` 或本机路径。

## 许可证

原创源码按 MIT 许可发布。具体覆盖范围见 LICENSE-SCOPE.md。

## 动态海报示例

下载 [kinetic-poster.html](examples/kinetic-poster.html) 并用浏览器打开，就能离线查看 82 个椭圆从字母展开为线圈的效果。移动鼠标调整倾角，点击图形或用 Tab 聚焦后按空格即可暂停和继续。开启“减弱动态效果”时，示例默认静止，点击后播放。

示例独立运行，不读取工作台配置。要在自己的页面使用，可复制示例中的按钮、样式和脚本，调整 `strokes` 数组里的每段起点、终点与线圈数。保持按钮容器的宽高比接近 560∶460。

## 动态雕塑《浮光》

用浏览器打开 [silk.html](examples/silk.html) 即可离线查看。缎带沿着空间曲线绕行一周，横截面翻转三次，每次半圈。表面的刻纹和金属反光随曲面一起变化。移动指针改变视角，点击或聚焦后按空格暂停。开启“减弱动态效果”时，点击后开始播放。

示例使用 WebGL 2，绘图环境不可用或运行中丢失时会切换到 Canvas 2D 线描。若要调整造型，可修改顶点着色器的 spine、twist 和 width。示例不需要联网或本机服务。
