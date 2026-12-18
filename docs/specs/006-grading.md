# 006 · 教师批改

## 教师批改规则

批量导入成绩和下载 Excel 模板请进入[007 成绩汇总](007-summary.md)，可从「导入成绩表」窗口或「导出成绩表」右侧菜单下载。提交管理页的下载按钮用于获取学生作业。

教师可从课程页进入「待批改收件箱」，跨课程查找待批改记录，也可从作业卡片点击「查看提交」，查看单项作业的提交和未交情况。个人作业按学生批改，小组作业按本次作业的成员快照查看，提交表同时显示小组固定成员和实际提交人。

提交后进入待批改。参与评分的作业按满分录入分数，关闭「参与评分」的作业可直接确认已阅。教师可选填评语，或填写原因退回。学生可在提交页查看状态、教师评语和退回原因，分数仅在教师端可见。退回后重新提交会再次进入待批改。课程归档后，已有提交和评分可查阅，批改操作只读。学生提交和补交流程见 [005 学生作业提交](005-submissions.md)，课程成绩汇总和 Excel 导出见 [007 成绩汇总与导出](007-summary.md)。

## 1. 模块功能

工作区支持上一份、下一份、保存后跳过已批改记录，以及同一份作业双图对比。草稿按教师、作业、提交次数和评分版本隔离。教师通过 `PUT /assignments/:id/excellent` 标记优秀，服务端核对归属、提交次数和旧标记。退回和重交均清零，学生响应不含此字段。

「全部提交」和「优秀」支持跨页勾选。选中下载使用 `assignment-package` 的 `ids` 或桌面端 `/package?ids=1,2`，校验选中记录均属于本作业，平铺文件并处理重名。省略 ids 保持原分目录打包，空数组拒绝。优秀名单使用 `excellent-list`，小组逐成员导出。

1. **查看待批改和作业提交**：在收件箱搜索跨课程待批改记录，或在提交管理页按学生、小组和状态查看单项作业。
2. **查看答案和预览图片**：在评分工作区查看在线作答、必答题和预览图片，下载可用源文件，并在当前浏览器会话中保留该提交记录的批改草稿。
3. **评分、批阅和退回提交**：对单份作业评分或确认已阅，选填学生可见的评语，也可填写原因退回。保存后可继续批改下一份。
4. **批量退回和未交记零**：勾选多份待批改作业，填写统一退回原因。对参与评分的作业，教师可在有效截止时间后为未交学生或未交小组确认记零分。无截止时间的作业须先关闭。分组作业中未安排到组的学生，可在成绩汇总中单独确认记零分。
5. **打包下载作业文件**：在提交管理页将整项作业仍可用的源文件、答案和图片下载为 ZIP。打包接口也支持按单份提交下载。

## 2. 界面设计

提交管理和待批改列表使用数据页宽度。长文件名和小组成员名单可悬停查看，列宽不足时在表格内横向滚动。

提交表按业务状态显示颜色。待批改使用信息蓝，已阅或已评分使用绿色，退回待处理使用琥珀色。表格、工作区和预览窗沿用同一套背景和控件样式。

### 页面状态与显示规则

以进行中课程的一项作业为例。教师先在提交管理页查看作业标题、截止时间和提交统计，再切换状态筛选。表格按作业方式显示学号或小组，打开一条提交后可查看详细内容和批改操作。

![教师提交管理页的统计、状态筛选和图片缩略图](../assets/screenshots/006-submission-list.png)

| 提交状态 | 提交管理页 | 评分工作区 |
| --- | --- | --- |
| 未交 | 显示「未交」和「等待提交」。参与评分且已有记零记录时显示「未交·0分」，成绩列为 0 | 尚无提交可打开 |
| 待批改 | 提交行提供「评分」或「批阅」，以及「退回」。符合批量退回条件的记录可勾选 | 参与评分时填写分数。不参与评分时可确认已阅。两种模式均可选填评语或退回 |
| 已评分 | 提交行显示成绩并提供「查看评分」 | 进行中课程可查看分数和评语，并点「修改评分」。归档后可在列表核对已有分数，工作区显示只读提示 |
| 已阅 | 不参与评分时显示「已阅」和「查看批阅」 | 教师可查看批阅结果，并在进行中课程修改评语 |
| 已退回 | 提交行提供「查看作业」 | 显示原提交和退回原因，等待学生补交 |

个人作业的应交和未交统计按人数显示，小组作业按组数显示。小组作业还显示成员覆盖人数，提交表列出固定成员和实际提交人。归档课程隐藏批量退回操作栏，批改工作区以只读方式打开。教师在 004 重新开启作业评分时，已阅但没有分数的提交会回到待批改。

