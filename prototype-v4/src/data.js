// Libra V4 — Multi-Project Supply-Chain Domain Model + 3-Engine Orchestration State (Day-0 Initial Boot)

const RECEIPT_STEPS = ['进场称重', '卸货验收', '出场称重', '数量认定'];
const RECEIVING_MODES = [
  { id: 'weighbridge_std', label: '地磅标准过磅', kind: 'weighing', requiredCaps: ['SCALE'], desc: '重车进场称毛重、现场卸货验收、空车回磅皮重并锁定确定量' },
  { id: 'weighbridge_inspect', label: '过磅加检收货', kind: 'weighing', requiredCaps: ['SCALE'], desc: '过磅流程叠加现场专项抽检与条件网关复核' },
  { id: 'weighbridge_direct', label: '地磅净重直收', kind: 'weighing', requiredCaps: ['SCALE'], desc: '双向过磅净重直算并核验随车批次吊牌或含水扣量' },
  { id: 'return_outbound', label: '离场复磅退租', kind: 'weighing', requiredCaps: ['SCALE'], desc: '装车清点、电子签认、离场复磅并签发电子出门条' },
  { id: 'manual_count', label: '非称重 · 人工点数验收', kind: 'non_weighing', requiredCaps: [], desc: '现场点数核单，按单件理重折算并双签确认' },
  { id: 'mobile_photo', label: '非称重 · 移动拍照直收', kind: 'non_weighing', requiredCaps: [], desc: '现场拍照、核实实收数量并签认锁量' }
];
const ALL_GRANTS = ['要货下单', '过磅收货', '异常审批', '主数据管理', '合同管理', '平台编排', '供应侧结算', '设备运维'];

const PROJECT_STATUS_META = {
  active: { label: '在建运行', tag: 'sage' },
  pilot: { label: '试点联调', tag: 'cobalt' },
  archived: { label: '已竣工归档', tag: '' }
};

const GATEWAY_STATUS_META = {
  online: { label: '在线', tag: 'sage' },
  pilot: { label: '试运行', tag: 'cobalt' },
  offline: { label: '离线', tag: 'rust' }
};

const FIELD_DEVICE_PROTOCOLS = {
  '称重仪表': 'RS-485',
  '车牌识别': 'TCP / SDK',
  '监控枪机': 'RTSP',
  '执法记录仪': 'MQTT'
};

function createGateway({ id, projectId, station, host, name, hasBarrier = false, status = 'online', version = 'Rust v1.4.2',
  latencyMs = status === 'offline' ? null : 19, uptimeDays = 0, lastHeartbeat = status === 'offline' ? '暂无' : '刚刚' }) {
  return {
    id, projectId, station, name: name || `${station}边缘网关`, host, version, status, hasBarrier,
    latencyMs, uptimeDays, offlineQueue: 0, lastHeartbeat, tlsMode: '双向证书 mTLS'
  };
}

function createFieldDevice(gateway, { id, name, type, endpoint, status = '在线', detail }) {
  return {
    id, gatewayId: gateway.id, projectId: gateway.projectId, station: gateway.station,
    name, type, protocol: FIELD_DEVICE_PROTOCOLS[type], endpoint, status, detail
  };
}

function createInitialState() {
  return {
    // Instance bootstrap identity (single-tenant independent deployment on Day 0)
    companyName: '',
    companyInitialized: false,
    ssoEnabled: false,
    onboardingDismissed: false,
    setupStep: 1,            // 1: Company name, 2: Admin account & password
    setupDraft: {
      companyName: '',
      ssoEnabled: false,
      adminName: '系统管理员',
      adminAccount: 'admin',
      password: '',
      confirmPassword: ''
    },
    setupCompletedBanner: false,

    screen: 'setup',         // 'setup' | 'login' | 'clerk' | 'admin'
    loginTab: 'password',    // 'password' | 'sso'
    account: '',
    userName: '',
    userSysRole: '',
    currentProjectId: null,
    activeGatewayId: 'MOBILE_NONE',
    adminProjectScope: 'all',
    project: '',
    station: '',
    role: null,              // 'clerk' | 'admin'

    // Domain 0: Engineering Projects (empty on initial startup)
    projects: [],
    projectStatusFilter: 'all',

    // Clerk workspace state
    clerkTab: 'workbench',
    orderFilter: 'all',
    orderSearch: '',
    expandedOrderId: null,
    activeReceiptId: null,
    camView: 'dual',
    clerkSheet: null,

    // Admin workspace state
    adminTab: 'projects',
    adminSearch: '',
    gatewayStatusFilter: 'all',
    collapsedGatewayIds: {},

    // Company library and studio editing state live independently of projects.
    templates: {},
    plugins: clone(INITIAL_PLUGINS),
    drafts: {},
    undoMap: {},
    customOps: [],
    customFields: [],
    templateKey: null,
    matrixTemplateKey: null,
    studioView: 'flowable',
    studioFull: false,
    flowCompact: false,
    flowZoom: 1,
    paletteQuery: '',
    chainPaletteQuery: '',
    amisPaletteQuery: '',
    selectedFlowNodeId: null,
    connectFromNodeId: null,
    selectedChainId: null,
    selectedChainItemUid: null,
    lfSim: { gross: null, tare: null, ship: null, deviceAlarm: false, plateMatch: true, lprState: 'ONLINE' },
    lfSimResult: null,
    selectedPageId: null,
    selectedAmisBlockUid: null,
    amisViewport: 'pc',
    amisPreviewMode: false,
    amisLeftTab: 'components',
    amisCompTab: 'system',
    amisRightTab: 'props',
    amisCollapsed: {},
    amisSlots: {},
    amisCanvasFull: false,
    amisPreviewValues: {},

    // Domain 1-7: All business master data & ledgers start empty on Day 0
    suppliers: [],
    materials: [],
    contracts: [],
    orders: [],
    receipts: [],
    settlements: [],
    gateways: [],
    devices: [],

    // Domain 8: Members — created during the first-boot setup wizard
    members: []
  };
}

let state = createInitialState();

// --- Project Context & Scoped Lookups ---
function getProject(id) {
  if (!id) return null;
  return state.projects.find(p => p.id === id) || null;
}
function getActiveProject() {
  return getProject(state.currentProjectId) || state.projects[0] || null;
}
function getCurrentMember() {
  return state.members.find(m => m.account === state.account)
    || state.members.find(m => m.name === state.userName)
    || state.members[0] || null;
}
function getAuthorizedProjects() {
  const m = getCurrentMember();
  if (!state.projects.length) return [];
  if (!m || m.sysRole === '管理员' || (m.projectIds || []).includes('ALL')) {
    return state.projects;
  }
  return state.projects.filter(p => (m.projectIds || []).includes(p.id));
}
function getDefaultApprover(projectId = state.currentProjectId) {
  const prj = getProject(projectId);
  if (prj?.approver && state.members.some(m => m.name === prj.approver)) return prj.approver;
  const grantApprover = state.members.find(m => m.sysRole !== '管理员' && (m.grants || []).includes('异常审批'));
  if (grantApprover) return grantApprover.name;
  const firstMember = state.members.find(m => m.sysRole !== '管理员');
  return firstMember?.name || state.members[0]?.name || '系统管理员';
}
function getProjectContracts(scope = state.currentProjectId) {
  if (scope === 'all') return state.contracts;
  if (!scope) return [];
  return state.contracts.filter(c => c.projectId === scope);
}
function getProjectOrders(scope = state.currentProjectId) {
  if (scope === 'all') return state.orders;
  if (!scope) return [];
  return state.orders.filter(o => o.projectId === scope);
}
function getProjectReceipts(scope = state.currentProjectId) {
  if (scope === 'all') return state.receipts;
  if (!scope) return [];
  return state.receipts.filter(r => r.projectId === scope);
}
function isReceiptDone(rec) {
  if (!rec) return false;
  if (rec.lockedQty != null) return true;
  const tpl = getReceiptTemplate(rec);
  const steps = tpl ? getWorkbenchSteps(tpl) : [];
  return steps.length > 0 ? rec.step >= steps.length : rec.step >= 4;
}
function getActiveReceipts(scope = state.currentProjectId) {
  return getProjectReceipts(scope).filter(r => !isReceiptDone(r));
}
function getInitialReceipt(projectId) {
  if (!projectId) return null;
  return getActiveReceipts(projectId)[0] || getProjectReceipts(projectId)[0] || null;
}
function resetClerkWorkbench(projectId) {
  state.clerkTab = 'workbench';
  state.clerkSheet = null;
  state.activeReceiptId = getInitialReceipt(projectId)?.id ?? null;
  state.orderFilter = 'all';
  state.orderSearch = '';
  state.expandedOrderId = null;
  state.camView = 'dual';
}
function getProjectSettlements(scope = state.currentProjectId) {
  if (scope === 'all') return state.settlements;
  if (!scope) return [];
  return state.settlements.filter(b => b.projectId === scope);
}
function getProjectGateways(scope = 'all') {
  if (scope === 'all') return state.gateways;
  if (!scope) return [];
  return state.gateways.filter(gw => gw.projectId === scope);
}
function getGateway(id) {
  return state.gateways.find(gw => gw.id === id) || null;
}
function getGatewayDevices(gatewayId) {
  return state.devices.filter(d => d.gatewayId === gatewayId);
}
function physicalGatewayCapabilities(gw, devices) {
  const mounted = type => devices.filter(d => d.type === type);
  const online = d => gw.status !== 'offline' && d.status === '在线';
  const status = list => !list.length ? 'UNCONFIGURED' : list.some(online) ? 'ONLINE' : 'OFFLINE';
  const cameras = mounted('监控枪机');
  return {
    gatewayId: gw.id, station: gw.station, isMobile: false,
    SCALE: status(mounted('称重仪表')), LPR: status(mounted('车牌识别')),
    CAMERA: status(cameras), cameraChannels: cameras.filter(online).length,
    BARRIER: !gw.hasBarrier ? 'UNCONFIGURED' : gw.status === 'offline' ? 'OFFLINE' : 'ONLINE'
  };
}
function getGatewayCapabilities(gatewayId = state.activeGatewayId) {
  const gw = getGateway(gatewayId);
  if (gw) return physicalGatewayCapabilities(gw, getGatewayDevices(gw.id));
  const isMobile = gatewayId === 'MOBILE_NONE';
  return {
    gatewayId: gatewayId || 'MOBILE_NONE', isMobile, station: isMobile ? '无网关 · 移动现场模式' : '未接入网关',
    SCALE: 'UNCONFIGURED', LPR: 'UNCONFIGURED', CAMERA: 'UNCONFIGURED', cameraChannels: 0, BARRIER: 'UNCONFIGURED'
  };
}
function toggleDeviceFault(deviceId) {
  const device = state.devices.find(d => d.id === deviceId);
  if (!device) return toast('未找到现场设备');
  device.status = device.status === '在线' ? '离线故障' : '在线';
  const caps = getGatewayCapabilities(device.gatewayId);
  const key = { '称重仪表': 'SCALE', '车牌识别': 'LPR', '监控枪机': 'CAMERA' }[device.type];
  const impact = key ? `${key}=${caps[key]}` + (key === 'CAMERA' ? ` · ${caps.cameraChannels} 路在线` : '') : '不影响过磅能力';
  const guard = key && caps[key] === 'OFFLINE' ? '，过磅提交将触发故障审计拦截' :
    key === 'CAMERA' && caps.cameraChannels === 1 ? '，过磅改为单路抓拍' : '';
  render();
  toast(`已模拟 ${device.id} ${device.status}（${impact}）${guard}`);
}
function toggleGatewayOnline(gwId) {
  const gw = getGateway(gwId);
  if (!gw) return;
  if (gw.status === 'offline') {
    gw.status = 'online';
    gw.latencyMs = 15 + Math.floor(Math.random() * 12);
    gw.lastHeartbeat = '刚刚';
    for (const d of getGatewayDevices(gw.id)) {
      if (d.status === '待联调') d.status = '在线';
    }
    render();
    toast(`${gw.id} 已恢复在线连接（延迟 ${gw.latencyMs}ms）`);
  } else {
    gw.status = 'offline';
    gw.latencyMs = null;
    gw.lastHeartbeat = '已断开';
    render();
    toast(`已模拟网关 ${gw.id} 离线，关联设备将按离线故障态拦截`);
  }
}
function switchClerkGateway(gatewayId) {
  if (gatewayId !== 'MOBILE_NONE' && getGateway(gatewayId)?.projectId !== state.currentProjectId) {
    return toast('请选择当前项目的现场网关');
  }
  state.activeGatewayId = gatewayId;
  state.camView = 'dual';
  const caps = getGatewayCapabilities(gatewayId);
  render();
  toast(`已切换至${caps.station}${caps.isMobile ? '' : `（${gatewayId}）`}`);
}
function getProjectDevices(scope = state.currentProjectId) {
  if (scope === 'all') return state.devices;
  if (!scope) return [];
  return state.devices.filter(d => d.projectId === scope);
}
function getProjectMemberCount(projectId) {
  if (!getProject(projectId)) return 0;
  return state.members.filter(m => m.sysRole === '管理员' || (m.projectIds || []).includes('ALL') || (m.projectIds || []).includes(projectId)).length;
}
function getPublishedTemplates() {
  return Object.values(state.templates).filter(t => t.version > 0);
}
function getTemplateUsingProjects(tplKey) {
  if (!(state.templates[tplKey]?.version > 0)) return [];
  return state.projects.filter(p => Object.values(p.receivingModeTemplates || {}).includes(tplKey));
}
function getProjectBoundTemplateCount(projectId = state.currentProjectId) {
  const keys = Object.values(getProjectReceivingModeTemplates(projectId));
  return new Set(keys.filter(key => state.templates[key]?.version > 0)).size;
}
function templateMatchesMode(tpl, mode) {
  return Boolean(tpl && mode) &&
    (mode.kind === 'weighing') === getTemplateHardwareReqs(tpl).requiredCaps.includes('SCALE');
}
function getCompatibleTemplates(mode) {
  return getPublishedTemplates().filter(t => templateMatchesMode(t, mode));
}
function renderModeTemplateOptions(templates, selectedKey = '') {
  const placeholder = templates.length ? '暂不选用' : '暂无兼容的已发布模板';
  return `<option value="">${placeholder}</option>` + templates.map(t =>
    `<option value="${h(t.key)}"${t.key === selectedKey ? ' selected' : ''}>${h(t.name)} V${t.version}</option>`
  ).join('');
}

