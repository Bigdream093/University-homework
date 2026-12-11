# 004 · 作业管理

## 作业发布

教师先填写作业摘要，设置作业要求和截止时间，再发布给学生。小组作业发布前须从已锁定的课程分组生成全班成员快照，首次发布后以该快照确定本次作业的分组。学生从课程作业面板查看作业和有效截止。获准的延期会更新有效截止，关闭作业后仍可在课程列表查看，重新发布可恢复提交入口。

## 1. 模块功能

### 教师模块

1. **创建和编辑作业**　填写作业摘要，设置文件或在线作业、题目、分组方式、截止与重交规则，并决定是否参与评分。
2. **生成和维护作业成员快照**　以已锁定的课程分组生成全班快照，按作业提交策略维护指定提交人。
3. **发布和关闭作业**　发布草稿、关闭提交入口，或重新发布已关闭的作业。
4. **批准和拒绝延期**　处理待审批申请，批准后更新有效截止，拒绝时填写说明。
5. **排序和删除作业**　调整课程中的作业顺序，或删除作业及关联提交和文件。

### 学生模块

1. **查看作业和截止提示**　在课程作业面板查看已发布或关闭的作业、作业要求与有效截止。

## 2. 界面设计

发布、保存和编辑中的选中项使用靛蓝。临近截止显示琥珀色提醒，已超期和删除使用红色提示。

### 页面状态与显示规则

在教师和学生的作业面板中，先按作业发布状态确认卡片是否显示、教师能执行哪些动作，再按作业方式和延期状态解释卡片细节与有效截止。

| 作业状态 | 教师卡片和编辑入口 | 学生卡片和提交入口 |
| --- | --- | --- |
| 草稿 | 显示「草稿」，可编辑、发布或删除。分组作业可先生成或更新成员快照 | 学生列表不显示 |
| 已发布 | 显示「已发布」，可查看提交或关闭。小组作业首次发布后固定成员名单 | 可查看要求与有效截止，可进入作业提交页 |
| 已关闭 | 显示「已关闭」，可查看提交或重新发布 | 可查看作业与提交状态 |

教师在进行中课程可操作上述状态按钮。课程归档时，作业状态仍可见，卡片修改、发布、关闭和排序入口不可操作。个人作业的未交统计按人显示，小组作业按组显示，且卡片增加「成员快照」入口。名单固定后，指定提交人仍可按规则更换。

### 教师模块

#### 教师作业页全览

[![教师课程作业页全览](../assets/screenshots/004-teacher-overview.png)](../assets/screenshots/004-teacher-overview.png)

图为日常教学课程的「作业管理」。页头显示课程学生、未交和未批改统计，下方卡片显示作业类型、发布状态、截止时间和提交统计。小组作业卡片右侧有「成员快照」，可查看本次作业分组。卡片上也可调整顺序或点击「查看提交」。展开卡片后可查看作业摘要和完整要求，并按当前状态进行编辑、发布、关闭、重新发布或删除。点击「查看提交」进入教师提交管理页，提交明细和批改界面见 [006 教师批改](006-grading.md)。

#### 1. 创建和编辑作业

![作业编辑表单](../assets/screenshots/004-assignment-form.png)

作业发布课程点击「新建作业」，日常教学课程点击「发布新作业」。已有作业可在展开的卡片中点击「编辑」。「作业标题」下方是必填的「作业摘要」，最多 160 字，供师生在作业卡片中查看。「作业要求」用于填写完整正文。表单还包括必答题、作业类型、分组策略、截止和文件要求。「参与评分」默认开启。关闭时隐藏满分输入框。该作业从 [007 成绩汇总](007-summary.md) 排除。单道题目点击「确定」后进入已确认列表，最终随作业一起保存。

#### 2. 生成和维护作业成员快照

![作业尚未发布时，成员快照弹窗显示「草稿快照」](../assets/screenshots/003-teacher-snapshot.png)

点击教师端小组作业卡片上的「成员快照」，会打开上图的「本次作业固定分组」弹窗。进入弹窗后，点击「生成全班快照」，才会把当前已锁定的课程分组复制到这项作业。

