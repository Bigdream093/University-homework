# 012 · 部署目录、构建与交付

部署源码集中在 `source/deploy/`。桌面构建入口在 `desktop/`，NAS 部署入口在 `nas/`。部署成品放在项目根目录的 `release/`。服务启动、数据迁移和存储维护见 010，测试入口见 011。

返回文档目录 · 查找文件职责

## 1. 模块能做什么

1. **从源码构建并启动服务**。维护者在 `source/` 下调用 Docker Compose，将 Web 和 API 构建到同一个镜像，挂载现有数据与附件。
2. **用离线镜像部署 NAS**。维护者导入发布包中的镜像，通过 Compose 启动业务服务和 Nginx，使用原部署目录的数据及配置。
3. **构建教师端和学生端安装包**。维护者使用共用 Tauri 源码和两份角色配置，分别构建 Windows x64 安装程序并整理交付文件。
4. **设置桌面连接并检查更新**。桌面用户首次填写服务器地址，之后通过帮助菜单发起对应角色的更新检查。
5. **生成和核对发布清单**。维护者按交付目标记录服务端及桌面端版本、源码指纹、产物路径、大小和 SHA-256。

## 2. 界面与文件

### 帮助中的部署与维护说明

![维护说明入口](../assets/screenshots/help-maintenance.png)

**HelpView.vue** 显示帮助目录和正文，**manual.js** 选择当前角色可读的章节，**maintenance.md** 提供 NAS 部署、更新和备份的操作说明。实际部署命令由维护者在终端或 NAS 容器管理界面执行。

### 桌面连接与更新入口

**setup.html** 显示服务器地址输入框、连接测试和保存操作。**main.rs** 创建设置窗口和主窗口，并注册「帮助 → 检查更新」菜单。**bridge.js** 把主窗口的更新操作交给 Tauri 原生命令。

## 3. 桌面端有哪些文件

桌面端位于 `source/deploy/desktop/`。教师端和学生端共用 Rust 原生代码与本地页面，构建时加载各自的名称、应用标识、图标和更新地址。

### 文件关系图

```mermaid
flowchart TD
  P["package.json"] --> T["Tauri 基础配置"]
  T --> R["教师端或学生端配置"]
  R --> A["角色应用图标"]
  T --> S["本地页面"]
  T --> C["窗口权限声明"]
  S -->|"test_server / save_server"| M["main.rs"]
  C --> M
  M --> W["远程业务网页"]
  W --> B["bridge.js"]
  B -->|"check_for_updates"| M
```

### 文件职责对照

路径相对于 `source/deploy/desktop/`。

| 文件或目录 | 主要职责 |
| --- | --- |
| `README.md` | 记录构建要求、图标生成、更新签名和原生验证入口。 |
| `package.json`、`package-lock.json` | 定义两端的 npm 构建命令，锁定 Tauri CLI 依赖。 |
| `icon-sources/teacher.png`、`icon-sources/student.png` | 保存两端的原始图标。 |
| `src-tauri/icons/teacher/`、`src-tauri/icons/student/` | 保存按角色生成的应用图标。角色配置引用各自的 `icon.ico`。 |
| `src-tauri/Cargo.toml`、`Cargo.lock`、`build.rs` | 声明并锁定 Rust 依赖，向 Tauri 构建注册原生命令。 |
| `src-tauri/tauri.conf.json` | 声明本地页面目录、窗口权限、NSIS 打包和更新公钥。 |
| `src-tauri/tauri.teacher.conf.json`、`tauri.student.conf.json` | 覆盖角色名称、应用标识、图标和更新地址。 |
| `src-tauri/local-pages/index.html`、`setup.html` | 提供桌面本地入口和服务器设置页。 |
| `src-tauri/src/main.rs`、`bridge.js` | 管理桌面窗口和原生功能，将远程业务网页的操作交给相应命令。 |
| `src-tauri/capabilities/setup.json`、`remote-main.json` | 分别声明设置窗口和业务窗口可调用的原生命令。 |
| `scripts/prepare-tauri-release.cjs` | 核对双端安装包与签名，整理安装目录和更新目录，更新发布清单。 |

### 桌面调用与构建契约

- 本地设置调用 `test_server`、`save_server`，传 `{ input }`，成功返回 `{ ok, serverUrl }`。服务不可达时显示原生错误并可重试。
- 业务页更新调用 `check_for_updates`，返回 `available`、`version` 和 `notes`。用户确认后调用 `install_update`，下载未结束或更新失败时显示错误。

## 4. NAS 部署与发布有哪些文件

`nas/from-source/` 负责当场构建镜像，`nas/offline/` 收纳离线部署样例。离线 Compose 模板随发布文件放到目标 NAS 部署目录使用，其中的相对路径以该部署目录为准。

### 文件关系图

