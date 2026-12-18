# 005 · 学生作业提交

## 学生作业提交规则

学生可点「最近待交」卡片上的「去提交」，也可展开作业查看详情。个人作业按学生保存，分组作业按发布时固定的作业名单保存。全组共用记录和重交次数。名单与有效截止规则见 [004 作业管理](004-assignments.md)。

| 提交内容 | 要求 |
| --- | --- |
| 源文件 | 每次提交 1 个。按作业限制校验大小和格式，默认上限 250 MB |
| 必答题答案 | 教师设置后须逐题填写，随源文件提交 |
| 作业预览图 | 启用后至少 1 张，上限由教师设置。每张 JPG 或 PNG 不超过 20 MB |
| 回执 | 服务端保存成功后生成。传输进度到达 100% 时仍需等待保存结果 |

个人文件按「姓名_学号」命名，分组文件按「第1组.组名」命名。未命名的小组使用「第1组」。两者均保留原扩展名。

## 1. 模块功能

1. **读取作业和当前提交**：进入提交页时加载要求、个人或小组身份、当前提交和可操作状态。
2. **保存草稿和离页提醒**：在本机保留文字答案，恢复未提交内容，并提醒未保存或上传未决的离页操作。
3. **检查并确认提交**：提交前刷新权限和截止，检查题目与文件，并确认迟交或覆盖历史。
4. **上传并保存提交**：传输源文件、必答题答案和所需预览图，经服务器确认后保存当前提交、历史与回执。
5. **暂停、继续和取消上传**：保留上传会话，按服务器已收到的位置继续传输，或取消未完成会话。
6. **重交和退回后补交**：按作业规则主动重交，或在教师退回后补交，并保留相应历史。
7. **查看提交历史**：学生查看本人或本组的各次提交和文件状态。

## 2. 界面设计

提交按钮使用靛蓝，回执确认使用绿色。临期、退回重做与提交结果待确认使用琥珀色，逾期和失败提示使用红色。

### 页面状态与显示规则

以下全页图以「个人作业 · 距截止超过 24 小时 · 首次提交」为基准。对照时依次看页头的截止时间与提示、作业要求旁的提交区、下方的延期申请，以及页头右侧的「提交历史」。分组作业另在作业要求上方显示本次作业小组。

![个人作业在截止前的首次提交页](../assets/screenshots/005-state-personal.png)

#### 截止时间如何影响提交页

以作业已发布、已有提交资格且处于首次提交为前提。获准延期后用更新的有效截止判断所处状态。按钮仍须等必填项检查通过才可点击。

| 有效截止状态 | 截止卡片与页头 | 提交按钮 | 延期申请 |
| --- | --- | --- | --- |
| 无截止 | 显示「暂无截止时间」 | 确认提交 | 延期面板可见，申请按钮隐藏 |
| 距截止超过 24 小时 | 显示有效截止 | 确认提交 | 有原截止且符合资格时可申请 |
| 距截止 24 小时以内，尚未超过 | 显示有效截止和倒计时提醒 | 确认提交 | 有原截止且符合资格时可申请 |
| 已超过截止 | 显示有效截止和超时提醒 | 仍要迟交，点击后需再次确认 | 有原截止且符合资格时仍可申请 |

以上提醒适用于开放作业的未交、退回重做或正在修改状态。查看已提交、已批改的作业时，按服务器保存的 `is_late` 显示准时或迟交，不按当前时间重新判定。原回执待确认期间不提示再次提交。

#### 个人、分组与提交资格

提交区统一说明无法提交的原因。个人作业区分已批改、重交次数已用尽、作业关闭和课程归档。只有分组作业中受指定提交人限制的成员才显示代交说明。

| 本次作业身份 | 小组信息 | 提交区与延期 | 提交历史 |
| --- | --- | --- | --- |
| 个人作业 | 隐藏 | 符合条件可提交和申请延期 | 本人的已有记录 |
| 小组作业，有资格代表本组提交 | 显示本次作业的小组和成员 | 可代表小组提交，次数全组共用。符合条件可申请延期 | 本组已有记录 |
| 小组作业，当前组员无提交资格 | 显示本组名单和权限提示 | 提交操作不可用，申请按钮隐藏 | 可查看本组已有记录 |
| 未被安排参与小组作业 | 无本组名单，提示未被安排参与 | 提交操作不可用，无本组有效截止或申请入口 | 历史弹窗显示空记录 |

#### 提交区如何随记录和作业状态变化

| 当前记录或限制 | 提交区的主要显示 |
| --- | --- |
| 尚未提交 | 打开答题或文件编辑区。必答题、源文件、预览图按作业设置显示 |
| 已提交，允许主动重交 | 显示等待批改和最近提交时间，可点「修改提交」 |
| 已提交，主动重交次数用完 | 已提交状态仍可见，「修改提交」不可用 |
| 已退回 | 显示退回原因。具备提交资格时可点「修改并重新提交」 |
| 已批改 | 显示已完成批改。教师填写评语时显示「教师评语」，隐藏修改入口 |
| 作业关闭或课程归档 | 有提交记录时显示当前状态，尚未提交时显示禁用的编辑区。延期面板只读 |

教师分数仅在教师端可见。小组成员按已有访问权限查看本组当前提交上的教师评语。空评语时页面省略该区域。

[![学生在当前提交中查看教师评语](../assets/screenshots/005-teacher-feedback.png)](../assets/screenshots/005-teacher-feedback.png)

#### 同一份已超时小组作业的角色对照

| 指定提交人 | 普通组员 |
| --- | --- |
| [![指定提交人视角，显示超时和延期申请入口](../assets/screenshots/005-state-group-submitter.png)](../assets/screenshots/005-state-group-submitter.png) | [![普通组员视角，显示超时和无提交权限提示](../assets/screenshots/005-state-group-member.png)](../assets/screenshots/005-state-group-member.png) |

两图使用同一作业。指定提交人会看到「本次提交将记为迟交，老师可以看到。」，填写必答题后可发起迟交或申请延期。普通组员看到超时提示和本组的提交权限说明，不显示上传表单，仍可查看本组信息和已有记录。

