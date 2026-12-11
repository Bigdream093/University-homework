# 核心共享层代码校验报告

- 审查范围：`source/_shared` + `source/_app`（剔除 `dist`、`test`）
- 规模：104 个源码文件，10 554 行（服务端约 5.1k，前端约 5.4k）
- 校验方式：逐文件通读 + ESLint（服务端/前端双配置）+ Prettier 规则 + 测试执行 + 模式扫描
- 结论：整体质量高于同类课程项目一个量级。分层清晰、边界校验扎实（乐观并发、幂等键、幂等回执、清理任务队列、单实例锁、路径逃逸防护都在）。主要问题不是"写得乱"，而是**过度集中**（超长函数）与**隐式耦合**（前端靠中文提示文案分支）。上线前必须处理以下 P0 问题。

---

## P0 严重（上线前必须处理）

### P0-1 前端用后端中文提示文案做控制流分支
- `source/_shared/web/shared/files/upload/useChunkUpload.js:37`
  `if (status !== 409 || data?.message !== '分片仍在写入，请稍后取消' || attempt >= 2) throw error`
- `source/_shared/web/shared/files/upload/useUpload.js:24`
  `isSubmissionConflict` 用 `/已有更新|已有新的提交记录/` 正则匹配 `message`
- 风险：后端把提示语改成"分片写入中，请稍后再试"，前端的重试/终态判定立刻失效——重试逻辑静默退化为"直接抛错"，冲突态退化为"可重试"，用户会看到莫名其妙的失败。这类 bug 极难定位，因为两边单元测试各自都绿。
- 改法：
  1. 后端在错误响应里加机器可读码：`res.status(409).json({ code: 'UPLOAD_CHUNK_BUSY', message: '…' })`（`httpError` 已支持第三个 `properties` 参数，直接 `httpError(409, msg, { code: 'UPLOAD_CHUNK_BUSY' })`，再让 `errorMiddleware` 透出 `code`）。
  2. 前端改为 `error.response?.data?.code === 'UPLOAD_CHUNK_BUSY'`。
  3. 过渡期两边都判：`code` 优先，`message` 兜底。

### P0-3 后台维护用同步 I/O 扫全盘，会卡住所有上传
- `source/_shared/server/shared/files/storage/service.js:223-251` `quarantineOrphans()`：`fs.readdirSync` + `fs.statSync` 递归遍历整个上传根
- `source/_app/server/src/runtime/maintenance.js:35-44`：每小时在 `setInterval` 里同步调用它，并顺带 `purgeExpiredQuarantine`、`pruneOperationalRecords`
- 风险：上传根有一万个小文件时，这一次调用会把事件循环阻塞数秒。此期间**所有分片 PUT 全部超时**，前端进入"网络波动重试"，学生以为上传失败。30 秒一轮的 `purgeUploadSessions` + `processCleanupBatch`（`service.js:104`）同样是同步阻塞，只是量级小。
- 改法：
  1. 扫描改异步（`fs.promises.opendir` 流式遍历），每处理 N 个文件 `await setImmediate()` 让出事件循环。
  2. 维护任务加"上传活跃则跳过"闸门：`activeFiles.size > 0` 时本轮直接 return，下一轮再来。
  3. 长期方案：把全盘扫描挪到独立的 worker_threads，主线程只收结果。

### P0-4 默认弱口令账号 + 每次启动都跑一次 bcrypt
- `source/_app/server/src/database/db.js:258-261`
  ```js
  seedUser.run('teacher', bcrypt.hashSync('123456', 10), '任课教师', 'teacher')
  ```
- 两个问题：
  1. **生产环境也会种一个 `teacher/123456`**。`INSERT OR IGNORE` 只能防重复，不能防首次部署时把弱口令带上线。这个系统的数据是学生作业和成绩，属于个人信息。
  2. `bcrypt.hashSync` 在模块导入期同步执行；即使 teacher 早已存在（99% 的启动都是这种情况），哈希照样算一遍，白烧 ~100ms 并阻塞启动。