```mermaid
flowchart TD
  D["部署入口"] --> S["from-source 配置"]
  D --> O["offline 配置"]
  S -->|"docker compose up --build"| F["Dockerfile 与构建指纹"]
  F --> I["业务镜像"]
  O --> R["交付镜像"]
  O --> N["Nginx 与更新目录"]
  I --> A["应用服务"]
  R --> A
  N -->|"代理 HTTP"| A
  A -->|"挂载数据与附件"| V["数据库与附件挂载"]
```

### 文件职责对照

路径相对于 `source/deploy/`。

| 文件或目录 | 主要职责 |
| --- | --- |
| `nas/from-source/docker-compose.yml` | 以 `source/` 为构建上下文，配置端口并挂载项目根目录的 `data/` 和 `uploads/`。 |
| `nas/from-source/Dockerfile`、`Dockerfile.dockerignore` | 构建 Web、安装服务端依赖并生成运行镜像，按镜像构建范围过滤上下文。 |
| `nas/from-source/.env.example` | 提供源码部署所需的环境变量示例。 |
| `nas/offline/docker-compose.yml`、`.env.example` | 提供使用离线镜像的部署样例，配置服务、探活、端口和持久数据挂载。 |
| `nas/offline/nginx.conf` | 将业务请求转发给应用服务，并提供 `/update/` 下的桌面更新文件。 |
| `nas/offline/使用说明.txt`、`verify.cjs` | 记录并验证历史 `1.8.5` 离线交付的部署流程。当前发布的操作和文件清单从对应 `release/` 版本目录读取。 |
| `nas/nginx-update.conf` | 提供更新目录的独立 `location` 配置片段，可合并到现有 Nginx 站点。 |
| `check-runtime.cjs` | 检查运行环境是否能加载服务端的 SQLite 原生依赖。 |
| `build-info.cjs` | 分别读取服务端和桌面端版本，计算纳入构建的源码文件指纹。 |
| `release-manifest.cjs` | 生成或核对 `release-manifest.json` 与 `SHA256SUMS.txt`。 |

### 部署与交付契约

- 源码 Compose 以 `source/` 为构建目录，读取 `.env` 并构建应用镜像。宿主 `34567` 映射容器 `3000`，上线后用 `GET /api/health` 核对版本。
- 离线交付使用发布包指定的镜像及 Compose、Nginx、`update/` 文件。发布清单命令生成 `release-manifest.json` 与 `SHA256SUMS.txt`，`--check` 发现缺件或哈希不一致时返回非零退出码。

## 5. 一次操作怎样经过这些文件

### 从源码构建并启动服务

1. 在 `source/` 下按 `deploy/nas/from-source/.env.example` 准备本地 `.env`，配置生产用的 `JWT_SECRET`。
2. 在 `source/` 执行下面的命令。Compose 读取本地 `.env`，从 `source/` 收集镜像构建所需文件。

   ```bash
   docker compose --env-file .env -f deploy/nas/from-source/docker-compose.yml up -d --build
   ```

3. **Dockerfile** 构建 Web 并调用 **build-info.cjs** 生成服务构建记录。容器启动后，宿主端口 `34567` 映射到应用端口 `3000`，数据库与附件写入项目根目录对应的宿主挂载。 启动后请求 `GET /api/health` 核对 `ok`、`version` 和 `build`。构建或启动失败时检查 Compose 的退出信息与服务日志。

```mermaid
flowchart TD
  C["源码 Compose"] -->|"docker compose up --build"| F["Dockerfile"]
  F --> W["Web 构建"]
  F --> B["服务构建记录"]
  W --> I["应用镜像"]
  B --> I
  I -->|"GET /api/health"| A["服务端口与数据挂载"]
```

### 用离线镜像部署 NAS

1. 根据目标发布目录中的说明和清单核对并导入业务镜像、Nginx 镜像，保留原部署目录中的 `.env`、数据库和附件。
2. 在 NAS 目标部署目录布置该版本的 Compose、Nginx 和 `update/` 文件，重新部署原项目。离线 Compose 读取该部署目录的相对路径，应用通过挂载访问原数据。
3. Nginx 将日常访问转发到应用服务，将 `/update/` 请求映射到更新文件目录。部署后查看 `/api/health` 并核对课程和附件。 健康响应用于核对实际运行版本。更新请求通过 `/update/` 映射到发布文件。访问失败时核对 Nginx、镜像版本和挂载配置。

```mermaid
flowchart TD
  R["目标版本发布包"] --> I["导入两种镜像"]
  R --> C["复制部署配置和更新文件"]
  I -->|"docker load 后启动 Compose"| D["NAS Compose"]
  C --> D
  D --> A["应用与持久数据"]
  D --> N["Nginx 与更新目录"]
  N -->|"代理 HTTP · /api/health"| A
```

### 构建教师端和学生端安装包

