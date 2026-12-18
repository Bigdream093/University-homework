# 真实浏览器测试

从 `source/` 运行 `npm ci`、`npx playwright install chromium`、`npm run test:browser`。
使用 Playwright Chromium 无头浏览器，运行完整生产构建和实际 Express 服务。
默认服务使用独立临时数据库/上传目录，端口 12345，不复用已运行服务。

核心和专项的分工见 [22 项统一验收](../README.md)。

- `npm run test:browser:core`：8 条浏览器主线，适合日常改动后回归。
- `npm run test:browser:special`：暂停续传、断网草稿恢复、教师资料、帮助、编辑器、批阅工具等专项。需要更新帮助截图时只筛对应流程。
- `npm run test:browser`：全量浏览器回归，保留正式构建及模块依赖边界门槛。源码测试 `npm test` 另跑，不重复计入浏览器用例。

核心与专项使用独立临时数据库和文件；对延迟、断网等特定条件控制请求，其余实际业务请求仍到达测试服务。报告：`test-results/browser-source-report/index.html`；失败截图、trace、下载文件位于 `test-results/browser-source/`。运行选定单测时可用 Playwright 的 `--list` 与 `--grep`。

测试隔离的发布包容器（PowerShell）：

```powershell
# 文件路径与镜像标签取自目标版本的交付清单与部署说明。
docker load -i '<离线业务镜像文件>'
docker run -d --name course-assistant-browser-release --pull never -p 127.0.0.1::12345 -e TZ=Asia/Shanghai -e JWT_SECRET=browser-release-isolated-secret-123456789 '<实际业务镜像标签>'
docker port course-assistant-browser-release
# 用上一步输出的实际本机端口；该容器不挂载现有 data 或 uploads。
$env:BROWSER_TEST_BASE_URL = 'http://127.0.0.1:实际端口'
npx playwright test --config _app/test/playwright.config.mjs
Remove-Item Env:BROWSER_TEST_BASE_URL
docker rm -f course-assistant-browser-release
```

外部目标仅允许 localhost/127.0.0.1，必须使用可丢弃测试实例；用例会写入测试课程、账号和作业。发布包报告独立存放在 `test-results/browser-release-report/` 和 `test-results/browser-release/`。同一套用例在两个目标运行不重复计入测试案例数量。

本轮未覆盖真实 NAS 硬件/代理网络、macOS 原生运行、Windows 安装/卸载向导，以及 Firefox/WebKit；不能用 Chromium 结果替代这些平台验收。
