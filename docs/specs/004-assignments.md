# 004 · 作业管理

## 作业发布

教师先填写作业摘要，设置作业要求和截止时间，再发布给学生。小组作业发布前须从已锁定的课程分组生成全班成员快照，首次发布后以该快照确定本次作业的分组。学生从课程作业面板进入独立提交页，按个人或小组的有效截止提交。获准的延期会更新有效截止，关闭作业后仍可查看作业及已有记录，重新发布可恢复提交入口。

## 1. 模块功能

### 教师模块

1. **创建和编辑作业**　填写作业摘要，设置文件或在线作业、题目、分组方式、截止与重交规则，并决定是否参与评分。
2. **生成和维护作业成员快照**　以已锁定的课程分组生成全班快照，按作业提交策略维护指定提交人。
3. **发布和关闭作业**　发布草稿、关闭提交入口，或重新发布已关闭的作业。
4. **批准和拒绝延期**　处理待审批申请，批准后更新有效截止，拒绝时填写说明。
5. **排序和删除作业**　调整课程中的作业顺序，或删除作业及关联提交和文件。

### 学生模块

1. **查看作业和截止提示**　在课程作业面板查看已发布或关闭的作业及其有效截止，在详情页查看倒计时和迟交提示。
2. **申请和撤回延期**　有提交权限的学生可申请延后有效截止，或撤回自己的待审批申请。

## 2. 界面设计

### 页面状态与显示规则

在教师和学生的作业面板中，先按作业发布状态确认卡片是否显示、教师能执行哪些动作，再按作业方式和延期状态解释卡片细节与有效截止。

| 作业状态 | 教师卡片和编辑入口 | 学生卡片和提交入口 |
| --- | --- | --- |
| 草稿 | 显示「草稿」，可编辑、发布或删除。分组作业可先生成或更新成员快照 | 学生列表不显示 |
| 已发布 | 显示「已发布」，可查看提交或关闭。小组作业首次发布后固定成员名单 | 可查看要求与有效截止，提交资格由 005 判断 |
| 已关闭 | 显示「已关闭」，可查看已有提交或重新发布。延期审批面板只读 | 可查看作业和已有记录，提交入口停止写入 |

教师在进行中课程可操作上述状态按钮。课程归档时，作业状态仍可见，卡片修改、发布、关闭和排序入口不可操作。个人作业的未交统计按人显示，小组作业按组显示，且卡片增加「成员快照」入口。名单固定后，指定提交人仍可按规则更换。

| 延期状态 | 教师「延期申请」区域 | 学生看到的有效截止与操作 |
| --- | --- | --- |
| 无申请 | 无待审批记录 | 有原截止且具备提交资格时可申请 |
| 待审批 | 作业已发布且课程进行中时可点「审批」 | 继续显示当前有效截止。申请人可撤回自己的待审批申请 |
| 已批准 | 显示批准时间 | 使用原截止与适用的最晚批准时间中较晚的一项 |
| 已拒绝、已撤回或已取消 | 显示处理结果，拒绝时显示审批说明 | 本条申请不改变有效截止 |

