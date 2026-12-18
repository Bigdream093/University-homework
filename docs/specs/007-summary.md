# 007 · 成绩汇总与导出

## 课程成绩计算与导出规则

教师在课程详情页打开「成绩汇总」。系统按课程学生名单顺序汇总成绩，个人作业取学生本人的提交记录，小组作业按该作业的成员快照将同一份提交结果计入当前名单中的成员。成绩表只展示已发布或已关闭、参与评分且实际占比大于 0% 的作业。平时作业按当前设置筛选，平时占比为 0% 时全部隐藏。期末作业从普通作业列移到独立的「期末成绩」列，列头标注所选作业和期末占比。

保存成绩设置时，每门课程须指定一项期末作业。平时占比可为 0% 至 99.9%，期末占比补足至 100%。已定分的作业按满分折算为百分制，再计算平时、期末和总成绩。教师可从成绩表进入评分工作区，也可导出全班成绩。课程归档后可查阅和导出，评分和成绩设置进入只读状态。批改流程见 [006 教师批改](006-grading.md)。

## 1. 模块功能

1. **查看课程成绩汇总**　按学号或姓名筛选学生，查看作业状态、分数和三栏课程成绩，可从成绩单元格预览图片、批改或确认缺交记零。
2. **配置成绩权重和试算**　指定期末作业，设置课程平时占比，逐项设置或平均分配平时作业占比，核对试算后保存。
3. **导出课程成绩表**　按课程名单原序下载全班的平时成绩、期末成绩和总成绩。

## 2. 界面设计

成绩表使用冷灰表头、白色表面和深色分数。导出工作簿采用靛蓝表头与白色表头文字。

### 页面状态与显示规则

| 当前状态             | 页面显示与可用操作                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 已有保存设置         | 按保存的设置显示课程成绩，可搜索学生、切换显示范围和导出。                                                                                                |
| 设置已修改           | 提示尚未保存。占比合计符合要求时，三栏显示本次试算值。权重不匹配时仍试算所选期末成绩，平时栏留空、总成绩待定。满足校验后可保存。                          |
| 正在保存设置         | 按点击保存时的占比提交。等待响应期间继续修改的内容保留在页面，仍待保存。                                                                                  |
| 尚未指定期末作业     | 占比合计符合要求时可试算平时成绩。期末栏显示「—」，总成绩显示「待定」，保存设置不可用。                                                                   |
| 平时作业占比合计有误 | 占比对话框显示实际合计、目标和差额，本次设置无法保存。                                                                                                    |
| 汇总加载或试算失败   | 汇总加载失败可点击「重新加载」。试算失败保留配置输入，可点击「重试预览」。                                                                                |
| 正权重作业尚未定分   | 有已定分的正权重平时作业时，平时成绩标为「暂算」。明细视图的期末列同步显示提交状态，汇总视图缺少期末分数时显示「—」。所需成绩未齐时，总成绩显示「待定」。 |
| 期末占 100%          | 平时作业占比合计须为 0%，平时栏显示「—」，期末定分后总成绩取期末成绩。                                                                                    |
| 课程已归档           | 成绩设置和评分工作区只读，仍可筛选、查阅和按保存的设置导出。                                                                                              |

### 1. 查看课程成绩汇总

上方工具栏设置期末作业、平时占比和各项权重。第二行提供学生搜索、「仅显示课程成绩」、「保存设置」、「导入成绩表」和「导出成绩表」。中间作业列均分剩余宽度，标题最多显示两行。表格过宽时可在表内横向滚动，桌面端保留学号、姓名和总成绩，窄屏保留姓名。勾选「仅显示课程成绩」后隐藏普通作业列，期末成绩只显示百分制数值或「—」，不提供批改入口。

![成绩汇总页显示原始作业分、平时暂算和总成绩待定](../assets/screenshots/007-course-summary.png)

示例中，林知远的三项作业已定分，总成绩为 86.0。陈雨桐的「功能分区图」待批改，平时成绩暂算为 84.0，总成绩待定。「过程练习」的占比为 0%，只出现在占比设置中。

