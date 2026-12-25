// Libra V4 — Automated Headless Chrome End-to-End Verification (Day-0 Initial Boot -> Full Closed-Loop From 0)

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ROOT = path.resolve(__dirname, '..');
const OUT = __dirname;

const sleep = ms => new Promise(r => setTimeout(r, ms));

function startServer() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'));
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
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
  const cdpPort = 9400 + Math.floor(Math.random() * 400);
  const profile = fs.mkdtempSync(path.join(require('os').tmpdir(), 'libra-v4-'));
  const chrome = spawn(CHROME, [
    `--user-data-dir=${profile}`,
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank'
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
        errors.push('[JS Exception] ' + msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
      } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) {
        errors.push(`[console.${msg.params.type}] ` + msg.params.args.map(arg => arg.value ?? arg.description).join(' '));
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        errors.push(`[Log] ${msg.params.entry.text}`);
      }
    };

    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = seq++;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

    const rawEval = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };

    const evalJs = async expr => {
      const value = await rawEval(expr);
      await checkNoOverflow();
      return value;
    };

    let passed = 0;
    const assert = async (expr, label) => {
      const ok = await evalJs(`Boolean(${expr})`);
      if (!ok) {
        errors.push(`[ASSERT FAILED] ${label}`);
        console.error(`  FAIL: ${label}`);
      } else {
        passed++;
        console.log(`  PASS: ${label}`);
      }
    };

    const click = async selector => {
      const ok = await evalJs(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el || el.disabled) return false; el.click(); return true; })()`);
      if (!ok) throw new Error(`click failed, missing selector: ${selector}`);
      await sleep(80);
    };

    const setInput = async (selector, value, eventName = 'input') => {
      const ok = await evalJs(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el || el.disabled) return false;
        el.value = ${JSON.stringify(String(value))};
        if (el.value !== ${JSON.stringify(String(value))}) return false;
        el.dispatchEvent(new Event(${JSON.stringify(eventName)}, { bubbles: true }));
        return true;
      })()`);
      if (!ok) throw new Error(`setInput failed, missing selector: ${selector}`);
      await sleep(50);
    };

    const checkNoOverflow = async label => {
      const pages = await rawEval(`[document.documentElement, document.querySelector('dialog[open]')].filter(Boolean)
        .map(el => ({ scope: el.tagName, sw: el.scrollWidth, cw: el.clientWidth,
          screen: state.screen === 'admin' ? state.adminTab + '/' + state.studioView : state.screen }))`);
      for (const p of pages) {
        if (p.sw <= p.cw) continue;
        const issue = `[OVERFLOW] ${label || p.screen} ${p.scope}: ${p.sw} > ${p.cw}`;
        if (!errors.includes(issue)) errors.push(issue);
      }
    };

    const snap = async (filename, fullPage = false) => {
      if (await rawEval(`$('toast').classList.contains('open')`)) await sleep(3000);
      await sleep(300);
      await checkNoOverflow(filename);
      const clip = fullPage && await rawEval(`({ x: 0, y: 0, width: document.documentElement.clientWidth,
        height: document.documentElement.scrollHeight, scale: 1 })`);
      const { data } = await send('Page.captureScreenshot', {
        format: 'png', ...(clip ? { clip, captureBeyondViewport: true } : {})
      });
      fs.writeFileSync(path.join(OUT, filename), Buffer.from(data, 'base64'));
      console.log(`  SNAP: review/${filename}`);
    };

    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/` });
    for (let i = 0; i < 80; i++) {
      if (await rawEval("!!document.getElementById('setupCompanyName')")) break;
      await sleep(100);
    }

    console.log('=== 1. First-Boot Setup Wizard (Enterprise Name -> Admin Password -> Login) ===');
    await assert(`state.screen === 'setup' && state.setupStep === 1 && state.projects.length === 0 && state.materials.length === 0 && state.suppliers.length === 0 && state.contracts.length === 0 && state.orders.length === 0 && state.receipts.length === 0 && state.settlements.length === 0 && state.gateways.length === 0 && state.devices.length === 0 && state.members.length === 0 && !Object.keys(state.templates).length && !('projectWorkspaces' in state) && !('receivingModeTemplates' in state)`,
      'Fresh boot lands on Setup Wizard Step 1 with 0 sample data and 0 accounts');
    await assert(`!document.body.innerText.includes('东澜') && !document.body.innerText.includes('林嘉宁') && !document.body.innerText.includes('滨江')`,
      'Setup Wizard contains zero leftover demo strings');
    await checkNoOverflow('day0-setup-step1');
    await snap('day0-00a-setup-step1.png');

    // Step 1: blank company name blocked, then enter company name
    await click('#setupStep1Form button[type="submit"]');
    await assert(`state.screen === 'setup' && state.setupStep === 1`,
      'Blank enterprise name is blocked on Setup Step 1');
    await setInput('#setupCompanyName', '华建工程测试集团');
    await click('#setupSsoCheck');
    await click('#setupStep1Form button[type="submit"]');
    await assert(`state.screen === 'setup' && state.setupStep === 2 && document.body.innerText.includes('华建工程测试集团')`,
      'Setup advances to Step 2 showing entered enterprise name');
    await checkNoOverflow('day0-setup-step2');
    await snap('day0-00b-setup-step2.png');

    // Verify going back preserves enterprise name
    await click('.setupActions button[type="button"]');
    await assert(`state.setupStep === 1 && $('setupCompanyName').value === '华建工程测试集团'`,
      'Stepping back preserves entered enterprise name');
    await click('#setupStep1Form button[type="submit"]');

    // Step 2: test password mismatch rejection & valid password completion
    await setInput('#setupAdminName', '王总管');
    await setInput('#setupAdminPwd', 'Libra@2026');
    await setInput('#setupAdminPwd2', 'Wrong@2026');
    await click('#setupStep2Form button[type="submit"]');
    await assert(`state.screen === 'setup' && $('setupPwdErr').innerText.includes('不一致')`,
      'Mismatched confirmation password is rejected cleanly');
    await setInput('#setupAdminPwd2', 'Libra@2026');
    await click('#setupStep2Form button[type="submit"]');
    await assert(`state.screen === 'login' && state.companyName === '华建工程测试集团' && state.companyInitialized && state.members.length === 1 && state.members[0].account === 'admin' && state.setupCompletedBanner`,
      'Completing Setup Wizard transitions to Login with initialized instance and admin account');
    await checkNoOverflow('day0-login');
    await snap('day0-01-login.png');

    // Login: reject unknown account & wrong password, accept setup password
    await setInput('#inpAccount', 'unknown.user');
    await setInput('#inpPwd', 'Libra@2026');
    await click('form button[type="submit"]');
    await assert(`state.screen === 'login' && $('toast').innerText.includes('未找到账号')`,
      'Unknown account login is rejected cleanly');
    await click('.loginDemoChip');
    await setInput('#inpPwd', 'wrong-pass');
    await click('form button[type="submit"]');
    await assert(`state.screen === 'login' && $('toast').innerText.includes('密码错误')`,
      'Wrong admin password is rejected cleanly');
    await setInput('#inpPwd', 'Libra@2026');
    await click('form button[type="submit"]');
    await assert(`state.screen === 'admin' && state.adminTab === 'projects' && state.userName === '王总管'`,
      'Initialized admin logs into Projects console with newly set password');
    await assert(`document.querySelector('[data-section="day0-onboarding"]')?.innerText.includes('0 / 7')`,
      'Post-login Day-0 onboarding checklist shows 0 / 7');
    await assert(`getDay0Checklist().map(item => item.title).join('|') === '编排并发布公司业务模板|录入物料与准入供应商|创建工程项目并选用模板|新增现场成员并授权项目|登记项目供货合同|注册网关与挂载设备|验证现场收货与结算'`,
      'Checklist follows template-first dependencies');
    await assert(`!getActiveProject() && !getTemplateForReceivingMode('manual_count') && !getBoundReceivingModes().length &&
      !getReceiptTemplate(null) && !getReceiptTemplate({receivingMode:'weighbridge_std'}) && !getTemplateUsingProjects().length &&
      !getProjectBoundTemplateCount('missing') && !getReceivingModesForTemplate().length && !getPublishedTemplates().length`,
      'Lookup helpers return safe empty results with no projects');
    await checkNoOverflow('day0-admin-projects');
    await snap('day0-02-admin-projects.png');

    // Visit every empty admin module & empty clerk view to ensure 0 crashes
    for (const tab of ['materials', 'suppliers', 'contracts', 'settlement', 'templates', 'studio', 'plugins', 'gateways', 'members']) {
      await evalJs(`setAdminTab('${tab}')`);
      await sleep(80);
      await assert(`state.adminTab === '${tab}'`, `Empty module renders cleanly: ${tab}`);
      await checkNoOverflow(`day0-empty-${tab}`);
    }
    await snap('day0-03-empty-members.png');
    await evalJs(`setAdminTab('plugins')`);
    await sleep(80);
    await assert(`listInstalledPlugins().length === 6 && getPluginsList().filter(p => !p.installed).length === 3`,
      'Plugin Center starts with 6 core official JARs installed and 3 installable extensions');
    await evalJs(`enterRole('clerk')`);
    await sleep(80);
    await assert(`state.screen === 'clerk' && document.body.innerText.includes('尚未创建任何工程项目')`,
      'Clerk workbench shows clean empty state when 0 projects exist');
    await checkNoOverflow('day0-empty-clerk');


    console.log('=== 2. Create and publish both company templates before the first project ===');
    await evalJs(`enterRole('admin'); setAdminTab('projects'); openAddProjectModal()`);
    await assert(`$('addProjectForm').innerText.includes('暂无已发布模板') && !document.querySelector('[data-project-template]')`,
      'Project creation remains optional and shows an empty company library hint');
    await click('#layer .mClose');
    await click('.day0Step:first-child button');
    await assert(`state.projects.length === 0 && state.adminTab === 'templates' &&
      [...document.querySelectorAll('.adminContent > section')].map(s => s.dataset.section).join() ===
        'company-template-library,receiving-mode-bindings,gateway-compat-matrix' &&
      document.querySelector('.studioPageHead').innerText.includes('公司级模板库 · 项目按收货方式选用') &&
      !document.querySelector('.studioPageHead select') &&
      document.querySelector('.startBlank').innerText.includes('从空白画布开始创建首个公司级业务模板')`,
      'Company library is first, with blank canvas CTA, project setup and gateway matrix below');
    await snap('day0-04-empty-templates.png');
    await click('[data-section="receiving-mode-bindings"] button');
    await assert(`state.adminTab === 'projects'`, 'Empty project bindings link to Projects');
    await evalJs(`setAdminTab('studio')`);
    await click('.ledgerEmptyActions .primary');
    await assert(`$('tplNameForm') && !document.querySelector('.studioPageHead select')`,
      'Empty studio offers template creation without a project picker');
    await setInput('#tplNameInput', '称重模板');
    await setInput('#tplSummaryInput', '进场称重、卸货验收、出场称重与数量认定');
    await click('#layer .mFoot .primary');
    const weighing = await evalJs('state.templateKey');
    await assert(`!state.projects.length && state.adminTab === 'studio' && !document.querySelector('.designHead select') &&
      getStudioDraft().flow.nodes.length === 2 && !getPublishedTemplates().length`,
      'Company weighing draft starts with only Start and End and no project');
    await click('.mainActions .primary');
    await assert(`!$('layer').open && $('toast').innerText.includes('尚无业务节点')`, 'Blank drafts cannot be published');

    for (const k of ['weigh_gross', 'unload', 'weigh_tare', 'calc_qty']) {
      await click(`.palBtn[onclick*="addQuickBizNode('${k}')"]`);
    }
    await click('[onclick="autoLayoutFlow()"]');
    await assert(`getWorkbenchSteps(getStudioDraft()).length === 4 && validateTemplateForPublish(getStudioDraft()).ok &&
      Object.keys(getStudioDraft().chains).length === 4 && Object.keys(getStudioDraft().pages).length === 4`,
      'Flowable auto-wires four steps and their chains and pages from a blank canvas');
    await snap('day0-04a-zero-project-flowable.png');

    await evalJs(`drillToChain(Object.keys(getStudioDraft().chains)[0])`);
    for (const [lpr, expected] of [['ONLINE', 'PASS'], ['UNCONFIGURED', 'PASS'], ['OFFLINE', 'DEVICE_FAULT']]) {
      await setInput('select[onchange*="lfSim.lprState"]', lpr, 'change');
      await click('[onclick="runLiteFlowSandbox()"]');
      await assert(`state.lfSimResult.result.resultCode === '${expected}'`, `LiteFlow LPR ${lpr} returns ${expected}`);
    }
    await evalJs(`saveCurrentOpToLibrary(getStudioDraft().chains[state.selectedChainId].items[0].uid)`);
    await evalJs(`drillToChain(Object.keys(getStudioDraft().chains)[3]); runLiteFlowSandbox()`);
    await assert(`state.lfSimResult.result.resultCode === 'PASS' && state.lfSimResult.result.computedQty === 8 && state.customOps.length === 1`,
      'Quantity chain computes 8.00 m³ and saved components belong to the company library');

    await evalJs(`switchStudioTab('amis')`);
    const unload = await evalJs(`Object.values(getStudioDraft().pages)[1].id`);
    await setInput('.aePageSelect', unload, 'change');
    const locationField = await evalJs(`amisContext().pg.blocks.find(b => b.name === 'pourLocation').uid`);
    await click(`[data-block="${locationField}"]`);
    await click('[data-var-picker="binding"]');
    await assert(`$('layer').open && document.querySelectorAll('.aeVarGroup').length === 5 &&
      document.querySelector('[data-var-group="project"]').innerText.includes('未选择项目')`,
      'AMIS variable picker exposes safe project placeholders and all five variable groups');
    await click('[data-var-expr*="project.shortName"]');
    await assert(`amisContext().block.binding.includes('project.shortName')`, 'Picking a context variable updates the selected field');
    await click('#btnUndo');
    await assert(`amisContext().block.binding.includes('order.sitePart')`, 'Undo restores the original order field binding');
    await click('.aeBlockActions button');
    await click('[data-toolbar-action="context-preview"]');
    await click('#aeVarJsonTab');
    await assert(`!$('aeVarJson').hidden && $('aeVarJson').innerText.includes('未选择项目') && state.customFields.length === 1`,
      'Live AMIS JSON and reusable control work before project setup');
    await click('#aeVarListTab');
    await snap('day0-04b-zero-project-amis.png');
    await click('#layer .mClose');
    await click('.aeDevice [data-tab="h5"]');
    await click('[onclick="toggleAmisPreview()"]');
    await assert(`document.querySelector('.aePage.h5.preview') && document.querySelector('[data-amis-field="unloadChecked"]')`,
      'AMIS H5 preview renders an editable workbench without a live project');
    await click('.aePage [data-wb-action="queue"]');
    await assert(`$('toast').innerText.includes('0 辆')`, 'Preview queue reports zero cars');
    await click('.aePage [data-wb-action="submit"]');
    await assert(`$('amisPreviewMsg').innerText.length > 0 && !state.receipts.length`, 'Preview validates fields without writing receipts');
    await click('[onclick="toggleAmisPreview()"]');
    await click('.aeDevice [data-tab="pc"]');
    await click('[onclick="openTemplatePreview()"]');
    await assert(`$('trialResult').innerText.includes('8.00 m³') && document.querySelectorAll('.pathLine span').length === 4`,
      'Trial runs the four-step route and quantity calculation');
    await click('#layer .mFoot .primary');
    await assert(`!state.projects.length && $('layer').innerText.includes('模板归属：公司级业务模板库（发布后可供全部项目选用）') &&
      document.querySelectorAll('#pubTarget [data-matrix-gateway]').length === 1 &&
      document.querySelector('#pubTarget [data-matrix-gateway="MOBILE_NONE"][data-status="blocked"]') &&
      !$('pubProjectId') && !document.querySelector('[name="pubBindModes"]')`,
      'Zero-project weighing preflight flags missing SCALE without blocking publication');
    await snap('day0-04c-zero-project-preflight.png');
    await click('#layer .mFoot .primary');
    await assert(`!state.projects.length && state.templates['${weighing}'].version === 1 && getDay0Checklist()[0].done &&
      !getDay0Checklist()[2].done && !getTemplateUsingProjects('${weighing}').length &&
      $('layer').innerText.includes('前往新建项目并选用此模板')`, '称重模板 V1 publishes without projects or bindings');
    await click('#layer .mFoot .primary');
    await assert(`$('apTpl_weighbridge_std').value === '${weighing}' && !$('apTpl_manual_count') &&
      document.querySelectorAll('[data-project-template]').length === 4`, 'Success CTA preselects the new template on a compatible mode');
    await click('#layer .mClose');
    await evalJs(`setAdminTab('templates')`);
    await click('[data-section="company-template-library"] button[onclick*="copy"]');
    await click('#layer .mFoot .primary');
    await assert(`state.projects.length === 0 && state.templateKey !== '${weighing}' && !getStudioDraft().version &&
      getWorkbenchSteps(getStudioDraft()).length === 4 && getPublishedTemplates().length === 1`,
      'Copy creates a separate unpublished company draft without copying any bindings');
    await click('[onclick="deleteDraftTemplate()"]');
    await assert(`Object.keys(state.templates).length === 1 && state.adminTab === 'templates'`,
      'Deleting the copy leaves the published template intact');

    await click('.studioPageHead .primary');
    await setInput('#tplNameInput', '非称重模板');
    await setInput('#tplSummaryInput', '现场点数、理重折算与电子签认');
    await click('#layer .mFoot .primary');
    const mobile = await evalJs('state.templateKey');
    await click(`.palBtn[onclick*="addQuickBizNode('mobile_count')"]`);
    await click('[onclick="autoLayoutFlow()"]');
    await click('[onclick="openTemplatePreview()"]');
    await assert(`$('trialResult').innerText.includes('现场数量核算') && !state.projects.length`,
      'Non-weighing template trial works without projects');
    await click('#layer .mFoot .primary');
    await assert(`document.querySelector('#pubTarget [data-matrix-gateway="MOBILE_NONE"][data-status="full"]')`,
      'Non-weighing preflight accepts mobile operation');
    await click('#layer .mFoot .primary');
    await assert(`getPublishedTemplates().length === 2 && state.templates['${mobile}'].version === 1 && !state.projects.length &&
      !state.materials.length && !state.suppliers.length && !state.orders.length && !state.receipts.length`,
      '非称重模板 V1 publishes with no projects or business data');
    await click('#layer .mClose');
    await evalJs(`setAdminTab('templates')`);
    await assert(`document.querySelectorAll('[data-template-key]').length === 2 &&
      document.querySelectorAll('.templateUses .muted').length === 2 &&
      document.querySelector('[data-matrix-gateway="MOBILE_NONE"][data-status="full"]')`,
      'Both company assets are unreferenced and the selected mobile template is usable');
    await setInput('[data-matrix-template]', weighing, 'change');
    await assert(`document.querySelector('[data-matrix-gateway="MOBILE_NONE"][data-status="blocked"]')`,
      'Switching the matrix to weighing shows a blocked mobile environment');
    await snap('day0-04d-zero-project-published.png');


    console.log('=== 3. Add master data and select the company templates in two projects ===');
    await evalJs(`setAdminTab('materials'); openAddMaterialModal()`);
    await setInput('#amName', '商品混凝土 C35');
    await setInput('#amCode', 'MAT-C35');
    await setInput('#amSpec', 'C35 泵送，坍落度 180mm');
    await click('#layer button[type="submit"]');
    await evalJs(`openAddMaterialModal()`);
    await setInput('#amName', 'HRB400E 螺纹钢 Φ22');
    await setInput('#amCode', 'MAT-STL22');
    await setInput('#amCat', '建筑钢材', 'change');
    await setInput('#amUnit', 't', 'change');
    await setInput('#amSpec', '定尺 9m，抗震钢筋');
    await click('#layer button[type="submit"]');
    await assert(`state.materials.length === 2`, 'Added 2 materials from 0');

    await evalJs(`setAdminTab('suppliers'); openAddSupplierModal()`);
    await setInput('#asName', '恒信商混供应有限公司');
    await setInput('#asCat', '商品混凝土,建筑钢材');
    await setInput('#asContact', '刘经理');
    await setInput('#asPhone', '138-0000-1111');
    await click('#layer button[type="submit"]');
    await assert(`state.suppliers.length === 1`, 'Added 1 supplier from 0');

    await assert(`getDay0Checklist().filter(i => i.done).length === 2 && !state.projects.length &&
      state.materials.every(m => !('templateKey' in m) && !('receivingModeTemplates' in m))`,
      'Master data is independent of templates and projects, with 2/7 steps complete');

    // Keep a real unpublished change and reusable controls across project creation and switching.
    await evalJs(`openTemplateInStudio('${weighing}'); openNameTemplateModal('rename')`);
    await setInput('#tplNameInput', '称重模板（编辑中）');
    await click('#layer .mFoot .primary');
    await evalJs(`window.beforeProjects = { templates: state.templates, drafts: state.drafts, undoMap: state.undoMap,
      customOps: state.customOps, customFields: state.customFields }; setAdminTab('projects')`);
    await click('.day0Step:nth-child(3) button');
    await assert(`document.querySelectorAll('[data-project-template]').length === 6 &&
      [...document.querySelectorAll('[data-project-template]')].every(el => !el.value && el.options.length === 2) &&
      $('apTpl_weighbridge_std').options[1].text === '称重模板 V1' && $('apTpl_manual_count').options[1].text === '非称重模板 V1'`,
      'Creation offers all six modes, matching published versions only, without preselecting a draft');
    await setInput('#apName', '一号标段主体工程项目');
    await setInput('#apRegion', '深圳市南山区');
    await setInput('#apAddr', '高新南大道 88 号施工现场');
    await setInput('#apTpl_weighbridge_std', weighing, 'change');
    await setInput('#apTpl_manual_count', mobile, 'change');
    await snap('day0-04e-project-select-templates.png');
    await click('#layer button[type="submit"]');
    await assert(`state.projects.length === 1 && state.currentProjectId === 'PRJ-001' && state.gateways.length === 0 &&
      getProjectBoundTemplateCount('PRJ-001') === 2 && getDay0Checklist()[2].done &&
      getTemplateForReceivingMode('weighbridge_std') === state.templates['${weighing}'] &&
      getTemplateForReceivingMode('manual_count') === state.templates['${mobile}'] &&
      !('templates' in state.projects[0]) && !('drafts' in state.projects[0])`,
      'Project 1 selected both published company templates at creation without copying them or adding gateways');

    await click('.pageHead .primary');
    await setInput('#apName', '二号标段配套工程项目');
    await setInput('#apRegion', '深圳市福田区');
    await setInput('#apTpl_weighbridge_std', weighing, 'change');
    await setInput('#apTpl_weighbridge_inspect', weighing, 'change');
    await click('#layer button[type="submit"]');
    await assert(`state.projects.length === 2 && getPublishedTemplates().length === 2 &&
      getActiveProject().id === 'PRJ-001' && getTemplateUsingProjects('${weighing}').length === 2 &&
      getTemplateUsingProjects('${mobile}').length === 1 && getBoundReceivingModes('PRJ-002').length === 2 &&
      getProjectBoundTemplateCount('PRJ-002') === 1 && getProject('PRJ-001').receivingModeTemplates !== getProject('PRJ-002').receivingModeTemplates &&
      getTemplateForReceivingMode('weighbridge_std', 'PRJ-002') === getTemplateForReceivingMode('weighbridge_std', 'PRJ-001') &&
      !getTemplateForReceivingMode('manual_count','PRJ-002') && !getReceiptTemplate({projectId:'PRJ-002', receivingMode:'manual_count'}) &&
      getReceiptTemplate({projectId:'PRJ-002', receivingMode:'weighbridge_inspect'}) === state.templates['${weighing}']`,
      'Both projects share one library, with independent references and deduplicated template counts');
    await assert(`document.querySelector('[data-project-id="PRJ-001"] [data-bound-templates="2"]') &&
      document.querySelector('[data-project-id="PRJ-002"] [data-bound-templates="1"]')`,
      'Project ledger displays 2 versus 1 bound templates');
    await click('[data-project-id="PRJ-002"] .projActGrid button:nth-child(2)');
    await assert(`state.adminTab === 'templates' && document.querySelector('[data-binding-project]').value === 'PRJ-002' &&
      document.querySelectorAll('[data-receiving-mode]').length === 6 &&
      document.querySelector('[data-receiving-mode="weighbridge_inspect"]').value === '${weighing}' &&
      !document.querySelector('[data-receiving-mode="manual_count"]').value &&
      document.querySelector('[data-section="receiving-mode-bindings"]').getBoundingClientRect().top < innerHeight`,
      'Project 2 shortcut selects its exact six-mode configuration');
    await setInput('[data-receiving-mode="weighbridge_inspect"]', '', 'change');
    await click('[data-section="receiving-mode-bindings"] tbody tr:first-child button[onclick*="setProjectReceivingModeTemplate"]');
    await assert(`!getProjectBoundTemplateCount('PRJ-002') && getTemplateUsingProjects('${weighing}').length === 1 &&
      getProjectBoundTemplateCount('PRJ-001') === 2 && getBoundReceivingModes('PRJ-001').length === 2`,
      'Unbinding from Project 2 leaves Project 1 unchanged');
    await evalJs(`setProjectReceivingModeTemplate('weighbridge_std', '${mobile}', 'PRJ-002')`);
    await assert(`!getTemplateForReceivingMode('weighbridge_std','PRJ-002')`, 'Incompatible hardware type is rejected');
    await setInput('[data-receiving-mode="weighbridge_std"]', weighing, 'change');
    await setInput('[data-binding-project]', 'PRJ-001', 'change');
    await assert(`Object.entries(window.beforeProjects).every(([key, value]) => state[key] === value) &&
      state.customOps.length === 1 && state.customFields.length === 1 &&
      getStudioDraft('${weighing}').name.includes('编辑中') && state.templates['${weighing}'].name === '称重模板' &&
      state.undoMap['${weighing}'].undo.length === 1 && getTemplateUsingProjects('${weighing}').length === 2`,
      'Company assets, drafts, undo history and custom libraries retain identity through project switches');
    await click(`[data-template-key="${weighing}"] .nameCell`);
    await click('#btnUndo');
    await assert(`!isTemplateDirty('${weighing}') && getStudioDraft().name === '称重模板'`,
      'Undo still works after switching both projects');

    console.log('=== 4. Authorize members, register a contract and mount two physical gateways ===');
    // Create Members (Local Clerk with initial password + SSO Approver)
    await evalJs(`setAdminTab('members'); openAddMemberModal()`);
    await setInput('#amMemberName', '李物料');
    await setInput('#amMemberAcc', 'li.wuliao');
    await setInput('#amMemberPwd', 'Clerk@2026');
    await click('[name="amProj"][value="PRJ-002"]');
    await click('#layer button[type="submit"]');
    await evalJs(`openAddMemberModal()`);
    await setInput('#amMemberName', '张审批');
    await setInput('#amMemberAcc', 'zhang.shenpi');
    await setInput('#amMemberLogin', '企业单点登录', 'change');
    await click('[name="amGrant"][value="异常审批"]');
    await click('#layer button[type="submit"]');
    await assert(`state.members.length === 3 && state.members.some(m => m.account === 'li.wuliao' && m.projectIds.join() === 'PRJ-001' && m.password === 'Clerk@2026')`,
      'Created local member li.wuliao (with password) and SSO member zhang.shenpi');

    // Step 5: Register Supply Contract
    await evalJs(`setAdminTab('contracts'); openAddContractModal()`);
    await setInput('#acPrj', 'PRJ-001', 'change');
    await setInput('#acName', '一号标段 C35 商混主供合同');
    await setInput('#acMat', 'MAT-001', 'change');
    await setInput('#acQuota', '100');
    await setInput('#acPrice', '420');
    await click('#layer button[type="submit"]');
    await assert(`state.contracts.length === 1 && state.contracts[0].totalQuota === 100 && state.contracts[0].projectId === 'PRJ-001'`,
      'Registered project supply contract from 0');

    // Step 6: Register 2 Gateways (Full + Auto-Degrade) & Mount Devices
    await evalJs(`setAdminTab('gateways'); openAddGatewayModal()`);
    await setInput('#agStation', '东门 1 号磅房');
    await setInput('#agHost', '10.10.1.10:7890');
    await click('#agBarrier');
    await click('#layer button[type="submit"]');
    // Mount Scale, LPR, 2 Cameras on GW-SITE-01
    for (const [name, type, end] of [
      ['东门 100t 地磅', '称重仪表', '/dev/ttyS1'],
      ['东门车牌识别机', '车牌识别', '10.10.1.14:8000'],
      ['东门车头枪机', '监控枪机', 'rtsp://10.10.1.21/main'],
      ['东门车尾枪机', '监控枪机', 'rtsp://10.10.1.22/main']
    ]) {
      await evalJs(`openAddDeviceModal('GW-SITE-01')`);
      await setInput('#adName', name);
      await setInput('#adType', type, 'change');
      await setInput('#adEnd', end);
      await click('#layer button[type="submit"]');
    }
    // Register GW-SITE-02 without LPR and with single camera
    await evalJs(`openAddGatewayModal()`);
    await setInput('#agStation', '西门临时磅');
    await setInput('#agHost', '10.10.2.10:7890');
    await click('#layer button[type="submit"]');
    for (const [name, type, end] of [
      ['西门 80t 地磅', '称重仪表', '/dev/ttyS1'],
      ['西门单路枪机', '监控枪机', 'rtsp://10.10.2.21/main']
    ]) {
      await evalJs(`openAddDeviceModal('GW-SITE-02')`);
      await setInput('#adName', name);
      await setInput('#adType', type, 'change');
      await setInput('#adEnd', end);
      await click('#layer button[type="submit"]');
    }
    await assert(`getGatewayCapabilities('GW-SITE-01').SCALE === 'ONLINE' && getGatewayCapabilities('GW-SITE-01').LPR === 'ONLINE' && getGatewayCapabilities('GW-SITE-01').cameraChannels === 2 && getGatewayCapabilities('GW-SITE-01').BARRIER === 'ONLINE'`,
      'GW-SITE-01 capability profile is full ONLINE');
    await assert(`getGatewayCapabilities('GW-SITE-02').SCALE === 'ONLINE' && getGatewayCapabilities('GW-SITE-02').LPR === 'UNCONFIGURED' && getGatewayCapabilities('GW-SITE-02').cameraChannels === 1`,
      'GW-SITE-02 capability profile is UNCONFIGURED LPR + 1-channel camera');

    await assert(`getDay0Checklist().filter(item => item.done).length === 6 &&
      getProjectGateways('PRJ-001').length === 2 && !getProjectGateways('PRJ-002').length`,
      'Authorized members, contract and devices bring onboarding to 6/7');
    await evalJs(`setAdminTab('templates')`);
    await setInput('[data-matrix-template]', weighing, 'change');
    const matrix = `document.querySelector('[data-matrix-gateway="GW-SITE-01"][data-status="full"]') &&
      document.querySelector('[data-matrix-gateway="GW-SITE-02"][data-status="degraded"]') &&
      document.querySelector('[data-matrix-gateway="MOBILE_NONE"][data-status="blocked"]')`;
    await assert(matrix, 'Project 1 matrix covers full, degraded and blocked environments');
    await setInput('[data-binding-project]', 'PRJ-002', 'change');
    await assert(`document.querySelectorAll('[data-matrix-gateway]').length === 1 &&
      document.querySelector('[data-matrix-gateway="MOBILE_NONE"][data-status="blocked"]')`,
      'Project 2 sees only mobile preflight and no gateways from Project 1');
    await setInput('[data-binding-project]', 'PRJ-001', 'change');

    // Install optional extension JAR in Plugin Center
    await evalJs(`setAdminTab('plugins'); openInstallPluginModal(); installPluginNow('vendor-weight-deduct')`);
    await assert(`listInstalledPlugins().length === 7`, 'Installed vendor-weight-deduct JAR cleanly');


    console.log('=== 5. Log Out & Verify as Newly Created Member (li.wuliao) ===');
    await evalJs(`logoutApp()`);
    await sleep(80);
    await assert(`document.querySelectorAll('.loginDemoChip').length === 3 && document.body.innerText.includes('li.wuliao')`,
      'Login screen dynamically shows newly created members');
    await evalJs(`quickFillLogin('li.wuliao')`);
    await setInput('#inpPwd', 'invalid');
    await click('form button[type="submit"]');
    await assert(`state.screen === 'login' && $('toast').innerText.includes('密码错误')`, 'Member password verification rejects incorrect password');
    await setInput('#inpPwd', 'Clerk@2026');
    await click('form button[type="submit"]');
    await assert(`state.screen === 'clerk' && state.userName === '李物料' && getActiveProject().id === 'PRJ-001' && getAuthorizedProjects().length === 1`,
      'Member li.wuliao logs into authorized Project 1 workbench with verified password');

    // Create Order allowing both weighbridge_std and manual_count
    await evalJs(`openNewOrderModal()`);
    await setInput('#noQty', '40');
    await setInput('#noSite', '1 号楼底板 A 区');
    await click('[name="allowedReceivingModes"][value="manual_count"]');
    await click('#layer button[type="submit"]');
    await assert(`state.orders.length === 1 && state.orders[0].plannedQty === 40 && state.orders[0].allowedReceivingModes.includes('manual_count')`,
      'Created Order 1 from 0');

    // Dispatch Car 1 (8 m³, gross 36200, tare 17000 -> exact 8.00 m³)
    const ordId = await evalJs(`state.orders[0].id`);
    await evalJs(`openDispatchModal('${ordId}')`);
    await setInput('#dpReceivingMode', 'manual_count', 'change');
    await assert(`$('dpModeTplHint').innerText.includes('非称重模板 V1') && $('dpWeightSimGroup').style.display === 'none' &&
      getOrderTemplate(state.orders[0]).key === '${weighing}'`, 'Dispatch may override the default order mode without changing the order');
    await setInput('#dpReceivingMode', 'weighbridge_std', 'change');
    await setInput('#dpPlate', '粤A·12345');
    await setInput('#dpDecl', '8');
    await setInput('#dpGross', '36200');
    await setInput('#dpTare', '17000');
    await click('#layer button[type="submit"]');

    await assert(`getOrderTemplate(state.orders[0]) === state.templates['${weighing}'] &&
      getReceiptTemplate(state.receipts[0]) === state.templates['${weighing}'] &&
      getAllowedReceivingModes(state.orders[0]).join() === 'weighbridge_std,manual_count'`,
      'Order and dispatch resolve Project 1 modes to the company library');

    // Step 1 on GW-SITE-02 (auto-degrade: LPR UNCONFIGURED, 1-ch camera)
    await evalJs(`switchClerkGateway('GW-SITE-02')`);
    await assert(`document.querySelector('[data-degrade-mode="LEGAL_DEGRADE"]') !== null`,
      'GW-SITE-02 activates legal auto-degradation bar');
    await evalJs(`submitCurrentWorkbenchStep()`);
    await assert(`getReceiptById(state.activeReceiptId).step === 1 && getReceiptById(state.activeReceiptId).stepExecutions[0].degradeMode === 'LEGAL_DEGRADE'`,
      'Step 1 submitted on GW-SITE-02 with LEGAL_DEGRADE snapshot');

    // Step 2-4 on GW-SITE-01 (cross-gateway full mode)
    await evalJs(`switchClerkGateway('GW-SITE-01')`);
    await evalJs(`updateAmisField('unloadChecked', true, false); submitCurrentWorkbenchStep()`);
    await evalJs(`submitCurrentWorkbenchStep()`);
    await evalJs(`submitCurrentWorkbenchStep()`);
    await assert(`isReceiptDone(getReceiptById(state.activeReceiptId)) && getReceiptById(state.activeReceiptId).lockedQty === 8 && state.orders[0].receivedQty === 8 && state.contracts[0].usedQuota === 8 && state.settlements.length === 1 && state.settlements[0].lockedQty === 8`,
      'Completed 4-step cross-gateway receiving, locked 8.00 m³, updated order/contract & generated settlement draft');
    await assert(`state.receipts[0].stepExecutions.length === 4 &&
      state.receipts[0].stepExecutions[0].gatewayId === 'GW-SITE-02' &&
      state.receipts[0].stepExecutions[0].capabilitySnapshot.LPR === 'UNCONFIGURED' &&
      state.receipts[0].stepExecutions.slice(1).every(e => e.gatewayId === 'GW-SITE-01' &&
        e.degradeMode === 'FULL' && e.capabilitySnapshot.LPR === 'ONLINE' && e.capabilitySnapshot.cameraChannels === 2)`,
      'Cross-gateway snapshots preserve the actual hardware profile at each step');
    await snap('day0-05-clerk-locked-from-zero.png');

    // Dispatch Car 2 and test WEIGH2MOBILE conversion on MOBILE_NONE
    await evalJs(`openDispatchModal('${ordId}')`);
    await setInput('#dpPlate', '粤A·88888');
    await setInput('#dpDecl', '5');
    await click('#layer button[type="submit"]');
    const lprId = await evalJs(`getGatewayDevices('GW-SITE-01').find(d => d.type === '车牌识别').id`);
    await evalJs(`toggleDeviceFault('${lprId}')`);
    await assert(`document.querySelector('[data-gateway-status="fault"]') && state.receipts[1].stepExecutions[1].capabilitySnapshot.LPR === 'ONLINE'`,
      'Installed LPR going offline raises a fault while previous snapshots stay unchanged');
    await evalJs('submitCurrentWorkbenchStep()');
    await assert(`state.receipts[0].pendingKind === 'DEVICE_FAULT' && state.receipts[0].exceptionPending &&
      state.receipts[0].step === 0 && state.receipts[0].stepExecutions[0].capabilitySnapshot.LPR === 'OFFLINE' &&
      state.receipts[0].stepExecutions[0].resultCode === 'DEVICE_FAULT' && state.settlements[0].lockedQty === 8`,
      'Offline device blocks submission and opens review without silent degradation or quota changes');
    await evalJs(`toggleDeviceFault('${lprId}'); approveException()`);
    await evalJs(`switchClerkGateway('MOBILE_NONE')`);
    await assert(`document.querySelector('[data-gateway-status="blocked"]') !== null`,
      'Weighing receipt blocked on MOBILE_NONE with conversion path');
    await click('[data-gateway-status="blocked"] button[onclick*="openConvertModeModal"]');
    await click('#layer button[type="submit"]');
    await assert(`state.receipts[0].pendingKind === 'WEIGH2MOBILE' && state.receipts[0].exceptionPending &&
      state.receipts[0].receivingMode === 'weighbridge_std' && state.receipts[0].lockedQty === null`,
      'WEIGH2MOBILE stays pending on the weighing template until approval');

    // A project administrator may change the target binding while the clerk awaits approval.
    const changeConversionTarget = async key => {
      await evalJs(`logoutApp(); quickFillLogin('admin')`);
      await setInput('#inpPwd', 'Libra@2026');
      await click('form button[type="submit"]');
      await click('[data-project-id="PRJ-001"] .projActGrid button:nth-child(2)');
      await setInput('[data-receiving-mode="manual_count"]', key, 'change');
      await evalJs(`logoutApp(); quickFillLogin('li.wuliao')`);
      await setInput('#inpPwd', 'Clerk@2026');
      await click('form button[type="submit"]');
      await evalJs(`switchClerkGateway('MOBILE_NONE')`);
    };
    await changeConversionTarget('');
    await click('.sheetActions [onclick="approveException()"]');
    await assert(`state.receipts[0].exceptionPending && state.receipts[0].pendingKind === 'WEIGH2MOBILE' &&
      state.receipts[0].pendingConversion.toMode === 'manual_count' && state.receipts[0].lockedQty === null &&
      state.settlements[0].lockedQty === 8`, 'Unbinding the requested target leaves conversion pending and quantities unchanged');
    await changeConversionTarget(mobile);
    await click('.sheetActions [onclick="approveException()"]');
    await assert(`getReceiptById(state.activeReceiptId).receivingMode === 'manual_count' && getReceiptById(state.activeReceiptId).convertedFrom?.mode === 'weighbridge_std' &&
      getReceiptTemplate(state.receipts[0]) === state.templates['${mobile}'] &&
      state.receipts[0].stepExecutions.at(-1).nodeId === 'WEIGH2MOBILE' &&
      state.receipts[0].stepExecutions.at(-1).gatewayId === 'MOBILE_NONE'`,
      'Approved WEIGH2MOBILE conversion onto custom non-weighing template');
    await setInput('[data-amis-field="countedPieces"]', '100');
    await setInput('[data-amis-field="unitWeightKg"]', '120');
    await click('[data-amis-field="unloadChecked"]');
    await click('[data-sign-field="eSign"]');
    await evalJs(`submitCurrentWorkbenchStep()`);
    await assert(`isReceiptDone(getReceiptById(state.activeReceiptId)) && getReceiptById(state.activeReceiptId).lockedQty === 5 && state.settlements[0].lockedQty === 13 && state.settlements[0].receiptCount === 2 &&
      state.receipts[0].stepExecutions.at(-1).degradeMode === 'MOBILE' && state.orders[0].receivedQty === 13 &&
      state.contracts[0].usedQuota === 13 && state.settlements.length === 1 && state.settlements[0].status === '草稿'`,
      'Converted mobile count receipt locked 5.00 m³ and aggregated into settlement draft (13.00 m³)');

    console.log('=== 6. Verify Completed Onboarding & Settlement as Admin ===');
    await evalJs(`logoutApp(); quickFillLogin('admin')`);
    await setInput('#inpPwd', 'Libra@2026');
    await click('form button[type="submit"]');
    await assert(`document.querySelector('[data-section="day0-onboarding"]')?.innerText.includes('7 / 7')`,
      'Day-0 onboarding checklist reaches 7 / 7 after full from-0 closed loop!');
    await snap('day0-06-admin-completed-from-zero.png', true);
    await evalJs(`setAdminTab('settlement')`);
    await sleep(80);
    await assert(`state.settlements[0].lockedQty === 13 && document.body.innerText.includes('13.00 m³')`,
      'Settlement console displays aggregated read-only locked quantity from 0');

    await assert(`document.querySelector('.settlementTable tr td:nth-child(4) [title="现场锁定量不可改量"]') &&
      !document.querySelector('.settlementTable tr td:nth-child(4) :is(input,select,textarea,[contenteditable])')`,
      'Settlement locked quantity has no editable form control');
    await snap('day0-06b-locked-settlement.png');
    await click('.settlementTable [onclick*="adjustSettlement"]');
    await assert(`state.settlements[0].adjust === -100 && state.settlements[0].lockedQty === 13 &&
      state.orders[0].receivedQty === 13 && state.contracts[0].usedQuota === 13`,
      'Commercial adjustments leave the locked volume, order and contract unchanged');
    await evalJs(`setAdminTab('templates')`);
    await assert(`document.querySelectorAll('[data-template-key="${weighing}"] [data-using-project]').length === 2 &&
      document.querySelectorAll('[data-template-key="${mobile}"] [data-using-project]').length === 1 &&
      document.querySelector('[data-template-key="${mobile}"] [data-using-project="PRJ-001"]')`,
      'Company reference tags show both projects on weighing and only Project 1 on non-weighing');
    await snap('day0-07-company-template-references.png', true);

    console.log('=== 7. Republish with an explicit target and preserve completed V1 receipts ===');
    await click(`[data-template-key="${weighing}"] .nameCell`);
    await click('.mainActions .primary');
    await assert(`$('pubProjectId').value === 'PRJ-001' && (${matrix}) &&
      document.querySelectorAll('[name="pubBindModes"]').length === 4`,
      'Publishing with projects uses scoped gateway preflight and only compatible modes');
    await setInput('#pubNote', '复核项目选用配置');
    await setInput('#pubProjectId', '', 'change');
    await assert(`!document.querySelector('[name="pubBindModes"]') &&
      document.querySelectorAll('#pubTarget [data-matrix-gateway]').length === 1`,
      'Publishing to the library alone does not assign any new modes');
    await setInput('#pubProjectId', 'PRJ-002', 'change');
    await assert(`$('pubNote').value === '复核项目选用配置' && getActiveProject().id === 'PRJ-001' &&
      document.querySelectorAll('#pubTarget [data-matrix-gateway]').length === 1 &&
      document.querySelector('[name="pubBindModes"][value="weighbridge_std"]').checked`,
      'Publish target can change without resetting the version note or switching active projects');
    await click('[name="pubBindModes"][value="weighbridge_inspect"]');
    await click('#layer .mFoot .primary');
    await assert(`state.templates['${weighing}'].version === 2 &&
      getTemplateForReceivingMode('weighbridge_inspect','PRJ-002') === state.templates['${weighing}'] &&
      !getTemplateForReceivingMode('weighbridge_inspect','PRJ-001') &&
      getTemplateForReceivingMode('weighbridge_std','PRJ-001').version === 2 && getProjectBoundTemplateCount('PRJ-002') === 1 &&
      getReceiptTemplate(state.receipts[1]).version === 1 && getReceiptTemplate(state.receipts[0]).key === '${mobile}'`,
      'V2 updates shared bindings, adds the selected mode only in Project 2 and preserves historical V1 receipts');
    await click('#layer .mFoot .primary');
    await assert(`state.screen === 'clerk' && getActiveProject().id === 'PRJ-002' && !getProjectReceipts().length &&
      !getProjectContracts().length && !getProjectSettlements().length`,
      'Publish success opens the chosen project without leaking Project 1 ledgers');

    await evalJs(`openTemplateInStudio('${mobile}')`);
    await click(`.palBtn[onclick*="addQuickBizNode('weigh_gross')"]`);
    await click('.mainActions .primary');
    await assert(`document.querySelector('#pubTarget [data-matrix-gateway="MOBILE_NONE"][data-status="blocked"]')`,
      'Draft preflight recomputes hardware after a scale is added to a mobile workflow');
    await click('#layer .mFoot .primary');
    await assert(`$('pubError').innerText.includes('不兼容') && getTemplateForReceivingMode('manual_count','PRJ-001').version === 1 &&
      evaluateGatewayForTemplate(state.templates['${mobile}'], 'MOBILE_NONE').status === 'full'`,
      'Incompatible changes cannot invalidate a published template used by another project');
    await click('#layer .mClose');
    await click('[onclick="resetTemplateDraft()"]');

    if (errors.length) {
      console.error('\nVERIFICATION FAILED WITH ERRORS:\n' + errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log(`\nALL ${passed} DAY-0 FROM-ZERO VERIFICATION CHECKS PASSED (0 JS errors, 0 console errors, 0 overflows)!`);
    }
  } catch (error) {
    if (errors.length) console.error(errors.join('\n'));
    throw error;
  } finally {
    if (ws) ws.close();
    if (chrome.exitCode === null && !chrome.signalCode) {
      const stopped = new Promise(resolve => chrome.once('exit', resolve));
      chrome.kill('SIGTERM');
      await stopped;
    }
    server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 4 });
  }
})();
