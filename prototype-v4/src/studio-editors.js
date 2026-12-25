// Libra Prototype V3 - Unified Template Catalog, Flowable/LiteFlow/AMIS Studio & Plugin Center

const QUICK_BUSINESS_NODES = [
  { key: 'weigh_gross', label: '进场称重', icon: 'Gauge', tone: 'purple', capId: 'cap_weigh_gross', actionLabel: '确认毛重并放行卸货', desc: '毛重读数、三态车牌与抓拍' },
  { key: 'site_check', label: '现场检查', icon: 'ClipboardCheck', tone: 'teal', capId: 'cap_site_check', actionLabel: '提交检查', desc: '质量检查或坍落度抽检' },
  { key: 'unload', label: '卸货验收', icon: 'PackageCheck', tone: 'teal', capId: 'cap_unload_inspect', actionLabel: '确认卸空并回磅称皮', desc: '核对部位与卸空确认' },
  { key: 'weigh_tare', label: '出场称重', icon: 'Gauge', tone: 'purple', capId: 'cap_weigh_tare', actionLabel: '确认皮重并核算数量', desc: '空车皮重与出场留证' },
  { key: 'calc_qty', label: '数量认定', icon: 'Calculator', tone: 'blue', capId: 'cap_concrete_qty', actionLabel: '锁定确定量并回写订单', desc: '净重换算、容差与锁量' },
  { key: 'mobile_count', label: '非称重 · 现场点数', icon: 'ClipboardList', tone: 'green', capId: 'cap_custom_form', actionLabel: '确认点数并签认锁量', desc: '无网关点验件数与理重折算' },
  { key: 'mobile_direct', label: '非称重 · 拍照直收', icon: 'Smartphone', tone: 'green', capId: 'cap_custom_form', actionLabel: '确认直收并锁量', desc: '无网关现场拍照与实收签认' },
  { key: 'gate_pass', label: '出门条核发', icon: 'BadgeCheck', tone: 'blue', capId: 'cap_gate_pass', actionLabel: '签发并放行', desc: '签发门岗放行许可' }
];

function uid(prefix = 'id') {
  return prefix + '_' + Math.random().toString(36).slice(2, 8);
}

// ---------- Draft & Undo/Redo Management ----------
function getStudioDraft(key = state.templateKey) {
  const keys = Object.keys(state.templates || {});
  if (!keys.length) {
    state.templateKey = null;
    return null;
  }
  if (!key || !state.templates[key]) {
    state.templateKey = keys[0];
    key = state.templateKey;
  }
  if (!state.drafts[key]) state.drafts[key] = clone(state.templates[key]);
  return state.drafts[key];
}

function isTemplateDirty(key = state.templateKey) {
  const pub = state.templates[key];
  if (!pub) return false;
  if (pub.version === 0) return true;
  if (!state.drafts[key]) return false;
  return JSON.stringify(state.drafts[key]) !== JSON.stringify(pub);
}

function getUndoBucket(key = state.templateKey) {
  if (!state.undoMap[key]) state.undoMap[key] = { undo: [], redo: [] };
  return state.undoMap[key];
}

function mutateDraft(fn, opts = {}) {
  const { redraw = true, coalesceKey = null } = opts;
  const key = state.templateKey;
  const bucket = getUndoBucket(key);
  const draft = getStudioDraft(key);
  if (!coalesceKey || state._lastCoalesceKey !== coalesceKey) {
    bucket.undo.push(clone(draft));
    if (bucket.undo.length > 40) bucket.undo.shift();
    bucket.redo = [];
    state._lastCoalesceKey = coalesceKey;
  }
  fn(draft);
  // Hardware requirements are derived from the editable flow and page widgets.
  delete draft.requiredCaps;
  delete draft.optionalCaps;
  persistState();
  if (redraw) render();
  else updateStudioLiveChrome();
}

function undoDraft(isUndo) {
  const key = state.templateKey;
  const bucket = getUndoBucket(key);
  const src = isUndo ? bucket.undo : bucket.redo;
  const dst = isUndo ? bucket.redo : bucket.undo;
  if (!src.length) return;
  dst.push(clone(getStudioDraft(key)));
  state.drafts[key] = src.pop();
  state._lastCoalesceKey = null;
  const tpl = state.drafts[key];
  if (!tpl.flow.nodes.some(n => n.id === state.selectedFlowNodeId)) {
    state.selectedFlowNodeId = tpl.flow.nodes[0]?.id || null;
  }
  if (state.selectedChainId && !tpl.chains[state.selectedChainId]) {
    state.selectedChainId = Object.keys(tpl.chains)[0] || null;
  }
  if (state.selectedPageId && !tpl.pages[state.selectedPageId]) {
    state.selectedPageId = Object.keys(tpl.pages)[0] || null;
  }
  persistState();
  render();
  toast(isUndo ? '已撤销上一步修改' : '已重做修改');
}

function saveDraftNow() {
  const dirty = isTemplateDirty();
  persistState();
  render();
  toast(dirty ? '草稿已保存到公司模板库' : '当前模板没有未保存的改动');
}

function updateStudioLiveChrome() {
  const pub = state.templates[state.templateKey];
  const badgeEl = $('studioDraftBadge');
  if (badgeEl && pub) {
    badgeEl.innerHTML = isTemplateDirty()
      ? tag(`V${pub.version + 1} 草稿`, 'orange', true)
      : tag(`V${pub.version} 已发布`, 'green', true);
  }
  const undoBtn = $('btnUndo');
  if (undoBtn) undoBtn.disabled = !getUndoBucket().undo.length;
}

function openTemplateInStudio(key) {
  if (!state.templates[key]) return;
  state.templateKey = key;
  const tpl = getStudioDraft(key);
  state.studioView = 'flowable';
  state.connectFromNodeId = null;
  state.selectedFlowNodeId = (tpl.flow.nodes.find(n => n.type === 'task') || tpl.flow.nodes[0])?.id || null;
  state.selectedChainId = Object.keys(tpl.chains)[0] || null;
  state.selectedPageId = Object.keys(tpl.pages)[0] || null;
  state.selectedChainItemUid = null;
  resetAmisSelection();
  state.lfSimResult = null;
  state._lastCoalesceKey = null;
  go('studio');
}

// =========================================================================
// 0. COMPANY TEMPLATE LIBRARY AND PROJECT BINDINGS
// =========================================================================
function gatewayCompatibilitySummary({ status, caps, reasons }) {
  const [label, tone] = {
    full: [caps.isMobile ? '移动态可用' : '完整模式', 'sage'],
    degraded: ['自动降级运行', 'cobalt'],
    fault: ['设备离线告警', 'rust'],
    blocked: ['不可用', 'orange']
  }[status];
  const explanation = reasons.map(reason => {
    if (status === 'blocked') return reason.split('，')[0].replace('缺少必选', '缺必选');
    return reason.replace('：自动降级为', '，');
  }).join(' · ') || (caps.isMobile ? '无需连接网关' : '满足模板要求');
  return `${tag(label, tone)}<span class="gwFitReason" title="${h(reasons.join('；'))}">${h(explanation)}</span>`;
}

function renderGatewayMatrix(templates, project) {
  if (!templates.length) {
    return `<section class="card tableCard spacer gwMatrix" data-section="gateway-compat-matrix">
      <div class="cardTitle">${boxHead('项目 × 网关能力适配矩阵', tag('自动预检', 'gray'))}</div>
      <div class="empty">${ico('RadioTower', 24)}<span>创建模板后可立即预检无网关 / 移动现场。选定项目后将同时比对该项目的现场网关。</span></div>
    </section>`;
  }
  const matrixTpl = templates.find(t => t.key === state.matrixTemplateKey) ||
    templates.find(t => t.key === state.templateKey) || templates[0];
  const picker = `<div class="row wrap">${project ? tag(h(project.name), 'blue') : ''}
    <label class="row gwMatrixPicker">业务模板
    <select data-matrix-template onchange="state.matrixTemplateKey=this.value;render()">
      ${templates.map(t => `<option value="${h(t.key)}"${t === matrixTpl ? ' selected' : ''}>${h(t.name)} ${t.version ? 'V' + t.version : '未发布'}</option>`).join('')}
    </select>
  </label></div>`;
  const rows = evaluateTemplateGatewayMatrix(matrixTpl, project?.id ?? null).map(row => `
    <tr data-matrix-gateway="${h(row.gatewayId)}" data-status="${row.status}">
      <td><div><b>${h(row.name)}</b><div class="subSmall">${h(row.caps.isMobile ? row.station : row.gatewayId)}</div></div></td>
      <td>${renderGatewayCapability(row.caps, 'SCALE')}</td>
      <td>${renderGatewayCapability(row.caps, 'LPR')}</td>
      <td>${renderGatewayCapability(row.caps, 'CAMERA')}</td>
      <td><div class="gwFit">${gatewayCompatibilitySummary(row)}</div></td>
    </tr>`);
  return `<section class="card tableCard spacer gwMatrix" data-section="gateway-compat-matrix">
    <div class="cardTitle">${boxHead('项目 × 网关能力适配矩阵', picker)}</div>
    ${renderTable(['网关 / 作业环境', '地磅 (SCALE)', '车牌识别 (LPR)', '监控 (CAMERA)', '适配模式与说明'], rows)}
  </section>`;
}

function templateComposition(tpl) {
  const nodes = tpl.flow.nodes.filter(n => n.type !== 'start' && n.type !== 'end').length;
  return `${nodes} 业务节点 · ${Object.keys(tpl.chains).length} 链 · ${Object.keys(tpl.pages).length} 页`;
}

function renderCompanyTemplateLibrary(templates) {
  const blankCta = `<button type="button" class="startBlank" onclick="openNameTemplateModal('new')">
    <span class="glyph blue lg">${ico('Plus', 22)}</span>
    <b>从空白画布开始创建首个公司级业务模板</b>
    <span>组合 Flowable 流程、LiteFlow 组件链与 AMIS 页面，发布后可供全部项目选用</span>
  </button>`;
  const rows = templates.map(t => {
    const projects = getTemplateUsingProjects(t.key);
    const hardware = getTemplateHardwareReqs(t).requiredCaps.includes('SCALE') ? '需地磅 SCALE' : '无网关可用';
    const status = !t.version ? tag('未发布草稿', 'orange', true) :
      isTemplateDirty(t.key) ? tag('有新草稿', 'orange', true) : tag('已发布', 'green', true);
    const uses = projects.map(p => `<button type="button" class="sTag blue" data-using-project="${p.id}"
      title="配置${h(p.name)}的收货方式" onclick="setAdminTab('templates','${p.id}')">${h(p.name)}</button>`).join('');
    return `<tr data-template-key="${t.key}">
      <td><button type="button" class="row nameCell" onclick="openTemplateInStudio('${t.key}')">
        <span class="glyph blue sm">${ico('Layers3', 16)}</span>
        <span><b>${h(t.name)}</b><span class="subSmall">${h(t.summary)}</span></span>
      </button></td>
      <td>${tag(hardware, 'gray')}</td>
      <td>${templateComposition(t)}</td>
      <td>${t.version ? tag('V' + t.version, 'gray') : '<span class="muted">未发布</span>'}</td>
      <td><div class="row wrap templateUses">${uses || '<span class="muted">暂未被项目选用</span>'}</div></td>
      <td>${status}</td>
      <td><div class="row endRow">${link('编排', `openTemplateInStudio('${t.key}')`)}${link('复制', `openNameTemplateModal('copy','${t.key}')`)}</div></td>
    </tr>`;
  });
  return `<section class="card tableCard" data-section="company-template-library">
    <div class="cardTitle">${boxHead('公司业务模板库', tag(`共 ${rows.length} 个 · 已发布 ${getPublishedTemplates().length} 个`, 'gray'))}</div>
    ${rows.length ? renderTable(['模板名称', '硬件范式', '节点 / 链 / 页', '版本', '已被项目引用', '状态', '操作'], rows) : blankCta}
  </section>`;
}

function renderProjectTemplateBindings(project) {
  const picker = project ? `<label class="projSwitcher">
    ${ico('HardHat', 14)}
    <select data-binding-project aria-label="选用模板的项目" onchange="switchActiveProject(this.value, { silent: true })">
      ${renderProjectOptions(project.id)}
    </select>
  </label>` : '';
  const rows = project ? RECEIVING_MODES.map(mode => {
    const bound = getTemplateForReceivingMode(mode.id, project.id);
    const category = mode.kind === 'weighing' ? tag('需地磅 SCALE', 'cobalt') : tag('无网关可用', 'sage');
    return `<tr>
      <td><div class="row wrap modeName"><b>${h(mode.label)}</b>${category}</div></td>
      <td>${h(mode.desc)}</td>
      <td><select data-receiving-mode="${mode.id}" aria-label="${h(mode.label)}绑定模板"
          onchange="setProjectReceivingModeTemplate('${mode.id}', this.value, '${project.id}')">
        ${renderModeTemplateOptions(getCompatibleTemplates(mode), bound?.key)}
      </select></td>
      <td><div class="row endRow">${bound
        ? link(templateNeedsVehicle(bound) ? '新建收发单' : '发起作业', `openNewJobModal('${bound.key}', '${project.id}', '${mode.id}')`) +
          link('解绑', `setProjectReceivingModeTemplate('${mode.id}', '', '${project.id}')`)
        : link('新建模板', "openNameTemplateModal('new')")}</div></td>
    </tr>`;
  }) : [];
  return `<section class="card tableCard spacer" data-section="receiving-mode-bindings">
    <div class="cardTitle">${boxHead('项目选用配置（项目依赖业务模板）', picker)}</div>
    ${project ? renderTable(['收货方式', '适用作业场景', '选用公司已发布模板', '操作'], rows) :
      `<div class="empty bindingEmpty">
        <span>尚未创建工程项目。现在即可编排、复制和发布公司模板，创建项目后再按收货方式选用。</span>
        ${btn('前往项目管理', "setAdminTab('projects')", 'HardHat')}
      </div>`}
  </section>`;
}

function templatesCatalogPage() {
  const project = getActiveProject();
  // An unpublished template has only a draft. Bound projects and preflight use the published version when available.
  const templates = Object.values(state.templates).reverse().map(t => t.version ? t : state.drafts[t.key] || t);
  return intro('业务模板',
    btn('旧 53 类映射', 'openLegacyMap()', 'BookOpen') + confirmBtn('新建模板', "openNameTemplateModal('new')", 'Plus'),
    tag('公司级模板库 · 项目按收货方式选用', 'blue')) +
    renderCompanyTemplateLibrary(templates) + renderProjectTemplateBindings(project) + renderGatewayMatrix(templates, project);
}

function openNameTemplateModal(mode, sourceKey = state.templateKey) {
  const src = state.drafts[sourceKey] || state.templates[sourceKey];
  const initName = mode === 'new' ? '' : mode === 'copy' ? `${src.name} 副本` : src.name;
  const initSummary = mode === 'new' ? '' : (src.summary || '');
  const titleMap = { new: '新建空白业务模板', copy: '复制业务模板', rename: '修改模板名称' };
  const btnMap = { new: '创建空白模板', copy: '复制并进入工作室', rename: '确定' };
  modal(titleMap[mode], `
    <form id="tplNameForm" onsubmit="event.preventDefault();submitNameTemplate('${mode}','${sourceKey}')">
      ${field('模板名称', `<input id="tplNameInput" maxlength="26" required value="${h(initName)}" placeholder="例如：现场安全巡检、独立过磅放行">`)}
      ${mode !== 'rename' ? field('适用场景说明（选填）', `<textarea id="tplSummaryInput" placeholder="简述该模板适用的现场作业或业务边界">${h(initSummary)}</textarea>`) : ''}
      ${mode === 'new' ? '<p class="hint">创建后进入空白 Flowable 画布（仅含开始与结束事件），不预置物料、车辆或收货步骤，可从零按需组装。</p>' : ''}
      <div id="tplNameErr" class="problem" role="alert"></div>
    </form>`,
    cancel() + confirmBtn(btnMap[mode], `submitNameTemplate('${mode}','${sourceKey}')`, mode === 'rename' ? 'Check' : 'Plus'));
  setTimeout(() => $('tplNameInput')?.focus(), 30);
}

