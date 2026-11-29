# 007 · 成绩汇总与导出

## 课程成绩计算与导出规则

教师在课程详情页打开「成绩汇总」，设置平时与期末占比、指定期末作业，并选择未交和未评作业的计入方式。系统按课程学生名单顺序汇总成绩，个人作业取学生本人的提交记录，小组作业按该作业的固定成员名单将小组成绩计入各成员。成绩表显示已发布或已关闭且启用「参与评分」的作业。

作业分数按满分折算为百分制，再计算平时、期末和总成绩，三栏均保留 1 位小数。教师可以从成绩单元格进入评分工作区，也可以下载整门课程的成绩汇总或单项作业的提交与评分明细。课程归档后，成绩仍可查阅和导出，成绩设置和批改操作进入只读状态。批改流程见 [006 教师批改](006-grading.md)。

## 1. 模块功能

1. **配置成绩权重和试算**：设置平时占比、期末作业和缺评计入方式，逐项填写或平均分配平时作业占比，查看试算结果后保存。
2. **查看课程成绩汇总**：按学号或姓名查找学生，查看个人和小组作业的提交状态、分数及平时、期末和总成绩，可从单元格打开图片预览或评分工作区。
3. **导出课程和作业成绩表**：从课程汇总页下载全班成绩与计算说明，或从提交管理页下载单项作业的提交和评分明细。

## 2. 界面设计

### 1.页面状态与显示规则

以教师打开进行中课程的「成绩汇总」为例。上方工具栏设置期末作业、平时占比和缺评方式，

第二行提供学生搜索、「仅显示课程成绩」、保存和导出。表格用交替底色和横向分隔线区分学生行。左侧固定学号与姓名，中间逐列显示作业及占比，右侧固定平时、期末和总成绩。

[![课程成绩汇总页，显示设置栏、作业成绩矩阵和三栏课程成绩](../assets/screenshots/grading-summary.png)](../assets/screenshots/grading-summary.png)

### 查看课程成绩

可用学号或姓名缩小显示范围。默认显示作业明细，表头用「期末」或「占比」标记作业在计算中的用途。勾选「仅显示课程成绩」后，表格只保留学号、姓名、平时成绩、期末成绩和总成绩，取消勾选后恢复作业列。

| 作业状态           | 成绩单元格显示                                           |
| ------------------ | -------------------------------------------------------- |
| 待批改             | 显示「评分」入口和「待批改」                             |
| 已评分             | 显示「查看评分」和该作业的原始分数，迟交记录带「迟」标记 |
| 已退回             | 显示「查看退回作业」和「等待学生修改」                   |
| 未交               | 显示「未交」                                             |
| 小组作业未分配到组 | 显示「未安排」                                           |

单元格有缩略图时可点击放大。有提交记录时，点击评分或查看入口可进入评分工作区，查阅答案和源文件。保存评分后，汇总页更新对应记录并重新试算。

### 2. 配置成绩权重

教师填写「平时占比」，页面同步显示剩余的期末占比。「期末作业」可从本课程已发布且参与评分的作业中选择。平时成绩的缺评方式有「未交、未评均按 0 分计入」和「未评不计入，未交按 0 分计入」两项。按第二种方式，已交待批改和已退回的作业暂不计入，未交和未安排仍按 0 分计入。

[![成绩占比设置对话框，显示每项平时作业的满分、占比和合计](../assets/screenshots/grading-settings.png)](../assets/screenshots/grading-settings.png)

点击「占比设置」，按每项作业占**课程总成绩**的百分比填写。占比为 0 的作业从成绩计算中略过。可点击「平均分配」，由系统把平时占比分配给已发布的平时作业。点击「完成」关闭对话框，在主页面核对试算值，再点「保存设置」。

| 当前状态             | 页面显示与可用操作                                           |
| -------------------- | ------------------------------------------------------------ |
| 已有保存设置         | 按保存的配置显示成绩，可搜索学生、切换课程成绩视图并导出     |
| 设置已修改           | 显示未保存提示，三栏成绩随当前设置更新为试算值。占比合计符合要求后可保存 |
| 平时作业占比合计有误 | 占比对话框提示当前合计与要求的平时占比，「保存设置」不可用   |
| 试算失败             | 显示错误及「重试预览」，保留本次输入                         |
| 尚无期末分数         | 未指定期末作业或学生尚无有效期末分数时，期末栏显示「—」。平时或期末只有一项有分数时，总成绩取该项，两项均无分数时显示「—」 |
| 课程已归档           | 评分工作区只读，成绩设置控件禁用，仍可筛选、查看并按已保存的设置导出 |