- 改法：
  ```js
  const exists = db.prepare("SELECT 1 FROM users WHERE username='teacher'").get()
  if (!exists) {
    if (process.env.NODE_ENV === 'production') throw new Error('首次部署请通过 CLI 创建管理员账号')
    seedUser.run('teacher', bcrypt.hashSync('123456', 10), '任课教师', 'teacher')
  }
  ```
  生产环境改为读 `BOOTSTRAP_TEACHER_PASSWORD` 或强制首启改密。

---

## P1 中等（影响可维护性，建议本迭代内处理）

### P1-1 Schema 有两份真源，加字段要改两处
- `source/_app/server/src/database/db.js:15-180`（内联 `CREATE TABLE`）+ `:184-254`（手写 `if (!columnExists(...)) ALTER` 阶梯）
- `source/_app/server/src/database/migrations.js:10`：`const column = (table, name, type) => ensureColumn(db, table, name, type)`，同一件事的第二种写法
- 风险：新人加一列，很可能只改 `db.js` 内联建表（新库能用），漏掉 `migrations.js`（老库升级崩），或反之。这正是这类项目最常见的线上事故。
- 改法：`db.js` 只留"打开连接 + pragma"，把 `:15-254` 全部搬进 `migrations.js` 的首个基线迁移（`2026-01-baseline`）；此后只允许 `ensureColumn`。顺手把 `:205-213` 的 `for (const table of [...])` 循环也改成显式三次 `column()` 调用——它现在靠 `columnExists` 兜底，但拼 SQL 的写法读者要多想一层。

### P1-2 `JSON.parse` 裸调用，脏数据直接 500
- `uploadSessions.js:55` `metadata: JSON.parse(row.metadata_json || '{}')`——只要有一条 session 的 `metadata_json` 被写坏，`GET /upload-sessions/:id` 永久 500，前端断点续传彻底卡死，学生无法恢复也无法取消（取消走 `owned()` 不解析，还能救）
- `uploadSessions.js:415` `JSON.parse(session.result_json)`
- `requestTracking.js:70` `JSON.parse(old.result_json)`、`:134` `JSON.parse(row.result_json)`
- 前端 `useChunkUpload.js:158` `JSON.parse(session.result_json)`
- 对比：`submissionQueries.js:95-105` 的 `receiptSnapshot` 做了 try/catch + 降级 + 告警日志，这是正确示范——同一份代码库两种标准。
- 改法：抽 `readJson(value, fallback)` 放 `base/content.js` 或新建 `base/json.js`，全部替换，并在降级时 `console.warn` 带主键。

### P1-3 超长函数：一个函数承担了 5 个职责
| 位置 | 行数 | 承担职责 |
|---|---|---|
| `uploadSessions.js:413-546` `completeUploadSession` | ~134 | 状态机校验、二次业务校验、文件转正、预览图生成、提交保存、异常分流回滚 |
| `useChunkUpload.js:92-410` `start()` | ~318 | 会话恢复、创建、分片循环、重试退避、进度聚合、状态文案、取消清理 |
| `submissionSave.js:31-254` `saveSubmission` | ~223 | 权限、版本、必答校验、旧文件退役、主表 upsert、历史落库、预览图、回执快照 |
| `uploadSessions.js:306-387` `writeUploadChunk` | ~81 | 范围解析、磁盘检查、重复分片判定、流式校验、追加写入、CAS 更新 |
- 风险：`completeUploadSession` 的 `catch` 块里有三层分支（已取消 / 4xx / 5xx），每层对 `promoted`、`generated`、`session` 目录做不同的清理组合。改动任何一处都要在脑子里跑完六种路径。
- 改法（只列最划算的）：
  - `completeUploadSession` 抽三个：`promoteSessionFiles(files, session)`、`buildSubmissionResult(...)`、`failSession(session, error, {promoted, generated})`。`catch` 里只剩一行分派。
  - `useChunkUpload.start` 抽出 `uploadOneFile(entry, file, deps)`（分片 while 循环 + 三次重试）与 `classifyFailure(error)`（把 `if/else if` 文案阶梯变成返回 `{phase, state, pending}` 的纯函数，可直接单测）。