**图中为什么显示「草稿快照」？** 教师已经为这项作业保存了 2 组、5 人的名单，但作业还没发布。课程分组的「已锁定」表示课程名单已确认，作业快照的「草稿」表示这份复制过来的名单仍可在发布前整份替换。

| 作业阶段 | 弹窗中能做什么 |
| --- | --- |
| 发布前 | 可查看草稿快照。组名和组员在弹窗里只读。要调整名单，先到[课程分组](003-Groups.md)修改并重新锁定，再回到弹窗点击「重新生成全班快照」。 |
| 首次发布 | 系统核对草稿快照与当前已锁定的课程分组。名单一致才可发布，发布成功后标记变为「名单已锁定」。 |
| 发布后 | 可查看固定名单。后续课程调组只影响以后生成的快照，这项作业仍使用发布时保存的分组。 |

采用「指定成员提交」时，教师可在弹窗点「更换」，从本组仍有效在课的快照成员中选择提交人。选择后点击「保存」即可。系统记录操作人、时间和前后人选，组别和组员名单保持原样。

![更换指定提交人的作业成员快照](../assets/screenshots/004-snapshot-submitter.png)

点击「更换」后，在本组有效成员中选择新的指定提交人。

#### 3. 发布和关闭作业

![首次发布小组作业的确认弹窗](../assets/screenshots/004-assignment-publish.png)

![已关闭作业的重新发布入口](../assets/screenshots/004-assignment-closed.png)

首次发布小组作业时，弹窗提示将固定全班名单。发布后，可在作业卡片中点「关闭」。已关闭的作业卡片显示「重新发布」。

#### 4. 延期入口

