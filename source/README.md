# 墨痕 · 高校作业管理系统（university-homework）

面向单教师、约 300 名学生的轻量作业管理系统。支持课程与名单管理、Excel 原序导入、作业发布、文件/在线提交、文件名自动规范化、截止前 24 小时提醒、迟交确认与标记、重交替换、教师筛选批改、退回和成绩表导出。

服务端与前端由 Express 单进程同时提供（生产模式），同一套 Web 界面由 Tauri 打包为教师端 / 学生端桌面客户端，也提供 Docker 镜像用于 NAS 部署。

维护说明：见 [Tauri 桌面端构建与更新](deploy/desktop/README.md)、[NAS 部署与备份](web/src/modules/help/maintenance.md)、[NAS 升级步骤](deploy/nas/offline/使用说明.txt) 和 [浏览器测试说明](test/browser/README.md)。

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
- 学生接口不返回成绩与教师评语；文件下载校验角色、当前课程成员资格与个人/小组归属

**通知与延期**

- 通知发布、已读跟踪与未读提醒、修订/撤回
- 个人/小组延期申请与审批，支持定时通知

**帮助手册**

- 登录后点击“帮助”可查看与角色对应的完整说明，文档由前端直接加载，浏览器可直接打印。手册源文件位于 [`web/src/modules/help/`](web/src/modules/help/)。

## 技术栈

| 端                            | 技术                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------- |
| 服务端 [`server/`](server/)   | Node.js 24 LTS、Express 5、better-sqlite3、Multer、ExcelJS、Sharp、bcryptjs、JWT |
| Web 前端 [`web/`](web/)       | Vue 3、Vite、Element Plus、Vue Router、Axios、hash-wasm                          |
| 业务规则                      | 集中在服务端；前端通过策略、试算与校验接口使用规则结果                           |
| 桌面端 [`deploy/desktop/`](deploy/desktop/) | Tauri 2 + Rust（教师端 / 学生端，Windows x64）                                   |
| 部署                          | Docker Compose、绿联 NAS 离线包                                                  |

工程结构如下。npm 工作区包括 `web/` 和 `server/`，桌面端单独安装依赖。

```
university-homework/
├── source/
│   ├── web/       # Vue 网页及前端测试
│   ├── server/    # Express API、按业务组织的服务端代码与 SQLite
│   ├── test/      # 前端、后端、浏览器与发布测试
│   └── deploy/    # 共用构建、发布脚本和服务镜像配置
│       ├── desktop/  # Tauri 桌面客户端及打包配置
│       └── nas/          # NAS 部署与更新代理
│           ├── from-source/  # 从源码构建镜像并启动
│           └── offline/      # 导入交付镜像并部署
├── docs/          # 项目实现文档
└── release/       # 已打包的安装程序及离线镜像
```

`source/web/src/` 采用业务模块优先的组织方式：`pages/` 放组合多个业务模块的完整页面，`modules/` 放独立业务功能，较大的模块按需设置 `components/`、`behaviors/`。`main.js`、`App.vue` 和 `page-routes.js` 保留在 `src/`，负责应用入口、整体布局及路由装配。

```text
web/
├── config/
├── src/
│   ├── pages/       # TchCourseview.vue、StuCourseview.vue
│   ├── modules/     # auth、course、assignment、submission、grading、notice、material、help
│   ├── shared/
│   │   ├── base/      # 请求、会话、时间、本地草稿
│   │   ├── ui/        # 列表、交互、富文本与内容展示、全局样式
│   │   ├── files/     # 浏览器上传、下载、预览与文件工具
│   │   └── business/  # 共用分组快照、截止延期、提交文件规则
│   ├── main.js
│   ├── App.vue
│   └── page-routes.js
├── index.html
└── package.json
```

前端保留 9 个业务模块。`course/members` 管理课程名单，`course/groups` 管理课程模板组。教师及学生课程综合页移至 `pages`，负责组合各业务模块。作业分组快照进入 `shared/business/groups`，截止展示和延期面板进入 `shared/business/deadline`，提交文件展示和下载参数进入 `shared/business/submission`，实际命名规则由后端提供。

依赖方向为 `pages → modules、shared`、`modules → 本模块、shared`；`shared` 不引用 `modules` 或 `pages`，业务模块之间不直接引用。现有 `check:shared-boundary` 检查这些约束以及前端不能引用服务端代码的边界，并由构建和测试命令调用。

