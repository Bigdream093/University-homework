# 桌面原生冒烟测试

`native-smoke.cjs` 位于 `source/test/desktop/`，CI 检查此脚本的语法。

从 source/ 安装锁定依赖后，先构建目标角色的 Windows 客户端，再运行：

```powershell
node test/desktop/native-smoke.cjs --role teacher --exe deploy/desktop/src-tauri/target/release/mohen-desktop.exe
```

学生端使用 --role student 和学生程序；若两种角色构建共用输出位置，需要在下一角色覆盖主程序前执行。也可用 --exe 指定别处的对应角色程序。

脚本建立本机临时 HTTP 服务，通过 WebView2 调试接口检查设置页、角色、早期桥接、凭据、下载暂停续传、字节完整性、取消和权限。它会暂存并恢复原 settings.json，但会保存和清除测试凭据，因此应在测试 Windows 账号中运行。

- --downloads 指定客户端实际保存下载的目录，默认系统用户 Downloads。
- --report 指定 JSON 报告输出文件。
- `node --check test/desktop/native-smoke.cjs` 仅检查语法，不表示原生功能验证通过。

此脚本需要角色和 EXE 参数，不包含 node:test 注册，因此不加入 npm test 或 292 条主用例计数。Rust 源码中的 3 条内嵌单元测试可在具备原生构建环境时执行 `cargo test --manifest-path deploy/desktop/src-tauri/Cargo.toml`。
