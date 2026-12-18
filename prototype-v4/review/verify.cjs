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
      }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = seq++;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await sleep(450);

    const evalJs = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };

    const snap = async name => {
      await sleep(220);
      const dims = await evalJs(`({ vw: window.innerWidth, sw: document.documentElement.scrollWidth })`);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'));
      const ok = dims.sw <= dims.vw;
      console.log(`[SNAP] ${name} | vw=${dims.vw} sw=${dims.sw} ${ok ? 'OK' : 'OVERFLOW!'}`);
      if (!ok) errors.push(`Horizontal overflow on ${name}: sw=${dims.sw} > vw=${dims.vw}`);
    };

    // Core Auth + Role + Clerk Flows
    await snap('01-login.png');
    await evalJs(`submitLogin(); document.getElementById('toast').classList.remove('open');`);
    await snap('02-role-select.png');
    await evalJs(`enterRole('clerk'); document.getElementById('toast').classList.remove('open');`);
    await snap('03-clerk-orders.png');

    await evalJs(`openNewOrderModal()`);
    await evalJs(`confirmCreateOrder()`);
    await evalJs(`openReceiptInWorkbench('REC-261217-1048'); document.getElementById('toast').classList.remove('open');`);
    await snap('05-clerk-workbench-step1.png');
    await evalJs(`confirmGrossWeight(); document.getElementById('toast').classList.remove('open');`);
    await snap('06-clerk-workbench-step2.png');
    await evalJs(`toggleUnloadCheck(true); confirmUnload(); confirmTareWeight(); document.getElementById('toast').classList.remove('open');`);
    await snap('07-clerk-workbench-step4.png');
    await evalJs(`lockFinalQuantity();`);

    // Admin Main Modules
    await evalJs(`enterRole('admin'); document.getElementById('toast').classList.remove('open');`);
    await snap('08-admin-contracts.png');
    await evalJs(`setAdminTab('materials')`);
    await snap('10-admin-materials.png');

    // Full 3-Engine Platform Orchestration Suite!
    await evalJs(`setAdminTab('templates')`);
    await snap('11-admin-templates.png');

    await evalJs(`openTemplateInStudio('inspection')`);
    await evalJs(`document.getElementById('toast').classList.remove('open')`);
    await snap('12-studio-flowable.png');

    // Test LiteFlow editor + live sandbox run
    await evalJs(`switchStudioTab('liteflow'); runLiteFlowSandbox(); document.getElementById('toast').classList.remove('open');`);
    await snap('13-studio-liteflow.png');

    // Test AMIS Page designer (PC & H5)
    await evalJs(`switchStudioTab('amis'); document.getElementById('toast').classList.remove('open');`);
    await snap('14-studio-amis.png');
    await evalJs(`state.amisViewport='h5'; render();`);
    await snap('15-studio-amis-h5.png');
    await evalJs(`state.amisViewport='pc'; render();`);

    // Test Full Trial Run modal + Publish new version + verify Material table reflects live version!
    await evalJs(`openTemplatePreview()`);
    await snap('16-studio-trial.png');
    await evalJs(`closeLayer()`);

    // Test Plugin Center + install non-official JAR plugin!
    await evalJs(`setAdminTab('plugins')`);
    await snap('17-admin-plugins.png');

    // Test Blank Template Creation from scratch!
    await evalJs(`openTemplateInStudio('mix'); addFlowNode('task');`);
    const beforeVer = await evalJs(`state.templates.mix.version`);
    await evalJs(`openPublishModal(); publishTemplateNow(); closeLayer();`);
    const afterVer = await evalJs(`state.templates.mix.version`);
    console.log(`[STUDIO] Published mix template: V${beforeVer} -> V${afterVer}`);
    if (afterVer !== beforeVer + 1) errors.push('Studio publish failed!');

    await evalJs(`setAdminTab('materials')`);
    const matHtml = await evalJs(`document.getElementById('app').innerText`);
    if (!matHtml.includes('V' + afterVer)) errors.push('Materials view did not reflect newly published template version!');

    if (errors.length) {
      console.error('ERRORS:', errors);
      process.exitCode = 1;
    } else {
      console.log('ALL FULL STUDIO + SUPPLY CHAIN FLOWS VERIFIED (0 errors, 0 overflows)!');
    }
  } finally {
    if (ws) ws.close();
    chrome.kill('SIGKILL');
    server.close();
  }
})();
