# 010 · 配置、部署、运行维护与备份

这个模块负责构建部署、桌面连接与更新，以及服务器运行维护和备份验证。下面只说明**每个文件负责什么，以及这些文件怎样配合**。

返回文档目录 · 查找文件职责

## 1. 模块能做什么

1. **阅读部署和维护说明**：师生按身份打开帮助章节，教师可读取更新、NAS 部署和备份说明。
2. **检查环境和构建网页服务**：维护者检查运行环境、源码依赖边界，构建 Web 并生成构建信息。
3. **部署、启动和检查服务**：通过容器配置运行网页与 API，挂载持久数据，并检查健康状态。
4. **设置桌面服务器地址**：在桌面设置页探测并保存服务器地址，再打开远程业务网页。
5. **构建桌面安装包和准备更新**：分别构建教师与学生安装程序，核验签名并整理角色更新目录。
6. **生成和校验交付清单**：维护者记录交付文件的大小、哈希、版本和目标，并核查发布内容。
7. **恢复运行状态和执行后台维护**：服务启动时恢复未完成操作，运行期间发布到期通知并处理上传与存储维护。
8. **审计、迁移和清理存储文件**：维护者检查文件引用与遗留路径，按明确选项迁移、隔离或清理文件。
9. **运行隔离备份恢复和专项验证**：维护者用独立脚本验证数据库与附件恢复，也可执行迁移、上传和性能检查。

这些操作分别由网页、桌面原生代码和维护脚本完成。生产环境的定时备份或管理页面备份恢复尚未提供；这里的备份恢复指独立脚本中的隔离演练。账号凭据操作见 001，资料下载见 009，部署目录、构建入口和更新文件关系见 012。

## 2. 界面与文件

### 维护说明入口

![维护说明入口](../assets/screenshots/help-maintenance.png)

**HelpView.vue** 显示帮助目录和正文，**manual.js** 按师生身份加载 Markdown 章节，维护说明来自 **maintenance.md**。这里展示的是说明文档；构建、部署、审计和备份演练由维护者在相应环境执行。桌面服务器地址通过独立的 **setup.html** 设置。

## 3. 前端有哪些文件

这一部分包括网页启动配置、帮助入口和桌面网页桥接。构建配置由工具读取，帮助组件由浏览器运行，地址设置页由桌面窗口加载。

### 文件关系图

按运行位置看：**网页入口 → 网页构建；帮助页面 → Markdown；桌面入口 → 地址设置或远程网页。** 箭头表示加载、构建或原生命令调用。

```mermaid
flowchart TD
  P["package.json（前端命令）"] --> V["vite.config.js：构建网页"]
  V --> W["index.html → main.js：网页启动"]
  H["HelpView.vue：帮助页面"] -->|"loadHelpChapters"| M["manual.js：选择帮助章节"]
  M --> D["maintenance.md 等 Markdown：说明内容"]
  E["index.html（桌面入口）"] --> S["setup.html：设置服务器地址"]
  S -->|"test_server / save_server"| N["main.rs：探测、保存并打开地址"]
  N --> R["远程业务网页"]
  R --> B["bridge.js：凭据、下载和更新调用"]
  B --> N
```

**帮助内容随前端构建加载，没有独立帮助 API；setup.html 管服务器地址，bridge.js 连接业务网页和桌面能力。** 前端检查与格式配置只影响开发构建过程。

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| index.html（网页宿主） | 提供挂载节点、网页元数据与 main.js 模块入口。 |
| package.json（前端命令） | 列出 Vue/Vite/编辑器等依赖、开发/构建/lint/格式命令，并指向 Prettier 配置。 |
| vite.config.js | 启用 Vue/组件插件，固定 root 到 web，设置开发 API 代理和 dist 输出。 |
| eslint.config.js（前端检查） | 配置 JavaScript/Vue 语法规则、浏览器/Node 全局与格式兼容，忽略产物目录。 |
| .prettierrc.json | 定义缩进、引号、分号等格式化风格。 |
| .prettierignore | 排除依赖、构建结果与本地工具缓存，防止格式命令改动生成文件。 |
| bridge.js | 把受支持的原生命令和事件暴露给业务网页，提供凭据、下载、地址和更新调用。 |
| index.html（桌面入口） | 提供桌面初始入口与加载过渡。 |
| setup.html | 输入、探测和保存服务器地址，展示连接状态。 |
| HelpView.vue | 显示师生帮助目录、章节正文与加载失败重试。 |
| manual.js | 按角色选择章节，通过 Vite 加载 Markdown 原文。 |
| maintenance.md | 提供更新、NAS 部署与备份操作说明。 |

