# 011 · 帮助菜单

浏览器和 Windows 业务窗口共用 `/help`。登录前可阅读师生登录说明，登录页提供师生登录说明，登录后仅学生可查看使用手册。Windows 窗口菜单「帮助 → 关于课程助手」仅显示软件名称和版本号。

## 1. 模块功能

1. 登录页「登录帮助」打开 `/help?scope=login`。默认显示学生说明，可切换教师说明或返回登录。两份说明均列出默认服务器 `http://nas.local:12345`、初始密码、重置途径、Windows 记住账号和密码及新密码至少 6 位的要求。
2. 学生登录后从顶栏「帮助」进入 6 章使用手册。教师登录后不显示手册入口或延期规则链接，访问旧手册地址时返回课程管理。
3. 点击目录显示对应正文，并更新 URL。没有有效章节地址时显示第一章。加载失败可点「重试」。

## 2. 界面设计

登录帮助是单栏，顶部提供师生切换和「返回登录」。学生登录后左侧是目录，右侧显示一章正文。当前章节用靛蓝高亮。视口宽度不超过 800 px 时，目录在正文上方分两列，顶栏「帮助」收进「菜单」。

![学生手册的作业提交说明](../assets/screenshots/help-student.png)

## 3. 前端

```mermaid
flowchart TD
  L["登录页或应用顶栏"] --> R["page-routes.js · /help"]
  R --> V["HelpView.vue · 角色与章节选择"]
  V --> M["manual.js · 章节目录"]
  M --> D["docs/help/*.md · 正文"]
```

| 文件 | 职责 |
| --- | --- |
| [LoginView.vue](../../source/001-identity/web/LoginView.vue)、[App.vue](../../source/_app/web/src/App.vue) | 分别提供登录页和学生顶栏的入口。 |
| [page-routes.js](../../source/_app/web/src/page-routes.js) | 注册 `/help`，保留公共登录帮助。教师访问非登录帮助时跳转至 `/teacher/courses`。 |
| [HelpView.vue](../help/HelpView.vue) | 从会话读取角色，选择并渲染章节。`scope=login` 时进入登录说明。 |
| [manual.js](../help/manual.js) | 定义阅读顺序，通过 Vite 读取 Markdown，按文件名生成 `chapter-<文件名>` 章节 ID。 |
| [vite.config.js](../../source/_app/web/config/vite.config.js) | 开发时允许读取 `docs/help`，生产构建时将帮助内容编入 Web 资源。 |

### 登录帮助

| 阅读身份 | 正文 |
| --- | --- |
| 学生 | [student-login.md](../help/student-login.md) |
| 教师 | [teacher-login.md](../help/teacher-login.md) |

### 学生手册

| 顺序 | 章节 | 正文 | 规格 |
| --- | --- | --- | --- |
| 1 | 账号与登录 | [student-account.md](../help/student-account.md) | 001 |
| 2 | 我的课程 | [student-course.md](../help/student-course.md) | 002 |
| 3 | 小组与组队 | [student-group.md](../help/student-group.md) | 003 |
| 4 | 查看与提交作业 | [student-submit.md](../help/student-submit.md) | 004、005 |
| 5 | 通知 | [student-notice.md](../help/student-notice.md) | 008 |
| 6 | 学习资料 | [student-material.md](../help/student-material.md) | 009 |

## 4. 后端

[server.js](../../source/_app/server/src/server.js) 提供 Web 静态资源。`/help` 由 Vue Router 解析，正文从构建产物中读取。[NAS Dockerfile](../../release/deploy/nas/from-source/Dockerfile) 在构建时复制 `docs/help`。手册内容随 NAS 网页一起发布。

## 5. 操作指南

1. 在登录页点「登录帮助」查看对应身份的登录说明。学生登录后点顶栏「帮助」，再从左侧目录选章。
2. 修改正文时编辑相应 Markdown，使用段落、`###` 小标题和有序列表。增加章节时，在 [manual.js](../help/manual.js) 登记文件名和标题。
3. 手册随 Web 构建发布。按 [部署操作手册](../../release/deploy/README.md#nas-部署) 发布后，刷新业务页面即可看到新手册。

## 6. 测试

| 测试 | 覆盖 |
| --- | --- |
| [章节索引](../../source/_app/test/web/help-chapter-index.test.js) | 师生登录说明、学生章节顺序及教师手册为空。 |
| [章节导航](../../source/_app/test/web/help-chapter-navigation.test.js) | 章节直达、未识别地址回到首章、点击目录更新地址。 |
| [登录角色切换](../../source/_app/test/web/help-renders-switches-login-roles-without-making-api-request.test.js) | 登录帮助按所选身份显示，忽略残留会话。 |
| [浏览器帮助场景](../../source/_app/test/browser/help-manual.spec.mjs) | 登录帮助、教师旧链接跳转、学生章节直达、390 px 窄屏和折叠菜单。 |

在 `source/` 下执行。

```powershell
node --test --test-concurrency=1 "_app/test/web/*help*.test.js" "_shared/test/server-help*.test.js"
npm run build --workspace university-homework-web
npx playwright test --config _app/test/playwright.config.mjs browser/help-manual.spec.mjs
```

---

[返回文档目录](../README.md)
