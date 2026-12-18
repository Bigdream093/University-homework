# 课程助手部署与发布

首次部署时，在部署目录用相同的 Compose 配置和数据挂载执行 `docker compose run --rm --no-deps university-homework node scripts/initialize-teacher.mjs`，再启动服务。初始化仅创建缺失的 teacher 账号，已有教师密码不变。

请随 docker-compose.yml 一起分发同目录的 `重置教师密码.sh`。业务容器运行时，NAS 管理员可执行 `sh 重置教师密码.sh`，输入 Y 确认。脚本只重置 teacher，原登录会话随即失效。源码部署使用外部 .env 时，请让 Compose 读取与启动时相同的环境配置。

初始和重置密码均为 `123456`，首次登录不强制改密。新密码至少 6 位。建议限制服务访问范围，登录后立即改密。

这里是 NAS 部署、Windows 打包、浏览器入口、运行维护和发布验收的操作入口。实现与文件职责见 [010 部署、客户端与运行维护](../../docs/specs/010-deploy.md)。

维护前先判断改动范围。Web、API、登录帮助和学生手册发布到 NAS；Windows 外壳、原生命令、安装器或更新器变更时，另发 Windows 安装包；独立 HTML 内容变更时，另发浏览器入口。实际交付文件和验收记录放在 `release/<版本>/`。下列 npm 和 Node 命令从仓库的 `source/` 执行，离线部署命令在 NAS 目标部署目录执行。

## NAS 部署

使用 [2.0.1 随包 Compose](../2.0.1/docker-compose.yml) 时按 [NAS 部署说明](../2.0.1/NAS部署说明.txt) 操作。该配置直接映射业务容器的 12345 端口，仅需业务镜像。下文涉及 Nginx 镜像和更新目录的步骤适用于通用离线模板。

### 从源码构建