| 作业状态                   | 成绩单元格显示                                               |
| -------------------------- | ------------------------------------------------------------ |
| 待批改                     | 点击「待批改」进入评分。                                     |
| 已评分                     | 直接点击原始分数查看批改，迟交另标「迟」。                   |
| 已退回                     | 点击「已退回」查看退回记录。                                 |
| 个人未交或已安排的小组未交 | 进行中课程点击「未交」并确认，服务端校验有效截止和提交状态。 |
| 小组作业未分配到组         | 「未安排」。符合记零条件时可按学生单独确认。                 |
| 缺交已确认记零             | 显示「0.0」，悬停提示缺交记零。该项以 0 分和完整权重计入。   |

有缩略图时可点击放大。小组信息可悬停查看。点击分数或提交状态可打开工作区，查阅答案和源文件。期末列同样可打开工作区或确认缺交记零；明细中期末定分显示百分制，例如原始 40/50 显示 80.0。保存评分或退回后，页面更新对应成绩单元格并重新试算。

### 2. 配置成绩权重和试算

从本课程已发布或已关闭且参与评分的作业中选择「期末作业」。填写「平时占比」，期末占比自动补足。点击「占比设置」，逐项填写平时作业占**课程总成绩**的百分比，各项合计须等于平时占比。也可点击「平均分配」，将平时占比分配给符合条件的平时作业。点击「返回核对」关闭对话框，核对主页面的试算后点击「保存设置」。按钮旁会说明未选期末作业、权重不匹配、正在试算、只读或其他不能保存的原因；保存失败保留草稿，保存成功后若仅刷新失败则分别提示。

占比设为 0% 的平时作业仍可在此调整，改为正值后恢复显示。占比对话框按行显示作业名称、满分和占总成绩百分比，下方列出平时作业的占比合计及所选期末作业。

![成绩占比设置保留 0% 的过程练习，两项计分作业分别占 20% 和 40%](../assets/screenshots/007-grade-settings.png)

### 3. 导入作业原始分与导出课程成绩表

「下载导入模板」仅在「导入成绩表」窗口内提供，调用 [useGradeImport.js](../../source/007-summary/web/behaviors/useGradeImport.js)。点击后提示「正在生成成绩导入模板…」，触发下载后提示「已发起下载」并列出文件名。该提示只确认已发起请求，文件是否保存成功以实际下载结果为准。生成失败时显示「模板下载失败」及原因，恢复按钮供重试。

「导入成绩表」位于导出按钮左侧。先在导入窗口下载本课程模板，再填写学号对应的作业原始分。留空不修改，填 0 才记零；与旧分相同的不重复写入。预检只展示新增、覆盖及问题，不写入分数；全部通过后教师确认，服务端复核版本并一次性写入。按作业小组快照合并同组记录，同组录入不一致时不写入。没有可批改提交、已退回、跨课程、超出满分或归档课程不得通过导入。平时、期末、总成绩仍由系统按权重计算，原汇总导出表不是导入模板。

点击「导出成绩表」直接下载「课程名-成绩汇总.xlsx」。工具栏只提供一个导出按钮，工作簿包含两张工作表。

1. **成绩汇总**　仅含姓名、学号、平时成绩、期末成绩、最终成绩五列。
2. **成绩明细**　在学号与平时成绩之间按作业顺序列出计入成绩的平时作业及占比。作业分数换算为百分制，保留一位小数。期末作业只在「期末成绩」列展示，表头批注记录作业名称和占比。

两张表均按完整名单原序导出，不受搜索和视图切换影响。平时成绩缺失时留空，期末成绩和最终成绩缺失时显示「—」，实际零分保留数值 0。暂算平时成绩以浅黄色底色、暂算标记和批注提示。如有最终成绩待定，导出前提示人数。

![勾选仅显示课程成绩后保留学号、姓名和三栏成绩，右上方可导出成绩表](../assets/screenshots/007-course-grades-only.png)

## 3. 前端

### 文件关系图

```mermaid
flowchart TD
  C["TchCourseview.vue · 课程详情"] -->|"挂载"| S["CourseSummary.vue · 成绩汇总"]
  S -->|"渲染"| T["CourseGradeTable.vue · 成绩表"]
  S -->|"渲染"| G["CourseGradeSettings.vue · 占比设置"]
  S -->|"渲染"| B["GradeWorkspace.vue · 批改工作区"]
  S -->|"调用"| D["useCourseSummary.js · 汇总与导出"]
  S -->|"调用"| W["useSummaryWorkspace.js · 提交明细与回写"]
  D --> P["useGradeSettings.js · 设置草稿与试算"]
  D --> I["useSummaryPreviews.js · 图片票据"]
```

