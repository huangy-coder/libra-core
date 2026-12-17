# 12. Allium 业务行为规格

> 规格文件：[`spec/libra-receiving.allium`](spec/libra-receiving.allium)（Allium v3）。Allium 是一种书写业务行为规格的文本语言。规格文件可以交给工具检查，也可以和程序实现分开审阅。本文件说明这份规格覆盖什么、它如何对应中文业务描述，以及哪些内容仍待确认。这份规格不逐行翻译代码，也不按控制器或数据库表的结构来写。

## 1. 规格范围

这份规格覆盖以下核心行为：

- 收货单的创建、按步骤计划逐步完成和提交。收货单是一次车辆到场后从进场到出场的整次收货业务单据。步骤是这张单必须依次完成的一个业务动作。
- 申请异常和审批决定。审批是外部审批人对例外情况作出的批准或拒绝。
- 来源的预占、消费、释放和到期。来源是外部系统提供的一条可收货资格记录，带有有效期和使用状态。预占是先把来源标给某张订单，消费是提交时正式用掉，释放是终止时归还，到期是超过有效期后失效。
- 满足证据要求后才能完成步骤。证据是现场照片、录像等证明步骤已按要求完成的材料。
- 称重快照的绑定和作废。称重快照记录一次称重的重量和现场情况。绑定是把这次称重记到一张收货单的某个步骤上。作废是取消这条绑定。
- 记录异常发现。异常发现是只追加、不修改收货单的异常记录。

这份规格不包含以下内容：

- 53 个业务类型的名称、材料与供应商字段、OA（公司审批系统）表单字段，以及每种类型的当前步骤顺序。这些属于数据或配置，不是固定代码行为。
- 网页接口路径、数据传输对象（DTO，系统接口之间传的数据结构）、数据库表、消息队列（MQ）协议、摄像头厂商的软件开发工具包（SDK），以及旧数据的抽取、转换和加载（ETL）流程。
- 外部 OA 和 ERP（企业资源计划系统）自己的审批逻辑。本规格只把 `ApprovalDecided` 当作由外部送来的审批结果触发。
- 无法从仓库确认的业务判断，例如某项操作是否必须审批，或者审批只用于提示。这类内容放在待确认问题中。

证据来源与写法：本规格按 DISTILL 方法提炼。DISTILL 是本项目的规格提炼流程。它从业务规则、用例、领域模型文档和源码证据中找出可确认的行为，再写成不依赖具体程序的规格。主要来源是 `06-业务规则清单.md`、`05-业务用例与流程.md`、`08-领域模型设计.md` 和各领域证据稿。领域模型是描述业务概念和规则的模型。文中 BR-、UC-、INV- 开头的编号分别指业务规则、业务用例和业务不变量。

规格写的是希望系统满足的行为。它把可确认的业务规则写成规范，并写出最重要的不变量，也就是始终必须成立的条件。这些条件包括按步骤计划顺序完成、证据前置要求和来源有效期。当前实现对这些条件有缺口，尤其 BR-120、BR-106、BR-433。因此，不能把这份规格当作“源代码已经全部实现”的证明。现状差异见 `09` 与 `11`。

### 1.1 对原代码的简化与收紧假设（必须知道）

