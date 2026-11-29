# 009 · 课程资料

这个模块负责课程资料的上传、修改、下载和学生下载统计。

## 1. 模块能做什么

1. **查看和刷新资料列表**：师生按课程访问权限读取资料标题、说明、文件大小和下载信息。
2. **上传和修改资料**：教师新建资料、修改标题说明，或替换已有文件。
3. **暂停、恢复和取消资料上传**：教师保留大文件上传进度，重新选择文件后续传，或取消未完成上传。
4. **排序和删除资料**：教师调整资料显示顺序，或删除资料记录及待清理文件。
5. **下载资料和管理本机任务**：师生下载有权访问的资料，桌面端支持暂停、继续、取消及打开目录。
6. **登记和查看下载记录**：记录学生完整下载次数与时间，供教师查看资料下载明细。

分片传输复用与学生提交相同的上传能力，见 005；桌面原生下载和服务地址配置见 010。

## 2. 界面与文件

### 教师资料列表

![教师资料列表](../assets/screenshots/material-teacher.png)

**CourseMaterials.vue** 负责资料列表、上传、修改文字或替换文件、排序删除，以及下载明细。文件选择使用 **FileDropZone.vue**，下载任务使用 **DownloadTaskPanel.vue**。

### 学生资料列表

![学生资料列表](../assets/screenshots/material-student.png)

**CourseMaterials.vue（学生模式）** 负责学生资料标题、说明、大小、刷新和下载入口；**useDownload.js** 处理浏览器或桌面下载，下载任务组件显示进度、完成状态及打开位置入口。

## 3. 前端有哪些文件

前端文件运行在网页界面中，教师和学生资料组件共用上传、下载及文件选择能力。

### 文件关系图

从界面看：**教师或学生资料组件 → 上传或下载工具 → 请求或桌面桥接。** 箭头上的文字说明各条路径的用途。

```mermaid
flowchart TD
  T["CourseMaterials.vue：教师资料管理"] --> F["FileDropZone.vue：选择文件"]
  T -->|"POST 上传会话"| U["useChunkUpload.js：分片上传与恢复"]
  T -->|"PUT 资料说明"| R["apiRequest.js：文字修改和列表请求"]
  S["CourseMaterials.vue（学生模式）：学生资料列表"] --> R
  T --> P["downloads.js：整理资料下载参数"]
  S --> P
  P --> D["useDownload.js：统一下载"]
  D -->|"下载票据 / 本机任务"| B["浏览器下载票据，或 bridge.js → main.rs"]
  T --> V["DownloadTaskPanel.vue：显示任务"]
  S --> V
```

**资料组件决定要做什么，上传工具传输文件，downloads.js 整理目标，useDownload.js 执行下载。** 文字修改可以不传文件，下载完成统计由服务器单独登记。

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| CourseMaterials.vue | 紧凑表格显示资料，上传、修改文字/替换文件、排序删除、下载与查看学生下载明细。 |
| CourseMaterials.vue（学生模式） | 显示资料标题/说明/大小，刷新和下载，展示桌面下载完成与打开位置入口。 |
| downloads.js（资料下载参数） | 从资料行生成接口目标、票据、文件名与大小，供统一下载逻辑使用。 |
| apiRequest.js | 发送请求、附带登录凭证，接收结果并处理登录失效。 |
| FileDropZone.vue | 选择或拖放资料文件，显示文件大小与限制。 |
| useChunkUpload.js | 传输资料分片，支持暂停、恢复、取消及完成结果确认。 |
| useDownload.js | 按下载参数请求票据或调用桌面下载能力，维护下载任务。 |
| DownloadTaskPanel.vue | 显示下载进度、状态和可用操作。 |

### 前端接口契约

- 资料表单将 `title` 和 `description` 交给普通修改或分片上传。上传进度使用服务端返回的 `uploaded_bytes`，会话结果未确认时保留恢复线索。
- `useDownload.js` 接收 `endpoint`、`ticket`、`fileName` 和 `fileSize`，按客户端使用浏览器票据或桌面下载任务。

