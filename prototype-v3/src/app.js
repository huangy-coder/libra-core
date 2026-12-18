// Libra Prototype V3 - App Shell, Persistence, Multi-Project Switcher & Seed Bootstrap

const $ = id => document.getElementById(id);
const app = $('app');
const layer = $('layer');
const h = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const fmtNum = (v, d = 2) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtKg = v => fmtNum(v, 0) + ' kg';
const fmtQty = (key, v) => {
  const o = getOrderOrDefault(key);
  return fmtNum(v, o.precision ?? 2) + ' ' + (o.unit || 't');
};
const fmtMoney = v => '¥' + fmtNum(v, 2);
const jobCode = j => `${SITE.prefix}-261217-${j.id}`;

let ticks = 10 * 3600 + 26 * 60 + 32;
const clockNow = () => new Date(ticks * 1000).toISOString().slice(11, 19);
setInterval(() => {
  ticks++;
  document.querySelectorAll('.clock').forEach(el => (el.textContent = clockNow()));
}, 1000);

const ico = (name, size = 16) =>
  `<svg class="ico" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name] || ''}</svg>`;
const btn = (text, act, icon = '', style = '', end = '') =>
  `<button type="button" class="btn ${style}" onclick="${act}">${icon ? ico(icon, 15) : ''}${text}${end ? ico(end, 15) : ''}</button>`;
const iconBtn = (icon, label, act) =>
  `<button type="button" title="${label}" aria-label="${label}" class="iconBtn" onclick="${act}">${ico(icon, 18)}</button>`;
const tag = (text, color = 'blue', dot = false) =>
  `<span class="tag ${color}">${dot ? '<i class="dot"></i>' : ''}${text}</span>`;
const pair = (k, v) => `<div class="pair"><span>${k}</span><strong>${v}</strong></div>`;
const boxHead = (t, r = '') => `<div class="row between"><h3>${t}</h3>${r}</div>`;
const link = (s, act, end = '') => btn(s, act, '', 'link', end);
const field = (t, html) => `<label class="field"><span>${t}</span>${html}</label>`;
const seg = (arr, active) =>
  `<div class="seg">${arr.map(([k, s, fn, icon]) => btn(s, fn, icon || '', active === k ? 'on' : '')).join('')}</div>`;
const cancel = () => btn('取消', 'closeLayer()');
const confirmBtn = (s, fn, icon = '') => btn(s, fn, icon, 'primary');
const emptyBox = t => `<div class="empty">${ico('ClipboardCheck', 28)}<span>${t}</span></div>`;
const intro = (t, right = '', more = '') =>
  `<div class="pageHead"><div class="row wrap"><h1>${t}</h1>${more}</div><div class="row tools wrap">${right}</div></div>`;

function renderTable(headers, rows) {
  if (!rows.length) return emptyBox('暂无匹配记录');
  return `<div class="scroll"><table><thead><tr>${headers.map(t => '<th>' + t + '</th>').join('')}</tr></thead><tbody>${rows.map(row => {
    let col = 0;
    return row.replaceAll('<td>', () => `<td data-title="${headers[col++]}">`);
  }).join('')}</tbody></table></div>`;
}

function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('open');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('toast').classList.remove('open'), 2900);
}
function closeLayer() { if (layer.open) layer.close(); layer.replaceChildren(); }
layer.addEventListener('cancel', () => layer.replaceChildren());
function modal(titleText, bodyHtml, footerHtml = '', wide = false) {
  $('toast').classList.remove('open');
  state.drawer = false;
  layer.className = wide ? 'wide' : '';
  layer.innerHTML = `<div class="dialogTitle"><span>${titleText}</span>${iconBtn('X', '关闭', 'closeLayer()')}</div>
    <div class="dialogBody">${bodyHtml}</div>${footerHtml ? '<div class="dialogFoot">' + footerHtml + '</div>' : ''}`;
  if (!layer.open) layer.showModal();
  layer.scrollTop = 0;
}
layer.addEventListener('click', e => {
  const b = layer.getBoundingClientRect();
  if (e.target === layer && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) closeLayer();
});

function copyText(text) {
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  toast('已复制到剪贴板');
}

