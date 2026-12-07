# 贡献指南

本仓库是 Node.js 本机工作台导航和启动模板。请保持项目只监听本机回环地址，并把用户自己的路径、命令、运行日志及业务数据留在忽略的本机文件中。

## 环境与检查

- Node.js 20 或更高版本
- 仓库使用 Node.js 内置模块，不需安装第三方 npm 包

提交前运行：

```sh
node --check server.mjs
node --check app.js
```

如修改服务路由、状态检查或前端页面，再按 README 将 `workbenches.example.json` 复制为本机 `workbenches.json`，使用临时端口启动，并检查首页和 `/api/status`。不要运行真实用户配置中的启动命令作为测试。

## 安全要求

- 本机工作台 URL 必须指向 localhost、127.0.0.1 或 IPv6 回环地址；不要新增局域网或公网代理。
- 启动命令必须通过参数数组和 `shell: false` 执行；不把用户输入拼成 shell 字符串。
- 不提交 `workbenches.json`、`logs/`、凭据、私人路径、个人配置或业务数据。
- 新增依赖、图标或其他素材前核实许可证、署名和再分发条件，并更新 `LICENSE-SCOPE.md`。
- 问题反馈请在 GitHub Issues 给出脱敏后的配置片段、Node/macOS 版本、复现步骤和错误日志。
