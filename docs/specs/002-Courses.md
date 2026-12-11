# 002 · 课程综合管理

## 课程类型与管理规则

课程分为日常教学和作业发布两种。两类课程都支持维护学生名单。教师从课程列表进入管理栏目，学生从「我的课程」进入自己所在的课程。课程页按用途提供作业、小组等功能入口，日常教学还提供通知和学习资料。归档后保留已有记录，暂停日常编辑和新提交，教师可从「往期课程」恢复课程。

## 1. 模块功能

### 教师模块

1. **新建课程**　选择日常教学或作业发布，填写课程名称、学期和可选的课程代码。日常教学建成后刷新列表，作业发布建成后进入作业管理。
2. **查看课程列表和进入课程**　从课程卡片进入课程页。页面按课程用途显示可用栏目，教师可进入学生名单、作业管理、成绩汇总等栏目，也可从页头打开未交名单或待批改列表。各栏目对应的模块见「组件加载涉及的文件和方法」。
3. **添加学生和导入名单**　日常教学和作业发布都支持手动添加和直接导入 Excel。导入时跳过重复学号，新学生按 Excel 顺序追加。
4. **重置学生密码**　在课程名单中发起密码重置。重置后旧凭证失效，规则见 [001 账号与身份](001-Identity.md)。
5. **办理学生退选**　从本课程移除学生并清理其本课个人记录。学生账号和其他课程的数据继续保留。
6. **归档和恢复课程**　归档后停止新提交和日常编辑。在「往期课程」可按课程名称查找和展开各期课程，查看历史记录或恢复课程。
7. **删除课程**　确认后删除进行中的课程及相关作业、提交等记录，由服务端安排关联文件清理。
8. **从往期课程新建**　选择一期往期日常教学课程，填写新名称和学期，可带入课程设置、资料和作业草稿。新课需重新导入名单。草稿的截止时间设置见 [004 作业管理](004-assignments.md)。

### 学生模块

1. **查看课程列表和进入课程**　从「我的课程」进入已加入且进行中的课程。两类课程都提供「作业」「小组」栏目，日常教学还提供「通知」「学习资料」。在作业面板点「查看详情并提交」，进入 [005 学生提交](005-submissions.md)页面。

---

## 2. 界面设计

师生课程卡片使用白色表面，冷灰背景区分页面与卡片。未读通知用靛蓝浅底和文字标出。

### 页面状态与显示规则

课程列表和课程详情分别看两类条件：账号角色和课程用途决定可见栏目，课程状态决定列表位置以及是否还能写入。

| 角色与课程用途 | 课程详情的主要栏目 | 关键入口 |
| --- | --- | --- |
| 教师 · 日常教学 | 作业管理、成绩汇总、通知、学习资料、学生名单、分组 | 页头「发布新作业」，可从「分组」维护课程小组 |
| 教师 · 作业发布 | 作业管理、成绩汇总、学生名单 | 默认打开「作业管理」，页头显示「新建作业」和「学生名单」 |
| 学生 · 日常教学 | 通知、作业、小组、学习资料 | 从课程进入对应栏目，作业卡片可打开独立提交页 |
| 学生 · 作业发布 | 作业、小组 | 默认进入「作业」，按作业卡片进入提交页 |

| 课程状态 | 教师课程列表与详情 | 学生课程列表 |
| --- | --- | --- |
| 进行中 | 课程独立成卡。可打开详情，并按权限编辑、归档或删除 | 显示本人已加入的课程 |
| 已归档 | 进入「往期课程」，同名课程默认折叠。展开某一期可查看历史或恢复课程。符合条件的日常教学课程可作为新课来源 | 已归档课程从「我的课程」列表移出 |

视觉对照用第 2 项的两种教师课程详情图和学生模块的两种课程详情图。归档以「往期课程」展开图为准，图中同时可见各学期和恢复入口。

### 教师模块

#### 1. 新建课程

##### 新建课程 · 日常教学

[![新建课程](../assets/screenshots/002-course-teacher-create.png)](../assets/screenshots/002-course-teacher-create.png)

**TchCourses.vue** 的新建课程窗口默认选择「日常教学」。两种用途共用课程名称、学期和课程代码。名称、四位年份和春季或秋季必填，例如 `2027 春季`。切换用途会保留已填写的设置。日常教学课程创建成功后，窗口关闭并刷新「进行中」列表。

