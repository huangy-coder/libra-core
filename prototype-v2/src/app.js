// Libra Core Prototype V2 - App Shell, State Store & Seed Bootstrap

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
const jobCode = j => 'SF-261217-' + j.id;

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
  toast.t = setTimeout(() => $('toast').classList.remove('open'), 3000);
}
function closeLayer() { if (layer.open) layer.close(); }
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

// ---------- Initial Seed State ----------
function initState() {
  const templates = createInitialTemplates();
  const makeSeedJob = (id, tplKey, plate, currentNodeId, completedNodeIds, at, done = false, extra = {}) => {
    const snap = clone(templates[tplKey]);
    const o = ORDERS[snap.orderKey];
    const j = {
      id, orderKey: snap.orderKey, plate, ship: o.qty, at, snapshot: snap,
      currentNodeId, completedNodeIds: [...completedNodeIds],
      formValues: { pourLocation: o.note, pumpType: '汽车泵送', unloadChecked: completedNodeIds.includes('n_unload') || done, ...(extra.formValues || {}) },
      images: [], logs: [], done, ...extra
    };
    addJobAudit(j, `登记车辆，绑定 ${o.code}，锁定模板快照 ${snap.name} V${snap.version}`, CURRENT_USER, at);
    if (completedNodeIds.includes('n_weigh_in') || done) {
      addJobAudit(j, `执行节点「进场称重」· 毛重 ${fmtKg(o.gross)} · LiteFlow 返回 PASS`, CURRENT_USER, at);
      j.images.push({ label: '进场称重', at });
    }
    if (completedNodeIds.includes('n_unload') || done) {
      addJobAudit(j, `执行节点「卸货验收」· AMIS 表单服务端校验通过`, CURRENT_USER, at);
    }
    if (completedNodeIds.includes('n_weigh_out') || done) {
      addJobAudit(j, `执行节点「出场称重」· 皮重 ${fmtKg(o.tare)}`, CURRENT_USER, at);
      j.images.push({ label: '出场称重', at });
    }
    if (done) {
      j.finalQty = computeJobQty(j);
      addJobAudit(j, `确认收货并锁定不可变确定量 ${fmtQty(j.orderKey, j.finalQty)}`, CURRENT_USER, at);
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
  const requests = [
    {
      id: 1, jobId: 1045, stage: '进场称重', kind: '设备告警',
      reason: 'LPR-01 车牌识别与登记不符，LiteFlow 返回 DEVICE_ALARM，Flowable 网关已路由至周明远审批。',
      at: '09:58:32', who: '周明远', state: '待审批', comment: ''
    }
  ];

  const gatePasses = [
    {
      code: 'GP-261217-1039', jobId: 1044, plate: '浙B·7C112', type: '周材退租离场',
      scope: '盘扣脚手架周材 · 11.40 t', gate: '东门 1 号门岗', validUntil: `${DAY} 14:00`,
      status: '已核销放行', issuedBy: '周明远', issuedAt: '09:18:10'
    }
  ];

  return {
    page: location.hash === '#studio' ? 'templates' : 'work',
    narrow: false,
    drawer: false,
    workbenchMode: 'desk', // 'desk' | 'focus'
    studioView: 'flowable', // 'flowable' | 'liteflow' | 'amis' (Scheme A: Flow-Anchored Drill-Down)
    templateKey: 'mix',
    templates,
    drafts: {},
    selectedFlowNodeId: 'n_weigh_in',
    connectFromNodeId: null,
    selectedChainId: 'chain_weigh_in',
    selectedChainItemUid: null,
    lfSim: { gross: null, tare: null, ship: null, deviceAlarm: false, plateMatch: true },
    lfSimResult: null,
    selectedPageId: 'page_unload',
    selectedAmisBlockUid: null,
    amisViewport: 'pc', // 'pc' | 'h5'
    amisPreviewMode: false,
    amisRightTab: 'props', // 'props' | 'json'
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

let state = initState();
const pendingRequestsCount = () => state.requests.filter(r => r.state === '待审批').length;

// ---------- Navigation & App Shell ----------
const NAV_GROUPS = [
  ['现场作业', ['work', 'LayoutDashboard', '收货工作台'], ['jobs', 'ClipboardList', '物资收发单'], ['orders', 'FileText', '供货依据']],
  ['平台编排（核心）', ['templates', 'Workflow', '业务模板工作室'], ['plugins', 'Plug', '能力插件中心']],
  ['审核与结算', ['requests', 'ClipboardCheck', '异常审批与出门条'], ['bills', 'ReceiptText', '结算草稿']],
  ['设备与授权', ['devices', 'MonitorCheck', '设备管理 · 网关'], ['members', 'Users', '成员与按人授权']]
];

function go(pageKey) {
  $('toast').classList.remove('open');
  state.page = pageKey;
  state.drawer = false;
  closeLayer();
  render();
  window.scrollTo(0, 0);
}

function toggleNav() {
  if (innerWidth <= 960) state.drawer = !state.drawer;
  else state.narrow = !state.narrow;
  const el = document.querySelector('.layout');
  if (el) { el.classList.toggle('narrow', state.narrow); el.classList.toggle('opened', state.drawer); }
}

function openHelpModal() {
  modal('Libra V2 完整系统原型指引', `
    <div class="prose">
      <h3>1. 流程锚定下钻编排（业务模板工作室）</h3>
      <p>进入左侧<b>业务模板工作室</b>，点击<b>新建模板</b>即可从零创建空白模板（无预置复制、无固定业务方向），初始仅含开始与结束事件：</p>
      <p>• <b>自定义流程（Flowable BPMN）</b>：添加作业节点、简单审批节点、排他网关或外部 OA 节点，绑定插件能力并用连线配置分支条件，可随时查看 BPMN 2.0 XML。</p>
      <p>• <b>自定义组件（LiteFlow）</b>：从选中的流程节点直接下钻，从零组合 THEN 串行 / WHEN 并行 / IF 条件组件链并沙箱试跑。</p>
      <p>• <b>自定义页面（amis-editor）</b>：从选中的流程节点直接下钻，从零搭建 AMIS 表单组件与插件专用前端组件，支持 PC/H5 预览与 JSON 双向应用。</p>
      <h3>2. 验证“从零编排 → 发布 V1 → 现场运行”实时闭环</h3>
      <p>完成空白模板编排并点击<b>发布首版 V1</b>，即可直接新建收发单在<b>收货工作台</b>执行你从零搭建的全部节点、LiteFlow 组件链和 AMIS 页面；也可前往<b>能力插件中心</b>安装新 JAR 扩展插件能力。</p>
    </div>`,
    btn('前往业务模板工作室', "go('templates')", 'Workflow') + confirmBtn('进入收货工作台', "go('work')"), true);
}

function openProjectModal() {
  modal('单客户部署实例 · 东澜建设集团（D-12）', `
    ${pair('客户实例', '东澜建设集团（独立容器部署 · 无租户）')}
    ${pair('组织层级', '公司 → 滨江新城二期项目 → 东门 1 号磅房')}
    ${pair('网络模式', '4G + 有线双链路冗余 · 服务端实时确认（D-40）')}
    ${pair('技术栈架构', 'Spring Boot + Flowable + LiteFlow + AMIS + Rust 网关')}`,
    btn('查看设备网关', "go('devices')", 'MonitorCheck', 'primary'));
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
          ${k === 'templates' ? `<span class="coreTag">核心</span>` : ''}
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
        <button type="button" class="navLink" onclick="location.reload()">${ico('RotateCcw', 16)}<span>重置演示</span></button>
      </div>
    </aside>
    <section class="surface">
      <header>
        <div class="row topLeft">
          ${iconBtn('PanelLeft', '展开或收起导航', 'toggleNav()')}
          <span class="sep"></span>
          <button type="button" class="project row" onclick="openProjectModal()">${ico('Building2', 17)}滨江新城二期项目${ico('ChevronDown', 14)}</button>
          <span class="place">东门 1 号磅房</span>
        </div>
        <div class="row headerEnd">
          <span class="sample">单客户实例 · 模拟数据</span>
          <button type="button" class="online row" onclick="go('devices')"><i class="dot"></i>Rust 网关在线</button>
          <div class="bell">${iconBtn('Bell', '待办审批', "go('requests')")}${pend ? '<i></i>' : ''}</div>
          <span class="sep"></span>
          <button type="button" class="row profile" onclick="go('members')"><span class="avatar">林</span><span>${CURRENT_USER}</span></button>
        </div>
      </header>
      <main>${content}</main>
    </section>
  </div>`;
}

function render() {
  const routes = {
    work: workplacePage,
    jobs: jobsPage,
    orders: ordersPage,
    templates: templateStudioPage,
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
