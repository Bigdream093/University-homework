# 008 · 通知

## 课程通知与阅读规则

常规课程的教师可保存草稿或立刻发布。升级时清除旧排期，待发布的定时通知转为草稿。学生只能查看已发布且尚未撤回的通知。展开后，页面获取全文，并以实际取得的内容版本登记阅读。标题、正文或正文格式修改后，已读过旧版的学生会看到「已更新」。

教师可查看通知内容和在课学生的阅读记录。已发布通知可修改或撤回。重新发布时创建一条新通知，撤回原件及其阅读记录留在教师端。课程归档后仍可查阅原有可见通知，教师端的写操作不可用。课程归档与恢复见 [002 课程综合管理](002-Courses.md)。

## 1. 模块功能

1. **编辑和发布通知**　创建富文本通知，可保存草稿或立刻发布。已发布通知可保存修改。
2. **维护通知列表**　置顶和组内排序，撤回已发布通知，重新发布撤回的内容，或删除草稿。
3. **查看已读名单**　教师可核对通知版本、发布与撤回时间，以及在课学生读到的版本。
4. **阅读通知**　学生展开通知查看全文，页面登记所见版本并更新课程未读数。

## 2. 界面设计

未读使用靛蓝浅底，更新使用信息蓝，置顶、草稿和撤回使用中性标签。各标签保留状态文字。

### 页面状态与显示规则

| 通知状态 | 教师端 | 学生端 |
| --- | --- | --- |
| 草稿 | 显示「草稿」，可编辑、删除，或从编辑窗口发布。 | 隐藏。 |
| 已发布 | 可展开查看全文、已读名单，或编辑和撤回。 | 首次阅读前显示「未读」。已读版本落后时显示「已更新」，展开可查看全文。 |
| 已撤回 | 卡片保留正文、撤回时间、原因和已读名单，可点击「重新发布」。 | 整条通知从列表移除，原详情不可访问。 |
| 课程已归档 | 通知和已读名单只读。 | 仍可查阅已发布通知，课程页的未读数归零。 |

### 1. 教师发布和管理通知

在课程详情的「通知」页签点击「发布通知」。填写标题和富文本正文，按需勾选「置顶显示」。右下角依次是「取消」「保存草稿」「立刻发布」。编辑已发布通知时，右下角为「取消」和「保存修改」。图片上传中无法提交，保存失败时弹窗保留输入。

通知和作业共用[正文编辑器](000-architecture.md)。支持粘贴 Word 图文、插入表格、调整字号和行距。点击图片可按比例缩放、对齐或替换。图片上传期间可以继续输入，失败后在原位重试、替换或移除。仍有待处理图片时，预览、保存草稿和发布均不可用。关闭有修改的表单会提示确认。操作图例见[编辑作业要求](004-assignments.md#编辑作业要求)。

![发布通知窗口右下角为取消、保存草稿和立刻发布](../assets/screenshots/008-notice-publish.png)

点击卡片可展开正文、操作按钮和时间信息。置顶卡片排在普通卡片之前，「上移」「下移」在各自分组内生效。

![教师通知页展开置顶的已发布通知，显示已读名单、编辑与撤回入口](../assets/screenshots/008-teacher-notices.png)

### 2. 教师撤回、重新发布和查看已读名单

撤回后，教师可在原卡片核对撤回时间、原因和阅读记录。点击「重新发布」，弹窗带入原标题、正文和置顶设置。可先编辑，再点击「立刻发布」创建新通知，或点击「保存草稿」保留待发内容。

![重新发布通知窗口已带入撤回通知的标题和正文，底部可保存草稿或立刻发布](../assets/screenshots/008-notice-republish.png)

点击「已读名单」，查看在课学生的学号、姓名、首次查看、最近查看和已读版本。将「已读版本」与卡片的当前修订版本对照，可判断学生是否看过最新版。

已读人数与已读名单均按当前在课学生统计。学生退课时清理其阅读记录，重新加入课程后从新的阅读记录开始统计。

![已读名单显示两名示例学生的首次查看、最近查看以及各自读到的版本](../assets/screenshots/008-notice-readers.png)

### 3. 学生阅读通知

学生打开「通知」时先看到标题、时间和状态标记。每次展开时页面重新核对全文，等待期间显示摘要。全文返回前收起卡片，保留原来的未读或更新提示。全文展示且阅读登记成功后，页面清除该版本的提示。教师撤回后，学生刷新列表或尝试打开旧卡片时，页面移除该条通知并更新未读数量。列表加载失败时可点击「重试」。

![学生端只显示已发布通知，包含已更新、未读和展开的全文](../assets/screenshots/008-student-notices.png)

## 3. 前端

### 文件关系图

```mermaid
flowchart TD
  T["TchCourseview.vue · 教师课程页"] -->|"管理模式"| N["CourseNotices.vue · 通知页"]
  S["StuCourseview.vue · 学生课程页"] -->|"阅读模式"| N
  N -->|"编辑正文"| E["RichTextEditor.vue · 富文本"]
  N -->|"呈现正文"| V["RichTextContent.vue · 内容显示"]
  N -->|"列表与刷新"| L["useAsyncList.js / useRefresh.js"]
  N -->|"详情与提交"| A["apiRequest.js · 接口请求"]
```

**文件关系说明**

1. **教师管理**　课程页传入课程编号和只读状态。`CourseNotices.vue` 负责表单、状态选择及管理操作，共用富文本组件编辑和显示正文。
2. **学生阅读**　组件每次展开都会核对正文，按通知编号和版本合并进行中的请求。登记和回写前核对展开状态和当前版本，通过 `unread-count` 事件更新课程页的未读数。

### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| `_shared` | [TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue)、[StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue) | `notices` 页签、`setUnreadCount()` | 分别挂载教师与学生视图，学生页接收未读数。 |
| 008 所属 | [CourseNotices.vue](../../source/008-notices/web/CourseNotices.vue) | `open()`、`save(status)`、`move()`、`withdraw()`、`remove()` | 编辑、发布、复制撤回通知、排序、撤回和删除。 |
| 008 所属 | [CourseNotices.vue](../../source/008-notices/web/CourseNotices.vue) | `showReaders()`、`noticeDetail()`、`toggle()` | 读取名单和学生详情，展开时按版本登记阅读，移除已不可访问的通知。 |
| `_shared` | [RichTextEditor.vue](../../source/_shared/web/shared/ui/content/RichTextEditor.vue)、[RichTextContent.vue](../../source/_shared/web/shared/ui/content/RichTextContent.vue) | `v-model`、`busy`、`content`、`format` | 编辑和展示富文本正文，上传图片时通知父组件。 |
| `_shared` | [useAsyncList.js](../../source/_shared/web/shared/ui/list/useAsyncList.js)、[useRefresh.js](../../source/_shared/web/shared/ui/list/useRefresh.js)、[LoadErrorRetry.vue](../../source/_shared/web/shared/ui/list/LoadErrorRetry.vue) | `load()`、`onLoaded`、`retry` | 加载、刷新列表及报告失败，并提供重试入口。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js)、[useCollapse.js](../../source/_shared/web/shared/ui/interaction/useCollapse.js) | API 客户端、`toggle()`、`isOpen()` | 发送认证请求，维护卡片展开状态。 |