### 前端与桌面调用契约

- `loadHelpChapters({ role, login })` 读取对应帮助章节，返回包含正文 `body` 的章节列表。资源加载失败时页面显示错误并可重试。
- 桌面设置页调用 `test_server` 或 `save_server`，入参为 `{ input }`，成功返回 `{ ok, serverUrl }`。失败由设置页显示原因。

## 4. 后端有哪些文件

这一部分包括服务器入口、配置与数据库、后台维护，以及构建部署和桌面原生文件。独立脚本由维护者主动运行，不是网页业务接口。

### 文件关系图

按执行入口看：**服务启动 → 配置、数据库和恢复维护；维护命令 → 构建发布或审计验证；桌面构建 → 配置和原生入口。** 不同入口不会由一次网页操作全部触发。

```mermaid
flowchart TD
  I["server.js：服务启动"] --> C["config.js / buildInfo.js：配置与构建信息"]
  I --> L["instanceLease.js：数据目录实例租约"]
  I --> D["db.js → schema.js / migrations.js：数据库"]
  I -->|"recoverApplicationState"| M["maintenance.js：启动恢复和周期任务"]
  M --> S["存储服务 / 上传会话 / 请求操作 / 通知服务"]
  P["package.json：维护命令"] -->|"npm 构建与校验命令"| B["check-runtime / build-info / release-manifest<br/>环境、构建和交付检查"]
  P --> A["server/scripts：审计、迁移和隔离验证"]
  B --> K["Dockerfile / Compose / Nginx：部署配置"]
  T["桌面 package.json / Cargo.toml / Tauri 配置"] --> N["main.rs：窗口和原生能力"]
  T --> R["prepare-tauri-release.cjs：整理更新产物"]
```