小组作业页在前台每 15 秒以及窗口重新获得焦点时，调用 `GET /assignments/:id/my-submission?summary=1`。接口只返回提交次数和状态，3 秒内合并重复触发。状态或次数变化时刷新详情，存在本地编辑时先提示冲突。正在提交、核对回执或查看成功弹窗时暂停检查。

### 1. 读取作业和当前提交

全页样式见上方个人和分组状态对照。从课程作业卡片进入后，页头显示作业标题、有效截止时间和「提交历史」。小组作业会列出本次作业的固定组别、组员和当前账号能否代表本组提交。「作业要求」标题下方显示满分和重交规则，右侧是作答或当前提交状态。

### 2. 保存草稿和离页提醒

![填写必答题答案后离开页面的确认弹窗](../assets/screenshots/005-draft-leave.png)

填写必答题答案后点击「← 课程作业」，页面弹出「离开提交页面」。可以点「继续填写」留在原页，也可以选择「保留草稿并离开」。

用同一浏览器和账号重新打开这项作业，先前输入的文字会回填到答案框。离开前选过的源文件和预览图需要重新选择。

### 3. 检查并确认提交

![作业源文件和预览图均未选择](../assets/screenshots/005-upload-empty.png)

蓝色虚线框提示选择文件，绿色实线卡片表示本地已选。FileDropZone.vue 在替换前检查文件后缀和大小，选错时显示原因并保留原选择。点击「移除文件」会一并清除草稿中的源文件名。

![选择源文件与预览图后的提交检查](../assets/screenshots/005-checklist.png)

按作业要求显示必答题、作业源文件及作业预览图。源文件可更换或移除。PreviewImagePicker.vue 显示已选和剩余数量，达到上限时隐藏「继续添加图片」，删除后恢复。点击图片可放大，拖动卡片可调整顺序。提交检查通过后仍须点击提交并等待回执。

![预览图达到上限后先移除再更换](../assets/screenshots/005-preview-full.png)

![超过截止时间后的迟交确认弹窗](../assets/screenshots/005-late-confirm.png)

超过有效截止时，点击「仍要迟交」会打开迟交提醒。确认「仍要提交」后进入提交。覆盖重交时，确认弹窗也会提示旧文件将被替换。

### 4. 上传并保存提交

![文件上传中的进度、已传大小和操作按钮](../assets/screenshots/005-upload-progress.png)

上传中可查看当前进度、已传大小和正在上传的文件。传输完成后仍需等待服务器确认保存。

![服务器确认保存后的提交成功弹窗](../assets/screenshots/005-receipt.png)

服务器确认保存后，弹窗显示提交时间、准时或迟交标记、源文件名。有预览图时显示张数。点「查看提交历史」核对记录，点「返回课程」离开，点右上角 × 留在提交页。

### 5. 暂停、继续、重新上传和取消

![暂停后显示继续上传和取消上传按钮](../assets/screenshots/005-upload-paused.png)

传输时点击「暂停」，页面会显示「继续上传」。点击后从服务器确认的进度继续。刷新或关闭窗口后，使用同一设备、站点和账号，重新选择原文件、原顺序预览图并保留原答案。本地存储可用时按作业保留 24 小时的会话编号、签名和请求编号，不保存文件内容。服务端仍有匹配进度才会续传。

网络中断后，页面先查询服务器进度并尝试恢复。若自动恢复未成功，优先点「继续上传」。点「重新上传」并确认会保留当前页面中的答案、源文件和预览图，从头上传全部文件。主动暂停时不显示此按钮。

![学生上传中断后可继续、重新上传或取消](../assets/screenshots/005-upload-recovery.png)

点击「取消上传」可停止本次传输。如果已进入保存阶段，请先查提交结果，以回执为准。

### 6. 重交和退回后补交

当前状态为等待批改且仍有主动重交次数时，可以点击「修改提交」。页面带入上次答案，源文件和预览图需要为这次提交重新选择。

采用覆盖保存方式的作业已超过截止时，再次提交会在同一个确认框里提示迟交和旧文件替换。

![教师退回后显示修改意见和重新提交入口](../assets/screenshots/005-returned.png)

教师退回后，学生可查看具体修改意见，点击「修改并重新提交」，按要求更新答案和文件。退回后的补交单独计算。

### 7. 查看提交历史

![提交历史按时间倒序显示，展开后查看回执](../assets/screenshots/005-history.png)

从页头点「提交历史」。每次提交只占一行，按记录展示当前有效、追加保留、已替换和教师退回。退回时在最新历史行写入 `was_returned`，升级时只追溯仍处于退回状态的最新记录。准时或迟交按提交时的有效截止时间判定，文件能否下载按当前状态显示。点「展开」查看回执编号、当时的截止时间、预览图数量和答案。分组作业还显示实际提交人和组名。

### 8. 申请和撤回延期

![在提交页填写延期申请](../assets/screenshots/004-student-extension-apply.png)

![待审批记录的撤回申请按钮](../assets/screenshots/004-student-extension-pending.png)

申请时填写希望延至的时间和理由。提交后可在待审批记录上点击「撤回申请」。撤回成功后，该记录显示「已撤回」。

## 3. 前端

`useChunkUpload` 用近期已传字节增量估算每秒速度及剩余时间，上传暂停、进度回退或进入保存阶段时清空估值。

### 1. 界面

#### 文件关系图

页面先装配四个界面组件。打开历史由记录组件发请求，点击下载则经页面转交下载工具。

```mermaid
flowchart TD
  P["StudentSubmit.vue<br/>提交页"]
  P --> E["StudentSubmissionEditor.vue<br/>作答与选文件"]
  P --> S["StudentSubmissionStatus.vue<br/>提交状态与反馈"]
  P --> R["StudentSubmissionReceipt.vue<br/>提交成功"]
  P --> H["SubmissionRecords.vue<br/>提交历史"]
  E --> F["FileDropZone.vue<br/>选源文件"]
  E --> V["PreviewImagePicker.vue<br/>选预览图"]
  H -->|"读取历史和回执"| A["apiRequest.js"]
  P -->|"接收历史组件的 download"| D["useDownload.js"]
  D -->|"网页端申请票据"| A
```