**文件关系说明**

1. **查看和设置成绩**　课程详情传入课程编号和只读状态。`useCourseSummary.js` 加载、筛选和导出成绩，并仅为可见作业申请首张预览图票据。`useGradeSettings.js` 保留配置草稿并请求试算。
2. **从成绩表进入批改**　点击表格中的分数或状态，`CourseGradeTable.vue` 发出 `workspace` 事件。`CourseSummary.vue` 调用 `openWorkspace()`，由 `useSummaryWorkspace.js` 加载提交明细并准备图片，再显示 006 的工作区。
3. **保存批改后更新成绩**　工作区发出 `saved` 事件，`CourseSummary.vue` 先调用汇总工作区逻辑更新对应单元格，再请求重新试算。同一小组提交涉及的成员行一并更新。

### 常见文件和功能

| 归属         | 文件                                                                                                                                                                                                                                                | 方法或入口                                                     | 作用                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `_shared`    | [TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue)                                                                                                                                                                               | `summary` 页签                                                 | 挂载成绩汇总页，传入课程与归档状态。                                                                     |
| 007 所属     | [CourseSummary.vue](../../source/007-summary/web/components/CourseSummary.vue)                                                                                                                                                                      | `onWorkspaceSaved()`、`downloadWorkspaceFile()`                | 组合设置、成绩表和评分工作区，批改保存后触发试算，转交源文件下载。                                       |
| 007 所属     | [CourseGradeSettings.vue](../../source/007-summary/web/components/CourseGradeSettings.vue)                                                                                                                                                          | `weight`、`distribute`                                         | 编辑平时作业占比，显示合计和差额，转交平均分配。                                                         |
| 007 所属     | [CourseGradeTable.vue](../../source/007-summary/web/components/CourseGradeTable.vue)                                                                                                                                                                | `openWorkspace()`、`absence-zero`                              | 展示作业状态、缩略图和三栏课程成绩，发出批改或记零请求。                                                 |
| 007 所属     | [useCourseSummary.js](../../source/007-summary/web/behaviors/useCourseSummary.js)                                                                                                                                                                   | `load()`、`saveConfig()`、`markAbsenceZero()`、`exportExcel()` | 请求汇总、筛选名单、确认缺交记零和导出。同一课程刷新保留占比草稿，切换课程时清除上一门课程的数据与草稿。 |
| 007 所属     | [useGradeSettings.js](../../source/007-summary/web/behaviors/useGradeSettings.js)                                                                                                                                                                   | `syncSaved()`、`previewNow()`、`distributeEvenly()`            | 保存设置快照，防抖请求试算，通过课程、输入和请求序号核对响应。                                           |
| 007 所属     | [useSummaryPreviews.js](../../source/007-summary/web/behaviors/useSummaryPreviews.js)                                                                                                                                                               | `redeemTickets()`、`applyTickets()`、`clearTickets()`          | 去重并分批申请图片票据，复用有效票据，阻止旧请求写回。                                                   |
| 007 所属     | [useSummaryWorkspace.js](../../source/007-summary/web/behaviors/useSummaryWorkspace.js)                                                                                                                                                             | `openWorkspace()`、`patchSavedRow()`                           | 获取个人或小组提交明细，批改后更新同一提交涉及的单元格。                                                 |
| 006 教师批改 | [contracts.js](../../source/006-grading/web/contracts.js)、[GradeWorkspace.vue](../../source/006-grading/web/components/GradeWorkspace.vue)                                                                                                         | `validateCourseSummary()`、`saved`                             | 校验汇总响应，共用评分工作区并在保存后通知汇总页。                                                       |
| `_shared`    | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js)、[useDownload.js](../../source/_shared/web/shared/files/download/useDownload.js)、[DownloadHistory.vue](../../source/_shared/web/shared/files/download/DownloadHistory.vue) | API 客户端、`start()`、「查看已下载」                          | 浏览器凭下载票据取文件，支持成绩表原生下载的 Windows 客户端可管理并查看下载记录。                        |

## 4. 后端

### 文件关系图

```mermaid
flowchart TD
  A["server.js · 挂载路由"] --> R["summaryRoutes.js · 四个成绩入口"]
  R -->|"校验课程权限"| X["access.js · 读取与写入权限"]
  R -->|"汇总、试算、保存"| S["summaryService.js · 课程成绩服务"]
  R -->|"用汇总结果生成 Excel"| W["workbook.js · 工作表与下载"]
  S -->|"读写数据"| D["db.js · 名单、提交和配置"]
  S -->|"校验权重与计算成绩"| G["gradeRules.js · 计算规则"]
```