**server.js 装配在线服务，maintenance.js 恢复并维护运行状态，独立脚本负责主动检查与验证。** 构建工具生成交付物，部署配置运行服务，桌面原生代码管理本机能力。

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| server.js | 配置 Express、安全/跨域/JSON、业务路由、公开策略和健康接口、Web 静态页、统一显示字段和错误出口。 |
| config.js | 读取环境变量，校验生产密钥/时区及大小时限，确定端口、数据、附件、Web 和跨域配置。 |
| buildInfo.js | 读取项目版本及可选 build-info.json，核对版本和源码哈希，导出健康接口可展示的信息。 |
| db.js | 打开 SQLite、启用外键/WAL、创建基本业务表、初始化教师与运行迁移，导出数据库连接。 |
| schema.js | 检查表/字段存在性，按固定字段定义补列，避免重复迁移。 |
| migrations.js | 按版本扩展历史、快照、图片、未交记零、幂等及存储等结构，兼容旧数据并记录已完成迁移。 |
| sql.js | 按列表长度生成占位符，帮助使用绑定参数批量读取 ID。 |
| instanceLease.js | 以数据目录锁/租约检查是否已有活跃进程使用同一数据，返回退出释放函数。 |
| maintenance.js | 恢复幂等/上传状态、迁移存储键和执行清理；每 30 秒发布到期通知/维护上传，每小时处理隔离等。 |
| service.js（存储维护） | 文件转正、受引用保护的清理队列、旧路径迁移、孤儿隔离与到期清除，裁剪运营记录。 |
| paths.js | 把上传根内路径转为相对键，规范化并还原受控路径，拒绝越出上传目录的路径。 |
| filename.js | 使用随机或受限标识及安全后缀生成磁盘文件名，隔离用户提交的目录片段。 |
| stagedFiles.js | 从源文件、预览图及缩略图对象收集实际路径并去重。 |
| package.json（后端命令） | 列出 Express、SQLite、Excel、图片等依赖及启动/lint/测试命令。 |
| eslint.config.js（后端检查） | 设置服务端 JavaScript 检查规则与 Node 全局。 |
| benchmark-student-stats.mjs | 构造隔离名单/作业，比较旧 SQL 与当前名单统计的结果和性能。 |
| student-stats-baseline.mjs | 保存旧名单统计 SQL 常量，供性能对照。 |
| preview.mjs | 构造示例师生、课程与作业，启动本机隔离预览服务。 |
| storage-audit.mjs | 报告引用/待清理/隔离数量；可显式隔离孤儿或清除满 30 天隔离文件。 |
| storage-path-migrate.mjs | 旧机器数据库迁移后，把已知旧根下绝对路径转换为新上传根内相对键。 |
| verify-backup-restore.mjs | 生成临时提交与评分，备份 SQLite/附件，再由新进程验证成绩、回执、哈希和外键。 |
| verify-concurrent-upload.mjs | 模拟多人并发上传，检查成功提交/回执、失败数、暂存残留与响应性能。 |
| verify-existing-migration.mjs | 只读打开指定旧库，备份副本后连续启动迁移两次，比较记录数量及外键。 |
| verify-large-upload.mjs | 构造并上传 1 GiB 文件，检查大文件接收、下载和结果。 |
| package.json（工作区命令） | 声明 server/web 工作区，串联开发、构建、测试、浏览器和发布/备份命令。 |
| .nvmrc | 固定项目使用 Node 24 主版本。 |
| check-runtime.cjs | 核对 Node 主版本并尝试加载 better-sqlite3、执行内存查询。 |
| check-shared-boundary.cjs | 扫描前后端导入关系，禁止业务模块互引、shared 反向引用页面/模块和前端导入后端源码。 |
| build-info.cjs | 收集服务端/Web 或桌面源码，计算 SHA-256、版本及时间并生成构建记录。 |
| release-manifest.cjs | 扫描交付物大小/哈希/组件版本，生成清单和校验和，拒绝私有运行内容及清单不一致。 |
| Dockerfile | 分阶段构建 Web、安装生产依赖，组装由 Express 托管 Web 的 Node 镜像。 |
| docker-compose.yml（源码部署） | 设置应用端口、环境和数据/附件挂载，按 Dockerfile 构建并运行服务。 |
| docker-compose.yml（NAS 部署） | 使用交付镜像，配置业务服务、Nginx、健康检查与持久卷。 |
| nginx.conf | 转发 Web/API 请求，配置更新文件静态入口和相关请求处理。 |
| nginx-update.conf | 提供客户端更新文件所需的 Nginx 静态服务配置。 |
| verify.cjs | 检查历史 NAS 1.8.5 发布包和 Electron 更新材料。 |
| package.json（桌面命令） | 定义教师/学生 Tauri 构建、发布准备与桌面依赖命令。 |
| Cargo.toml | 声明 Tauri、更新/下载/凭据等 Rust 包及构建设置。 |
| tauri.conf.json | 设置应用资源、窗口、打包和更新等基础配置。 |
| tauri.teacher.conf.json | 设置教师端身份、应用名称/标识和角色更新相关差异。 |
| tauri.student.conf.json | 设置学生端身份、应用名称/标识和角色更新相关差异。 |
| main.rs | 创建设置/业务窗口，检查来源，管理地址、系统凭据、本机下载任务、外部链接与手动更新。 |
| setup.json | 限制本地设置窗口可访问的 Tauri 能力。 |
| remote-main.json | 声明远程业务窗口可使用的桌面能力范围。 |
| prepare-tauri-release.cjs | 校验安装包/签名/版本，整理教师学生更新目录、latest.json 与发布清单，核对可选原生验证记录。 |
| validate-release.yml | 编排运行环境、测试、构建及发布校验步骤。 |
| build-dmg.yml | 定义 macOS 构建流程，但仍依赖待提供的 build:student:mac 命令。 |

