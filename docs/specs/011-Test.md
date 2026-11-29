# 011 · 测试

本篇配合 000—010 模块说明，解释 **source/test 中各类测试负责什么、怎样运行，以及哪些重复用例已合并**。

。原有 45 个自动测试文件全部保留；本轮精简其中 8 条独立用例，并从 source/desktop/test 复制 1 个桌面原生冒烟脚本，统一放在 source/test/desktop。原桌面脚本按复制要求保留。

## 1. 模块能做什么

1. **检查工程和发布工具**：检查前后端依赖边界、代码规范、格式、构建指纹与发布清单。
2. **验证后端规则与接口**：在隔离数据库和上传目录中检查身份、课程、作业、提交、批改、通知、资料及事务回滚。
3. **验证前端状态与交互**：检查真实前端模块和组件在受控响应下的行为，包括登录、草稿、上传恢复、图片预览和异常重试。
4. **验证真实浏览器业务链路**：用 Chromium 操作实际网页和 Express 服务，核对上传、批改、下载、Excel 及窄屏界面。
5. **验证桌面原生能力**：启动指定角色的 Windows 程序，检查服务器设置、桥接、凭据、下载暂停续传与权限边界。
6. **精简重复用例并核对覆盖**：对照模块说明、入口与实际断言迁移独有检查，保留不同层次的验证，按统一口径统计数量。

## 2. 运行入口与结果

测试没有单独的业务页面。前端组件测试使用 view-harness.js 提供的渲染宿主；浏览器测试打开实际业务页面；桌面冒烟测试打开已构建的原生客户端。

### 目录与入口

以下路径以 source/ 为起点，命令也从 source/ 执行。

```text
test/
  server/                    后端规则、接口和事务测试（23 个 *.test.js）
    helpers/auth.js          测试登录辅助
  web/                       前端状态与组件测试（16 个 *.test.js）
    helpers/view-harness.js  渲染宿主、请求替身及交互辅助
  browser/                   真实浏览器测试（5 个 *.spec.mjs，展开后 22 条）
    helpers/auth.mjs         浏览器测试账号辅助
    start-server.mjs         独立临时服务与数据目录
    README.md                浏览器运行、报告及发布包验证说明
  desktop/
    native-smoke.cjs         从 desktop/test 复制的原生冒烟入口
    README.md                桌面执行条件和参数
  release.test.cjs           构建指纹和发布清单测试
  check-shared-boundary.cjs  前后端依赖边界检查
  playwright.config.mjs     浏览器配置、服务地址和报告位置
```

**45 个自动测试文件 = 后端 23 + 前端 16 + 发布工具 1 + 浏览器 5。**

### 命令与输出

首次准备使用 Node.js 24，按 package-lock.json 执行 npm ci。浏览器还需执行 npx playwright install chromium。

| 入口 | 运行内容与结果 |
| --- | --- |
| `npm test` | 依次执行依赖边界、后端代码检查与测试、前端代码和格式检查与测试、发布工具测试；失败会中止后续步骤。 |
| `npm run test:browser` | 先构建网页并生成构建信息，再运行 22 条实际浏览器用例。 |
| `npx playwright test --config test/playwright.config.mjs --list` | 只列出浏览器用例，核对数量；不等于实际执行通过。 |
| `node --test test/server/package.test.js` | 单独检查上传覆盖、历史文件、下载与 ZIP 打包。其他后端或前端文件可替换此路径。 |
| `node --check test/desktop/native-smoke.cjs` | 只检查桌面冒烟脚本语法，不启动客户端。CI 使用此新位置。 |
| `node test/desktop/native-smoke.cjs --role teacher --exe <教师端程序路径>` | 执行原生教师端冒烟；学生端使用 student 和对应程序。 |

浏览器报告位于 test-results/browser-source-report/index.html，失败截图、trace 和下载文件位于 test-results/browser-source/。外部隔离发布包使用 browser-release 对应目录，细节见 test/browser/README.md。

## 3. 前端有哪些测试文件

### 文件关系图

