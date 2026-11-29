# 008 · 通知

这个模块负责课程通知的编辑、发布、修订和阅读记录。下面只说明**每个文件负责什么，以及这些文件怎样配合**。

## 1. 模块能做什么

1. **编辑和保存通知**：教师填写标题和正文，保存草稿或修改允许编辑的通知。
2. **立即和定时发布通知**：教师立即发布通知，或设置未来时间交给后台发布。
3. **置顶、排序、撤回和删除草稿**：教师调整通知展示顺序，撤回已发布内容，或删除草稿。
4. **查看修订历史**：教师查看通知正文各版本，正文修改会使学生看到更新提示。
5. **阅读通知和更新未读状态**：学生读取摘要、展开正文，并按实际看到的版本登记阅读。
6. **查看学生阅读记录**：教师查看仍在课程名单中的读者、阅读时间及所见版本。

## 2. 界面与文件

### 教师通知管理

![教师通知管理](../assets/screenshots/notice-teacher.png)

**CourseNotices.vue** 负责教师通知列表、编辑表单、置顶排序、撤回、删除草稿、修订历史和阅读名单。正文输入使用 **RichTextEditor.vue**，阅读使用 **RichTextContent.vue**；学生通知由 **CourseNotices.vue（学生模式）** 展示。

## 3. 前端有哪些文件

### 文件关系图

从界面看：**课程综合页 → 教师或学生通知组件 → 正文与请求能力。** 箭头表示装配或调用。

```mermaid
flowchart TD
  C["TchCourseview.vue：教师课程综合页"] --> T["CourseNotices.vue：管理通知"]
  S["StuCourseview.vue：学生课程综合页"] --> N["CourseNotices.vue（学生模式）：阅读与未读提示"]
  T --> E["RichTextEditor.vue：编辑正文"]
  T --> V["RichTextContent.vue：展示正文"]
  N --> V
  T -->|"POST / PUT 通知"| R["apiRequest.js：与后端通信"]
  N -->|"GET 详情 · POST 阅读"| R
  N -.-> S
```

**CourseNotices.vue 按模式处理教师管理和学生阅读。** 学生模式按需读取正文并登记所见版本。 学生组件将未读数量通知课程页，不在浏览器里替代服务端阅读记录。

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| CourseNotices.vue | 编辑富文本通知，保存草稿/定时/立即发布，置顶排序、撤回、删除草稿，查看阅读人和修订历史。 |
| CourseNotices.vue（学生模式） | 加载通知摘要，显示未读/更新/撤回，展开读取详情并按所见版本登记阅读，更新课程未读数。 |
| apiRequest.js | 发送请求、附带登录凭证，接收结果并处理登录失效。 |
| RichTextEditor.vue | 提供通知正文的富文本编辑。 |
| RichTextContent.vue | 显示通知正文和修订内容。 |

### 前端接口契约

- 教师表单提交 `title`、`content`、`content_format`、`status` 和发布设置，保存成功后刷新通知。失败时显示 `message` 并保留输入。
- 学生先读取详情，再用详情中的 `content_revision` 作为 `revision` 上报阅读，按结果更新未读提示。

## 4. 后端有哪些文件

后端文件运行在服务器上。通知路由负责接收请求，通知服务统一处理状态、内容版本和阅读记录，维护任务负责触发到期发布。

### 文件关系图

从入口看：**网页请求 → routes.js → service.js；定时任务 → service.js。** 两条路径共用通知服务。

```mermaid
flowchart TD
  I["server.js：分发通知请求"] -->|"/api/notices"| R["routes.js：通知"]
  R --> S["service.js：通知与阅读"]
  M["maintenance.js：到期检查"] -->|"publishDueNotices"| S
  S --> C["content.js / 编辑器图片检查<br/>处理正文格式和引用"]
  S --> O["contentOrder.js：调整顺序"]
  S --> D["db.js：通知、修订版本和阅读记录"]
```

**通知状态、修订版本和阅读规则集中在 service.js，页面与后台任务都调用它。** 排序只交换同置顶状态的通知，正文修改和位置修改采用不同处理。

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| routes.js（通知） | 接收通知列表/详情、创建/更新、阅读登记/阅读人、撤回/删除与移动，执行认证角色检查。 |
| service.js（通知与阅读） | 校验标题正文/图片/发布时间，管理草稿、定时、发布、撤回及正文修订；保存版本阅读并查询读者。 |
| server.js | 接收请求并分发给对应模块，把处理结果返回前端。 |
| db.js | 提供数据库连接，支持业务记录的读取和更新。 |
| maintenance.js | 启动时及每 30 秒触发到期通知发布检查。 |
| contentOrder.js | 在同一课程及相同置顶状态内调整通知顺序。 |