- 并非每一步都必须提交证据。`StepProgress.evidence_required` 是一个由步骤配置推导出的开关。只有它为 true 时，才要求 `EvidenceSubmission.satisfied` 为 true。`haveAttFlag` 和 `dvdCheckFlag` 的精确分类，以及免除此要求的情形（吊钩秤，即吊在吊钩上的称重设备。场内卸货等），见 BR-602、BR-605。本规格没有展开这些细节。
- 最后一步不要求所有收货明细都有确定的非空数量。29 个业务类型没有数量认定步骤（代码中常写作 identity）。因此 `confirmed_qty` 可以为 null。只有它有值时，才由不变量 `INV-ConfirmedQuantityIsNonNegative` 约束它大于等于 0。
- 七族恒等式公式、退租和调拨等特有步骤，以及 53 种类别的实际 StepConfig 不在本简化规格内。恒等式是本系统用来判断数量是否成立的计算式。退租是归还租用的周转材料。调拨是物料从一个项目或仓库转到另一个项目或仓库。有关公式见 `06` 与 `数量认定` 证据稿。
- `ApprovalCase.pending` 的规则由外部触发 `DispatchApprovalToAuthority` 直接保证（ensure），没有用查询关联记录（join lookup）的方式。没有接口入口（surface，规格里用来声明哪个界面或接口提供触发事件）时，可达性检查（reachability，判断某个状态或事件能否被触发到的检查）证明不了它。见第 6 节。
- 本规格把步骤顺序和证据前置要求写成希望达到的行为。当前服务端的缺口见 BR-120、BR-602。

## 2. 业务实体与关系（Allium 概念）

Allium 里的实体是有标识、会随事件改变状态的一组字段。下表列出规格实体与业务概念的对应关系。

| Allium 实体 | 业务含义 | 关键关系与状态 | 中文业务依据 |
|---|---|---|---|
| `ReceiptOrder` | 收货单，也是聚合根。聚合是一组需要一起校验和保存的业务对象，聚合根是这一组对象的唯一入口 | 1→N `StepProgress`、`ReceiptLine`、`ApprovalCase`。0 到 1 个 `SourceEntitlement`。状态 `in_progress` → `submitted` 或 `terminated` | UC-101、UC-102、UC-106。INV-01 至 INV-04 |
| `ReceiptLine` | 收货明细及数量结果 | 属于一张收货单。有 delivered、counted、net、confirmed 等量值 | UC-203、UC-204。BR-221 至 BR-231 |
| `StepProgress` | 步骤进度 | `pending` → `completed`。`next_step` 必须匹配 | UC-102。BR-120 的目标是服务端强制 |
| `EvidenceSubmission` | 步骤证据是否满足要求的记录 | 由 order 和 step_code 决定是否 satisfied | BR-602、BR-605。目标中的证据聚合 |
| `SourceEntitlement` | 来源资格及占用状态 | `unused` → `reserved` → `consumed`、`released` 或 `expired`。`reserved_for` 指向订单 | BR-306、BR-309、BR-311 至 BR-313 |
| `ApprovalCase` | 审批事项，用于异常、出门条（车辆离场前的凭证）、复核（对已做检查的再次确认）或独立过磅（单独发起的一次过磅） | `creating` → `pending` → `approved` 或 `rejected`。也有 `creation_failed`。`decision_applied` 防止重复应用 | BR-401 至 BR-434。目标中要求幂等应用，即重复提交同一请求只生效一次 |
| `WeighingSession` | 终端称重会话，也就是车辆从在磅上到在磅下的一次观察段 | `off_scale` 或 `on_scale`。有 `bound_order`、`bound_step_code`、`is_bindable` | BR-501、BR-506、BR-507 |
| `ExceptionFinding` | 异常发现记录 | 只追加历史，不改订单 | RecExcLog。BR-117、BR-118 等 |

这些实体的关系如下：

- `ReceiptOrder.steps`、`.lines`、`.approvals` 都是以 `with order = this` 定义的 1 对 N 关系。
- `SourceEntitlement.reserved_for` 最多指向一张订单。本规格暂不建模可在多个业务中重复使用的来源额度，见待确认问题。
- `WeighingSession.bound_order` 是订单引用，不是订单聚合的内部状态。
- `ApprovalCase.status` 变成 `approved` 只表示审批通过。业务效果由 `ApplyWeighToMobileApproval` 这类显式规则应用，并用 `decision_applied` 保证同一个审批只应用一次。

## 3. 规则一览（按 Allium 中的 rule）