**文件关系说明**

1. **权限**　四个入口均先验证教师身份和课程权限，其中保存配置要求课程写权限。
2. **汇总和导出**　两者共用 `courseSummary()`，按名单顺序计算三栏成绩。精简视图保留三栏成绩并返回空的作业单元格。导出时，路由将汇总结果交给 `workbook.js` 生成 Excel。
3. **试算和保存**　试算用本次拟议的设置算成绩。保存时独立核对比例、作业归属和权重合计，再在事务内写入课程占比、作业权重和期末标记。

### 常见文件和功能

| 归属         | 文件                                                                                                                                               | 方法或入口                                                                                 | 作用                                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| 007 所属     | [summaryRoutes.js](../../source/007-summary/server/summaryRoutes.js)                                                                               | `GET /api/courses/:id/summary`                                                             | 返回 `{ config, assignments, students }`。带 `?view=course-grades` 时保留三栏成绩，学生的 `cells` 为空对象。 |
| 007 所属     | [summaryRoutes.js](../../source/007-summary/server/summaryRoutes.js)                                                                               | `POST /api/courses/:id/grade-preview`                                                      | 只读试算或平均分配，返回配置、各项权重、合计和学生试算结果。                                                 |
| 007 所属     | [summaryRoutes.js](../../source/007-summary/server/summaryRoutes.js)                                                                               | `PUT /api/courses/:id/grade-config`                                                        | 要求课程写权限，保存后返回 `{ message, config }`。                                                           |
| 007 与共享层 | [summaryRoutes.js](../../source/007-summary/server/summaryRoutes.js)、[workbook.js](../../source/_shared/server/shared/files/workbook.js)          | `GET /api/courses/:id/summary/export`、`styledWorksheet()`、`sendWorkbook()`               | 复用汇总结果，按名单原序生成成绩汇总和成绩明细两张工作表。                                                 |
| 007 所属     | [summaryService.js](../../source/007-summary/server/summaryService.js)                                                                             | `courseSummaryData()`、`courseSummary()`、`previewCourseGrades()`、`saveGradeConfig()`     | 查找名单、作业快照、提交及缺交记录，计算三栏成绩并事务保存配置。                                             |
| `_shared`    | [gradeRules.js](../../source/_shared/server/shared/business/gradeRules.js)                                                                         | `dailyWeightSum()`、`previewGradeSettings()`、`computeScores()`                            | 校验权重，平均分配平时占比，将原始分折算为百分制并计算三栏成绩。                                             |
| `_shared`    | [access.js](../../source/_shared/server/shared/business/access.js)、[groupMembers.js](../../source/_shared/server/shared/business/groupMembers.js) | `courseAccess()`、`assignmentGroupMembersForAssignments()`                                 | 校验课程权限，读取作业成员快照。                                                                             |
| 006 教师批改 | [gradingApi.js](../../source/006-grading/server/gradingApi.js)、[gradingService.js](../../source/006-grading/server/gradingService.js)             | `GET /api/courses/:id/students/:sid/submissions`、`POST /api/assignments/:id/absence-zero` | 提供学生提交详情，校验主体、截止时间和提交记录后写入缺交记零。                                               |
| `_app`       | [server.js](../../source/_app/server/src/server.js)、[db.js](../../source/_app/server/src/database/db.js)                                          | `app.use()`、`db.prepare()`、`db.transaction()`                                            | 在 `/api` 下挂载路由，读写业务数据并提交成绩配置事务。                                                       |

## 5. 操作指南

### 1. 查看课程成绩汇总

**实现原理**　课程汇总按学生名单与作业顺序组织。个人作业按学生读取提交，小组作业按作业成员快照归入各成员。三栏课程成绩由服务端计算。

**实现方法**

1. 在课程详情选择「成绩汇总」。`load()` 请求课程汇总，校验配置、作业和学生记录后更新成绩表。输入学号或姓名可搜索名单，勾选「仅显示课程成绩」时请求精简视图。
2. 点击缩略图可看大图。点击分数、「待批改」或「已退回」时，`openWorkspace()` 从该单元格定位提交，查询指定学生与作业的详情。工作区保存后，`patchSavedRow()` 更新对应单元格，页面再请求试算。批改规则见 [006 教师批改](006-grading.md)。
3. 点击「未交」或「未安排」，在弹窗中确认记零。有作业小组的未交记录按整组确认，未安排到组的学生可单独确认。服务端要求已过该主体的有效截止时间。无截止时间的作业须先关闭。记零成功后重新加载汇总。

