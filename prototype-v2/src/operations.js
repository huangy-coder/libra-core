// Libra Core Prototype V2 - Site Operations & Governance Views
// Runtime workbench executes the REAL Flowable flow, LiteFlow chains, and AMIS pages from job.snapshot

function computeJobQty(j) {
  const order = getOrderOrDefault(j.orderKey);
  const pol = getTemplatePolicySummary(j.snapshot);
  const net = Math.max(0, order.gross - order.tare);
  if (j.orderKey === 'return' || !j.orderKey) return Number((net / 1000).toFixed(order.precision));
  return Number((net / (pol.density || 2400)).toFixed(order.precision));
}

function getJobNode(j) {
  return j.snapshot.flow.nodes.find(n => n.id === j.currentNodeId) || j.snapshot.flow.nodes[0];
}

function activeRequestOf(j) {
  return state.requests.find(r => r.jobId === j.id && !r.resubmitted && r.state !== '通过');
}

function billOfJob(j) {
  return state.bills.find(b => b.jobIds.includes(j.id) && !b.superseded);
}

function computeQuota(orderKey) {
  const o = ORDERS[orderKey];
  let used = o.base, held = 0;
  for (const j of state.jobs.filter(x => x.orderKey === orderKey)) {
    if (j.done) used += j.finalQty;
    else if (!j.unreserved) held += j.ship;
  }
  return { used, held, left: o.planned - used - held, total: o.planned };
}

function renderQuotaBlock(orderKey) {
  const q = computeQuota(orderKey), o = ORDERS[orderKey];
  const pct = v => Math.min(100, Math.max(0, v / q.total * 100));
  return `<div class="quotaBody">
    <div class="row between quotaTop"><span>${orderKey === 'return' ? '剩余可退额度' : '剩余可收额度'}</span><strong>${fmtNum(Math.max(q.left, 0), o.precision)} <small>${o.unit}</small></strong></div>
    <div class="bar"><b style="width:${pct(q.used)}%"></b><b style="width:${pct(q.held)}%"></b></div>
    <div class="legend">${pair('<i></i>已完结', fmtQty(orderKey, q.used))}${pair('<i></i>在途预留', fmtQty(orderKey, q.held))}${pair('<i></i>供货总量', fmtQty(orderKey, q.total))}</div>
  </div>`;
}

function jobStatusTag(j) {
  const req = activeRequestOf(j);
  if (req) return tag(req.state === '驳回' ? '审批驳回' : '待审批 · ' + req.who, 'orange', true);
  if (j.done) return tag(j.gatePassCode ? '已核发离场' : '作业完成', 'green', true);
  const node = getJobNode(j);
  if (node?.type === 'approval') return tag('待 ' + (node.approver || '审批'), 'orange', true);
  return tag(node ? node.label : '作业中', 'blue', true);
}

function renderJobStepsBar(j) {
  const steps = getOrderedFlowSteps(j.snapshot.flow);
  const curIdx = steps.findIndex(s => s.id === j.currentNodeId);
  const effectiveIdx = j.done ? steps.length : (curIdx >= 0 ? curIdx : j.completedNodeIds.length);
  return `<div class="steps">${steps.map((s, i) => {
    const isPast = j.done || j.completedNodeIds.includes(s.id) || i < effectiveIdx;
    const isNow = !j.done && s.id === j.currentNodeId;
    return `<div class="step ${isNow ? 'now' : isPast ? 'past' : ''}"><b>${isPast && !isNow ? ico('Check', 13) : i + 1}</b><span>${h(s.label)}</span></div>`;
  }).join('')}</div>`;
}

