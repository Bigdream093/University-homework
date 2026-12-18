# 010 · 部署与运行维护

部署和交付的操作步骤统一见 [部署操作手册](../../release/deploy/README.md)。本篇说明 Windows 与浏览器入口、NAS 运行、文件职责和验证边界。登录帮助和学生手册见 [011 帮助菜单](011-help.md)。

## 1. 模块功能

1. **业务部署**　NAS 从源码构建或从版本包导入镜像，运行同一套 Web 和 API。数据库、上传附件通过宿主目录持久化。
2. **双格式交付**　课程助手交付一个师生共用的 Windows x64 NSIS 安装包和一个独立浏览器 HTML。两种入口默认连接 `http://nas.local:12345`，登录后由服务器确定账号角色。
3. **Windows 能力**　Tauri 提供远程业务桥接、原生下载、系统凭据管理和内置更新。应用标识为 `com.kexu.courseassistant`，同标识的签名版本可以升级。
4. **独立发布**　网页、接口和应用内手册更新后发布 NAS。Windows 外壳、原生命令、安装器或更新器变化时单独发布客户端。浏览器入口文件有改动时单独生成 HTML。课程助手使用自己的版本与签名清单。
5. **运行维护**　服务启动时恢复未完成操作，运行中维护上传和存储。维护脚本支持存储审计、旧库迁移验证和隔离备份恢复。
6. **交付校验**　构建记录保存服务端及桌面端各自的版本和源码指纹。交付清单保存目标、文件、大小及 SHA-256，实际部署和升级结果另行验收。

## 2. 界面设计

| 页面或状态 | 显示与可用操作 |
| --- | --- |
| Windows 安装与开始菜单 | 只显示「课程助手」。首次打开使用默认地址，之后读取已保存地址。在软件顶部选择「服务器」→「修改服务器地址」。 |
| Windows 连接设置 | 提供「打开课程助手」「修改服务器地址」「恢复默认地址」。仅接受 HTTP 根地址。省略协议时补全 http://。校验或探测失败时保留原设置。NAS 不可达时仍能打开本地设置。 |
| 浏览器入口 | 打开 HTML 后在当前标签页直接进入固定 NAS 地址。入口本身不显示连接界面，也不读取或保存地址设置。 |
| 登录与下载 | Windows 通过系统凭据管理器记住账号和密码，支持清除、原生下载及本机下载记录。浏览器使用自己的下载记录。 |
| 客户端版本 | Windows 窗口菜单「帮助 → 关于课程助手」显示软件名称和版本号。仅学生端顶栏显示「帮助」。 |

![Windows 连接设置](../assets/screenshots/010-windows-setup.png)

品牌图标分别由 [Windows ICO](../../release/deploy/desktop/src-tauri/icons/course-assistant/icon.ico)、[连接设置 PNG](../../release/deploy/desktop/src-tauri/local-pages/course-assistant.png) 和 [Web SVG](../../source/_app/web/public/course-assistant.svg) 提供。Windows 连接设置构建时读取共用主题；浏览器入口不渲染界面。

## 3. 前端

```mermaid
flowchart TD
  S["Windows 本地设置"] -->|保存地址| T["Tauri 业务窗口"]
  T --> W["NAS 网页与角色入口"]
  L["浏览器 HTML"] --> W
  W -->|桌面能力检测| B["业务桥接"]
  M["Windows 原生帮助菜单"] --> B
```

| 文件 | 职责 |
| --- | --- |
| [setup.html](../../release/deploy/desktop/src-tauri/local-pages/setup.html)、[index.html](../../release/deploy/desktop/src-tauri/local-pages/index.html) | Windows 本地入口和设置页。调用 `get_settings`、`test_server`、`save_server` 读取、探测并保存地址。 |
| [launcher.html](../../release/deploy/desktop/local-browser/launcher.html)、[prepare-browser-release.cjs](../../release/deploy/desktop/scripts/prepare-browser-release.cjs) | 固定地址的浏览器跳转 HTML 和交付生成脚本，不读取 Windows 设置。 |
| [bridge.js](../../release/deploy/desktop/src-tauri/src/bridge.js)、[setup.json](../../release/deploy/desktop/src-tauri/capabilities/setup.json)、[remote-main.json](../../release/deploy/desktop/src-tauri/capabilities/remote-main.json) | 分别约束设置窗口和业务窗口的原生命令，提供凭据、下载和更新桥接。 |
| [LoginView.vue](../../source/001-identity/web/LoginView.vue)、[page-routes.js](../../source/_app/web/src/page-routes.js) | 登录和角色路由。Windows 已保存的密码以圆点占位，可直接登录。只有手动输入的密码可切换明文显示。 |
| [useDownload.js](../../source/_shared/web/shared/files/download/useDownload.js)、[DownloadHistory.vue](../../source/_shared/web/shared/files/download/DownloadHistory.vue) | 分发浏览器或 Windows 下载，展示本机下载记录和文件状态。 |

