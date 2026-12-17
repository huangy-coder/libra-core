// Libra Core Prototype V2 - Template Studio (Scheme A: Flow-Anchored Drill-Down) & Plugin Center
// New templates start 100% from zero: blank canvas with Start/End only, no cloning, no preset business direction.

const AMIS_PALETTE = [
  { type: 'input-text', label: '单行文本', icon: 'SquarePen', def: { label: '文本字段', name: 'customText', placeholder: '请输入', width: 'half' } },
  { type: 'input-number', label: '数字输入', icon: 'Calculator', def: { label: '坍落度实测', name: 'slumpMm', unit: 'mm', defaultValue: 175, required: true, width: 'half' } },
  { type: 'select', label: '下拉选择', icon: 'ChevronsUpDown', def: { label: '抽检结论', name: 'sampleResult', options: ['合格', '复检合格', '异常待审批'], defaultValue: '合格', width: 'half' } },
  { type: 'radios', label: '单选框组', icon: 'CircleDot', def: { label: '随车单据齐全', name: 'docsOk', options: ['齐全', '缺项'], defaultValue: '齐全', width: 'half' } },
  { type: 'checkbox', label: '勾选确认', icon: 'ListChecks', def: { label: '现场人员已核验确认', name: 'extraChecked', defaultValue: false, required: true, width: 'full' } },
  { type: 'input-datetime', label: '日期时间', icon: 'Clock', def: { label: '出厂/到场时间', name: 'factoryTime', width: 'half' } },
  { type: 'textarea', label: '多行文本', icon: 'StickyNote', def: { label: '现场补充说明', name: 'extraNote', placeholder: '输入异常或补充记录', width: 'full' } },
  { type: 'alert', label: '提示横幅', icon: 'Info', def: { label: '操作提醒', level: 'info', text: '本节点数据由服务端强校验后写入不可变审计快照。', width: 'full' } },
  { type: 'table', label: '核验子表', icon: 'Rows3', def: { label: '随车核验清单', name: 'checkItems', width: 'full' } },
  { type: 'divider', label: '分组标题', icon: 'Tags', def: { label: '扩展核验区', width: 'full' } }
];

function getStudioDraft(key = state.templateKey) {
  if (!state.drafts[key]) state.drafts[key] = clone(state.templates[key]);
  return state.drafts[key];
}

function isTemplateDirty(key = state.templateKey) {
  const pub = state.templates[key];
  if (!pub) return false;
  return pub.version === 0 || JSON.stringify(getStudioDraft(key)) !== JSON.stringify(pub);
}

function getActiveTemplate() {
  return state.templates[state.templateKey] || Object.values(state.templates)[0];
}

function uid(prefix = 'id') {
  return prefix + '_' + Math.random().toString(36).slice(2, 8);
}

// ---------- Studio Header & Scheme A (Flow-Anchored Drill-Down) ----------
function templateStudioPage() {
  const key = state.templateKey;
  const tpl = getStudioDraft(key);
  const pub = state.templates[key];
  const dirty = isTemplateDirty(key);
  const isUnpublished = pub.version === 0;

  if (!tpl.flow.nodes.some(n => n.id === state.selectedFlowNodeId)) {
    state.selectedFlowNodeId = (tpl.flow.nodes.find(n => n.type === 'task') || tpl.flow.nodes[0])?.id || null;
  }
  const chainKeys = Object.keys(tpl.chains);
  if (state.selectedChainId && !tpl.chains[state.selectedChainId]) state.selectedChainId = chainKeys[0] || null;
  const pageKeys = Object.keys(tpl.pages);
  if (state.selectedPageId && !tpl.pages[state.selectedPageId]) state.selectedPageId = pageKeys[0] || null;

  const tplPills = Object.values(state.templates).map(t =>
    `<button type="button" class="tplPill ${t.key === key ? 'on' : ''}" onclick="selectStudioTemplate('${t.key}')">
      <span>${h(t.name)}</span><em class="${t.version === 0 ? 'draftEm' : ''}">${t.version === 0 ? '草稿' : 'V' + t.version}</em>
    </button>`
  ).join('');

  const head = `<div class="pageHead studioPageHead">
    <div class="row wrap">
      <h1>业务模板工作室</h1>
      ${isUnpublished ? tag('未发布草稿', 'orange', true) : tag('已发布 V' + pub.version, 'green', true)}
      ${!isUnpublished && dirty ? tag('有未发布修改', 'orange', true) : ''}
    </div>
    <div class="row tools wrap">
      ${btn('旧 53 类映射', 'openLegacyMap()', 'BookOpen')}
      ${confirmBtn('新建模板', 'openNewTemplateModal()', 'Plus')}
    </div>
  </div>`;

  const publishLabel = isUnpublished ? '发布首版 V1' : `发布新版本 V${pub.version + 1}`;
  const tplBar = `<div class="card studioBar">
    <div class="row between wrap studioBarInner">
      <div class="row wrap tplPills">${tplPills}</div>
      <div class="row wrap studioActions">
        ${isUnpublished ? btn('删除草稿', 'deleteDraftTemplate()', 'Trash2', 'reject') : (dirty ? btn('放弃修改', 'resetTemplateDraft()', 'RotateCcw') : '')}
        ${btn('BPMN XML', 'openBpmnXmlModal()', 'Code2')}
        ${btn('模板试算', 'openTemplatePreview()', 'Calculator')}
        ${confirmBtn(publishLabel, 'openPublishModal()', 'Send')}
      </div>
    </div>
    ${renderStudioBreadcrumb(tpl)}
  </div>`;

  let bodyHtml = '';
  if (state.studioView === 'liteflow') bodyHtml = renderLiteFlowEditor(tpl);
  else if (state.studioView === 'amis') bodyHtml = renderAmisEditor(tpl);
  else bodyHtml = renderFlowableEditor(tpl);

  return head + tplBar + `<div class="studioBody">${bodyHtml}</div>`;
}

function renderStudioBreadcrumb(tpl) {
  const activeNode = tpl.flow.nodes.find(n => n.id === state.selectedFlowNodeId);
  const viewName = state.studioView === 'liteflow'
    ? `LiteFlow 组件链 · ${tpl.chains[state.selectedChainId]?.name || ''}`
    : state.studioView === 'amis'
      ? `amis-editor 页面设计 · ${tpl.pages[state.selectedPageId]?.name || ''}`
      : '';

  let rightActions = '';
  if (state.studioView !== 'flowable') {
    rightActions = btn('返回主流程画布', "setStudioView('flowable')", 'ArrowLeft', 'small');
  } else if (activeNode && activeNode.type === 'task') {
    const chainBtn = activeNode.chainId && tpl.chains[activeNode.chainId]
      ? btn('下钻 LiteFlow 组件链', `drillToChain('${activeNode.chainId}')`, 'Zap', 'small')
      : btn('+ 新建并编排组件链', `createAndDrillChainForNode('${activeNode.id}')`, 'Zap', 'small');
    const pageBtn = activeNode.pageId && tpl.pages[activeNode.pageId]
      ? btn('下钻 AMIS 页面设计', `drillToPage('${activeNode.pageId}')`, 'PanelsTopLeft', 'small')
      : btn('+ 新建并设计页面', `createAndDrillPageForNode('${activeNode.id}')`, 'PanelsTopLeft', 'small');
    rightActions = `<div class="row quickJump">${chainBtn}${pageBtn}</div>`;
  } else {
    rightActions = `<span class="subSmall">选中作业节点后可下钻编排 LiteFlow 组件链与 AMIS 页面</span>`;
  }

  return `<div class="studioBreadcrumb row between wrap">
    <div class="row crumbPath">
      <button type="button" class="crumbLink ${state.studioView === 'flowable' ? 'current' : ''}" onclick="setStudioView('flowable')">
        ${ico('Workflow', 15)} ${h(tpl.name)} · 主流程画布
      </button>
      ${state.studioView !== 'flowable' ? `
        <span class="crumbSep">${ico('ChevronRight', 14)}</span>
        <span class="crumbNode">${h(activeNode ? activeNode.label : '当前节点')}</span>
        <span class="crumbSep">${ico('ChevronRight', 14)}</span>
        <span class="crumbCurrent">${h(viewName)}</span>
      ` : `<span class="crumbHint">${ico('CornerDownRight', 14)} 以主流程为锚点，按节点下钻编排组件链与交互页面</span>`}
    </div>
    ${rightActions}
  </div>`;
}

function setStudioView(v) {
  state.studioView = v;
  state.connectFromNodeId = null;
  render();
}
function selectStudioTemplate(key) {
  state.templateKey = key;
  state.selectedFlowNodeId = null;
  state.selectedChainId = null;
  state.selectedPageId = null;
  state.selectedAmisBlockUid = null;
  state.selectedChainItemUid = null;
  state.connectFromNodeId = null;
  state.studioView = 'flowable';
  render();
}
function drillToChain(chainId) {
  state.selectedChainId = chainId;
  state.selectedChainItemUid = null;
  state.lfSimResult = null;
  state.studioView = 'liteflow';
  render();
}
function drillToPage(pageId) {
  state.selectedPageId = pageId;
  state.selectedAmisBlockUid = null;
  state.studioView = 'amis';
  render();
}
function createAndDrillChainForNode(nodeId) {
  const tpl = getStudioDraft();
  const n = tpl.flow.nodes.find(x => x.id === nodeId);
  if (!n) return;
  const cid = uid('chain');
  tpl.chains[cid] = {
    id: cid,
    name: `${n.label}组件链`,
    description: '从零编排的节点内 LiteFlow 组件链',
    items: []
  };
  n.chainId = cid;
  drillToChain(cid);
  toast('已新建空白组件链，请从左侧插件组件库添加组件');
}
function createAndDrillPageForNode(nodeId) {
  const tpl = getStudioDraft();
  const n = tpl.flow.nodes.find(x => x.id === nodeId);
  if (!n) return;
  const pid = uid('page');
  tpl.pages[pid] = {
    id: pid,
    name: `${n.label}页面`,
    pageKind: 'amis-form',
    description: '从零搭建的 AMIS / 插件交互页面',
    blocks: []
  };
  n.pageId = pid;
  drillToPage(pid);
  toast('已新建空白页面，请从左侧物料库添加 AMIS 或插件组件');
}
function resetTemplateDraft() {
  delete state.drafts[state.templateKey];
  state.selectedFlowNodeId = null;
  state.selectedChainItemUid = null;
  state.selectedAmisBlockUid = null;
  state.studioView = 'flowable';
  render();
  toast('已恢复为已发布版本配置');
}
function deleteDraftTemplate() {
  const key = state.templateKey;
  if (state.templates[key]?.version !== 0) return;
  delete state.templates[key];
  delete state.drafts[key];
  state.templateKey = Object.keys(state.templates)[0];
  state.studioView = 'flowable';
  state.selectedFlowNodeId = null;
  render();
  toast('已删除未发布模板草稿');
}