function getSupplier(id) { return state.suppliers.find(s => s.id === id) || null; }
function getMaterial(id) { return state.materials.find(m => m.id === id) || null; }
function getContract(id) { return state.contracts.find(c => c.id === id) || null; }
function getOrder(id) { return state.orders.find(o => o.id === id) || null; }
function getStudioTemplate(key) {
  return (state.templates && state.templates[key]) || Object.values(state.templates || {})[0] || null;
}
function getReceivingMode(modeId) {
  return RECEIVING_MODES.find(mode => mode.id === modeId) || RECEIVING_MODES[0];
}
function defaultReceivingModes(modeId, projectId = state.currentProjectId) {
  const kind = getReceivingMode(modeId).kind;
  const bound = getBoundReceivingModes(projectId, kind).map(m => m.id);
  if (bound.length) return bound.includes(modeId) ? bound : [modeId, ...bound];
  return [modeId];
}
function getProjectReceivingModeTemplates(projectId = state.currentProjectId) {
  return getProject(projectId)?.receivingModeTemplates || {};
}
function getTemplateForReceivingMode(modeId, projectId = state.currentProjectId) {
  const key = getProjectReceivingModeTemplates(projectId)[modeId];
  const tpl = key && state.templates[key];
  return tpl?.version > 0 ? tpl : null;
}
function getBoundReceivingModes(projectId = state.currentProjectId, kind = null) {
  if (!projectId) return [];
  return RECEIVING_MODES.filter(mode => {
    if (kind && mode.kind !== kind) return false;
    return Boolean(getTemplateForReceivingMode(mode.id, projectId));
  });
}
function getReceivingModesForTemplate(tplKey, projectId = state.currentProjectId) {
  if (!(state.templates[tplKey]?.version > 0)) return [];
  const bindings = getProjectReceivingModeTemplates(projectId);
  return RECEIVING_MODES.filter(mode => bindings[mode.id] === tplKey);
}
function setProjectReceivingModeTemplate(modeId, tplKey, projectId = state.currentProjectId) {
  const project = getProject(projectId);
  const mode = RECEIVING_MODES.find(m => m.id === modeId);
  if (!project || !mode) return;
  const tpl = state.templates[tplKey];
  if (tplKey && !(tpl?.version > 0)) return toast('仅已发布的业务模板可绑定至收货方式');
  if (tplKey && !templateMatchesMode(tpl, mode)) return toast('请为该收货方式选择匹配的称重或非称重模板');
  if (tplKey) project.receivingModeTemplates[modeId] = tplKey;
  else delete project.receivingModeTemplates[modeId];
  render();
  toast(tplKey ? `已将「${mode.label}」关联至业务模板「${tpl.name} V${tpl.version}」` : `已解除「${mode.label}」的模板绑定`);
}
function getOrderTemplate(ord) {
  if (!ord) return null;
  return getTemplateForReceivingMode(ord.receivingMode || 'weighbridge_std', ord.projectId || state.currentProjectId);
}
function getReceiptById(id) { return state.receipts.find(r => r.id === id) || null; }
function getOrderActiveReceipts(orderId) { return state.receipts.filter(r => r.orderId === orderId && !isReceiptDone(r)); }
function getOrderReceipts(orderId) { return state.receipts.filter(r => r.orderId === orderId); }
function getSupplierContractCount(supplierId) { return state.contracts.filter(c => c.supplierId === supplierId).length; }
function getSupplierProjectCount(supplierId) {
  return new Set(state.contracts.filter(c => c.supplierId === supplierId).map(c => c.projectId)).size;
}
function getContractRemaining(contract) { return contract ? Math.max(0, contract.totalQuota - contract.usedQuota) : 0; }
function getOrderRemaining(order) { return order ? Math.max(0, order.plannedQty - order.receivedQty) : 0; }

function stepExecution(stepIndex, node, caps, degradeMode, resultCode, at = clockNow()) {
  return {
    stepIndex, nodeId: node.id, nodeLabel: node.label, gatewayId: caps.gatewayId, station: caps.station,
    capabilitySnapshot: { ...caps }, degradeMode, resultCode, at
  };
}

function calcReceipt(rec) {
  const ord = getOrder(rec.orderId);
  const mat = ord ? getMaterial(ord.materialId) : null;
  const ctr = ord ? getContract(ord.contractId) : null;
  const mobile = getReceivingMode(rec.receivingMode || ord?.receivingMode).kind === 'non_weighing';
  const net = mobile ? 0 : Math.max(0, rec.gross - rec.tare);
  const density = mat ? mat.density : 1000;
  const tol = ctr ? ctr.tolerancePct : (mat ? mat.tolerancePct : 2.0);
  const measurement = mobile && calculateMobileQuantity(rec.formValues, rec.declared, density, rec.deduct);
  const weighedQty = mobile ? measurement.qty : (density > 0 ? net / density : 0);
  const finalQty = mobile ? measurement.finalQty : Math.max(0, Math.min(weighedQty, rec.declared) - (Number(rec.deduct) || 0));
  const diffPct = rec.declared > 0 ? Math.abs(weighedQty - rec.declared) / rec.declared * 100 : 0;
  const overTol = diffPct > tol;
  return { net, weighedQty, finalQty, diffPct, tol, overTol, mat, ctr, ord };
}

// Only site operations are scoped to the active project.
function switchActiveProject(projectId, { silent = false } = {}) {
  const target = state.projects.find(p => p.id === projectId);
  if (!target) return;
  if (state.screen === 'clerk' && !getAuthorizedProjects().some(p => p.id === projectId)) return;

  state.currentProjectId = target.id;
  state.activeGatewayId = getProjectGateways(target.id)[0]?.id || 'MOBILE_NONE';
  state.project = target.name;
  state.station = target.station || '未配置物理磅房';

  resetClerkWorkbench(target.id);

  render();
  if (!silent) toast(`已切换当前项目：${target.name}`);
}

function setAdminProjectScope(scope) {
  state.adminProjectScope = scope;
  render();
}

function enterProjectContext(projectId, nextTarget) {
  return openProjectContext(projectId, nextTarget);
}

function openProjectContext(projectId, nextTarget = 'contracts') {
  const prj = state.projects.find(p => p.id === projectId);
  if (!prj) return;
  if (nextTarget === 'clerk') {
    if (!getAuthorizedProjects().some(p => p.id === projectId)) return toast('未获该项目授权');
    state.role = 'clerk';
    state.screen = 'clerk';
    switchActiveProject(projectId, { silent: true });
    toast(`已进入「${prj.name}」物料员工作端`);
    return;
  }
  state.screen = 'admin';
  state.role = 'admin';
  setAdminTab(nextTarget, projectId);
  toast(`已定位至「${prj.name}」`);
}

// --- Brand Mark & Precision Calibration Ruler SVG ---
function brandMark(size = 24) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="24" height="24" rx="4" fill="#0D4F8B"/>
    <path d="M8 8v12h12" stroke="#FAFBFC" stroke-width="2.6" stroke-linecap="square"/>
    <rect x="13" y="10" width="7" height="2.4" fill="#9BC4EB"/>
    <rect x="13" y="14.5" width="4.5" height="2.4" fill="#FAFBFC"/>
  </svg>`;
}

function calibrationRulerSvg(tickCount = 48) {
  let ticks = '';
  for (let i = 0; i <= tickCount; i++) {
    const x = (i / tickCount) * 480;
    const major = i % 8 === 0;
    const mid = i % 4 === 0 && !major;
    const hTick = major ? 12 : (mid ? 7 : 4);
    const stroke = major ? '#0D4F8B' : '#7E91A6';
    const op = major ? 0.55 : (mid ? 0.38 : 0.22);
    ticks += `<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${hTick}" stroke="${stroke}" stroke-opacity="${op}" stroke-width="1"/>`;
  }
  return `<svg class="calRuler" viewBox="0 0 480 14" preserveAspectRatio="none" aria-hidden="true">${ticks}</svg>`;
}

function weighCurveSvg() {
  const pts = [18, 22, 34, 48, 63, 74, 83, 89, 93, 95, 94.8, 95, 95, 95, 95, 95, 95, 95, 95];
  const poly = pts.map((v, i) => `${(i * 22).toFixed(1)},${(58 - v * 0.5).toFixed(1)}`).join(' ');
  return `<svg class="wCurve" viewBox="0 0 400 62" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="metroFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0D4F8B" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#0D4F8B" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <line x1="0" y1="10.5" x2="400" y2="10.5" stroke="#B6CEE4" stroke-dasharray="3 3" stroke-width="1"/>
    <line x1="0" y1="32" x2="400" y2="32" stroke="#DCE3EC" stroke-width="1"/>
    <line x1="0" y1="54" x2="400" y2="54" stroke="#DCE3EC" stroke-width="1"/>
    <polygon points="0,62 ${poly} 396,62" fill="url(#metroFill)"/>
    <polyline points="${poly}" fill="none" stroke="#0D4F8B" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="396" cy="10.5" r="4" fill="#127053"/>
  </svg>`;
}

// --- First-Boot Setup Wizard & Auth Actions ---
function updateSetupDraft(key, val) {
  state.setupDraft[key] = val;
  if (key === 'password' || key === 'confirmPassword') {
    const errEl = $('setupPwdErr');
    if (errEl) errEl.textContent = '';
    $('setupAdminPwd2')?.setCustomValidity('');
  }
}

function togglePwdVisibility(btnEl, inputId) {
  const input = $(inputId);
  if (!input) return;
  const showing = input.type === 'text';
  input.type = showing ? 'password' : 'text';
  btnEl.setAttribute('aria-pressed', String(!showing));
  btnEl.setAttribute('aria-label', showing ? '显示密码' : '隐藏密码');
  btnEl.textContent = showing ? '显示' : '隐藏';
}

function goSetupStep(step) {
  state.setupStep = step;
  render();
  const focusId = step === 1 ? 'setupCompanyName' : 'setupAdminPwd';
  setTimeout(() => $(focusId)?.focus({ preventScroll: true }), 20);
}

function submitSetupStep1(e) {
  if (e) e.preventDefault();
  const nameInput = $('setupCompanyName');
  if (nameInput) nameInput.value = nameInput.value.trim();
  const form = $('setupStep1Form');
  if (form && !form.reportValidity()) return;
  state.setupDraft.companyName = nameInput ? nameInput.value : state.setupDraft.companyName.trim();
  state.setupDraft.ssoEnabled = Boolean($('setupSsoCheck')?.checked);
  if (!state.setupDraft.companyName) return toast('请输入企业名称');
  goSetupStep(2);
}

function submitSetupStep2(e) {
  if (e) e.preventDefault();
  const nameInp = $('setupAdminName');
  const accInp = $('setupAdminAccount');
  const pwdInp = $('setupAdminPwd');
  const pwd2Inp = $('setupAdminPwd2');
  const errEl = $('setupPwdErr');
  if (nameInp) nameInp.value = nameInp.value.trim();
  if (accInp) accInp.value = accInp.value.trim().toLowerCase();
  if (pwd2Inp) pwd2Inp.setCustomValidity('');

  const form = $('setupStep2Form');
  if (form && !form.reportValidity()) return;

  const adminName = nameInp?.value || state.setupDraft.adminName.trim() || '系统管理员';
  const adminAccount = accInp?.value || state.setupDraft.adminAccount.trim().toLowerCase() || 'admin';
  const password = pwdInp ? pwdInp.value : state.setupDraft.password;
  const confirmPassword = pwd2Inp ? pwd2Inp.value : state.setupDraft.confirmPassword;

  if (!/^[a-z0-9._-]+$/i.test(adminAccount)) {
    if (errEl) errEl.textContent = '管理员账号仅支持字母、数字、点、下划线或连字符';
    accInp?.focus();
    return;
  }
  if (!password || password.length < 8) {
    if (errEl) errEl.textContent = '管理员密码长度不能少于 8 位';
    pwdInp?.focus();
    return;
  }
  if (password !== confirmPassword) {
    if (errEl) errEl.textContent = '两次输入的管理员密码不一致，请重新确认';
    if (pwd2Inp) {
      pwd2Inp.setCustomValidity('两次输入的密码不一致');
      pwd2Inp.focus();
    }
    return;
  }

  state.companyName = state.setupDraft.companyName.trim();
  state.companyInitialized = true;
  state.ssoEnabled = Boolean(state.setupDraft.ssoEnabled);
  state.members = [
    {
      id: 'U-01',
      name: adminName,
      account: adminAccount,
      password,
      type: 'admin',
      sysRole: '管理员',
      loginMode: '初始本地管理员',
      projectIds: ['ALL'],
      grants: ['全部能力与实例管理']
    }
  ];
  state.account = adminAccount;
  state.setupDraft.password = '';
  state.setupDraft.confirmPassword = '';
  state.setupCompletedBanner = true;
  state.loginTab = 'password';
  state.screen = 'login';
  render();
  setTimeout(() => $('inpPwd')?.focus({ preventScroll: true }), 20);
  toast(`实例「${state.companyName}」初始化完成，请使用刚设置的管理员密码登录`);
}