`shared/base` 按 `api`、`session`、`time`、`draft` 组织；`shared/ui` 按 `list`、`interaction`、`content`、`styles` 组织；`shared/files` 按 `upload`、`download`、`preview`、`utils` 组织。各能力内部保留相关组件和逻辑，不强制增加层级。前端文件能力负责浏览器选择、传输和展示，本地草稿只暂存输入；权限、迟交等最终校验以及数据库和文件保存由后端负责。

服务端 `server/src/modules` 按身份、课程、作业、提交、批改、通知和资料组织为 7 个模块。学生名单与账号管理归入 `course/members`，课程分组归入 `course/groups`，延期接口归入 `assignment/extensions`。每个模块按需要保留路由、服务和查询，跨模块使用的提交保存、资料保存、授权、截止和成绩规则归入 `shared/business`。

服务端 `shared` 分为 `base`、`files`、`business`：基础能力直接平铺；文件能力按上传、存储、下载、预览与编辑器图片分组；业务共用能力文件少则平铺，提交和资料保留子目录。`database`、`runtime`、`index.js`、`config.js` 和 `buildInfo.js` 保留原位置，数据库、附件目录和配置解析方式保持不变。前后端均检查模块互引和 shared 反向依赖。

业务规则由后端统一执行：`GET /api/client-policy` 返回公开的输入限制和传输参数；`POST /api/courses/:id/grade-preview` 计算未保存的成绩预览和平均分配，不写入数据库；必答题使用结构化题目及答案传输，由后端兼容旧存储格式。`source/shared-rules` 已移除，前端不导入服务端代码。前端保留参数驱动的输入提示、展示安全处理、浏览器传输和本地草稿。

帮助文档统一放在 `web/src/modules/help/*.md`，由同目录的 `manual.js` 按身份加载，再交给 `HelpView.vue` 展示。登录帮助、章节导航和旧链接保持原有行为；后端不再注册 `/api/help*` 接口，Docker 与构建指纹随 Web 源码收集这些文档。前端文档变更需要重新构建 Web。

Web 工具配置集中在 [`web/config/`](web/config/)：Vite、ESLint、Prettier 配置及 Prettier 忽略规则。`src/`、`index.html` 和 `package.json` 保留在 `web/`，构建产物仍写入 `web/dist/`。开发、构建及预览命令均显式指定 Vite 配置；配置中的 `root` 根据配置文件位置固定到 `web/`，因此 `.env`、`public/`、输出目录保持原有位置。

在 `source/` 下运行 `npm run lint -w web`、`npm run format:check -w web`、`npm run format -w web` 或 `npm run check -w web`；也可在 `web/` 内省略 `-w web`。上级构建、Docker 和 CI 继续调用这些 npm 命令，无需另改入口。直接使用工具时需要传入 `--config config/vite.config.js` 或 `--config config/eslint.config.js`（在 `web/` 内运行）。ESLint 使用显式配置时，`files` 和 `ignores` 相对当前工作目录匹配，所以应从 `web/` 运行或使用工作区命令。

Prettier 通过 `web/package.json` 的 `prettier` 字段转向 `config/.prettierrc.json`，保留对源码的配置自动发现。忽略文件不会随此字段自动发现，CLI 必须使用 `--ignore-path config/.prettierignore`，已有格式化命令已包含该选项。忽略模式相对忽略文件的位置解析，迁移后为源码侧的 `.mimosa` 补充了 `../**/.mimosa/**`；`dist`、`node_modules` 仍按目录名忽略。

项目不附加 IDE 设置文件。迁移后请优先使用上述 npm 命令进行检查和格式化；裸运行 `eslint`、`vite` 或 `prettier --write .` 不会自动找到全部迁移后的配置。如需编辑器自动检查，请在个人 IDE 设置中指定 ESLint 配置和 Prettier 忽略文件路径。

## 本地开发

以下命令在 `source/` 下运行。

需要 Node.js 24.x（LTS），本地开发、测试与 Docker 构建统一使用这一主版本；版本文件见 `.nvmrc`。

切换 Node 主版本或更换操作系统／CPU 架构后，请在目标环境重新运行 `npm ci`，不要复制其他环境的 `node_modules`。`better-sqlite3` 是原生模块；若出现 `NODE_MODULE_VERSION` 不匹配，确认 `node -v` 为 24.x 后重新安装依赖，也可用 `npm rebuild better-sqlite3` 修复现有安装。安装完成后运行 `npm run check:runtime` 检查数据库模块能否加载。