## 4. 后端

### 文件关系图

```mermaid
flowchart TD
  A["server.js · 挂载 API"] --> R["routes.js · 通知接口"]
  R -->|"通知操作"| S["service.js · 通知业务"]
  M["migrations.js · 清理旧排期"] --> D
  S -->|"正文与图片校验"| C["content.js / editor/access.js"]
  S -->|"排序"| O["contentOrder.js · 顺序"]
  S -->|"读写"| D["db.js · 通知、修订和阅读记录"]
```

**文件关系说明**

1. **通知请求**　`routes.js` 核对登录和角色，`service.js` 核对课程权限，再处理正文、发布状态、修订和阅读。
2. **升级迁移**　数据库初始化将旧的定时通知转为草稿并清空排期时间。已到期与未到期的排期均取消，已经发布的通知保留其实际发布时间。

### 常见文件和功能

| 归属 | 文件 | 方法或接口 | 作用 |
| --- | --- | --- | --- |
| 008 所属 | [routes.js](../../source/008-notices/server/routes.js)、[service.js](../../source/008-notices/server/service.js) | `GET /api/courses/:id/notices`、`GET /api/notices/:id` | 教师可读取通知及修订记录。学生只接收已发布通知摘要，访问草稿或已撤回详情返回 `404`。 |
| 008 所属 | [routes.js](../../source/008-notices/server/routes.js)、[service.js](../../source/008-notices/server/service.js) | `POST /api/courses/:id/notices`、`PUT /api/notices/:id` | 创建或更新通知。创建返回 `201`。标题、正文或格式发生变化时记录新版本。 |
| 008 所属 | [routes.js](../../source/008-notices/server/routes.js)、[service.js](../../source/008-notices/server/service.js) | `POST /api/notices/:id/withdraw`、`DELETE /api/notices/:id`、`POST /api/notices/:id/move` | 撤回已发布通知、删除草稿或在相同置顶状态内调整顺序。移动方向缺失或无效时统一返回 `400`。 |
| 008 所属 | [routes.js](../../source/008-notices/server/routes.js)、[service.js](../../source/008-notices/server/service.js) | `POST /api/notices/:id/read`、`GET /api/notices/:id/readers` | 记录首次和最近阅读时间、最大已读版本，供教师查看在课学生的记录。 |
| `_shared` | [business/access.js](../../source/_shared/server/shared/business/access.js)、[content.js](../../source/_shared/server/shared/base/content.js)、[editor/access.js](../../source/_shared/server/shared/files/editor/access.js) | `courseAccess()`、`contentValue()`、`contentSummary()`、`validateEditorImages()` | 核对课程权限，校验和清洗正文，生成摘要并检查图片引用。 |
| `_shared` | [contentOrder.js](../../source/_shared/server/shared/business/contentOrder.js) | `nextOrder()`、`moveContent()` | 分配新通知顺序，并在指定课程和置顶分组内移动。 |
| `_app` | [server.js](../../source/_app/server/src/server.js)、[db.js](../../source/_app/server/src/database/db.js)、[migrations.js](../../source/_app/server/src/database/migrations.js) | `app.use()`、`db.transaction()`、`migrate()` | 挂载路由，存储通知和阅读记录，在升级时取消旧排期。 |