function submitNameTemplate(mode, sourceKey) {
  const name = ($('tplNameInput')?.value || '').trim();
  const summary = ($('tplSummaryInput')?.value || '').trim();
  const err = $('tplNameErr');
  if (!name) { if (err) err.textContent = '请填写模板名称'; return; }
  const dup = Object.entries(state.templates).some(([k, t]) => {
    if (mode === 'rename' && k === sourceKey) return false;
    const d = state.drafts[k];
    return t.name === name || d?.name === name;
  });
  if (dup) { if (err) err.textContent = '模板名称已存在，请更换名称'; return; }

  if (mode === 'rename') {
    closeLayer();
    mutateDraft(d => { d.name = name; });
    toast('已更新模板名称');
    return;
  }

  const newKey = 'tpl_' + uid('k');
  if (mode === 'copy') {
    const base = clone(state.drafts[sourceKey] || state.templates[sourceKey]);
    base.key = newKey;
    base.name = name;
    base.summary = summary || base.summary;
    base.isExample = false;
    base.version = 0;
    base.publishedAt = '';
    base.history = [];
    delete base.requiredCaps;
    delete base.optionalCaps;
    state.templates[newKey] = base;
    state.drafts[newKey] = clone(base);
  } else {
    const blank = {
      key: newKey,
      name,
      orderKey: null,
      isExample: false,
      version: 0,
      publishedAt: '',
      summary: summary || '从零搭建的现场作业模板',
      pluginPins: {},
      flow: {
        nodes: [
          { id: 'n_start', type: 'start', label: '开始', x: 48, y: 174 },
          { id: 'n_end', type: 'end', label: '结束', x: 520, y: 174, endAction: 'complete_only' }
        ],
        edges: []
      },
      chains: {},
      pages: {},
      history: []
    };
    state.templates[newKey] = blank;
    state.drafts[newKey] = clone(blank);
  }

  closeLayer();
  persistState();
  openTemplateInStudio(newKey);
  toast(mode === 'new' ? `已创建空白模板「${name}」，请从左侧添加第一个节点` : `已复制创建「${name}」`);
}

function openSwitchTemplateModal() {
  const rows = Object.values(state.templates).map(t => {
    const d = state.drafts[t.key] || t;
    const dirty = isTemplateDirty(t.key);
    return `<button type="button" class="pick" onclick="closeLayer();openTemplateInStudio('${t.key}')">
      <div class="row"><span class="glyph blue sm">${ico('Layers3', 15)}</span><b>${h(d.name)}</b></div>
      <div class="row">${dirty ? tag(`V${t.version + 1} 草稿`, 'orange') : tag('V' + t.version, 'green')}${t.key === state.templateKey ? ico('Check', 16) : ''}</div>
    </button>`;
  }).join('');
  modal('切换业务模板', rows, btn('全部业务模板', "go('templates')") + confirmBtn('新建模板', "openNameTemplateModal('new')", 'Plus'));
}

function openVersionHistoryModal() {
  const pub = state.templates[state.templateKey];
  const hist = (pub.history || []).slice().reverse();
  const body = hist.length
    ? hist.map(item => `<div class="histRow">
        <div class="row between"><b>V${item.version}</b><span class="subSmall">${h(item.publishedAt)}</span></div>
        <p class="sub">${h(item.note || '常规版本发布')}</p>
      </div>`).join('')
    : '<p class="sub">当前模板为首次草稿，尚未发布正式版本。</p>';
  modal(`${pub.name} · 版本记录`,
    body + '<p class="hint">每次发布都会固化不可变快照。已创建的在途单与历史单仍按建单时的版本运行与复算。</p>',
    confirmBtn('关闭', 'closeLayer()'));
}

// =========================================================================
// 1. UNIFIED FULL-VIEWPORT STUDIO SHELL
// =========================================================================
function studioPage() {
  const tpl = getStudioDraft(state.templateKey);
  if (!tpl) {
    return `<div style="padding:26px 28px;max-width:1320px">${intro('模板工作室', confirmBtn('新建空白模板', "openNameTemplateModal('new')", 'Plus'), tag('公司级模板库', 'blue'))}${renderLedgerEmpty(
      'Workflow',
      '公司模板库尚无业务模板',
      '无需先建项目。可直接从空白画布搭建 Flowable 流程、LiteFlow 组件链与 AMIS 现场作业页面。',
      `<button type="button" class="btn primary" onclick="openNameTemplateModal('new')">${ico('Plus', 15)}新建空白业务模板</button>
       <button type="button" class="btn" onclick="go('templates')">${ico('Layers3', 15)}返回业务模板</button>`
    )}</div>`;
  }
  const key = state.templateKey;
  const pub = state.templates[key];
  const dirty = isTemplateDirty(key);
  const isUnpub = pub.version === 0;
  const bucket = getUndoBucket(key);

  if (!tpl.flow.nodes.some(n => n.id === state.selectedFlowNodeId)) {
    state.selectedFlowNodeId = (tpl.flow.nodes.find(n => n.type === 'task') || tpl.flow.nodes[0])?.id || null;
  }
  const activeNode = tpl.flow.nodes.find(n => n.id === state.selectedFlowNodeId);
  if (state.studioView === 'liteflow' && (!state.selectedChainId || !tpl.chains[state.selectedChainId])) {
    state.selectedChainId = activeNode?.chainId && tpl.chains[activeNode.chainId] ? activeNode.chainId : Object.keys(tpl.chains)[0] || null;
  }
  if (state.studioView === 'amis' && (!state.selectedPageId || !tpl.pages[state.selectedPageId])) {
    state.selectedPageId = activeNode?.pageId && tpl.pages[activeNode.pageId] ? activeNode.pageId : Object.keys(tpl.pages)[0] || null;
  }

  const badgeHtml = isUnpub
    ? tag('V1 草稿', 'orange', true)
    : dirty
      ? tag(`V${pub.version + 1} 草稿`, 'orange', true)
      : tag(`V${pub.version} 已发布`, 'green', true);

  const publishLabel = isUnpub ? '发布首版 V1' : `发布新版本 V${pub.version + 1}`;

  const topHead = `<div class="designHead row between">
    <div class="row editName">
      ${iconBtn('ArrowLeft', '返回业务模板', "go('templates')")}
      <h1><button type="button" onclick="openSwitchTemplateModal()">${h(tpl.name)} ${ico('ChevronDown', 16)}</button></h1>
      <span id="studioDraftBadge">${badgeHtml}</span>
      ${iconBtn('Pencil', '修改模板名称', `openNameTemplateModal('rename','${key}')`)}
    </div>
    <div class="row mainActions">
      ${isUnpub ? btn('删除草稿', 'deleteDraftTemplate()', 'Trash2', 'reject') : (dirty ? btn('放弃修改', 'resetTemplateDraft()', 'RotateCcw') : '')}
      ${btn('保存草稿', 'saveDraftNow()', 'Save')}
      ${btn('BPMN XML', 'openBpmnXmlModal()', 'Code2')}
      ${btn('预览试跑', 'openTemplatePreview()', 'Play')}
      ${confirmBtn(publishLabel, 'openPublishModal()', 'Send')}
    </div>
  </div>`;

  const tabDefs = [
    ['flowable', '流程编排', 'Workflow', 'Flowable BPMN'],
    ['liteflow', '组件编排', 'Blocks', 'LiteFlow'],
    ['amis', '页面设计', 'PanelsTopLeft', 'AMIS · amis-editor']
  ];
  const tabsHtml = tabDefs.map(([k, label, icon]) =>
    `<button type="button" class="${state.studioView === k ? 'currentTab' : ''}" onclick="switchStudioTab('${k}')">${ico(icon, 16)}${label}</button>`
  ).join('');

  const crumbSuffix = state.studioView === 'liteflow' && state.selectedChainId && tpl.chains[state.selectedChainId]
    ? `<span class="studioContextPill">${ico('Zap', 13)} ${h(tpl.chains[state.selectedChainId].name)}</span>`
    : state.studioView === 'amis' && state.selectedPageId && tpl.pages[state.selectedPageId]
      ? `<span class="studioContextPill pg">${ico('PanelsTopLeft', 13)} ${h(tpl.pages[state.selectedPageId].name)}</span>`
      : '';

  const toolBar = `<div class="designBar row between">
    <div class="row editTabs">${tabsHtml}${crumbSuffix}</div>
    <div class="row hist">
      <button type="button" id="btnUndo" class="iconBtn" title="撤销" aria-label="撤销" onclick="undoDraft(true)" ${bucket.undo.length ? '' : 'disabled'}>${ico('Undo2', 16)}</button>
      <button type="button" id="btnRedo" class="iconBtn" title="重做" aria-label="重做" onclick="undoDraft(false)" ${bucket.redo.length ? '' : 'disabled'}>${ico('Redo2', 16)}</button>
      <span class="sep"></span>
      ${btn('版本记录', 'openVersionHistoryModal()', 'History', 'quiet')}
      ${iconBtn(state.studioFull ? 'Minimize' : 'Maximize', state.studioFull ? '退出全屏' : '全屏编辑', 'state.studioFull=!state.studioFull;render()')}
    </div>
  </div>`;

  let bodyHtml = '';
  if (state.studioView === 'liteflow') bodyHtml = renderLiteFlowEditor(tpl);
  else if (state.studioView === 'amis') bodyHtml = renderAmisEditor(tpl);
  else bodyHtml = renderFlowableEditor(tpl);

  return `<div class="studioShell ${state.studioFull ? 'maximized' : ''}">
    ${topHead}
    ${toolBar}
    <div class="studioBodyPane">${bodyHtml}</div>
  </div>`;
}

function switchStudioTab(targetView) {
  const tpl = getStudioDraft();
  state.connectFromNodeId = null;
  if (targetView === 'flowable') {
    state.studioView = 'flowable';
    render();
    return;
  }
  const activeNode = tpl.flow.nodes.find(n => n.id === state.selectedFlowNodeId);
  if (targetView === 'liteflow') {
    const cid = (activeNode?.chainId && tpl.chains[activeNode.chainId]) ? activeNode.chainId : Object.keys(tpl.chains)[0];
    if (!cid) {
      const taskNode = activeNode?.type === 'task' ? activeNode : tpl.flow.nodes.find(n => n.type === 'task');
      if (taskNode) {
        createAndDrillChainForNode(taskNode.id);
        return;
      }
      return modal('组件编排', '<p>当前画布尚无作业节点。请先添加一个现场作业节点，再为该节点编排 LiteFlow 组件链。</p>',
        cancel() + confirmBtn('添加作业节点并编排', "closeLayer();addFlowNode('task');createAndDrillChainForNode(state.selectedFlowNodeId)", 'Plus'));
    }
    state.selectedChainId = cid;
    state.selectedChainItemUid = null;
    state.studioView = 'liteflow';
    render();
    return;
  }
  if (targetView === 'amis') {
    const pid = (activeNode?.pageId && tpl.pages[activeNode.pageId]) ? activeNode.pageId : Object.keys(tpl.pages)[0];
    if (!pid) {
      const taskNode = activeNode?.type === 'task' ? activeNode : tpl.flow.nodes.find(n => n.type === 'task');
      if (taskNode) {
        createAndDrillPageForNode(taskNode.id);
        return;
      }
      return modal('页面设计', '<p>当前画布尚无作业节点。请先添加一个自定义表单或现场作业节点，再使用 amis-editor 设计页面。</p>',
        cancel() + confirmBtn('添加自定义表单并设计', "closeLayer();addFlowNode('form');createAndDrillPageForNode(state.selectedFlowNodeId)", 'Plus'));
    }
    drillToPage(pid);
  }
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
  resetAmisSelection();
  const node = getStudioDraft().flow.nodes.find(n => n.pageId === pageId);
  if (node) state.selectedFlowNodeId = node.id;
  state.studioView = 'amis';
  render();
}
function createAndDrillChainForNode(nodeId) {
  let createdId = null;
  mutateDraft(tpl => {
    const n = tpl.flow.nodes.find(x => x.id === nodeId);
    if (!n) return;
    createdId = uid('chain');
    tpl.chains[createdId] = { id: createdId, name: `${n.label}组件链`, items: [] };
    n.chainId = createdId;
  }, { redraw: false });
  if (createdId) {
    drillToChain(createdId);
    toast('已新建空白组件链，请从左侧添加组件');
  }
}
function blankAmisPage(node, pageKind = 'hybrid') {
  return {
    id: uid('page'),
    name: pageKind === 'amis-form' ? node.label : `${node.label}工作台页`,
    pageKind,
    regions: { body: true, header: true, toolbar: true, aside: false },
    workbench: {
      showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
      showQueueBtn: true, showDetailBtn: true, showStepBar: true, layout: 'single',
      showDock: true, showExceptionBtn: true, showCaptureBtn: true,
      primaryLabel: node.actionLabel || '确认提交'
    },
    blocks: [],
    asideBlocks: []
  };
}

function createAndDrillPageForNode(nodeId) {
  const tpl = getStudioDraft();
  const node = tpl.flow.nodes.find(n => n.id === nodeId);
  if (!node) return;
  // A custom form already owns its blank page when it is added to the flow.
  if (tpl.pages[node.pageId]) return drillToPage(node.pageId);
  const page = blankAmisPage(node);
  mutateDraft(draft => {
    draft.pages[page.id] = page;
    node.pageId = page.id;
  }, { redraw: false });
  drillToPage(page.id);
  toast('已新建空白页面，请从左侧组件库添加组件');
}

function resetTemplateDraft() {
  delete state.drafts[state.templateKey];
  state.undoMap[state.templateKey] = { undo: [], redo: [] };
  state.selectedFlowNodeId = null;
  state.studioView = 'flowable';
  persistState();
  render();
  toast('已恢复为已发布版本');
}
function deleteDraftTemplate() {
  const key = state.templateKey;
  if (state.templates[key]?.version !== 0) return;
  delete state.templates[key];
  delete state.drafts[key];
  delete state.undoMap[key];
  state.templateKey = Object.keys(state.templates)[0] || null;
  if (state.matrixTemplateKey === key) state.matrixTemplateKey = null;
  persistState();
  go('templates');
  toast('已删除未发布模板草稿');
}