```bash
npm ci
npm run dev
```

浏览器访问 `http://localhost:5173`。首次运行会自动创建数据库和教师账号：

- 教师：`teacher` / `123456`
- 新导入的学生默认密码为 `123456`

首次登录后请立即修改密码。

## 生产构建

```bash
npm run build
npm start
```

生产环境由 Express 同时提供 API 和 `web/dist` 静态页面，访问 `http://localhost:3000`（端口由 `PORT` 配置）。

Windows 桌面客户端构建需要 Node.js 24、Rust stable、Microsoft C++ Build Tools 和 WebView2；安装程序默认联网安装缺失的 WebView2 运行时。

桌面客户端构建：

```bash
npm ci --prefix deploy/desktop       # 首次构建先安装 Tauri CLI
npm run build:desktop:teacher        # 教师端 Windows x64
npm run build:desktop:student        # 学生端 Windows x64
```

安装桌面端后填写 NAS/服务器地址即可使用。

桌面端更新仅由“帮助 → 检查更新”触发，启动和运行期间不自动检查。Tauri 首次替换 Electron 客户端需手动卸载旧版并安装；后续版本支持签名更新。构建要求和签名密钥管理见 [Tauri 桌面端构建与更新](deploy/desktop/README.md)。

## Docker / 绿联 NAS 部署

1. 在 `source/` 下，将 `deploy/nas/from-source/.env.example` 复制为 `.env`，把 `JWT_SECRET` 改为至少 32 字节的随机字符串。生产环境漏配、过短或仍使用示例值时服务会拒绝启动。
2. 启动：

   ```bash
   docker compose --env-file .env -f deploy/nas/from-source/docker-compose.yml up -d --build
   ```

3. 访问 `http://NAS地址:34567`。

如果 HTTPS 由应用前方的一层反向代理终止，在 `.env` 中设置 `TRUST_PROXY_HOPS=1`；直接访问应用端口时保持 `0`。该值必须等于客户端到应用之间受信任的代理层数，否则登录限流可能把多个用户误判为同一地址，或信任伪造的转发地址。

### 环境变量

| 变量                        | 默认值                         | 说明                                                                     |
| --------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| `PORT`                      | `3000`                         | 服务监听端口                                                             |
| `JWT_SECRET`                | 无                             | JWT 签名密钥，生产环境必须为至少 32 字节的非示例值，否则拒绝启动         |
| `UPLOAD_MAX_MB`             | `1024`（Compose 配置为 `200`） | 作业单文件上限，教师可在 100M / 200M / 500M / 1G 中设置                  |
| `MATERIAL_UPLOAD_MAX_MB`    | `10240`                        | 课程资料单文件上限（10 GB）                                              |
| `UPLOAD_REQUEST_TIMEOUT_MS` | `7200000`                      | 服务端允许的上传请求时长（2 小时）                                       |
| `CSP_MODE`                  | `enforce`                      | CSP 强制执行；排查资源拦截时可暂设 `report-only`，排查完成后恢复         |
| `TRUST_PROXY_HOPS`          | `0`                            | 受信任的反向代理层数                                                     |
| `CORS_ORIGINS`              | 空（不限制）                   | 跨域白名单，逗号分隔的来源；同源部署无需设置，仅前端与服务端不同源时填写 |
| `DATA_DIR`                  | `./data`                       | 数据库目录（Docker 内为 `/app/data`）                                    |
| `UPLOAD_DIR`                | `./uploads`                    | 附件目录（Docker 内为 `/app/uploads`）                                   |
| `TZ`                        | —                              | 生产环境必须为 `Asia/Shanghai`，否则拒绝启动                             |

### 数据与备份

- 从源码构建的 Compose 继续挂载 `University_homework/data/` 和 `University_homework/uploads/`。本地开发默认使用 `source/server/data/` 和 `source/server/uploads/`。
- 备份前停止写入，保存数据库（含存在的 WAL/SHM 文件）、全部附件、配置及对应的镜像/代码版本。
- 数据库使用有版本的兼容迁移，升级前先备份；不要部分覆盖服务端或前端文件。
- NAS 改名升级、离线包导入等步骤见 [`web/src/modules/help/maintenance.md`](web/src/modules/help/maintenance.md)。旧容器需保持停止，不能让新旧服务同时写同一数据库。
- 正式暴露到公网前应配置 HTTPS，并关闭路由器公网管理入口。HTTP 不加密账号和文件内容，公网使用建议在 NAS 前配置 HTTPS 或 VPN。