## 4. 后端有哪些文件

后端文件运行在服务器上，资料路由负责管理和列表，资料保存服务统一普通与分片保存，资料文件服务负责下载授权和计数。

### 文件关系图

从入口看：**资料路由或上传会话 → 资料保存服务；下载路由 → 资料文件服务。** 两条上传路径使用同一业务保存规则。

```mermaid
flowchart TD
  I["server.js：分发请求"] -->|"/api/materials"| R["routes.js：资料"]
  I -->|"/api/upload-sessions"| U["uploadSessionApi.js / uploadSessions.js：上传会话"]
  R --> S["service.js：资料保存"]
  U --> S
  R --> F["files.js：资料文件与计数"]
  I -->|"POST 下载票据"| T["downloadApi.js：下载票据"]
  T --> F
  S --> D["db.js：资料记录与文件清理任务"]
  F --> C["db.js：学生下载记录与完成事件"]
  F --> B["资料文件存储：发送文件"]
```

**资料记录由保存服务处理，文件响应和学生下载次数由 files.js 处理。** 下载票据兑现时再次授权，桌面完成事件按下载编号去重。

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| routes.js（资料） | 资料列表、普通创建/更新、移动/删除、幂等状态、下载明细、文件与桌面下载完成登记。 |
| service.js（资料保存） | 验证资料权限、标题说明及必需文件，统一普通/分片创建与替换，删除或替换登记旧文件清理。 |
| files.js（资料文件与计数） | 授权发送文件；完整浏览器下载成功后登记次数，桌面完成事件按 download_id 去重。 |
| server.js | 接收请求并分发给对应模块，把处理结果返回前端。 |
| db.js | 提供数据库连接，支持业务记录的读取和更新。 |
| access.js | 检查课程或作业的访问与写入权限，识别个人或小组主体。 |
| uploadSessions.js | 接收资料分片，完成后调用同一资料保存服务。 |
| downloadApi.js | 签发并兑现下载票据，资料下载时重新检查权限。 |
| contentOrder.js | 调整课程资料的相邻展示顺序。 |

### 后端接口契约

- `GET /api/courses/:id/materials` 返回资料数组。`PUT /api/materials/:id` 支持仅更新文字，成功返回保存结果，课程无写权限时拒绝更新。
- `POST /api/materials/:id/download-completed` 接收 `download_id` 并返回 `{ counted, message }`。相同下载编号重报时 `counted` 为 `false`。

## 5. 一次操作怎样经过这些文件

### 查看和刷新资料列表

1. **CourseMaterials.vue** 在教师或学生模式下 打开或刷新时，经 **apiRequest.js → server.js → routes.js（资料）** 请求课程资料。 请求按课程编号返回资料数组。课程访问权限不足时显示错误，重试时重新读取列表。
2. 后端使用 **access.js** 检查教师归属或学生课程关系，再通过 **db.js** 按顺序读取资料和累计下载信息。归档课程仍按课程访问权限读取。
3. 结果返回对应组件；加载失败显示错误并支持重试，不将失败当作空列表。

```mermaid
flowchart TD
  N1["CourseMaterials.vue（教师或学生模式）：打开或刷新"]
  N2["apiRequest.js → server.js → routes.js（资料）"]
  N3["access.js：检查课程访问权限"]
  N4["db.js：按顺序读取资料及统计"]
  N5["资料组件显示列表或加载失败提示"]
  N1 -->|"GET /api/courses/:id/materials"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"资料数组或加载失败"| N5
```

### 上传和修改资料

