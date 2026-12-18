// Zero-dependency Headless Chrome CDP E2E & Visual Verification Harness for Libra Prototype V3
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const HTML_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const OUT_DIR = __dirname;
const PORT = 9222 + Math.floor(Math.random() * 500);
const USER_DATA_DIR = `/tmp/libra-v3-chrome-${Date.now()}`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
        if (msg.method === 'Runtime.exceptionThrown') {
          const ex = msg.params?.exceptionDetails;
          console.error('PAGE EXCEPTION:', ex?.text, ex?.exception?.description || '');
          this.pageErrors.push(ex?.exception?.description || ex?.text || 'Unknown exception');
        }
      }
    };
    this.pageErrors = [];
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const res = await this.send('Runtime.evaluate', { expression: `(() => { ${expr} })()`, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error('Eval failed: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result?.value;
  }
  async goto(url) {
    await this.send('Page.navigate', { url });
    await sleep(600);
  }
  async setViewport(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: width < 500 });
    await sleep(200);
  }
  async snap(name) {
    await sleep(220);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), Buffer.from(data, 'base64'));
    const metrics = await this.eval('return { vw: window.innerWidth, sw: document.documentElement.scrollWidth };');
    console.log(`[SNAP] ${name}.png | vw=${metrics.vw} sw=${metrics.sw} ${metrics.sw > metrics.vw + 2 ? 'OVERFLOW!' : 'OK'}`);
    if (metrics.sw > metrics.vw + 2) {
      throw new Error(`Horizontal overflow on ${name}: scrollWidth=${metrics.sw} > vw=${metrics.vw}`);
    }
  }
  close() { try { this.ws.close(); } catch {} }
}

