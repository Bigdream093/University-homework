# 000 项目架构

业务源码位于 source/，用户帮助位于 docs/help/，发布配置和部署工具位于 release/deploy/。

## 2.0.1 功能与验收索引

| 场景 | 规格与联动规则 |
| --- | --- |
| 登录与进入课程 | [账号](001-Identity.md)按角色进入课程。[课程](002-Courses.md)的用途决定通知和资料是否可见，分组开关独立控制[小组](003-Groups.md)入口。切换用途保留原有记录。 |
| 发布与提交 | [作业](004-assignments.md)记录本次分组名单和提交要求。[学生提交](005-submissions.md)分别处理本机草稿、未完成上传和已提交但未收到回执的情况。 |
| 批改与汇总 | [批改](006-grading.md)支持优秀作业筛选、选中下载和退回重交。[成绩汇总](007-summary.md)支持导入、试算和导出，指定的期末作业只在期末成绩栏显示一次。 |
| 课程消息与文件 | [通知](008-notices.md)按修订版本记录阅读状态。[资料](009-materials.md)区分教师查看的下载统计与师生各自的本机下载记录。 |
| 交付与帮助 | [部署](010-deploy.md)说明 NAS、Windows 和浏览器入口的更新范围。[帮助](011-help.md)说明登录帮助、学生手册与截图的维护方式。 |

在 `source/` 下运行 `npm test` 检查源码和发布工具，运行 `npm run test:core` 覆盖核心流程。课程用途切换和期末列另见 [课程用途测试](../../source/_app/test/browser/course-purpose.spec.mjs)与[期末列测试](../../source/_app/test/browser/summary-final-column.spec.mjs)。Windows 安装和 NAS 恢复需按[验收清单](../../source/_app/test/README.md)单独验证。

## 页面宽度与表格

普通页面最大宽度为 1180px。教师端的学生名单、分组、成绩汇总、提交管理、待批改及师生资料页在页面根节点使用 `data-page`，由 [global.css](../../source/_shared/web/shared/ui/styles/global.css) 将外层容器上限调至 1800px。桌面端左右各留 18px，800px 及以下各留 12px。

业务表格统一表头底色、单元格间距和行高。长文本列分配剩余宽度，操作列保留按钮空间。内容放不下时在表内滚动，弹窗表格受弹窗宽度限制。

## 业务模块

| 模块 | 前端 | 后端 | 测试 |
| --- | --- | --- | --- |
| 001-identity | [web](../../source/001-identity/web/) | [server](../../source/001-identity/server/) | [test](../../source/001-identity/test/) |
| 002-courses | [web](../../source/002-courses/web/) | [server](../../source/002-courses/server/) | [test](../../source/002-courses/test/) |
| 003-groups | [web](../../source/003-groups/web/) | [server](../../source/003-groups/server/) | [test](../../source/003-groups/test/) |
| 004-assignments | [web](../../source/004-assignments/web/) | [server](../../source/004-assignments/server/) | [test](../../source/004-assignments/test/) |
| 005-submissions | [web](../../source/005-submissions/web/) | [server](../../source/005-submissions/server/) | [test](../../source/005-submissions/test/) |
| 006-grading | [web](../../source/006-grading/web/) | [server](../../source/006-grading/server/) | [test](../../source/006-grading/test/) |
| 007-summary | [web](../../source/007-summary/web/) | [server](../../source/007-summary/server/) | [test](../../source/007-summary/test/) |
| 008-notices | [web](../../source/008-notices/web/) | [server](../../source/008-notices/server/) | [test](../../source/008-notices/test/) |
| 009-materials | [web](../../source/009-materials/web/) | [server](../../source/009-materials/server/) | [test](../../source/009-materials/test/) |

师生课程综合页位于 [_shared/web/pages](../../source/_shared/web/pages/)。共用组件、文件处理和业务规则位于 [_shared/web/shared](../../source/_shared/web/shared/) 和 [_shared/server/shared](../../source/_shared/server/shared/)。

## 运行入口