### 2. 配置成绩权重和试算

**实现原理**　作业百分制成绩为「原始分 ÷ 满分 × 100」。平时成绩为「已定分的正权重平时作业的百分制成绩 × 各项占比」之和，再除以已定分项的权重之和。待批改、已退回、未交或未安排的正权重平时作业先略过，已有分数时标为「暂算」。缺交确认记零后，以 0 分计入该项全部权重。期末作业定分且所需的平时作业全部定分后，按课程平时、期末占比合成总成绩。三栏计算保留中间精度，最后保留一位小数。

**实现方法**

1. 选择「期末作业」并填写「平时占比」。在「占比设置」中编辑各项占比，或点击「平均分配」。`previewNow()` 将期末作业编号、课程占比和各项权重发给试算接口。服务端按作业顺序分配平均值及 0.1 个百分点的余量。
2. 点击「返回核对」后核对成绩。例如平时占 60%，两项平时作业分别占 20% 和 40%，百分制成绩为 80 和 90，平时成绩显示 86.7。期末占 40%，期末待批改时总成绩待定，期末确认记 0 分时总成绩为 52.0，期末得到百分制 85 分时总成绩为 86.0。
3. 点击「保存设置」。`saveConfig()` 先校验期末作业及平时权重合计，再提交配置。更换期末作业时，原期末作业回到平时作业范围，须一并校验权重。已指定的期末作业须先更换，才能删除或取消「参与评分」。

### 3. 导入作业原始分与导出课程成绩表

导入模板由 GET /api/courses/:id/summary/import-template 生成。预检与确认分别使用 POST /api/courses/:id/summary/import-preview 和 POST /api/courses/:id/summary/import。预检凭证绑定课程、教师、文件内容和受影响评分的版本，提交时在事务中复核并调用既有评分逻辑。

**实现原理**　导出复用课程汇总的名单顺序与成绩计算规则，以已保存的配置生成 Excel。

**实现方法**

1. 点击「导出成绩表」。进行中课程有未保存设置时，`exportExcel()` 先校验并保存。保存成功后继续下载，失败则保留输入。归档课程直接使用已保存设置。
2. 汇总页使用与作业附件共用的 `useDownload()`。浏览器版向 `POST /api/downloads/ticket` 申请 `course-summary` 凭证，再交给浏览器下载。支持成绩表原生下载的 Windows 客户端直接调用 `GET /api/courses/:id/summary/export`，完成后可在「查看已下载」中按每条记录的实际路径选中文件；无法选中时打开原文件所在文件夹并提示。旧 Windows 客户端使用凭证下载。
3. 服务端在下载时核验教师的课程访问权限，两条入口调用同一个 `sendCourseSummary()`，按完整名单生成课程名加「-成绩汇总.xlsx」的文件。

## 6. 测试

在 `source/` 下运行 `source/007-summary/test/` 中的测试。

```powershell
node --test "007-summary/test/*.test.js"
```

### 1. 前端

| 测试文件                                                                                                                 | 测试内容                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| [汇总接口契约](../../source/007-summary/test/web-summary-contracts.test.js)                                              | 区分有效零分、未交、未安排和格式错误的已评分记录。                                               |
| [汇总加载失败与重试](../../source/007-summary/test/web-summary-error-shows-retry.test.js)                                | 异常响应显示重试入口，重试成功后恢复成绩表。                                                     |
| [汇总图片票据](../../source/007-summary/test/web-summary-preview-tickets.test.js)                                        | 分批签发并回填图片票据，复用有效缓存，防止旧响应覆盖。                                           |
| [平均分配精度](../../source/007-summary/test/web-twenty-items-split-one-percent.test.js)                                 | 20 项作业分配 1% 平时占比，每次按 0.1 个百分点分配并核对合计。                                   |
| [刷新保留权重草稿](../../source/007-summary/test/web-refresh-keeps-unsaved-weights.test.js)                              | 刷新汇总数据后保留未保存的占比草稿。                                                             |
| [占比校验、保存并发和导出顺序](../../source/007-summary/test/web-weight-mismatch-blocks-save-export-saves-first.test.js) | 导出前先保存设置。浏览器版申请下载凭证，Windows 版调用原生下载。保存期间继续修改时保留新的草稿。 |
| [配置保存失败](../../source/007-summary/test/web-config-save-failure-blocks-export.test.js)                              | 保存失败时中止导出，保留输入并恢复按钮。                                                         |
| [从成绩单元格进入批改](../../source/007-summary/test/web-cell-opens-workspace-and-updates-total.test.js)                 | 按学生和作业定位提交，保存评分后即时更新总成绩。                                                 |
| [批改工作区局部更新](../../source/007-summary/test/web-workspace-updates-row-in-place.test.js)                           | 局部写回成绩并前往下一份提交，保持当前汇总数据。                                                 |

