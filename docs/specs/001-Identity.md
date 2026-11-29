# 001 · 账号与身份信息

## 账号与登录规则

教师和学生共用登录入口，分别使用工号和学号。服务端验证账号和密码，登录成功后按账号角色进入对应的课程列表。连续登录失败会触发限流。页面刷新后可恢复有效会话，会话失效时返回登录页并记下原页面，便于重新登录后继续操作。修改密码后须使用新密码登录。

## 1. 模块功能

1. **登录**　客户端接受教师和学生登录。服务端核对账号和密码，登录成功后按服务端返回的账号角色进入对应课程列表。
2. **登录失败限流**　输错多次后暂停重试，等待达到 2 分钟时显示倒计时。
3. **修改密码**　可主动修改密码，改完后用新密码重新登录。
4. **刷新后恢复登录状态**　刷新页面时恢复已保存的登录状态。
5. **退出登录**　清除当前登录状态，返回登录页。
6. **登录失效后重新登录**　登录状态失效后返回登录页，并记住原页面。
7. **桌面端记住或清除账号密码**　可保存或清除本机的账号密码，保存后下次登录会自动填表。

---

## 2. 界面设计

### 页面状态与显示规则

以第 1 项的普通登录页为基准。对照时看三个位置：登录表单、登录后的顶栏、登录成功后进入的页面。

| 当前状态 | 表单或顶栏 | 提交结果与去向 |
| --- | --- | --- |
| 未登录或主动退出 | 显示账号和密码表单 | 登录后进入角色对应的课程列表，或回到有效的返回地址 |
| 登录失败 | 表单显示错误提示，短暂等待结束后可再次尝试 | 仍停留在登录页 |
| 达到限流上限 | 登录按钮显示倒计时，等待期间不可提交 | 倒计时结束后恢复登录按钮 |
| 有效会话下刷新 | 保留已登录的顶栏身份和当前受保护页面 | 页面重新向服务端加载数据 |
| 凭证失效 | 从受保护页面回到登录表单 | 记录原地址，重新登录后按权限返回 |
| 登录中修改密码成功 | 修改密码页返回登录表单 | 用新密码重新登录 |
| 桌面端已有保存凭据 | 自动填表并勾选「记住账号和密码」，显示清除入口 | 用户仍需主动登录。手动清除后密码框清空，清除入口收起 |

网页登录表单也供教师和学生共用。角色差异主要体现在登录后的导航和可访问页面。登录页样式按第 1 项查看，教师和学生课程页的差异见 [002 课程管理](002-Courses.md)。

### 1. 登录

![登录页面](../assets/screenshots/001-auth-login.png)

**LoginView.vue** 负责账号、密码、登录按钮和错误提示。教师工号和学生学号使用同一个登录表单，登录帮助可切换教师和学生说明。

### 2. 登录失败限流

![连续登录失败后显示重试倒计时](../assets/screenshots/001-auth-rate-limit.png)

达到失败次数上限后，登录按钮显示倒计时。倒计时结束后可再次提交。

### 3. 修改密码

![修改密码页面](../assets/screenshots/001-auth-password.png)

**ChangePasswordView.vue** 负责原密码、新密码、确认密码和保存按钮。顶部的身份、导航和退出按钮由 **App.vue** 统一提供。

### 4. 刷新后恢复登录状态

![刷新后仍停留在课程页，顶栏显示原登录身份](../assets/screenshots/001-auth-refresh.png)

图为刷新后的学生课程页。右上角仍显示原登录身份，当前课程可继续浏览。

### 5. 退出登录

点击顶栏右侧的「退出」后，页面回到第 1 项所示的登录页。

### 6. 登录失效后重新登录

![重新登录后回到刚才打开的作业](../assets/screenshots/001-auth-relogin-return.png)

凭证失效时会跳到登录页。用原账号重新登录后，可回到刚才打开且仍有权访问的页面。

### 7. 桌面端记住或清除账号密码

![桌面端记住账号与密码和清除入口](../assets/screenshots/001-auth-desktop.png)