规则说明在什么条件下能做什么，做完后哪些事实必须成立。`when` 是触发或事件。`requires` 是前置条件。`ensures` 是完成后必须成立的结果。下表保留规则英文名和对应的中文规则编号。

| 规则名 | 触发（外部、状态或时间） | requires（关键） | ensures（关键） | 对应中文规则 |
|---|---|---|---|---|
| `CreateReceiptOrder` | `CreateReceiptOrder(project_code, business_type, car_no, step_plan)` | step_plan 非空 | 建单 `in_progress`，`next_step=first_step`，循环创建状态为 pending 的 StepProgress，发出 `ReceiptOrderCreated` | BR-101、BR-102、BR-103。UC-101 |
| `CompleteNonFinalStep` | `CompleteReceiptStep(order, step_code)` | step 存在且待完成，并等于 next_step。没有阻断中的审批。仅当 `step.evidence_required` 为 true 时要求 evidence 已满足。`next_step_after` 非空 | step=completed、记录首次完成时间、更新 next_step、发 `ReceiptStepCompleted` | BR-105、BR-113、BR-120（目标）、BR-602。UC-102 |
| `CompleteFinalStepAndSubmit` | 同上。`next_step_after=null` | 最后一步且满足需要的证据。不要求所有明细都有确定量（29 类没有 identity） | step=completed。order=submitted。completed_at=now。发 `ReceiptOrderSubmitted` | BR-114、BR-423。UC-106 |
| `TerminateReceiptOrder` | `TerminateReceiptOrder(order, reason)` | in_progress | terminated、completed_at、发 `ReceiptOrderTerminated` | BR-109。UC-104 |
| `RecordEvidence` | `RecordEvidence(order, step_code, satisfied)` | order 为 in_progress。step 存在 | 创建 EvidenceSubmission | BR-601、BR-602、BR-605。UC-603 |
| `ReserveSourceForOrder` | 外部 reserve(order, source) | 同项目。unused。`valid_until > now`。order.source 为空 | source 为 reserved。reserved_for=order。order.source=source | BR-306、BR-308、BR-309 |
| `ConsumeSourceOnSubmit` | order 状态变为 submitted | source 非空且为 reserved | source 为 consumed。清空 reserved_for | BR-311、BR-306。希望达到更强的一致性 |
| `ReleaseSourceOnTermination` | `ReceiptOrderTerminated` | source 为 reserved | source 为 released。清空 reserved_for | BR-311 至 BR-313。UC-109、UC-104 |
| `ExpireUnusedSource` | 时间：`source.valid_until < now` | status=unused | status=expired | BR-309 |
| `RequestExceptionApproval` | `RequestExceptionApproval(order, detail_code)` | in_progress。没有阻断中的审批 | 新建 ApprovalCase，type=exception，status=creating | BR-401、BR-405、BR-408、BR-412 |
| `DispatchApprovalToAuthority` 与 `FailApprovalCreation` | 外部 | status=creating | pending 或 creation_failed | BR-401、BR-434 |
| `ApproveApproval` 与 `RejectApproval` | `ApprovalDecided(approval, approved)` | pending。approved 为真或假 | approved 或 rejected。记录 decided_at | BR-414、BR-433（目标是最终状态） |
| `ApplyWeighToMobileApproval` | approved transition | exception 且 detail=WEIGH2MOBILE。未应用。订单 in_progress | decision_applied=true。actual_mode=converted_mobile。business_type=mobile_counterpart | BR-409。UC-402 |
| `RecordWeighSnapshotBinding` | `BindWeighSnapshot(session, order, step_code)` | is_bindable。order 为 in_progress。对应步骤为 pending | 绑定 order 和 step | BR-501、BR-506。UC-504 |
| `VoidWeighSnapshotBinding` | `VoidWeighSnapshot(session, order, step_code)` | 同一会话已绑定相同的 order 和 step | 清空绑定，并确保只清本次绑定 | BR-507。目标改造 |
| `RecordExceptionFinding` | `RecordExceptionFinding(order, finding_code)` | in_progress | 新建 ExceptionFinding | 异常日志。UC-104、UC-105 |