##### 新建课程 · 作业发布

[![新建课程时选择作业发布](../assets/screenshots/002-course-temporary-create.png)](../assets/screenshots/002-course-temporary-create.png)

教师点击「新建课程」，将用途切换为「作业发布」，填写同样的课程信息，创建后直接进入作业页。两种用途的教师课程卡片都在课程名称下方显示学期，并列出学生数、未交数和待批改数。归档后另显示「已归档」。

#### 2. 查看课程列表和进入课程

##### 教师课程列表

[![教师课程列表](../assets/screenshots/002-course-teacher-list.png)](../assets/screenshots/002-course-teacher-list.png)

**TchCourses.vue** 提供「新建课程」和「从往期课程新建」两个入口。教师可点卡片主体进入该课程的作业页。卡片顶部显示用途，名称下方显示学期，桌面每行最多三张卡片，列间距 18px，窄屏为单列。学期和底部统计之间保留较大的纵向间距，同一行的统计贴底对齐。「归档」「删除课程」「恢复」和「未批改」有各自的入口。删除需要确认，确认后会删除相关作业和提交记录。

##### 日常教学课程教师综合页

[![教师课程综合页](../assets/screenshots/002-course-overview.png)](../assets/screenshots/002-course-overview.png)

**TchCourseview.vue** 显示课程名称、学期和三张统计卡。页头「学生名单」可打开名单，在该栏目可以手动添加学生。点「课程学生」打开学生名单，点「未交」打开对应作业的未交名单，点「未批改」查看本课程待批改的提交。中间卡片同时显示作业名称和截止时间，小组作业按组计数。下方六个栏目提供作业管理、成绩汇总、通知、学习资料、学生名单和分组。

##### 作业发布 · 教师作业页

[![教师作业页，显示期中和期末作业](../assets/screenshots/002-course-temporary-overview.png)](../assets/screenshots/002-course-temporary-overview.png)

**TchCourseview.vue** 在页头提供「学生名单」和「新建作业」。统计栏下方有「作业管理」「成绩汇总」「学生名单」三个栏目。默认打开「作业管理」。新建与发布见 [004 作业管理](004-assignments.md)，查看课程成绩见 [007 成绩汇总与导出](007-summary.md)。

#### 3. 添加学生和导入名单

##### 日常教学课程学生名单

[![学生名单](../assets/screenshots/002-course-members.png)](../assets/screenshots/002-course-members.png)

**CourseStuManage.vue** 负责名单表格，以及「手动添加」「导入Excel名单」、重置密码和「退选并清理」等操作。表格首行是表头，A 列学号、B 列姓名；名单变更后它通知 **TchCourseview.vue** 重新读取，页头统计随之更新。

![手动添加学生的学号与姓名表单](../assets/screenshots/002-course-add-student.png)

![导入 Excel 后显示新增和重复记录统计](../assets/screenshots/002-course-import-result.png)

点「手动添加」填写一名学生。批量导入完成后，提示条会显示加入课程人数、跳过的重复记录和失败行数。

##### 作业发布 · 学生名单

打开「学生名单」后，可填写学号和姓名手动添加，也可直接上传 .xlsx 名单。首行是表头，A 列学号，B 列姓名。导入结果显示加入课程、跳过重复记录和失败行数。

#### 4. 重置学生密码

在目标学生的名单行点「重置密码」。操作成功后，页面提示密码已重置为初始密码。

#### 5. 办理学生退选

![退选并清理确认弹窗](../assets/screenshots/002-course-withdraw.png)

弹窗会显示学生姓名、学号和清理范围。核对后点「确认退选」。

#### 6. 归档和恢复课程

![进行中课程的归档确认](../assets/screenshots/002-course-archive.png)

##### 往期课程折叠

往期课程按课程名称分组，组头显示期数和最近学期。默认折叠，展开后按学期从新到旧显示，「未标注学期」排在组内最后。搜索课程名称时，匹配的组自动展开。清空搜索后恢复之前的折叠状态。

![展开同名课程，显示不同学期的课程和操作](../assets/screenshots/002-course-archived-expanded.png)