Windows 默认地址由 [server-default.txt](../../release/deploy/desktop/src-tauri/local-pages/server-default.txt) 提供，旧默认主机 nas.local 的 34567 和 12345 端口继续迁移，其他有效的自定义 HTTP 根地址保留。旧凭据不跨服务器复制。独立浏览器入口由 launcher.html 固定跳转至现有 NAS，不加载旧地址设置。

切换服务器后，Windows 导航到新服务器，用户在新站点重新登录。桥接按窗口和获准来源校验，凭据和任务按服务器来源隔离。下载记录还按账号隔离。找不到原文件时显示「文件已移动或删除」，保存位置不可访问时另行提示。资料下载统计见 [009 课程资料](009-materials.md)。

## 4. 后端

[2.0.1 随包配置](../../release/2.0.1/docker-compose.yml)只启动业务容器，Windows 安装包采用手动分发。[通用离线模板](../../release/deploy/nas/offline/docker-compose.yml)还启动 Nginx，需另备代理镜像、配置和更新目录。两种配置均占用宿主机 12345 端口，同一地址只选一种。

```mermaid
flowchart TD
  C["源码 Compose"] --> D["Dockerfile 与构建记录"]
  D --> A["Web/API 镜像"]
  P["2.0.1 随包 Compose"] -->|12345 直连| A
  O["通用离线模板"] --> A
  O --> N["Nginx 与更新目录"]
  N -->|代理请求| A
  A --> V["持久数据库和附件"]
```

| 位置 | 文件与职责 |
| --- | --- |
| Windows 外壳 | [main.rs](../../release/deploy/desktop/src-tauri/src/main.rs)、[download_history.rs](../../release/deploy/desktop/src-tauri/src/download_history.rs) 处理窗口来源、下载、凭据和更新。[tauri.conf.json](../../release/deploy/desktop/src-tauri/tauri.conf.json)、[Rust / Tauri 构建文件](../../release/deploy/desktop/src-tauri/) 声明依赖、应用标识、安装形式和更新公钥。 |
| Windows 交付 | [build-windows.cjs](../../release/deploy/desktop/scripts/build-windows.cjs) 生成本地主题和更新地址配置并调用构建，[prepare-tauri-release.cjs](../../release/deploy/desktop/scripts/prepare-tauri-release.cjs) 验签并整理安装包、浏览器入口和更新目录。 |
| NAS 源码部署 | [docker-compose.yml](../../release/deploy/nas/from-source/docker-compose.yml)、[Dockerfile](../../release/deploy/nas/from-source/Dockerfile)、[Dockerfile.dockerignore](../../release/deploy/nas/from-source/Dockerfile.dockerignore) 定义构建上下文、运行镜像、端口和数据挂载。 |
| NAS 离线部署 | [2.0.1 发布配置](../../release/2.0.1/docker-compose.yml) 将 12345 直接映射到 Node 服务。分片空闲检测由应用执行，无需另配代理。 |
| 版本与校验 | [check-runtime.cjs](../../release/deploy/check-runtime.cjs) 加载 SQLite 原生依赖，[build-info.cjs](../../release/deploy/build-info.cjs) 计算版本和源码指纹，[release-manifest.cjs](../../release/deploy/release-manifest.cjs) 生成并校验交付清单。 |
| 应用运行 | [server.js](../../source/_app/server/src/server.js)、[config.js](../../source/_app/server/src/config.js) 提供 Web、API 和 `/api/health`。[db.js](../../source/_app/server/src/database/db.js)、[migrations.js](../../source/_app/server/src/database/migrations.js)、[maintenance.js](../../source/_app/server/src/runtime/maintenance.js) 管理数据库、启动恢复和周期维护。 |