桌面端可勾选「记住账号和密码」。点「清除已保存密码」后，密码框清空并出现提示。图中凭据由演示桥接提供。

---

## 3. 前端

### 文件关系图

```mermaid
flowchart TD
  M["main.js · 启动应用"]
  A["App.vue · 页面容器"]
  P["page-routes.js · 页面路由"]
  R["apiRequest.js · 发送请求"]
  U["userSession.js · 登录状态"]
  B["bridge.js · 桌面凭据"]

  M -->|加载界面| A
  M -->|启用路由| P
  M -->|启动时读取公开设置| R
  M -.->|恢复登录状态| U
  A -.->|退出时清除登录状态| U
  P -->|选择当前页面| V

  subgraph V [身份页面]
    L["LoginView.vue · 登录、失败提示与倒计时"]
    W["ChangePasswordView.vue · 修改密码"]
  end

  V -->|发送登录或改密请求| R
  V -.->|登录后保存、改密后清除| U
  V -->|读写桌面端记住的密码| B
```

路由选中的页面由 `App.vue` 显示。页面提交登录或改密时，通过 `apiRequest.js` 与后端通信。桌面端的账号密码由 `bridge.js` 交给 `main.rs` 处理。

业务请求收到登录失效的回复后，`apiRequest.js` 通过 `userSession.js` 清除对应的旧会话。清除成功后，它记下原页面地址并返回登录页。

### 常见文件和功能

| 文件 | 方法 | 作用 |
| --- | --- | --- |
| [main.js](../../source/web/src/main.js) | `start()` | 加载公开配置并挂载应用。加载失败时提供「重新连接」按钮，点击后再次执行。 |
| [LoginView.vue](../../source/web/src/modules/auth/LoginView.vue) | `login()` | 提交账号和密码。成功时保存会话，按服务端返回的账号角色选择默认课程列表；失败时显示提示。 |
| [ChangePasswordView.vue](../../source/web/src/modules/auth/ChangePasswordView.vue) | `save()` | 校验两次新密码，提交改密，成功后清除对应会话并返回登录页。 |
| [userSession.js](../../source/web/src/shared/base/session/userSession.js) | `initializeSession()` | 打开或刷新页面时，从浏览器读回已保存的登录信息。同一浏览器的其他标签页登录或退出时，这个页面也会同步登录状态。 |
|   | `readSession()` | 返回当前会话 `{ token, user }` 或 `null`。 |
|   | `saveSession(token, user)` | 校验并保存登录凭证和用户资料。 |
|   | `clearSession(expected?)` | 点「退出」时，清除当前登录状态。系统发现某次登录已失效时，只清除那次登录。如果你已经通过其他渠道重新登录，就继续保持登录。 |
| [apiRequest.js](../../source/web/src/shared/base/api/apiRequest.js) | `loadClientPolicy()` | 请求并校验公开配置，更新页面共用的 `clientPolicy`。 |
|   | `handleApiResponseError(error)` | 处理接口错误。登录失效时清除对应会话，并带着原页面地址返回登录页。 |
| [page-routes.js](../../source/web/src/page-routes.js) | `guardPageAccess(to)` | 进入页面前检查登录状态和用户角色，必要时转到登录页或对应的课程列表。 |
| [App.vue](../../source/web/src/App.vue) | `logout()` | 清除当前会话并返回登录页。 |
| [bridge.js](../../source/deploy/desktop/src-tauri/src/bridge.js) | `getSavedCredentials()` | 从桌面端读取已保存的账号和密码。 |
|   | `saveCredentials({ username, password, remember })` | 把账号、密码和是否记住的设置交给桌面端保存。 |
|   | `clearCredentials(username?)` | 清除桌面端已保存的凭据，可传账号限定清除范围。 |

---

## 4. 后端

### 文件关系图