function setLoginTab(tab) { state.loginTab = tab; render(); }

function quickFillLogin(acc) {
  state.account = acc;
  if (state.loginTab !== 'password') setLoginTab('password');
  const input = document.getElementById('inpAccount');
  if (input) input.value = acc;
  const pwd = document.getElementById('inpPwd');
  if (pwd) {
    pwd.value = '';
    pwd.focus();
  }
}

function resolveMemberByAccount(accountStr) {
  const account = String(accountStr ?? '').trim().toLowerCase();
  if (!account) return null;
  const prefix = account.split('@')[0];
  return state.members.find(m =>
    m.account.toLowerCase() === account
    || m.account.toLowerCase() === prefix
    || m.name.toLowerCase() === account
  ) || null;
}

function loginWithAccount(account, password = '', { skipPassword = false } = {}) {
  const member = resolveMemberByAccount(account);
  if (!member) {
    toast(`未找到账号「${String(account ?? '').trim() || '空'}」，请确认账号或由管理员在「成员授权」中创建`);
    return false;
  }
  if (!skipPassword && member.password != null) {
    if (!password) {
      toast('请输入登录密码');
      $('inpPwd')?.focus();
      return false;
    }
    if (password !== member.password) {
      toast('账号或密码错误，请核对后重新输入');
      const pwd = $('inpPwd');
      if (pwd) { pwd.focus(); pwd.select(); }
      return false;
    }
  }
  const isAdmin = member.sysRole === '管理员';
  state.account = member.account;
  state.userName = member.name;
  state.userSysRole = member.sysRole;
  state.role = isAdmin ? 'admin' : 'clerk';
  state.screen = state.role;
  state.setupCompletedBanner = false;
  state.clerkSheet = null;
  state.studioFull = false;
  if (isAdmin) {
    state.projectStatusFilter = 'all';
    setAdminTab('projects');
  } else {
    const authPrjs = getAuthorizedProjects();
    if (authPrjs.length) {
      switchActiveProject(authPrjs[0].id, { silent: true });
    } else {
      state.currentProjectId = null;
      state.activeGatewayId = 'MOBILE_NONE';
      resetClerkWorkbench(null);
      render();
    }
  }
  toast(`欢迎 ${member.name}，已进入${isAdmin ? '管理员控制台' : '物料员工作端'}`);
  return true;
}

function submitLogin(e) {
  if (e) e.preventDefault();
  const input = document.getElementById('inpAccount');
  const pwdInput = document.getElementById('inpPwd');
  const acc = input && (e || input.value !== input.defaultValue) ? input.value : state.account;
  const pwd = pwdInput ? pwdInput.value : '';
  loginWithAccount(acc, pwd);
}

function loginSso(accountOverride = '') {
  if (accountOverride) return loginWithAccount(accountOverride, '', { skipPassword: true });
  const ssoMember = state.members.find(m => m.loginMode === '企业单点登录') || state.members.find(m => m.sysRole === '管理员');
  if (!ssoMember) return toast('尚未配置可登录的企业身份账号');
  loginWithAccount(ssoMember.account, '', { skipPassword: true });
}

function enterRole(role) {
  state.role = role;
  state.screen = role;
  state.clerkSheet = null;
  state.studioFull = false;
  if (role === 'clerk') {
    const authPrjs = getAuthorizedProjects();
    if (!authPrjs.length) {
      state.currentProjectId = null;
      state.activeGatewayId = 'MOBILE_NONE';
      resetClerkWorkbench(null);
      render();
      return toast('当前尚无可用工程项目，请先新建项目');
    }
    if (!authPrjs.some(p => p.id === state.currentProjectId)) {
      switchActiveProject(authPrjs[0].id, { silent: true });
    } else {
      resetClerkWorkbench(state.currentProjectId);
      render();
    }
    toast(`已进入物料员工作端（${getActiveProject()?.shortName || ''}）`);
  } else {
    render();
    toast('已进入管理员控制台');
  }
}

function logoutApp() {
  state.role = null;
  state.screen = 'login';
  state.clerkSheet = null;
  state.studioFull = false;
  render();
  toast('已安全退出登录');
}

// --- Material Clerk: Project-Scoped Orders & Immersive Single-Page Receiving ---
function setClerkTab(tab) {
  state.clerkTab = 'workbench';
  setClerkSheet(tab === 'orders' ? 'orders' : null);
}

function setOrderFilter(f) { state.orderFilter = f; refreshOrderLedger(); }
function setOrderSearch(v) { state.orderSearch = v; refreshOrderLedger(); }
function toggleOrderExpand(id) {
  state.expandedOrderId = state.expandedOrderId === id ? null : id;
  refreshOrderLedger(true);
}

function renderReceivingModeOptions(selectedId = '', allowed = null, projectId = state.currentProjectId) {
  const list = RECEIVING_MODES.filter(mode => !allowed || allowed.includes(mode.id));
  return list.map(mode => {
    const bound = getTemplateForReceivingMode(mode.id, projectId);
    const suffix = bound ? '' : '（未绑定已发布模板）';
    return `<option value="${mode.id}"${mode.id === selectedId ? ' selected' : ''}${bound ? '' : ' disabled'}>${h(mode.label + suffix)}</option>`;
  }).join('');
}

function getAllowedReceivingModes(ord) {
  if (!ord) return [];
  const prjId = ord.projectId || state.currentProjectId;
  const modeId = ord.receivingMode || 'weighbridge_std';
  const raw = ord.allowedReceivingModes?.length ? ord.allowedReceivingModes : defaultReceivingModes(modeId, prjId);
  return RECEIVING_MODES
    .filter(mode => (mode.id === modeId || raw.includes(mode.id)) && getTemplateForReceivingMode(mode.id, prjId))
    .map(mode => mode.id);
}

function validateModalForm(formId) {
  const form = $(formId);
  if (!form) return true;
  for (const input of form.querySelectorAll('input[required], textarea[required]')) {
    if (typeof input.value === 'string') input.value = input.value.trim();
  }
  return form.reportValidity();
}

function openNewOrderModal() {
  const prj = getActiveProject();
  if (!prj) return toast('请先创建工程项目');
  const activeContracts = getProjectContracts(prj.id).filter(c => c.status === 'active' && getContractRemaining(c) > 0);
  if (!activeContracts.length) {
    toast(`当前项目「${prj.shortName}」尚无可用生效供货合同，请先在管理台「供货合同」中登记`);
    return;
  }
  const boundModes = getBoundReceivingModes(prj.id);
  if (!boundModes.length) {
    toast(`当前项目「${prj.shortName}」尚未为任何收货方式绑定已发布模板，请先在「业务模板」中发布并绑定`);
    return;
  }
  const first = activeContracts[0];
  const firstMat = getMaterial(first.materialId);
  const defaultModeId = boundModes[0].id;
  const options = activeContracts.map(c => {
    const sup = getSupplier(c.supplierId);
    const mat = getMaterial(c.materialId);
    return `<option value="${c.id}">${c.id} | ${h(sup.shortName)} | ${h(mat.name)} (余量 ${fmt(getContractRemaining(c), mat.precision)} ${mat.unit})</option>`;
  }).join('');

  openModal(`新建要货订单 · ${prj.shortName}`,
    `<form id="orderForm" onsubmit="event.preventDefault(); confirmCreateOrder()">
    <p class="mLead">当前项目：<b>${h(prj.name)}</b>（${h(prj.code)}）。要货订单仅关联本项目生效供货合同，系统自动校验合同剩余额度。</p>
    <div class="fGroup">
      <label for="noContract">关联本项目供货合同</label>
      <select id="noContract" onchange="syncOrderContractMeta()">${options}</select>
    </div>
    <div id="noContractMeta" class="metaStrip">
      <div><span>供应商</span><b>${h(getSupplier(first.supplierId).name)}</b></div>
      <div><span>约定物料</span><b>${h(firstMat.name)}</b></div>
      <div><span>合同剩余额度</span><b>${fmt(getContractRemaining(first), firstMat.precision)} ${firstMat.unit}</b></div>
    </div>
    <div class="fGroup">
      <label for="noReceivingMode">默认收货方式</label>
      <select id="noReceivingMode" onchange="syncOrderReceivingModeMeta()">${renderReceivingModeOptions(defaultModeId, null, prj.id)}</select>
      <div id="noModeTplHint" class="cellSub"></div>
    </div>
    <details class="softSmall" id="noAllowedModes" onchange="this.dataset.custom='true'">
      <summary>允许使用的收货方式（仅已绑定发布模板的方式可选）</summary>
      <div class="fGrid2" style="margin-top:10px">
        ${RECEIVING_MODES.map(mode => {
          const bound = Boolean(getTemplateForReceivingMode(mode.id, prj.id));
          return `<label class="row">
            <input type="checkbox" name="allowedReceivingModes" value="${mode.id}" ${bound ? '' : 'disabled'}>${h(mode.label)}${bound ? '' : '（未绑定）'}
          </label>`;
        }).join('')}
      </div>
    </details>
    <div class="fGrid2">
      <div class="fGroup">
        <label for="noQty">本次要货数量 (<span id="noUnit">${h(firstMat.unit)}</span>)</label>
        <input id="noQty" type="number" step="any" required placeholder="输入本次要货数量" min="0.001">
      </div>
      <div class="fGroup">
        <label for="noDate">计划到货日期</label>
        <input id="noDate" type="date" value="${TODAY}">
      </div>
    </div>
    <div class="fGroup">
      <label for="noSite">施工使用部位</label>
      <input id="noSite" required placeholder="例如：1 号楼地下室底板 A 区">
    </div>
    <div class="fGroup">
      <label for="noNotes">现场收货备注（选填）</label>
      <input id="noNotes" placeholder="例如：泵送方式、随车资料或卸料要求">
    </div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="orderForm" class="btn primary">创建要货订单</button>`
  );
  syncOrderReceivingModeMeta();
}

function syncOrderReceivingModeMeta() {
  const hint = document.getElementById('noModeTplHint');
  if (!hint) return;
  const modeId = $('noReceivingMode')?.value;
  const tpl = modeId && getTemplateForReceivingMode(modeId, state.currentProjectId);
  hint.textContent = tpl ? `收货方式关联模板：${tpl.name} V${tpl.version}` : '该收货方式尚未绑定已发布模板';
  const list = $('noAllowedModes');
  const defaults = modeId ? defaultReceivingModes(modeId, state.currentProjectId) : [];
  list?.querySelectorAll('input').forEach(box => {
    const hasTpl = Boolean(getTemplateForReceivingMode(box.value, state.currentProjectId));
    box.disabled = !hasTpl || box.value === modeId;
    if (!hasTpl) box.checked = false;
    else if (!list.dataset.custom || box.value === modeId) box.checked = defaults.includes(box.value);
  });
}

function syncOrderContractMeta() {
  const sel = document.getElementById('noContract');
  if (!sel) return;
  const ctr = getContract(sel.value);
  if (!ctr) return;
  const sup = getSupplier(ctr.supplierId);
  const mat = getMaterial(ctr.materialId);
  const meta = document.getElementById('noContractMeta');
  const unit = document.getElementById('noUnit');
  if (unit) unit.textContent = mat.unit;
  if (meta) {
    meta.innerHTML = `<div><span>供应商</span><b>${h(sup.name)}</b></div>
      <div><span>约定物料</span><b>${h(mat.name)}</b></div>
      <div><span>合同剩余额度</span><b>${fmt(getContractRemaining(ctr), mat.precision)} ${mat.unit}</b></div>`;
  }
}

