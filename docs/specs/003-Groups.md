# 003 · 组队功能

两种课程均须先在「新建课程」或「编辑课程」中将「是否启用分组作业」设为「是」。教师从「分组」进入，学生从「小组」进入。开放学生自主组队仍需单独操作。关闭课程分组后，不再允许查询或修改当前组队名单，历史作业快照仍可查看。

##  课程组队规则

教师选择固定人数或人数范围，并决定何时开放或停止学生自主组队。固定人数在服务端保存为相同的最少与最多人数。每门课程默认维护一套当前分组。教师可直接建组或调整学生，学生自主组队和教师指派共用成员表及校验规则。下限用于完成分组时校验，招募期允许未满下限的小组。上限在每次新增成员时校验。同一学生在同一课程最多属于一个有效小组，组长必须是有效组员，组号在课程内唯一，系统将组号和可选的名称后缀组成完整组名。

| 状态           | 学生操作                                   | 教师操作                                               |
| -------------- | ------------------------------------------ | ------------------------------------------------------ |
| 未开放         | 查看本人当前小组（如有）                   | 设置规则、手动建组、开启组队                           |
| 开放组队       | 建组、申请、接受邀请、按角色管理本组、退出 | 查看全部小组和未组队学生，调整名单，提前停止学生组队   |
| 已停止学生组队 | 查看本人小组                               | 在小组管理处补员、建组、调整成员和组长，核对后完成分组 |
| 已锁定         | 查看本人正式小组                           | 可直接调整当前分组，也可直接重新开放               |

组队开放后持续开放，直到教师停止组队。停止后服务端拒绝学生变更分组，教师可按需重新开放。归档课程的分组页面只读。

### 学生操作

1. 有效在课、尚未入组的学生可建组并成为组长，也可浏览开放招募的组、申请加入或接受邀请。招募列表显示组名、组长姓名、当前人数和上限。
2. 组长可改名、邀请在课学生、审核申请和转让组长。普通成员可查看本人小组并退出。组长退出时按稳定的入组顺序由其他有效成员接任，最后一人退出时关闭空组。
3. 批准申请和接受邀请都须在写入事务内检查组队状态、在课资格、组容量和唯一归属。任何一项发生变化时返回可理解的冲突信息。学生入组后结束其余待处理申请和邀请，教师确认停止组队时结束本轮未处理请求。

### 教师维护和完成分组

教师在同一页面查看未分组学生和现有小组。补员时编辑目标组，勾选需要加入的学生。也可以单独创建小组并指定组长。

停止学生组队后，教师仍可调整课程小组。点击「锁定分组」时，系统检查参与学生均已入组、成员有效且组长有效。每组都必须达到固定人数或处于指定人数范围内。锁定后，教师仍可直接调整课程小组，也可直接点击「重新开放组队」。系统记录操作。



## 1. 模块功能

### 教师模块

1. **设置组队人数**　在「固定人数」与「人数范围」之间选择。固定人数填每组人数，例如每组 2 人。人数范围填写最少和最多人数，例如每组 2–4 人。教师随时通过组队状态控制学生能否自行调整小组。
2. **管理课程小组**　查看当前小组和未组队学生，可新建、编辑、补员和删除小组，也可指定组长。系统为小组分配课程内唯一的编号，名称可只用「第 1 组」，也可加上「第 1 组 · 街区观察组」这样的自定义后缀。
3. **开始、停止和锁定分组**　开始后学生可自主组队。停止后由教师在「管理小组」中核对和补齐名单。全体有效在课学生各归入一组、各组人数符合规则且有有效组长时，教师可完成分组并锁定。锁定后仍可直接重新开放组队。

### 学生模块

1. **创建或加入课程小组**　从「小组」查看当前组队状态和人数要求。开放期间可创建自动编号的小组、选填名称后缀，或申请加入已有小组、接受邀请。

2. **管理当前小组**　开放期间，组长可修改名称后缀、邀请同学、处理申请和移交组长，成员可以退出小组。停止组队或锁定后，学生可查看当前小组；教师再次

   ​                         开放后可继续组队。

---

## 2. 界面设计

编号标签使用中性色，当前选中的成员和组队操作使用靛蓝。锁定状态和不可用操作通过文字与控件状态显示。

### 页面状态与显示规则

组队页由课程组队阶段决定可操作范围，再由学生是否入组、是否是组长决定个人可见操作。

