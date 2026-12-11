# Windows 与浏览器入口源码

Windows x64 的教师和学生共用一份 Tauri NSIS 安装包。构建、签名、交付与测试统一从 [部署操作手册](../README.md#windows-与浏览器入口) 开始。

| 路径 | 职责 |
| --- | --- |
| [src-tauri/](src-tauri/) | Windows 本地页面、Rust 桥接、权限声明和安装配置。 |
| [local-browser/launcher.html](local-browser/launcher.html) | 浏览器入口模板。 |
| [scripts/](scripts/) | 生成入口、构建 Windows、整理签名交付。 |
| [../test/](../test/) | 桌面与发布工具测试。 |

图标使用 [连接设置 PNG](src-tauri/local-pages/course-assistant.png)、[安装包 ICO](src-tauri/icons/course-assistant/icon.ico) 和 [网页 SVG](../../../source/_app/web/public/course-assistant.svg)。