// =========================================================================
// 1. CUSTOM FLOW EDITOR — FLOWABLE BPMN 2.0 CANVAS
// =========================================================================
function renderFlowableEditor(tpl) {
  const nodes = tpl.flow.nodes;
  const edges = tpl.flow.edges;
  const sel = nodes.find(n => n.id === state.selectedFlowNodeId) || nodes[0];
  const connectSrc = state.connectFromNodeId ? nodes.find(n => n.id === state.connectFromNodeId) : null;
  const isBlankFlow = nodes.length <= 2 && edges.length === 0;

  const maxX = Math.max(635, ...nodes.map(n => n.x + 176));
  const maxY = Math.max(496, ...nodes.map(n => n.y + 108));

  const nodeSize = n => n.type === 'start' || n.type === 'end'
    ? { w: 108, h: 44 }
    : n.type === 'gateway'
      ? { w: 94, h: 66 }
      : { w: 162, h: 78 };

  const edgesSvg = edges.map(e => {
    const a = nodes.find(n => n.id === e.from);
    const b = nodes.find(n => n.id === e.to);
    if (!a || !b) return '';
    const sa = nodeSize(a), sb = nodeSize(b);
    const ax = a.x + sa.w / 2, ay = a.y + sa.h / 2;
    const bx = b.x + sb.w / 2, by = b.y + sb.h / 2;
    let x1, y1, x2, y2, d;
    if (Math.abs(by - ay) > 75 && Math.abs(bx - ax) < 130) {
      x1 = ax; y1 = by > ay ? a.y + sa.h : a.y;
      x2 = bx; y2 = by > ay ? b.y : b.y + sb.h;
      d = `M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}`;
    } else if (bx > ax + 40) {
      x1 = a.x + sa.w; y1 = ay;
      x2 = b.x; y2 = by;
      const dx = Math.max(30, Math.abs(x2 - x1) * 0.42);
      d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
    } else {
      x1 = a.x; y1 = ay;
      x2 = b.x + sb.w; y2 = by;
      const dx = Math.max(30, Math.abs(x1 - x2) * 0.42);
      d = `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`;
    }
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - (Math.abs(by - ay) < 20 ? 12 : 0);
    const isWarn = e.conditionCode && e.conditionCode !== 'PASS' && e.conditionCode !== 'APPROVED';
    const stroke = isWarn ? '#e0821d' : '#6388d9';
    const pillText = (e.label || e.conditionCode || '').slice(0, 14);
    const pillW = Math.max(54, pillText.length * 7.2 + 16);
    return `<g class="bpmnEdge ${isWarn ? 'warn' : ''}">
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" marker-end="url(#${isWarn ? 'arrowWarn' : 'arrowBlue'})" />
      ${pillText ? `<g transform="translate(${mx},${my})">
        <rect x="${-pillW / 2}" y="-10" width="${pillW}" height="20" rx="10" fill="${isWarn ? '#fff4e3' : '#edf3ff'}" stroke="${isWarn ? '#f2c182' : '#c6d8ff'}"/>
        <text text-anchor="middle" y="3.5" font-size="10" font-weight="600" fill="${isWarn ? '#b45c07' : '#2657c9'}">${h(pillText)}</text>
      </g>` : ''}
    </g>`;
  }).join('');

  const nodesHtml = nodes.map(n => {
    const isSel = sel && sel.id === n.id;
    const isConnSrc = state.connectFromNodeId === n.id;
    const cap = n.capabilityId ? getCapability(n.capabilityId) : null;
    const chain = n.chainId ? tpl.chains[n.chainId] : null;
    const pg = n.pageId ? tpl.pages[n.pageId] : null;

    if (n.type === 'start' || n.type === 'end') {
      return `<div class="bNode bEvent ${n.type} ${isSel ? 'selected' : ''} ${isConnSrc ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
        <span class="evDot">${ico(n.type === 'start' ? 'CirclePlay' : 'LockKeyhole', 14)}</span>
        <b>${h(n.label)}</b>
      </div>`;
    }
    if (n.type === 'gateway') {
      return `<div class="bNode bGateway ${isSel ? 'selected' : ''} ${isConnSrc ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
        <div class="gwDiamond">${ico('GitBranch', 16)}</div>
        <span class="gwLabel">${h(n.label)}</span>
      </div>`;
    }
    if (n.type === 'approval') {
      return `<div class="bNode bCard bApproval ${isSel ? 'selected' : ''} ${isConnSrc ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
        <div class="bCardTop"><span>${ico('UserRound', 13)} 简单审批</span><em>D-35</em></div>
        <div class="bCardTitle">${h(n.label)}</div>
        <div class="bCardMeta">审批人：<b>${h(n.approver || '周明远')}</b></div>
      </div>`;
    }
    if (n.type === 'oa') {
      return `<div class="bNode bCard bOa ${isSel ? 'selected' : ''} ${isConnSrc ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
        <div class="bCardTop"><span>${ico('ExternalLink', 13)} 外部 OA</span><em>Outbox</em></div>
        <div class="bCardTitle">${h(n.label)}</div>
        <div class="bCardMeta">${h(n.oaFlowCode || 'OA_EXT_01')}</div>
      </div>`;
    }
    return `<div class="bNode bCard bTask ${isSel ? 'selected' : ''} ${isConnSrc ? 'connecting' : ''} ${!cap ? 'unconfigured' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
      <div class="bCardTop"><span>${ico(cap?.icon || 'Plug', 13)} ${h(cap ? cap.pluginName.slice(0, 6) : '待选能力')}</span>${cap ? (cap.official === false ? '<em class="uno">非官方</em>' : '<em>Flowable</em>') : '<em class="uno">未绑定</em>'}</div>
      <div class="bCardTitle">${h(n.label)}</div>
      <div class="bCardPills">
        <span class="miniPill ${chain ? '' : 'emptyPill'}" title="${h(chain ? chain.name : '未绑组件链')}">${ico('Zap', 10)} <span>${chain ? h(chain.name) : '未绑链'}</span></span>
        <span class="miniPill ${pg ? 'pg' : 'emptyPill'}" title="${h(pg ? pg.name : '未绑页面')}">${ico('PanelsTopLeft', 10)} <span>${pg ? h(pg.name) : '未绑页'}</span></span>
      </div>
    </div>`;
  }).join('');

  return `<div class="flowEditorGrid">
    <aside class="card palettePanel">
      <div class="panelHead"><h3>BPMN 节点库</h3><small>点击添加到画布</small></div>
      <div class="paletteList">
        <button type="button" class="palBtn" onclick="addFlowNode('task')">
          <span class="palIco blue">${ico('Plug', 16)}</span><div><b>现场作业节点</b><small>绑定插件能力 + LiteFlow + AMIS</small></div>
        </button>
        <button type="button" class="palBtn" onclick="addFlowNode('approval')">
          <span class="palIco purple">${ico('UserRound', 16)}</span><div><b>简单审批节点</b><small>指定单人通过/驳回（D-35）</small></div>
        </button>
        <button type="button" class="palBtn" onclick="addFlowNode('gateway')">
          <span class="palIco orange">${ico('GitBranch', 16)}</span><div><b>排他网关</b><small>按插件结果码路由（D-34）</small></div>
        </button>
        <button type="button" class="palBtn" onclick="addFlowNode('oa')">
          <span class="palIco gray">${ico('ExternalLink', 16)}</span><div><b>外部 OA 等待</b><small>复杂会签通过 Outbox 回调</small></div>
        </button>
      </div>
      <div class="divider"></div>
      <div class="panelNote">
        <b>编排边界约束</b>
        <p>• 插件节点只返回已声明结果码，不能私自跳转流程（D-34）。</p>
        <p>• 拖拽画布节点可自由调整 BPMN 布局。</p>
      </div>
    </aside>

    <section class="card bpmnStageCard">
      <div class="stageToolbar row between wrap">
        <div class="row">
          <span class="canvasTitle">${ico('Workflow', 15)} Flowable 主流程画布</span>
          ${connectSrc ? tag(`连线中：请点击目标节点（起点 ${connectSrc.label}）`, 'orange', true) : `<span class="hintInline">拖动节点排版 · 点击节点编辑绑定</span>`}
        </div>
        <div class="row">
          ${btn(connectSrc ? '取消连线' : '添加连线', 'toggleConnectMode()', 'Route', connectSrc ? 'small chosen' : 'small')}
          ${btn('自动整理布局', 'autoLayoutFlow()', 'LayoutDashboard', 'small')}
        </div>
      </div>
      <div class="bpmnViewport" id="bpmnViewport">
        <div class="bpmnWorld" style="width:${maxX}px;height:${maxY}px">
          <svg class="bpmnEdges" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}">
            <defs>
              <marker id="arrowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#6388d9"/></marker>
              <marker id="arrowWarn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#e0821d"/></marker>
            </defs>
            ${edgesSvg}
          </svg>
          ${isBlankFlow ? `<div class="blankFlowHint">
            ${ico('Workflow', 22)}
            <b>空白业务模板 · 从零开始编排</b>
            <span>点击左侧「BPMN 节点库」添加第一个作业或审批节点，再下钻配置 LiteFlow 组件链与 AMIS 页面</span>
          </div>` : ''}
          ${nodesHtml}
        </div>
      </div>
    </section>

    <aside class="card inspectorPanel">
      ${renderFlowNodeInspector(tpl, sel)}
    </aside>
  </div>`;
}

