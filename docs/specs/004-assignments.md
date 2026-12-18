# 004 · 作业管理

## 作业发布

| 教师操作 | 保存结果 | 学生能否看到 |
| --- | --- | --- |
| 名单弹窗点「确定」 | 调整带回编辑页，尚未写入服务器 | 否 |
| 新建或编辑草稿点「保存」 | 保存作业及本次名单 | 否 |
| 点「发布」 | 个人作业直接发布，分组作业点「确认发布」后固定名单 | 是 |
| 编辑已发布作业点「保存」 | 更新要求，保留已交记录和固定名单 | 是 |
| 点「关闭」 | 停止接收提交，保留查看入口 | 在历史作业中可见 |

**课程分组**决定新作业的初始名单。启用分组并在「分组」页锁定全班名单后，才能创建和首次发布分组作业。

**作业名单**只用于本次作业。发布前可调整，发布后固定。更换指定提交人不改变组员或成绩归属。关闭后重新发布沿用原名单。

## 1. 模块功能

「复制」复用作业编辑表单和新建接口，发送 `copy_from_id`，仅允许同课程保存草稿。复制时清空截止时间和历史锁定状态，按当前分组加载名单。允许保留源作业旧文件大小档位。成绩权重、期末标记、延期、提交和评分不复制。

### 教师模块

1. **创建和编辑作业**　填写作业摘要，设置必答题目、分组方式、截止与重交规则，并决定是否参与评分。
2. **查看和调整作业名单**　以已锁定的课程分组自动带入全班名单，按作业提交策略维护指定提交人。
3. **发布和关闭作业**　发布草稿、关闭提交入口，或重新发布已关闭的作业。
4. **批准和拒绝延期**　处理待审批申请，批准后更新有效截止，拒绝时填写说明。
5. **排序和删除作业**　调整课程中的作业顺序，或删除作业及关联提交和文件。

### 学生模块

1. **查看作业和截止提示**　在课程作业面板查看已发布或关闭的作业、作业要求与有效截止。

## 2. 界面设计

发布、保存和编辑中的选中项使用靛蓝。临近截止显示琥珀色提醒，已超期和删除使用红色提示。

### 页面状态与显示规则

| 作业状态 | 教师卡片和编辑入口 | 学生卡片和提交入口 |
| --- | --- | --- |
| 草稿 | 显示「草稿」，可编辑、发布或删除。分组作业可调整本次名单 | 学生列表不显示 |
| 已发布 | 显示「已发布」，可查看提交或关闭。小组作业首次发布后固定成员名单 | 可查看要求与有效截止，可进入作业提交页 |
| 已关闭 | 显示「已关闭」，可查看提交或重新发布 | 可查看作业与提交状态 |

教师在进行中课程可操作上述状态按钮。课程归档时，作业状态仍可见，卡片修改、发布、关闭和排序入口不可操作。个人作业的未交统计按人显示，小组作业按组显示，且卡片增加「作业名单」入口。名单固定后，指定提交人仍可按规则更换。

### 教师模块

#### 教师作业页全览

[![教师课程作业页全览](../assets/screenshots/004-teacher-overview.png)](../assets/screenshots/004-teacher-overview.png)

图为日常教学课程的「作业管理」。页头显示课程学生、未交和未批改统计，下方卡片显示组织方式、发布状态、截止时间和提交统计。小组作业卡片右侧有「作业名单」，可查看本次作业分组。卡片上也可调整顺序或点击「查看提交」。展开卡片后可查看作业摘要和完整要求，并按当前状态进行编辑、发布、关闭、重新发布或删除。点击「查看提交」进入教师提交管理页，提交明细和批改界面见 [006 教师批改](006-grading.md)。

#### 1. 创建和编辑作业

「作业预览图」中的「要求提交」默认关闭。勾选后，学生须另选 1 张至设定上限的 JPG 或 PNG，每张不超过 20 MB。「最多提交图片数量」对应 preview_max_count，可设 1 至 10。源文件的大小和后缀限制独立设置。

##### 编辑作业要求

从 Word 复制后，在正文按 Ctrl+V 粘贴图文。按 Ctrl+Shift+V 可只粘贴文字。建议先核对标题、列表、合并单元格和图片顺序。遇到「无法读取原图」时，在该位置点「替换图片」选择原文件，或移除占位后粘贴截图。