[打开往期课程展开原图](../assets/screenshots/002-course-archived-expanded.png)

每一期可独立进入或恢复。若同名课程的学期也相同，行内补充课程代码或编号以便区分。

#### 7. 删除课程

![删除课程前显示影响范围](../assets/screenshots/002-course-delete.png)

删除确认会显示课程名称，并提示相关作业与提交记录的影响。

#### 8. 从往期课程新建

[![从往期课程新建，已选来源课程和新学期](../assets/screenshots/002-course-copy-from-archive.png)](../assets/screenshots/002-course-copy-from-archive.png)

教师可从列表顶部选择来源，也可在往期日常教学课程的某一期点「从这期新建」，直接填入来源课程。新建窗口提供来源课程、新课程名称和新学期。图中以「城乡规划设计（一）· 2025 秋季」为来源，新学期选为「2027 春季」。创建后回到「进行中」列表。新课带入课程设置、资料和作业草稿，教师为新课重新导入名单。作业草稿的截止时间设置见 [004 作业管理](004-assignments.md)。用同一请求编号重试时，系统会返回已创建的课程。

### 学生模块

#### 1. 查看课程列表和进入课程

##### 学生课程列表

[![学生课程列表](../assets/screenshots/002-course-student-list.png)](../assets/screenshots/002-course-student-list.png)

**StuCourses.vue** 只显示学生已加入且处于进行中的课程。卡片顶部显示「无通知」或未读通知数量。课程名称、学期及底部操作行的位置与教师卡片的对应区域对齐。点击卡片或通过键盘打开，可进入课程作业页。

##### 日常教学课程学生综合页

[![学生课程综合页](../assets/screenshots/002-course-student-overview.png)](../assets/screenshots/002-course-student-overview.png)

**StuCourseview.vue** 负责课程信息、最近待交作业与截止倒计时，以及通知、作业、小组和学习资料四个栏目。作业卡片提供进入 [005 学生提交](005-submissions.md)页面的入口。

##### 学生作业页

[![学生作业页，显示各项作业的截止时间和提交状态](../assets/screenshots/002-course-temporary-student.png)](../assets/screenshots/002-course-temporary-student.png)

**StuCourseview.vue** 在「作业」栏目显示课程作业列表。学生展开作业卡片，点击「查看详情并提交」，进入 [005 学生提交](005-submissions.md)页面。

---

## 3. 前端

### 文件关系图

实线表示页面跳转、装配或请求，虚线表示名单变更后刷新课程数据。

```mermaid
flowchart TD
  T["TchCourses.vue：教师课程列表"] -->|进入课程| R["page-routes.js：课程路由"]
  S["StuCourses.vue：学生课程列表"] -->|进入课程| R
  R -->|教师| TV["TchCourseview.vue：教师课程详情"]
  R -->|学生| SV["StuCourseview.vue：学生课程详情"]
  TV -->|按课程用途装配| M["003—009 各模块组件与页面"]
  SV -->|按课程用途装配| M
  TV --> N["CourseStuManage.vue：学生名单"]
  N -.->|名单变更| TV
  T --> A["apiRequest.js：接口请求"]
  S --> A
  TV --> A
  SV --> A
  N --> A
  M --> A
```

教师列表在页面内按课程名称组织往期课程，进入、恢复和复制都使用所选学期的课程编号。教师详情读取课程、名单和作业。日常教学提供作业管理、成绩汇总、通知、学习资料、学生名单和分组六栏。作业发布只显示作业管理与成绩汇总两栏，学生名单通过页头弹窗打开。

学生详情读取课程和作业，作业列表由页面直接渲染。日常教学显示通知、作业、小组和学习资料，作业发布显示作业和小组。业务组件通过 `apiRequest.js` 请求各自的数据。提交、批改和待批改由 `page-routes.js` 装载独立页面。

### 常见文件和功能