- 这不是洁癖：`classifyFailure` 现在是 6 个 `else if` 分支共 26 行，是这段代码里最容易出 bug、也最容易被测试覆盖的部分，抽出来收益最高。

### P1-4 同一条业务规则有两套实现和两套文案
- 预览图数量规则：`uploadSessions.js:179-189` 与 `submissionSave.js:100-111` 各写一遍错误阶梯，文案不同（"预览图需提交 1–N 张图片" vs "本作业要求另交图片预览，请至少上传 1 张"）。同一份提交，创建阶段和保存阶段报错措辞不一致，学生会困惑。
- 角色校验：`access.js:11-14` `requireRole()` 与 `base/roles.js:1-9` `teacherOnly/studentOnly` 是同一件事的两种写法，消息字符串各写一遍。
- 扩展名解析：`fileRules.js:180-186` `fileExtension()` 与 `:230-233` `previewFileTypeAllowed()` 里的 `/\.([a-z0-9]+)$/i` 是两套解析。前者处理路径分隔符、`dot > 0` 判空，后者不处理。`name='.png'`（隐藏文件）两者结论相反。
- 改法：预览图规则抽 `previewCountError(assignment, count)` 返回 `string|null`，两处共用；`roles.js` 删掉，统一 `requireRole`；`previewFileTypeAllowed` 改为 `previewExtensions.has(fileExtension(name))`。

### P1-5 错误构造有三种风格
- `httpError(400, '…')`（`httpError.js:2`，标准）
- `fail(400, '…')`（`access.js:7`，`httpError` 的便捷包装，可接受）
- `Object.assign(new Error('…'), { status: 400 })`（`gradeRules.js:101,103,109,117,122,125,138,166`；`requiredAnswers.js:182`）
- 风险：第三种绕过了 `httpError` 的 `expose` 语义约定，也让"哪里抛了 4xx"无法用一次 grep 找全（`errorMiddleware.js:12` 只认 `err.status`，三者都能过，所以不是 bug，是检索性问题）。
- 改法：`gradeRules.js` 全部换成 `httpError`，顺手把重复的 8 处收成 `const badRequest = (msg) => httpError(400, msg)`。

### P1-6 位置参数数组与模板 SQL 拼接
- `submissionSave.js:122-129` 的 `values` 数组（6 个位置）+ `:159-161` / `:164-165` / `:178-180` 三处 `...values` 展开 + 条件性 `...(group ? [studentId] : [])`
- 风险：SQL 里加一列，必须同时改数组顺序、三处 insert/update 的占位符个数、以及条件展开的位置。这是典型的"改一次错一次"结构。当前 `group` 与个人两套 SQL 各自硬编码列顺序，已经出现 `answer_question` 在 update 里排第 2、在 insert 里排第 3 的不一致。
- 改法：改为命名参数（better-sqlite3 原生支持 `@name`）：
  ```js
  db.prepare(`UPDATE ${table} SET content=@content, file_url=@fileUrl, … WHERE id=@id`)
    .run({ content: answer || null, fileUrl: file?.storageKey || null, id })
  ```
  表名仍走 `submissionTables()` 白名单，不受影响。

### P1-7 `server.js` 用正则硬编码"哪些路由收 multipart"
- `source/_app/server/src/server.js:44-62`：中间件里用两条正则判断 `courses/:id/students/import|editor-images|materials|assignments/:id/submit` 与 `PUT /materials/:id`
- 风险：新增一个 multipart 上传路由但忘了同步这条正则，请求体会被 `req.body = {}` 静默清空，最终报"参数缺失"，排查方向完全错。这是整个共享层里最隐蔽的耦合。
- 改法：改成路由侧声明。给上传路由挂 `router.post('/x', upload.single('file'), …)` 时在 `req` 上打标记（`req.acceptsMultipart = true`），这个 415 中间件只判 `req.acceptsMultipart || isValidJson`。或者更简单：仅在 `content-type` 明确是 `multipart/form-data` 或 `application/octet-stream` 时跳过，不需要知道具体路由。