### 后端接口契约

- `POST /api/courses/:id/notices` 返回 `201` 和通知记录。`PUT /api/notices/:id` 返回更新后的记录，编辑已撤回通知返回 `409`。
- `POST /api/notices/:id/read` 接收 `revision`，返回 `{ message }`。无效版本返回 `400`，当前不可登记阅读返回 `409`。

## 5. 一次操作怎样经过这些文件

### 编辑和保存通知

1. **CourseNotices.vue** 收集标题、正文、格式、置顶和发布设置，经 **apiRequest.js → server.js → routes.js（通知）** 交给 **service.js（通知与阅读）**。 新建用 `POST /api/courses/:id/notices`，编辑用 `PUT /api/notices/:id`。请求包含 `title`、`content` 和 `content_format` 等字段，成功返回保存后的通知记录。已撤回的通知修改时返回 `409`。
2. 服务检查教师、课程写权限、标题和正文；HTML 经清洗并检查正文图片引用，再通过 **db.js** 保存。
3. 已发布通知不能直接改回草稿或定时；已撤回通知不能再编辑。保存失败时显示原因，成功后刷新通知列表。正文变化的版本处理见本节“查看修订历史”。

```mermaid
flowchart TD
  N1["CourseNotices.vue / RichTextEditor.vue：编辑通知"]
  N2["apiRequest.js → server.js → routes.js（通知）"]
  N3["service.js：检查权限、状态、正文与图片"]
  N4["db.js：保存草稿或允许的修改"]
  N5["CourseNotices.vue：刷新通知列表"]
  N1 -->|"POST 新建 · PUT 保存通知"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"返回通知记录"| N5
```

### 立即和定时发布通知

1. **CourseNotices.vue** 选择立即或定时发布，通过通知路由交给 **service.js**。立即发布保存为已发布，定时发布要求有效的未来北京时间。 立即发布用 `status: published`，定时用 `status: scheduled` 与 `scheduled_at`。无效定时时间返回 `400`。`publishDueNotices()` 返回当次发布数量。
2. 定时通知先存入 **db.js**，由 **maintenance.js** 在启动时及每 30 秒调用到期发布检查，每批最多 100 条，只发布课程仍进行中的通知。
3. 课程归档会将定时通知改回草稿并清除定时时间，课程恢复不会自动恢复这些定时安排。
4. 教师刷新后看到实际状态；学生列表只在发布后返回通知摘要。

```mermaid
flowchart TD
  N1["CourseNotices.vue：选择立即或定时发布"]
  N2["apiRequest.js → server.js → routes.js（通知）→ service.js"]
  N3["db.js：立即发布，或保存未来定时"]
  N4["maintenance.js：检查到期且课程进行中的定时通知"]
  N5["service.js：发布到期通知 → 师生列表读取新状态"]
  N1 -->|"status 和 scheduled_at"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"publishDueNotices()"| N5
```

### 置顶、排序、撤回和删除草稿

1. **CourseNotices.vue** 收集相应操作，经 **apiRequest.js** 交给 **routes.js（通知）** 与 **service.js** 检查权限和当前状态。 置顶用 `PUT /api/notices/:id` 传 `pinned`，移动用 `POST /api/notices/:id/move` 传 `direction` 并返回 `{ moved }`，撤回用 `POST /api/notices/:id/withdraw`，删除用 `DELETE /api/notices/:id`。删除非草稿返回 `400`。
2. 置顶修改展示优先级，移动使用 **contentOrder.js**，只在同一课程、相同置顶状态内交换顺序；这类修改不增加正文版本。
3. 撤回保留通知和历史，学生之后只见撤回占位，不返回原正文。只有草稿可以删除，定时通知需先改回草稿；已撤回通知不能重新编辑。
4. 数据库更新后返回结果，教师列表及学生可见状态在刷新时更新。

```mermaid
flowchart TD
  N1["CourseNotices.vue：选择置顶、移动、撤回或删除"]
  N2["apiRequest.js → server.js → routes.js（通知）"]
  N3["service.js：检查状态<br/>contentOrder.js 处理同置顶范围的移动"]
  N4["db.js：更新顺序、撤回状态或删除草稿"]
  N5["页面刷新；学生对撤回项只显示占位"]
  N1 -->|"PUT 置顶 · POST 移动或撤回"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"返回 moved 或 message"| N5
```

### 查看修订历史