| 组队阶段 | 教师状态和按钮 | 学生区显示 |
| --- | --- | --- |
| 未开放 | 显示人数规则和「开始学生组队」 | 可查看当前组队状态和已有本组信息 |
| 开放组队 | 可保存改动后的人数规则，右侧显示「停止学生组队」 | 按是否入组和角色提供组队操作 |
| 已停止学生组队 | 可补员、调组或重新开放。全班分组通过检查后「锁定分组」才可用 | 可继续查看本组，暂停自行组队。待处理申请与邀请结束 |
| 已锁定 | 显示锁定状态和「重新开放组队」。教师调整名单无需填写原因 | 可查看本组名单，学生自行组队入口收起 |

| 开放期间的学生身份 | 可见操作 |
| --- | --- |
| 未入组 | 创建小组、向招募组申请加入、处理收到的邀请 |
| 普通组员 | 查看本组成员，可退出小组 |
| 组长 | 查看和管理成员，可改组名、发出邀请、处理申请、移交组长或退出 |

状态截图重点对照教师的「已停止」和「已锁定」，以及学生的未入组与组长视角。课程已归档时，教师的组队开关和锁定按钮均不可操作。锁定是创建和首次发布分组作业的前提。教师可在单次作业中独立调组，发布后固定。具体规则见 [004 作业管理](004-assignments.md)。

### 教师模块

![教师分组页全览](../assets/screenshots/003-teacher-overview.png)

日常教学课程从教师课程页的「分组」进入。作业发布课程也可从「分组」进入，配置快照时可用「管理课程小组」快捷入口。上半部显示组队状态、已入组人数、未组队人数与待补员组数，面板内可设置人数规则。面板下方、名单上方的工具栏左侧为「创建小组」「刷新」，右侧为组队开关和「锁定分组」。不可用的操作显示为灰色。下半部「管理小组」展示未分组学生和当前课程小组，全班名单在这里调整。小组卡片分别显示编号、名称、人数和成员，组长标记在成员右侧。

#### 1. 设置组队人数

![教师选择固定人数](../assets/screenshots/003-teacher-rules.png)

图中选择了「固定人数」，每组填写 2 人。示例课程有 5 名有效在课学生，页面提示无法全部按 2 人成组。切换到「人数范围」时可分别填最少和最多人数，例如 2–4 人可将这 5 名学生分为一个 2 人组和一个 3 人组。「保存规则」始终显示，开放期间修改人数设置后可点击。首次点击「开始学生组队」时一并保存人数设置。待补员组数按当前人数下限计算。固定人数或人数范围无法覆盖全班时，页面会提示调整人数规则。若另一页面已经停止组队，旧页面提交的人数规则会被拒绝，并刷新状态。

#### 2. 管理课程小组

![教师编辑编号和成员](../assets/screenshots/003-teacher-manage.png)

在小组卡片点击「编辑」。编号显示在组名称输入框左侧，教师可填写或清空右侧的名称后缀。左侧「候选成员」以姓名和学号列出可选学生，勾选后右侧显示已选成员卡片。核对后在下方指定组长并保存；也可从「管理小组」新建小组，或点击卡片右上角的红色「删除」。确认窗口会显示组名，并说明组员将回到未分组名单。

![教师选择成员的目标小组](../assets/screenshots/003-teacher-move-member.png)

点击成员行的「调组」，在弹窗选择目标组，点击「确认调组」。

#### 3. 开始、停止和锁定分组

![教师停止学生组队后的状态](../assets/screenshots/003-teacher-review.png)

图中显示「已停止学生组队」，还有一名学生未入组，因此「锁定分组」不可用。教师可在下方「管理小组」补员或建组，待全员入组且每组人数符合规则后点击「锁定分组」。已锁定或已停止时，可直接点击「重新开放组队」恢复学生的操作权限。组队由教师手动控制，无需设置截止时间，重新开放时无需填写原因。

![名单锁定后显示重新开放组队](../assets/screenshots/003-teacher-locked.png)

从「开始学生组队」进入开放状态。停止前会提示待处理的申请和邀请将结束。锁定后的界面会显示当前状态和「重新开放组队」入口。

### 学生模块

![学生小组页全览](../assets/screenshots/003-student-overview.png)

从「我的课程」进入课程后选择「小组」。页面顶部展示组队状态和人数规则，下方展示本人的小组和申请、邀请。全览图是组长视角，未入组时页面会显示创建小组及可申请加入的组。

#### 1. 创建或加入课程小组

![未入组学生的组队界面](../assets/screenshots/003-student-join.png)