```mermaid
flowchart TD
  N["npm test"] --> W["web/package.json<br/>代码与格式检查、组件测试"]
  W -->|"node --test"| T["test/web/*.test.js"]
  T -->|"mountView"| H["view-harness.js<br/>渲染宿主、受控请求与组件依赖"]
  T --> U["web/src<br/>实际模块、组件和共用工具"]
  H --> U
  B["npm run test:browser"] --> C["playwright.config.mjs"]
  C --> P["test/browser/*.spec.mjs<br/>Chromium 实际操作"]
  C -->|"隔离 Web 服务"| S["start-server.mjs<br/>隔离 Express 服务"]
  P -->|页面与 HTTP| S
```

前端组件测试中的受控响应便于稳定复现错误、旧请求和恢复过程。真实浏览器测试进一步验证实际控件、网络传输、文件选择和下载结果。

### 文件职责对照

| 文件名（test/web/） | 主要验证的功能 |
| --- | --- |
| api-contracts.test.js | 接口响应结构、零分与未交的区别、明确的操作结果和提交权限。 |
| async-list.test.js | 新旧请求竞争、加载与错误状态、停用和销毁后失效。 |
| business-interactions.test.js | 作业和提交页面交互、逐题回答、迟交确认、草稿、评分与退回、成绩设置、通知和资料操作。 |
| chunk-hash.test.js | 分片上传的字节摘要。 |
| chunked-upload-client.test.js | 分片恢复、完成结果查询、暂停取消、缓存配额和失败重试。 |
| deadline.test.js | 学生有效截止、最近截止选择、秒边界及倒计时文案。 |
| desktop-network.test.js | 桌面桥接命令、角色、凭据、下载事件、外部链接及窗口能力声明。 |
| file-extensions.test.js | 后缀去重、类型数量限制和非法文件名。 |
| frontend-regressions.test.js | 登录和改密、角色与回跳、会话恢复、路由守卫、课程列表和失败提示。 |
| help-manual.test.js | 前端帮助正文、身份章节、旧链接和异步章节切换。 |
| preview-images.test.js | 图片票据、缓存、请求合并、过期与失败、原图和缩略图竞争、切换账号和取消。 |
| request-session.test.js | 登录请求标记、旧请求保护、并发 401、Bearer 凭证、清除用户和含查询及 hash 的回跳。 |
| required-question-id.test.js | HTTP 环境下必答题 UUID 的生成与唯一性。 |
| student-deadline-reminder.test.js | 按服务器时间显示课程截止提醒，成绩状态独立显示。 |
| submission-list.test.js | 服务端分页、响应异常、重试、搜索去抖及卸载清理。 |
| upload-client.test.js | 普通上传的结果查询、重复点击、取消与缓存配额。 |

| 文件名（test/browser/） | 主要验证的功能 |
| --- | --- |
| frontend-refactor.spec.mjs | 课程页拆分后的操作、成绩设置、CSP、WASM 和师生登录窄屏界面。 |
| help-manual.spec.mjs | 师生登录前后帮助、残留会话、旧链接与窄屏导航。 |
| markdown-editor.spec.mjs | 富文本粘贴、拖放、表格、图片保存及访问。 |
| material-layout.spec.mjs | 资料紧凑表格、排序、管理和学生下载。 |
| student-chain.spec.mjs | 个人和小组完整作业链路、迟交筛选、真实上传恢复、图片、资料、成员操作及页面和 Excel 一致性。 |

### 前端与浏览器验证契约

- `mountView(relative, options)` 接收相对组件路径以及 `props`、`route` 和受控请求等选项，记录请求与导航供断言，结束后调用测试宿主的清理入口。
- `npm run test:browser` 构建 Web 后运行 Playwright，默认使用 `127.0.0.1:39061` 的隔离服务，保留失败截图和 trace。

## 4. 后端与桌面有哪些测试文件

### 文件关系图

```mermaid
flowchart TD
  N["npm test"] --> S["test/server/*.test.js"]
  S --> R["Express 接口与实际业务服务"]
  S --> D["独立临时数据库与上传目录"]
  R --> D
  N -->|"npm run test:release"| L["release.test.cjs"]
  L --> F["构建指纹、发布清单<br/>临时交付文件"]
  M["手动原生验证"] -->|"--role / --exe"| T["test/desktop/native-smoke.cjs"]
  T --> E["指定角色的 Windows 程序<br/>WebView2 与原生命令"]
  T --> H["本机临时 HTTP 文件服务"]
  E --> H
```

### 文件职责对照