1. 教师保存时，**service.js（通知与阅读）** 比较标题、正文和正文格式；这些内容变化会增加 **content_revision** 并保存版本，仅改变置顶等设置不增加版本。
2. **CourseNotices.vue** 打开修订历史，经 **apiRequest.js** 请求通知详情，服务端检查教师权限并返回版本记录。 教师详情响应包含 `revisions`。内容修改增加 `content_revision`，可据版本号核对选中的正文。
3. **RichTextContent.vue** 显示选中版本。学生没有看到当前版本时，服务端将该通知计入更新或未读提示。

```mermaid
flowchart TD
  N1["CourseNotices.vue：保存标题或正文变化"]
  N2["service.js：增加正文版本 → db.js 保存修订记录"]
  N3["CourseNotices.vue：打开历史 → apiRequest.js 请求详情"]
  N4["routes.js / service.js：返回教师可见版本历史"]
  N5["RichTextContent.vue：显示选中修订版本"]
  N1 --> N2
  N2 --> N3
  N3 -->|"GET /api/notices/:id"| N4
  N4 -->|"返回 revisions"| N5
```

### 阅读通知和更新未读状态

1. **CourseNotices.vue（学生模式）** 经 **apiRequest.js** 读取摘要列表。服务端返回已发布与已撤回通知，撤回项只含占位信息；从未读过标为未读，读过但版本落后标为更新。
2. 展开已发布通知后，组件单独读取完整详情，成功取得正文后才将实际所见版本提交到阅读接口。 列表为 `GET /api/courses/:id/notices`，详情为 `GET /api/notices/:id`。登记用 `POST /api/notices/:id/read` 提交 `{ revision }`，成功返回 `message`，版本无效返回 `400`。
3. **service.js** 只接受学生、已发布通知及不大于当前版本的有效版本号，通过 **db.js** 保存首次、最近阅读时间和已见最大版本，避免旧阅读请求抹掉新进度。
4. 结果返回后更新列表和课程未读数。未读数统计尚未看到当前版本的已发布通知，归档课程未读数为零。

```mermaid
flowchart TD
  N1["CourseNotices.vue（学生模式）：读取摘要和未读状态"]
  N2["apiRequest.js → routes.js（通知）→ service.js"]
  N3["学生展开 → 单独读取已发布通知正文"]
  N4["按实际所见版本提交阅读记录 → db.js 保存阅读进度"]
  N5["CourseNotices.vue（学生模式）：更新标记并通知课程页刷新未读数"]
  N1 -->|"GET 通知列表和详情"| N2
  N2 --> N3
  N3 -->|"POST 阅读 · revision"| N4
  N4 -->|"返回阅读登记结果"| N5
```

### 查看学生阅读记录

1. **CourseNotices.vue** 打开阅读名单，经 **apiRequest.js → server.js → routes.js（通知）** 请求读者数据。
2. **service.js（通知与阅读）** 检查教师与课程权限，读取当前仍在课学生的阅读记录并返回。 返回学生阅读记录数组。每条包括 `username`、`name`、`first_read_at`、`last_read_at` 与 `last_seen_revision`。
3. 教师列表的已读人数表示已登记阅读的在课学生人数，不要求每个人已看过最新版本；判断更新是否已读需结合所见版本。

```mermaid
flowchart TD
  N1["CourseNotices.vue：打开阅读名单"]
  N2["apiRequest.js → server.js → routes.js（通知）"]
  N3["service.js：授权并查询在课学生阅读记录"]
  N4["db.js 返回时间和所见版本 → 页面展示阅读名单"]
  N1 -->|"GET /api/notices/:id/readers"| N2
  N2 --> N3
  N3 -->|"返回 last_seen_revision"| N4
```

## 6. 想改功能，先看哪个文件

| 想改的内容 | 先看这些文件 |
| --- | --- |
| 编辑和保存通知的界面、规则或处理过程 | CourseNotices.vue、RichTextEditor.vue；routes.js（通知）、service.js（通知与阅读） |
| 立即和定时发布通知的界面、规则或处理过程 | CourseNotices.vue；service.js（通知与阅读）、maintenance.js |
| 置顶、排序、撤回和删除草稿的界面、规则或处理过程 | CourseNotices.vue；service.js（通知与阅读）、contentOrder.js |
| 查看修订历史的界面、规则或处理过程 | CourseNotices.vue、RichTextContent.vue；service.js（通知与阅读） |
| 阅读通知和更新未读状态的界面、规则或处理过程 | CourseNotices.vue（学生模式）；routes.js（通知）、service.js（通知与阅读） |
| 查看学生阅读记录的界面、规则或处理过程 | CourseNotices.vue；service.js（通知与阅读）、routes.js（通知） |

---

返回文档目录 · 查找文件职责
