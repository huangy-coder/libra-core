// Libra Prototype V3 - Site Workbench, Receipts, Orders, Approvals/GatePasses, Settlement, Devices & Per-Person Grants

function computeJobQty(j) {
  const calc = computeTemplateQuantity(j.snapshot, j.gross, j.tare, j.ship, j.formValues || {});
  return calc.value;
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
    if (j.done && j.finalQty != null) used += j.finalQty;
    else if (!j.done && !j.unreserved && j.ship) held += j.ship;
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

function jobRef(j) {
  return h(j.plate || jobCode(j));
}

function jobTitleText(j) {
  if (j.orderKey && ORDERS[j.orderKey]) return `${ORDERS[j.orderKey].name} ${ORDERS[j.orderKey].spec}`;
  return h(j.snapshot.name);
}

function jobPlateBadge(j) {
  return j.plate ? `<span class="plate">${h(j.plate)}</span>` : tag(jobCode(j), 'gray');
}

function jobStatusTag(j) {
  const req = activeRequestOf(j);
  if (req) return tag(req.state === '驳回' ? '待重提' : `待审批 · ${req.who}`, 'orange', true);
  if (j.done) return tag(j.gatePassCode ? '已核发离场' : j.finalQty != null ? '收货完成' : '作业完成', 'green', true);
  const node = getJobNode(j);
  if (node?.type === 'approval') return tag(`待 ${node.approver || '审批'}`, 'orange', true);
  if (node?.type === 'oa') return tag('等待 OA 回调', 'orange', true);
  return tag(node ? node.label : '作业中', 'blue', true);
}

function renderJobStepsBar(j) {
  const steps = getOrderedFlowSteps(j.snapshot.flow);
  const curIdx = steps.findIndex(s => s.id === j.currentNodeId);
  const effectiveIdx = j.done ? steps.length : (curIdx >= 0 ? curIdx : j.completedNodeIds.length);
  return `<div class="steps ${steps.length > 5 ? 'extended' : ''}">${steps.map((s, i) => {
    const isPast = j.done || j.completedNodeIds.includes(s.id) || i < effectiveIdx;
    const isNow = !j.done && s.id === j.currentNodeId;
    return `<div class="step ${isNow ? 'now' : isPast ? 'past' : ''}" title="${h(s.label)}"><b>${isPast && !isNow ? ico('Check', 13) : i + 1}</b><span>${h(s.label)}</span></div>`;
  }).join('')}</div>`;
}

// =========================================================================
// 1. SITE WORKBENCH (Desk Mode vs Focus Mode, Vehicle & Non-Vehicle Unified)
// =========================================================================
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
    ['desk', j.plate ? '磅房模式' : '总览模式', "state.workbenchMode='desk';render()", 'PanelsTopLeft'],
    ['focus', '分步模式', "state.workbenchMode='focus';render()", 'ListOrdered']
  ], state.workbenchMode);

  const head = intro('现场工作台', switcher + confirmBtn(j.plate ? '新建收发单' : '发起作业', 'openNewJobModal()', 'Plus'),
    `<span class="workDate">${ico('CalendarDays', 15)}${DAY}</span>` + tag(`${j.snapshot.name} V${j.snapshot.version}`, 'blue'));

  let taskBody = '';
  if (req) {
    taskBody = `<div class="taskNotice">
      ${ico('CircleAlert', 30)}
      <h2>${h(req.kind)} · ${req.state === '驳回' ? '申请被驳回' : `等待 ${h(req.who)} 审批`}</h2>
      <p>${h(req.comment || req.reason)}</p>
      <small>当前停在节点「${h(req.stage)}」，审批通过后自动恢复执行。</small>
    </div>${j.plate ? renderCameraPair(j.orderKey) : renderCapturedAmisSummary(j)}`;
  } else if (j.done) {
    if (j.finalQty != null) {
      const calc = computeTemplateQuantity(j.snapshot, j.gross, j.tare, j.ship, j.formValues || {});
      taskBody = `<div class="calc">
        <div class="calcHead row between">
          <div><span>${j.gatePassCode ? '已核发离场确定量' : '已锁定确定量'}</span><h2>${fmtQty(j.orderKey, j.finalQty)}</h2></div>
          ${tag('数量已锁定 · 不可直接修改', 'green', true)}
        </div>
        ${j.gross && j.tare ? `<div class="math">
          <div class="triple">${pair('进场毛重', fmtKg(j.gross))}${pair('出场皮重', fmtKg(j.tare))}${pair('实测净重', fmtKg(calc.net))}</div>
          <div class="formula">${calc.calcSteps.map(r => pair(`${h(r.name)} · ${h(r.description)}`, `<b>${h(r.output)}</b>`)).join('')}</div>
        </div>` : ''}
        ${pair('执行模板快照', `${h(j.snapshot.name)} V${j.snapshot.version}`)}
        ${pair('供货依据', hasOrder ? `${o.code} · ${h(o.vendor)}` : '无（独立作业模板）')}
        ${j.gatePassCode ? pair('出门条许可', `${tag(j.gatePassCode + ' · 已核发', 'green')} 有效期 ${pol.validHours} 小时`) : ''}
        ${renderCapturedAmisSummary(j)}
      </div>`;
    } else {
      taskBody = `<div class="finishedWork">
        ${boxHead('作业已完成', tag('已归档', 'green', true))}
        <p class="sub">${h(j.snapshot.name)} · V${j.snapshot.version} · 非计量作业，已写入现场档案（不进入供应侧结算）</p>
        ${renderCapturedAmisSummary(j) || pair('作业单号', jobCode(j))}
      </div>`;
    }
  } else if (node.type === 'approval') {
    taskBody = `<div class="taskNotice">
      ${ico('UserRoundCheck', 30)}
      <h2>流程审批节点 · ${h(node.label)}</h2>
      <p>已流转至指定审批人 <b>${h(node.approver)}</b> 复核确认。</p>
      <small>点击下方「模拟审批」可以 ${h(node.approver)} 身份执行通过或驳回。</small>
    </div>${j.plate ? renderCameraPair(j.orderKey) : renderCapturedAmisSummary(j)}`;
  } else if (node.type === 'oa') {
    taskBody = `<div class="taskNotice">
      ${ico('ExternalLink', 30)}
      <h2>外部企业 OA 等待 · ${h(node.label)}</h2>
      <p>已通过可靠消息投递至企业 OA 流程 <code>${h(node.oaFlowCode || 'OA_EXT_01')}</code>，等待幂等回调。</p>
      <small>点击下方按钮模拟企业 OA 审批完成后的异步回调。</small>
    </div>${renderCapturedAmisSummary(j)}`;
  } else {
    taskBody = `<div class="runtimeNodeMeta row between wrap">
      <div class="row wrap">
        ${tag('Flowable：' + node.label, 'blue')}
        ${chain ? tag('LiteFlow：' + chain.name, 'purple') : ''}
        ${pg ? tag(pg.pageKind === 'hybrid' ? 'AMIS + 插件专页' : 'AMIS 表单页', 'gray') : ''}
      </div>
      <button type="button" class="btn link" onclick="jumpEditActiveNode()">在工作室编辑此节点 →</button>
    </div>
    ${renderAmisPageGrid(pg, {
      job: j,
      chain,
      orderKey: j.orderKey,
      formValues: j.formValues,
      proofMode: pol.proofMode,
      stableSeconds: pol.stableSeconds,
      stage: node.capabilityId === 'cap_weigh_tare' ? 'tare' : 'gross',
      previewOnly: false,
      showPluginOrigin: false
    })}`;
  }

  const traceBar = j.lastTrace ? `<details class="runtimeTrace" ${state.traceExpanded ? 'open' : ''} ontoggle="state.traceExpanded=this.open">
    <summary class="row between">
      <span>${ico('Zap', 14)} 最近一次 LiteFlow 节点执行：<b>${h(j.lastTrace.chainName)}</b> → 结果码 ${tag(j.lastTrace.resultCode, j.lastTrace.resultCode === 'PASS' ? 'green' : 'orange')}</span>
      <small class="muted">${j.lastTrace.totalMs}ms · ${j.lastTrace.trace.length} 组件</small>
    </summary>
    <div class="traceList">${j.lastTrace.trace.map(t => `<div class="traceRow ${t.status}">
      <span class="trMode">${h(t.mode)}</span><b>${h(t.compName)}</b><span class="trOut">${h(t.output)}</span><time>${t.durationMs}ms</time>
    </div>`).join('')}</div>
  </details>` : '';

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
      : j.finalQty != null && hasOrder && j.orderKey !== 'return'
        ? confirmBtn(b ? '查看结算草稿' : '生成结算草稿', b ? `openBillDetail(${b.id})` : `openPrepareBill(${j.id})`, 'ReceiptText')
        : confirmBtn('再次发起', `openNewJobModal('${j.snapshot.key}')`, 'Play');
  } else if (node.type === 'approval') {
    leftCta = link('单据溯源', `traceJob(${j.id})`);
    rightCta = confirmBtn(`模拟 ${node.approver} 审批`, `openNodeApprovalModal(${j.id})`, 'ClipboardCheck');
  } else if (node.type === 'oa') {
    leftCta = link('单据溯源', `traceJob(${j.id})`);
    rightCta = confirmBtn('模拟 OA 回调审批', `openOaCallbackModal(${j.id})`, 'ExternalLink');
  } else {
    leftCta = j.plate ? btn('异常申请', 'openReportModal()', 'TriangleAlert', 'exception') : link('作业记录', `traceJob(${j.id})`);
    rightCta = (j.plate ? btn('抓拍留证', 'manualCapture()', 'Camera') : '') +
      btn(node.actionLabel || '确认提交', 'advanceCurrentJob()', '', 'primary major', 'ArrowRight');
  }

  const workCard = `<article class="card workspace">
    <div class="jobHead row between">
      <div class="row wrap">${jobPlateBadge(j)}<h2>${jobTitleText(j)}</h2>${jobStatusTag(j)}</div>
      ${btn('单据溯源', `traceJob(${j.id})`, '', 'quiet', 'ChevronRight')}
    </div>
    ${focused ? '' : renderJobStepsBar(j)}
    <div class="task">${taskBody}</div>
    ${traceBar}
    <div class="action row between"><div class="row">${leftCta}</div><div class="row">${rightCta}</div></div>
  </article>`;

  const infoCard = j.plate ? `<section class="card info">
    ${boxHead('收发单上下文', iconBtn('History', '完整操作记录', `traceJob(${j.id})`))}
    <div class="infoList">
      ${pair('收发单号', link(jobCode(j), `traceJob(${j.id})`))}
      ${pair('模板快照', `${h(j.snapshot.name)} <b>V${j.snapshot.version}</b>`)}
      ${pair('供应商', h(o.vendor))}
      ${pair('作业部位', h(o.note))}
      ${j.ship ? pair('申报数量', `<b>${fmtQty(j.orderKey, j.ship)}</b>`) : ''}
      ${j.gross ? pair('进场毛重', fmtKg(j.gross)) : ''}
      ${j.tare ? pair('出场皮重', fmtKg(j.tare)) : ''}
      ${pair('告警策略', pol.alarmAction === 'record' ? '仅留证放行' : '暂停并走审批')}
      ${pair('进场时间', j.at)}
    </div>
    <div class="quota">${hasOrder
      ? boxHead('收货额度', link(o.code, `openOrderDetail('${j.orderKey}')`, 'ArrowUpRight')) + renderQuotaBlock(j.orderKey)
      : boxHead('收货额度', tag('独立作业', 'gray')) + '<p class="subSmall">本模板未绑定外部采购订单，按独立现场作业事实归档，不占用合同额度。</p>'}</div>
  </section>` : `<section class="card info">
    ${boxHead('作业信息', iconBtn('History', '作业记录', `traceJob(${j.id})`))}
    <div class="infoList">
      ${pair('作业单号', link(jobCode(j), `traceJob(${j.id})`))}
      ${pair('业务模板', `${h(j.snapshot.name)} <b>V${j.snapshot.version}</b>`)}
      ${pair('所属项目', SITE.name)}
      ${pair('发起人', CURRENT_USER)}
      ${pair('发起时间', j.at)}
      ${pair('当前状态', jobStatusTag(j))}
    </div>
  </section>`;

  const guideCard = `<section class="card guide">
    ${boxHead('作业步骤', tag(j.done ? '已完成' : node.label))}
    ${renderJobStepsBar(j)}
    <p class="hint">当前按「${h(j.snapshot.name)} V${j.snapshot.version}」不可变快照运行，所有校验由服务端确认。</p>
    ${btn('切换作业单据', 'openChooseJobModal()', 'ArrowLeftRight')}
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
    go('studio');
  } else {
    go('templates');
  }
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
  persistState();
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
  persistState();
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

  // 1. Validate required AMIS fields
  if (pg) {
    for (const b of pg.blocks || []) {
      if (b.source === 'amis' && b.required && b.name) {
        const v = j.formValues[b.name] !== undefined ? j.formValues[b.name] : b.defaultValue;
        if (b.type === 'checkbox' && !v) {
          document.querySelector(`[data-amis-field="${b.name}"]`)?.focus();
          return toast(`请先勾选必填项：${b.label}`);
        }
        if (b.type !== 'checkbox' && (v === '' || v === undefined || v === null)) {
          document.querySelector(`[data-amis-field="${b.name}"]`)?.focus();
          return toast(`请先填写必填字段：${b.label}`);
        }
        if (j.formValues[b.name] === undefined && b.defaultValue !== undefined) {
          j.formValues[b.name] = b.defaultValue;
        }
      }
    }
  }
  // 2. Validate LiteFlow extra_confirm checkboxes
  if (chain) {
    for (const it of flattenChainItems(chain.items)) {
      if (it.compId === 'cmp_extra_confirm') {
        const fKey = 'confirm_' + it.uid;
        if (!j.formValues[fKey]) {
          document.querySelector(`[data-amis-field="${fKey}"]`)?.focus();
          return toast(`请先确认：${it.params?.text || '必填确认项'}`);
        }
      }
    }
  }

  // Record gross / tare reading when submitting weighing nodes
  if (node.capabilityId === 'cap_weigh_gross' && !j.gross) j.gross = o.gross;
  if (node.capabilityId === 'cap_weigh_tare' && !j.tare) j.tare = o.tare;

  // 3. Execute LiteFlow node chain
  const lfRes = chain ? executeLiteFlowChain(chain, {
    orderKey: j.orderKey,
    gross: j.gross ?? o.gross,
    tare: j.tare ?? o.tare,
    ship: j.ship ?? o.qty,
    stage: node.capabilityId === 'cap_weigh_tare' ? 'tare' : 'gross',
    plateMatch: !j.pendingAlarm,
    deviceAlarm: Boolean(j.pendingAlarm),
    formValues: j.formValues
  }) : { resultCode: 'PASS', trace: [], totalMs: 4, proofMode: '双向抓拍' };

  j.lastTrace = { chainName: chain ? chain.name : node.label, ...lfRes };

  let effectiveCode = lfRes.resultCode;
  if (effectiveCode === 'OVER_TOLERANCE' && j.approvedTolerance) effectiveCode = 'PASS';
  if (effectiveCode === 'DEVICE_ALARM' && j.approvedAlarm) effectiveCode = 'PASS';

  if (node.capabilityId === 'cap_weigh_gross' || node.capabilityId === 'cap_weigh_tare') {
    j.images.unshift({ label: node.label, at: clockNow(), one: lfRes.proofMode === '车头抓拍' });
  }

  addJobAudit(j, `完成节点「${node.label}」· LiteFlow 返回 ${effectiveCode}` + (lfRes.formulaText ? ' · ' + lfRes.formulaText : ''));

  // 4. Evaluate Flowable outgoing edges & Exclusive Gateways (both ResultCode AND AMIS Form Field!)
  const { target, viaGateway, gwMatchedField } = findNextFlowTarget(j.snapshot.flow, node.id, effectiveCode, j.formValues);

  if (viaGateway && viaGateway.routeMode === 'field') {
    const val = j.formValues[viaGateway.fieldName];
    addJobAudit(j, `条件网关「${viaGateway.label}」：${viaGateway.fieldLabel || viaGateway.fieldName} = ${val ?? '未填'} → ${gwMatchedField ? '命中条件' : '正常放行'}`);
  }

  // Exception gateway routed to approval node due to non-PASS result code
  if (target && target.type === 'approval' && effectiveCode !== 'PASS') {
    const kindMap = {
      OVER_TOLERANCE: '数量超差',
      DEVICE_ALARM: '设备告警',
      WEIGHT_OVER_LIMIT: '重量超限',
      SLUMP_OUT_OF_RANGE: '坍落度超标',
      DAMAGE_REVIEW: '周材损毁复核',
      HIGH_IMPURITY: '含杂率超标'
    };
    const kind = kindMap[effectiveCode] || effectiveCode;
    const reason = (lfRes.warnings && lfRes.warnings.join('；')) || `节点「${node.label}」返回 ${effectiveCode}，由网关路由至 ${target.approver} 审批。`;
    createRequest(j, kind, reason, target.approver, target.id);
    persistState();
    render();
    return toast(`LiteFlow 返回 ${effectiveCode}，已转交 ${target.approver} 审批`);
  }

  // Reached End Event
  if (!target || target.type === 'end') {
    const endAct = target?.endAction || getTemplateEndAction(j.snapshot);
    if (endAct === 'complete_only' && !templateHasQuantity(j.snapshot)) {
      finalizeJob(j.id, 'complete_only');
      return;
    }
    const finalQty = computeJobQty(j);
    if (hasOrder && j.orderKey !== 'return') {
      const q = computeQuota(j.orderKey);
      if (finalQty > q.left + (j.ship || 0) + 1e-5 && !j.overriddenQuota) {
        return openReportModal('额度不足');
      }
    }
    return modal(endAct === 'issue_gate_pass' ? '签发出门条并归档' : '确认完成并锁定确定量', `
      ${j.plate ? pair('车牌号', h(j.plate)) : pair('作业单号', jobCode(j))}
      ${pair('作业对象', jobTitleText(j))}
      ${pair('确定量', `<b>${fmtQty(j.orderKey, finalQty)}</b>`)}
      ${pair('模板快照', `${h(j.snapshot.name)} V${j.snapshot.version}`)}
      <p class="hint">确认后确定量永久锁定${hasOrder ? '并更新收货额度，结算草稿只能只读引用此数量' : '并写入作业审计链'}。</p>`,
      cancel() + confirmBtn(endAct === 'issue_gate_pass' ? '签发并锁定' : '确认并锁定', `finalizeJob(${j.id},'${endAct}')`, 'LockKeyhole'));
  }

  // Advance to next Flowable node (task, field-triggered approval, or OA wait)
  if (!j.completedNodeIds.includes(node.id)) j.completedNodeIds.push(node.id);
  j.currentNodeId = target.id;
  j.pendingAlarm = false;
  if (viaGateway && viaGateway.routeMode !== 'field') {
    addJobAudit(j, `网关「${viaGateway.label}」按 ${effectiveCode} 路由至「${target.label}」`);
  }
  persistState();
  render();
  toast(target.type === 'approval' ? `命中条件，等待 ${target.approver} 审批` : `已进入下一节点：${target.label}`);
}

function finalizeJob(jobId, endAction) {
  const j = state.jobs.find(x => x.id === jobId);
  if (!j) return;
  const pol = getTemplatePolicySummary(j.snapshot);
  j.done = true;
  if (!j.completedNodeIds.includes(j.currentNodeId)) j.completedNodeIds.push(j.currentNodeId);
  const endNode = j.snapshot.flow.nodes.find(n => n.type === 'end');
  if (endNode) j.currentNodeId = endNode.id;

  if (endAction === 'complete_only' && !templateHasQuantity(j.snapshot)) {
    j.finalQty = null;
    addJobAudit(j, '作业完成并归档');
  } else {
    j.finalQty = computeJobQty(j);
    if (endAction === 'issue_gate_pass') {
      const gpCode = `GP-261217-${j.id}`;
      const o = getOrderOrDefault(j.orderKey);
      j.gatePassCode = gpCode;
      j.gatePassIssued = true;
      state.gatePasses.unshift({
        code: gpCode,
        jobId: j.id,
        plate: j.plate || jobCode(j),
        type: pol.passType || j.snapshot.name,
        scope: `${o.name} · ${fmtQty(j.orderKey, j.finalQty)}`,
        gate: j.formValues.exitGate || SITE.gate.replace('磅房', '门岗'),
        validUntil: `${DAY} 18:30`,
        status: '待门岗核销',
        issuedBy: CURRENT_USER,
        issuedAt: clockNow()
      });
      addJobAudit(j, `签发电子出门条 ${gpCode}（有效期 ${pol.validHours} 小时）并锁定确定量 ${fmtQty(j.orderKey, j.finalQty)}`);
    } else {
      addJobAudit(j, `确认收货并锁定确定量 ${fmtQty(j.orderKey, j.finalQty)}`);
    }
  }
  closeLayer();
  state.jobTab = 'done';
  persistState();
  render();
  toast(j.gatePassCode ? `已签发出门条 ${j.gatePassCode}` : j.finalQty != null ? '收货完成，确定量已锁定' : '作业已完成并归档');
}

function openNodeApprovalModal(jobId) {
  const j = state.jobs.find(x => x.id === jobId);
  const node = getJobNode(j);
  modal(`审批确认 · ${h(node.label)}`, `
    ${pair('作业单号', jobCode(j))}
    ${pair('作业对象', `${jobRef(j)} · ${jobTitleText(j)}`)}
    ${pair('指定审批成员', `<b>${h(node.approver)}</b>`)}
    ${renderCapturedAmisSummary(j)}
    ${field('审批意见', '<textarea id="nodeAppComment" placeholder="驳回时请填写原因">现场记录与证据核对清楚，同意继续执行。</textarea>')}
    <p class="hint">模拟以指定成员 ${h(node.approver)} 的身份审批通过或驳回。</p>`,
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
    const { target } = findNextFlowTarget(j.snapshot.flow, node.id, 'APPROVED', j.formValues);
    closeLayer();
    if (!target || target.type === 'end') {
      finalizeJob(j.id, target?.endAction || getTemplateEndAction(j.snapshot));
      return;
    }
    j.currentNodeId = target.id;
    persistState();
    render();
    toast(`${node.approver} 审批通过，已进入「${target.label}」`);
  } else {
    closeLayer();
    persistState();
    render();
    toast('已驳回，流程停留在当前节点');
  }
}

function openOaCallbackModal(jobId) {
  const j = state.jobs.find(x => x.id === jobId);
  const node = getJobNode(j);
  modal(`模拟企业 OA 回调 · ${h(node.label)}`, `
    ${pair('作业单号', jobCode(j))}
    ${pair('OA 流程编码', `<code>${h(node.oaFlowCode || 'OA_EXT_01')}</code>`)}
    ${field('OA 回调意见', '<textarea id="oaComment">企业 OA 会签审批已完成，回调放行。</textarea>')}
    <p class="hint">外部 OA 回调按业务单号与幂等键去重，不会重复修改业务状态。</p>`,
    btn('模拟 OA 驳回', `decideOaCallback(${j.id}, false)`, '', 'reject') + confirmBtn('模拟 OA 通过', `decideOaCallback(${j.id}, true)`, 'Check'));
}

function decideOaCallback(jobId, ok) {
  const j = state.jobs.find(x => x.id === jobId);
  const node = getJobNode(j);
  const comment = $('oaComment').value.trim();
  addJobAudit(j, `外部 OA (${node.oaFlowCode || 'OA_EXT_01'}) 回调：${ok ? '通过' : '驳回'}${comment ? ' · ' + comment : ''}`, '企业 OA');
  closeLayer();
  if (ok) {
    if (!j.completedNodeIds.includes(node.id)) j.completedNodeIds.push(node.id);
    const { target } = findNextFlowTarget(j.snapshot.flow, node.id, 'APPROVED', j.formValues);
    if (!target || target.type === 'end') {
      finalizeJob(j.id, target?.endAction || getTemplateEndAction(j.snapshot));
      return;
    }
    j.currentNodeId = target.id;
  }
  persistState();
  render();
  toast(ok ? 'OA 回调通过，流程已恢复' : 'OA 回调驳回，流程保持暂停');
}

function manualCapture() {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  const at = clockNow();
  j.images.unshift({ label: '手动抓拍留证', at });
  addJobAudit(j, '手动触发双路相机抓拍留证');
  persistState();
  modal('抓拍证据已留存', renderCameraPair(j.orderKey, at) + `<p class="hint">两张带网关时间戳的抓拍图已关联至 ${jobCode(j)}。</p>`,
    link('查看完整证据', `traceJob(${j.id})`) + confirmBtn('继续作业', 'closeLayer()'), true);
}

// =========================================================================
// 2. RECEIPTS LIST & FULL TRACEABILITY
// =========================================================================
function jobsPage() {
  return intro('作业单据', confirmBtn('发起作业', 'openNewJobModal()', 'Plus'),
    tag('覆盖进场收货、离场退租与现场自定义作业', 'gray')) + renderJobTableCard(true);
}

function renderJobTableCard(allPage) {
  const filters = allPage ? { all: '全部', active: '作业中', pending: '异常/待批', done: '已完成' } : { active: '作业中', pending: '异常/待批', done: '已完成' };
  const cat = j => (activeRequestOf(j) || ['approval', 'oa'].includes(getJobNode(j)?.type)) ? 'pending' : j.done ? 'done' : 'active';
  const curTab = allPage ? state.jobsListTab : state.jobTab;
  const setTabFn = allPage ? "state.jobsListTab='%s';render()" : "state.jobTab='%s';render()";

  const filtered = state.jobs.filter(j => {
    if (curTab !== 'all' && cat(j) !== curTab) return false;
    if (state.jobSearch) {
      const q = state.jobSearch.trim().toUpperCase().replaceAll('·', '');
      const hay = ((j.plate || '') + jobCode(j) + j.snapshot.name).toUpperCase().replaceAll('·', '');
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const rows = filtered.map(j => {
    const isOpen = state.page === 'work' && j.id === state.currentJobId;
    const qtyCell = j.finalQty != null ? fmtQty(j.orderKey, j.finalQty) : j.ship ? fmtQty(j.orderKey, j.ship) : '<span class="muted">非计量</span>';
    return `<tr class="${isOpen ? 'current' : ''}">
      <td><b>${jobRef(j)}</b><div class="subSmall">${jobCode(j)}</div></td>
      <td>${h(j.snapshot.name)} ${tag('V' + j.snapshot.version, 'gray')}</td>
      <td>${jobTitleText(j)}</td>
      <td>${qtyCell}</td>
      <td>${j.at}</td>
      <td>${jobStatusTag(j)}</td>
      <td>${isOpen || j.done ? link('单据溯源', `traceJob(${j.id})`) : link('进入办理', `openJobInWorkbench(${j.id})`)}</td>
    </tr>`;
  });

  return `<section class="card tableCard">
    <div class="row between tableHead">
      <div class="row">
        <h3>${allPage ? '全部作业单据' : '今日作业队列'}</h3>
        <div class="tabs">${Object.entries(filters).map(([k, t]) =>
          `<button type="button" class="${curTab === k ? 'picked' : ''}" onclick="${setTabFn.replace('%s', k)}">${t}<span>${state.jobs.filter(j => k === 'all' || cat(j) === k).length}</span></button>`
        ).join('')}</div>
      </div>
      <div class="row">
        <label class="search">${ico('Search', 15)}<input aria-label="搜索车牌或单号" value="${h(state.jobSearch)}" oninput="state.jobSearch=this.value;render()" placeholder="搜索车牌、单号或模板"></label>
      </div>
    </div>
    ${renderTable(['车牌 / 单号', '模板快照', '作业对象', '数量', '发起时间', '状态', '操作'], rows)}
  </section>`;
}

function openJobInWorkbench(jobId) {
  state.currentJobId = jobId;
  go('work');
}

function openChooseJobModal() {
  modal('切换作业单据', state.jobs.map(j =>
    `<button type="button" class="pick" onclick="openJobInWorkbench(${j.id})"><b>${jobRef(j)}</b><span>${h(j.snapshot.name)} V${j.snapshot.version}</span>${jobStatusTag(j)}</button>`
  ).join(''));
}

function openNewJobModal(defaultTplKey) {
  const tplList = Object.values(state.templates).filter(t => t.version > 0);
  if (!tplList.length) return toast('请先在模板工作室发布至少一个模板');
  const selKey = defaultTplKey && state.templates[defaultTplKey]?.version > 0 ? defaultTplKey : tplList[0].key;
  modal('发起现场作业 / 新建收发单', `
    <form id="newJobForm" onsubmit="event.preventDefault();submitNewJob()">
      ${field('选择已发布业务模板（建单即锁定版本快照）', `<select id="njTpl" onchange="refreshNewJobPreview()">${tplList.map(t => `<option value="${t.key}" ${t.key === selKey ? 'selected' : ''}>${h(t.name)} · V${t.version}</option>`).join('')}</select>`)}
      <div id="njDynamicBody"></div>
    </form>`,
    cancel() + confirmBtn('启动作业流程', 'submitNewJob()', 'Play'));
  refreshNewJobPreview();
}

function refreshNewJobPreview() {
  const tpl = state.templates[$('njTpl').value];
  const needsVeh = templateNeedsVehicle(tpl);
  const steps = getOrderedFlowSteps(tpl.flow).filter(s => s.type !== 'end').map(s => s.label).join(' → ');
  const wrap = $('njDynamicBody');
  if (!needsVeh) {
    wrap.innerHTML = `<div class="soft">
      ${pair('所属项目', SITE.name)}
      ${pair('发起人', CURRENT_USER)}
      ${pair('作业模式', '自定义现场流程（无需登记车辆或占用采购额度）')}
      ${pair('流程路径', `<small>${h(steps)}</small>`)}
    </div>`;
    return;
  }
  const orderPicker = !tpl.orderKey
    ? field('关联供货依据（可选）', `<select id="njOrderPick" onchange="refreshNewJobOrderMeta()">
        <option value="">不关联外部订单（独立现场作业）</option>
        ${Object.values(ORDERS).map(o => `<option value="${o.key}">${o.code} · ${h(o.name)} (${h(o.vendor)})</option>`).join('')}
      </select>`)
    : '';
  wrap.innerHTML = `${orderPicker}
    <div id="njOrderBox" class="soft"></div>
    <div class="twoCols">
      ${field('车牌号', `<input id="njPlate" required maxlength="10" value="浙A·5K${180 + state.jobs.length}" placeholder="如 浙A·12345">`)}
      ${field('申报数量', `<input id="njQty" type="number" min="0.001" step="0.001" required>`)}
    </div>
    <div id="njLimit" class="hint"></div>
    <div id="njError" class="problem" role="alert"></div>`;
  refreshNewJobOrderMeta();
}

function refreshNewJobOrderMeta() {
  const tpl = state.templates[$('njTpl').value];
  const chosenOrderKey = tpl.orderKey || ($('njOrderPick')?.value || null);
  const o = getOrderOrDefault(chosenOrderKey);
  const hasOrder = Boolean(chosenOrderKey && ORDERS[chosenOrderKey]);
  const q = hasOrder ? computeQuota(chosenOrderKey) : null;
  const steps = getOrderedFlowSteps(tpl.flow).filter(s => s.type !== 'end').map(s => s.label).join(' → ');
  $('njOrderBox').innerHTML = pair('供货依据', hasOrder ? `${o.code} · ${o.vendor}` : '独立作业（无外部订单）') +
    (hasOrder ? pair('剩余可用额度', fmtQty(chosenOrderKey, Math.max(0, q.left))) : '') +
    pair('流程路径', `<small>${h(steps)}</small>`);
  $('njQty').value = o.qty;
  $('njQty').oninput = () => {
    const val = Number($('njQty').value);
    const over = hasOrder && chosenOrderKey !== 'return' && val > q.left;
    $('njLimit').className = over ? 'warning' : 'hint';
    $('njLimit').textContent = over
      ? `超出可收额度 ${fmtQty(chosenOrderKey, val - Math.max(0, q.left))}，登记后将暂停并自动发起超收审批。`
      : `建单即固定「${tpl.name} V${tpl.version}」快照，后续模板修改不影响本单。`;
  };
  $('njQty').oninput();
}

function submitNewJob() {
  const tpl = state.templates[$('njTpl').value];
  const needsVeh = templateNeedsVehicle(tpl);
  const orderedSteps = getOrderedFlowSteps(tpl.flow);
  const firstStep = orderedSteps[0] || tpl.flow.nodes.find(n => n.type !== 'start') || tpl.flow.nodes[0];
  const newId = Math.max(1040, ...state.jobs.map(x => x.id)) + 1;
  const snap = clone(tpl);

  let chosenOrderKey = null, plate = '', ship = null;
  if (needsVeh) {
    chosenOrderKey = tpl.orderKey || ($('njOrderPick')?.value || null);
    snap.orderKey = chosenOrderKey;
    ship = Number($('njQty').value);
    const raw = $('njPlate').value.trim().toUpperCase().replace(/[ ·.]/g, '');
    if (!/^[\u4e00-\u9fff][A-Z][A-Z0-9]{5,6}$/.test(raw)) {
      $('njError').textContent = '请输入完整车牌号，例如 浙A·12345';
      return;
    }
    plate = raw.slice(0, 2) + '·' + raw.slice(2);
    if (state.jobs.some(r => !r.done && r.plate === plate)) {
      $('njError').textContent = '该车辆尚有未完结单据，请先完成原单（一车一单约束）。';
      return;
    }
  }

  const hasOrder = Boolean(chosenOrderKey && ORDERS[chosenOrderKey]);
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
  addJobAudit(j, needsVeh
    ? `登记车辆 ${plate}，${hasOrder ? '绑定 ' + ORDERS[chosenOrderKey].code : '独立作业'}，锁定模板 ${tpl.name} V${tpl.version}`
    : `发起自定义作业，锁定模板 ${tpl.name} V${tpl.version}`);

  if (hasOrder && chosenOrderKey !== 'return') {
    const q = computeQuota(chosenOrderKey);
    if (ship > q.left) {
      j.unreserved = true;
      const pol = getTemplatePolicySummary(tpl);
      createRequest(j, '额度不足', `申报量 ${fmtQty(chosenOrderKey, ship)} 超出可收额度 ${fmtQty(chosenOrderKey, ship - Math.max(0, q.left))}。`, pol.approver);
    }
  }
  state.jobs.unshift(j);
  state.currentJobId = j.id;
  closeLayer();
  persistState();
  go('work');
  toast(j.unreserved ? '超出额度，已提交超收审批' : `已启动 ${tpl.name} V${tpl.version}`);
}

function renderCapturedAmisSummary(j) {
  const entries = Object.entries(j.formValues || {}).filter(([k, v]) => v !== '' && v !== undefined && k !== 'unloadChecked');
  if (!entries.length) return '';
  const labelMap = { eSign: '现场电子签名', slumpMm: '坍落度 (mm)' };
  for (const pg of Object.values(j.snapshot.pages || {})) {
    for (const b of pg.blocks || []) {
      if (b.name) labelMap[b.name] = b.label;
      if (b.type === 'plugin:e-sign') labelMap.eSign = b.label;
    }
  }
  for (const ch of Object.values(j.snapshot.chains || {})) {
    for (const it of flattenChainItems(ch.items)) {
      if (it.compId === 'cmp_extra_confirm') labelMap['confirm_' + it.uid] = it.params?.text || '额外确认';
    }
  }
  return `<div class="divider"></div><div class="subSmall"><b>现场记录快照</b></div>` +
    entries.map(([k, v]) => pair(h(labelMap[k] || k), h(v === true ? '已确认' : String(v)))).join('');
}

function traceJob(jobId) {
  const j = state.jobs.find(x => x.id === jobId);
  if (!j) return;
  const o = getOrderOrDefault(j.orderKey);
  const hasOrder = Boolean(j.orderKey && ORDERS[j.orderKey]);
  const pins = Object.entries(j.snapshot.pluginPins || {}).map(([k, v]) => `${k.replace('libra-plugin-', '')}@${v}`).join(' · ');
  const calc = j.gross && j.tare ? computeTemplateQuantity(j.snapshot, j.gross, j.tare, j.ship, j.formValues || {}) : null;

  modal(`${j.plate ? '物资收发单' : '作业单'}溯源 · ${jobCode(j)}`, `
    <div class="row wrap">${jobPlateBadge(j)}<h3>${jobTitleText(j)}</h3>${jobStatusTag(j)}</div>
    <div class="soft">
      ${pair('建单锁定模板', `<b>${h(j.snapshot.name)} V${j.snapshot.version}</b>`)}
      ${pair('锁定插件版本', `<small>${h(pins || '核心壳层')}</small>`)}
      ${j.plate ? pair('供货依据', hasOrder ? link(o.code, `openOrderDetail('${j.orderKey}')`) : '独立作业（无外部订单）') : ''}
      ${j.ship ? pair('申报 / 确定量', `${fmtQty(j.orderKey, j.ship)} / <b>${j.finalQty != null ? fmtQty(j.orderKey, j.finalQty) : '待锁定'}</b>`) : ''}
      ${renderCapturedAmisSummary(j)}
    </div>
    ${calc ? `<div class="divider"></div>${boxHead('数量计算依据', j.finalQty != null ? tag('已锁定 ' + fmtQty(j.orderKey, j.finalQty), 'green') : tag('试算中', 'blue'))}
      <div class="math"><div class="triple">${pair('毛重', fmtKg(j.gross))}${pair('皮重', fmtKg(j.tare))}${pair('净重', fmtKg(calc.net))}</div>
      <div class="formula">${calc.calcSteps.map(r => pair(`${h(r.name)} · ${h(r.description)}`, `<b>${h(r.output)}</b>`)).join('')}</div></div>` : ''}
    ${j.images.length ? `<div class="divider"></div>${boxHead('影像证据', tag(j.images.length + ' 组', 'gray'))}
      ${j.images.slice(0, 2).map(im => `<p class="subSmall">${h(im.label)} · ${im.at} · ${SITE.terminal}</p>${renderCameraPair(j.orderKey, im.at, im.one)}`).join('')}` : ''}
    <div class="divider"></div>
    ${boxHead('操作审计时间线')}
    <div class="timeline">${j.logs.map(l => `<div><time>${l.at}</time><span>${h(l.event)}</span><b>${h(l.by)}</b></div>`).join('')}</div>`,
    btn('关闭', 'closeLayer()') + (j.done ? '' : confirmBtn('前往工作台办理', `openJobInWorkbench(${j.id})`, 'ArrowRight')), true);
}

// =========================================================================
// 3. SUPPLY BASIS & LOCAL QUOTAS
// =========================================================================
function ordersPage() {
  return intro('供货依据', tag('外部 ERP / CLM 只读同步 · 本地按行控制收货额度', 'gray')) +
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
    ${pair('上游系统', h(o.sourceSys))}
    ${pair('订单编号', o.code)}
    ${pair('供应商', h(o.vendor))}
    ${pair('含税单价', `${fmtMoney(o.price)} / ${o.unit}`)}
    ${renderQuotaBlock(orderKey)}
    <div class="divider"></div>
    ${boxHead('关联作业单据')}
    ${state.jobs.filter(j => j.orderKey === orderKey).map(j => pair(link(jobCode(j), `traceJob(${j.id})`), `${jobRef(j)} · ${fmtQty(orderKey, j.finalQty ?? j.ship)}`)).join('') || '<p class="subSmall">暂无本日关联单据</p>'}
    <p class="hint">采购合同与订单由外部系统维护，Libra 只读同步并按行控制收货额度。</p>`,
    confirmBtn('按此依据建单', `openNewJobModal('${orderKey}')`, 'Plus'));
}

