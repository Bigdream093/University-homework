# 课程助手桌面原生冒烟测试

安装流程和执行命令见 [部署操作手册的发布与验收](../../../release/deploy/README.md#发布与验收)。测试入口为 [desk-native-smoke.cjs](../../../release/deploy/test/desk-native-smoke.cjs)。

`--role` 决定测试服务器返回的账号角色，两次都指向同一个安装包内的程序。测试使用临时 HTTP 服务与 WebView2 调试接口，检查连接设置、页面桥接、凭据隔离、下载暂停续传、落盘和取消。请在测试 Windows 账号中运行。脚本会备份并恢复该账号已有的课程助手连接设置。

`--downloads` 指定实际下载目录，`--report` 指定 JSON 报告文件。此脚本独立于普通 Node 测试，Windows 签名与更新验收仍需按发布说明执行。