图中学生尚未加入小组。点击「创建小组」时可选填名称后缀，组号由系统分配。也可在招募列表中查看组号、组名、组长姓名和当前人数，点击「申请加入」。收到邀请后，对应小组显示「已收到邀请」。在「申请与邀请」核对组长姓名后可同意或拒绝。若组长已停用或不再有效在课，该小组会退出招募列表，已有邀请也需等教师处理组长后才能接受。

![受邀学生可同意或拒绝](../assets/screenshots/003-student-receive-invite.png)

未入组学生在创建弹窗填名称后缀，或在招募列表申请加入。发出申请后会显示「已申请」。受邀学生在「申请与邀请」中选择同意或拒绝。

#### 2. 管理当前小组

![组长管理本组和入组申请](../assets/screenshots/003-student-manage.png)

师生共用小组卡片，按组号、人数和组名显示。组长排在首位，成员逐行显示姓名和学号。宽屏右侧显示申请与邀请，窄屏时移到下方。组长可在成员行点击「移交组长」，核对姓名和学号后确认。

![组长查看未入组学生](../assets/screenshots/003-student-invite.png)

点击「邀请同学」，按姓名或学号搜索本课程有效且未入组的学生。已申请本组或已获本组邀请的学生不能重复邀请。满员时按钮显示「小组已满」。没有候选人时显示「暂无可邀请的同学」。

![发送后的邀请状态](../assets/screenshots/003-student-send-invite.png)

![移交组长前核对成员](../assets/screenshots/003-student-transfer.png)

![退出小组确认](../assets/screenshots/003-student-leave-group.png)

开放期间点击「退出小组」，确认即可退出，无需填写理由。组长退出时，由其他有效成员接任，无人可接任时小组解散。

---

## 3. 前端

### 文件关系图

箭头表示课程页面加载分组组件的关系。

```mermaid
flowchart TD
    T["TchCourseview.vue"] -->|分组选项卡| F["GroupFormation.vue"]
    S["StuCourseview.vue"] -->|小组选项卡| C["CourseGroups.vue"]
    F -->|教师模式与组队工具栏| C
    F --> L["GroupMemberList.vue"]
    C --> L
```

### 常见文件和功能

| 归属 | 文件 | 方法或入口 | 作用 |
| --- | --- | --- | --- |
| 003 独有 | [GroupFormation.vue](../../source/003-groups/web/GroupFormation.vue) | `load()`、`refreshAll()`、`open(group)`、`toggleMember(student, checked)` | 读取课程小组和学生名单。「刷新」同时更新名单和组队状态。建组或编辑时同步候选成员与已选成员。 |
| 003 独有 | | `save()`、`remove(group)`、`moveMember()`、`group-actions` 插槽 | 保存、删除和调组。通过插槽把「创建小组」「刷新」放入组队工具栏左侧。 |
| 003 独有 | [CourseGroups.vue](../../source/003-groups/web/CourseGroups.vue) | `load()`、`act(action, fields)`、`toggleFormation()`、`openFormation()`、`completeFormation()` | 教师端控制组队开关、保存人数规则和锁定。显示人数范围可行性提示，并根据接口返回的问题禁用锁定。 |
| 003 独有 | | `promptAction()`、`act(action, fields)` | 学生端显示本组、可招募小组和申请邀请，并提交建组、申请、邀约、退出等操作。 |
| `_shared` | [TchCourseview.vue](../../source/_shared/web/pages/TchCourseview.vue) | `tabDefs` | 「分组」选项卡加载 `GroupFormation.vue`。作业发布课程的「管理课程小组」也使用该组件。 |
| `_shared` | [StuCourseview.vue](../../source/_shared/web/pages/StuCourseview.vue) | `tabDefs` 中的 `groups` | 「小组」选项卡加载 `CourseGroups.vue`。 |
| `_shared` | [GroupCard.vue](../../source/_shared/web/shared/business/groups/GroupCard.vue) | `group`、`header`、`actions` | 师生共用卡片，组长置顶，其他成员按学号排序。 |
| `_shared` | [GroupMemberList.vue](../../source/_shared/web/shared/business/groups/GroupMemberList.vue) | `members`、`leaderId`、`status` 和 `actions` 插槽 | 复用姓名、学号和组长标记。调用组件可加上调组、移除等操作。 |
| `_shared` | [apiRequest.js](../../source/_shared/web/shared/base/api/apiRequest.js) | `api`、`messageOf(error)` | 发送课程分组请求并提取接口错误提示。 |
| `_shared` | [useRefresh.js](../../source/_shared/web/shared/ui/list/useRefresh.js) | `useRefresh(load)` | 触发教师分组页的数据刷新。 |
| `_app` | [page-routes.js](../../source/_app/web/src/page-routes.js) | 师生课程详情路由、`guardPageAccess(to)` | 注册师生课程详情入口并校验账户角色，综合页内再装配分组栏目。 |