### 3.1 关键前置条件与不变量的 Allium 表达

下面摘录 `CompleteNonFinalStep` 的关键部分。`let` 行按订单和步骤码取出步骤。读完这段，可以对照上面的规则表。

```allium
rule CompleteNonFinalStep {
    when: CompleteReceiptStep(order, step_code)
    let step = StepProgress{order: order, step_code: step_code}
    requires: order.status = in_progress
    requires: step.status = pending
    requires: step.step_code = order.next_step
    requires: not order.has_blocking_approval
    requires: not step.evidence_required or exists EvidenceSubmission{order: order, step_code: step_code, satisfied: true}
    ensures: step.status = completed
    ensures: order.next_step = next_step_after(order.step_plan, step_code)
}
```

- `has_blocking_approval` 是派生值，即从其他字段计算出来的值。只要存在类型不是独立过磅、状态为 `creating` 或 `pending` 的审批，它便是 true。它对应 BR-105。BR-105 也说明独立过磅审批不阻断订单。
- `is_bindable` 是 `WeighingSession` 的派生值。在磅上、重量不低于 `config.min_valid_weight_kg`、尚未绑定订单，三者都成立时才能绑定。它对应 200KG 阈值和 BR-506。
- `ApprovalCase.decision_applied` 用来防止同一个审批重复应用。`status=approved` 还不是业务效果已经生效的充分条件。
- `next_step_after`、`first_step`、`new_receipt_no`、`mobile_counterpart` 和 `evidence_required_for` 是黑盒函数。`evidence_required_for` 根据业务类型和步骤码推导这一步是否需要证据，规则来自步骤配置。黑盒函数只说明输入和输出，不展开实现。它们表达可配置的业务映射或编号生成，具体算法由配置或领域服务实现，不写进规格。领域服务是处理某个业务动作、又不属于某一个对象的一段业务逻辑。

## 4. 时间约束（规格内）

下表列出规格里的时间与数值配置。它们用来表达规则，不等于数据库中的实际配置。

| 约束 | Allium | 来源或备注 |
|---|---|---|
| 有效称重下限 | `config.min_valid_weight_kg = 200`。`WeighingSession.is_bindable` | 终端和订单的阈值一致，单位 KG |
| 二次过磅窗口 | `config.reweigh_window = 24.hours`。规则草图中引用了它，本版 Allium 没有为它单独建规则 | BR-405。源码里可配置的真值还在待确认问题中 |
| 自动复核延迟 | `config.auto_review_delay = 4.seconds` | 记录现在的意图，不建议新实现依赖 sleep（让线程等待一段时间） |
| 审批重试 | `approval_retry_delay=30.minutes`。`approval_retry_limit=3` | 通过消息队列 `OA_CHECK` 重试。超过后丢弃（现状），新实现应把失败记录为可观察状态 |
| 来源到期 | `ExpireUnusedSource` 时间触发，`valid_until < now` | BR-309。到期日当天仍有效。已使用（USED）的来源不自动过期 |

时间规则有局限。`reweigh_window` 等值在 `.allium` 中只是 config，不代表数据库里的实际配置。`valid_until` 与预占、消费之间的竞态（两个动作都满足条件时的先后冲突）由 `allium analyse` 发现，见下节。

## 5. 业务角色和边界（规格与外部）