### 运行与维护入口契约

- `GET /api/health` 返回 `ok`、`version`、`build`、`timezone` 和 `tz_configured`，用于部署后核对运行版本与时区。
- `recoverApplicationState()` 在启动时恢复请求、上传和存储状态。`startBackgroundMaintenance()` 启动周期任务，各定时回调的失败写入日志。
- `npm run release:manifest -- <目录>` 生成 `release-manifest.json` 和 `SHA256SUMS.txt`，`--check` 核验现有交付物，失败退出码为 `1`。

## 5. 一次操作怎样经过这些文件

### 阅读部署和维护说明

1. **HelpView.vue** 根据当前身份和帮助入口调用 **manual.js**，后者选择对应目录，使用 Vite 的 Markdown 资源加载方式读取章节。 `loadHelpChapters({ role, login })` 返回含 `body` 的章节列表。缺少章节资源或读取失败时进入页面的重试流程。
2. 教师维护章节来自 **maintenance.md**，正文在网页中显示；没有单独请求帮助正文的后端业务接口。
3. 加载失败在页面重试，维护者依据章节说明在实际环境执行操作。阅读说明本身不会启动部署、备份或修改数据库。

```mermaid
flowchart TD
  N1["HelpView.vue：按身份打开帮助"]
  N2["manual.js：选择师生章节"]
  N3["加载 maintenance.md 等前端 Markdown 资源"]
  N4["HelpView.vue：显示正文或重试入口"]
  N1 -->|"loadHelpChapters"| N2
  N2 --> N3
  N3 -->|"返回章节 body"| N4
```

### 检查环境和构建网页服务

1. **package.json（工作区命令）** 串联 server 和 web；**.nvmrc** 固定 Node.js 24，**check-runtime.cjs** 检查主版本并尝试加载 SQLite 原生依赖，使用内存数据库验证。
2. 构建先运行 **check-shared-boundary.cjs**，检查业务模块互引、shared 反向引用页面或模块、前端导入后端源码等违规，再由前端命令与 **vite.config.js** 构建 Web。ESLint 与 Prettier 配置分别服务检查和格式命令。
3. **build-info.cjs** 收集源码，计算 SHA-256、文件数、版本和时间，生成构建信息；**buildInfo.js** 在运行时读取并供健康接口展示。服务端和桌面分别从各自 package.json 读取版本，版本可独立变化。
4. 环境或边界检查失败需要修正后重新运行；构建成功只说明产物生成，实际部署和桌面安装包需走各自流程。 从 `source/` 调用 `npm run check:runtime` 检查环境，再用 `npm run build` 执行依赖边界检查、Web 构建和 `build:info`。失败时命令报错并停止。

```mermaid
flowchart TD
  N1["package.json：运行环境检查或构建命令"]
  N2["check-runtime.cjs：核对 Node 和 SQLite<br/>check-shared-boundary.cjs：检查依赖边界"]
  N3["前端 package.json → vite.config.js：生成 Web 产物"]
  N4["build-info.cjs：生成版本、源码哈希和时间记录"]
  N5["buildInfo.js：运行时读取构建信息"]
  N1 -->|"npm run check:runtime"| N2
  N2 --> N3
  N3 -->|"npm run build · build:info"| N4
  N4 --> N5
```

### 部署、启动和检查服务