点「图片」、粘贴截图或拖入 JPG、PNG、WebP 图片，单张上限默认为 10 MB。上传时可继续写正文。失败时在原位点「重试上传」、替换或移除。全部图片处理完毕后即可预览和保存。

单击图片可拖动四角缩放，也可以选择比例、调整对齐方式或替换。双击查看大图。点「表格」选择行列数，在表格内可增删行列、合并或拆分单元格、切换表头和平均列宽。

发布前点「学生端预览」核对正文。关闭编辑窗口时如果有未保存的修改，点「继续编辑」可以保留当前输入。点「放弃修改」会停止未完成的上传。

![Word 图文粘贴与中文排版](../assets/screenshots/004-rich-paste.png)

字体可选微软雅黑、宋体、黑体、楷体、仿宋。字号可选 12–32px 的八档。行距可选 1、1.5、1.75、2 倍。首行缩进为两字符。选中文字可设置颜色、高亮或清除格式。

![选中图片后调整尺寸及对齐](../assets/screenshots/004-rich-image.png)

![正文保留，失败图片可原位重试](../assets/screenshots/004-rich-retry.png)

表格网格支持直接选择 8 行 8 列以内的尺寸，也可输入 1–50 行和 1–20 列。选中表格后才显示专用工具。

![选择表格尺寸](../assets/screenshots/004-rich-table.png)

![全屏编辑](../assets/screenshots/004-rich-fullscreen.png)

![学生端正文预览](../assets/screenshots/004-rich-preview.png)

![关闭时确认是否放弃修改](../assets/screenshots/004-rich-close.png)

粘贴兼容范围、图片上传和格式校验见[公共架构](000-architecture.md)。

![作业编辑表单](../assets/screenshots/004-assignment-form.png)

![提交规则与重交方式](../assets/screenshots/004-submission-rules.png)

尚未锁定、没有提交记录的草稿可切换个人与分组。分组改个人会在同一事务内清除本次作业的草稿名单，课程分组保持不变。已发布、已锁定或已有个人或小组提交的作业不能切换。

![文件大小、格式与预览图](../assets/screenshots/004-formats-open.png)

新建作业统一使用 `document`，接口拒绝指定 `online`。历史答案、附件、评分与回执继续保留。源文件大小选项由服务端 `client-policy` 下发，依次为 10 MB、30 MB、80 MB、150 MB、250 MB、500 MB 和 1 GB，默认 250 MB。1 GB 存为 1024，按 1024 的幂换算字节。旧档位只能原值保留，改为新档位并保存后不能再选旧档位。文件格式留空时仅执行系统白名单。点击「常用格式」在输入框下方展开多选，后续表单项随之下移，点选与手动输入共用 `allowed_extensions`，去掉前导点、忽略大小写并去重，最多 20 种，服务端按系统白名单校验。

作业发布课程点击「新建作业」，日常教学课程点击「发布新作业」。已有作业可在展开的卡片中点击「编辑」。「作业标题」下方是必填的「作业摘要」，最多 160 字，供师生在作业卡片中查看。「作业要求」用于填写完整正文。表单还包括必答题、分组策略、截止和文件要求。「参与评分」默认开启。关闭时隐藏满分输入框。该作业从 [007 成绩汇总](007-summary.md) 排除。单道题目点击「确定」后进入已确认列表，最终随作业一起保存。

![作业设置全览](../assets/screenshots/004-settings.png)

![课程未开启分组时的个人作业设置](../assets/screenshots/004-individual-only.png)

![文件要求与预览图设置](../assets/screenshots/004-file-rules.png)

#### 2. 查看和调整作业名单

![分组名单与提交权限](../assets/screenshots/004-group-rules.png)

点「查看名单」核对组员、组长和提交人。选择「任一组员提交」时，表格隐藏提交人列。重名学生同时显示学号。

在目标组点「编辑」，按姓名或学号添加成员。候选项标明学生所在组。点「完成」后才会从原组调入，组内「取消」会放弃当前组的修改。取消勾选「同组长」可另选提交人。

![单组编辑与提交人设置](../assets/screenshots/004-roster-edit.png)

删除小组或移除成员后，先分配待分组学生，补齐或删除空组。「恢复课程分组」可撤销本次作业的名单调整。点「确定」返回表单，再点「保存」保留草稿或点「发布」进入核对页。

#### 3. 发布和关闭作业