---

## 4. 后端

### 文件关系图

分组路由分别处理组队状态和课程小组维护。组队操作和名单校验共用课程小组数据。

```mermaid
flowchart TD
    S["server.js"] --> R["groupApi.js"]
    R -->|状态与组队操作| F["formation.js"]
    R -->|课程小组查询与维护| G["courseGroups.js"]
    F -->|查组、建组、编号| G
    F -->|校验当前课程名单| H["shared/business/groupMembers.js"]
    G -->|读取课程小组及成员| H
    H --> D["database/db.js"]
```

### 常见文件和功能

| 归属 | 文件 | 方法或接口 | 作用 |
| --- | --- | --- | --- |
| 003 独有 | [groupApi.js](../../source/003-groups/server/groupApi.js) | `GET /api/courses/:id/group-formation`、`POST /api/courses/:id/group-formation` | 读取组队状态或提交操作，交给 `formation.js` 处理。 |
| 003 独有 | | 查询、新建、编辑、删除课程小组 | 负责路由和身份检查，调用 `courseGroups.js` 查询或写入。 |
| 003 独有 | [formation.js](../../source/003-groups/server/formation.js) | `getGroupFormation(courseId, user)` | 教师端返回有效在课人数、未组队名单和当前名单问题。招募列表与申请邀请返回 `leader_name`，申请邀请含 `student_username`。学生端仅开放期组长可获取 `ungrouped` 中未入组学生的姓名、学号和 ID。 |
| 003 独有 | | `applyGroupFormationAction(courseId, user, body)` | 在事务中处理开始、停止、锁定、调组和学生组队操作。`save_rules` 只允许在组队开放期间执行，避免旧页面误开组队。 |
| 003 独有 | [courseGroups.js](../../source/003-groups/server/courseGroups.js) | `listCourseGroups()`、`createGroup()`、`updateGroup()`、`removeGroup()`、`groupTitle()` | 维护当前课程小组，分配组号，校验成员、容量和组长。教师调整分组会记录操作，兼容旧客户端传入的可选原因。 |
| `_shared` | [groupMembers.js](../../source/_shared/server/shared/business/groupMembers.js) | `courseGroupsWithMembers()`、`courseGroupingIssue()` | 读取课程小组及成员，共用全班名单校验，检查有效在课学生是否全部且唯一入组、人数是否合规、组长是否有效。 |
| `_shared` | [access.js](../../source/_shared/server/shared/business/access.js) | `courseAccess(courseId, user, options)` | 校验课程归属、访问权限与归档后的写入限制。 |
| `_shared` | [requireAuth.js](../../source/_shared/server/shared/base/requireAuth.js) | `auth(req, res, next)` | 校验登录凭证，向分组路由提供当前用户。 |
| `_app` | [server.js](../../source/_app/server/src/server.js) | `groupApi` | 将课程组队与课程小组接口注册到 `/api`。 |
| `_app` | [database/db.js](../../source/_app/server/src/database/db.js) | `db` | 提供课程小组、成员、申请与邀请使用的 SQLite 连接。 |
| 002 课程管理 | [members/deletion.js](../../source/002-courses/server/members/deletion.js) | `removeStudent(courseId, studentId, user)` | 退课时清理课程组成员和待处理请求，必要时调整课程组长或移除空组。 |

---

## 5. 操作指南

### 教师模块

#### 1. 设置组队人数

> **实现原理**
>
> 固定人数使用相同的最少、最多人数。人数范围分别填写上下限。页面根据有效在课人数提示全班能否按当前规则分完。

**实现方法**

1. 在课程分组管理界面选「固定人数」或「人数范围」，填写每组人数或上下限。
2. 首次点「开始学生组队」时，`CourseGroups.vue` 的 `openFormation()` 一并提交设置。开放期间修改人数后，可点「保存规则」。
3. `act()` 调用 `POST /api/courses/:id/group-formation`。保存规则使用 `save_rules`，由 `applyGroupFormationAction()` 检查人数和组队状态。另一页面已停止组队时，旧页面的保存请求会被拒绝。

#### 2. 管理课程小组