## 学生名单模板

Excel 首行为表头，A 列为学号、B 列为姓名，从第二行开始读取。新学生默认密码 `123456`，已有学生账号会直接加入课程。

## 测试与验收

`npm test` 运行后端测试、前端静态检查及组件/工具测试。Tauri 桌面安装包按 [桌面端构建说明](deploy/desktop/README.md) 单独构建。真实浏览器测试单独运行，使用实际 Vue、Element Plus、文件输入、HTTP 上传、浏览器下载和独立数据库；不会修改业务源码或连接现有业务数据库。

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

浏览器测试覆盖个人/小组提交、预览图、教师批改、汇总行内改分、真实 Excel 下载、退回重交、断网草稿恢复和分片暂停续传。成绩舍入边界回归要求 2.55 分在页面与 Excel 中均为 2.6；源码已统一显示舍入口径。修复前的旧 1.6.0 构建存在显示差异，同版本重新构建的产物应以交付目录中的源码提交、构建记录和 SHA-256 清单区分。详见[浏览器测试说明](test/browser/README.md)及[历史测试与发布包核验报告](test/browser/AUDIT-2026-09-04.md)。

Docker 构建使用根目录 `package-lock.json` 和 `npm ci` 安装对应 workspace 的依赖。

发布验证分别运行 `npm test` 和 `npm run test:browser`；Tauri 安装包另按桌面端构建说明生成并写入发布清单。分片协议、完成幂等及资料文件关联由服务端测试负责，客户端响应丢失和暂停取消由前端分片测试负责，真实跨 8 MB 续传保留在浏览器层。

其他验收命令：

```sh
npm test
npm run build
node server/scripts/verify-large-upload.mjs
LOAD_STUDENTS=30 LOAD_FILE_MB=500 node server/scripts/verify-concurrent-upload.mjs
node server/scripts/verify-existing-migration.mjs server/data/homework.sqlite
```

大文件和并发验收均使用独立临时目录并在完成后清理；30 人、每人 500 MB 的并发测试需预留约 16 GiB 临时空间。它验证服务端并发写盘、流式指纹、回执和残留清理，但不能代替 NAS 真实网络测试。现有数据库校验通过只读备份在副本上迁移，不更改源数据库；首次运行无原数据库时略过副本验证。

## 安全要点

- 密码使用 bcrypt 哈希，JWT 默认 24 小时失效。
- 学生成绩与教师评语不会由学生接口返回；文件下载同时校验角色、课程成员资格和个人/小组归属。
- 上传文件流式落盘并在写入时同步计算指纹，不为去重再次完整读盘；前端不设固定超时。
- 局域网或公网 HTTP 页面也支持分片上传、断点续传和分片重试：浏览器没有 WebCrypto 时自动使用兼容哈希实现。
- 上传文件对教师显示并下载为“姓名_学号_提交时间.扩展名”，服务器内部文件名保持唯一；迟交状态单独记录，不再写入文件名。
- 提交时间与超时状态只按服务器时间计算。
- 学生退出课程后不再访问该课程历史资源。
- 不要把 `.env`、`data/`、`uploads/` 或备份提交到 GitHub。

## 维护文档

- 部署与维护：[`web/src/modules/help/maintenance.md`](web/src/modules/help/maintenance.md)
- 各功能使用说明：见 [`web/src/modules/help/`](web/src/modules/help/)（也可在应用内“帮助”页面查看）

### CSP 强制执行验收

应用及 Compose 默认启用 `CSP_MODE=enforce`。更新已有部署时，如旧 `.env` 显式设置了 `CSP_MODE=report-only`，应改为 `enforce` 后重建容器。登录页响应必须包含 `Content-Security-Policy`，不能仅有 `Content-Security-Policy-Report-Only`。强制模式限制行内脚本与外部脚本，不等同于第三方安全认证。

GitHub 的 Release validation 工作流运行全量测试、强制 CSP 浏览器验收及 Docker 构建。推送不会自动更新 NAS；NAS 更新和备份步骤见维护手册。