function confirmCreateOrder() {
  if (!validateModalForm('orderForm')) return;
  const ctr = getContract(document.getElementById('noContract').value);
  if (!ctr) return toast('请选择有效的供货合同');
  const mat = getMaterial(ctr.materialId);
  const qty = parseFloat(document.getElementById('noQty').value);
  const date = document.getElementById('noDate').value || TODAY;
  const site = document.getElementById('noSite').value.trim();
  const notes = document.getElementById('noNotes').value.trim() || '按合同约定标准执行现场验收';
  const rem = getContractRemaining(ctr);
  const receivingMode = $('noReceivingMode')?.value;
  if (!getTemplateForReceivingMode(receivingMode, ctr.projectId)) {
    return toast('所选收货方式尚未绑定已发布模板');
  }
  const selected = $('noAllowedModes')?.querySelectorAll('input:checked') || [];
  const allowedReceivingModes = getAllowedReceivingModes({
    projectId: ctr.projectId,
    receivingMode,
    allowedReceivingModes: Array.from(selected, box => box.value)
  });

  if (!qty || qty <= 0) { toast('请输入有效的要货数量'); return; }
  if (qty > rem) { toast(`要货量超出合同剩余额度 (${fmt(rem, mat.precision)} ${mat.unit})`); return; }

  const ym = TODAY.replaceAll('-', '').slice(2, 6);
  const newId = `ORD-${ym}-${String(state.orders.length + 1).padStart(3, '0')}`;
  state.orders.unshift({
    id: newId,
    projectId: ctr.projectId || state.currentProjectId,
    contractId: ctr.id,
    supplierId: ctr.supplierId,
    materialId: ctr.materialId,
    receivingMode,
    allowedReceivingModes,
    plannedQty: qty,
    receivedQty: 0,
    sitePart: site,
    expectedDate: date,
    creator: state.userName,
    status: 'active',
    notes
  });
  state.expandedOrderId = newId;
  state.orderSearch = '';
  state.orderFilter = 'all';
  closeModal();
  setClerkSheet('orders');
  toast(`已在「${getProject(ctr.projectId).shortName}」创建要货订单 ${newId}`);
}

function openDispatchModal(orderId) {
  const ord = getOrder(orderId);
  if (!ord || ord.projectId !== state.currentProjectId || ord.status !== 'active' || getOrderRemaining(ord) <= 0) return;
  const allowedModes = getAllowedReceivingModes(ord);
  if (!allowedModes.length) {
    return toast('该订单关联的收货方式尚未绑定已发布的业务模板，请先在「业务模板」中绑定');
  }
  const prj = getProject(ord.projectId);
  const mat = getMaterial(ord.materialId);
  const sup = getSupplier(ord.supplierId);
  const rem = getOrderRemaining(ord);
  const defaultMode = allowedModes.includes(ord.receivingMode) ? ord.receivingMode : allowedModes[0];
  const mobile = getReceivingMode(defaultMode).kind === 'non_weighing';

  openModal('绑定订单并登记收货',
    `<form id="dispatchForm" onsubmit="event.preventDefault(); confirmDispatch('${orderId}')">
    <div class="metaStrip">
      <div><span>所属项目</span><b>${h(prj.shortName)}</b></div>
      <div><span>关联订单</span><b>${ord.id}</b></div>
      <div><span>订单剩余可收</span><b>${fmt(rem, mat.precision)} ${mat.unit}</b></div>
    </div>
    <p class="mLead">物料：${h(mat.name)}，供应商：${h(sup.name)}，部位：${h(ord.sitePart)}。可按现场情况选择订单允许的收货方式。</p>
    <div class="fGroup">
      <label for="dpReceivingMode">本次收货方式</label>
      <select id="dpReceivingMode" onchange="syncDispatchReceivingModeMeta('${orderId}')">${renderReceivingModeOptions(defaultMode, allowedModes, ord.projectId)}</select>
      <div id="dpModeTplHint" class="cellSub"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup">
        <label for="dpPlate">车牌号或现场标识</label>
        <input id="dpPlate" required value="${mobile ? '无车直收' : ''}" placeholder="例如：浙A·8M312">
      </div>
      <div class="fGroup">
        <label for="dpDecl">送货单申报量 (${h(mat.unit)})</label>
        <input id="dpDecl" type="number" step="any" required placeholder="剩余可收 ${fmt(rem, mat.precision)}" min="0.001">
      </div>
    </div>
    <div class="fGroup" id="dpPumpGroup">
      <label for="dpPump">卸货作业方式</label>
      <select id="dpPump">
        <option>汽车泵送</option>
        <option>地泵泵送</option>
        <option>塔吊卸车</option>
        <option>自卸入仓</option>
      </select>
    </div>
    <details class="softSmall" id="dpWeightSimGroup">
      <summary>地磅模拟读数（选填，留空时按申报量与物料换算系数自动模拟）</summary>
      <div class="fGrid2" style="margin-top:10px">
        <div class="fGroup" style="margin-bottom:0">
          <label for="dpGross">进场毛重 (kg)</label>
          <input id="dpGross" type="number" step="1" min="1" placeholder="自动模拟">
        </div>
        <div class="fGroup" style="margin-bottom:0">
          <label for="dpTare">出场皮重 (kg)</label>
          <input id="dpTare" type="number" step="1" min="0" placeholder="自动模拟">
        </div>
      </div>
    </details>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="dispatchForm" class="btn primary" id="dpSubmit">登记并开始收货</button>`
  );
  syncDispatchReceivingModeMeta(orderId);
}

function syncDispatchReceivingModeMeta(orderId) {
  const ord = getOrder(orderId);
  const hint = document.getElementById('dpModeTplHint');
  if (!ord || !hint) return;
  const modeId = document.getElementById('dpReceivingMode')?.value || ord.receivingMode;
  const tpl = getTemplateForReceivingMode(modeId, ord.projectId);
  hint.textContent = tpl ? `当前将执行业务模板：${tpl.name} V${tpl.version}` : '该收货方式尚未绑定已发布模板';
  const mobile = getReceivingMode(modeId).kind === 'non_weighing';
  const plate = $('dpPlate');
  if (plate && (plate.value === '' || plate.value === '无车直收')) plate.value = mobile ? '无车直收' : '';
  if ($('dpPumpGroup')) $('dpPumpGroup').style.display = mobile ? 'none' : '';
  if ($('dpWeightSimGroup')) $('dpWeightSimGroup').style.display = mobile ? 'none' : '';
  if ($('dpSubmit')) $('dpSubmit').textContent = mobile ? '开始现场验收' : '登记上磅并开始收货';
}

function confirmDispatch(orderId) {
  if (!validateModalForm('dispatchForm')) return;
  const ord = getOrder(orderId);
  if (!ord || ord.projectId !== state.currentProjectId || ord.status !== 'active' || getOrderRemaining(ord) <= 0) return;
  const prj = getProject(ord.projectId);
  const mat = getMaterial(ord.materialId);
  const receivingMode = $('dpReceivingMode')?.value ?? ord.receivingMode;
  if (!getAllowedReceivingModes(ord).includes(receivingMode)) return toast('本订单未允许该收货方式');
  const tpl = getTemplateForReceivingMode(receivingMode, ord.projectId);
  if (!tpl) return toast('所选收货方式尚未绑定已发布模板');
  const mobile = getReceivingMode(receivingMode).kind === 'non_weighing';
  const plate = $('dpPlate').value.trim().toUpperCase() || (mobile ? '无车直收' : '');
  if (!plate) return toast('请填写车牌号或现场标识');
  const decl = Number($('dpDecl').value);
  if (!(decl > 0 && Number.isFinite(decl))) return toast('请输入有效的送货单申报量');
  const pump = mobile ? '' : $('dpPump').value;

  const customGross = Number($('dpGross')?.value);
  const customTare = Number($('dpTare')?.value);
  const autoTare = mobile ? 0 : 16800 + Math.round(Math.random() * 1400);
  const tare = mobile ? 0 : (Number.isFinite(customTare) && $('dpTare')?.value !== '' ? customTare : autoTare);
  const autoGross = mobile ? 0 : tare + Math.round(decl * (mat.density || 1000) * (0.996 + Math.random() * 0.008));
  const gross = mobile ? 0 : (Number.isFinite(customGross) && customGross > 0 ? customGross : autoGross);
  if (!mobile && gross <= tare) return toast('模拟毛重须大于皮重');

  const ymd = TODAY.replaceAll('-', '').slice(2);
  const recId = `REC-${ymd}-${String(state.receipts.length + 1).padStart(4, '0')}`;

  state.receipts.unshift({
    id: recId,
    projectId: ord.projectId || state.currentProjectId,
    orderId: ord.id,
    receivingMode,
    templateKey: tpl.key,
    templateVersion: tpl.version,
    templateSnapshot: tpl,
    plate,
    step: 0,
    stepExecutions: [],
    formValues: {},
    gross,
    tare,
    declared: decl,
    deduct: 0,
    pumpType: pump,
    unloadChecked: false,
    captures: 1,
    exceptionPending: false,
    lockedQty: null,
    logs: [
      { t: clockNow(), text: `${prj.shortName} · 绑定订单 ${ord.id}，${getReceivingMode(receivingMode).label}（${tpl.name} V${tpl.version}），${plate}${mobile ? '' : ` 上磅稳态 ${fmtKg(gross)}`}` }
    ]
  });
  closeModal();
  openReceiptInWorkbench(recId);
  toast(`${plate} 已绑定订单 ${ord.id}，进入${mobile ? '现场验收' : '过磅收货台'}`);
}

function openReceiptInWorkbench(recId) {
  const rec = getReceiptById(recId);
  if (!rec || !getAuthorizedProjects().some(p => p.id === rec.projectId)) return;
  if (rec.projectId !== state.currentProjectId) {
    switchActiveProject(rec.projectId, { silent: true });
  }
  state.activeReceiptId = recId;
  state.clerkTab = 'workbench';
  state.clerkSheet = null;
  render();
}

function setCamView(mode) { state.camView = mode; render(); }
function toggleClerkSheet(name) { setClerkSheet(state.clerkSheet === name ? null : name); }

function capturePhoto() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  const caps = getGatewayCapabilities();
  const source = caps.cameraChannels >= 2 ? '双路抓拍' : caps.cameraChannels === 1 ? '单路抓拍' : '手机拍照';
  rec.captures += 1;
  rec.logs.unshift({ t: clockNow(), text: `${caps.station} · ${source}留证（累计 ${rec.captures} 组）` });
  render();
  toast(`已完成抓拍留证（累计 ${rec.captures} 组）`);
}

function confirmGrossWeight() {
  submitCurrentWorkbenchStep();
}

function toggleUnloadCheck(checked) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.unloadChecked = checked;
  rec.formValues = rec.formValues || {};
  rec.formValues.unloadChecked = checked;
  render();
}

function getReceiptTemplate(rec) {
  if (!rec) return null;
  const ord = getOrder(rec.orderId);
  const prjId = rec.projectId || ord?.projectId || state.currentProjectId;
  if (!getProject(prjId)) return null;
  const modeId = rec.receivingMode || ord?.receivingMode || 'weighbridge_std';
  // The snapshot is the published library object selected at dispatch or approved conversion.
  // A later unbind or new release cannot reroute a receipt that has already started.
  return rec.templateSnapshot || getTemplateForReceivingMode(modeId, prjId);
}

function suspendForDeviceFault(rec, node, caps, reasons) {
  const execution = stepExecution(rec.step, node, caps, 'FAULT_DEGRADED', 'DEVICE_FAULT');
  rec.stepExecutions.push(execution);
  rec.exceptionPending = true;
  rec.pendingKind = 'DEVICE_FAULT';
  rec.pendingApprover = getDefaultApprover(rec.projectId);
  rec.pendingReason = reasons.join('；') + '（禁止静默降级，须人工审批复核）';
  rec.logs.unshift({ t: execution.at, text: `[DEVICE_FAULT] ${caps.station} · ${node.label}：${rec.pendingReason}，已转 ${rec.pendingApprover} 审批` });
  render();
  toast(`设备故障已拦截，等待 ${rec.pendingApprover} 审批复核`);
}