async function launchChrome() {
  const proc = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${USER_DATA_DIR}`,
    'about:blank'
  ], { stdio: 'ignore' });

  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const pageTarget = targets.find(t => t.type === 'page');
      if (pageTarget?.webSocketDebuggerUrl) return { proc, wsUrl: pageTarget.webSocketDebuggerUrl };
    } catch {}
    await sleep(150);
  }
  proc.kill();
  throw new Error('Failed to connect to headless Chrome CDP');
}

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
}

(async () => {
  const { proc, wsUrl } = await launchChrome();
  const cdp = new CDPClient(wsUrl);
  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.setViewport(1440, 920);

    // 1. Workbench Desk + Focus modes
    await cdp.goto(HTML_URL);
    const h1 = await cdp.eval(`return document.querySelector('h1')?.innerText`);
    assert(h1 === '现场工作台', 'Expected 现场工作台, got ' + h1);
    await cdp.snap('01-workbench-desk');

    await cdp.eval(`state.workbenchMode='focus'; render();`);
    await cdp.snap('02-workbench-focus');
    await cdp.eval(`state.workbenchMode='desk'; render();`);

    // 2. Templates Catalog
    await cdp.eval(`go('templates');`);
    const tplText = await cdp.eval(`return document.body.innerText`);
    assert(tplText.includes('项目模板') && tplText.includes('示例模板') && tplText.includes('混凝土加检收货'), 'Templates catalog missing sections');
    await cdp.snap('03-templates-catalog');

    // 3. Studio: Flowable 2D BPMN + Compact List + Undo/Redo + BPMN XML
    await cdp.eval(`openTemplateInStudio('mix');`);
    await cdp.snap('04-studio-flowable-2d');

    await cdp.eval(`state.flowCompact=true; render();`);
    await cdp.snap('05-studio-flowable-compact');
    await cdp.eval(`state.flowCompact=false; render();`);

    // Verify Undo/Redo on adding a node
    const beforeNodes = await cdp.eval(`return getStudioDraft().flow.nodes.length;`);
    await cdp.eval(`addFlowNode('approval');`);
    const afterAdd = await cdp.eval(`return getStudioDraft().flow.nodes.length;`);
    assert(afterAdd === beforeNodes + 1, 'Expected node added');
    await cdp.eval(`undoDraft(true);`);
    const afterUndo = await cdp.eval(`return getStudioDraft().flow.nodes.length;`);
    assert(afterUndo === beforeNodes, 'Expected Undo to revert node count');
    await cdp.eval(`undoDraft(false);`);
    assert(await cdp.eval(`return getStudioDraft().flow.nodes.length;`) === beforeNodes + 1, 'Expected Redo to restore');
    await cdp.eval(`resetTemplateDraft();`);
    console.log('[OK] Undo / Redo verified');

    // 4. Concrete Inspection Example: 480kg deduction LiteFlow sandbox + Field-driven Trial Run (179 vs 180)
    await cdp.eval(`openTemplateInStudio('inspection'); drillToChain('chain_qty_insp'); runLiteFlowSandbox();`);
    const lfText = await cdp.eval(`return document.querySelector('.simResult')?.innerText || ''`);
    assert(lfText.includes('7.80 m³') && lfText.includes('OVER_TOLERANCE'), 'Expected 7.80 m³ & OVER_TOLERANCE in LiteFlow sandbox, got: ' + lfText);
    await cdp.snap('06-studio-liteflow-deduct');

    // Interactive Trial Run: 179 vs 180
    await cdp.eval(`openTemplatePreview();`);
    const trial179 = await cdp.eval(`
      const el = document.getElementById('trField_slumpMm');
      el.value = '179'; el.dispatchEvent(new Event('input'));
      return document.getElementById('trialResult').innerText;
    `);
    assert(!trial179.includes('陈璐审批'), '179 should NOT trigger 陈璐审批');
    const trial180 = await cdp.eval(`
      const el = document.getElementById('trField_slumpMm');
      el.value = '180'; el.dispatchEvent(new Event('input'));
      return document.getElementById('trialResult').innerText;
    `);
    assert(trial180.includes('陈璐审批') && trial180.includes('7.80 m³') && trial180.includes('2.50%'), '180 should trigger 陈璐审批 & 7.80 m³, got: ' + trial180);
    await cdp.snap('07-trial-run-180');
    await cdp.eval(`closeLayer();`);
    console.log('[OK] Field-driven Trial Run (179 vs 180) + 480kg residual deduction (7.80 m³) verified');

    // 5. Execute Concrete Inspection E2E in Live Workbench -> Settlement Draft ¥3,315.00 + Adjustment -¥200 -> ¥3,115.00
    await cdp.eval(`openNewJobModal('inspection'); submitNewJob();`);
    await cdp.eval(`advanceCurrentJob();`); // gross weigh
    await cdp.eval(`
      const j = state.jobs.find(x => x.id === state.currentJobId);
      j.formValues.checkResult = '合格';
      j.formValues.slumpMm = 180;
      advanceCurrentJob();
    `); // field gateway -> routed to 陈璐 approval!
    const atApproval = await cdp.eval(`return getJobNode(state.jobs.find(x => x.id === state.currentJobId)).label;`);
    assert(atApproval === '坍落度复核审批', 'Expected routed to 坍落度复核审批, got ' + atApproval);
    await cdp.eval(`openNodeApprovalModal(state.currentJobId); decideNodeApproval(state.currentJobId, true);`); // 陈璐 approves
    await cdp.eval(`
      const j = state.jobs.find(x => x.id === state.currentJobId);
      j.formValues.pourLocation = '2 号楼底板';
      j.formValues.pumpType = '汽车泵送';
      j.formValues.unloadChecked = true;
      advanceCurrentJob();
    `); // unload
    await cdp.eval(`advanceCurrentJob();`); // tare weigh
    await cdp.eval(`advanceCurrentJob();`); // qty calc -> OVER_TOLERANCE -> request to 周明远
    const tolReqId = await cdp.eval(`return activeRequestOf(state.jobs.find(x => x.id === state.currentJobId))?.id;`);
    assert(Boolean(tolReqId), 'Expected tolerance approval request');
    await cdp.eval(`openReviewModal(${tolReqId}); decideRequest(${tolReqId}, true);`); // approve tolerance
    await cdp.eval(`advanceCurrentJob(); finalizeJob(state.currentJobId, 'lock_qty');`); // lock qty 7.80 m³
    const lockedQty = await cdp.eval(`return state.jobs.find(x => x.id === state.currentJobId).finalQty;`);
    assert(lockedQty === 7.8, 'Expected locked qty 7.8, got ' + lockedQty);
    // Generate Settlement Draft for only this truck -> ¥3,315.00, add -200 adjustment -> ¥3,115.00
    await cdp.eval(`openPrepareBill(state.currentJobId); createBillDraft();`);
    const billText1 = await cdp.eval(`return document.getElementById('layer').innerText;`);
    assert(billText1.includes('¥3,315.00') && billText1.includes('7.80 m³'), 'Expected ¥3,315.00 in bill draft');
    await cdp.eval(`openBillAdjustModal(state.bills[0].id); saveBillAdjustment(state.bills[0].id);`);
    const billText2 = await cdp.eval(`return document.getElementById('layer').innerText;`);
    assert(billText2.includes('¥3,115.00'), 'Expected ¥3,115.00 after -¥200 commercial adjustment');
    await cdp.snap('08-settlement-bill');
    await cdp.eval(`closeLayer();`);
    console.log('[OK] E2E Concrete Inspection (Slump 180 -> 480kg deduct -> 7.80 m³ -> ¥3,315 -> -¥200 adjustment) verified');

    // 6. AMIS Editor + H5 Live Preview + Two-Way JSON
    await cdp.eval(`openTemplateInStudio('mix'); drillToPage('page_unload'); state.amisViewport='h5'; state.amisPreviewMode=true; state.amisRightTab='json'; render();`);
    await cdp.snap('09-studio-amis-h5');

    // 7. Plugin Center + Install Unofficial JAR
    await cdp.eval(`go('plugins');`);
    await cdp.snap('10-plugin-center');
    await cdp.eval(`installPluginNow('vendor-slump-ai');`);
    const installedAI = await cdp.eval(`return getPlugin('vendor-slump-ai').installed;`);
    assert(installedAI === true, 'Expected vendor-slump-ai installed');
    console.log('[OK] Live JAR plugin install verified');

    // 8. Brand-New Blank Non-Vehicle Template ("现场安全巡检") from Zero -> Publish -> Run -> Archive (NOT billable!)
    await cdp.eval(`openNameTemplateModal('new');`);
    const modalSelects = await cdp.eval(`return document.querySelectorAll('dialog select').length;`);
    assert(modalSelects === 0, 'Blank template modal must have 0 dropdowns');
    await cdp.eval(`document.getElementById('tplNameInput').value='现场安全巡检'; submitNameTemplate('new');`);
    assert(await cdp.eval(`return getStudioDraft().flow.nodes.length;`) === 2, 'Blank flow must start with only 2 nodes');
    await cdp.eval(`addFlowNode('form'); updateFlowNode(state.selectedFlowNodeId, 'label', '隐患排查');`);
    await cdp.eval(`drillToPage(getStudioDraft().flow.nodes.find(n=>n.label==='隐患排查').pageId);`);
    await cdp.eval(`addAmisBlock('input-text'); updateAmisBlock(state.selectedAmisBlockUid, 'label', '巡检部位'); updateAmisBlock(state.selectedAmisBlockUid, 'required', true);`);
    await cdp.eval(`addAmisBlock('radios');`); // defaults to 是否发现隐患: 否/是
    await cdp.eval(`switchStudioTab('flowable'); addFlowNode('gateway'); addFlowNode('approval');`);
    // Connect gateway DEFAULT -> end, approval APPROVED -> end
    await cdp.eval(`
      const tpl = getStudioDraft();
      const gw = tpl.flow.nodes.find(n => n.type === 'gateway');
      const ap = tpl.flow.nodes.find(n => n.type === 'approval');
      tpl.flow.edges.push({ id: uid('e'), from: gw.id, to: 'n_end', conditionCode: 'DEFAULT', label: '无隐患归档' });
      tpl.flow.edges.push({ id: uid('e'), from: ap.id, to: 'n_end', conditionCode: 'APPROVED', label: '复核归档' });
      autoLayoutFlow();
    `);
    await cdp.snap('11-blank-inspection-flow');
    // Verify Trial Run has NO weight inputs!
    await cdp.eval(`openTemplatePreview();`);
    assert(await cdp.eval(`return !document.getElementById('trGross');`), 'Inspection trial must NOT show weight inputs');
    await cdp.eval(`closeLayer(); openPublishModal(); publishTemplateNow(); closeLayer();`);
    const inspKey = await cdp.eval(`return state.templateKey;`);
    await cdp.eval(`openNewJobModal('${inspKey}');`);
    assert(await cdp.eval(`return !document.getElementById('njPlate');`), 'Inspection start modal must NOT require license plate');
    await cdp.eval(`submitNewJob();`);
    await cdp.eval(`
      const j = state.jobs.find(x => x.id === state.currentJobId);
      j.formValues.customText = '3 号楼北侧临边';
      j.formValues.hasHazard = '是';
      advanceCurrentJob();
    `);
    assert(await cdp.eval(`return getJobNode(state.jobs.find(x => x.id === state.currentJobId)).type === 'approval';`), 'Hazard=是 must route to approval');
    await cdp.eval(`openNodeApprovalModal(state.currentJobId); decideNodeApproval(state.currentJobId, true);`);
    const inspDone = await cdp.eval(`const j = state.jobs.find(x => x.id === state.currentJobId); return { done: j.done, finalQty: j.finalQty, billable: eligibleJobsForBill().some(x => x.id === j.id) };`);
    assert(inspDone.done === true && inspDone.finalQty === null && inspDone.billable === false, 'Inspection must archive cleanly without entering settlement');
    console.log('[OK] From-zero non-vehicle template ("现场安全巡检") E2E verified');

    // 9. Devices, Members & Gate Passes
    await cdp.eval(`go('devices');`);
    await cdp.snap('12-devices-gateway');
    await cdp.eval(`go('members'); toggleMemberPerm('m_lin', '异常审批');`);
    await cdp.snap('13-members-grants');

    // 10. Multi-Project Switch (?site=1 城北高架三标段)
    await cdp.goto(HTML_URL + '?site=1#work');
    const site2Text = await cdp.eval(`return document.body.innerText`);
    assert(site2Text.includes('城北高架三标段') && site2Text.includes('仅留证放行'), 'Site 1 switch failed');
    await cdp.snap('14-site2-chengbei');
    console.log('[OK] Multi-project switch (城北高架三标段) verified');

    // 11. Mobile 390px Responsive Overflow Check
    await cdp.setViewport(390, 844);
    await cdp.goto(HTML_URL + '#work');
    await cdp.snap('15-mobile-390');

    assert(cdp.pageErrors.length === 0, 'Uncaught page errors: ' + cdp.pageErrors.join('; '));
    console.log('ALL LIBRA V3 E2E & VISUAL VERIFICATION CHECKS PASSED (0 errors, 0 overflows)!');
  } finally {
    cdp.close();
    proc.kill();
    try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true }); } catch {}
  }
})();
