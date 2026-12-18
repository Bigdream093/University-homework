# 009 · 课程资料

## 课程资料与下载统计规则

常规课程的教师可上传附件、修改标题和说明、替换文件、调整顺序、删除资料并查看学生下载明细。师生共用同一个资料顺序。课程归档后，仍有访问权限的师生可继续查阅和下载，资料管理操作进入只读状态。

上传附件使用分片会话，只修改文字时走普通更新请求。服务端确认资料保存后，页面才刷新列表。浏览器完整响应和桌面文件落盘采用不同的统计时机，资料表里的下载次数是学生完整下载的累计次数。分片规则见 [005 学生作业提交](005-submissions.md)，桌面运行与服务地址见 [部署操作手册](../../release/deploy/README.md#客户端使用)。

## 1. 模块功能

1. **查看和刷新资料**　师生查看标题、文件名、大小、下载次数和上传时间，学生可手动刷新。
2. **上传、修改和替换**　教师新建资料时选择附件。编辑已有资料时可仅修改标题和说明，也可换文件。
3. **暂停、续传和取消上传**　分片上传可暂停和取消，重新提交匹配的文件和表单后可接续原会话。
4. **排序和删除**　教师可将一条资料移到顶部，或与相邻资料交换位置。删除时由服务器安排附件清理。
5. **下载和查看统计**　网页端把下载交给浏览器。桌面端显示本机下载任务。教师可查看每名学生的下载次数及时间。

## 2. 界面设计

教师和学生的资料列表使用统一的数据页宽度。标题和文件名根据可用空间伸缩，鼠标停在省略的文本上可查看完整内容。

资料列表使用白色表面。上传主操作和拖放激活状态使用靛蓝，错误提示使用红色。

### 页面状态与显示规则

| 页面或状态 | 显示与可用操作 |
| --- | --- |
| 教师资料列表 | 左侧显示「上传资料」，右侧显示「刷新资料」。Windows 版还提供「查看已下载」。排序列提供「移到顶部」「上移」「下移」。 |
| 学生资料列表 | 右侧显示「刷新资料」。Windows 版还提供「查看已下载」。刷新后按教师保存的顺序显示资料。 |
| 加载失败 | 显示具体错误和「重试」。学生首次加载时显示「正在加载学习资料…」。 |
| 无资料 | 学生端在加载成功且结果为空后显示「老师还没有上传学习资料」。 |
| 新建或编辑资料 | 表单包含标题、可选说明和文件。新建必须选文件，编辑时可保留原文件。说明保存在记录中，当前列表无说明列。 |
| 分片上传中 | 显示上传进度、已传大小和状态。传输阶段可暂停，界面按会话阶段提供「取消上传」。 |
| 已暂停或结果待确认 | 保持表单及会话恢复线索。点「继续上传」接续分片，结果待确认时点「查询结果」。处于服务端保存阶段时无法取消。 |
| 课程已归档 | 教师端的上传、编辑、排序和删除控件禁用。师生可刷新和下载。Windows 版可查看本机下载记录，教师还可查看学生下载统计。 |

### 1. 教师管理与上传

在课程详情打开「学习资料」，点击「上传资料」。对话框显示标题、可选说明、文件选择区和单文件上限。点击选择或拖入附件。选中后，绿色卡片显示文件名、大小和「更换文件」「移除文件」。点击右下角的「保存」才开始上传。点击现有行中的「编辑」可修改文字或替换附件。

![上传资料对话框显示标题、可选说明、拖拽选文件区域、单文件上限与关闭和保存按钮](../assets/screenshots/009-material-upload.png)

![教师选好附件后可更换或移除，点击保存开始上传](../assets/screenshots/009-material-selected.png)

编辑时由 CourseMaterials.vue 向 FileDropZone.vue 传入原资料，显示当前文件名和大小。只编辑文字时保留原附件。选择「替换文件」后，卡片同时显示新文件和被替换的文件名。点击「取消替换」清空本地新选择，保留原文件和已编辑的文字。新文件保存成功后才替换原附件。

![编辑资料时查看当前文件](../assets/screenshots/009-material-existing.png)

![保存前核对替换文件或取消替换](../assets/screenshots/009-material-replace.png)

网络中断后先等待自动恢复。自动重试耗尽后，可选择「继续上传」保留进度，或确认「重新上传」，保留当前文件、标题和说明，从头上传。

![教师上传资料中断时的恢复操作](../assets/screenshots/009-material-recovery.png)

「移到顶部」直接把当前资料移到第一行。「上移」「下移」分别与相邻行交换。第一行禁用「移到顶部」和「上移」，最后一行禁用「下移」。通过「查看下载记录」可核对每名学生的累计次数、首次和最近下载时间。

![教师资料列表，排序列显示移到顶部、上移和下移](../assets/screenshots/009-teacher-materials.png)

### 2. 学生查阅与下载

在课程详情打开「学习资料」，按标题和文件名定位资料，点击「下载」取得附件。「刷新资料」会重新读取当前课程的表格。

![学生资料列表按教师保存的顺序显示附件](../assets/screenshots/009-student-materials.png)

Windows 师生点击「查看已下载」可查看当前账号的本机下载记录，并定位仍在原位置的文件。Windows 优先在资源管理器中选中该文件，无法选中时尝试打开该文件所在的文件夹。定位逻辑见 [download_location.rs](../../release/deploy/desktop/src-tauri/src/download_location.rs)。找不到原文件时保留记录，显示「文件已移动或删除」。保存位置不可访问时显示「暂时无法访问保存位置」。旧 Windows 客户端显示「打开下载文件夹」。浏览器版通过浏览器的「下载」菜单查看已下载文件。教师行内的「查看下载记录」用于查看学生下载统计。

## 3. 前端

### 文件关系图

```mermaid
flowchart TD
  C["师生课程页"] -->|"挂载"| M["CourseMaterials.vue · 资料列表与表单"]
  M -->|"列表与管理"| A["apiRequest.js · 接口请求"]
  M -->|"选择文件"| F["FileDropZone.vue · 文件选择"]
  M -->|"保存和续传"| U["useChunkUpload.js · 上传"]
  M -->|"组装参数并发起下载"| D["downloads.js / useDownload.js"]
  M -->|"传入任务状态"| P["DownloadTaskPanel.vue · 桌面任务"]
```

**文件关系说明**

1. **同一组件支持师生两种视图**　教师页加载并周期刷新资料，学生页在资料页签激活时加载，也可手动刷新。后台加载失败可以重试。
2. **上传与下载**　文件存在时启动分片会话，纯文字修改委托普通更新。点击下载时，`materialFileDownload()` 生成请求参数，`useDownload()` 根据宿主能力使用浏览器票据或桌面桥接。

### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 009 所属 | [CourseMaterials.vue](../../source/009-materials/web/CourseMaterials.vue) | `save()`、`moveMaterial()`、`showReaders()` | 管理上传表单、三种单条排序操作和学生下载明细。 |
| `_shared` | [DownloadHistory.vue](../../source/_shared/web/shared/files/download/DownloadHistory.vue) | 「查看已下载」 | 按桌面桥接能力显示本机下载记录和文件状态。 |
| 009 所属 | [downloads.js](../../source/009-materials/web/downloads.js) | `materialFileDownload()` | 返回文件接口、资料票据参数、下载文件名及大小。 |
| `_shared` | [TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue)、[StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue) | 「学习资料」页签 | 挂载资料组件，提供课程编号、归档或页签激活状态。 |
| `_shared` | [useAsyncList.js](../../source/_shared/web/shared/ui/list/useAsyncList.js)、[useRefresh.js](../../source/_shared/web/shared/ui/list/useRefresh.js)、[apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `load()`、`cancel()`、认证请求 | 加载、刷新、取消旧请求及处理失败提示。 |
| `_shared` | [FileDropZone.vue](../../source/_shared/web/shared/files/upload/FileDropZone.vue)、[useChunkUpload.js](../../source/_shared/web/shared/files/upload/useChunkUpload.js) | `start()`、`pause()`、`cancel()` | 选择附件，启动或恢复会话，按阶段提供暂停、取消和进度。 |
| `_shared` | [useDownload.js](../../source/_shared/web/shared/files/download/useDownload.js)、[DownloadTaskPanel.vue](../../source/_shared/web/shared/files/download/DownloadTaskPanel.vue) | `start()`、`resume()`、`openFolder()` | 请求下载票据或调起桌面任务，管理本机下载进度。 |
| 桌面运行 | [bridge.js](../../release/deploy/desktop/src-tauri/src/bridge.js)、[main.rs](../../release/deploy/desktop/src-tauri/src/main.rs) | `saveDownloadFile`、`start_download` | 桥接本机传输、落盘、完成上报和打开文件夹。 |

## 4. 后端

### 文件关系图

```mermaid
flowchart TD
  R["routes.js · 资料接口"] -->|"保存、排序和删除"| S["materials/service.js · 资料记录"]
  U["uploadSessions.js · 分片完成"] -->|"复用保存"| S
  R -->|"文件与计数"| F["materials/files.js · 下载登记"]
  T["downloadApi.js · 下载票据"] -->|"凭票取文件"| F
  S -->|"移到顶部或交换相邻位置"| O["contentOrder.js · 排序"]
  S -->|"资料及待清理文件"| D["db.js · 持久化"]
  F -->|"下载记录"| D
```

**文件关系说明**

1. **资料保存**　普通接口和分片会话走同一个保存服务。创建、替换、旧文件清理登记和分片完成结果可在同一事务内处理。删除资料先登记附件清理并删除记录，文件由存储服务后续处理。
2. **下载授权和登记**　直接文件接口和票据兑换共用文件服务，取文件时重新校验课程权限。浏览器完整传输和桌面完成上报分开登记，桌面端以下载编号去重。

### 常见文件和功能

| 归属 | 文件 | 方法或接口 | 作用 |
| --- | --- | --- | --- |
| 009 所属 | [routes.js](../../source/009-materials/server/routes.js) | `GET /api/courses/:id/materials`、`POST /api/courses/:id/materials`、`PUT /api/materials/:id` | 区分读取与写入权限，按顺序返回资料，处理普通新建和更新。 |
| 009 所属 | [routes.js](../../source/009-materials/server/routes.js) | `POST /api/materials/:id/move`、`DELETE /api/materials/:id`、`GET /api/materials/:id/downloads` | 将三种排序请求交给资料服务，提供删除和教师下载明细入口。 |
| `_shared` | [materials/service.js](../../source/_shared/server/shared/business/materials/service.js) | `materialAccess()`、`moveMaterial()`、`saveMaterial()`、`saveMaterialSession()`、`deleteMaterial()` | 资料授权、单条排序、文字及文件校验、事务保存和旧附件清理登记。 |
| `_shared` | [materials/files.js](../../source/_shared/server/shared/business/materials/files.js)、[downloadApi.js](../../source/_shared/server/shared/files/download/downloadApi.js) | `serveMaterialFile()`、`recordCompletedResumableDownload()`、`POST /api/downloads/ticket` | 文件发送、浏览器计数、桌面完成去重及票据签发。 |
| `_shared` | [uploadSessionApi.js](../../source/_shared/server/shared/files/upload/uploadSessionApi.js)、[uploadSessions.js](../../source/_shared/server/shared/files/upload/uploadSessions.js)、[requestTracking.js](../../source/_shared/server/shared/files/upload/requestTracking.js) | `/api/upload-sessions`、`completeUploadSession()`、`runTrackedOperation()` | 校验分片和完成会话，或按普通请求编号查询和复用保存结果。 |
| `_shared` | [contentOrder.js](../../source/_shared/server/shared/business/contentOrder.js)、[storage/service.js](../../source/_shared/server/shared/files/storage/service.js) | `moveContent()`、`queueCleanup()` | 在本课程内交换顺序，登记待清理附件。 |
| `_app` | [server.js](../../source/_app/server/src/server.js)、[db.js](../../source/_app/server/src/database/db.js)、[config.js](../../source/_app/server/src/config.js)、[migrations.js](../../source/_app/server/src/database/migrations.js) | `GET /api/client-policy`、`db.transaction()`、`migrate()` | 向页面提供资料上传上限，升级时将旧分组转换为单一排序，保留原来看到的顺序。 |

## 5. 操作指南

### 1. 上传、编辑与恢复进度

1. 教师填写标题与说明，选择附件并保存。有附件时前端提交 `kind: material`，新建指定课程，替换指定资料。只修改文字时走 `PUT /api/materials/:id`，保留原文件。
2. 暂停后使用原操作对象、标题、说明和匹配的文件，再按「继续上传」。上传工具会读取服务端确认的 `uploaded_bytes` 并继续。重新选择不同的文件或改变表单内容可能创建新会话。
3. 「取消上传」会删除可取消的会话并清理临时文件。文件传完而服务器仍在保存时，页面应依据会话状态等待或查询。资料保存成功后再刷新列表。
4. 普通上传、分片上传和页面文件大小预检共用服务器配置 `MATERIAL_UPLOAD_MAX_MB`，默认 10240 MiB。替换附件后，资料沿用原编号和顺序，旧附件等待清理。

### 2. 排序与删除

1. 三个按钮共用 `POST /api/materials/:id/move`，以 `top`、`up`、`down` 指定方向。移到顶部时为该条分配本课程最靠前的排序值，其余资料的相对顺序不变。上移或下移时交换相邻两行的排序值。边界操作返回 `{ moved: false }`，缺失或无效方向返回 `400`。
2. 请求进行时教师的排序按钮暂时禁用，保存成功后重新加载列表。学生刷新后看到同一顺序，课程复制也保留资料顺序。
3. 点击「删除」并确认后，服务器检查写权限、登记附件清理并删除资料记录。课程归档后拒绝排序与删除请求。

### 3. 下载与核对统计

1. 网页端提交资料编号申请下载票据，再由浏览器取文件。桌面端通过桥接启动本机任务，可按任务状态暂停、继续、取消或打开目录。
2. 学生浏览器下载在服务端完整的 `200` 响应成功结束后登记。教师下载、`HEAD`、分段响应和带桌面任务编号的文件响应不直接累计。
3. 学生桌面端成功落盘后，向 `POST /api/materials/:id/download-completed` 提交 `download_id`。服务器在同一事务内写入完成事件与统计次数。失败时两项一并回滚，桌面端遇到暂时性上报失败时沿用编号有限重试。相同编号成功登记后重报返回 `counted: false`。教师通过 `GET /api/materials/:id/downloads` 核对每名学生的完整下载次数和时间。

## 6. 测试

### 1. 本模块测试

在 `source/` 下执行。17 个模块用例平铺在 `009-materials/test/`，以前缀区分服务端和网页端。

```powershell
node --test "009-materials/test/*.test.js"
```

| 层级 | 测试文件 | 当前覆盖 |
| --- | --- | --- |
| Server | [资料分片会话](../../source/009-materials/test/server-material-upload-sessions.test.js) | 分片完成、重复完成、取消清理，以及创建和替换中保存回调失败回滚。 |
| Server | [资料独立上限](../../source/009-materials/test/server-course-material-size-limit-uses-its-independent-configuration.test.js)、[安装包附件](../../source/009-materials/test/server-course-materials-accept-exe-msi-dmg-pkg-installers.test.js) | 超限映射为 `413`，课程资料支持常见安装包附件。 |
| Server | [师生资料流程](../../source/009-materials/test/server-materials-teacher-uploads-student-lists-downloads-delete.test.js) | 未选课学生不能列出或下载资料，覆盖教师上传、学生查看和下载、删除与文件清理。 |
| Web | [分片摘要回退](../../source/009-materials/test/web-chunk-hash-fallback.test.js) | 两种情况下都能使用兼容实现生成标准 SHA-256。 |
| Web | [保存失败重试](../../source/009-materials/test/web-final-save-failure-rebuilds-session.test.js)、[完成响应丢失](../../source/009-materials/test/web-lost-chunk-complete-queries-session.test.js)、[保存中查询](../../source/009-materials/test/web-uploaded-yet-saving-queries-only.test.js) | 失败会话可重建，已完成只查结果，服务端仍在保存时避免重复完成或取消。 |
| Web | [暂停再取消](../../source/009-materials/test/web-pause-then-cancel-runs-once.test.js)、[普通请求委托](../../source/009-materials/test/web-plain-upload-delegation-has-no-pause.test.js) | 暂停后取消仅执行一次并清理缓存，普通请求走委托路径。 |
| Web | [补写缓存遇到配额错误](../../source/009-materials/test/web-quota-error-on-reference-keeps-upload.test.js)、[新会话遇到配额耗尽](../../source/009-materials/test/web-quota-exhausted-keeps-upload-running.test.js) | 浏览器存储配额不足时，正在运行的上传仍可继续。 |

### 2. 浏览器和跨模块测试

| 测试文件 | 当前覆盖 |
| --- | --- |
| [资料表格浏览器测试](../../source/_app/test/browser/material-layout.spec.mjs) | 师生刷新、浏览器版隐藏本机下载入口、桌面下载记录状态、排序限制、上传对话框及文件预检。 |
| [完整下载统计](../../source/_shared/test/server-f01-complete-downloads-count-atomically-head-range-teacher.test.js) | 完整传输计数、教师和分段请求不计数、桌面计数写入失败回滚及同编号重试去重。 |
| [排序与课程复制](../../source/_shared/test/server-material-order-persists-and-survives-copy.test.js) | 单条移到顶部、重复请求、上下移动、无效参数、学生端同步、复制保序、归档限制和旧排序迁移。 |
| [失败重试和替换](../../source/_shared/test/server-teacher-material-retries-preserve-one-row-replacement-counts.test.js) | 上传重试只保存一条资料，替换维持编号及下载记录。 |
| [桌面下载桥接](../../release/deploy/test/tauri-bridge-routes-download-actions-cleans-up-progress.test.js) | 桌面下载操作分发、进度订阅和清理。 |

学生首次进入资料栏目才加载。课程内切换栏目保留已加载结果，回到资料栏目时按刷新间隔更新；手动点击「刷新资料」可立即重新获取列表。学生在 640px 及以下视口使用紧凑资料卡，在同一行区域查看标题、文件名及大小并下载，复用桌面表格的下载处理和行级防重复状态；老师和宽屏学生继续使用原表格。

学生操作见 [学生资料帮助](../help/student-material.md)。

---

[返回文档目录](../README.md)