历史和回执读取、网页下载票据与桌面端历史文件下载均见后端图 1。桌面端由下载工具把地址和登录凭证交给客户端。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 005 独有 | [StudentSubmit.vue](../../source/005-submissions/web/StudentSubmit.vue) | `/student/assignments/:id`、`startHistoryDownload()` | 组合提交页、编辑器、状态、回执与历史，处理子组件事件。 |
| 005 独有 | [StudentSubmissionEditor.vue](../../source/005-submissions/web/components/StudentSubmissionEditor.vue) | `set-answer`、`update:file`、`update:previews`、`submit 事件` | 显示答题、文件和预览图输入、检查清单及上传操作。 |
| 005 独有 | [StudentSubmissionStatus.vue](../../source/005-submissions/web/components/StudentSubmissionStatus.vue) | `edit 事件` | 显示当前提交、教师评语、退回原因与重交入口。 |
| 005 独有 | [StudentSubmissionReceipt.vue](../../source/005-submissions/web/components/StudentSubmissionReceipt.vue) | `show-history`、`return-to-course 事件` | 保存成功后显示编号、时间、文件、次数和返回入口。 |
| 005 独有 | [SubmissionRecords.vue](../../source/005-submissions/web/components/SubmissionRecords.vue) | `open()`、`download()` | 按版本显示历史，展开查看回执，构造对应版本的下载参数。 |
| `_shared` | [FileDropZone.vue](../../source/_shared/web/shared/files/upload/FileDropZone.vue) | `onChange()`、`onDrop()` | 选择或拖入源文件，显示格式和大小限制。 |
| `_shared` | [PreviewImagePicker.vue](../../source/_shared/web/shared/files/upload/PreviewImagePicker.vue) | `addFiles()`、`remove()`、`showPreview()` | 选择、排序、删除和预览图片。 |
| `_shared` | [StudentDeadlineCard.vue](../../source/_shared/web/shared/business/deadlines/StudentDeadlineCard.vue) | `deadline` 属性 | 显示本次作业的有效截止，无截止时提示「暂无截止时间」。 |
| `_shared` | [ExtensionsPanel.vue](../../source/_shared/web/shared/business/deadlines/ExtensionsPanel.vue) | `load()`、`save()`、`withdraw()` | 在学生提交页读取、申请和撤回延期。 |
| `_shared` | [useDownload.js](../../source/_shared/web/shared/files/download/useDownload.js) | `useDownload()`、`start()` | 下载历史版本的源文件或在线作答。网页端申请票据，桌面端交给客户端。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `api.get()`、`api.post()` | 发送历史、回执和下载票据请求。 |
| `_shared` | [StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue) | `openSubmissionPage(assignmentId)` | 从课程作业卡片打开学生提交页。 |
| `_app` | [page-routes.js](../../source/_app/web/src/page-routes.js) | `/student/assignments/:id`、`guardPageAccess(to)` | 注册提交页入口并检查学生角色。 |

### 2. 文件校验

#### 文件关系图

从 `StudentSubmit.vue` 看三个动作。打开页面时读取作业要求。选文件或填答案时更新检查清单。点击提交时，`submit()` 按下面的顺序处理。

```mermaid
flowchart TD
  P["StudentSubmit.vue"]
  P -->|"load()"| L["useSubmitPage.js"]
  P -->|"submit()"| F["useSubmitFlow.js"]
  P -->|"选文件或填答案"| R["submitRules.js"]

  F -->|"confirmCopy()"| R
  F -->|"refreshPolicy()"| S["useSubmitPolicy.js"]
  F -->|"预检查"| A["apiRequest.js"]

  L -->|"读页面、转换答案"| A
  S -->|"查提交策略"| A
  L -->|"checkPage()"| X["responseChecks.js"]
  S -->|"checkPolicy()"| X
```

点提交后，`submit()` **检查清单 → 一次取齐本次提交数据 → 刷新资格和迟交状态 → 必要时确认 → 后端预检查 → 开始上传**。请求标识、预检查和上传都用同一份数据，包括答案、题目版本、源文件、预览图和提交版本。页面读取见后端图 1，提交策略和预检查见后端图 2。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 005 独有 | [StudentSubmit.vue](../../source/005-submissions/web/StudentSubmit.vue) | `sourceCheck`、`acceptFile()`、`checklist` | 根据当前文件和作业限制计算检查结果。选文件时用这份结果提示错误，生成清单时也用它判断源文件是否合格。 |
| 005 独有 | [useSubmitPage.js](../../source/005-submissions/web/behaviors/useSubmitPage.js) | `load()` | 读取作业要求、提交资格和已有记录。初次打开或已有标准格式答案不再额外请求，只有旧版草稿调用答案转换。失败时保留草稿并提供重试。 |
| 005 独有 | [submitRules.js](../../source/005-submissions/web/submitRules.js) | `checkFile()`、`buildChecklist()`、`confirmCopy()` | `checkFile()` 检查源文件后缀和大小。`buildChecklist()` 直接接收文件检查结果，列出必答题、源文件和预览图的完成情况。`confirmCopy()` 生成迟交或覆盖的弹窗文案。 |
| 005 独有 | [useSubmitFlow.js](../../source/005-submissions/web/behaviors/useSubmitFlow.js) | `submit()`、`intentKey()`(识别重试是否还是同一次提交)、`confirmSubmit()` | 清单通过后一次取齐本次提交的数据，供生成请求标识、预检查和上传共用。刷新资格后按需弹窗，后端预检查通过才上传。 |
| 005 独有 | [useSubmitPolicy.js](../../source/005-submissions/web/behaviors/useSubmitPolicy.js) | `refreshPolicy()` | 向服务器查询当前能否提交、有效截止时间和是否迟交，并更新页面。 |
| 005 独有 | [responseChecks.js](../../source/005-submissions/web/responseChecks.js) | `checkPage()`、`checkPolicy()` | 页面加载和策略刷新收到数据后，分别调用这两个方法检查返回字段。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `api.get()`、`api.post()` | 发送提交页读取、答案转换、策略查询和预检查请求。 |