### P1-8 启停与热路径细节
- `server.js:118-124` `shutdown` 只调 `server.close()`，没有超时也没有 `closeAllConnections()`。`requestTimeout` 被设成 2 小时（`config.js:26`），一个卡住的上传能让 `docker stop` 拖到被 SIGKILL——正好在写文件中间。建议加 10s 强制兜底：`setTimeout(() => { server.closeAllConnections(); instanceLease.release(); process.exit(1) }, 10_000).unref()`。
- `uploadSessions.js:33` `const future = () => db.prepare("SELECT datetime(...)").get().value`：每次分片写入都重新 prepare 一条语句。同文件 `:82` `[...activeFiles.values()].includes(id)` 是 O(n) 线性扫描，而 `activeCompletions` 用的是 `Set`。两处都该改成模块级 `const stmt = db.prepare(...)` / 换成 `Set`——共享层是全站热路径，这类小账要算。
- `time.js:1` `Intl.DateTimeFormat` 实例是好的，但 `nowText()` 每次调用都 `formatter.format(new Date())`，一次分片请求调用 3 次。可接受，但如果后续要压测，这里是第一个热点。

---

## P2 轻微（整洁度与一致性）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| P2-1 | `requiredAnswers.js:1-3` | `const MAX_…` 写在 `import` 语句之前，违反 ESM 惯例；ESLint 未覆盖 import 顺序，所以没报 | 加 `import/order` 规则，或直接手工上移 |
| P2-2 | `fileRules.js:6-8` | `import path` / `import httpError` / `export {…} from` 三条混排在文件头，`export` 夹在 `import` 中间 | 统一"import 全部在前 → export 集中" |
| P2-3 | `numbers.js`(3行) / `sql.js`(3行) / `httpResponses.js`(4行) | 一个函数一个文件，104 个文件里这类碎片至少 15 个 | 合并进 `base/format.js`、`base/db-helpers.js`。当前粒度让"这个函数在哪"的检索成本变高 |
| P2-4 | `uploadSessions.js:123` `> 11`、`:374` `> 3`、`useChunkUpload.js:39` `250 * (attempt+1)`、`:253` `attempt < 3`、`csp.js:40` `20` | 魔法数，且同一语义在前后端各写一遍（11 = 1 源文件 + 最多 10 预览图） | 提到 `LIMITS` 里（`limits.js` 已有 `batchItems` 等先例），命名 `maxFilesPerSession` |
| P2-5 | `uploadSessions.js:186` | `const max = Number(...)` 后又用它拼 `1–${max}`，`max` 为 `NaN` 时文案是"1–NaN 张" | 复用 `LIMITS` 默认值兜底 |
| P2-6 | 全库 7 处空 `catch {}` | `uploadSessions.js:383`、`useChunkUpload.js:129`、`instanceLease.js:45` 等。部分是刻意（浏览器存储不可用），部分只是想吞掉解析错误 | 有意的补一行注释说明"为什么可以吞"，无意的改成 `catch (e) { console.warn(…) }`。ESLint 的 `allowEmptyCatch: true` 把这个问题全体豁免了 |
| P2-7 | `csp.js:1-2`、`httpError.js:1` 用英文注释；其余 95% 文件用中文 | 注释语言双轨 | 定一种。建议全中文（业务域在国内、注释多为"为什么这么做"，中文表达更省字数） |
| P2-8 | `useChunkUpload.js:83-90` | `for (const key of [...]) watch(fallbackUpload[key], v => { if (delegated) ({busy, phase, …})[key].value = v })`：每次回调都重建一个对象只为了按下标取 ref | 改成显式映射数组 `[[busy, fallbackUpload.busy], …]` 遍历，读起来不需要在脑子里求值 |
| P2-9 | `submissionQueries.js:48,191` | `const { score: _score, graded_at: _graded_at, … } = row` 用下划线前缀丢弃字段 | 配置里已有 `varsIgnorePattern: '^_'`，能跑；但更清晰的写法是 `omit(row, ['score','graded_at','file_url'])` 工具函数，语义自解释 |
| P2-10 | `uploadSessions.js:195` vs `:156` | `base_version` 解析两遍（`checkSubmission` 内已校验并返回 `baseVersion`） | 用返回值，删掉重复的 `Number(payload.base_version ?? 0)` |
| P2-11 | `packageService.js:154` | `res.req.get(...)` 从 response 反查 request | 函数签名加 `req`，显式传参 |
| P2-12 | `memberRules.js:6-9` | `checkedNameColumn` 白名单防注入是对的，但抛出的是普通 `Error`（非 4xx），一旦命中就是 500 | 这是编程错误不是用户错误，保留 500 合理；建议改 `TypeError` 或加断言前缀，让日志一眼可见"这是代码问题" |
| P2-13 | `uploadSessions.js:434-444` | `complete` 阶段把原始 `metadata` 再喂给 `checkSubmission`，要求客户端**再次**回传 `answer_question`；而紧接着 `metadataFor()` 又会用 session 里存的值兜底 | 两套语义打架。`complete` 应传 `metadataFor(session, metadata)` 的结果去校验，否则一旦前端某条恢复路径只传 `content`，就会假 409 |