- `SiteOperator` 是现场收货或磅房操作人。他提交步骤、证据和称重绑定，这些操作来自外部用户输入。
- `Approver` 是 OA 审批人。审批决定来自外部的 `ApprovalDecided`。系统不模拟审批人的权限或 OA 节点。
- `system` 或设备包括秤、相机和记录仪。它们通过 `WeighSnapshot` 和 `Evidence` 这个外部边界输入数据。本规格不定义它们的技术协议。
- 外部对象包括 `OaApproval`、`Project` 和 `Source` 主数据，以及 `WeighingTerminal`。主数据是跨系统共用的项目和来源等基础数据。本规格用黑盒函数、外部触发和 ID 引用表达这些对象，不把 OA 表结构、网页接口或设备 SDK 写进领域规则。
- Allium 只说明谁可以触发行为。仓库里真实的角色与功能授权在 BladeX（本系统使用的基础开发平台）、OA 和网关里。本文不另造权限规则。

## 6. 校验结果（可复现）

用 Allium 命令行工具（CLI）3.10.0（支持语言版本 1、2、3）检查 `spec/libra-receiving.allium`。检查结果保存在 `evidence/allium-check.json` 和 `evidence/allium-analyse.json` 中。

`allium check` 的结果是 0 个错误（error）、12 个警告（warning）、29 个信息（info）。由于存在 warning，命令行退出码是 1。

- 12 个 warning 由两部分组成。外部实体 `Operator` 没有可识别的治理来源，1 条。状态机（列出状态以及什么事件让状态变化）的 `unreachableValue`（不可达取值）、`unwitnessedTransition`（没有见证事件的转移）、`noExit`（没有出向转移）提醒共 11 条。
- 29 个 info 由两部分组成。本规格未引用的字段 15 条。外部触发没有 `surface` 提供 14 条。`surface` 是规格中声明某个触发由哪个界面或接口提供的入口。这里没有建模应用边界，所以没有 surface。
- 原因归因 [推断]：多数规则用 join lookup 找到步骤实体，检查器可能没有沿着这种查询追踪状态变化。`ApprovalCase.pending` 由 `DispatchApprovalToAuthority` 直接 ensure，并非 join lookup，仍报 warning。可能因为无 surface 的外部触发不可达。官方没有解释。能确认的只有 0 error，不能声称这些状态变化的含义已经得到验证。
- 警告不是语法错误。警告也不表示规则已被证明成立。

`allium analyse` 的退出码是 1，表示存在开放的 finding（发现项），不代表语法错误。输出有 12 个 `unreachable_trigger`（不可达触发）和 1 个 conflict（冲突）。冲突位于 `ReserveSourceForOrder` 与 `ExpireUnusedSource` 之间。两条规则都可能在来源处于 `unused` 时同时满足：前者要求改成 `reserved`，后者要求改成 `expired`。这对应真实的边界竞态。来源刚过期时，预约和到期只能有一个成功。设计时需要条件更新或版本号检查，并在更新时同时检查有效期。输出见 `evidence/allium-analyse.json`。

本规格没有写 `surface`。它聚焦领域行为，没有建模界面或接口的提供者。这也是 `unreachable_trigger` info 的来源。接入实现后，需要补充 surface、写契约测试（验证实现是否遵守约定的测试），或直接把规则映射到实现来验证。

## 7. 与中文业务描述的对应关系

下表把 Allium 里的名字对应到中文业务描述、规则编号或用例编号。

| Allium 片段 | 中文术语 | 规则或用例 |
|---|---|---|
| `ReceiptOrder.status in_progress|submitted|terminated` | 收货中、已提交、异常终止 | BR-114、BR-121、BR-122。07 状态机 |
| `StepProgress.status` + `next_step` | 步骤未完成、已完成、下一步 | BR-113、BR-120。目标中的步骤顺序约束 |
| `Quantity` 字段和不变量 | 人工点数量、净重、确定量 | BR-221 至 BR-231。本规格不包含七族公式全文，公式在 06 与数量证据稿中 |
| `has_blocking_approval` | 尚在创建或待审批的非独立过磅审批会阻断下一步 | BR-105、BR-429 |
| `SourceEntitlement` | 来源资格、占用、释放和失效 | BR-306、BR-309、BR-311 至 BR-313 |
| `WeighingSession`、`is_bindable` | 磅上观察段、称重快照、只能绑定一次 | BR-501、BR-506、BR-507。UC-504 |
| `EvidenceSubmission` | 步骤要求的附件或录像是否齐全 | BR-602、BR-605、BR-601 |
| `ExceptionFinding` | 异常日志，不驱动审批 | RecExcLogType。不启动审批 |