### 3. 上传

#### 文件关系图

学生页面必须选择源文件，提交检查通过后使用分片上传。刷新页面可以恢复必答题草稿和文件名，但要重新选择本地文件。上传到一半时，服务器确认的字节数决定续传位置。

```mermaid
flowchart TD
  P["StudentSubmit.vue"] --> F["useSubmitFlow.js 发起提交"]
  F --> U["useChunkUpload.js 分片上传"]
  F --> N["useUpload.js 请求编号和指纹"]
  U --> A["apiRequest.js"]
  U --> C["uploadCache.js 上传进度"]
  P --> G["useSubmitGuard.js 离页保护"]
  G --> D["useSubmitDraft.js 保存草稿"]
  D --> B["draftStorage.js"]
```

兼容客户端可通过普通表单上传源文件。普通表单与分片上传最终调用同一保存逻辑，见后端图 3。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 005 独有 | [StudentSubmit.vue](../../source/005-submissions/web/StudentSubmit.vue) | `useChunkUpload()`、`useSubmitDraft()`、`useSubmitGuard()` | 装配上传、草稿和离页保护逻辑，把上传实例交给提交流程。 |
| 005 独有 | [useSubmitFlow.js](../../source/005-submissions/web/behaviors/useSubmitFlow.js) | `submit()`、`upload.start()` | 生成本次提交的请求标识并发起上传，按结果更新状态和清理草稿。 |
| 005 独有 | [useSubmitDraft.js](../../source/005-submissions/web/behaviors/useSubmitDraft.js) | `readContent()`、`saveDraft()`、`clearContent()` | 保存文字答案及上次选文件名，管理已保存内容的基线。 |
| 005 独有 | [useSubmitGuard.js](../../source/005-submissions/web/behaviors/useSubmitGuard.js) | `canLeave()`、`guardUnload()` | 在内容未保存或上传结果未决时提示，按操作保留草稿。 |
| `_shared` | [useChunkUpload.js](../../source/_shared/web/shared/files/upload/useChunkUpload.js) | `useChunkUpload()`、`start()`、`pause()`、`cancel()` | 创建或恢复上传会话，按偏移传输分片，支持暂停、继续和取消。 |
| `_shared` | [useUpload.js](../../source/_shared/web/shared/files/upload/useUpload.js) | `useUpload()`、`run()`、`newRequestId()`、`intentSignature()` | 生成请求编号和内容指纹，负责普通提交与结果查询。 |
| `_shared` | [uploadCache.js](../../source/_shared/web/shared/files/upload/uploadCache.js) | `readState()`、`writeState()`、`clearState()` | 保存上传会话和请求状态，浏览器缓存不可用时使用内存。 |
| `_shared` | [draftStorage.js](../../source/_shared/web/shared/base/draft/draftStorage.js) | `readDraftText()`、`writeDraftText()` | 按当前用户与作业对应的键读写本地文字草稿。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `api.get()`、`api.post()`、`api.put()`、`api.delete()` | 发送会话、分片、普通提交和结果查询请求。 |

## 4. 后端

三张图沿用前端的编号与主题，依次说明页面及历史读取、提交校验和上传保存。

### 1. 界面

#### 文件关系图

`server.js` 挂载学生提交和下载票据路由。提交路由负责读页面、转换答案、查记录和直接取文件，网页端还要经过下载票据路由。

```mermaid
flowchart TD
  I["server.js"] --> R["submissionApi.js<br/>学生提交"]
  I --> T["downloadApi.js<br/>下载票据"]
  R -->|"读取作业"| A["assignmentDetail.js"]
  R -->|"查询提交、历史和回执"| Q["submissionQueries.js"]
  R -->|"转换答案"| V["requiredAnswers.js"]
  R -->|"直接下载"| F["submissionFiles.js"]
  T -->|"核对提交归属"| Q
  T -->|"凭票下载"| F
  F -->|"核对提交归属"| Q
  Q -->|"选个人或小组表"| M["submissionTables.js"]
  Q --> D["db.js"]
```

前端图 1 的历史与下载，以及前端图 2 的页面加载和答案转换，都从这里进入。网页版先申请票据，再凭票取指定历史版本。桌面端通过认证请求直接取文件。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 005 独有 | [submissionApi.js](../../source/005-submissions/server/submissionApi.js) | `GET /student-page`、`POST /answer-view`、`GET /history`、`GET /receipts`、`GET /file` | 提供作业提交页、答案转换、历史、回执和文件入口。 |
| `_shared` | [downloadApi.js](../../source/_shared/server/shared/files/download/downloadApi.js) | `POST /downloads/ticket`、`GET /download-files/:ticket` | 核对访问权限及历史文件状态，签发下载票据并处理凭票下载。 |
| `_shared` | [assignmentDetail.js](../../source/_shared/server/shared/business/assignmentDetail.js) | `getAssignmentDetail()` | 读取作业详情和课程信息，供聚合提交页使用。 |
| `_shared` | [submissionQueries.js](../../source/_shared/server/shared/business/submissions/submissionQueries.js) | `currentSubmission()`、`studentView()`、`historyRows()`、`receipts()`、`submissionAccess()` | 查询当前提交、历史和回执，并核对访问归属。`studentView()` 返回当前教师评语 `comment`，剔除教师分数 `score`。 |
| `_shared` | [requiredAnswers.js](../../source/_shared/server/shared/business/submissions/requiredAnswers.js) | `answerInput()`、`requiredAnswerValues()` | 解析题目与答案，供答题恢复及界面显示。 |
| `_shared` | [submissionFiles.js](../../source/_shared/server/shared/business/submissions/submissionFiles.js) | `serveSubmissionFile()` | 下载获授权的当前或历史源文件，也可返回在线作答文本。 |
| `_shared` | [submissionTables.js](../../source/_shared/server/shared/business/submissions/submissionTables.js) | `submissionTables()` | 根据个人或小组提交返回对应的记录表、历史表和关联字段。 |
| `_app` | [server.js](../../source/_app/server/src/server.js) | `app.use()` | 挂载学生提交与下载票据路由。 |
| `_app` | [db.js](../../source/_app/server/src/database/db.js) | `db.prepare()` | 提供查询当前提交、历史和回执的数据库连接。 |