1. **CourseMaterials.vue** 收集标题、说明和文件；新建必须有文件，修改可以只改文字。当前教师页面单文件上限为 10 GiB，服务端资料上限由 **config.js** 配置，默认 10240 MiB，与作业源文件限制分别设置。
2. 有文件时复用 **useChunkUpload.js**，经上传会话服务传输并完成；只修改文字时走普通请求到 **routes.js（资料）**。普通上传使用 **requestTracking.js** 记录请求结果，分片完成使用会话状态确认。 分片创建传 `kind: material`、`course_id` 或 `material_id`、文件清单与 `metadata`。仅改文字调用 `PUT /api/materials/:id`，提交 `title`、`description`。分片会话通过 `complete` 获得保存结果，页面据此刷新。
3. 两条路径调用 **service.js（资料保存）**，检查课程写权限、标题和文件，处理安全文件名及相对存储键。在同一事务内保存记录、成功回调和旧文件清理登记。
4. 只有确认保存成功后刷新列表。替换旧文件由存储清理流程处理；课程归档或保存失败时显示原因并保留恢复信息。

```mermaid
flowchart TD
  N1["CourseMaterials.vue：编辑标题说明并选择文件"]
  N2["有文件 → useChunkUpload.js 与上传会话<br/>仅文字 → apiRequest.js 与资料路由"]
  N3["service.js（资料保存）：校验权限、内容和文件"]
  N4["db.js：保存资料并登记替换旧文件的清理"]
  N5["确认业务保存成功 → 刷新教师资料列表"]
  N1 -->|"POST 上传会话 · PUT 文字修改"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"确认资料保存结果"| N5
```

### 暂停、恢复和取消资料上传

1. **CourseMaterials.vue** 将暂停、继续和取消交给 **useChunkUpload.js**，上传缓存保存会话线索。
2. 继续时查询服务器已收到的偏移，检查重新选择的文件，再按分片摘要继续传输；**uploadSessions.js** 验证范围、长度和完整性。 续传查询 `GET /api/upload-sessions/:id`，以 `uploaded_bytes` 为确认偏移。取消用 `DELETE /api/upload-sessions/:id`，成功返回 `{ cancelled: true }`，保存中返回 `409`。
3. 取消清理未完成会话；正在校验和业务保存的会话不能取消，需要查询最终结果。传输完成后仍需资料保存成功才能更新列表。

```mermaid
flowchart TD
  N1["CourseMaterials.vue：暂停、继续或取消上传"]
  N2["useChunkUpload.js：读取缓存并查询会话"]
  N3["uploadSessionApi.js / uploadSessions.js：返回偏移或处理取消"]
  N4["重新选择匹配文件后续传 → 完成会话并保存资料"]
  N5["页面更新进度和最终保存结果"]
  N1 --> N2
  N2 -->|"GET 会话 · uploaded_bytes"| N3
  N3 -->|"DELETE 会话 · cancelled"| N4
  N4 --> N5
```

### 排序和删除资料

1. **CourseMaterials.vue** 接收上下移动或删除操作，经 **apiRequest.js** 交给 **routes.js（资料）**，后端检查课程写权限。 排序用 `POST /api/materials/:id/move` 传 `direction`，响应 `{ moved }`。删除用 `DELETE /api/materials/:id`，响应 `{ message }`。失败时显示服务端原因。
2. 排序调用 **contentOrder.js** 在本课程内交换相邻顺序；删除调用 **service.js（资料保存）**，先登记文件清理，再删除资料记录。
3. 结果返回后刷新列表，实际附件由存储服务检查引用后清理。归档课程不允许此类写入。

```mermaid
flowchart TD
  N1["CourseMaterials.vue：移动或确认删除"]
  N2["apiRequest.js → server.js → routes.js（资料）"]
  N3["contentOrder.js 调整顺序<br/>或 service.js（资料保存）处理删除"]
  N4["db.js：保存顺序或登记清理并删除资料"]
  N5["CourseMaterials.vue：刷新列表"]
  N1 -->|"POST 资料移动 · DELETE 资料"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"返回 moved 或 message"| N5
```

### 下载资料和管理本机任务

