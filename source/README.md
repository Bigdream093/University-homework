# 课程助手 · 高校作业管理系统

面向单教师、约 300 名学生的轻量作业管理系统。支持课程与名单管理、Excel 原序导入、作业发布、文件/在线提交、文件名自动规范化、截止前 24 小时提醒、迟交确认与标记、重交替换、教师筛选批改、退回和成绩表导出。

服务端与前端由 Express 单进程同时提供（生产模式）。Windows 教师和学生共用一个 Tauri 安装包，浏览器用户可使用独立 HTML 入口，业务服务部署在 NAS。

构建交付、NAS 部署和运行维护见 [部署操作手册](../release/deploy/README.md)。浏览器验收见 [浏览器测试说明](_app/test/browser/README.md)。

阅读与核对代码：见 [项目实现文档](../docs/README.md)。

## 功能特性

**课程与名单**

- 课程创建、归档与复制（课程复制可携带作业与资料设置）
- Excel 名单原序导入（A 列学号、B 列姓名，首行为表头），已有学生账号直接加入课程
- 分组管理与小组作业

**作业与提交**

- 作业发布、课程资料上传（资料单文件最大 10 GB）
- 文件提交与在线作答，支持分片上传、断点续传、分片安全重试与上传进度显示
- 学生重交替换：新文件替换上一次实体文件，提交历史保留文件名、时间与迟交状态
- 提交回执：上传完成后返回服务端确认的文件清单与指纹
- 截止前 24 小时黄色提醒；截止后仍可提交，红色提醒并标记迟交；提交时间以服务器时间为准

**批改与成绩**

- 教师筛选批改、评语与成绩、退回重做
- 单个学生或全班作业打包下载，附件、在线作答与预览照片按学生及提交版本分目录存放
- 成绩汇总表导出
- 学生提交详情不返回分数和批改时间，已保存的教师评语对学生可见。文件下载校验角色、当前课程成员资格与个人/小组归属。

**通知与延期**

- 通知发布、已读跟踪与未读提醒、修订/撤回
- 个人和小组延期申请与审批，支持课程通知草稿和立刻发布

**帮助手册**

- 登录后点击“帮助”可查看与角色对应的完整说明，文档由前端直接加载，浏览器可直接打印。手册源文件位于 [`../docs/help/`](../docs/help/)。

## 技术栈与源码目录

Web 使用 Vue 3、Vite、Element Plus 和 Vue Router。后端使用 Node.js 24、Express 和 SQLite。桌面客户端使用 Tauri，NAS 部署使用 Docker Compose。

在 `source/` 下按业务编号查找源码。每个 001–009 目录内的 `web/` 放前端，`server/` 放后端，`test/` 放自动测试。业务模块的测试文件以 `web-` 和 `server-` 前缀区分，应用级测试位于 `_app/test/web/`、`_app/test/server/` 和 `_app/test/browser/`。