### 2. 校验

#### 文件关系图

学生提交路由提供「读取提交策略」和「提交预检查」两个入口。上传完成后的正式保存继续使用权限、截止、答案和文件规则。

```mermaid
flowchart TD
  R["submissionApi.js"] -->|"GET /submission-policy"| Q["submissionQueries.js<br/>提交上下文"]
  R -->|"核对作业与提交主体"| A["access.js"]
  Q --> D["assignmentDeadlines.js<br/>有效截止"]
  R -->|"POST /submission-check"| U["uploadSessions.js"]
  U --> A
  A --> P["submitPermissions.js"]
  U --> V["requiredAnswers.js"]
  U --> F["fileRules.js"]
  S["submissionSave.js"] --> A
  S --> D
  S --> V
  S --> F
```

##### 怎么读这张图

1. **查现在能不能交。** `submissionApi.js` 收到 `GET /submission-policy` 后，通过 `assignmentAccess()` 读取作业并核对课程访问权限，再通过 `subjectFor()` 确定提交归个人还是小组。后者调用 `canSubmitAssignment()` 检查作业状态和小组提交人资格。`studentContext()` 再结合当前记录判断能否重交，并用 `getEffectiveDeadline()` 取得有效截止。路由返回提交资格、有效截止和是否迟交。
2. **查这次准备交的内容。** `submissionApi.js` 收到 `POST /submission-check` 后调用上传会话服务的 `checkSubmission()`。它核对作业状态、提交人和必答题版本，通过 `answerInput()`、`requiredAnswerError()` 处理并检查答案，再用文件规则检查源文件后缀、大小和预览图数量、格式。此时收到的是文件名、大小和用途等清单信息。通过后返回 `{ ok: true }`。
3. **提交前最后复核并写入。** 后端图 3 的普通提交和分片完成最终都调用 `saveSubmission()`。它在事务内按最新记录复核资格、提交版本、重交次数、答案及文件约束，按保存时的有效截止计算迟交，再写入提交记录和回执。比如两名组员先后提交时，第二次请求仍带旧版本号，就会在这里收到 `409`。

三个入口分别解决三件事：页面能否继续提交、当前内容能否进入上传、服务端能否正式保存。文件上传期间，作业设置和当前提交记录都可能变化，因此保存时仍要复核。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 005 独有 | [submissionApi.js](../../source/005-submissions/server/submissionApi.js) | `GET /submission-policy`、`POST /submission-check` | 返回提交策略，调用上传会话服务的 checkSubmission 执行预检查。 |
| `_shared` | [submissionQueries.js](../../source/_shared/server/shared/business/submissions/submissionQueries.js) | `studentContext()` | 整理当前提交资格和有效截止。 |
| `_shared` | [access.js](../../source/_shared/server/shared/business/access.js) | `assignmentAccess()`、`subjectFor()` | 核对课程、作业和提交主体权限。 |
| `_shared` | [submitPermissions.js](../../source/_shared/server/shared/business/submissions/submitPermissions.js) | `canSubmitAssignment()` | 判断当前作业状态与个人或小组提交资格。 |
| `_shared` | [assignmentDeadlines.js](../../source/_shared/server/shared/business/assignmentDeadlines.js) | `getEffectiveDeadline()` | 结合原截止和批准延期计算有效截止。 |
| `_shared` | [uploadSessions.js](../../source/_shared/server/shared/files/upload/uploadSessions.js) | `checkSubmission()` | 校验题目版本、必答题及源文件和预览图清单。 |
| `_shared` | [submissionSave.js](../../source/_shared/server/shared/business/submissions/submissionSave.js) | `saveSubmission()` | 在事务内重新验证权限、版本、重交限制、答案与文件。 |
| `_shared` | [requiredAnswers.js](../../source/_shared/server/shared/business/submissions/requiredAnswers.js) | `answerInput()`、`requiredAnswerError()` | 校验必答题与答案结构。 |
| `_shared` | [fileRules.js](../../source/_shared/server/shared/files/fileRules.js) | `fileSizeAllowed()`、`allowedUploadName()`、`previewCountAllowed()`、`previewFileAllowed()` | 提供文件大小、后缀及预览图约束检查。 |

### 3. 上传

#### 文件关系图

```mermaid
flowchart TD
  I["server.js"]
  R["submissionApi.js<br/>普通提交"]
  U["uploadSessionApi.js<br/>分片上传入口"]
  M["multipartUpload.js<br/>接收表单与文件"]
  W["uploadStream.js<br/>写临时文件"]
  T["requestTracking.js<br/>记录普通请求结果"]
  X["uploadSessions.js<br/>管理分片会话"]
  S["submissionSave.js<br/>保存提交"]
  K["submissionTables.js<br/>映射个人或小组表"]
  D["db.js<br/>数据库事务"]

  I -->|"/assignments/:id/submit"| R
  I -->|"/upload-sessions"| U
  R -->|"解析 multipart 表单"| M
  M -->|"有文件时流式写盘"| W
  R -->|"表单解析后跟踪请求"| T
  T -.->|"执行路由提供的保存回调"| S
  U -->|"创建、查询、写分片、完成或取消"| X
  X -->|"作业会话完成时调用"| S
  S --> K
  S -->|"提交、历史、预览图与回执"| D
```

##### 怎么读这张图