function zoomCamera(camClass, rear, at) {
  modal((rear ? '车尾' : '车头') + '全景 · 模拟画面',
    `<div class="camera zoom ${camClass} ${rear ? 'rear' : ''}"><span class="photo"></span><span class="stamp">${DAY} ${at || clockNow()}</span></div>`,
    btn('切换视角', `zoomCamera('${camClass}',${!rear},'${at}')`, 'ArrowLeftRight') + confirmBtn('关闭', 'closeLayer()'), true);
}

function addJobAudit(j, event, by = CURRENT_USER, at = clockNow()) {
  j.logs.unshift({ at, event, by });
}

// ---------- Persistence (localStorage per site, safe fallback) ----------
let canStore = true;
function persistState() {
  if (!canStore) return;
  try {
    const payload = {
      plugins: state.plugins,
      members: state.members,
      templates: state.templates,
      drafts: state.drafts,
      customOps: state.customOps,
      customFields: state.customFields,
      jobs: state.jobs,
      requests: state.requests,
      gatePasses: state.gatePasses,
      bills: state.bills,
      currentJobId: state.currentJobId,
      templateKey: state.templateKey,
      ticks
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    canStore = false;
  }
}

function resetCurrentProject() {
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  location.reload();
}

function openResetDemoModal() {
  modal('重置当前项目演示',
    `<p>将清除 <b>${SITE.name}</b> 保存在当前浏览器的模拟单据、自定义组件、草稿与发布版本，并恢复初始示例。其他项目数据不受影响。</p>`,
    cancel() + confirmBtn('确认重置', 'resetCurrentProject()', 'RotateCcw'));
}

// ---------- Seed State Bootstrap ----------
function createFreshState() {
  const templates = createInitialTemplates(SITE);
  const makeSeedJob = (id, tplKey, plate, currentNodeId, completedNodeIds, at, done = false, extra = {}) => {
    const snap = clone(templates[tplKey]);
    const o = ORDERS[snap.orderKey];
    const j = {
      id, orderKey: snap.orderKey, plate, ship: o.qty, at, snapshot: snap,
      currentNodeId, completedNodeIds: [...completedNodeIds],
      gross: completedNodeIds.includes('n_weigh_in') || done ? o.gross : null,
      tare: completedNodeIds.includes('n_weigh_out') || done ? o.tare : null,
      formValues: { pourLocation: o.note, pumpType: '汽车泵送', unloadChecked: completedNodeIds.includes('n_unload') || done, ...(extra.formValues || {}) },
      images: [], logs: [], done, ...extra
    };
    addJobAudit(j, `登记车辆 ${plate}，绑定 ${o.code}，锁定模板 ${snap.name} V${snap.version}`, CURRENT_USER, at);
    if (completedNodeIds.includes('n_weigh_in') || done) {
      addJobAudit(j, `完成节点「进场称重」· 毛重 ${fmtKg(o.gross)} · LiteFlow 返回 PASS`, CURRENT_USER, at);
      j.images.push({ label: '进场称重', at });
    }
    if (completedNodeIds.includes('n_unload') || done) {
      addJobAudit(j, `完成节点「卸货验收」· 表单服务端校验通过`, CURRENT_USER, at);
    }
    if (completedNodeIds.includes('n_weigh_out') || done) {
      addJobAudit(j, `完成节点「出场称重」· 皮重 ${fmtKg(o.tare)}`, CURRENT_USER, at);
      j.images.push({ label: '出场称重', at });
    }
    if (done) {
      j.finalQty = computeTemplateQuantity(snap, o.gross, o.tare, o.qty, j.formValues).value;
      addJobAudit(j, `确认收货并锁定确定量 ${fmtQty(j.orderKey, j.finalQty)}`, CURRENT_USER, at);
    }
    return j;
  };

  const jobs = [
    makeSeedJob(1048, 'mix', '浙A·6K327', 'n_weigh_in', [], '10:23:16', false),
    makeSeedJob(1047, 'steel', '浙A·9H561', 'n_unload', ['n_weigh_in'], '10:16:04', false, { formValues: { batchNo: 'SG-202612-8841', bundleCount: 10, unloadChecked: false } }),
    makeSeedJob(1046, 'return', '浙A·8T219', 'n_count', [], '10:11:30', false, { formValues: { returnBundle: 420, damagePct: 1.5, unloadChecked: false } }),
    makeSeedJob(1045, 'mix', '浙A·3P896', 'n_weigh_in', [], '09:57:10', false),
    makeSeedJob(1044, 'mix', '浙A·1F206', 'n_end', ['n_weigh_in', 'n_unload', 'n_weigh_out', 'n_qty'], '09:36:41', true),
    makeSeedJob(1043, 'steel', '浙D·8G309', 'n_end', ['n_weigh_in', 'n_unload', 'n_weigh_out', 'n_qty'], '09:04:15', true)
  ];

  const flagged = jobs.find(x => x.id === 1045);
  flagged.images.push({ label: '设备告警', at: '09:58:32' });
  const requests = [];
  if (SITE.alarmPolicy === 'review') {
    requests.push({
      id: 1, jobId: 1045, stage: '进场称重', kind: '设备告警',
      reason: 'LPR-01 车牌识别与登记不符，LiteFlow 返回 DEVICE_ALARM，网关已路由至周明远审批。',
      at: '09:58:32', who: '周明远', state: '待审批', comment: ''
    });
  } else {
    addJobAudit(flagged, '设备告警观测已自动留证放行（项目策略：仅留证）', SITE.gateway, '09:58:32');
  }

  const gatePasses = [
    {
      code: 'GP-261217-1039', jobId: 1044, plate: '浙B·7C112', type: '周材退租离场',
      scope: '盘扣脚手架周材 · 11.40 t', gate: SITE.gate.replace('磅房', '门岗'), validUntil: `${DAY} 14:00`,
      status: '已核销放行', issuedBy: '周明远', issuedAt: '09:18:10'
    }
  ];

  return {
    page: 'work',
    narrow: false,
    drawer: false,
    workbenchMode: location.hash === '#focus' ? 'focus' : 'desk',
    studioView: 'flowable',
    studioFull: false,
    flowCompact: false,
    flowZoom: 1,
    paletteQuery: '',
    chainPaletteQuery: '',
    amisPaletteQuery: '',
    templateKey: 'mix',
    plugins: clone(INITIAL_PLUGINS),
    members: clone(INITIAL_MEMBERS),
    templates,
    drafts: {},
    undoMap: {},
    customOps: [],
    customFields: [],
    selectedFlowNodeId: 'n_weigh_in',
    connectFromNodeId: null,
    selectedChainId: 'chain_weigh_in',
    selectedChainItemUid: null,
    lfSim: { gross: null, tare: null, ship: null, deviceAlarm: false, plateMatch: true },
    lfSimResult: null,
    selectedPageId: 'page_unload',
    selectedAmisBlockUid: null,
    amisViewport: 'pc',
    amisPreviewMode: false,
    amisRightTab: 'props',
    amisPreviewValues: {},
    jobs,
    currentJobId: 1048,
    jobTab: 'active',
    jobsListTab: 'all',
    jobSearch: '',
    traceExpanded: false,
    requests,
    reqTab: 'approvals',
    reqFilter: 'pending',
    gatePasses,
    bills: []
  };
}

let state = null;
state = createFreshState();

function hydrateFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.plugins) state.plugins = saved.plugins;
    if (saved.members) state.members = saved.members;
    if (saved.templates) state.templates = saved.templates;
    if (saved.drafts) state.drafts = saved.drafts;
    if (saved.customOps) state.customOps = saved.customOps;
    if (saved.customFields) state.customFields = saved.customFields;
    if (saved.jobs?.length) state.jobs = saved.jobs;
    if (saved.requests) state.requests = saved.requests;
    if (saved.gatePasses) state.gatePasses = saved.gatePasses;
    if (saved.bills) state.bills = saved.bills;
    if (saved.currentJobId && state.jobs.some(j => j.id === saved.currentJobId)) state.currentJobId = saved.currentJobId;
    if (saved.templateKey && state.templates[saved.templateKey]) state.templateKey = saved.templateKey;
    if (saved.ticks) ticks = saved.ticks;
  } catch {}
}