function submitCurrentWorkbenchStep() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || rec.exceptionPending || isReceiptDone(rec) || rec.projectId !== state.currentProjectId) return;
  const tpl = getReceiptTemplate(rec);
  if (!tpl) return toast('未找到该单据对应的业务模板');
  const steps = getWorkbenchSteps(tpl);
  const curNode = steps[rec.step];
  if (!curNode) return;

  // Always re-read the mounted devices at submission. Neither the page nor an earlier step is authoritative.
  const gwEval = evaluateGatewayForTemplate(tpl, state.activeGatewayId);
  if (gwEval.status === 'blocked') return toast(gwEval.reasons.join('；'));
  rec.stepExecutions ||= [];
  if (gwEval.status === 'fault') return suspendForDeviceFault(rec, curNode, gwEval.caps, gwEval.reasons);

  const page = curNode.pageId ? tpl.pages?.[curNode.pageId] : null;
  rec.formValues = rec.formValues || {};
  if (rec.unloadChecked) rec.formValues.unloadChecked = true;
  if (rec.pumpType && !rec.formValues.pumpType) rec.formValues.pumpType = rec.pumpType;

  const chain = curNode.chainId ? tpl.chains?.[curNode.chainId] : null;
  if (page && !amisEventEnabled(page, 'submit', 'submit')) return toast('主操作提交事件已停用');
  const missing = page ? validateAmisValues(page, rec.formValues, chain) : [];
  if (missing.length) return toast(`请先完成必填项：${missing.join('、')}`);

  let chainResultCode = 'PASS';
  if (chain) {
    const res = executeLiteFlowChain(chain, {
      orderKey: tpl.orderKey,
      gross: rec.gross,
      tare: rec.tare,
      ship: rec.declared,
      deduct: rec.deduct,
      material: getMaterial(getOrder(rec.orderId).materialId),
      stage: curNode.capabilityId === 'cap_weigh_tare' ? 'tare' : 'gross',
      capabilities: gwEval.caps,
      alarmPolicy: getProject(rec.projectId)?.alarmPolicy,
      plate: rec.plate,
      captures: rec.captures,
      plateMatch: true,
      deviceAlarm: false,
      formValues: rec.formValues
    });
    chainResultCode = res.resultCode;
    if (chainResultCode === 'DEVICE_FAULT') return suspendForDeviceFault(rec, curNode, gwEval.caps, res.warnings);
    if (chainResultCode === 'EVIDENCE_REQUIRED' || chainResultCode === 'INVALID_QUANTITY') return toast(res.warnings.join('；'));
  }
  const manualPlate = String(rec.formValues.manualPlate ?? '').trim().toUpperCase();
  if (gwEval.degradeMode === 'LEGAL_DEGRADE' && gwEval.caps.LPR === 'UNCONFIGURED' && manualPlate) {
    rec.plate = manualPlate;
  }
  if (page) notifyAmisEvent(page, 'submit');
  const execution = stepExecution(rec.step, curNode, gwEval.caps, gwEval.degradeMode, chainResultCode);
  rec.stepExecutions.push(execution);

  // Evaluate downstream Flowable gateway (supports resultCode & field-driven routing)
  const nextRoute = findNextFlowTarget(tpl.flow, curNode.id, chainResultCode, rec.formValues);
  if (nextRoute.target && nextRoute.target.type === 'approval' && (nextRoute.gwMatchedField || chainResultCode !== 'PASS')) {
    rec.exceptionPending = true;
    rec.pendingKind = 'FIELD_GATE';
    rec.pendingApprover = nextRoute.target.approver || getDefaultApprover(rec.projectId);
    rec.pendingReason = nextRoute.gwMatchedField
      ? `${nextRoute.target.label}（触发条件：${formatGatewayCondition(nextRoute.viaGateway)}）`
      : `${nextRoute.target.label}（触发结果码：${chainResultCode}）`;
    rec.logs.unshift({ t: clockNow(), text: `节点「${curNode.label}」触发条件网关 → 路由至 ${rec.pendingApprover} 审批` });
    render();
    toast(`已触发「${nextRoute.target.label}」，等待 ${rec.pendingApprover} 复核`);
    return;
  }

  let detail = '表单校验与组件链通过';
  if (curNode.capabilityId === 'cap_weigh_gross') {
    detail = `锁定进场毛重 ${fmtKg(rec.gross)}`;
  } else if (curNode.capabilityId === 'cap_weigh_tare') {
    detail = `锁定出场皮重 ${fmtKg(rec.tare)}，净重 ${fmtKg(calcReceipt(rec).net)}`;
  }
  rec.logs.unshift({ t: execution.at, text: `[${curNode.label}] ${execution.station} · ${gwEval.label}，${detail}` });
  if (rec.step >= steps.length - 1) return lockFinalQuantity();
  rec.step += 1;
  render();
  toast(`已完成「${curNode.label}」，进入「${steps[rec.step].label}」`);
}

function openPageDesignerForReceipt(tplKey, pageId) {
  state.role = 'admin';
  state.screen = 'admin';
  state.adminTab = 'studio';
  state.templateKey = tplKey;
  drillToPage(pageId);
  toast('已打开该工作台页面的自定义设计器，发布后物料员端即时生效');
}

function updatePumpType(val) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.pumpType = val;
}

function confirmUnload() {
  submitCurrentWorkbenchStep();
}

function confirmTareWeight() {
  submitCurrentWorkbenchStep();
}

function updateReceiptDeduct(val) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.deduct = Math.max(0, parseFloat(val) || 0);
  render();
}

function lockFinalQuantity() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || rec.exceptionPending || isReceiptDone(rec)) return;
  const c = calcReceipt(rec);
  const ord = c.ord;
  const ctr = c.ctr;
  const mat = c.mat;
  const prjId = rec.projectId || ord.projectId || state.currentProjectId;
  const tpl = getReceiptTemplate(rec);

  rec.step = (tpl ? getWorkbenchSteps(tpl).length : 4) || 4;
  rec.lockedQty = Number(c.finalQty.toFixed(mat.precision));
  rec.templateVersion = rec.templateVersion || tpl?.version || 1;
  rec.logs.unshift({ t: clockNow(), text: `锁定确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit}，同步回写订单 ${ord.id} 与合同 ${ctr.id}` });

  ord.receivedQty = Number((ord.receivedQty + rec.lockedQty).toFixed(mat.precision));
  if (ord.receivedQty >= ord.plannedQty) ord.status = 'completed';
  ctr.usedQuota = Number((ctr.usedQuota + rec.lockedQty).toFixed(mat.precision));

  let bill = state.settlements.find(b => b.projectId === prjId && b.contractId === ctr.id && b.status !== '已审核');
  if (bill) {
    bill.lockedQty = Number((bill.lockedQty + rec.lockedQty).toFixed(mat.precision));
    bill.receiptCount += 1;
  } else {
    const ym = TODAY.replaceAll('-', '').slice(2, 6);
    state.settlements.unshift({
      id: `JS-${ym}-${String(state.settlements.length + 1).padStart(3, '0')}`,
      projectId: prjId,
      contractId: ctr.id,
      supplierId: ctr.supplierId,
      materialId: ctr.materialId,
      lockedQty: rec.lockedQty,
      unit: mat.unit,
      unitPrice: ctr.unitPrice,
      adjust: 0,
      adjustReason: '自动归集新锁定收货单',
      status: '草稿',
      receiptCount: 1
    });
  }

  render();
  toast(`确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit} 已锁定，订单与项目结算草稿已同步更新`);
}

function canRequestModeConversion(rec) {
  return rec && rec.projectId === state.currentProjectId && !isReceiptDone(rec) &&
    getReceivingMode(rec.receivingMode).kind === 'weighing' &&
    (!rec.exceptionPending || rec.pendingKind === 'DEVICE_FAULT');
}

function openConvertModeModal(recId = state.activeReceiptId) {
  const rec = getReceiptById(recId);
  if (!canRequestModeConversion(rec)) return toast('仅作业中的称重单或设备故障挂起单可申请转换');
  const modes = getBoundReceivingModes(rec.projectId, 'non_weighing').map(m => m.id);
  if (!modes.length) {
    return toast('当前项目尚未为非称重收货方式绑定已发布模板，请先在「业务模板」中发布并绑定非称重模板');
  }
  const tpl = getReceiptTemplate(rec);
  const approver = getDefaultApprover(rec.projectId);
  openModal('申请变更收货方式（称重转非称重）',
    `<form id="convertForm" onsubmit="event.preventDefault(); submitConvertModeRequest('${rec.id}')">
     <p class="mLead">${h(rec.id)} · ${h(rec.plate)} · ${h(tpl?.name || '')} V${tpl?.version || 1}。经 ${h(approver)} 审批后从新模板首步开始，保留原单号、订单预留额度和现场证据。</p>
     <div class="fGroup">
       <label for="cvToMode">目标收货方式</label>
       <select id="cvToMode">${renderReceivingModeOptions(modes[0], modes, rec.projectId)}</select>
     </div>
     <div class="fGroup">
       <label for="cvReason">转换原因</label>
       <textarea id="cvReason" required placeholder="说明为何转为非称重验收，例如：地磅故障暂停称重">地磅传感器故障无法正常称重，申请经审批转为非称重现场验收</textarea>
     </div>
     </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="convertForm" class="btn primary">${ico('Send', 15)}提交转换审批</button>`);
}

function submitConvertModeRequest(recId = state.activeReceiptId) {
  if (!validateModalForm('convertForm')) return;
  const rec = getReceiptById(recId);
  if (!canRequestModeConversion(rec)) return toast('该收货单当前不可申请转换');
  const toMode = $('cvToMode')?.value;
  const reason = $('cvReason')?.value.trim();
  if (getReceivingMode(toMode).kind !== 'non_weighing') return toast('请选择非称重收货方式');
  if (!getTemplateForReceivingMode(toMode, rec.projectId)) return toast('目标收货方式未绑定已发布模板');
  if (!reason) return toast('请填写转换原因');
  rec.exceptionPending = true;
  rec.pendingKind = 'WEIGH2MOBILE';
  rec.pendingApprover = getDefaultApprover(rec.projectId);
  rec.pendingConversion = { fromMode: rec.receivingMode, toMode, reason };
  rec.pendingReason = '申请变更收货方式（称重转非称重）：' + reason;
  rec.logs.unshift({ t: clockNow(), text: `[WEIGH2MOBILE] ${rec.pendingReason}，申请转为「${getReceivingMode(toMode).label}」，等待 ${rec.pendingApprover} 审批` });
  state.activeReceiptId = rec.id;
  state.clerkSheet = null;
  closeModal();
  render();
  toast(`转换申请已提交，等待 ${rec.pendingApprover} 审批`);
}

function openExceptionModal() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || isReceiptDone(rec)) return;
  if (rec.pendingKind === 'DEVICE_FAULT') return openConvertModeModal(rec.id);
  if (rec.exceptionPending) return toast('该单据已有待审批申请');
  const prj = getProject(rec.projectId);
  const approver = getDefaultApprover(rec.projectId);
  const mobile = getReceivingMode(rec.receivingMode).kind === 'non_weighing';
  openModal('发起现场异常申请',
    `<form id="excForm" onsubmit="event.preventDefault(); submitException()">
    <p class="mLead">当前项目「${h(prj.shortName)}」单据 ${rec.id}（${h(rec.plate)}），提交后暂停当前收货环节，流转至项目审批人 ${h(approver)}。</p>
    <div class="fGroup">
      <label for="excKind">异常类型</label>
      <select id="excKind" onchange="if (this.value === 'WEIGH2MOBILE') openConvertModeModal('${rec.id}')">
        <option>超容差偏差核准</option>
        ${mobile ? '<option>现场点验数量复核</option><option>影像与随车单不符</option>' : `
        <option>车牌识别异常人工复核</option>
        <option>二次过磅重测申请</option>
        <option value="WEIGH2MOBILE">地磅故障转移动收货</option>`}
      </select>
    </div>
    <div class="fGroup">
      <label for="excNote">现场情况说明</label>
      <textarea id="excNote" required placeholder="请写明异常原因与已采集的现场证据"></textarea>
    </div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="excForm" class="btn primary">提交审批申请</button>`
  );
}

function submitException() {
  if (!validateModalForm('excForm')) return;
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || isReceiptDone(rec) || rec.exceptionPending) return;
  const approver = getDefaultApprover(rec.projectId);
  const kind = document.getElementById('excKind').value;
  if (kind === 'WEIGH2MOBILE') return openConvertModeModal(rec.id);
  const note = document.getElementById('excNote')?.value.trim();
  rec.exceptionPending = true;
  rec.pendingApprover = approver;
  rec.pendingReason = `${kind}${note ? '：' + note : ''}`;
  rec.logs.unshift({ t: clockNow(), text: `发起「${kind}」审批，单据挂起等待 ${approver} 处理` });
  closeModal();
  render();
  toast('异常申请已提交，当前单据暂停作业');
}

function approveException() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec?.exceptionPending || isReceiptDone(rec) || rec.projectId !== state.currentProjectId) return;
  const approver = rec.pendingApprover || getDefaultApprover(rec.projectId);
  const kind = rec.pendingKind;
  const conv = rec.pendingConversion;
  if (conv && (conv.fromMode !== rec.receivingMode || getReceivingMode(conv.fromMode).kind !== 'weighing' ||
      getReceivingMode(conv.toMode).kind !== 'non_weighing')) return toast('收货方式已变更，请重新核对转换申请');
  const newTpl = conv && getTemplateForReceivingMode(conv.toMode, rec.projectId);
  if (conv && !newTpl) return toast('目标非称重模板不可用，请重新检查绑定');
  rec.exceptionPending = false;
  rec.pendingKind = null;
  rec.pendingApprover = null;
  rec.pendingReason = null;
  if (conv) {
    const oldTpl = getReceiptTemplate(rec);
    const at = clockNow();
    const node = { id: 'WEIGH2MOBILE', label: '跨模板方式转换' };
    (rec.stepExecutions ||= []).push({
      ...stepExecution(rec.step, node, getGatewayCapabilities(), 'CONVERTED', 'CONVERTED', at),
      fromMode: conv.fromMode, toMode: conv.toMode, reason: conv.reason, approver,
      gross: rec.gross, tare: rec.tare, formValues: clone(rec.formValues || {})
    });
    rec.convertedFrom = { mode: conv.fromMode, tplName: oldTpl?.name || '', tplVersion: oldTpl?.version || 1, reason: conv.reason, at };
    rec.quotaOrderKey = oldTpl?.orderKey || null;
    rec.receivingMode = conv.toMode;
    rec.templateKey = newTpl.key;
    rec.templateVersion = newTpl.version;
    rec.templateSnapshot = newTpl;
    rec.step = 0;
    rec.pendingConversion = null;
    rec.gross = rec.tare = 0;
    rec.unloadChecked = false;
    rec.formValues = {};
    rec.logs.unshift({ t: at, text: `${approver} 审批通过，原模板 ${oldTpl?.name || ''} V${oldTpl?.version || 1} 已以 CONVERTED 终结 → 切换为非称重模板 ${newTpl.name} V${newTpl.version}，原单号与预留额度保持不变` });
    render();
    return toast(`审批通过，已转为「${newTpl.name}」，请继续现场验收`);
  }
  if (kind === 'DEVICE_FAULT') {
    rec.logs.unshift({ t: clockNow(), text: `${approver} 已完成故障复核，恢复当前步骤，重新提交时将再次核查网关状态` });
    render();
    return toast('故障复核已通过，请恢复设备或切换网关后重新提交');
  }
  rec.logs.unshift({ t: clockNow(), text: `审批人 ${approver} 已核准放行，恢复现场作业` });
  if (kind === 'FIELD_GATE') {
    const tpl = getReceiptTemplate(rec);
    const steps = tpl ? getWorkbenchSteps(tpl) : [];
    if (rec.step >= steps.length - 1) return lockFinalQuantity();
    rec.step += 1;
  }
  render();
  toast('异常审批已通过，已恢复工作台作业');
}