// ---------- 1. Site Workbench (PC Desk Mode vs Step-Guided Focus Mode) ----------
function workplacePage() {
  const j = state.jobs.find(x => x.id === state.currentJobId) || state.jobs[0];
  state.currentJobId = j.id;
  const o = getOrderOrDefault(j.orderKey);
  const hasOrder = Boolean(j.orderKey && ORDERS[j.orderKey]);
  const node = getJobNode(j);
  const req = activeRequestOf(j);
  const focused = state.workbenchMode === 'focus';
  const pol = getTemplatePolicySummary(j.snapshot);
  const pg = node?.pageId ? j.snapshot.pages[node.pageId] : null;
  const chain = node?.chainId ? j.snapshot.chains[node.chainId] : null;

  const switcher = seg([
    ['desk', '磅房模式', "state.workbenchMode='desk';render()", 'PanelsTopLeft'],
    ['focus', '分步模式', "state.workbenchMode='focus';render()", 'ListOrdered']
  ], state.workbenchMode);

  const head = intro('收货工作台', switcher + confirmBtn('新建收发单', 'openNewJobModal()', 'Plus'),
    `<span class="workDate">${ico('CalendarDays', 15)}${DAY}</span>` + tag(`${j.snapshot.name} V${j.snapshot.version}`, 'blue'));

  // Main task area (driven by Flowable node + AMIS page + LiteFlow chain!)
  let taskBody = '';
  if (req) {
    taskBody = `<div class="taskNotice">
      ${ico('CircleAlert', 30)}
      <h2>${h(req.kind)} · ${req.state === '驳回' ? '审批被驳回' : 'Flowable 已挂起，等待 ' + h(req.who) + ' 审批'}</h2>
      <p>${h(req.comment || req.reason)}</p>
      <small>当前停在 Flowable 节点「${h(req.stage)}」 · 审批通过后由网关自动恢复执行。</small>
    </div>${renderCameraPair(j.orderKey)}`;
  } else if (j.done) {
    taskBody = `<div class="calc">
      <div class="calcHead row between">
        <div><span>${j.gatePassCode ? '已核发离场确定量' : '已锁定确定量'}</span><h2>${fmtQty(j.orderKey, j.finalQty)}</h2></div>
        ${tag('数量已锁定 · 不可直接修改', 'green', true)}
      </div>
      ${pair('执行模板快照', `${h(j.snapshot.name)} V${j.snapshot.version}`)}
      ${pair('供货依据', hasOrder ? `${o.code} · ${h(o.vendor)}` : '无（独立作业模板）')}
      ${j.gatePassCode ? pair('出门条许可', `${tag(j.gatePassCode + ' · 已核发', 'green')} 有效期 ${pol.validHours} 小时`) : ''}
      ${renderCapturedAmisSummary(j)}
    </div>`;
  } else if (node.type === 'approval') {
    taskBody = `<div class="taskNotice">
      ${ico('UserRound', 30)}
      <h2>流程审批节点 · ${h(node.label)}</h2>
      <p>当前流转至 Flowable 简单审批节点（D-35），指定审批成员为 <b>${h(node.approver)}</b>。</p>
      <small>点击下方“模拟审批”以 ${h(node.approver)} 身份执行通过或驳回。</small>
    </div>${renderCameraPair(j.orderKey)}`;
  } else if (pg) {
    taskBody = `<div class="runtimeNodeMeta row between wrap">
      <div class="row wrap">
        ${tag('Flowable 节点：' + node.label, 'blue')}
        ${chain ? tag('LiteFlow：' + chain.name, 'purple') : ''}
        ${tag(pg.pageKind === 'hybrid' ? 'AMIS + 插件专页' : 'AMIS 配置页', 'gray')}
      </div>
      <button type="button" class="btn link" onclick="jumpEditActiveNode()">在工作室编辑此节点 →</button>
    </div>
    ${renderAmisPageGrid(pg, {
      job: j,
      orderKey: j.orderKey,
      formValues: j.formValues,
      proofMode: pol.proofMode,
      stage: node.id.includes('out') ? 'tare' : 'gross',
      previewOnly: false,
      showPluginOrigin: false
    })}`;
  } else {
    taskBody = `<div class="soft">当前节点「${h(node.label)}」未绑定页面，请在业务模板工作室配置。</div>`;
  }

  // Last LiteFlow execution trace ribbon (proves live LiteFlow execution inside workbench!)
  const traceBar = j.lastTrace ? `<details class="runtimeTrace" ${state.traceExpanded ? 'open' : ''} ontoggle="state.traceExpanded=this.open">
    <summary class="row between">
      <span>${ico('Zap', 14)} 最近一次 LiteFlow 节点内执行：<b>${h(j.lastTrace.chainName)}</b> → 结果码 ${tag(j.lastTrace.resultCode, j.lastTrace.resultCode === 'PASS' ? 'green' : 'orange')}</span>
      <small class="muted">${j.lastTrace.totalMs}ms · ${j.lastTrace.trace.length} 组件（展开追踪）</small>
    </summary>
    <div class="traceList">${j.lastTrace.trace.map(t => `<div class="traceRow ${t.status}">
      <span class="trMode">${h(t.mode)}</span><b>${h(t.compName)}</b><span class="trOut">${h(t.output)}</span><time>${t.durationMs}ms</time>
    </div>`).join('')}</div>
  </details>` : '';

  // Footer CTAs
  const b = billOfJob(j);
  let leftCta = '', rightCta = '';
  if (req) {
    leftCta = link('单据溯源', `traceJob(${j.id})`);
    rightCta = req.state === '驳回'
      ? confirmBtn('重新提交申请', 'openReportModal()', 'RotateCcw')
      : confirmBtn(`模拟 ${req.who} 审批`, `openReviewModal(${req.id})`, 'ClipboardCheck');
  } else if (j.done) {
    leftCta = btn('查看完整证据链', `traceJob(${j.id})`, 'FileSearch');
    rightCta = j.gatePassCode
      ? confirmBtn('查看出门条台账', "state.reqTab='passes';go('requests')", 'BadgeCheck')
      : hasOrder && j.orderKey !== 'return'
        ? confirmBtn(b ? '查看结算草稿' : '生成结算草稿', b ? `openBillDetail(${b.id})` : `openPrepareBill(${j.id})`, 'ReceiptText')
        : confirmBtn('查看全部收发单', "go('jobs')", 'ClipboardList');
  } else if (node.type === 'approval') {
    leftCta = link('单据溯源', `traceJob(${j.id})`);
    rightCta = confirmBtn(`模拟 ${node.approver} 审批`, `openNodeApprovalModal(${j.id})`, 'ClipboardCheck');
  } else {
    leftCta = btn('异常申请', 'openReportModal()', 'TriangleAlert', 'exception');
    rightCta = btn('抓拍留证', 'manualCapture()', 'Camera') +
      btn(node.actionLabel || '确认提交', 'advanceCurrentJob()', '', 'primary major', 'ArrowRight');
  }

  const workCard = `<article class="card workspace">
    <div class="jobHead row between">
      <div class="row wrap"><span class="plate">${h(j.plate)}</span><h2>${o.name} ${o.spec}</h2>${jobStatusTag(j)}</div>
      ${btn('单据溯源', `traceJob(${j.id})`, '', 'quiet', 'ChevronRight')}
    </div>
    ${focused ? '' : renderJobStepsBar(j)}
    <div class="task">${taskBody}</div>
    ${traceBar}
    <div class="action row between"><div class="row">${leftCta}</div><div class="row">${rightCta}</div></div>
  </article>`;

  const infoCard = `<section class="card info">
    ${boxHead('收发单上下文', iconBtn('History', '完整操作记录', `traceJob(${j.id})`))}
    <div class="infoList">
      ${pair('收发单号', link(jobCode(j), `traceJob(${j.id})`))}
      ${pair('模板快照', `${h(j.snapshot.name)} <b>V${j.snapshot.version}</b>`)}
      ${pair('供应商', h(o.vendor))}
      ${pair('作业部位', h(o.note))}
      ${pair('申报数量', `<b>${fmtQty(j.orderKey, j.ship)}</b>`)}
      ${pair('告警策略', pol.alarmAction === 'record' ? '仅留证放行' : '阻断并走审批')}
      ${pair('进场时间', j.at)}
    </div>
    <div class="quota">${hasOrder
      ? boxHead('收货额度', link(o.code, `openOrderDetail('${j.orderKey}')`, 'ArrowUpRight')) + renderQuotaBlock(j.orderKey)
      : boxHead('收货额度', tag('独立作业', 'gray')) + '<p class="subSmall">本模板未绑定外部采购订单，按独立现场作业事实归档，不占用合同额度。</p>'}</div>
  </section>`;

  const guideCard = `<section class="card guide">
    ${boxHead('作业步骤', tag(j.done ? '已完成' : node.label))}
    ${renderJobStepsBar(j)}
    <p class="hint">当前按「${h(j.snapshot.name)} V${j.snapshot.version}」流程快照执行。所有校验由服务端确认，不支持离线提交（D-40）。</p>
    ${btn('切换作业车辆', 'openChooseJobModal()', 'ArrowLeftRight')}
  </section>`;

  return head +
    `<div class="desk ${focused ? 'focus' : ''}">${focused ? guideCard : ''}${workCard}${focused ? '' : infoCard}</div>` +
    (focused ? `<div class="focusInfo">${infoCard}</div>` : renderJobTableCard(false));
}

function jumpEditActiveNode() {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  if (!j) return;
  const tplKey = j.snapshot.key;
  if (state.templates[tplKey]) {
    state.templateKey = tplKey;
    state.selectedFlowNodeId = j.currentNodeId;
    state.studioView = 'flowable';
  }
  go('templates');
}

function updateAmisField(fieldName, val, previewOnly) {
  if (previewOnly) {
    state.amisPreviewValues[fieldName] = val;
    if (fieldName === 'slumpMm') render();
    return;
  }
  const j = state.jobs.find(x => x.id === state.currentJobId);
  if (!j) return;
  j.formValues[fieldName] = val;
  if (fieldName === 'slumpMm') render();
}

function signWidgetField(fieldName, previewOnly) {
  const sig = `${CURRENT_USER} / 司机王师傅 已签`;
  if (previewOnly) {
    state.amisPreviewValues[fieldName] = sig;
    render();
    return toast('预览画布已模拟手写签字');
  }
  const j = state.jobs.find(x => x.id === state.currentJobId);
  if (!j) return;
  j.formValues[fieldName] = sig;
  addJobAudit(j, '完成插件电子手写签名并写入证据链');
  render();
  toast('已完成电子手写签字存证');
}