| 文件 | 职责 |
| --- | --- |
| [main.js](../../source/_app/web/src/main.js) | 加载客户端配置并挂载 Vue 应用 |
| [page-routes.js](../../source/_app/web/src/page-routes.js) | 注册页面路由和登录状态检查 |
| [theme.css](../../source/_shared/web/shared/ui/styles/theme.css) | 定义 Web、桌面连接设置和独立浏览器入口共用的主题颜色 |
| [element-theme.css](../../source/_shared/web/shared/ui/styles/element-theme.css) | 将主题颜色映射到 Element Plus 的组件、状态、弹窗和焦点 |
| [global.css](../../source/_shared/web/shared/ui/styles/global.css) | 应用顶栏、课程卡片、登录、拖放与其他通用界面样式 |
| [server.js](../../source/_app/server/src/server.js) | 装配 Express API、按请求媒体类型设置解析入口、后台维护与 Web 静态文件服务 |
| [responseViews.js](../../source/_shared/server/shared/business/responseViews.js) | 各业务读取入口显式调用的纯响应转换，统一作业题目、提交答案、展示文件名和描述摘要 |
| [database/](../../source/_app/server/src/database/) | SQLite 初始化、结构和数据迁移 |
| [help/](../help/) | 帮助页、手册章节索引和正文 |
| [测试命令](../../source/README.md) | 模块测试分布与启动方式 |
| [浏览器测试](../../source/_app/test/browser/README.md) | 跨模块端到端验证 |
| [010 部署实现](010-deploy.md) · [部署操作手册](../../release/deploy/README.md) | NAS 源码构建、离线安装、运行维护及桌面交付 |

## 界面设计

登录页、师生课程页和独立入口统一显示「课程助手」和副标题「课程与作业管理」。图标以靛蓝底、白色叠放作业卡和绿色勾选组成，小尺寸使用同一图形。

![课程助手顶栏的新图标、名称及导航](../assets/screenshots/000-course-assistant-brand.png)

| 用途 | 色值 | 应用 |
| --- | --- | --- |
| 品牌主色 | `#2854B5` | 主操作、选中项、链接、键盘焦点 |
| 页面底 / 卡片 | `#F5F7FB` / `#FFFFFF` | 页面背景、卡片、表格和对话框 |
| 正文 | `#192B44` | 标题、正文和成绩数字 |
| 成功 / 信息 | `#166347` / `#245587` | 已批改或操作成功 / 已提交待批改或通知更新 |
| 警告 / 危险 | `#805000` / `#A32C38` | 临期或退回待处理 / 超期、失败或删除 |

## 全文件职责索引

文件职责见各模块文档。以下路径相对于仓库根目录。

### 001-identity

- [source/001-identity/server/authRoutes.js](../../source/001-identity/server/authRoutes.js)
- [source/001-identity/web/ChangePasswordView.vue](../../source/001-identity/web/ChangePasswordView.vue)
- [source/001-identity/web/LoginView.vue](../../source/001-identity/web/LoginView.vue)

### 002-courses

- [source/002-courses/server/archive.js](../../source/002-courses/server/archive.js)
- [source/002-courses/server/copyCourse.js](../../source/002-courses/server/copyCourse.js)
- [source/002-courses/server/courseApi.js](../../source/002-courses/server/courseApi.js)
- [source/002-courses/server/courseCopyApi.js](../../source/002-courses/server/courseCopyApi.js)
- [source/002-courses/server/deletion.js](../../source/002-courses/server/deletion.js)
- [source/002-courses/server/members/accounts.js](../../source/002-courses/server/members/accounts.js)
- [source/002-courses/server/members/deletion.js](../../source/002-courses/server/members/deletion.js)
- [source/002-courses/server/members/import.js](../../source/002-courses/server/members/import.js)
- [source/002-courses/server/members/queries.js](../../source/002-courses/server/members/queries.js)
- [source/002-courses/server/members/studentApi.js](../../source/002-courses/server/members/studentApi.js)
- [source/002-courses/server/queries.js](../../source/002-courses/server/queries.js)
- [source/002-courses/web/StuCourses.vue](../../source/002-courses/web/StuCourses.vue)
- [source/002-courses/web/TchCourses.vue](../../source/002-courses/web/TchCourses.vue)
- [source/002-courses/web/members/CourseStuManage.vue](../../source/002-courses/web/members/CourseStuManage.vue)

### 003-groups