| 文件名（test/server/） | 主要验证的功能 |
| --- | --- |
| api.test.js | 健康检查、初始密码直接登录、主动改密与旧凭证失效、教师角色、课程读取、完整提交批改链路及成绩导出。 |
| business-boundaries.test.js | 发布和关闭后的限制、归档事务、分组快照回滚、延期审批、权限及直接服务调用的边界。 |
| csp.test.js | CSP 响应策略和报告接口输入处理。 |
| editor-images.test.js | 富文本图片在私人回复、公开摘要、撤回通知和课程复制中的访问权限。 |
| file-size.test.js | 文件大小预设、超限无记录无残留、默认 200M 及文件必传。 |
| grade-rules.test.js | 成绩归一化、权重、缺评、缺交、期末和舍入规则。 |
| gradingSummary.test.js | 个人与小组统计、测试账号排除、应交快照、分页参数和共用常量。 |
| import-order.test.js | Excel 首次导入和再次导入保持名单顺序。 |
| instance-lease.test.js | 单实例占用、主动释放和过期恢复。 |
| material-limit.test.js | 资料独立大小限制、安装包类型、登录退避、可信代理。 |
| migration.test.js | 旧数据库迁移和再次启动稳定性、生产时区及密钥要求。 |
| notices-materials.test.js | 通知创建编辑撤回、师生可见性、资料上传下载删除及课程成员限制。 |
| package.test.js | 真实文件追加与覆盖、物理清理和历史状态、源文件和预览图打包、在线答案下载与 TXT 打包。 |
| preview-parity.test.js | 普通和分片图片处理一致性、格式和尺寸校验、缩略图失败恢复。 |
| redundancy-regressions.test.js | 提交页和策略读取次数、个人与小组上下文、成绩试算避免丢弃的重复计算。 |
| requiredAnswers.test.js | 多题结构、答案往返、旧单题兼容、空值、长度与安全载荷限制。 |
| rich-text.test.js | 保留表格结构和宽度，同时清除可执行内容。 |
| server-rule-api.test.js | 公开策略、试算与平均分配只读性、权限及题目和答案展示转换。 |
| submission-filenames.test.js | 下载名只保留姓名、学号、提交时间和扩展名。 |
| submission-policy.test.js | 期末作业权重校验，以及准时和迟交文件的状态、规范文件名和回执。 |
| unified-workflows.test.js | 跨模块链路、通知修订、幂等重试、延期与提交历史、小组、归档、存储维护和失败回滚。 |
| upload-sessions.test.js | 分片权限、摘要、缺片、完成重试、取消清理，以及资料创建和更新事务。 |
| upload-streaming.test.js | 流式摘要、大小上限及慢上传超时配置。 |

| 其他文件 | 主要验证的功能 |
| --- | --- |
| test/release.test.cjs | 构建指纹可追溯，发布清单拒绝私有配置、空产物、额外文件和篡改。 |
| test/check-shared-boundary.cjs | 源码依赖方向，不按业务用例计数。 |
| test/desktop/native-smoke.cjs | 角色和早期桥接、设置保存、凭据、下载暂停续传、字节一致性、取消清理与角色限制。 |
| deploy/desktop/src-tauri/src/main.rs 中的 tests 模块 | 3 条 Rust 单元测试，检查地址规范化、下载文件名和按角色限制下载入口。 |

**desktop-network.test.js 验证桥接脚本和能力声明；native-smoke.cjs 验证实际客户端。** Rust 内嵌测试不作为独立文件复制。

### 后端与桌面验证契约

- `npm test` 依次运行依赖边界、后端、前端和发布工具检查。任一环节失败时命令以非零退出码结束。
- `native-smoke.cjs` 接收 `--role teacher|student` 与 `--exe`，可用 `--report` 写出 JSON。原生验证失败以非零退出码和诊断输出报告。

## 5. 一次验证怎样经过这些文件

### 检查工程和发布工具

1. package.json 的 npm test 首先运行 check-shared-boundary.cjs，检查生产源码的依赖方向。 入口是 `npm test`。各阶段用退出码报告结果，前序失败时后续阶段停止。
2. server/package.json 和 web/package.json 分别检查代码，前端还检查格式。
3. 业务测试成功后运行 release.test.cjs，在临时目录构造交付文件并验证指纹和清单。

```mermaid
flowchart LR
  A["npm test"] -->|"check:shared-boundary"| B["依赖边界"] --> C["后端检查与测试"] --> D["前端检查与测试"] -->|"test:release"| E["发布工具测试"]
```

