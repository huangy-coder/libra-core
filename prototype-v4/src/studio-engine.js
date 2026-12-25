// Libra Prototype V3 - Single-Source-of-Truth Execution & Compilation Engine
// Drives Flowable BPMN routing, LiteFlow THEN/WHEN/IF chains, Quantity Calculation,
// AMIS + Plugin Dedicated Widgets, Studio Sandbox, Template Trial Run, and Live Workbench identically!

// ---------- Plugin Registry Lookups (reads from state.plugins so runtime JAR installs work!) ----------
function getPluginsList() {
  return (typeof state !== 'undefined' && state?.plugins) ? state.plugins : INITIAL_PLUGINS;
}
function getPlugin(pluginId) {
  return getPluginsList().find(p => p.id === pluginId) || null;
}
function listInstalledPlugins() {
  return getPluginsList().filter(p => p.installed);
}
function listInstalledCapabilities() {
  const out = [];
  for (const p of listInstalledPlugins()) {
    for (const c of p.capabilities) {
      out.push({ ...c, pluginId: p.id, pluginName: p.name, pluginVersion: p.version, official: p.official, jar: p.jar, tone: p.tone || 'blue' });
    }
  }
  return out;
}
function getCapability(capId) {
  for (const p of getPluginsList()) {
    const c = p.capabilities.find(x => x.id === capId);
    if (c) return { ...c, pluginId: p.id, pluginName: p.name, pluginVersion: p.version, official: p.official, jar: p.jar, tone: p.tone || 'blue' };
  }
  return null;
}
function listInstalledComponents() {
  const out = [];
  for (const p of listInstalledPlugins()) {
    for (const c of p.components) {
      out.push({ ...c, pluginId: p.id, pluginName: p.name, pluginVersion: p.version, official: p.official, jar: p.jar, tone: p.tone || 'blue' });
    }
  }
  return out;
}
function getCompDef(compId) {
  for (const p of getPluginsList()) {
    const c = p.components.find(x => x.id === compId);
    if (c) return { ...c, pluginId: p.id, pluginName: p.name, pluginVersion: p.version, official: p.official, jar: p.jar, tone: p.tone || 'blue' };
  }
  return null;
}
function listInstalledWidgets() {
  const out = [];
  for (const p of listInstalledPlugins()) {
    for (const w of p.widgets) {
      out.push({ ...w, pluginId: p.id, pluginName: p.name, pluginVersion: p.version, official: p.official, jar: p.jar, tone: p.tone || 'blue' });
    }
  }
  return out;
}
function getWidgetDef(widgetId) {
  for (const p of getPluginsList()) {
    const w = p.widgets.find(x => x.id === widgetId);
    if (w) return { ...w, pluginId: p.id, pluginName: p.name, pluginVersion: p.version, official: p.official, jar: p.jar, tone: p.tone || 'blue' };
  }
  return null;
}

function getOrderOrDefault(orderKey) {
  const liveOrder = typeof state !== 'undefined' && state?.orders?.find(o => o.id === orderKey);
  if (liveOrder) {
    const mat = typeof getMaterial === 'function' ? getMaterial(liveOrder.materialId) : null;
    const sup = typeof getSupplier === 'function' ? getSupplier(liveOrder.supplierId) : null;
    return {
      key: liveOrder.id,
      name: mat?.name || '已关联物料',
      spec: mat?.spec || '—',
      vendor: sup?.name || '已关联供应商',
      unit: mat?.unit || 't',
      price: (typeof getContract === 'function' ? getContract(liveOrder.contractId)?.unitPrice : 0) || 0,
      note: liveOrder.sitePart || '现场指定部位',
      code: liveOrder.id,
      sourceSys: '项目要货订单',
      planned: liveOrder.plannedQty || 0,
      base: liveOrder.receivedQty || 0,
      qty: Math.min(liveOrder.plannedQty || 10, 10),
      gross: 36000,
      tare: 16800,
      precision: mat?.precision ?? 2
    };
  }
  if (orderKey === 'vol' || orderKey === 'mix') {
    return {
      key: orderKey,
      name: '按方量换算参考物料',
      spec: '容重 2400 kg/m³',
      vendor: '待绑定供应商',
      unit: 'm³',
      price: 400,
      note: '待指定施工部位',
      code: '未关联订单',
      sourceSys: '沙箱模拟口径',
      planned: 0,
      base: 0,
      qty: 8,
      gross: 36000,
      tare: 16800,
      precision: 2
    };
  }
  if (orderKey === 'steel') {
    return {
      key: orderKey,
      name: '按吨位折算参考物料',
      spec: '折吨 1000 kg/t',
      vendor: '待绑定供应商',
      unit: 't',
      price: 3500,
      note: '待指定施工部位',
      code: '未关联订单',
      sourceSys: '沙箱模拟口径',
      planned: 0,
      base: 0,
      qty: 20,
      gross: 35000,
      tare: 15000,
      precision: 3
    };
  }
  return {
    key: null,
    name: '待关联物料',
    spec: '按模板字段记录',
    vendor: '待关联供应商',
    unit: 't',
    price: 0,
    note: '待指定施工部位',
    code: '未关联订单',
    sourceSys: '现场作业模板',
    planned: 0,
    base: 0,
    qty: 15,
    gross: 30000,
    tare: 15000,
    precision: 2
  };
}

// ---------- Template Capability Introspection ----------
const VEHICLE_CAPS = new Set(['cap_bind_quota', 'cap_weigh_gross', 'cap_weigh_tare', 'cap_concrete_qty', 'cap_rebar_qty', 'cap_return_count', 'cap_gate_pass', 'cap_scrap_grade']);
const WEIGH_CAPS = new Set(['cap_weigh_gross', 'cap_weigh_tare']);
const QTY_COMPS = new Set(['cmp_net_weight', 'cmp_density_calc', 'cmp_rebar_ton_calc', 'cmp_impurity_deduct', 'cmp_fixed_deduct', 'cmp_pct_deduct', 'cmp_cap_to_ship', 'cmp_tolerance_check']);

function templateNeedsVehicle(tpl) {
  if (!tpl) return false;
  if (tpl.requiredCaps?.length === 0) return false;
  if ((tpl.flow?.nodes || []).some(n => VEHICLE_CAPS.has(n.capabilityId))) return true;
  for (const pg of Object.values(tpl.pages || {})) {
    if (allAmisBlocks(pg, true).some(b => ['plugin:weigh-meter', 'plugin:quota-bar', 'plugin:calc-receipt', 'plugin:gate-pass'].includes(b.type))) {
      return true;
    }
  }
  return false;
}

function templateHasWeighing(tpl) {
  if (!tpl) return false;
  if ((tpl.flow?.nodes || []).some(n => WEIGH_CAPS.has(n.capabilityId))) return true;
  for (const pg of Object.values(tpl.pages || {})) {
    if (allAmisBlocks(pg, true).some(b => b.type === 'plugin:weigh-meter')) return true;
  }
  return false;
}

function getTemplateHardwareReqs(tpl) {
  const { requiredCaps, optionalCaps } = tpl || {};
  if (Array.isArray(requiredCaps) && Array.isArray(optionalCaps)) return { requiredCaps, optionalCaps };
  const weighing = templateHasWeighing(tpl);
  return {
    requiredCaps: Array.isArray(requiredCaps) ? requiredCaps : weighing ? ['SCALE'] : [],
    optionalCaps: Array.isArray(optionalCaps) ? optionalCaps : weighing ? ['LPR', 'DUAL_CAMERA', 'BARRIER'] : ['CAMERA']
  };
}

function evaluateGatewayForTemplate(tpl, gatewayId = state.activeGatewayId) {
  const caps = getGatewayCapabilities(gatewayId);
  const { requiredCaps, optionalCaps } = getTemplateHardwareReqs(tpl);
  const result = (status, degradeMode, label, reasons = []) => ({ status, degradeMode, label, reasons, caps });
  const names = { SCALE: '地磅', LPR: '车牌识别', DUAL_CAMERA: '双路监控', CAMERA: '监控', BARRIER: '道闸' };
  const statusOf = key => key === 'DUAL_CAMERA'
    ? (caps.CAMERA === 'OFFLINE' ? 'OFFLINE' : caps.cameraChannels >= 2 ? 'ONLINE' : 'UNCONFIGURED')
    : caps[key] || 'UNCONFIGURED';
  const missing = requiredCaps.filter(key => statusOf(key) === 'UNCONFIGURED');
  if (missing.length) {
    return result('blocked', 'BLOCKED', '不可用（缺必选硬件）', missing.map(key =>
      `缺少必选${names[key] || '设备'} ${key}，请切换物理磅房网关或改用非称重模板`));
  }
  const offline = requiredCaps.filter(key => statusOf(key) === 'OFFLINE');
  if (offline.length) {
    return result('fault', 'FAULT_DEGRADED', '必选设备故障', offline.map(key =>
      `必选${names[key] || '设备'} ${key} 离线，暂停作业并转人工复核`));
  }
  if (!requiredCaps.length) {
    return result('full', caps.isMobile ? 'MOBILE' : 'FULL', caps.isMobile ? '移动态可用' : '完整可用');
  }
  const checkPlate = optionalCaps.includes('LPR');
  const dual = optionalCaps.includes('DUAL_CAMERA');
  const checkCamera = dual || optionalCaps.includes('CAMERA');
  const faults = [];
  if (checkPlate && caps.LPR === 'OFFLINE') faults.push('已配置 LPR 离线，车牌防作弊核验失效');
  if (checkCamera && caps.CAMERA === 'OFFLINE') faults.push('已配置 CAMERA 全部离线，影像防作弊留证中断');
  if (faults.length) return result('fault', 'FAULT_DEGRADED', '设备离线告警（禁止静默降级）', faults);

  const reasons = [];
  if (checkPlate && caps.LPR === 'UNCONFIGURED') reasons.push('未配置 LPR：自动降级为手工车牌+车头必拍');
  if (checkCamera && caps.cameraChannels === 0) reasons.push('未配置监控：自动降级为手机拍照留证');
  else if (dual && caps.cameraChannels === 1) reasons.push('单路监控：自动降级为单路抓拍');
  return reasons.length ? result('degraded', 'LEGAL_DEGRADE', '自动降级运行', reasons) : result('full', 'FULL', '完整模式');
}

function evaluateTemplateGatewayMatrix(tpl, projectId = state.currentProjectId) {
  const rows = getProjectGateways(projectId).map(gw => ({
    gatewayId: gw.id, name: gw.name, station: gw.station, ...evaluateGatewayForTemplate(tpl, gw.id)
  }));
  rows.push({ gatewayId: 'MOBILE_NONE', name: '无网关 / 移动现场', station: '手机 H5 / 现场巡检',
    ...evaluateGatewayForTemplate(tpl, 'MOBILE_NONE') });
  return rows;
}

function findQuantityChain(tpl) {
  if (!tpl?.chains) return null;
  for (const ch of Object.values(tpl.chains)) {
    const items = flattenChainItems(ch.items);
    if (items.some(it => ['cmp_density_calc', 'cmp_rebar_ton_calc', 'cmp_impurity_deduct', 'cmp_return_damage_calc', 'cmp_mobile_qty'].includes(it.compId))) {
      return ch;
    }
  }
  return null;
}

function templateHasQuantity(tpl) {
  if (!tpl) return false;
  if (findQuantityChain(tpl)) return true;
  return (tpl.flow?.nodes || []).some(n => ['cap_concrete_qty', 'cap_rebar_qty', 'cap_return_count', 'cap_scrap_grade'].includes(n.capabilityId));
}

function getTemplateEndAction(tpl) {
  const end = (tpl?.flow?.nodes || []).find(n => n.type === 'end');
  if (end?.endAction) return end.endAction;
  return templateHasQuantity(tpl) ? 'lock_qty' : 'complete_only';
}

function flattenChainItems(items) {
  const out = [];
  for (const it of items || []) {
    if (it.type === 'node' && it.enabled !== false) out.push(it);
    else if (it.type === 'when') {
      for (const c of it.children || []) {
        if (c.enabled !== false) out.push(c);
      }
    }
  }
  return out;
}