---

## 做得好的地方（不是客套，是这份代码的护城河）

1. **文件路径安全**：`paths.js` 的 `normalizeStorageKey` / `resolveUploadPath` 双层校验（拒绝 URL、越界、绝对键注入，`path.relative` 再验一次），配合 `fileRules.safeName` 与 zip 条目逐段清洗，是全库最扎实的一块。
2. **并发与幂等**：`submit_count` 当乐观锁版本号；`operation_requests` 的 `(actor,kind,target,request_id)` 唯一键 + `fingerprint` 冲突检测；分片 CAS 更新 `WHERE uploaded_bytes=?`。这三层设计说明作者清楚重复提交和并发覆盖的真实代价。
3. **删除不即时**：`queueCleanup` + `REFERENCE_RULES` 单一真源 + 24h 冷静期 + quarantine 隔离 30 天。引用规则只有一处定义（`service.js:13-43`），精确检查与全盘扫描共用，避免了两套规则漂移——这是很成熟的设计判断。
4. **注释质量**：大量注释在解释"为什么"而不是"是什么"（`db.js:214` 图片/视频类型归并、`migrations.js:141-143` 权重语义升级、`uploadsSessions.js:425` complete 重校验的原因）。这类注释是维护者的真实资产。
5. **门禁**：服务端/前端 ESLint 双配置 + Prettier + `check:runtime` + `check:shared-boundary`（防止共享层反向依赖业务模块）。实测两端 lint 全绿，零告警。

---

## 最终评分

| 维度 | 权重 | 得分 | 依据 |
|---|---|---|---|
| 编码规范与格式 | 20 | **19** | 双端 ESLint 零告警、Prettier 统一、无分号风格一致；仅 import 顺序与注释语言不统一 |
| 结构与分层 | 20 | **16** | `_shared/_app/业务模块` 分层清晰、边界检查脚本在位；扣分在 schema 双真源与 4 个超长函数 |
| 命名与可读性 | 15 | **13** | 命名普遍达意（`promoteUpload`/`queueCleanup`/`resubmissionRule`）；`phase`/`state`、`row`/`item`/`entry` 指代混用 |
| 重复逻辑 | 15 | **12** | 主体抽象做得好；预览图规则、角色中间件、扩展名解析、上传位图样板各有一份冗余 |
| 异常处理与边界 | 15 | **12** | 磁盘满、ETag 式重放、过期会话、路径逃逸都覆盖了；`JSON.parse` 裸调用与文案耦合是明显短板 |
| 可维护性与可测试性 | 15 | **10** | 测试文件 178 个、命名即文档（`server-absence-zero-merged-per-subject`）；缺少类型约束兜底 |
| **合计** | **100** | **82** | **B+（良好，可上线，需先清 P0）** |

**判定**：作为 1 教师 / ≤300 学生的课程作业系统，工程完成度明显超标，架构判断（幂等、引用保护、存储键抽象）已经接近生产级。两处结构性问题（schema 双真源、超长函数）会随项目发展逐渐增加维护成本。

**修复优先级建议**：
1. 本周：P0-1（错误码化）、P0-4（种子账号）。
2. 下个迭代：P0-3（异步扫描）、P1-1（schema 收口）、P1-2（`readJson`）。