| 小组作业显示固定成员与实际提交人 | 归档后工作区显示只读提示 |
| --- | --- |
| [![小组作业显示固定成员与实际提交人](../assets/screenshots/006-group-submissions.png)](../assets/screenshots/006-group-submissions.png) | [![归档后工作区显示只读提示](../assets/screenshots/006-archived.png)](../assets/screenshots/006-archived.png) |

### 1. 查看待批改和作业提交

「待批改收件箱」按提交时间排列。页头可搜索课程、作业、姓名或学号，列表显示课程、作业、学生或小组、提交时间和提交内容。点击「去批改」，进入对应作业并打开该条提交的评分工作区。

[![待批改收件箱，页首为搜索框，表中列出待批改记录和「去批改」入口](../assets/screenshots/006-review-inbox.png)](../assets/screenshots/006-review-inbox.png)

从课程作业卡片点「查看提交」，进入该项作业的提交管理页。页头下方的统计区显示应交、已提交、未提交和已评分数量。表格上方可切换「未交」「待批改」「已退回」「已经评分」，搜索学号或姓名，「待批改」和完成批改的状态还可勾选「只看迟交」。不参与评分的作业隐藏成绩列，统计及筛选中的完成状态显示为「已阅」。

### 2. 查看答案和预览图片

![教师评分工作区中的作业预览、分数输入和评语](../assets/screenshots/grading-workspace.png)

评分工作区左侧显示提交人、状态、图片预览、答案和可下载的源文件。没有预览图时仍可查看已有答案或下载源文件。图中展示了必答题、答题规范和学生答案，以及右侧恢复草稿的提示。恢复的草稿可继续编辑，点击「放弃草稿」可恢复已保存的内容。

![从教师提交表打开作业原图，当前显示第 2 张](../assets/screenshots/006-image-preview.png)

上图从提交表「文件」列的缩略图打开，当前显示示例作业的第 2 张原图。下方显示张数、文件名和图片编号，可切换图片、缩放、旋转或适应窗口。放大后可拖动图像。评分工作区也可打开同一预览对话框。

### 3. 评分、批阅和退回提交

工作区右侧按操作切换表单。参与评分时录入分数并点击「保存评分」。不参与评分时隐藏分数输入框，点击「确认已阅」。评语选填，保存后学生可见。教师也可点「保存并下一份待批改」。选择「退回重做」时，填写学生可见的原因，点击「确认退回」并在弹窗中确认。

| 参与评分，录入分数并选填评语 | 不参与评分，选填评语并确认已阅 |
| --- | --- |
| ![单份评分，录入分数并选填学生可见的评语](../assets/screenshots/006-single-grade.png) | ![单份批阅，隐藏分数输入并提供确认已阅入口](../assets/screenshots/006-review-only.png) |

退回原因会随提交状态一起显示。教师可在「已退回」列表点击「查看作业」，核对原因和原提交。

[![退回重做表单，展示必填的学生可见原因](../assets/screenshots/006-single-return.png)](../assets/screenshots/006-single-return.png)

| 确认退回弹窗 | 已退回工作区，显示退回原因和等待补交提示 |
| --- | --- |
| [![确认退回弹窗](../assets/screenshots/006-return-confirm.png)](../assets/screenshots/006-return-confirm.png) | [![已退回工作区，显示退回原因和等待补交提示](../assets/screenshots/006-returned.png)](../assets/screenshots/006-returned.png) |

### 4. 批量退回和未交记零

在「待批改」列表左侧勾选可批改记录，表格上方显示选中条数。点击「退回」填写统一原因。处理结束后逐条显示成功或失败及原因。未交行不能在列表中勾选，接口记零后的记录仍在「未交」筛选下显示。

[![勾选待批改提交后填写统一退回原因](../assets/screenshots/006-batch-return.png)](../assets/screenshots/006-batch-return.png)

参与评分的作业通过接口为未交主体记零后，提交表显示「未交·0分」。不参与评分的作业不接收记零请求。

### 5. 打包下载作业文件

在「全部提交」或「优秀」中勾选记录，点击「一键下载选中作业（份数）」。翻页保留选择，切换筛选条件清空选择。未勾选或列表加载失败时按钮不可用。选中记录的源文件、预览图和在线答案直接放在 ZIP 根目录，同名文件自动编号。

提交管理页右上角的「一键下载全部作业」打包整项作业。ZIP 根目录下每名学生或每个小组各有一层目录，同一主体的多次提交通过文件名区分，例如 `林晓_20260101/第01次_在线作答.txt` 和 `林晓_20260101/第02次_在线作答.txt`。单份个人或小组提交的打包文件直接放在 ZIP 根目录。网页端显示「已交给浏览器下载」，由浏览器接收 ZIP。桌面客户端下载任务显示进度和结果。下载单个源文件时，可点击提交表中的文件名，也可在评分工作区的「源文件」区选择仍可用的版本。

[![点击一键下载全部作业后，网页显示已交给浏览器下载](../assets/screenshots/006-zip-download.png)](../assets/screenshots/006-zip-download.png)