## 5. 操作指南

### 1. 编辑和发布通知

**实现原理**　底部按钮传入 `draft` 或 `published`。首次创建保存版本 1，实际发布时写入 `published_at`。后续内容修改新增版本，单纯调整置顶或排序不产生版本。

**实现方法**

1. 填写标题和正文，点击「保存草稿」或「立刻发布」。`save(status)` 调用新建或更新接口，服务校验权限、正文、图片和状态。发布后通知进入学生列表。
2. 编辑已发布通知后点击「保存修改」，继续保持发布状态。学生上次看到的版本低于当前版本时，显示「已更新」。直接编辑已撤回原件的请求返回 `409`。

### 2. 排序、撤回、重新发布和删除

1. 勾选「置顶显示」后保存。使用「上移」和「下移」调整同组顺序，移动接口返回 `{ moved }`。
2. 展开已发布通知后点击「撤回」，确认时可填写原因。撤回后原通知及阅读记录仍可在教师端查看，学生后续获取列表时不会收到该条。
3. 在撤回卡片点击「重新发布」，核对预填内容后提交新建接口。新通知拥有独立编号，版本从 1 开始，阅读人数从 0 开始。
4. 展开草稿并点击「删除」。

### 3. 学生阅读与教师核对

**实现原理**　学生列表摘要与详情分开加载。阅读记录保存首次阅读时间、最近阅读时间和最大已读版本。延迟到达的旧版本登记不会降低已读版本。

**实现方法**

1. 学生点击卡片，`noticeDetail()` 获取正文和 `content_revision`。卡片仍展开、通知已发布且详情版本与列表一致时，页面展示正文，再按需要向阅读接口提交 `{ revision }`。
2. 阅读成功后，页面再次核对展开状态和版本，再更新该行标记和课程未读数。期间列表若更新为新版，旧响应保留新版的更新标记。撤回后移除对应正文缓存。无效版本返回 `400`，当前不可登记时返回 `409`。已归档课程的课程页未读数为零。
3. 教师点击「已读名单」，按需要比较学生的 `last_seen_revision` 与当前通知修订版本。

## 6. 测试

测试平铺在 `source/008-notices/test/`，以前缀 `server-` 和 `web-` 标识运行层。进入 `source/` 后执行。

```powershell
node --test "008-notices/test/*.test.js"
```

### 1. 本模块测试

| 层级 | 测试文件 | 测试内容 |
| --- | --- | --- |
| Web | [通知界面与阅读时序](../../source/008-notices/test/web-notice-reading.test.js) | 按钮提交对应状态，重新发布走新建接口。正文返回前收起不登记，列表更新时丢弃旧详情和旧阅读回写，撤回后移除学生卡片。 |
| Server | [通知管理与排序](../../source/008-notices/test/server-notice-management.test.js) | 教师发布、修改和撤回，学生可见性及课程权限。空请求体和无效方向都返回 `400`，合法移动遵守置顶分组边界。 |
| Server | [通知详情与版本阅读](../../source/008-notices/test/server-notice-reading.test.js) | 摘要、版本阅读、撤回隐藏、详情返回 `404`，以及重新发布后的独立阅读记录。 |
| Server | [旧排期迁移](../../source/008-notices/test/server-notice-schedule.test.js) | 取消已到期和未到期的旧排期，草稿保留原内容，已发布记录保持原发布时间。验证接口拒绝新的定时请求。 |

### 2. 浏览器与跨模块测试

| 测试文件 | 测试内容 |
| --- | --- |
| [通知编辑器浏览器测试](../../source/_app/test/browser/markdown-editor.spec.mjs) | 通知复用富文本编辑器，粘贴图片后保存并重新展开正文。 |
| [富文本图片权限测试](../../source/_shared/test/server-editor-images.test.js) | 私有图片上传、撤回通知的图片访问及课程复制后的访问边界。 |
| [阅读名单与退选测试](../../source/_shared/test/server-release-guards-cover-assignment-edits-deadline-clearing.test.js) | 学生完成阅读后若退选，教师名单中移除该学生的阅读记录。 |

学生首次进入通知栏目才加载列表；同一课程内保留已加载列表及按通知修订号缓存的正文。列表刷新发现新修订或撤回后立即清除对应旧正文。学生正在查看的栏目内，仅对已展开的更新通知自动拉取新正文，展示后才登记相应修订的已读；旧响应不得覆盖新内容。标题用原生按钮支持键盘展开；正文失败在卡片内提示并支持重试。教师富文本编辑器仅打开编辑对话框时加载。

学生操作见 [学生通知帮助](../help/student-notice.md)。

---

[返回文档目录](../README.md)
