# 本机工作台总入口

一个本机运行的项目目录页，可检查本地服务、启动已配置的工作台，也可打开外部项目链接。各项目仍使用自己的服务和数据目录。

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

总入口只监听回环地址，并检查请求来源；本机工作台 URL 也必须指向 localhost、127.0.0.1 或 ::1。只把你信任的项目路径和命令写进本机配置，不要把服务代理到局域网或公网。应用日志保存在 logs/，配置文件和日志都已加入 Git 忽略清单。

## 许可证

原创源码按 MIT 许可发布。具体覆盖范围见 LICENSE-SCOPE.md。
