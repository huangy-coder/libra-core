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
  if (orderKey && ORDERS[orderKey]) return ORDERS[orderKey];
  return {
    key: null,
    name: '独立作业物资',
    spec: '按模板字段记录',
    vendor: '无外部采购订单',
    unit: 't',
    price: 0,
    note: '现场自定义作业',
    code: '无供货依据',
    sourceSys: '独立作业模板',
    planned: 0,
    base: 0,
    qty: 15.3,
    gross: 28500,
    tare: 13200,
    precision: 2
  };
}

// ---------- Template Capability Introspection ----------
const VEHICLE_CAPS = new Set(['cap_bind_quota', 'cap_weigh_gross', 'cap_weigh_tare', 'cap_concrete_qty', 'cap_rebar_qty', 'cap_return_count', 'cap_gate_pass', 'cap_scrap_grade']);
const WEIGH_CAPS = new Set(['cap_weigh_gross', 'cap_weigh_tare']);
const QTY_COMPS = new Set(['cmp_net_weight', 'cmp_density_calc', 'cmp_rebar_ton_calc', 'cmp_impurity_deduct', 'cmp_fixed_deduct', 'cmp_pct_deduct', 'cmp_cap_to_ship', 'cmp_tolerance_check']);

function templateNeedsVehicle(tpl) {
  if (!tpl) return false;
  if (tpl.orderKey && ORDERS[tpl.orderKey]) return true;
  if ((tpl.flow?.nodes || []).some(n => VEHICLE_CAPS.has(n.capabilityId))) return true;
  for (const pg of Object.values(tpl.pages || {})) {
    if ((pg.blocks || []).some(b => ['plugin:weigh-meter', 'plugin:quota-bar', 'plugin:calc-receipt', 'plugin:gate-pass'].includes(b.type))) {
      return true;
    }
  }
  return false;
}

function templateHasWeighing(tpl) {
  if (!tpl) return false;
  if ((tpl.flow?.nodes || []).some(n => WEIGH_CAPS.has(n.capabilityId))) return true;
  for (const pg of Object.values(tpl.pages || {})) {
    if ((pg.blocks || []).some(b => b.type === 'plugin:weigh-meter')) return true;
  }
  return false;
}