Windows 内置更新经桥接执行 `check_for_updates`，返回版本和说明。用户确认后由 `install_update` 检查未完成下载并校验安装包签名。可选的签名更新使用独立 HTTPS 地址。手动分发版不配置在线更新。NAS 业务地址仅支持 HTTP。

## 5. 操作指南

| 任务 | 操作入口 |
| --- | --- |
| 从源码启动 NAS 或用离线包升级 | [NAS 部署](../../release/deploy/README.md#nas-部署) |
| 构建 Windows 与浏览器入口、准备签名更新 | [Windows 与浏览器入口](../../release/deploy/README.md#windows-与浏览器入口) |
| 首次使用、改址或查看客户端版本 | [客户端使用](../../release/deploy/README.md#客户端使用) |
| 备份、恢复、迁移与运行检查 | [运行维护与备份](../../release/deploy/README.md#运行维护与备份) |
| 生成清单和执行验收 | [发布与验收](../../release/deploy/README.md#发布与验收) |

## 6. 测试

| 验证对象 | 文件或目录 | 核对内容 |
| --- | --- | --- |
| 部署专属自动化 | [release/deploy/test](../../release/deploy/test/) | 构建指纹、交付目标、SHA-256、浏览器入口、Tauri 桥接和窗口权限，以及桌面下载会话。 |
| 安装和升级 | [desk-native-smoke.cjs](../../release/deploy/test/desk-native-smoke.cjs)、[download_history.rs](../../release/deploy/desktop/src-tauri/src/download_history.rs) | 同一安装包的师生冒烟；文件移动或删除提示；用两份同标识已签名安装包验收真实升级。 |
| 数据维护 | [verify-backup-restore.mjs](../../source/_app/server/scripts/verify-backup-restore.mjs)、[verify-existing-migration.mjs](../../source/_app/server/scripts/verify-existing-migration.mjs) | 在隔离目录或数据库副本中核对成绩、评语、回执、附件哈希、外键和旧库迁移。 |
| Web 与业务回归 | [浏览器测试说明](../../source/_app/test/browser/README.md)、[001 账号与身份](001-Identity.md)、[009 课程资料](009-materials.md)、[011 帮助菜单](011-help.md) | 登录与凭据、下载统计、帮助页面。仅发布 NAS 时，可用同一 Windows 安装包和浏览器入口核对业务页面更新。 |

[返回文档目录](../README.md) · [部署操作手册](../../release/deploy/README.md)

## 分片并发验收

在 `source` 目录下使用 PowerShell 运行以下命令。脚本创建临时数据库和上传目录，结束后自动清理。测试会真实写盘，请按剩余空间调整人数和文件大小。

```powershell
$env:LOAD_CHUNKED='1'
$env:LOAD_STUDENTS='40'
$env:LOAD_FILE_MB='16'
node _app/server/scripts/verify-concurrent-upload.mjs
```

每人重放一个已确认分片，核对偏移、最终文件大小、提交数、回执数及临时文件残留。单文件 500 MiB 和 1 GiB 验收分别将人数改为 1，大小设为 500 和 1024。本机结果只能说明当前环境下的表现。

## 分片上传排查

新版应用默认连续 60 秒未收到分片数据才终止接收。可通过容器环境变量 `UPLOAD_CHUNK_IDLE_MS` 调整，单位为毫秒，默认 60000。保持全局 `UPLOAD_REQUEST_TIMEOUT_MS=7200000`，不要用全局请求时限控制单片停滞。现有镜像须先更新应用代码才有此功能。

在挂载的数据目录下查看 `logs/upload-YYYY-MM-DD.jsonl`。日期按 UTC 划分，每日首次写入时清理超过 30 个日历日的上传日志。按 actor、session、fileId 和 requestId 关联同次操作，先看写锁冲突、接收超时或连接中断，再查会话是否被替换、取消或完成。中断时客户端可能只看到连接关闭。日志不记录答案、文件内容或令牌。