```mermaid
flowchart TD
  F["前端 apiRequest.js"] --> S["server.js · 请求入口"]
  S -->|读取公开配置| L["limits.js · clientPolicy"]
  S -->|登录和改密| R["authRoutes.js · 身份接口"]
  R -->|登录时检查等待时间| T["attemptLimiter.js · 失败计数"]
  R -->|等待期间返回 429| H["httpResponses.js · 限流响应"]
  R -->|改密前验证身份| A["requireAuth.js · 凭证校验"]
  R -->|查询账号与更新密码| D["db.js · 账号数据"]
  A -->|查询账号状态与认证版本| D
  R -->|签发凭证| C["config.js · 签名密钥"]
  A -->|验证凭证| C
```

### 常见文件和功能

| 文件 | 方法 | 作用 |
| --- | --- | --- |
| [server.js](../../source/server/src/server.js) | `app.get('/api/client-policy', …)` | 返回 `limits.js` 定义的公开配置，供前端启动使用。 |
| [authRoutes.js](../../source/server/src/modules/auth/authRoutes.js) | `router.post('/login', …)` | 检查限流状态并核对账号和密码，成功后返回登录凭证及包含 `role` 的用户资料。 |
|   | `router.put('/password', auth, …)` | 验证身份和旧密码，保存新密码哈希并增加认证版本。 |
| [requireAuth.js](../../source/server/src/shared/base/requireAuth.js) | `auth(req, res, next)` | 校验凭证、账号状态和认证版本。通过后将用户写入 `req.user` 并继续处理。 |
| [attemptLimiter.js](../../source/server/src/shared/base/attemptLimiter.js) | `createFailureLimiter(options)` | 按失败阈值、等待规则和计数窗口创建限流器。 |
| [httpResponses.js](../../source/server/src/shared/base/httpResponses.js) | `sendRateLimitedResponse(res, retryAfter, details)` | 返回 `429`、`Retry-After` 和账号、地址各自的等待秒数。 |

---

## 5. 操作指南

### 1. 登录

> **实现原理**
>
> 服务端确认账号和密码有效后，返回登录凭证和账号角色。前端保存会话，并按账号角色选择默认课程列表。

**实现方法**

1. 在 `LoginView.vue` 中，`login()` 读取表单，调用 `POST /api/auth/login` 提交账号和密码。
2. 在 `authRoutes.js` 中，登录接口先检查能否重试，再查找账号、检查账号是否启用，并核对密码。通过后返回有效期为 24 小时的凭证及用户资料。
3. 回到 `login()`，调用 `userSession.js` 的 `saveSession()` 保存服务端返回的凭证和用户资料。
4. 普通登录时，教师进入 `/teacher/courses`，学生进入 `/student/courses`。有可用的返回地址时，由 `page-routes.js` 检查页面权限。目标页面角色不匹配时，转到当前账号的课程列表。课程请求仍由服务端检查角色和课程访问权限。

### 2. 登录失败限流

> **实现原理**
>
> 连续输错时，系统会暂时暂停重试。它同时统计同一地址对某个账号的失败次数，以及该地址换着尝试所有账号的失败次数，因此换账号也需要等待。

**实现方法**

1. 在 `authRoutes.js` 的登录接口中，用 `attemptLimiter.js` 的 `createFailureLimiter()` 建立两套计数。每次请求先调用两套限流器的 `check()`。
2. 两套检查均通过时才核对账号和密码。核对失败后调用 `fail()` 并返回 `401` 及两项等待秒数。同一地址对同一账号累计失败 5 次时等待 2 分钟，同一地址累计失败 20 次时等待 15 分钟。核对成功后调用 `success()` 清除本次命中的两项计数。
3. 任一检查仍处于等待期时，用 `httpResponses.js` 的 `sendRateLimitedResponse()` 返回 `429`。响应头 `Retry-After` 取两项等待时间中的较长值。
4. 在 `LoginView.vue` 中，`login()` 从响应读取 `accountRetryAfter` 和 `addressRetryAfter`，分别记录到期时间。等待期间暂停提交，收到至少 120 秒的等待时显示倒计时。

### 3. 修改密码

> **实现原理**
>
> 用户登录后，用旧密码确认是本人在操作。新密码保存后，原来的登录凭证会失效，需要重新登录。

**实现方法**