1. **普通提交先解析表单，再跟踪保存结果。** `submissionApi.js` 收到 `POST /assignments/:id/submit` 后，先核验提交资格，再交给 `multipartUpload.js` 的 `receiveSubmissionFiles()`。表单带文件时，`uploadStream.js` 的 `writeUploadStream()` 将文件流式写入临时目录，并计算字节数和 SHA-256。
2. **虚线表示执行保存回调。** 表单解析完成后，`submissionApi.js` 把调用 `saveSubmission()` 的回调传给 `requestTracking.js` 的 `runTrackedOperation()`。请求跟踪按请求编号和内容指纹识别已保存的相同请求，重试时可直接返回原结果。
3. **分片上传在收到完成请求时才保存。** `uploadSessionApi.js` 把分片请求交给 `uploadSessions.js` 的 `writeUploadChunk()`，逐片检查偏移、长度和 SHA-256，并记录已收到的字节数。`completeUploadSession()` 确认文件收齐，复核作业规则，准备源文件和预览图后，再调用 `saveSubmission()`。
4. **两条路径共用保存逻辑。** `submissionSave.js` 通过 `submissionTables.js` 选择个人或小组的记录表，并在事务中复核提交资格、基础版本和重交限制，写入提交、历史、预览图与回执。如果上传期间已有组员提交新版本，旧版本会在这一步收到 `409`。

#### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 005 独有 | [submissionApi.js](../../source/005-submissions/server/submissionApi.js) | `POST /assignments/:id/submit`、`GET /assignments/:id/upload-status/:key` | 接收普通提交，提供保存回调和结果查询入口。 |
| `_shared` | [multipartUpload.js](../../source/_shared/server/shared/files/upload/multipartUpload.js) | `receiveSubmissionFiles()` | 解析普通 multipart 表单，整理源文件和预览图。 |
| `_shared` | [uploadStream.js](../../source/_shared/server/shared/files/upload/uploadStream.js) | `writeUploadStream()` | 将文件流写入临时文件，并计算字节数及 SHA-256。 |
| `_shared` | [requestTracking.js](../../source/_shared/server/shared/files/upload/requestTracking.js) | `runTrackedOperation()`、`getOperationStatus()` | 核对请求编号与内容指纹，记录、查询和重放普通请求结果。 |
| `_shared` | [uploadSessionApi.js](../../source/_shared/server/shared/files/upload/uploadSessionApi.js) | `POST /upload-sessions`、`GET /upload-sessions/:id`、`PUT /upload-sessions/:id/files/:fileId/chunk`、`POST /upload-sessions/:id/complete`、`DELETE /upload-sessions/:id` | 提供创建、查询、传分片、完成和取消入口。 |
| `_shared` | [uploadSessions.js](../../source/_shared/server/shared/files/upload/uploadSessions.js) | `createUploadSession()`、`getUploadSession()`、`writeUploadChunk()`、`completeUploadSession()`、`cancelUploadSession()` | 跟踪上传进度，校验分片与完整性，准备文件并在作业会话完成时调用保存服务。 |
| `_shared` | [submissionSave.js](../../source/_shared/server/shared/business/submissions/submissionSave.js) | `saveSubmission()` | 在事务内复核并写入提交、历史、预览图和回执，返回保存结果。 |
| `_shared` | [submissionTables.js](../../source/_shared/server/shared/business/submissions/submissionTables.js) | `submissionTables()` | 提供个人及小组的记录表、历史表和关联字段。 |
| `_app` | [server.js](../../source/_app/server/src/server.js) | `app.use()` | 在 `/api` 下挂载普通提交和上传会话路由。 |
| `_app` | [db.js](../../source/_app/server/src/database/db.js) | `db.transaction()`、`db.prepare()` | 提供数据库事务和查询，支持提交保存、请求跟踪和会话状态记录。 |



## 5. 操作指南

### 读取作业和当前提交

**实现原理**　进入提交页时一次取得作业要求、提交资格和当前记录。个人作业按学生读取，小组作业按作业成员快照定位同一份组提交。页面根据当前记录和服务端时间决定显示编辑区、提交状态或受限提示。

**实现方法**

1. `StudentSubmit.vue` 装配 `useSubmitPage.js`，由 `load()` 请求 `GET /api/assignments/:id/student-page`。切换作业时取消上一份作业的页面或答案转换请求，并用加载序号丢弃过期响应。
2. `submissionApi.js` 调用 `getAssignmentDetail()` 读取作业，调用 `subjectFor()` 确定提交主体，再通过 `currentSubmission()` 和 `studentContext()` 取得当前记录与操作条件。接口返回 `{ assignment, context, submission }`，无当前记录时 `submission` 为 `null`。
3. 前端用 `responseChecks.js` 的 `checkPage()` 检查响应，并用 `assignment.server_now` 对齐页面时间。`StudentDeadlineCard.vue` 显示有效截止，提交区域按校准后的时间显示迟交提醒。正式提交严格晚于有效截止时记为迟交。服务端判定的截止和迟交结果随提交记录保存。编辑区和状态区根据作业要求、已有记录与提交资格显示对应内容。

```mermaid
flowchart TD
  P["useSubmitPage.js 加载作业"] --> A["submissionApi.js 聚合数据"]
  A --> Q["submissionQueries.js 查询当前记录"]
  A --> R["responseChecks.js 检查响应"]
  R --> E["显示编辑区或当前状态"]
```

### 保存草稿和离页提醒

**实现原理**　以已保存的作答为基线判断是否还有改动。未提交的文字和上次选择的文件名按用户与作业保存在当前浏览器会话中。再次进入时可以回填文字，源文件和预览图需要重新选择。

**实现方法**

1. `useSubmitDraft.js` 用 `draftStorage.js` 的 `readDraftText()` 和 `writeDraftText()` 优先读写按站点、账号和作业隔离的 `localStorage`，兼容旧版 `sessionStorage`。可直接匹配题号的草稿在本地恢复。旧版或不匹配的答案通过 `POST /api/assignments/:id/answer-view` 转换为当前题目的输入字段。
2. `useSubmitGuard.js` 在路由离开或切换作业时检查未保存内容。普通未保存状态先写入草稿，再询问是否离开。提交进行中或结果未确认时阻止站内离页。刷新或关闭页面时，由 `beforeunload` 触发浏览器提示。
3. `useSubmitFlow.js` 收到确认成功的提交结果后清理相应的内容和文件名。提交失败或结果未确认时保留草稿。

```mermaid
flowchart TD
  E["编辑答案或选择文件"] --> D["写入文字草稿和文件名"]
  D --> L["再次进入时恢复文字"]
  E --> G["尝试离开页面"]
  G -->|"有未保存内容"| C["保存草稿并询问"]
  G -->|"提交进行中或结果未确认"| B["阻止站内离页"]
```