hydrateFromStorage();

const pendingRequestsCount = () => state.requests.filter(r => r.state === '待审批').length;

// ---------- Navigation & Shell ----------
const NAV_GROUPS = [
  ['现场作业', ['work', 'LayoutDashboard', '现场工作台'], ['jobs', 'ClipboardList', '作业单据'], ['orders', 'FileText', '供货依据']],
  ['平台编排', ['templates', 'Layers3', '业务模板'], ['studio', 'Workflow', '模板工作室'], ['plugins', 'Blocks', '能力插件中心']],
  ['审核与结算', ['requests', 'ClipboardCheck', '审批与出门条'], ['bills', 'ReceiptText', '供应侧结算']],
  ['设备与授权', ['devices', 'MonitorCheck', '设备管理 · 网关'], ['members', 'Users', '成员与授权']]
];

const VALID_PAGES = new Set(NAV_GROUPS.flatMap(([, ...items]) => items.map(([k]) => k)));

function applyHashRoute() {
  const hash = location.hash.slice(1);
  if (hash === 'inspection' && state.templates.inspection) {
    state.templateKey = 'inspection';
    state.page = 'studio';
    state.studioView = 'flowable';
    state.selectedFlowNodeId = 'n_gw_slump';
    return;
  }
  if (VALID_PAGES.has(hash)) state.page = hash;
}
applyHashRoute();
window.addEventListener('hashchange', () => { applyHashRoute(); render(); });