// =========================================================================
// 2. FLOWABLE BPMN 2.0 EDITOR (2D Freeform Canvas + Compact List Mode)
// =========================================================================
function renderFlowableEditor(tpl) {
  const nodes = tpl.flow.nodes;
  const edges = tpl.flow.edges;
  const sel = nodes.find(n => n.id === state.selectedFlowNodeId) || nodes[0];
  const connectSrc = state.connectFromNodeId ? nodes.find(n => n.id === state.connectFromNodeId) : null;
  const isBlankFlow = nodes.length <= 2 && edges.length === 0;
  const q = (state.paletteQuery || '').trim();

  const genericItems = [
    ['form', '自定义表单', '空白 AMIS 表单节点', 'PanelsTopLeft', 'blue'],
    ['task', '现场作业节点', '自由绑定插件能力 + 链 + 页', 'Plug', 'blue'],
    ['approval', '简单审批节点', '指定成员通过或驳回', 'UserRoundCheck', 'orange'],
    ['gateway', '排他条件网关', '按结果码或表单字段分支', 'GitBranch', 'orange'],
    ['oa', '外部 OA 等待', '复杂会签异步回调', 'ExternalLink', 'gray']
  ].filter(([, label]) => !q || label.includes(q));

  const bizItems = QUICK_BUSINESS_NODES.filter(b => !q || b.label.includes(q));

  const paletteHtml = `<aside class="studioLib">
    <div class="libHead"><h3>节点库</h3></div>
    <label class="search libSearch">${ico('Search', 14)}<input value="${h(state.paletteQuery)}" placeholder="搜索节点" oninput="state.paletteQuery=this.value;render()"></label>
    <div class="libScroll">
      ${genericItems.length ? `<div class="libSec"><h4>通用与流程控制</h4>${genericItems.map(([k, label, desc, icon, tone]) =>
        `<button type="button" class="palBtn" onclick="addFlowNode('${k}')"><span class="glyph ${tone} sm">${ico(icon, 15)}</span><div><b>${label}</b><small>${desc}</small></div></button>`
      ).join('')}</div>` : ''}
      ${bizItems.length ? `<div class="libSec"><h4>快捷业务节点</h4>${bizItems.map(b =>
        `<button type="button" class="palBtn" onclick="addQuickBizNode('${b.key}')"><span class="glyph ${b.tone} sm">${ico(b.icon, 15)}</span><div><b>${b.label}</b><small>${b.desc}</small></div></button>`
      ).join('')}</div>` : ''}
    </div>
    <div class="libFoot">${ico('MousePointer2', 14)}点击添加节点，画布内可自由拖动排版</div>
  </aside>`;

  let stageBody = '';
  if (state.flowCompact) {
    stageBody = renderCompactFlowList(tpl, sel, isBlankFlow);
  } else {
    const maxX = Math.max(700, ...nodes.map(n => n.x + 190));
    const maxY = Math.max(525, ...nodes.map(n => n.y + 115));
    const nodeSize = n => n.type === 'start' || n.type === 'end'
      ? { w: 98, h: 42 }
      : n.type === 'gateway'
        ? { w: 94, h: 66 }
        : { w: 158, h: 78 };

    const edgesSvg = edges.map(e => {
      const a = nodes.find(n => n.id === e.from);
      const b = nodes.find(n => n.id === e.to);
      if (!a || !b) return '';
      const sa = nodeSize(a), sb = nodeSize(b);
      const ax = a.x + sa.w / 2, ay = a.y + sa.h / 2;
      const bx = b.x + sb.w / 2, by = b.y + sb.h / 2;
      let x1, y1, x2, y2, d, lx, ly;

      if (Math.abs(by - ay) > 85 && Math.abs(bx - ax) < 135) {
        x1 = ax; y1 = by > ay ? a.y + sa.h : a.y;
        x2 = bx; y2 = by > ay ? b.y : b.y + sb.h;
        d = `M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}`;
        lx = (x1 + x2) / 2;
        ly = (y1 + y2) / 2;
      } else if (bx > ax + 36) {
        x1 = a.x + sa.w; y1 = ay;
        x2 = b.x; y2 = by;
        const dx = Math.max(32, Math.abs(x2 - x1) * 0.42);
        d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
        lx = (x1 + x2) / 2;
        ly = (y1 + y2) / 2 - (Math.abs(y2 - y1) < 28 ? 16 : 0);
      } else {
        x1 = a.x; y1 = ay;
        x2 = b.x + sb.w; y2 = by;
        const dx = Math.max(32, Math.abs(x1 - x2) * 0.42);
        d = `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`;
        lx = (x1 + x2) / 2;
        ly = (y1 + y2) / 2 - (Math.abs(y2 - y1) < 28 ? 16 : 0);
      }

      const isWarn = e.conditionCode && !['PASS', 'APPROVED', 'DEFAULT'].includes(e.conditionCode);
      const stroke = isWarn ? '#df831c' : '#5e84d8';
      const pillText = (e.label || (e.conditionCode === 'DEFAULT' ? '' : e.conditionCode) || '').slice(0, 14);
      const pillW = Math.max(50, pillText.length * 8.2 + 16);
      return `<g class="bpmnEdge">
        <path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" marker-end="url(#${isWarn ? 'arrowWarn' : 'arrowBlue'})" />
        ${pillText ? `<g transform="translate(${lx},${ly})">
          <rect x="${-pillW / 2}" y="-10" width="${pillW}" height="20" rx="10" fill="${isWarn ? '#fff4e3' : '#edf3ff'}" stroke="${isWarn ? '#f2c182' : '#c6d8ff'}"/>
          <text text-anchor="middle" y="3.5" font-size="10.5" font-weight="600" fill="${isWarn ? '#b45c07' : '#2455c8'}">${h(pillText)}</text>
        </g>` : ''}
      </g>`;
    }).join('');

    const nodesHtml = nodes.map(n => {
      const isSel = sel && sel.id === n.id;
      const isConn = state.connectFromNodeId === n.id;
      const cap = n.capabilityId ? getCapability(n.capabilityId) : null;
      const chain = n.chainId ? tpl.chains[n.chainId] : null;
      const pg = n.pageId ? tpl.pages[n.pageId] : null;

      if (n.type === 'start' || n.type === 'end') {
        return `<div class="bNode bEvent ${n.type} ${isSel ? 'selected' : ''} ${isConn ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
          <span class="evDot">${ico(n.type === 'start' ? 'CirclePlay' : 'LockKeyhole', 14)}</span><b>${h(n.label)}</b>
        </div>`;
      }
      if (n.type === 'gateway') {
        return `<div class="bNode bGateway ${isSel ? 'selected' : ''} ${isConn ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
          <div class="gwDiamond">${ico('GitBranch', 16)}</div>
          <span class="gwLabel" title="${h(formatGatewayCondition(n))}">${h(n.label)}</span>
        </div>`;
      }
      if (n.type === 'approval') {
        return `<div class="bNode bCard bApproval ${isSel ? 'selected' : ''} ${isConn ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
          <div class="bCardTop"><span>${ico('UserRoundCheck', 13)} 简单审批</span><em>人工</em></div>
          <div class="bCardTitle">${h(n.label)}</div>
          <div class="bCardMeta">审批人：<b>${h(n.approver || '项目默认审批人')}</b></div>
        </div>`;
      }
      if (n.type === 'oa') {
        return `<div class="bNode bCard bOa ${isSel ? 'selected' : ''} ${isConn ? 'connecting' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
          <div class="bCardTop"><span>${ico('ExternalLink', 13)} 外部 OA</span><em>回调</em></div>
          <div class="bCardTitle">${h(n.label)}</div>
          <div class="bCardMeta">${h(n.oaFlowCode || 'OA_EXT_01')}</div>
        </div>`;
      }
      return `<div class="bNode bCard bTask ${isSel ? 'selected' : ''} ${isConn ? 'connecting' : ''} ${!cap ? 'unconfigured' : ''}" data-node-id="${n.id}" style="left:${n.x}px;top:${n.y}px" onpointerdown="startNodeDrag(event,'${n.id}')" onclick="clickFlowNode('${n.id}')">
        <div class="bCardTop"><span>${ico(cap?.icon || 'Plug', 13)} ${h(cap ? cap.pluginName.slice(0, 7) : '待选能力')}</span>${cap ? (cap.official === false ? '<em class="uno">非官方</em>' : '<em>插件</em>') : '<em class="uno">未绑定</em>'}</div>
        <div class="bCardTitle">${h(n.label)}</div>
        <div class="bCardPills">
          <span class="miniPill ${chain ? '' : 'emptyPill'}" title="${h(chain ? chain.name : '未绑组件链')}">${ico('Zap', 10)} <span>${chain ? h(chain.name) : '未绑链'}</span></span>
          <span class="miniPill ${pg ? 'pg' : 'emptyPill'}" title="${h(pg ? pg.name : '未绑页面')}">${ico('PanelsTopLeft', 10)} <span>${pg ? h(pg.name) : '未绑页'}</span></span>
        </div>
      </div>`;
    }).join('');

    const zoomPct = Math.round(state.flowZoom * 100);
    stageBody = `<div class="bpmnStageWrap"><div class="bpmnViewport" id="bpmnViewport">
      <div class="bpmnWorld" style="width:${maxX}px;height:${maxY}px;transform:scale(${state.flowZoom});transform-origin:top left">
        <svg class="bpmnEdges" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}">
          <defs>
            <marker id="arrowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#5e84d8"/></marker>
            <marker id="arrowWarn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#df831c"/></marker>
          </defs>
          ${edgesSvg}
        </svg>
        ${isBlankFlow ? `<button type="button" class="blankFlowHint" onclick="addFlowNode('form')">
          <span class="glyph blue">${ico('Plus', 20)}</span>
          <b>空白业务模板 · 添加第一个节点</b>
          <span>点击这里添加自定义表单，或从左侧节点库选择业务与审批节点</span>
        </button>` : ''}
        ${nodesHtml}
      </div>
    </div>
    <div class="scaleBar row">
      ${iconBtn('Minus', '缩小', 'adjustFlowZoom(-0.1)')}
      <button type="button" class="zoomReadout" title="重置 100%" onclick="state.flowZoom=1;render()">${zoomPct}%</button>
      ${iconBtn('Plus', '放大', 'adjustFlowZoom(0.1)')}
      <span class="sep"></span>
      ${iconBtn('Scan', '适应画布', 'fitFlowZoom()')}
    </div></div>`;
  }

  return `<div class="studioPanes">
    ${paletteHtml}
    <section class="studioCanvas">
      <div class="canvasToolbar row between">
        <div class="row">
          <span class="canvasTitle">${ico('Workflow', 15)} Flowable BPMN</span>
          ${connectSrc ? tag(`连线中：点选目标节点（起点 ${connectSrc.label}）`, 'orange', true) : ''}
        </div>
        <div class="row">
          ${!state.flowCompact ? btn(connectSrc ? '取消连线' : '添加连线', 'toggleConnectMode()', 'Route', connectSrc ? 'small chosen' : 'small') : ''}
          ${!state.flowCompact ? btn('自动整理', 'autoLayoutFlow()', 'LayoutDashboard', 'small') : ''}
          ${seg([
            [false, '流程图', 'state.flowCompact=false;render()', 'Workflow'],
            [true, '清单', 'state.flowCompact=true;render()', 'ListOrdered']
          ], state.flowCompact)}
        </div>
      </div>
      ${stageBody}
    </section>
    <aside class="studioInspector">${renderFlowNodeInspector(tpl, sel)}</aside>
  </div>`;
}

function renderCompactFlowList(tpl, sel, isBlankFlow) {
  const steps = getOrderedFlowSteps(tpl.flow).filter(n => n.type !== 'end');
  const rows = steps.map(n => {
    const isSel = sel && sel.id === n.id;
    const cap = n.capabilityId ? getCapability(n.capabilityId) : null;
    const outEdges = tpl.flow.edges.filter(e => e.from === n.id);
    const gwEdge = outEdges.find(e => tpl.flow.nodes.find(x => x.id === e.to)?.type === 'gateway');
    const gw = gwEdge ? tpl.flow.nodes.find(x => x.id === gwEdge.to) : null;
    let branchChip = '';
    if (gw) {
      const warnEdge = tpl.flow.edges.find(e => e.from === gw.id && !['PASS', 'DEFAULT', ''].includes(e.conditionCode));
      const target = warnEdge ? tpl.flow.nodes.find(x => x.id === warnEdge.to) : null;
      branchChip = `<button type="button" class="compactBranch row" onclick="event.stopPropagation();clickFlowNode('${gw.id}')">
        ${ico('GitBranch', 13)} <b>${h(gw.label)}</b>
        <span>${h(gw.routeMode === 'field' ? formatGatewayCondition(gw) : (warnEdge?.label || warnEdge?.conditionCode || '条件分支'))}</span>
        ${target ? `→ ${h(target.label)}` : ''}
      </button>`;
    }
    return `<div class="compactStepWrap">
      <button type="button" class="compactCard row between ${isSel ? 'selected' : ''}" onclick="clickFlowNode('${n.id}')">
        <div class="row">
          <span class="glyph ${n.type === 'approval' ? 'orange' : cap?.tone || 'blue'} sm">${ico(n.type === 'approval' ? 'UserRoundCheck' : cap?.icon || 'Plug', 16)}</span>
          <div class="nodeCopy">
            <b>${h(n.label)}</b>
            <small>${n.type === 'approval' ? h(n.approver || '项目默认审批人') : n.type === 'oa' ? '外部 OA · ' + h(n.oaFlowCode) : h(cap ? cap.name : '待绑定插件能力')}</small>
          </div>
        </div>
        <div class="row">
          ${n.chainId && tpl.chains[n.chainId] ? tag(tpl.chains[n.chainId].items.length + ' 组件', 'purple') : ''}
          ${n.pageId && tpl.pages[n.pageId] ? tag(allAmisBlocks(tpl.pages[n.pageId]).length + ' 控件', 'green') : ''}
        </div>
      </button>
      ${branchChip}
    </div>`;
  }).join('<div class="lfArrow">' + ico('ArrowDown', 14) + '</div>');

  return `<div class="compactScroll">
    <div class="compactBoard">
      <div class="endPill start">开始</div>
      <div class="lfArrow">${ico('ArrowDown', 14)}</div>
      ${isBlankFlow ? `<button type="button" class="blankDropCard fullBtn" onclick="addFlowNode('form')">点击添加第一个作业节点</button>` : rows}
      <div class="lfArrow">${ico('ArrowDown', 14)}</div>
      <div class="endPill end">结束</div>
    </div>
  </div>`;
}

function adjustFlowZoom(delta) {
  state.flowZoom = Math.min(1.4, Math.max(0.6, Number((state.flowZoom + delta).toFixed(2))));
  render();
}
function fitFlowZoom() {
  const vp = $('bpmnViewport');
  const tpl = getStudioDraft();
  if (!vp || !tpl) return;
  const maxX = Math.max(700, ...tpl.flow.nodes.map(n => n.x + 195));
  const maxY = Math.max(480, ...tpl.flow.nodes.map(n => n.y + 110));
  state.flowZoom = Math.max(0.65, Math.min(1, Number(Math.min((vp.clientWidth - 28) / maxX, (vp.clientHeight - 28) / maxY).toFixed(2))));
  render();
}