### 检查并确认提交

**实现原理**　页面清单帮助学生发现缺项，服务端策略给出当前提交资格和迟交结论。确认后，服务端按最新规则预检查题目版本、答案和文件清单。请求标识、预检查和上传都使用同一份本次提交数据。

**实现方法**

1. `useSubmitFlow.js` 的 `submit()` 先保存草稿并检查页面清单。`submitRules.js` 的 `checkFile()` 和 `buildChecklist()` 检查必答题、源文件及预览图要求。清单通过后固定本次答案、题目版本、文件及 `base_version`。
2. `useSubmitPolicy.js` 的 `refreshPolicy()` 请求 `GET /api/assignments/:id/submission-policy`，更新 `can_submit`、`effective_deadline`、`server_now` 和 `is_late`。允许提交时，再由 `confirmSubmit()` 按需提示迟交或覆盖。权限已变化则刷新页面。
3. 确认后调用 `POST /api/assignments/:id/submission-check`，提交 `metadata`、`base_version` 和由用途、文件名、大小组成的清单。`uploadSessions.js` 的 `checkSubmission()` 校验作业状态、提交主体、必答题版本、答案及文件规则。通过返回 `{ ok: true }`，题目版本变化返回 `409`，预检查失败时停止上传。



### 上传并保存提交

**实现原理**　学生页面使用分片上传，兼容接口支持携带源文件的普通表单。两条路径都交给 `saveSubmission()` 正式保存。传输完成后，页面以服务端返回或查询到的保存结果确认提交成功。

**实现方法**

1. **分片上传**　`useChunkUpload.js` 的 `start()` 调用 `POST /api/upload-sessions` 创建会话，传入作业编号、`base_version`、答题元数据和文件清单。`uploadSessionApi.js` 将分片交给 `uploadSessions.js` 的 `writeUploadChunk()` 校验偏移、长度和 SHA-256。文件收齐后，`POST /api/upload-sessions/:id/complete` 触发 `completeUploadSession()`，复核规则并准备源文件及预览图。
2. **普通提交**　兼容客户端可携带源文件请求 `POST /api/assignments/:id/submit`。`submissionApi.js` 经 `multipartUpload.js` 接收表单，再由 `requestTracking.js` 的 `runTrackedOperation()` 执行保存回调。相同请求编号和内容指纹已成功时，可复用原结果。
3. **保存与确认**　`submissionSave.js` 的 `saveSubmission()` 在事务内复核权限、版本、答案和文件约束，按有效截止记录迟交，保存当前记录、历史、预览图和 `receipt_no`。网络结果不明时，分片查会话，普通提交查 `GET /api/assignments/:id/upload-status/:key`。确认成功后清理草稿并显示 `StudentSubmissionReceipt.vue`。

```mermaid
flowchart TD
  U["提交源文件与答题信息"]
  U -->|"分片上传"| C["分片会话收齐后完成"]
  U -->|"兼容接口"| N["普通表单进入保存回调"]
  C --> S["submissionSave.js 复核并保存"]
  N --> S
  S --> R["确认保存成功后显示回执"]
```

### 暂停、继续和取消上传

**实现原理**　续传以服务端确认的已接收字节数为准。暂停停止当前传输并保留会话，继续使用同一次提交的文件与会话，取消则清理尚未完成的会话及其临时文件。

**实现方法**

1. **暂停**　`StudentSubmissionEditor.vue` 的暂停操作调用 `useChunkUpload.js` 的 `pause()`，中止当前分片请求。`uploadCache.js` 保留会话编号、提交签名和请求标识。
2. **继续**　再次运行 `start()` 时，以答案、版本和文件信息生成签名。签名匹配则调用 `GET /api/upload-sessions/:id`，按各文件的 `uploaded_bytes` 从服务端已确认的位置继续。页面重进后须重新选择匹配的文件。没有可恢复的会话时重新创建。
3. **取消**　`cancel()` 调用 `DELETE /api/upload-sessions/:id`，由 `cancelUploadSession()` 清理未完成会话。客户端立即清除本地会话线索。若服务器清理未确认，页面会提示。保存进行中时服务端拒绝取消，页面需先确认保存结果。
4. **重新上传**　确认后重新执行资格和版本检查。匹配的旧会话如果已保存或正在保存，直接展示结果或提示查询。其余情况通过创建新会话替换原任务。服务端在事务提交后中止旧接收流，所有写入退出后再清理临时文件。

```mermaid
flowchart TD
  U["分片上传会话"]
  U -->|"暂停"| P["停止请求并保留会话"]
  P -->|"继续"| R["查询服务端偏移并续传"]
  U -->|"取消"| C["请求删除会话"]
  C -->|"尚未完成"| D["清理临时文件和本地会话线索"]
  C -->|"正在保存"| S["确认保存结果"]
```

### 重交和退回后补交

**实现原理**　已提交作业的再次提交计入主动重交次数。教师退回后补交只增加提交总次数，已评分或已确认阅览的提交需先由教师退回。个人和小组都用当前提交总次数作为版本，防止旧页面覆盖新提交。

**实现方法**

1. `StudentSubmissionStatus.vue` 根据记录状态和提交资格显示重交或补交入口，并展示服务端返回的非空评语。确认后沿用检查和上传流程，`useSubmitFlow.js` 将当前记录的 `submit_count` 作为 `base_version` 传给后端，首次提交传 `0`。
2. **重交方式变动**。提交预检携带 `metadata.submission_mode`，分片会话保存创建时的方式。完成上传和最终写入时再次校验。普通表单优先核对页面传入的重交方式。旧客户端未传此字段时，只能从请求开始时检查。若教师在重交过程中切换覆盖与追加，返回 409，保留原文件。学生点「获取最新状态」后按最新规则重新确认。首次提交不受此限制。
3. `saveSubmission()` 在事务内读取当前记录，复核状态与主动重交额度，再用当前 `submit_count` 比对 `base_version`。若同组成员已提交新版本，则返回 `409`，页面保留输入供刷新后重新确认。
4. 保存成功后，当前记录恢复为已提交状态，更新次数并清空上一轮评分、评语和退回原因。覆盖模式将旧源文件和旧预览图标为已替换并登记清理，保留历史答案和回执。追加模式保留各次可用文件。