function go(pageKey) {
  $('toast').classList.remove('open');
  state.page = pageKey;
  state.drawer = false;
  state.studioFull = false;
  closeLayer();
  render();
  window.scrollTo(0, 0);
  history.replaceState(null, '', '#' + pageKey);
}

function toggleNav() {
  if (innerWidth <= 960) state.drawer = !state.drawer;
  else state.narrow = !state.narrow;
  const el = document.querySelector('.layout');
  if (el) { el.classList.toggle('narrow', state.narrow); el.classList.toggle('opened', state.drawer); }
}

function openProjectSwitchModal() {
  modal('切换项目 · 东澜建设集团', `
    <p class="sub">单客户独立实例下按项目隔离模板与单据。两个项目共用同一套插件，但配置了不同的告警策略与作业步骤。</p>
    ${SITES.map(s => `<button type="button" class="pick projectPick" onclick="switchSite(${s.id})">
      <div style="text-align:left"><b>${s.name} · ${s.gate}</b><div class="subSmall">${s.summary}</div></div>
      ${s.id === SITE.id ? tag('当前项目', 'green', true) : ico('ChevronRight', 16)}
    </button>`).join('')}`,
    btn('查看设备网关', "go('devices')", 'MonitorCheck'));
}

function switchSite(targetId) {
  if (targetId === SITE.id) return closeLayer();
  persistState();
  location.href = `${location.pathname}?site=${targetId}#${state.page}`;
}

function openHelpModal() {
  modal('Libra 融合版原型交互指引', `
    <div class="prose">
      <h3>1. 从空白画布搭建任意流程</h3>
      <p>进入<b>业务模板 → 新建模板</b>，仅填名称即可进入空白 Flowable 画布。可搭建纯表单的「现场安全巡检」（无车辆、不占额度、不进结算），或组合快捷业务节点搭建「独立过磅放行」。</p>
      <h3>2. 三合一模板工作室（Flowable + LiteFlow + AMIS）</h3>
      <p>• <b>流程编排</b>：支持 2D 自由拖拽连线、自动整理、缩放与紧凑清单视图切换；排他网关同时支持<b>插件结果码</b>与<b>前置表单字段条件</b>（如 <code>坍落度 ≥ 180</code>），并可查看 BPMN 2.0 XML。</p>
      <p>• <b>组件编排</b>：支持 LiteFlow <code>THEN</code> 串行、<code>WHEN</code> 并行、<code>IF</code> 条件分支与实时 EL 表达式，内置沙箱试跑并支持将定额扣重等配置<b>存为我的组件</b>复用。</p>
      <p>• <b>页面设计</b>：自由混排 AMIS 标准控件、插件专用硬件组件（读数仪、双路监控、手写签字、出门条）与<b>我的控件</b>，支持 PC / 移动 H5 实时预览与 AMIS JSON 双向应用。</p>
      <h3>3. 体验完整端到端闭环</h3>
      <p>可在<b>业务模板</b>打开「混凝土加检收货」直接试跑坍落度 179 vs 180 路由及 480 kg 泵管残料扣重；在<b>能力插件中心</b>安装非官方 JAR 扩展新能力；在<b>供应侧结算</b>体验锁定确定量、商务调整与版本重算；在顶部切换<b>城北高架三标段</b>对比同一称重插件的不同告警策略。</p>
    </div>`,
    btn('打开业务模板', "go('templates')", 'Layers3') +
    (state.templates.inspection ? confirmBtn('体验混凝土加检示例', "closeLayer();openTemplateInStudio('inspection')", 'Play') : confirmBtn('进入现场工作台', "go('work')")), true);
}