| 归属 | 文件 | 方法 | 作用 |
| --- | --- | --- | --- |
| 002 独有 | [TchCourses.vue](../../source/002-courses/web/TchCourses.vue) | `create()` | 校验学期并创建课程。日常教学建成后刷新列表，作业发布建成后打开课程详情。 |
| 002 独有 | | `archive(course)` | 按课程状态归档或恢复，完成后刷新列表。 |
| 002 独有 | | `remove(course)` | 确认后删除进行中的课程。 |
| 002 独有 | | `toggleArchived(name)` | 展开或收起同名往期课程。 |
| 002 独有 | | `copy()` | 按所选学期的课程编号复制，同一份请求重试时沿用请求编号。 |
| 002 独有 | [StuCourses.vue](../../source/002-courses/web/StuCourses.vue) | `loadCourses()` | 加载学生已加入的课程，页面只展示进行中的课程。加载失败时提供重试入口。 |
| 002 独有 | [CourseStuManage.vue](../../source/002-courses/web/members/CourseStuManage.vue) | `importFile(options)` | 两种课程均直接导入 Excel，跳过重复学号并刷新名单。 |
| 002 独有 | | `addStudent()` | 按学号和姓名手动添加学生。 |
| 002 独有 | | `studentAction(student, action)` | 重置学生密码或确认退选。 |
| `_shared` | [TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue) | `loadCourseDetails()` | 进入课程或名单、作业有变动时，读取课程、名单和作业，刷新页头统计。 |
| `_shared` | | `openStudents()` | 点击「学生名单」或「课程学生」时，日常教学切到名单栏。作业发布在其他栏目点击时打开名单弹窗，也可以直接切到「学生名单」栏目。 |
| `_shared` | | `openAssignmentForm(assignment)` | 点击新建或编辑时打开作业表单，编辑时自动填入原有内容。 |
| `_shared` | [StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue) | `loadCourses()` | 进入学生课程页时加载课程与作业，并校准截止提醒。 |
| `_shared` | | `submissionStatus(assignment)` | 在作业卡片和截止提醒上显示「待提交」「待批改」等状态。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `api`、`messageOf(error)` | 发送课程和名单请求，提取接口错误提示。 |
| `_shared` | [useAsyncList.js](../../source/_shared/web/shared/ui/list/useAsyncList.js) | `useAsyncList(loader)` | 管理课程列表的加载、失败和重试状态。 |
| `_app` | [page-routes.js](../../source/_app/web/src/page-routes.js) | `guardPageAccess(to)`、课程列表及详情路由 | 注册师生课程入口，检查登录和角色，加载相应列表或综合页。 |
| `_app` | [App.vue](../../source/_app/web/src/App.vue) | `router-view` | 在应用中显示当前路由对应的课程页。 |

### 课程页的组件加载关系

图按使用角色展示课程页内组件和通过路由打开的页面。角色范围见图，目录归属见下方的组件加载表。

```mermaid
flowchart TD
    T["教师课程页<br/>TchCourseview.vue"]
    S["学生课程页<br/>StuCourseview.vue"]

    B["仅教师端使用<br/><br/>页内组件<br/>CourseSummary.vue<br/>CourseStuManage.vue<br/>GroupFormation.vue<br/><br/><br/>路由页面<br/>AssignmentSubmissions.vue<br/>ReviewInbox.vue"]
    A["师生两端使用<br/><br/>CourseAssignmentsPanel.vue<br/>CourseNotices.vue<br/>CourseMaterials.vue"]
    C["仅学生端使用<br/><br/>页内组件<br/>CourseGroups.vue<br/><br/><br/>路由页面<br/>StudentSubmit.vue"]

    T --> B
    T -->|教师模式| A
    S -->|学生模式| A
    S --> C
```

### 如何加载组件

1. **打开课程页。** 用户点击课程卡片，`page-routes.js` 按地址打开 `TchCourseview.vue` 或 `StuCourseview.vue`。两端默认选中作业栏目。
2. **选出可见栏目。** 两端在各自的 `tabDefs` 中配置栏目与组件，模板遍历 `visibleTabs` 生成选项卡。

   - **日常教学**使用各自完整的 `tabDefs`。教师端显示「作业管理」「成绩汇总」「通知」「学习资料」「学生名单」「分组」，学生端显示「通知」「作业」「小组」「学习资料」。
   - **作业发布**      筛选 `tabDefs`。教师端显示「作业管理」「成绩汇总」「学生名单」，学生端显示「作业」「小组」。教师可直接切到名单栏目，也可在其他栏目从页头打开名单弹窗。
