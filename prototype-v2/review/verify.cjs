// Deterministic Playwright verification & screenshot harness for Libra Prototype V2 (Scheme A + Blank From-Scratch Template)
const path = require('path');
const { pathToFileURL } = require('url');

let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require('/Users/huangyi/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
}

const { chromium } = playwright;
const htmlUrl = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const outDir = __dirname;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 920 }, locale: 'zh-CN' });
  page.setDefaultTimeout(4500);

  const pageErrors = [];
  page.on('pageerror', err => {
    pageErrors.push(err.message);
    console.error('PAGEERROR:', err.message);
  });

  const clickText = async (text, scope = 'body') => {
    await page.locator(scope).getByText(text, { exact: true }).filter({ visible: true }).last().click();
  };
  const clickBtnContains = async (text, scope = 'body') => {
    await page.locator(scope).locator('button').filter({ hasText: text, visible: true }).first().click();
  };
  const snap = async (name) => {
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: false });
    const [vw, sw] = await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth]);
    console.log(`[SNAP] ${name}.png | viewport=${vw} scrollWidth=${sw} ${sw > vw + 2 ? 'OVERFLOW!' : 'OK'}`);
    if (sw > vw + 2) throw new Error(`Horizontal overflow on ${name}: scrollWidth=${sw} > viewport=${vw}`);
  };
  const assertText = async (selector, needle) => {
    const txt = await page.locator(selector).first().innerText();
    if (!txt.includes(needle)) throw new Error(`Expected "${needle}" in ${selector}, got: ${txt.slice(0, 220)}`);
  };
  const assertNotPresent = async (text) => {
    const cnt = await page.getByText(text).count();
    if (cnt > 0) throw new Error(`Unexpected text still present: "${text}"`);
  };

  try {
    // 1. Workbench load
    await page.goto(htmlUrl);
    await assertText('h1', '收货工作台');
    await snap('01-workbench-desk');

    // 2. Install unofficial plugin JAR
    await clickBtnContains('能力插件中心', 'nav');
    await clickBtnContains('安装插件 JAR');
    await page.locator('dialog .installCard').first().locator('button', { hasText: '确认安装 JAR' }).click();
    await assertText('#toast', 'vendor-slump-ai-0.9.0.jar');
    console.log('[OK] Installed unofficial JAR');

    // 3. Studio (Scheme A only — verify Scheme B is gone!)
    await clickBtnContains('业务模板工作室', 'nav');
    await assertNotPresent('方案 B');
    await assertNotPresent('三工作室平级');
    await snap('04-studio-mode-a-flowable');

    // 4. Create Brand-New Blank Template FROM ZERO (NO clone base, NO business direction!)
    await clickBtnContains('新建模板');
    const selectCount = await page.locator('dialog select').count();
    if (selectCount !== 0) {
      throw new Error(`Expected 0 select dropdowns in blank new-template modal, got ${selectCount}`);
    }
    await snap('14-new-blank-template-modal');
    await page.locator('#newTplName').fill('独立过磅放行');
    await page.locator('#newTplSummary').fill('无外部采购订单，从零组装称重采集、电子签名与出门条核发');
    await clickBtnContains('创建空白模板', 'dialog');

    // Verify blank canvas has ONLY Start & End (2 nodes) and blank guide!
    const initNodeCount = await page.locator('.bNode').count();
    if (initNodeCount !== 2) throw new Error(`Expected 2 nodes on blank canvas, got ${initNodeCount}`);
    await assertText('.blankFlowHint', '空白业务模板');
    await assertText('.studioPageHead', '未发布草稿');
    await snap('15-blank-flowable-canvas');
    console.log('[OK] Blank template created from zero with only Start/End');

    // Verify publish guard blocks empty template
    await clickBtnContains('发布首版 V1');
    await assertText('#toast', '尚无业务节点');

    // 5. Build Node 1 ("过磅计量") completely from zero via Scheme A drill-down!
    await clickBtnContains('现场作业节点', '.palettePanel');
    await page.locator('.inspectorPanel select').first().selectOption('cap_weigh_gross');
    // Drill down to create empty LiteFlow chain from zero!
    await clickBtnContains('新建组件链并编排');
    await assertText('.blankDropCard', '空白组件链');
    await snap('16-blank-liteflow-drilldown');
    await page.locator('.compPalItem').filter({ hasText: '地磅稳态读数校验' }).locator('button', { hasText: '+ 串行' }).click();
    await page.locator('.compPalItem').filter({ hasText: '相机抓拍与水印留证' }).locator('button', { hasText: '+ 并行' }).click();
    await assertText('.elBox', 'cmp_stable_weight');
    await assertText('.elBox', 'cmp_dual_capture');
    await clickBtnContains('试跑组件链');
    await assertText('.simResult', 'PASS');
    await clickBtnContains('返回主流程画布');

    // Drill down to create empty AMIS page from zero!
    await clickBtnContains('新建页面并进入 amis-editor');
    await assertText('.blankDropCard', '空白页面画布');
    await snap('17-blank-amis-drilldown');
    await clickBtnContains('地磅实时读数仪', '.pluginWidgetList');
    await clickBtnContains('单行文本', '.amisPalGrid');
    await page.locator('.inspectorPanel input').first().fill('货物说明');
    await clickBtnContains('返回主流程画布');

    // 6. Add Node 2 ("出门条放行许可核发"), bind page with e-sign + gate-pass, connect to End!
    await clickBtnContains('现场作业节点', '.palettePanel');
    await page.locator('.inspectorPanel select').first().selectOption('cap_gate_pass');
    await clickBtnContains('新建页面并进入 amis-editor');
    await clickBtnContains('现场电子手写签名板', '.pluginWidgetList');
    await clickBtnContains('出门条放行许可卡', '.pluginWidgetList');
    await clickBtnContains('返回主流程画布');

    // Connect Node 2 -> End using Inspector quick-connect
    await page.locator('#quickConnTarget').selectOption('n_end');
    await clickBtnContains('+ 连接', '.quickConnRow');
    // Configure End node to issue gate pass
    await page.locator('.bNode[data-node-id="n_end"]').click();
    await page.locator('.inspectorPanel select').first().selectOption('issue_gate_pass');
    await clickBtnContains('自动整理布局');
    await snap('18-from-scratch-flow-assembled');
    console.log('[OK] Assembled complete from-scratch Flowable + LiteFlow + AMIS template');

    // 7. Publish V1 & Run Live in Workbench (Order-free independent template!)
    await clickBtnContains('发布首版 V1');
    await assertText('dialog', '首版 V1');
    await clickBtnContains('确认发布 V1', 'dialog');
    await assertText('dialog', '发布成功');
    await clickBtnContains('新建收发单验证 V1', 'dialog');
    await clickBtnContains('登记并启动 Flowable 实例', 'dialog');

    await assertText('.pageHead', '独立过磅放行 V1');
    await assertText('.workspace', '货物说明');
    await page.locator('[data-amis-field="customText"]').fill('废旧模板与零星钢材');
    await snap('19-from-scratch-runtime-step1');
    await clickBtnContains('确认毛重');

    // Step 2: Gate pass + e-sign
    await assertText('.workspace', '现场电子手写签名板');
    await assertText('.workspace', '现场放行出门条');
    await clickBtnContains('手写签字');
    await snap('20-from-scratch-runtime-step2');
    await clickBtnContains('签发并放行');
    await clickBtnContains('签发并锁定', 'dialog');
    await assertText('.calcHead', '已核发离场确定量');
    await assertText('.workspace', '废旧模板与零星钢材');
    console.log('[OK] Executed brand-new from-scratch template V1 end-to-end in Workbench');

    // 8. Also test existing template Scheme A drilldown (LiteFlow + AMIS + V4 publish + V3 immutability)
    await clickBtnContains('业务模板工作室', 'nav');
    await clickBtnContains('商品混凝土收货', '.tplPills');
    await page.locator('.bNode[data-node-id="n_unload"]').click();
    await clickBtnContains('下钻 AMIS 页面设计');
    await clickBtnContains('数字输入', '.amisPalGrid');
    await clickBtnContains('返回主流程画布');
    await clickBtnContains('发布新版本 V4');
    await clickBtnContains('确认发布 V4', 'dialog');
    await clickBtnContains('留在工作室', 'dialog');

    // Verify existing V3 job still V3
    await clickBtnContains('物资收发单', 'nav');
    const oldRow = await page.locator('tr').filter({ hasText: '浙A·6K327' }).innerText();
    if (!oldRow.includes('V3')) throw new Error('Expected V3 job pinned, got: ' + oldRow);
    const scratchRow = await page.locator('tr').filter({ hasText: '独立过磅放行' }).innerText();
    if (!scratchRow.includes('V1')) throw new Error('Expected from-scratch V1 job in list, got: ' + scratchRow);
    console.log('[OK] Both from-scratch V1 and legacy-pinned V3 verified in receipts list');

    // 9. Mobile 390px overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('button[aria-label="展开或收起导航"]').click();
    await clickBtnContains('收货工作台', 'nav');
    await snap('13-mobile-390');

    if (pageErrors.length) throw new Error('Page errors: ' + pageErrors.join('; '));
    console.log('ALL SCHEME-A + FROM-SCRATCH VERIFICATION CHECKS PASSED!');
  } finally {
    await browser.close();
  }
})();