- [source/003-groups/server/courseGroups.js](../../source/003-groups/server/courseGroups.js)
- [source/003-groups/server/formation.js](../../source/003-groups/server/formation.js)
- [source/003-groups/server/groupApi.js](../../source/003-groups/server/groupApi.js)
- [source/003-groups/web/CourseGroups.vue](../../source/003-groups/web/CourseGroups.vue)
- [source/003-groups/web/GroupFormation.vue](../../source/003-groups/web/GroupFormation.vue)

### 004-assignments

- [source/004-assignments/server/assignmentApi.js](../../source/004-assignments/server/assignmentApi.js)
- [source/004-assignments/server/assignmentList.js](../../source/004-assignments/server/assignmentList.js)
- [source/004-assignments/server/assignmentWrites.js](../../source/004-assignments/server/assignmentWrites.js)
- [source/004-assignments/server/extensions/extensionApi.js](../../source/004-assignments/server/extensions/extensionApi.js)
- [source/004-assignments/server/groupSnapshots.js](../../source/004-assignments/server/groupSnapshots.js)
- [source/004-assignments/web/CourseAssignmentForm.vue](../../source/004-assignments/web/CourseAssignmentForm.vue)
- [source/004-assignments/web/CourseAssignmentsPanel.vue](../../source/004-assignments/web/CourseAssignmentsPanel.vue)
- [source/004-assignments/web/assignmentForm.js](../../source/004-assignments/web/assignmentForm.js)
- [source/004-assignments/web/requiredQuestionId.js](../../source/004-assignments/web/requiredQuestionId.js)

### 005-submissions

- [source/005-submissions/server/submissionApi.js](../../source/005-submissions/server/submissionApi.js)
- [source/005-submissions/web/StudentSubmit.vue](../../source/005-submissions/web/StudentSubmit.vue)
- [source/005-submissions/web/behaviors/useSubmitDraft.js](../../source/005-submissions/web/behaviors/useSubmitDraft.js)
- [source/005-submissions/web/behaviors/useSubmitFlow.js](../../source/005-submissions/web/behaviors/useSubmitFlow.js)
- [source/005-submissions/web/behaviors/useSubmitGuard.js](../../source/005-submissions/web/behaviors/useSubmitGuard.js)
- [source/005-submissions/web/behaviors/useSubmitPage.js](../../source/005-submissions/web/behaviors/useSubmitPage.js)
- [source/005-submissions/web/behaviors/useSubmitPolicy.js](../../source/005-submissions/web/behaviors/useSubmitPolicy.js)
- [source/005-submissions/web/components/StudentSubmissionEditor.vue](../../source/005-submissions/web/components/StudentSubmissionEditor.vue)
- [source/005-submissions/web/components/StudentSubmissionReceipt.vue](../../source/005-submissions/web/components/StudentSubmissionReceipt.vue)
- [source/005-submissions/web/components/StudentSubmissionStatus.vue](../../source/005-submissions/web/components/StudentSubmissionStatus.vue)
- [source/005-submissions/web/components/SubmissionRecords.vue](../../source/005-submissions/web/components/SubmissionRecords.vue)
- [source/005-submissions/web/responseChecks.js](../../source/005-submissions/web/responseChecks.js)
- [source/005-submissions/web/submitRules.js](../../source/005-submissions/web/submitRules.js)

### 006-grading

- [source/006-grading/server/gradingApi.js](../../source/006-grading/server/gradingApi.js)
- [source/006-grading/server/gradingService.js](../../source/006-grading/server/gradingService.js)
- [source/006-grading/web/AssignmentSubmissions.vue](../../source/006-grading/web/AssignmentSubmissions.vue)
- [source/006-grading/web/ReviewInbox.vue](../../source/006-grading/web/ReviewInbox.vue)
- [source/006-grading/web/behaviors/useAssignmentDownloads.js](../../source/006-grading/web/behaviors/useAssignmentDownloads.js)
- [source/006-grading/web/behaviors/useSubmissionList.js](../../source/006-grading/web/behaviors/useSubmissionList.js)
- [source/006-grading/web/components/GradeWorkspace.vue](../../source/006-grading/web/components/GradeWorkspace.vue)
- [source/006-grading/web/components/SubmissionTable.vue](../../source/006-grading/web/components/SubmissionTable.vue)
- [source/006-grading/web/components/SubmissionThumbnail.vue](../../source/006-grading/web/components/SubmissionThumbnail.vue)
- [source/006-grading/web/contracts.js](../../source/006-grading/web/contracts.js)
- [source/006-grading/web/gradingApi.js](../../source/006-grading/web/gradingApi.js)
- [source/006-grading/web/listContract.js](../../source/006-grading/web/listContract.js)