3. **按配置渲染组件。** 师生课程页都遍历 `visibleTabs` 生成选项卡，并在各自的 `el-tab-pane` 内用 `def.component` 渲染。教师普通栏目在选中时挂载，切走时卸载。作业、通知和学习资料共用组件文件，页面传入 `mode` 区分师生。通知和学习资料按 `courseId` 读取数据，学生资料在栏目选中时加载。作业列表由课程页传给面板，面板渲染卡片。
4. **由事件触发后续操作。** 学生通知面板发出 `unread-count`，课程页更新未读数。学生作业面板发出 `open-assignment` 并传回作业编号，学生课程页调用 `openSubmissionPage(assignmentId)`，通过路由打开提交页。

### 组件加载涉及的文件和方法

| 栏目 | 教师端组件 | 学生端组件 | 规则归属 |
| --- | --- | --- | --- |
| 学生名单（`students`） | [CourseStuManage.vue](../../source/002-courses/web/members/CourseStuManage.vue)，两种课程均提供名单栏目 | — | [002 课程管理](#5-操作指南)负责添加、导入和退选。 |
| 分组 / 小组（`groups`） | [GroupFormation.vue](../../source/003-groups/web/GroupFormation.vue) | [CourseGroups.vue](../../source/003-groups/web/CourseGroups.vue) | [003 课程分组](003-Groups.md)负责组队人数、入组和锁定条件。 |
| 作业管理 / 作业（`assignments`） | [CourseAssignmentsPanel.vue](../../source/004-assignments/web/CourseAssignmentsPanel.vue)，`mode="teacher"` | 同一面板，`mode="student"` | [004 作业管理](004-assignments.md)负责作业设置、发布与成员快照。 |
| 作业提交（独立页面） | — | [StudentSubmit.vue](../../source/005-submissions/web/StudentSubmit.vue)，在学生作业面板点击「查看详情并提交」后通过路由打开 | [005 作业提交](005-submissions.md)负责作答、上传、正式提交和回执。 |
| 成绩汇总（`summary`） | [CourseSummary.vue](../../source/007-summary/web/components/CourseSummary.vue) | — | [007 成绩汇总与导出](007-summary.md)负责成绩汇总与导出。 |
| 通知（`notices`） | [CourseNotices.vue](../../source/008-notices/web/CourseNotices.vue)，`mode="teacher"` | 同一面板，`mode="student"` | [008 课程通知](008-notices.md)负责通知发布、修订和阅读。 |
| 学习资料（`materials`） | [CourseMaterials.vue](../../source/009-materials/web/CourseMaterials.vue)，`mode="teacher"` | 同一面板，`mode="student"` | [009 学习资料](009-materials.md)负责资料管理、上传与下载。 |



## 4. 后端

### 文件关系图

`server.js` 在 `/api` 下注册课程、学生名单和课程复制三个入口。

```mermaid
flowchart TD
    S["server.js"]
    C["课程 · courseApi.js"]
    M["学生名单 · members/studentApi.js"]
    P["课程复制 · courseCopyApi.js"]
    Q["queries.js<br/>archive.js<br/>deletion.js"]
    N["members/queries.js<br/>members/import.js<br/>members/deletion.js"]
    K["copyCourse.js"]
    R["requestTracking.js"]

    S --> C
    S --> M
    S --> P
    C --> Q
    M --> N
    P --> K
    K -->|记录执行结果| R
    P -->|查询状态| R
```

### 常见文件和功能

路由方法中的地址省略了统一的 `/api` 前缀。

| 归属 | 文件 | 方法 | 作用 |
| --- | --- | --- | --- |
| 002 独有 | [courseApi.js](../../source/002-courses/server/courseApi.js) | `GET /courses`、`GET /my/courses`、`GET /courses/:id` | 分别提供教师列表、学生列表和课程详情。 |
| 002 独有 | | `POST /courses`、`PUT /courses/:id` | 新建或更新课程信息。 |
| 002 独有 | | `POST /courses/:id/archive`、`POST /courses/:id/restore`、`DELETE /courses/:id` | 归档、恢复或删除课程。 |
| 002 独有 | [queries.js](../../source/002-courses/server/queries.js) | `listTeacherCourses(teacherId)`、`buildCourseResponse(course)` | 查询教师课程及卡片所需统计，整理课程接口返回的数据。 |
| 002 独有 | [archive.js](../../source/002-courses/server/archive.js) | `courseActivityTimes(body, course)`、`archiveCourse(courseId, user)` | 校验课程的活动起止时间。归档时取消待审批延期与未完成的上传会话。 |
| 002 独有 | [deletion.js](../../source/002-courses/server/deletion.js) | `deleteCourse(courseId, user)` | 删除课程和相关记录，并安排文件清理。 |
| 002 独有 | [members/studentApi.js](../../source/002-courses/server/members/studentApi.js) | `GET /courses/:id/students`、`POST /courses/:id/students`、`DELETE /courses/:id/students/:sid` | 查看名单、手动添加学生或办理退选。 |
| 002 独有 | | `POST /courses/:id/students/import` | 上传 .xlsx 直接导入，返回加入、重复和失败记录。 |
| 002 独有 | | `POST /students/:id/reset-password` | 重置学生密码，让原来的登录凭证失效。 |
| 002 独有 | [members/queries.js](../../source/002-courses/server/members/queries.js) | `listCourseStudents(courseId, user)` | 检查课程权限并读取学生名单。 |
| 002 独有 | [members/import.js](../../source/002-courses/server/members/import.js) | `importStudents(buffer, courseId)` | 两种课程共用，跳过文件内重复学号和已有成员，有效新成员按文件顺序追加。 |
| 002 独有 | [members/deletion.js](../../source/002-courses/server/members/deletion.js) | `removeStudent(courseId, studentId, user)` | 移除指定学生，清理该学生在本课的个人记录。 |
| 002 独有 | [courseCopyApi.js](../../source/002-courses/server/courseCopyApi.js) | `POST /courses/:id/copy`、`GET /courses/:id/copy-status/:key` | 提交复制请求，或查询此前请求的处理结果。 |
| 002 独有 | [copyCourse.js](../../source/002-courses/server/copyCourse.js) | `copyCourse(req, course, options)` | 创建新课程，按复制选项带入资料及作业草稿。新课的名单、提交和成绩重新开始记录。 |
| 002 独有 | [members/accounts.js](../../source/002-courses/server/members/accounts.js) | `reactivateDetachedStudent(user, passwordHash)` | 符合条件的停用学生重新加入课程时，恢复账号并更新凭证版本。 |
| `_shared` | [requestTracking.js](../../source/_shared/server/shared/files/upload/requestTracking.js) | `runTrackedOperation()`、`getOperationStatus()` | 记录复制结果、识别同一次请求，并提供状态查询。 |
| `_shared` | [requireAuth.js](../../source/_shared/server/shared/base/requireAuth.js) | `auth(req, res, next)` | 校验登录凭证并提供当前用户信息。 |
| `_shared` | [access.js](../../source/_shared/server/shared/business/access.js) | `courseAccess(courseId, user, options)` | 检查课程归属、成员身份及归档后的写入限制。 |
| `_shared` | [memberRules.js](../../source/_shared/server/shared/business/memberRules.js) | `isRegularStudentSql(column)` | 提供课程统计排除测试账号的条件。 |
| `_shared` | [storage/service.js](../../source/_shared/server/shared/files/storage/service.js) | `queueCleanup(paths, reason)` | 将待清理的课程文件加入清理队列。 |
| `_app` | [server.js](../../source/_app/server/src/server.js) | `app.use('/api', …)` | 挂载课程、学生名单和课程复制的路由。 |
| `_app` | [database/db.js](../../source/_app/server/src/database/db.js) | `db` | 提供课程、名单等业务使用的 SQLite 连接。 |
| `_app` | [config.js](../../source/_app/server/src/config.js) | `config` | 提供课程复制和删除使用的存储配置。 |



## 5. 操作指南

### 教师模块

#### 1. 新建课程

> **实现原理**
>
> 两种课程用途共用建课表单和接口。服务端保存课程用途，课程页根据用途决定显示哪些栏目。

**实现方法**

1. 教师在 `TchCourses.vue` 点击「新建课程」，选择「日常教学」或「作业发布」，填写课程名称、4 位年份和春季或秋季，课程代码可选。
2. `create()` 校验名称和学期，将年份和季节拼成学期字符串，通过 `POST /api/courses` 提交。
3. `courseApi.js` 检查教师身份，校验课程字段并保存。作业发布课程的活动时间由 `archive.js` 的 `courseActivityTimes()` 校验。
4. 创建日常教学课程后刷新课程列表。创建作业发布课程后，进入新课的「作业管理」。

#### 2. 查看课程列表和进入课程

> **实现原理**
>
> 教师课程列表按登录身份读取本人课程及卡片统计。打开课程后，课程页根据课程编号读取详情，再按课程用途显示可用栏目。

**实现方法**

1. `TchCourses.vue` 请求 `GET /api/courses`，由 `queries.js` 的 `listTeacherCourses()` 整理课程及统计。
2. 教师点击课程卡片，`page-routes.js` 打开 `TchCourseview.vue`，由 `loadCourseDetails()` 读取课程、名单和作业。
3. 页面通过 `visibleTabs` 生成选项卡，并用 `def.component` 渲染所选组件。作业发布课程显示「作业管理」「成绩汇总」「学生名单」，日常教学还显示「通知」「学习资料」「分组」。
4. 从课程页打开「作业管理」或页头的「新建作业」，进入 [004 作业管理](004-assignments.md)。从作业卡片点击「查看提交」或从页头打开待批改列表，进入 [006 教师批改](006-grading.md)。切到「成绩汇总」，进入 [007 成绩汇总与导出](007-summary.md)。

#### 3. 添加学生和导入名单

> **实现原理**
>
> 两种课程共用手动添加和 Excel 直接导入。导入按学号去重，同一文件中只处理每个学号的第一条有效记录，已在本课程的学生也会跳过。新增成员按 Excel 顺序追加，原名单顺序保留。

**实现方法**

1. 在「学生名单」点击「手动添加」，填写学号和姓名。`CourseStuManage.vue` 的 `addStudent()` 调用 `POST /api/courses/:id/students`。
2. 点击「导入Excel名单」，上传 .xlsx 文件。首行是表头，A 列学号，B 列姓名。学号可用文本格式保留前导零。
3. `importFile()` 向 `POST /api/courses/:id/students/import` 上传文件。`studentApi.js` 校验课程修改权限，再由 `importStudents()` 处理有效行、跳过重复记录，并返回失败行。
4. 前端显示导入结果，发出 `changed` 刷新名单和统计。

#### 4. 重置学生密码

> **实现原理**
>
> 教师从课程名单发起重置。服务端根据教师与该学生的课程关系检查权限。旧凭证的失效规则见 [001 账号与身份](001-Identity.md)。

**实现方法**

1. 在「学生名单」点击重置密码，由 `CourseStuManage.vue` 的 `studentAction()` 调用 `POST /api/students/:id/reset-password`。
2. `studentApi.js` 检查教师权限及学生与课程的关系，完成密码重置。

#### 5. 办理学生退选

> **实现原理**
>
> 退选解除学生与本课程的关系，并清理其在本课的个人记录。学生账号、其他课程数据和仍有组员的共享作业继续保留。

**实现方法**

1. 教师在名单中点击「退选并清理」并确认。`studentAction()` 调用 `DELETE /api/courses/:id/students/:sid`。
2. `studentApi.js` 调用 `members/deletion.js` 的 `removeStudent()`，清理学生的本课个人作业、成绩、提交和活动记录，并解除分组关系。
3. 名单组件发出 `changed`，教师课程页重新读取名单和课程统计。

#### 6. 归档和恢复课程

> **实现原理**
>
> 归档保留课程的名单、作业、提交和成绩，同时停止新提交和日常编辑。归档时取消待审批延期和未完成的分片上传，已成功上传的回执仍可查询。恢复后，如有需要，应重新申请延期或开始新的上传。

**实现方法**

1. 在课程卡片点击「归档」并确认，`TchCourses.vue` 的 `archive(course)` 调用 `POST /api/courses/:id/archive`。
2. `courseApi.js` 调用 `archive.js` 的 `archiveCourse()`，更新课程状态并取消待审批延期。
3. 在「往期课程」可搜索并展开同名课程，打开某一期查看历史记录。点击某一期的「恢复」会调用 `POST /api/courses/:id/restore`，成功后刷新课程列表。

#### 7. 删除课程

> **实现原理**
>
> 删除课程会移除课程及其关联的作业、提交等记录，并安排相关文件清理。

**实现方法**

1. 教师在进行中的课程卡片点「删除」，确认后由 `TchCourses.vue` 的 `remove(course)` 调用 `DELETE /api/courses/:id`。
2. `courseApi.js` 调用课程目录下 `deletion.js` 的 `deleteCourse()`，检查权限、删除相关数据并安排文件清理。前端在成功后刷新课程列表。

#### 8. 从往期课程新建

> **实现原理**
>
> 以往期课程为来源创建独立的新课程。可带入课程设置、资料和作业草稿，新课的名单、提交和成绩重新开始记录。

**实现方法**

1. 在 `TchCourses.vue` 点击「从往期课程新建」，选择一期往期课程，填写新课程名称并选择学期。点击确认后，`copy()` 调用 `POST /api/courses/:id/copy`，携带本次复制的请求编号。
2. `courseCopyApi.js` 检查课程访问权限并调用 `copyCourse.js` 的 `copyCourse()`。复制过程由 `requestTracking.js` 的 `runTrackedOperation()` 跟踪，重复请求可复用已保存的结果。
3. 成功后刷新课程列表。教师打开新课并重新导入名单。草稿截止时间和发布步骤见 [004 作业管理](004-assignments.md)。

### 学生模块

#### 1. 查看课程列表和进入课程

> **实现原理**
>
> 「我的课程」展示学生已加入且处于进行中的课程。进入课程后，页面按课程用途显示可用栏目。

**实现方法**

1. `StuCourses.vue` 请求 `GET /api/my/courses`。接口返回该学生已加入的课程，包含归档记录。页面筛出进行中的课程并显示卡片。
2. 点击卡片后，`page-routes.js` 打开 `StuCourseview.vue`，由 `loadCourses()` 读取课程和作业。
3. 页面根据 `visibleTabs` 生成选项卡，并在选项卡内用 `def.component` 渲染。两种用途都提供「作业」「小组」，日常教学还提供「通知」「学习资料」。
4. 在「作业」面板点击「查看详情并提交」时，面板发出 `open-assignment`，`StuCourseview.vue` 的 `openSubmissionPage(assignmentId)` 通过路由打开 `StudentSubmit.vue`。作答、上传和正式提交见 [005 学生提交](005-submissions.md)。

## 6. 测试

| 层级 | 测试文件 | 测试内容 |
| --- | --- | --- |
| Web | [web-teacher-courses.test.js](../../source/002-courses/test/web-teacher-courses.test.js) | 两种课程卡片与统计、列表重试与空态、往期折叠排序、建课学期校验与页面跳转、往期课程复制。 |
| Web | [web-student-courses.test.js](../../source/002-courses/test/web-student-courses.test.js) | 进行中课程与卡片入口、失败重试、仅有归档记录时的空态，以及按服务器时间显示截止提醒和批改状态。 |
| Web | [web-course-student-management.test.js](../../source/002-courses/test/web-course-student-management.test.js) | 手动添加防重复、取消退选、导入结果以及名单和人数刷新。 |
| Server | [server-course-api.test.js](../../source/002-courses/test/server-course-api.test.js) | 创建两类课程、校验活动时间、课程访问权限及学生课程列表。 |
| Server | [server-import-order.test.js](../../source/002-courses/test/server-import-order.test.js) | Excel 学号去重、保留原名单顺序、按表格顺序追加。 |
| Server | [server-course-student-management.test.js](../../source/002-courses/test/server-course-student-management.test.js) | 退选清理本课个人记录，重置密码后旧凭证失效。 |
| Server | [server-course-lifecycle.test.js](../../source/002-courses/test/server-course-lifecycle.test.js) | 归档事务回滚和重试，删除课程后清理相关记录及文件。 |
| Server | [server-course-copy.test.js](../../source/002-courses/test/server-course-copy.test.js) | 复制资料独立存储，失败时回滚新课并可查询失败状态。 |

在 `source/` 下运行课程模块测试。

```sh
node --test "002-courses/test/*.test.js"
```

[课程归档、恢复和复制流程](../../source/_shared/test/server-semester-courses-archive-intact-restore-copy-independent.test.js)同时验证课程与作业、提交、通知的联动，以及重复复制请求复用课程编号。