function findQuantityChain(tpl) {
  if (!tpl?.chains) return null;
  for (const ch of Object.values(tpl.chains)) {
    const items = flattenChainItems(ch.items);
    if (items.some(it => ['cmp_density_calc', 'cmp_rebar_ton_calc', 'cmp_impurity_deduct', 'cmp_return_damage_calc'].includes(it.compId))) {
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
    for (const b of pg.blocks || []) {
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
      lines.push(`    <userTask id="${esc(n.id)}" name="${esc(n.label)}" flowable:assignee="${esc(n.approver || '周明远')}">`);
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
function compileLiteFlowEL(chain) {
  if (!chain || !chain.items || !chain.items.length) return '/* 空组件链 */';
  const parts = [];
  for (const it of chain.items) {
    if (it.type === 'node') {
      if (it.enabled === false) continue;
      parts.push(it.compId);
    } else if (it.type === 'when') {
      const active = (it.children || []).filter(c => c.enabled !== false).map(c => c.compId);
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
  const out = {
    density: tpl?.orderKey === 'mix' ? 2400 : 1000,
    tolerance: tpl?.key === 'steel' ? 1 : 2,
    proofMode: '双向抓拍',
    alarmAction: SITE.alarmPolicy,
    stableSeconds: 3,
    precision: order.precision ?? 2,
    validHours: 4,
    passType: '现场放行出门条',
    approver: tpl?.flow?.nodes?.find(n => n.type === 'approval')?.approver || '周明远'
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
        out.alarmAction = it.conditionParams.alarmAction;
      }
    }
  }
  return out;
}

function executeLiteFlowChain(chain, ctx = {}) {
  const order = getOrderOrDefault(ctx.orderKey);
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
  let proofMode = '双向抓拍';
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
      proofMode = params.proofMode || '双向抓拍';
      entry.output = `已触发${proofMode}（含网关可信时间戳水印）`;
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
        const policy = it.conditionParams?.alarmAction || 'review';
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

// ---------- AMIS JSON Schema Compiler ----------
function toAmisJson(page) {
  if (!page) return {};
  const mapBlock = b => {
    if (b.source === 'plugin') {
      const w = getWidgetDef(b.type);
      return {
        type: 'custom',
        id: b.type,
        label: b.label,
        plugin: w ? `${w.pluginId}@${w.pluginVersion}` : b.pluginId,
        dedicated: true,
        props: b.props || {}
      };
    }
    const base = { type: b.type, name: b.name || undefined, label: b.label };
    if (b.required) base.required = true;
    if (b.readOnly) base.readOnly = true;
    if (b.placeholder) base.placeholder = b.placeholder;
    if (b.defaultValue !== undefined && b.defaultValue !== '') base.value = b.defaultValue;
    if (b.unit) base.suffix = b.unit;
    if (b.options && b.options.length) base.options = b.options;
    if (b.type === 'alert') {
      base.level = b.level || 'info';
      base.body = b.text || b.label;
      delete base.label;
    }
    if (b.type === 'divider') {
      base.title = b.label;
      delete base.label;
    }
    if (b.width === 'half') base.columnClassName = 'col-sm-6';
    return base;
  };
  return {
    type: 'page',
    title: page.name,
    data: { pageId: page.id, pageKind: page.pageKind },
    body: [
      {
        type: 'form',
        mode: 'normal',
        wrapWithPanel: false,
        body: (page.blocks || []).map(mapBlock)
      }
    ]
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

function renderPluginWidgetHtml(block, ctx) {
  const order = getOrderOrDefault(ctx.orderKey);
  const wDef = getWidgetDef(block.type);
  const badgeHtml = ctx.showPluginOrigin
    ? `<span class="widgetBadge ${wDef?.official === false ? 'unofficial' : ''}">${ico('Plug', 11)} ${h(wDef ? `${wDef.pluginName} V${wDef.pluginVersion}` : '插件专用组件')}</span>`
    : '';

  if (block.type === 'plugin:weigh-meter') {
    const isTare = block.props?.stage === 'tare' || ctx.stage === 'tare';
    const reading = isTare ? (ctx.job?.tare ?? order.tare) : (ctx.job?.gross ?? order.gross);
    const stableSec = ctx.stableSeconds ?? 3;
    return `<div class="meterWrap">${badgeHtml}<div class="meter"><div><div class="row meterTitle">${ico('Gauge', 17)}${isTare ? '空车皮重' : '实时毛重'} ${tag(`已稳定 ${stableSec} 秒`, 'green', true)}</div>
      <div class="reading">${fmtNum(reading, 0)}<small>kg</small></div></div>${renderWeighGraphSvg()}</div></div>`;
  }
  if (block.type === 'plugin:dual-camera') {
    const oneOnly = ctx.proofMode === '车头抓拍' || block.props?.showRear === false;
    return `<div class="widgetBox">${badgeHtml}${renderCameraPair(ctx.orderKey, ctx.at || '', oneOnly)}</div>`;
  }
  if (block.type === 'plugin:quota-bar') {
    if (!ctx.orderKey || !ORDERS[ctx.orderKey]) {
      return `<div class="widgetBox soft">${badgeHtml}<div class="subSmall">当前模板未绑定外部采购订单，运行时不占用收货额度。</div></div>`;
    }
    return `<div class="widgetBox soft">${badgeHtml}${renderQuotaBlock(ctx.orderKey)}</div>`;
  }
  if (block.type === 'plugin:calc-receipt') {
    const j = ctx.job;
    const tpl = j ? j.snapshot : getStudioDraft();
    const shipVal = j ? j.ship : order.qty;
    const calc = computeTemplateQuantity(tpl, j?.gross ?? order.gross, j?.tare ?? order.tare, shipVal, j?.formValues || {});
    const over = calc.exceeded && !(j && j.approvedTolerance);
    const locked = Boolean(j && j.done);
    return `<div class="widgetBox calc">${badgeHtml}
      <div class="calcHead row between"><div><span>${locked ? '已锁定确定量' : '待认定数量'}</span><h2>${fmtQty(ctx.orderKey, calc.value)}</h2></div>
      ${locked ? tag('已锁定', 'green', true) : over ? tag('偏差超限', 'orange', true) : tag('容差合格', 'green', true)}</div>
      <div class="math">
        <div class="triple">${pair('进场毛重', fmtKg(j?.gross ?? order.gross))}${pair('出场皮重', fmtKg(j?.tare ?? order.tare))}${pair('实测净重', fmtKg(calc.net))}</div>
        <div class="formula">${calc.calcSteps.map(r => pair(`${h(r.name)} · ${h(r.description)}`, `<b>${h(r.output)}</b>`)).join('')}</div>
      </div>
      ${pair('供方送货量', fmtQty(ctx.orderKey, shipVal))}
      ${pair('数量偏差', `${fmtNum(calc.deviation)}% · 允许容差 ${calc.tolerance}%`)}
      ${pair('计算依据快照', `${h(tpl.name)} · V${tpl.version || 1}`)}
      ${over ? '<p class="warning">实测偏差超出模板允许容差，提交后将自动触发超差审批节点。</p>' : ''}</div>`;
  }
  if (block.type === 'plugin:e-sign') {
    const fieldName = block.name || 'eSign';
    const signed = ctx.formValues?.[fieldName] || '';
    return `<div class="widgetBox esignBox">${badgeHtml}
      <div class="row between"><span class="fieldLabel">${h(block.label)} <small class="muted">(${h(block.props?.signerRole || '现场签字')})</small></span>
      ${signed ? tag('已签名存证', 'green', true) : tag('待签字', 'gray')}</div>
      <div class="esignPad ${signed ? 'signed' : ''}">
        ${signed
          ? `<div class="esignInk">${h(signed)} <small>${DAY} ${clockNow()}</small></div>`
          : `<span class="muted">点击右侧按钮模拟现场手写签字并写入证据链</span>`}
        <button type="button" class="btn small" onclick="signWidgetField('${fieldName}', ${ctx.previewOnly ? 'true' : 'false'})">${ico('Signature', 15)}${signed ? '重新签字' : '手写签字'}</button>
      </div></div>`;
  }
  if (block.type === 'plugin:gate-pass') {
    const j = ctx.job;
    const pol = j ? getTemplatePolicySummary(j.snapshot) : { passType: '现场放行出门条', validHours: 4 };
    const code = j ? `GP-${j.id}-4H` : 'GP-PREVIEW-4H';
    return `<div class="widgetBox gatePassCard">${badgeHtml}
      <div class="row between"><div><div class="gpCode">${code}</div><div class="sub">${h(pol.passType)} · 有效期 ${pol.validHours} 小时</div></div>
      ${tag(j?.gatePassIssued ? '已核发待核销' : '待签发', j?.gatePassIssued ? 'green' : 'blue', true)}</div>
      <div class="gpMeta">${pair('放行范围', `${order.name} ${order.spec}`)}${pair('车牌号', j?.plate ? h(j.plate) : '浙A·8T219')}${pair('许可说明', '出门条为独立门岗放行凭证，须由门岗核销放行')}</div></div>`;
  }
  if (block.type === 'plugin:slump-ai-cam') {
    const val = ctx.formValues?.slumpMm ?? 175;
    return `<div class="widgetBox slumpCard">${badgeHtml}
      <div class="row between"><div class="row">${ico('Sparkles', 17)}<b>坍落度 AI 视觉识别仪</b></div>${tag('非官方插件', 'orange', true)}</div>
      <div class="row between slumpBody"><div><small class="muted">AI 估算坍落度</small><div class="slumpNum">${val} <small>mm</small></div></div>
      <div class="slumpRight"><div class="sub">设计区间：${h(block.props?.targetRange || '140 ~ 200 mm')}</div>
      <div class="row"><button type="button" class="btn small" onclick="updateAmisField('slumpMm', 175, ${ctx.previewOnly ? 'true' : 'false'})">模拟合格 175mm</button>
      <button type="button" class="btn small" onclick="updateAmisField('slumpMm', 225, ${ctx.previewOnly ? 'true' : 'false'})">模拟超标 225mm</button></div></div></div></div>`;
  }
  return `<div class="soft">未知插件组件：${h(block.type)}</div>`;
}

function renderAmisFieldHtml(block, ctx) {
  if (block.source === 'plugin') return renderPluginWidgetHtml(block, ctx);
  const fv = ctx.formValues || {};
  const val = fv[block.name] !== undefined ? fv[block.name] : (block.defaultValue ?? '');
  const reqMark = block.required ? '<em class="req">*</em>' : '';
  const ro = block.readOnly ? 'readonly disabled' : '';
  const onChange = expr => `updateAmisField('${h(block.name)}', ${expr}, ${ctx.previewOnly ? 'true' : 'false'})`;

  if (block.type === 'alert') {
    return `<div class="amisAlert ${block.level || 'info'}">${ico('Info', 16)}<span>${h(block.text || block.label)}</span></div>`;
  }
  if (block.type === 'divider') {
    return `<div class="amisDivider"><span>${h(block.label)}</span></div>`;
  }
  if (block.type === 'checkbox') {
    return `<label class="amisCheck row"><input type="checkbox" data-amis-field="${h(block.name)}" ${val ? 'checked' : ''} ${ro} onchange="${onChange('this.checked')}"><span>${h(block.label)}${reqMark}</span></label>`;
  }
  if (block.type === 'input-number') {
    return `<label class="field"><span>${h(block.label)}${reqMark}</span><div class="inputUnit"><input type="number" step="any" data-amis-field="${h(block.name)}" value="${h(val)}" placeholder="${h(block.placeholder || '')}" ${ro} oninput="${onChange("this.value===''?'':Number(this.value)")}">${block.unit ? `<em>${h(block.unit)}</em>` : ''}</div></label>`;
  }
  if (block.type === 'select') {
    const opts = (block.options || ['选项一', '选项二']).map(o => `<option value="${h(o)}" ${o === val ? 'selected' : ''}>${h(o)}</option>`).join('');
    return `<label class="field"><span>${h(block.label)}${reqMark}</span><select data-amis-field="${h(block.name)}" ${ro} onchange="${onChange('this.value')}">${opts}</select></label>`;
  }
  if (block.type === 'radios') {
    const opts = (block.options || ['合格', '不合格']).map(o => `<label class="radioOpt"><input type="radio" name="rad_${h(block.uid)}_${ctx.previewOnly ? 'p' : 'r'}" value="${h(o)}" ${o === val ? 'checked' : ''} onchange="${onChange('this.value')}"><span>${h(o)}</span></label>`).join('');
    return `<div class="field"><span>${h(block.label)}${reqMark}</span><div class="row radioGroup">${opts}</div></div>`;
  }
  if (block.type === 'textarea') {
    return `<label class="field"><span>${h(block.label)}${reqMark}</span><textarea data-amis-field="${h(block.name)}" placeholder="${h(block.placeholder || '')}" ${ro} oninput="${onChange('this.value')}">${h(val)}</textarea></label>`;
  }
  if (block.type === 'input-datetime') {
    return `<label class="field"><span>${h(block.label)}${reqMark}</span><input type="text" data-amis-field="${h(block.name)}" value="${h(val || `${DAY} ${clockNow()}`)}" ${ro} oninput="${onChange('this.value')}"></label>`;
  }
  if (block.type === 'table') {
    return `<div class="amisMiniTable"><div class="fieldLabel">${h(block.label)}</div><table><thead><tr><th>核验项</th><th>标准值</th><th>结果</th></tr></thead><tbody><tr><td>外观与规格</td><td>符合供货依据</td><td>${tag('待确认', 'blue')}</td></tr><tr><td>随车凭证</td><td>齐全有效</td><td>${tag('待确认', 'blue')}</td></tr></tbody></table></div>`;
  }
  return `<label class="field"><span>${h(block.label)}${reqMark}</span><input type="text" data-amis-field="${h(block.name)}" value="${h(val)}" placeholder="${h(block.placeholder || '')}" ${ro} oninput="${onChange('this.value')}"></label>`;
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
      return `<label class="amisCheck row extraConfirm"><input type="checkbox" data-amis-field="${h(fKey)}" ${checked ? 'checked' : ''} onchange="updateAmisField('${h(fKey)}', this.checked, ${ctx.previewOnly ? 'true' : 'false'})"><span>${h(it.params?.text || '我已核对并确认')}<em class="req">*</em></span></label>`;
    }
    return '';
  }).join('');
}

function renderAmisPageGrid(page, ctx) {
  const blocksHtml = (page?.blocks || []).map(b => `<div class="amisCell ${b.width === 'half' ? 'half' : 'full'}">${renderAmisFieldHtml(b, ctx)}</div>`).join('');
  const extrasHtml = ctx.chain ? renderChainExtrasHtml(ctx.chain, ctx) : '';
  if (!blocksHtml && !extrasHtml) {
    return '<div class="empty">当前节点尚无表单或专用组件，请前往模板工作室配置</div>';
  }
  return `${blocksHtml ? `<div class="amisGrid">${blocksHtml}</div>` : ''}${extrasHtml ? `<div class="chainExtras">${extrasHtml}</div>` : ''}`;
}