// =========================================================================
// 4. APPROVALS & GATE PASS PERMITS
// =========================================================================
function openReportModal(fixedKind = '') {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  const pol = getTemplatePolicySummary(j.snapshot);
  const node = getJobNode(j);
  const opts = fixedKind ? [fixedKind] : ['设备告警', '单据信息异常', '现场复核', '额度不足'];
  modal('异常申请', `
    <div class="row">${jobPlateBadge(j)}<b>${h(node.label)}</b></div>
    ${field('异常类型', `<select id="repKind" onchange="updateReportHint()">${opts.map(k => `<option value="${k}">${k}</option>`).join('')}</select>`)}
    ${field('情况说明', `<textarea id="repReason" required>现场已核对随车送货单与车牌观测信息，申请按规则继续作业。</textarea>`)}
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
    ? '<p class="hint">当前单据模板规定设备告警「仅留证放行」，记录证据后不中断现场作业。</p>'
    : pair('指定审批人', `<b>${h(pol.approver)}</b>`) + '<p class="hint">提交后当前步骤暂停，等待指定成员审批通过后恢复。</p>';
}

function submitReport() {
  const j = state.jobs.find(x => x.id === state.currentJobId);
  const pol = getTemplatePolicySummary(j.snapshot);
  const kind = $('repKind').value;
  const reason = $('repReason').value.trim();
  if (!reason) return toast('请填写情况说明');
  const old = activeRequestOf(j);
  if (old && old.state === '驳回') old.resubmitted = true;
  if (j.plate) j.images.unshift({ label: kind, at: clockNow() });
  if (kind === '设备告警' && pol.alarmAction === 'record') {
    addJobAudit(j, '设备告警仅留证 · ' + reason);
    closeLayer();
    persistState();
    render();
    return toast('设备告警已留证，可继续现场作业');
  }
  createRequest(j, kind, reason, pol.approver);
  closeLayer();
  persistState();
  render();
  toast('已提交给 ' + pol.approver + ' 审批');
}

function createRequest(j, kind, reason, approver, targetApprovalNodeId = null) {
  const node = getJobNode(j);
  const r = {
    id: Math.max(0, ...state.requests.map(x => x.id)) + 1,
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
  addJobAudit(j, `发起「${kind}」审批，指定 ${r.who} 处理`);
  return r;
}

function requestsPage() {
  const tabSeg = seg([
    ['approvals', `异常与流程审批 (${pendingRequestsCount()})`, "state.reqTab='approvals';render()", 'ClipboardCheck'],
    ['passes', `电子出门条台账 (${state.gatePasses.length})`, "state.reqTab='passes';render()", 'BadgeCheck']
  ], state.reqTab);

  if (state.reqTab === 'passes') {
    return intro('审批与出门条', tabSeg) +
      `<section class="card tableCard">
        <div class="cardTitle">${boxHead('电子出门条许可台账', tag('独立放行许可 · 须门岗核销', 'gray'))}</div>
        ${renderTable(['出门条编号', '关联单据 / 车牌', '许可类型', '放行范围', '指定门岗', '有效期至', '状态', '操作'],
          state.gatePasses.map(gp => `<tr>
            <td><b>${gp.code}</b></td>
            <td>${link(`${SITE.prefix}-261217-${gp.jobId}`, `traceJob(${gp.jobId})`)} · ${h(gp.plate)}</td>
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
  return intro('审批与出门条', tabSeg) +
    `<section class="card tableCard">
      <div class="cardTitle row between">
        ${boxHead('内置简单审批队列')}
        ${seg([['pending', '待审批 ' + pendingRequestsCount(), "state.reqFilter='pending';render()"], ['history', '已处理', "state.reqFilter='history';render()"]], state.reqFilter)}
      </div>
      ${renderTable(['车牌 / 单号', '申请类型', '暂停节点', '申请时间', '审批人', '状态', '操作'],
        list.map(r => {
          const j = state.jobs.find(x => x.id === r.jobId);
          return `<tr>
            <td><b>${j ? jobRef(j) : '-'}</b></td>
            <td>${h(r.kind)}</td>
            <td>${h(r.stage)}</td>
            <td>${r.at}</td>
            <td>${h(r.who)}</td>
            <td>${tag(r.state, r.state === '通过' ? 'green' : 'orange', true)}</td>
            <td>${link(r.state === '待审批' ? '去审批' : '查看详情', `openReviewModal(${r.id})`)}</td>
          </tr>`;
        }))}
    </section>`;
}

function verifyGatePass(code) {
  const gp = state.gatePasses.find(x => x.code === code);
  if (!gp) return;
  gp.status = '已核销放行';
  const j = state.jobs.find(x => x.id === gp.jobId);
  if (j) addJobAudit(j, `门岗核销出门条 ${code}，放行离场`, gp.gate);
  persistState();
  render();
  toast(`出门条 ${code} 已核销放行`);
}

function openReviewModal(reqId) {
  const r = state.requests.find(x => x.id === reqId);
  const j = state.jobs.find(x => x.id === r.jobId);
  const isPend = r.state === '待审批';
  modal(`${r.kind} · ${r.state}`, `
    <div class="row">${jobPlateBadge(j)}<b>${jobTitleText(j)}</b></div>
    ${pair('关联单据', link(jobCode(j), `traceJob(${j.id})`))}
    ${pair('暂停节点', h(r.stage))}
    ${pair('指定审批成员', `<b>${h(r.who)}</b>`)}
    <p class="soft">${h(r.reason)}</p>
    ${j.plate ? renderCameraPair(j.orderKey, r.at) : ''}
    ${isPend
      ? field('审批意见', '<textarea id="revComment" placeholder="驳回时必须填写原因">现场证据核对清楚，同意继续执行。</textarea>') +
        `<p class="hint">模拟以指定成员 ${h(r.who)} 身份执行通过或驳回。</p>`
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
  persistState();
  openJobInWorkbench(j.id);
  toast(ok ? '审批已通过，已恢复当前节点' : '已驳回，等待现场重新提交');
}

// =========================================================================
// 5. SUPPLY-SIDE SETTLEMENT DRAFTS (Locked Qty + Commercial Adjustments + Versioning + CSV)
// =========================================================================
function eligibleJobsForBill() {
  return state.jobs.filter(j => j.done && j.finalQty != null && j.orderKey && ORDERS[j.orderKey] && j.orderKey !== 'return' && !j.gatePassCode && !billOfJob(j));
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
      <td>${tag(b.status, b.status === '已定案' ? 'green' : b.superseded ? 'gray' : 'blue', true)}</td>
      <td>${link('查看草稿', `openBillDetail(${b.id})`)}</td>
    </tr>`;
  });

  return intro('供应侧结算', tag('2026 年 12 月 · 确定量锁定 · 外部财务定案', 'gray')) +
    `<div class="card tableCard">
      <div class="cardTitle">${boxHead('本期结算草稿')}</div>
      ${rows.length ? renderTable(['草稿编号', '供应商', '锁定确定量', '商务调整', '草稿金额', '状态', '操作'], rows) : emptyBox('本期暂无结算草稿，请从下方已收货单据生成')}
    </div>
    <div class="card tableCard spacer">
      <div class="cardTitle">${boxHead('待结算物资收发单', tag('仅包含已完成且锁定确定量的进场单据', 'gray'))}</div>
      ${renderTable(['收发单号', '物资规格', '车牌号', '供货依据', '模板快照', '锁定确定量', '操作'],
        eligibleJobsForBill().map(j => `<tr>
          <td>${link(jobCode(j), `traceJob(${j.id})`)}</td>
          <td>${ORDERS[j.orderKey].name} ${ORDERS[j.orderKey].spec}</td>
          <td>${h(j.plate)}</td>
          <td>${ORDERS[j.orderKey].code}</td>
          <td>${h(j.snapshot.name)} V${j.snapshot.version}</td>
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
    <p class="hint">可合并同一项目、同一订单的已收货单据。确定量来自现场锁定结果，草稿中不可直接修改。</p>
    ${sameOrder.map(x => `<label class="pick"><input type="checkbox" name="billPick" value="${x.id}" ${x.id === j.id ? 'checked disabled' : ''} onchange="recalcBillDraft()"><span>${jobCode(x)} · ${h(x.plate)}</span><b>${fmtQty(x.orderKey, x.finalQty)}</b></label>`).join('')}
    <div id="billPickSum"></div>`,
    cancel() + confirmBtn('生成草稿 V1', 'createBillDraft()', 'ReceiptText'));
  recalcBillDraft();
}

function recalcBillDraft() {
  const picked = Array.from(document.querySelectorAll('input[name="billPick"]:checked'), el => state.jobs.find(x => x.id == el.value));
  const k = picked[0].orderKey;
  const sum = picked.reduce((a, x) => a + x.finalQty, 0);
  $('billPickSum').innerHTML = pair('确定量合计（锁定）', fmtQty(k, sum)) + pair('草稿金额', `<b>${fmtMoney(sum * ORDERS[k].price)}</b>`);
  return { jobIds: picked.map(x => x.id), orderKey: k, amount: sum, unitPrice: ORDERS[k].price };
}

function createBillDraft() {
  const data = recalcBillDraft();
  const id = state.bills.length + 1;
  const b = { id, code: `JS-2612-00${id}`, version: 1, ...data, adjustments: [], status: '草稿', verdict: null };
  state.bills.unshift(b);
  b.jobIds.forEach(jid => addJobAudit(state.jobs.find(x => x.id === jid), `归集至结算草稿 ${b.code} V1`));
  persistState();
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
    (b.status === '已导出' ? btn('重算新版本', `recalcNewBillVersion(${b.id})`, 'RefreshCw') + btn('模拟财务回填', `advanceBill(${b.id},'verdict')`, 'Database') : '');

  modal(`结算草稿 · ${b.code} (V${b.version})`, `
    <div class="row between wrap"><h3>${h(o.vendor)}</h3>${tag(b.status, b.status === '已定案' ? 'green' : 'blue', true)}</div>
    <p class="subSmall">2026 年 12 月 · ${SITE.name} · 供货依据 ${o.code}</p>
    <div class="billSum">${pair('锁定确定量', fmtQty(b.orderKey, b.amount))}${pair('合同单价', fmtMoney(b.unitPrice))}${pair('草稿金额', fmtMoney(calcBillTotal(b)))}</div>
    ${renderTable(['收发单号', '车牌号', '模板版本', '确定量（锁定）', '金额'],
      b.jobIds.map(jid => {
        const j = state.jobs.find(x => x.id === jid);
        return `<tr><td>${link(jobCode(j), `traceJob(${j.id})`)}</td><td>${h(j.plate)}</td><td>V${j.snapshot.version}</td><td>${fmtQty(b.orderKey, j.finalQty)}</td><td>${fmtMoney(j.finalQty * b.unitPrice)}</td></tr>`;
      }))}
    <div class="divider"></div>
    ${boxHead('商务调整（调价 / 扣款 / 奖励）')}
    ${adjRows.length ? renderTable(['类型', '原因与依据', '审批记录', '金额变动'], adjRows) : '<p class="subSmall">暂无商务调整（商务调整不影响锁定确定量）。</p>'}
    <p class="hint">${ico('LockKeyhole', 13)} 确定量已锁定，点击收发单号可随时回查原始称重、扣减公式、影像与审批链。</p>
    ${b.verdict !== null ? pair('外部财务定案金额（只读回填）', `<b>${fmtMoney(b.verdict)}</b>`) : ''}`,
    extraBtns + nextBtn, true);
}

function openBillAdjustModal(billId) {
  modal('新增商务调整', `
    ${field('调整类型', '<select id="adjKind"><option value="扣款">质量 / 违约扣款（负值）</option><option value="调价">市场调价补差</option><option value="奖励">履约奖励（正值）</option></select>')}
    ${field('调整金额（元）', '<input id="adjAmount" type="number" step="0.01" value="200">')}
    ${field('调整原因与证据说明（必填）', '<textarea id="adjReason" required>按合同补充协议扣减等待超时费，已附现场确认单。</textarea>')}
    <p class="hint">商务调整须说明原因并经审批，不会改动已锁定的现场确定量。</p>`,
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
  persistState();
  render();
  openBillDetail(billId);
  toast('已添加商务调整并重算草稿金额');
}

function advanceBill(billId, action) {
  const b = state.bills.find(x => x.id === billId);
  if (action === 'review') b.status = '审核中';
  else if (action === 'approve') b.status = '审核通过';
  else if (action === 'verdict') { b.status = '已定案'; b.verdict = calcBillTotal(b); }
  persistState();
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
  persistState();
  render();
  openBillDetail(copy.id);
  toast(`已生成新版本 ${copy.code} V${copy.version}，原版本 V${old.version} 保留归档`);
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
  persistState();
  render();
  openBillDetail(billId);
}

// =========================================================================
// 6. RUST DEVICE GATEWAY MANAGEMENT
// =========================================================================
function devicesPage() {
  const cur = state.jobs.find(x => x.id === state.currentJobId) || state.jobs[0];
  return intro('设备管理 · Rust 网关',
    confirmBtn('模拟推送设备告警观测', 'simulateGatewayAlarm()', 'TriangleAlert'),
    tag(`${SITE.gateway} · 7 类能力在线`, 'green', true)) +
    `<div class="soft noticeBanner">
      <b>设备与业务解耦边界</b>：现场 Rust 边缘网关与中心接入层只负责协议适配、读数与事件观测、遥测与 OTA 升级，不直接修改收发单或额度；告警是仅留证还是阻断审批，由单据锁定的业务模板决定。
    </div>
    <div class="card pad">
      ${boxHead(`${SITE.gate} · ${SITE.gateway}`, link('前往工作台', "go('work')", 'ArrowRight'))}
      <p class="subSmall">4G + 有线双链路冗余在线 · 当前观测关联：${jobCode(cur)} ${cur.plate ? `(${h(cur.plate)})` : ''}</p>
      ${renderCameraPair(cur.orderKey)}
    </div>
    <div class="card tableCard spacer">
      <div class="cardTitle">${boxHead('首期全量设备能力接入状态')}</div>
      ${renderTable(['设备编号', '设备名称', '能力类别', '边缘协议', '接入层', '最新观测', 'OTA 版本', '状态'],
        INITIAL_DEVICES.map(d => `<tr>
          <td><code>${d.id}</code></td><td><b>${h(d.name)}</b></td><td>${tag(d.kind, 'blue')}</td>
          <td>${h(d.protocol)}</td><td>${h(d.gateway)}</td><td>${h(d.latest)}</td>
          <td><code>${d.ota}</code></td><td>${tag(d.status, 'green', true)}</td>
        </tr>`))}
    </div>`;
}

function simulateGatewayAlarm() {
  const j = state.jobs.find(x => x.id === state.currentJobId && !x.done && x.plate) || state.jobs.find(x => !x.done && x.plate);
  if (!j) return toast('当前没有在途车辆单据');
  const pol = getTemplatePolicySummary(j.snapshot);
  j.pendingAlarm = true;
  j.images.unshift({ label: '网关 AI 压边 / 车牌告警', at: clockNow() });
  if (pol.alarmAction === 'record') {
    addJobAudit(j, 'Rust 网关推送 AI 告警观测 → 按模板策略「仅留证」记录不中断作业', SITE.gateway);
    persistState();
    go('work');
    toast(`已推送观测事件：当前模板策略为「仅留证」，未阻断作业`);
  } else {
    createRequest(j, '设备告警', `Rust 网关（AI-DH01 / LPR-01）上报车牌识别或压边观测异常，按模板策略暂停并转审批。`, pol.approver);
    persistState();
    openJobInWorkbench(j.id);
    toast(`已推送观测事件：按模板策略已暂停并转交 ${pol.approver}`);
  }
}

// =========================================================================
// 7. MINIMAL PER-PERSON GRANTS (Admin / Member Only)
// =========================================================================
function membersPage() {
  const allPerms = ['现场作业', '异常审批', '出门条核发', '模板配置', '结算草稿', '结算审核', '设备观测'];
  return intro('成员与按人授权', tag('管理员 / 成员两级身份 · 按具体人员授权', 'gray')) +
    `<div class="soft noticeBanner">
      <b>单客户独立部署</b>：本实例归属 <b>东澜建设集团</b>，不建复杂业务角色或权限组；管理员直接按具体成员授予项目范围与功能权限，支持公司统一身份 SSO 并保留应急本地管理员。
    </div>
    <div class="card tableCard">
      <div class="cardTitle">${boxHead('成员授权列表')}</div>
      ${renderTable(['成员姓名', '系统身份', '登录方式', '项目范围', '已授功能（点击演示切换）', '状态'],
        state.members.map(m => `<tr>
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
      <div class="cardTitle">${boxHead('任务分派名单', tag('仅用于流程节点选人，名单本身不赋予权限', 'orange'))}</div>
      ${renderTable(['名单名称', '包含成员', '用途说明'],
        DISPATCH_LISTS.map(d => `<tr><td><b>${h(d.name)}</b></td><td>${d.members.map(n => tag(n, 'blue')).join(' ')}</td><td>${h(d.note)}</td></tr>`))}
    </div>`;
}

function toggleMemberPerm(memberId, perm) {
  const m = state.members.find(x => x.id === memberId);
  if (!m) return;
  const idx = m.perms.indexOf(perm);
  if (idx >= 0) m.perms.splice(idx, 1);
  else m.perms.push(perm);
  persistState();
  render();
  toast(`已更新 ${m.name} 的「${perm}」授权`);
}