// ---------- Upstream AMIS Form Fields Discovery (for Field-Driven Flowable Gateways!) ----------
function getUpstreamFormFields(tpl, targetNodeId = null) {
  if (!tpl?.flow) return [];
  const ordered = getOrderedFlowSteps(tpl.flow);
  const stopIdx = targetNodeId ? ordered.findIndex(n => n.id === targetNodeId) : -1;
  const candidateNodes = stopIdx >= 0
    ? ordered.slice(0, stopIdx)
    : tpl.flow.nodes.filter(n => n.type === 'task' && n.id !== targetNodeId);

  const out = [];
  const seen = new Set();
  for (const n of candidateNodes) {
    const pg = n.pageId ? tpl.pages?.[n.pageId] : null;
    if (!pg) continue;
    for (const b of allAmisBlocks(pg, true)) {
      if (b.source === 'amis' && b.name && ['input-number', 'select', 'radios', 'input-text'].includes(b.type)) {
        const key = `${n.id}::${b.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          key,
          nodeId: n.id,
          nodeLabel: n.label,
          name: b.name,
          label: b.label,
          type: b.type,
          options: b.options || [],
          unit: b.unit || ''
        });
      }
    }
  }
  return out;
}

function testFieldCondition(gw, formValues = {}) {
  const raw = formValues[gw.fieldName];
  if (raw === undefined || raw === null || raw === '') return false;
  const op = gw.operator || 'gte';
  if (op === 'eq') return String(raw).trim() === String(gw.threshold ?? '').trim();
  if (op === 'neq') return String(raw).trim() !== String(gw.threshold ?? '').trim();
  const numVal = Number(raw);
  const target = Number(gw.threshold);
  if (!Number.isFinite(numVal) || !Number.isFinite(target)) return false;
  if (op === 'gte') return numVal >= target;
  if (op === 'gt') return numVal > target;
  if (op === 'lt') return numVal < target;
  if (op === 'lte') return numVal <= target;
  return false;
}

function formatGatewayCondition(gw) {
  if (gw.routeMode !== 'field' || !gw.fieldName) return '按插件结果码路由';
  const sym = { gte: '≥', gt: '>', lt: '<', lte: '≤', eq: '=', neq: '≠' }[gw.operator || 'gte'] || '≥';
  return `${gw.fieldLabel || gw.fieldName} ${sym} ${gw.threshold ?? ''}`;
}

// ---------- Flowable BPMN Graph Engine ----------
function getOrderedFlowSteps(flow) {
  if (!flow?.nodes?.length) return [];
  const nodesById = Object.fromEntries(flow.nodes.map(n => [n.id, n]));
  const start = flow.nodes.find(n => n.type === 'start') || flow.nodes[0];
  if (!start) return [];
  const visited = new Set();
  const mainSteps = [];
  let cur = start;
  let guard = 0;
  while (cur && guard++ < 50) {
    if (visited.has(cur.id)) break;
    visited.add(cur.id);
    if (cur.type === 'task' || cur.type === 'approval' || cur.type === 'oa' || cur.type === 'end') {
      mainSteps.push(cur);
    }
    const outgoing = flow.edges.filter(e => e.from === cur.id);
    const nextEdge =
      outgoing.find(e => e.conditionCode === 'PASS' || e.conditionCode === 'APPROVED' || e.conditionCode === 'DEFAULT') ||
      outgoing.find(e => !e.conditionCode) ||
      outgoing[0];
    cur = nextEdge ? nodesById[nextEdge.to] : null;
  }
  return mainSteps;
}

function findNextFlowTarget(flow, fromNodeId, resultCode, formValues = {}) {
  const nodesById = Object.fromEntries(flow.nodes.map(n => [n.id, n]));
  const outEdges = flow.edges.filter(e => e.from === fromNodeId);
  if (!outEdges.length) return { target: null, viaGateway: null, matchedEdge: null, gwMatchedField: false };

  let edge = outEdges.find(e => e.conditionCode && e.conditionCode === resultCode) || outEdges.find(e => !e.conditionCode) || outEdges[0];
  let target = nodesById[edge.to];
  let viaGateway = null;
  let gwMatchedField = false;

  // Traverse through 1 or more chained Exclusive Gateways
  let hop = 0;
  while (target && target.type === 'gateway' && hop++ < 6) {
    viaGateway = target;
    const gwEdges = flow.edges.filter(e => e.from === target.id);
    let gwEdge = null;
    if (target.routeMode === 'field' && target.fieldName) {
      gwMatchedField = testFieldCondition(target, formValues);
      gwEdge = gwMatchedField
        ? (gwEdges.find(e => e.conditionCode === 'FIELD_MATCH') || gwEdges.find(e => e.conditionCode && e.conditionCode !== 'DEFAULT' && e.conditionCode !== 'PASS'))
        : (gwEdges.find(e => e.conditionCode === 'DEFAULT' || e.conditionCode === 'PASS' || !e.conditionCode));
    } else {
      gwEdge = gwEdges.find(e => e.conditionCode === resultCode) || gwEdges.find(e => e.conditionCode === 'PASS' || e.conditionCode === 'DEFAULT' || !e.conditionCode);
    }
    gwEdge = gwEdge || gwEdges[0];
    if (!gwEdge) break;
    edge = gwEdge;
    target = nodesById[gwEdge.to];
  }

  return { target, viaGateway, matchedEdge: edge, gwMatchedField };
}

function compileFlowableXml(tpl) {
  const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"`,
    `             xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"`,
    `             xmlns:flowable="http://flowable.org/bpmn"`,
    `             targetNamespace="https://libra.site/templates/${esc(tpl.key)}">`,
    `  <!-- 业务模板: ${esc(tpl.name)} V${tpl.version || 1} (发布后不可变快照) -->`,
    `  <process id="libra_${esc(tpl.key)}_v${tpl.version || 1}" name="${esc(tpl.name)}" isExecutable="true">`
  ];
  for (const n of tpl.flow.nodes) {
    if (n.type === 'start') {
      lines.push(`    <startEvent id="${esc(n.id)}" name="${esc(n.label)}" />`);
    } else if (n.type === 'end') {
      lines.push(`    <endEvent id="${esc(n.id)}" name="${esc(n.label)}">`);
      lines.push(`      <extensionElements><flowable:field name="endAction" stringValue="${esc(n.endAction || 'lock_qty')}" /></extensionElements>`);
      lines.push(`    </endEvent>`);
    } else if (n.type === 'gateway') {
      lines.push(`    <exclusiveGateway id="${esc(n.id)}" name="${esc(n.label)}" />`);
    } else if (n.type === 'approval') {
      const assignee = n.approver || '${projectApprover}';
      lines.push(`    <userTask id="${esc(n.id)}" name="${esc(n.label)}" flowable:assignee="${esc(assignee)}">`);
      lines.push(`      <documentation>内置简单审批节点（指定成员通过或驳回）</documentation>`);
      lines.push(`    </userTask>`);
    } else if (n.type === 'oa') {
      lines.push(`    <receiveTask id="${esc(n.id)}" name="${esc(n.label)}">`);
      lines.push(`      <extensionElements><flowable:field name="oaFlowCode" stringValue="${esc(n.oaFlowCode || 'OA_EXT_01')}" /></extensionElements>`);
      lines.push(`    </receiveTask>`);
    } else {
      const cap = getCapability(n.capabilityId);
      lines.push(`    <userTask id="${esc(n.id)}" name="${esc(n.label)}" flowable:formKey="${esc(n.pageId || '')}">`);
      lines.push(`      <extensionElements>`);
      if (n.capabilityId) lines.push(`        <flowable:field name="pluginCapability" stringValue="${esc(n.capabilityId)}" />`);
      if (cap) lines.push(`        <flowable:field name="pluginJar" stringValue="${esc(cap.jar)}" />`);
      if (n.chainId) lines.push(`        <flowable:field name="liteflowChain" stringValue="${esc(n.chainId)}" />`);
      lines.push(`      </extensionElements>`);
      lines.push(`    </userTask>`);
    }
  }
  const nodesById = Object.fromEntries(tpl.flow.nodes.map(n => [n.id, n]));
  for (const e of tpl.flow.edges) {
    const src = nodesById[e.from];
    if (e.conditionCode === 'FIELD_MATCH' && src?.type === 'gateway' && src.fieldName) {
      const opExpr = { gte: '>=', gt: '>', lt: '<', lte: '<=', eq: '==', neq: '!=' }[src.operator || 'gte'] || '>=';
      const rhs = src.operator === 'eq' || src.operator === 'neq' ? `'${esc(src.threshold)}'` : esc(src.threshold);
      lines.push(`    <sequenceFlow id="${esc(e.id)}" sourceRef="${esc(e.from)}" targetRef="${esc(e.to)}" name="${esc(e.label || formatGatewayCondition(src))}">`);
      lines.push(`      <conditionExpression xsi:type="tFormalExpression"><![CDATA[\${form.${esc(src.fieldName)} ${opExpr} ${rhs}}]]></conditionExpression>`);
      lines.push(`    </sequenceFlow>`);
    } else if (e.conditionCode && e.conditionCode !== 'DEFAULT') {
      lines.push(`    <sequenceFlow id="${esc(e.id)}" sourceRef="${esc(e.from)}" targetRef="${esc(e.to)}" name="${esc(e.label || e.conditionCode)}">`);
      lines.push(`      <conditionExpression xsi:type="tFormalExpression"><![CDATA[\${resultCode == '${esc(e.conditionCode)}'}]]></conditionExpression>`);
      lines.push(`    </sequenceFlow>`);
    } else {
      lines.push(`    <sequenceFlow id="${esc(e.id)}" sourceRef="${esc(e.from)}" targetRef="${esc(e.to)}" name="${esc(e.label || '')}" />`);
    }
  }
  lines.push(`  </process>`, `</definitions>`);
  return lines.join('\n');
}

// ---------- LiteFlow EL Compiler & Unified Execution Engine ----------
const LPR_ROUTES = {
  ONLINE: 'cmp_lpr_match',
  UNCONFIGURED: 'cmp_manual_plate_photo',
  OFFLINE: 'cmp_lpr_fault_escalate'
};

function compileLiteFlowEL(chain) {
  if (!chain || !chain.items || !chain.items.length) return '/* 空组件链 */';
  const component = item => item.compId === 'cmp_lpr_cap_router'
    ? `SWITCH(${item.compId}).TO(${Object.values(LPR_ROUTES).join(', ')})` : item.compId;
  const parts = [];
  for (const it of chain.items) {
    if (it.type === 'node') {
      if (it.enabled === false) continue;
      parts.push(component(it));
    } else if (it.type === 'when') {
      const active = (it.children || []).filter(c => c.enabled !== false).map(component);
      if (active.length === 1) parts.push(active[0]);
      else if (active.length > 1) parts.push(`WHEN(${active.join(', ')})`);
    } else if (it.type === 'if') {
      parts.push(`IF(${it.conditionCompId}, ${it.trueCompId}, ${it.falseCompId})`);
    }
  }
  if (!parts.length) return '/* 无启用组件 */';
  return parts.length === 1 ? parts[0] : `THEN(\n  ${parts.join(',\n  ')}\n)`;
}

function getTemplatePolicySummary(tpl) {
  const order = getOrderOrDefault(tpl?.orderKey);
  const activePrj = typeof getActiveProject === 'function' ? getActiveProject() : null;
  const out = {
    density: (tpl?.orderKey === 'vol' || tpl?.orderKey === 'mix') ? 2400 : 1000,
    tolerance: tpl?.orderKey === 'steel' ? 1 : 2,
    proofMode: '双向抓拍',
    alarmAction: activePrj?.alarmPolicy || 'review',
    stableSeconds: 3,
    precision: order.precision ?? 2,
    validHours: 4,
    passType: '现场放行出门条',
    approver: tpl?.flow?.nodes?.find(n => n.type === 'approval')?.approver || (typeof getDefaultApprover === 'function' ? getDefaultApprover() : '系统管理员')
  };
  for (const ch of Object.values(tpl?.chains || {})) {
    for (const it of ch.items || []) {
      if (it.type === 'node' && it.enabled !== false) {
        const p = it.params || {};
        if (it.compId === 'cmp_density_calc' && p.density) out.density = Number(p.density);
        if (it.compId === 'cmp_rebar_ton_calc' && p.unitFactor) out.density = Number(p.unitFactor);
        if (it.compId === 'cmp_tolerance_check' && p.tolerance !== undefined) out.tolerance = Number(p.tolerance);
        if (it.compId === 'cmp_dual_capture' && p.proofMode) out.proofMode = p.proofMode;
        if (it.compId === 'cmp_stable_weight' && p.stableSeconds) out.stableSeconds = Number(p.stableSeconds);
        if (it.compId === 'cmp_snapshot_lock' && p.precision) out.precision = Number(p.precision);
        if (it.compId === 'cmp_gate_pass_issue') {
          if (p.validHours) out.validHours = Number(p.validHours);
          if (p.passType) out.passType = p.passType;
        }
      } else if (it.type === 'when') {
        for (const c of it.children || []) {
          if (c.enabled === false) continue;
          const p = c.params || {};
          if (c.compId === 'cmp_dual_capture' && p.proofMode) out.proofMode = p.proofMode;
          if (c.compId === 'cmp_stable_weight' && p.stableSeconds) out.stableSeconds = Number(p.stableSeconds);
        }
      } else if (it.type === 'if' && it.conditionCompId === 'cmp_alarm_policy' && it.conditionParams?.alarmAction) {
        if (it.conditionParams.alarmAction !== 'project') out.alarmAction = it.conditionParams.alarmAction;
      }
    }
  }
  return out;
}

// LiteFlow, AMIS and final posting share the actual material's conversion factor.
function calculateMobileQuantity(values = {}, declared, density, deduct = 0) {
  const pieces = Number(values.countedPieces);
  const weight = Number(values.unitWeightKg);
  const direct = Number(values.directQty);
  const deduction = Math.max(0, Number(deduct) || 0);
  let qty = Number(declared) || 0;
  let basis = `申报量 ${qty}`;
  if (Number.isFinite(direct) && direct > 0) {
    qty = direct;
    basis = `实收数量 ${direct}`;
  } else if (pieces > 0 && weight > 0 && density > 0 && Number.isFinite(pieces * weight)) {
    qty = pieces * weight / density;
    basis = `${pieces} 件 × ${weight} kg ÷ ${density}`;
  }
  if (deduction) basis += ` − ${deduction}`;
  return { qty, finalQty: Math.max(0, qty - deduction), basis };
}

function executeLiteFlowChain(chain, ctx = {}) {
  const order = getOrderOrDefault(ctx.orderKey);
  const caps = ctx.gateway?.capabilities || ctx.capabilities ||
    (typeof getGatewayCapabilities === 'function' ? getGatewayCapabilities() : null);
  const gross = Number(ctx.gross ?? order.gross);
  const tare = Number(ctx.tare ?? order.tare);
  const net = Math.max(0, gross - tare);
  const ship = Number(ctx.ship ?? order.qty);
  const trace = [];
  const calcSteps = [];

  let resultCode = 'PASS';
  let currentWeightKg = net;
  let computedQty = null;
  let convertedUnit = 'kg';
  let precision = order.precision ?? 2;
  let diffPct = 0;
  let tolerance = 2;
  let exceeded = false;
  let formulaParts = [];
  let proofMode = caps?.cameraChannels === 0 ? '手机拍照留证' : caps?.cameraChannels === 1 ? '单路抓拍' : '双向抓拍';
  let gatePassInfo = null;
  const warnings = [];

  const runSingle = (compId, params = {}, modeLabel = 'THEN', customName = '') => {
    const def = getCompDef(compId);
    const label = customName || (def ? def.name : compId);
    const durationMs = 5 + ((compId.length * 7) % 18);
    const entry = {
      compId,
      compName: label,
      pluginJar: def ? def.jar : 'core',
      official: def ? def.official : true,
      mode: modeLabel,
      durationMs,
      status: 'ok',
      output: ''
    };

    if (compId === 'cmp_order_sync_check') {
      entry.output = `订单 ${order.code} 执行中（只读投影有效）`;
    } else if (compId === 'cmp_quota_reserve') {
      entry.output = `额度预留检查通过（上浮容差 ${params.allowOverQuotaPct ?? 0}%）`;
    } else if (compId === 'cmp_lpr_cap_router') {
      const status = caps?.LPR || 'ONLINE';
      const target = LPR_ROUTES[status] || LPR_ROUTES.OFFLINE;
      entry.output = `LPR=${status} → ${target}`;
      trace.push(entry);
      return runSingle(target, params, 'SWITCH');
    } else if (compId === 'cmp_manual_plate_photo') {
      const plate = String(ctx.formValues?.manualPlate ?? ctx.plate ?? '').trim();
      if (!plate || !(ctx.captures > 0)) {
        resultCode = 'EVIDENCE_REQUIRED';
        entry.status = 'warn';
        entry.output = '未配置 LPR，请手工登记车牌并拍摄车头照';
        warnings.push(entry.output);
      } else {
        entry.output = `已核对手工车牌 ${plate} 及车头留证照`;
      }
    } else if (compId === 'cmp_lpr_fault_escalate') {
      resultCode = 'DEVICE_FAULT';
      entry.status = 'warn';
      entry.output = 'LPR 离线故障，禁止静默降级，转人工审批复核';
      warnings.push(entry.output);
    } else if (compId === 'cmp_lpr_match') {
      if (ctx.plateMatch === false && params.strictPlate !== false) {
        entry.status = 'warn';
        entry.output = 'LPR-01 识别车牌与登记不一致，标记告警信号';
        ctx._alarmSignal = true;
        warnings.push('车牌识别不一致');
      } else {
        entry.output = 'LPR-01 车牌核验一致（置信度 99.2%）';
      }
    } else if (compId === 'cmp_stable_weight') {
      const sec = params.stableSeconds ?? 3;
      const drift = params.maxDriftKg ?? 20;
      entry.output = `地磅连续稳态 ${sec}.2 秒，最大抖动 4 kg ≤ ${drift} kg`;
    } else if (compId === 'cmp_dual_capture') {
      if (!caps || caps.cameraChannels >= 2) proofMode = params.proofMode || '双向抓拍';
      entry.output = caps?.cameraChannels === 0 ? '使用手机拍照留证' : `已触发${proofMode}（含网关可信时间戳水印）`;
    } else if (compId === 'cmp_weight_limit') {
      const maxW = Number(params.maxWeightKg ?? 45000);
      const reading = ctx.stage === 'tare' ? tare : gross;
      if (reading > maxW) {
        resultCode = 'WEIGHT_OVER_LIMIT';
        entry.status = 'warn';
        entry.output = `读数 ${reading.toLocaleString()} kg > 上限 ${maxW.toLocaleString()} kg → 返回 WEIGHT_OVER_LIMIT`;
        warnings.push(`重量超出上限 ${maxW.toLocaleString()} kg`);
      } else {
        entry.output = `读数 ${reading.toLocaleString()} kg ≤ 上限 ${maxW.toLocaleString()} kg`;
      }
    } else if (compId === 'cmp_pause_approval') {
      resultCode = 'DEVICE_ALARM';
      entry.status = 'warn';
      entry.output = '向主流程返回 DEVICE_ALARM（暂停等待审批）';
    } else if (compId === 'cmp_record_only') {
      entry.output = '告警仅写入审计证据，返回 PASS 放行';
    } else if (compId === 'cmp_form_validate') {
      const fv = ctx.formValues || {};
      entry.output = `表单服务端校验通过（采集 ${Object.keys(fv).length} 项记录）`;
    } else if (compId === 'cmp_mobile_qty') {
      const material = ctx.material || order;
      const density = material.density || (material.unit === 'm³' ? 2400 : 1000);
      const { directQty, countedPieces, unitWeightKg } = ctx.formValues || {};
      const positive = n => Number.isFinite(Number(n)) && Number(n) > 0;
      const counting = countedPieces != null || unitWeightKg != null;
      const validPieces = Number.isSafeInteger(Number(countedPieces)) && Number(countedPieces) > 0;
      if ((directQty != null && !positive(directQty)) || (counting && (!validPieces || !positive(unitWeightKg)))) {
        resultCode = 'INVALID_QUANTITY';
        entry.status = 'warn';
        entry.output = counting ? '请填写正整数件数及大于零的理论单件重' : '实收数量须大于零';
        formulaParts.push(entry.output);
        warnings.push(entry.output);
        trace.push(entry);
        return;
      }
      const mobile = calculateMobileQuantity(ctx.formValues, ship, density, ctx.deduct);
      precision = material.precision ?? precision;
      convertedUnit = material.unit;
      computedQty = Number(mobile.finalQty.toFixed(precision));
      const output = `${computedQty.toFixed(precision)} ${convertedUnit}`;
      entry.output = `${mobile.basis} = ${output}`;
      formulaParts.push(entry.output);
      calcSteps.push({ name: label, description: mobile.basis, output });
    } else if (compId === 'cmp_hint_note') {
      entry.output = `已展示作业提醒：${params.text || ''}`;
    } else if (compId === 'cmp_extra_confirm') {
      entry.output = `已完成额外确认：${params.text || '已勾选'}`;
    } else if (compId === 'cmp_net_weight') {
      currentWeightKg = net;
      const desc = `${gross.toLocaleString()} kg − ${tare.toLocaleString()} kg`;
      entry.output = `${desc} = ${net.toLocaleString()} kg`;
      calcSteps.push({ name: label, description: desc, output: `${net.toLocaleString()} kg` });
      formulaParts.push(`净重 ${net.toLocaleString()} kg`);
    } else if (compId === 'cmp_fixed_deduct') {
      const dk = Number(params.deductKg || 0);
      currentWeightKg = Math.max(0, currentWeightKg - dk);
      const desc = `扣除 ${dk.toLocaleString()} kg`;
      entry.output = `${desc} → 剩余 ${currentWeightKg.toLocaleString()} kg`;
      calcSteps.push({ name: label, description: desc, output: `${currentWeightKg.toLocaleString()} kg` });
      formulaParts.push(`扣减 ${dk} kg`);
    } else if (compId === 'cmp_pct_deduct') {
      const dp = Number(params.deductPct || 0);
      currentWeightKg = Math.max(0, Number((currentWeightKg * (1 - dp / 100)).toFixed(2)));
      const desc = `扣除 ${dp}%`;
      entry.output = `${desc} → 剩余 ${currentWeightKg.toLocaleString()} kg`;
      calcSteps.push({ name: label, description: desc, output: `${currentWeightKg.toLocaleString()} kg` });
      formulaParts.push(`比例扣重 ${dp}%`);
    } else if (compId === 'cmp_density_calc') {
      const density = Number(params.density || 2400);
      computedQty = Number((currentWeightKg / density).toFixed(precision));
      convertedUnit = order.unit || 'm³';
      const desc = `÷ ${density.toLocaleString()} kg/${convertedUnit}`;
      entry.output = `${currentWeightKg.toLocaleString()} kg ${desc} = ${computedQty.toFixed(precision)} ${convertedUnit}`;
      calcSteps.push({ name: label, description: desc, output: `${computedQty.toFixed(precision)} ${convertedUnit}` });
      formulaParts.push(`÷ ${density} = ${computedQty.toFixed(precision)} ${convertedUnit}`);
    } else if (compId === 'cmp_rebar_ton_calc') {
      const factor = Number(params.unitFactor || 1000);
      precision = 3;
      computedQty = Number((currentWeightKg / factor).toFixed(precision));
      convertedUnit = order.unit || 't';
      const desc = `÷ ${factor.toLocaleString()} kg/t`;
      entry.output = `${currentWeightKg.toLocaleString()} kg ${desc} = ${computedQty.toFixed(precision)} ${convertedUnit}` + (params.checkBundleTag ? ' · 已核验吊牌' : '');
      calcSteps.push({ name: label, description: desc, output: `${computedQty.toFixed(precision)} ${convertedUnit}` });
      formulaParts.push(`÷ ${factor} = ${computedQty.toFixed(precision)} ${convertedUnit}`);
    } else if (compId === 'cmp_impurity_deduct') {
      const dPct = Number(params.deductPct ?? 5);
      const reviewAt = Number(params.reviewAbovePct ?? 10);
      currentWeightKg = Math.max(0, Number((currentWeightKg * (1 - dPct / 100)).toFixed(2)));
      computedQty = Number((currentWeightKg / 1000).toFixed(2));
      convertedUnit = 't';
      const desc = `含杂扣重 ${dPct}% 并折吨`;
      entry.output = `${desc} → ${computedQty.toFixed(2)} t`;
      calcSteps.push({ name: label, description: desc, output: `${computedQty.toFixed(2)} t` });
      formulaParts.push(`含杂扣 ${dPct}% = ${computedQty.toFixed(2)} t`);
      if (dPct > reviewAt) {
        resultCode = 'HIGH_IMPURITY';
        entry.status = 'warn';
        warnings.push(`含杂率 ${dPct}% 超过复核阈值 ${reviewAt}%`);
      }
    } else if (compId === 'cmp_cap_to_ship') {
      if (computedQty !== null) {
        computedQty = Math.min(ship, computedQty);
        entry.output = `取实测与送货量较小值 → ${computedQty.toFixed(precision)} ${convertedUnit}`;
        calcSteps.push({ name: label, description: `封顶上限 ${ship} ${convertedUnit}`, output: `${computedQty.toFixed(precision)} ${convertedUnit}` });
      } else {
        entry.output = '已应用申报量封顶策略';
      }
    } else if (compId === 'cmp_tolerance_check') {
      tolerance = Number(params.tolerance ?? 2);
      const qVal = computedQty !== null ? computedQty : Number((currentWeightKg / 1000).toFixed(precision));
      computedQty = qVal;
      diffPct = ship > 0 ? Math.abs(qVal - ship) / ship * 100 : 0;
      exceeded = diffPct > tolerance + 1e-8;
      calcSteps.push({ name: label, description: `允许偏差 ${tolerance}%`, output: `${diffPct.toFixed(2)}%` });
      if (exceeded) {
        resultCode = 'OVER_TOLERANCE';
        entry.status = 'warn';
        entry.output = `偏差 ${diffPct.toFixed(2)}% > 容差 ${tolerance}% → 返回 OVER_TOLERANCE`;
        warnings.push(`数量偏差 ${diffPct.toFixed(2)}% 超过模板容差 ${tolerance}%`);
      } else {
        entry.output = `偏差 ${diffPct.toFixed(2)}% ≤ 容差 ${tolerance}% → 合格`;
      }
    } else if (compId === 'cmp_snapshot_lock') {
      precision = Number(params.precision ?? precision);
      if (computedQty !== null) computedQty = Number(computedQty.toFixed(precision));
      entry.output = `已固化不可变计算快照（保留 ${precision} 位小数）`;
    } else if (compId === 'cmp_return_damage_calc') {
      const dmg = Number(ctx.formValues?.damagePct ?? ctx.damagePct ?? 1.5);
      const maxDmg = Number(params.maxDamagePct ?? 3);
      computedQty = Number((net / 1000).toFixed(order.precision));
      convertedUnit = order.unit || 't';
      entry.output = `退租净重 ${net.toLocaleString()} kg = ${computedQty.toFixed(order.precision)} ${convertedUnit}（损毁率 ${dmg}%）`;
      calcSteps.push({ name: label, description: `损毁率 ${dmg}%（免复核阈值 ${maxDmg}%）`, output: `${computedQty.toFixed(order.precision)} ${convertedUnit}` });
      formulaParts.push(`退租净重 ${computedQty.toFixed(order.precision)} ${convertedUnit}`);
      if (dmg > maxDmg) {
        resultCode = 'DAMAGE_REVIEW';
        entry.status = 'warn';
        warnings.push(`损毁率 ${dmg}% 超过阈值 ${maxDmg}%`);
      }
    } else if (compId === 'cmp_gate_pass_issue') {
      const hrs = Number(params.validHours ?? 4);
      const pType = params.passType || '现场放行出门条';
      gatePassInfo = { passType: pType, validHours: hrs };
      entry.output = `签发「${pType}」出门条许可（有效期 ${hrs} 小时）`;
    } else if (compId === 'cmp_slump_ai_eval') {
      const minS = Number(params.minSlump ?? 140);
      const maxS = Number(params.maxSlump ?? 200);
      const val = Number(ctx.formValues?.slumpMm ?? ctx.slumpValue ?? 175);
      if (val < minS || val > maxS) {
        resultCode = 'SLUMP_OUT_OF_RANGE';
        entry.status = 'warn';
        entry.output = `坍落度 ${val}mm 超出 [${minS}, ${maxS}]mm → 返回 SLUMP_OUT_OF_RANGE`;
        warnings.push(`坍落度 ${val}mm 超出设计区间`);
      } else {
        entry.output = `坍落度 ${val}mm ∈ [${minS}, ${maxS}]mm · AI 校验合格`;
      }
    } else if (compId === 'cmp_oa_outbox_push') {
      entry.output = `已写入 Outbox 推送外部 OA (${params.oaTemplateCode || 'OA_SITE_EXCEPTION_V2'})`;
    } else {
      entry.output = '组件执行完成';
    }
    trace.push(entry);
  };

  if (chain && chain.items) {
    for (const it of chain.items) {
      if (['DEVICE_FAULT', 'EVIDENCE_REQUIRED', 'INVALID_QUANTITY'].includes(resultCode)) break;
      if (it.type === 'node') {
        if (it.enabled === false) continue;
        runSingle(it.compId, it.params, 'THEN', it.customName);
      } else if (it.type === 'when') {
        for (const ch of it.children || []) {
          if (ch.enabled === false) continue;
          runSingle(ch.compId, ch.params, 'WHEN 并行', ch.customName);
        }
      } else if (it.type === 'if') {
        const hasAlarm = Boolean(ctx.deviceAlarm || ctx._alarmSignal);
        const action = it.conditionParams?.alarmAction;
        const policy = action === 'project' ? (ctx.alarmPolicy || 'review') : (action || 'review');
        const condDef = getCompDef(it.conditionCompId);
        const takeTrue = hasAlarm && policy === 'review';
        trace.push({
          compId: it.conditionCompId,
          compName: condDef ? condDef.name : it.conditionCompId,
          pluginJar: condDef ? condDef.jar : 'core',
          official: condDef ? condDef.official : true,
          mode: 'IF 判定',
          durationMs: 4,
          status: hasAlarm ? 'warn' : 'ok',
          output: hasAlarm
            ? (takeTrue ? '检测到设备告警且策略为“暂停审批” → 执行 True 分支' : '检测到设备告警且策略为“仅留证” → 执行 False 分支')
            : '当前无设备告警 → 正常放行'
        });
        if (hasAlarm) {
          if (takeTrue) runSingle(it.trueCompId, it.trueParams, 'IF-TRUE');
          else runSingle(it.falseCompId, it.falseParams, 'IF-FALSE');
        }
      }
    }
  }

  return {
    el: compileLiteFlowEL(chain),
    resultCode,
    net,
    computedQty: computedQty !== null ? computedQty : Number((currentWeightKg / 1000).toFixed(precision)),
    hasComputedQty: computedQty !== null,
    diffPct,
    tolerance,
    exceeded,
    calcSteps,
    formulaText: formulaParts.join(' → '),
    proofMode,
    gatePassInfo,
    warnings,
    trace,
    totalMs: trace.reduce((s, t) => s + t.durationMs, 0)
  };
}

// Single source of truth for quantity calculation (used by Trial Run, Workbench Calc Card, Trace, Settlement!)
function computeTemplateQuantity(tpl, gross, tare, ship, formValues = {}) {
  const order = getOrderOrDefault(tpl?.orderKey);
  const g = Number(gross ?? order.gross);
  const t = Number(tare ?? order.tare);
  const s = Number(ship ?? order.qty);
  const qChain = findQuantityChain(tpl);
  if (!qChain) {
    const net = Math.max(0, g - t);
    const val = Number((net / 1000).toFixed(order.precision));
    return {
      hasCalc: templateHasQuantity(tpl),
      value: val,
      net,
      deviation: s > 0 ? Math.abs(val - s) / s * 100 : 0,
      tolerance: 2,
      exceeded: false,
      calcSteps: [{ name: '计算净重', description: `${g.toLocaleString()} kg − ${t.toLocaleString()} kg`, output: `${net.toLocaleString()} kg` }],
      formulaText: `净重 ${net.toLocaleString()} kg = ${val} ${order.unit}`,
      resultCode: 'PASS',
      trace: []
    };
  }
  const res = executeLiteFlowChain(qChain, { orderKey: tpl.orderKey, gross: g, tare: t, ship: s, formValues });
  return {
    hasCalc: true,
    value: res.computedQty,
    net: res.net,
    deviation: res.diffPct,
    tolerance: res.tolerance,
    exceeded: res.exceeded,
    calcSteps: res.calcSteps,
    formulaText: res.formulaText,
    resultCode: res.resultCode,
    trace: res.trace
  };
}

// ---------- Workbench Page Config & Flow Steps Helpers (Single Source of Truth!) ----------
function getWorkbenchSteps(tpl) {
  if (!tpl?.flow) return [];
  return getOrderedFlowSteps(tpl.flow).filter(n => n.type === 'task');
}

function getPageWorkbenchConfig(page, boundNode = null) {
  const wb = page?.workbench || {};
  return {
    showRibbon: wb.showRibbon !== false,
    ribbonFields: Array.isArray(wb.ribbonFields) ? wb.ribbonFields : ['order', 'material', 'sitePart', 'remaining'],
    showQueueBtn: wb.showQueueBtn !== false,
    showDetailBtn: wb.showDetailBtn !== false,
    showStepBar: wb.showStepBar !== false,
    layout: wb.layout === 'two-col' ? 'two-col' : 'single',
    showDock: wb.showDock !== false,
    showExceptionBtn: wb.showExceptionBtn !== false,
    showCaptureBtn: wb.showCaptureBtn !== false,
    primaryLabel: (wb.primaryLabel || boundNode?.actionLabel || '确认提交并进入下一步')
  };
}

// Page model shared by the AMIS editor, publication and the Clerk workbench.
const AMIS_REGIONS = { body: '内容区', header: '标题栏', toolbar: '工具栏', aside: '边栏' };
const CLEARED_AMIS_REGIONS = { body: true, header: false, toolbar: false, aside: false };
const AMIS_CONTAINERS = ['flex', 'grid-2', 'container', 'free-container', 'affix-container', 'float-container',
  'panel', 'collapse', 'tabs', 'status-box', 'form-group', 'service', 'wizard'];
const AMIS_SLOT_KEYS = { 'grid-2':'columns', tabs:'tabs', 'status-box':'states', wizard:'steps' };
const WB_ACTIONS = { queue: '在场队列', detail: '订单与轨迹', exception: '异常申请', capture: '抓拍留证', submit: '主提交按钮' };
const RIBBON_FIELD_OPTIONS = { project: '所属项目', order: '关联要货订单', material: '收货物料', sitePart: '施工部位', remaining: '订单余量' };

function getPageRegions(pg) {
  return { body: true, header: true, toolbar: true, aside: false, ...pg?.regions };
}

function getRibbonActions(wb) {
  return [wb.showQueueBtn && 'queue', wb.showDetailBtn && 'detail'].filter(Boolean);
}

function getToolbarActions(pg) {
  return pg.toolbar || getRibbonActions(getPageWorkbenchConfig(pg));
}

function getAmisEvents(target, page = false) {
  return target.events || (page
    ? [{ event: 'init', action: 'initApi', enabled: true }, { event: 'submit', action: 'submit', enabled: true }]
    : [{ event: 'change', action: 'refresh', enabled: true }]);
}

// Preserve the owning list and slot so edit operations never flatten a nested page.
function walkAmisBlocks(list, visit, parent = null, slot = 0) {
  for (const [index, block] of (list || []).entries()) {
    visit(block, { list, index, block, parent, slot });
    (block.slots || []).forEach((child, i) => walkAmisBlocks(child.blocks, visit, block, i));
  }
}

function allAmisBlocks(pg, visibleOnly = false) {
  const regions = getPageRegions(pg);
  const blocks = [];
  if (!visibleOnly || regions.body) walkAmisBlocks(pg?.blocks, b => blocks.push(b));
  if (!visibleOnly || regions.aside) walkAmisBlocks(pg?.asideBlocks, b => blocks.push(b));
  return blocks;
}

function amisFieldValue(block, values = {}, page, extraCtx = {}) {
  if (block.name && Object.hasOwn(values, block.name)) return values[block.name];
  const bound = block.binding ? resolveAmisExpr(block.binding, { ...extraCtx, page, formValues: values }) : undefined;
  return bound ?? block.defaultValue ?? '';
}

function validateAmisValues(page, values, chain) {
  const missing = [];
  for (const b of allAmisBlocks(page, true)) {
    const name = b.name || (b.type === 'plugin:e-sign' && 'eSign');
    if (!name) continue;
    const val = amisFieldValue({ ...b, name }, values, page);
    const empty = ['checkbox','switch','input-rating'].includes(b.type) ? !val :
      b.type === 'input-date-range' ? !val?.[0] || !val?.[1] :
      Array.isArray(val) ? !val.length : String(val ?? '').trim() === '';
    if (b.required && empty) {
      missing.push(b.label);
    } else if (val !== '') values[name] = val;
  }
  if (getPageRegions(page).body) {
    for (const item of flattenChainItems(chain?.items || [])) {
      if (item.compId === 'cmp_extra_confirm' && !values['confirm_' + item.uid]) missing.push(item.params?.text || '现场确认');
    }
  }
  return missing;
}

function encodeAmisEvents(events) {
  if (!events) return;
  const onEvent = {};
  for (const { event, action, enabled, message } of events) {
    (onEvent[event] ||= { actions: [] }).actions.push({ actionType: action, enabled, message });
  }
  return onEvent;
}

// Only transfer component configuration. Runtime IDs and editor selection stay local.
const AMIS_SCHEMA_PROPS = ['text','caption','level','items','chartType','min','max','step','percent',
  'url','onText','offText','tagTone','buttonLevel','action','message','active','orientation','trend','duration','imageIndex',
  'src','defaultImage','thumbMode','imgHeight','enlargeAble'];
function amisSchemaProps(source) {
  return Object.fromEntries(AMIS_SCHEMA_PROPS.filter(k => source[k] !== undefined).map(k => [k,source[k]]));
}

function encodeAmisBlock(b) {
  const schema = {
    type: b.type, name: b.name, label: b.label,
    columnClassName: { half: 'col-sm-6', third: 'col-sm-4' }[b.width],
    className: b.className, style: b.style, onEvent: encodeAmisEvents(b.events),
    binding: b.binding, validationHint: b.validationHint
  };
  if (b.source === 'plugin') {
    const w = getWidgetDef(b.type);
    return { ...schema, type: 'custom', id: b.type, plugin: w && `${w.pluginId}@${w.pluginVersion}`, props: b.props, required: b.required };
  }
  if (b.slots) {
    const slots = b.slots.map(s => ({ title: s.title, body: s.blocks.map(encodeAmisBlock) }));
    const key = AMIS_SLOT_KEYS[b.type];
    if (key) return { ...schema, type: b.type === 'grid-2' ? 'grid' : b.type, [key]: slots };
    if (b.type === 'flex') return { ...schema, items: slots[0].body };
    if (b.type === 'form-group') schema.type = 'group';
    return { ...schema, title: b.panelTitle, body: slots[0].body };
  }
  if (b.type === 'alert') return { ...schema, body: b.text, level: b.level };
  if (b.type === 'divider') return { ...schema, title: b.label };
  if (b.type === 'image') schema.label ??= '图片';
  return { ...schema, ...amisSchemaProps(b), value: b.defaultValue, suffix: b.unit, placeholder: b.placeholder, options: b.options,
    required: b.required, readOnly: b.readOnly };
}

function toAmisJson(page, boundNode = null) {
  if (!page) return {};
  const wb = getPageWorkbenchConfig(page, boundNode);
  const regions = getPageRegions(page);
  return {
    type: 'page', title: page.name, subTitle: page.subTitle || '',
    regions: Object.keys(AMIS_REGIONS).filter(key => regions[key]),
    asideSticky: !!page.asideFixed, asideResizor: !!page.asideResizable, asideWidth: page.asideWidth || 220,
    showHint: page.showHint !== false, h5Stack: page.h5Stack !== false,
    initApi: page.initApi || '', data: page.staticData || {}, className: page.className, style: page.style, width: page.width,
    onEvent: encodeAmisEvents(getAmisEvents(page, true)),
    aside: (page.asideBlocks || []).map(encodeAmisBlock),
    toolbar: getToolbarActions(page).map(action => ({
      type: 'button', actionType: action, label: action === 'submit' ? wb.primaryLabel : WB_ACTIONS[action]
    })),
    workbenchShell: {
      layout: wb.layout,
      ribbon: { visible: wb.showRibbon, fields: wb.ribbonFields, showQueueBtn: wb.showQueueBtn, showDetailBtn: wb.showDetailBtn },
      stepBar: { visible: wb.showStepBar },
      dock: { visible: wb.showDock, showExceptionBtn: wb.showExceptionBtn, showCaptureBtn: wb.showCaptureBtn, primaryLabel: wb.primaryLabel }
    },
    body: [{ type: 'form', mode: 'normal', wrapWithPanel: false, body: (page.blocks || []).map(encodeAmisBlock) }]
  };
}

function decodeAmisEvents(onEvent) {
  if (!onEvent) return;
  return Object.entries(onEvent).flatMap(([event, config]) => {
    if (!['init', 'submit', 'change', 'click'].includes(event)) throw Error('不支持的事件 ' + event);
    return config.actions.map(a => {
      if (!['initApi', 'submit', 'refresh', 'toast'].includes(a.actionType)) throw Error('不支持的事件动作');
      return { event, action: a.actionType, enabled: a.enabled !== false, message: a.message };
    });
  });
}

function decodeAmisBlock(item) {
  if (item.binding != null && typeof item.binding !== 'string') throw Error('数据绑定必须是表达式文本');
  if (item.label != null && typeof item.label !== 'string') throw Error('组件标题必须是文本');
  if (item.props && (typeof item.props !== 'object' || Array.isArray(item.props))) throw Error('组件属性必须是对象');
  const type = item.type === 'custom' ? item.id : item.type === 'grid' ? 'grid-2' : item.type === 'group' ? 'form-group' : item.type;
  const widget = listInstalledWidgets().find(w => w.id === type);
  const def = AMIS_PALETTE.find(p => p.type === type);
  if (!def && !widget) throw Error(`组件未安装或不支持：${type}`);
  if (item.name && (typeof item.name !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(item.name))) throw Error('字段名无效');
  const b = {
    uid: uid('b'), source: widget ? 'plugin' : 'amis', type, name: item.name,
    label: item.label ?? item.title ?? widget?.name ?? def?.label,
    width: item.columnClassName === 'col-sm-6' ? 'half' : item.columnClassName === 'col-sm-4' ? 'third' : item.width || 'full',
    className: item.className, style: item.style, events: decodeAmisEvents(item.onEvent),
    binding: item.binding, validationHint: item.validationHint
  };
  if (widget) return { ...b, pluginId: widget.pluginId, props: item.props || {}, required: item.required };
  if (AMIS_CONTAINERS.includes(type)) {
    const key = AMIS_SLOT_KEYS[type];
    const slots = key ? item[key] : [{ body: item.items || item.body || [] }];
    if (!Array.isArray(slots) || !slots.length || slots.length > 12) throw Error('容器至少需要一个内容槽，最多 12 个');
    b.slots = slots.map((s, i) => ({ title: s.title ?? newAmisSlot(type,i).title, blocks: (s.body || []).map(decodeAmisBlock) }));
    b.panelTitle = item.title;
  } else if (type === 'alert') {
    b.text = item.body;
    b.level = item.level;
  } else {
    if (item.options && !Array.isArray(item.options)) throw Error('选项必须是数组');
    if (item.items !== undefined && (!Array.isArray(item.items) || item.items.some(s => typeof s !== 'string'))) throw Error('组件项目必须是文本数组');
    Object.assign(b, amisSchemaProps(item), { defaultValue: item.value, required: item.required, readOnly: item.readOnly,
      options: item.options, placeholder: item.placeholder, unit: item.suffix });
  }
  return b;
}

function decodeAmisPage(schema, pg) {
  if (schema.type !== 'page' || !Array.isArray(schema.body)) throw Error('请提供含 body 数组的 page 页面');
  if (schema.data && (typeof schema.data !== 'object' || Array.isArray(schema.data))) throw Error('组件静态数据必须是对象');
  if (schema.regions && typeof schema.regions !== 'object') throw Error('区域配置必须是数组或对象');
  if (schema.title !== undefined && typeof schema.title !== 'string') throw Error('页面标题必须是文本');
  const regions = Array.isArray(schema.regions)
    ? Object.fromEntries(Object.keys(AMIS_REGIONS).map(k => [k, schema.regions.includes(k)]))
    : getPageRegions(schema);
  const sh = schema.workbenchShell || {};
  const toolbar = (schema.toolbar || []).map(action => {
    const key = typeof action === 'string' ? action : action.actionType;
    if (!Object.hasOwn(WB_ACTIONS, key)) throw Error('不支持的工具栏动作');
    return key;
  });
  const body = schema.body.length === 1 && schema.body[0]?.type === 'form' ? schema.body[0].body : schema.body;
  return {
    ...pg, name: schema.title ?? pg.name, subTitle: schema.subTitle || '', regions, toolbar,
    asideFixed: !!schema.asideSticky, asideResizable: !!schema.asideResizor, asideWidth: Math.min(420, Math.max(140, +schema.asideWidth || 220)),
    showHint: schema.showHint !== false, h5Stack: schema.h5Stack !== false, width: schema.width,
    staticData: schema.data || {}, initApi: schema.initApi || '', style: schema.style, className: schema.className,
    events: decodeAmisEvents(schema.onEvent),
    workbench: getPageWorkbenchConfig({ workbench: {
      layout: sh.layout, showRibbon: sh.ribbon?.visible, ribbonFields: sh.ribbon?.fields,
      showQueueBtn: sh.ribbon?.showQueueBtn ?? toolbar.includes('queue'),
      showDetailBtn: sh.ribbon?.showDetailBtn ?? toolbar.includes('detail'),
      showStepBar: sh.stepBar?.visible, showDock: sh.dock?.visible, showCaptureBtn: sh.dock?.showCaptureBtn,
      showExceptionBtn: sh.dock?.showExceptionBtn, primaryLabel: sh.dock?.primaryLabel
    } }),
    asideBlocks: (schema.aside || []).map(decodeAmisBlock), blocks: body.map(decodeAmisBlock)
  };
}

// ---------- Unified AMIS + Plugin Dedicated Widget Renderer ----------
function renderWeighGraphSvg() {
  const line = 'M0 60 L7 59 13 60 19 59 24 56 29 46 34 51 39 46 45 48 51 31 57 36 64 23 70 31 77 27 84 30 90 18 97 24 104 26 110 21 116 24 123 19 130 22 137 20 144 22 151 21 158 23 166 21 172 21 180 21 189 22 198 21 207 21 216 21 224 21 234 21 244 21 252 21 261 21 271 21 282 21 292 21 303 21 312 21 323 21 333 21 342 21 352 21 366 21';
  return `<div class="graph"><svg viewBox="0 0 372 70" preserveAspectRatio="none">
    <defs><linearGradient id="fillBlue" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4185ff" stop-opacity=".22"/><stop offset="1" stop-color="#4185ff" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 6H366 M0 26H366 M0 46H366 M0 66H366" stroke="#dce7ff" stroke-dasharray="3 3"/>
    <path d="${line} V70 H0Z" fill="url(#fillBlue)"/><path d="${line}" stroke="#2b6bf8" fill="none" vector-effect="non-scaling-stroke" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="366" cy="21" r="6" fill="#3779ff" opacity=".2"/><circle cx="366" cy="21" r="3.2" fill="#235ff4"/></svg>
    <div class="row between"><span>30 秒前</span><span>稳态锁定</span></div></div>`;
}

function renderCameraPair(orderKey, at = '', oneOnly = false) {
  const camClass = orderKey === 'steel' ? 'steel' : 'mix';
  const ts = at || clockNow();
  const one = (back, label) => `<button type="button" class="camera ${camClass} ${back ? 'rear' : ''}" onclick="zoomCamera('${camClass}',${back},'${ts}')" aria-label="放大${label}">
    <span class="photo"></span><span class="camLabel"><i class="dot"></i>${label}</span>
    <span class="stamp">${DAY} <span class="${at ? '' : 'clock'}">${ts}</span></span>
    <span class="expand">${ico('Maximize2', 14)}</span></button>`;
  return `<div class="feeds ${oneOnly ? 'one' : ''}">${one(false, '车头全景')}${oneOnly ? '' : one(true, '车尾全景')}</div>`;
}

function renderPlateCapture(ctx, caps, requirePhoto = true) {
  const plate = ctx.liveReceipt?.plate || ctx.amisRuntime?.data?.receipt?.plate || ctx.job?.plate || '';
  if (caps.LPR === 'ONLINE') {
    return `<div class="row wrap"><span class="tag sage">${ico('ScanLine', 14)}LPR 自动识别</span>
      <strong class="plateTag">${h(plate || '等待车辆到场')}</strong></div>`;
  }
  const offline = caps.LPR === 'OFFLINE';
  return `<div class="row wrap">
    <span class="tag ${offline ? 'rust' : 'brass'}">${ico(offline ? 'TriangleAlert' : 'Pencil', 14)}
      ${offline ? 'LPR 离线故障 · 须审批' : 'LPR 未配置 · 手工降级'}</span>
    <label class="field"><span>手工录入车牌</span>
      <input data-amis-field="manualPlate" value="${h(ctx.formValues?.manualPlate ?? plate)}"
        placeholder="请登记车牌" oninput="writeAmisInput(this, this.value, ${!!ctx.previewOnly})"></label>
    ${offline ? '<span class="tag rust" role="alert" style="white-space:normal;height:auto">禁止静默降级，请现场拍照并提交审批复核</span>'
      : requirePhoto ? '<span class="subSmall">车头必拍，请在提交前抓拍留证</span>' : ''}
  </div>`;
}

function renderPluginWidgetHtml(block, ctx) {
  const order = getOrderOrDefault(ctx.orderKey);
  const wDef = getWidgetDef(block.type);
  const badgeHtml = ctx.showPluginOrigin
    ? `<span class="widgetBadge ${wDef?.official === false ? 'unofficial' : ''}">${ico('Plug', 11)} ${h(wDef ? `${wDef.pluginName} V${wDef.pluginVersion}` : '插件专用组件')}</span>`
    : '';

  const rec = ctx.liveReceipt || null;
  const ord = ctx.liveOrder || null;
  const mat = ctx.liveMaterial || null;
  const ctr = ctx.liveContract || null;
  const prj = ctx.liveProject || (typeof getActiveProject === 'function' ? getActiveProject() : null) || { shortName: '未选择项目', station: '未配置磅房', stationShort: '未配置磅房', scaleIdleKg: 0 };
  const camKey = mat ? mat.camKey : (ctx.orderKey === 'steel' ? 'steel' : 'concrete');
  const gateway = ctx.gateway || ctx.amisRuntime?.gateway;
  const caps = gateway?.capabilities || getGatewayCapabilities();

  if (block.type === 'plugin:plate-capture') {
    return `<div class="widgetBox soft">${badgeHtml}${renderPlateCapture(ctx, caps, block.props?.requirePhotoOnDegrade !== false)}</div>`;
  }

  if (block.type === 'plugin:dual-camera') {
    if (!caps.cameraChannels) {
      const offline = caps.CAMERA === 'OFFLINE';
      return `<div class="widgetBox soft">${badgeHtml}
        <div class="row between wrap">
          <div><span class="tag ${offline ? 'rust' : 'cobalt'}">${ico('Smartphone', 14)}手机拍照留证</span>
            <p class="subSmall">${offline ? '监控离线故障，过磅须审批复核' : '当前未接入监控，请拍摄现场实物与单据'}</p></div>
          ${btn('现场拍照', ctx.previewOnly ? "previewWorkbenchAction('capture')" : 'capturePhoto()', 'Camera', 'sm')}
        </div></div>`;
    }
    const singleChannel = caps.cameraChannels === 1;
    const showRear = !singleChannel && block.props?.showRear !== false && ctx.proofMode !== '车头抓拍';
    const view = showRear ? (ctx.previewOnly ? state.amisCamView : state.camView) || 'dual' : 'front';
    const isSingle = !showRear || view !== 'dual';
    const ts = ctx.at || clockNow();
    return `<div class="widgetBox wbWidgetCam">${badgeHtml}
      ${singleChannel ? '<span class="tag brass" style="margin-bottom:6px">单路监控降级运行</span>' : ''}
      <div class="wbCamPair ${isSingle ? 'single' : ''}">
        ${view !== 'rear' ? `
          <button type="button" class="camTile ${camKey}" onclick="zoomCamera('${camKey}', false, '${ts}')">
            <span class="photo"></span>
            <span class="camTag"><i class="liveDot"></i>${singleChannel ? '单路抓拍' : 'CAM-01 车头全景'}</span>
            <span class="camStamp">${DAY} <span class="liveClock">${ts}</span></span>
            <span class="camZoomHint">${ico('Maximize2', 12)}点击放大</span>
          </button>` : ''}
        ${showRear && view !== 'front' ? `
          <button type="button" class="camTile ${camKey} rear" onclick="zoomCamera('${camKey}', true, '${ts}')">
            <span class="photo"></span>
            <span class="camTag"><i class="liveDot"></i>CAM-02 车尾俯拍</span>
            <span class="camStamp">${DAY} <span class="liveClock">${ts}</span></span>
            <span class="camZoomHint">${ico('Maximize2', 12)}点击放大</span>
          </button>` : ''}
      </div>
    </div>`;
  }

  if (block.type === 'plugin:weigh-meter') {
    const station = gateway?.station || caps.station || prj.stationShort || prj.station;
    const [tone, lpr] = caps.LPR === 'ONLINE' ? ['sage', 'LPR 自动识别'] :
      caps.LPR === 'OFFLINE' ? ['rust', 'LPR 离线故障 · 须审批'] : ['brass', 'LPR 未配置 · 手工降级'];
    const manual = caps.LPR === 'UNCONFIGURED' && caps.SCALE === 'ONLINE' &&
      !allAmisBlocks(ctx.page, true).some(b => b.type === 'plugin:plate-capture');
    const status = `<div class="row wrap" style="margin-bottom:6px">
      <span class="subSmall">${h(station)}</span>
      ${manual ? renderPlateCapture(ctx, caps) : `<span class="tag ${tone}">${lpr}</span>`}
    </div>`;
    if (caps.SCALE !== 'ONLINE') {
      return `<div class="meterWrap">${badgeHtml}${status}
        <div class="amisAlert warning" role="alert">${caps.SCALE === 'OFFLINE'
          ? '地磅离线故障，暂停过磅并提交审批复核' : '缺少必选地磅 SCALE，请切换物理磅房网关或改用非称重模板'}</div></div>`;
    }
    const isTare = block.props?.stage === 'tare' || ctx.stage === 'tare';
    const reading = rec
      ? (isTare ? rec.tare : rec.gross)
      : (isTare ? (ctx.job?.tare ?? order.tare) : (ctx.job?.gross ?? (prj.scaleIdleKg || order.gross)));
    const stableSec = ctx.stableSeconds ?? 3;
    const camView = (ctx.previewOnly ? state.amisCamView : state.camView) || 'dual';
    const switchView = ctx.previewOnly ? 'setAmisCamView' : 'setCamView';
    return `<div class="meterWrap">${badgeHtml}${status}
      <section class="scaleInstrument">
        <div class="scaleBezelMain">
          <div>
            <div class="scaleStateRow"><i class="liveDot"></i>${isTare ? `出场空车皮重稳态锁定 ${stableSec}.4 秒` : `进场重车毛重稳态锁定 ${stableSec}.2 秒`}</div>
            <div class="scaleBigNum">${fmt(reading, 0)}<small>kg</small></div>
          </div>
          <div class="scaleCurveWrap" ${block.props?.showCurve === false ? 'hidden' : ''}>
            ${typeof weighCurveSvg === 'function' ? weighCurveSvg() : renderWeighGraphSvg()}
            <div class="scaleCurveFoot">
              <span>过去 30 秒地磅采样曲线</span>
              <span>零点漂移 0 kg | 回零防作弊校验通过</span>
            </div>
          </div>
          ${caps.cameraChannels >= 2 ? `<div class="camSeg" aria-label="监控画面切换">
            <button type="button" class="${camView === 'dual' ? 'on' : ''}" onclick="${switchView}('dual')">双路</button>
            <button type="button" class="${camView === 'front' ? 'on' : ''}" onclick="${switchView}('front')">车头</button>
            <button type="button" class="${camView === 'rear' ? 'on' : ''}" onclick="${switchView}('rear')">车尾</button>
          </div>` : ''}
        </div>
        <div class="scaleRulerWrap">${typeof calibrationRulerSvg === 'function' ? calibrationRulerSvg(64) : ''}</div>
      </section>
    </div>`;
  }

  if (block.type === 'plugin:quota-bar') {
    if (ord && mat && ctr) {
      const rem = getOrderRemaining(ord);
      const pct = Math.min(100, ord.plannedQty > 0 ? (ord.receivedQty / ord.plannedQty * 100) : 0);
      return `<div class="widgetBox wbQuotaBox">${badgeHtml}
        <div class="wbQuotaHead">
          <div>
            <span class="wbQuotaLabel">要货订单与合同额度 · ${h(ord.id)}（合同 ${h(ctr.id)}）</span>
            <strong class="num">${fmt(ord.receivedQty, mat.precision)} / ${fmt(ord.plannedQty, mat.precision)} ${h(mat.unit)}</strong>
          </div>
          <span class="tag cobalt">剩余可收 ${fmt(rem, mat.precision)} ${h(mat.unit)}</span>
        </div>
        <div class="progTrack" style="height:8px;margin-top:8px"><div class="progFill" style="width:${pct.toFixed(1)}%"></div></div>
      </div>`;
    }
    return `<div class="widgetBox soft">${badgeHtml}${renderQuotaBlock(ctx.orderKey)}</div>`;
  }

  if (block.type === 'plugin:calc-receipt') {
    if (!ctx.previewOnly && rec && mat && ctr) {
      const c = calcReceipt(rec);
      return `<div class="widgetBox wbCalcCard">${badgeHtml}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div>
            <h3 style="font-size:17px;font-weight:600;color:var(--ink)">数量认定与订单回写</h3>
            <p class="subSmall" style="margin-top:2px">依据合同 ${h(ctr.id)} 计价规则取过磅换算量与送货申报量较小值，锁定后不可篡改。</p>
          </div>
          <span class="tag ${c.overTol ? 'rust' : 'sage'}">偏差 ${fmt(c.diffPct, 2)}% ${c.overTol ? '超出容差' : `符合 ≤${c.tol}% 容差`}</span>
        </div>
        <div class="qtyHeaderBand">
          <div>
            <span>本车待锁定确定量</span>
            <strong>${fmt(c.finalQty, mat.precision)}<small>${h(mat.unit)}</small></strong>
          </div>
          <div style="text-align:right">
            <span>按合同单价 ${fmtMoney(ctr.unitPrice)} 折合金额</span>
            <strong style="font-size:28px;color:var(--ink)">${fmtMoney(c.finalQty * ctr.unitPrice)}</strong>
          </div>
        </div>
        <div class="reconcileGrid">
          <div class="reconcileCell"><span>进场毛重</span><b>${fmtKg(rec.gross)}</b></div>
          <div class="reconcileCell"><span>出场皮重</span><b>${fmtKg(rec.tare)}</b></div>
          <div class="reconcileCell"><span>过磅净重</span><b>${fmtKg(c.net)}</b></div>
          <div class="reconcileCell"><span>换算量 (${mat.density} kg/${h(mat.unit)})</span><b>${fmt(c.weighedQty, mat.precision)} ${h(mat.unit)}</b></div>
        </div>
        <div class="fGrid2">
          <div class="fGroup" style="margin-bottom:0">
            <label>随车送货单申报量</label>
            <input value="${fmt(rec.declared, mat.precision)} ${h(mat.unit)}" readonly>
          </div>
          <div class="fGroup" style="margin-bottom:0">
            <label>现场扣量 (${h(mat.unit)}，如含水/杂物扣减)</label>
            <input type="number" step="0.01" min="0" value="${rec.deduct}" onchange="updateReceiptDeduct(this.value)">
          </div>
        </div>
      </div>`;
    }
    const j = ctx.job;
    const tpl = j ? j.snapshot : getStudioDraft();
    const shipVal = j?.ship ?? rec?.declared ?? order.qty;
    const calc = computeTemplateQuantity(tpl, j?.gross ?? rec?.gross ?? order.gross, j?.tare ?? rec?.tare ?? order.tare,
      shipVal, j?.formValues ?? ctx.formValues ?? {});
    const over = calc.exceeded && !(j && j.approvedTolerance);
    const unitPrice = order.price || 425;
    return `<div class="widgetBox wbCalcCard">${badgeHtml}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h3 style="font-size:16px;font-weight:600;color:var(--ink)">确定量计算与订单回写</h3>
          <p class="subSmall">模板 ${h(tpl.name)} V${tpl.version || 1} · 由 LiteFlow 计算链实时驱动</p>
        </div>
        <span class="tag ${over ? 'rust' : 'sage'}">偏差 ${fmtNum(calc.deviation)}% ${over ? '超出容差' : `符合 ≤${calc.tolerance}% 容差`}</span>
      </div>
      <div class="qtyHeaderBand">
        <div>
          <span>待锁定确定量</span>
          <strong>${fmtNum(calc.value, order.precision)}<small>${h(order.unit)}</small></strong>
        </div>
        <div style="text-align:right">
          <span>参考合同单价折合金额</span>
          <strong style="font-size:26px;color:var(--ink)">${fmtMoney(calc.value * unitPrice)}</strong>
        </div>
      </div>
      <div class="reconcileGrid">
        <div class="reconcileCell"><span>进场毛重</span><b>${fmtKg(j?.gross ?? order.gross)}</b></div>
        <div class="reconcileCell"><span>出场皮重</span><b>${fmtKg(j?.tare ?? order.tare)}</b></div>
        <div class="reconcileCell"><span>实测净重</span><b>${fmtKg(calc.net)}</b></div>
        <div class="reconcileCell"><span>供方送货量</span><b>${fmtQty(ctx.orderKey, shipVal)}</b></div>
      </div>
      <div class="formula" style="margin-top:0">${calc.calcSteps.map(r => pair(`${h(r.name)} · ${h(r.description)}`, `<b>${h(r.output)}</b>`)).join('')}</div>
      ${over ? '<p class="warning">实测偏差超出模板允许容差，提交后将自动触发超差审批节点。</p>' : ''}
    </div>`;
  }

  if (block.type === 'plugin:e-sign') {
    const fieldName = block.name || 'eSign';
    const signed = amisFieldValue({ ...block, name: fieldName }, ctx.formValues || {}, ctx.page, ctx);
    return `<div class="widgetBox esignBox">${badgeHtml}
      <div class="row between"><span class="fieldLabel">${h(block.label)}${block.required ? '<em class="req">*</em>' : ''} <small class="muted">(${h(block.props?.signerRole || '现场签字')})</small></span>
      ${signed ? tag('已签名存证', 'green', true) : tag('待签字', 'gray')}</div>
      <div class="esignPad ${signed ? 'signed' : ''}">
        ${signed
          ? `<div class="esignInk">${h(signed)} <small>${DAY} ${clockNow()}</small></div>`
          : `<span class="muted">点击右侧按钮模拟现场手写签字并写入证据链</span>`}
        <button type="button" class="btn small" data-sign-field="${h(fieldName)}" onclick="signWidgetField(this.dataset.signField, ${!!ctx.previewOnly})">${ico('Signature', 15)}${signed ? '重新签字' : '手写签字'}</button>
      </div></div>`;
  }
  if (block.type === 'plugin:gate-pass') {
    const j = ctx.job;
    const pol = j ? getTemplatePolicySummary(j.snapshot) : { passType: '现场放行出门条', validHours: 4 };
    const code = rec ? `GP-${rec.id.slice(-4)}-4H` : (j ? `GP-${j.id}-4H` : 'GP-PREVIEW-4H');
    return `<div class="widgetBox gatePassCard">${badgeHtml}
      <div class="row between"><div><div class="gpCode">${code}</div><div class="sub">${h(pol.passType)} · 有效期 ${pol.validHours} 小时</div></div>
      ${tag(j?.gatePassIssued ? '已核发待核销' : '待签发', j?.gatePassIssued ? 'green' : 'blue', true)}</div>
      <div class="gpMeta">${pair('放行范围', mat ? `${h(mat.name)} ${h(mat.spec)}` : `${order.name} ${order.spec}`)}${pair('车牌号', rec ? h(rec.plate) : (j?.plate ? h(j.plate) : '待登记车牌'))}${pair('许可说明', '出门条为独立门岗放行凭证，须由门岗核销放行')}</div></div>`;
  }
  if (block.type === 'plugin:slump-ai-cam') {
    const val = ctx.formValues?.slumpMm ?? 175;
    return `<div class="widgetBox slumpCard" data-input-name="slumpMm">${badgeHtml}
      <div class="row between"><div class="row">${ico('Sparkles', 17)}<b>坍落度 AI 视觉识别仪</b></div>${tag('非官方插件', 'orange', true)}</div>
      <div class="row between slumpBody"><div><small class="muted">AI 估算坍落度</small><div class="slumpNum">${h(val)} <small>mm</small></div></div>
      <div class="slumpRight"><div class="sub">设计区间：${h(block.props?.targetRange || '140 ~ 200 mm')}</div>
      <div class="row"><button type="button" class="btn small" onclick="writeAmisInput(this, 175, ${!!ctx.previewOnly})">模拟合格 175mm</button>
      <button type="button" class="btn small" onclick="writeAmisInput(this, 225, ${!!ctx.previewOnly})">模拟超标 225mm</button></div></div></div></div>`;
  }
  return `<div class="soft">未知插件组件：${h(block.type)}</div>`;
}

// Runtime controls write to the same preview or receipt data as the original AMIS inputs.
function interpolateAmisText(template, values, page, extraCtx = {}) {
  return String(resolveAmisExpr(template, { ...extraCtx, page, formValues: values }) ?? '');
}

// The inspector and renderer share the list of text properties that accept expressions.
const AMIS_TEMPLATE_TEXT_TYPES = new Set(['tpl', 'heading', 'alert', 'card', 'qrcode']);

function amisDisplayDependencies(b) {
  const sources = [];
  if (b.type === 'image') sources.push(b.src || b.binding, b.defaultImage, b.caption);
  else {
    if (AMIS_TEMPLATE_TEXT_TYPES.has(b.type)) sources.push(b.text);
    if (b.type === 'card') sources.push(b.caption);
    if (b.type === 'link' || b.type === 'iframe') sources.push(b.url);
    if (b.binding && (sources.length || ['tag','status','avatar','stat-card','progress','markdown','json-view','custom-html','chart','cards','list'].includes(b.type))) {
      sources.push(b.binding);
    }
  }
  const paths = Array.from(sources.join('\n').matchAll(/\$\{\s*([\w.]+)\s*\}/g), match => match[1]);
  if (b.type === 'image' && !b.src && !b.binding && b.name) paths.push(b.name);
  return paths.join(' ');
}

function writeAmisInput(el, value, preview) {
  const name = el.dataset.amisField || el.dataset.field || el.closest('[data-input-name]')?.dataset.inputName;
  if (!name || el.closest('.aePage.design')) return;
  updateAmisField(name, value, preview);
  // Repaint only dependent readouts. Keep input focus, unrelated widgets and loaded image fallbacks intact.
  const targets = [...document.querySelectorAll('[data-amis-deps]')].filter(el =>
    el.dataset.amisDeps.split(' ').some(path => path === name || path === 'form.' + name || path === 'data.' + name ||
      path.startsWith('chain.') || (path === 'receipt.eSignImg' && name === 'driverName')));
  if (!targets.length) return;
  const rec = !preview && getReceiptById(state.activeReceiptId);
  const tpl = rec && getReceiptTemplate(rec);
  const ctx = preview ? amisContext() : { tpl, liveReceipt: rec, node: getWorkbenchSteps(tpl)[rec.step] };
  ctx.previewOnly = preview;
  ctx.page = preview ? ctx.pg : tpl.pages[ctx.node.pageId];
  ctx.formValues = preview ? state.amisPreviewValues : {
    pourLocation: getOrder(rec.orderId)?.sitePart, pumpType: rec.pumpType, unloadChecked: rec.unloadChecked, ...rec.formValues
  };
  ctx.amisRuntime = buildAmisRuntimeContext(ctx);
  const blocks = new Map(allAmisBlocks(ctx.page).map(b => [b.uid, b]));
  for (const target of targets) {
    const b = blocks.get(target.closest('[data-block]').dataset.block);
    if (b) target.firstElementChild.outerHTML = renderAmisFieldHtml(b, ctx);
  }
}

function amisPathOptions(options) {
  const groups = new Map();
  for (const opt of options) {
    const [parent, ...parts] = String(opt.label).split('/').map(s => s.trim());
    if (!groups.has(parent)) groups.set(parent, []);
    const children = groups.get(parent);
    if (Array.isArray(opt.children)) {
      for (const child of opt.children) children.push({ label: child.label ?? child, value: child.value ?? child });
    } else children.push({label:parts.join(' / ') || parent, value:opt.value});
  }
  return groups;
}

function amisChoose(el, preview) {
  const group = el.closest('[data-input-name]');
  const value = el.dataset.value;
  const rating = group.classList.contains('acRating');
  group.querySelectorAll('[data-value]').forEach(button => {
    button.setAttribute('aria-pressed', String(el === button));
    if (rating) button.classList.toggle('lit', +button.dataset.value <= +value);
  });
  const menu = group.querySelector('details');
  if (menu) {
    menu.querySelector('summary span').textContent = el.textContent;
    menu.open = false;
  }
  if (rating) group.querySelector('output').textContent = `${value} / 5`;
  writeAmisInput(el, rating ? Number(value) : value, preview);
}

function changeAmisPath(el, preview) {
  const [parent,child] = el.closest('.acPair').querySelectorAll('select');
  if (el === parent && parent.selectedOptions.length) {
    child.replaceChildren(...JSON.parse(parent.selectedOptions[0].dataset.children).map(o => new Option(o.label,o.value)));
  }
  writeAmisInput(el, child.value, preview);
}

function changeAmisDates(el, preview) {
  const [start,end] = el.closest('.acPair').querySelectorAll('input');
  end.min = start.value;
  if (end.value && end.value < start.value) end.value = start.value;
  writeAmisInput(el, [start.value, end.value], preview);
}

function amisTokenList(type, entries, preview, ro) {
  return entries.map((s,i) => `<span class="acToken" data-entry="${h(s)}">
    ${type === 'input-image' ? amisPhoto(i, s) : ''}<span>${h(s)}</span>
    <button type="button" aria-label="移除${h(s)}" ${ro} onclick="editAmisToken(this,${i},${preview})">${ico('X',13)}</button>
  </span>`).join('');
}

function editAmisToken(el, index, preview) {
  const root = el.closest('.acTokens');
  const type = root.dataset.kind;
  const list = root.querySelector('.acTokenList');
  const values = [...list.querySelectorAll('[data-entry]')].map(token => token.dataset.entry);
  if (index >= 0) values.splice(index,1);
  else if (type === 'input-tag') {
    const input = root.querySelector('input');
    const text = input.value.trim();
    if (!text) return input.focus();
    if (!values.includes(text)) values.push(text);
    input.value = '';
    input.focus();
  } else {
    const file = n => type === 'input-file' ? `随车送货单-${n}.pdf` : `进场抓拍-${n}.jpg`;
    let n = 1;
    while (values.includes(file(n))) n++;
    values.push(file(n));
  }
  writeAmisInput(root, values, preview);
  list.innerHTML = amisTokenList(type, values, preview, '');
}

function renderAmisControl(b, ctx, val, label, hint, ro, opts) {
  const type = b.type, preview = !!ctx.previewOnly;
  const field = `data-amis-field="${h(b.name)}"`;
  const fieldGroup = `data-input-name="${h(b.name)}"`;
  const control = (html, cls = '') => `<div class="acField ${cls}" ${fieldGroup} role="group" aria-label="${h(b.label)}">
    <span class="acLabel">${label}</span>${html}</div>`;
  const option = o => `<option value="${h(o.value)}" ${String(o.value) === String(val) ? 'selected' : ''}>${h(o.label)}</option>`;
  const choose = o => `<button type="button" ${ro} data-value="${h(o.value)}" aria-pressed="${String(o.value) === String(val)}"
    onclick="amisChoose(this,${preview})">${h(o.label)}</button>`;
  const change = expr => `writeAmisInput(this,${expr},${preview})`;
  const list = Array.isArray(val) ? val : [];
  switch (type) {
    case 'nested-select':
    case 'tree-select': {
      const tree = type === 'tree-select';
      const rows = [...amisPathOptions(opts)].map(([group,children]) => `<optgroup label="${h(group)}">${children.map(o =>
        option({value:o.value, label: tree ? `　└ ${o.label}` : `${group} / ${o.label}`})).join('')}</optgroup>`).join('');
      return control(`<select ${field} aria-label="${h(b.label)}" ${ro} onchange="${change('this.value')}">
        <option value="">${hint || '请选择'}</option>${rows}</select>`);
    }
    case 'chained-select': {
      const groups = [...amisPathOptions(opts)];
      const index = Math.max(0, groups.findIndex(([,cs]) => cs.some(o => String(o.value) === String(val))));
      const handler = `onchange="changeAmisPath(this,${preview})"`;
      return control(`<div class="acPair"><select aria-label="分组" ${ro} ${handler}>${groups.map(([g,cs],i) =>
        `<option data-children="${h(JSON.stringify(cs))}" ${i === index ? 'selected' : ''}>${h(g)}</option>`).join('')}</select>
        <select aria-label="子项" ${ro} ${handler}>${(groups[index]?.[1] || []).map(option).join('')}</select></div>`);
    }
    case 'dropdown-button':
      return control(`<details class="acDropdown"><summary><span>${h(opts.find(o => o.value === val)?.label) || hint || '请选择'}</span>${ico('ChevronDown',14)}</summary>
        <div>${opts.map(choose).join('')}</div></details>`);
    case 'switch':
      return `<label class="acSwitch"><span>${label}</span><input type="checkbox" role="switch" ${field}
        ${val ? 'checked' : ''} ${ro} onchange="${change('this.checked')}"><span class="acSwitchOn">${h(b.onText)}</span><span class="acSwitchOff">${h(b.offText)}</span></label>`;
    case 'input-range': {
      const min = Number(b.min) || 0, max = Math.max(min, Number(b.max ?? 100));
      const current = Math.max(min,Math.min(max,Number(val) || 0));
      return control(`<div class="acRange"><input type="range" ${field} ${ro} aria-label="${h(b.label)}" min="${min}" max="${max}" step="${Math.max(0.001, Number(b.step) || 1)}"
        value="${current}" oninput="this.nextElementSibling.textContent=this.value;${change('this.valueAsNumber')}"><output>${current}</output>${h(b.unit)}</div>`);
    }
    case 'input-rating':
      return control(`<div class="acStars">${[1,2,3,4,5].map(n =>
        `<button type="button" aria-label="${n} 星" aria-pressed="${n === Number(val)}" class="${n <= val ? 'lit' : ''}" data-value="${n}" ${ro}
          onclick="amisChoose(this,${preview})">★</button>`).join('')}<output>${h(val || 0)} / 5</output></div>`,'acRating');
    case 'button-group-select':
      return control(`<div class="acSegment">${opts.map(choose).join('')}</div>`);
    case 'input-date':
    case 'input-time':
      return control(`<input type="${type.slice(6)}" aria-label="${h(b.label)}" ${field} ${ro} value="${h(val)}" oninput="${change('this.value')}">`);
    case 'input-date-range':
      return control(`<div class="acPair">${['开始日期','结束日期'].map((title,i) =>
        `<input type="date" aria-label="${title}" value="${h(list[i])}" ${ro} onchange="changeAmisDates(this,${preview})">`).join('')}</div>`);
    case 'input-color':
      return control(`<div class="acRange"><input type="color" aria-label="${h(b.label)}" ${field} ${ro} value="${h(val)}"
        oninput="this.nextElementSibling.textContent=this.value;${change('this.value')}"><output>${h(val)}</output></div>`);
    case 'input-password':
      // Keep only a masked marker in the demo receipt, including its completion summary.
      return control(`<input type="password" autocomplete="new-password" aria-label="${h(b.label)}" ${field} ${ro}
        value="${val ? '••••••' : ''}" placeholder="${hint}" oninput="${change("this.value?'••••••':''")}">`);
    case 'input-file':
    case 'input-image':
    case 'input-tag': {
      const add = `editAmisToken(this,-1,${preview})`;
      return control(`<div class="acTokens" ${fieldGroup} data-kind="${type}">
        <div class="acTokenList">${amisTokenList(type,list,preview,ro)}</div>
        ${type === 'input-tag' ? `<div class="acInline"><input aria-label="输入标签" placeholder="${hint}" ${ro}
          onkeydown="if(event.key==='Enter' && !event.isComposing){event.preventDefault();${add}}">
          <button type="button" class="btn sm" ${ro} onclick="${add}">${ico('Plus',14)}添加</button></div>` :
          `<button type="button" class="acUpload" ${ro} onclick="${add}">${ico(type === 'input-file' ? 'ArrowUp' : 'Camera',18)}${hint || '添加模拟文件'}</button>`}
      </div>`);
    }
  }
}

function amisPosition(value, total) {
  return Math.min(Math.max(1, Math.trunc(Number(value)) || 1), Math.max(1,total));
}

function renderAmisPages(current,total) {
  const start = Math.max(1, Math.min(total - 2, current - 1));
  const button = (n, label, aria) => `<button type="button" aria-label="${aria}" data-page="${n}"
    ${n === current ? 'aria-current="page"' : ''} ${n < 1 || n > total ? 'disabled' : ''}
    onclick="setAmisPageNumber(this)">${label}</button>`;
  const numbers = Array.from({length:Math.min(3,total)}, (_,i) => button(start+i,start+i,`第 ${start+i} 页`));
  return button(current-1,ico('ChevronLeft',14),'上一页') + numbers.join('') +
    button(current+1,ico('ChevronRight',14),'下一页') + `<small>共 ${total} 页</small>`;
}

function setAmisPageNumber(button) {
  const root = button.closest('.acPagination');
  const next = Number(button.dataset.page);
  root.dataset.current = next;
  root.innerHTML = renderAmisPages(next, Number(root.dataset.total));
  root.querySelector('[aria-current]').focus({preventScroll:true});
}

function searchAmisItems(el) {
  const root = el.closest('.acSearch');
  const query = root.querySelector('input').value.trim().toLowerCase();
  const found = JSON.parse(root.dataset.items).filter(s => s.toLowerCase().includes(query));
  root.querySelector('output').textContent = found.length ? found.join(' · ') : '没有匹配的记录';
}

function runAmisButton(button, preview) {
  const { action, message } = button.dataset;
  if (action === 'submit') return preview ? previewWorkbenchAction('submit') : submitCurrentWorkbenchStep();
  if (action === 'dialog') return modal(h(button.textContent), `<p>${h(message)}</p>`,confirmBtn('确定','closeLayer()'));
  toast(message || `已执行「${button.textContent.trim()}」`);
}

function renderAmisAction(b, ctx, val) {
  const {type, label, items = []} = b;
  const preview = !!ctx.previewOnly;
  const button = (text, level, action = 'toast', message = '', icon = '') => `<button type="button"
    class="btn sm ${level === 'danger' ? 'reject' : h(level || '')}" data-action="${h(action)}" data-message="${h(message)}"
    onclick="runAmisButton(this,${preview})">${icon ? ico(icon,14) : ''}${h(text)}</button>`;
  switch (type) {
    case 'button':
    case 'action-dialog':
      return `<div class="acButtons">${button(label,b.buttonLevel,type === 'action-dialog' ? 'dialog' : b.action,
        type === 'action-dialog' ? b.text : b.message, type === 'action-dialog' ? 'PanelsTopLeft' : '')}</div>`;
    case 'button-group':
    case 'button-toolbar': {
      const toolbar = type === 'button-toolbar';
      return `<div class="acButtons ${toolbar ? 'acToolbar' : ''}" role="group" aria-label="${h(label)}">
        ${items.map((s,i) => button(s, i === items.length-1 ? b.buttonLevel : 'default','toast','',
          toolbar ? ['RefreshCw','Download','FileText'][i%3] : '')).join('')}</div>`;
    }
    case 'nav':
    case 'breadcrumb': {
      const path = type === 'breadcrumb';
      const current = amisPosition(path ? items.length : b.active,items.length);
      return `<nav class="${path ? 'acBreadcrumb' : 'acNav'} ${b.orientation === 'vertical' ? 'vertical' : ''}" aria-label="${h(label)}">
        ${items.map((s,i) => `${path && i ? ico('ChevronRight',13) : ''}<button type="button" ${i+1 === current ? 'aria-current="page"' : ''}
          onclick="this.parentElement.querySelector('[aria-current]')?.removeAttribute('aria-current');this.setAttribute('aria-current','page')">${h(s)}</button>`).join('')}</nav>`;
    }
    case 'pagination': {
      const total = Math.max(1,Math.trunc(Number(b.max)) || 1), current = amisPosition(b.active,total);
      return `<nav class="acPagination" aria-label="分页" data-total="${total}" data-current="${current}">${renderAmisPages(current,total)}</nav>`;
    }
    case 'search-box':
      return `<div class="acSearch" data-items="${h(JSON.stringify(items))}"><div class="acInline"><input type="search"
        aria-label="${h(label)}" data-amis-field="${h(b.name)}" placeholder="${h(b.placeholder)}" value="${h(val)}" ${b.readOnly ? 'readonly' : ''}
        oninput="writeAmisInput(this,this.value,${preview})" onkeydown="if(event.key==='Enter' && !event.isComposing)searchAmisItems(this)">
        <button type="button" class="btn primary sm" onclick="searchAmisItems(this)">${ico('Search',14)}查询</button></div><output></output></div>`;
    case 'link': {
      const url = b.binding && val !== '' ? String(val) : interpolateAmisText(b.url, ctx.formValues, ctx.page, ctx);
      const external = /^https?:\/\/[^\s]+$/i.test(url);
      const href = external || /^(?:#|\/(?![\\/])|\.\.?\/)/.test(url) ? url : '#';
      return `<a class="acLink" href="${h(href)}" ${external ? 'target="_blank" rel="noopener noreferrer"' :
        `data-action="dialog" data-message="${h(b.text || url)}" onclick="event.preventDefault();runAmisButton(this,${preview})"`}>${h(label)}${ico('ExternalLink',14)}</a>`;
    }
  }
}

function amisPhoto(index, caption) {
  const frame = Number(index) % 4;
  return `<span role="img" aria-label="${h(caption)}" class="camTile acPhoto ${frame >= 2 ? 'steel' : 'concrete'} ${frame % 2 ? 'rear' : ''}">
    <span class="photo"></span></span>`;
}

function amisImageSource(value) {
  if (typeof value !== 'string') return '';
  const src = value.trim();
  if (!src || src.includes('${')) return '';
  if (resolveLibraCameraToken(src) || /^(?:https?:\/\/[^\s/]+|data:image\/)/i.test(src)) return src;
  if (/^[a-z][\w+.-]*:/i.test(src) || /[\x00-\x1f\\]/.test(src)) return '';
  return /^(?:\.{0,2}\/|[^/?#]+\/)|\.(?:png|jpe?g|webp|gif|svg|avif)(?:[?#]|$)/i.test(src) ? src : '';
}

function renderAmisImageEmpty(imgHeight, rawExpr, failed = false) {
  return `<span class="acImgEmpty" style="height:${imgHeight}px">
    ${failed ? ico('TriangleAlert',22) : ico('Images',22)}
    <strong>${failed ? '图片加载失败 · 已安全降级' : '未解析到图片地址'}</strong>
    ${rawExpr ? `<code>${h(amisValueSample(rawExpr))}</code>` : ''}
  </span>`;
}

function renderAmisCameraMedia(camera, thumbMode) {
  // The embedded image is a 2 × 2 sprite. Fit a single quadrant without stretching or exposing its neighbours.
  const { camKey, rear, label } = camera;
  const fit = thumbMode === 'contain'
    ? 'inset:50% auto auto 50%;transform:translate(-50%,-50%);width:min(100%,177.68cqh);aspect-ratio:1672/941'
    : `background-size:max(200%,355.37cqh) max(200%,112.56cqw);background-position:calc(${rear ? '75% -' : '25% +'} 25cqw) calc(${camKey === 'steel' ? '75% -' : '25% +'} 25cqh)`;
  return `<span role="img" aria-label="${h(label)}" class="camTile ${camKey}${rear ? ' rear' : ''}" style="height:100%;container-type:size">
    <span class="photo" style="${fit}"></span></span>`;
}

function renderAmisImageMedia(resolvedSrc, fallbackSrc, {
  captionText = '', thumbMode = 'cover', imgHeight = 196, enlargeAble = true, design = false, rawExpr = '', fallbackText = '兜底图'
} = {}) {
  const primary = amisImageSource(resolvedSrc);
  const fallback = amisImageSource(fallbackSrc);
  const src = primary || fallback;
  if (!src) return renderAmisImageEmpty(imgHeight, rawExpr);
  const camera = resolveLibraCameraToken(src);
  const zoom = enlargeAble && !design;
  const tagName = zoom ? 'button' : 'span';
  const action = zoom ? `type="button" aria-label="放大查看${h(captionText)}"
    onclick="openAmisImageLightbox(this.dataset.resolvedSrc,this.dataset.caption,this.dataset.sourceExpr)"` : '';
  const media = camera ? renderAmisCameraMedia(camera, thumbMode) :
    `<img class="acImgReal" src="${h(src)}" alt="${h(captionText)}" style="object-fit:${thumbMode};height:${imgHeight}px"
      data-fallback-src="${h(primary && fallback !== primary ? fallback : '')}" onerror="handleAmisImgError(this)">`;
  return `<${tagName} class="acImgFrame${camera ? ' libraCam' : ''}" style="height:${imgHeight}px"
    data-resolved-src="${h(src)}" data-caption="${h(captionText)}" data-source-expr="${h(rawExpr)}" ${action}>
    ${media}${!primary ? `<span class="acImgFallback">${h(fallbackText)}</span>` : ''}
    ${zoom ? `<span class="acImgZoom">${ico('Maximize2',13)}点击放大</span>` : ''}
  </${tagName}>`;
}

function handleAmisImgError(imgEl) {
  const frame = imgEl.closest('.acImgFrame');
  const imgHeight = parseFloat(imgEl.style.height) || 196;
  const rawExpr = frame?.dataset.sourceExpr;
  const fallback = amisImageSource(imgEl.dataset.fallbackSrc);
  if (fallback && !imgEl.dataset.fallbackTried) {
    imgEl.dataset.fallbackTried = '1';
    if (resolveLibraCameraToken(fallback)) {
      (frame || imgEl).outerHTML = renderAmisImageMedia('', fallback, {
        imgHeight, rawExpr, thumbMode: imgEl.style.objectFit, captionText: imgEl.alt,
        enlargeAble: frame?.tagName === 'BUTTON', fallbackText: '已降级为兜底图'
      });
    } else {
      if (frame) frame.dataset.resolvedSrc = fallback;
      imgEl.insertAdjacentHTML('afterend', '<span class="acImgFallback">已降级为兜底图</span>');
      imgEl.src = fallback;
    }
    return;
  }
  (frame || imgEl).outerHTML = renderAmisImageEmpty(imgHeight, rawExpr, true);
}

function openAmisImageLightbox(src, caption, sourceExpr) {
  const media = renderAmisImageMedia(src, '', {
    captionText: caption, rawExpr: sourceExpr, thumbMode: 'contain', imgHeight: Math.min(540, Math.round(window.innerHeight * .62)),
    enlargeAble: false
  });
  openModal('查看图片', `<figure class="acImgLightbox">${media}
    <figcaption>${h(caption)} <code class="acImgSource">${h(amisValueSample(sourceExpr || src))}</code></figcaption>
  </figure>`, '<button type="button" class="btn primary" onclick="closeLayer()">关闭</button>', true);
}

function turnAmisSlide(el, delta) {
  const root = el.closest('.acCarousel');
  const slides = [...root.querySelectorAll('figure')];
  const next = (Number(root.dataset.slide) + delta + slides.length) % slides.length;
  root.dataset.slide = next;
  slides.forEach((slide,i) => slide.hidden = i !== next);
  root.querySelector('output').textContent = `${next + 1} / ${slides.length}`;
}

function amisTime(seconds) {
  return [Math.floor(seconds/60), seconds%60].map(t => String(t).padStart(2,'0')).join(':');
}

// Local rehearsal controls. The prototype does not fetch external recordings.
function toggleAmisMedia(el) {
  const player = el.closest('.acPlayer');
  const progress = player.querySelector('progress');
  const playing = el.getAttribute('aria-pressed') === 'true';
  clearInterval(player.timer);
  el.setAttribute('aria-pressed', String(!playing));
  el.setAttribute('aria-label', playing ? '播放' : '暂停');
  el.innerHTML = playing ? ico('Play',14) : 'Ⅱ';
  if (playing) return;
  if (progress.value === progress.max) progress.value = 0;
  player.timer = setInterval(() => {
    if (!player.isConnected) return clearInterval(player.timer);
    progress.value++;
    player.querySelector('output').textContent = `${amisTime(progress.value)} / ${amisTime(progress.max)}`;
    if (progress.value >= progress.max) toggleAmisMedia(el);
  },1000);
}

function renderAmisPlayer(b) {
  const duration = Math.min(3600, Math.max(1, Math.round(Number(b.duration)) || 30));
  return `<section class="acBox acPlayer">
    <div class="acTitle">${h(b.label)}<small>模拟播放</small></div>
    ${b.type === 'video' ? amisPhoto(b.imageIndex,b.label) : ''}
    <div class="acInline"><button type="button" class="acPlay" aria-label="播放" aria-pressed="false" onclick="toggleAmisMedia(this)">${ico('Play',14)}</button>
      <progress aria-label="播放进度" max="${duration}" value="0"></progress><output>00:00 / ${amisTime(duration)}</output></div>
  </section>`;
}

// Component item strings use one line per row, with | separating cells.
function amisCells(row) {
  return row.split('|').map(cell => cell.trim());
}

function renderAmisChart(b) {
  const data = (b.items || []).map(row => {
    const [label,amount] = amisCells(row);
    const n = Number(amount);
    return { label, value: Number.isFinite(n) ? Math.max(0,n) : 0 };
  });
  if (!data.length) return '<div class="acBox">暂无图表数据</div>';
  const max = Math.max(1,...data.map(d => d.value));
  const step = 300 / data.length;
  const points = data.map(({value},i) => [10 + step*(i + .5), 82 - 62 * value/max]);
  const names = data.map(d => `${d.label} · ${d.value} ${b.unit || ''}`);
  let chart;
  if (b.chartType === 'ring') {
    const total = data.reduce((acc,d) => acc + d.value,0);
    const palette = ['#0D4F8B','#397CD9','#78A8EA','#75B9AF','#B2C1D5','#788CA6'];
    let offset = 0;
    const slices = data.map(({value},i) => {
      const arc = total ? 100 * value / total : 0;
      const ring = `<circle cx="52" cy="52" r="38" pathLength="100" fill="none" stroke="${palette[i%6]}"
        stroke-width="13" stroke-dasharray="${arc} ${100-arc}" stroke-dashoffset="${-offset}" transform="rotate(-90 52 52)"><title>${h(names[i])}</title></circle>`;
      offset += arc;
      return ring;
    }).join('');
    chart = `<div class="acRing"><svg viewBox="0 0 104 104">${slices}<text x="52" y="58" text-anchor="middle" font-weight="600" font-size="17">${h(+total.toFixed(2))}</text></svg>
      <div>${names.map((s,i) => `<span><i style="background:${palette[i%6]}"></i>${h(s)}</span>`).join('')}</div></div>`;
  } else {
    const line = b.chartType === 'line';
    const width = Math.min(27,step*.55);
    const stride = Math.ceil(data.length/8);
    chart = `<svg class="acPlot" role="img" aria-label="${h(b.label)}" viewBox="0 0 320 108">
      ${[20,51,82].map(y => `<path d="M6 ${y} H314" stroke="#DFE7F0" stroke-dasharray="3 3"/>`).join('')}
      ${line ? `<polyline points="${points.map(p => p.join(',')).join(' ')}" fill="none" stroke="#2468F2" stroke-width="2.5"/>` : ''}
      ${points.map(([x,y],i) => `<g><title>${h(names[i])}</title>
        ${line ? `<circle cx="${x}" cy="${y}" r="3.5" fill="#2468F2" stroke="white"/>` :
          `<rect x="${x-width/2}" y="${y}" width="${width}" height="${82-y}" fill="${data[i].value === max ? '#0D4F8B' : '#78A8E4'}" rx="2"/>`}
        ${i % stride ? '' : `<text x="${x}" y="${y-6}" font-size="11" text-anchor="middle">${h(data[i].value)}</text>
          <text x="${x}" y="101" font-size="11" text-anchor="middle" fill="#647487">${h(data[i].label.slice(0,5))}</text>`}</g>`).join('')}
      </svg>`;
  }
  return `<section class="acBox acChart"><div class="acTitle">${h(b.label)}<small>${h(b.unit)}</small></div>${chart}</section>`;
}

function renderAmisRecords(b, rows) {
  const cards = b.type === 'cards';
  return `<section class="acBox"><div class="acTitle">${h(b.label)}<small>${rows.length} 项</small></div>
    <div class="${cards ? 'acCards' : 'acList'}">${rows.map((row,i) => {
      const [title,meta,status] = amisCells(row);
      return `<div class="acRecord"><div><strong>${h(title)}</strong>${meta ? `<small>${h(meta)}</small>` : ''}</div>
        ${status ? tag(h(status),i%2 ? 'blue' : 'green',true) : ''}</div>`;
    }).join('')}</div></section>`;
}

function renderAmisMarkdown(text) {
  // The local Markdown subset escapes markup before applying inline emphasis.
  return String(text).split('\n').map(line => {
    const content = h(line).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>');
    if (/^#{1,4}\s/.test(line)) return `<h3>${content.replace(/^#{1,4}\s/,'')}</h3>`;
    if (/^[-*]\s/.test(line)) return `<p>• ${content.slice(2)}</p>`;
    return `<p>${content}</p>`;
  }).join('');
}

function renderAmisDisplay(b,ctx,val) {
  const {type, label, text = '', tagTone = 'cobalt', caption, items = []} = b;
  const rows = Array.isArray(val) && val.every(v => typeof v === 'string') ? val : items;
  const current = amisPosition(b.active, items.length);
  const title = `<div class="acTitle">${h(label)}</div>`;
  const interpolate = template => interpolateAmisText(template, ctx.formValues, ctx.page, ctx);
  const value = b.binding && val !== '' ? val : AMIS_TEMPLATE_TEXT_TYPES.has(type) ? interpolate(text) : text;
  switch (type) {
    case 'chart': return renderAmisChart({...b,items:rows});
    case 'cards':
    case 'list': return renderAmisRecords(b,rows);
    case 'tpl':
      return `<p class="acText">${h(b.binding ? val : value)}</p>`;
    case 'alert':
      return `<div class="amisAlert ${h(b.level || 'info')}">${ico('Info', 16)}<span>${h(value === '' ? label : value)}</span></div>`;
    case 'heading': {
      const level = ['h2','h3','h4'].includes(b.level) ? b.level : 'h3';
      return `<${level} class="acHeading">${h(value)}</${level}>`;
    }
    case 'tag':
    case 'status':
      return `<span class="acPill ${h(tagTone)}">${type === 'status' ? '<i></i>' : ''}${h(value)}</span>`;
    case 'image': {
      const rawExpr = b.src?.trim() || b.binding?.trim() || '';
      let resolvedSrc;
      if (rawExpr) resolvedSrc = resolveAmisExpr(rawExpr, ctx);
      else if (b.name) {
        resolvedSrc = Object.hasOwn(ctx.formValues || {}, b.name) ? ctx.formValues[b.name] :
          lookupAmisPath((ctx.amisRuntime || buildAmisRuntimeContext(ctx)).data, b.name);
      } else if (b.imageIndex !== undefined) {
        const camera = ['concrete/front', 'concrete/rear', 'steel/front', 'steel/rear'][Number(b.imageIndex)];
        if (camera) resolvedSrc = 'libra://camera/' + camera;
      }
      const fallbackSrc = b.defaultImage ? resolveAmisExpr(b.defaultImage, ctx) : '';
      const captionText = interpolate(caption) || label;
      const media = renderAmisImageMedia(resolvedSrc, fallbackSrc, {
        captionText, thumbMode: b.thumbMode === 'contain' ? 'contain' : 'cover',
        imgHeight: Math.min(480, Math.max(80, Number(b.imgHeight) || 196)), enlargeAble: b.enlargeAble !== false,
        design: ctx.design, rawExpr
      });
      return `<figure class="acFigure" data-amis-image="${h(b.uid)}">${media}<figcaption>${h(captionText)}</figcaption></figure>`;
    }
    case 'carousel':
      return `<div class="acCarousel" data-slide="${current-1}">${items.map((s,i) =>
        `<figure class="acFigure" ${i + 1 === current ? '' : 'hidden'}>${amisPhoto(i,s)}<figcaption>${h(s)}</figcaption></figure>`).join('')}
        ${items.length ? `<div>${iconBtn('ChevronLeft','上一张','turnAmisSlide(this,-1)')}<output>${current} / ${items.length}</output>
          ${iconBtn('ChevronRight','下一张','turnAmisSlide(this,1)')}</div>` : '<span>暂无图片</span>'}</div>`;
    case 'avatar':
      return `<div class="acAvatar"><b>${h(String(value).slice(0,1))}</b><div>${h(value)}<small>${h(caption)}</small></div></div>`;
    case 'card':
      return `<article class="acBox acCard">${title}<p>${h(value)}</p><footer>${h(interpolate(caption))}</footer></article>`;
    case 'property':
    case 'timeline':
      return `<section class="acBox">${title}<dl class="${type === 'property' ? 'acProperty' : 'acTimeline'}">${rows.map(s => {
        const [k,...v] = amisCells(s);
        return `<div><dt>${h(k)}</dt><dd>${h(v.join(' · '))}</dd></div>`;
      }).join('')}</dl></section>`;
    case 'progress': {
      const percent = Math.min(100,Math.max(0, Number(b.binding ? val : b.percent) || 0));
      return `<section class="acBox acProgress ${h(tagTone)}"><div class="acTitle">${h(label)}<strong>${percent}%</strong></div>
        <progress aria-label="${h(label)}" value="${percent}" max="100"></progress></section>`;
    }
    case 'steps':
      return `<ol class="acSteps">${items.map((s,i) => `<li class="${i+1 <= current ? 'on' : ''}" ${i+1 === current ? 'aria-current="step"' : ''}>
        <b>${i+1 < current ? ico('Check',13) : i+1}</b>${h(s)}</li>`).join('')}</ol>`;
    case 'stat-card':
      return `<section class="acBox acStat"><div class="acTitle">${h(label)}${ico('ChartNoAxesCombined',17)}</div>
        <div><strong>${h(val)}<small>${h(b.unit)}</small></strong>
        <span class="${String(b.trend).startsWith('-') ? 'negative' : ''}">同比 ${h(b.trend)}</span></div></section>`;
    case 'qrcode': return `<figure class="acQr">${amisQrSvg(String(value))}<figcaption>${h(caption)}</figcaption></figure>`;
    case 'audio':
    case 'video': return renderAmisPlayer(b);
    case 'markdown': return `<article class="acBox acMarkdown">${renderAmisMarkdown(value)}</article>`;
    case 'json-view': {
      let data = value;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch { return `<section class="acBox">${title}<pre class="acCode">${h(data)}</pre></section>`; }
      }
      return `<details class="acBox" open><summary>${h(label)}</summary><pre class="acCode">${h(JSON.stringify(data,null,2))}</pre></details>`;
    }
    case 'tooltip-wrapper': return `<span class="acTip">${h(value)}<button type="button" aria-label="${h(caption)}" title="${h(caption)}"
      onclick="toast(this.title)">${ico('CircleHelp',15)}</button></span>`;
    case 'iframe':
      return `<section class="acBox acFrame">${title}<div class="acFramePreview">${ico('PanelsTopLeft',22)}<code>${h(b.binding && val !== '' ? val : interpolate(b.url))}</code><small>内嵌页面预览 · 离线</small></div></section>`;
    case 'log':
      if (!ctx.design) amisLogTimer ??= setInterval(refreshAmisLogs,3000);
      return `<section class="acBox acLog" data-messages="${h(JSON.stringify(rows))}">
        <div class="acTitle">${h(label)}<button type="button" aria-pressed="true" onclick="toggleAmisLog(this)">暂停</button></div>
        <ol>${rows.slice(-4).map(s => `<li><time>${clockNow()}</time>${h(s)}</li>`).join('')}</ol></section>`;
    case 'custom-html': return `<section class="acBox">${title}<pre class="acCode">${h(value)}</pre></section>`;
  }
  throw Error(`不支持的页面组件：${type}`);
}

function toggleAmisLog(el) {
  const running = el.getAttribute('aria-pressed') !== 'true';
  el.setAttribute('aria-pressed',String(running));
  el.textContent = running ? '暂停' : '继续';
}

let amisLogTimer;
function refreshAmisLogs() {
  const logs = document.querySelectorAll('.aePage.preview .acLog, .wbLivePage .acLog');
  if (!logs.length) {
    clearInterval(amisLogTimer);
    amisLogTimer = null;
    return;
  }
  for (const log of logs) {
    if (!log.querySelector('[aria-pressed="true"]')) continue;
    const items = JSON.parse(log.dataset.messages);
    if (!items.length) continue;
    const list = log.querySelector('ol');
    const i = Number(log.dataset.index || 0);
    list.insertAdjacentHTML('beforeend',`<li><time>${clockNow()}</time>${h(items[i])}</li>`);
    log.dataset.index = (i+1)%items.length;
    if (list.children.length > 4) list.firstElementChild.remove();
  }
}

// Small, offline QR encoder for workbench identifiers. Versions 1–4, level L,
// use a single Reed–Solomon block and the same byte-mode length header.
function amisQrSvg(text) {
  const bytes = new TextEncoder().encode(text);
  const sizes = [[19,7],[34,10],[55,15],[80,20]];
  const index = sizes.findIndex(([count]) => bytes.length <= count-2);
  if (index < 0) return '<span>二维码内容最多 78 个 UTF-8 字节</span>';
  const [count,ecc] = sizes[index];
  const binary = n => n.toString(2).padStart(8,'0');
  const bits = '0100' + binary(bytes.length) + Array.from(bytes,binary).join('') + '0000';
  const data = bits.match(/.{8}/g).map(word => parseInt(word,2));
  for (let i=0; data.length<count; i++) data.push(i%2 ? 0x11 : 0xec);

  const mul = (a,b) => {
    let result = 0;
    while (b) {
      if (b & 1) result ^= a;
      a = (a << 1) ^ (a & 128 ? 0x11d : 0);
      b >>= 1;
    }
    return result;
  };
  let polynomial = [1], root = 1;
  for (let i=0;i<ecc;i++) {
    polynomial = [...polynomial,0].map((c,j) => c ^ mul(polynomial[j-1] || 0,root));
    root = mul(root,2);
  }
  const remainder = data.concat(Array(ecc).fill(0));
  for (let i=0;i<count;i++) {
    const lead = remainder[i];
    polynomial.forEach((c,j) => { remainder[i+j] ^= mul(c,lead); });
  }
  const payload = data.concat(remainder.slice(count)).map(binary).join('');
  const n = 21 + 4*index;
  const matrix = Array.from({length:n},() => Array(n).fill(null));
  const mark = (x,y,radius) => {
    for (let dy=-radius;dy<=radius;dy++) {
      for (let dx=-radius;dx<=radius;dx++) {
        if (!matrix[y+dy] || x+dx<0 || x+dx>=n) continue;
        const d = Math.max(Math.abs(dx),Math.abs(dy));
        matrix[y+dy][x+dx] = radius === 4 ? d !== 2 && d !== 4 : d !== 1;
      }
    }
  };
  mark(3,3,4); mark(n-4,3,4); mark(3,n-4,4);
  if (index) mark(n-7,n-7,2);
  for (let i=8;i<n-8;i++) matrix[6][i] = matrix[i][6] = i%2 === 0;
  // Both copies of the fixed L / mask 0 format information.
  for (let i=0;i<15;i++) {
    const bit = (0x77c4 >> i) & 1;
    if (i<8) matrix[i<6 ? i : i+1][8] = matrix[8][n-1-i] = bit;
    else matrix[8][i===8 ? 7 : 14-i] = matrix[n-15+i][8] = bit;
  }
  matrix[n-8][8] = true;
  let offset = 0;
  for (let col=n-1, up=true;col>0;col-=2,up=!up) {
    if (col === 6) col--;
    for (let row=0;row<n;row++) {
      const y = up ? n-1-row : row;
      for (const x of [col,col-1]) {
        if (matrix[y][x] === null) matrix[y][x] = (payload[offset++] === '1') !== ((y+x)%2 === 0);
      }
    }
  }
  const d = matrix.map((row,y) => row.map((on,x) => on ? `M${x+4} ${y+4}h1v1h-1z` : '').join('')).join('');
  return `<svg role="img" aria-label="${h(text)}" viewBox="0 0 ${n+8} ${n+8}" shape-rendering="crispEdges"><path d="${d}" fill="currentColor"/></svg>`;
}

function renderAmisFieldHtml(block, ctx) {
  if (block.source === 'plugin') return renderPluginWidgetHtml(block, ctx);
  if (block.slots) return renderAmisContainer(block, ctx);
  if (block.type === 'wb:ribbon') {
    const actions = renderWorkbenchActions(getRibbonActions(ctx.wb), ctx);
    return `<div class="wbStandaloneRibbon">${renderWorkbenchPart('ribbon',ctx)}
      ${actions ? `<div class="wbTools">${actions}</div>` : ''}</div>`;
  }
  if (block.type.startsWith('wb:')) return renderWorkbenchPart(block.type.slice(3), ctx);
  if (block.type === 'image') return renderAmisDisplay(block, ctx);
  const val = amisFieldValue(block, ctx.formValues || {}, ctx.page, ctx);
  const fieldId = `data-amis-field="${h(block.name)}"`;
  const ro = block.readOnly ? 'readonly disabled' : '';
  const hint = ctx.page?.showHint === false ? '' : h(block.placeholder || '');
  const label = `${h(block.label)}${block.required ? '<em class="req">*</em>' : ''}`;
  const change = expr => `writeAmisInput(this, ${expr}, ${!!ctx.previewOnly})`;
  const opts = (block.options || []).map(o => typeof o === 'object' && o ? o : { label: o, value: o });
  const wrap = html => `<label class="field"><span>${label}</span>${html}</label>`;

  switch (block.type) {
    case 'divider':
      return `<div class="amisDivider"><span>${label}</span></div>`;
    case 'checkbox':
      return `<label class="checkBanner ${val ? 'checked' : ''}" style="margin-top:0"><input type="checkbox" ${fieldId} ${val ? 'checked' : ''} ${ro} onchange="${change('this.checked')}"><span>${label}</span></label>`;
    case 'input-number':
      return wrap(`<div class="inputUnit"><input type="number" step="any" ${fieldId} value="${h(val)}" placeholder="${hint}" ${ro} oninput="${change("this.value===''?'':Number(this.value)")}">${block.unit ? `<em>${h(block.unit)}</em>` : ''}</div>`);
    case 'select':
      return wrap(`<select ${fieldId} ${ro} onchange="${change('this.value')}"><option value="">${hint || '请选择'}</option>${opts.map(o => `<option value="${h(o.value)}" ${String(o.value) === String(val) ? 'selected' : ''}>${h(o.label)}</option>`).join('')}</select>`);
    case 'checkboxes':
    case 'radios': {
      const multi = block.type === 'checkboxes';
      const selected = multi && Array.isArray(val) ? val : [val];
      return `<div class="field"><span>${label}</span><div class="row radioGroup">${opts.map(o =>
        `<label class="radioOpt"><input type="${multi ? 'checkbox' : 'radio'}" name="rad_${h(block.uid)}" ${fieldId} value="${h(o.value)}"
          ${selected.map(String).includes(String(o.value)) ? 'checked' : ''} ${ro}
          onchange="${change(multi ? "[...this.closest('.radioGroup').querySelectorAll(':checked')].map(el=>el.value)" : 'this.value')}"><span>${h(o.label)}</span></label>`).join('')}</div></div>`;
    }
    case 'textarea':
      return wrap(`<textarea ${fieldId} placeholder="${hint}" ${ro} oninput="${change('this.value')}">${h(val)}</textarea>`);
    case 'input-datetime':
      return wrap(`<input type="datetime-local" ${fieldId} value="${h(String(val).replace(' ', 'T'))}" ${ro} oninput="${change('this.value')}">`);
    case 'crud':
    case 'table':
      return renderAmisTable(block, ctx, val);
    case 'input-text':
      return wrap(`<input type="text" ${fieldId} value="${h(val)}" placeholder="${hint}" ${ro} oninput="${change('this.value')}">`);
  }
  if (AMIS_SYSTEM_GROUPS['表单项'].some(([type]) => type === block.type)) {
    return renderAmisControl(block,ctx,val,label,hint,ro,opts);
  }
  if (AMIS_SYSTEM_GROUPS['功能'].some(([type]) => type === block.type)) return renderAmisAction(block,ctx,val);
  return renderAmisDisplay(block,ctx,val);
}

function renderAmisTable(b, ctx, value) {
  const rows = Array.isArray(value) ? value : ['外观与规格', '随车凭证'];
  const editable = b.type === 'crud' && !b.readOnly;
  const controls = (i, remove) => `data-field="${h(b.name)}" onclick="editAmisRow(this,${i},${remove},${!!ctx.previewOnly})"`;
  return `<div class="amisMiniTable"><div class="row between"><strong>${h(b.label)}</strong>
    ${editable ? `<button class="btn sm" ${controls(-1, false)}>新增</button>` : ''}</div>
    <table><thead><tr><th>核验项</th><th>结果</th></tr></thead><tbody>${rows.map((r,i) => `<tr>
      <td>${editable ? `<input value="${h(r)}" data-field="${h(b.name)}" onchange="editAmisRow(this,${i},false,${!!ctx.previewOnly})">` : h(r)}</td>
      <td>${editable ? `<button class="cellLink" ${controls(i, true)}>删除</button>` : tag('待确认', 'blue')}</td></tr>`).join('')}</tbody></table></div>`;
}

function editAmisRow(el, index, remove, preview) {
  const rows = [...el.closest('.amisMiniTable').querySelectorAll('input')].map(i => i.value);
  if (index < 0) rows.push('');
  if (remove) rows.splice(index, 1);
  writeAmisInput(el, rows, preview);
  if (remove || index < 0) render();
}

function renderChainExtrasHtml(chain, ctx) {
  if (!chain?.items?.length) return '';
  const items = flattenChainItems(chain.items);
  const fv = ctx.formValues || {};
  return items.map(it => {
    if (it.compId === 'cmp_hint_note') {
      return `<div class="amisAlert info">${ico('Info', 16)}<span>${h(it.params?.text || '请核对现场作业信息')}</span></div>`;
    }
    if (it.compId === 'cmp_extra_confirm') {
      const fKey = 'confirm_' + it.uid;
      const checked = Boolean(fv[fKey]);
      return `<label class="amisCheck row extraConfirm"><input type="checkbox" data-amis-field="${h(fKey)}" ${checked ? 'checked' : ''} onchange="writeAmisInput(this, this.checked, ${!!ctx.previewOnly})"><span>${h(it.params?.text || '我已核对并确认')}<em class="req">*</em></span></label>`;
    }
    return '';
  }).join('');
}

function amisAppearance(b) {
  const style = b.style || {};
  return h([style.padding && 'pad-' + style.padding, style.surface && 'surface-' + style.surface,
    style.border && 'border-' + style.border, b.className].filter(Boolean).join(' '));
}

function renderAmisBlocks(blocks, ctx) {
  if (!blocks?.length) return '';
  return `<div class="amisGrid">${blocks.map(b => {
    const width = ['half','third'].includes(b.width) ? b.width : 'full';
    const html = renderAmisFieldHtml(b, ctx);
    const deps = !ctx.design && amisDisplayDependencies(b);
    const content = `<div class="amisBlockInner ${amisAppearance(b)}" data-type="${h(b.type)}"${deps ? ` data-amis-deps="${h(deps)}"` : ''}>${html}
      ${b.validationHint && ctx.page.showHint !== false ? `<small class="cellSub">${h(b.validationHint)}</small>` : ''}</div>`;
    return ctx.design ? renderAmisEditBlock(b, content, width) :
      `<div class="amisCell ${width}" data-block="${h(b.uid)}">${content}</div>`;
  }).join('')}</div>`;
}

// Keep the rest of a long workbench mounted when a wizard changes steps.
function changeAmisWizard(el, destination) {
  const wizard = el.closest('.acWizard');
  const id = wizard.closest('[data-block]').dataset.block;
  const slots = wizard.querySelectorAll(':scope > .amisSlot');
  const index = typeof destination === 'number' ? destination :
    (state.amisSlots[id] || 0) + (destination === 'next' ? 1 : -1);
  if (!slots[index]) return;
  if (wizard.closest('.aePage.design')) return selectAmisSlot(id,index);
  state.amisSlots[id] = index;
  slots.forEach((slot,i) => { slot.hidden = i !== index; });
  wizard.querySelectorAll(':scope > .acWizardSteps button').forEach((button,i) =>
    button.setAttribute('aria-current',index === i ? 'step' : 'false'));
  const [prev,next] = wizard.querySelectorAll(':scope > .acWizardNav button');
  prev.disabled = index === 0;
  next.disabled = index === slots.length - 1;
}

function renderAmisContainer(b, ctx) {
  const tabbed = ['tabs', 'status-box', 'wizard'].includes(b.type);
  const current = Math.min(state.amisSlots[b.uid] || 0, b.slots.length - 1);
  const title = h(b.panelTitle || b.label);
  const children = b.slots.map((slot, index) => {
    const selected = ctx.design && state.selectedAmisBlockUid === b.uid && index === current;
    const pick = ctx.design ? `onclick="event.stopPropagation(); selectAmisSlot('${b.uid}',${index})"` : '';
    return `<div class="amisSlot ${selected ? 'activeSlot' : ''}" ${pick} ${tabbed && index !== current ? 'hidden' : ''}>
      ${renderAmisBlocks(slot.blocks, ctx) || (ctx.design ? `<div class="aePlaceholder">${h(slot.title)} · 选择后添加组件</div>` : '')}
    </div>`;
  }).join('');
  if (b.type === 'wizard') {
    const go = target => `event.stopPropagation();changeAmisWizard(this,${target})`;
    return `<section class="amisPanel acWizard"><div class="acWizardSteps">
      ${b.slots.map((slot,i) => `<button type="button" aria-current="${current === i ? 'step' : 'false'}" onclick="${go(i)}">
        <b>${i + 1}</b>${h(slot.title)}</button>`).join('')}</div>${children}
      <div class="acWizardNav">
        <button type="button" class="btn sm" ${!current ? 'disabled' : ''} onclick="${go("'prev'")}">上一步</button>
        <button type="button" class="btn sm primary" ${current === b.slots.length - 1 ? 'disabled' : ''} onclick="${go("'next'")}">下一步</button>
      </div></section>`;
  }
  if (tabbed) {
    return `<div class="amisTabs"><div class="amisTabNav">${b.slots.map((s,i) =>
      `<button type="button" class="${i === current ? 'active' : ''}" onclick="event.stopPropagation();selectAmisSlot('${b.uid}',${i},${!!ctx.design})">${h(s.title)}</button>`).join('')}</div>${children}</div>`;
  }
  if (b.type === 'collapse') return `<details class="amisPanel" open><summary>${title}</summary>${children}</details>`;
  if (b.type === 'panel' || b.type === 'form-group') return `<section class="amisPanel"><h3>${title}</h3>${children}</section>`;
  if (b.type === 'grid-2') return `<div class="amisColumns" style="--columns:${b.slots.length}">${children}</div>`;
  const badge = ctx.design && b.type === 'affix-container' ? `<span class="acPin">${ico('MapPin',12)}吸附</span>` : '';
  return `<div class="amisContainer kind-${h(b.type)}">${badge}${children}</div>`;
}

function renderAmisPageGrid(page, ctx) {
  const blocks = renderAmisBlocks(page?.blocks, { ...ctx, page });
  const extras = ctx.chain ? renderChainExtrasHtml(ctx.chain, ctx) : '';
  const twoCol = page?.workbench?.layout === 'two-col';
  return `<div class="wbCustomCanvas ${twoCol ? 'wbTwoCol' : ''}">${blocks}
    ${!blocks && !extras && ctx.design ? '<div class="aePlaceholder">页面内容</div>' : ''}
    ${extras ? `<div class="chainExtras">${extras}</div>` : ''}</div>`;
}

function renderWorkbenchActions(keys, ctx) {
  const { wb, previewOnly, liveReceipt: rec } = ctx;
  const actions = {
    queue: ['Truck', "toggleClerkSheet('queue')"],
    detail: ['FileText', "toggleClerkSheet('detail')"],
    capture: ['Camera', 'capturePhoto()'],
    exception: ['TriangleAlert', 'openExceptionModal()'],
    submit: ['', 'submitCurrentWorkbenchStep()']
  };
  return keys.map(key => {
    const [icon, live] = actions[key];
    const label = key === 'submit' ? wb.primaryLabel : WB_ACTIONS[key];
    const count = key === 'queue' ? ctx.cars.length : key === 'capture' ? rec?.captures : null;
    const action = previewOnly ? `previewWorkbenchAction('${key}')` : live;
    return `<button type="button" class="btn ${key === 'submit' ? 'primary' : 'sm'}" data-wb-action="${key}" onclick="${action}">
      ${icon ? ico(icon, 14) : ''}${h(label)}${count != null ? ` (${count})` : ''}</button>`;
  }).join('');
}

function renderWorkbenchPart(part, ctx) {
  const { wb, tpl, liveProject: prj, liveOrder: ord, liveReceipt: rec, liveMaterial: mat, cars, steps, step } = ctx;
  if (part === 'ribbon') {
    const sample = getOrderOrDefault(tpl?.orderKey);
    const data = {
      project: prj?.shortName || '未选择项目', order: ord?.id || sample.code || '待关联订单',
      material: mat?.name || sample.name || '待关联物料', sitePart: ord?.sitePart || sample.note || '待指定部位',
      remaining: mat && ord ? `${fmt(getOrderRemaining(ord), mat.precision)} / ${fmt(ord.plannedQty, mat.precision)} ${mat.unit}` : '建单后实时核算'
    };
    return `<div class="wbOrderSpecs"><span class="plateTag">${h(rec?.plate || cars[0]?.plate || '待登记车牌')}</span>
      ${wb.ribbonFields.filter(k => Object.hasOwn(data, k)).map(k => `<div class="wbOrderSpecItem">
        <span>${RIBBON_FIELD_OPTIONS[k]}</span><strong>${h(data[k])}</strong></div>`).join('')}</div>`;
  }
  if (part === 'queue') {
    return `<section class="wbMountedQueue"><h3>${ico('Truck', 15)} 在场车辆队列 (${cars.length})</h3>${cars.map(car =>
      `<button type="button" class="queueRow ${rec?.id === car.id ? 'on' : ''}" onclick="${ctx.previewOnly ? `previewWorkbenchAction('queue')` : `openReceiptInWorkbench('${car.id}')`}">
        <strong>${h(car.plate)}</strong><small>${h(getWorkbenchSteps(getReceiptTemplate(car))[car.step]?.label)}</small></button>`).join('') ||
        '<span class="cellSub">暂无在场车辆</span>'}</section>`;
  }
  if (part === 'steps') {
    return `<ol class="wbSteps" style="--step-count:${Math.max(1, Math.min(steps.length, 6))}">${steps.map((s, i) =>
      `<li class="${i < step ? 'past' : i === step ? 'now' : ''}"><b>${i < step ? ico('Check', 12) : i + 1}</b>${h(s.label)}</li>`).join('')}</ol>`;
  }
  if (part === 'dock') {
    const left = [wb.showExceptionBtn && 'exception', wb.showCaptureBtn && 'capture'].filter(Boolean);
    return `<div class="wbActionRow"><div>${renderWorkbenchActions(left, ctx)}</div>${renderWorkbenchActions(['submit'], ctx)}</div>`;
  }
  return '';
}

function renderEmptyAmisPage(pg, tpl, design, canOpenDesigner) {
  if (design) {
    return `<section class="aeEmptyPage">
      <h2>空白页面画布</h2>
      <div class="aeEmptyActions" onclick="event.stopPropagation()">
        ${btn('选择左侧组件', "setAmisTab('amisLeftTab','components')", 'Blocks', 'link')}
        ${btn(pg.blocks?.length ? '恢复内容区' : '添加空白内容区', "setAmisRegion('body',true)", 'Plus', 'link')}
      </div>
    </section>`;
  }
  return `<section class="aeEmptyPage liveEmpty">
    <span class="aeEmptyMark">${ico('PanelsTopLeft',32)}</span><h2>当前工作台页面尚未配置组件</h2>
    ${canOpenDesigner ? btn('前往页面设计器', `openPageDesignerForReceipt('${tpl.key}', '${pg.id}')`, 'Pencil', 'secondary') : ''}
  </section>`;
}

function renderAmisWorkbench(pg, context) {
  const regions = getPageRegions(pg);
  const wb = getPageWorkbenchConfig(pg, context.node);
  const { tpl, design, previewOnly, liveProject, liveReceipt } = context;
  const aside = regions.aside && (design || pg.asideBlocks?.length);
  const member = getCurrentMember();
  const canEdit = member?.sysRole === '管理员' || member?.grants?.includes('平台编排');
  // An empty body is an insertion target only in the designer.
  const body = regions.body && (design || pg.blocks?.length || renderChainExtrasHtml(context.chain, context));
  if (!aside && !regions.header && !regions.toolbar && !wb.showStepBar && !body && !wb.showDock) {
    return renderEmptyAmisPage(pg, tpl, design, !previewOnly && canEdit);
  }
  const steps = getWorkbenchSteps(tpl);
  const ctx = { ...context, page: pg, wb, steps, cars: liveProject ? getActiveReceipts(liveProject.id) : [],
    step: liveReceipt?.step ?? Math.max(0, steps.findIndex(n => n.pageId === pg.id)) };
  // Use the same preview vehicle in the ribbon, plugin cameras and expression picker.
  // The selected draft node and preview form remain independent of its live workflow.
  if (previewOnly && !liveReceipt && ctx.cars.length) {
    ctx.liveReceipt = ctx.cars[0];
    ctx.liveOrder = getOrder(ctx.liveReceipt.orderId);
    ctx.liveMaterial = getMaterial(ctx.liveOrder?.materialId);
    ctx.liveContract = getContract(ctx.liveOrder?.contractId);
  }
  // Reuse one evaluation of the bound chain and offline documents for this render, including nested slots.
  ctx.amisRuntime = buildAmisRuntimeContext(ctx);
  ctx.gateway = ctx.amisRuntime.gateway;
  const region = (key, html) => design ? renderAmisRegion(key, html) : html;
  const version = !previewOnly ? `<span class="tag cobalt">${ico('PanelsTopLeft', 12)}${h(tpl.name)} V${tpl.version}</span>
    ${canEdit ? `<button type="button" class="btn sm ghost" onclick="openPageDesignerForReceipt('${tpl.key}', '${pg.id}')">${ico('Pencil', 13)}定制此页</button>` : ''}` : '';
  const header = `<div class="wbPageTitle"><h2>${h(pg.name)}</h2>${version}</div>
    ${pg.subTitle ? `<p class="wbSubTitle">${h(pg.subTitle)}</p>` : ''}
    ${wb.showRibbon ? renderWorkbenchPart('ribbon', ctx) : ''}`;
  const toolbar = renderWorkbenchActions(getToolbarActions(pg), ctx);
  const asideContent = aside && (renderAmisBlocks(pg.asideBlocks, ctx) || '<div class="aePlaceholder">边栏内容</div>');
  return `<div class="wbPageLayout ${pg.h5Stack === false ? '' : 'stackH5'} ${amisAppearance(pg)} ${pg.width === 'half' ? 'half' : pg.width === 'third' ? 'third' : ''}" style="--aside-width:${pg.asideWidth || 220}px">
    ${aside ? `<aside class="wbPageAside ${pg.asideFixed ? 'isFixed' : ''} ${pg.asideResizable ? 'canResize' : ''}">${region('aside', asideContent)}</aside>` : ''}
    <div class="wbPageMain">
      ${regions.header || regions.toolbar ? `<header class="wbPageTop">
        ${regions.header ? `<div class="wbPageHeader">${region('header', header)}</div>` : ''}
        ${regions.toolbar ? `<div class="wbPageToolbar">${region('toolbar', `<div class="wbTools">${toolbar}</div>`)}</div>` : ''}
      </header>` : ''}
      ${wb.showStepBar ? region('steps', renderWorkbenchPart('steps', ctx)) : ''}
      ${regions.body ? `<div class="wbPageBody">${region('body', renderAmisPageGrid(pg, ctx))}</div>` : ''}
      ${wb.showDock ? `<footer class="wbPageDock">${region('dock', renderWorkbenchPart('dock', ctx))}</footer>` : ''}
    </div>
  </div>`;
}