本节解释作业面板、成员快照与延期记录。进入独立提交页后，截止提醒、权限提示和提交按钮怎么组合，见 [005 学生作业提交](005-submissions.md#页面状态与显示规则)。

### 教师模块

#### 教师作业页全览

[![教师课程作业页全览](../assets/screenshots/004-teacher-overview.png)](../assets/screenshots/004-teacher-overview.png)

图为日常教学课程的「作业管理」。页头显示课程学生、未交和未批改统计，下方卡片显示作业类型、发布状态、截止时间和提交统计。小组作业卡片右侧有「成员快照」，可查看本次作业分组。卡片上也可调整顺序或点击「查看提交」。展开卡片后可查看作业摘要和完整要求，并按当前状态进行编辑、发布、关闭、重新发布或删除。点击「查看提交」进入教师提交管理页，提交明细和批改界面见 [006 教师批改](006-grading.md)。

#### 1. 创建和编辑作业

![作业编辑表单](../assets/screenshots/004-assignment-form.png)

作业发布课程点击「新建作业」，日常教学课程点击「发布新作业」。已有作业可在展开的卡片中点击「编辑」。「作业标题」下方是必填的「作业摘要」，最多 160 字，供师生在作业卡片中查看。「作业要求」用于填写完整正文。表单还包括必答题、作业类型、分组策略、截止和文件要求。「参与评分」默认开启。关闭时隐藏满分输入框。提交仍进入 [006 待批改](006-grading.md)，教师可确认已阅、填写评语或退回，作业从 [007 成绩汇总](007-summary.md) 排除。单道题目点击「确定」后进入已确认列表，最终随作业一起保存。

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

#### 4. 批准和拒绝延期

![教师延期审批面板](../assets/screenshots/004-teacher-extension.png)

教师从作业卡片点击「查看提交」，在页面下方的「延期申请」面板查看申请时间与理由。点击待审批记录上的「审批」，选择批准或拒绝。

![教师选择拒绝并填写审批说明](../assets/screenshots/004-extension-reject.png)

选择「批准」时可核对或调整批准时间。选择「拒绝」时需要填写审批说明。

#### 5. 排序和删除作业

![删除作业的确认弹窗](../assets/screenshots/004-assignment-delete.png)

作业卡片右上方的「上移」「下移」用于调整显示顺序。展开后点击「删除」会显示确认弹窗。

### 学生模块

#### 1. 查看作业和截止提示

[![学生课程作业页全览](../assets/screenshots/004-student-overview.png)](../assets/screenshots/004-student-overview.png)

图为同一课程的学生视角。从「我的课程」进入课程后选择「作业」。页头显示最近作业及其截止提醒，下方列表显示已发布或已关闭的作业及各项提交状态。展开卡片可查看教师填写的作业摘要和截止提示，参与评分的作业还会显示满分。没有填写摘要的旧作业继续显示在列表中，展开时省略摘要区。点击「查看详情并提交」进入 [005 学生提交](005-submissions.md)，作答、选文件和查看回执均在该独立页面进行。

进入单项作业后的有效截止与超时提醒，见 [005 的页面状态图](005-submissions.md#页面状态与显示规则)。

#### 2. 申请和撤回延期

![在提交页填写延期申请](../assets/screenshots/004-student-extension-apply.png)

![待审批记录的撤回申请按钮](../assets/screenshots/004-student-extension-pending.png)

申请时填写希望延至的时间和理由。提交后可在待审批记录上点击「撤回申请」。撤回成功后，该记录显示「已撤回」。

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
  P -->|查看提交| V["AssignmentSubmissions.vue"]
  S -->|查看详情并提交| U["StudentSubmit.vue"]
  S --> H["useServerClock.js / deadline.js"]
  U --> H
  H --> B["parseChinaTime.js"]
```

箭头表示加载组件、打开页面或使用工具。学生点击「查看详情并提交」后，作业面板发出 `open-assignment` 事件并传出作业编号，由学生课程页的 `openSubmissionPage()` 跳转到提交页。教师端作业面板发出的 `edit` 和 `configure-groups` 事件也由教师课程页处理。 活动的作业发布课程中，小组草稿由教师课程页打开快照，可在弹窗内进入 003 的课程分组。其余小组作业由卡片直接加载快照。006 教师提交管理页也复用快照和延期面板，005 学生提交页复用延期面板和截止时间卡片。

两个学生页面收到 `server_now` 后调用 `syncServerTime()`，再用校准后的 `currentTime` 计算截止状态。课程页把提示传给作业面板，提交页用截止卡片显示有效截止时间，并在提交区域处理迟交提示。正式提交时由服务端判定是否迟交。

### 常见文件和功能

#### 页面与业务组件

| 文件 | 方法或入口 | 作用 |
| --- | --- | --- |
| [TchCourseview.vue](../../source/web/src/pages/TchCourseview.vue) | `openAssignmentForm(assignment)`、`openAssignmentSnapshot(assignment)` | 加载教师作业面板，打开新建或编辑表单，或打开作业发布课程的小组草稿快照。 |
| [StuCourseview.vue](../../source/web/src/pages/StuCourseview.vue) | `openSubmissionPage(assignmentId)` | 加载学生作业面板和截止提醒，响应 `open-assignment`，打开 005 的独立提交页。 |
| [CourseAssignmentsPanel.vue](../../source/web/src/modules/assignment/CourseAssignmentsPanel.vue) | `mode`、`assignmentAction()`、`moveAssignment()` | 师生共用的作业列表。教师可查看统计并管理作业。卡片按参与评分设置显示满分，学生还可查看摘要、截止和提交状态。 |
| [CourseAssignmentForm.vue](../../source/web/src/modules/assignment/CourseAssignmentForm.vue) | 对外入口 `openForm(assignment)` | 教师课程页通过该入口打开表单。编辑时回填已有设置，新建时初始化表单。按「参与评分」开关显示满分输入框。 |
| | `confirmRequiredQuestion()`、`saveAssignment()` | 确认单道必答题时预校验题目。点击主表单的「保存」时提交摘要、正文、`counts_toward_grade` 和其他作业设置。 |
| [GroupSnapshot.vue](../../source/web/src/shared/business/groups/GroupSnapshot.vue) | 对外入口 `openSnapshot()`，内部 `loadSnapshotData()` | 打开弹窗，读取本次作业名单。小组草稿还会读取当前课程分组和锁定状态。 |
| | `generateSnapshot()` | 将已锁定的课程分组保存为本次作业的全班快照。重新生成时整份替换草稿快照。 |
| | `startSubmitterEdit(group)`、`updateSubmitter(group)` | 前者打开指定提交人的选择区，后者保存当前选定的人选。 |
| [StudentSubmit.vue](../../source/web/src/modules/submission/StudentSubmit.vue) | `/student/assignments/:id` | 005 的学生提交页，处理作答和提交，复用截止时间卡片与延期面板。 |
| [AssignmentSubmissions.vue](../../source/web/src/modules/grading/AssignmentSubmissions.vue) | 教师卡片「查看提交」 | 006 的教师提交管理页，处理提交明细和批改，复用延期面板及小组作业的成员快照。 |
| [ExtensionsPanel.vue](../../source/web/src/shared/business/deadline/ExtensionsPanel.vue) | `load()`、`save()`、`withdraw()` | 读取延期记录，提交申请或审批结果，撤回待审批申请。 |
| [StudentDeadlineCard.vue](../../source/web/src/shared/business/deadline/StudentDeadlineCard.vue) | `deadline` 属性 | 展示学生提交页的有效截止时间。无截止时显示「暂无截止时间」。 |

#### 表单与基础工具

| 文件 | 方法或入口 | 作用 |
| --- | --- | --- |
| [assignmentForm.js](../../source/web/src/modules/assignment/assignmentForm.js) | `createAssignmentForm()` | 生成空作业表单，默认开启参与评分，并从 `clientPolicy` 读取默认文件大小。 |
| [requiredQuestionId.js](../../source/web/src/modules/assignment/requiredQuestionId.js) | `createRequiredQuestionId()` | 为新增必答题生成标识。 |
| [RichTextEditor.vue](../../source/web/src/shared/ui/content/RichTextEditor.vue) | `v-model`、`uploadFiles()` | 编辑作业正文并插入图片。 |
| [useServerClock.js](../../source/web/src/shared/base/time/useServerClock.js) | `useServerClock()` 返回 `syncServerTime(serverTime)`、`currentTime` | 根据服务端时间校时，每分钟更新当前时间，组件卸载时清理定时器。 |
| [deadline.js](../../source/web/src/shared/base/time/deadline.js) | `pickReminderAssignment()` | 为课程页优先选即将截止的作业，可提醒的作业都已过期时，选择最近过期的一项。 |
| | `getDeadlineState()`、`formatRemainingTime()` | 前者计算临近截止、已超时等状态，后者生成剩余时间文字。 |
| [parseChinaTime.js](../../source/web/src/shared/base/time/parseChinaTime.js) | `parseChinaTime()` | 把服务端的北京时间字符串转成时间戳，供校时和截止计算共用。 |
| [apiRequest.js](../../source/web/src/shared/base/api/apiRequest.js) | `api`、`messageOf()` | 发送请求、附带登录凭证、提取错误信息并处理登录失效。 |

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

作业列表批量读取已批准的延期。005 学生提交页复用 `getAssignmentDetail()` 读取单项作业详情，并通过 `studentContext()` 获取有效截止。正式提交时也通过 `assignmentDeadlines.js` 取得有效截止。

### 常见文件和功能

| 文件 | 方法或接口 | 作用 |
| --- | --- | --- |
| [server.js](../../source/server/src/server.js) | `assignmentApi`、`extensionApi` | 在 `/api` 下注册作业路由和延期路由。 |
| [assignment/assignmentApi.js](../../source/server/src/modules/assignment/assignmentApi.js) | `GET /api/courses/:id/assignments` | 由 `assignment/assignmentList.js` 读取作业列表。 |
| | `GET /api/assignments/:id` | 由 `assignmentDetail.js` 读取单项详情。 |
| | `POST /api/courses/:id/required-questions/validate` | 检查课程写入权限后，调用 `requiredAnswers.js` 预校验必答题。 |
| | 创建、修改、发布、关闭、移动和删除接口 | 由 `assignment/assignmentWrites.js` 处理作业写入。 |
| | `GET /api/assignments/:id/groups`、`POST /api/assignments/:id/groups/snapshot`、`PUT /api/assignment-groups/:id/submitter` | 由 `groupSnapshots.js` 读取或生成快照，以及更换提交人。 |
| [assignment/extensions/extensionApi.js](../../source/server/src/modules/assignment/extensions/extensionApi.js) | `GET /api/assignments/:id/extensions`、`POST /api/assignments/:id/extensions` | 由 `assignmentDeadlines.js` 读取延期列表或提交申请。 |
| | `POST /api/extensions/:id/withdraw`、`POST /api/extensions/:id/decision` | 由 `assignmentDeadlines.js` 撤回申请或处理审批。 |
| [assignment/assignmentList.js](../../source/server/src/modules/assignment/assignmentList.js) | `listCourseAssignments()` | 按师生权限读取课程作业列表，附提交统计或学生提交上下文、有效截止及服务端时间。 |
| [assignmentDetail.js](../../source/server/src/shared/business/assignmentDetail.js) | `getAssignmentDetail()` | 授权读取单项作业详情，附课程状态和服务端时间，供作业详情和学生提交页复用。 |
| [assignment/assignmentWrites.js](../../source/server/src/modules/assignment/assignmentWrites.js) | `createAssignment()`、`updateAssignment()` | 校验作业设置、摘要和正文，写入 `counts_toward_grade`。重新开启评分时，已阅但无分数的提交回到待批改。 |
| | `publishAssignment()`、`closeAssignment()` | 切换发布或关闭状态。首次发布小组作业前核验草稿快照，通过后锁定作业名单。 |
| | `moveAssignment()`、`removeAssignment()` | 调用排序或删除工具调整作业顺序、删除作业。 |
| [migrations.js](../../source/server/src/database/migrations.js) | `migrate()` | 为作业表增加 `counts_toward_grade`，已有作业默认参与评分。 |
| [groupSnapshots.js](../../source/server/src/modules/assignment/groupSnapshots.js) | `listGroupSnapshots()`、`saveGroupSnapshot()` | 读取已保存的名单，或把锁定的课程分组整份保存为作业草稿快照。 |
| | `validatePublishSnapshot()` | 首次发布前比对草稿快照和当前锁定的课程名单。 |
| | `setGroupSubmitter()` | 校验所选学生仍为本组有效在课成员，更新当前指定提交人。 |
| [assignmentDeadlines.js](../../source/server/src/shared/business/assignmentDeadlines.js) | `getEffectiveDeadline()` | 根据作业原截止和适用于当前个人或小组的获准延期，计算有效截止。 |
| | `listExtensions()`、`requestExtension()`、`withdrawExtension()`、`reviewExtension()` | 读取延期记录、申请、撤回或审批，校验权限、时间和状态。 |
| [groupMembers.js](../../source/server/src/shared/business/groupMembers.js) | `lockedCourseGroups()`、`assignmentGroupMembersForAssignments()` | 查看快照生成和发布校验如何读取锁定的课程名单及已保存的快照成员。 |
| [contentOrder.js](../../source/server/src/shared/business/contentOrder.js) | `nextOrder()`、`moveContent()` | 修改新作业的初始顺序，或排查同一课程内的相邻移动和边界。 |
| [assignmentDeletion.js](../../source/server/src/shared/business/assignmentDeletion.js) | `assignmentFileUrls()`、`deleteAssignment()` | 排查删除作业时如何收集个人和小组的当前及历史文件、预览图，并在事务中登记清理。 |

### 共用支持

| 文件 | 方法或入口 | 作用 | 004 内的直接调用方 |
| --- | --- | --- | --- |
| [requiredAnswers.js](../../source/server/src/shared/business/submission/requiredAnswers.js) | `questionDefinitionError()`、`serializeRequiredQuestions()` | 修改必答题的校验或存储格式。005 也复用该文件处理答案和回执文本。 | `server.js`、`assignmentApi.js`、`assignmentWrites.js` |
| [access.js](../../source/server/src/shared/business/access.js) | `courseAccess()`、`assignmentAccess()`、`subjectFor()` | 排查课程或作业读写权限，或确认提交主体是个人还是快照小组。 | `assignmentApi.js`、`assignmentList.js`、`assignmentDetail.js`、`assignmentWrites.js`、`groupSnapshots.js`、`assignmentDeadlines.js`、`groupMembers.js`、`contentOrder.js`、`assignmentDeletion.js` |
| [db.js](../../source/server/src/database/db.js) | `db` | 查看数据库查询、写入和事务。 | `assignmentList.js`、`assignmentWrites.js`、`groupSnapshots.js`、`assignmentDeadlines.js`、`groupMembers.js`、`contentOrder.js`、`assignmentDeletion.js`、`access.js` |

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
3. 设置文件或在线作业，以及个人或小组提交。小组可由指定成员或任一成员提交。开启「参与评分」时，满分须为正数。关闭时按原流程接收提交，教师可在 006 确认已阅。主动重交次数填 `-1` 表示不限，填 `0` 表示禁止主动重交。重交历史可选覆盖或保留版本。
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
3. 点击「关闭」调用 `POST /api/assignments/:id/close`，然后刷新卡片状态和统计。草稿须先发布才能关闭。关闭时保留待审批延期，教师提交管理页的延期区转为只读。
4. 点击已关闭作业的「重新发布」，再次调用发布接口。小组作业沿用首次发布时锁定的名单。

#### 4. 批准和拒绝延期

> **实现原理**
>
> 教师处理待审批申请。批准后的日期参与有效截止计算，拒绝时必须填写说明。

**实现方法**

1. 从作业卡片进入「查看提交」，在「延期申请」找到待审批记录，点击「审批」。
2. 选择批准时，批准时间默认取学生申请的时间，可再调整，但必须晚于当前时间和当前有效截止。选择拒绝时，填写审批说明。
3. `ExtensionsPanel.vue` 调用 `POST /api/extensions/:id/decision`，提交 `status` 和所需的 `approved_deadline`、`decision_reason`。`reviewExtension()` 校验教师权限、作业状态和申请状态。申请已处理时返回 `409`，保存成功后刷新记录。
4. 已关闭作业的延期区在教师页面为只读。服务端审批接口仍允许拒绝待审批记录，批准请求会返回 `409`。课程归档或清空截止时，待审批申请会取消。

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

> **实现原理**
>
> 学生可查看已发布或已关闭的作业。个人和小组按各自获准的延期计算有效截止，迟交结论由服务端在正式提交时判定。

**实现方法**

1. 从「我的课程」进入课程的「作业」栏目，查看提交状态和有效截止。展开卡片可查看教师填写的摘要。没有手填摘要的作业会省略摘要区。
2. 点击「查看详情并提交」，由 `StuCourseview.vue` 的 `openSubmissionPage()` 打开独立提交页。`GET /api/assignments/:id/student-page` 加载单项作业、提交上下文和当前提交。
3. 作业列表由 `listCourseAssignments()` 批量读取获准延期，提交页通过 `studentContext()` 调用 `getEffectiveDeadline()`。有原截止时，取原截止与适用的最晚批准时间中较晚的一项。作业没有原截止，或学生未被安排参与该小组作业时，页面没有有效截止。
4. 课程页和提交页用 `syncServerTime()` 校时，再用 `getDeadlineState()` 计算临近截止与超时状态。距离截止不足或等于 24 小时时可显示提醒。提交页的 `StudentDeadlineCard.vue` 显示有效截止，迟交提示由提交区域处理。
5. 正式提交严格晚于有效截止时记为迟交。能否继续提交由作业状态和提交权限决定。当次截止、获准延期和迟交结论随提交记录保存。详见 [005 学生提交](005-submissions.md)。

#### 2. 申请和撤回延期

> **实现原理**
>
> 作业已发布、有截止时间且学生具备提交权限时，可以申请延期。个人或小组同时只能有一条待审批申请，获批后才更新有效截止。

**实现方法**

1. 在提交页的「延期申请」点击「申请延期」，按北京时间填写希望延至的时间和理由。新时间须晚于当前时间和当前有效截止。
2. `ExtensionsPanel.vue` 调用 `POST /api/assignments/:id/extensions`，发送 `requested_deadline` 和 `reason`。`requestExtension()` 检查提交资格、申请时间和是否已有待审批申请，成功后返回 `201` 和申请编号。
3. 要撤回时，在本人仍待审批的记录上点击「撤回申请」。前端调用 `POST /api/extensions/:id/withdraw`，由 `withdrawExtension()` 核对申请人和状态。申请已处理时返回 `409`。
4. 操作后刷新延期列表和有效截止。同组成员可以查看申请状态和时间，申请理由仅申请人和教师可见。