### 007-summary

- [source/007-summary/server/stats.js](../../source/007-summary/server/stats.js)
- [source/007-summary/server/summaryRoutes.js](../../source/007-summary/server/summaryRoutes.js)
- [source/007-summary/server/summaryService.js](../../source/007-summary/server/summaryService.js)
- [source/_shared/server/shared/files/workbook.js](../../source/_shared/server/shared/files/workbook.js)
- [source/007-summary/web/behaviors/useCourseSummary.js](../../source/007-summary/web/behaviors/useCourseSummary.js)
- [source/007-summary/web/behaviors/useGradeSettings.js](../../source/007-summary/web/behaviors/useGradeSettings.js)
- [source/007-summary/web/behaviors/useSummaryPreviews.js](../../source/007-summary/web/behaviors/useSummaryPreviews.js)
- [source/007-summary/web/behaviors/useSummaryWorkspace.js](../../source/007-summary/web/behaviors/useSummaryWorkspace.js)
- [source/007-summary/web/components/CourseGradeSettings.vue](../../source/007-summary/web/components/CourseGradeSettings.vue)
- [source/007-summary/web/components/CourseGradeTable.vue](../../source/007-summary/web/components/CourseGradeTable.vue)
- [source/007-summary/web/components/CourseSummary.vue](../../source/007-summary/web/components/CourseSummary.vue)

### 008-notices

- [source/008-notices/server/routes.js](../../source/008-notices/server/routes.js)
- [source/008-notices/server/service.js](../../source/008-notices/server/service.js)
- [source/008-notices/web/CourseNotices.vue](../../source/008-notices/web/CourseNotices.vue)

### 009-materials

- [source/009-materials/server/routes.js](../../source/009-materials/server/routes.js)
- [source/009-materials/web/CourseMaterials.vue](../../source/009-materials/web/CourseMaterials.vue)
- [source/009-materials/web/downloads.js](../../source/009-materials/web/downloads.js)

### _shared

