# 000 项目架构

业务源码位于 source/，用户帮助位于 docs/help/，发布配置和部署工具位于 release/deploy/。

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
- [source/007-summary/server/workbook.js](../../source/007-summary/server/workbook.js)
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
