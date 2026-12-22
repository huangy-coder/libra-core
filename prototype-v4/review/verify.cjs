const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { isDeepStrictEqual } = require('util');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ROOT = path.resolve(__dirname, '..');
const OUT = __dirname;
const testSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><rect width="240" height="120" fill="#15568f"/></svg>';

const sleep = ms => new Promise(r => setTimeout(r, ms));

function startServer() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'));
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      if (req.url === '/proof/REC-261217-1048.svg') {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
        return res.end(testSvg);
      }
      // Exercise the real image error handler without generating a network error in Chrome.
      if (req.url === '/proof/broken.png') {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        return res.end('invalid PNG');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function connectCDP(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json());
      const page = list.find(t => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        return ws;
      }
    } catch {}
    await sleep(150);
  }
  throw new Error('Failed to connect to Chrome CDP');
}

(async () => {
  const { server, port: httpPort } = await startServer();
  const cdpPort = 9333 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    `http://127.0.0.1:${httpPort}/`
  ], { stdio: 'ignore' });

  const errors = [];
  let ws;
  try {
    ws = await connectCDP(cdpPort);
    let seq = 1;
    const pending = new Map();
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
      } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) {
        errors.push(`[console.${msg.params.type}] ` + msg.params.args.map(arg => arg.value ?? arg.description).join(' '));
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        const { source, text, url } = msg.params.entry;
        errors.push(`[${source}] ${text} ${url || ''}`);
      }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = seq++;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    const viewport = { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false };
    await send('Emulation.setDeviceMetricsOverride', viewport);
    await sleep(450);

    const evalJs = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };

    const assertIncludes = async (needle, label) => {
      const txt = await evalJs(`document.getElementById('app').innerText`);
      if (!txt.includes(needle)) errors.push(`[${label}] Expected text "${needle}" not found`);
    };

    const changeProject = async (selector, projectId) => {
      const sidebarCounts = () => evalJs(`[...document.querySelectorAll('.railCount')].map(el => el.innerText).join(',')`);
      const before = await sidebarCounts();
      await evalJs(`(() => {
        const picker = document.querySelector('${selector}');
        picker.value = '${projectId}';
        picker.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      const value = await evalJs(`document.querySelector('${selector}').value`);
      if (value !== projectId) errors.push(`${selector} expected ${projectId}, got ${value}`);
      if (await sidebarCounts() !== before) errors.push(`${selector} changed company totals on switch to ${projectId}`);
    };

    const snap = async (name, fullPage = false) => {
      await sleep(220);
      const dims = await evalJs(`({
        vw: window.innerWidth, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        admin: state.screen === 'admin',
        gateways: state.adminTab === 'gateways',
        top: document.querySelector('.adminTop')?.innerText || '',
        topPicker: !!document.querySelector('.adminTop select'),
        overflow: [...document.querySelectorAll('.adminContent :is(.tableShell, .tableCard .scroll, .toolbarRow, .gwCard, .gwTelemetry, .gwDeviceTable, .gwCaps, .gwMatrix, .gwFit, .studioPageHead, .designHead), .aeToolbar, .aeWorkspace, .aeDrawerBody, .aeInspectorBody, .aeRegionAction, .aeBlockActions, .aeEmptyPage, .aeCanvas, .aePage, .wbPageLayout, .wbPageAside, .wbPageMain, .wbPageBody, .amisGrid, .amisColumns, .amisBlockInner, .wbStandaloneRibbon, .wbActionRow, .scaleBezelMain, .wbGatewayBar, .wbGuardReason')]
          .filter(el => el.scrollWidth > el.clientWidth)
          .map(el => el.className + ' ' + el.scrollWidth + ' > ' + el.clientWidth)
      })`);
      // 网关管理 is a valid module title. No project or gateway status belongs in the company bar.
      const bar = dims.gateways ? dims.top.replace(/^网关管理/, '') : dims.top;
      if (dims.admin && (!bar.includes('东澜建设集团') || /当前项目|网关|GW-|在线/.test(bar) || dims.topPicker)) {
        errors.push(`Unexpected admin header on ${name}: ${dims.top}`);
      }
      if (fullPage) await send('Emulation.setDeviceMetricsOverride', { ...viewport, height: dims.sh });
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      if (fullPage) await send('Emulation.setDeviceMetricsOverride', viewport);
      fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'));
      const ok = dims.sw <= dims.vw && !dims.overflow.length;
      console.log(`[SNAP] ${name} | vw=${dims.vw} sw=${dims.sw} ${ok ? 'OK' : 'OVERFLOW!'}`);
      if (dims.sw > dims.vw) errors.push(`Horizontal overflow on ${name}: sw=${dims.sw} > vw=${dims.vw}`);
      if (dims.overflow.length) errors.push(`Internal overflow on ${name}: ${dims.overflow.join(', ')}`);
    };

    const click = selector => evalJs(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const setInput = (selector, value, event = 'input') => evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('${event}', {bubbles: true}));
    })()`);
    const check = group => async (expr, label) => {
      if (!await evalJs(expr)) errors.push(`[${group}] ${label} failed`);
      else console.log(`[${group}] ${label} OK`);
    };
    const checkClerk = check('CLERK');
    const checkReceiving = check('RECEIVING');
    const checkGateway = check('GATEWAYS');
    const checkAmis = check('AMIS');

    const assertFullBleedWorkbench = async label => {
      const view = await evalJs(`(() => {
        const bar = document.querySelector('.slimBar');
        const page = document.querySelector('.wbLivePage > .wbPageLayout');
        const rect = page.getBoundingClientRect();
        const css = getComputedStyle(page);
        const nav = document.querySelectorAll('.clerkNav').length;
        const tab = bar.querySelector('nav,[role=tab]') || /要货订单|过磅收货台/.test(bar.innerText);
        const overflow = [...document.querySelectorAll('.clerkShell,.slimBar,.wbLivePage,.wbPageLayout,.wbPageMain,.wbPageAside,.wbPageBody,.wbPageDock,.wbSteps,.wbActionRow,.amisGrid,.amisBlockInner,.scaleBezelMain,.wbGatewayBar,.wbGuardReason,.slideSheet,.sheetContent,.stepExecList,.stageDraftSheet,.esignPad')]
          .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className);
        return { nav, tab: !!tab, brandOnly: bar.querySelector('.barLeft').children.length === 1 &&
            bar.querySelector('.barLeft .brandName')?.textContent === 'Libra',
          left: rect.left, top: rect.top, width: rect.width, bottom: rect.bottom,
          vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, barBottom: bar.getBoundingClientRect().bottom,
          frameless: css.margin === '0px' && css.padding === '0px' && css.borderTopWidth === '0px' && css.borderRadius === '0px',
          overflow };
      })()`);
      console.log(`[BLEED] ${label} | ${view.vw}x${view.vh} left=${view.left} top=${view.top} width=${view.width} bottom=${view.bottom} nav=${view.nav} tabs=${view.tab} overflow=${view.overflow.length}`);
      if (view.nav || view.tab || !view.brandOnly || !view.frameless || view.sw > view.vw || view.overflow.length ||
          Math.abs(view.left) > 1 || Math.abs(view.width - view.vw) > 1 || view.barBottom !== 56 ||
          Math.abs(view.top - view.barBottom) > 1 || view.bottom < view.vh - 1) {
        errors.push(`[BLEED] ${label} ${JSON.stringify(view)}`);
      }
    };

    const assertMobileWorkbench = async (label, exercise) => {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      try {
        await sleep(100);
        await assertFullBleedWorkbench(label + ' mobile');
        await checkClerk('innerWidth === 390 && innerHeight === 844', 'mobile viewport stays at 390 × 844');
        if (exercise) await exercise();
      } finally {
        await send('Emulation.setDeviceMetricsOverride', viewport);
      }
    };
    const assertLoginRoute = async (account, screen, tab, title) => {
      const route = await evalJs(`({
        account: state.account, name: state.userName, sysRole: state.userSysRole,
        screen: state.screen, role: state.role, tab: state.screen === 'clerk' ? state.clerkTab : state.adminTab,
        title: document.querySelector(state.screen === 'clerk' ? '.wbPageTitle h2' : '#app h1')?.textContent
      })`);
      console.log(`[LOGIN] ${route.account} -> ${route.screen} / ${route.tab} (${route.title}, ${route.name}, ${route.sysRole})`);
      const sysRole = screen === 'admin' ? '管理员' : '成员';
      if (route.account !== account || route.screen !== screen || route.role !== screen ||
          route.sysRole !== sysRole || route.tab !== tab || route.title !== title) {
        errors.push(`[login] Expected ${account} -> ${screen} / ${tab} (${title}), got ${JSON.stringify(route)}`);
      }
      if (screen === 'clerk') {
        await checkClerk(`state.activeReceiptId === getActiveReceipts()[0]?.id && !state.clerkSheet`, 'login selects first active receipt');
        await assertFullBleedWorkbench(account);
      }
    };

    // 1. Sign in directly to the member's first authorized project
    await snap('01-login.png');
    for (const [selector, expected] of [['.loginEditorial', 0], ['.loginSitePill', 0], ['.loginCard', 1]]) {
      const count = await evalJs(`document.querySelectorAll('${selector}').length`);
      console.log(`[LOGIN] ${selector} count = ${count}`);
      if (count !== expected) errors.push(`[login] Expected ${expected} ${selector} elements, got ${count}`);
    }
    await evalJs(`submitLogin(); document.getElementById('toast').classList.remove('open');`);
    await assertLoginRoute('lin.jianing', 'clerk', 'workbench', '进场称重工作台页');
    await assertIncludes('林嘉宁', 'clerk-user');
    await assertIncludes('退出登录', 'clerk-logout');
    const initAuthPrjs = await evalJs(`getAuthorizedProjects().map(p => p.id)`);
    if (initAuthPrjs.length !== 2) errors.push(`Expected 2 initially authorized projects, got ${initAuthPrjs.length}`);
    if (await evalJs('state.currentProjectId') !== initAuthPrjs[0]) errors.push('Login did not select the first authorized project');

    // Orders, queue and receipt history are drawers on the live designer page.
    await checkClerk(`state.activeReceiptId === 'REC-261217-1048' && !document.querySelector('.slideSheet')`, 'land directly on entry weighing');
    await checkReceiving(`getProjectOrders().length === 5 && getProjectReceipts().length === 6 &&
      getActiveReceipts().length === 4 && getActiveReceipts().some(r =>
        r.id === 'REC-261217-1051' && r.orderId === 'ORD-2612-021' && r.receivingMode === 'manual_count')`,
      'PRJ-001 includes the active manual-count receipt among its five orders');
    await assertMobileWorkbench('05-clerk-workbench-step1');
    await evalJs(`toggleClerkSheet('queue')`);
    await checkClerk(`document.querySelectorAll('.slideSheet .queueRow').length === getActiveReceipts().length &&
      document.querySelector('.sheetFoot').innerText.includes('新建要货订单')`, 'queue shows project vehicles and creation shortcut');
    await click('.sheetFoot .primary');
    await checkClerk(`state.clerkTab === 'workbench' && state.clerkSheet === 'orders' &&
      document.querySelectorAll('.orderRow').length === getProjectOrders().length && !document.querySelector('.slideSheet').innerText.includes('ORD-2612-101')`,
      'queue opens project-only orders over workbench');
    await click('[data-order-filter="completed"]');
    await checkClerk(`document.querySelectorAll('.orderRow').length === 1 && !!document.querySelector('[data-order-id="ORD-2612-015"]')`, 'completed filter');
    await click('[data-order-filter="active"]');
    await evalJs(`document.querySelector('.orderToolbar input').focus()`);
    await setInput('.orderToolbar input', '018');
    await checkClerk(`document.activeElement === document.querySelector('.orderToolbar input') &&
      document.querySelectorAll('.orderRow').length === 1 && !!document.querySelector('[data-order-id="ORD-2612-018"]')`, 'order search preserves typing focus');
    await click('.orderActions .cellLink');
    await checkClerk(`document.querySelectorAll('.trayRecItem').length === getOrderReceipts('ORD-2612-018').length`, 'order drawer retains receipt history');
    await click('[data-order-action="receive"]');
    await checkClerk(`state.activeReceiptId === 'REC-261217-1048' && !state.clerkSheet`, 'enter weighing closes drawer');
    await click('[data-wb-action="detail"]');
    await checkClerk(`!!document.querySelector('.slideSheet .logRow') && !!document.querySelector('.slideSheet .metaStrip')`, 'detail drawer shows current order and audit log');
    await click('.sheetFoot .primary');
    await checkClerk(`state.clerkSheet === 'orders'`, 'detail links back to project orders');
    const orderCount = await evalJs('getProjectOrders().length');
    await click('.orderToolbar .primary');
    await checkClerk(`$('layer').open && !!$('noContract')`, 'orders drawer opens new order form');
    await setInput('#noReceivingMode', 'weighbridge_inspect', 'change');
    await checkClerk(`$('noModeTplHint').innerText.includes('混凝土加检收货')`, 'new order previews the selected receiving mode');
    await click('#layer .mFoot .primary');
    await checkClerk(`getProjectOrders().length === ${orderCount + 1} && state.clerkSheet === 'orders' &&
      document.querySelector('.orderRow').dataset.orderId === getProjectOrders()[0].id &&
      !!document.querySelector('.orderRow [data-order-action="dispatch"]')`, 'new order appears immediately with dispatch action');
    await checkClerk(`getProjectOrders()[0].receivingMode === 'weighbridge_inspect' &&
      getOrderTemplate(getProjectOrders()[0]).key === 'inspection'`, 'new order retains its receiving mode');
    await click('.sheetHead button');
    await evalJs(`$('toast').classList.remove('open')`);
    await assertIncludes('商品混凝土收货 V3', 'clerk-wb-step1');
    await assertIncludes('确认毛重并放行卸货', 'clerk-wb-step1-dock');
    await assertFullBleedWorkbench('05-clerk-workbench-step1');
    await snap('05-clerk-workbench-step1.png');

    await evalJs(`submitCurrentWorkbenchStep(); document.getElementById('toast').classList.remove('open');`);
    await assertIncludes('卸货验收工作台页', 'clerk-wb-step2');
    await assertFullBleedWorkbench('06-clerk-workbench-step2');
    await snap('06-clerk-workbench-step2.png');

    await evalJs(`toggleUnloadCheck(true); submitCurrentWorkbenchStep(); submitCurrentWorkbenchStep(); document.getElementById('toast').classList.remove('open');`);
    await assertIncludes('数量认定与订单回写', 'clerk-wb-step4');
    await assertFullBleedWorkbench('07-clerk-workbench-step4');
    await snap('07-clerk-workbench-step4.png');
    await evalJs(`submitCurrentWorkbenchStep();`);
    await assertIncludes('本车收货已完成并锁量', 'clerk-wb-done');
    await assertFullBleedWorkbench('completed receipt');
    await click('.stageDraftSheet .sheetActions button');
    await checkClerk(`state.clerkSheet === 'orders' && state.clerkTab === 'workbench'`, 'completed receipt opens project orders');
    await click('.sheetHead button');

    // 3. Admin Multi-Project Management + Scoping + Member Project Grants
    await evalJs(`logoutApp(); state.account = 'admin'; submitLogin(); document.getElementById('toast').classList.remove('open');`);
    await assertLoginRoute('admin', 'admin', 'projects', '项目管理');
    await assertIncludes('赵承启', 'admin-user');
    await assertIncludes('滨江新城二期项目', 'admin-projects');
    await assertIncludes('城北高架三标段', 'admin-projects');
    await assertIncludes('钱塘物流园一期', 'admin-projects');
    const adminView = await evalJs(`({
      top: document.querySelector('.adminTop').innerText.split(/\\s+/).join(' '),
      supply: [...document.querySelectorAll('.railGroupBtns')].find(group => group.innerText.includes('供应商管理'))?.innerText || '',
      tabs: [...document.querySelectorAll('.railGroupBtns .railBtnLeft span')].map(el => el.textContent),
      counts: [...document.querySelectorAll('.ledgerTable tbody tr')].map(row => row.innerText.match(/[0-9]+ 网关 · [0-9]+ 设备/)?.[0]),
      templates: [...document.querySelectorAll('.railBtn')].find(btn => btn.innerText.includes('业务模板')).querySelector('.railCount').innerText,
      current: document.querySelector('.ledgerTable tbody').innerText.includes('当前视角')
    })`);
    const grouped = adminView.supply.includes('供应侧结算');
    console.log(`[ADMIN] ${adminView.top} | suppliers + settlement grouped=${grouped} | 当前视角=${adminView.current} | company templates=${adminView.templates}`);
    if (!grouped) errors.push('供应侧结算 and 供应商管理 must share one sidebar group');
    if (!adminView.tabs.includes('网关管理') || adminView.tabs.includes('设备管理')) errors.push('Admin sidebar must use 网关管理');
    if (adminView.counts.join(',') !== '2 网关 · 7 设备,1 网关 · 3 设备,1 网关 · 2 设备') errors.push('Wrong gateway/device totals in project rows');
    if (adminView.templates !== '8') errors.push('Expected six shared and two project-specific templates company-wide');
    if (adminView.current) errors.push('Unexpected 当前视角 badge in project rows');
    await snap('18-admin-projects.png');

    // Leave each ledger filtered to check that the next one opens company-wide.
    const readLedger = () => evalJs(`(() => {
      const rows = [...document.querySelectorAll('.ledgerTable tbody tr')];
      return {
        filter: document.querySelector('.toolbarRow select')?.value,
        count: rows.length,
        allInProject2: rows.every(row => row.innerText.includes(getProject('PRJ-002').shortName)),
        total: Number(document.querySelector('.railBtn.on .railCount').innerText),
        workspace: state.currentProjectId
      };
    })()`);
    for (const [tab, total, scoped, png] of [
      ['contracts', 7, 2, '08-admin-contracts.png'],
      ['settlement', 5, 1, '23-admin-settlement.png']
    ]) {
      await evalJs(`setAdminTab('${tab}')`);
      const all = await readLedger();
      if (all.filter !== 'all' || all.count !== total || all.total !== total) errors.push(`[${tab}] Expected ${total} company records, got ${JSON.stringify(all)}`);
      await snap(png);
      await changeProject('.toolbarRow select', 'PRJ-002');
      const filtered = await readLedger();
      console.log(`[LEDGER] ${tab} default=${all.filter} (${all.count}), PRJ-002=${filtered.count}, sidebar=${filtered.total}, workspace=${filtered.workspace}`);
      if (filtered.count !== scoped || !filtered.allInProject2) errors.push(`[${tab}] Expected ${scoped} records from PRJ-002`);
      if (filtered.workspace !== all.workspace) errors.push(`[${tab}] Filter changed workspace`);
    }

    // Verify the project -> gateway -> field device hierarchy before adding another project.
    await evalJs(`[...document.querySelectorAll('.railGroupBtns .railBtn')].find(btn => btn.innerText.includes('网关管理')).click()`);
    const readGateways = () => evalJs(`({
      filter: document.querySelector('.gwFilters select').value,
      sidebar: Number(document.querySelector('.railBtn.on .railCount').innerText),
      workspace: state.currentProjectId,
      metrics: [...document.querySelectorAll('.gwMetrics strong')].map(el => el.textContent.trim()),
      cards: Object.fromEntries([...document.querySelectorAll('.gwCard')].map(card => [
        card.querySelector('.gwCode').textContent,
        [...card.querySelectorAll('.gwDeviceTable tbody tr td:first-child .mono')].map(el => el.textContent)
      ]))
    })`);
    const expectedCards = {
      'GW-EAST-01': ['DEV-WB01', 'DEV-LPR1', 'DEV-CAM1', 'DEV-CAM2', 'DEV-XJ08'],
      'GW-EAST-02': ['DEV-WB04', 'DEV-CAM4'],
      'GW-SOUTH-02': ['DEV-WB02', 'DEV-LPR2', 'DEV-CAM3'],
      'GW-WEST-03': ['DEV-WB03', 'DEV-LPR3']
    };
    const gatewayCount = Object.keys(expectedCards).length;
    const deviceCount = Object.values(expectedCards).flat().length;
    const network = await readGateways();
    console.log(`[GATEWAYS] 网关管理, ${network.filter}, sidebar=${network.sidebar}, ${network.metrics.join(' | ')}, ${JSON.stringify(network.cards)}`);
    if (network.filter !== 'all' || network.sidebar !== gatewayCount || network.metrics.join(',') !== '4台,4 / 4 台,12台,91.7%' ||
        JSON.stringify(network.cards) !== JSON.stringify(expectedCards)) errors.push('Unexpected company gateway inventory');
    if (!await evalJs(`state.gateways.length === ${gatewayCount} && state.devices.length === ${deviceCount} && state.devices.every(d => {
      const gw = getGateway(d.gatewayId);
      return gw && gw.projectId === d.projectId && gw.station === d.station;
    })`)) errors.push('Every physical device must match its gateway project and station');
    for (const label of ['试运行', '待联调', '10.25.1.14:8000', 'Rust v1.4.2', 'Rust v1.4.0']) await assertIncludes(label, 'gateways');
    const checkProfile = (id, lpr, cameras, barrier) => checkGateway(`(() => {
      const profile = document.querySelector('[data-gateway-caps="${id}"]');
      const caps = getGatewayCapabilities('${id}');
      const has = (key, status, label) => {
        const tag = profile?.querySelector('[data-capability="' + key + '"]');
        return caps[key] === status && tag?.dataset.capState === status && tag.innerText.includes(label);
      };
      const labels = { ONLINE: '在线', UNCONFIGURED: '未配置', OFFLINE: '离线故障' };
      return has('SCALE','ONLINE','在线') && has('LPR','${lpr}',labels.${lpr}) &&
        has('BARRIER','${barrier}',labels.${barrier}) && caps.cameraChannels === ${cameras} &&
        has('CAMERA', '${cameras ? 'ONLINE' : 'UNCONFIGURED'}', '${cameras ? cameras + '路在线' : '未配置'}');
    })()`, `${id} SCALE=ONLINE LPR=${lpr} CAMERA=${cameras}路 BARRIER=${barrier}`);
    await checkProfile('GW-EAST-01', 'ONLINE', 2, 'ONLINE');
    await checkProfile('GW-EAST-02', 'UNCONFIGURED', 1, 'UNCONFIGURED');
    await checkProfile('GW-SOUTH-02', 'ONLINE', 1, 'ONLINE');
    await checkProfile('GW-WEST-03', 'OFFLINE', 0, 'UNCONFIGURED');
    await snap('24-admin-gateways.png', true);
    await click('[data-device-fault="DEV-LPR1"]');
    await checkProfile('GW-EAST-01', 'OFFLINE', 2, 'ONLINE');
    await click('[data-device-fault="DEV-LPR1"]');
    await checkProfile('GW-EAST-01', 'ONLINE', 2, 'ONLINE');

    await evalJs(`$('toggle-GW-EAST-01').click()`);
    if (await evalJs(`document.querySelectorAll('.gwDeviceTable').length`) !== gatewayCount - 1) errors.push('Collapsing one gateway must leave three device tables');
    await evalJs(`$('toggle-GW-EAST-01').click()`);
    if ((await readGateways()).cards['GW-EAST-01'].length !== 5) errors.push('Gateway did not expand');
    await evalJs(`pingSingleGateway('GW-EAST-01')`);
    const heartbeat = await evalJs(`$('toast').textContent`);
    if (!heartbeat.includes('GW-EAST-01') || !heartbeat.includes('ms') ||
        !await evalJs(`$('card-GW-EAST-01').innerText.includes('刚刚') && getGateway('GW-SOUTH-02').lastHeartbeat === '3 秒前'`)) {
      errors.push('Single gateway heartbeat failed or changed an unrelated gateway');
    }
    await changeProject('.gwFilters select', 'PRJ-002');
    const south = await readGateways();
    console.log(`[GATEWAYS] ${south.filter} ${JSON.stringify(south.cards)}, sidebar=${south.sidebar}, workspace=${south.workspace}`);
    if (south.sidebar !== gatewayCount || south.workspace !== network.workspace || south.metrics[2] !== '3台' ||
        JSON.stringify(south.cards) !== JSON.stringify({ 'GW-SOUTH-02': expectedCards['GW-SOUTH-02'] })) {
      errors.push('PRJ-002 filter should show the south gateway and its three devices only');
    }
    await evalJs(`pingAllGateways()`);
    if (!await evalJs(`state.gateways.every(gw => gw.lastHeartbeat === '刚刚')`)) errors.push('Network heartbeat missed gateways outside the filter');
    await changeProject('.gwFilters select', 'all');
    for (const [label, count] of [['在线', 3], ['试运行', 1], ['离线', 0], ['全部', gatewayCount]]) {
      await evalJs(`[...document.querySelectorAll('.gwFilters button')].find(el => el.innerText.startsWith('${label}')).click()`);
      if (Object.keys((await readGateways()).cards).length !== count) errors.push(`Incorrect ${label} gateway filter`);
    }
    console.log(`[GATEWAYS] ${heartbeat} | network heartbeats=${await evalJs("state.gateways.filter(gw => gw.lastHeartbeat === '刚刚').length")} | status filters and collapse tested`);
    for (const route of ["go('devices')", "setAdminTab('devices')", "go('gateways')"]) {
      await evalJs(`setAdminTab('projects'); ${route}`);
      if (!await evalJs(`state.adminTab === 'gateways' && document.querySelector('.adminTop strong').textContent === '网关管理'`)) errors.push(`Invalid route: ${route}`);
    }

    // The catalog and publish dialog must agree on every project-local gateway, including MOBILE_NONE.
    const matrix = '[data-section="gateway-compat-matrix"]';
    const matrixPicker = matrix + ' [data-matrix-template]';
    const mixRows = [
      ['GW-EAST-01', 'full', '完整模式'],
      ['GW-EAST-02', 'degraded', '自动降级运行'],
      ['MOBILE_NONE', 'blocked', '不可用']
    ];
    const mobileRows = [
      ['GW-EAST-01', 'full', '完整模式'],
      ['GW-EAST-02', 'full', '完整模式'],
      ['MOBILE_NONE', 'full', '移动态可用']
    ];
    const checkMatrix = (section, expected, label) => checkGateway(`(() => {
      const table = document.querySelector('${section}');
      const rows = ${JSON.stringify(expected)};
      return table?.checkVisibility() && table.scrollWidth <= table.clientWidth &&
        table.querySelectorAll('[data-matrix-gateway]').length === rows.length &&
        rows.every(([id, status, label]) => {
          const row = table.querySelector('[data-matrix-gateway="' + id + '"]');
          return row?.dataset.status === status && row.innerText.includes(label);
        });
    })()`, label);
    await evalJs(`setAdminTab('templates', 'PRJ-001'); $('toast').classList.remove('open')`);
    await setInput(matrixPicker, 'mix', 'change');
    await checkMatrix(matrix, mixRows, 'PRJ-001 mix matrix shows full, degraded and blocked');
    await snap('25-admin-gateway-matrix.png');
    for (const key of ['mobile_count', 'mobile_direct']) {
      await setInput(matrixPicker, key, 'change');
      await checkMatrix(matrix, mobileRows, key + ' supports MOBILE_NONE and both physical gateways');
    }
    await setInput(matrixPicker, 'mix', 'change');
    await checkMatrix(matrix, mixRows, 'switching back to mix restores hardware requirements');

    // Create a 4th project and confirm isolation plus automatic gateway and weighbridge registration.
    await evalJs(`setAdminTab('projects')`);
    await evalJs(`openAddProjectModal(); document.getElementById('apName').value='萧山机场东区枢纽项目'; confirmAddProject(); document.getElementById('toast').classList.remove('open');`);
    const prjCount = await evalJs(`state.projects.length`);
    if (prjCount !== 4) errors.push(`Expected 4 projects after creation, got ${prjCount}`);
    if (!await evalJs(`(() => {
      const project = state.projects.at(-1);
      const [gw] = getProjectGateways(project.id);
      const [device] = getProjectDevices(project.id);
      return state.gateways.length === ${gatewayCount + 1} && state.devices.length === ${deviceCount + 1} &&
        gw.id === project.gatewayId && device.type === '称重仪表' && device.gatewayId === gw.id && device.station === gw.station;
    })()`)) errors.push('New project must add a gateway with a mounted weighbridge');

    // Member Project Scope Authorization
    await evalJs(`setAdminTab('members'); document.getElementById('toast').classList.remove('open');`);
    await snap('19-admin-members-projects.png');
    await evalJs(`toggleMemberProject('U-01', 'PRJ-003');`);
    // Check access as the grantee, since the administrator always sees every project.
    await evalJs(`logoutApp(); loginSso('lin.jianing@donglan.cn');`);
    await assertLoginRoute('lin.jianing@donglan.cn', 'clerk', 'workbench', '钢筋卸货与吊牌验收页');
    const afterAuthPrjs = await evalJs(`getAuthorizedProjects().map(p => p.id)`);
    if (!afterAuthPrjs.includes('PRJ-003')) errors.push('Member project grant toggle did not grant PRJ-003!');
    await evalJs(`logoutApp(); quickFillLogin('admin'); submitLogin();`);
    await assertLoginRoute('admin', 'admin', 'projects', '项目管理');

    // Exercise the actual project-row shortcuts.
    const openProject2 = label => evalJs(`(() => {
      setAdminTab('projects');
      const row = [...document.querySelectorAll('.ledgerTable tbody tr')].find(tr => tr.innerText.includes('城北高架三标段'));
      [...row.querySelectorAll('.projActGrid button')].find(btn => btn.innerText === '${label}').click();
      document.getElementById('toast').classList.remove('open');
    })()`);
    await openProject2('合同台账');
    const contracts2 = await readLedger();
    if (contracts2.filter !== 'PRJ-002' || contracts2.count !== 2 || !contracts2.allInProject2) errors.push('Project shortcut failed to filter contracts');
    await changeProject('.toolbarRow select', 'all');
    if ((await readLedger()).count !== 7) errors.push('Clearing contract filter did not restore company totals');

    const bindings = '[data-section="receiving-mode-bindings"]';
    const standardPicker = `${bindings} select[data-receiving-mode="weighbridge_std"]`;
    const checkModeBindings = async (projectId, inspectionKey) => {
      const expected = [
        ['weighbridge_std', '地磅标准过磅', 'mix'],
        ['weighbridge_inspect', '过磅加检收货', inspectionKey],
        ['weighbridge_direct', '地磅净重直收', 'steel'],
        ['return_outbound', '离场复磅退租', 'return'],
        ['manual_count', '非称重 · 人工点数验收', 'mobile_count'],
        ['mobile_photo', '非称重 · 移动拍照直收', 'mobile_direct']
      ];
      await checkReceiving(`(() => {
        const section = document.querySelector('${bindings}');
        const modes = ${JSON.stringify(expected)};
        return state.currentProjectId === '${projectId}' && section?.querySelectorAll('tbody tr').length === modes.length &&
          modes.every(([mode, label, key]) => {
            const picker = section.querySelector('select[data-receiving-mode="' + mode + '"]');
            const cell = picker?.closest('tr').cells[0];
            const requirement = key.startsWith('mobile_') ? '无网关依赖' : '需地磅 SCALE';
            return picker?.value === key && cell.querySelector('b')?.innerText.trim() === label &&
              cell.innerText.includes(requirement);
          });
      })()`, projectId + ' shows all six receiving modes, hardware requirements and project templates');
    };
    await openProject2('配模板');
    if (await evalJs(`document.querySelector('.studioPageHead select').value`) !== 'PRJ-002') errors.push('Project shortcut failed to select PRJ-002 templates');
    await assertIncludes('高架箱梁 C50 商混收货', 'prj2-templates');
    await assertIncludes('默认告警策略：仅留证放行', 'prj2-alarm-policy');
    await checkModeBindings('PRJ-002', 'c50_bridge');
    await checkMatrix(matrix, [['GW-SOUTH-02', 'degraded', '自动降级运行'], ['MOBILE_NONE', 'blocked', '不可用']],
      'PRJ-002 matrix excludes both east gateways');
    await checkReceiving(`getReceiptTemplate(getReceiptById('REC-261217-2012')).key === 'c50_bridge'`,
      'PRJ-002 inspection resolves to the C50 project template');
    await snap('20-admin-project2-templates.png');

    // Switch to Clerk in PRJ-002 and verify project isolation (Station + Orders + Workbench)!
    await openProject2('物料员端');
    await assertIncludes('返回管理台', 'admin-clerk-preview');
    await assertIncludes('南门 2 号 120t 地磅', 'clerk-prj2-station');
    await assertIncludes('ORD-2612-101', 'clerk-prj2-order');
    await checkClerk(`state.clerkTab === 'workbench' && state.activeReceiptId === 'REC-261217-2012' && !state.clerkSheet`, 'project shortcut selects its first active receipt');
    await assertIncludes('浙A·2M806', 'clerk-prj2-wb');
    await assertFullBleedWorkbench('21-clerk-project2-workbench');
    await snap('21-clerk-project2-workbench.png');
    await evalJs(`setClerkTab('orders')`);
    await checkClerk(`state.clerkTab === 'workbench' && state.clerkSheet === 'orders' && document.querySelectorAll('.orderRow').length === 2 &&
      !document.querySelector('.slideSheet').innerText.includes('ORD-2612-018')`, 'legacy orders request opens only PRJ-002 orders');
    await click('.sheetHead button');
    await evalJs(`document.querySelector('.slimBar .barRight button').click();`);
    if (await evalJs('state.screen') !== 'admin') errors.push('Clerk preview did not return to the admin console');

    // Company materials have no template field, including after a project publishes a new version.
    const checkMaterials = label => checkReceiving(`(() => {
      const table = document.querySelector('.ledgerTable');
      const txt = document.querySelector('.adminContent').innerText;
      return table?.tBodies[0].rows.length === state.materials.length &&
        table.tHead.innerText.includes('计量换算规则') && table.innerText.includes('商品混凝土 C35') &&
        !table.innerText.includes('模板') && !txt.includes('默认绑定编排模板') && !txt.includes('平台已编排模板') &&
        state.materials.every(m => !('templateKey' in m));
    })()`, label);
    await evalJs(`setAdminTab('materials'); document.getElementById('toast').classList.remove('open');`);
    await checkMaterials('company materials show measurement rules with no template column or key');
    await snap('10-admin-materials.png');
    await evalJs('openAddMaterialModal()');
    await checkReceiving(`$('layer').open && !!$('amName') && !!$('amUnit') && !document.getElementById('amTpl') &&
      !$('layer').innerText.includes('模板') && $('layer').scrollWidth <= $('layer').clientWidth`,
      'Add Material opens without a template selector');
    await click('#layer .mClose');

    // Change the project binding through the selector and resolve the same receipt each time.
    await evalJs(`setAdminTab('templates'); document.getElementById('toast').classList.remove('open');`);
    await changeProject('.studioPageHead select', 'PRJ-001');
    await assertIncludes('默认告警策略：阻断审批', 'prj1-alarm-policy');
    await checkModeBindings('PRJ-001', 'inspection');
    await setInput(matrixPicker, 'mobile_count', 'change');
    await checkMatrix(matrix, mobileRows, 'PRJ-001 mobile matrix after project switch');
    await snap('11-admin-templates.png');
    await setInput(matrixPicker, 'mix', 'change');
    await checkReceiving(`getReceiptTemplate(getReceiptById('REC-261217-1048')).key === 'mix'`, 'standard receipt starts on mix');
    await setInput(standardPicker, 'mobile_count', 'change');
    await checkReceiving(`document.querySelector('${standardPicker}').value === 'mix' &&
      getReceiptTemplate(getReceiptById('REC-261217-1048')).key === 'mix' && $('toast').innerText.includes('匹配')`,
      'a non-weighing template cannot replace a weighing binding');
    await setInput(standardPicker, 'inspection', 'change');
    await checkReceiving(`getReceiptTemplate(getReceiptById('REC-261217-1048')).key === 'inspection' &&
      getTemplateForReceivingMode('weighbridge_std', 'PRJ-002').key === 'mix'`,
      'rebinding to inspection updates the existing receipt in PRJ-001 only');
    await changeProject('.studioPageHead select', 'PRJ-002');
    await checkModeBindings('PRJ-002', 'c50_bridge');
    await changeProject('.studioPageHead select', 'PRJ-001');
    await checkReceiving(`document.querySelector('${standardPicker}').value === 'inspection'`, 'binding survives a project switch');
    await setInput(standardPicker, 'mix', 'change');
    await checkReceiving(`document.querySelector('${standardPicker}').value === 'mix' &&
      getReceiptTemplate(getReceiptById('REC-261217-1048')).key === 'mix'`, 'restoring mix updates the same receipt');

    // 4. PRJ-001 -> Full Workbench Page Designer -> Publish V4 -> Verify LIVE in Clerk Workbench!
    await evalJs(`openTemplateInStudio('inspection'); document.getElementById('toast').classList.remove('open');`);
    await snap('12-studio-flowable.png');
    await evalJs(`switchStudioTab('liteflow'); runLiteFlowSandbox(); document.getElementById('toast').classList.remove('open');`);
    await snap('13-studio-liteflow.png');

    // Drive actual editor controls. Draft changes must stay isolated until publication.
    const matchesText = async (selector, words) => {
      const text = await evalJs(`document.querySelector('${selector}').innerText`);
      for (const word of words) if (!text.includes(word)) errors.push(`[AMIS] Missing ${word} in ${selector}`);
      console.log(`[AMIS] ${selector} | ${words.filter(w => text.includes(w)).join(' / ')}`);
    };
    const tile = type => click(`.aeTile[data-component="${type}"]`);
    const prop = key => `[data-prop="${key}"]`;
    const tab = key => click(`.aeEditor [data-tab="${key}"]`);
    const beforeVer = await evalJs('state.templates.mix.version');
    await evalJs(`openTemplateInStudio('mix'); switchStudioTab('amis'); drillToPage('page_weigh_in'); $('toast').classList.remove('open')`);
    await matchesText('.aeRail', ['组件','大纲','代码']);
    await matchesText('.aeDrawer', ['系统组件','自定义组件','布局容器','数据容器','表单项','分栏','表格 2.0','数字框']);
    // The system catalog is independent of installed plugins and workbench blocks.
    const categories = { '布局容器':10, '数据容器':7, '表单项':24, '功能':10, '展示':18, '其他':6 };
    const palette = () => evalJs(`(() => {
      const groups = [...document.querySelectorAll('#aePalette .aeGroup')];
      const tiles = [...document.querySelectorAll('#aePalette .aeTile')];
      return {
        groups: Object.fromEntries(groups.map(g => [g.querySelector('.aeGroupHead').textContent.replace(/[0-9]+$/,'').trim(),g.querySelectorAll('.aeTile').length])),
        types: tiles.map(t => t.dataset.component), titles: tiles.map(t => t.title),
        missing: tiles.filter(t => !t.querySelector('svg')?.childElementCount).map(t => t.title),
        clipped: tiles.filter(t => {
          const text = t.querySelector('span');
          return text.scrollWidth > text.clientWidth + 1 || text.scrollHeight > t.clientHeight;
        }).map(t => t.title)
      };
    })()`);
    const catalog = await palette();
    console.log(`[CATALOG] ${JSON.stringify(catalog.groups)} total=${catalog.types.length} missingIcons=${catalog.missing.length} clipped=${catalog.clipped.length}`);
    if (JSON.stringify(catalog.groups) !== JSON.stringify(categories) || catalog.types.length !== 75 ||
        new Set(catalog.types).size !== 75 || catalog.missing.length || catalog.clipped.length) {
      errors.push(`System palette mismatch ${JSON.stringify(catalog)}`);
    }
    for (const name of ['自由容器','吸附容器','悬浮容器','级联选择器','链式下拉框','下拉按钮','开关','滑块','评分','按钮','进度条','时间轴','图表','属性表','二维码','实时日志']) {
      if (!catalog.titles.includes(name)) errors.push(`Missing system tile ${name}`);
    }
    await click('#aePalette .aeGroup:nth-child(2) .aeGroupHead');
    for (const [query,types] of Object.entries({
      '图表':['chart'], '开关':['switch'], '二维码':['qrcode'], 'input-range':['input-range'],
      '按钮':['dropdown-button','button-group-select','button','button-group','button-toolbar','action-dialog'],
      '数据容器':['table','form-group','service','crud','cards','list','chart']
    })) {
      await setInput('.aeSearch input',query);
      const found = await palette();
      if (found.types.join() !== types.join() || Object.values(found.groups).includes(0)) errors.push(`[CATALOG] ${query} returned ${found.types}`);
    }
    await setInput('.aeSearch input','');
    await click('#aePalette .aeGroup:nth-child(2) .aeGroupHead');
    if ((await palette()).types.join() !== catalog.types.join()) errors.push('Clearing search failed to restore system tiles');
    else console.log('[CATALOG] Chinese name, AMIS type, category, collapsed-group search and reset OK');

    await matchesText('.aeInspector', ['属性','外观','事件','区域展示','内容区','标题栏','工具栏','边栏','组件静态数据','初始化接口']);
    await checkAmis(`Object.values(state.templates).every(tpl => Object.values(tpl.pages).every(pg => {
      const node = tpl.flow.nodes.find(n => n.pageId === pg.id);
      const json = JSON.stringify(toAmisJson(pg, node));
      return json === JSON.stringify(toAmisJson(decodeAmisPage(JSON.parse(json), pg), node));
    }))`, 'all template pages round-trip unchanged');
    await setInput('.aePageSelect', 'page_unload', 'change');
    await checkAmis(`amisContext().node.id === 'n_unload' && !!document.querySelector('[data-amis-field="unloadChecked"]')`, 'page switcher follows bound Flowable task');
    await setInput('.aePageSelect', 'page_weigh_in', 'change');
    await click('.aeToolsRight .iconBtn');
    await checkAmis(`document.querySelector('.aeFull').clientWidth === innerWidth`, 'fullscreen canvas');
    await click('.aeToolsRight .iconBtn');
    await checkAmis(`document.querySelectorAll('.aeRegions input').length === 4 && document.querySelectorAll('.aeRegions :checked').length === 3`, 'four page regions');
    // Delete every built-in region and both seeded widgets through the editor UI.
    const press = async key => {
      const code = key === 'Delete' ? 46 : 8;
      for (const type of ['rawKeyDown','keyUp']) {
        await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code });
      }
    };
    const hover = async selector => {
      const point = await evalJs(`(() => {
        const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    };
    const selectRow = id => click(`.aeTreeRow:has([data-outline-delete="${id}"]) > button:first-child`);
    const deleteRow = id => click(`[data-outline-delete="${id}"]`);
    const pageSnapshot = () => evalJs(`JSON.stringify(amisContext().pg)`);
    const assertBlankCanvas = async withAside => {
      await sleep(240);
      const dims = await evalJs(`(() => {
        const rect = selector => document.querySelector(selector)?.getBoundingClientRect().toJSON();
        const {pg,wb} = amisContext();
        return {
          page: rect('.aePage.design'), pageTab: rect('.aePageTools'),
          body: rect('.ae-body'), bodyTab: rect('.ae-body > .aeRegionTools'),
          aside: rect('.ae-aside'), asideTab: rect('.ae-aside > .aeRegionTools'),
          checked: [...document.querySelectorAll('.aeRegions :checked')].map(input => input.value),
          regions: pg.regions, empty: !pg.blocks.length && !pg.asideBlocks.length && !wb.showRibbon && !wb.showStepBar && !wb.showDock,
          cleared: isAmisPageCleared(pg), clearDisabled: document.querySelector('[data-toolbar-action="clear-page"]').disabled,
          placeholders: [...document.querySelectorAll('.aePage .aePlaceholder')].map(el => ({
            label: el.textContent, height: el.getBoundingClientRect().height, fill: getComputedStyle(el).backgroundColor,
            border: getComputedStyle(el).borderTopStyle
          }))
        };
      })()`);
      const {page, pageTab, body, bodyTab, aside, asideTab, checked, regions, placeholders} = dims;
      const gap = withAside ? body.left - aside.right : 0;
      const flush = (a,b) => Math.abs(a-b) <= 2;
      const fullHeight = rect => rect.height >= page.height * .95 && flush(rect.top,page.top) && flush(rect.bottom,page.bottom);
      console.log(`[CANVAS] ${checked.join('+')} frame=${page.width}x${page.height} body=${body.width}x${body.height} aside=${aside?.width || 0}x${aside?.height || 0} seam=${gap}px pageTabRight=${pageTab.right} bodyTabLeft=${bodyTab.left} pageTabBottom=${pageTab.bottom} asideTabTop=${asideTab?.top ?? '-'} labels=${placeholders.map(p=>p.label).join('/')}`);
      if (!dims.empty || !regions.body || regions.header || regions.toolbar || regions.aside !== withAside ||
          checked.join(',') !== (withAside ? 'body,aside' : 'body') || dims.cleared !== !withAside || dims.clearDisabled !== !withAside ||
          !fullHeight(body) || !flush(body.right,page.right) || !flush((aside || body).left,page.left) ||
          !bodyTab.height || !flush(bodyTab.bottom,body.top) || pageTab.right > bodyTab.left ||
          (withAside && (!fullHeight(aside) || Math.abs(gap) > 2 || !asideTab.height || asideTab.top < pageTab.bottom - 1 || !flush(asideTab.top,aside.top))) ||
          placeholders.map(p => p.label).join(',') !== (withAside ? '边栏内容,页面内容' : '页面内容') ||
          placeholders.some(p => p.height < page.height * .95 || p.fill !== 'rgb(233, 237, 243)' || p.border !== 'dashed')) {
        errors.push('[CANVAS] blank region layout mismatch ' + JSON.stringify(dims));
      }
    };
    const originalPage = await pageSnapshot();
    await tab('outline');
    await checkAmis(`(() => {
      const deletes = [...document.querySelectorAll('#aeOutline [data-outline-delete]')];
      return deletes.length === 7 && ['__header__','__toolbar__','__steps__','__body__','__dock__','b_w1','b_w2'].every(id =>
        deletes.some(b => b.dataset.outlineDelete === id && b.offsetWidth > 0 && Number(getComputedStyle(b).opacity) >= 0.4));
    })()`, 'outline has visible trash buttons at rest on five regions and both components');
    await press('Delete');
    if (await pageSnapshot() !== originalPage) errors.push('Delete on the page root changed the page');
    await selectRow('__header__');
    await checkAmis(`(() => {
      const page = document.querySelector('.aePageTools').getBoundingClientRect();
      const header = document.querySelector('.ae-header > .aeRegionTools').getBoundingClientRect();
      return header.height > 0 && header.top > page.bottom && document.querySelector('.aeRegionAction').innerText.includes('标题栏');
    })()`, 'selected header tools clear the page toolbar');
    await click('[data-inspector-delete=region]');
    await checkAmis(`!document.querySelector('.ae-header') && state.selectedAmisBlockUid === '__page__'`, 'inspector deletes header');
    await hover('.ae-toolbar');
    await checkAmis(`document.querySelector('[data-delete-region=toolbar]').offsetHeight > 0`, 'toolbar hover delete is visible');
    await click('.ae-toolbar .aeBlueTab [data-delete-region=toolbar]');
    await checkAmis(`!document.querySelector('.ae-toolbar')`, 'canvas deletes toolbar');
    await deleteRow('__steps__');
    await deleteRow('__dock__');
    await checkAmis(`!document.querySelector('.ae-steps, .ae-dock')`, 'outline deletes step bar and dock');
    await hover('[data-block="b_w2"]');
    await checkAmis(`document.querySelector('[data-delete-block="b_w2"]').offsetHeight > 0`, 'unselected block hover tools are visible');
    await click('[data-delete-block="b_w2"]');
    await checkAmis(`!document.querySelector('.wbWidgetCam')`, 'canvas deletes hovered widget');
    await click('#btnUndo');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
    await selectRow('b_w2');
    await evalJs(`document.querySelector('[data-prop=label]').focus(); document.activeElement.setSelectionRange(0,0)`);
    await press('Backspace');
    await checkAmis(`!!document.querySelector('[data-block="b_w2"].selected')`, 'Backspace inside inspector input preserves widget');
    await evalJs(`document.activeElement.blur(); openTemplatePreview(); document.querySelector('#layer .mClose').focus()`);
    await press('Delete');
    await checkAmis(`$('layer').open && !!document.querySelector('[data-block="b_w2"].selected')`, 'dialog guards keyboard deletion');
    await evalJs('closeLayer()');
    await press('Delete');
    await checkAmis(`!document.querySelector('[data-block="b_w2"]') && amisContext().pg.blocks.length === 1`, 'keyboard deletes selected widget');
    await selectRow('b_w1');
    await click('[data-inspector-delete=block]');
    await checkAmis(`!document.querySelector('.amisEditBlock') && !amisContext().pg.blocks.length`, 'inspector deletes final widget');
    await deleteRow('__body__');
    await checkAmis(`isAmisPageEmpty(amisContext().pg) && $('aeOutline').innerText.trim() === '页面 Page' &&
      document.querySelector('.aeEmptyPage')?.innerText.includes('空白页面画布') &&
      document.querySelectorAll('[data-action="clear-page"]:disabled, [data-inspector-clear=page]:disabled, [data-toolbar-action="clear-page"]:disabled').length === 3`,
      'deleting body leaves just the page root, blank canvas and three disabled clears');
    await click('#btnUndo');
    await checkAmis(`document.querySelector('.ae-body .aePlaceholder').innerText === '页面内容' &&
      !isAmisPageEmpty(amisContext().pg) && isAmisPageCleared(amisContext().pg)`, 'one undo restores body after deleting the last region');
    for (let i = 0; i < 6; i++) await click('#btnUndo');
    if (await pageSnapshot() !== originalPage) errors.push('Individual deletions failed to undo cleanly');
    await click('[data-toolbar-action="clear-page"]');
    await checkAmis(`isAmisPageCleared(amisContext().pg) && amisContext().pg.regions.body && !amisContext().wb.showRibbon`, 'toolbar clears to an empty body at once');
    await tab('components');
    await assertBlankCanvas(false);
    await click('.aeRegions input[value=aside]');
    await evalJs(`$('toast').classList.remove('open')`);
    await assertBlankCanvas(true);
    await snap('14c-studio-amis-cleared.png');
    await tab('h5');
    await checkAmis(`(() => {
      const aside = document.querySelector('.aePage.h5 .wbPageAside').getBoundingClientRect();
      const body = document.querySelector('.aePage.h5 .ae-body').getBoundingClientRect();
      return aside.width === 390 && aside.height >= 140 && body.height >= 360 && body.top >= aside.bottom;
    })()`, 'H5 blank sidebar and body stack at full width');
    await tab('pc');
    await click('#btnUndo');
    await click('.aeToolsRight .primary');
    await checkAmis(`document.querySelector('.aeEmptyPage.liveEmpty').innerText.includes('当前工作台页面尚未配置组件') &&
      !document.querySelector('[data-toolbar-action="clear-page"], .aeEmptyPage button')`, 'blank preview suppresses editor actions');
    await click('.aeToolsRight .primary');
    await click('#btnUndo');
    if (await pageSnapshot() !== originalPage) errors.push('Single undo did not restore all page regions and widgets');
    else console.log('[AMIS] single undo restores full page OK');
    await click('[data-inspector-clear=page]');
    await checkAmis('isAmisPageCleared(amisContext().pg) && amisContext().pg.regions.body', 'page inspector clears to body only');
    await click('[data-delete-region=body]');
    await checkAmis(`isAmisPageEmpty(amisContext().pg) && !document.querySelector('.ae-body, .aeEmptyMark')`, 'body trash removes the last region without an icon box');
    await click('.aeEmptyActions .btn:last-child');
    await click('.ae-body');
    await press('Backspace');
    await checkAmis('isAmisPageEmpty(amisContext().pg)', 'blank body helper and region Backspace');
    await click('.aeEmptyActions .btn:first-child');
    await tile('panel');
    await tile('input-text');
    await checkAmis(`document.querySelector('.ae-body .amisPanel input') &&
      !document.querySelector('.hasSlots > .aeBlockTools').offsetHeight`, 'system tile restores body and nested selection hides parent tools');
    await tab('outline');
    await deleteRow(await evalJs('amisContext().at.parent.uid'));
    await checkAmis(`!amisContext().pg.blocks.length && state.selectedAmisBlockUid === '__body__'`, 'outline deletes a container with its selected child');
    await click('.aeRegions input[value=aside]');
    await click('.ae-aside');
    await tab('components');
    await tile('container');
    await tile('textarea');
    await tab('outline');
    await deleteRow('__aside__');
    await checkAmis(`!document.querySelector('.ae-aside') && !amisContext().pg.asideBlocks.length &&
      state.selectedAmisBlockUid === '__page__'`, 'deleting aside empties nested blocks and resets selection');
    await click('.aeRegions input[value=header]');
    await click('.aeDrawerTitle [data-action="clear-page"]');
    await checkAmis('isAmisPageCleared(amisContext().pg) && amisContext().pg.regions.body', 'outline clears to body only');
    // Compose an example with the new tiles and exercise each chart variant.
    await tab('components');
    await tab('system');
    for (const type of ['stat-card','progress','chart','property','switch','input-rating','timeline','button-group']) {
      await tile(type);
      if (!['timeline','button-group'].includes(type)) {
        await tab('style');
        await setInput(prop('width'),'half','change');
      }
    }
    await click('.amisEditBlock:has(> [data-type="chart"])');
    await tab('props');
    for (const [variant,shape] of [['line','polyline'],['ring','circle'],['bar','rect']]) {
      await setInput(prop('chartType'),variant,'change');
      await checkAmis(`!!document.querySelector('.acChart svg ${shape}')`, `${variant} chart rendered via inspector`);
    }
    for (let group = 1; group <= 4; group++) await click(`#aePalette .aeGroup:nth-child(${group}) .aeGroupHead`);
    await evalJs(`$('toast').classList.remove('open')`);
    await snap('14d-studio-amis-system-catalog.png');
    for (let group = 1; group <= 4; group++) await click(`#aePalette .aeGroup:nth-child(${group}) .aeGroupHead`);

    await evalJs(`resetTemplateDraft(); openTemplateInStudio('mix'); drillToPage('page_weigh_in'); $('toast').classList.remove('open')`);
    if (await pageSnapshot() !== originalPage) errors.push('Seeded mix page changed before publication');

    await click('.aeRegions input[value=aside]');
    await checkAmis(`document.querySelector('.ae-aside').innerText.includes('边栏内容') && !state.templates.mix.pages.page_weigh_in.regions?.aside`, 'empty aside visible only in draft');
    await checkAmis(`(() => {
      const {receipt,order} = buildAmisRuntimeContext().data;
      const ribbon = document.querySelector('.aePage .wbOrderSpecs').innerText;
      const {camKey} = resolveLibraCameraToken(receipt.frontPhotoUrl);
      return ribbon.includes(receipt.plate) && ribbon.includes(order.id) &&
        document.querySelector('.aePage .wbCamPair .camTile').classList.contains(camKey);
    })()`,'preview ribbon and plugin camera use the picker vehicle');
    await snap('14-studio-amis.png');

    await tab('custom');
    await matchesText('.aeDrawer', ['地磅实时读数仪','双路监控与抓拍视图','现场电子手写签名板','工作台业务区块','我的控件']);
    await click('.ae-aside');
    await tile('wb:queue');
    await click('.ae-body .amisEditBlock');
    await tab('style');
    await matchesText('.aeInspector', ['宽度','内边距','背景','边框','自定义类名']);
    await snap('14b-studio-amis-custom.png');
    await tab('outline');
    await matchesText('#aeOutline', ['页面 Page','边栏','在场车辆队列','进场双路监控抓拍','地磅实时读数仪']);
    await click('#aeOutline .aeTreeRow:first-child button');
    await tab('events');
    await matchesText('.aeInspector', ['页面初始化','主操作提交','LiteFlow','Flowable']);
    await click('.aeInspectorBody .btn');
    await click(prop('event2'));
    await checkAmis(`amisContext().pg.events[2].enabled === false`, 'added and toggled event action');
    await click('.aeEvent .cellLink');
    await tab('props');
    await setInput(prop('subTitle'), '核对车辆与订单，确认进场毛重后签字');
    await setInput(prop('initApi'), 'api/libra/workbench/init');
    await click('.aeDataLabel button');
    await setInput('.aeDatum input', 'station', 'change');
    await setInput('.aeDatum input[aria-label=值]', '东门 1 号磅房');
    await checkAmis(`amisFieldValue({binding:'\${data.projectId}'}, {}, amisContext().pg) === 'PRJ-001'`, 'initialization data resolves in project context');
    await tab('components');
    await tab('system');
    await click('.ae-body');
    await tile('grid-2');
    await tile('input-number');
    await click(prop('required'));
    await click('.amisColumns > .amisSlot:nth-child(2)');
    await tab('custom');
    await tile('plugin:e-sign');
    await click('.amisEditBlock.hasSlots');
    await tab('style');
    await setInput(prop('style.padding'), 'standard', 'change');
    await setInput(prop('style.surface'), 'gray', 'change');
    await setInput(prop('style.border'), 'dashed', 'change');
    await click('.ae-dock');
    await tab('props');
    await matchesText('.aeInspector', ['主提交按钮文案','显示顶部单据信息带','显示流程步骤条','显示抓拍留证']);
    await click('.aeChips input[value=project]');
    await setInput(prop('primaryLabel'), '确认毛重并验签放行');
    await checkAmis(`amisContext().node.actionLabel === '确认毛重并验签放行'`, 'Flowable action label synced');
    await tab('code');
    const schema = await evalJs(`JSON.parse($('amisJsonBox').value)`);
    const columns = schema.body[0].body.find(b => b.type === 'grid')?.columns;
    if (schema.type !== 'page' || schema.aside[0]?.type !== 'wb:queue' || !schema.regions.includes('aside') ||
        schema.data.station !== '东门 1 号磅房' || !schema.initApi || !schema.toolbar.length ||
        columns?.[0].body[0].type !== 'input-number' || columns?.[1].body[0].id !== 'plugin:e-sign') errors.push('Invalid AMIS schema or nested columns');
    await setInput('#amisJsonBox', '{"type":"page","body":[{"type":"unknown"}]}');
    await click('.aeCodeActions .primary');
    await checkAmis(`$('toast').innerText.includes('校验失败') && !!document.querySelector('.amisColumns .esignBox')`, 'invalid schema rejected without changing draft');
    await setInput('#amisJsonBox', JSON.stringify(schema));
    await click('.aeCodeActions .primary');
    await checkAmis(`document.querySelector('.amisColumns .esignBox') && document.querySelector('.ae-aside .wbMountedQueue') &&
      document.querySelector('.amisColumns').closest('.border-dashed') && amisContext().pg.subTitle === '核对车辆与订单，确认进场毛重后签字'`, 'JSON round trip preserves nested columns, aside, styles and subtitle');
    await evalJs(`$('toast').classList.remove('open')`);
    await tab('h5');
    await click('.aeToolsRight .primary');
    await checkAmis(`document.querySelector('.aePage.h5').clientWidth === 390 && !document.querySelector('.aeBlueTab, .aePlaceholder, .amisEditBlock') &&
      document.querySelector('.amisColumns .amisSlot').clientWidth === document.querySelector('.amisColumns').clientWidth`, '390 px H5 preview stacks columns without design chrome');
    // Capture the complete 390px preview including the form and submit button below the fold.
    const h5Height = await evalJs(`(() => {
      const canvas = document.querySelector('.aeCanvas');
      return innerHeight + canvas.scrollHeight - canvas.clientHeight;
    })()`);
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, height: h5Height });
    await snap('15-studio-amis-h5.png');
    await send('Emulation.setDeviceMetricsOverride', viewport);
    await click('.wbPageDock .primary');
    await checkAmis(`$('amisPreviewMsg').innerText.includes('数值字段')`, 'nested required field blocks preview');
    await setInput('[data-amis-field="slumpMm"]','175');
    await click('.esignPad button');
    await click('.wbPageDock .primary');
    await checkAmis(`$('amisPreviewMsg').innerText.includes('表单校验通过') && !!state.amisPreviewValues.eSign`, 'preview validation and signature pass');
    await click('.aeToolsRight .primary');
    await tab('pc');
    await tab('components');
    // Build the second workbench page solely with palette tiles and inspector controls.
    await setInput('.aePageSelect', 'page_unload', 'change');
    await click('[data-toolbar-action="clear-page"]');
    await checkAmis(`isAmisPageCleared(amisContext().pg) && amisContext().pg.regions.body && state.templates.mix.pages.page_unload.blocks.length === 4`,
      'clear unload draft to zero without touching the published page');
    await tab('custom');
    await tile('wb:ribbon');
    await checkAmis(`document.querySelector('.ae-body .wbStandaloneRibbon') && document.querySelector('.aeChips') &&
      !document.querySelector('.wbPageHeader, .wbPageDock')`, 'standalone ribbon restores only the body');
    await click('.aeChips input[value=project]');
    await tile('wb:steps');
    await tab('system');
    await tile('grid-2');
    await tab('custom');
    await tile('plugin:dual-camera');
    await click('.amisColumns > .amisSlot:nth-child(2)');
    await tab('system');
    await tile('checkbox');
    await setInput(prop('label'), '已核对送货单与施工部位，确认车辆卸空');
    await setInput(prop('name'), 'unloadChecked');
    await click(prop('required'));
    await tab('outline');
    await selectRow('__body__');
    await tab('components');
    await tile('textarea');
    await setInput(prop('label'), '卸货验收记录');
    await setInput(prop('name'), 'unloadNote');
    await setInput(prop('placeholder'), '填写卸货部位、物料外观或其他现场情况');
    await tab('custom');
    await tile('wb:dock');
    await setInput(prop('primaryLabel'), '零起点自定义确认卸货');
    await click(prop('showCaptureBtn'));
    await checkAmis(`!document.querySelector('[data-wb-action=capture]') && amisContext().node.actionLabel === '零起点自定义确认卸货'`,
      'standalone dock controls capture visibility and Flowable label');
    await click(prop('showCaptureBtn'));
    await tab('code');
    await checkAmis(`(() => {
      const {pg, node} = amisContext();
      const original = toAmisJson(pg,node);
      const schema = JSON.parse($('amisJsonBox').value);
      const blocks = schema.body[0].body;
      return schema.regions.join(',') === 'body' && !schema.workbenchShell.stepBar.visible && !schema.workbenchShell.dock.visible &&
        !schema.workbenchShell.ribbon.visible && blocks.map(b => b.type).join(',') === 'wb:ribbon,wb:steps,grid,textarea,wb:dock' &&
        blocks[2].columns[0].body[0].id === 'plugin:dual-camera' && blocks[2].columns[1].body[0].name === 'unloadChecked' &&
        blocks[2].columns[1].body[0].required && blocks[3].name === 'unloadNote' &&
        JSON.stringify(original) === JSON.stringify(toAmisJson(decodeAmisPage(schema,pg),node));
    })()`, 'body-only schema round trip preserves standalone ribbon, steps, camera, checkbox, note and dock');
    await click('.aeCodeActions .primary');
    await click('.amisEditBlock:has(> [data-type="wb:dock"])');
    await click('.aeToolsRight .primary');
    await press('Delete');
    await checkAmis(`amisContext().block?.type === 'wb:dock' && !document.querySelector('.wbPageHeader,.wbPageDock,.aeBlueTab') &&
      document.querySelector('[data-type="wb:ribbon"]').innerText.includes('所属项目') &&
      document.querySelectorAll('[data-type="wb:steps"] li.now').length === 1`, 'scratch preview renders standalone parts without duplicate shell');
    const wbAction = key => click(`[data-wb-action="${key}"]`);
    await wbAction('submit');
    await checkAmis(`$('amisPreviewMsg').innerText.includes('确认车辆卸空')`, 'scratch preview enforces required checkbox');
    await click('[data-amis-field="unloadChecked"]');
    await wbAction('submit');
    await checkAmis(`$('amisPreviewMsg').innerText.includes('表单校验通过')`, 'standalone dock validates in preview');
    await click('.aeToolsRight .primary');
    await setInput('.aePageSelect', 'page_weigh_in', 'change');
    await evalJs(`$('toast').classList.remove('open')`);
    await evalJs(`openTemplatePreview();`);
    await snap('16-studio-trial.png');
    await evalJs(`closeLayer(); openPublishModal()`);
    await checkMatrix('#layer[open] [data-section="publish-gateway-preflight"]', mixRows, 'mix V4 publish preflight matches the catalog');
    await evalJs(`publishTemplateNow(); closeLayer();`);
    const afterVer = await evalJs(`state.templates.mix.version`);
    console.log(`[STUDIO] Published PRJ-001 mix template: V${beforeVer} -> V${afterVer}`);
    if (afterVer !== beforeVer + 1) errors.push('Studio publish failed!');

    // Verify PRJ-002's mix template remained isolated at V3!
    const prj2MixVer = await evalJs(`state.projectWorkspaces['PRJ-002'].templates.mix.version`);
    if (prj2MixVer !== 3) errors.push(`Project template isolation broken: PRJ-002 mix version became ${prj2MixVer}`);
    await changeProject('.designHead .projSwitcher select', 'PRJ-002');
    if (await evalJs('state.templates.mix.version') !== 3) errors.push('Studio picker failed to load PRJ-002 V3');
    await changeProject('.designHead .projSwitcher select', 'PRJ-001');
    if (await evalJs('state.templates.mix.version') !== afterVer) errors.push('Studio picker failed to restore PRJ-001 V4');
    console.log(`[STUDIO] Project switch restored PRJ-001 V${afterVer} and kept PRJ-002 V${prj2MixVer}`);

    // Dispatch a new car on ORD-2612-018 in Clerk Workbench and prove ALL Studio Page Designer changes appear LIVE!
    await evalJs(`enterRole('clerk')`);
    await checkClerk(`state.clerkTab === 'workbench' && !state.clerkSheet && state.activeReceiptId === getActiveReceipts()[0].id`, 'Admin preview opens first active project receipt');
    await evalJs(`toggleClerkSheet('orders')`);
    await click('[data-order-id="ORD-2612-018"] [data-order-action="dispatch"]');
    await checkClerk(`$('layer').open && !!$('dpPlate') && $('layer').innerText.includes('ORD-2612-018')`, 'orders drawer opens dispatch for the chosen order');
    await click('#layer .mFoot .primary');
    await evalJs(`$('toast').classList.remove('open')`);
    await checkClerk(`!state.clerkSheet && !$('layer').open && state.activeReceiptId === getActiveReceipts()[0].id &&
      getReceiptById(state.activeReceiptId).orderId === 'ORD-2612-018'`, 'dispatch selects new receipt and closes drawer');
    await assertIncludes('商品混凝土收货 V4', 'live-custom-v4-badge');
    await assertIncludes('所属项目', 'live-custom-v4-ribbon-project');
    await assertIncludes('数值字段', 'live-custom-v4-amis-field');
    await assertIncludes('现场电子手写签名板', 'live-custom-v4-esign');
    await assertIncludes('确认毛重并验签放行', 'live-custom-v4-dock-btn');
    await checkAmis(`document.querySelector('.wbLivePage .wbPageAside .wbMountedQueue') &&
      document.querySelector('.wbPageLayout .wbSubTitle').innerText.includes('核对车辆与订单') &&
      document.querySelector('.pad-standard.surface-gray.border-dashed .amisColumns input[type=number]') &&
      document.querySelector('.amisColumns .esignBox') && document.querySelector('.wbPageDock .primary').innerText === '确认毛重并验签放行'`,
      'Clerk V4 live queue, subtitle, styled columns, numeric field, signature and submit label');
    await assertFullBleedWorkbench('22-clerk-custom-workbench-v4');
    await snap('22-clerk-custom-workbench-v4.png', true);
    await assertMobileWorkbench('22-clerk-custom-workbench-v4');
    await click('.wbPageDock .primary');
    await checkAmis(`$('toast').innerText.includes('数值字段') && getReceiptById(state.activeReceiptId).step === 0`, 'Clerk nested required field enforced');
    await setInput('[data-amis-field="slumpMm"]','175');
    await click('.esignPad button');
    await click('.wbPageDock .primary');
    await checkAmis(`(() => { const rec = getReceiptById(state.activeReceiptId); return rec.step === 1 && rec.formValues.slumpMm === 175 && !!rec.formValues.eSign; })()`, 'Clerk submitted nested fields into the live receipt');

    // The receipt just advanced from the original V4 entry page to the rebuilt unload page.
    await checkAmis(`!document.querySelector('.wbPageHeader,.wbPageToolbar,.wbPageDock,.wbPageAside') &&
      document.querySelector('.wbLivePage [data-type="wb:ribbon"] .wbOrderSpecs').innerText.includes('所属项目') &&
      document.querySelector('[data-type="wb:steps"] li.now').innerText.includes('卸货验收') &&
      document.querySelectorAll('.amisColumns .wbCamPair .camTile').length === 2 &&
      document.querySelector('.amisColumns [data-amis-field="unloadChecked"]') &&
      document.querySelector('textarea[data-amis-field="unloadNote"]') &&
      document.querySelector('[data-type="wb:dock"] .primary').innerText === '零起点自定义确认卸货'`,
      'V4 Clerk unload page renders every standalone block with no default header or dock');
    await evalJs(`$('toast').classList.remove('open')`);
    await assertFullBleedWorkbench('22b-clerk-from-scratch-workbench');
    await snap('22b-clerk-from-scratch-workbench.png');
    await assertMobileWorkbench('22b-clerk-from-scratch-workbench');
    await wbAction('submit');
    await checkAmis(`$('toast').innerText.includes('确认车辆卸空') && getReceiptById(state.activeReceiptId).step === 1`,
      'standalone Clerk dock blocks unchecked unloading');
    await wbAction('queue');
    await checkAmis(`state.clerkSheet === 'queue' && !!document.querySelector('.slideSheet')`, 'standalone ribbon opens vehicle queue');
    await click('.sheetHead button');
    await wbAction('detail');
    await checkAmis(`state.clerkSheet === 'detail' && !!document.querySelector('.slideSheet')`, 'standalone ribbon opens order history');
    await click('.sheetHead button');
    await wbAction('exception');
    await checkAmis(`$('layer').open && !!$('excKind')`, 'standalone dock opens exception form');
    await evalJs('closeModal()');
    const previousCaptures = await evalJs('getReceiptById(state.activeReceiptId).captures');
    await wbAction('capture');
    await checkAmis(`getReceiptById(state.activeReceiptId).captures === ${previousCaptures + 1}`, 'standalone dock records evidence');
    await setInput('[data-amis-field="unloadNote"]','外观与部位核验通过');
    await click('[data-amis-field="unloadChecked"]');
    await wbAction('submit');
    await checkAmis(`(() => {
      const rec = getReceiptById(state.activeReceiptId);
      return rec.step === 2 && rec.unloadChecked && rec.formValues.unloadNote === '外观与部位核验通过';
    })()`, 'standalone Clerk dock saved the note and advanced rec.step to 2');

    // Dispatch C35 again, this time overriding the standard order for one truck.
    await evalJs(`openDispatchModal('ORD-2612-018')`);
    await checkClerk(`$('layer').open && $('layer').innerText.includes('商品混凝土 C35') &&
      $('dpReceivingMode')?.value === 'weighbridge_std' && $('dpModeTplHint').innerText.includes('商品混凝土收货 V${afterVer}')`,
      'C35 dispatch defaults to the published standard template');
    await setInput('#dpReceivingMode', 'weighbridge_inspect', 'change');
    await checkClerk(`$('dpModeTplHint').innerText.includes('混凝土加检收货') &&
      $('layer').scrollWidth <= $('layer').clientWidth`, 'C35 dispatch previews the inspection template');
    await setInput('#dpPlate', '浙A·5K812');
    await click('#layer .mFoot .primary');
    await checkClerk(`(() => {
      const rec = getReceiptById(state.activeReceiptId);
      const order = getOrder('ORD-2612-018');
      return !$('layer').open && rec.plate === '浙A·5K812' && rec.orderId === order.id &&
        rec.receivingMode === 'weighbridge_inspect' && getReceiptTemplate(rec).key === 'inspection' &&
        order.receivingMode === 'weighbridge_std' && getOrderTemplate(order).key === 'mix' &&
        getReceiptTemplate(getReceiptById('REC-261217-1048')).key === 'mix';
    })()`, 'inspection applies only to the new C35 receipt');
    await assertIncludes('混凝土加检收货', 'live-inspection-override');
    await checkAmis(`(() => {
      const { order, receipt, material } = buildAmisRuntimeContext().data;
      return material.name === '商品混凝土 C35' && order.receivingMode === 'weighbridge_std' &&
        order.receivingModeLabel === '地磅标准过磅' && receipt.receivingMode === 'weighbridge_inspect' &&
        receipt.receivingModeLabel === '过磅加检收货';
    })()`, 'live AMIS context distinguishes the order default from the receipt override');
    await assertFullBleedWorkbench('C35 inspection override');

    // Plugin Center check
    await evalJs(`enterRole('admin'); setAdminTab('plugins'); document.getElementById('toast').classList.remove('open');`);
    await snap('17-admin-plugins.png');

    // The receiving mode selector shows the published version. Material records stay independent.
    await evalJs(`setAdminTab('templates')`);
    await checkReceiving(`document.querySelector('${standardPicker}').selectedOptions[0].textContent === '商品混凝土收货 V${afterVer}'`,
      'standard mode shows the published mix version');
    await evalJs(`setAdminTab('materials')`);
    await checkMaterials('materials remain independent after publication');
    await evalJs('openAddMaterialModal()');
    await setInput('#amName', '商品混凝土 C30');
    await click('#layer .mFoot .primary');
    await checkReceiving(`!$('layer').open && document.querySelector('.ledgerTable tbody').innerText.includes('商品混凝土 C30') &&
      state.materials.every(m => !('templateKey' in m))`, 'new material saves without a template key');

    await evalJs(`installPluginNow('vendor-slump-ai'); openTemplateInStudio('mix'); drillToPage('page_weigh_in')`);
    await tab('custom');
    await checkAmis(`document.querySelector('.aeTile[data-component="plugin:slump-ai-cam"]')?.innerText.includes('坍落度 AI 识别仪')`, 'installed plugin appears in custom palette');
    await tile('plugin:slump-ai-cam');
    await click('.aeToolsRight .primary');
    await click('.slumpRight .btn:last-child');
    await checkAmis(`document.querySelector('.slumpNum').innerText.includes(225) && document.querySelector('[data-amis-field="slumpMm"]').value === '225'`, 'AI widget updates nested numeric field');

    // Both ways to add custom pages should start blank without duplicating a form's page.
    await evalJs(`openTemplateInStudio('inspection'); addFlowNode('task'); createAndDrillPageForNode(state.selectedFlowNodeId)`);
    await checkAmis(`(() => {
      const {pg, wb, node} = amisContext();
      return isAmisPageCleared(pg) && pg.regions.body && !wb.showRibbon && !wb.showQueueBtn && !wb.showDetailBtn &&
        wb.primaryLabel === node.actionLabel && document.querySelector('.ae-body .aePlaceholder').innerText === '页面内容';
    })()`, 'createAndDrillPageForNode starts a new task with a blank canvas');
    await evalJs(`switchStudioTab('flowable'); addFlowNode('form')`);
    const formPages = await evalJs('Object.keys(getStudioDraft().pages).length');
    await evalJs('createAndDrillPageForNode(state.selectedFlowNodeId)');
    await checkAmis(`isAmisPageCleared(amisContext().pg) && amisContext().pg.regions.body && amisContext().wb.primaryLabel === '提交记录' &&
      Object.keys(getStudioDraft().pages).length === ${formPages}`, 'custom form starts with one blank page');
    await checkAmis(`(() => {
      const {pg, tpl, node} = amisContext();
      const html = renderAmisWorkbench(pg, {tpl, node, liveProject: getActiveProject(), previewOnly: false});
      return html.includes('当前工作台页面尚未配置组件') && html.includes('前往页面设计器');
    })()`, 'blank live page offers authorized admin a route to the designer');

    // Register a second station in PRJ-002 and mount a device without changing the original station.
    await evalJs(`setAdminTab('gateways', 'PRJ-002'); openAddGatewayModal()`);
    if (await evalJs(`$('agPrj').value`) !== 'PRJ-002') errors.push('Registration must use the filtered project');
    const newGwId = await evalJs(`$('agId').value`);
    await evalJs(`
      $('agStation').value = '南门 3 号磅房';
      $('agHost').value = '10.22.4.20:7890';
      document.querySelector('#layer button[type=submit]').click();
    `);
    if (!await evalJs(`getProjectGateways('PRJ-002').length === 2 && getGateway('${newGwId}').station === '南门 3 号磅房'`)) {
      errors.push('Failed to register a second gateway under PRJ-002');
    }
    await evalJs(`openAddDeviceModal('GW-SOUTH-02')`);
    const preset = await evalJs(`$('adGw').value`);
    if (preset !== 'GW-SOUTH-02') errors.push('Wrong preset gateway for device mounting');
    await evalJs(`
      $('adGw').value = '${newGwId}';
      $('adGw').dispatchEvent(new Event('change'));
    `);
    if (!await evalJs(`$('adLocation').innerText.includes('南门 3 号磅房')`)) errors.push('Gateway selection did not update the station preview');
    await evalJs(`
      $('adName').value = '南门 3 号车牌识别一体机';
      $('adType').value = '车牌识别';
      $('adEnd').value = '10.22.4.21:8000';
      document.querySelector('#layer button[type=submit]').click();
    `);
    const mounted = await evalJs(`getGatewayDevices('${newGwId}')[0]`);
    const updated = await readGateways();
    console.log(`[GATEWAYS] devices alias, auto-registration, modal preset=${preset}, mounted=${mounted?.gatewayId} / ${mounted?.projectId} / ${mounted?.station}`);
    if (mounted?.projectId !== 'PRJ-002' || mounted?.station !== '南门 3 号磅房' ||
        updated.cards[newGwId]?.length !== 1 || updated.cards['GW-SOUTH-02']?.length !== 3 || updated.sidebar !== gatewayCount + 2) {
      errors.push('Device did not inherit the selected gateway project and station');
    }

    // Exercise the empty-project, paused and no-active-vehicle fallbacks.
    await evalJs(`openProjectContext(state.projects.at(-1).id, 'clerk')`);
    await checkClerk(`!state.activeReceiptId && !!document.querySelector('.emptyStage')`, 'new project has no stale receipt');
    await click('.emptyStage .primary');
    await checkClerk(`state.clerkSheet === 'orders' && document.querySelector('.orderLedger .sheetEmpty') &&
      !document.querySelector('.orderRow')`, 'empty stage opens only its own orders');
    await click('.sheetHead button');
    await setInput('.clerkProjSwitcher select','PRJ-003','change');
    await checkClerk(`state.activeReceiptId === 'REC-261217-3004' && !state.clerkSheet`, 'Clerk project switch selects first active vehicle');
    await checkReceiving(`getReceiptTemplate(getReceiptById(state.activeReceiptId)).key === 'pilot_sand'`,
      'PRJ-003 direct weighing resolves to its sand template');
    await wbAction('exception');
    await click('#layer .mFoot .primary');
    await assertFullBleedWorkbench('pending approval');
    await click('.wbPageDock .primary');
    // The pilot LPR is mounted but still awaiting commissioning. Check the guard before bringing it online.
    await checkGateway(`getGatewayCapabilities().LPR === 'OFFLINE' && !!document.querySelector('[data-gateway-status="fault"]')`,
      'PRJ-003 待联调 LPR is offline');
    await wbAction('submit');
    await checkGateway(`getReceiptById(state.activeReceiptId).pendingKind === 'DEVICE_FAULT'`,
      'PRJ-003 manual approval does not bypass hardware checks');
    await evalJs("toggleDeviceFault('DEV-LPR3')");
    await click('.wbPageDock .primary');
    await wbAction('submit');
    await click('[data-amis-field="unloadChecked"]');
    await wbAction('submit');
    await wbAction('submit');
    await wbAction('submit');
    await evalJs(`enterRole('admin'); enterRole('clerk')`);
    await checkClerk(`!getActiveReceipts().length && state.activeReceiptId === getProjectReceipts()[0].id &&
      document.querySelector('.stageDraftSheet').innerText.includes('已完成并锁量')`, 'latest completed receipt selected when no vehicles are active');

    // Separate the large component sweep from the V4 publication checks above.
    await evalJs(`enterRole('admin'); switchActiveProject('PRJ-001',{silent:true});
      openTemplateInStudio('mix'); drillToPage('page_weigh_in'); clearAmisPage()`);
    const sweep = await evalJs(`(() => {
      const tested = [];
      for (const [type] of Object.values(AMIS_SYSTEM_GROUPS).flat()) {
        state.selectedAmisBlockUid = '__body__';
        addAmisBlock(type);
        const {pg,node,block} = amisContext();
        if (block.type !== type || !document.querySelector('.amisEditBlock.selected > .amisBlockInner')?.innerHTML.trim() ||
            !document.querySelector('[data-inspector-delete=block]')) throw Error('Missing editor controls for '+type);
        const isolated = {...pg,blocks:[block]};
        const json = JSON.stringify(toAmisJson(isolated,node));
        if (JSON.stringify(toAmisJson(decodeAmisPage(JSON.parse(json),isolated),node)) !== json) throw Error('Round trip failed for '+type);
        // Give every slot a child to verify nesting and visible content in runtime views.
        if (block.slots) block.slots.forEach((slot,i) => {
          state.selectedAmisBlockUid = block.uid;
          state.amisSlots[block.uid] = i;
          addAmisBlock('tpl');
          updateAmisProp('text',slot.title+' · 现场验收');
          state.amisSlots[block.uid] = 0;
        });
        if (type === 'tpl') updateAmisProp('text','实时比例 \${data.input_range}%');
        if (type === 'custom-html') updateAmisProp('text','<img src="invalid" onerror="alert(1)">');
        tested.push(type);
      }
      const {pg,node} = amisContext();
      const json = JSON.stringify(toAmisJson(pg,node));
      selectAmisBlock('__page__',true);
      return {tested, identical:JSON.stringify(toAmisJson(decodeAmisPage(JSON.parse(json),pg),node)) === json};
    })()`);
    if (!sweep.identical || sweep.tested.join() !== catalog.types.join()) errors.push('[CATALOG] aggregate JSON round trip failed');
    console.log(`[CATALOG] inserted=${sweep.tested.length} isolated schemas=${sweep.tested.length} nested roundTrip=${sweep.identical}`);
    const checkSystemPage = async mode => {
      const result = await evalJs(`(() => {
        const root = document.querySelector('.aePage,.wbLivePage');
        const cells = [...root.querySelectorAll('.wbPageBody .wbCustomCanvas > .amisGrid > .amisCell > .amisBlockInner')];
        return {
          width: root.clientWidth,
          rendered: cells.filter(el => el.firstElementChild && el.clientHeight && el.clientWidth).map(el=>el.dataset.type),
          overflow: [root,...root.querySelectorAll('*')].filter(el=>el instanceof HTMLElement && el.clientWidth &&
            !el.matches('input,textarea') && el.scrollWidth > el.clientWidth + 1).map(el=>[el.closest('[data-type]')?.dataset.type,el.className]),
          unsafe: !!root.querySelector('iframe, [data-type="custom-html"] img, [data-type="custom-html"] script')
        };
      })()`);
      const missing = catalog.types.filter(t=>!result.rendered.includes(t));
      console.log(`[CATALOG] ${mode} width=${result.width} rendered=${result.rendered.length} overflow=${result.overflow.length} externalFramesOrRawHtml=${result.unsafe}`);
      if (missing.length || result.overflow.length || result.unsafe || (mode.includes('H5') && result.width !== 390)) {
        errors.push(`[CATALOG] ${mode} missing=${missing} overflow=${JSON.stringify(result.overflow)} unsafe=${result.unsafe}`);
      }
    };
    await checkSystemPage('design PC');
    await tab('code');
    await click('.aeCodeActions .primary');
    await tab('components');
    await tab('h5');
    await checkSystemPage('design H5');
    await click('.aeToolsRight .primary');
    await checkSystemPage('preview H5');
    await tab('pc');
    await checkSystemPage('preview PC');

    // Decode the actual matrix where the installed browser exposes a QR reader.
    const qr = await send('Runtime.evaluate', {awaitPromise:true,returnByValue:true,expression:`(async () => {
      if (!window.BarcodeDetector || !(await BarcodeDetector.getSupportedFormats()).includes('qr_code')) return 'unavailable';
      const svg = document.querySelector('.acQr svg').outerHTML.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="348" height="348" ');
      const image = new Image();
      image.src = 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(svg);
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 348;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,348,348);
      ctx.drawImage(image,0,0);
      const [code] = await new BarcodeDetector({formats:['qr_code']}).detect(canvas);
      return code?.rawValue;
    })()`});
    console.log('[CATALOG] browser QR decode', qr.result.value);
    if (!['unavailable','ORD-2612-018'].includes(qr.result.value)) errors.push('Work order QR matrix failed to decode');

    const testControls = async live => {
      const values = live ? 'getReceiptById(state.activeReceiptId).formValues' : 'state.amisPreviewValues';
      await click('.acSwitch input');
      await setInput('.acRange input[type=range]', '76');
      await click('.acStars [data-value="5"]');
      await click('[data-type="button"] button');
      await checkAmis(`$('toast').innerText === '验收确认成功'`, 'button toast');
      await click('.acCarousel [aria-label="下一张"]');
      await click('.acPagination [aria-label="下一页"]');
      await setInput('[data-type="input-tag"] input','抽检');
      await click('[data-type="input-tag"] .acInline button');
      await checkAmis(`(() => {
        const values = ${values};
        return values.switch === false && values.input_range === 76 && values.input_rating === 5 &&
          values.input_tag.includes('抽检') && document.querySelector('.acRating output').innerText === '5 / 5' &&
          document.querySelector('.acRange output').innerText === '76' &&
          [...document.querySelectorAll('.acText')].some(el => el.innerText.includes('实时比例 76%')) &&
          document.querySelector('.acCarousel figure:not([hidden])').innerText === '车尾俯拍' &&
          document.querySelector('.acPagination [aria-current]').innerText === '2';
      })()`, (live ? 'Clerk' : 'preview') + ' switch, slider, rating, interpolation, carousel, pagination and tag entry');
      await click('[data-entry="抽检"] button');
      await click('[data-type="input-file"] .acUpload');
      await click('[data-type="input-image"] .acUpload');
      await checkAmis(`${values}.input_file[0].endsWith('.pdf') && ${values}.input_image[0].endsWith('.jpg') &&
        !!document.querySelector('.acToken .acPhoto') && !${values}.input_tag.includes('抽检')`, 'mock attachments and tag removal');
      await click('[data-type="input-file"] .acToken button');
      await click('[data-type="input-image"] .acToken button');
      await setInput('[data-type="chained-select"] select:first-child','临时工程','change');
      await click('.acDropdown summary');
      await click('.acDropdown [data-value="待复核"]');
      await click('.acSegment [data-value="复核"]');
      await checkAmis(`${values}.chained_select === '临时工程/砂石' && ${values}.dropdown_button === '待复核' &&
        ${values}.button_group_select === '复核' && !${values}.input_file.length && !${values}.input_image.length`, 'cascading and button selectors plus attachment removal');
      await setInput('[data-type="nested-select"] select','主体结构/钢筋','change');
      await setInput('[data-type="tree-select"] select','临时工程/水泥','change');
      await setInput('[data-type="input-date-range"] input:last-child', '2026-12-19','change');
      await setInput('[data-type="input-color"] input','#3377bb');
      await setInput('[data-type="input-password"] input','demo');
      await checkAmis(`${values}.nested_select === '主体结构/钢筋' && ${values}.tree_select === '临时工程/水泥' &&
        ${values}.input_date_range[1] === '2026-12-19' && ${values}.input_color === '#3377bb' && ${values}.input_password === '••••••'`,
        'tree, nested select, date range, color and masked demo password');
      await click('.acNav button:nth-child(2)');
      await setInput('.acSearch input','6K327');
      await click('.acSearch button');
      await click('.acLog button');
      await click('[data-type="audio"] .acPlay');
      await checkAmis(`document.querySelector('.acNav [aria-current]').innerText === '在场车辆' &&
        document.querySelector('.acSearch output').innerText === '浙A·6K327' &&
        document.querySelector('.acLog button').getAttribute('aria-pressed') === 'false' &&
        document.querySelector('[data-type="audio"] .acPlay').getAttribute('aria-pressed') === 'true'`,
        'navigation, local search, log pause and media controls');
      await click('[data-type="audio"] .acPlay');
      await click('[data-type="action-dialog"] button');
      await checkAmis(`$('layer').open && $('layer').innerText.includes('验收要求')`, 'action dialogue opens');
      await click('#layer .mClose');
      await click('.acWizardNav .primary');
      await checkAmis(`document.querySelector('.acWizardSteps [aria-current=step]').innerText.includes('步骤 2') &&
        document.querySelector('.acWizard > .amisSlot:not([hidden])').innerText.includes('步骤 2')`, 'wizard advances with nested content');
      await click('.acWizardNav button:first-child');
      await checkAmis(`document.querySelector('.acWizardNav button:first-child').disabled &&
        document.querySelector('.acCarousel').dataset.slide === '1'`, 'wizard returns without resetting adjacent widgets');
    };
    await testControls(false);
    await click('.aeToolsRight .primary');
    await evalJs(`openPublishModal(); publishTemplateNow(); closeLayer(); enterRole('clerk');
      openDispatchModal('ORD-2612-018'); confirmDispatch('ORD-2612-018'); $('toast').classList.remove('open')`);
    await checkSystemPage('Clerk PC');
    await testControls(true);
    await send('Emulation.setDeviceMetricsOverride', { width:390, height:844, deviceScaleFactor:2, mobile:true });
    await checkSystemPage('Clerk H5');
    await assertFullBleedWorkbench('all system components mobile');
    await send('Emulation.setDeviceMetricsOverride',viewport);

    // Use a fresh demo workspace so the earlier receipt completions and catalog sweep cannot
    // change the vehicles, template versions or defaults in this publication scenario.
    await evalJs(`state = createInitialState(); loginWithAccount('admin'); openTemplateInStudio('mix');
      drillToPage('page_weigh_in'); editAmisStructure('b_w2','delete'); editAmisStructure('b_w1','delete');
      selectAmisBlock('__page__'); $('toast').classList.remove('open')`);

    const waitFor = async (expression, label) => {
      for (let n = 0; n < 60; n++) {
        if (await evalJs(expression)) return;
        await sleep(50);
      }
      throw new Error(`[AMIS] Timed out waiting for ${label}`);
    };
    const decodedImage = selector => waitFor(`(() => {
      const img = document.querySelector(${JSON.stringify(selector)});
      return img?.complete && img.naturalWidth > 0 && img.naturalHeight > 0;
    })()`, selector + ' to decode');
    const addDisplay = async (type, props) => {
      await tile(type);
      for (const [key,value] of Object.entries(props)) await setInput(prop(key), value);
    };
    const chooseVar = async (key, expr) => {
      await click(`[data-var-picker="${key}"]`);
      await click(`#aeVarList [data-var-expr="${expr}"]`);
    };
    const frontSrc = '${receipt.frontPhotoUrl}', rearSrc = '${receipt.rearPhotoUrl}';
    const noteSrc = '${receipt.deliveryNoteImg}', signSrc = '${receipt.eSignImg}';
    const previewSrc = '.aeResolvePreview[for="aeVar-src"]';
    const staticImage = 'data:image/svg+xml,' + encodeURIComponent(testSvg);
    for (const [key,value] of [['siteMap',staticImage],['shift','早班']]) {
      await click('.aeDataLabel button');
      await setInput('.aeDatum:last-child input[aria-label=键名]',key,'change');
      await setInput('.aeDatum:last-child input[aria-label=值]',value);
    }
    await click('[data-action="context-preview"]');
    await checkAmis(`$('layer').open && !!document.querySelector('[data-var-group=page] [data-var-expr="\${data.siteMap}"][data-var-type=image] .aeVarThumb img')`,
      'page data inspector exposes newly added image URL');
    await click('#layer .mClose');
    await addDisplay('heading',{ text:'进场影像核验 · ' });
    await chooseVar('text','${receipt.plate}');
    await addDisplay('collapse',{panelTitle:'订单详情与核验记录'});
    await addDisplay('input-text',{name:'checkMemo',label:'核验记录',defaultValue:'待核验'});
    await addDisplay('input-text',{name:'operatorName',label:'值班员'});
    await chooseVar('binding','${project.operator}');
    await addDisplay('tpl',{text:'${data.shift} · ${chain.computedQty} · ${checkMemo}'});
    await addDisplay('card',{text:'${supplier.name}',caption:'${order.sitePart}'});
    await tile('qrcode');
    await chooseVar('text','${order.id}');
    await addDisplay('link',{url:'https://example.com/receiving/${project.id}/${order.id}'});
    await addDisplay('iframe',{url:'/libra/${project.id}/orders'});
    await click('.amisEditBlock:has(> [data-type="heading"])');
    await tile('image');
    await checkAmis(`amisContext().block.src === '${frontSrc}' && $('aeVar-src').value === '${frontSrc}' &&
      document.querySelector('${previewSrc}').innerText.includes('libra://camera/concrete/front') &&
      document.querySelector('.acImgFrame[data-resolved-src="libra://camera/concrete/front"] .camTile.concrete:not(.rear) .photo') &&
      !document.querySelector('.acImgZoom')`, 'default camera, resolved source and non-interactive design frame');

    await click('[data-var-picker=src]');
    await matchesText('#layer', ['插入系统上下文变量','当前过磅单与抓拍影像','关联要货订单与物料',
      '绑定组件链输出 (LiteFlow)','本页表单字段与静态数据','项目与值班环境']);
    await decodedImage('#aeVarList [data-var-group=receipt] img');
    await checkAmis(`(() => {
      const groups = [...document.querySelectorAll('#aeVarList .aeVarGroup')];
      const pins = [...groups[0].querySelectorAll('.aeVarRow')].slice(0,4);
      return $('layer').open && groups.map(g=>g.dataset.varGroup).join() === 'receipt,order,chain,page,project' &&
        groups.every(g=>g.querySelector('.aeVarRow')) && pins.length === 4 &&
        pins.every(row=>row.dataset.varType === 'image' && row.querySelector('.aeVarThumb') && row.querySelector('.aeVarType').innerText === '图片') &&
        groups[3].querySelector('[data-var-expr="\${checkMemo}"]') &&
        groups[3].querySelector('[data-var-expr="\${data.siteMap}"][data-var-type=image]') &&
        groups[4].querySelector('[data-var-expr="\${gateway.capabilities.LPR}"]') &&
        groups[4].querySelector('[data-var-expr="\${gateway.evaluation.degradeMode}"]') &&
        document.querySelector('.aeVarGroups').scrollWidth <= document.querySelector('.aeVarGroups').clientWidth;
    })()`, 'five populated variable groups, pinned photo thumbnails and new page field');
    await snap('14e-studio-amis-var-picker.png');
    await click('#layer [data-var-filter=image]');
    await checkAmis(`document.querySelectorAll('#layer .aeVarRow').length === 5 &&
      !document.querySelector('#layer .aeVarRow:not([data-var-type=image])')`, 'image filter includes the static image');
    await click('#layer [data-var-filter=all]');
    await setInput('#aeVarSearch','送货单');
    await checkAmis(`document.querySelectorAll('#layer .aeVarRow').length === 1 &&
      document.querySelector('#layer .aeVarRow').dataset.varExpr === '${noteSrc}'`, 'search narrows picker to delivery note');
    await click(`#aeVarList [data-var-expr="${noteSrc}"]`);
    await decodedImage('.aePage img.acImgReal');
    await checkAmis(`!$('layer').open && $('aeVar-src').value === '${noteSrc}' && amisContext().block.src === '${noteSrc}' &&
      document.querySelector('.acImgReal').src.startsWith('data:image/svg+xml') &&
      decodeURIComponent(document.querySelector('.acImgReal').src).includes('随车送货单')`, 'picked delivery note is a decoded offline SVG');

    await setInput(prop('thumbMode'),'contain','change');
    await setInput(prop('imgHeight'),'220');
    await setInput(prop('name'),'deliveryScan');
    await setInput(prop('imageIndex'),'2','change');
    await setInput(prop('caption'),'随车送货单 · ');
    await chooseVar('caption','${order.id}');
    await click('[data-toolbar-action="context-preview"]');
    await checkAmis(`$('aeVarListTab').getAttribute('aria-selected') === 'true' && !$('aeVarList').hidden &&
      $('aeVarJson').hidden && document.querySelectorAll('#layer .aeVarGroup').length === 5`, 'context grouped list tab');
    await click('#aeVarJsonTab');
    await checkAmis(`(() => {
      const box = document.querySelector('.aeVarJsonBox');
      const json = JSON.parse(box.textContent);
      return $('aeVarList').hidden && !$('aeVarJson').hidden && box.scrollWidth <= box.clientWidth &&
        json.receipt.plate === '浙A·6K327' && json.order.id === 'ORD-2612-018' && json.chain.resultCode === 'PASS' &&
        json.gateway.id === 'GW-EAST-01' && json.gateway.capabilities.cameraChannels === 2 && json.gateway.evaluation.degradeMode === 'FULL' &&
        json.project.id === 'PRJ-001' && json.data.shift === '早班' && json.receipt.deliveryNoteImg.length < 80 && json.data.siteMap.length < 80;
    })()`, 'context JSON reflects the project, active vehicle, bound chain and compact images');
    await snap('14f-studio-amis-context-preview.png');
    await click('#aeVarListTab');
    await checkAmis(`!$('aeVarList').hidden && $('aeVarJson').hidden`,'context switches back to grouped variables');
    await click('#layer .mClose');

    for (const [expr,expected] of [[frontSrc,'libra://camera/concrete/front'],[rearSrc,'libra://camera/concrete/rear'],
      [signSrc,'电子签名'],[noteSrc,'随车送货单']]) {
      await click(`.aeVarQuickChip[data-quick-expr="${expr}"]`);
      const camera = expected.startsWith('libra:');
      if (!camera) await decodedImage('.aePage img.acImgReal');
      await checkAmis(`$('aeVar-src').value === '${expr}' && document.querySelector('.aeVarQuickChip[aria-pressed=true]').dataset.quickExpr === '${expr}' &&
        document.querySelector('${previewSrc}').innerText.includes('${expected}') &&
        ${camera ? `document.querySelector('.acImgFrame.libraCam').dataset.resolvedSrc === '${expected}'` :
          `decodeURIComponent(document.querySelector('.acImgReal').src).includes('${expected}')`}`, 'quick chip updates inspector and canvas ' + expr);
    }

    await setInput(prop('src'), staticImage);
    await decodedImage('.aePage img.acImgReal');
    await checkAmis(`document.querySelector('.acImgReal').naturalWidth === 240 &&
      document.querySelector('.acImgReal').src === ${JSON.stringify(staticImage)}`,'literal data URL');
    await setInput(prop('src'),`http://127.0.0.1:${httpPort}/proof/\${receipt.id}.svg`);
    await decodedImage('.aePage img.acImgReal');
    await checkAmis(`document.querySelector('.acImgReal').naturalWidth === 240 &&
      document.querySelector('.acImgReal').src.endsWith('/proof/REC-261217-1048.svg') && !document.querySelector('.acImgFallback')`,
      'HTTP image URL interpolates the current receipt identifier');
    await setInput(prop('src'),'');
    await chooseVar('binding','${data.siteMap}');
    await decodedImage('.aePage img.acImgReal');
    await checkAmis(`document.querySelector('.acImgReal').naturalWidth === 240`,'binding reads page static image');
    await setInput(prop('binding'),'');
    await setInput(prop('name'),'data.siteMap');
    await decodedImage('.aePage img.acImgReal');
    await checkAmis(`document.querySelector('.acImgReal').naturalWidth === 240`,'image name lookup');
    await setInput(prop('name'),'');
    await checkAmis(`!!document.querySelector('.acImgFrame .camTile.steel:not(.rear)')`,'legacy image index fallback');
    await setInput(prop('name'),'deliveryScan');
    await chooseVar('defaultImage',rearSrc);
    await setInput(prop('src'),'${receipt.nonExistentField}');
    await checkAmis(`document.querySelector('.acImgFallback')?.innerText === '兜底图' && !!document.querySelector('.acImgFrame .camTile.rear')`,
      'unresolved source uses evaluated default image');
    await setInput(prop('defaultImage'),'');
    await checkAmis(`document.querySelector('.acImgEmpty')?.innerText.includes('\${receipt.nonExistentField}') &&
      document.querySelector('${previewSrc} .unresolved')?.innerText.includes('未在当前上下文找到') && !document.querySelector('.acImgReal')`,
      'unresolved source without fallback shows warning and empty state');
    const brokenImage = `http://127.0.0.1:${httpPort}/proof/broken.png`;
    await setInput(prop('defaultImage'),'libra://camera/concrete/rear');
    await setInput(prop('src'),brokenImage);
    await waitFor(`document.querySelector('.acImgFallback')?.innerText === '已降级为兜底图'`,'failed URL to switch to camera');
    await checkAmis(`!!document.querySelector('.acImgFrame[data-resolved-src="libra://camera/concrete/rear"] .camTile.rear') &&
      !document.querySelector('.acFigure img')`, 'failed URL removed before camera fallback');
    await setInput(prop('defaultImage'),staticImage);
    await decodedImage('.aePage img.acImgReal');
    await checkAmis(`document.querySelector('.acImgReal').dataset.fallbackTried === '1' &&
      document.querySelector('.acImgReal').naturalWidth === 240`, 'failed URL retries one real fallback image');
    await setInput(prop('defaultImage'),'data:image/png;base64,AA==');
    await waitFor(`document.querySelector('.acImgEmpty')?.innerText.includes('图片加载失败') && !document.querySelector('.acFigure img')`,
      'failed primary and fallback to leave no broken image');

    await setInput(prop('src'),noteSrc);
    await setInput(prop('defaultImage'),rearSrc);
    await click(prop('enlargeAble'));
    await checkAmis(`amisContext().block.enlargeAble === false`,'zoom switch stores boolean false');
    await click(prop('enlargeAble'));
    await checkAmis(`(() => {
      const {pg, node, block} = amisContext();
      const schema = toAmisJson(pg,node);
      const copy = decodeAmisPage(JSON.parse(JSON.stringify(schema)),pg);
      const image = copy.blocks.find(b=>b.type === 'image');
      return image.src === '${noteSrc}' && image.defaultImage === '${rearSrc}' && image.thumbMode === 'contain' &&
        image.imgHeight === 220 && image.enlargeAble === true && image.caption === '随车送货单 · \${order.id}' &&
        image.name === 'deliveryScan' && image.imageIndex === 2 && block.uid !== image.uid &&
        JSON.stringify(toAmisJson(copy,node)) === JSON.stringify(schema);
    })()`, 'lossless image properties and nested page schema round trip');

    // Give the published page two half-width pictures and keep the detailed record in its own fold.
    const halfImage = () => click('.amisEditBlock.selected > .aeBlockTools [title="切换整行 / 半行"]');
    await setInput(prop('imgHeight'),'350');
    await halfImage();
    await addDisplay('alert',{text:'请核对要货订单 ${order.id} 与随车送货单，确认物料为 ${material.name}，施工部位为 ${order.sitePart}。'});
    await click('.amisEditBlock:has(> [data-type="heading"])');
    await addDisplay('image',{caption:'车头全景 · ${project.stationShort} · ${receipt.id}',imgHeight:350});
    await halfImage();

    const checkReadouts = async (mode, live = false) => {
      await checkAmis(`(() => {
        const rec = ${live ? 'getReceiptById(state.activeReceiptId)' : 'getActiveReceipts()[0]'};
        const order = getOrder(rec.orderId), project = getActiveProject();
        const root = document.querySelector('.wbCustomCanvas');
        const text = selector => root.querySelector(selector)?.textContent;
        const chain = buildAmisRuntimeContext().data.chain;
        return text('.acHeading') === '进场影像核验 · ' + rec.plate && text('.amisAlert').includes(order.id) &&
          text('.acCard p') === getSupplier(order.supplierId).name && text('.acCard footer') === order.sitePart &&
          text('.acFramePreview code') === '/libra/' + project.id + '/orders' &&
          text('.acText') === '早班 · ' + chain.computedQty + ' · 待核验' &&
          root.querySelector('.acQr svg')?.getAttribute('aria-label') === order.id &&
          root.querySelector('.acLink')?.href === 'https://example.com/receiving/' + project.id + '/' + order.id &&
          root.querySelector('[data-amis-field=operatorName]')?.value === state.userName &&
          !root.textContent.includes('\${') && !root.querySelector('iframe');
      })()`, mode + ' resolves heading, alert, card, iframe, tpl, QR, link and field binding');
    };
    const checkZoom = async (source, mode) => {
      const frame = `.wbCustomCanvas button.acImgFrame[data-source-expr="${source}"]`;
      const caption = await evalJs(`document.querySelector('${frame}').closest('figure').querySelector('figcaption').innerText`);
      await checkAmis(`(() => {
        const el = document.querySelector('${frame}');
        const badge = el.querySelector('.acImgZoom').getBoundingClientRect();
        return badge.top >= el.getBoundingClientRect().bottom && badge.width > 0 &&
          badge.bottom <= el.closest('figure').getBoundingClientRect().bottom;
      })()`, mode + ' zoom cue stays clear of the image');
      await click(frame + ' .acImgZoom');
      if (source === noteSrc) await decodedImage('#layer .acImgReal');
      await checkAmis(`(() => {
        const dlg = $('layer'), photo = dlg.querySelector('.acImgLightbox .acImgFrame');
        return dlg.open && photo?.dataset.resolvedSrc === document.querySelector('${frame}').dataset.resolvedSrc &&
          dlg.querySelector('figcaption').textContent.includes(${JSON.stringify(caption)}) &&
          dlg.querySelector('.acImgSource').textContent === '${source}' && !dlg.querySelector('.acImgZoom') &&
          photo.clientWidth > 250 && photo.clientHeight > 120 && dlg.scrollWidth <= dlg.clientWidth &&
          dlg.getBoundingClientRect().bottom <= innerHeight && dlg.getBoundingClientRect().right <= innerWidth;
      })()`, mode + ' zoom opens the displayed image, caption and source within viewport');
      await click('#layer .mClose');
      await checkAmis(`!$('layer').open && !$('layer').childElementCount`, mode + ' zoom closes cleanly');
    };
    await checkReadouts('Studio design');
    await tab('h5');
    await checkReadouts('Studio H5 design');
    await click('.aeToolsRight .primary');
    await checkReadouts('Studio H5 preview');
    await decodedImage('.aePage img.acImgReal');
    await checkAmis(`document.querySelector('.aePage').clientWidth === 390 &&
      [...document.querySelectorAll('.acImgFrame')].every(el=>el.clientWidth && el.scrollWidth <= el.clientWidth) &&
      getComputedStyle(document.querySelector('.acImgReal')).objectFit === 'contain'`,'H5 preview image geometry and fit');
    await checkZoom(noteSrc,'H5 preview document');
    await tab('pc');
    await checkReadouts('Studio PC preview');
    await checkZoom(frontSrc,'PC preview camera');
    await checkAmis(`document.querySelector('[data-type=collapse] details').open`,'nested record is expanded for editing');
    await evalJs(`document.querySelector('[data-amis-field=checkMemo]').focus()`);
    await setInput('[data-amis-field=checkMemo]','抽查合格');
    await checkAmis(`document.activeElement.dataset.amisField === 'checkMemo' &&
      document.querySelector('.acText').innerText.endsWith('抽查合格')`,'preview field updates nested template without losing focus');
    await click('.aeToolsRight .primary');

    // Publish the same designed content through both templates. Each order still uses its own
    // material, flow, chain and receipt when the clerk changes cars via the queue.
    const publishPage = async key => {
      const version = await evalJs(`state.templates.${key}.version`);
      await evalJs('openPublishModal()');
      await click('#layer .mFoot .primary');
      await checkAmis(`state.templates.${key}.version === ${version + 1} &&
        state.templates.${key}.pages.page_weigh_in.blocks.filter(b=>b.type === 'image').length === 2`, key + ' image page published');
      await click('#layer .mClose');
    };
    await publishPage('mix');
    await evalJs(`openTemplateInStudio('steel'); drillToPage('page_weigh_in')`);
    await tab('code');
    const steelSchema = await evalJs(`(() => {
      const source = toAmisJson(state.templates.mix.pages.page_weigh_in);
      const current = JSON.parse($('amisJsonBox').value);
      return JSON.stringify({ ...current, body:source.body, data:source.data });
    })()`);
    await setInput('#amisJsonBox',steelSchema);
    await click('.aeCodeActions .primary');
    await publishPage('steel');
    await evalJs(`loginWithAccount('lin.jianing')`);
    const dispatchCar = async (order,plate) => {
      await evalJs(`openDispatchModal('${order}')`);
      await setInput('#dpPlate',plate);
      await click('#layer .mFoot .primary');
      await evalJs(`$('toast').classList.remove('open')`);
    };
    await dispatchCar('ORD-2612-019','浙A·8F257');
    await dispatchCar('ORD-2612-018','浙A·7L326');
    const checkCar = async (camKey,plate,orderId) => {
      await decodedImage('.wbLivePage .acImgReal');
      await checkClerk(`(() => {
        const rec = getReceiptById(state.activeReceiptId);
        const camera = document.querySelector('.wbLivePage .libraCam');
        const note = document.querySelector('.wbLivePage .acImgReal');
        const svg = decodeURIComponent(note.src);
        return rec.plate === '${plate}' && rec.orderId === '${orderId}' &&
          camera.dataset.resolvedSrc === 'libra://camera/${camKey}/front' &&
          getComputedStyle(camera.querySelector('.camTile.${camKey}:not(.rear) .photo')).backgroundImage.startsWith('url("data:image/png') &&
          svg.startsWith('data:image/svg+xml') && svg.includes(rec.plate) && svg.includes(rec.orderId) &&
          svg.includes(getMaterial(getOrder(rec.orderId).materialId).name) &&
          camera.closest('figure').querySelector('figcaption').textContent.includes(rec.id) &&
          note.closest('figure').querySelector('figcaption').textContent.includes(rec.orderId) &&
          document.querySelectorAll('.wbLivePage .acImgZoom').length === 2;
      })()`, camKey + ' camera and voucher match current plate, order, material and receipt');
      await checkReadouts(camKey + ' live Clerk',true);
      await assertFullBleedWorkbench(camKey + ' dynamic images');
    };
    await checkCar('concrete','浙A·7L326','ORD-2612-018');
    await click('[data-type=collapse] summary');
    await checkClerk(`!document.querySelector('[data-type=collapse] details').open &&
      document.querySelector('[data-type=collapse] summary').innerText === '订单详情与核验记录'`, 'collapse details to compare evidence side by side');
    await snap('22c-clerk-dynamic-image.png');
    await checkZoom(frontSrc,'live Clerk PC camera');
    await checkZoom(noteSrc,'live Clerk PC document');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
    try {
      await assertFullBleedWorkbench('dynamic images mobile');
      await checkZoom(frontSrc,'live Clerk 390px camera');
      await checkZoom(noteSrc,'live Clerk 390px document');
    } finally {
      await send('Emulation.setDeviceMetricsOverride',viewport);
    }
    await wbAction('queue');
    await evalJs(`[...document.querySelectorAll('.slideSheet .queueRow')].find(row=>row.innerText.includes('浙A·8F257')).click()`);
    await checkCar('steel','浙A·8F257','ORD-2612-019');

    // Start again on the unmodified mix template. Exercise the same live receipt at both stations.
    const resetClerk = () => evalJs(`state = createInitialState(); loginWithAccount('lin.jianing'); $('toast').classList.remove('open')`);
    const checkReceipt = (expr, label) => checkReceiving(`(() => {
      const rec = getReceiptById(state.activeReceiptId);
      const order = getOrder(rec.orderId);
      const tpl = getReceiptTemplate(rec);
      const steps = rec.stepExecutions;
      return ${expr};
    })()`, label);
    const checkLayouts = async label => {
      await assertFullBleedWorkbench(label);
      await assertMobileWorkbench(label);
    };
    const checkHistory = async (expected, screenshot) => {
      await wbAction('detail');
      await checkReceipt(`(() => {
        const list = document.querySelector('[data-section="step-executions"] .stepExecList');
        const entries = ${JSON.stringify(expected)};
        return list?.children.length === entries.length && steps.length === entries.length &&
          entries.every(([id, mode], i) => {
            const item = list.children[i], step = steps[i];
            return item.dataset.gatewayId === id && step.gatewayId === id && step.capabilitySnapshot.gatewayId === id &&
              item.dataset.degradeMode === mode && step.degradeMode === mode && item.innerText.includes(step.station) &&
              item.innerText.includes(step.nodeLabel) && item.querySelector('time').textContent === step.at;
          });
      })()`, 'detail drawer matches ' + expected.map(([id, mode]) => id + '/' + mode).join(' → '));
      if (screenshot) {
        await evalJs(`$('toast').classList.remove('open')`);
        await checkLayouts('fault audit drawer');
        await snap(screenshot);
      }
      await click('.sheetHead button');
    };
    await resetClerk();
    await checkReceipt(`rec.id === 'REC-261217-1048' && rec.step === 0 && !steps.length && tpl.key === 'mix' &&
      state.activeGatewayId === 'GW-EAST-01' && document.querySelectorAll('.wbCamPair .camTile').length === 2 &&
      [...document.querySelector('[data-clerk-gateway]').options].map(o => o.value).join() === 'GW-EAST-01,GW-EAST-02,MOBILE_NONE'`,
      'mix starts in full dual-camera mode with only project-local gateway choices');
    await evalJs(`switchClerkGateway('GW-SOUTH-02')`);
    await checkGateway(`state.activeGatewayId === 'GW-EAST-01' && $('toast').innerText.includes('当前项目')`,
      'Clerk rejects another project’s gateway');
    await evalJs(`switchClerkGateway('GW-EAST-02'); $('toast').classList.remove('open')`);
    await checkReceipt(`rec.id === 'REC-261217-1048' && rec.receivingMode === 'weighbridge_std' && tpl === state.templates.mix &&
      state.activeGatewayId === 'GW-EAST-02' && document.querySelector('[data-clerk-gateway]').value === 'GW-EAST-02' &&
      document.querySelector('[data-gateway-status="degraded"][data-degrade-mode="LEGAL_DEGRADE"]')?.innerText.includes('未配置 LPR') &&
      document.querySelectorAll('.wbCamPair.single .camTile').length === 1 &&
      document.querySelector('.camTag').innerText.includes('单路抓拍') && !document.querySelector('.camTile.rear,.camSeg') &&
      document.querySelector('[data-amis-field="manualPlate"]')?.value === rec.plate`,
      'same mix template uses one camera and manual plate entry at GW-EAST-02');
    await checkAmis(`(() => {
      const { gateway, chain } = buildAmisRuntimeContext().data;
      return gateway.id === 'GW-EAST-02' && gateway.evaluation.degradeMode === 'LEGAL_DEGRADE' &&
        gateway.capabilities.LPR === 'UNCONFIGURED' && chain.proofMode === '单路抓拍';
    })()`, 'live context reflects single-channel degradation');
    await checkLayouts('26-clerk-gateway-degrade');
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, height: 1080 });
    try {
      await snap('26-clerk-gateway-degrade.png');
    } finally {
      await send('Emulation.setDeviceMetricsOverride', viewport);
    }
    await setInput('[data-amis-field="manualPlate"]', '');
    await wbAction('submit');
    await checkReceipt(`rec.step === 0 && !steps.length && $('toast').innerText.includes('手工登记车牌')`,
      'missing manual plate blocks the degraded step');
    await setInput('[data-amis-field="manualPlate"]', '浙A·6K328');
    await wbAction('capture');
    await wbAction('submit');
    await checkReceipt(`rec.id === 'REC-261217-1048' && tpl.key === 'mix' && rec.step === 1 && !rec.exceptionPending &&
      rec.plate === '浙A·6K328' && rec.captures === 2 && steps.length === 1 && steps[0].stepIndex === 0 &&
      steps[0].gatewayId === 'GW-EAST-02' && steps[0].degradeMode === 'LEGAL_DEGRADE' && steps[0].resultCode === 'PASS' &&
      steps[0].capabilitySnapshot.LPR === 'UNCONFIGURED' && steps[0].capabilitySnapshot.cameraChannels === 1`,
      'step 1 stores manual evidence and GW-EAST-02 LEGAL_DEGRADE snapshot');
    await setInput('[data-clerk-gateway]', 'GW-EAST-01', 'change');
    await click('[data-amis-field="unloadChecked"]');
    await wbAction('submit');
    await checkReceipt(`rec.step === 2 && tpl.key === 'mix' && steps[1]?.stepIndex === 1 &&
      steps[1].capabilitySnapshot.LPR === 'ONLINE' && steps[1].capabilitySnapshot.cameraChannels === 2`,
      'step 2 uses the restored full profile on the original mix receipt');
    const eastHistory = [['GW-EAST-02', 'LEGAL_DEGRADE'], ['GW-EAST-01', 'FULL']];
    await checkHistory(eastHistory);

    // A mounted LPR going offline must suspend the step, even if the prior station allowed manual entry.
    await evalJs(`toggleDeviceFault('DEV-LPR1')`);
    await checkGateway(`getGatewayCapabilities().LPR === 'OFFLINE' &&
      document.querySelector('[data-gateway-status="fault"][data-degrade-mode="FAULT_DEGRADED"][role=alert]')?.innerText.includes('LPR') &&
      !document.querySelector('[data-amis-field="manualPlate"]')`, 'offline LPR raises the anti-cheat alert');
    await checkLayouts('offline LPR');
    await wbAction('submit');
    await evalJs('submitCurrentWorkbenchStep()');
    await checkReceipt(`rec.exceptionPending === true && rec.pendingKind === 'DEVICE_FAULT' && rec.pendingApprover === getActiveProject().approver &&
      rec.step === 2 && rec.lockedQty === null && steps.length === 3 && steps[2].stepIndex === 2 &&
      steps[2].gatewayId === 'GW-EAST-01' && steps[2].degradeMode === 'FAULT_DEGRADED' && steps[2].resultCode === 'DEVICE_FAULT' &&
      steps[2].capabilitySnapshot.LPR === 'OFFLINE' && steps[1].capabilitySnapshot.LPR === 'ONLINE' &&
      document.querySelector('.stageDraftSheet').innerText.includes('禁止静默降级')`,
      'OFFLINE suspends step 3 once and preserves the earlier online snapshot');
    await checkLayouts('fault approval');
    const faultHistory = [...eastHistory, ['GW-EAST-01', 'FAULT_DEGRADED']];
    await checkHistory(faultHistory, '26b-clerk-offline-fault.png');
    await evalJs(`toggleDeviceFault('DEV-LPR1')`);
    await checkReceipt(`getGatewayCapabilities().LPR === 'ONLINE' && rec.exceptionPending && rec.step === 2`,
      'hardware recovery alone cannot approve the exception');
    await click('.wbPageDock .primary');
    await wbAction('submit');
    await checkReceipt(`!rec.exceptionPending && !rec.pendingKind && rec.step === 3 && steps[2].capabilitySnapshot.LPR === 'OFFLINE' &&
      steps[3]?.stepIndex === 2 && steps[3].capabilitySnapshot.LPR === 'ONLINE'`,
      'approval retries the original step without rewriting the fault evidence');
    await checkHistory([...faultHistory, ['GW-EAST-01', 'FULL']]);

    // No gateway is a hard block for weighing but valid for both mobile receiving workflows.
    await resetClerk();
    await setInput('[data-clerk-gateway]', 'MOBILE_NONE', 'change');
    await checkGateway(`state.activeGatewayId === 'MOBILE_NONE' &&
      document.querySelector('[data-clerk-gateway]').selectedOptions[0]?.textContent === '无网关 · 移动现场模式' &&
      document.querySelector('[data-gateway-status="blocked"][data-degrade-mode="BLOCKED"]')?.innerText.includes('SCALE') &&
      !document.querySelector('[data-wb-action="submit"],.scaleInstrument')`, 'MOBILE_NONE blocks weighing at the UI');
    await evalJs('submitCurrentWorkbenchStep()');
    await checkReceipt(`rec.id === 'REC-261217-1048' && rec.step === 0 && !steps.length && rec.lockedQty === null &&
      !rec.exceptionPending && order.receivedQty === 24 && $('toast').innerText.includes('SCALE')`,
      'direct submission also rejects weighing without a scale');
    await checkLayouts('blocked mobile weighing');
    await wbAction('queue');
    await evalJs(`[...document.querySelectorAll('.slideSheet .queueRow')].find(row => row.innerText.includes('ORD-2612-021')).click()`);
    await checkReceipt(`rec.id === 'REC-261217-1051' && order.id === 'ORD-2612-021' && order.receivedQty === 0 &&
      order.materialId === getOrder('ORD-2612-019').materialId && getMaterial(order.materialId).name === 'HRB400E 螺纹钢 Φ22' &&
      getOrderTemplate(getOrder('ORD-2612-019')).key === 'steel' && rec.receivingMode === 'manual_count' &&
      order.receivingMode === 'manual_count' && tpl.key === 'mobile_count' && getTemplateHardwareReqs(tpl).requiredCaps.length === 0 &&
      state.activeGatewayId === 'MOBILE_NONE' && !!document.querySelector('[data-gateway-status="full"][data-degrade-mode="MOBILE"]') &&
      !document.querySelector('.scaleInstrument,.wbCamPair,[data-clerk-action="convert-mode"]')`,
      'same steel material supports manual_count → mobile_count with no gateway dependency');
    const steelQuota = await evalJs(`getContract(getOrder('ORD-2612-021').contractId).usedQuota`);
    await assertFullBleedWorkbench('mobile count entry');
    await assertMobileWorkbench('mobile count entry', async () => {
      await setInput('[data-amis-field="countedPieces"]', '1.5');
      await wbAction('submit');
      await checkReceipt(`!rec.step && !steps.length && $('toast').innerText.includes('正整数件数')`, 'reject fractional piece counts');
      await setInput('[data-amis-field="countedPieces"]', '180');
      await setInput('[data-amis-field="sitePhotoNote"]', '现场核对 180 件钢筋与随车单，已拍照留证');
      await wbAction('capture');
      await checkReceipt(`rec.captures === 2 && rec.logs[0].text.includes('手机拍照') &&
        document.querySelector('.wbPageBody').innerText.includes('5.004 t')`, '180 × 27.8 kg yields 5.004 t with phone evidence');
      await wbAction('submit');
      await wbAction('submit');
      await checkReceipt(`rec.step === 1 && steps.length === 1 && !rec.lockedQty && order.receivedQty === 0 &&
        $('toast').innerText.includes('已复核现场件数') && $('toast').innerText.includes('签字')`,
        'missing review and signature prevent premature locking');
      await click('[data-amis-field="unloadChecked"]');
      await wbAction('submit');
      await checkReceipt(`rec.step === 1 && !rec.lockedQty && $('toast').innerText.includes('签字')`, 'signature still required after review');
      await click('[data-sign-field="eSign"]');
      await evalJs(`$('toast').classList.remove('open')`);
      await assertFullBleedWorkbench('27-clerk-nonweigh-mobile');
      await snap('27-clerk-nonweigh-mobile.png');
      await wbAction('submit');
      await evalJs('submitCurrentWorkbenchStep()');
      await checkReceipt(`isReceiptDone(rec) && rec.id === 'REC-261217-1051' && rec.lockedQty === 5.004 &&
        rec.unloadChecked && !!rec.formValues.eSign && !rec.gross && !rec.tare && order.id === 'ORD-2612-021' &&
        order.receivedQty === rec.lockedQty && getContract(order.contractId).usedQuota === Number((${steelQuota} + 5.004).toFixed(3)) &&
        steps.length === 2 && steps.every((s,i) => s.stepIndex === i && s.gatewayId === 'MOBILE_NONE' &&
          s.degradeMode === 'MOBILE' && s.resultCode === 'PASS' && s.capabilitySnapshot.isMobile && s.capabilitySnapshot.SCALE === 'UNCONFIGURED') &&
        document.querySelector('.stageDraftSheet')?.innerText.includes('5.004 t')`,
        'REC-261217-1051 locks 5.004 t exactly once on ORD-2612-021 and its contract');
      await assertFullBleedWorkbench('mobile count completed');
    });
    await assertFullBleedWorkbench('mobile count completed desktop');
    await checkHistory([['MOBILE_NONE', 'MOBILE'], ['MOBILE_NONE', 'MOBILE']]);

    await evalJs(`openDispatchModal('ORD-2612-021')`);
    await checkReceiving(`[...$('dpReceivingMode').options].map(o => o.value).join() === 'manual_count,mobile_photo' &&
      $('dpReceivingMode').value === 'manual_count' && !$('dpPumpGroup').checkVisibility()`,
      'non-weighing order only offers its allowed mobile modes');
    await setInput('#dpReceivingMode', 'mobile_photo', 'change');
    await setInput('#dpDecl', '2.5');
    await click('#dpSubmit');
    await checkReceipt(`tpl.key === 'mobile_direct' && rec.receivingMode === 'mobile_photo' && order.receivingMode === 'manual_count' &&
      state.activeGatewayId === 'MOBILE_NONE' && !rec.gross && !rec.tare && document.querySelector('[data-amis-field="directQty"]').value === '2.5'`,
      'mobile_photo dispatch uses mobile_direct without changing the order default');
    await assertFullBleedWorkbench('mobile direct entry');
    await assertMobileWorkbench('mobile direct entry', async () => {
      await setInput('[data-amis-field="directQty"]', '2.375');
      await wbAction('capture');
      await click('[data-amis-field="unloadChecked"]');
      await click('[data-sign-field="eSign"]');
      await wbAction('submit');
      await checkReceipt(`isReceiptDone(rec) && rec.lockedQty === 2.375 && order.receivedQty === 7.379 &&
        steps.length === 1 && steps[0].degradeMode === 'MOBILE' && steps[0].gatewayId === 'MOBILE_NONE'`,
        'photo receipt locks the entered quantity in one signed mobile step');
      await assertFullBleedWorkbench('mobile direct completed');
    });

    // A steel order permits standard weighing and manual counting. Their different template
    // order keys make any transfer of held quota to the destination template observable.
    await resetClerk();
    await evalJs(`openDispatchModal('ORD-2612-019')`);
    await setInput('#dpReceivingMode', 'weighbridge_std', 'change');
    await setInput('#dpDecl', '5');
    await setInput('#dpPlate', '浙A·8K329');
    await click('#dpSubmit');
    await wbAction('capture');
    await wbAction('submit');
    await checkReceipt(`rec.step === 1 && steps.length === 1 && steps[0].degradeMode === 'FULL' &&
      rec.receivingMode === 'weighbridge_std' && tpl.key === 'mix' && order.id === 'ORD-2612-019' &&
      tpl.orderKey !== state.templates.mobile_count.orderKey && rec.gross > rec.tare && rec.tare > 0`,
      'conversion starts after an actual gross-weight submission');
    const readReservation = () => evalJs(`(() => {
      const r = getReceiptById(state.activeReceiptId);
      const o = getOrder(r.orderId);
      return { id: r.id, orderId: r.orderId, declared: r.declared, captures: r.captures,
        originalStep: r.stepExecutions[0], receipts: getOrderReceipts(o.id).map(r => r.id),
        orderMode: o.receivingMode, planned: o.plannedQty, received: o.receivedQty, remaining: getOrderRemaining(o),
        contract: getContractRemaining(getContract(o.contractId)), mix: computeQuota('mix'), steel: computeQuota('steel') };
    })()`);
    const beforeConversion = await readReservation();
    const original = await evalJs('getReceiptById(state.activeReceiptId)');
    const checkReservation = async phase => {
      const current = await readReservation();
      if (!isDeepStrictEqual(current, beforeConversion)) {
        errors.push(`[RECEIVING] ${phase} changed reservation: ${JSON.stringify(beforeConversion)} -> ${JSON.stringify(current)}`);
      } else {
        console.log(`[RECEIVING] ${phase} preserves ${current.id}, ${current.orderId}, contract and quota (mix held=${current.mix.held}, steel held=${current.steel.held}) OK`);
      }
    };
    await setInput('[data-clerk-gateway]', 'MOBILE_NONE', 'change');
    await click('[data-clerk-action="convert-mode"]');
    await checkReceiving(`$('layer').open && $('layer').innerText.includes('${original.id}') &&
      [...$('cvToMode').options].map(o => o.value).join() === 'manual_count,mobile_photo' &&
      $('layer').scrollWidth <= $('layer').clientWidth`, 'conversion dialog limits targets to non-weighing modes');
    await setInput('#cvToMode', 'manual_count', 'change');
    await setInput('#cvReason', '   ');
    await click('#layer .mFoot .primary');
    await checkReceipt(`$('layer').open && !rec.exceptionPending && $('toast').innerText.includes('填写转换原因')`,
      'blank conversion reason is rejected');
    const reason = '回磅设备停运，申请按钢筋件数与理重复核收货';
    await setInput('#cvReason', reason);
    await click('#layer .mFoot .primary');
    await evalJs('submitCurrentWorkbenchStep()');
    await checkReceipt(`!$('layer').open && rec.exceptionPending && rec.pendingKind === 'WEIGH2MOBILE' &&
      rec.pendingConversion.fromMode === 'weighbridge_std' && rec.pendingConversion.toMode === 'manual_count' &&
      rec.pendingConversion.reason === '${reason}' && rec.pendingApprover === getActiveProject().approver &&
      rec.receivingMode === 'weighbridge_std' && tpl.key === 'mix' && rec.step === 1 && steps.length === 1 &&
      !rec.convertedFrom && document.querySelector('.stageDraftSheet').innerText.includes('${reason}')`,
      'WEIGH2MOBILE pauses the original step until approval');
    await checkReservation('pending conversion');
    await checkLayouts('conversion pending');
    await click('.wbPageDock .primary');
    await checkReceipt(`rec.id === '${original.id}' && !rec.exceptionPending && !rec.pendingKind && !rec.pendingConversion &&
      rec.receivingMode === 'manual_count' && tpl.key === 'mobile_count' && rec.step === 0 && rec.lockedQty === null &&
      rec.quotaOrderKey === 'mix'`, 'approval restarts the same receipt on mobile_count');
    await checkReservation('approved conversion');
    // A duplicate approval must not append a second conversion or restart an already mobile receipt.
    await evalJs(`approveException(); openConvertModeModal(state.activeReceiptId); $('toast').classList.remove('open')`);
    await checkReceipt(`rec.convertedFrom?.mode === 'weighbridge_std' && rec.convertedFrom.tplName === state.templates.mix.name &&
      rec.convertedFrom.tplVersion === state.templates.mix.version && rec.convertedFrom.reason === '${reason}' &&
      steps.length === 2 && steps[1].nodeId === 'WEIGH2MOBILE' && steps[1].stepIndex === 1 &&
      steps[1].degradeMode === 'CONVERTED' && steps[1].resultCode === 'CONVERTED' &&
      steps[1].fromMode === rec.convertedFrom.mode && steps[1].toMode === rec.receivingMode && steps[1].reason === '${reason}' &&
      steps[1].approver === getActiveProject().approver && steps[1].at === rec.convertedFrom.at &&
      steps[1].gross === ${original.gross} && steps[1].tare === ${original.tare} &&
      !$('layer').open && !rec.gross && !rec.tare && !rec.unloadChecked && !rec.formValues.eSign`,
      'one CONVERTED record preserves weighing evidence and the approval trail');
    await checkReceipt(`document.querySelector('[data-degrade-mode="MOBILE"]')?.innerText.includes(rec.id) &&
      document.querySelector('.wbPageTitle h2').innerText === '现场点数核单' &&
      !document.querySelector('[data-clerk-action="convert-mode"],.scaleInstrument')`,
      'converted receipt starts at mobile step 1 with its origin visible');
    await checkHistory([['GW-EAST-01', 'FULL'], ['MOBILE_NONE', 'CONVERTED']]);
    await setInput('[data-amis-field="countedPieces"]', '180');
    await setInput('[data-amis-field="unitWeightKg"]', '27.8');
    await setInput('[data-amis-field="sitePhotoNote"]', '已核对钢筋吊牌与送货单，实点 180 件。');
    await checkLayouts('28-clerk-weigh2mobile-converted');
    await snap('28-clerk-weigh2mobile-converted.png');
    await wbAction('submit');
    await click('[data-amis-field="unloadChecked"]');
    await click('[data-sign-field="eSign"]');
    await wbAction('submit');
    await checkReceipt(`isReceiptDone(rec) && rec.id === '${original.id}' && rec.lockedQty === 5.004 &&
      order.receivedQty === Number((${beforeConversion.received} + 5.004).toFixed(3)) &&
      computeQuota('mix').held === ${beforeConversion.mix.held - original.declared} &&
      computeQuota('steel').held === ${beforeConversion.steel.held} && steps.length === 4 &&
      steps.slice(2).every(s => s.gatewayId === 'MOBILE_NONE' && s.degradeMode === 'MOBILE')`,
      'converted completion releases the original reservation and credits the same steel order once');

    if (errors.length) {
      console.error('ERRORS:', errors);
      process.exitCode = 1;
    } else {
      console.log('ALL MULTI-PROJECT + FULL-WORKBENCH DESIGNER VERIFICATION CHECKS PASSED (0 errors, 0 overflows)!');
    }
  } finally {
    if (ws) ws.close();
    chrome.kill('SIGKILL');
    server.close();
  }
})();