## 8. 未进入 Allium 的核心业务知识（必须在重新实现时补规格）

1. 七族恒等式的具体数学公式及其适用业务类型、单位、取整方式和超收、退租规则。原代码用 GuiGe、Zt、Pl、QzCt、QzFct、TzCt、TzFct 命名七组公式。它们已在 `06` 与 `evidence/证据提炼稿/数量认定.md` 中。这些公式适合继续拆成 Allium 规则或延后定义的函数。当前规格只抽象了 `Quantity` 实体和一条非负不变量，没有把复杂公式写成已经完成。
2. 53 个业务类型及其步骤计划。它们属于配置数据和映射，不应硬编码进行为规格。它们应作为 `ReceivingPolicy` 数据或延后定义的规格。
3. 各业务类型专属分支，包括退租、调拨、废旧物资、垃圾外运、赔偿、内部转运、回访或“四乱”、吊牌等。吊牌是挂在钢筋上的标识牌，识别方式包括二维码和文字提取。这些分支在 `05` 和领域证据稿中有记录，需要按目标业务扩展。
4. 当前缺陷与待确认问题。本规格对步骤顺序、证据前置要求、来源到期与预约互斥、审批重复应用表达的是规范化目标，不是已实现事实。见 `11` 与 `09`。
5. 外部审批与设备协议。本规格只在边界提及它们，不写协议细节。

## 9. 待确认问题（Open questions，从规格与证据稿汇总）

- 服务端是否必须拒绝步骤计划中不是 `next_step` 的步骤？当前代码接受任何存在的步骤（Open question 1、BR-120）。
- CANCEL（取消）和无来源的 WEIGH2MOBILE 是否真的免审批直接删单？WEIGH2MOBILE 是过磅转移动。类型枚举（固定的业务类型代码）、审批回调（外部系统通知审批结果）和入口的写法互相冲突。
- 流程配置表 `rec_process_config` 的真实阈值和项目覆盖优先级是什么？仓库里没有初始化数据。
- 黑名单（禁止进场的车牌名单）、智证（向外部服务核验车辆进场记录的校验）和一车多收（同一车辆还有其他未完成收货单）返回 `UN_PASS`（不通过）时，服务端是否应当阻断？当前代码只把结果回传给前端并写日志。
- `GuiGe` 计算中的下偏差 `pc` 是否应当生效？当前代码把它写死为 0。
- 不同业务类型下，用户点数字段的单位是什么？可能是 kg、吨或合同计价量。
- 可以在多种业务中重复使用的 8 类来源，是否有数量或次数上限？本规格没有建模这类上限，当前代码也没有限制。
- 大华（摄像头厂商）的 AI（人工智能）证据是否应当影响收货单放行？当前 AI 输出没有 recNo 关联，也没有订单效果。
- 数据库默认值、唯一索引（防止重复记录的约束）、租户（多个客户共用系统时的数据隔离单位）范围，以及真实授权边界是什么？
- 所有业务类型的真实 step_config 和运营阈值是什么？这些值需要从生产配置导出后才能校准 Allium 规格。

这份 Allium 规格足以让新团队对“订单、步骤、证据、来源、审批、称重”的核心行为形成可执行的共同理解，也能在任何语言或框架下实现。它不是完整系统规格，不包含 53 个业务类型的全部公式、配置、权限和硬件。

---

**关联文档**：[业务规则总表](06-业务规则清单.md) · [业务不变量](09-业务不变量.md) · [状态机](07-生命周期与状态机.md) · [待确认问题](insights/待确认业务问题.md)
