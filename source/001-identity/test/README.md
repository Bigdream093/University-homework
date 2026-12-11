# 001 · 身份模块测试

本目录平铺 10 个测试文件，包括 7 个 `web-` 文件和 3 个 `server-` 文件。各文件的覆盖场景见 [001 测试清单](../../../docs/specs/001-Identity.md#6-测试)。

在 `source/` 下运行以下命令。

```sh
node --test "001-identity/test/web-*.test.js"
node --test "001-identity/test/server-*.test.js"
npm run test:browser -- web-identity-session
```

真实浏览器和桌面客户端的全站验证入口见[浏览器测试说明](../../_app/test/browser/README.md)和[桌面测试说明](../../_app/test/desk-native-smoke.md)。课程列表、课程创建和导入测试见 [002 课程测试](../../002-courses/test/)。