1. 在 `source/` 准备 `.env`。生产环境设置至少 32 字节的非示例 `JWT_SECRET`，现有服务继续使用原密钥。直连应用时 `TRUST_PROXY_HOPS=0`，经一层受信任的代理时设为 `1`。完整的应用参数见 [服务端配置](../../source/_app/server/src/config.js)，容器参数见 [源码 Compose](nas/from-source/docker-compose.yml)。
2. 确认仓库根目录的 `data/` 和 `uploads/` 指向要使用的数据库和附件。已有部署先按[运行维护与备份](#运行维护与备份)停写备份。
3. 构建并启动，在 NAS 地址上检查 `/api/health` 的 `ok`、`version` 和 `build`，再核对课程和附件。默认端口映射为宿主 `12345` 到容器 `12345`。

```sh
docker compose --env-file .env -f ../release/deploy/nas/from-source/docker-compose.yml up -d --build
```

构建失败或服务未启动时先查看对应 Compose 项目的日志。生产环境时区设为 `Asia/Shanghai`，业务连接只使用 HTTP，不加密传输，请限制在受控网络内。

### 使用离线版本包

1. 查阅目标版本的清单和随包说明，核对业务镜像、Nginx 镜像以及 Compose、代理配置和更新文件。使用[离线模板](nas/offline/docker-compose.yml)时，在部署目录的 `.env` 中将 `COURSE_ASSISTANT_IMAGE` 和 `COURSE_ASSISTANT_NGINX_IMAGE` 设置为实际导入的镜像标签，并使用同目录提供的 [nginx.conf](nas/offline/nginx.conf)。
2. 停止原项目，保存原 `.env`、数据和附件，核对宿主挂载及端口。若版本配置使用 `DATA_DIR`、`UPLOAD_DIR`、`APP_PORT`，在目标目录的 `.env` 里保留实际值。
3. 在 NAS 容器管理器导入版本包指定的镜像，或对每个镜像运行 `docker load -i <镜像文件>`。在原部署目录放入对应版本的 Compose、Nginx 和更新文件，重新部署原项目。
4. 检查 `/api/health`、课程和附件。使用 Nginx 提供客户端更新时，检查实际更新文件能从 HTTPS 的 `/update/` 路径获取。[Nginx 示例](nas/offline/nginx.conf) 和[独立更新路由片段](nas/nginx-update.conf)。

### 生产配置

| 变量 | 设置 |
| --- | --- |
| `JWT_SECRET`、`TZ` | 使用部署原有的密钥或为新安装生成至少 32 字节的随机值。生产时区使用 `Asia/Shanghai`。 |
| `PORT`、`DATA_DIR`、`UPLOAD_DIR` | Compose 中应用监听 `12345`，数据库和附件分别挂载到 `/app/data` 与 `/app/uploads`。 |
| `UPLOAD_MAX_MB`、`MATERIAL_UPLOAD_MAX_MB`、`UPLOAD_REQUEST_TIMEOUT_MS` | 源码 Compose 分别设为 `200`、`10240` 和 `7200000`。 |
| `TRUST_PROXY_HOPS`、`CSP_MODE` | 代理层数按实际部署填写，CSP 默认 `enforce`。 |
| `CORS_ORIGINS` | 生产默认关闭跨域。网页与 API 同源时留空。确需跨域时，在部署用的 `.env` 中填写具体前端来源，多个来源以逗号分隔，例如 `http://class.example.org,http://teacher.example.org:12345`。源码和离线 Compose 均会传给应用容器。 |

## Windows 与浏览器入口

课程助手使用独立的浏览器入口、Windows 本地安装测试和签名交付流程。下列 Node 命令从 `source/` 执行。

**浏览器入口**只需要 Node.js 24。生成的 HTML 在当前标签页直接跳转到固定的 NAS 地址，不显示连接设置。生成后可单独校验交付清单。

```powershell
node ../release/deploy/desktop/scripts/prepare-browser-release.cjs <浏览器交付目录>
node ../release/deploy/release-manifest.cjs <浏览器交付目录> --targets=browser
node ../release/deploy/release-manifest.cjs <浏览器交付目录> --check
```

**Windows 本地安装测试**在 Windows 构建机安装 Node.js 24、npm、Rust `x86_64-pc-windows-msvc`、Microsoft C++ Build Tools 和 Windows SDK。以下命令不读取更新地址或签名密钥，生成的安装包只用于安装测试，内置自动更新未配置。

```powershell
npm ci --prefix ../release/deploy/desktop
node ../release/deploy/desktop/scripts/build-windows.cjs
```

安装程序位于 `release/deploy/desktop/src-tauri/target/local/x86_64-pc-windows-msvc/release/bundle/nsis/`。Windows 默认连接、浏览器 HTML 固定打开现有 NAS 地址 `http://nas.local:12345`。师生使用同一安装包或浏览器入口。

**正式 Windows 更新**在签名环境设置 `COURSE_ASSISTANT_UPDATE_BASE_URL` 为正式 HTTPS 更新目录，例如 `https://updates.example.org/update/course-assistant/win-x64/`，并注入与 Tauri 更新公钥匹配的 `TAURI_SIGNING_PRIVATE_KEY`。密钥有密码时，同时注入 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。

```powershell
node ../release/deploy/desktop/scripts/build-windows.cjs --release <新交付目录>
node ../release/deploy/release-manifest.cjs <新交付目录> --check
```

正式构建与本地测试使用不同的编译目录。签名构建验证最终安装包及版本后，生成安装程序、签名、浏览器入口、校验清单和 `update/course-assistant/win-x64/latest.json`。部署更新时先放置安装程序与签名，再切换正式 HTTPS 地址上的 `latest.json`。如需添加 Authenticode 签名，先对 EXE 进行 Windows 发布者签名，再生成 Tauri 更新签名，用 `prepare:release` 整理最终交付目录。[Tauri 更新签名](https://v2.tauri.app/plugin/updater/) · [Windows 代码签名](https://v2.tauri.app/distribute/sign/windows/)

本分支不依赖旧 GitHub Actions 工作流。按上述本地构建入口生成候选包，再核对包内内容与验收记录。

## 客户端使用

- Windows 从开始菜单打开「课程助手」。需要连接其他服务器时，点击顶部菜单「服务器」→「修改服务器地址」，输入 HTTP 根地址或主机和端口，省略协议时自动使用 HTTP。改址后重新登录。浏览器版双击独立 HTML 后直接进入课程助手，不提供改址或保存连接设置。
- Windows 窗口顶部的「帮助 → 关于课程助手」显示软件名称和当前版本号。仅发布 NAS 时，两种入口刷新业务网页即可。
- Windows 登录页可勾选「记住账号和密码」，通过系统凭据管理器按服务器保存，点「清除已保存的账号和密码」移除。资料和成绩汇总页面可从「查看已下载」打开记录。网页下载到浏览器下载记录中查看。

## 运行维护与备份

1. 更新前停止服务写入，保存数据库及存在的 WAL/SHM 文件、上传附件、配置、镜像或源码版本。原项目与新实例应避免同时访问同一套可写数据目录。
2. 恢复时使用对应版本和整套备份。核对数据库、附件目录和权限后启动，再检查健康接口、课程、成绩、提交回执和附件。
3. 需要验证恢复或迁移时，在隔离目录或已有数据库的副本上运行。仅核对环境时可执行 `npm run check:runtime`。

```powershell
npm run verify:backup
node _app/server/scripts/verify-existing-migration.mjs
```

[存储审计、迁移和上传专项脚本](../../source/_app/server/scripts/) 位于服务端。运行专项脚本前核对其目标目录和数据规模。

## 发布与验收

在 `source/` 下运行源码回归和浏览器套件。日常核心清单和两项发行实测见 [22 项统一验收](../../source/_app/test/README.md)。`npm test` 已包含部署工具测试。只核对部署工具时可单独运行 `npm run test:release`。浏览器套件使用独立数据，报告路径和发布包测试方法见 [浏览器测试说明](../../source/_app/test/browser/README.md)。

```powershell
npm test
npm run test:browser
npm run release:manifest -- <交付目录> --targets=server,desktop-win,browser
npm run release:manifest -- <交付目录> --check
npm run test:release:nas-artifact -- <待发布的NAS构建ZIP>
```

`--targets` 按目录中的实际交付内容填写，三个目标可独立选择。输出为 `release-manifest.json` 和 `SHA256SUMS.txt`。遇到缺件或哈希差异时，校验命令返回非零退出码。[清单工具](release-manifest.cjs)。

Windows 验收使用测试账号安装同一份已校验的 EXE。分别运行师生原生冒烟，再用两个同标识的签名版本验证实际升级和已保存的服务器地址。

```powershell
node ../release/deploy/test/desk-native-smoke.cjs --role teacher --exe "<已安装的课程助手.exe>"
node ../release/deploy/test/desk-native-smoke.cjs --role student --exe "<已安装的课程助手.exe>"
```

发布记录区分源码测试、真实浏览器、目标 NAS、Windows 安装和实际升级。清单通过只能确认交付目录中的文件和校验值一致。