作业的原截止与获准延期共同决定有效截止。教师延期审批见 [006 教师批改](006-grading.md#审批作业延期)，学生申请和撤回见 [005 学生提交](005-submissions.md#申请和撤回延期)。

#### 5. 排序和删除作业

![删除作业的确认弹窗](../assets/screenshots/004-assignment-delete.png)

作业卡片右上方的「上移」「下移」用于调整显示顺序。展开后点击「删除」会显示确认弹窗。

当前期末作业如需删除或取消「参与评分」，须先在成绩汇总中指定另一项作业为期末。

### 学生模块

#### 1. 查看作业和截止提示

[![学生课程作业页全览](../assets/screenshots/004-student-overview.png)](../assets/screenshots/004-student-overview.png)

图为同一课程的学生视角。从「我的课程」进入课程后选择「作业」。页头显示最近作业及其截止提醒，下方列表显示已发布或已关闭的作业及各项提交状态。展开卡片可查看教师填写的作业摘要和截止提示，参与评分的作业还会显示满分。没有填写摘要的旧作业继续显示在列表中，展开时省略摘要区。点击「查看详情并提交」进入 [005 学生提交](005-submissions.md)。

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
  T -->|作业发布课程的小组草稿| G["GroupSnapshot.vue"]
  P -->|其他小组作业| G
  P -->|查看提交| V["教师提交管理入口"]
  S -->|查看详情并提交| U["学生提交入口"]
  S --> H["useServerClock.js / deadline.js"]
  H --> B["parseChinaTime.js"]
```

作业面板发出 `edit`、`configure-groups` 和 `open-assignment` 事件，由对应课程页处理。作业发布课程的小组草稿可从快照弹窗进入 [003 课程分组](003-Groups.md)。其余小组作业由卡片直接加载快照。

学生课程页根据 `server_now` 校时并计算卡片截止提示。独立页面见 [005 学生提交](005-submissions.md) 和 [006 教师批改](006-grading.md)。

### 常见文件和功能

#### 页面与业务组件

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 004 独有 | [CourseAssignmentsPanel.vue](../../source/004-assignments/web/CourseAssignmentsPanel.vue) | `mode`、`assignmentAction()`、`moveAssignment()` | 师生共用的作业列表。教师可查看统计并管理作业。卡片按参与评分设置显示满分，学生还可查看摘要、截止和提交状态。 |
| 004 独有 | [CourseAssignmentForm.vue](../../source/004-assignments/web/CourseAssignmentForm.vue) | 对外入口 `openForm(assignment)` | 教师课程页通过该入口打开表单。编辑时回填已有设置，新建时初始化表单。按「参与评分」开关显示满分输入框。 |
| 004 独有 | | `confirmRequiredQuestion()`、`saveAssignment()` | 确认单道必答题时预校验题目。点击主表单的「保存」时提交摘要、正文、`counts_toward_grade` 和其他作业设置。 |
| `_shared` | [TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue) | `openAssignmentForm(assignment)`、`openAssignmentSnapshot(assignment)` | 加载教师作业面板，打开新建或编辑表单，或打开作业发布课程的小组草稿快照。 |
| `_shared` | [StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue) | `openSubmissionPage(assignmentId)` | 加载学生作业面板和截止提醒，响应 `open-assignment`，打开 005 的独立提交页。 |
| `_shared` | [GroupSnapshot.vue](../../source/_shared/web/shared/business/groups/GroupSnapshot.vue) | 对外入口 `openSnapshot()`，内部 `loadSnapshotData()` | 打开弹窗，读取本次作业名单。小组草稿还会读取当前课程分组和锁定状态。 |
| `_shared` | | `generateSnapshot()` | 将已锁定的课程分组保存为本次作业的全班快照。重新生成时整份替换草稿快照。 |
| `_shared` | | `startSubmitterEdit(group)`、`updateSubmitter(group)` | 前者打开指定提交人的选择区，后者保存当前选定的人选。 |
| `_app` | [page-routes.js](../../source/_app/web/src/page-routes.js) | `/student/assignments/:id`、`/teacher/assignments/:id` | 注册学生提交和教师提交管理入口，并校验角色。 |

#### 表单与基础工具

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 004 独有 | [assignmentForm.js](../../source/004-assignments/web/assignmentForm.js) | `createAssignmentForm()` | 生成空作业表单，默认开启参与评分，并从 `clientPolicy` 读取默认文件大小。 |
| 004 独有 | [requiredQuestionId.js](../../source/004-assignments/web/requiredQuestionId.js) | `createRequiredQuestionId()` | 为新增必答题生成标识。 |
| `_shared` | [RichTextEditor.vue](../../source/_shared/web/shared/ui/content/RichTextEditor.vue) | `v-model`、`uploadFiles()` | 编辑作业正文并插入图片。 |
| `_shared` | [useServerClock.js](../../source/_shared/web/shared/base/time/useServerClock.js) | `useServerClock()` 返回 `syncServerTime(serverTime)`、`currentTime` | 根据服务端时间校时，每分钟更新当前时间，组件卸载时清理定时器。 |
| `_shared` | [deadline.js](../../source/_shared/web/shared/base/time/deadline.js) | `pickReminderAssignment()` | 为课程页优先选即将截止的作业，可提醒的作业都已过期时，选择最近过期的一项。 |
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
| 004 独有 | | `publishAssignment()`、`closeAssignment()` | 切换发布或关闭状态。首次发布小组作业前核验草稿快照，通过后锁定作业名单。 |
| 004 独有 | | `moveAssignment()`、`removeAssignment()` | 调用排序或删除工具调整作业顺序、删除作业。 |
| 004 独有 | [groupSnapshots.js](../../source/004-assignments/server/groupSnapshots.js) | `listGroupSnapshots()`、`saveGroupSnapshot()` | 读取已保存的名单，或把锁定的课程分组整份保存为作业草稿快照。 |
| 004 独有 | | `validatePublishSnapshot()` | 首次发布前比对草稿快照和当前锁定的课程名单。 |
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
3. 设置文件或在线作业，以及个人或小组提交。小组可由指定成员或任一成员提交。开启「参与评分」时，满分须为正数。关闭「参与评分」时隐藏满分输入。主动重交次数填 `-1` 表示不限，填 `0` 表示禁止主动重交。重交历史可选覆盖或保留版本。
4. 截止时间按北京时间填写。文件作业可限制后缀和文件大小。若要求预览图，至少提交 1 张，上限可设为 1–10 张。文件大小默认值取自服务端策略，可选 10、20、50、100、200、500 或 1024 MiB。在线作答不启用后缀和预览图要求。
5. 点击「保存」，`saveAssignment()` 通过 `POST /api/courses/:id/assignments` 新建草稿，或通过 `PUT /api/assignments/:id` 更新作业。服务端校验权限、摘要、正文、题目和作业设置。已发布、已锁定或已有个人提交时，服务端会拦截个人与小组模式的切换。保存成功后刷新列表。编辑时清空截止会取消待审批延期。

#### 2. 生成和维护作业成员快照

> **实现原理**
>
> 小组作业从已锁定的课程分组复制全班名单。首次发布前可整份替换草稿快照，首次发布后固定本项作业的成员名单。

**实现方法**

1. 在小组作业卡片上点击「成员快照」。课程分组已锁定时，点击「生成全班快照」或「重新生成全班快照」。需要调整组员时，先修改并重新锁定 [课程分组](003-Groups.md)，再回到草稿作业生成快照。
2. `GroupSnapshot.vue` 的 `generateSnapshot()` 调用 `POST /api/assignments/:id/groups/snapshot`。`saveGroupSnapshot()` 在事务内保存全班小组及成员，重新生成时整份替换草稿快照。
3. 生成时默认将组长设为指定提交人。采用指定成员提交时，点击「更换」，选中本组仍有效在课的成员并保存。`updateSubmitter(group)` 调用 `PUT /api/assignment-groups/:id/submitter`，由 `setGroupSubmitter()` 校验资格并更新当前人选。

#### 3. 发布和关闭作业

> **实现原理**
>
> 已发布的作业按提交权限开放。关闭作业会停止提交，学生仍可查看作业和已有结果。重新发布可恢复提交入口。

**实现方法**

1. 在卡片上点击「发布」。`assignmentAction()` 调用 `POST /api/assignments/:id/publish`。首次发布小组作业时，服务端核对草稿快照与当前锁定的课程分组，并检查指定提交人是否符合要求。校验通过后锁定本项作业的名单。
2. 如果提示缺少快照，先生成全班快照。如果课程分组尚未锁定，或与草稿快照不一致，完成课程分组并重新生成快照后再发布。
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
| Web | [web-assignment-deadline.test.js](../../source/004-assignments/test/web-assignment-deadline.test.js) | 倒计时、截止秒边界、有效截止、过滤和回退规则。 |
| Web | [web-file-extensions.test.js](../../source/004-assignments/test/web-file-extensions.test.js) | 允许后缀的去重、数量限制和非法配置。 |
| Server | [server-file-size.test.js](../../source/004-assignments/test/server-file-size.test.js) | 文件大小上限的七档配置、默认值和非法设置。 |
| Server | [server-required-questions.test.js](../../source/004-assignments/test/server-required-questions.test.js) | 必答题字数设置的范围和默认值。 |
| Server | [server-assignment-writes.test.js](../../source/004-assignments/test/server-assignment-writes.test.js) | 草稿、发布、关闭与重新发布在学生列表中的状态，个人与小组模式限制，清空截止与延期取消的事务回滚。 |
| Server | [server-assignment-snapshots.test.js](../../source/004-assignments/test/server-assignment-snapshots.test.js) | 无效快照阻止发布、快照替换回滚、提交人校验和已发布名单冻结。 |
| Server | [server-assignment-extensions.test.js](../../source/004-assignments/test/server-assignment-extensions.test.js) | 申请、撤回和审批的权限及截止条件，关闭作业后的审批限制。 |

在 `source/` 下运行 `node --test "004-assignments/test/*.test.js"`。

跨模块测试继续覆盖[课程分组与首次发布](../../source/_shared/test/server-fixed-groups-require-exact-sizes-first-publication-requires.test.js)、[作业草稿与课程分组刷新](../../source/_shared/test/web-group-draft-refreshes-on-return.test.js)和[课程、作业、提交与批改的完整流程](../../source/_shared/test/server-complete-workflow-course-assignment-submit-grade-privacy.test.js)。

[必答题答案的解析、兼容和长度校验](../../source/_shared/test/server-required-answers.test.js)由共享测试覆盖。

跨模块用例另覆盖[排序同步到学生作业列表](../../source/_shared/test/server-teacher-ordering-reaches-students-assignment-cards-expose.test.js)、[删除作业后清理关联提交与回执](../../source/_shared/test/server-teacher-material-retries-preserve-one-row-replacement-counts.test.js)和[恢复参与评分后回到待批改](../../source/_shared/test/server-complete-workflow-course-assignment-submit-grade-privacy.test.js)。