### 6. 审批作业延期

![教师延期审批面板](../assets/screenshots/004-teacher-extension.png)

教师从作业卡片点击「查看提交」，在页面下方的「延期申请」面板查看申请时间与理由。点击待审批记录上的「审批」，选择批准或拒绝。

![教师选择拒绝并填写审批说明](../assets/screenshots/004-extension-reject.png)

选择「批准」时可核对或调整批准时间。选择「拒绝」时需要填写审批说明。

## 3. 前端

### 1. 提交列表和图片预览

待批改收件箱负责定位作业，提交管理页负责加载该作业的分页记录。提交表和评分工作区都可从同一条记录打开图片预览。

```mermaid
flowchart TD
  I["ReviewInbox.vue · 待批改收件箱"] -->|"定位作业和提交"| S["AssignmentSubmissions.vue · 提交管理"]
  S --> Q["useSubmissionList.js · 作业、分页提交和图片票据"]
  Q --> V["listContract.js · 检查分页响应"]
  S --> T["SubmissionTable.vue · 提交表"]
  S --> W["GradeWorkspace.vue · 评分工作区"]
  T --> P["SubmissionThumbnail.vue · 缩略图"]
  P --> D["ImagePreviewDialog.vue · 图片对话框"]
  W --> D
  W --> G
  D --> G["PreviewGallery.vue · 原图和浏览操作"]
  P --> R["images.js · 图片票据与加载"]
  G --> R
  Q -->|"应用票据"| R
```

**文件关系说明**

1. **从收件箱定位提交**　`ReviewInbox.vue` 的 `goToReview(row)` 跳转到 `/teacher/assignments/:id`，带上待批改筛选、学生或小组关键词、提交编号 `review` 和类型 `review_kind`。`AssignmentSubmissions.vue` 等列表载入后按编号和类型定位提交，再调用 `openGrading()` 打开工作区。
2. **加载提交列表和图片票据**　`AssignmentSubmissions.vue` 调用 `useSubmissionList.js` 读取作业和分页提交。`loadSubmissions()` 用 `listContract.js` 的 `validateSubmissionPage()` 检查分页响应，再分批申请票据并通过 `images.js` 写入对应的图片对象。页面把提交行传给 `SubmissionTable.vue`，表格用 `workspace` 事件把选中的行交回页面。
3. **从两个入口看图**　列表由 `SubmissionThumbnail.vue` 显示缩略图，点击后打开 `ImagePreviewDialog.vue`。`GradeWorkspace.vue` 直接嵌入 `PreviewGallery.vue`，也能打开同一个大图对话框。对话框将图片和起始索引传给 `PreviewGallery.vue`，两处共用 `images.js` 的 `loadPreviewBlob()`。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 006 所属 | [ReviewInbox.vue](../../source/006-grading/web/ReviewInbox.vue) | `GET /teacher/pending-reviews`、`goToReview()` | 按关键词或课程查找待批改记录，点击后将作业、提交编号和个人或小组类型传给提交管理页。 |
| 006 所属 | [AssignmentSubmissions.vue](../../source/006-grading/web/AssignmentSubmissions.vue) | `/teacher/assignments/:id`、`openGrading()` | 组合统计、筛选和表格，根据提交行打开工作区。 |
| 006 所属 | [useSubmissionList.js](../../source/006-grading/web/behaviors/useSubmissionList.js) | `useSubmissionList()`、`loadPageData()`、`loadSubmissions()`、`redeemPreviewTickets()` | 读取作业及分页记录，按当前加载序号更新页面，分批申请图片票据。切换作业时清空旧列表和统计，从第一页开始加载。 |
| 006 所属 | [listContract.js](../../source/006-grading/web/listContract.js) | `validateSubmissionPage()` | 检查提交列表、分页、状态计数和统计字段。 |
| 006 所属 | [SubmissionTable.vue](../../source/006-grading/web/components/SubmissionTable.vue) | `workspace`、`download-file`、`selection-change` 事件 | 显示提交状态、固定成员、实际提交人、文件和成绩，将查看、下载和选择操作交给页面。 |
| 006 所属 | [SubmissionThumbnail.vue](../../source/006-grading/web/components/SubmissionThumbnail.vue) | 缩略图点击入口、`onThumbnailError()` | 读取缩略图，处理加载失败，点击后打开图片对话框。 |
| 006 所属 | [GradeWorkspace.vue](../../source/006-grading/web/components/GradeWorkspace.vue) | `previews`、`openImages(index)` | 在工作区内显示提交图片，并按当前索引打开大图对话框。 |
| `_shared` | [ExtensionsPanel.vue](../../source/_shared/web/shared/business/deadlines/ExtensionsPanel.vue) | `load()`、`save()` | 在教师提交管理页读取延期记录并提交审批。 |
| `_shared` | [ImagePreviewDialog.vue](../../source/_shared/web/shared/files/preview/ImagePreviewDialog.vue) | `previews`、`initialIndex` | 将图片列表和起始位置交给预览组件。 |
| `_shared` | [PreviewGallery.vue](../../source/_shared/web/shared/files/preview/PreviewGallery.vue) | `loadPreview()`、`stepPreview()`、`onPreviewKeydown()` | 加载原图，处理切换、缩放、旋转、拖动和失败重试。 |
| `_shared` | [images.js](../../source/_shared/web/shared/files/preview/images.js) | `normalizePreview()`、`applyPreviewTicket()`、`loadPreviewBlob()` | 整理图片字段、应用票据并读取图片，验证返回内容，复用缓存和并行请求。 |
| `_app` | [page-routes.js](../../source/_app/web/src/page-routes.js) | `/teacher/reviews`、`/teacher/assignments/:id` | 挂载教师收件箱和提交管理页，检查登录角色。 |