| 路径 | 职责 |
| --- | --- |
| 001-identity 至 009-materials | [九个业务模块](../docs/specs/000-architecture.md#业务模块) |
| _shared/web 与 _shared/server | 课程综合页与共享组件、规则和文件处理 |
| _shared/test | 跨业务联动测试，按 `web-`、`server-` 前缀平铺，辅助文件在 `_support/` |
| _app/web 与 _app/server | 两个 npm workspace，包含应用入口、路由装配、构建配置、数据库初始化和运行维护 |
| _app/test | 全站测试入口和浏览器验收 |
| [docs/help](../docs/help/) | 师生帮助页面、章节加载器与 Markdown 手册 |
| [release/deploy](../release/deploy/README.md) | 部署操作手册、发布脚本、桌面端源码及 NAS 配置。部署专属测试位于 [test/](../release/deploy/test/) |

应用中的 /help 由 Vite 加载 docs/help 中的 Vue 页面与 Markdown 章节。编辑手册后重新构建 Web，输出为 _app/web/dist/。

从 source/ 执行 npm run check:shared-boundary 检查依赖方向。Web 工作区命令使用 -w university-homework-web，服务端使用 -w university-homework-server。

## 本地开发

以下命令在 `source/` 下运行。

需要 Node.js 24.x（LTS）。本地开发、测试与 Docker 构建统一使用这一主版本，版本要求见 `package.json` 的 `engines`。

切换 Node 主版本或更换操作系统／CPU 架构后，请在目标环境重新运行 `npm ci`，不要复制其他环境的 `node_modules`。`better-sqlite3` 是原生模块；若出现 `NODE_MODULE_VERSION` 不匹配，确认 `node -v` 为 24.x 后重新安装依赖，也可用 `npm rebuild better-sqlite3` 修复现有安装。安装完成后运行 `npm run check:runtime` 检查数据库模块能否加载。

`npm test` 会先检查 Node 主版本并对内存 SQLite 执行查询。若提示 Node 版本错误，先切换到 24.x；若版本正确但原生模块加载失败，再从当前环境重新安装依赖。

```bash
npm ci
npm run dev
```

浏览器访问 `http://localhost:12345`。首次运行会自动创建数据库和教师账号：

- 默认业务服务器：`http://nas.local:12345`。Windows 和浏览器入口使用 HTTP，省略协议时自动补齐。
- Windows 客户端可勾选「记住账号和密码」。浏览器版使用浏览器的密码管理功能。
- 教师：`teacher` / `123456`
- 新建学生账号的统一初始密码为 `123456`

首次部署时，停止同一数据目录上的服务，使用同一数据目录运行 `npm run init:teacher -w university-homework-server`。重复初始化会保留已有教师密码。NAS 重置方法见部署说明。

## 本地运行构建产物

```bash
npm run build
npm start
```

Express 同时提供 API 和 `_app/web/dist` 静态页面，本地访问 `http://localhost:12345`（端口由 `PORT` 配置）。默认数据库和上传目录位于 `_app/server/`，已有本地环境也可读取 `source/server` 下的配置和数据。生产环境变量、数据挂载及部署步骤见 [部署操作手册](../release/deploy/README.md)。

## 学生名单模板

Excel 首行为表头，A 列为学号、B 列为姓名，从第二行开始读取。通过 Excel 导入或手动添加而新建的学生账号，初始密码统一为 `123456`。已有账号加入课程时沿用原密码。教师重置密码或重新启用已退选的停用账号时，密码恢复为 `123456`。学生登录后可自行修改密码。

## 测试与验收

`npm test` 运行后端测试、前端静态检查及组件/工具测试，也调用 `npm run test:release` 运行 [部署专属测试](../release/deploy/test/)。真实浏览器测试单独运行，使用实际 Vue、Element Plus、文件输入、HTTP 上传、浏览器下载和独立数据库。

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

浏览器测试覆盖个人/小组提交、预览图、教师批改、汇总行内改分、真实 Excel 下载、退回重交、断网草稿恢复和分片暂停续传。成绩舍入边界回归要求 2.55 分在页面与 Excel 中均为 2.6；源码已统一显示舍入口径。修复前的旧 1.6.0 构建存在显示差异，同版本重新构建的产物应以交付目录中的源码提交、构建记录和 SHA-256 清单区分。详见[浏览器测试说明](_app/test/browser/README.md)及[历史测试与发布包核验报告](_app/test/browser/AUDIT-2026-09-04.md)。

Docker 构建使用根目录 `package-lock.json` 和 `npm ci` 安装对应 workspace 的依赖。

完整交付验证和 Windows 原生冒烟见 [部署操作手册](../release/deploy/README.md#发布与验收)。分片协议、完成幂等及资料文件关联由服务端测试负责，客户端响应丢失和暂停取消由前端分片测试负责，真实跨 8 MB 续传保留在浏览器层。

其他验收命令：

```sh
npm test
npm run build
node _app/server/scripts/verify-large-upload.mjs
LOAD_STUDENTS=30 LOAD_FILE_MB=500 node _app/server/scripts/verify-concurrent-upload.mjs
node _app/server/scripts/verify-existing-migration.mjs
```

大文件和并发验收均使用独立临时目录并在完成后清理；30 人、每人 500 MB 的并发测试需预留约 16 GiB 临时空间。它验证服务端并发写盘、流式指纹、回执和残留清理，但不能代替 NAS 真实网络测试。现有数据库校验通过只读备份在副本上迁移，不更改源数据库；首次运行无原数据库时略过副本验证。

## 安全要点

- 密码使用 bcrypt 哈希，JWT 默认 24 小时失效。所有环境的新密码至少 6 位、最多 72 字节，不能与原密码相同。
- 学生提交详情不返回分数和批改时间，已保存的教师评语对学生可见。文件下载同时校验角色、课程成员资格和个人/小组归属。
- 上传文件流式落盘并在写入时同步计算指纹，不为去重再次完整读盘；前端不设固定超时。
- 局域网或公网 HTTP 页面也支持分片上传、断点续传和分片重试：浏览器没有 WebCrypto 时自动使用兼容哈希实现。
- 上传文件对教师显示并下载为“姓名_学号_提交时间.扩展名”，服务器内部文件名保持唯一；迟交状态单独记录，不再写入文件名。
- 提交时间与超时状态只按服务器时间计算。
- 学生退出课程后不再访问该课程历史资源。
- 不要把 `.env`、`data/`、`uploads/` 或备份提交到 GitHub。

## 维护文档

- 部署与维护：[`../docs/help/maintenance.md`](../docs/help/maintenance.md)
- 各功能使用说明：见 [`../docs/help/`](../docs/help/)（也可在应用内“帮助”页面查看）

### CSP 强制执行验收

应用及 Compose 默认启用 `CSP_MODE=enforce`。更新已有部署时，如旧 `.env` 显式设置了 `CSP_MODE=report-only`，应改为 `enforce` 后重建容器。登录页响应必须包含 `Content-Security-Policy`，不能仅有 `Content-Security-Policy-Report-Only`。强制模式限制行内脚本与外部脚本，不等同于第三方安全认证。

GitHub Actions 的「课程助手交付构建」可手动运行源码回归、生产依赖审计和独立浏览器入口构建，也可选建 NAS 镜像或 Windows 安装包。NAS 更新和备份步骤见维护手册。