function renderFlowNodeInspector(tpl, n) {
  if (!n) return '<div class="empty">点击画布中的节点配置属性</div>';
  const caps = listInstalledCapabilities();
  const cap = n.capabilityId ? getCapability(n.capabilityId) : null;
  const outEdges = tpl.flow.edges.filter(e => e.from === n.id);
  const typeNames = { start: '开始事件', task: '现场作业节点', approval: '内置简单审批', gateway: '排他条件网关', oa: '外部 OA 等待', end: '结束事件' };

  let availCodes = [];
  if (cap) availCodes = cap.resultCodes;
  else if (n.type === 'approval' || n.type === 'oa') availCodes = [{ code: 'APPROVED', label: '审批通过' }, { code: 'REJECTED', label: '审批驳回' }];
  else if (n.type === 'gateway') {
    if (n.routeMode === 'field') {
      availCodes = [{ code: 'FIELD_MATCH', label: '满足条件' }, { code: 'DEFAULT', label: '默认放行' }];
    } else {
      const inc = tpl.flow.edges.find(e => e.to === n.id);
      const up = inc ? tpl.flow.nodes.find(x => x.id === inc.from) : null;
      const upCap = up?.capabilityId ? getCapability(up.capabilityId) : null;
      availCodes = upCap ? upCap.resultCodes : [
        { code: 'PASS', label: '通过' },
        { code: 'DEVICE_ALARM', label: '设备告警' },
        { code: 'OVER_TOLERANCE', label: '数量超差' },
        { code: 'SLUMP_OUT_OF_RANGE', label: '坍落度超标' }
      ];
    }
  }

  let body = field('节点名称', `<input value="${h(n.label)}" oninput="updateFlowNode('${n.id}','label',this.value,true)">`);

  if (n.type === 'start') {
    body += field('沙箱试跑计量口径（可选）', `<select onchange="updateTemplateOrderKey(this.value)">
      <option value="" ${!tpl.orderKey ? 'selected' : ''}>默认通用口径（吨 t / 2 位小数）</option>
      <option value="vol" ${tpl.orderKey === 'vol' || tpl.orderKey === 'mix' ? 'selected' : ''}>方量换算参考（立方米 m³ / 容重 2400）</option>
      <option value="steel" ${tpl.orderKey === 'steel' ? 'selected' : ''}>钢筋折吨参考（吨 t / 3 位小数）</option>
    </select>`) +
    '<div class="softSmall">业务模板按收货方式绑定，与具体物料解耦；实际收货时由订单自动带入物料单位、换算容重与容差，并锁定当前模板版本快照。</div>';
  } else if (n.type === 'task') {
    const chainsList = Object.values(tpl.chains);
    const pagesList = Object.values(tpl.pages);
    const hasChain = Boolean(n.chainId && tpl.chains[n.chainId]);
    const hasPage = Boolean(n.pageId && tpl.pages[n.pageId]);
    body += field('绑定插件能力', `<select onchange="selectNodeCapability('${n.id}',this.value)">
      <option value="">-- 请选择已安装插件能力 --</option>
      ${caps.map(c => `<option value="${c.id}" ${c.id === n.capabilityId ? 'selected' : ''}>${h(c.name)} · ${h(c.pluginName)}${c.official ? '' : ' [非官方]'}</option>`).join('')}
    </select>`);
    if (cap) {
      body += `<div class="declaredBox"><small>能力声明结果码（供网关分支路由）</small><div class="row wrap">${cap.resultCodes.map(rc => tag(`${rc.code} · ${rc.label}`, rc.tone)).join('')}</div></div>`;
    } else {
      body += `<div class="softSmall">请选择一项能力插件，系统将自动读取该能力声明的结果码。</div>`;
    }
    body += field('工作台主按钮文案', `<input value="${h(n.actionLabel || '确认提交')}" oninput="updateFlowNode('${n.id}','actionLabel',this.value,true)">`);
    body += `<div class="bindCard">
      <div class="row between"><b>${ico('Zap', 14)} 节点内组件链 (LiteFlow)</b>${hasChain ? `<button type="button" class="btn link" onclick="drillToChain('${n.chainId}')">编排组件 →</button>` : ''}</div>
      ${chainsList.length ? `<select onchange="updateFlowNode('${n.id}','chainId',this.value)"><option value="">-- 暂未绑定组件链 --</option>${chainsList.map(c => `<option value="${c.id}" ${c.id === n.chainId ? 'selected' : ''}>${h(c.name)} (${c.items.length} 块)</option>`).join('')}</select>` : ''}
      ${hasChain
        ? `<div class="elSnippet">${h(compileLiteFlowEL(tpl.chains[n.chainId]).replaceAll('\n', ' '))}</div>`
        : `<button type="button" class="btn outlineBlue" style="margin-top:8px" onclick="createAndDrillChainForNode('${n.id}')">${ico('Plus', 14)} 新建组件链并编排</button>`}
    </div>`;
    body += `<div class="bindCard">
      <div class="row between"><b>${ico('PanelsTopLeft', 14)} 交互页面 (AMIS)</b>${hasPage ? `<button type="button" class="btn link" onclick="drillToPage('${n.pageId}')">设计页面 →</button>` : ''}</div>
      ${pagesList.length ? `<select onchange="updateFlowNode('${n.id}','pageId',this.value)"><option value="">-- 暂未绑定页面 --</option>${pagesList.map(p => `<option value="${p.id}" ${p.id === n.pageId ? 'selected' : ''}>${h(p.name)} (${allAmisBlocks(p).length} 组件)</option>`).join('')}</select>` : ''}
      ${hasPage
        ? `<div class="subSmall" style="margin-top:6px">包含 ${allAmisBlocks(tpl.pages[n.pageId]).length} 个表单 / 插件组件，支持 PC Web 与移动 H5。</div>`
        : `<button type="button" class="btn outlineBlue" style="margin-top:8px" onclick="createAndDrillPageForNode('${n.id}')">${ico('Plus', 14)} 新建页面并进入设计器</button>`}
    </div>`;
  } else if (n.type === 'gateway') {
    const mode = n.routeMode || 'resultCode';
    const upFields = getUpstreamFormFields(tpl, n.id);
    const chosenField = upFields.find(f => f.name === n.fieldName);
    body += field('分支判断依据', `<select onchange="updateGatewayMode('${n.id}',this.value)">
      <option value="resultCode" ${mode === 'resultCode' ? 'selected' : ''}>插件返回结果码（如告警 / 超差）</option>
      <option value="field" ${mode === 'field' ? 'selected' : ''}>前置表单字段条件（如坍落度 / 隐患）</option>
    </select>`);
    if (mode === 'field') {
      body += field('判断字段', `<select onchange="bindGatewayField('${n.id}',this.value)">
        <option value="">-- 请选择前置表单字段 --</option>
        ${upFields.map(f => `<option value="${h(f.key)}" ${f.name === n.fieldName ? 'selected' : ''}>${h(f.nodeLabel)} · ${h(f.label)}</option>`).join('')}
      </select>`);
      if (chosenField) {
        const isEnum = chosenField.type === 'select' || chosenField.type === 'radios';
        if (isEnum) {
          body += field('字段等于', `<select onchange="updateGatewayThreshold('${n.id}',this.value)">
            ${(chosenField.options || []).map(opt => `<option value="${h(opt)}" ${opt === n.threshold ? 'selected' : ''}>${h(opt)}</option>`).join('')}
          </select>`);
        } else {
          body += field('比较条件', `<select onchange="updateGatewayOperator('${n.id}',this.value)">
            <option value="gte" ${(n.operator || 'gte') === 'gte' ? 'selected' : ''}>大于或等于 (≥)</option>
            <option value="gt" ${n.operator === 'gt' ? 'selected' : ''}>大于 (&gt;)</option>
            <option value="lt" ${n.operator === 'lt' ? 'selected' : ''}>小于 (&lt;)</option>
            <option value="eq" ${n.operator === 'eq' ? 'selected' : ''}>等于 (=)</option>
          </select>`) +
          field('比较阈值', `<input type="number" step="any" value="${h(n.threshold ?? '')}" oninput="updateGatewayThreshold('${n.id}',this.value,true)">`);
        }
      } else {
        body += '<div class="softSmall">在前面节点的 AMIS 页面中添加数字、单选或下拉字段后，即可在此配置条件分支。</div>';
      }
    } else {
      body += '<div class="softSmall">排他网关依据上游插件能力声明的结果码决定走向，插件不会私自跳转流程。</div>';
    }
  } else if (n.type === 'approval') {
    body += field('指定审批成员', `<select onchange="updateFlowNode('${n.id}','approver',this.value)"><option value="">项目默认审批人</option>${state.members.map(m => `<option value="${h(m.name)}" ${m.name === n.approver ? 'selected' : ''}>${h(m.name)}（${h(m.sysRole)}）</option>`).join('')}</select>`) +
      '<div class="softSmall">内置简单审批支持指定成员通过或驳回并填写意见；复杂会签请使用「外部 OA 等待」节点。</div>';
  } else if (n.type === 'oa') {
    body += field('外部 OA 流程编码', `<input value="${h(n.oaFlowCode || 'OA_SITE_EXCEPTION_V2')}" oninput="updateFlowNode('${n.id}','oaFlowCode',this.value,true)">`) +
      '<div class="softSmall">通过可靠消息投递至企业 OA 并挂起当前流程，收到幂等回调后自动恢复。</div>';
  } else if (n.type === 'end') {
    body += field('结束动作', `<select onchange="updateFlowNode('${n.id}','endAction',this.value)">
      <option value="lock_qty" ${n.endAction === 'lock_qty' ? 'selected' : ''}>锁定确定量（可进入供应侧结算）</option>
      <option value="issue_gate_pass" ${n.endAction === 'issue_gate_pass' ? 'selected' : ''}>签发电子出门条并归档</option>
      <option value="complete_only" ${n.endAction === 'complete_only' ? 'selected' : ''}>仅归档现场作业记录（不结算）</option>
    </select>`);
  }

  const edgeRows = outEdges.map(e => {
    const target = tpl.flow.nodes.find(x => x.id === e.to);
    return `<div class="edgeRow">
      <div class="row between"><span>→ <b>${h(target ? target.label : e.to)}</b></span>
      <button type="button" class="iconBtn" title="删除连线" onclick="deleteFlowEdge('${e.id}')">${ico('Trash2', 14)}</button></div>
      <div class="row edgeInputs">
        <select onchange="updateFlowEdge('${e.id}','conditionCode',this.value)">
          <option value="">无条件直连</option>
          ${availCodes.map(rc => `<option value="${rc.code}" ${e.conditionCode === rc.code ? 'selected' : ''}>${rc.code} (${rc.label})</option>`).join('')}
        </select>
        <input value="${h(e.label || '')}" placeholder="连线说明" oninput="updateFlowEdge('${e.id}','label',this.value,true)">
      </div>
    </div>`;
  }).join('');

  const candidateTargets = tpl.flow.nodes.filter(x => x.id !== n.id && x.type !== 'start' && !outEdges.some(e => e.to === x.id));

  return `<div class="panelHead row between">
    <div><h3 id="inspNodeTitle">${h(n.label)}</h3><small>${typeNames[n.type]}</small></div>
    ${n.type !== 'start' && n.type !== 'end' ? `<button type="button" class="btn small reject" onclick="deleteFlowNode('${n.id}')">${ico('Trash2', 14)} 删除</button>` : ''}
  </div>
  <div class="inspectorBody">
    ${body}
    ${n.type !== 'end' ? `<div class="divider"></div>
      <div class="row between"><b>流出连线 (${outEdges.length})</b><button type="button" class="btn link" onclick="startConnectFrom('${n.id}')">画布连线</button></div>
      <div class="edgeList">${edgeRows || '<p class="subSmall">暂无流出连线，可在下方快速连接到下一节点或结束事件。</p>'}</div>
      ${candidateTargets.length ? `<div class="quickConnRow row" style="margin-top:8px">
        <select id="quickConnTarget">${candidateTargets.map(t => `<option value="${t.id}">${h(t.label)} (${typeNames[t.type]})</option>`).join('')}</select>
        <button type="button" class="btn small" onclick="quickConnectFrom('${n.id}')">+ 连接</button>
      </div>` : ''}` : ''}
  </div>`;
}