> **实现原理**
>
> 教师维护和学生自行组队使用同一份课程名单。系统分配组号，名称后缀选填。每名学生在一门课程中最多进入一个组，组长必须是本组有效成员。

**实现方法**

1. 点「创建小组」或小组卡片上的「编辑」，在 `GroupFormation.vue` 勾选成员、指定组长，再点「保存」。`save()` 分别调用 `POST /api/courses/:id/groups` 或 `PUT /api/groups/:id`。
2. 点成员行的「调组」，选择目标组并确认。`moveMember()` 提交 `move`，服务端检查来源组和目标组的剩余名额。
3. 点小组卡片上的「删除」并确认，成员回到未分组名单。锁定后调整小组同样无需理由。操作成功后刷新小组与组队状态。

#### 3. 开始、停止和锁定分组

> **实现原理**
>
> 组队开关控制学生能否自行调整。锁定前系统核对全班，要求每名有效在课学生恰好加入一组、各组人数合规且组长有效。

**实现方法**

1. 从名单上方工具栏右侧点「开始学生组队」。`toggleFormation()` 发送 `open`，学生即可组队。
2. 点「停止学生组队」并确认，`stopFormation()` 提交 `review`，服务端结束待处理申请和邀请。教师可继续补员、调组。
3. 名单合规后，点变绿的「锁定分组」。`completeFormation()` 提交 `lock`，由 `courseGroupingIssue()` 再校验一次。按钮置灰时，按提示核对名单。
4. 停止或锁定后，可点「重新开放组队」，沿用已保存的人数规则。

### 学生模块

#### 1. 创建或加入课程小组

> **实现原理**
>
> 开放期间，未入组学生可自行建组、申请加入或接受邀请。加入已有组时，服务端检查学生资格、组长有效性及剩余名额。

**实现方法**

1. 从「我的课程」进入课程，点「小组」。未入组时可点「创建小组」，名称后缀可选，创建人成为组长。
2. 在招募列表点「申请加入」，等组长同意。收到邀请时，在「申请与邀请」中点「同意」或「拒绝」。
3. `CourseGroups.vue` 的 `act()` 提交操作。服务端在接受时重新检查名额与资格，入组成功后结束该学生在本课程中的其余待处理请求。

#### 2. 管理当前小组

> **实现原理**
>
> 开放期间，组长可管理本组，组员可以退出。停止或锁定后，学生仍可查看本组。重新开放后可继续操作。

**实现方法**

1. 组长在「我的小组」可修改名称后缀、点击「邀请同学」并在名单中「发送邀请」，也可处理入组申请。
2. 需要更换组长时，在本组成员行点「移交组长」并确认。若组长选择「退出小组」，由其他有效组员接任。没有有效组员时，服务端关闭小组。
3. `applyGroupFormationAction()` 检查权限和状态，`CourseGroups.vue` 用接口结果更新成员和请求列表。

---

## 6. 测试

| 层级 | 测试文件 | 测试内容 |
| --- | --- | --- |
| Web | [web-group-management.test.js](../../source/003-groups/test/web-group-management.test.js) | 教师创建小组时，保存进行中连续点击只提交一次。 |
| Web | [web-group-formation.test.js](../../source/003-groups/test/web-group-formation.test.js) | 固定人数设置、停止组队、锁定提示，以及学生申请后和关闭后的页面状态。 |
| Server | [server-group-formation.test.js](../../source/003-groups/test/server-group-formation.test.js) | 组长停用后拒绝申请和接受邀请，停止组队后拒绝旧页面保存规则。 |
| Server | [server-group-management.test.js](../../source/003-groups/test/server-group-management.test.js) | 锁定后免理由编辑、调组和删除、成员和组长校验、名单更新失败时的事务回滚。 |
| 浏览器 | [groups.spec.mjs](../../source/_app/test/browser/groups.spec.mjs) | 搜索、邀请、核对组长、接受邀请、满员、移交和退出。 |

在 `source/` 下运行 `node --test "003-groups/test/*.test.js"`。

相关测试还覆盖[锁定名单与作业发布](../../source/_shared/test/server-fixed-groups-require-exact-sizes-first-publication-requires.test.js)、[作业快照提交人校验](../../source/004-assignments/test/server-assignment-snapshots.test.js)、[退选后的名单快照与提交人调整](../../source/_shared/test/server-student-formation-batch-closing-frozen-roster-submitter.test.js)，以及[作业草稿返回后的分组刷新](../../source/_shared/test/web-group-draft-refreshes-on-return.test.js)。