function advanceCurrentJob() {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  if (!j || j.done || activeRequestOf(j)) return;
  const node = getJobNode(j);
  const pg = node.pageId ? j.snapshot.pages[node.pageId] : null;
  const chain = node.chainId ? j.snapshot.chains[node.chainId] : null;
  const o = getOrderOrDefault(j.orderKey);
  const hasOrder = Boolean(j.orderKey && ORDERS[j.orderKey]);

  // 1. Validate required AMIS fields on the active page (Server-side enforcement simulation · D-01)
  if (pg) {
    for (const b of pg.blocks) {
      if (b.source === 'amis' && b.required && b.name) {
        const v = j.formValues[b.name] !== undefined ? j.formValues[b.name] : b.defaultValue;
        if (b.type === 'checkbox' && !v) {
          const input = document.querySelector(`[data-amis-field="${b.name}"]`);
          if (input) input.focus();
          return toast(`请先勾选必填项：${b.label}`);
        }
        if (b.type !== 'checkbox' && (v === '' || v === undefined || v === null)) {
          const input = document.querySelector(`[data-amis-field="${b.name}"]`);
          if (input) input.focus();
          return toast(`请先填写必填字段：${b.label}`);
        }
      }
    }
  }

  // 2. Execute the node's LiteFlow component chain!
  const lfRes = chain ? executeLiteFlowChain(chain, {
    orderKey: j.orderKey,
    gross: o.gross,
    tare: o.tare,
    ship: j.ship,
    plateMatch: !j.pendingAlarm,
    deviceAlarm: Boolean(j.pendingAlarm),
    formValues: j.formValues
  }) : { resultCode: 'PASS', trace: [], totalMs: 5, proofMode: '双向抓拍' };

  j.lastTrace = { chainName: chain ? chain.name : node.label, ...lfRes };

  // Handle already-approved tolerance or alarm override
  let effectiveCode = lfRes.resultCode;
  if (effectiveCode === 'OVER_TOLERANCE' && j.approvedTolerance) effectiveCode = 'PASS';
  if (effectiveCode === 'DEVICE_ALARM' && j.approvedAlarm) effectiveCode = 'PASS';

  // Capture photo evidence if weigh node
  if (node.capabilityId === 'cap_weigh_gross' || node.capabilityId === 'cap_weigh_tare') {
    j.images.unshift({ label: node.label, at: clockNow(), one: lfRes.proofMode === '车头抓拍' });
  }

  // Record audit
  addJobAudit(j, `执行节点「${node.label}」· LiteFlow 返回 ${effectiveCode}` + (lfRes.formulaText ? ' · ' + lfRes.formulaText : ''));

  // 3. Evaluate Flowable outgoing edges / ExclusiveGateway (D-34!)
  const { target, viaGateway } = findNextFlowTarget(j.snapshot.flow, node.id, effectiveCode);

  // If gateway routed to an approval node due to OVER_TOLERANCE or DEVICE_ALARM or SLUMP_OUT_OF_RANGE
  if (target && target.type === 'approval' && effectiveCode !== 'PASS') {
    const kindMap = { OVER_TOLERANCE: '数量超差', DEVICE_ALARM: '设备告警', SLUMP_OUT_OF_RANGE: '坍落度超标', DAMAGE_REVIEW: '周材损毁复核' };
    const kind = kindMap[effectiveCode] || effectiveCode;
    const reason = (lfRes.warnings && lfRes.warnings.join('；')) || `节点「${node.label}」返回结果码 ${effectiveCode}，按 Flowable 网关路由至 ${target.approver} 审批。`;
    createRequest(j, kind, reason, target.approver, target.id);
    render();
    return toast(`LiteFlow 返回 ${effectiveCode}，Flowable 网关已路由至 ${target.approver} 审批`);
  }

  // If next target is End Event -> confirm lock quantity or issue gate pass!
  if (!target || target.type === 'end') {
    const finalQty = computeJobQty(j);
    const endAct = target?.endAction || getTemplateEndAction(j.snapshot);
    if (hasOrder && j.orderKey !== 'return') {
      const q = computeQuota(j.orderKey);
      if (finalQty > q.left + j.ship + 1e-5 && !j.overriddenQuota) {
        return openReportModal('额度不足');
      }
    }
    return modal(endAct === 'issue_gate_pass' ? '签发出门条并完成归档' : '确认完成并锁定确定量', `
      ${pair('车牌号', h(j.plate))}
      ${pair('作业对象', `${o.name} ${o.spec}`)}
      ${pair('确定量', `<b>${fmtQty(j.orderKey, finalQty)}</b>`)}
      ${pair('模板快照', `${h(j.snapshot.name)} V${j.snapshot.version}`)}
      <p class="hint">确认后确定量永久锁定${hasOrder ? '并更新收货额度，结算草稿只能只读引用此确定量（D-18）' : '并写入物资收发单不可篡改审计链'}。</p>`,
      cancel() + confirmBtn(endAct === 'issue_gate_pass' ? '签发并锁定' : '确认并锁定', `finalizeJob(${j.id},'${endAct}')`, 'LockKeyhole'));
  }

  // Normal step progression (including entering a normal approval node like in 周材退租离场)
  if (!j.completedNodeIds.includes(node.id)) j.completedNodeIds.push(node.id);
  j.currentNodeId = target.id;
  j.pendingAlarm = false;
  if (viaGateway) addJobAudit(j, `Flowable 网关「${viaGateway.label}」按 ${effectiveCode} 路由至「${target.label}」`);
  render();
  toast(`已进入下一节点：${target.label}`);
}

function finalizeJob(jobId, endAction) {
  const j = state.jobs.find(x => x.id === jobId);
  if (!j) return;
  const pol = getTemplatePolicySummary(j.snapshot);
  j.finalQty = computeJobQty(j);
  j.done = true;
  if (!j.completedNodeIds.includes(j.currentNodeId)) j.completedNodeIds.push(j.currentNodeId);
  const endNode = j.snapshot.flow.nodes.find(n => n.type === 'end');
  if (endNode) j.currentNodeId = endNode.id;

  if (endAction === 'issue_gate_pass') {
    const gpCode = `GP-261217-${j.id}`;
    const o = getOrderOrDefault(j.orderKey);
    j.gatePassCode = gpCode;
    j.gatePassIssued = true;
    state.gatePasses.unshift({
      code: gpCode,
      jobId: j.id,
      plate: j.plate,
      type: pol.passType || j.snapshot.name,
      scope: `${o.name} · ${fmtQty(j.orderKey, j.finalQty)}`,
      gate: j.formValues.exitGate || '东门 1 号门岗',
      validUntil: `${DAY} 18:30`,
      status: '待门岗核销',
      issuedBy: CURRENT_USER,
      issuedAt: clockNow()
    });
    addJobAudit(j, `签发电子出门条 ${gpCode}（有效期 ${pol.validHours} 小时）并锁定确定量 ${fmtQty(j.orderKey, j.finalQty)}`);
  } else {
    addJobAudit(j, `确认作业完成并锁定不可变确定量 ${fmtQty(j.orderKey, j.finalQty)}`);
  }
  closeLayer();
  state.jobTab = 'done';
  render();
  toast(j.gatePassCode ? `已签发出门条 ${j.gatePassCode} 并锁定离场量` : '收货完成，确定量已锁定');
}

function openNodeApprovalModal(jobId) {
  const j = state.jobs.find(x => x.id === jobId);
  const node = getJobNode(j);
  modal(`Flowable 简单审批节点 · ${node.label}`, `
    ${pair('收发单号', jobCode(j))}
    ${pair('车牌与物资', `${h(j.plate)} · ${ORDERS[j.orderKey].name}`)}
    ${pair('指定审批成员', `<b>${h(node.approver)}</b>`)}
    ${field('审批意见', '<textarea id="nodeAppComment" placeholder="驳回时必填原因">现场清点与复磅记录核对无误，同意放行。</textarea>')}
    <p class="hint">模拟以指定成员 ${h(node.approver)} 身份审批（D-35）。</p>`,
    btn('驳回', `decideNodeApproval(${j.id}, false)`, '', 'reject') + confirmBtn('审批通过', `decideNodeApproval(${j.id}, true)`, 'Check'));
}

function decideNodeApproval(jobId, ok) {
  const j = state.jobs.find(x => x.id === jobId);
  const node = getJobNode(j);
  const comment = $('nodeAppComment').value.trim();
  if (!ok && !comment) return toast('驳回时请填写原因');
  addJobAudit(j, `节点「${node.label}」审批${ok ? '通过' : '驳回'}${comment ? ' · ' + comment : ''}`, node.approver);
  if (ok) {
    if (!j.completedNodeIds.includes(node.id)) j.completedNodeIds.push(node.id);
    const { target } = findNextFlowTarget(j.snapshot.flow, node.id, 'APPROVED');
    if (target) j.currentNodeId = target.id;
    closeLayer();
    render();
    toast(`已由 ${node.approver} 审批通过，进入下一节点`);
  } else {
    closeLayer();
    render();
    toast('已驳回，流程停留在当前节点等待整改');
  }
}

function manualCapture() {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  const at = clockNow();
  j.images.unshift({ label: '手动抓拍留证', at });
  addJobAudit(j, '手动触发双路相机抓拍留证');
  modal('抓拍证据已留存', renderCameraPair(j.orderKey, at) + `<p class="hint">两张带 Rust 网关时间戳的抓拍图已关联至 ${jobCode(j)}。</p>`,
    link('查看完整证据', `traceJob(${j.id})`) + confirmBtn('继续作业', 'closeLayer()'), true);
}