1. **Dockerfile** 分阶段构建 Web、安装生产依赖，最终由 **server.js** 运行 Express 并托管网页；数据和上传目录分别挂到 **/app/data** 与 **/app/uploads**。
2. 源码 **docker-compose.yml** 配置端口和挂载，宿主 34567 对应容器 3000；NAS 配置使用交付镜像、健康检查和 Nginx，代理业务并提供更新文件。**nginx-update.conf** 对应独立更新目录服务。
3. **config.js** 读取端口、目录、跨域、大小及时限，生产环境要求北京时间和至少 32 字节的非示例 JWT 密钥；**db.js** 打开 SQLite、启用外键和 WAL，调用 **schema.js** 与 **migrations.js** 初始化或迁移。

   升级到移除旧版提问与回复功能的版本时，数据库迁移会一次性清除历史提问、回复、公开摘要和可见性事件。迁移在事务中执行，完成后会记录版本。
4. 非测试启动先获取数据目录实例租约，再恢复状态、启动维护并监听请求；健康接口返回版本、构建信息和时区状态。关闭服务时释放租约，健康异常时对照配置与日志排查。 健康接口 `GET /api/health` 返回 `ok`、`version`、`build`、`timezone`、`tz_configured`，以响应核对实际运行版本。

```mermaid
flowchart TD
  N1["Dockerfile：生成含 Web 与服务端的镜像"]
  N2["Compose / Nginx：配置端口、代理和持久卷"]
  N3["server.js / config.js：检查配置并装配服务"]
  N4["db.js / migrations.js 与 instanceLease.js：准备数据运行环境"]
  N5["恢复维护后监听 → 健康接口展示构建和时区状态"]
  N1 --> N2
  N2 --> N3
  N3 --> N4
  N4 -->|"GET /api/health"| N5
```

### 设置桌面服务器地址

1. 桌面入口加载 **setup.html**，用户输入服务器地址并执行探测或保存，调用 **main.rs** 对应原生命令。 两条命令都接收 `{ input }`，成功返回 `{ ok, serverUrl }`。`save_server` 保存已验证的地址，地址无效或连接失败时由设置页显示错误。
2. **main.rs** 规范化地址，检查来源和连接结果，保存本机设置后打开业务窗口；业务页面来自服务器，课程数据库仍由服务器持有。
3. **bridge.js** 向受支持的业务页面提供凭据、下载、外部链接和更新命令，**setup.json**、**remote-main.json** 与原生来源检查共同约束能力。
4. 连接失败时设置页显示原因，用户可修改地址再试；成功后进入远程登录和课程界面。

```mermaid
flowchart TD
  N1["桌面 index.html → setup.html：输入服务器地址"]
  N2["main.rs：规范化并探测地址"]
  N3["保存本机设置 → 创建远程业务窗口"]
  N4["业务网页通过 bridge.js 调用获准的原生能力"]
  N5["显示远程登录页面或连接失败提示"]
  N1 -->|"test_server / save_server"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"serverUrl 或连接错误"| N5
```

### 构建桌面安装包和准备更新

1. **package.json（桌面命令）** 调用 Tauri 2 构建，合并 **tauri.conf.json** 与教师或学生角色配置；**Cargo.toml** 声明 Rust 依赖，**main.rs** 提供窗口、凭据、下载和手动更新能力，当前 Windows 配置生成 NSIS 安装程序。
2. **prepare-tauri-release.cjs** 读取安装包与签名，核对更新公钥、签名和版本，再生成教师与学生更新目录及 **latest.json**，并更新发布清单。 在 `source/deploy/desktop/` 运行 `npm run prepare:release`。角色清单包含 `version` 与 `platforms.windows-x86_64` 下的 `url`、`signature`，签名或版本校验失败时脚本报错。
3. 若提供原生验证记录，脚本核对安装包哈希和验证字段；交付清单的验证状态以输入记录和校验结果为准。桌面手动检查更新由 **bridge.js → main.rs** 调用 Tauri updater，使用角色对应的更新地址和公钥。
4. 当前 macOS 工作流仍依赖尚未提供的 **build:student:mac**，历史 NAS **verify.cjs** 检查的是 1.8.5 Electron 发布包，不能代替当前 Tauri 安装包验证。