// --- Admin Actions ---
function setAdminTab(tab, projectId = 'all') {
  if (tab === 'devices') tab = 'gateways';
  state.adminTab = tab;
  state.adminProjectScope = ['contracts', 'settlement', 'gateways'].includes(tab) ? projectId : 'all';
  if (tab === 'gateways') state.gatewayStatusFilter = 'all';
  state.adminSearch = '';
  state.studioFull = false;
  if (tab === 'templates' && getProject(projectId)) {
    switchActiveProject(projectId, { silent: true });
    document.querySelector('[data-section="receiving-mode-bindings"]')?.scrollIntoView({ block: 'start' });
    return;
  }
  render();
  window.scrollTo(0, 0);
}
function setAdminSearch(v) { state.adminSearch = v; render(); }
function setProjectStatusFilter(f) { state.projectStatusFilter = f; render(); }
function dismissOnboarding() { state.onboardingDismissed = true; render(); }
function reopenOnboarding() { state.onboardingDismissed = false; render(); }

// Instance Settings (Modify Enterprise Name & SSO after Setup)
function openCompanySettingsModal() {
  const adminMember = state.members.find(m => m.id === 'U-01') || state.members[0];
  openModal('企业实例设置',
    `<form id="companyForm" onsubmit="event.preventDefault(); confirmCompanySettings()">
    <p class="mLead">Libra 按单客户独立部署。可在此调整当前实例的企业名称、初始管理员显示名及单点登录入口状态。</p>
    <div class="fGroup">
      <label for="csName">企业 / 集团名称</label>
      <input id="csName" required value="${h(state.companyName)}" placeholder="例如：XX 建设集团有限公司">
    </div>
    <div class="fGroup">
      <label for="csAdminName">初始管理员显示姓名</label>
      <input id="csAdminName" required value="${h(adminMember?.name || '系统管理员')}" placeholder="例如：张管理员">
    </div>
    <label class="loginCheck" style="margin:6px 0 0">
      <input type="checkbox" id="csSso" ${state.ssoEnabled ? 'checked' : ''}>
      <span>启用企业统一身份单点登录 (SSO) 入口</span>
    </label>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="companyForm" class="btn primary">保存实例配置</button>`
  );
}

function confirmCompanySettings() {
  if (!validateModalForm('companyForm')) return;
  const name = $('csName').value.trim();
  const adminName = $('csAdminName').value.trim();
  state.companyName = name;
  state.companyInitialized = true;
  state.ssoEnabled = Boolean($('csSso')?.checked);
  const adminMember = state.members.find(m => m.id === 'U-01') || state.members[0];
  if (adminMember && adminName) {
    const oldName = adminMember.name;
    adminMember.name = adminName;
    if (state.account === adminMember.account) state.userName = adminName;
    for (const p of state.projects) {
      if (p.manager === oldName) p.manager = adminName;
      if (p.approver === oldName) p.approver = adminName;
    }
  }
  closeModal();
  render();
  toast(`企业实例「${name}」配置已生效`);
}

// 0. Projects Management (Create, Edit, Status Toggle)
function renderMemberSelectOptions(selectedName = '') {
  return state.members.map(m =>
    `<option value="${h(m.name)}" ${m.name === selectedName ? 'selected' : ''}>${h(m.name)}（${h(m.sysRole)}）</option>`
  ).join('');
}

function toggleInitProjectGatewayUi(checked) {
  const box = $('apGwSection');
  if (!box) return;
  box.hidden = !checked;
  box.querySelectorAll('input[data-gw-req]').forEach(inp => { inp.required = checked; });
}

function renderProjectTemplateFields(preferredKey) {
  const preferred = state.templates[preferredKey];
  const firstMatch = RECEIVING_MODES.find(mode => templateMatchesMode(preferred, mode));
  const fields = RECEIVING_MODES.map(mode => {
    const templates = getCompatibleTemplates(mode);
    if (!templates.length) return '';
    const selected = mode === firstMatch ? preferredKey : '';
    return `<div class="fGroup">
      <label for="apTpl_${mode.id}">${h(mode.label)}</label>
      <select id="apTpl_${mode.id}" data-project-template="${mode.id}">${renderModeTemplateOptions(templates, selected)}</select>
    </div>`;
  }).join('');
  return `<section class="projectTemplateFields" data-section="project-template-selection">
    <h4>选用公司业务模板（可选）</h4>
    ${fields ? `<div class="projectFormGrid">${fields}</div>`
      : '<p>公司模板库暂无已发布模板。可先创建项目，发布后随时在「配模板」中选用。</p>'}
  </section>`;
}

function openAddProjectModal(preferredKey = '') {
  const defaultOwner = getDefaultApprover();
  const seq = String(state.projects.length + 1).padStart(3, '0');
  const codeDefault = `PRJ-${TODAY.slice(0, 4)}-${seq}`;
  openModal('新建工程项目',
    `<form id="addProjectForm" onsubmit="event.preventDefault(); confirmAddProject()">
    <p class="mLead">项目按收货方式选用公司已发布模板。合同、订单、成员授权与现场网关由各项目独立管理。</p>
    <div class="projectFormGrid">
      <div class="fGroup"><label for="apName">项目名称</label><input id="apName" required placeholder="例如：一号地块主体工程项目"></div>
      <div class="fGroup"><label for="apCode">项目编码</label><input id="apCode" required value="${codeDefault}" placeholder="例如：PRJ-2026-001"></div>
      <div class="fGroup"><label for="apRegion">所在区域</label><input id="apRegion" placeholder="例如：某市某区"></div>
      <div class="fGroup"><label for="apRadius">收货电子围栏半径 (m)</label><input id="apRadius" type="number" value="500" min="100" max="5000"></div>
      <div class="fGroup"><label for="apAddr">项目现场地址</label><input id="apAddr" placeholder="输入项目现场详细地址（选填）"></div>
      <div class="fGroup"><label for="apMgr">项目负责人</label><select id="apMgr">${renderMemberSelectOptions(defaultOwner)}</select></div>
      <div class="fGroup"><label for="apApprover">默认异常审批人</label><select id="apApprover">${renderMemberSelectOptions(defaultOwner)}</select></div>
      <div class="fGroup"><label for="apAlarm">设备告警默认策略</label>
        <select id="apAlarm">
          <option value="review">阻断作业并转异常审批（严格管控）</option>
          <option value="record">仅留证并放行继续（高效通行）</option>
        </select>
      </div>
      <div class="fGroup"><label for="apStatus">上线状态</label>
        <select id="apStatus">
          <option value="pilot">试点联调</option>
          <option value="active">在建运行</option>
        </select>
      </div>
    </div>
    ${renderProjectTemplateFields(preferredKey)}
    <label class="loginCheck">
      <input type="checkbox" id="apInitGw" onchange="toggleInitProjectGatewayUi(this.checked)">
      <span>同时初始化主磅房网关与地磅（不勾选则后续在「网关管理」中按需注册）</span>
    </label>
    <div id="apGwSection" hidden>
      <div class="fGrid2">
        <div class="fGroup"><label for="apStation">主磅房名称</label><input id="apStation" data-gw-req placeholder="例如：东门 1 号 100t 地磅"></div>
        <div class="fGroup"><label for="apGw">Rust 边缘网关地址</label><input id="apGw" data-gw-req placeholder="例如：10.10.1.10:7890"></div>
      </div>
    </div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="addProjectForm" class="btn primary">创建项目</button>`, true
  );
}

function shortStationName(station) {
  return String(station || '').replace(/\s*(?:\d+(?:\.\d+)?\s*t\s*)?地磅$/i, '磅房');
}

function nextGatewayId() {
  return 'GW-SITE-' + String(state.gateways.length + 1).padStart(2, '0');
}

function confirmAddProject() {
  if (!validateModalForm('addProjectForm')) return;
  const name = $('apName').value.trim();
  const id = 'PRJ-' + String(state.projects.length + 1).padStart(3, '0');
  const initGw = Boolean($('apInitGw')?.checked);
  const stationInput = ($('apStation')?.value || '').trim();
  const station = initGw ? (stationInput || '1 号 100t 地磅') : '';
  const stationShort = initGw ? shortStationName(station) : '';
  const alarmPolicy = $('apAlarm').value || 'review';
  const gwAddr = ($('apGw')?.value || '').trim();
  const terminal = initGw ? 'WB-' + String(state.devices.filter(d => d.type === '称重仪表').length + 1).padStart(2, '0') : '';
  const gatewayId = initGw ? nextGatewayId() : '';

  const receivingModeTemplates = {};
  for (const mode of RECEIVING_MODES) {
    const key = $('apTpl_' + mode.id)?.value;
    if (!key) continue;
    if (!getCompatibleTemplates(mode).some(t => t.key === key)) {
      return toast(`请为「${mode.label}」重新选择已发布的兼容模板`);
    }
    receivingModeTemplates[mode.id] = key;
  }

  const newPrj = {
    id,
    receivingModeTemplates,
    code: $('apCode').value.trim() || id,
    name,
    shortName: name.replace(/项目$/, '').slice(0, 10),
    region: ($('apRegion').value || '').trim() || '未填写区域',
    address: ($('apAddr').value || '').trim() || '未填写现场地址',
    coords: '—',
    radiusM: parseInt($('apRadius').value, 10) || 500,
    manager: $('apMgr').value || state.userName,
    approver: $('apApprover').value || getDefaultApprover(),
    station: station || '未配置物理磅房',
    stationShort: stationShort || '未配置网关',
    terminal,
    gatewayId,
    alarmPolicy,
    onlineDate: TODAY,
    status: $('apStatus').value || 'pilot',
    scaleIdleKg: 0,
    summary: alarmPolicy === 'record'
      ? '高效通行模式：设备告警仅留证放行，按收货方式选用公司模板。'
      : '严格管控模式：设备告警阻断过磅并转项目审批人处理。'
  };

  state.projects.push(newPrj);

  if (initGw) {
    const gateway = createGateway({
      id: gatewayId, projectId: id, station: stationShort, host: gwAddr || '127.0.0.1:7890',
      status: newPrj.status === 'pilot' ? 'pilot' : 'online'
    });
    state.gateways.push(gateway);
    state.devices.push(createFieldDevice(gateway, {
      id: `DEV-${terminal}`, name: station, type: '称重仪表', endpoint: '/dev/ttyS1 (9600bps)',
      detail: '已接入项目地磅，当前空秤归零 0 kg'
    }));
  }

  for (const m of state.members) {
    if (m.sysRole !== '管理员' && (m.name === state.userName || m.name === newPrj.manager)) {
      if (!m.projectIds.includes(id)) m.projectIds.push(id);
    }
  }

  closeModal();
  if (!state.currentProjectId) {
    switchActiveProject(id, { silent: true });
  } else {
    render();
  }
  const count = getProjectBoundTemplateCount(id);
  toast(`已创建项目「${name}」${initGw ? '并初始化主磅房网关' : ''}，${count ? `已选用 ${count} 个公司模板` : '可随时在「配模板」中选用公司模板'}`);
}

function openEditProjectModal(projectId) {
  const p = getProject(projectId);
  if (!p) return;
  openModal(`项目配置 · ${p.name}`,
    `<form id="editProjectForm" onsubmit="event.preventDefault(); confirmEditProject('${p.id}')">
    <div class="metaStrip">
      <div><span>项目编码</span><b class="mono">${h(p.code)}</b></div>
      <div><span>创建日期</span><b>${h(p.onlineDate)}</b></div>
      <div><span>关联网关数</span><b>${getProjectGateways(p.id).length} 台</b></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="epName">项目名称</label><input id="epName" required value="${h(p.name)}"></div>
      <div class="fGroup"><label for="epRadius">收货电子围栏半径 (m)</label><input id="epRadius" type="number" value="${p.radiusM}"></div>
    </div>
    <div class="fGroup"><label for="epAddr">现场地址</label><input id="epAddr" value="${h(p.address === '未填写现场地址' ? '' : p.address)}" placeholder="输入项目现场详细地址"></div>
    <div class="fGrid2">
      <div class="fGroup"><label for="epMgr">项目负责人</label><select id="epMgr">${renderMemberSelectOptions(p.manager)}</select></div>
      <div class="fGroup"><label for="epApprover">默认异常审批人</label><select id="epApprover">${renderMemberSelectOptions(p.approver)}</select></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="epAlarm">设备告警默认策略</label>
        <select id="epAlarm">
          <option value="review" ${p.alarmPolicy === 'review' ? 'selected' : ''}>阻断作业并转异常审批</option>
          <option value="record" ${p.alarmPolicy === 'record' ? 'selected' : ''}>仅留证并放行继续</option>
        </select>
      </div>
      <div class="fGroup"><label for="epStatus">运行状态</label>
        <select id="epStatus">
          <option value="active" ${p.status === 'active' ? 'selected' : ''}>在建运行</option>
          <option value="pilot" ${p.status === 'pilot' ? 'selected' : ''}>试点联调</option>
          <option value="archived" ${p.status === 'archived' ? 'selected' : ''}>已竣工归档</option>
        </select>
      </div>
    </div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="editProjectForm" class="btn primary">保存项目配置</button>`
  );
}