首次发布分组作业时，核对作业标题、提交权限、截止时间、评分和各组名单。需要改动时点「修改名单」，再点「完成调整」返回核对。点「确认发布」后，组名、组长和成员固定，仍可从「作业名单」更换指定提交人。

![发布前核对作业信息和名单](../assets/screenshots/004-assignment-publish.png)

在作业卡片点「关闭」停止接收提交。点「重新发布」恢复提交，沿用原名单。

![已关闭作业的重新发布入口](../assets/screenshots/004-assignment-closed.png)

#### 4. 延期入口

作业的原截止与获准延期共同决定有效截止。教师延期审批见 [006 教师批改](006-grading.md#审批作业延期)，学生申请和撤回见 [005 学生提交](005-submissions.md#申请和撤回延期)。

#### 5. 排序和删除作业

![删除作业的确认弹窗](../assets/screenshots/004-assignment-delete.png)

作业卡片右上方的「上移」「下移」用于调整显示顺序。展开后点击「删除」会显示确认弹窗。

当前期末作业如需删除或取消「参与评分」，须先在成绩汇总中指定另一项作业为期末。

### 学生模块

#### 1. 查看作业和截止提示

![学生作业卡片和历史入口](../assets/screenshots/004-current-work.png)

学生列表只返回作业摘要和本人相关的提交状态、权限及有效截止；完整正文和题目在提交详情加载。列表沿用提交页的重交权限规则。「最近待交」优先显示可补交的逾期作业，其次是可重交的退回作业，再按临近截止排序。已批准延期按新时间计算。未截止的已提交和已批改作业仍在当前列表。逾期未交或退回后仍可补交的作业继续显示。点「展开历史作业」查看已关闭的作业和已过期且无需本人处理的作业。

---

## 3. 前端

### 文件关系图

**作业入口、页面跳转与截止提示**

教师和学生的课程页都加载 `CourseAssignmentsPanel.vue`。教师可以从页头新建作业，也可以从面板打开编辑表单。学生从卡片点「查看详情并提交」后，由学生课程页打开 005 的独立提交路由。

```mermaid
flowchart TD
  T["TchCourseview.vue"] -->|教师模式| P["CourseAssignmentsPanel.vue"]
  S["StuCourseview.vue"] -->|学生模式| P
  T -->|新建或编辑| F["CourseAssignmentForm.vue"]
  F -->|发布前核对| R["AssignmentRoster.vue"]
  P -->|发布后查看| G["GroupSnapshot.vue"]
  P -->|查看提交| V["教师提交管理入口"]
  S -->|查看详情并提交| U["学生提交入口"]
  S --> H["useServerClock.js / deadline.js"]
  H --> B["parseChinaTime.js"]
```

教师作业卡片通过 edit 打开编辑表单，学生作业卡片通过 open-assignment 打开提交页。

学生课程页根据 `server_now` 校时并计算卡片截止提示。独立页面见 [005 学生提交](005-submissions.md) 和 [006 教师批改](006-grading.md)。

### 常见文件和功能

#### 页面与业务组件

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 004 独有 | [CourseAssignmentsPanel.vue](../../source/004-assignments/web/CourseAssignmentsPanel.vue) | `mode`、`assignmentAction()`、`moveAssignment()` | 师生共用的作业列表。教师可查看统计并管理作业。卡片按参与评分设置显示满分，学生还可查看摘要、截止和提交状态。 |
| 004 独有 | [CourseAssignmentForm.vue](../../source/004-assignments/web/CourseAssignmentForm.vue) | 对外入口 `openForm(assignment)` | 教师课程页通过该入口打开表单。编辑时回填已有设置，新建时初始化表单。按「参与评分」开关显示满分输入框。 |
| 004 独有 | | `confirmRequiredQuestion()`、`saveAssignment()` | 确认单道必答题时预校验题目。点击主表单的「保存」或「发布」时提交摘要、正文、`counts_toward_grade` 和其他作业设置。 |
| `_shared` | [TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue) | openAssignmentForm() | 打开表单或分组发布确认。 |
| `_shared` | [StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue) | `openSubmissionPage(assignmentId)` | 加载学生作业面板和截止提醒，响应 `open-assignment`，打开 005 的独立提交页。 |
| 004 独有 | [AssignmentRoster.vue](../../source/004-assignments/web/AssignmentRoster.vue) | open()、confirm() | 调整本次名单，确认或取消。 |
| 公共 | [GroupSnapshot.vue](../../source/_shared/web/shared/business/groups/GroupSnapshot.vue) | openSnapshot() | 查看固定名单及更换提交人。 |
| `_shared` | | `startSubmitterEdit(group)`、`updateSubmitter(group)` | 前者打开指定提交人的选择区，后者保存当前选定的人选。 |
| `_app` | [page-routes.js](../../source/_app/web/src/page-routes.js) | `/student/assignments/:id`、`/teacher/assignments/:id` | 注册学生提交和教师提交管理入口，并校验角色。 |

#### 表单与基础工具

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 004 独有 | [assignmentForm.js](../../source/004-assignments/web/assignmentForm.js) | `createAssignmentForm()` | 生成空作业表单，默认开启参与评分，并从 `clientPolicy` 读取默认文件大小。 |
| 004 独有 | [requiredQuestionId.js](../../source/004-assignments/web/requiredQuestionId.js) | `createRequiredQuestionId()` | 为新增必答题生成标识。 |
| `_shared` | [RichTextEditor.vue](../../source/_shared/web/shared/ui/content/RichTextEditor.vue) | `v-model`、`uploadFiles()` | 编辑作业正文并插入图片。 |
| `_shared` | [useServerClock.js](../../source/_shared/web/shared/base/time/useServerClock.js) | `useServerClock()` 返回 `syncServerTime(serverTime)`、`currentTime` | 根据服务端时间校时，每分钟更新当前时间，组件卸载时清理定时器。 |
| `_shared` | [deadline.js](../../source/_shared/web/shared/base/time/deadline.js) | `pickReminderAssignment()` | 从本人可交且未完成的任务中按逾期补交、退回重交、临近截止排序；常规无截止作业留在列表。 |
| `_shared` | | `getDeadlineState()`、`formatRemainingTime()` | 前者计算临近截止、已超时等状态，后者生成剩余时间文字。 |
| `_shared` | [parseChinaTime.js](../../source/_shared/web/shared/base/time/parseChinaTime.js) | `parseChinaTime()` | 把有效的北京时间字符串转成时间戳，供校时和截止计算共用。空值或无效日期返回 `null`。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `api`、`messageOf()` | 发送请求、附带登录凭证、提取错误信息并处理登录失效。 |

---


## 4. 后端

### 文件关系图

**作业与延期的主要调用**

`server.js` 在 `/api` 下注册作业和延期路由。业务文件通过箭头连接到各自的依赖框。

```mermaid
flowchart TD
  I["server.js"] --> A["assignmentApi.js"]
  I --> E["extensionApi.js"]

  A -->|查询| Q["`assignmentList.js（列表）
  assignmentDetail.js（详情）`"]
  A -->|快照接口| G["groupSnapshots.js"]
  A -->|写入| W["assignmentWrites.js"]
  E -->|延期| D["assignmentDeadlines.js"]
  W -->|发布前校验| G

  G -->|读取分组名单| M["groupMembers.js"]
  W -->|排序与删除| X["`contentOrder.js
  assignmentDeletion.js`"]
```

作业列表批量读取已批准的延期，供学生课程作业卡片显示有效截止。

### 常见文件和功能

| 归属 | 文件 | 方法或接口 | 作用 |
| --- | --- | --- | --- |
| 004 独有 | [assignmentApi.js](../../source/004-assignments/server/assignmentApi.js) | `GET /api/courses/:id/assignments` | 由 `assignmentList.js` 读取作业列表。 |
| 004 独有 | | `GET /api/assignments/:id` | 由 `assignmentDetail.js` 读取单项详情。 |
| 004 独有 | | `POST /api/courses/:id/required-questions/validate` | 检查课程写入权限后，调用 `requiredAnswers.js` 预校验必答题。 |
| 004 独有 | | 创建、修改、发布、关闭、移动和删除接口 | 由 `assignmentWrites.js` 处理作业写入。 |
| 004 独有 | | `GET /api/assignments/:id/groups`、`POST /api/assignments/:id/groups/snapshot`、`PUT /api/assignment-groups/:id/submitter` | 由 `groupSnapshots.js` 读取或生成快照，以及更换提交人。 |
| 004 独有 | [extensions/extensionApi.js](../../source/004-assignments/server/extensions/extensionApi.js) | `GET /api/assignments/:id/extensions`、`POST /api/assignments/:id/extensions` | 由 `assignmentDeadlines.js` 读取延期列表或提交申请。 |
| 004 独有 | | `POST /api/extensions/:id/withdraw`、`POST /api/extensions/:id/decision` | 由 `assignmentDeadlines.js` 撤回申请或处理审批。 |
| 004 独有 | [assignmentList.js](../../source/004-assignments/server/assignmentList.js) | `listCourseAssignments()` | 按师生权限读取课程作业列表，附教师卡片统计，或学生卡片状态、有效截止及服务端时间。 |
| 004 独有 | [assignmentWrites.js](../../source/004-assignments/server/assignmentWrites.js) | `createAssignment()`、`updateAssignment()` | 校验作业设置、摘要和正文，写入 `counts_toward_grade`。重新开启评分时，已阅但无分数的提交回到待批改。 |
| 004 独有 | | `publishAssignment()`、`closeAssignment()` | 切换发布或关闭状态。首次发布分组作业前核验名单，通过后锁定作业名单。 |
| 004 独有 | | `moveAssignment()`、`removeAssignment()` | 调用排序或删除工具调整作业顺序、删除作业。 |
| 004 独有 | [groupSnapshots.js](../../source/004-assignments/server/groupSnapshots.js) | `listGroupSnapshots()`、`saveGroupSnapshot()` | 读取已保存的名单，或把锁定的课程分组整份保存为作业草稿快照。 |
| 004 独有 | | `validatePublishSnapshot()` | 首次发布时核对全班人员覆盖、组长和提交人。独立调整的小组不要求与课程分组逐组一致。 |
| 004 独有 | | `setGroupSubmitter()` | 校验所选学生仍为本组有效在课成员，更新当前指定提交人。 |
| `_shared` | [assignmentDetail.js](../../source/_shared/server/shared/business/assignmentDetail.js) | `getAssignmentDetail()` | 授权读取单项作业详情，附课程状态和服务端时间。 |
| `_shared` | [assignmentDeadlines.js](../../source/_shared/server/shared/business/assignmentDeadlines.js) | `getEffectiveDeadline()` | 根据作业原截止和适用于当前个人或小组的获准延期，计算有效截止。 |
| `_shared` | | `listExtensions()`、`requestExtension()`、`withdrawExtension()`、`reviewExtension()` | 读取延期记录、申请、撤回或审批，校验权限、时间和状态。 |
| `_shared` | [groupMembers.js](../../source/_shared/server/shared/business/groupMembers.js) | `lockedCourseGroups()`、`assignmentGroupMembersForAssignments()` | 查看快照生成和发布校验如何读取锁定的课程名单及已保存的快照成员。 |
| `_shared` | [contentOrder.js](../../source/_shared/server/shared/business/contentOrder.js) | `nextOrder()`、`moveContent()` | 修改新作业的初始顺序，或排查同一课程内的相邻移动和边界。 |
| `_shared` | [assignmentDeletion.js](../../source/_shared/server/shared/business/assignmentDeletion.js) | `assignmentFileUrls()`、`deleteAssignment()` | 排查删除作业时如何收集个人和小组的当前及历史文件、预览图，并在事务中登记清理。 |
| `_app` | [server.js](../../source/_app/server/src/server.js) | `assignmentApi`、`extensionApi` | 在 `/api` 下注册作业路由和延期路由。 |
| `_app` | [migrations.js](../../source/_app/server/src/database/migrations.js) | `migrate()` | 为作业表增加 `counts_toward_grade`，已有作业默认参与评分。 |

### 共用支持

| 归属 | 文件 | 方法或入口 | 作用 | 相关调用方 |
| --- | --- | --- | --- | --- |
| `_shared` | [requiredAnswers.js](../../source/_shared/server/shared/business/submissions/requiredAnswers.js) | `questionDefinitionError()`、`serializeRequiredQuestions()` | 校验并保存教师设置的必答题定义。 | `server.js`、`assignmentApi.js`、`assignmentWrites.js` |
| `_shared` | [access.js](../../source/_shared/server/shared/business/access.js) | `courseAccess()`、`assignmentAccess()`、`subjectFor()` | 排查课程或作业读写权限，或确认提交主体是个人还是快照小组。 | `assignmentApi.js`、`assignmentList.js`、`assignmentDetail.js`、`assignmentWrites.js`、`groupSnapshots.js`、`assignmentDeadlines.js`、`groupMembers.js`、`contentOrder.js`、`assignmentDeletion.js` |
| `_app` | [db.js](../../source/_app/server/src/database/db.js) | `db` | 查看数据库查询、写入和事务。 | `assignmentList.js`、`assignmentWrites.js`、`groupSnapshots.js`、`assignmentDeadlines.js`、`groupMembers.js`、`contentOrder.js`、`assignmentDeletion.js`、`access.js` |

---


## 5. 操作指南

### 教师模块

#### 1. 创建和编辑作业

> **实现原理**
>
> 作业摘要供师生在作业卡片中查看，正文说明完整任务。必答题可在填写时预校验，保存整份作业时由服务端统一校验。

**实现方法**

1. 点击「新建作业」或「发布新作业」，也可展开已有作业并点击「编辑」。教师课程页调用 `CourseAssignmentForm.vue` 的 `openForm(assignment)`。新建时用 `createAssignmentForm()` 初始化，编辑时载入已有设置。摘要必填，最多 160 字。
2. 用富文本编辑器填写正文。添加必答题时填写题目和答题规范，点击「确定」。`confirmRequiredQuestion()` 调用 `POST /api/courses/:id/required-questions/validate` 预校验题目。
3. 选择个人或分组提交，指定组员或允许任一组员代表全组。截止时间按北京时间填写，取消「不设截止时间」后选择日期，默认时刻为 23:59。自行重交默认 1 次，下拉选项包括不允许重交、1 至 10 次和不限，分别存储为 0、正整数和 -1。旧作业超过 10 次的设置可保留。禁止自行重交时隐藏方式，教师退回后的补交仍按已有方式处理。
4. 选择源文件大小上限和格式，设置是否需要预览图。在「提交规则」的截止时间旁决定是否参与评分，开启后满分须为正数。个人或小组有分数（含零分）、或存在未交记零记录时，教师列表返回 `score_locked=1`，表单锁定满分，服务端在写入事务中再次核对，拒绝变更满分并返回 409。
5. 点击「保存」，`saveAssignment()` 通过 `POST /api/courses/:id/assignments` 新建草稿，或通过 `PUT /api/assignments/:id` 更新作业。服务端校验权限、摘要、正文、题目和作业设置。已发布、已锁定或已有个人提交时，服务端会拦截个人与小组模式的切换。保存成功后刷新列表。编辑时清空截止会取消待审批延期。

#### 2. 本次作业分组名单

1. `GET /api/courses/:id/assignment-roster` 返回已锁定的课程分组和版本。重新打开草稿时优先使用上次保存的作业名单。
2. `roster_version` 用于核对课程分组是否改变。编辑草稿时另传 `draft_group_ids`。草稿名单每次保存时整份替换，原分组 ID 随之失效。同一草稿在另一窗口保存后，旧窗口再保存、发布或改回个人作业会收到 409。旧客户端没有传入这些 ID 时无法执行这一项检查。
3. `writeRoster()` 按课程名单核对组名、成员、组长与提交人。每位有效学生必须且只能出现一次。姓名与学号取自数据库。
4. 首次发布后，教师可通过 `PUT /api/assignment-groups/:id/submitter` 更换提交人。新提交人须为本组仍在课的有效成员。旧接口 `POST /api/assignments/:id/groups/snapshot` 仅用于兼容旧客户端，当前页面不需要手动生成名单。

#### 3. 发布和关闭作业

> **实现原理**
>
> 已发布的作业按提交权限开放。关闭作业会停止提交，学生仍可查看作业和已有结果。重新发布可恢复提交入口。

**实现方法**

1. 新建时直接发布使用 POST /api/courses/:id/assignments，携带 status=published。已有草稿通过 PUT /api/assignments/:id 携带 publish=true。教师点击分组草稿卡片的「发布」时也会打开名单确认。
2. 作业、名单和首次发布状态在同一事务中写入。课程已解锁、名单版本变化、成员重复或遗漏、提交人不在组内等情况均拒绝写入。关闭后重新发布沿用固定名单。
3. 点击「关闭」调用 `POST /api/assignments/:id/close`，然后刷新卡片状态和统计。草稿须先发布才能关闭。关闭时保留待审批延期。
4. 点击已关闭作业的「重新发布」，再次调用发布接口。小组作业沿用首次发布时锁定的名单。

#### 4. 延期规则

作业的原截止与获准延期共同决定有效截止。教师延期审批见 [006 教师批改](006-grading.md#审批作业延期)，学生申请和撤回见 [005 学生提交](005-submissions.md#申请和撤回延期)。

#### 5. 排序和删除作业

> **实现原理**
>
> 作业排序在本课程内交换相邻项。删除作业时，服务端删除关联提交记录，并同时登记文件清理任务。

**实现方法**

1. 在作业卡片点击「上移」或「下移」。`moveAssignment()` 调用 `POST /api/assignments/:id/move`，传入移动方向。到达列表首尾时，相应方向无法继续移动。
2. 展开作业卡片，点击「删除」并确认。前端调用 `DELETE /api/assignments/:id`，服务端的 `removeAssignment()` 负责校验权限并发起删除。
3. `assignmentDeletion.js` 收集个人和小组的当前及历史源文件、预览图和缩略图。在同一事务中登记清理任务和删除作业记录，之后由存储维护服务检查文件引用并清理。
4. 操作成功后刷新列表。课程归档、权限不足或操作失败时，页面显示原因。

### 学生模块

#### 1. 查看作业和截止提示

从「我的课程」进入「作业」栏目，查看已发布或关闭的作业。展开卡片查看摘要和要求。列表按个人或小组获准的延期显示有效截止，由学生课程页根据服务器时间计算课程页的截止提示。

点击「查看详情并提交」进入 [005 学生提交](005-submissions.md)。

## 6. 测试

| 层级 | 测试文件 | 测试内容 |
| --- | --- | --- |
| Web | [web-assignment-form.test.js](../../source/004-assignments/test/web-assignment-form.test.js) | 新建时传递后缀设置、重开表单清空、保存防重、必答题编辑和编号。 |
| Web | [web-assignment-panel.test.js](../../source/004-assignments/test/web-assignment-panel.test.js) | 教师卡片待批改份数、学生卡片摘要与有效截止、提交入口传递的作业 ID。 |
| Web | [web-assignment-deadline.test.js](../../source/004-assignments/test/web-assignment-deadline.test.js) | 倒计时、截止秒边界、有效截止、待交筛选与高亮规则。 |
| Web | [web-file-extensions.test.js](../../source/004-assignments/test/web-file-extensions.test.js) | 允许后缀的去重、数量限制和非法配置。 |
| Server | [server-file-size.test.js](../../source/004-assignments/test/server-file-size.test.js) | 文件大小上限的七档配置、默认值和非法设置。 |
| Server | [server-required-questions.test.js](../../source/004-assignments/test/server-required-questions.test.js) | 必答题字数设置的范围和默认值。 |
| Server | [server-assignment-writes.test.js](../../source/004-assignments/test/server-assignment-writes.test.js) | 草稿、发布、关闭与重新发布在学生列表中的状态，个人与小组模式限制，清空截止与延期取消的事务回滚。 |
| Server | [server-assignment-snapshots.test.js](../../source/004-assignments/test/server-assignment-snapshots.test.js) | 草稿多窗口冲突、独立调组、校验失败回滚和发布锁定。 |
| Server | [server-assignment-extensions.test.js](../../source/004-assignments/test/server-assignment-extensions.test.js) | 申请、撤回和审批的权限及截止条件，关闭作业后的审批限制。 |

在 `source/` 下运行 `node --test "004-assignments/test/*.test.js"`。

跨模块测试继续覆盖[课程分组与首次发布](../../source/_shared/test/server-fixed-groups-require-exact-sizes-first-publication-requires.test.js)、[作业草稿与课程分组刷新](../../source/_shared/test/web-group-draft-refreshes-on-return.test.js)和[课程、作业、提交与批改的完整流程](../../source/_shared/test/server-complete-workflow-course-assignment-submit-grade-privacy.test.js)。

[必答题答案的解析、兼容和长度校验](../../source/_shared/test/server-required-answers.test.js)由共享测试覆盖。

跨模块用例另覆盖[排序同步到学生作业列表](../../source/_shared/test/server-teacher-ordering-reaches-students-assignment-cards-expose.test.js)、[删除作业后清理关联提交与回执](../../source/_shared/test/server-teacher-material-retries-preserve-one-row-replacement-counts.test.js)和[恢复参与评分后回到待批改](../../source/_shared/test/server-complete-workflow-course-assignment-submit-grade-privacy.test.js)。