```mermaid
flowchart TD
  N1["桌面 package.json / Cargo.toml / 角色 Tauri 配置"]
  N2["构建教师或学生 Windows 安装包及签名"]
  N3["prepare-tauri-release.cjs：校验公钥、签名、版本和可选验证记录"]
  N4["生成角色更新目录、latest.json 和发布清单"]
  N5["bridge.js → main.rs：用户手动检查角色更新"]
  N1 --> N2
  N2 -->|"npm run prepare:release"| N3
  N3 --> N4
  N4 -->|"latest.json · 角色更新"| N5
```

### 生成和校验交付清单

1. **release-manifest.cjs** 按指定发布目录扫描交付物，记录大小、SHA-256、组件版本和目标，生成清单与校验和，或按已有清单进行核对。 命令接收交付目录，可用 `--targets=...` 指定目标。生成 `release-manifest.json` 和 `SHA256SUMS.txt`，追加 `--check` 时只校验，失败退出码为 `1`。
2. 脚本拒绝运行数据库、真实环境文件、附件等私有运行内容混入交付目录，也拒绝文件与清单不一致；它不执行在线部署。
3. **validate-release.yml** 编排环境检查、测试、构建和发布校验，桌面发布准备也更新对应清单。通过与否应以实际运行输出为准。

```mermaid
flowchart TD
  N1["维护者指定交付目录"]
  N2["release-manifest.cjs：扫描文件并计算大小和 SHA-256"]
  N3["检查组件版本、目标与私有运行内容"]
  N4["生成清单和校验和，或核对现有清单"]
  N5["validate-release.yml：在发布检查流程中调用校验"]
  N1 -->|"npm run release:manifest"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"--check 校验"| N5
```

### 恢复运行状态和执行后台维护

1. **server.js** 在非测试启动时调用 **maintenance.js** 的启动恢复，恢复请求操作、上传会话及存储状态，并处理旧存储键、清理任务、孤儿隔离和运营记录。 启动阶段调用 `recoverApplicationState()`，随后调用 `startBackgroundMaintenance()` 安排周期任务。周期任务失败时写入日志，后续周期继续尝试。
2. **requestTracking.js** 恢复普通请求结果，**uploadSessions.js** 恢复和清理上传会话，**service.js（存储维护）** 执行受引用保护的文件处理。
3. **maintenance.js** 启动 30 秒例行任务和每小时存储任务，并立即尝试发布到期通知；通知业务由 **service.js（通知与阅读）** 执行。失败记录日志，后续周期继续处理。
4. 这些步骤是进程内恢复和维护入口，不是第二套网页管理接口，也不代替持久目录备份。

```mermaid
flowchart TD
  N1["server.js：非测试启动并取得实例租约"]
  N2["maintenance.js：recoverApplicationState 恢复运行状态"]
  N3["requestTracking.js / 上传会话服务 / 存储维护服务：分别恢复"]
  N4["maintenance.js：建立 30 秒和每小时维护任务"]
  N5["到期通知发布、会话过期和存储清理；失败记录日志"]
  N1 -->|"recoverApplicationState"| N2
  N2 --> N3
  N3 -->|"startBackgroundMaintenance"| N4
  N4 --> N5
```

### 审计、迁移和清理存储文件

1. **storage-audit.mjs** 默认报告引用、待清理和隔离数量；显式选项才隔离孤儿或清除保留满 30 天的隔离文件。**storage-path-migrate.mjs** 默认预演，写入前要求满足备份确认参数。 审计支持 `--report`、`--quarantine`、`--purge-after-30-days`，返回审计或处理结果。路径迁移实际写入需同时传 `--execute` 和 `--confirm-backup`，缺少确认参数时退出码为 `1`。
2. **service.js（存储维护）** 处理正式文件转正、旧路径迁移、清理队列、孤儿隔离和运营记录裁剪。删除或覆盖业务先登记清理意图，处理前再次检查文件是否仍被引用。
3. **paths.js** 规范化相对存储键并限制在上传根内，**filename.js** 生成安全文件名，**stagedFiles.js** 收集并去重待处理路径。孤儿先隔离，保留期满且未恢复引用后再清除。
4. 独立脚本输出审计或执行结果，运行维护也复用相同服务。裁剪运营记录不会把课程成绩和提交历史作为清理对象。