- [source/_shared/server/shared/base/attemptLimiter.js](../../source/_shared/server/shared/base/attemptLimiter.js)
- [source/_shared/server/shared/base/content.js](../../source/_shared/server/shared/base/content.js)
- [source/_shared/server/shared/base/csp.js](../../source/_shared/server/shared/base/csp.js)
- [source/_shared/server/shared/base/errorMiddleware.js](../../source/_shared/server/shared/base/errorMiddleware.js)
- [source/_shared/server/shared/base/httpError.js](../../source/_shared/server/shared/base/httpError.js)
- [source/_shared/server/shared/base/httpResponses.js](../../source/_shared/server/shared/base/httpResponses.js)
- [source/_shared/server/shared/base/limits.js](../../source/_shared/server/shared/base/limits.js)
- [source/_shared/server/shared/base/numbers.js](../../source/_shared/server/shared/base/numbers.js)
- [source/_shared/server/shared/base/requireAuth.js](../../source/_shared/server/shared/base/requireAuth.js)
- [source/_shared/server/shared/base/roles.js](../../source/_shared/server/shared/base/roles.js)
- [source/_shared/server/shared/base/ticketUser.js](../../source/_shared/server/shared/base/ticketUser.js)
- [source/_shared/server/shared/base/time.js](../../source/_shared/server/shared/base/time.js)
- [source/_shared/server/shared/business/access.js](../../source/_shared/server/shared/business/access.js)
- [source/_shared/server/shared/business/assignmentDeadlines.js](../../source/_shared/server/shared/business/assignmentDeadlines.js)
- [source/_shared/server/shared/business/assignmentDeletion.js](../../source/_shared/server/shared/business/assignmentDeletion.js)
- [source/_shared/server/shared/business/assignmentDetail.js](../../source/_shared/server/shared/business/assignmentDetail.js)
- [source/_shared/server/shared/business/contentOrder.js](../../source/_shared/server/shared/business/contentOrder.js)
- [source/_shared/server/shared/business/gradeRules.js](../../source/_shared/server/shared/business/gradeRules.js)
- [source/_shared/server/shared/business/groupMembers.js](../../source/_shared/server/shared/business/groupMembers.js)
- [source/_shared/server/shared/business/materials/files.js](../../source/_shared/server/shared/business/materials/files.js)
- [source/_shared/server/shared/business/materials/service.js](../../source/_shared/server/shared/business/materials/service.js)
- [source/_shared/server/shared/business/memberRules.js](../../source/_shared/server/shared/business/memberRules.js)
- [source/_shared/server/shared/business/submissions/requiredAnswers.js](../../source/_shared/server/shared/business/submissions/requiredAnswers.js)
- [source/_shared/server/shared/business/submissions/submissionFiles.js](../../source/_shared/server/shared/business/submissions/submissionFiles.js)
- [source/_shared/server/shared/business/submissions/submissionQueries.js](../../source/_shared/server/shared/business/submissions/submissionQueries.js)
- [source/_shared/server/shared/business/submissions/submissionSave.js](../../source/_shared/server/shared/business/submissions/submissionSave.js)
- [source/_shared/server/shared/business/submissions/submissionTables.js](../../source/_shared/server/shared/business/submissions/submissionTables.js)
- [source/_shared/server/shared/business/submissions/submitPermissions.js](../../source/_shared/server/shared/business/submissions/submitPermissions.js)
- [source/_shared/server/shared/files/download/downloadApi.js](../../source/_shared/server/shared/files/download/downloadApi.js)
- [source/_shared/server/shared/files/download/packageApi.js](../../source/_shared/server/shared/files/download/packageApi.js)
- [source/_shared/server/shared/files/download/packageService.js](../../source/_shared/server/shared/files/download/packageService.js)
- [source/_shared/server/shared/files/download/zipStream.js](../../source/_shared/server/shared/files/download/zipStream.js)
- [source/_shared/server/shared/files/editor/access.js](../../source/_shared/server/shared/files/editor/access.js)
- [source/_shared/server/shared/files/editor/routes.js](../../source/_shared/server/shared/files/editor/routes.js)
- [source/_shared/server/shared/files/fileRules.js](../../source/_shared/server/shared/files/fileRules.js)
- [source/_shared/server/shared/files/preview/imageValidation.js](../../source/_shared/server/shared/files/preview/imageValidation.js)
- [source/_shared/server/shared/files/preview/previewApi.js](../../source/_shared/server/shared/files/preview/previewApi.js)
- [source/_shared/server/shared/files/preview/service.js](../../source/_shared/server/shared/files/preview/service.js)
- [source/_shared/server/shared/files/storage/filename.js](../../source/_shared/server/shared/files/storage/filename.js)
- [source/_shared/server/shared/files/storage/paths.js](../../source/_shared/server/shared/files/storage/paths.js)
- [source/_shared/server/shared/files/storage/service.js](../../source/_shared/server/shared/files/storage/service.js)
- [source/_shared/server/shared/files/storage/stagedFiles.js](../../source/_shared/server/shared/files/storage/stagedFiles.js)
- [source/_shared/server/shared/files/upload/multipartUpload.js](../../source/_shared/server/shared/files/upload/multipartUpload.js)
- [source/_shared/server/shared/files/upload/requestTracking.js](../../source/_shared/server/shared/files/upload/requestTracking.js)
- [source/_shared/server/shared/files/upload/uploadSessionApi.js](../../source/_shared/server/shared/files/upload/uploadSessionApi.js)
- [source/_shared/server/shared/files/upload/uploadSessions.js](../../source/_shared/server/shared/files/upload/uploadSessions.js)
- [source/_shared/server/shared/files/upload/uploadStream.js](../../source/_shared/server/shared/files/upload/uploadStream.js)
- [source/_shared/web/pages/StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue)
- [source/_shared/web/pages/TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue)
- [source/_shared/web/shared/base/api/apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js)
- [source/_shared/web/shared/base/api/validation.js](../../source/_shared/web/shared/base/api/validation.js)
- [source/_shared/web/shared/base/draft/draftStorage.js](../../source/_shared/web/shared/base/draft/draftStorage.js)
- [source/_shared/web/shared/base/session/userSession.js](../../source/_shared/web/shared/base/session/userSession.js)
- [source/_shared/web/shared/base/time/deadline.js](../../source/_shared/web/shared/base/time/deadline.js)
- [source/_shared/web/shared/base/time/parseChinaTime.js](../../source/_shared/web/shared/base/time/parseChinaTime.js)
- [source/_shared/web/shared/base/time/useServerClock.js](../../source/_shared/web/shared/base/time/useServerClock.js)
- [source/_shared/web/shared/business/deadlines/ExtensionsPanel.vue](../../source/_shared/web/shared/business/deadlines/ExtensionsPanel.vue)
- [source/_shared/web/shared/business/deadlines/StudentDeadlineCard.vue](../../source/_shared/web/shared/business/deadlines/StudentDeadlineCard.vue)
- [source/_shared/web/shared/business/groups/GroupMemberList.vue](../../source/_shared/web/shared/business/groups/GroupMemberList.vue)
- [source/_shared/web/shared/business/groups/GroupSnapshot.vue](../../source/_shared/web/shared/business/groups/GroupSnapshot.vue)
- [source/_shared/web/shared/business/submissions/fileDownload.js](../../source/_shared/web/shared/business/submissions/fileDownload.js)
- [source/_shared/web/shared/business/submissions/files.js](../../source/_shared/web/shared/business/submissions/files.js)
- [source/_shared/web/shared/files/download/DownloadTask.vue](../../source/_shared/web/shared/files/download/DownloadTask.vue)
- [source/_shared/web/shared/files/download/DownloadTaskPanel.vue](../../source/_shared/web/shared/files/download/DownloadTaskPanel.vue)
- [source/_shared/web/shared/files/download/useDownload.js](../../source/_shared/web/shared/files/download/useDownload.js)
- [source/_shared/web/shared/files/preview/ImagePreviewDialog.vue](../../source/_shared/web/shared/files/preview/ImagePreviewDialog.vue)
- [source/_shared/web/shared/files/preview/PreviewGallery.vue](../../source/_shared/web/shared/files/preview/PreviewGallery.vue)
- [source/_shared/web/shared/files/preview/images.js](../../source/_shared/web/shared/files/preview/images.js)
- [source/_shared/web/shared/files/upload/FileDropZone.vue](../../source/_shared/web/shared/files/upload/FileDropZone.vue)
- [source/_shared/web/shared/files/upload/PreviewImagePicker.vue](../../source/_shared/web/shared/files/upload/PreviewImagePicker.vue)
- [source/_shared/web/shared/files/upload/uploadCache.js](../../source/_shared/web/shared/files/upload/uploadCache.js)
- [source/_shared/web/shared/files/upload/useChunkUpload.js](../../source/_shared/web/shared/files/upload/useChunkUpload.js)
- [source/_shared/web/shared/files/upload/useUpload.js](../../source/_shared/web/shared/files/upload/useUpload.js)
- [source/_shared/web/shared/files/utils/files.js](../../source/_shared/web/shared/files/utils/files.js)
- [source/_shared/web/shared/ui/content/RequiredAnswerContent.vue](../../source/_shared/web/shared/ui/content/RequiredAnswerContent.vue)
- [source/_shared/web/shared/ui/content/RichTextContent.vue](../../source/_shared/web/shared/ui/content/RichTextContent.vue)
- [source/_shared/web/shared/ui/content/RichTextEditor.vue](../../source/_shared/web/shared/ui/content/RichTextEditor.vue)
- [source/_shared/web/shared/ui/content/RichTextImageNode.vue](../../source/_shared/web/shared/ui/content/RichTextImageNode.vue)
- [source/_shared/web/shared/ui/content/linkify.js](../../source/_shared/web/shared/ui/content/linkify.js)
- [source/_shared/web/shared/ui/content/richText.js](../../source/_shared/web/shared/ui/content/richText.js)
- [source/_shared/web/shared/ui/interaction/debounce.js](../../source/_shared/web/shared/ui/interaction/debounce.js)
- [source/_shared/web/shared/ui/interaction/dialog.js](../../source/_shared/web/shared/ui/interaction/dialog.js)
- [source/_shared/web/shared/ui/interaction/useCollapse.js](../../source/_shared/web/shared/ui/interaction/useCollapse.js)
- [source/_shared/web/shared/ui/interaction/useDraggableTabs.js](../../source/_shared/web/shared/ui/interaction/useDraggableTabs.js)
- [source/_shared/web/shared/ui/list/LoadErrorRetry.vue](../../source/_shared/web/shared/ui/list/LoadErrorRetry.vue)
- [source/_shared/web/shared/ui/list/useAsyncList.js](../../source/_shared/web/shared/ui/list/useAsyncList.js)
- [source/_shared/web/shared/ui/list/useRefresh.js](../../source/_shared/web/shared/ui/list/useRefresh.js)