### 验证后端规则与接口

1. 后端文件先设置自己的临时数据和上传目录，再导入数据库、服务和 Express 应用。
2. 规则测试直接计算；接口测试通过 HTTP 调用；事务测试在失败点核对记录、历史、回执和磁盘状态。 接口用例校验 HTTP 状态和响应字段，也核对业务结果。失败断言随 `node --test` 输出，临时数据库和上传目录由测试清理。
3. 文件结束时关闭数据库并清理其临时目录。接口测试需要允许本机 HTTP 连接。

```mermaid
flowchart LR
  A["创建隔离数据"] --> B["调用规则、服务或 HTTP 接口"] -->|"HTTP 请求或直接调用"| C["核对响应、数据库与文件"] -->|"断言通过或失败"| D["关闭并清理"]
```

### 验证前端状态与交互

1. 纯工具测试直接导入前端模块；组件测试通过 view-harness.js 加载实际 Vue 组件。 组件宿主接受 `route`、受控响应或请求处理器，供测试核对请求、界面和导航结果。
2. 测试提供受控的响应、时间、缓存或依赖，通过输入和点击触发操作。
3. 检查请求内容、页面节点、草稿、登录状态和跳转；用宿主清理避免影响下个用例。

```mermaid
flowchart LR
  A["导入实际模块或组件"] -->|"mountView(relative, options)"| B["准备受控响应与宿主"] --> C["输入、点击或制造旧请求"] -->|"请求与导航记录"| D["核对页面和状态"]
```

### 验证真实浏览器业务链路

1. test:browser 构建网页，playwright.config.mjs 启动 start-server.mjs 创建的隔离服务。 默认隔离服务地址为 `http://127.0.0.1:39061`。失败保留截图和 trace，HTML 报告记录测试结论。
2. 默认使用 39061 端口，不复用已有服务；测试通过 API 准备数据，再操作真实业务界面。
3. 核对实际上传、下载字节、页面和 Excel，失败时记录截图与 trace。
4. 22 条浏览器用例全部保留。后端的 2.55 → 2.6 检查计算规则，浏览器还核对页面和真实下载的 Excel，两层都有独立价值。

```mermaid
flowchart LR
  A["构建网页"] -->|"npm run test:browser"| B["启动隔离服务"] --> C["Chromium 操作真实页面"] --> D["核对上传、页面与下载"] -->|"Playwright 报告"| E["生成报告"]
```

### 验证桌面原生能力

1. 从 source/ 执行 test/desktop/native-smoke.cjs，提供 teacher 或 student 以及对应已构建的 Windows EXE。角色构建共用输出程序名时，须在下一角色构建覆盖前执行。 实际命令用 `node test/desktop/native-smoke.cjs --role <角色> --exe <程序路径>`。通过后可使用 `--report` 落盘 JSON，失败输出诊断并返回非零退出码。
2. 脚本建立本机临时服务和 WebView2 调试连接，操作设置页，再检查桥接、凭据和下载任务。
3. 完成后恢复原 settings.json、清除测试凭据和带本次运行编号的下载文件，关闭进程与临时服务。原生验证应使用测试 Windows 账号，避免影响日常保存的凭据。
4. 可选参数 --downloads 指定客户端实际下载目录，--report 指定 JSON 报告文件。Rust 单元测试可从 source/ 执行 `cargo test --manifest-path deploy/desktop/src-tauri/Cargo.toml`，需具备原生构建环境。

```mermaid
flowchart LR
  A["指定角色和 EXE"] -->|"--role / --exe"| B["本机服务与原生客户端"] --> C["设置、桥接、凭据、下载"] --> D["核对字节与权限"] -->|"退出码与可选报告"| E["恢复配置并清理"]
```

### 精简重复用例并核对覆盖

1. 按下表将独有断言接到已有流程；仅删除独立 test 块，原文件均保留。
2. 对照 000—010 核查跨层覆盖，不因相似标题删除不同职责的测试。
3. 分别记录主用例、嵌套子用例、浏览器与手动原生验证，避免将文件数或重复运行次数当作用例数。 按受影响层执行 `npm test` 或 `npm run test:browser` 并记录实际结果，失败时以对应断言或报告定位。

```mermaid
flowchart LR
  A["模块说明与实际断言"] --> B["定位重复及独有检查"] --> C["迁移断言、删除独立块"] -->|"npm test / test:browser"| D["运行回归并核对数量"]
```