### 3. 导出课程和作业成绩表

| 导出范围 | 按钮位置 | Excel 内容 |
| --- | --- | --- |
| 整门课程 | 「成绩汇总」页右上方，与「保存设置」并列 | `课程名-成绩汇总.xlsx` 包含「成绩汇总」「计算说明」两个工作表。成绩表按课程名单原顺序列出姓名、学号和三栏成绩，计算说明列出占比与计入规则 |
| 单项作业 | 作业的提交管理页右上方，位于「一键下载全部作业」左侧 | `作业名-成绩表.xlsx` 包含小组、学号、姓名、提交状态、提交时间、是否超时、成绩和评语。小组作业按成员逐行导出，也列出未安排进组的学生 |

课程导出时若有未保存的设置，系统会先校验并保存，通过后再生成 Excel。课程导出包含完整名单，页面搜索只筛选当前显示的行。单项作业的入口见下图。

[![提交管理页右上方的单项作业「导出成绩表」按钮](../assets/screenshots/006-submission-list.png)](../assets/screenshots/006-submission-list.png)

## 3. 前端有哪些文件

课程成绩页组合规则设置、名单成绩表和批改入口。单作业 Excel 从教师提交管理页发起。

### 文件关系图

```mermaid
flowchart TD
  S["CourseSummary.vue · 成绩汇总"] --> G["CourseGradeSettings.vue / useGradeSettings.js · 配置和试算"]
  S --> T["CourseGradeTable.vue · 名单成绩矩阵"]
  S --> C["useCourseSummary.js · 加载、保存和课程 Excel"]
  T --> W["useSummaryWorkspace.js · 定位提交并准备预览"]
  W -->|"打开工作区"| B["006 Grading · GradeWorkspace.vue"]
  B -->|"保存后更新单元格并试算"| S
  A["006 Grading · AssignmentSubmissions.vue"] --> E["useAssignmentDownloads.js · 导出单作业 Excel"]
```

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| CourseSummary.vue | 组合权重设置、学生成绩表、共用评分工作区、看图和下载，把操作转交各行为逻辑。 |
| CourseGradeSettings.vue | 展示平时占比、期末作业、缺评方式和权重对话框，提供平均分配、保存与导出按钮。 |
| CourseGradeTable.vue | 按名单显示各作业状态/分数、平时/期末/总成绩及预览，提供查看评分入口。 |
| useCourseSummary.js | 加载名单成绩、保留未保存设置、筛选显示、保存配置、导出前先保存、评分后刷新。 |
| useGradeSettings.js | 维护已保存设置和草稿，防抖调用后端试算/平均分配，忽略旧响应，失败可重试。 |
| useSummaryPreviews.js | 去重分批申请票据、缓存期限、写回单元格图片，课程切换时使旧票据结果失效。 |
| useSummaryWorkspace.js | 由学生×作业单元格定位具体提交，读取详细答案，准备预览，评分后修补行与汇总。 |
| contracts.js | 由 useCourseSummary.js 调用 validateCourseSummary()，检查汇总配置、作业和学生单元格。 |
| GradeWorkspace.vue（006） | 接收 Summary 定位的提交，评分或退回后通知课程成绩页更新。 |
| useAssignmentDownloads.js（006） | 提供提交管理页的 exportAssignmentGrades() 入口，请求单作业 Excel。 |
| apiRequest.js | 发送请求、附带登录凭证，接收结果并处理登录失效。 |

### 前端接口契约

- 试算和汇总分别走 `grade-preview` 和 `summary`，前端用当前课程及输入快照核对响应后再更新界面。

## 4. 后端有哪些文件

后端负责课程成绩汇总、配置试算与保存，以及课程和单作业 Excel 输出。

### 文件关系图