function confirmEditProject(projectId) {
  if (!validateModalForm('editProjectForm')) return;
  const p = getProject(projectId);
  if (!p) return;
  const name = $('epName').value.trim();
  if (name) {
    p.name = name;
    p.shortName = name.replace(/项目$/, '').slice(0, 10);
  }
  p.radiusM = parseInt($('epRadius').value, 10) || p.radiusM;
  p.address = $('epAddr').value.trim() || '未填写现场地址';
  p.manager = $('epMgr').value || p.manager;
  p.approver = $('epApprover').value || p.approver;
  p.alarmPolicy = $('epAlarm').value || p.alarmPolicy;
  p.status = $('epStatus').value || p.status;
  if (state.currentProjectId === p.id) {
    state.project = p.name;
  }
  closeModal();
  render();
  toast(`已更新项目「${p.name}」配置`);
}

function toggleProjectStatus(projectId) {
  const p = getProject(projectId);
  if (!p) return;
  const order = ['pilot', 'active', 'archived'];
  const idx = order.indexOf(p.status);
  p.status = order[(idx + 1) % order.length];
  render();
  toast(`项目「${p.shortName}」状态已切换为「${PROJECT_STATUS_META[p.status].label}」`);
}

// 1. Suppliers
function openAddSupplierModal() {
  openModal('新增准入供应商',
    `<form id="supplierForm" onsubmit="event.preventDefault(); confirmAddSupplier()">
    <div class="fGroup"><label for="asName">供应商全称</label><input id="asName" required placeholder="例如：XX 商品混凝土有限公司"></div>
    <div class="fGrid2">
      <div class="fGroup"><label for="asCode">统一社会信用代码</label><input id="asCode" placeholder="18 位统一社会信用代码（选填）"></div>
      <div class="fGroup"><label for="asCat">主营供货品类</label><input id="asCat" required placeholder="例如：商品混凝土、建筑钢材"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="asContact">商务联系人</label><input id="asContact" required placeholder="输入联系人姓名"></div>
      <div class="fGroup"><label for="asPhone">联系电话</label><input id="asPhone" type="tel" autocomplete="tel" placeholder="输入手机或座机号"></div>
    </div>
    <div class="fGroup"><label for="asAddr">厂区或注册地址（选填）</label><input id="asAddr" placeholder="输入厂区或注册地址"></div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="supplierForm" class="btn primary">保存并准入</button>`
  );
}

function confirmAddSupplier() {
  if (!validateModalForm('supplierForm')) return;
  const name = $('asName').value.trim();
  const id = 'SUP-' + String(state.suppliers.length + 1).padStart(3, '0');
  const cats = $('asCat').value.trim().split(/[,，、/]/).map(s => s.trim()).filter(Boolean);
  state.suppliers.unshift({
    id,
    name,
    shortName: name.slice(0, 8),
    creditCode: $('asCode').value.trim() || '—',
    contact: $('asContact').value.trim(),
    phone: $('asPhone').value.trim() || '—',
    categories: cats.length ? cats : ['综合建材'],
    rating: 'A 级',
    deviationRate: 0.00,
    status: 'active',
    address: $('asAddr').value.trim() || '—'
  });
  closeModal();
  render();
  toast(`已准入供应商「${name}」，可在任意项目供货合同中选择`);
}

function toggleSupplierStatus(id) {
  const s = getSupplier(id);
  if (!s) return;
  s.status = s.status === 'active' ? 'frozen' : 'active';
  render();
  toast(`${s.shortName} 状态已切换为「${s.status === 'active' ? '正常合作' : '已冻结'}」`);
}

// 2. Materials (Company-wide standard catalog — decoupled from templates!)
function syncMaterialUnitDensity(unit) {
  const d = $('amDensity');
  if (!d || d.dataset.manual === 'true') return;
  d.value = unit === 'm³' ? '2400' : unit === 't' ? '1000' : '1';
}

function openAddMaterialModal() {
  const seq = String(state.materials.length + 1).padStart(3, '0');
  openModal('新增物料主数据',
    `<form id="materialForm" onsubmit="event.preventDefault(); confirmAddMaterial()">
    <p class="mLead">物料主数据按公司级共享，仅维护规格与计量换算基准，不绑定收货业务模板。</p>
    <div class="fGrid2">
      <div class="fGroup"><label for="amName">物料名称</label><input id="amName" required placeholder="例如：商品混凝土 C35"></div>
      <div class="fGroup"><label for="amCode">物料编码</label><input id="amCode" required value="MAT-${seq}" placeholder="例如：MAT-HNT-035"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="amCat">物料品类</label><select id="amCat"><option>商品混凝土</option><option>建筑钢材</option><option>砂石骨料</option><option>周转材料</option><option>其他建材</option></select></div>
      <div class="fGroup"><label for="amUnit">主计价单位</label><select id="amUnit" onchange="syncMaterialUnitDensity(this.value)"><option value="m³">立方米 (m³)</option><option value="t">吨 (t)</option><option value="件">件</option><option value="根">根</option></select></div>
    </div>
    <div class="fGroup"><label for="amSpec">规格与技术标准</label><input id="amSpec" required placeholder="例如：C35 泵送，坍落度 180±20mm"></div>
    <div class="fGrid2">
      <div class="fGroup"><label for="amDensity">换算系数 / 容重 (kg/单位)</label><input id="amDensity" type="number" step="any" min="0.001" required value="2400" oninput="this.dataset.manual='true'"></div>
      <div class="fGroup"><label for="amTol">默认允许容差 (%)</label><input id="amTol" type="number" step="0.1" min="0" max="50" required value="2.0"></div>
    </div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="materialForm" class="btn primary">保存物料</button>`
  );
}

function confirmAddMaterial() {
  if (!validateModalForm('materialForm')) return;
  const name = $('amName').value.trim();
  const unit = $('amUnit').value;
  const cat = $('amCat').value;
  const id = 'MAT-' + String(state.materials.length + 1).padStart(3, '0');
  state.materials.unshift({
    id,
    code: $('amCode').value.trim() || id,
    name,
    category: cat,
    spec: $('amSpec').value.trim(),
    unit,
    precision: unit === 't' ? 3 : 2,
    calcMode: unit === 'm³' ? '净重按容重换算体积' : unit === 't' ? '地磅净重直算吨位' : '按实收件数/理重折算',
    density: parseFloat($('amDensity').value) || (unit === 'm³' ? 2400 : 1000),
    tolerancePct: parseFloat($('amTol').value) || 2.0,
    camKey: cat === '建筑钢材' ? 'steel' : 'concrete',
    status: 'active'
  });
  closeModal();
  render();
  toast(`已新增物料「${name}」，可在各项目登记供货合同时选用`);
}

function toggleMaterialStatus(id) {
  const m = getMaterial(id);
  if (!m) return;
  m.status = m.status === 'active' ? 'disabled' : 'active';
  render();
  toast(`${m.name} 已${m.status === 'active' ? '启用' : '停用'}`);
}

// 3. Supply Contracts (Project-Scoped!)
function syncContractMaterialHint() {
  const mat = getMaterial($('acMat')?.value);
  if (!mat) return;
  if ($('acQuotaUnit')) $('acQuotaUnit').textContent = mat.unit;
  if ($('acPriceUnit')) $('acPriceUnit').textContent = `元/${mat.unit}`;
  if ($('acTol') && !$('acTol').dataset.manual) $('acTol').value = String(mat.tolerancePct);
}

function openAddContractModal() {
  const projects = state.projects.filter(p => p.status !== 'archived');
  if (!projects.length) return toast('请先在「项目管理」中创建可签约的工程项目');
  const activeSuppliers = state.suppliers.filter(s => s.status === 'active');
  if (!activeSuppliers.length) return toast('请先在「供应商管理」中准入至少一家供应商');
  const activeMaterials = state.materials.filter(m => m.status === 'active');
  if (!activeMaterials.length) return toast('请先在「物料管理」中新增至少一种物料');

  const defaultPrj = projects.find(p => p.id === state.adminProjectScope) || projects[0];
  const firstMat = activeMaterials[0];
  const nextYear = `${Number(TODAY.slice(0, 4)) + 1}${TODAY.slice(4)}`;
  const prjOpts = projects.map(p => `<option value="${p.id}" ${p.id === defaultPrj.id ? 'selected' : ''}>${h(p.name)} (${h(p.code)})</option>`).join('');
  const supOpts = activeSuppliers.map(s => `<option value="${s.id}">${h(s.name)}</option>`).join('');
  const matOpts = activeMaterials.map(m => `<option value="${m.id}">${h(m.name)} (${h(m.code)} / ${h(m.unit)})</option>`).join('');

  openModal('登记供货合同',
    `<form id="contractForm" onsubmit="event.preventDefault(); confirmAddContract()">
    <p class="mLead">合同归属具体工程项目；生效后仅归属项目的物料员端可依据合同剩余额度发起要货订单与进场收货。</p>
    <div class="fGroup"><label for="acPrj">归属工程项目</label><select id="acPrj">${prjOpts}</select></div>
    <div class="fGroup"><label for="acName">合同名称</label><input id="acName" required placeholder="例如：主体结构商混供货合同"></div>
    <div class="fGrid2">
      <div class="fGroup"><label for="acSup">签约供应商</label><select id="acSup">${supOpts}</select></div>
      <div class="fGroup"><label for="acMat">供应物料</label><select id="acMat" onchange="syncContractMaterialHint()">${matOpts}</select></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="acQuota">合同总控量 (<span id="acQuotaUnit">${h(firstMat.unit)}</span>)</label><input id="acQuota" type="number" step="any" min="0.001" required placeholder="输入总控量"></div>
      <div class="fGroup"><label for="acPrice">含税合同单价 (<span id="acPriceUnit">元/${h(firstMat.unit)}</span>)</label><input id="acPrice" type="number" step="0.01" min="0.01" required placeholder="输入合同单价"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="acTol">约定容差阈值 (%)</label><input id="acTol" type="number" step="0.1" min="0" max="50" required value="${firstMat.tolerancePct}" oninput="this.dataset.manual='true'"></div>
      <div class="fGroup"><label for="acEnd">合同有效期至</label><input id="acEnd" type="date" required value="${nextYear}"></div>
    </div>
    <div class="fGroup"><label for="acRule">计价与验收规则（选填）</label><input id="acRule" placeholder="例如：固定单价，按地磅锁定确定量月度对账"></div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="contractForm" class="btn primary">签订并生效</button>`
  );
}

function confirmAddContract() {
  if (!validateModalForm('contractForm')) return;
  const projectId = $('acPrj').value;
  const name = $('acName').value.trim();
  const supplierId = $('acSup').value;
  const materialId = $('acMat').value;
  const totalQuota = parseFloat($('acQuota').value);
  const unitPrice = parseFloat($('acPrice').value);
  const tolerancePct = parseFloat($('acTol').value);
  if (!(totalQuota > 0) || !(unitPrice > 0)) return toast('请输入有效的总控量与合同单价');
  const id = `HT-${TODAY.slice(0, 4)}-${String(state.contracts.length + 1).padStart(3, '0')}`;

  state.contracts.unshift({
    id,
    projectId,
    name: name || `${getProject(projectId).shortName} ${getSupplier(supplierId).shortName} 供货合同`,
    supplierId,
    materialId,
    unitPrice,
    totalQuota,
    usedQuota: 0,
    tolerancePct: Number.isFinite(tolerancePct) ? tolerancePct : 2.0,
    validFrom: TODAY,
    validTo: $('acEnd').value || TODAY,
    status: 'active',
    pricingRule: $('acRule').value.trim() || '按合同约定单价与现场锁定确定量月度对账'
  });
  closeModal();
  render();
  toast(`合同 ${id} 已生效并归属「${getProject(projectId).shortName}」`);
}

function toggleContractStatus(id) {
  const c = getContract(id);
  if (!c) return;
  c.status = c.status === 'active' ? 'paused' : 'active';
  render();
  toast(`合同 ${c.id} 已切换为「${c.status === 'active' ? '履约中' : '暂停下单'}」`);
}

// 4. Settlement
function adjustSettlement(id, delta) {
  const b = state.settlements.find(x => x.id === id);
  if (!b) return;
  b.adjust += delta;
  b.adjustReason = `管理员现场商务调减 ${Math.abs(b.adjust)} 元（锁定确定量不变）`;
  render();
  toast(`${b.id} 商务调整已更新，锁定量保持只读`);
}
function advanceSettlement(id) {
  const b = state.settlements.find(x => x.id === id);
  if (!b) return;
  const seq = ['草稿', '待复核', '已审核'];
  const i = seq.indexOf(b.status);
  b.status = seq[Math.min(i + 1, seq.length - 1)];
  render();
  toast(`结算单 ${b.id} 状态已推进至「${b.status}」`);
}