function renderFlowNodeInspector(tpl, n) {
  if (!n) return '<div class="empty">点击画布上的节点查看配置</div>';
  const caps = listInstalledCapabilities();
  const cap = n.capabilityId ? getCapability(n.capabilityId) : null;
  const outEdges = tpl.flow.edges.filter(e => e.from === n.id);
  const typeNames = { start: '开始事件', task: '现场作业节点', approval: '内置简单审批', gateway: '排他网关', oa: '外部 OA 等待', end: '结束事件' };

  let availCodes = [];
  if (cap) availCodes = cap.resultCodes;
  else if (n.type === 'approval' || n.type === 'oa') availCodes = [{ code: 'APPROVED', label: '审批通过' }, { code: 'REJECTED', label: '审批驳回' }];
  else if (n.type === 'gateway') {
    const incoming = tpl.flow.edges.find(e => e.to === n.id);
    const upNode = incoming ? tpl.flow.nodes.find(x => x.id === incoming.from) : null;
    const upCap = upNode?.capabilityId ? getCapability(upNode.capabilityId) : null;
    availCodes = upCap ? upCap.resultCodes : [{ code: 'PASS', label: '通过' }, { code: 'DEVICE_ALARM', label: '设备告警' }, { code: 'OVER_TOLERANCE', label: '数量超差' }];
  }

  let body = `${field('节点名称', `<input value="${h(n.label)}" oninput="updateFlowNode('${n.id}','label',this.value)">`)}`;

  if (n.type === 'task') {
    const chainsList = Object.values(tpl.chains);
    const pagesList = Object.values(tpl.pages);
    const hasChain = Boolean(n.chainId && tpl.chains[n.chainId]);
    const hasPage = Boolean(n.pageId && tpl.pages[n.pageId]);

    const chainOpts = `<option value="">-- 暂未绑定组件链 --</option>` +
      chainsList.map(c => `<option value="${c.id}" ${c.id === n.chainId ? 'selected' : ''}>${h(c.name)} (${c.items.length} 块)</option>`).join('');
    const pageOpts = `<option value="">-- 暂未绑定页面 --</option>` +
      pagesList.map(p => `<option value="${p.id}" ${p.id === n.pageId ? 'selected' : ''}>${h(p.name)} (${p.blocks.length} 组件)</option>`).join('');

    body += `
      ${field('绑定插件能力（Java JAR）', `<select onchange="selectNodeCapability('${n.id}',this.value)">
        <option value="">-- 请选择插件能力 --</option>
        ${caps.map(c => `<option value="${c.id}" ${c.id === n.capabilityId ? 'selected' : ''}>${h(c.name)} · ${h(c.pluginName)}${c.official ? '' : ' [非官方]'}</option>`).join('')}
      </select>`)}
      ${cap
        ? `<div class="declaredBox"><small>能力声明结果码（供网关路由 · D-34）</small><div class="row wrap">${cap.resultCodes.map(rc => tag(`${rc.code} · ${rc.label}`, rc.tone)).join('')}</div></div>`
        : `<div class="softSmall">请先为本节点选择一项已安装插件能力，系统将自动读取该能力声明的结果码。</div>`}
      ${field('现场主操作按钮文案', `<input value="${h(n.actionLabel || '确认提交')}" oninput="updateFlowNode('${n.id}','actionLabel',this.value)">`)}
      <div class="bindCard">
        <div class="row between">
          <b>${ico('Zap', 14)} 节点内组件链（LiteFlow）</b>
          ${hasChain ? `<button type="button" class="btn link" onclick="drillToChain('${n.chainId}')">编辑组件链 →</button>` : ''}
        </div>
        ${chainsList.length ? `<select onchange="updateFlowNode('${n.id}','chainId',this.value)">${chainOpts}</select>` : ''}
        ${hasChain
          ? `<div class="elSnippet">${h(compileLiteFlowEL(tpl.chains[n.chainId]).replaceAll('\n', ' '))}</div>`
          : `<button type="button" class="btn small fullBtn" style="margin-top:8px" onclick="createAndDrillChainForNode('${n.id}')">${ico('Plus', 14)} 新建组件链并编排 →</button>`}
      </div>
      <div class="bindCard">
        <div class="row between">
          <b>${ico('PanelsTopLeft', 14)} 交互页面（AMIS）</b>
          ${hasPage ? `<button type="button" class="btn link" onclick="drillToPage('${n.pageId}')">进入 amis-editor →</button>` : ''}
        </div>
        ${pagesList.length ? `<select onchange="updateFlowNode('${n.id}','pageId',this.value)">${pageOpts}</select>` : ''}
        ${hasPage
          ? `<div class="subSmall" style="margin-top:5px">包含 ${(tpl.pages[n.pageId]?.blocks || []).length} 个页面组件，支持 PC Web 与移动 H5。</div>`
          : `<button type="button" class="btn small fullBtn" style="margin-top:8px" onclick="createAndDrillPageForNode('${n.id}')">${ico('Plus', 14)} 新建页面并进入 amis-editor →</button>`}
      </div>`;
  } else if (n.type === 'approval') {
    const memberOpts = MEMBERS.filter(m => m.type === 'member').map(m => `<option value="${m.name}" ${m.name === n.approver ? 'selected' : ''}>${h(m.name)}（成员）</option>`).join('');
    body += `
      ${field('指定审批成员（按人授权 · D-38）', `<select onchange="updateFlowNode('${n.id}','approver',this.value)">${memberOpts}</select>`)}
      <div class="softSmall">内置简单审批仅支持指定成员执行“通过 / 驳回 + 意见”。如需多级请串联节点；会签、转办等复杂审批请改用“外部 OA 等待”节点（D-35）。</div>`;
  } else if (n.type === 'oa') {
    body += `${field('外部 OA 流程模板编码', `<input value="${h(n.oaFlowCode || 'OA_SITE_EXCEPTION_V2')}" oninput="updateFlowNode('${n.id}','oaFlowCode',this.value)">`)}
      <div class="softSmall">通过 Outbox 异步推送企业 OA 并等待幂等回调，不纳入主库本地事务（D-29）。</div>`;
  } else if (n.type === 'gateway') {
    body += `<div class="softSmall">排他网关读取上游插件能力返回的声明结果码，决定流程走向。插件代码无法绕过网关直接跳转（D-34）。</div>`;
  } else if (n.type === 'start') {
    body += `<div class="softSmall">开始事件触发单据创建并固定当前模板版本快照。可从左侧 BPMN 节点库添加第一个业务节点。</div>`;
  } else if (n.type === 'end') {
    body += `${field('结束动作', `<select onchange="updateFlowNode('${n.id}','endAction',this.value)">
      <option value="lock_qty" ${n.endAction === 'lock_qty' ? 'selected' : ''}>锁定不可变确定量（可供结算草稿引用）</option>
      <option value="issue_gate_pass" ${n.endAction === 'issue_gate_pass' ? 'selected' : ''}>签发出门条并归档单据</option>
      <option value="complete_only" ${n.endAction === 'complete_only' ? 'selected' : ''}>仅归档现场作业事实</option>
    </select>`)}`;
  }

  const edgeRows = outEdges.map(e => {
    const targetNode = tpl.flow.nodes.find(x => x.id === e.to);
    return `<div class="edgeRow">
      <div class="row between"><span>→ <b>${h(targetNode ? targetNode.label : e.to)}</b></span>
      <button type="button" class="iconBtn" title="删除连线" onclick="deleteFlowEdge('${e.id}')">${ico('Trash2', 14)}</button></div>
      <div class="row edgeInputs">
        <select onchange="updateFlowEdge('${e.id}','conditionCode',this.value)">
          <option value="">无条件直连</option>
          ${availCodes.map(rc => `<option value="${rc.code}" ${e.conditionCode === rc.code ? 'selected' : ''}>${rc.code} (${rc.label})</option>`).join('')}
        </select>
        <input value="${h(e.label || '')}" placeholder="连线说明" oninput="updateFlowEdge('${e.id}','label',this.value)">
      </div>
    </div>`;
  }).join('');

  const candidateTargets = tpl.flow.nodes.filter(x => x.id !== n.id && x.type !== 'start' && !outEdges.some(e => e.to === x.id));

  return `<div class="panelHead row between">
    <div><h3>${h(n.label)}</h3><small>${typeNames[n.type]} · ${n.id}</small></div>
    ${n.type !== 'start' && n.type !== 'end' ? `<button type="button" class="btn small reject" onclick="deleteFlowNode('${n.id}')">${ico('Trash2', 14)} 删除</button>` : ''}
  </div>
  <div class="inspectorBody">
    ${body}
    ${n.type !== 'end' ? `<div class="divider"></div>
      <div class="row between"><b>流出连线与条件（${outEdges.length}）</b><button type="button" class="btn link" onclick="startConnectFrom('${n.id}')">画布连线</button></div>
      <div class="edgeList">${edgeRows || '<p class="subSmall">暂无流出连线，可在下方快速连接下一节点或结束事件。</p>'}</div>
      ${candidateTargets.length ? `<div class="quickConnRow row" style="margin-top:8px">
        <select id="quickConnTarget">${candidateTargets.map(t => `<option value="${t.id}">${h(t.label)} (${typeNames[t.type]})</option>`).join('')}</select>
        <button type="button" class="btn small" onclick="quickConnectFrom('${n.id}')">+ 连接</button>
      </div>` : ''}` : ''}
  </div>`;
}