1. 在 `ChangePasswordView.vue` 中，`save()` 先核对两次新密码是否一致，再提交 `PUT /api/auth/password`。请求会带上当前登录凭证。
2. 接口先经 `requireAuth.js` 的 `auth()` 检查登录状态。随后 `authRoutes.js` 核对旧密码，检查新密码是否至少 6 位，再保存新密码的哈希值并增加账号的认证版本（`auth_version`）。
3. 接口成功后，`save()` 确认当前仍是发起修改的会话。桌面端若已记住同一个账号，会尝试更新本机保存的密码。
4. 调用 `clearSession(session)` 清除该会话，成功清除后转到 `/login`。如果修改密码页已有返回地址，一并带到登录页。

### 4. 刷新后恢复登录状态

> **实现原理**
>
> 刷新页面后，浏览器读回之前保存的登录状态，用它判断能否打开当前页面。下一次请求受保护数据时，服务端会再次核对凭证是否有效。

**实现方法**

1. 在 `main.js` 中调用 `userSession.js` 的 `initializeSession()`，从浏览器本地存储的 `hw_session` 恢复登录凭证和用户资料。
2. `main.js` 的 `start()` 调用 `apiRequest.js` 的 `loadClientPolicy()`，通过 `GET /api/client-policy` 读取客户端配置。读取成功后挂载应用和路由，失败时显示“重新连接”。
3. `page-routes.js` 的 `guardPageAccess()` 通过 `readSession()` 读取用户身份并检查页面权限。之后，`apiRequest.js` 将恢复的凭证附到请求上，交给服务端验证。

### 5. 退出登录

> **实现原理**
>
> 点击退出后，应用清除当前登录状态，并回到登录页。

**实现方法**

1. 在 `App.vue` 中，顶栏的“退出”按钮调用 `logout()`。
2. `logout()` 调用 `userSession.js` 的 `clearSession()`，清除内存中的会话及浏览器保存的 `hw_session`。
3. `logout()` 通过路由返回 `/login`。

### 6. 登录失效后重新登录

> **实现原理**
>
> 服务端判定凭证已失效时，应用会回到登录页，并记下原来打开的页面。重新登录后，如果仍有访问权限，就可以回到那里。

**实现方法**

1. 在 `apiRequest.js` 中，请求拦截器附上登录凭证，并记录发出这次请求时使用的会话。
2. 服务端由 `requireAuth.js` 的 `auth()` 核对凭证、账号状态和认证版本。登录无效时，受保护接口返回 `401`。
3. 前端的 `handleApiResponseError()` 收到 `401` 后，若请求未设置 `skipSessionExpiry`，就把发出请求时的登录信息传给 `clearSession(expected)`。它只会清除那次登录。如果这期间你已经重新登录，就继续保持登录。
4. 清除成功后，拦截器将当前页面的路径、查询参数和页内位置带到 `/login?redirect=…`。下次登录成功后，`LoginView.vue` 读取返回地址，目标页面的访问权限由 `page-routes.js` 检查。

### 7. 桌面端记住或清除账号密码

> **实现原理**
>
> 桌面客户端可以把账号和密码保存在本机的系统凭据存储中。凭据按服务端来源（协议、主机和端口）隔离，每个来源保留最近一次勾选保存的账号，教师和学生共用该保存位置。下次打开登录页时，系统可以自动填表，用户仍需发起登录。

**实现方法**

1. `LoginView.vue` 加载时检查桌面桥接是否提供凭据读取、保存和清除接口，再调用 `getSavedCredentials()`。系统凭据存储可用时显示控件。已有记录时，页面填入账号和密码，并勾选“记住密码”。
2. 登录成功后，`persistCredentials()` 根据勾选状态调用 `saveCredentials()` 保存记录，或调用 `clearCredentials()` 清除记录。
3. 登录页手动清除时，`clearSavedCredentials()` 删除本机记录并清空表单密码。已有记录时取消勾选，由 `toggleRememberPassword()` 清除记录。
4. 这三项读写操作经 `bridge.js` 转发到 `main.rs` 的 `get_saved_credentials`、`save_credentials` 和 `clear_credentials`，由桌面程序访问系统凭据存储。