```mermaid
flowchart TD
  I["server.js · 分发请求"] --> S["summaryRoutes.js · 汇总、配置及课程 Excel"]
  I --> E["exportRoutes.js · 单作业 Excel"]
  S --> SS["summaryService.js · 读取名单和提交、计算汇总"]
  SS --> G["gradeRules.js · 配置及成绩计算"]
  SS --> D["db.js · 读取与保存配置"]
  E --> Q["submissionQueries.js · 读取教师提交行"]
  S --> W["workbook.js · 生成 Excel"]
  E --> W
```

### 文件职责对照

| 文件名 | 主要实现的功能 |
| --- | --- |
| summaryRoutes.js | 汇总读取、只读试算、保存占比权重和汇总 Excel 输出，执行教师/课程授权。 |
| summaryService.js | 按 `counts_toward_grade = 1` 读取作业，再映射个人/小组提交和未交标记。汇总、试算与课程导出共享该范围，保存配置时也校验期末作业和权重归属。 |
| exportRoutes.js | 按个人或小组展开成员生成作业成绩明细，补未安排学生，输出 Excel。 |
| workbook.js | 创建 ExcelJS 工作簿、设置表头/样式，安全命名并发送下载响应。 |
| gradeRules.js | 校验分数与权重、平均分配权重、折算百分制、计算平时/期末/总成绩和舍入结果。 |
| server.js | 接收请求并分发给对应模块，把处理结果返回前端。 |
| db.js | 提供数据库连接，支持业务记录的读取和更新。 |
| access.js | 检查课程或作业的访问与写入权限，识别个人或小组主体。 |
| submissionQueries.js | 提供个人或小组提交、教师行及学生明细查询，供批改和导出复用。 |

### 后端接口契约

- `GET /api/courses/:id/summary` 返回 `{ config, assignments, students }`。勾选「仅显示课程成绩」时发送 `?view=course-grades`，每名学生仍有三栏成绩，作业单元格返回空对象。`POST /api/courses/:id/grade-preview` 返回试算结果。`PUT /api/courses/:id/grade-config` 成功返回 `{ message, config }`。
- `GET /api/courses/:id/summary/export` 下载课程成绩汇总表，`GET /api/assignments/:id/export` 下载单作业成绩明细。

## 5. 一次操作怎样经过这些文件

### 配置成绩权重和试算

1. **CourseGradeSettings.vue** 收集设置，**useGradeSettings.js** 保留未保存草稿，防抖发送试算；平均分配也请求服务端。**summaryRoutes.js** 调用 **summaryService.js** 和 **gradeRules.js** 只读计算，不写库。 试算提交 `daily_ratio`、`final_ratio`、`final_assignment_id` 与 `weights` 等设置。保存用 `PUT /api/courses/:id/grade-config`，返回 `{ message, config }`，比重或配置不合法时返回 `400`。
2. 平时、期末占比均为 0—100，按一位小数校验合计为 100；期末作业须属于本课程、已发布或已关闭，并参与评分。参与评分的非草稿、非期末作业权重合计须等于平时占比，未提交的新权重沿用库中值。若在 004 关闭已选期末作业的「参与评分」，其期末标记会清除。平时权重合计变化后，教师可在此重新分配权重。
3. **useGradeSettings.js** 核对课程、输入快照和请求序号后回填结果，失败保留草稿并支持重试。**useCourseSummary.js** 保存时再次校验，后端在事务中写入课程配置、作业权重和期末标记。
4. 归档课程可以读取和导出，但保存配置需要课程写权限。试算成功不等于设置已保存，保存失败时保留输入。

```mermaid
flowchart TD
  N1["CourseGradeSettings.vue → useGradeSettings.js：修改设置"]
  N2["apiRequest.js → summaryRoutes.js：请求试算或平均分配"]
  N3["summaryService.js / gradeRules.js：只读计算"]
  N4["核对当前输入后显示试算 → 教师保存"]
  N5["useCourseSummary.js → summaryRoutes.js：校验并事务保存配置"]
  N1 -->|"POST /api/courses/:id/grade-preview"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"PUT grade-config"| N5
```

### 查看课程成绩汇总