#### 本轮精简记录

下表路径均相对于 source/test/；用例用行为定位，避免修改后行号变化。

| 删除的独立用例 | 保留位置与断言 |
| --- | --- |
| web/frontend-regressions.test.js：教师课程列表加载失败 | 直接删除。教师/学生课程失败参数分支保留同组件、401、原因、重试入口、无渲染异常和无课程卡片。 |
| server/api.test.js：教师登录并读取课程 | 验证教师使用初始密码登录后可直接读取课程，并检查角色和课程数组。 |
| web/frontend-regressions.test.js：登录失效后的请求处理 | 合入 web/request-session.test.js，保留 Bearer、清除用户和凭证、查询参数及 #hash；原并发 401 和旧请求保护继续保留。 |
| server/unified-workflows.test.js：关闭后的延期审批与文件必传 | server/business-boundaries.test.js 保留拒绝批准、允许驳回、重复决策不改结果，并补学生接口读取驳回状态；server/file-size.test.js 增加无附件返回 400，随后真实文件上传仍成功。 |
| server/submission-policy.test.js：文件迟交仍可提交 | 文件名用例在同一 test 内分别运行准时和迟交数据，检查 submitted、is_late、规范文件名无迟交后缀及回执。 |
| server/submission-policy.test.js：覆盖提交清除旧文件 | 合入 server/package.test.js 的真实上传覆盖流程，检查提交 ID 不变、次数为 2、新旧文件和历史状态，继续核对 ZIP 只有最新条目。 |
| server/package.test.js：在线答案打包 TXT | 合入同文件的在线提交列表与下载流程，复用同一份提交，同时检查下载内容和 ZIP 内唯一的 .txt 条目。 |
| web/business-interactions.test.js：放弃批改草稿 | 接到关闭后重开草稿流程，检查重开仍保留修改，再放弃后恢复服务端分数和评语、清空缓存且未发送保存请求。 |

通知修订、资料分片事务、发布和备份相关验证继续保留，本轮没有足够证据整条删除。隔离备份恢复仍由 server/scripts/verify-backup-restore.mjs 独立运行。



## 6. 想改验证，先看哪个文件



| 想改的内容 | 先看这些文件与模块说明 |
| --- | --- |
| 自动测试入口、依赖或执行顺序 | source/package.json、server/package.json、web/package.json；000、010。 |
| 登录、改密、角色和会话失效 | api.test.js、frontend-regressions.test.js、request-session.test.js；001。 |
| 课程、名单、导入、分组和归档 | api.test.js、import-order.test.js、business-boundaries.test.js、unified-workflows.test.js；002、003。 |
| 作业发布关闭、题目和延期 | business-boundaries.test.js、requiredAnswers.test.js、deadline.test.js、business-interactions.test.js；004。 |
| 提交规则、上传大小、幂等和续传 | submission-policy.test.js、file-size.test.js、upload-sessions.test.js、upload-streaming.test.js、upload-client.test.js、chunked-upload-client.test.js；005。 |
| 评分草稿、汇总、预览、Excel 和 ZIP | grade-rules.test.js、gradingSummary.test.js、package.test.js、preview-images.test.js、business-interactions.test.js、student-chain.spec.mjs；006、007。 |
| 通知修订、定时和阅读版本 | notices-materials.test.js、unified-workflows.test.js、business-interactions.test.js；008。 |
| 资料事务、上传下载、排序和统计 | upload-sessions.test.js、material-limit.test.js、unified-workflows.test.js、material-layout.spec.mjs；009。 |
| 富文本图片可见性 | editor-images.test.js、markdown-editor.spec.mjs，覆盖作业与通知。 |
| 迁移、存储恢复、发布清单和桌面桥接 | migration.test.js、instance-lease.test.js、unified-workflows.test.js、release.test.cjs、desktop-network.test.js、test/desktop/native-smoke.cjs；010。 |
| 测试宿主、账号和浏览器环境 | view-harness.js、server/helpers/auth.js、browser/helpers/auth.mjs、start-server.mjs、playwright.config.mjs。 |

新增或合并测试时，先找到业务规则所属模块和现有主流程，再确认是否有独立失败条件或跨层证据需要保留。计数应来自实际展开的测试入口和运行结果，不能只统计 test 字样。