1. 在 `source/` 执行 `npm ci --prefix deploy/desktop`，按桌面 **README.md** 配置 Windows 原生构建环境和更新签名私钥。
2. 分别运行 `npm run build:desktop:teacher` 和 `npm run build:desktop:student`。Tauri 使用同一套 `src-tauri/` 源码，加载各角色配置并生成 NSIS 安装包。
3. 整理当前 `1.8.6` 桌面交付时，在 `source/deploy/desktop/` 运行 `npm run prepare:release`。脚本校验安装包及签名，生成按角色存放的 `latest.json`，把交付文件写入 `release/1.8.6/desktop/` 和 `release/1.8.6/update/`。该脚本当前以 `1.8.6` 为发布目标，并读取该版本已有的发布清单。 发布准备脚本接收角色构建产物，检查安装包和签名后生成包含 `version`、下载 `url` 和 `signature` 的角色更新清单。校验失败时命令报错。

```mermaid
flowchart TD
  P["桌面构建命令"] -->|"build:desktop:teacher"| T["教师端配置"]
  P -->|"build:desktop:student"| S["学生端配置"]
  T --> A["教师安装包与签名"]
  S --> B["学生安装包与签名"]
  A --> R["发布准备脚本"]
  B --> R
  R -->|"prepare:release"| D["安装目录"]
  R --> U["更新目录"]
```

### 设置桌面连接并检查更新

1. 首次打开客户端时，**main.rs** 打开 **setup.html**。用户测试并保存服务器地址后，主窗口加载对应的远程业务网页。
2. 用户在「帮助 → 检查更新」发起检查。**bridge.js** 调用原生更新命令，Tauri 根据教师端或学生端配置读取对应的 `latest.json`。 `save_server` 使用 `{ input }` 并返回 `{ ok, serverUrl }`。更新检查返回 `{ available, version, notes }`，用户确认有更新后调用 `install_update`，失败由客户端显示原因。
3. 有可用更新时，客户端按用户操作下载并校验签名。开始安装前，原生命令检查是否还有进行中的资料下载。

```mermaid
flowchart TD
  S["保存服务器地址"] -->|"save_server"| W["打开业务网页"]
  W --> H["手动检查更新"]
  H -->|"check_for_updates"| R["读取角色更新清单"]
  R -->|"available、version、notes"| U{"有可用更新"}
  U -->|"install_update"| I["确认后下载并校验签名"]
  U -->|无| X["显示已是最新版本"]
```

### 生成和核对发布清单

1. **build-info.cjs** 按服务端和桌面端分别计算版本与源码指纹。文件路径会参与计算，目录迁移后新构建会产生新的指纹。
2. 在 `source/` 使用 `npm run release:manifest --`，传入目标发布目录及所需的 `--targets`，由 **release-manifest.cjs** 写入发布清单与 SHA-256 列表。对现有发布目录加 `--check` 可核对文件、资源哈希和声明的交付目标。 输出文件为 `release-manifest.json` 与 `SHA256SUMS.txt`。校验发现目标缺件或文件哈希不一致时报告差异并以非零退出码结束。
3. CI 使用 **validate-release.yml** 执行项目测试、浏览器验收与源码 Docker 镜像构建。NAS 运行、安装程序和实际升级的结果按各自的验证记录核对。

```mermaid
flowchart TD
  B["两端构建记录"] --> M["发布清单"]
  A["按目标准备的成品"] -->|"npm run release:manifest"| M
  M -->|"--check"| V{"清单与实际文件一致"}
  V -->|一致| P["清单校验通过"]
  V -->|有差异| F["报告缺件或哈希变化"]
```

## 6. 想改功能，先看哪个文件

| 需求 | 先看哪些文件 |
| --- | --- |
| 更改源码部署的构建上下文、端口或宿主挂载 | `nas/from-source/docker-compose.yml`，涉及构建范围时再看同目录的 `Dockerfile` 和 `Dockerfile.dockerignore`。 |
| 调整离线镜像、健康检查或 NAS 数据映射 | `nas/offline/docker-compose.yml` 和该次发布包中的实际 Compose 文件。 |
| 调整业务代理或桌面更新静态服务 | `nas/offline/nginx.conf`，单独合并更新路由时看 `nas/nginx-update.conf`。 |
| 替换教师端或学生端图标 | `desktop/icon-sources/` 中的对应 PNG，再按 `desktop/README.md` 生成角色图标。 |
| 查找桌面设置页、原生入口或更新地址 | `desktop/src-tauri/local-pages/setup.html`、`desktop/src-tauri/src/main.rs`、`tauri.teacher.conf.json` 和 `tauri.student.conf.json`。 |
| 调整交付校验或源码指纹范围 | `release-manifest.cjs`、`build-info.cjs`，桌面交付另看 `desktop/scripts/prepare-tauri-release.cjs`。 |
| 核对迁移后的 CI 和测试入口 | `.github/workflows/validate-release.yml`、`source/test/release.test.cjs`、`source/test/web/desktop-network.test.js`。 |