1. **downloads.js（资料下载参数）** 从资料行生成目标、文件名和大小，**useDownload.js** 选择浏览器或桌面下载路径。
2. 浏览器先请求下载票据，票据包含用户、认证版本与资料标识，有效期 5 分钟；**downloadApi.js** 兑现时再次授权，调用 **files.js（资料文件与计数）** 发送文件。 浏览器票据传 `{ kind: 'material', id }`，取得 `{ url }` 后请求文件。桌面端通过 `saveDownloadFile` 创建本机任务。票据过期会返回 `401`，可重新发起下载。
3. 桌面通过 **window.mohenDesktop**，由 **bridge.js → main.rs** 创建本机任务，支持暂停、继续、取消和打开目录；文件保存后上报资料下载完成。
4. **DownloadTaskPanel.vue** 显示任务结果。课程归档后下载仍需有效课程访问权限，票据过期或权限失效时需重新请求。

```mermaid
flowchart TD
  N1["资料组件 → downloads.js：整理目标和文件名"]
  N2["useDownload.js：选择浏览器或桌面路径"]
  N3["浏览器经票据兑现；桌面经 bridge.js → main.rs<br/>files.js 检查资料权限并发送文件"]
  N4["浏览器接收文件或桌面任务保存文件"]
  N5["DownloadTaskPanel.vue：显示结果<br/>桌面保存后上报完成"]
  N1 --> N2
  N2 -->|"POST 下载票据 / saveDownloadFile"| N3
  N3 --> N4
  N4 -->|"文件或桌面任务结果"| N5
```

### 登记和查看下载记录

1. **files.js（资料文件与计数）** 在学生普通下载完整 200 响应成功结束后登记；教师下载、HEAD、Range 响应，以及带桌面下载编号的响应不直接增加次数。
2. 桌面保存后调用完成接口，服务端检查学生资料访问权限和编号格式，再按 **download_id** 在事件表中去重。该上报不另行验证本机文件内容。 桌面上报 `POST /api/materials/:id/download-completed`，传 `download_id`，返回 `counted` 与 `message`。教师用 `GET /api/materials/:id/downloads` 查询明细。
3. **db.js** 保存每名学生的次数、首次和最近下载时间，列表汇总累计次数；教师在 **CourseMaterials.vue** 请求下载明细，由资料路由授权查询。
4. 结果返回教师明细窗口。浏览器响应计数与桌面完成上报使用不同登记时机，避免同次桌面下载重复累计。

```mermaid
flowchart TD
  N1["浏览器完整响应结束，或桌面文件保存后上报"]
  N2["files.js：检查学生身份和登记条件"]
  N3["桌面完成事件按 download_id 去重"]
  N4["db.js：更新次数、首次及最近下载时间"]
  N5["CourseMaterials.vue → routes.js（资料）：读取教师下载明细"]
  N1 -->|"POST 下载完成 · download_id"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"GET 下载明细"| N5
```

## 6. 想改功能，先看哪个文件

| 想改的内容 | 先看这些文件 |
| --- | --- |
| 查看和刷新资料列表的界面、规则或处理过程 | CourseMaterials.vue（教师或学生模式）；routes.js（资料） |
| 上传和修改资料的界面、规则或处理过程 | CourseMaterials.vue、useChunkUpload.js；routes.js（资料）、service.js（资料保存）、requestTracking.js |
| 暂停、恢复和取消资料上传的界面、规则或处理过程 | CourseMaterials.vue、useChunkUpload.js；uploadSessions.js |
| 排序和删除资料的界面、规则或处理过程 | CourseMaterials.vue；routes.js（资料）、contentOrder.js、service.js（资料保存） |
| 下载资料和管理本机任务的界面、规则或处理过程 | downloads.js（资料下载参数）、useDownload.js、DownloadTaskPanel.vue；downloadApi.js、files.js（资料文件与计数）、main.rs |
| 登记和查看下载记录的界面、规则或处理过程 | CourseMaterials.vue；files.js（资料文件与计数）、routes.js（资料） |

---

返回文档目录 · 查找文件职责