### _app

- [source/_app/server/eslint.config.js](../../source/_app/server/eslint.config.js)
- [source/_app/server/scripts/benchmark-student-stats.mjs](../../source/_app/server/scripts/benchmark-student-stats.mjs)
- [source/_app/server/scripts/preview.mjs](../../source/_app/server/scripts/preview.mjs)
- [source/_app/server/scripts/storage-audit.mjs](../../source/_app/server/scripts/storage-audit.mjs)
- [source/_app/server/scripts/storage-path-migrate.mjs](../../source/_app/server/scripts/storage-path-migrate.mjs)
- [source/_app/server/scripts/student-stats-baseline.mjs](../../source/_app/server/scripts/student-stats-baseline.mjs)
- [source/_app/server/scripts/verify-backup-restore.mjs](../../source/_app/server/scripts/verify-backup-restore.mjs)
- [source/_app/server/scripts/verify-concurrent-upload.mjs](../../source/_app/server/scripts/verify-concurrent-upload.mjs)
- [source/_app/server/scripts/verify-existing-migration.mjs](../../source/_app/server/scripts/verify-existing-migration.mjs)
- [source/_app/server/scripts/verify-large-upload.mjs](../../source/_app/server/scripts/verify-large-upload.mjs)
- [source/_app/server/src/buildInfo.js](../../source/_app/server/src/buildInfo.js)
- [source/_app/server/src/config.js](../../source/_app/server/src/config.js)
- [source/_app/server/src/database/db.js](../../source/_app/server/src/database/db.js)
- [source/_app/server/src/database/migrations.js](../../source/_app/server/src/database/migrations.js)
- [source/_app/server/src/database/schema.js](../../source/_app/server/src/database/schema.js)
- [source/_app/server/src/database/sql.js](../../source/_app/server/src/database/sql.js)
- [source/_app/server/src/runtime/instanceLease.js](../../source/_app/server/src/runtime/instanceLease.js)
- [source/_app/server/src/runtime/maintenance.js](../../source/_app/server/src/runtime/maintenance.js)
- [source/_app/server/src/server.js](../../source/_app/server/src/server.js)
- [source/_app/web/config/eslint.config.js](../../source/_app/web/config/eslint.config.js)
- [source/_app/web/config/vite.config.js](../../source/_app/web/config/vite.config.js)
- [source/_app/web/src/App.vue](../../source/_app/web/src/App.vue)
- [source/_app/web/src/main.js](../../source/_app/web/src/main.js)
- [source/_app/web/src/page-routes.js](../../source/_app/web/src/page-routes.js)