```mermaid
flowchart TD
  N1["storage-audit.mjs / storage-path-migrate.mjs：读取指定环境"]
  N2["默认报告或预演 → 显式参数启用变更"]
  N3["service.js（存储维护）：检查引用与清理任务"]
  N4["paths.js / filename.js / stagedFiles.js：约束并整理文件路径"]
  N5["迁移相对键、隔离孤儿或清理到期文件 → 输出结果"]
  N1 -->|"--report / --execute"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"输出审计或迁移结果"| N5
```

### 运行隔离备份恢复和专项验证

1. **verify-backup-restore.mjs** 创建临时数据、课程、提交及评分，使用 SQLite 备份 API 生成数据库副本并复制附件，在另一个目录用新进程启动恢复。 从 `source/` 执行 `npm run verify:backup`。断言成绩、回执、文件散列及外键完整性，校验失败时命令报错。
2. 脚本核对成绩、评语、回执、原文件哈希及外键完整性，全部通过才报告恢复成功，结束后清理临时目录；这不是生产定时备份，也没有对应的网页恢复按钮。
3. **verify-existing-migration.mjs** 对指定旧库先备份副本再连续迁移两次；**verify-concurrent-upload.mjs** 检查并发提交、回执、残留和响应；**verify-large-upload.mjs** 检查 1 GiB 上传和下载。各项需要分别运行，不能由一次构建推断通过。
4. **benchmark-student-stats.mjs** 与 **student-stats-baseline.mjs** 比较隔离名单查询的结果和性能；**preview.mjs** 提供隔离示例服务。执行后以当次输出记录结果。

```mermaid
flowchart TD
  N1["维护者运行 verify-backup-restore.mjs"]
  N2["构造隔离课程、提交和评分"]
  N3["SQLite 备份数据库 + 复制附件"]
  N4["新目录、新进程恢复并核对成绩、回执、哈希和外键"]
  N5["全部通过才报告成功 → 清理临时目录<br/>其他专项验证分别运行并记录结果"]
  N1 -->|"npm run verify:backup"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"核验通过才报告成功"| N5
```

## 6. 想改功能，先看哪个文件

| 想改的内容 | 先看这些文件 |
| --- | --- |
| 阅读部署和维护说明的界面、规则或处理过程 | HelpView.vue、manual.js、maintenance.md |
| 检查环境和构建网页服务的界面、规则或处理过程 | package.json（工作区命令）、check-runtime.cjs、check-shared-boundary.cjs、vite.config.js、build-info.cjs |
| 部署、启动和检查服务的界面、规则或处理过程 | Dockerfile、docker-compose.yml、nginx.conf、config.js、server.js、db.js、instanceLease.js |
| 设置桌面服务器地址的界面、规则或处理过程 | setup.html、main.rs、bridge.js、setup.json、remote-main.json |
| 构建桌面安装包和准备更新的界面、规则或处理过程 | package.json（桌面命令）、Cargo.toml、tauri.conf.json、tauri.teacher.conf.json、tauri.student.conf.json、prepare-tauri-release.cjs、main.rs |
| 生成和校验交付清单的界面、规则或处理过程 | release-manifest.cjs、prepare-tauri-release.cjs、validate-release.yml |
| 恢复运行状态和执行后台维护的界面、规则或处理过程 | server.js、maintenance.js、requestTracking.js、uploadSessions.js、service.js（存储维护） |
| 审计、迁移和清理存储文件的界面、规则或处理过程 | storage-audit.mjs、storage-path-migrate.mjs、service.js（存储维护）、paths.js、filename.js、stagedFiles.js |
| 运行隔离备份恢复和专项验证的界面、规则或处理过程 | verify-backup-restore.mjs、verify-existing-migration.mjs、verify-concurrent-upload.mjs、verify-large-upload.mjs、benchmark-student-stats.mjs |

---

返回文档目录 · 查找文件职责