// ---------- 2. Material Receipts List & Deep Traceability ----------
function jobsPage() {
  return intro('物资收发单', confirmBtn('新建收发单', 'openNewJobModal()', 'Plus'),
    tag('覆盖进场收货、退租离场等全部场景 · D-15', 'gray')) + renderJobTableCard(true);
}

function renderJobTableCard(allPage) {
  const filters = allPage ? { all: '全部', active: '作业中', pending: '异常/待批', done: '已完成' } : { active: '作业中', pending: '异常/待批', done: '已完成' };
  const cat = j => (activeRequestOf(j) || getJobNode(j)?.type === 'approval') ? 'pending' : j.done ? 'done' : 'active';
  const curTab = allPage ? state.jobsListTab : state.jobTab;
  const setTabFn = allPage ? "state.jobsListTab='%s';render()" : "state.jobTab='%s';render()";

  const filtered = state.jobs.filter(j => {
    if (curTab !== 'all' && cat(j) !== curTab) return false;
    if (state.jobSearch) {
      const q = state.jobSearch.trim().toUpperCase().replaceAll('·', '');
      const hay = (j.plate + jobCode(j) + j.snapshot.name).toUpperCase().replaceAll('·', '');
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const rows = filtered.map(j => {
    const o = getOrderOrDefault(j.orderKey);
    const isOpen = state.page === 'work' && j.id === state.currentJobId;
    return `<tr class="${isOpen ? 'current' : ''}">
      <td><b>${h(j.plate)}</b><div class="subSmall">${jobCode(j)}</div></td>
      <td>${h(j.snapshot.name)} ${tag('V' + j.snapshot.version, 'gray')}</td>
      <td>${h(o.name)} ${h(o.spec)}</td>
      <td>${fmtQty(j.orderKey, j.finalQty ?? j.ship)}</td>
      <td>${j.at}</td>
      <td>${jobStatusTag(j)}</td>
      <td>${isOpen || j.done ? link('单据溯源', `traceJob(${j.id})`) : link('进入办理', `openJobInWorkbench(${j.id})`)}</td>
    </tr>`;
  });

  return `<section class="card tableCard">
    <div class="row between tableHead">
      <div class="row">
        <h3>${allPage ? '全部物资收发单' : '今日作业队列'}</h3>
        <div class="tabs">${Object.entries(filters).map(([k, t]) =>
          `<button type="button" class="${curTab === k ? 'picked' : ''}" onclick="${setTabFn.replace('%s', k)}">${t}<span>${state.jobs.filter(j => k === 'all' || cat(j) === k).length}</span></button>`
        ).join('')}</div>
      </div>
      <div class="row">
        <label class="search">${ico('Search', 15)}<input aria-label="搜索车牌或单号" value="${h(state.jobSearch)}" oninput="state.jobSearch=this.value;render()" placeholder="搜索车牌、单号或模板"></label>
      </div>
    </div>
    ${renderTable(['车牌 / 单号', '业务模板快照', '物资规格', '数量', '进场时间', '状态', '操作'], rows)}
  </section>`;
}

function openJobInWorkbench(jobId) {
  state.currentJobId = jobId;
  go('work');
}

function openChooseJobModal() {
  modal('切换现场作业车辆', state.jobs.map(j =>
    `<button type="button" class="pick" onclick="openJobInWorkbench(${j.id})"><b>${h(j.plate)}</b><span>${h(j.snapshot.name)} V${j.snapshot.version}</span>${jobStatusTag(j)}</button>`
  ).join(''));
}

function openNewJobModal(defaultTplKey) {
  const tplList = Object.values(state.templates).filter(t => t.version > 0);
  if (!tplList.length) return toast('请先在业务模板工作室发布至少一个模板');
  const selKey = defaultTplKey && state.templates[defaultTplKey]?.version > 0 ? defaultTplKey : tplList[0].key;
  modal('新建物资收发单', `
    <form id="newJobForm" onsubmit="event.preventDefault();submitNewJob()">
      ${field('选择已发布业务模板（建单即锁定版本快照 · D-31）', `<select id="njTpl" onchange="refreshNewJobPreview()">${tplList.map(t => `<option value="${t.key}" ${t.key === selKey ? 'selected' : ''}>${h(t.name)} · 已发布 V${t.version}</option>`).join('')}</select>`)}
      <div id="njOrderWrap"></div>
      <div id="njOrderBox" class="soft"></div>
      ${field('车牌号', `<input id="njPlate" required maxlength="10" value="浙A·5K${180 + state.jobs.length}" placeholder="如 浙A·12345">`)}
      ${field('申报数量', `<input id="njQty" type="number" min="0.001" step="0.001" required>`)}
      <div id="njLimit" class="hint"></div>
    </form>`,
    cancel() + confirmBtn('登记并启动 Flowable 实例', 'submitNewJob()', 'Truck'));
  refreshNewJobPreview();
}

function refreshNewJobPreview() {
  const tpl = state.templates[$('njTpl').value];
  const wrap = $('njOrderWrap');
  if (!tpl.orderKey) {
    wrap.innerHTML = field('关联供货依据（可选）', `<select id="njOrderPick" onchange="refreshNewJobOrderMeta()">
      <option value="">不关联外部订单（独立现场作业）</option>
      ${Object.values(ORDERS).map(o => `<option value="${o.key}">${o.code} · ${h(o.name)} (${h(o.vendor)})</option>`).join('')}
    </select>`);
  } else {
    wrap.innerHTML = '';
  }
  refreshNewJobOrderMeta();
}

function refreshNewJobOrderMeta() {
  const tpl = state.templates[$('njTpl').value];
  const chosenOrderKey = tpl.orderKey || ($('njOrderPick')?.value || null);
  const o = getOrderOrDefault(chosenOrderKey);
  const hasOrder = Boolean(chosenOrderKey && ORDERS[chosenOrderKey]);
  const q = hasOrder ? computeQuota(chosenOrderKey) : null;
  const steps = getOrderedFlowSteps(tpl.flow).map(s => s.label).join(' → ');
  $('njOrderBox').innerHTML = pair('供货依据', hasOrder ? `${o.code} · ${o.vendor}` : '独立作业，不绑定外部采购订单') +
    (hasOrder ? pair('剩余额度', fmtQty(chosenOrderKey, Math.max(0, q.left))) : '') +
    pair('绑定流程快照', `<small>${h(steps)}</small>`);
  $('njQty').value = o.qty;
  $('njQty').oninput = () => {
    const val = Number($('njQty').value);
    const over = hasOrder && chosenOrderKey !== 'return' && val > q.left;
    $('njLimit').className = over ? 'warning' : 'hint';
    $('njLimit').textContent = over
      ? `超出可收额度 ${fmtQty(chosenOrderKey, val - Math.max(0, q.left))}，建单后将暂停并自动发起超收审批。`
      : `建单时固定「${tpl.name} V${tpl.version}」快照与插件版本，不受后续模板升级影响。`;
  };
  $('njQty').oninput();
}

function submitNewJob() {
  const tpl = state.templates[$('njTpl').value];
  const chosenOrderKey = tpl.orderKey || ($('njOrderPick')?.value || null);
  const hasOrder = Boolean(chosenOrderKey && ORDERS[chosenOrderKey]);
  const ship = Number($('njQty').value);
  const rawPlate = $('njPlate').value.trim().toUpperCase().replace(/[ .]/g, '');
  if (!rawPlate || rawPlate.length < 6) return toast('请输入完整车牌号');
  const plate = rawPlate.includes('·') ? rawPlate : rawPlate.slice(0, 2) + '·' + rawPlate.slice(2);
  const q = hasOrder ? computeQuota(chosenOrderKey) : null;
  const orderedSteps = getOrderedFlowSteps(tpl.flow);
  const firstStep = orderedSteps[0] || tpl.flow.nodes.find(n => n.type !== 'start') || tpl.flow.nodes[0];
  const newId = Math.max(1040, ...state.jobs.map(x => x.id)) + 1;
  const snap = clone(tpl);
  snap.orderKey = chosenOrderKey;
  const j = {
    id: newId,
    orderKey: chosenOrderKey,
    plate,
    ship,
    at: clockNow(),
    snapshot: snap,
    currentNodeId: firstStep.id,
    completedNodeIds: [],
    formValues: {},
    images: [],
    logs: [],
    done: false
  };
  addJobAudit(j, `登记车辆，${hasOrder ? '绑定 ' + ORDERS[chosenOrderKey].code : '无外部订单'}，锁定模板快照 ${tpl.name} V${tpl.version}`);
  if (hasOrder && chosenOrderKey !== 'return' && ship > q.left) {
    j.unreserved = true;
    const pol = getTemplatePolicySummary(tpl);
    createRequest(j, '额度不足', `申报量 ${fmtQty(chosenOrderKey, ship)} 超出可收额度 ${fmtQty(chosenOrderKey, ship - Math.max(0, q.left))}。`, pol.approver);
  }
  state.jobs.unshift(j);
  state.currentJobId = j.id;
  closeLayer();
  go('work');
  toast(j.unreserved ? '超额已暂停并提交审批' : `已启动 ${tpl.name} V${tpl.version} 作业流程`);
}

function renderCapturedAmisSummary(j) {
  const entries = Object.entries(j.formValues || {}).filter(([k, v]) => v !== '' && v !== undefined && k !== 'unloadChecked');
  if (!entries.length) return '';
  // Look up human labels from snapshot pages
  const labelMap = { eSign: '现场电子签名', slumpMm: '实测坍落度 (mm)' };
  for (const pg of Object.values(j.snapshot.pages || {})) {
    for (const b of pg.blocks || []) {
      if (b.name) labelMap[b.name] = b.label;
      if (b.type === 'plugin:e-sign') labelMap.eSign = b.label;
    }
  }
  return `<div class="divider"></div><div class="subSmall"><b>AMIS / 插件页面采集字段快照</b></div>` +
    entries.map(([k, v]) => pair(h(labelMap[k] || k), h(String(v)))).join('');
}

function traceJob(jobId) {
  const j = state.jobs.find(x => x.id === jobId);
  if (!j) return;
  const o = getOrderOrDefault(j.orderKey);
  const hasOrder = Boolean(j.orderKey && ORDERS[j.orderKey]);
  const pol = getTemplatePolicySummary(j.snapshot);
  const pins = Object.entries(j.snapshot.pluginPins || {}).map(([k, v]) => `${k.replace('libra-plugin-', '')}@${v}`).join(' · ');
  modal('物资收发单全链路溯源 · ' + jobCode(j), `
    <div class="row wrap"><span class="plate">${h(j.plate)}</span><h3>${h(o.name)} ${h(o.spec)}</h3>${jobStatusTag(j)}</div>
    <div class="soft">
      ${pair('锁定业务模板快照', `<b>${h(j.snapshot.name)} V${j.snapshot.version}</b>（不可变 · D-31）`)}
      ${pair('锁定插件版本', `<small>${h(pins || '基础壳层')}</small>`)}
      ${pair('供货依据', hasOrder ? link(o.code, `openOrderDetail('${j.orderKey}')`) : '独立作业（无外部订单）')}
      ${pair('申报 / 确定量', `${fmtQty(j.orderKey, j.ship)} / <b>${j.finalQty !== undefined ? fmtQty(j.orderKey, j.finalQty) : '待锁定'}</b>`)}
      ${pair('规则参数快照', `容重 ${pol.density} · 容差 ${pol.tolerance}% · ${pol.proofMode} · 告警${pol.alarmAction === 'record' ? '仅留证' : '暂停审批'}`)}
      ${renderCapturedAmisSummary(j)}
    </div>
    <div class="divider"></div>
    ${boxHead('影像证据', tag(j.images.length + ' 组', 'gray'))}
    ${j.images.slice(0, 2).map(im => `<p class="subSmall">${h(im.label)} · ${im.at} · WB-01</p>${renderCameraPair(j.orderKey, im.at, im.one)}`).join('') || '<p class="subSmall">称重提交后自动留存抓拍影像。</p>'}
    <div class="divider"></div>
    ${boxHead('不可篡改操作审计链')}
    <div class="timeline">${j.logs.map(l => `<div><time>${l.at}</time><span>${h(l.event)}</span><b>${h(l.by)}</b></div>`).join('')}</div>`,
    btn('关闭', 'closeLayer()') + (j.done ? '' : confirmBtn('前往工作台办理', `openJobInWorkbench(${j.id})`, 'ArrowRight')), true);
}

// ---------- 3. Supply Basis & Local Quotas (D-08, D-17) ----------
function ordersPage() {
  return intro('供货依据与收货额度', tag('外部 ERP / CLM 只读同步 · 本地维护额度', 'gray')) +
    `<div class="twoCols">${Object.values(ORDERS).map(o => `<article class="card pad">
      ${boxHead(`${o.name} ${o.spec}`, tag('执行中 · 只读', 'green', true))}
      <p class="hint">${h(o.vendor)} · ${o.code} · ${h(o.sourceSys)}</p>
      ${renderQuotaBlock(o.key)}
      <div class="dialogFoot">${link('订单详情', `openOrderDetail('${o.key}')`)}${confirmBtn('按此依据建单', `openNewJobModal('${o.key}')`, 'Plus')}</div>
    </article>`).join('')}</div>`;
}

function openOrderDetail(orderKey) {
  const o = ORDERS[orderKey];
  modal('供货依据 · 只读投影', `
    ${pair('上游来源', h(o.sourceSys))}
    ${pair('外部单号', o.code)}
    ${pair('供应商', h(o.vendor))}
    ${pair('含税合同单价', `${fmtMoney(o.price)} / ${o.unit}`)}
    ${renderQuotaBlock(orderKey)}
    <div class="divider"></div>
    ${boxHead('关联物资收发单')}
    ${state.jobs.filter(j => j.orderKey === orderKey).map(j => pair(link(jobCode(j), `traceJob(${j.id})`), `${h(j.plate)} · ${fmtQty(orderKey, j.finalQty ?? j.ship)}`)).join('') || '<p class="subSmall">暂无本日关联单据</p>'}
    <p class="hint">合同与订单归外部系统所有，本系统不创建或修改订单，只按行维护收货额度控制超收（D-08、D-17）。</p>`,
    confirmBtn('新建收发单', `openNewJobModal('${orderKey}')`, 'Plus'));
}

// ---------- 4. Exception Approvals & Gate Passes (D-20, D-35) ----------
function openReportModal(fixedKind = '') {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  const pol = getTemplatePolicySummary(j.snapshot);
  const node = getJobNode(j);
  const opts = fixedKind ? [fixedKind] : ['设备告警', '单据信息异常', '现场复核', '额度不足'];
  modal('发起业务异常申请', `
    <div class="row"><span class="plate">${h(j.plate)}</span><b>${h(node.label)}</b></div>
    ${field('异常事项类型', `<select id="repKind" onchange="updateReportHint()">${opts.map(k => `<option value="${k}">${k}</option>`).join('')}</select>`)}
    ${field('情况说明', `<textarea id="repReason" required>现场核对随车送货单与车牌观测信息，申请按规则继续作业。</textarea>`)}
    <div id="repHint"></div>`,
    cancel() + confirmBtn('提交', 'submitReport()', 'Send'));
  updateReportHint();
}

function updateReportHint() {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  const pol = getTemplatePolicySummary(j.snapshot);
  const kind = $('repKind').value;
  const recordOnly = kind === '设备告警' && pol.alarmAction === 'record';
  $('repHint').innerHTML = recordOnly
    ? '<p class="hint">当前单据锁定模板的 LiteFlow 策略为「设备告警仅留证」，提交后写入证据日志但不中断作业。</p>'
    : pair('指定审批人', `<b>${h(pol.approver)}</b>`) + '<p class="hint">提交后 Flowable 实例暂停当前节点，由指定成员审批通过后恢复。</p>';
}

function submitReport() {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  const pol = getTemplatePolicySummary(j.snapshot);
  const kind = $('repKind').value;
  const reason = $('repReason').value.trim();
  if (!reason) return toast('请填写情况说明');
  const old = activeRequestOf(j);
  if (old && old.state === '驳回') old.resubmitted = true;
  j.images.unshift({ label: kind, at: clockNow() });
  if (kind === '设备告警' && pol.alarmAction === 'record') {
    addJobAudit(j, '设备告警仅留证（按模板策略放行）· ' + reason);
    closeLayer();
    render();
    return toast('设备告警已留证，可继续现场作业');
  }
  createRequest(j, kind, reason, pol.approver);
  closeLayer();
  render();
  toast('已提交给 ' + pol.approver + ' 审批');
}

function createRequest(j, kind, reason, approver, targetApprovalNodeId = null) {
  const node = getJobNode(j);
  const r = {
    id: state.requests.length + 1,
    jobId: j.id,
    stage: node ? node.label : '当前步骤',
    kind,
    reason,
    at: clockNow(),
    who: approver || '周明远',
    targetApprovalNodeId,
    state: '待审批',
    comment: ''
  };
  state.requests.unshift(r);
  addJobAudit(j, `发起「${kind}」审批，指定成员 ${r.who} 办理`);
  return r;
}

function requestsPage() {
  const tabSeg = seg([
    ['approvals', `异常与流程审批 (${pendingRequestsCount()})`, "state.reqTab='approvals';render()", 'ClipboardCheck'],
    ['passes', `出门条放行许可 (${state.gatePasses.length})`, "state.reqTab='passes';render()", 'BadgeCheck']
  ], state.reqTab);

  if (state.reqTab === 'passes') {
    return intro('异常审批与出门条', tabSeg) +
      `<section class="card tableCard">
        <div class="cardTitle">${boxHead('电子出门条许可台账（D-20：带类型、范围、有效期与放行核销）', tag('不等同于审批通过', 'gray'))}</div>
        ${renderTable(['出门条编号', '关联单据 / 车牌', '许可类型', '放行范围', '指定门岗', '有效期至', '状态', '操作'],
          state.gatePasses.map(gp => `<tr>
            <td><b>${gp.code}</b></td>
            <td>${link('SF-261217-' + gp.jobId, `traceJob(${gp.jobId})`)} · ${h(gp.plate)}</td>
            <td>${tag(gp.type, 'purple')}</td>
            <td>${h(gp.scope)}</td>
            <td>${h(gp.gate)}</td>
            <td>${gp.validUntil}</td>
            <td>${tag(gp.status, gp.status === '已核销放行' ? 'green' : 'blue', true)}</td>
            <td>${gp.status === '待门岗核销' ? link('门岗核销放行', `verifyGatePass('${gp.code}')`) : '<span class="muted">已核销</span>'}</td>
          </tr>`))}
      </section>`;
  }

  const list = state.requests.filter(r => state.reqFilter === 'pending' ? r.state === '待审批' : r.state !== '待审批');
  return intro('异常审批与出门条', tabSeg) +
    `<section class="card tableCard">
      <div class="cardTitle row between">
        ${boxHead('内置简单审批队列（D-35：指定单人通过 / 驳回）')}
        ${seg([['pending', '待审批 ' + pendingRequestsCount(), "state.reqFilter='pending';render()"], ['history', '已处理', "state.reqFilter='history';render()"]], state.reqFilter)}
      </div>
      ${renderTable(['车牌号', '异常类型', '暂停节点', '发起时间', '指定审批人', '状态', '操作'],
        list.map(r => {
          const j = state.jobs.find(x => x.id === r.jobId);
          return `<tr>
            <td><b>${h(j ? j.plate : '')}</b></td>
            <td>${h(r.kind)}</td>
            <td>${h(r.stage)}</td>
            <td>${r.at}</td>
            <td>${h(r.who)}</td>
            <td>${tag(r.state, r.state === '通过' ? 'green' : 'orange', true)}</td>
            <td>${link(r.state === '待审批' ? '模拟审批' : '查看详情', `openReviewModal(${r.id})`)}</td>
          </tr>`;
        }))}
    </section>`;
}

function verifyGatePass(code) {
  const gp = state.gatePasses.find(x => x.code === code);
  if (!gp) return;
  gp.status = '已核销放行';
  const j = state.jobs.find(x => x.id === gp.jobId);
  if (j) addJobAudit(j, `门岗核销出门条 ${code}，允许车辆放行离场`, '东门 1 号门岗');
  render();
  toast(`出门条 ${code} 已核销放行`);
}

function openReviewModal(reqId) {
  const r = state.requests.find(x => x.id === reqId);
  const j = state.jobs.find(x => x.id === r.jobId);
  const isPend = r.state === '待审批';
  modal(`${r.kind} · ${r.state}`, `
    <div class="row"><span class="plate">${h(j.plate)}</span><b>${ORDERS[j.orderKey].name} ${ORDERS[j.orderKey].spec}</b></div>
    ${pair('关联单据', link(jobCode(j), `traceJob(${j.id})`))}
    ${pair('暂停节点', h(r.stage))}
    ${pair('指定审批成员', `<b>${h(r.who)}</b>`)}
    <p class="soft">${h(r.reason)}</p>
    ${renderCameraPair(j.orderKey, r.at)}
    ${isPend
      ? field('审批意见', '<textarea id="revComment" placeholder="驳回时必须填写原因">现场证据核对清楚，同意继续执行。</textarea>') +
        `<p class="hint">模拟以指定成员 ${h(r.who)} 身份执行通过/驳回；决定只能生效一次，防止重复回调改单（D-20）。</p>`
      : pair('审批意见', h(r.comment || '无'))}`,
    isPend
      ? btn('驳回', `decideRequest(${r.id}, false)`, '', 'reject') + confirmBtn('审批通过', `decideRequest(${r.id}, true)`, 'Check')
      : confirmBtn('查看单据', `traceJob(${j.id})`));
}

function decideRequest(reqId, ok) {
  const r = state.requests.find(x => x.id === reqId);
  const j = state.jobs.find(x => x.id === r.jobId);
  if (r.state !== '待审批') return;
  const comment = $('revComment').value.trim();
  if (!ok && !comment) return toast('驳回时请填写原因');
  r.state = ok ? '通过' : '驳回';
  r.comment = comment;
  if (ok) {
    if (r.kind === '额度不足') { j.unreserved = false; j.overriddenQuota = true; }
    if (r.kind === '数量超差') j.approvedTolerance = true;
    if (r.kind === '设备告警') { j.approvedAlarm = true; j.pendingAlarm = false; }
  }
  addJobAudit(j, `「${r.kind}」审批${r.state}${comment ? ' · ' + comment : ''}`, r.who);
  openJobInWorkbench(j.id);
  toast(ok ? '审批已通过，Flowable 已恢复当前节点' : '已驳回，请现场核对后重新提交');
}

// ---------- 5. Supply-Side Settlement Drafts (D-09, D-18, D-19) ----------
function eligibleJobsForBill() {
  return state.jobs.filter(j => j.done && j.orderKey && ORDERS[j.orderKey] && j.orderKey !== 'return' && !j.gatePassCode && !billOfJob(j));
}

function calcBillTotal(b) {
  const base = b.amount * b.unitPrice;
  const adj = (b.adjustments || []).reduce((s, a) => s + a.delta, 0);
  return Number((base + adj).toFixed(2));
}

function billsPage() {
  const rows = state.bills.map(b => {
    const o = ORDERS[b.orderKey];
    const adjSum = (b.adjustments || []).reduce((s, a) => s + a.delta, 0);
    return `<tr>
      <td>${link(b.code, `openBillDetail(${b.id})`)} ${tag('V' + b.version, 'gray')}</td>
      <td>${h(o.vendor)}</td>
      <td>${fmtQty(b.orderKey, b.amount)} ${ico('LockKeyhole', 12)}</td>
      <td>${adjSum ? (adjSum > 0 ? '+' : '') + fmtMoney(adjSum) : '—'}</td>
      <td><b>${fmtMoney(calcBillTotal(b))}</b></td>
      <td>${tag(b.status, b.status === '已定案' ? 'green' : b.status === '已作废(重算)' ? 'gray' : 'blue', true)}</td>
      <td>${link('查看草稿', `openBillDetail(${b.id})`)}</td>
    </tr>`;
  });

  return intro('供应侧结算草稿', tag('2026 年 12 月 · 数量锁定 · 外部财务定案（D-09/D-18/D-19）', 'gray')) +
    `<div class="card tableCard">
      <div class="cardTitle">${boxHead('本期结算草稿')}</div>
      ${rows.length ? renderTable(['草稿编号', '供应商', '锁定确定量', '商务调整', '草稿金额', '状态', '操作'], rows) : emptyBox('本期暂无结算草稿，请从下方已完成收货单生成')}
    </div>
    <div class="card tableCard spacer">
      <div class="cardTitle">${boxHead('待结算物资收发单', tag('确定量已锁定，草稿中不可修改', 'gray'))}</div>
      ${renderTable(['收发单号', '物资规格', '车牌号', '供货依据', '模板快照', '锁定确定量', '操作'],
        eligibleJobsForBill().map(j => `<tr>
          <td>${link(jobCode(j), `traceJob(${j.id})`)}</td>
          <td>${ORDERS[j.orderKey].name} ${ORDERS[j.orderKey].spec}</td>
          <td>${h(j.plate)}</td>
          <td>${ORDERS[j.orderKey].code}</td>
          <td>V${j.snapshot.version}</td>
          <td><b>${fmtQty(j.orderKey, j.finalQty)}</b></td>
          <td>${link('生成结算草稿', `openPrepareBill(${j.id})`)}</td>
        </tr>`))}
    </div>`;
}

function openPrepareBill(jobId) {
  const j = state.jobs.find(x => x.id === jobId);
  const o = ORDERS[j.orderKey];
  const sameOrder = eligibleJobsForBill().filter(x => x.orderKey === j.orderKey);
  modal('生成供应侧结算草稿', `
    ${pair('供应商', h(o.vendor))}
    ${pair('供货依据', `${o.code} · 单价 ${fmtMoney(o.price)} / ${o.unit}`)}
    <p class="hint">按供应商与供货依据归集确定量。数量来自现场锁定确定量，不可在草稿中修改（D-18）。</p>
    ${sameOrder.map(x => `<label class="pick"><input type="checkbox" name="billPick" value="${x.id}" ${x.id === j.id ? 'checked disabled' : 'checked'} onchange="recalcBillDraft()"><span>${jobCode(x)} · ${h(x.plate)}</span><b>${fmtQty(x.orderKey, x.finalQty)}</b></label>`).join('')}
    <div id="billPickSum"></div>`,
    cancel() + confirmBtn('生成草稿 V1', 'createBillDraft()', 'ReceiptText'));
  recalcBillDraft();
}

function recalcBillDraft() {
  const picked = Array.from(document.querySelectorAll('input[name="billPick"]:checked'), el => state.jobs.find(x => x.id == el.value));
  const k = picked[0].orderKey;
  const sum = picked.reduce((a, x) => a + x.finalQty, 0);
  $('billPickSum').innerHTML = pair('确定量合计（锁定）', fmtQty(k, sum)) + pair('草稿基础金额', `<b>${fmtMoney(sum * ORDERS[k].price)}</b>`);
  return { jobIds: picked.map(x => x.id), orderKey: k, amount: sum, unitPrice: ORDERS[k].price };
}

function createBillDraft() {
  const data = recalcBillDraft();
  const id = state.bills.length + 1;
  const b = { id, code: `JS-2612-00${id}`, version: 1, ...data, adjustments: [], status: '草稿', verdict: null };
  state.bills.unshift(b);
  b.jobIds.forEach(jid => addJobAudit(state.jobs.find(x => x.id === jid), `归集至供应侧结算草稿 ${b.code} V1`));
  go('bills');
  openBillDetail(b.id);
}

function openBillDetail(billId) {
  const b = state.bills.find(x => x.id === billId);
  const o = ORDERS[b.orderKey];
  const adjRows = (b.adjustments || []).map(a => `<tr><td>${tag(a.kind, a.delta < 0 ? 'orange' : 'green')}</td><td>${h(a.reason)}</td><td>${h(a.approver)} 已批准</td><td><b>${a.delta > 0 ? '+' : ''}${fmtMoney(a.delta)}</b></td></tr>`);
  const nextBtn = b.status === '草稿'
    ? confirmBtn('提交内部审核', `advanceBill(${b.id},'review')`, 'Send')
    : b.status === '审核中'
      ? confirmBtn('模拟陈璐审核通过', `advanceBill(${b.id},'approve')`, 'ClipboardCheck')
      : btn('导出草稿 CSV', `exportBillCsv(${b.id})`, 'Download', 'primary');

  const extraBtns =
    (b.status === '草稿' ? btn('+ 商务调整', `openBillAdjustModal(${b.id})`, 'SlidersHorizontal') : '') +
    (b.status === '已导出' ? btn('重算生成新版本', `recalcNewBillVersion(${b.id})`, 'RefreshCw') + btn('模拟外部财务回填', `advanceBill(${b.id},'verdict')`, 'Database') : '');

  modal(`供应侧结算草稿 · ${b.code} (V${b.version})`, `
    <div class="row between wrap"><h3>${h(o.vendor)}</h3>${tag(b.status, b.status === '已定案' ? 'green' : 'blue', true)}</div>
    <p class="subSmall">2026 年 12 月 · 滨江新城二期项目 · 供货依据 ${o.code}</p>
    <div class="billSum">${pair('锁定确定量', fmtQty(b.orderKey, b.amount))}${pair('合同单价', fmtMoney(b.unitPrice))}${pair('草稿结算金额', fmtMoney(calcBillTotal(b)))}</div>
    ${renderTable(['收发单号', '车牌号', '模板版本', '确定量（锁定）', '金额'],
      b.jobIds.map(jid => {
        const j = state.jobs.find(x => x.id === jid);
        return `<tr><td>${link(jobCode(j), `traceJob(${j.id})`)}</td><td>${h(j.plate)}</td><td>V${j.snapshot.version}</td><td>${fmtQty(b.orderKey, j.finalQty)}</td><td>${fmtMoney(j.finalQty * b.unitPrice)}</td></tr>`;
      }))}
    <div class="divider"></div>
    ${boxHead('商务调整记录（调价 / 扣款 / 奖励 · 须原因、证据与审批 · D-19）')}
    ${adjRows.length ? renderTable(['类型', '调整原因与依据', '审批记录', '金额变动'], adjRows) : '<p class="subSmall">暂无商务调整（注意：商务调整不能修改确定量）。</p>'}
    <p class="hint">${ico('LockKeyhole', 13)} 确定量已锁定，如现场数量有误须通过有审批的冲销/调整单修正。最终财务结算由外部财务系统定案（D-09、D-18）。</p>
    ${b.verdict !== null ? pair('外部财务定案金额（只读回填）', `<b>${fmtMoney(b.verdict)}</b>`) : ''}`,
    extraBtns + nextBtn, true);
}

function openBillAdjustModal(billId) {
  modal('新增商务调整（不改变确定量 · D-19）', `
    ${field('调整类型', '<select id="adjKind"><option value="扣款">质量/违约扣款（负值）</option><option value="调价">市场调价补差</option><option value="奖励">履约奖励（正值）</option></select>')}
    ${field('调整金额（元）', '<input id="adjAmount" type="number" step="0.01" value="200">')}
    ${field('调整原因与证据说明（必填）', '<textarea id="adjReason" required>按合同补充协议第 4 条，扣减泵送等待超时费，已附现场确认照片。</textarea>')}
    <p class="hint">演示中提交后将模拟陈璐同步审批通过并写入版本记录。</p>`,
    cancel() + confirmBtn('提交并批准调整', `saveBillAdjustment(${billId})`, 'Check'));
}

function saveBillAdjustment(billId) {
  const b = state.bills.find(x => x.id === billId);
  const kind = $('adjKind').value;
  let amt = Math.abs(Number($('adjAmount').value || 0));
  if (kind === '扣款') amt = -amt;
  const reason = $('adjReason').value.trim();
  if (!amt || !reason) return toast('请填写有效金额和原因');
  b.adjustments.push({ kind, delta: amt, reason, approver: '陈璐' });
  render();
  openBillDetail(billId);
  toast('已添加商务调整并重算草稿金额');
}

function advanceBill(billId, action) {
  const b = state.bills.find(x => x.id === billId);
  if (action === 'review') b.status = '审核中';
  else if (action === 'approve') b.status = '审核通过';
  else if (action === 'verdict') { b.status = '已定案'; b.verdict = calcBillTotal(b); }
  render();
  openBillDetail(billId);
  toast(`草稿状态已更新：${b.status}`);
}

function recalcNewBillVersion(billId) {
  const old = state.bills.find(x => x.id === billId);
  const copy = clone(old);
  copy.id = state.bills.length + 1;
  copy.version = old.version + 1;
  copy.status = '草稿';
  copy.verdict = null;
  old.superseded = true;
  state.bills.unshift(copy);
  render();
  openBillDetail(copy.id);
  toast(`已生成新版本 ${copy.code} V${copy.version}，原已发送版本 V${old.version} 保留归档`);
}

function exportBillCsv(billId) {
  const b = state.bills.find(x => x.id === billId);
  const o = ORDERS[b.orderKey];
  const csv = ['草稿编号,版本,供应商,供货依据,收发单号,车牌号,锁定确定量,单位,合同单价,行金额',
    ...b.jobIds.map(jid => {
      const j = state.jobs.find(x => x.id === jid);
      return [b.code, 'V' + b.version, o.vendor, o.code, jobCode(j), j.plate, j.finalQty, o.unit, b.unitPrice, (j.finalQty * b.unitPrice).toFixed(2)].join(',');
    })
  ].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `Libra-${b.code}-V${b.version}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  if (b.status === '审核通过') b.status = '已导出';
  render();
  openBillDetail(billId);
}

// ---------- 6. Device Gateway Management (D-13, D-22, D-43) ----------
function devicesPage() {
  const cur = state.jobs.find(x => x.id === state.currentJobId) || state.jobs[0];
  return intro('设备管理 · Rust 网关',
    confirmBtn('模拟推送设备告警观测', 'simulateGatewayAlarm()', 'TriangleAlert'),
    tag('现场边缘网关 + 中心接入层 · 覆盖全部 7 类能力', 'green', true)) +
    `<div class="soft noticeBanner">
      <b>设备与业务解耦边界（D-22 / D-43）</b>：Rust 网关只负责设备协议适配、读数/事件观测、健康遥测与 OTA，绝不直接修改收发单、额度或结算草稿。设备上报的告警如何处置（仅留证 vs 阻断审批），完全由当前单据锁定的业务模板 LiteFlow 策略决定。
    </div>
    <div class="card pad">
      ${boxHead('东门 1 号磅房 · GW-EAST-01 (Rust Edge)', link('前往收货工作台', "go('work')", 'ArrowRight'))}
      <p class="subSmall">4G + 有线双链路冗余在线（D-40 不做离线模式）· 当前关联作业：${jobCode(cur)} (${h(cur.plate)})</p>
      ${renderCameraPair(cur.orderKey)}
    </div>
    <div class="card tableCard spacer">
      <div class="cardTitle">${boxHead('首期全量设备能力接入状态（D-13）')}</div>
      ${renderTable(['设备编号', '设备名称', '能力类别', '边缘协议', '接入层', '最新可信观测', 'OTA 版本', '状态'],
        DEVICES.map(d => `<tr>
          <td><code>${d.id}</code></td><td><b>${h(d.name)}</b></td><td>${tag(d.kind, 'blue')}</td>
          <td>${h(d.protocol)}</td><td>${h(d.gateway)}</td><td>${h(d.latest)}</td>
          <td><code>${d.ota}</code></td><td>${tag(d.status, 'green', true)}</td>
        </tr>`))}
    </div>`;
}

function simulateGatewayAlarm() {
  const j = state.jobs.find(x => x.id === state.currentJobId && !x.done) || state.jobs.find(x => !x.done);
  if (!j) return toast('当前没有在途作业车辆');
  const pol = getTemplatePolicySummary(j.snapshot);
  j.pendingAlarm = true;
  j.images.unshift({ label: '网关 AI 压边/车牌告警', at: clockNow() });
  if (pol.alarmAction === 'record') {
    addJobAudit(j, 'Rust 网关推送 AI 告警观测 → 按模板策略「仅留证」记录不中断作业', 'GW-EAST-01');
    go('work');
    toast(`已推送观测事件：模板 ${j.snapshot.name} V${j.snapshot.version} 策略为“仅留证”，作业未阻断`);
  } else {
    createRequest(j, '设备告警', 'Rust 网关（AI-DH01 / LPR-01）上报车牌识别与压边观测异常，按模板策略阻断并转审批。', pol.approver);
    openJobInWorkbench(j.id);
    toast(`已推送观测事件：模板策略为“阻断审批”，已转交 ${pol.approver}`);
  }
}

// ---------- 7. Minimal Identity & Per-Person Grants (D-38, D-44) ----------
function membersPage() {
  const allPerms = ['现场作业', '异常审批', '出门条核发', '模板配置', '结算草稿', '结算审核', '设备观测'];
  return intro('成员与按人授权', tag('无业务角色 · 无权限组 · 按具体人员授权（D-38）', 'gray')) +
    `<div class="soft noticeBanner">
      <b>单客户独立部署（D-12 / D-38 / D-44）</b>：本实例归属 <b>东澜建设集团</b>，无多租户概念。系统身份仅分「管理员」和「成员」，直接按人授予项目与功能范围；支持公司统一身份 SSO 并保留本地应急管理员。
    </div>
    <div class="card tableCard">
      <div class="cardTitle">${boxHead('实例成员授权表')}</div>
      ${renderTable(['成员姓名', '系统身份', '登录方式', '项目范围', '已授功能（点击演示切换）', '状态'],
        MEMBERS.map(m => `<tr>
          <td><b>${h(m.name)}</b></td>
          <td>${tag(m.type === 'admin' ? '管理员' : '成员', m.type === 'admin' ? 'purple' : 'blue')}</td>
          <td>${h(m.auth)}</td>
          <td>${h(m.projects.join('、'))}</td>
          <td><div class="row wrap">${m.type === 'admin' ? m.perms.map(p => tag(p, 'purple')).join('') : allPerms.map(p => {
            const has = m.perms.includes(p);
            return `<button type="button" class="permChip ${has ? 'on' : ''}" onclick="toggleMemberPerm('${m.id}','${p}')">${has ? ico('Check', 11) : ''} ${p}</button>`;
          }).join('')}</div></td>
          <td>${tag(m.status, 'green', true)}</td>
        </tr>`))}
    </div>
    <div class="card tableCard spacer">
      <div class="cardTitle">${boxHead('任务分派名单', tag('仅用于流程节点选人，名单本身不赋予权限 · D-38', 'orange'))}</div>
      ${renderTable(['名单名称', '包含成员', '用途约束说明'],
        DISPATCH_LISTS.map(d => `<tr><td><b>${h(d.name)}</b></td><td>${d.members.map(n => tag(n, 'blue')).join(' ')}</td><td>${h(d.note)}</td></tr>`))}
    </div>`;
}

function toggleMemberPerm(memberId, perm) {
  const m = MEMBERS.find(x => x.id === memberId);
  if (!m) return;
  const idx = m.perms.indexOf(perm);
  if (idx >= 0) m.perms.splice(idx, 1);
  else m.perms.push(perm);
  render();
  toast(`已更新 ${m.name} 的「${perm}」权限`);
}