1. **CourseSummary.vue** 通过 **useCourseSummary.js** 读取汇总，后端 **summaryRoutes.js → summaryService.js** 按名单原序组织学生，并只读取参与评分的作业。小组成绩映射到当前名单中的快照成员，**contracts.js** 检查返回结构。 接口返回 `{ config, assignments, students }`，无权访问或响应校验失败时显示加载错误。
2. **gradeRules.js** 将作业得分除以满分再乘 100，平时成绩取参与作业的加权平均。草稿、非正权重及无效满分不参与；分母为零时为空。
3. 缺评按零分模式把未交、未安排、已交未评和已退回都纳入权重；跳过未评模式只跳过已交未评和已退回，未交和未安排仍按零分。期末取指定作业已评分的百分制成绩。
4. 平时和期末都有值时按课程占比合成总成绩；只有一项有值时采用该项，均无值时为空。计算保留未舍入值，展示一位小数。
5. **CourseGradeTable.vue** 显示矩阵并可进入工作区。当前汇总中，没有对应分组提交单元格时使用未安排占位，包括已分组但该组尚无提交；独立未交记零标记只合并到没有已有单元格的位置。
6. 从成绩单元格打开批改时，**useSummaryWorkspace.js** 定位提交并读取详细答案，**useSummaryPreviews.js** 准备图片票据。**GradeWorkspace.vue** 保存后，**CourseSummary.vue** 更新对应学生的单元格并重新试算。批改步骤见 [006 教师批改](006-grading.md)。

```mermaid
flowchart TD
  N1["CourseSummary.vue → useCourseSummary.js：读取课程汇总"]
  N2["apiRequest.js → server.js → summaryRoutes.js"]
  N3["summaryService.js：按名单映射个人、小组和未交记录"]
  N4["gradeRules.js：折算分数并计算平时、期末和总成绩"]
  N5["contracts.js 校验 → CourseGradeTable.vue 显示矩阵"]
  N1 -->|"GET /api/courses/:id/summary"| N2
  N2 --> N3
  N3 --> N4
  N4 -->|"config、assignments、students"| N5
```

### 导出课程和作业成绩表

1. 课程导出由 **useCourseSummary.js** 发起：非只读状态下若有未保存设置，先保存成功再导出，保存失败就停止。归档课程直接按已保存配置导出。
2. **summaryRoutes.js** 从数据库重算汇总，使用 **workbook.js** 生成“成绩汇总”和“计算说明”工作表，保留名单顺序，按课程汇总的同一作业范围导出，读取时省略预览图。
3. 单作业导出由 **useAssignmentDownloads.js** 请求 **exportRoutes.js**，按个人或小组展开成员行，并补充未安排学生。单作业导出通过 `listAssignmentRows()` 查询提交行，独立未交记零标记不并入明细。
4. 工作簿通过 **workbook.js** 设置表头、安全文件名并发送；页面显示下载或失败结果。 课程和单作业接口均返回 Excel 附件。作业不存在时返回 `404`，页面显示下载失败原因。

```mermaid
flowchart TD
  N1["课程汇总或单作业页面：点击导出"]
  N2["课程汇总有未保存设置时 → useCourseSummary.js 先保存"]
  N3["summaryRoutes.js 或 exportRoutes.js：读取数据库结果"]
  N4["summaryService.js 或教师提交查询 → workbook.js 生成 Excel"]
  N5["页面下载成绩表或显示失败原因"]
  N1 --> N2
  N2 -->|"GET 课程或作业导出"| N3
  N3 --> N4
  N4 -->|"Excel 文件"| N5
```

## 6. 想改功能，先看哪个文件

| 想改的内容 | 先看这些文件 |
| --- | --- |
| 配置成绩权重和试算的界面、规则或处理过程 | CourseGradeSettings.vue、useGradeSettings.js、useCourseSummary.js；summaryRoutes.js、summaryService.js、gradeRules.js |
| 查看课程成绩汇总的界面、规则或处理过程 | CourseSummary.vue、CourseGradeTable.vue、useCourseSummary.js、contracts.js；summaryService.js、gradeRules.js |
| 导出课程和作业成绩表的界面、规则或处理过程 | useCourseSummary.js、useAssignmentDownloads.js；summaryRoutes.js、exportRoutes.js、workbook.js |

---

[返回文档目录](../README.md)