## 作业与课程资料的分片恢复

[学生提交](005-submissions.md)和[教师资料](009-materials.md)共用 [useChunkUpload.js](../../source/_shared/web/shared/files/upload/useChunkUpload.js)。每片上限 8 MiB。客户端连续 90 秒没有发送进展，或发送完后 120 秒未收到响应，会中止该次 PUT，查询服务器确认的字节数。普通网络错误最多重试 5 次，等待期间网络恢复可提前唤醒重试。最终保存请求等待上限为 120 秒，超时后进入结果待确认。遇到 `UPLOAD_CHUNK_BUSY` 逐步延长等待，等待预算 90 秒。偏移变化按服务器进度重新切片，提交版本冲突和存储空间不足直接提示。

[uploadLocks.js](../../source/_shared/server/shared/files/upload/uploadLocks.js) 按文件编号互斥。接收阶段每批数据重置空闲计时，超时或断连时中止接收。在同一把写锁内从数据库已确认位置流式写入并计算摘要。校验通过才更新偏移，异常时截回已确认长度再释放锁。重复分片只校验，不重复写入。取消、替换和归档会阻止旧会话继续提交。保存结果不明时先查询原会话。[uploadLogger.js](../../source/_shared/server/shared/files/upload/uploadLogger.js) 记录会话事件和异常，配置及日志位置见[部署说明](010-deploy.md)。