```mermaid
flowchart TD
  A["发起重交或退回后补交"] --> V["事务内核对状态、次数和版本"]
  V -->|"版本已更新"| X["提示刷新并保留输入"]
  V -->|"校验通过"| S["写入新提交和回执"]
  S -->|"覆盖"| R["标记旧文件已替换"]
  S -->|"追加"| K["保留各次可用文件"]
```

### 查看提交历史

**实现原理**　提交时保存回执快照。查看时以历史版本为准，关联对应回执并检查文件是否仍可下载。没有回执的旧记录仍显示，缺少的快照信息不作推断。

**实现方法**

1. `SubmissionRecords.vue` 只请求一次 `GET /history`。个人和小组分别使用 `/api/submissions/:id` 和 `/api/group-submissions/:id` 前缀。`submissionApi.js` 核对归属，`historyRows()` 按对应历史外键左连接回执，按历史 ID 倒序返回。旧客户端仍可使用 `GET /receipts`。
2. 文件状态为 `available` 或 `online` 时，历史项显示「下载」。组件把 `history_id` 和个人或小组标识交给 `StudentSubmit.vue`，再由 `useDownload.js` 发起下载。
3. 网页端通过 `downloadApi.js` 申请票据再取文件，签发与取文件时都会核对权限和指定版本。桌面端通过认证访问 `GET /file?history_id=…`。两条路径都由 `submissionFiles.js` 返回获授权的源文件或在线答案文本。历史预览图的访问和票据由 `previewApi.js` 处理。图片预览和教师打包见 [006 教师批改](006-grading.md)。

```mermaid
flowchart TD
  H["打开提交历史"] --> Q["校验归属并加载历史、回执"]
  Q --> D["选择可下载的历史版本"]
  D -->|"网页端"| W["申请票据并取文件"]
  D -->|"桌面端"| C["使用登录凭证取文件"]
  W --> F["返回指定版本的文件或答案"]
  C --> F
```

### 申请和撤回延期

1. 在提交页的「延期申请」点击「申请延期」，按北京时间填写希望延至的时间和理由。`ExtensionsPanel.vue` 向 `POST /api/assignments/:id/extensions` 发送 `requested_deadline` 和 `reason`。
2. 在本人仍待审批的记录上点击「撤回申请」，调用 `POST /api/extensions/:id/withdraw`。服务端核对申请人和记录状态。
3. 操作成功后刷新记录和有效截止。资格、审批和有效截止计算见 [004 延期规则](004-assignments.md#4-延期规则)。

## 6. 测试

| 层级 | 测试文件 | 测试内容 |
| --- | --- | --- |
| Web | [web-submission-editor.test.js](../../source/005-submissions/test/web-submission-editor.test.js) | 必答题提示、文件后缀与大小、必需预览图、仅有点号和后缀的文件名。 |
| Web | [web-submission-flow.test.js](../../source/005-submissions/test/web-submission-flow.test.js) | 取消覆盖时不上传、提交失败保留草稿并可重试、切换作业时隔离草稿。 |
| Web | [web-submission-policy.test.js](../../source/005-submissions/test/web-submission-policy.test.js) | 归档、关闭、组内资格、重交次数、已评分限制、迟交提示和接口字段校验。 |
| Server | [server-submission-policy.test.js](../../source/005-submissions/test/server-submission-policy.test.js) | 提交策略与学生页读取有效截止，无截止或无提交资格时跳过无关查询。 |
| Server | [server-submission-files.test.js](../../source/005-submissions/test/server-submission-files.test.js) | 个人及小组文件名、快照组号、扩展名兼容与迟交标记。 |
| Server | [server-submission-chunks.test.js](../../source/005-submissions/test/server-submission-chunks.test.js) | 会话授权、摘要校验、缺片处理、取消清理和完成重试的回执去重。 |
| Server | [server-submission-upload-limits.test.js](../../source/005-submissions/test/server-submission-upload-limits.test.js) | 文件必传、超限响应、暂存与记录清理、正常上传及提交次数。 |
| Server | [server-submission-transactions.test.js](../../source/005-submissions/test/server-submission-transactions.test.js) | 回执保存失败回滚、并发提交次数限制、评分后锁定与退回后补交。 |

在 `source/` 下运行 `node --test "005-submissions/test/*.test.js"`。

[通用上传重试](../../source/_shared/test/web-upload-client.test.js)、[流式写入与请求超时](../../source/_shared/test/server-upload-streaming.test.js)和[课程到批改的完整流程](../../source/_shared/test/server-complete-workflow-course-assignment-submit-grade-privacy.test.js)由跨模块测试覆盖。教师提交列表、期末权重和资料分片保存的测试分别在 [006](../../source/006-grading/test/web-submission-lists.test.js)、[007](../../source/007-summary/test/server-final-assignment-weights.test.js) 和 [009](../../source/009-materials/test/server-material-upload-sessions.test.js)。

### 离页后继续确认原回执

- 进入最终保存前记录原分片会话、问题编号和用于恢复的签名，按站点、账号、作业保存在本机，不保存文件内容。记录写不进去时，只允许在当前页继续查询，并提示复制问题编号。
- 再次打开时只通过只读接口按本次会话 ID 核对结果。服务器把提交和会话回执索引放在同一个事务中；原会话过期或被清理后也可找回保存成功的回执。找不到旧版索引时状态为「未确认」，不以提交次数或最新回执推定成功。
- 续传须使用原文件、预览图和答案。取消恢复中的上传后保留待确认状态。收到失败或取消结果后，解除原查询。
- 仅当原会话返回 `unknown` 时显示「核对提交记录」。再次查询仍为 `unknown` 后，读取最新作业页，展示最近提交时间和文件名或暂无记录。学生选择「已核对，结束查询」后只移除对应的本机查询标记，重新读取作业和提交权限。不会自动重交或撤销已有记录。取消核对、网络异常或服务器仍在处理时保留原查询。