function renderShell(content) {
  const pend = pendingRequestsCount();
  const navHtml = NAV_GROUPS.map(([title, ...items]) => `
    <div class="navGroup">
      <div class="navTitle">${title}</div>
      ${items.map(([k, icon, label]) => `
        <button type="button" title="${label}" class="navLink ${state.page === k ? 'selected' : ''}" onclick="go('${k}')">
          ${ico(icon, 18)}<span>${label}</span>
          ${k === 'requests' && pend ? `<span class="num">${pend}</span>` : ''}
        </button>`).join('')}
    </div>`).join('');

  return `<div class="layout ${state.narrow ? 'narrow' : ''} ${state.drawer ? 'opened' : ''}">
    <div class="scrim" onclick="toggleNav()"></div>
    <aside class="sidebar">
      <button type="button" class="brand" onclick="go('work')" aria-label="Libra 工程现场作业平台">
        <svg width="34" height="33" viewBox="0 0 38 36" fill="none"><path d="M2 22L11 2H21L12 22H2Z" fill="#255DFF"/><path d="M16 22L22.6 7H32L25.5 22H16Z" fill="#73ABFF"/><path d="M2 25H36L32 34H9L2 25Z" fill="#1745DE"/></svg>
        <span>Libra</span>
      </button>
      <nav>${navHtml}</nav>
      <div class="sideFoot">
        <button type="button" class="navLink" onclick="openHelpModal()">${ico('CircleHelp', 17)}<span>交互指引</span></button>
        <button type="button" class="navLink" onclick="openResetDemoModal()">${ico('RotateCcw', 16)}<span>重置演示</span></button>
      </div>
    </aside>
    <section class="surface">
      <header>
        <div class="row topLeft">
          ${iconBtn('PanelLeft', '展开或收起导航', 'toggleNav()')}
          <span class="sep"></span>
          <button type="button" class="project row" onclick="openProjectSwitchModal()">${ico('Building2', 17)}${SITE.name}${ico('ChevronDown', 14)}</button>
          <span class="place">${SITE.gate}</span>
        </div>
        <div class="row headerEnd">
          <span class="sample">单客户实例 · 模拟数据</span>
          <button type="button" class="online row" onclick="go('devices')"><i class="dot"></i>Rust 网关在线</button>
          <div class="bell">${iconBtn('Bell', '待办审批', "go('requests')")}${pend ? '<i></i>' : ''}</div>
          <span class="sep"></span>
          <button type="button" class="row profile" onclick="go('members')"><span class="avatar">林</span><span>${CURRENT_USER}</span></button>
        </div>
      </header>
      <main class="${state.page === 'studio' ? 'studioMain' : ''}">${content}</main>
    </section>
  </div>`;
}

function render() {
  const routes = {
    work: workplacePage,
    jobs: jobsPage,
    orders: ordersPage,
    templates: templatesCatalogPage,
    studio: studioPage,
    plugins: pluginCenterPage,
    requests: requestsPage,
    bills: billsPage,
    devices: devicesPage,
    members: membersPage
  };
  const fn = routes[state.page] || workplacePage;
  app.innerHTML = renderShell(fn());
}

render();
