# Tauri 桌面端

教师端和学生端使用同一套 Tauri 2 / Rust 代码，以不同的应用标识、名称、图标和更新地址构建。网页仍从首次设置的 NAS 地址加载，所以客户端不携带 Electron、Node.js 或业务页面。

## 目录结构

| 路径 | 用途 |
| --- | --- |
| `icon-sources/` | 教师端和学生端的原始 PNG 图标，用于生成安装和应用图标。 |
| `scripts/` | 校验安装包和签名，整理更新文件并生成发布清单。 |
| `src-tauri/src/` | Rust 原生代码和桌面端 JavaScript 桥接。 |
| `src-tauri/local-pages/` | 随客户端打包的本地入口页和服务器设置页。 |
| `src-tauri/icons/` | 按教师端和学生端存放生成后的应用图标。 |
| `src-tauri/capabilities/` | 本地设置窗口和远程业务窗口的权限声明。 |
| `src-tauri/tauri*.conf.json` | Tauri 基础配置及教师端、学生端覆盖配置。 |
| `src-tauri/target/` | 构建后生成的 Rust 产物和 Windows 安装包。 |

## Windows x64 构建要求

- Node.js 24
- Rust stable（rustup 安装）
- Microsoft Visual C++ Build Tools（“使用 C++ 的桌面开发”工作负载，含 Windows 10/11 SDK）
- WebView2 Runtime

安装包会联网安装缺失的 WebView2 Runtime，避免把约 127 MB 的离线运行库打进每个安装包。

在 `source/deploy/desktop/` 安装依赖并生成教师/学生图标：

```powershell
npm ci
npx tauri icon icon-sources/teacher.png --output src-tauri/icons/teacher
npx tauri icon icon-sources/student.png --output src-tauri/icons/student
```

更新签名私钥保存在用户目录 `C:\Users\<用户名>\.tauri\mohen-updater.key`，**不要提交或公开这个文件**。公钥已写入 `src-tauri/tauri.conf.json`。丢失私钥后，已安装的 Tauri 客户端无法通过内置更新器接收后续版本。

在 PowerShell 中设置私钥并构建：

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = "$env:USERPROFILE\.tauri\mohen-updater.key"
npm run build:teacher
npm run build:student
npm run prepare:release
```

`prepare:release` 将 NSIS 安装程序、对应的 `.exe.sig` 更新签名和 `latest.json` 写入项目外层 `release/1.8.6/` 下的 `desktop/` 和 `update/`，同时重算发布清单和 SHA-256。Tauri 2 直接使用安装程序作为更新载荷。脚本会清理这两端目录中旧 Electron 的 `latest.yml` 与 `blockmap`。

更新清单使用现有 NAS 静态地址 `http://nas.local:34567/update/<角色>/win-x64/latest.json`。Tauri 更新器会校验签名，因此 HTTP 传输的安装包仍须匹配本地公钥。更新检查由“帮助 → 检查更新”手动触发；开始安装前会拦截仍在进行的资料下载。

1.8.6 是 Electron 到 Tauri 的首次切换：现有 Electron 客户端不会被 Tauri 更新器原地升级。安装 1.8.6 Tauri 版前，先从 Windows“已安装的应用”卸载对应 Electron 版；已登录账号和服务器地址不会自动迁移，首次启动时重新设置 NAS 地址并登录。今后的 Tauri 版本可沿用同一签名密钥和更新地址。

当前只构建 Windows x64 教师端与学生端；没有构建 macOS 客户端。安装包保持每用户安装，并沿用现有两端的应用标识。

## 原生运行检查

在 `source/` 安装测试依赖后，可运行 `node test/desktop/native-smoke.cjs --role teacher --exe deploy/desktop/src-tauri/target/release/mohen-desktop.exe`。学生端把角色改成 `student`，必须在对应角色构建完成、下一角色覆盖主程序前执行。

检查会使用本地临时 HTTP 服务，实际启动 WebView2，验证设置、角色识别、密码安全存储、下载暂停续传、字节一致性及取消清理。测试期间暂存并恢复对应 Tauri 端的服务器设置，测试文件使用唯一文件名并在结束后清理；不连接业务 NAS。构建产物的更新签名和签名版本会在写入发布目录前再次校验。