// Flowable Editor Interactions
let dragInfo = null;
function startNodeDrag(ev, nodeId) {
  if (ev.button !== 0 || state.connectFromNodeId) return;
  const tpl = getStudioDraft();
  const node = tpl.flow.nodes.find(n => n.id === nodeId);
  if (!node) return;
  dragInfo = { nodeId, startX: ev.clientX, startY: ev.clientY, origX: node.x, origY: node.y, moved: false };
  const onMove = e => {
    if (!dragInfo) return;
    const dx = e.clientX - dragInfo.startX;
    const dy = e.clientY - dragInfo.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragInfo.moved = true;
    if (!dragInfo.moved) return;
    node.x = Math.max(16, Math.round(dragInfo.origX + dx));
    node.y = Math.max(20, Math.round(dragInfo.origY + dy));
    const el = document.querySelector(`.bNode[data-node-id="${nodeId}"]`);
    if (el) { el.style.left = node.x + 'px'; el.style.top = node.y + 'px'; }
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    const wasMoved = dragInfo?.moved;
    dragInfo = null;
    if (wasMoved) render();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function clickFlowNode(nodeId) {
  const tpl = getStudioDraft();
  if (state.connectFromNodeId) {
    if (state.connectFromNodeId !== nodeId) {
      const exists = tpl.flow.edges.some(e => e.from === state.connectFromNodeId && e.to === nodeId);
      if (!exists) {
        const src = tpl.flow.nodes.find(x => x.id === state.connectFromNodeId);
        const cond = src?.type === 'start' ? '' : (src?.type === 'approval' ? 'APPROVED' : 'PASS');
        tpl.flow.edges.push({ id: uid('e'), from: state.connectFromNodeId, to: nodeId, conditionCode: cond, label: cond });
        toast('已添加流程连线');
      }
    }
    state.connectFromNodeId = null;
    state.selectedFlowNodeId = nodeId;
    render();
    return;
  }
  state.selectedFlowNodeId = nodeId;
  render();
}

function quickConnectFrom(fromId) {
  const targetEl = $('quickConnTarget');
  if (!targetEl || !targetEl.value) return;
  const tpl = getStudioDraft();
  const toId = targetEl.value;
  if (tpl.flow.edges.some(e => e.from === fromId && e.to === toId)) return;
  const src = tpl.flow.nodes.find(x => x.id === fromId);
  const cond = src?.type === 'start' ? '' : (src?.type === 'approval' ? 'APPROVED' : 'PASS');
  tpl.flow.edges.push({ id: uid('e'), from: fromId, to: toId, conditionCode: cond, label: cond });
  render();
  toast('已建立流程连线');
}

function toggleConnectMode() {
  if (state.connectFromNodeId) state.connectFromNodeId = null;
  else state.connectFromNodeId = state.selectedFlowNodeId || getStudioDraft().flow.nodes[0]?.id;
  render();
}
function startConnectFrom(nodeId) {
  state.connectFromNodeId = nodeId;
  render();
  toast('请在画布上点击要连线的目标节点');
}

function selectNodeCapability(nodeId, capId) {
  const tpl = getStudioDraft();
  const n = tpl.flow.nodes.find(x => x.id === nodeId);
  if (!n) return;
  n.capabilityId = capId;
  const cap = getCapability(capId);
  if (cap) {
    if (/^现场作业节点 \d+$/.test(n.label)) n.label = cap.name;
    if (cap.id === 'cap_weigh_gross') n.actionLabel = '确认毛重';
    else if (cap.id === 'cap_weigh_tare') n.actionLabel = '确认皮重';
    else if (cap.id === 'cap_gate_pass') n.actionLabel = '签发并放行';
    else if (cap.id === 'cap_unload_inspect') n.actionLabel = '确认验收';
  }
  render();
}

function addFlowNode(type) {
  const tpl = getStudioDraft();
  const sel = tpl.flow.nodes.find(n => n.id === state.selectedFlowNodeId) || tpl.flow.nodes.find(n => n.type === 'start') || tpl.flow.nodes[0];
  const id = uid('n');
  const taskCount = tpl.flow.nodes.filter(n => n.type === 'task').length + 1;

  // Smart non-overlapping placement for both blank and populated flows
  let baseX = sel ? sel.x + (sel.type === 'start' ? 140 : 185) : 170;
  let baseY = sel ? (sel.type === 'start' ? Math.max(36, sel.y - 16) : sel.y) : 140;
  if (type === 'approval') baseY += 135;
  if (baseX > 455) { baseX = 160; baseY = Math.min(310, baseY + 145); }
  let tries = 0;
  while (tries++ < 10 && tpl.flow.nodes.some(o => Math.abs(o.x - baseX) < 130 && Math.abs(o.y - baseY) < 76)) {
    baseX = baseX > 300 ? baseX - 165 : baseX + 165;
    if (baseX < 16 || baseX > 460) { baseX = 140; baseY += 105; }
  }

  const newNode = { id, type, label: '新节点', x: baseX, y: baseY };
  if (type === 'task') {
    newNode.label = `现场作业节点 ${taskCount}`;
    newNode.capabilityId = '';
    newNode.chainId = '';
    newNode.pageId = '';
    newNode.actionLabel = '确认提交';
  } else if (type === 'approval') {
    newNode.label = '指定成员审批';
    newNode.approver = '周明远';
  } else if (type === 'gateway') {
    newNode.label = '结果码网关';
  } else if (type === 'oa') {
    newNode.label = '外部 OA 等待';
    newNode.oaFlowCode = 'OA_SITE_COMPLEX_01';
  }

  tpl.flow.nodes.push(newNode);
  if (sel && sel.type !== 'end') {
    const outEdge = tpl.flow.edges.find(e => e.from === sel.id && (!e.conditionCode || e.conditionCode === 'PASS'));
    if (outEdge && type === 'task') {
      const oldTo = outEdge.to;
      outEdge.to = id;
      tpl.flow.edges.push({ id: uid('e'), from: id, to: oldTo, conditionCode: 'PASS', label: 'PASS' });
    } else {
      const cond = sel.type === 'start' ? '' : (type === 'approval' ? 'OVER_TOLERANCE' : 'PASS');
      tpl.flow.edges.push({ id: uid('e'), from: sel.id, to: id, conditionCode: cond, label: cond });
    }
  }
  state.selectedFlowNodeId = id;
  render();
  toast('已添加节点：' + newNode.label);
}

function updateFlowNode(nodeId, field, value) {
  const tpl = getStudioDraft();
  const n = tpl.flow.nodes.find(x => x.id === nodeId);
  if (!n) return;
  n[field] = value;
  if (field === 'label') {
    const el = document.querySelector(`.bNode[data-node-id="${nodeId}"] .bCardTitle, .bNode[data-node-id="${nodeId}"] b, .bNode[data-node-id="${nodeId}"] .gwLabel`);
    if (el) el.textContent = value;
    const h3 = document.querySelector('.inspectorPanel h3');
    if (h3) h3.textContent = value;
    updateStudioDirtyBadge();
  } else {
    render();
  }
}

function updateFlowEdge(edgeId, field, value) {
  const tpl = getStudioDraft();
  const e = tpl.flow.edges.find(x => x.id === edgeId);
  if (!e) return;
  e[field] = value;
  if (field === 'conditionCode' && !e.label) e.label = value;
  render();
}

function deleteFlowEdge(edgeId) {
  const tpl = getStudioDraft();
  tpl.flow.edges = tpl.flow.edges.filter(e => e.id !== edgeId);
  render();
}

function deleteFlowNode(nodeId) {
  const tpl = getStudioDraft();
  const inEdges = tpl.flow.edges.filter(e => e.to === nodeId);
  const outEdges = tpl.flow.edges.filter(e => e.from === nodeId);
  if (inEdges.length === 1 && outEdges.length === 1) {
    inEdges[0].to = outEdges[0].to;
    tpl.flow.edges = tpl.flow.edges.filter(e => e.id !== outEdges[0].id);
  } else {
    tpl.flow.edges = tpl.flow.edges.filter(e => e.from !== nodeId && e.to !== nodeId);
  }
  tpl.flow.nodes = tpl.flow.nodes.filter(n => n.id !== nodeId);
  state.selectedFlowNodeId = tpl.flow.nodes[0]?.id || null;
  render();
  toast('已删除流程节点');
}

function autoLayoutFlow() {
  const tpl = getStudioDraft();
  const start = tpl.flow.nodes.find(n => n.type === 'start');
  const mainChain = [];
  const placed = new Set();
  const walkMain = curId => {
    const cur = tpl.flow.nodes.find(n => n.id === curId);
    if (!cur || placed.has(cur.id)) return;
    placed.add(cur.id);
    mainChain.push(cur);
    const out = tpl.flow.edges.filter(e => e.from === curId);
    const primary = out.find(e => e.conditionCode === 'PASS' || e.conditionCode === 'APPROVED') || out.find(e => !e.conditionCode) || out[0];
    if (primary) walkMain(primary.to);
  };
  if (start) walkMain(start.id);
  const wOf = n => (n.type === 'start' || n.type === 'end' ? 108 : n.type === 'gateway' ? 94 : 162);
  const gapX = 52;
  const totalSingleRow = mainChain.reduce((s, n) => s + wOf(n), 0) + Math.max(0, mainChain.length - 1) * gapX;
  if (totalSingleRow <= 590) {
    let curX = 24;
    mainChain.forEach(n => {
      n.x = curX;
      n.y = n.type === 'start' || n.type === 'end' ? 170 : 154;
      curX += wOf(n) + gapX;
    });
  } else {
    const split = Math.ceil(mainChain.length / 2);
    const row1 = mainChain.slice(0, split);
    const row2 = mainChain.slice(split);
    let curX = 28;
    row1.forEach(n => {
      n.x = curX;
      n.y = n.type === 'start' || n.type === 'end' ? 68 : 52;
      curX += wOf(n) + gapX;
    });
    const row2W = row2.reduce((s, n) => s + wOf(n), 0) + Math.max(0, row2.length - 1) * gapX;
    let rightX = Math.max(curX - gapX, row2W + 28);
    row2.forEach(n => {
      rightX -= wOf(n);
      n.x = Math.max(20, rightX);
      n.y = n.type === 'start' || n.type === 'end' ? 286 : 270;
      rightX -= gapX;
    });
  }
  let sideX = 160;
  for (const n of tpl.flow.nodes) {
    if (!placed.has(n.id)) {
      const inc = tpl.flow.edges.find(e => e.to === n.id);
      const src = inc ? tpl.flow.nodes.find(x => x.id === inc.from) : null;
      n.x = src ? Math.max(20, src.x - 16) : sideX;
      n.y = src && src.y > 200 ? 400 : 168;
      sideX += 180;
    }
  }
  render();
  toast('已自动整理画布布局');
}

function openBpmnXmlModal() {
  const tpl = getStudioDraft();
  const xml = compileFlowableXml(tpl);
  modal('Flowable BPMN 2.0 XML 实时编译结果', `
    <p class="sub">由当前画布实时编译生成。Flowable 负责持久化状态、审批节点与网关路由；节点内细节由 LiteFlow 承载（D-33）。</p>
    <pre class="codeBlock">${h(xml)}</pre>`,
    btn('复制 XML', 'copyText(compileFlowableXml(getStudioDraft()))', 'ClipboardCopy') + confirmBtn('关闭', 'closeLayer()'), true);
}

// =========================================================================
// 2. CUSTOM COMPONENT CHAIN EDITOR — LITEFLOW (DRILLED DOWN FROM NODE)
// =========================================================================
function renderLiteFlowEditor(tpl) {
  const chainKeys = Object.keys(tpl.chains);
  const chain = tpl.chains[state.selectedChainId] || tpl.chains[chainKeys[0]];
  if (!chain) return '<div class="empty">当前节点尚未创建组件链，请返回主流程新建。</div>';

  const refNodes = tpl.flow.nodes.filter(n => n.chainId === chain.id);
  const plugins = listInstalledPlugins().filter(p => p.components.length);

  let selItem = null;
  for (const it of chain.items) {
    if (it.uid === state.selectedChainItemUid) selItem = it;
    if (it.type === 'when') {
      const child = (it.children || []).find(c => c.uid === state.selectedChainItemUid);
      if (child) selItem = child;
    }
  }
  if (!selItem && chain.items.length) {
    selItem = chain.items[0].type === 'when' ? (chain.items[0].children[0] || chain.items[0]) : chain.items[0];
    state.selectedChainItemUid = selItem.uid;
  }

  const compGroupsHtml = plugins.map(p => `
    <div class="compGroup">
      <div class="compGroupHead row between">
        <span>${h(p.name)}</span>
        <em class="${p.official ? 'off' : 'uno'}">${p.official ? 'V' + p.version : '非官方'}</em>
      </div>
      ${p.components.map(c => `
        <div class="compPalItem">
          <div class="row">
            <span class="palIco sm ${p.official ? 'blue' : 'orange'}">${ico(c.icon || 'Zap', 14)}</span>
            <div class="compPalText"><b>${h(c.name)}</b><small>${h(c.id)}</small></div>
          </div>
          <div class="compAddBtns">
            <button type="button" title="加入串行 THEN" onclick="addChainComponent('${c.id}','then')">+ 串行</button>
            <button type="button" title="加入并行 WHEN" onclick="addChainComponent('${c.id}','when')">+ 并行</button>
          </div>
        </div>`).join('')}
    </div>`).join('');

  const chainItemsHtml = chain.items.map((it, idx) => {
    const moveBtns = `<div class="miniActs">
      <button type="button" title="上移" onclick="event.stopPropagation();moveChainItem('${it.uid}',-1)" ${idx === 0 ? 'disabled' : ''}>${ico('ArrowUp', 13)}</button>
      <button type="button" title="下移" onclick="event.stopPropagation();moveChainItem('${it.uid}',1)" ${idx === chain.items.length - 1 ? 'disabled' : ''}>${ico('ArrowDown', 13)}</button>
      <button type="button" title="移除" onclick="event.stopPropagation();deleteChainItem('${it.uid}')">${ico('Trash2', 13)}</button>
    </div>`;

    if (it.type === 'when') {
      const childrenHtml = (it.children || []).map(ch => {
        const def = getCompDef(ch.compId);
        const paramPreview = Object.entries(ch.params || {}).map(([k, v]) => `${k}=${v}`).join(' · ');
        return `<div class="lfNode whenChild ${state.selectedChainItemUid === ch.uid ? 'selected' : ''} ${ch.enabled === false ? 'disabled' : ''}" onclick="event.stopPropagation();selectChainItem('${ch.uid}')">
          <div class="row between"><span class="lfBadge when">WHEN</span>
          <button type="button" class="iconBtn" title="移出并行组" onclick="event.stopPropagation();deleteChainItem('${ch.uid}')">${ico('X', 13)}</button></div>
          <div class="lfTitle">${ico(def?.icon || 'Zap', 14)} <b>${h(def ? def.name : ch.compId)}</b></div>
          <div class="lfSub">${h(ch.compId)}${paramPreview ? ' · ' + h(paramPreview) : ''}</div>
        </div>`;
      }).join('');
      return `<div class="lfBlock whenBlock ${state.selectedChainItemUid === it.uid ? 'selected' : ''}" onclick="selectChainItem('${it.uid}')">
        <div class="row between lfBlockHead"><div class="row"><span class="lfBadge when">WHEN 并行编排</span><b>${h(it.label || '并行执行组')}</b></div>${moveBtns}</div>
        <div class="whenGrid">${childrenHtml || '<div class="subSmall">点击左侧组件的“+ 并行”加入此组</div>'}</div>
      </div>`;
    }

    if (it.type === 'if') {
      const condDef = getCompDef(it.conditionCompId);
      const tDef = getCompDef(it.trueCompId);
      const fDef = getCompDef(it.falseCompId);
      const actLabel = it.conditionParams?.alarmAction === 'record' ? '当前策略：仅留证放行' : '当前策略：阻断并走审批';
      return `<div class="lfBlock ifBlock ${state.selectedChainItemUid === it.uid ? 'selected' : ''}" onclick="selectChainItem('${it.uid}')">
        <div class="row between lfBlockHead"><div class="row"><span class="lfBadge if">IF 条件路由</span><b>${h(condDef ? condDef.name : it.conditionCompId)}</b>${tag(actLabel, 'orange')}</div>${moveBtns}</div>
        <div class="ifBranches">
          <div class="ifBranch trueB"><em>TRUE 分支</em><b>${h(tDef ? tDef.name : it.trueCompId)}</b><small>${h(it.trueCompId)}</small></div>
          <div class="ifBranch falseB"><em>FALSE 分支</em><b>${h(fDef ? fDef.name : it.falseCompId)}</b><small>${h(it.falseCompId)}</small></div>
        </div>
      </div>`;
    }

    const def = getCompDef(it.compId);
    const paramSummary = (def?.paramsSchema || []).map(f => `${f.label}: ${it.params?.[f.key] ?? f.defaultValue}${f.unit || ''}`).join(' · ');
    return `<div class="lfNode ${state.selectedChainItemUid === it.uid ? 'selected' : ''} ${it.enabled === false ? 'disabled' : ''}" onclick="selectChainItem('${it.uid}')">
      <div class="row between">
        <div class="row"><span class="lfBadge then">THEN ${idx + 1}</span><b>${ico(def?.icon || 'Zap', 14)} ${h(def ? def.name : it.compId)}</b>${def?.official === false ? tag('非官方', 'orange') : ''}</div>
        ${moveBtns}
      </div>
      <div class="lfSub">${h(it.compId)} · ${h(def ? def.jar : '')}${paramSummary ? ' · <b>' + h(paramSummary) + '</b>' : ''}</div>
    </div>`;
  }).join('<div class="lfArrow">' + ico('ArrowDown', 14) + '</div>');

  const sim = state.lfSim;
  const order = getOrderOrDefault(tpl.orderKey);
  const simRes = state.lfSimResult && state.lfSimResult.chainId === chain.id ? state.lfSimResult.result : null;

  return `<div class="lfEditorGrid">
    <aside class="card palettePanel">
      <div class="panelHead row between">
        <div><h3>插件组件库</h3><small>同进程 Java JAR · D-27</small></div>
        <button type="button" class="btn link" onclick="go('plugins')">安装插件</button>
      </div>
      <div class="paletteScroll">${compGroupsHtml}</div>
    </aside>

    <section class="card lfCanvasCard">
      <div class="stageToolbar row between wrap">
        <div class="row wrap">
          <span class="canvasTitle">${ico('Zap', 15)} ${h(chain.name)}</span>
          ${refNodes.length ? tag('绑定节点：' + refNodes.map(r => r.label).join('、'), 'blue') : ''}
        </div>
        <div class="row">
          ${btn('添加并行 WHEN 组', 'addChainWhenBlock()', 'Split', 'small')}
          ${confirmBtn('试跑组件链', 'runLiteFlowSandbox()', 'Play')}
        </div>
      </div>

      <div class="lfCanvasBody">
        <div class="lfStartPill">Flowable 节点触发调用（单次本地事务内执行 · D-29 / D-33）</div>
        <div class="lfArrow">${ico('ArrowDown', 14)}</div>
        ${chainItemsHtml || '<div class="blankDropCard">空白组件链 · 点击左侧插件组件库的「+ 串行」或「+ 并行」从零组合节点执行逻辑</div>'}
        <div class="lfArrow">${ico('ArrowDown', 14)}</div>
        <div class="lfEndPill">返回声明结果码给 Flowable 网关（不私自跳转 · D-34）</div>

        <div class="elBox">
          <div class="row between"><b>实时 LiteFlow EL 表达式</b><span class="subSmall">声明式规则，禁止编写脚本（D-30）</span></div>
          <pre>${h(compileLiteFlowEL(chain))}</pre>
        </div>

        <div class="sandboxBox">
          <div class="row between wrap">
            <b>${ico('CirclePlay', 15)} 组件链沙箱试跑</b>
            <div class="row wrap simInputs">
              <label>毛重(kg)<input type="number" value="${sim.gross ?? order.gross}" oninput="state.lfSim.gross=Number(this.value)"></label>
              <label>皮重(kg)<input type="number" value="${sim.tare ?? order.tare}" oninput="state.lfSim.tare=Number(this.value)"></label>
              <label>送货量(${order.unit})<input type="number" step="any" value="${sim.ship ?? order.qty}" oninput="state.lfSim.ship=Number(this.value)"></label>
              <label class="simCheck"><input type="checkbox" ${sim.deviceAlarm ? 'checked' : ''} onchange="state.lfSim.deviceAlarm=this.checked">模拟设备告警</label>
              <label class="simCheck"><input type="checkbox" ${sim.plateMatch === false ? 'checked' : ''} onchange="state.lfSim.plateMatch=!this.checked">车牌不符</label>
            </div>
          </div>
          ${simRes ? `<div class="simResult">
            <div class="row between wrap simResultHead">
              <div class="row">返回 Flowable 结果码：${tag(simRes.resultCode, simRes.resultCode === 'PASS' ? 'green' : 'orange', true)}
              ${simRes.formulaText ? `<span class="simFormula">${h(simRes.formulaText)}</span>` : ''}</div>
              <small class="muted">总耗时 ${simRes.totalMs} ms · ${simRes.trace.length} 个组件</small>
            </div>
            <div class="traceList">${simRes.trace.map(t => `<div class="traceRow ${t.status}">
              <span class="trMode">${h(t.mode)}</span>
              <b>${h(t.compName)}</b>
              <span class="trOut">${h(t.output)}</span>
              <time>${t.durationMs}ms</time>
            </div>`).join('')}</div>
          </div>` : '<p class="subSmall">调整上方模拟输入，点击右上角“试跑组件链”即可观察逐步执行轨迹与最终返回结果码。</p>'}
        </div>
      </div>
    </section>

    <aside class="card inspectorPanel">
      ${renderChainItemInspector(chain, selItem)}
    </aside>
  </div>`;
}

function renderChainItemInspector(chain, item) {
  if (!item) return '<div class="empty">添加并点击中间画布的组件以配置规则参数</div>';
  if (item.type === 'when') {
    return `<div class="panelHead"><h3>并行组配置</h3><small>LiteFlow WHEN(...)</small></div>
      <div class="inspectorBody">
        ${field('并行组名称', `<input value="${h(item.label || '')}" oninput="updateChainWhenLabel('${item.uid}',this.value)">`)}
        <p class="softSmall">组内组件在单次节点调用内并发执行，全部完成后汇总进入下一步。</p>
      </div>`;
  }
  if (item.type === 'if') {
    const condDef = getCompDef(item.conditionCompId);
    const paramsHtml = (condDef?.paramsSchema || []).map(f => renderParamField(f, item.conditionParams?.[f.key] ?? f.defaultValue, `updateChainIfParam('${item.uid}','${f.key}',VALUE)`)).join('');
    return `<div class="panelHead"><h3>条件路由组件</h3><small>${h(item.conditionCompId)}</small></div>
      <div class="inspectorBody">
        ${pair('所属插件', h(condDef ? `${condDef.pluginName} V${condDef.pluginVersion}` : ''))}
        <div class="divider"></div>
        ${paramsHtml}
        <p class="softSmall">规则判断逻辑由插件 Java 代码实现，模板只配置插件声明的参数值（D-23）。</p>
      </div>`;
  }

  const def = getCompDef(item.compId);
  const plugin = def ? getPlugin(def.pluginId) : null;
  const paramsHtml = (def?.paramsSchema || []).map(f => renderParamField(f, item.params?.[f.key] ?? f.defaultValue, `updateChainNodeParam('${item.uid}','${f.key}',VALUE)`)).join('');

  return `<div class="panelHead row between">
    <div><h3>${h(def ? def.name : item.compId)}</h3><small>${h(item.compId)}</small></div>
    ${def?.official === false ? tag('非官方', 'orange') : tag('官方插件', 'blue')}
  </div>
  <div class="inspectorBody">
    <div class="softSmall">${h(def ? def.description : '')}</div>
    ${pair('Java JAR 包', `<code>${h(def ? def.jar : '')}</code>`)}
    ${pair('数据 Schema', `<code>${h(plugin ? plugin.dbSchema : '')}</code>`)}
    <label class="amisCheck row" style="margin:10px 0"><input type="checkbox" ${item.enabled !== false ? 'checked' : ''} onchange="toggleChainItemEnabled('${item.uid}',this.checked)"><span>启用此组件（关闭后从 EL 中排除）</span></label>
    <div class="divider"></div>
    <div class="row between"><b>插件声明的规则参数（D-23）</b><small class="muted">不可写脚本</small></div>
    <div class="paramFields">${paramsHtml || '<p class="subSmall">此组件无须额外参数配置。</p>'}</div>
  </div>`;
}

function renderParamField(f, val, exprTpl) {
  const mk = rawExpr => exprTpl.replace('VALUE', rawExpr);
  if (f.type === 'boolean') {
    return `<label class="amisCheck row"><input type="checkbox" ${val ? 'checked' : ''} onchange="${mk('this.checked')}"><span>${h(f.label)}</span></label>`;
  }
  if (f.type === 'select') {
    return field(f.label, `<select onchange="${mk('this.value')}">${(f.options || []).map(o => `<option value="${h(o.value)}" ${o.value === val ? 'selected' : ''}>${h(o.label)}</option>`).join('')}</select>`);
  }
  if (f.type === 'number') {
    return field(f.label + (f.unit ? `（${f.unit}）` : ''), `<input type="number" step="any" min="${f.min ?? ''}" max="${f.max ?? ''}" value="${h(val)}" oninput="${mk('Number(this.value)')}">` + (f.hint ? `<small class="fieldHint">${h(f.hint)}</small>` : ''));
  }
  return field(f.label, `<input value="${h(val)}" oninput="${mk('this.value')}">`);
}

function findChainItem(chain, itemUid) {
  for (const it of chain.items) {
    if (it.uid === itemUid) return { item: it, parentList: chain.items };
    if (it.type === 'when') {
      const idx = (it.children || []).findIndex(c => c.uid === itemUid);
      if (idx >= 0) return { item: it.children[idx], parentList: it.children };
    }
  }
  return null;
}

function selectChainItem(itemUid) { state.selectedChainItemUid = itemUid; render(); }
function addChainComponent(compId, mode) {
  const tpl = getStudioDraft();
  const chain = tpl.chains[state.selectedChainId];
  const def = getCompDef(compId);
  if (!chain || !def) return;
  const params = {};
  for (const f of def.paramsSchema || []) params[f.key] = f.defaultValue;
  const item = { uid: uid('ci'), type: 'node', compId, enabled: true, params };
  if (mode === 'when') {
    let whenBlock = chain.items.find(x => x.uid === state.selectedChainItemUid && x.type === 'when') || chain.items.find(x => x.type === 'when');
    if (!whenBlock) {
      whenBlock = { uid: uid('cw'), type: 'when', label: '并行执行组', children: [] };
      chain.items.push(whenBlock);
    }
    whenBlock.children.push(item);
  } else {
    chain.items.push(item);
  }
  state.selectedChainItemUid = item.uid;
  state.lfSimResult = null;
  render();
  toast('已添加组件：' + def.name);
}
function addChainWhenBlock() {
  const tpl = getStudioDraft();
  const chain = tpl.chains[state.selectedChainId];
  if (!chain) return;
  const wb = { uid: uid('cw'), type: 'when', label: '并行校验组', children: [] };
  chain.items.push(wb);
  state.selectedChainItemUid = wb.uid;
  render();
}
function moveChainItem(itemUid, delta) {
  const tpl = getStudioDraft();
  const chain = tpl.chains[state.selectedChainId];
  const idx = chain.items.findIndex(x => x.uid === itemUid);
  const next = idx + delta;
  if (idx < 0 || next < 0 || next >= chain.items.length) return;
  const [m] = chain.items.splice(idx, 1);
  chain.items.splice(next, 0, m);
  render();
}
function deleteChainItem(itemUid) {
  const tpl = getStudioDraft();
  const chain = tpl.chains[state.selectedChainId];
  const found = findChainItem(chain, itemUid);
  if (!found) return;
  const idx = found.parentList.findIndex(x => x.uid === itemUid);
  if (idx >= 0) found.parentList.splice(idx, 1);
  state.selectedChainItemUid = null;
  state.lfSimResult = null;
  render();
}
function toggleChainItemEnabled(itemUid, enabled) {
  const tpl = getStudioDraft();
  const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
  if (!found) return;
  found.item.enabled = enabled;
  render();
}
function updateChainWhenLabel(itemUid, val) {
  const tpl = getStudioDraft();
  const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
  if (found) found.item.label = val;
  updateStudioDirtyBadge();
}
function updateChainNodeParam(itemUid, key, val) {
  const tpl = getStudioDraft();
  const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
  if (!found) return;
  found.item.params = found.item.params || {};
  found.item.params[key] = val;
  state.lfSimResult = null;
  updateStudioDirtyBadge();
  const el = document.querySelector('.elBox pre');
  if (el) el.textContent = compileLiteFlowEL(tpl.chains[state.selectedChainId]);
}
function updateChainIfParam(itemUid, key, val) {
  const tpl = getStudioDraft();
  const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
  if (!found) return;
  found.item.conditionParams = found.item.conditionParams || {};
  found.item.conditionParams[key] = val;
  state.lfSimResult = null;
  render();
}
function runLiteFlowSandbox() {
  const tpl = getStudioDraft();
  const chain = tpl.chains[state.selectedChainId];
  const order = getOrderOrDefault(tpl.orderKey);
  const res = executeLiteFlowChain(chain, {
    orderKey: tpl.orderKey,
    gross: state.lfSim.gross ?? order.gross,
    tare: state.lfSim.tare ?? order.tare,
    ship: state.lfSim.ship ?? order.qty,
    plateMatch: state.lfSim.plateMatch,
    deviceAlarm: state.lfSim.deviceAlarm,
    formValues: { unloadChecked: true, slumpMm: 175, damagePct: 1.5 }
  });
  state.lfSimResult = { chainId: chain.id, result: res };
  render();
  toast(`试跑完成：返回 ${res.resultCode}（耗时 ${res.totalMs}ms）`);
}

// =========================================================================
// 3. CUSTOM PAGE EDITOR — AMIS / AMIS-EDITOR (DRILLED DOWN FROM NODE)
// =========================================================================
function renderAmisEditor(tpl) {
  const pageKeys = Object.keys(tpl.pages);
  const pg = tpl.pages[state.selectedPageId] || tpl.pages[pageKeys[0]];
  if (!pg) return '<div class="empty">当前节点尚未创建交互页面，请返回主流程新建。</div>';

  const refNodes = tpl.flow.nodes.filter(n => n.pageId === pg.id);
  const selBlock = (pg.blocks || []).find(b => b.uid === state.selectedAmisBlockUid) || pg.blocks?.[0] || null;
  if (selBlock) state.selectedAmisBlockUid = selBlock.uid;

  const pluginWidgets = listInstalledWidgets();
  const previewCtx = {
    orderKey: tpl.orderKey,
    formValues: state.amisPreviewValues,
    previewOnly: true,
    showPluginOrigin: true
  };

  const canvasBlocksHtml = state.amisPreviewMode
    ? `<div class="amisLivePreview">${renderAmisPageGrid(pg, previewCtx)}</div>`
    : `<div class="amisGrid editMode">${(pg.blocks || []).map((b, idx) => {
        const isSel = selBlock && selBlock.uid === b.uid;
        return `<div class="amisCell amisEditBlock ${b.width === 'half' ? 'half' : 'full'} ${isSel ? 'selected' : ''} ${b.source === 'plugin' ? 'isPlugin' : ''}" onclick="selectAmisBlock('${b.uid}')">
          <div class="amisBlockBar row between">
            <span class="bTypeTag ${b.source}">${b.source === 'plugin' ? ico('Plug', 11) + ' 插件专页' : 'AMIS · ' + b.type}${b.name ? ' · ' + h(b.name) : ''}</span>
            <div class="miniActs">
              <button type="button" title="切换半宽/全宽" onclick="event.stopPropagation();toggleAmisWidth('${b.uid}')">${b.width === 'half' ? '½' : '1'}</button>
              <button type="button" title="上移" onclick="event.stopPropagation();moveAmisBlock('${b.uid}',-1)" ${idx === 0 ? 'disabled' : ''}>${ico('ArrowUp', 12)}</button>
              <button type="button" title="下移" onclick="event.stopPropagation();moveAmisBlock('${b.uid}',1)" ${idx === pg.blocks.length - 1 ? 'disabled' : ''}>${ico('ArrowDown', 12)}</button>
              <button type="button" title="复制" onclick="event.stopPropagation();duplicateAmisBlock('${b.uid}')">${ico('Copy', 12)}</button>
              <button type="button" title="删除" onclick="event.stopPropagation();deleteAmisBlock('${b.uid}')">${ico('Trash2', 12)}</button>
            </div>
          </div>
          <div class="amisBlockInner">${renderAmisFieldHtml(b, { ...previewCtx, showPluginOrigin: false })}</div>
        </div>`;
      }).join('') || '<div class="amisCell full"><div class="blankDropCard">空白页面画布 · 点击左侧「AMIS 标准组件」或「插件专用前端组件」从零搭建节点页面</div></div>'}</div>`;

  return `<div class="amisEditorGrid">
    <aside class="card palettePanel">
      <div class="panelHead"><h3>组件物料库</h3><small>AMIS + 插件专页 · D-36</small></div>
      <div class="paletteScroll">
        <div class="palSectionTitle">AMIS 标准表单与布局组件</div>
        <div class="amisPalGrid">
          ${AMIS_PALETTE.map(c => `<button type="button" class="amisPalChip" onclick="addAmisBlock('${c.type}')">${ico(c.icon, 14)}<span>${h(c.label)}</span></button>`).join('')}
        </div>
        <div class="divider"></div>
        <div class="row between palSectionTitle"><span>插件专用前端组件（硬件/实时）</span><button type="button" class="btn link" onclick="go('plugins')">扩展</button></div>
        <div class="pluginWidgetList">
          ${pluginWidgets.map(w => `<button type="button" class="palBtn pluginW" onclick="addPluginWidgetBlock('${w.id}')">
            <span class="palIco ${w.official ? 'blue' : 'orange'}">${ico(w.icon, 15)}</span>
            <div><b>${h(w.name)}</b><small>${h(w.previewBadge)}</small></div>
          </button>`).join('')}
        </div>
      </div>
    </aside>

    <section class="card amisStageCard">
      <div class="stageToolbar row between wrap">
        <div class="row wrap">
          <span class="canvasTitle">${ico('PanelsTopLeft', 15)} ${h(pg.name)}</span>
          ${refNodes.length ? tag('挂载节点：' + refNodes.map(r => r.label).join('、'), 'blue') : ''}
        </div>
        <div class="row">
          ${seg([
            ['pc', 'PC Web', "state.amisViewport='pc';render()", 'Monitor'],
            ['h5', '移动 H5', "state.amisViewport='h5';render()", 'Smartphone']
          ], state.amisViewport)}
          ${seg([
            [false, '设计画布', 'state.amisPreviewMode=false;render()', 'SquarePen'],
            [true, '实时预览', 'state.amisPreviewMode=true;render()', 'Eye']
          ], state.amisPreviewMode)}
        </div>
      </div>
      <div class="amisCanvasWrap">
        <div class="amisDeviceFrame ${state.amisViewport}">
          <div class="amisFrameHead row between">
            <b>${h(pg.name)}</b>
            <span class="subSmall">${state.amisViewport === 'h5' ? '移动 H5 · 390px 视图' : 'PC Web 视图'} · ${state.amisPreviewMode ? '实时交互预览' : '点击组件配置属性'}</span>
          </div>
          ${canvasBlocksHtml}
        </div>
      </div>
    </section>

    <aside class="card inspectorPanel">
      <div class="panelHead row between">
        <div class="seg smallSeg">
          <button type="button" class="btn ${state.amisRightTab === 'props' ? 'on' : ''}" onclick="state.amisRightTab='props';render()">属性配置</button>
          <button type="button" class="btn ${state.amisRightTab === 'json' ? 'on' : ''}" onclick="state.amisRightTab='json';render()">AMIS JSON</button>
        </div>
      </div>
      <div class="inspectorBody">
        ${state.amisRightTab === 'json' ? renderAmisJsonInspector(pg) : renderAmisPropInspector(pg, selBlock)}
      </div>
    </aside>
  </div>`;
}

function renderAmisPropInspector(pg, b) {
  if (!b) return '<div class="empty">添加并点击画布中的组件以编辑属性</div>';
  if (b.source === 'plugin') {
    const wDef = getWidgetDef(b.type);
    return `
      ${pair('组件来源', tag(wDef?.official === false ? '非官方插件专用组件' : '官方插件专用组件', wDef?.official === false ? 'orange' : 'blue'))}
      ${pair('插件包', `<code>${h(wDef ? wDef.jar : b.pluginId)}</code>`)}
      ${field('组件标题', `<input value="${h(b.label)}" oninput="updateAmisBlock('${b.uid}','label',this.value)">`)}
      ${b.type === 'plugin:weigh-meter' ? field('采集阶段', `<select onchange="updateAmisBlockProp('${b.uid}','stage',this.value)"><option value="gross" ${b.props?.stage !== 'tare' ? 'selected' : ''}>进场毛重</option><option value="tare" ${b.props?.stage === 'tare' ? 'selected' : ''}>出场皮重</option></select>`) : ''}
      ${b.type === 'plugin:dual-camera' ? `<label class="amisCheck row"><input type="checkbox" ${b.props?.showRear !== false ? 'checked' : ''} onchange="updateAmisBlockProp('${b.uid}','showRear',this.checked)"><span>显示车尾第二路视频</span></label>` : ''}
      ${b.type === 'plugin:e-sign' ? field('签字人说明', `<input value="${h(b.props?.signerRole || '')}" oninput="updateAmisBlockProp('${b.uid}','signerRole',this.value)">`) : ''}
      <div class="softSmall">依据 D-36：实时读数、视频抓拍、手写签名与复杂计算卡由插件前端提供并嵌入平台统一外壳，不强塞进通用低代码表单。</div>`;
  }

  return `
    ${field('组件标题（label）', `<input value="${h(b.label || '')}" oninput="updateAmisBlock('${b.uid}','label',this.value)">`)}
    ${b.type !== 'alert' && b.type !== 'divider' && b.type !== 'tpl' ? field('字段绑定名（name）', `<input value="${h(b.name || '')}" oninput="updateAmisBlock('${b.uid}','name',this.value)">`) : ''}
    ${field('栅格宽度', `<select onchange="updateAmisBlock('${b.uid}','width',this.value)"><option value="full" ${b.width !== 'half' ? 'selected' : ''}>整行（12 栅格）</option><option value="half" ${b.width === 'half' ? 'selected' : ''}>半行（6 栅格）</option></select>`)}
    ${['input-text', 'input-number', 'textarea'].includes(b.type) ? field('占位提示（placeholder）', `<input value="${h(b.placeholder || '')}" oninput="updateAmisBlock('${b.uid}','placeholder',this.value)">`) : ''}
    ${b.type === 'input-number' ? field('数值单位（suffix）', `<input value="${h(b.unit || '')}" oninput="updateAmisBlock('${b.uid}','unit',this.value)">`) : ''}
    ${['input-text', 'input-number', 'select', 'radios'].includes(b.type) ? field('默认值（value）', `<input value="${h(b.defaultValue ?? '')}" oninput="updateAmisBlock('${b.uid}','defaultValue',this.value)">`) : ''}
    ${['select', 'radios'].includes(b.type) ? field('可选项（用逗号分隔）', `<input value="${h((b.options || []).join('，'))}" onchange="updateAmisOptions('${b.uid}',this.value)">`) : ''}
    ${b.type === 'alert' || b.type === 'tpl' ? field('提示文本内容', `<textarea oninput="updateAmisBlock('${b.uid}','text',this.value)">${h(b.text || '')}</textarea>`) : ''}
    ${b.type === 'alert' ? field('提示级别', `<select onchange="updateAmisBlock('${b.uid}','level',this.value)"><option value="info" ${b.level === 'info' ? 'selected' : ''}>信息蓝</option><option value="warning" ${b.level === 'warning' ? 'selected' : ''}>警示橙</option><option value="success" ${b.level === 'success' ? 'selected' : ''}>通过绿</option></select>`) : ''}
    ${!['alert', 'divider', 'tpl', 'table'].includes(b.type) ? `
      <label class="amisCheck row"><input type="checkbox" ${b.required ? 'checked' : ''} onchange="updateAmisBlock('${b.uid}','required',this.checked)"><span>设为必填（服务端与前端同步校验）</span></label>
      <label class="amisCheck row"><input type="checkbox" ${b.readOnly ? 'checked' : ''} onchange="updateAmisBlock('${b.uid}','readOnly',this.checked)"><span>只读显示</span></label>` : ''}
    <div class="divider"></div>
    <p class="subSmall">发布模板后，现场工作台执行该节点时将实时渲染此页面并采集字段写入收发单审计记录。</p>`;
}

function renderAmisJsonInspector(pg) {
  const jsonStr = JSON.stringify(toAmisJson(pg), null, 2);
  return `<p class="subSmall">标准 AMIS JSON Schema（插件专页以 <code>type: "custom"</code> 声明嵌入）。</p>
    <textarea id="amisJsonBox" class="codeTextarea">${h(jsonStr)}</textarea>
    <div class="row between" style="margin-top:10px">
      ${btn('复制 JSON', 'copyText($("amisJsonBox").value)', 'ClipboardCopy', 'small')}
      ${confirmBtn('校验并应用', 'applyAmisJson()', 'Check')}
    </div>`;
}

function selectAmisBlock(uidVal) { state.selectedAmisBlockUid = uidVal; render(); }
function addAmisBlock(type) {
  const tpl = getStudioDraft();
  const pg = tpl.pages[state.selectedPageId];
  const pal = AMIS_PALETTE.find(x => x.type === type);
  if (!pg || !pal) return;
  const nb = { uid: uid('b'), source: 'amis', type, ...clone(pal.def) };
  if (nb.name && pg.blocks.some(x => x.name === nb.name)) nb.name = nb.name + '_' + (pg.blocks.length + 1);
  pg.blocks.push(nb);
  state.selectedAmisBlockUid = nb.uid;
  render();
  toast('已添加 AMIS 组件：' + nb.label);
}
function addPluginWidgetBlock(widgetId) {
  const tpl = getStudioDraft();
  const pg = tpl.pages[state.selectedPageId];
  const w = getWidgetDef(widgetId);
  if (!pg || !w) return;
  const nb = { uid: uid('bw'), source: 'plugin', type: w.id, pluginId: w.pluginId, label: w.name, width: 'full', props: clone(w.defaultProps || {}) };
  pg.blocks.push(nb);
  pg.pageKind = 'hybrid';
  state.selectedAmisBlockUid = nb.uid;
  render();
  toast('已嵌入插件专用组件：' + w.name);
}
function moveAmisBlock(uidVal, delta) {
  const pg = getStudioDraft().pages[state.selectedPageId];
  const idx = pg.blocks.findIndex(b => b.uid === uidVal);
  const nxt = idx + delta;
  if (idx < 0 || nxt < 0 || nxt >= pg.blocks.length) return;
  const [m] = pg.blocks.splice(idx, 1);
  pg.blocks.splice(nxt, 0, m);
  render();
}
function toggleAmisWidth(uidVal) {
  const b = getStudioDraft().pages[state.selectedPageId].blocks.find(x => x.uid === uidVal);
  if (!b) return;
  b.width = b.width === 'half' ? 'full' : 'half';
  render();
}
function duplicateAmisBlock(uidVal) {
  const pg = getStudioDraft().pages[state.selectedPageId];
  const idx = pg.blocks.findIndex(b => b.uid === uidVal);
  if (idx < 0) return;
  const copy = clone(pg.blocks[idx]);
  copy.uid = uid('b');
  if (copy.name) copy.name += '_copy';
  pg.blocks.splice(idx + 1, 0, copy);
  state.selectedAmisBlockUid = copy.uid;
  render();
}
function deleteAmisBlock(uidVal) {
  const pg = getStudioDraft().pages[state.selectedPageId];
  pg.blocks = pg.blocks.filter(b => b.uid !== uidVal);
  state.selectedAmisBlockUid = pg.blocks[0]?.uid || null;
  render();
}
function updateAmisBlock(uidVal, field, val) {
  const pg = getStudioDraft().pages[state.selectedPageId];
  const b = pg.blocks.find(x => x.uid === uidVal);
  if (!b) return;
  b[field] = val;
  if (['width', 'required', 'readOnly', 'level'].includes(field)) render();
  else {
    updateStudioDirtyBadge();
    const cell = document.querySelector(`.amisEditBlock.selected .amisBlockInner`);
    if (cell) cell.innerHTML = renderAmisFieldHtml(b, { orderKey: getStudioDraft().orderKey, formValues: state.amisPreviewValues, previewOnly: true, showPluginOrigin: false });
  }
}
function updateAmisOptions(uidVal, raw) {
  const b = getStudioDraft().pages[state.selectedPageId].blocks.find(x => x.uid === uidVal);
  if (!b) return;
  b.options = raw.split(/[,，]/).map(s => s.trim()).filter(Boolean);
  render();
}
function updateAmisBlockProp(uidVal, key, val) {
  const b = getStudioDraft().pages[state.selectedPageId].blocks.find(x => x.uid === uidVal);
  if (!b) return;
  b.props = b.props || {};
  b.props[key] = val;
  render();
}
function applyAmisJson() {
  try {
    const parsed = JSON.parse($('amisJsonBox').value);
    const pg = getStudioDraft().pages[state.selectedPageId];
    if (parsed.title) pg.name = parsed.title;
    const formBody = parsed.body?.[0]?.body;
    if (Array.isArray(formBody)) {
      pg.blocks = formBody.map(item => item.type === 'custom'
        ? { uid: uid('bw'), source: 'plugin', type: item.id, pluginId: (item.plugin || '').split('@')[0], label: item.label || item.id, width: 'full', props: item.props || {} }
        : { uid: uid('b'), source: 'amis', type: item.type || 'input-text', name: item.name, label: item.label || item.body || item.tpl || '字段', required: !!item.required, readOnly: !!item.readOnly, placeholder: item.placeholder, unit: item.suffix, defaultValue: item.value, options: item.options, level: item.level, text: item.body || item.tpl, width: item.columnClassName === 'col-sm-6' ? 'half' : 'full' }
      );
    }
    render();
    toast('已应用 AMIS JSON Schema');
  } catch (err) {
    toast('JSON 格式有误：' + err.message);
  }
}

// ---------- Template Validation, Preview, Publish & Blank Creation ----------
function updateStudioDirtyBadge() {
  const head = document.querySelector('.studioPageHead .wrap');
  if (!head) return;
  const pub = state.templates[state.templateKey];
  if (pub && pub.version > 0 && isTemplateDirty() && !head.querySelector('.dirtyTag')) {
    head.insertAdjacentHTML('beforeend', `<span class="tag orange dirtyTag"><i class="dot"></i>有未发布修改</span>`);
  }
}

function validateTemplateForPublish(tpl) {
  const bizNodes = tpl.flow.nodes.filter(n => n.type !== 'start' && n.type !== 'end');
  if (!bizNodes.length) {
    return { ok: false, msg: '流程画布尚无业务节点，请至少添加一个现场作业或审批节点后再发布。' };
  }
  const missingCap = bizNodes.find(n => n.type === 'task' && !n.capabilityId);
  if (missingCap) {
    state.selectedFlowNodeId = missingCap.id;
    state.studioView = 'flowable';
    render();
    return { ok: false, msg: `节点「${missingCap.label}」尚未绑定插件能力，请在右侧属性栏选择插件能力。` };
  }
  const start = tpl.flow.nodes.find(n => n.type === 'start');
  const end = tpl.flow.nodes.find(n => n.type === 'end');
  if (start && end) {
    const seen = new Set([start.id]);
    const q = [start.id];
    while (q.length) {
      const cur = q.shift();
      for (const e of tpl.flow.edges.filter(x => x.from === cur)) {
        if (!seen.has(e.to)) { seen.add(e.to); q.push(e.to); }
      }
    }
    if (!seen.has(end.id)) {
      return { ok: false, msg: '流程尚未连通至「结束」节点，请在末尾节点的“流出连线”中连接到结束事件。' };
    }
  }
  return { ok: true };
}

function openTemplatePreview() {
  const tpl = getStudioDraft();
  const order = getOrderOrDefault(tpl.orderKey);
  const pol = getTemplatePolicySummary(tpl);
  const chains = Object.values(tpl.chains || {});
  const qtyChain = chains.find(c => c.items.some(i => ['cmp_density_calc', 'cmp_rebar_ton_calc', 'cmp_return_damage_calc'].includes(i.compId))) || chains[0];
  const sim = qtyChain
    ? executeLiteFlowChain(qtyChain, { orderKey: tpl.orderKey, gross: order.gross, tare: order.tare, ship: order.qty, formValues: { unloadChecked: true, damagePct: 1.5 } })
    : { resultCode: 'PASS', computedQty: order.qty, diffPct: 0, formulaText: '当前模板尚未编排 LiteFlow 计算链', trace: [] };
  const steps = getOrderedFlowSteps(tpl.flow);

  modal('业务模板端到端试算 · ' + tpl.name, `
    <div class="soft">
      ${pair('主流程节点', steps.length ? steps.map(s => s.label).join(' → ') : '未连通主流程')}
      ${pair('试算输出', sim.formulaText || fmtQty(tpl.orderKey, sim.computedQty))}
      ${pair('返回结果码', tag(sim.resultCode, sim.resultCode === 'PASS' ? 'green' : 'orange'))}
      ${pair('设备告警策略', pol.alarmAction === 'record' ? '仅留证放行' : '阻断并路由至审批人 ' + pol.approver)}
    </div>
    ${sim.trace.length ? `<div class="traceList">${sim.trace.map(t => `<div class="traceRow ${t.status}"><span class="trMode">${h(t.mode)}</span><b>${h(t.compName)}</b><span class="trOut">${h(t.output)}</span><time>${t.durationMs}ms</time></div>`).join('')}</div>` : ''}
    <p class="hint">试算使用当前草稿中的 Flowable 拓扑、LiteFlow 参数和模拟读数，不生成单据也不占用收货额度。</p>`,
    btn('返回编辑', 'closeLayer()') + confirmBtn(state.templates[state.templateKey].version === 0 ? '发布首版 V1' : '发布新版本', 'openPublishModal()', 'Send'), true);
}

function openPublishModal() {
  const key = state.templateKey;
  const tpl = getStudioDraft(key);
  const check = validateTemplateForPublish(tpl);
  if (!check.ok) return toast(check.msg);

  const pub = state.templates[key];
  const nextV = pub.version + 1;
  const pins = collectUsedPluginPins(tpl);
  const pinnedList = Object.entries(pins).map(([pid, ver]) => {
    const p = getPlugin(pid);
    return `${p ? p.name : pid} @ V${ver}${p?.official === false ? ' (非官方)' : ''}`;
  }).join('、') || '无外部插件依赖';

  modal(`发布业务模板 · ${tpl.name} V${nextV}`, `
    ${pair('发布范围', '东澜建设集团 · 滨江新城二期项目')}
    ${pair('发布版本', pub.version === 0 ? '首版 V1（发布后即可在工作台建单运行）' : `V${nextV}（原 V${pub.version} 永久保留用于历史复算）`)}
    ${pair('主流程节点数', `${tpl.flow.nodes.length} 节点 / ${tpl.flow.edges.length} 连线`)}
    ${pair('组件链 / 页面', `${Object.keys(tpl.chains).length} 条 LiteFlow 链 · ${Object.keys(tpl.pages).length} 个 AMIS/插件页`)}
    ${pair('固定插件版本', pinnedList)}
    <p class="hint">依据 D-31：发布后仅新建的物资收发单采用 V${nextV}；已在途和已完结单据继续按建单时锁定的旧版本快照运行与复算。</p>`,
    cancel() + confirmBtn(`确认发布 V${nextV}`, 'publishTemplateNow()', 'Send'));
}

function collectUsedPluginPins(tpl) {
  const pins = { ...(tpl.pluginPins || {}) };
  for (const n of tpl.flow.nodes) {
    const c = n.capabilityId ? getCapability(n.capabilityId) : null;
    if (c) pins[c.pluginId] = c.pluginVersion;
  }
  for (const ch of Object.values(tpl.chains || {})) {
    const addComp = cid => {
      const def = cid ? getCompDef(cid) : null;
      if (def) pins[def.pluginId] = def.pluginVersion;
    };
    for (const it of ch.items || []) {
      if (it.type === 'node') addComp(it.compId);
      else if (it.type === 'when') (it.children || []).forEach(c => addComp(c.compId));
      else if (it.type === 'if') { addComp(it.conditionCompId); addComp(it.trueCompId); addComp(it.falseCompId); }
    }
  }
  for (const pg of Object.values(tpl.pages || {})) {
    for (const b of pg.blocks || []) {
      if (b.pluginId) {
        const p = getPlugin(b.pluginId);
        if (p) pins[p.id] = p.version;
      }
    }
  }
  return pins;
}

function publishTemplateNow() {
  const key = state.templateKey;
  const tpl = clone(getStudioDraft(key));
  tpl.version = state.templates[key].version + 1;
  tpl.publishedAt = `${DAY} ${clockNow().slice(0, 5)}`;
  tpl.pluginPins = collectUsedPluginPins(tpl);
  state.templates[key] = tpl;
  delete state.drafts[key];
  render();
  modal('发布成功', `
    <p><b>${h(tpl.name)} V${tpl.version}</b> 已作为不可变版本发布。</p>
    <p class="hint">现在新建一张收发单，即可在收货工作台实时运行你刚刚编排的 Flowable 流程、LiteFlow 组件链和 AMIS 页面。</p>`,
    btn('留在工作室', 'closeLayer()') + confirmBtn('新建收发单验证 V' + tpl.version, `openNewJobModal('${key}')`, 'Truck'));
}

function openNewTemplateModal() {
  modal('新建空白业务模板', `
    <p class="sub">创建后进入空白 Flowable 画布，仅包含开始与结束事件，由你从零组合插件能力、LiteFlow 组件链与 AMIS 页面。</p>
    ${field('模板名称', `<input id="newTplName" required placeholder="例如：独立过磅、废旧物资外运、零星材料验收">`)}
    ${field('模板说明（选填）', `<textarea id="newTplSummary" placeholder="简要说明适用场景或现场作业边界"></textarea>`)}`,
    cancel() + confirmBtn('创建空白模板', 'createBlankTemplate()', 'Plus'));
}

function createBlankTemplate() {
  const name = $('newTplName').value.trim();
  const summary = ($('newTplSummary')?.value || '').trim();
  if (!name) return toast('请输入模板名称');
  const newKey = 'tpl_' + (Object.keys(state.templates).length + 1);
  state.templates[newKey] = {
    key: newKey,
    name,
    orderKey: null,
    version: 0,
    publishedAt: '',
    summary: summary || '从零编排的现场作业流程模板',
    pluginPins: {},
    flow: {
      nodes: [
        { id: 'n_start', type: 'start', label: '作业开始', x: 36, y: 170 },
        { id: 'n_end', type: 'end', label: '作业结束', x: 480, y: 170, endAction: 'lock_qty' }
      ],
      edges: []
    },
    chains: {},
    pages: {}
  };
  delete state.drafts[newKey];
  state.templateKey = newKey;
  state.studioView = 'flowable';
  state.selectedFlowNodeId = 'n_start';
  state.selectedChainId = null;
  state.selectedPageId = null;
  state.selectedChainItemUid = null;
  state.selectedAmisBlockUid = null;
  closeLayer();
  render();
  toast(`已创建空白模板「${name}」，请从左侧添加第一个节点`);
}

function openLegacyMap() {
  modal('旧系统 53 类业务场景 → 业务模板映射（D-11 / D-21）', `
    <p class="sub">新平台取消 53 个硬编码业务类型枚举，所有有效场景均通过插件 + 业务模板从零组合承接，无价值旧特例明确记录停用。</p>
    ${renderTable(['旧系统业务类型', '目标业务模板', '插件与组合方式'], LEGACY_53_MAP.map(r => `<tr><td><b>${h(r.legacy)}</b></td><td>${tag(r.target, r.target.includes('停用') ? 'gray' : 'blue')}</td><td>${h(r.how)}</td></tr>`))}`,
    confirmBtn('关闭', 'closeLayer()'), true);
}

// =========================================================================
// 4. CAPABILITY PLUGIN CENTER (D-25 ~ D-31)
// =========================================================================
function pluginCenterPage() {
  const installed = PLUGINS.filter(p => p.installed);
  const available = PLUGINS.filter(p => !p.installed);

  const cards = installed.map(p => `
    <article class="card pluginCard">
      <div class="row between wrap">
        <div class="row">
          <span class="palIco ${p.official ? 'blue' : 'orange'}">${ico('Plug', 18)}</span>
          <div>
            <h3>${h(p.name)}</h3>
            <div class="subSmall"><code>${h(p.jar)}</code> · 独立库 <code>${h(p.dbSchema)}</code></div>
          </div>
        </div>
        <div class="row">
          ${p.official ? tag('官方插件', 'blue', true) : tag('非官方 · 安装者自担风险', 'orange', true)}
          ${tag('V' + p.version, 'green')}
          ${(p.oldVersions || []).map(ov => tag('并存 V' + ov, 'gray')).join('')}
        </div>
      </div>
      <p class="pluginDesc">${h(p.summary)}</p>
      <div class="pluginExports">
        <div><small>Flowable 能力 (${p.capabilities.length})</small><div class="row wrap">${p.capabilities.map(c => tag(c.name, 'blue')).join('') || '<span class="muted">无</span>'}</div></div>
        <div><small>LiteFlow 组件 (${p.components.length})</small><div class="row wrap">${p.components.map(c => tag(c.name, 'purple')).join('') || '<span class="muted">无</span>'}</div></div>
        <div><small>专用前端组件 (${p.widgets.length})</small><div class="row wrap">${p.widgets.map(w => tag(w.name, 'green')).join('') || '<span class="muted">无（使用 AMIS）</span>'}</div></div>
      </div>
      <div class="pluginFoot row between">
        <span class="subSmall">作者：${h(p.author)} · 安装于 ${h(p.installedAt)} · 同进程本地事务</span>
        <button type="button" class="btn link" onclick="go('templates')">前往模板工作室选用 →</button>
      </div>
    </article>`).join('');

  return intro('能力插件中心',
    confirmBtn(`安装插件 JAR (${available.length})`, 'openInstallPluginModal()', 'PackagePlus'),
    tag('同进程 Java JAR · 单库独立 Schema', 'gray')) +
    `<div class="soft noticeBanner row between wrap">
      <div><b>插件扩展边界（D-27 / D-28 / D-29）</b>：所有业务插件均为同进程 Java JAR，共享本地事务但禁止跨 Schema SQL；平台允许自由安装非官方插件，保留来源标识，业务正确性风险由安装者承担。</div>
    </div>
    <div class="pluginGrid">${cards}</div>`;
}

function openInstallPluginModal() {
  const available = PLUGINS.filter(p => !p.installed);
  if (!available.length) {
    return modal('安装插件 JAR', '<p>当前演示仓库中的全部示例插件 JAR 均已安装，可直接到业务模板工作室的 Flowable / LiteFlow / AMIS 编辑器中选用。</p>', confirmBtn('前往模板工作室', "go('templates')"));
  }
  const list = available.map(p => `
    <div class="installCard">
      <div class="row between wrap">
        <div><b>${h(p.name)}</b> <code class="subSmall">${h(p.jar)}</code></div>
        ${p.official ? tag('官方插件', 'blue', true) : tag('非官方插件', 'orange', true)}
      </div>
      <p class="sub">${h(p.summary)}</p>
      <div class="row wrap" style="margin-bottom:10px">
        ${tag('Schema: ' + p.dbSchema, 'gray')}
        ${tag(`提供 ${p.capabilities.length} 能力 / ${p.components.length} 组件 / ${p.widgets.length} 专用前端`, 'blue')}
      </div>
      ${!p.official ? '<p class="warning" style="margin:8px 0">风险提示（D-28）：此 JAR 为非官方插件，平台不设强制认证门禁。插件将在同进程 JVM 运行，业务正确性风险由安装者自担。</p>' : ''}
      <div class="row between"><span class="subSmall">作者：${h(p.author)}</span>${confirmBtn('确认安装 JAR', `installPluginNow('${p.id}')`, 'PackagePlus')}</div>
    </div>`).join('');

  modal('安装业务能力插件（Java JAR）', list, cancel(), true);
}

function installPluginNow(pluginId) {
  const p = getPlugin(pluginId);
  if (!p) return;
  p.installed = true;
  p.installedAt = `${DAY} ${clockNow().slice(0, 5)}`;
  closeLayer();
  render();
  toast(`已安装 ${p.jar}，其能力、组件与前端部件已同步到模板工作室`);
}