// 5. Rust edge gateways and field devices
function setGatewayStatusFilter(f) {
  state.gatewayStatusFilter = f;
  render();
}

function toggleGatewayExpand(gwId) {
  state.collapsedGatewayIds[gwId] = !state.collapsedGatewayIds[gwId];
  render();
  $('toggle-' + gwId)?.focus({ preventScroll: true });
}

function probeGateway(gw) {
  if (gw.status === 'offline') return null;
  gw.latencyMs = 15 + Math.floor(Math.random() * 13);
  gw.lastHeartbeat = '刚刚';
  return gw.latencyMs;
}

function pingSingleGateway(gwId) {
  const gw = getGateway(gwId);
  if (!gw) return;
  const ms = probeGateway(gw);
  render();
  toast(ms === null ? `${gw.id} 心跳超时，请检查网关连接` : `${gw.id} 心跳正常，往返延迟 ${ms}ms`);
}

function pingAllGateways() {
  if (!state.gateways.length) return toast('当前尚未注册任何边缘网关');
  const responses = state.gateways.map(probeGateway).filter(ms => ms !== null);
  const average = responses.length ? Math.round(responses.reduce((sum, ms) => sum + ms, 0) / responses.length) : 0;
  render();
  toast(`全网心跳巡检完成，${responses.length}/${state.gateways.length} 台网关响应` +
    (responses.length ? `，平均延迟 ${average}ms` : '，请检查网关连接'));
}

function showGatewayAfterSave(gw) {
  if (state.adminProjectScope !== 'all') state.adminProjectScope = gw.projectId;
  if (state.gatewayStatusFilter !== gw.status) state.gatewayStatusFilter = 'all';
  delete state.collapsedGatewayIds[gw.id];
  closeModal();
  render();
  $('card-' + gw.id)?.scrollIntoView({ block: 'nearest' });
}

function openAddGatewayModal() {
  if (!state.projects.length) return toast('请先在「项目管理」中创建工程项目，再注册现场网关');
  const selectedPrj = state.adminProjectScope !== 'all' ? state.adminProjectScope : state.projects[0].id;
  openModal('注册网关',
    `<form class="gwForm" id="gwForm" onsubmit="event.preventDefault(); confirmAddGateway()">
    <p class="mLead">网关将使用双向证书 mTLS 接入所选项目。注册后，可在该网关下挂载地磅、车牌识别、监控枪机等现场设备。</p>
    <div class="fGroup"><label for="agPrj">归属工程项目</label>
      <select id="agPrj">${renderProjectOptions(selectedPrj)}</select>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="agStation">磅房 / 作业点名称</label><input id="agStation" required placeholder="例如：东门 1 号磅房"></div>
      <div class="fGroup"><label for="agName">网关名称（选填）</label><input id="agName" placeholder="默认按磅房名称生成"></div>
    </div>
    <div class="fGroup"><label for="agHost">网关地址（主机与端口）</label><input id="agHost" required placeholder="例如：10.20.1.11:7890"></div>
    <div class="fGrid2">
      <div class="fGroup"><label for="agId">网关编号</label><input id="agId" readonly value="${nextGatewayId()}"></div>
      <div class="fGroup"><label for="agStatus">接入状态</label>
        <select id="agStatus"><option value="online">在线</option><option value="pilot">试运行</option><option value="offline">离线</option></select>
      </div>
    </div>
    <label class="loginCheck" style="margin:4px 0 0">
      <input type="checkbox" id="agBarrier">
      <span>该网关配备联动智能道闸 (BARRIER)</span>
    </label>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="gwForm" class="btn primary">注册网关</button>`
  );
}

function validateGatewayForm() {
  return validateModalForm('gwForm');
}

function confirmAddGateway() {
  if (!validateGatewayForm()) return;
  const projectId = $('agPrj').value;
  const gw = createGateway({
    id: nextGatewayId(), projectId, station: $('agStation').value, host: $('agHost').value,
    name: $('agName').value.trim(), status: $('agStatus').value,
    hasBarrier: Boolean($('agBarrier')?.checked)
  });
  state.gateways.push(gw);
  const prj = getProject(projectId);
  if (prj && !prj.gatewayId) {
    prj.gatewayId = gw.id;
    prj.station = gw.station;
    prj.stationShort = gw.station;
  }
  if (state.currentProjectId === projectId && state.activeGatewayId === 'MOBILE_NONE') {
    state.activeGatewayId = gw.id;
  }
  showGatewayAfterSave(gw);
  toast(`${gw.id} 已注册至「${prj.shortName}」`);
}

function openAddDeviceModal(presetGwId = null) {
  const scoped = getProjectGateways(state.adminProjectScope);
  const parent = getGateway(presetGwId) || scoped.find(gw => gw.status === state.gatewayStatusFilter) || scoped[0] || state.gateways[0];
  if (!parent) return toast('请先为项目注册网关');
  const location = gw => h(`${getProject(gw.projectId)?.name || ''} · ${gw.station}`);
  const gatewayOptions = state.gateways.map(gw =>
    `<option value="${gw.id}" data-location="${location(gw)}" ${gw.id === parent.id ? 'selected' : ''}>${gw.id} · ${h(gw.name)}</option>`
  ).join('');
  openModal('挂载设备',
    `<form class="gwForm" id="gwForm" onsubmit="event.preventDefault(); confirmAddDevice()">
    <div class="fGroup">
      <label for="adGw">所属网关</label>
      <select id="adGw" onchange="$('adLocation').textContent = this.selectedOptions[0].dataset.location">${gatewayOptions}</select>
      <output class="cellSub" id="adLocation" for="adGw">${location(parent)}</output>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="adName">设备名称</label><input id="adName" required placeholder="例如：东门 100t 称重地磅 / 车头枪机"></div>
      <div class="fGroup"><label for="adType">设备类型与接入协议</label>
        <select id="adType">
          ${Object.entries(FIELD_DEVICE_PROTOCOLS).map(([type, protocol]) =>
            `<option value="${type}">${type} · ${protocol}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="fGroup"><label for="adEnd">接入地址 / 端点</label><input id="adEnd" required placeholder="例如：/dev/ttyS1 (9600bps) 或 rtsp://10.20.1.21/main"></div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="gwForm" class="btn primary">挂载设备</button>`
  );
}

function confirmAddDevice() {
  const gw = getGateway($('adGw').value);
  if (!gw || !validateGatewayForm()) return;
  const name = $('adName').value;
  const type = $('adType').value;
  const endpoint = $('adEnd').value;
  const pending = gw.status === 'offline';
  const prefix = { '称重仪表': 'WB', '车牌识别': 'LPR', '监控枪机': 'CAM', '执法记录仪': 'XJ' }[type] || 'EXT';
  state.devices.push(createFieldDevice(gw, {
    id: `DEV-${prefix}-${String(state.devices.length + 1).padStart(2, '0')}`, name, type, endpoint,
    status: pending ? '待联调' : '在线',
    detail: pending ? '网关离线，等待恢复连接' : '设备已接入，心跳探测正常'
  }));
  showGatewayAfterSave(gw);
  toast(`已将「${name}」挂载至 ${gw.id}（${gw.station}）`);
}

// 6. Members (Create Member + Password + Functional Grants + Project Scope Grants!)
function syncAddMemberRoleUi(role) {
  const box = $('amMemberGrants');
  if (box) box.hidden = role === '管理员';
}

function syncAddMemberLoginUi(loginMode) {
  const box = $('amMemberPwdGroup');
  const inp = $('amMemberPwd');
  const isSso = loginMode === '企业单点登录';
  if (box) box.hidden = isSso;
  if (inp) inp.required = !isSso;
}

function openAddMemberModal() {
  const defaultGrants = ['要货下单', '过磅收货'];
  openModal('新增成员并授权',
    `<form id="memberForm" onsubmit="event.preventDefault(); confirmAddMember()">
    <p class="mLead">平台仅保留「管理员」与「成员」两级系统身份，按具体成员直接授予项目范围权限与业务功能权限；创建后即可用该账号登录。</p>
    <div class="fGrid2">
      <div class="fGroup"><label for="amMemberName">成员姓名</label><input id="amMemberName" required autocomplete="name" placeholder="例如：张三"></div>
      <div class="fGroup"><label for="amMemberAcc">登录账号</label><input id="amMemberAcc" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="例如：zhang.san"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="amMemberRole">系统身份</label>
        <select id="amMemberRole" onchange="syncAddMemberRoleUi(this.value)">
          <option value="成员">成员（按项目与功能点选授权）</option>
          <option value="管理员">管理员（拥有全部平台与项目权限）</option>
        </select>
      </div>
      <div class="fGroup"><label for="amMemberLogin">登录方式</label>
        <select id="amMemberLogin" onchange="syncAddMemberLoginUi(this.value)">
          <option value="本地账号">本地账号</option>
          <option value="企业单点登录">企业单点登录</option>
        </select>
      </div>
    </div>
    <div class="fGroup" id="amMemberPwdGroup">
      <label for="amMemberPwd">初始登录密码</label>
      <div class="pwdWrap">
        <input id="amMemberPwd" type="password" required minlength="6" autocomplete="new-password" placeholder="设置不少于 6 位的初始登录密码">
        <button type="button" class="pwdToggle" aria-pressed="false" aria-label="显示密码" onclick="togglePwdVisibility(this, 'amMemberPwd')">显示</button>
      </div>
    </div>
    <div id="amMemberGrants">
      <div class="fGroup">
        <label>授权项目范围</label>
        ${state.projects.length
          ? `<div class="grantPickGrid">${state.projects.map(p => `<label class="grantPickOpt"><input type="checkbox" name="amProj" value="${p.id}" checked><span>${h(p.name)}</span></label>`).join('')}</div>`
          : `<div class="softSmall" style="margin:0">当前尚未创建工程项目；成员创建后，待新建项目时可随时在此页勾选授权。</div>`}
      </div>
      <div class="fGroup" style="margin-bottom:0">
        <label>业务功能权限</label>
        <div class="grantPickGrid">${ALL_GRANTS.map(g => `<label class="grantPickOpt"><input type="checkbox" name="amGrant" value="${g}" ${defaultGrants.includes(g) ? 'checked' : ''}><span>${g}</span></label>`).join('')}</div>
      </div>
    </div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="memberForm" class="btn primary">创建并生效</button>`
  );
}

function confirmAddMember() {
  if (!validateModalForm('memberForm')) return;
  const name = $('amMemberName').value.trim();
  const account = $('amMemberAcc').value.trim().toLowerCase();
  if (!/^[a-z0-9._-]+$/i.test(account)) return toast('登录账号仅支持字母、数字、点、下划线或连字符');
  if (state.members.some(m => m.account.toLowerCase() === account)) return toast(`账号「${account}」已存在，请更换账号`);

  const sysRole = $('amMemberRole').value;
  const isAdmin = sysRole === '管理员';
  const loginMode = $('amMemberLogin').value;
  const password = loginMode === '本地账号' ? ($('amMemberPwd')?.value || '') : null;
  if (loginMode === '本地账号' && password.length < 6) return toast('本地账号初始密码不能少于 6 位');
  const projectIds = isAdmin ? ['ALL'] : Array.from(document.querySelectorAll('input[name="amProj"]:checked'), el => el.value);
  const grants = isAdmin ? ['全部能力与实例管理'] : Array.from(document.querySelectorAll('input[name="amGrant"]:checked'), el => el.value);

  const id = 'U-' + String(state.members.length + 1).padStart(2, '0');
  state.members.push({
    id,
    name,
    account,
    password,
    type: isAdmin ? 'admin' : 'member',
    sysRole,
    loginMode,
    projectIds,
    grants
  });
  closeModal();
  render();
  toast(`已新增${sysRole}「${name}」（账号 ${account}），可直接登录验证`);
}

function removeMember(uid) {
  const m = state.members.find(x => x.id === uid);
  if (!m) return;
  if (m.id === 'U-01') return toast('初始系统管理员账号不可移除');
  if (m.account === state.account) return toast('不能移除当前正在登录的账号');
  state.members = state.members.filter(x => x.id !== uid);
  render();
  toast(`已移除成员「${m.name}」`);
}

function toggleMemberGrant(uid, grant) {
  const m = state.members.find(x => x.id === uid);
  if (!m || m.sysRole === '管理员') return;
  const idx = m.grants.indexOf(grant);
  if (idx >= 0) m.grants.splice(idx, 1);
  else m.grants.push(grant);
  render();
  toast(`已更新 ${m.name} 的「${grant}」功能授权`);
}

function toggleMemberProject(uid, projectId) {
  const m = state.members.find(x => x.id === uid);
  if (!m || m.sysRole === '管理员') return;
  const prj = getProject(projectId);
  if (!prj) return;
  const idx = m.projectIds.indexOf(projectId);
  if (idx >= 0) {
    m.projectIds.splice(idx, 1);
    if (m.account === state.account && state.currentProjectId === projectId) {
      const next = m.projectIds.find(id => getProject(id));
      if (next) switchActiveProject(next, { silent: true });
      else state.currentProjectId = null;
    }
  } else {
    m.projectIds.push(projectId);
  }
  render();
  toast(`已更新 ${m.name} 的项目范围授权（${prj.shortName}）`);
}