// Flowable Interactions
let dragInfo = null;
function startNodeDrag(ev, nodeId) {
  if (ev.button !== 0 || state.connectFromNodeId) return;
  const tpl = getStudioDraft();
  const node = tpl.flow.nodes.find(n => n.id === nodeId);
  if (!node) return;
  dragInfo = { nodeId, startX: ev.clientX, startY: ev.clientY, origX: node.x, origY: node.y, moved: false };
  const onMove = e => {
    if (!dragInfo) return;
    const dx = (e.clientX - dragInfo.startX) / state.flowZoom;
    const dy = (e.clientY - dragInfo.startY) / state.flowZoom;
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
    if (wasMoved) { persistState(); render(); }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function clickFlowNode(nodeId) {
  const tpl = getStudioDraft();
  if (state.connectFromNodeId) {
    if (state.connectFromNodeId !== nodeId) {
      if (!tpl.flow.edges.some(e => e.from === state.connectFromNodeId && e.to === nodeId)) {
        mutateDraft(d => {
          const src = d.flow.nodes.find(x => x.id === state.connectFromNodeId);
          const cond = src?.type === 'start' ? '' : src?.type === 'approval' ? 'APPROVED' : src?.type === 'gateway' && src.routeMode === 'field' ? 'FIELD_MATCH' : 'PASS';
          const lbl = cond === 'FIELD_MATCH' ? formatGatewayCondition(src) : cond;
          d.flow.edges.push({ id: uid('e'), from: state.connectFromNodeId, to: nodeId, conditionCode: cond, label: lbl });
        }, { redraw: false });
        toast('已建立流程连线');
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
  const toId = $('quickConnTarget')?.value;
  if (!toId) return;
  mutateDraft(d => {
    if (d.flow.edges.some(e => e.from === fromId && e.to === toId)) return;
    const src = d.flow.nodes.find(x => x.id === fromId);
    let cond = src?.type === 'start' ? '' : src?.type === 'approval' ? 'APPROVED' : 'PASS';
    let lbl = cond;
    if (src?.type === 'gateway' && src.routeMode === 'field') {
      const hasMatch = d.flow.edges.some(e => e.from === fromId && e.conditionCode === 'FIELD_MATCH');
      const target = d.flow.nodes.find(x => x.id === toId);
      if (!hasMatch && (target?.type === 'approval' || target?.type === 'oa')) {
        cond = 'FIELD_MATCH';
        lbl = formatGatewayCondition(src);
      } else {
        cond = 'DEFAULT';
        lbl = '正常放行';
      }
    }
    d.flow.edges.push({ id: uid('e'), from: fromId, to: toId, conditionCode: cond, label: lbl });
  });
  toast('已建立流程连线');
}

function toggleConnectMode() {
  state.connectFromNodeId = state.connectFromNodeId ? null : (state.selectedFlowNodeId || getStudioDraft().flow.nodes[0]?.id);
  render();
}
function startConnectFrom(nodeId) {
  state.connectFromNodeId = nodeId;
  render();
  toast('请在画布上点击目标节点完成连线');
}

function findNextPlacement(tpl, sel, type) {
  let baseX = sel ? sel.x + (sel.type === 'start' ? 160 : 210) : 184;
  let baseY = sel ? (sel.type === 'start' ? Math.max(40, sel.y - 18) : sel.y) : 150;
  if (type === 'approval' || type === 'oa') baseY += 145;
  if (baseX > 560) { baseX = 184; baseY = Math.min(340, baseY + 150); }
  let tries = 0;
  while (tries++ < 12 && tpl.flow.nodes.some(o => Math.abs(o.x - baseX) < 140 && Math.abs(o.y - baseY) < 82)) {
    baseX = baseX > 360 ? baseX - 185 : baseX + 185;
    if (baseX < 24 || baseX > 580) { baseX = 180; baseY += 115; }
  }
  return { x: baseX, y: baseY };
}

function addFlowNode(kind) {
  let createdId = null;
  let labelText = '';
  mutateDraft(tpl => {
    const sel = tpl.flow.nodes.find(n => n.id === state.selectedFlowNodeId) || tpl.flow.nodes.find(n => n.type === 'start') || tpl.flow.nodes[0];
    const type = kind === 'form' ? 'task' : kind;
    const pos = findNextPlacement(tpl, sel, type);
    createdId = uid('n');
    const taskCount = tpl.flow.nodes.filter(n => n.type === 'task').length + 1;
    const node = { id: createdId, type, label: '新节点', x: pos.x, y: pos.y };

    if (kind === 'form') {
      Object.assign(node, { label: `自定义表单 ${taskCount}`, capabilityId: 'cap_custom_form', chainId: '', actionLabel: '提交记录' });
      const page = blankAmisPage(node, 'amis-form');
      tpl.pages[page.id] = page;
      node.pageId = page.id;
    } else if (kind === 'task') {
      Object.assign(node, { label: `现场作业节点 ${taskCount}`, capabilityId: '', chainId: '', pageId: '', actionLabel: '确认提交' });
    } else if (kind === 'approval') {
      Object.assign(node, { label: '成员审批', approver: '' });
    } else if (kind === 'gateway') {
      const upFields = getUpstreamFormFields(tpl, null);
      if (upFields.length && (!sel?.capabilityId || sel.capabilityId === 'cap_custom_form' || sel.capabilityId === 'cap_site_check')) {
        const f = upFields[upFields.length - 1];
        const isEnum = f.type === 'select' || f.type === 'radios';
        Object.assign(node, {
          label: '条件分支', routeMode: 'field',
          fieldSourceNodeId: f.nodeId, fieldName: f.name, fieldLabel: f.label,
          operator: isEnum ? 'eq' : 'gte', threshold: isEnum ? (f.options[f.options.length - 1] || '') : 180
        });
      } else {
        Object.assign(node, { label: '结果码网关', routeMode: 'resultCode' });
      }
    } else if (kind === 'oa') {
      Object.assign(node, { label: '外部 OA 审批', oaFlowCode: 'OA_SITE_COMPLEX_01' });
    }

    labelText = node.label;
    tpl.flow.nodes.push(node);

    // Smart auto-wire from selected node (and auto-close blank flows to End event)
    const endNode = tpl.flow.nodes.find(x => x.type === 'end');
    const wasBlank = tpl.flow.edges.length === 0;
    if (sel && sel.type !== 'end') {
      const primaryOut = tpl.flow.edges.find(e => e.from === sel.id && (!e.conditionCode || e.conditionCode === 'PASS' || e.conditionCode === 'DEFAULT'));
      if (primaryOut && (type === 'task' || type === 'gateway')) {
        const oldTo = primaryOut.to;
        primaryOut.to = createdId;
        const cCode = type === 'gateway' && node.routeMode === 'field' ? 'DEFAULT' : 'PASS';
        tpl.flow.edges.push({ id: uid('e'), from: createdId, to: oldTo, conditionCode: cCode, label: cCode === 'DEFAULT' ? '正常放行' : 'PASS' });
      } else {
        let cond = sel.type === 'start' ? '' : type === 'approval' ? (sel.type === 'gateway' && sel.routeMode === 'field' ? 'FIELD_MATCH' : 'OVER_TOLERANCE') : 'PASS';
        let lbl = cond === 'FIELD_MATCH' ? formatGatewayCondition(sel) : cond;
        tpl.flow.edges.push({ id: uid('e'), from: sel.id, to: createdId, conditionCode: cond, label: lbl });
        if (wasBlank && endNode && type === 'task') {
          tpl.flow.edges.push({ id: uid('e'), from: createdId, to: endNode.id, conditionCode: 'PASS', label: 'PASS' });
        }
      }
    }
    state.selectedFlowNodeId = createdId;
  });
  toast('已添加节点：' + labelText);
}

function addQuickBizNode(bizKey) {
  const def = QUICK_BUSINESS_NODES.find(x => x.key === bizKey);
  if (!def) return;
  mutateDraft(tpl => {
    const sel = tpl.flow.nodes.find(n => n.id === state.selectedFlowNodeId) || tpl.flow.nodes.find(n => n.type === 'start') || tpl.flow.nodes[0];
    const pos = findNextPlacement(tpl, sel, 'task');
    const nid = uid('n'), cid = uid('chain'), pid = uid('page');
    const wbShell = primaryLabel => ({
      showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
      showQueueBtn: true, showDetailBtn: true, showStepBar: true,
      layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true, primaryLabel
    });
    let chainItems = [], pageBlocks = [], pageKind = 'hybrid';

    if (bizKey === 'weigh_gross' || bizKey === 'weigh_tare') {
      const stage = bizKey === 'weigh_tare' ? 'tare' : 'gross';
      chainItems = [
        { uid: uid('ci'), type: 'node', compId: 'cmp_lpr_cap_router', enabled: true, params: { strictPlate: true } },
        { uid: uid('ci'), type: 'when', label: '稳态与抓拍并行', children: [
          { uid: uid('ci'), type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 20 } },
          { uid: uid('ci'), type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
        ] }
      ];
      if (stage === 'gross') {
        chainItems.push({
          uid: uid('ci'), type: 'if',
          conditionCompId: 'cmp_alarm_policy', conditionParams: { alarmAction: 'project' },
          trueCompId: 'cmp_pause_approval', trueParams: {},
          falseCompId: 'cmp_record_only', falseParams: {}
        });
      }
      pageBlocks = [
        { uid: uid('bw'), source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '双路监控抓拍', width: 'full', props: { showRear: true } },
        { uid: uid('bw'), source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: stage === 'tare' ? '空车皮重读数仪' : '地磅实时读数仪', width: 'full', props: { showCurve: true, stage } }
      ];
    } else if (bizKey === 'site_check') {
      pageKind = 'amis-form';
      chainItems = [{ uid: uid('ci'), type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: false } }];
      pageBlocks = [
        { uid: uid('b'), source: 'amis', type: 'radios', name: 'checkResult', label: '外观检查结果', options: ['合格', '不合格'], defaultValue: '合格', required: true, width: 'half' },
        { uid: uid('b'), source: 'amis', type: 'input-number', name: 'slumpMm', label: '实测坍落度 (mm)', unit: 'mm', placeholder: '选填或按需设为必填', required: false, width: 'half' },
        { uid: uid('b'), source: 'amis', type: 'textarea', name: 'checkNote', label: '现场检查说明', placeholder: '请输入现场检查记录', width: 'full' }
      ];
    } else if (bizKey === 'unload') {
      chainItems = [{ uid: uid('ci'), type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } }];
      pageBlocks = [
        { uid: uid('b'), source: 'amis', type: 'alert', label: '现场验收提示', level: 'info', text: '进场毛重已锁定，请核对随车送货单、物料规格及施工部位，确认车厢卸空后提交。', width: 'full' },
        { uid: uid('b'), source: 'amis', type: 'input-text', name: 'pourLocation', label: '实测使用部位', binding: '${order.sitePart}', required: true, placeholder: '输入具体轴线或楼层部位', width: 'half' },
        { uid: uid('b'), source: 'amis', type: 'select', name: 'pumpType', label: '现场卸料方式', defaultValue: '汽车泵送', options: ['汽车泵送', '地泵泵送', '塔吊卸车', '自卸入仓'], required: true, width: 'half' },
        { uid: uid('b'), source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已核对随车送货单、验收物料外观质量并确认车厢完全卸空', required: true, defaultValue: false, width: 'full' }
      ];
    } else if (bizKey === 'calc_qty') {
      const isSteel = tpl.orderKey === 'steel';
      if (!tpl.orderKey) tpl.orderKey = 'vol';
      chainItems = [
        { uid: uid('ci'), type: 'node', compId: 'cmp_net_weight', enabled: true, params: {} },
        isSteel
          ? { uid: uid('ci'), type: 'node', compId: 'cmp_rebar_ton_calc', enabled: true, params: { unitFactor: 1000, checkBundleTag: true } }
          : { uid: uid('ci'), type: 'node', compId: 'cmp_density_calc', enabled: true, params: { density: 2400 } },
        { uid: uid('ci'), type: 'node', compId: 'cmp_tolerance_check', enabled: true, params: { tolerance: isSteel ? 1 : 2 } },
        { uid: uid('ci'), type: 'node', compId: 'cmp_snapshot_lock', enabled: true, params: { precision: isSteel ? 3 : 2 } }
      ];
      pageBlocks = [
        { uid: uid('bw'), source: 'plugin', type: 'plugin:calc-receipt', pluginId: 'libra-plugin-concrete-calc', label: '确定量计算依据卡', width: 'full', props: { showFormula: true } },
        { uid: uid('bw'), source: 'amis', type: 'textarea', name: 'qtyRemark', label: '数量认定备注（选填）', placeholder: '如有余料回退或扣量原因可在此补充留痕', required: false, width: 'full' }
      ];
      const end = tpl.flow.nodes.find(x => x.type === 'end');
      if (end) end.endAction = 'lock_qty';
    } else if (bizKey === 'mobile_count') {
      chainItems = [
        { uid: uid('ci'), type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } },
        { uid: uid('ci'), type: 'node', compId: 'cmp_mobile_qty', enabled: true, params: {} }
      ];
      pageBlocks = [
        { uid: uid('b'), source: 'amis', type: 'input-number', name: 'countedPieces', label: '实点件数', unit: '件', min: 1, step: 1, required: true, width: 'half' },
        { uid: uid('b'), source: 'amis', type: 'input-number', name: 'unitWeightKg', label: '理论单件重', unit: 'kg', required: true, width: 'half' },
        { uid: uid('b'), source: 'amis', type: 'alert', label: '理重折算', level: 'info', text: '${material.name} · ${chain.formulaText}', width: 'full' },
        { uid: uid('b'), source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已现场点数核对实物规格与随车单据', required: true, defaultValue: false, width: 'full' },
        { uid: uid('bw'), source: 'plugin', type: 'plugin:e-sign', pluginId: 'libra-plugin-site-matters', name: 'eSign', label: '现场电子手写签名板', required: true, width: 'full', props: { signerRole: '交货人 / 现场验收人' } }
      ];
      const end = tpl.flow.nodes.find(x => x.type === 'end');
      if (end) end.endAction = 'lock_qty';
    } else if (bizKey === 'mobile_direct') {
      chainItems = [
        { uid: uid('ci'), type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } },
        { uid: uid('ci'), type: 'node', compId: 'cmp_mobile_qty', enabled: true, params: {} }
      ];
      pageBlocks = [
        { uid: uid('b'), source: 'amis', type: 'alert', label: '直收提示', level: 'info', text: '请拍摄现场实物与随车单，按 ${material.unit} 填写实收数量并双签确认。', width: 'full' },
        { uid: uid('b'), source: 'amis', type: 'input-number', name: 'directQty', label: '实收数量', binding: '${receipt.declared}', required: true, width: 'full' },
        { uid: uid('b'), source: 'amis', type: 'textarea', name: 'photoEvidence', label: '现场影像与随车单备注', placeholder: '记录随车单编号及现场照片核对结果', width: 'full' },
        { uid: uid('b'), source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已核对现场实物、影像与实收数量', required: true, defaultValue: false, width: 'full' },
        { uid: uid('bw'), source: 'plugin', type: 'plugin:e-sign', pluginId: 'libra-plugin-site-matters', name: 'eSign', label: '现场电子手写签名板', required: true, width: 'full', props: { signerRole: '交货人 / 现场验收人' } }
      ];
      const end = tpl.flow.nodes.find(x => x.type === 'end');
      if (end) end.endAction = 'lock_qty';
    } else if (bizKey === 'gate_pass') {
      chainItems = [{ uid: uid('ci'), type: 'node', compId: 'cmp_gate_pass_issue', enabled: true, params: { passType: '独立过磅放行', validHours: 4 } }];
      pageBlocks = [
        { uid: uid('bw'), source: 'plugin', type: 'plugin:e-sign', pluginId: 'libra-plugin-site-matters', name: 'eSign', label: '现场电子手写签名板', width: 'full', props: { signerRole: '司机 / 现场核验人' } },
        { uid: uid('bw'), source: 'plugin', type: 'plugin:gate-pass', pluginId: 'libra-plugin-site-matters', label: '出门条放行许可卡', width: 'full', props: { showQr: true } }
      ];
      const end = tpl.flow.nodes.find(x => x.type === 'end');
      if (end) end.endAction = 'issue_gate_pass';
    }

    tpl.chains[cid] = { id: cid, name: `${def.label}组件链`, items: chainItems };
    tpl.pages[pid] = { id: pid, name: `${def.label}工作台页`, pageKind, workbench: wbShell(def.actionLabel), blocks: pageBlocks };
    const node = { id: nid, type: 'task', label: def.label, x: pos.x, y: pos.y, capabilityId: def.capId, chainId: cid, pageId: pid, actionLabel: def.actionLabel };
    tpl.flow.nodes.push(node);

    const endNode = tpl.flow.nodes.find(x => x.type === 'end');
    const wasBlank = tpl.flow.edges.length === 0;
    if (sel && sel.type !== 'end') {
      const primaryOut = tpl.flow.edges.find(e => e.from === sel.id && (!e.conditionCode || e.conditionCode === 'PASS' || e.conditionCode === 'DEFAULT'));
      if (primaryOut) {
        const oldTo = primaryOut.to;
        primaryOut.to = nid;
        tpl.flow.edges.push({ id: uid('e'), from: nid, to: oldTo, conditionCode: 'PASS', label: 'PASS' });
      } else {
        const cond = sel.type === 'start' ? '' : 'PASS';
        tpl.flow.edges.push({ id: uid('e'), from: sel.id, to: nid, conditionCode: cond, label: cond });
        if (wasBlank && endNode) {
          tpl.flow.edges.push({ id: uid('e'), from: nid, to: endNode.id, conditionCode: 'PASS', label: 'PASS' });
        }
      }
    }
    state.selectedFlowNodeId = nid;
  });
  toast('已添加预装配业务节点：' + def.label);
}

function updateTemplateOrderKey(val) {
  mutateDraft(d => { d.orderKey = val || null; });
}

function selectNodeCapability(nodeId, capId) {
  mutateDraft(tpl => {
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
  });
}

function updateFlowNode(nodeId, fieldName, value, liveOnly = false) {
  mutateDraft(tpl => {
    const n = tpl.flow.nodes.find(x => x.id === nodeId);
    if (n) n[fieldName] = value;
  }, { redraw: !liveOnly, coalesceKey: liveOnly ? `node_${nodeId}_${fieldName}` : null });
  if (liveOnly && fieldName === 'label') {
    const el = document.querySelector(`.bNode[data-node-id="${nodeId}"] .bCardTitle, .bNode[data-node-id="${nodeId}"] b, .bNode[data-node-id="${nodeId}"] .gwLabel`);
    if (el) el.textContent = value;
    if ($('inspNodeTitle')) $('inspNodeTitle').textContent = value;
  }
}

function updateGatewayMode(nodeId, mode) {
  mutateDraft(tpl => {
    const n = tpl.flow.nodes.find(x => x.id === nodeId);
    if (!n) return;
    n.routeMode = mode;
    if (mode === 'field' && !n.fieldName) {
      const f = getUpstreamFormFields(tpl, nodeId)[0];
      if (f) {
        n.fieldSourceNodeId = f.nodeId;
        n.fieldName = f.name;
        n.fieldLabel = f.label;
        const isEnum = f.type === 'select' || f.type === 'radios';
        n.operator = isEnum ? 'eq' : 'gte';
        n.threshold = isEnum ? (f.options[f.options.length - 1] || '') : 180;
      }
    }
  });
}

function bindGatewayField(nodeId, fieldKey) {
  mutateDraft(tpl => {
    const n = tpl.flow.nodes.find(x => x.id === nodeId);
    const f = getUpstreamFormFields(tpl, nodeId).find(x => x.key === fieldKey);
    if (!n || !f) return;
    n.fieldSourceNodeId = f.nodeId;
    n.fieldName = f.name;
    n.fieldLabel = f.label;
    const isEnum = f.type === 'select' || f.type === 'radios';
    n.operator = isEnum ? 'eq' : 'gte';
    n.threshold = isEnum ? (f.options[f.options.length - 1] || '') : 180;
    syncGatewayMatchEdgeLabel(tpl, n);
  });
}

function updateGatewayOperator(nodeId, op) {
  mutateDraft(tpl => {
    const n = tpl.flow.nodes.find(x => x.id === nodeId);
    if (!n) return;
    n.operator = op;
    syncGatewayMatchEdgeLabel(tpl, n);
  });
}

function updateGatewayThreshold(nodeId, val, liveOnly = false) {
  mutateDraft(tpl => {
    const n = tpl.flow.nodes.find(x => x.id === nodeId);
    if (!n) return;
    n.threshold = n.operator === 'eq' || n.operator === 'neq' ? val : (val === '' ? '' : Number(val));
    syncGatewayMatchEdgeLabel(tpl, n);
  }, { redraw: !liveOnly, coalesceKey: liveOnly ? `gw_th_${nodeId}` : null });
}

function syncGatewayMatchEdgeLabel(tpl, gw) {
  const edge = tpl.flow.edges.find(e => e.from === gw.id && e.conditionCode === 'FIELD_MATCH');
  if (edge) edge.label = formatGatewayCondition(gw);
}

function updateFlowEdge(edgeId, fieldName, value, liveOnly = false) {
  mutateDraft(tpl => {
    const e = tpl.flow.edges.find(x => x.id === edgeId);
    if (!e) return;
    e[fieldName] = value;
    if (fieldName === 'conditionCode' && !e.label) e.label = value;
  }, { redraw: !liveOnly, coalesceKey: liveOnly ? `edge_${edgeId}_${fieldName}` : null });
}

function deleteFlowEdge(edgeId) {
  mutateDraft(tpl => {
    tpl.flow.edges = tpl.flow.edges.filter(e => e.id !== edgeId);
  });
}

function deleteFlowNode(nodeId) {
  mutateDraft(tpl => {
    const inE = tpl.flow.edges.filter(e => e.to === nodeId);
    const outE = tpl.flow.edges.filter(e => e.from === nodeId);
    if (inE.length === 1 && outE.length === 1) {
      inE[0].to = outE[0].to;
      tpl.flow.edges = tpl.flow.edges.filter(e => e.id !== outE[0].id);
    } else {
      tpl.flow.edges = tpl.flow.edges.filter(e => e.from !== nodeId && e.to !== nodeId);
    }
    tpl.flow.nodes = tpl.flow.nodes.filter(n => n.id !== nodeId);
    state.selectedFlowNodeId = tpl.flow.nodes[0]?.id || null;
  });
  toast('已删除流程节点');
}

function autoLayoutFlow() {
  mutateDraft(tpl => {
    const start = tpl.flow.nodes.find(n => n.type === 'start');
    const main = [];
    const placed = new Set();
    const walk = curId => {
      const cur = tpl.flow.nodes.find(n => n.id === curId);
      if (!cur || placed.has(cur.id)) return;
      placed.add(cur.id);
      main.push(cur);
      const out = tpl.flow.edges.filter(e => e.from === curId);
      const primary = out.find(e => ['PASS', 'APPROVED', 'DEFAULT'].includes(e.conditionCode)) || out.find(e => !e.conditionCode) || out[0];
      if (primary) walk(primary.to);
    };
    if (start) walk(start.id);
    const wOf = n => (n.type === 'start' || n.type === 'end' ? 98 : n.type === 'gateway' ? 94 : 158);
    const gapX = 56;
    const totalSingle = main.reduce((s, n) => s + wOf(n), 0) + Math.max(0, main.length - 1) * gapX;
    if (totalSingle <= 680) {
      let curX = 24;
      main.forEach(n => {
        n.x = curX;
        n.y = n.type === 'start' || n.type === 'end' ? 96 : n.type === 'gateway' ? 84 : 78;
        curX += wOf(n) + gapX;
      });
    } else {
      const split = Math.ceil(main.length / 2);
      const row1 = main.slice(0, split);
      const row2 = main.slice(split);
      let curX = 20;
      row1.forEach(n => {
        n.x = curX;
        n.y = n.type === 'start' || n.type === 'end' ? 54 : n.type === 'gateway' ? 42 : 36;
        curX += wOf(n) + gapX;
      });
      const row2W = row2.reduce((s, n) => s + wOf(n), 0) + Math.max(0, row2.length - 1) * gapX;
      let rightX = Math.max(curX - gapX, row2W + 20);
      row2.forEach(n => {
        rightX -= wOf(n);
        n.x = Math.max(18, rightX);
        n.y = n.type === 'start' || n.type === 'end' ? 318 : n.type === 'gateway' ? 306 : 300;
        rightX -= gapX;
      });
    }
    let sideX = 160;
    const sidePlaced = [];
    for (const n of tpl.flow.nodes) {
      if (!placed.has(n.id)) {
        const inc = tpl.flow.edges.find(e => e.to === n.id);
        const src = inc ? tpl.flow.nodes.find(x => x.id === inc.from) : null;
        let nx = src ? Math.max(20, Math.round(src.x + wOf(src) / 2 - wOf(n) / 2)) : sideX;
        let ny = src ? src.y + 148 : 240;
        while (sidePlaced.some(p => Math.abs(p.x - nx) < 165 && Math.abs(p.y - ny) < 90)) {
          nx += 180;
        }
        n.x = nx;
        n.y = ny;
        sidePlaced.push({ x: nx, y: ny });
        sideX += 190;
      }
    }
  });
  toast('已自动整理画布布局');
}

function openBpmnXmlModal() {
  const xml = compileFlowableXml(getStudioDraft());
  modal('Flowable BPMN 2.0 XML', `
    <p class="sub">由当前画布实时编译生成。Flowable 承载持久化流程、简单审批节点与网关路由；节点内执行细节由 LiteFlow 承载。</p>
    <pre class="codeBlock">${h(xml)}</pre>`,
    btn('复制 XML', 'copyText(compileFlowableXml(getStudioDraft()))', 'ClipboardCopy') + confirmBtn('关闭', 'closeLayer()'), true);
}

// =========================================================================
// 3. LITEFLOW COMPONENT CHAIN EDITOR (THEN / WHEN / IF + My Components + Sandbox)
// =========================================================================
function renderLiteFlowEditor(tpl) {
  const chainKeys = Object.keys(tpl.chains);
  const chain = tpl.chains[state.selectedChainId] || tpl.chains[chainKeys[0]];
  if (!chain) return '<div class="empty">请先在流程编排中选中作业节点并新建组件链</div>';

  const refNodes = tpl.flow.nodes.filter(n => n.chainId === chain.id);
  const q = (state.chainPaletteQuery || '').trim();
  const plugins = listInstalledPlugins().filter(p => p.components.length);

  let selItem = null;
  for (const it of chain.items) {
    if (it.uid === state.selectedChainItemUid) selItem = it;
    if (it.type === 'when') {
      const ch = (it.children || []).find(c => c.uid === state.selectedChainItemUid);
      if (ch) selItem = ch;
    }
  }
  if (!selItem && chain.items.length) {
    selItem = chain.items[0].type === 'when' ? (chain.items[0].children[0] || chain.items[0]) : chain.items[0];
    state.selectedChainItemUid = selItem.uid;
  }

  const savedOpsHtml = state.customOps.filter(c => !q || c.name.includes(q)).map(c => {
    const def = getCompDef(c.compId);
    return `<div class="compPalItem savedOp">
      <div class="row"><span class="glyph purple sm">${ico(def?.icon || 'BookmarkPlus', 14)}</span>
      <div class="compPalText"><b>${h(c.name)}</b><small>${h(def?.name || c.compId)}</small></div></div>
      <div class="compAddBtns">
        <button type="button" onclick="addSavedCustomOp('${c.id}','then')">+ 串行</button>
        <button type="button" onclick="addSavedCustomOp('${c.id}','when')">+ 并行</button>
      </div>
    </div>`;
  }).join('');

  const compGroupsHtml = plugins.map(p => {
    const comps = p.components.filter(c => !q || c.name.includes(q) || c.id.includes(q));
    if (!comps.length) return '';
    return `<div class="compGroup">
      <div class="compGroupHead row between"><span>${h(p.name)}</span><em class="${p.official ? 'off' : 'uno'}">${p.official ? 'V' + p.version : '非官方'}</em></div>
      ${comps.map(c => `<div class="compPalItem">
        <div class="row"><span class="glyph ${p.official ? (p.tone || 'blue') : 'orange'} sm">${ico(c.icon || 'Zap', 14)}</span>
        <div class="compPalText"><b>${h(c.name)}</b><small>${h(c.id)}</small></div></div>
        <div class="compAddBtns">
          <button type="button" onclick="addChainComponent('${c.id}','then')">+ 串行</button>
          <button type="button" onclick="addChainComponent('${c.id}','when')">+ 并行</button>
        </div>
      </div>`).join('')}
    </div>`;
  }).join('');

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
          <div class="lfTitle">${ico(def?.icon || 'Zap', 14)} <b>${h(ch.customName || def?.name || ch.compId)}</b></div>
          <div class="lfSub">${h(ch.compId)}${paramPreview ? ' · ' + h(paramPreview) : ''}</div>
        </div>`;
      }).join('');
      return `<div class="lfBlock whenBlock ${state.selectedChainItemUid === it.uid ? 'selected' : ''}" onclick="selectChainItem('${it.uid}')">
        <div class="row between lfBlockHead"><div class="row"><span class="lfBadge when">WHEN 并行编排</span><b>${h(it.label || '并行执行组')}</b></div>${moveBtns}</div>
        <div class="whenGrid">${childrenHtml || '<div class="subSmall">点击左侧组件的「+ 并行」加入此组</div>'}</div>
      </div>`;
    }

    if (it.type === 'if') {
      const condDef = getCompDef(it.conditionCompId);
      const tDef = getCompDef(it.trueCompId);
      const fDef = getCompDef(it.falseCompId);
      const actLabel = it.conditionParams?.alarmAction === 'project' ? '沿用收货项目策略' :
        it.conditionParams?.alarmAction === 'record' ? '当前策略：仅留证放行' : '当前策略：暂停并走审批';
      return `<div class="lfBlock ifBlock ${state.selectedChainItemUid === it.uid ? 'selected' : ''}" onclick="selectChainItem('${it.uid}')">
        <div class="row between lfBlockHead"><div class="row"><span class="lfBadge if">IF 条件路由</span><b>${h(condDef?.name || it.conditionCompId)}</b>${tag(actLabel, 'orange')}</div>${moveBtns}</div>
        <div class="ifBranches">
          <div class="ifBranch trueB"><em>TRUE 分支</em><b>${h(tDef?.name || it.trueCompId)}</b><small>${h(it.trueCompId)}</small></div>
          <div class="ifBranch falseB"><em>FALSE 分支</em><b>${h(fDef?.name || it.falseCompId)}</b><small>${h(it.falseCompId)}</small></div>
        </div>
      </div>`;
    }

    const def = getCompDef(it.compId);
    const paramSummary = (def?.paramsSchema || []).map(f => `${f.label}: ${it.params?.[f.key] ?? f.defaultValue}${f.unit || ''}`).join(' · ');
    return `<div class="lfNode ${state.selectedChainItemUid === it.uid ? 'selected' : ''} ${it.enabled === false ? 'disabled' : ''}" onclick="selectChainItem('${it.uid}')">
      <div class="row between">
        <div class="row"><span class="lfBadge then">THEN ${idx + 1}</span><b>${ico(def?.icon || 'Zap', 14)} ${h(it.customName || def?.name || it.compId)}</b>${def?.official === false ? tag('非官方', 'orange') : ''}</div>
        ${moveBtns}
      </div>
      <div class="lfSub">${h(it.compId)} · ${h(def ? def.pluginName + ' V' + def.pluginVersion : '')}${paramSummary ? ' · <b>' + h(paramSummary) + '</b>' : ''}</div>
    </div>`;
  }).join('<div class="lfArrow">' + ico('ArrowDown', 14) + '</div>');

  const sim = state.lfSim;
  const order = getOrderOrDefault(tpl.orderKey);
  const simRes = state.lfSimResult && state.lfSimResult.chainId === chain.id ? state.lfSimResult.result : null;

  return `<div class="studioPanes wideLib">
    <aside class="studioLib">
      <div class="libHead row between"><h3>组件库</h3><button type="button" class="btn link" onclick="go('plugins')">插件中心</button></div>
      <label class="search libSearch">${ico('Search', 14)}<input value="${h(state.chainPaletteQuery)}" placeholder="搜索组件" oninput="state.chainPaletteQuery=this.value;render()"></label>
      <div class="libScroll">
        ${savedOpsHtml ? `<div class="compGroup"><div class="compGroupHead row between"><span>我的组件（公司内复用）</span><em class="off">${state.customOps.length}</em></div>${savedOpsHtml}</div>` : ''}
        ${compGroupsHtml}
      </div>
    </aside>

    <section class="studioCanvas">
      <div class="canvasToolbar row between wrap">
        <div class="row wrap">
          <label class="row inlinePicker">所属组件链
            <select onchange="drillToChain(this.value)">${chainKeys.map(cid => `<option value="${cid}" ${cid === chain.id ? 'selected' : ''}>${h(tpl.chains[cid].name)}</option>`).join('')}</select>
          </label>
          ${refNodes.length ? tag('挂载节点：' + refNodes.map(r => r.label).join('、'), 'blue') : ''}
        </div>
        <div class="row">
          ${btn('添加并行 WHEN 组', 'addChainWhenBlock()', 'Split', 'small')}
          ${confirmBtn('试跑组件链', 'runLiteFlowSandbox()', 'Play')}
        </div>
      </div>

      <div class="lfCanvasScroll">
        <div class="lfInner">
          <div class="lfStartPill">Flowable 节点触发调用（单次本地事务内执行）</div>
          <div class="lfArrow">${ico('ArrowDown', 14)}</div>
          ${chainItemsHtml || '<div class="blankDropCard">空白组件链 · 点击左侧组件库的「+ 串行」或「+ 并行」从零编排节点逻辑</div>'}
          <div class="lfArrow">${ico('ArrowDown', 14)}</div>
          <div class="lfEndPill">返回声明结果码给主流程网关（不私自跳转）</div>

          <div class="elBox">
            <div class="row between"><b>实时 LiteFlow EL 表达式</b><span class="subSmall">纯声明式组合，不支持任意脚本</span></div>
            <pre>${h(compileLiteFlowEL(chain))}</pre>
          </div>

          <div class="sandboxBox">
            <div class="row between wrap">
              <b>${ico('CirclePlay', 15)} 组件链沙箱试跑</b>
              <div class="row wrap simInputs">
                <label>毛重(kg)<input type="number" value="${sim.gross ?? order.gross}" oninput="state.lfSim.gross=Number(this.value)"></label>
                <label>皮重(kg)<input type="number" value="${sim.tare ?? order.tare}" oninput="state.lfSim.tare=Number(this.value)"></label>
                <label>送货量(${order.unit})<input type="number" step="any" value="${sim.ship ?? order.qty}" oninput="state.lfSim.ship=Number(this.value)"></label>
                <label>LPR 态<select style="height:28px;border:1px solid #C6CFD9;border-radius:4px;padding:0 5px;font-size:12px;background:var(--white)" onchange="state.lfSim.lprState=this.value">
                  <option value="ONLINE" ${(sim.lprState || 'ONLINE') === 'ONLINE' ? 'selected' : ''}>ONLINE</option>
                  <option value="UNCONFIGURED" ${sim.lprState === 'UNCONFIGURED' ? 'selected' : ''}>UNCONFIGURED</option>
                  <option value="OFFLINE" ${sim.lprState === 'OFFLINE' ? 'selected' : ''}>OFFLINE</option>
                </select></label>
                <label class="simCheck"><input type="checkbox" ${sim.deviceAlarm ? 'checked' : ''} onchange="state.lfSim.deviceAlarm=this.checked">模拟设备告警</label>
                <label class="simCheck"><input type="checkbox" ${sim.plateMatch === false ? 'checked' : ''} onchange="state.lfSim.plateMatch=!this.checked">车牌不符</label>
              </div>
            </div>
            ${simRes ? `<div class="simResult">
              <div class="row between wrap simResultHead">
                <div class="row">返回主流程结果码：${tag(simRes.resultCode, simRes.resultCode === 'PASS' ? 'green' : 'orange', true)}
                ${simRes.formulaText ? `<span class="simFormula">${h(simRes.formulaText)}</span>` : ''}</div>
                <small class="muted">总耗时 ${simRes.totalMs} ms · ${simRes.trace.length} 组件</small>
              </div>
              <div class="traceList">${simRes.trace.map(t => `<div class="traceRow ${t.status}">
                <span class="trMode">${h(t.mode)}</span><b>${h(t.compName)}</b><span class="trOut">${h(t.output)}</span><time>${t.durationMs}ms</time>
              </div>`).join('')}</div>
            </div>` : '<p class="subSmall" style="margin-top:8px">可调整模拟读数，点击上方「试跑组件链」查看每步执行明细与返回结果码。</p>'}
          </div>
        </div>
      </div>
    </section>

    <aside class="studioInspector">${renderChainItemInspector(chain, selItem)}</aside>
  </div>`;
}

function renderChainItemInspector(chain, item) {
  if (!item) return '<div class="empty">点击中间画布的组件以配置参数</div>';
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
    return `<div class="panelHead"><h3>条件判定组件</h3><small>${h(item.conditionCompId)}</small></div>
      <div class="inspectorBody">
        ${pair('所属插件', h(condDef ? `${condDef.pluginName} V${condDef.pluginVersion}` : ''))}
        <div class="divider"></div>
        ${paramsHtml}
        <p class="softSmall">判断逻辑由插件 Java 代码实现，模板仅调整插件声明的参数。</p>
      </div>`;
  }
  const def = getCompDef(item.compId);
  const plugin = def ? getPlugin(def.pluginId) : null;
  const paramsHtml = (def?.paramsSchema || []).map(f => renderParamField(f, item.params?.[f.key] ?? f.defaultValue, `updateChainNodeParam('${item.uid}','${f.key}',VALUE)`)).join('');
  return `<div class="panelHead row between">
    <div><h3>${h(item.customName || def?.name || item.compId)}</h3><small>${h(item.compId)}</small></div>
    ${def?.official === false ? tag('非官方', 'orange') : tag('官方', 'blue')}
  </div>
  <div class="inspectorBody">
    ${field('组件显示名称', `<input value="${h(item.customName || def?.name || '')}" oninput="updateChainCustomName('${item.uid}',this.value)">`)}
    ${pair('Java JAR', `<code>${h(def ? def.jar : '')}</code>`)}
    ${pair('数据 Schema', `<code>${h(plugin ? plugin.dbSchema : '')}</code>`)}
    <label class="amisCheck row" style="margin:6px 0"><input type="checkbox" ${item.enabled !== false ? 'checked' : ''} onchange="toggleChainItemEnabled('${item.uid}',this.checked)"><span>启用此组件</span></label>
    <div class="divider"></div>
    <div class="row between"><b>插件规则参数</b><small class="muted">随版本固定</small></div>
    <div class="paramFields">${paramsHtml || '<p class="subSmall">此组件无须额外参数。</p>'}</div>
    <button type="button" class="btn outlineBlue" style="margin-top:12px" onclick="saveCurrentOpToLibrary('${item.uid}')">${ico('BookmarkPlus', 15)} 存为我的组件</button>
    <div class="divider"></div>
    <button type="button" class="btn link" onclick="switchStudioTab('flowable')">返回流程编排 →</button>
  </div>`;
}

function renderParamField(f, val, exprTpl) {
  const mk = raw => exprTpl.replace('VALUE', raw);
  if (f.type === 'boolean') {
    return `<label class="amisCheck row"><input type="checkbox" ${val ? 'checked' : ''} onchange="${mk('this.checked')}"><span>${h(f.label)}</span></label>`;
  }
  if (f.type === 'select') {
    return field(f.label, `<select onchange="${mk('this.value')}">${(f.options || []).map(o => `<option value="${h(o.value)}" ${o.value === val ? 'selected' : ''}>${h(o.label)}</option>`).join('')}</select>`);
  }
  if (f.type === 'number') {
    return field(f.label + (f.unit ? ` (${f.unit})` : ''), `<input type="number" step="any" min="${f.min ?? ''}" max="${f.max ?? ''}" value="${h(val)}" oninput="${mk('Number(this.value)')}">` + (f.hint ? `<small class="fieldHint">${h(f.hint)}</small>` : ''));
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
function addChainComponent(compId, mode, customName = '', presetParams = null) {
  const def = getCompDef(compId);
  if (!def) return;
  mutateDraft(tpl => {
    const chain = tpl.chains[state.selectedChainId];
    if (!chain) return;
    const params = presetParams ? clone(presetParams) : {};
    if (!presetParams) for (const f of def.paramsSchema || []) params[f.key] = f.defaultValue;
    const item = { uid: uid('ci'), type: 'node', compId, customName: customName || undefined, enabled: true, params };
    if (mode === 'when') {
      let wb = chain.items.find(x => x.uid === state.selectedChainItemUid && x.type === 'when') || chain.items.find(x => x.type === 'when');
      if (!wb) { wb = { uid: uid('cw'), type: 'when', label: '并行执行组', children: [] }; chain.items.push(wb); }
      wb.children.push(item);
    } else if (['cmp_fixed_deduct', 'cmp_pct_deduct'].includes(compId)) {
      const convIdx = chain.items.findIndex(x => ['cmp_density_calc', 'cmp_rebar_ton_calc'].includes(x.compId));
      if (convIdx >= 0) chain.items.splice(convIdx, 0, item);
      else chain.items.push(item);
    } else {
      chain.items.push(item);
    }
    state.selectedChainItemUid = item.uid;
    state.lfSimResult = null;
  });
  toast('已添加组件：' + (customName || def.name));
}
function addSavedCustomOp(savedId, mode) {
  const saved = state.customOps.find(c => c.id === savedId);
  if (!saved) return;
  addChainComponent(saved.compId, mode, saved.name, saved.params);
}
function saveCurrentOpToLibrary(itemUid) {
  const chain = getStudioDraft().chains[state.selectedChainId];
  const found = findChainItem(chain, itemUid);
  if (!found) return;
  const def = getCompDef(found.item.compId);
  const name = (found.item.customName || def?.name || found.item.compId).trim();
  if (state.customOps.some(c => c.name === name)) return toast('「我的组件」中已存在同名组件，请修改显示名称后再保存');
  state.customOps.unshift({ id: uid('cop'), name, compId: found.item.compId, params: clone(found.item.params || {}) });
  persistState();
  render();
  toast(`已保存「${name}」到我的组件，可在公司内复用`);
}
function addChainWhenBlock() {
  mutateDraft(tpl => {
    const chain = tpl.chains[state.selectedChainId];
    const wb = { uid: uid('cw'), type: 'when', label: '并行校验组', children: [] };
    chain.items.push(wb);
    state.selectedChainItemUid = wb.uid;
  });
}
function moveChainItem(itemUid, delta) {
  mutateDraft(tpl => {
    const chain = tpl.chains[state.selectedChainId];
    const idx = chain.items.findIndex(x => x.uid === itemUid);
    const next = idx + delta;
    if (idx < 0 || next < 0 || next >= chain.items.length) return;
    const [m] = chain.items.splice(idx, 1);
    chain.items.splice(next, 0, m);
  });
}
function deleteChainItem(itemUid) {
  mutateDraft(tpl => {
    const chain = tpl.chains[state.selectedChainId];
    const found = findChainItem(chain, itemUid);
    if (!found) return;
    const idx = found.parentList.findIndex(x => x.uid === itemUid);
    if (idx >= 0) found.parentList.splice(idx, 1);
    state.selectedChainItemUid = null;
    state.lfSimResult = null;
  });
}
function toggleChainItemEnabled(itemUid, enabled) {
  mutateDraft(tpl => {
    const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
    if (found) found.item.enabled = enabled;
  });
}
function updateChainWhenLabel(itemUid, val) {
  mutateDraft(tpl => {
    const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
    if (found) found.item.label = val;
  }, { redraw: false, coalesceKey: `when_${itemUid}` });
}
function updateChainCustomName(itemUid, val) {
  mutateDraft(tpl => {
    const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
    if (found) found.item.customName = val;
  }, { redraw: false, coalesceKey: `cname_${itemUid}` });
}
function updateChainNodeParam(itemUid, key, val) {
  mutateDraft(tpl => {
    const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
    if (!found) return;
    found.item.params = found.item.params || {};
    found.item.params[key] = val;
    state.lfSimResult = null;
  }, { redraw: false, coalesceKey: `cparam_${itemUid}_${key}` });
  const pre = document.querySelector('.elBox pre');
  if (pre) pre.textContent = compileLiteFlowEL(getStudioDraft().chains[state.selectedChainId]);
}
function updateChainIfParam(itemUid, key, val) {
  mutateDraft(tpl => {
    const found = findChainItem(tpl.chains[state.selectedChainId], itemUid);
    if (!found) return;
    found.item.conditionParams = found.item.conditionParams || {};
    found.item.conditionParams[key] = val;
    state.lfSimResult = null;
  });
}
function runLiteFlowSandbox() {
  const tpl = getStudioDraft();
  const chain = tpl.chains[state.selectedChainId];
  const order = getOrderOrDefault(tpl.orderKey);
  const lprState = state.lfSim.lprState || 'ONLINE';
  const res = executeLiteFlowChain(chain, {
    orderKey: tpl.orderKey,
    gross: state.lfSim.gross ?? order.gross,
    tare: state.lfSim.tare ?? order.tare,
    ship: state.lfSim.ship ?? order.qty,
    plate: '模拟车牌',
    captures: 1,
    capabilities: { SCALE: 'ONLINE', LPR: lprState, CAMERA: 'ONLINE', cameraChannels: 2, BARRIER: 'ONLINE' },
    plateMatch: state.lfSim.plateMatch,
    deviceAlarm: state.lfSim.deviceAlarm,
    formValues: { unloadChecked: true, slumpMm: 175, damagePct: 1.5, manualPlate: '模拟车牌', directQty: order.qty }
  });
  state.lfSimResult = { chainId: chain.id, result: res };
  render();
  toast(`试跑完成：返回 ${res.resultCode}（耗时 ${res.totalMs}ms）`);
}

// =========================================================================
// 5. VALIDATION, INTERACTIVE TRIAL RUN & VERSION PUBLISH
// =========================================================================
function validateTemplateForPublish(tpl) {
  if (!tpl) return { ok: false, msg: '请先新建或选择业务模板。' };
  const bizNodes = tpl.flow.nodes.filter(n => n.type !== 'start' && n.type !== 'end');
  if (!bizNodes.length) {
    return { ok: false, msg: '流程画布尚无业务节点，请先添加至少一个作业或审批节点。' };
  }
  const missingCap = bizNodes.find(n => n.type === 'task' && !n.capabilityId);
  if (missingCap) {
    state.selectedFlowNodeId = missingCap.id;
    state.studioView = 'flowable';
    render();
    return { ok: false, msg: `节点「${missingCap.label}」尚未绑定插件能力，请在右侧属性栏选择。` };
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
      return { ok: false, msg: '流程尚未连通至「结束」节点，请在末尾节点的流出连线中连接到结束事件。' };
    }
  }
  return { ok: true };
}

function openTemplatePreview() {
  const tpl = getStudioDraft();
  const check = validateTemplateForPublish(tpl);
  if (!check.ok) return toast(check.msg);

  const hasWeigh = getTemplateHardwareReqs(tpl).requiredCaps.includes('SCALE');
  const order = getOrderOrDefault(tpl.orderKey);

  // Discover all field-driven gateways in this template!
  const fieldGws = tpl.flow.nodes.filter(n => n.type === 'gateway' && n.routeMode === 'field' && n.fieldName);
  const fieldMap = new Map();
  for (const gw of fieldGws) {
    const f = getUpstreamFormFields(tpl, gw.id).find(x => x.name === gw.fieldName) || { name: gw.fieldName, label: gw.fieldLabel || gw.fieldName, type: gw.operator === 'eq' ? 'select' : 'input-number', options: ['否', '是'] };
    fieldMap.set(gw.fieldName, f);
  }
  if (!hasWeigh) {
    const samples = { countedPieces: 180, unitWeightKg: 27.8, directQty: order.qty };
    for (const f of getUpstreamFormFields(tpl)) {
      if (!Object.hasOwn(samples, f.name)) continue;
      const unit = f.unit || order.unit;
      fieldMap.set(f.name, { ...f, label: `${f.label} (${unit})`, sample: samples[f.name] });
    }
  }

  const weighInputsHtml = hasWeigh ? `<div class="trialInputs">
    ${field('模拟毛重 (kg)', `<input type="number" id="trGross" value="${order.gross}" oninput="updateTrialModal()">`)}
    ${field('模拟皮重 (kg)', `<input type="number" id="trTare" value="${order.tare}" oninput="updateTrialModal()">`)}
    ${field(`申报数量 (${order.unit})`, `<input type="number" step="any" id="trShip" value="${order.qty}" oninput="updateTrialModal()">`)}
  </div>
  <label class="amisCheck row" style="margin-bottom:8px"><input type="checkbox" id="trAlarm" onchange="updateTrialModal()"><span>模拟进场设备告警观测</span></label>` : '';

  const fieldInputsHtml = fieldMap.size ? `<div class="trialGate">${[...fieldMap.values()].map(f => {
    const id = 'trField_' + f.name;
    const isEnum = f.type === 'select' || f.type === 'radios';
    const ctrl = isEnum
      ? `<select id="${id}" onchange="updateTrialModal()">${(f.options || ['否', '是']).map(o => `<option value="${h(o)}">${h(o)}</option>`).join('')}</select>`
      : `<input type="number" step="any" id="${id}" value="${f.sample ?? 175}" oninput="updateTrialModal()">`;
    return field(h(`${f.nodeLabel ? f.nodeLabel + ' · ' : ''}${f.label}`), ctrl);
  }).join('')}</div>` : '';

  const pub = state.templates[state.templateKey];
  const cta = isTemplateDirty()
    ? confirmBtn(pub.version === 0 ? '发布首版 V1' : `发布新版本 V${pub.version + 1}`, 'openPublishModal()', 'Send')
    : publishedTemplateAction(tpl, getActiveProject());

  modal('预览试跑 · ' + h(tpl.name), `
    ${weighInputsHtml}
    ${fieldInputsHtml}
    <div id="trialResult"></div>
    <p class="hint">试跑直接运行当前草稿的 Flowable 路径与 LiteFlow 组件链，不生成业务单据也不占用收货额度。</p>`,
    btn('返回编辑', 'closeLayer()') + cta, true);
  updateTrialModal();
}

function updateTrialModal() {
  const tpl = getStudioDraft();
  const hasWeigh = getTemplateHardwareReqs(tpl).requiredCaps.includes('SCALE');
  const order = getOrderOrDefault(tpl.orderKey);
  const gross = hasWeigh ? Number($('trGross')?.value || 0) : 0;
  const tare = hasWeigh ? Number($('trTare')?.value || 0) : 0;
  const ship = hasWeigh ? Number($('trShip')?.value || 0) : order.qty;
  const alarm = Boolean($('trAlarm')?.checked);

  const fv = {};
  for (const el of document.querySelectorAll('[id^="trField_"]')) {
    const name = el.id.slice('trField_'.length);
    fv[name] = el.type === 'number' ? Number(el.value) : el.value;
  }

  const outEl = $('trialResult');
  if (!outEl) return;

  if (hasWeigh && (!(gross > 0) || !(ship > 0) || gross <= tare)) {
    outEl.innerHTML = '<p class="warning">请填写有效的模拟读数（毛重须大于皮重且申报量大于零）。</p>';
    return;
  }

  // Simulate Flowable path step-by-step
  const route = [];
  const start = tpl.flow.nodes.find(n => n.type === 'start');
  let cur = start ? findNextFlowTarget(tpl.flow, start.id, 'PASS', fv).target : null;
  let guard = 0;
  let calcResult = null;
  const visited = new Set();

  while (cur && cur.type !== 'end' && guard++ < 25) {
    if (visited.has(cur.id)) break;
    visited.add(cur.id);
    if (cur.type === 'approval') {
      route.push({ label: `${cur.label} (${cur.approver || '项目默认审批人'}审批)`, warn: true });
      cur = findNextFlowTarget(tpl.flow, cur.id, 'APPROVED', fv).target;
      continue;
    }
    if (cur.type === 'oa') {
      route.push({ label: `${cur.label} (外部 OA)`, warn: true });
      cur = findNextFlowTarget(tpl.flow, cur.id, 'APPROVED', fv).target;
      continue;
    }
    route.push({ label: cur.label, warn: false });
    let resCode = 'PASS';
    if (cur.chainId && tpl.chains[cur.chainId]) {
      const lf = executeLiteFlowChain(tpl.chains[cur.chainId], {
        orderKey: tpl.orderKey, gross, tare, ship, deviceAlarm: alarm, plateMatch: true, formValues: fv
      });
      resCode = lf.resultCode;
      if (resCode === 'INVALID_QUANTITY') {
        outEl.innerHTML = `<p class="warning">${h(lf.warnings.join('、'))}</p>`;
        return;
      }
      if (lf.hasComputedQty) calcResult = lf;
    }
    const nxt = findNextFlowTarget(tpl.flow, cur.id, resCode, fv);
    cur = nxt.target;
  }

  const calcBlock = calcResult ? `
    <div class="calcHead row between">
      <div><span>试算确定量</span><h2>${fmtQty(tpl.orderKey, calcResult.computedQty)}</h2></div>
      ${!hasWeigh ? tag('现场数量核算', 'sage') : calcResult.exceeded ? tag('偏差超限 · 触发审批', 'orange', true) : tag('容差校验通过', 'green', true)}
    </div>
    ${calcResult.calcSteps.map(r => pair(`${h(r.name)} · ${h(r.description)}`, `<b>${h(r.output)}</b>`)).join('')}
  ` : `<div class="softSmall">非称重计量模板：按所选节点顺序执行并归档，不生成结算草稿。</div>`;

  outEl.innerHTML = `${calcBlock}
    <div class="divider"></div>
    ${boxHead('动态执行路径')}
    <div class="row pathLine">${route.map(r => `<span class="${r.warn ? 'warnStep' : ''}">${h(r.label)}</span>`).join(ico('ChevronRight', 13))}</div>`;
}

function collectUsedPluginPins(tpl) {
  const pins = {};
  for (const n of tpl.flow.nodes) {
    const c = n.capabilityId ? getCapability(n.capabilityId) : null;
    if (c) pins[c.pluginId] = c.pluginVersion;
  }
  for (const ch of Object.values(tpl.chains || {})) {
    const addComp = cid => { const def = cid ? getCompDef(cid) : null; if (def) pins[def.pluginId] = def.pluginVersion; };
    for (const it of ch.items || []) {
      if (it.type === 'node') addComp(it.compId);
      else if (it.type === 'when') (it.children || []).forEach(c => addComp(c.compId));
      else if (it.type === 'if') { addComp(it.conditionCompId); addComp(it.trueCompId); addComp(it.falseCompId); }
    }
  }
  for (const pg of Object.values(tpl.pages || {})) {
    for (const b of allAmisBlocks(pg)) {
      if (b.pluginId) { const p = getPlugin(b.pluginId); if (p) pins[p.id] = p.version; }
    }
  }
  return pins;
}

function publishedTemplateAction(tpl, project) {
  if (!state.projects.length) {
    return confirmBtn('前往新建项目并选用此模板', `openProjectWithTemplate('${tpl.key}')`, 'HardHat');
  }
  if (project && getReceivingModesForTemplate(tpl.key, project.id).length) {
    return confirmBtn(`前往物料员端验证 V${tpl.version}`, `openNewJobModal('${tpl.key}', '${project.id}')`, 'Play');
  }
  const target = project || getActiveProject();
  return confirmBtn('前往项目选用配置', `closeLayer();setAdminTab('templates','${target.id}')`, 'Layers3');
}

function renderPublishTarget(tpl, project) {
  const preflight = evaluateTemplateGatewayMatrix(tpl, project?.id ?? null).map(row => `
    <div class="gwPreflightRow" data-matrix-gateway="${h(row.gatewayId)}" data-status="${row.status}">
      <strong>${h(row.name)}</strong>${gatewayCompatibilitySummary(row)}
    </div>`).join('');
  const modes = RECEIVING_MODES.filter(mode => templateMatchesMode(tpl, mode));
  const picker = project ? `<div class="publishModes">
    <h4>同步选用收货方式（可选）</h4>
    <div class="grantPickGrid">
      ${modes.map(mode => {
        const current = getTemplateForReceivingMode(mode.id, project.id);
        const bound = current?.key === tpl.key;
        const suffix = bound ? '（已选用）' : current ? `（替换 ${h(current.name)}）` : '';
        return `<label class="grantPickOpt"><input type="checkbox" name="pubBindModes" value="${mode.id}" ${bound ? 'checked disabled' : ''}><span>${h(mode.label)}${suffix}</span></label>`;
      }).join('')}
    </div>
  </div>` : '';
  return `<section class="gwPreflight" data-section="publish-gateway-preflight">
      <h4>发布前网关适配预检</h4>
      ${preflight}
    </section>
    ${picker}`;
}

function updatePublishTarget(projectId) {
  $('pubTarget').innerHTML = renderPublishTarget(getStudioDraft(), getProject(projectId));
}

function openPublishModal() {
  const key = state.templateKey;
  const tpl = getStudioDraft(key);
  const check = validateTemplateForPublish(tpl);
  if (!check.ok) return toast(check.msg);

  const pub = state.templates[key];
  const nextV = pub.version + 1;
  const pins = collectUsedPluginPins(tpl);
  const pinText = Object.entries(pins).map(([pid, ver]) => {
    const p = getPlugin(pid);
    return `${p ? p.name : pid} v${ver}${p?.official === false ? ' (非官方)' : ''}`;
  }).join('、') || '无外部插件依赖';

  const project = getActiveProject();
  const projectPicker = project ? field('目标项目（可选）', `<select id="pubProjectId" onchange="updatePublishTarget(this.value)">
      <option value="">仅发布到公司级业务模板库</option>
      ${renderProjectOptions(project.id)}
    </select>`) : '';
  modal(`发布业务模板 · ${h(tpl.name)} V${nextV}`, `
    <p class="publishOwnership">模板归属：公司级业务模板库（发布后可供全部项目选用）</p>
    ${pair('版本变化', pub.version === 0 ? '首版 V1' : `V${pub.version} → V${nextV}`)}
    ${pair('模板组成', templateComposition(tpl))}
    ${pair('锁定插件版本', h(pinText))}
    ${projectPicker}
    <div id="pubTarget">${renderPublishTarget(tpl, project)}</div>
    ${field('版本发布说明', `<input id="pubNote" value="${pub.version === 0 ? '首版发布' : '更新流程与规则参数'}">`)}
    <p class="hint">预检结果仅说明现场适配性。所有已选用此模板的项目将在新收货单中使用 V${nextV}，在途单据与历史单据保留原版本。</p>
    <div id="pubError" class="problem" role="alert"></div>`,
    cancel() + confirmBtn(`确认发布 V${nextV}`, 'publishTemplateNow()', 'Send'));
}

function publishTemplateNow() {
  const key = state.templateKey;
  const note = ($('pubNote')?.value || '').trim() || '常规发布';
  const project = getProject($('pubProjectId')?.value);
  const draft = getStudioDraft(key);
  const check = validateTemplateForPublish(draft);
  if (!check.ok) return toast(check.msg);
  const tpl = clone(draft);
  const pub = state.templates[key];
  const usedBy = getTemplateUsingProjects(key);
  if (usedBy.some(p => getReceivingModesForTemplate(key, p.id).some(mode => !templateMatchesMode(tpl, mode)))) {
    const message = '新版本与已选用的收货方式不兼容。请复制为新模板，或先解除原项目绑定。';
    if (!$('pubError')) return toast(message);
    $('pubError').textContent = message;
    $('pubError').scrollIntoView({ block: 'nearest' });
    return;
  }
  const { requiredCaps, optionalCaps } = getTemplateHardwareReqs(tpl);
  tpl.requiredCaps = requiredCaps;
  tpl.optionalCaps = optionalCaps;
  tpl.version = pub.version + 1;
  tpl.publishedAt = `${DAY} ${clockNow().slice(0, 5)}`;
  tpl.pluginPins = collectUsedPluginPins(tpl);
  tpl.history = [...(pub.history || []), { version: tpl.version, publishedAt: tpl.publishedAt, note }];
  state.templates[key] = tpl;
  delete state.drafts[key];
  state.undoMap[key] = { undo: [], redo: [] };
  if (project) {
    for (const input of $('pubTarget').querySelectorAll('input[name="pubBindModes"]:checked:not(:disabled)')) {
      const mode = RECEIVING_MODES.find(m => m.id === input.value);
      if (templateMatchesMode(tpl, mode)) project.receivingModeTemplates[mode.id] = key;
    }
  }
  state.matrixTemplateKey = key;
  persistState();
  render();
  const boundLabels = project && getReceivingModesForTemplate(key, project.id).map(m => m.label).join('、');
  const message = boundLabels ? `「${h(project.name)}」已选用此模板，适用于${h(boundLabels)}。`
    : '此模板已加入公司级业务模板库。各项目可按收货方式选用。';
  modal('发布成功', `
    <div class="publishedBox">
      <div class="pubCheck">${ico('CircleCheckBig', 40)}</div>
      <h3>${h(tpl.name)} V${tpl.version} 已发布</h3>
      <p class="sub">${message}</p>
    </div>`,
    btn('留在工作室', 'closeLayer()') + publishedTemplateAction(tpl, project));
}

function openLegacyMap() {
  modal('旧系统 53 类业务场景 → 业务模板映射', `
    <p class="sub">新平台取消 53 个硬编码业务类型，将有效场景拆解为可复用的插件与业务模板，无证据旧特例明确停用。</p>
    ${renderTable(['旧系统业务类型', '目标业务模板', '插件与组合方式'], LEGACY_53_MAP.map(r => `<tr><td><b>${h(r.legacy)}</b></td><td>${tag(r.target, r.target.includes('停用') ? 'gray' : 'blue')}</td><td>${h(r.how)}</td></tr>`))}`,
    confirmBtn('关闭', 'closeLayer()'), true);
}

// =========================================================================
// 6. CAPABILITY PLUGIN CENTER (JAR + Schema + 3-Layer Exports + Live Install)
// =========================================================================
function pluginCenterPage() {
  const installed = listInstalledPlugins();
  const available = getPluginsList().filter(p => !p.installed);

  const cards = installed.map(p => `
    <article class="card pluginCard">
      <div class="row between wrap">
        <div class="row">
          <span class="glyph ${p.official ? (p.tone || 'blue') : 'orange'}">${ico(p.icon || 'Plug', 19)}</span>
          <div>
            <h3>${h(p.name)}</h3>
            <div class="subSmall"><code>${h(p.jar)}</code> · 独立 Schema <code>${h(p.dbSchema)}</code></div>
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
        <div><small>专用前端 (${p.widgets.length})</small><div class="row wrap">${p.widgets.map(w => tag(w.name, 'green')).join('') || '<span class="muted">使用 AMIS</span>'}</div></div>
      </div>
      <div class="pluginFoot row between">
        <span class="subSmall">作者：${h(p.author)} · 安装于 ${h(p.installedAt)}</span>
        <button type="button" class="btn link" onclick="go('studio')">前往模板工作室选用 →</button>
      </div>
    </article>`).join('');

  return intro('能力插件中心',
    confirmBtn(`安装插件 JAR (${available.length})`, 'openInstallPluginModal()', 'PackagePlus'),
    tag('同进程 Java JAR · 单库独立 Schema', 'gray')) +
    `<div class="soft noticeBanner">
      <b>扩展边界</b>：所有业务插件均为同进程 Java JAR，共享本地事务并拥有独立数据库 Schema，禁止跨插件直查私表；平台允许安装非官方插件，清晰保留来源标识，业务风险由安装者承担。
    </div>
    <div class="pluginGrid">${cards}</div>`;
}

function openInstallPluginModal() {
  const available = getPluginsList().filter(p => !p.installed);
  if (!available.length) {
    return modal('安装插件 JAR', '<p>演示仓库中的全部插件 JAR 均已安装，可直接到模板工作室选用。</p>', confirmBtn('前往模板工作室', "go('studio')"));
  }
  const list = available.map(p => `
    <div class="installCard">
      <div class="row between wrap">
        <div><b>${h(p.name)}</b> <code class="subSmall">${h(p.jar)}</code></div>
        ${p.official ? tag('官方插件', 'blue', true) : tag('非官方插件', 'orange', true)}
      </div>
      <p class="sub">${h(p.summary)}</p>
      <div class="row wrap" style="margin:8px 0 10px">
        ${tag('Schema: ' + p.dbSchema, 'gray')}
        ${tag(`${p.capabilities.length} 能力 / ${p.components.length} 组件 / ${p.widgets.length} 专用前端`, 'blue')}
      </div>
      ${!p.official ? '<p class="warning" style="margin:6px 0 10px">风险提示：此 JAR 来自第三方作者，将在主进程 JVM 内运行。安装后平台保留非官方标识，业务正确性由安装者自担。</p>' : ''}
      <div class="row between"><span class="subSmall">作者：${h(p.author)}</span>${confirmBtn('确认安装 JAR', `installPluginNow('${p.id}')`, 'PackagePlus')}</div>
    </div>`).join('');
  modal('安装业务能力插件 (Java JAR)', list, cancel(), true);
}

function installPluginNow(pluginId) {
  const p = getPlugin(pluginId);
  if (!p) return;
  p.installed = true;
  p.installedAt = `${DAY} ${clockNow().slice(0, 5)}`;
  persistState();
  closeLayer();
  render();
  toast(`已安装 ${p.jar}，其能力、组件与前端部件已同步到模板工作室`);
}