### 2. 评分、退回和草稿

```mermaid
flowchart TD
  W["GradeWorkspace.vue · 单份批改"] --> D["draftStorage.js · 会话草稿"]
  W --> A["gradingApi.js · 批改请求"]
  A --> C["contracts.js · 校验结果"]
  A --> R["apiRequest.js · 发送请求"]
  W -->|"saved 事件"| B["AssignmentSubmissions.vue · 提交管理"]
  B -->|"复用条目构造"| A
  B -->|"批量退回"| R
  B -->|"必要时跨页查找"| S["useSubmissionList.js · 下一份待批改"]
```

**文件关系说明**

1. **打开提交并恢复草稿**　`GradeWorkspace.vue` 的 `initReview()` 根据当前提交状态和操作意图设置查看、评分或退回模式。工作区通过 `draftStorage.js` 读写浏览器会话里的草稿，按教师、作业和提交记录区分。保存成功或主动放弃时清除该份草稿。
2. **保存评分、确认已阅或退回**　`saveReview()` 按当前操作检查分数或退回原因，再调用 `gradingApi.js`。评分和确认已阅走 `/grade`，单份退回在 `/batch-return` 中发送一个条目。请求带上打开记录时的状态、提交次数和评分版本。`apiRequest.js` 发送请求，`contracts.js` 校验对应结果。
3. **批量退回与保存后继续**　`AssignmentSubmissions.vue` 收集勾选的记录，复用 `buildGradingItem()` 组装条目，发送批量退回请求并显示逐条结果。单份批改保存后，工作区发出 `saved` 事件，提交管理页先刷新列表。如果要继续且工作区没找到下一份，页面调用 `useSubmissionList.js` 的 `findNextPending()` 跨页查找。从 007 成绩表打开时，由成绩汇总页接收同一事件并更新矩阵。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 006 所属 | [GradeWorkspace.vue](../../source/006-grading/web/components/GradeWorkspace.vue) | `initReview()`、`beginEditing()`、`discardDraft()` | 按提交状态切换查看、评分或批阅，以及退回，恢复或放弃草稿。 |
| 006 所属 | [GradeWorkspace.vue](../../source/006-grading/web/components/GradeWorkspace.vue) | `saveReview()`、`saveAndClose()`、`saveAndNext()` | 按作业设置检查分数，退回时检查原因。成功后通知页面刷新或继续下一份。 |
| 006 所属 | [gradingApi.js](../../source/006-grading/server/gradingApi.js) | `buildGradingItem()`、`gradeSubmission()`、`returnSubmission()` | 评分和确认已阅发送单条请求。单份退回复用批量退回接口，发送一个条目。请求携带预期状态、提交次数和评分版本。 |
| 006 所属 | [contracts.js](../../source/006-grading/web/contracts.js) | `validateGradeResult()`、`validateSingleReturnResult()` | 分别检查单条评分结果和单项退回结果。 |
| 006 所属 | [AssignmentSubmissions.vue](../../source/006-grading/web/AssignmentSubmissions.vue) | `batchReturn()`、`sendBatchReturn()` | 收集勾选的提交，填写统一退回原因并展示逐条结果。 |
| 006 所属 | [AssignmentSubmissions.vue](../../source/006-grading/web/AssignmentSubmissions.vue)、[useSubmissionList.js](../../source/006-grading/web/behaviors/useSubmissionList.js) | `onWorkspaceSaved()`、`findNextPending()` | 保存后刷新列表，按需跨页定位下一份待批改，跳过测试账号。 |
| `_shared` | [draftStorage.js](../../source/_shared/web/shared/base/draft/draftStorage.js) | `readDraftJson()`、`writeDraftText()` | 在浏览器会话存储 `sessionStorage` 中读写批改草稿。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `api.get()`、`api.post()` | 附带登录凭证，发送提交查询、图片票据和批改请求。 |

### 3. 作业文件下载