### 2. 服务端

| 测试文件                                                                                                                                                                                                                                               | 测试内容                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| [成绩计算](../../source/007-summary/test/server-grade-calculation.test.js)                                                                                                                                                                             | 7 个用例覆盖满分折算、加权、小数权重、最终舍入、待批暂算、确认零分、草稿及无效项、期末占 100% 和空课程。 |
| [期末作业与缺交记零](../../source/007-summary/test/server-final-assignment-weights.test.js)                                                                                                                                                            | 更换期末后重新校验权重，拒绝取消期末或将期末占比设为零。小组未交与未安排学生分别确认记零。               |
| [试算与正式成绩规则](../../source/007-summary/test/server-grade-preview-matches-final-rules-without-computing-discarded.test.js)                                                                                                                       | 试算与同配置下正式规则一致，使用本次权重计算，不写入数据库。                                             |
| [汇总、重新评分与 Excel 导出](../../source/007-summary/test/server-grade-summary-config-validation-weighted-scores-regrade-export.test.js)                                                                                                             | 权重与期末作业校验、学生访问限制、成绩暂算与重新评分、按名单原序生成工作簿。                             |
| [原始分范围](../../source/007-summary/test/server-grading-input-validation-shares-inclusive-score-range-rejects.test.js)                                                                                                                               | 接受包含零分和满分的有效区间，拒绝空白及超范围输入。                                                     |
| [缺交标记合并](../../source/007-summary/test/server-absence-zero-merged-per-subject.test.js)                                                                                                                                                           | 按个人及小组主体将缺交标记合并为零分。                                                                   |
| [作业应交人数快照](../../source/007-summary/test/server-expected-count-snapshot-wins.test.js)                                                                                                                                                          | 存在应交人数快照时优先使用该值。                                                                         |
| [应交与提交数统计](../../source/007-summary/test/server-expected-count-versus-submission-count.test.js)                                                                                                                                                | 分别统计应交人数与提交数，验证测试账号的排除规则。                                                       |
| [测试账号统计口径](../../source/007-summary/test/server-test-accounts-excluded-from-expected-count.test.js)                                                                                                                                            | 测试账号不计入应交人数，核对其在筛选计数中的处理。                                                       |
| [分页整数与上限](../../source/007-summary/test/server-bounded-int-falls-back-and-clamps.test.js)、[业务常量](../../source/007-summary/test/server-constants-table-replaces-inline-limits.test.js)                                                      | 非法值回退、超限值截断，以及成对声明的分页默认值与上限。                                                 |
| [追加模式打包](../../source/007-summary/test/server-append-mode-keeps-every-uploaded-file-package-zip-contains-all.test.js)、[追加版本列表](../../source/007-summary/test/server-submissions-list-exposes-every-append-mode-file-first-latest.test.js) | 追加模式保留并打包各文件版本，列表按版本展示且可分别下载。                                               |
| [覆盖模式打包](../../source/007-summary/test/server-overwrite-mode-removes-replaced-physical-file-zip-contains-one.test.js)                                                                                                                            | 清理被替换的文件，ZIP 只包含可用的新版本。                                                               |
| [在线作答下载和打包](../../source/007-summary/test/server-online-content-submissions-listed-download-as-txt-package-as.test.js)                                                                                                                        | 旧版在线答案仍出现在提交列表，可下载为 TXT，也可包含在作业 ZIP 中。                                      |

共用批改流程和归档只读的覆盖见 [006 教师批改](006-grading.md#6-测试)。

---

[返回文档目录](../README.md)
