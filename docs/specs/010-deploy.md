# 010 · 部署与运行维护

部署和交付的操作步骤统一见 [部署操作手册](../../release/deploy/README.md)。本篇说明 Windows 与浏览器入口、NAS 运行、文件职责和验证边界。应用内师生手册见 [011 帮助菜单](011-help.md)。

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
| Windows 安装与开始菜单 | 显示「课程助手」和「课程助手连接设置」。首次打开使用默认地址，之后读取已保存地址。 |
| Windows 连接设置 | 提供「打开课程助手」「修改服务器地址」「恢复默认地址」。校验并探测新地址失败时保留原设置。NAS 不可达时仍能打开本地设置。 |
| 浏览器入口 | 提供同样三个操作。即使本地 HTML 无法持久化设置，也可以使用当次填写的地址打开网页。 |
| 登录与下载 | Windows 提供系统保存和清除凭据、原生下载任务及本机下载记录。浏览器使用自己的下载记录。 |
| 客户端更新 | Windows 窗口原生菜单「帮助 → 检查客户端更新」显示版本和说明，确认后安装。应用顶栏「帮助」显示师生手册。 |

| Windows 连接设置 | 独立浏览器入口 |
| --- | --- |
| ![Windows 连接设置](../assets/screenshots/010-windows-setup.png) | ![独立浏览器入口](../assets/screenshots/010-browser-entry.png) |

品牌图标分别由 [Windows ICO](../../release/deploy/desktop/src-tauri/icons/course-assistant/icon.ico)、[连接设置 PNG](../../release/deploy/desktop/src-tauri/local-pages/course-assistant.png) 和 [Web SVG](../../source/_app/web/public/course-assistant.svg) 提供。两种入口构建时读取共用主题。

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
| [launcher.html](../../release/deploy/desktop/local-browser/launcher.html)、[prepare-browser-release.cjs](../../release/deploy/desktop/scripts/prepare-browser-release.cjs) | 浏览器入口和构建脚本，内嵌主题、图标与默认地址。 |
| [bridge.js](../../release/deploy/desktop/src-tauri/src/bridge.js)、[setup.json](../../release/deploy/desktop/src-tauri/capabilities/setup.json)、[remote-main.json](../../release/deploy/desktop/src-tauri/capabilities/remote-main.json) | 分别约束设置窗口和业务窗口的原生命令，提供凭据、下载和更新桥接。 |
| [LoginView.vue](../../source/001-identity/web/LoginView.vue)、[page-routes.js](../../source/_app/web/src/page-routes.js) | 登录和角色路由。桌面凭据可用时显示记住与清除选项。 |
| [useDownload.js](../../source/_shared/web/shared/files/download/useDownload.js)、[DownloadHistory.vue](../../source/_shared/web/shared/files/download/DownloadHistory.vue) | 分发浏览器或 Windows 下载，展示本机下载记录和文件状态。 |

切换服务器后，Windows 重建业务窗口，用户在新站点重新登录。桥接按窗口和获准来源校验，凭据和任务按服务器来源隔离。下载记录还按账号隔离。找不到原文件时显示「文件已移动或删除」，保存位置不可访问时另行提示。资料下载统计见 [009 课程资料](009-materials.md)。

## 4. 后端

```mermaid
flowchart TD
  C["源码 Compose"] --> D["Dockerfile 与构建记录"]
  D --> A["Web/API 镜像"]
  O["离线 Compose"] --> A
  O --> N["Nginx 与更新目录"]
  N -->|代理请求| A
  A --> V["持久数据库和附件"]
```

| 位置 | 文件与职责 |
| --- | --- |
| Windows 外壳 | [main.rs](../../release/deploy/desktop/src-tauri/src/main.rs)、[download_history.rs](../../release/deploy/desktop/src-tauri/src/download_history.rs) 处理窗口来源、下载、凭据和更新。[tauri.conf.json](../../release/deploy/desktop/src-tauri/tauri.conf.json)、[Rust / Tauri 构建文件](../../release/deploy/desktop/src-tauri/) 声明依赖、应用标识、安装形式和更新公钥。 |
| Windows 交付 | [build-windows.cjs](../../release/deploy/desktop/scripts/build-windows.cjs) 生成本地主题和更新地址配置并调用构建，[prepare-tauri-release.cjs](../../release/deploy/desktop/scripts/prepare-tauri-release.cjs) 验签并整理安装包、浏览器入口和更新目录。 |
| NAS 源码部署 | [docker-compose.yml](../../release/deploy/nas/from-source/docker-compose.yml)、[Dockerfile](../../release/deploy/nas/from-source/Dockerfile)、[Dockerfile.dockerignore](../../release/deploy/nas/from-source/Dockerfile.dockerignore) 定义构建上下文、运行镜像、端口和数据挂载。 |
| NAS 离线部署 | [离线 Compose](../../release/deploy/nas/offline/docker-compose.yml)、[nginx.conf](../../release/deploy/nas/offline/nginx.conf)、[nginx-update.conf](../../release/deploy/nas/nginx-update.conf) 展示业务代理和更新文件的组织方式。模板通过 `COURSE_ASSISTANT_IMAGE` 和 `COURSE_ASSISTANT_NGINX_IMAGE` 读取实际导入的镜像标签。 |
| 版本与校验 | [check-runtime.cjs](../../release/deploy/check-runtime.cjs) 加载 SQLite 原生依赖，[build-info.cjs](../../release/deploy/build-info.cjs) 计算版本和源码指纹，[release-manifest.cjs](../../release/deploy/release-manifest.cjs) 生成并校验交付清单。 |
| 应用运行 | [server.js](../../source/_app/server/src/server.js)、[config.js](../../source/_app/server/src/config.js) 提供 Web、API 和 `/api/health`。[db.js](../../source/_app/server/src/database/db.js)、[migrations.js](../../source/_app/server/src/database/migrations.js)、[maintenance.js](../../source/_app/server/src/runtime/maintenance.js) 管理数据库、启动恢复和周期维护。 |

Windows 内置更新经桥接执行 `check_for_updates`，返回版本和说明。用户确认后由 `install_update` 检查未完成下载并校验安装包签名。客户端更新源使用独立 HTTPS 地址，NAS 业务地址可按连接需要设置。

## 5. 操作指南

| 任务 | 操作入口 |
| --- | --- |
| 从源码启动 NAS 或用离线包升级 | [NAS 部署](../../release/deploy/README.md#nas-部署) |
| 构建 Windows 与浏览器入口、准备签名更新 | [Windows 与浏览器入口](../../release/deploy/README.md#windows-与浏览器入口) |
| 首次使用、改址或检查客户端更新 | [客户端使用](../../release/deploy/README.md#客户端使用) |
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