```mermaid
flowchart TD
  S["AssignmentSubmissions.vue · 下载入口"] --> D["useAssignmentDownloads.js · 作业下载"]
  D -->|"构造单个文件的参数"| F["fileDownload.js · 提交文件下载参数"]
  D -->|"下载文件或整项 ZIP"| T["useDownload.js · 发起下载"]
  S -->|"传入下载任务"| P["DownloadTaskPanel.vue · 任务面板"]
  T -->|"提供桌面任务状态和操作"| P
```

**文件关系说明**

1. **下载单个文件**　`SubmissionTable.vue` 的文件名和 `GradeWorkspace.vue` 的「源文件」区都把选中的文件交给 `AssignmentSubmissions.vue`。`downloadFile()` 调用 `fileDownload.js` 的 `buildFileDownload()`，根据个人或小组提交及其历史版本构造下载地址、票据参数和文件名。
2. **下载整项作业**　点击「一键下载全部作业」，`downloadAssignmentZip()` 按作业编号准备 ZIP 下载参数，与单个文件共用 `useDownload.js` 的 `start()`。网页端申请票据后交给浏览器下载。桌面端通过本机下载能力保存文件，`DownloadTaskPanel.vue` 展示任务进度并提供暂停、继续和取消等操作。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 006 所属 | [useAssignmentDownloads.js](../../source/006-grading/web/behaviors/useAssignmentDownloads.js) | `downloadFile()`、`downloadAssignmentZip()` | 分别下载选中的源文件和整项作业 ZIP。 |
| `_shared` | [files.js](../../source/_shared/web/shared/business/submissions/files.js) | `sourceFilesOf()`、`displayFileName()` | 整理当前和历史源文件及显示名称。 |
| `_shared` | [fileDownload.js](../../source/_shared/web/shared/business/submissions/fileDownload.js) | `buildFileDownload()` | 根据提交类型和文件版本构造下载地址、票据参数和文件名。 |
| `_shared` | [useDownload.js](../../source/_shared/web/shared/files/download/useDownload.js) | `useDownload()`、`start()` | 网页端申请下载票据，桌面端通过本机下载能力接收文件。 |
| `_shared` | [DownloadTaskPanel.vue](../../source/_shared/web/shared/files/download/DownloadTaskPanel.vue) | `downloadTask` | 展示桌面下载任务的进度和结果，提供任务操作。 |

## 4. 后端

### 1. 提交查询和图片预览

```mermaid
flowchart TD
  S["server.js · 挂载接口"] --> Q["gradingApi.js · 待批改和提交查询"]
  S --> P["preview/previewApi.js · 图片接口"]
  Q --> A["submissionQueries.js · 读取提交和记零标记"]
  Q --> R["007-summary/server/stats.js · 合并记零标记和统计"]
  Q --> X["access.js · 校验课程或作业权限"]
  P --> I["查询图片并核验访问权限"]
  I --> T["签发票据或返回图片"]
```

**文件关系说明**

1. **提交查询**　`gradingApi.js` 按当前教师的课程查找跨课程待批改记录。查看单项作业时，先通过 `access.js` 校验作业权限，再用 `listAssignmentRows()` 读取个人或小组提交行，包含未交行。参与评分时，`stats.js` 将 `listAbsenceMarks()` 取出的记零标记合并到未交行。随后先统计整体状态，再按关键词、状态和迟交条件筛选、分页。007 从成绩表打开批改时，服务端核对课程权限后用 `listStudentRows()` 读取该学生的提交。
2. **图片预览**　`previewApi.js` 签发查看票据时，用 `listPreviews()` 批量查找图片及关联的提交记录，并逐张核验访问权限。收到凭票取图请求后，先校验票据，再用 `getPreview()` 重新核验当前权限，最后由 `sendPreview()` 返回原图或缩略图。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 006 所属 | [gradingApi.js](../../source/006-grading/server/gradingApi.js) | `GET /teacher/pending-reviews`、`GET /assignments/:id/submissions` | 返回跨课程待批改列表或单项作业的分页提交、未交和状态统计。 |
| 006 所属 | [gradingApi.js](../../source/006-grading/server/gradingApi.js) | `GET /courses/:id/students/:sid/submissions` | 按课程、学生和可选作业读取提交详情，供 [007](007-summary.md) 从成绩表衔接批改。 |
| `_shared` | [submissionQueries.js](../../source/_shared/server/shared/business/submissions/submissionQueries.js) | `listAssignmentRows()`、`listAbsenceMarks()`、`listStudentRows()` | 读取个人或小组提交、未交记零记录及按学生查询的提交明细。 |
| `_shared` | [previewApi.js](../../source/_shared/server/shared/files/preview/previewApi.js) | `POST /previews/view-ticket`、`GET /preview-files/:ticket` | 定位个人和小组历史中的图片，核对权限并签发票据，凭票返回原图或缩略图。 |
| `_shared` | [previewApi.js](../../source/_shared/server/shared/files/preview/previewApi.js) | `listPreviews()`、`getPreview()`、`sendPreview()` | 分别批量查图、读取单张并验权、发送图片。 |
| `_shared` | [service.js](../../source/_shared/server/shared/files/preview/service.js)、[imageValidation.js](../../source/_shared/server/shared/files/preview/imageValidation.js) | `preparePreview()`、图片校验与缩略图生成 | 上传阶段验证实际图像、计算文件摘要并准备缩略图，供批改页读取。上传流程见 [005](005-submissions.md)。 |
| `_app` | [server.js](../../source/_app/server/src/server.js) | `app.use()` | 在 `/api` 下挂载批改、图片、打包与下载票据路由。 |
| 007 成绩汇总 | [stats.js](../../source/007-summary/server/stats.js) | `mergeAbsenceMarks()`、`summarizeRows()` | 把独立记零标记合并到未交行，并按统计口径计算人数或组数。 |