## 作业和通知的共用富文本编辑器

[RichTextEditor.vue](../../source/_shared/web/shared/ui/content/RichTextEditor.vue) 使用 Tiptap 编辑 HTML。[作业要求](004-assignments.md)和[通知正文](008-notices.md)共用编辑器、预览与上传接口。弹窗打开时保存表单初值，取消、关闭或按 Esc 时检查变更。主动保存成功直接关闭。关闭确认不提供自动保存或崩溃恢复。

### Word 粘贴

[richTextPaste.js](../../source/_shared/web/shared/ui/content/richTextPaste.js) 先清理 HTML，再按文档顺序匹配图片。优先利用可读取的内嵌内容、RTF 中的 PNG/JPEG 和剪贴板图片文件。无法读取的本地引用留在原位等待补图。普通纯文本交回编辑器处理。常见中文字体、磅值、行距及首行缩进折算为支持的选项。基础列表和 HTML 表格可继续编辑。浮动对象、分页、复杂多级编号、仅由 Word 样式表定义的版式和特殊图片编码可能需要手工调整。

### 图片状态与存储

[RichTextImageNode.vue](../../source/_shared/web/shared/ui/content/RichTextImageNode.vue) 展示逐图状态。编辑器用临时标识跟踪节点，最多同时上传 3 张。上传成功后在最新文档中查找标识并原位回填地址。删除节点或关闭编辑器会中止对应请求。失败可单张重试、替换或移除。未解决的占位节点通过 busy 阻止预览、保存和发布。正文图片走 [editor/routes.js](../../source/_shared/server/shared/files/editor/routes.js) 的单文件接口，大小上限取自 editorImageMaxBytes。保持服务端像素限制，PNG 使用无损 WebP，其他支持格式按质量 90 转为 WebP。调整显示比例不会重传图片。

### 保存与显示

[content.js](../../source/_shared/server/shared/base/content.js) 限定字体、字号、行距、缩进、颜色、对齐与图片百分比宽度。保留历史四级标题。图片引用另由业务层校验。预览与阅读都通过 [RichTextContent.vue](../../source/_shared/web/shared/ui/content/RichTextContent.vue) 展示，并与编辑器共用 [richText.css](../../source/_shared/web/shared/ui/content/richText.css)。正文默认 16px、1.75 倍行距，终端缺少所选字体时以本机可用字体显示。

[浏览器回归测试](../../source/_app/test/browser/markdown-editor.spec.mjs) 使用构造的 HTML、RTF 和剪贴板文件。三图用例模拟 Word 同时提供首图的 RTF 数据和前两张图片文件，验证第二张图不会重复使用首图、第三张缺图可原位补齐，以及发布后的图片顺序。仅在隔离测试库运行。设置环境变量 RICH_SHOTS=1 可同步刷新文档截图。

### 学生端加载与本机草稿

- 学生作业列表只查询列表字段及个人状态，作业正文、必答题和文件要求随详情加载。首页个人待办和列表操作复用提交资格；名单快照和评分规则保持不变。
- 小组、通知、资料按首次进入加载并保留栏目实例；切换与恢复焦点有刷新间隔，周期刷新保留。教师通知编辑器仅在打开编辑时加载。
- 文字草稿按站点来源、账号、作业隔离保存在本机；文件与原图不写入草稿。提交回执不明时只查询原会话，确认未提交才允许继续上传。
- 本地大图按次序生成缩略图，放大和上传仍使用原图；删除、替换或离开后释放相关浏览器资源。