### 2. 评分、退回和未交记零

```mermaid
flowchart TD
  R["gradingApi.js · 批改请求"] --> A["access.js · 作业写权限"]
  A -->|"单条评分、已阅或记零"| D["db.js · 单条或逐项事务"]
  A -->|"批量退回"| V["校验条目数量与重复主体"]
  V -->|"逐条处理"| D
  D --> B["gradingService.js · 核对主体并写入"]
  B -->|"参与评分的提交"| G["gradeRules.js · 分数范围校验"]
```

**文件关系说明**

1. **单条评分、确认已阅和未交记零**　`gradingApi.js` 先校验作业写权限，再用 `parseTarget()` 区分已有提交和未交主体，然后开启事务调用 `applyReview()`。处理已有提交时，会核对作业归属及请求携带的提交状态、次数，再按作业设置保存分数或确认已阅。未交记零时，会确认作业参与评分且该学生或小组尚无提交。
2. **批量退回**　`gradingApi.js` 先检查条目数量与重复主体，再为每条记录单独开启事务，调用 `applyReview()` 写入退回结果。某条失败时，由 `batchErrorText()` 生成提示，其余条目继续处理。最后返回逐条结果及成功、失败数量。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 006 所属 | [gradingApi.js](../../source/006-grading/server/gradingApi.js) | `POST /assignments/:id/grade` | 保存单份评分，或依据作业设置确认已阅。 |
| 006 所属 | [gradingApi.js](../../source/006-grading/server/gradingApi.js) | `POST /assignments/:id/absence-zero` | 为参与评分的作业标记一个未交主体为零分。 |
| 006 所属 | [gradingApi.js](../../source/006-grading/server/gradingApi.js) | `POST /assignments/:id/batch-return` | 校验条目数量和重复主体，每条独立写入并汇总结果。 |
| 006 所属 | [gradingService.js](../../source/006-grading/server/gradingService.js) | `parseTarget()`、`applyReview()`、`batchErrorText()` | 解析提交或未交主体，校验归属和提交版本，写入批改结果或未交记零记录，并为批量退回生成失败提示。 |
| `_shared` | [access.js](../../source/_shared/server/shared/business/access.js) | `courseAccess()`、`assignmentAccess()` | 校验课程、作业归属及写权限。 |
| `_shared` | [gradeRules.js](../../source/_shared/server/shared/business/gradeRules.js) | `parseGradeScore()` | 检查分数在 0 至作业满分范围内。 |
| `_app` | [db.js](../../source/_app/server/src/database/db.js) | `db.prepare()`、`db.transaction()` | 读取和更新业务记录，保证单条操作内的状态一致。 |
| 004 作业管理 | [extensionApi.js](../../source/004-assignments/server/extensions/extensionApi.js) | `POST /api/extensions/:id/decision` | 006 的延期面板调用此接口，规则见 [004 延期规则](004-assignments.md#4-延期规则)。 |

### 3. ZIP 打包

```mermaid
flowchart TD
  S["server.js · 下载入口"] --> T["downloadApi.js · 签发和核对票据"]
  S --> P["packageApi.js · 认证打包入口"]
  T -->|"凭票取 ZIP"| Z["packageService.js · 组织条目并选择输出方式"]
  P -->|"直接认证取 ZIP"| Z
  Z -->|"写入文件或输出压缩流"| W["zipStream.js · ZIP 输出"]
```

**文件关系说明**

1. **两个入口共用打包服务**　`downloadApi.js` 核对票据后转交打包请求，`packageApi.js` 从已认证的教师请求进入同一服务。`packageService.js` 用 `buildEntries()` 整理仍可用的附件、答案和图片。整项作业下载按学生或小组各建一层目录，单份提交的文件直接放在 ZIP 根目录。多次提交通过文件名前缀区分。
2. **按请求编号选择输出方式**　`sendZip()` 收到格式有效的下载请求编号后，用 `getOrBuildZip()` 复用缓存，或调用 `writeZipFile()` 生成缓存文件再发送。请求缺少有效编号时，直接调用 `streamZip()`，把压缩流写入响应。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| `_shared` | [downloadApi.js](../../source/_shared/server/shared/files/download/downloadApi.js) | `POST /downloads/ticket`、`GET /download-files/:ticket` | 签发文件或打包票据，凭票下载时复核权限并转交对应服务。 |
| `_shared` | [packageApi.js](../../source/_shared/server/shared/files/download/packageApi.js) | `GET /assignments/:id/package`、`GET /submissions/:id/package`、`GET /group-submissions/:id/package` | 提供整项作业、单份个人提交或单份小组提交的教师打包入口。 |
| `_shared` | [packageService.js](../../source/_shared/server/shared/files/download/packageService.js) | `sendAssignmentZip()`、`sendSubmissionZip()`、`buildEntries()` | 读取历史源文件、答案和图片，按主体与文件名前缀组织条目，并记录缺失项。 |
| `_shared` | [packageService.js](../../source/_shared/server/shared/files/download/packageService.js) | `sendZip()`、`getOrBuildZip()` | 按下载请求编号选择缓存文件或流式输出。 |
| `_shared` | [zipStream.js](../../source/_shared/server/shared/files/download/zipStream.js) | `streamZip()`、`writeZipFile()` | 以文件流或文字生成压缩条目，向响应传输 ZIP，或写入 ZIP 文件。 |

## 5. 操作指南

### 1. 查看待批改和作业提交

**实现原理**　待批改收件箱跨课程查找当前教师的待批改记录。提交管理页以一项作业为范围，先计算应交、已交和批改状态，再按条件筛选并分页。

**实现方法**

1. 在「待批改收件箱」搜索课程、作业、姓名或学号。`ReviewInbox.vue` 请求 `GET /api/teacher/pending-reviews`，按提交时间从早到晚显示记录。
2. 点击「去批改」，`goToReview()` 将提交编号和个人或小组类型传给 `AssignmentSubmissions.vue`。列表载入后，`openGrading()` 打开对应工作区。也可从作业卡片点击「查看提交」，使用状态、关键词和迟交条件定位记录。
3. `useSubmissionList.js` 的 `loadPageData()` 读取作业详情，`loadSubmissions()` 请求 `GET /api/assignments/:id/submissions`。后端用 `listAssignmentRows()` 读取提交行，参与评分时合并未交记零标记，再计算整体统计。前端校验分页响应后更新表格，加载失败时可点击「重新加载」。

### 2. 查看答案和预览图片

**实现原理**　提交行提供答案、源文件和图片信息。提交表先显示缩略图，打开预览后按当前索引加载原图。批改草稿按教师、作业和提交记录保存在浏览器会话中。

**实现方法**

1. 从提交表点击图片缩略图，或从批改工作区点击「大图查看」。`useSubmissionList.js` 分批通过 `POST /api/previews/view-ticket` 申请图片票据，服务端核对图片归属和当前访问权限。
2. `SubmissionThumbnail.vue` 加载缩略图，`ImagePreviewDialog.vue` 将图片列表和起始位置交给 `PreviewGallery.vue`。在查看器中可切换、缩放或旋转图片，加载失败时可重试。
3. 在 `GradeWorkspace.vue` 查看在线作答、必答题和可用源文件。再次打开同一条提交时，可继续编辑已恢复的草稿。点击「放弃草稿」，工作区清除草稿并恢复已保存的值。

### 3. 评分、批阅和退回提交

**实现原理**　单份评分和确认已阅共用评分接口，单份退回复用批量退回接口。请求携带打开记录时的状态、提交次数和评分版本，服务端在事务内核对提交版本和评分版本。改分或退回已批改记录时须提交 `expected_grade_version`。每次批改、确认已阅或退回都会将 `grade_version` 加一。旧窗口改分返回 409，批量退回按条目报告冲突。

**实现方法**

1. 参与评分的作业录入分数，点击「保存评分」。不参与评分的作业直接点击「确认已阅」。两种方式均可选填评语，保存后学生可见，分数仅教师端可见。已处理的提交可通过「修改评分」或「修改评语」再次编辑。课程归档后，工作区只读。
2. `saveReview()` 校验分数或退回原因。评分和确认已阅由 `gradeSubmission()` 请求 `POST /api/assignments/:id/grade`。需要补交时，选择「退回重做」，填写学生可见的原因并确认，`returnSubmission()` 向 `POST /api/assignments/:id/batch-return` 发送一个条目。退回成功后清除该条提交的分数、评语和评分时间。
3. 保存成功后清除草稿并刷新列表。「保存并下一份待批改」优先使用当前列表中的下一条，必要时由 `findNextPending()` 跨页查找。保存失败时保留输入并提示原因。从成绩表打开工作区后的汇总更新见 [007 成绩汇总与导出](007-summary.md)。

### 4. 批量退回和未交记零

**实现原理**　批量退回逐条开启事务，单条失败时其余条目可继续。未交记零记录单独保存，提交行仍归在「未交」。

**实现方法**

1. 在「待批改」中勾选符合条件的提交，点击「退回（条数）」并填写统一原因。`sendBatchReturn()` 请求 `POST /api/assignments/:id/batch-return`。后端校验条目数量及重复主体，再由 `applyReview()` 逐条写入，页面显示成功和失败的数量及原因。
2. 未交记零通过 `POST /api/assignments/:id/absence-zero` 为单个学生或小组操作。后端确认作业参与评分且该主体尚无提交后写入 `absence_grade_marks`。提交表显示「未交·0分」，学生或小组提交后清除记零标记。

### 5. 打包下载作业文件

**实现原理**　整项 ZIP 在根目录按学生或小组各建一层目录。单份提交打包直接写入 ZIP 根目录。可用版本通过「第01次_」等文件名前缀区分。

**实现方法**

1. 在提交表点击文件名，或在工作区选择可用的源文件版本，`downloadFile()` 发起单文件下载。点击「一键下载选中作业」调用 `downloadAssignmentZip(selectedRows)`，点击「一键下载全部作业」调用 `downloadAssignmentZip()`，后者不受勾选范围影响。
2. 网页端通过 `POST /api/downloads/ticket` 申请票据后交给浏览器下载。桌面端通过认证下载入口接收文件，在任务面板查看进度。整项作业走 `GET /api/assignments/:id/package`，单份个人或小组提交可走各自的打包接口。
3. `packageService.js` 的 `buildEntries()` 整理仍可用的附件、答案和图片，读取不到的附件或图片记入「下载说明.txt」。有有效下载请求编号时，`getOrBuildZip()` 生成或复用缓存文件。其余请求由 `streamZip()` 直接发送压缩流。

### 审批作业延期

1. 从作业卡片点击「查看提交」，在「延期申请」中找到待审批记录并点击「审批」。批准时核对或调整批准时间，拒绝时填写审批说明。
2. `ExtensionsPanel.vue` 调用 `POST /api/extensions/:id/decision`，提交决定及所需的批准时间或理由。保存成功后刷新延期记录。
3. 课程归档或作业关闭时，教师页面的延期区域只读。批准时间、拒绝及取消规则见 [004 延期规则](004-assignments.md#4-延期规则)。

## 6. 测试

| 层级 | 测试文件 | 测试内容 |
| --- | --- | --- |
| Web | [web-submission-lists.test.js](../../source/006-grading/test/web-submission-lists.test.js) | 提交管理与待批改收件箱的分页、搜索防抖、迟交组合筛选、失败重试、响应契约和卸载取消。 |
| Web | [web-grading-contracts.test.js](../../source/006-grading/test/web-grading-contracts.test.js) | 单份评分和单份退回的响应格式。 |
| Web | [web-grading-workspace.test.js](../../source/006-grading/test/web-grading-workspace.test.js) | 归档只读、分数范围与零分、确认已阅、草稿恢复、防重复提交和继续下一份。 |
| Web | [web-grading-return.test.js](../../source/006-grading/test/web-grading-return.test.js) | 批量退回入口、工作区退回失败时保留输入及重试后关闭、提交列表刷新后的退回原因。 |
| Web | [web-grading-preview-tickets.test.js](../../source/006-grading/test/web-grading-preview-tickets.test.js) | 提交列表分批签发票据、去重、过期结果处理及跨页复用。 |
| Server | [server-grading-lists.test.js](../../source/006-grading/test/server-grading-lists.test.js) | 迟交与批改状态组合筛选，待批改统计排除测试账号和纯测试小组。 |
| Server | [server-grading-packages.test.js](../../source/006-grading/test/server-grading-packages.test.js) | 空作业拒绝打包，单份和整项 ZIP 包含源文件及预览图。 |

在 `source/` 下运行 `node --test "006-grading/test/*.test.js"`。

- **共享图片能力**覆盖[图片加载、票据和取消下载](../../source/_shared/test/web-preview-images.test.js)和[上传阶段的图片校验与缩略图生成](../../source/_shared/test/server-preview-preparation.test.js)。
- **007 成绩汇总**覆盖[成绩表接口格式](../../source/007-summary/test/web-summary-contracts.test.js)和[汇总图片票据](../../source/007-summary/test/web-summary-preview-tickets.test.js)。
- **跨模块链路**覆盖[课程作业提交、批改与隐私](../../source/_shared/test/server-complete-workflow-course-assignment-submit-grade-privacy.test.js)及[小组名单、提交历史打包和归档只读](../../source/_shared/test/server-group-empty-rows-retain-members-group-package-includes-each.test.js)。
