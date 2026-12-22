// Libra Architectural Metrology (100% Unified Light Theme) — Login & Template-Driven Clerk Workbench

function renderLogin() {
  return `<div class="loginPage stageIn">
    <header class="loginTopBar">
      <div class="barLeft">
        <div class="brandLockup">${brandMark(25)}<span class="brandName">Libra</span></div>
        <span class="barDivider"></span>
        <span class="barMeta">建筑材料计量与收货平台</span>
      </div>
    </header>

    <main class="loginStage">
      <section class="loginCard">
        <h2>登录工作台</h2>
        <p class="loginCardSub">系统将根据登录账号身份自动进入对应工作台</p>

        <div class="underlineTabs">
          <button type="button" class="${state.loginTab === 'password' ? 'on' : ''}" onclick="setLoginTab('password')">账号密码</button>
          <button type="button" class="${state.loginTab === 'sso' ? 'on' : ''}" onclick="setLoginTab('sso')">企业单点登录</button>
        </div>

        ${state.loginTab === 'password' ? `
          <form onsubmit="submitLogin(event)">
            <div class="fGroup">
              <label for="inpAccount">工作账号</label>
              <input id="inpAccount" value="${h(state.account)}" autocomplete="username" placeholder="输入工号或企业邮箱">
            </div>
            <div class="fGroup">
              <label for="inpPwd">登录密码</label>
              <input id="inpPwd" type="password" value="••••••••••••" autocomplete="current-password">
            </div>
            <label class="loginCheck">
              <input type="checkbox" checked>
              <span>保持本磅房终端登录状态（7 天内免重复验证）</span>
            </label>
            <button type="submit" class="btn primary lg" style="width:100%">登录</button>
          </form>
        ` : `
          <div class="ssoBox">
            <div style="font-weight:600;font-size:15px;color:var(--ink)">东澜建设统一身份认证</div>
            <p>支持企业微信或钉钉扫码授权，登录成功后系统按个人项目范围与功能授权清单自动加载可用工作端。</p>
            <button type="button" class="btn primary lg" style="width:100%" onclick="loginSso()">使用企业身份登录</button>
          </div>
        `}

        <div class="loginDemoRow">
          <span>快速体验</span>
          <button type="button" class="loginDemoChip" onclick="quickFillLogin('lin.jianing')">物料员 (lin.jianing)</button>
          <button type="button" class="loginDemoChip" onclick="quickFillLogin('admin')">管理员 (admin)</button>
        </div>
        <div class="loginCardFoot">
          <span>单客户独立实例：东澜建设集团</span>
          <span style="color:var(--sage);font-weight:500">身份认证服务就绪</span>
        </div>
      </section>
    </main>
  </div>`;
}

// =========================================================================
// MATERIAL CLERK WORKSPACE — Project-Scoped Orders + 100% Template-Driven Workbench
// =========================================================================
function renderClerkGatewaySwitcher(prj) {
  const mobile = state.activeGatewayId === 'MOBILE_NONE';
  const options = getProjectGateways(prj.id).map(gw => {
    const caps = getGatewayCapabilities(gw.id);
    const station = gw.id === prj.gatewayId ? prj.station : caps.station;
    const suffix = caps.SCALE === 'UNCONFIGURED' ? ' · 未接地磅'
      : [caps.SCALE, caps.LPR, caps.CAMERA].includes('OFFLINE') ? ' · 设备离线'
      : caps.LPR === 'UNCONFIGURED' || caps.cameraChannels < 2 ? ' · 自动降级' : '';
    return `<option value="${h(gw.id)}" ${gw.id === state.activeGatewayId ? 'selected' : ''}>${h(station + suffix)}</option>`;
  });
  return `<label class="projSwitcher gwSelect" title="切换当前作业网关">
    ${mobile ? ico('Smartphone', 14) : ico('RadioTower', 14)}
    <select data-clerk-gateway aria-label="切换当前作业网关" onchange="switchClerkGateway(this.value)">
      ${options.join('')}
      <option value="MOBILE_NONE" ${mobile ? 'selected' : ''}>无网关 · 移动现场模式</option>
    </select>
  </label>`;
}

function renderClerk() {
  const prj = getActiveProject();
  const authProjects = getAuthorizedProjects();
  // The Studio “新建收发单” shortcut still requests the former orders tab.
  if (state.clerkTab === 'orders') {
    state.clerkTab = 'workbench';
    state.clerkSheet = 'orders';
  }

  return `<div class="clerkShell">
    <header class="slimBar">
      <div class="barLeft">
        <div class="brandLockup">${brandMark(24)}<span class="brandName">Libra</span></div>
      </div>
      <div class="barRight">
        <label class="projSwitcher clerkProjSwitcher" title="切换当前授权工程项目">
          ${ico('HardHat', 14)}
          <select aria-label="切换当前项目" onchange="switchActiveProject(this.value)">
            ${authProjects.map(p => `<option value="${p.id}" ${p.id === prj.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}
          </select>
        </label>
        ${renderClerkGatewaySwitcher(prj)}
        <span class="barDivider"></span>
        ${state.userSysRole === '管理员' ? `
          <button type="button" class="btn sm" onclick="enterRole('admin')">${ico('ArrowLeft', 13)}返回管理台</button>
        ` : `
          <span class="barMeta">${h(state.userName)}</span>
          <button type="button" class="btn sm ghost" onclick="logoutApp()">退出登录</button>
        `}
      </div>
    </header>

    ${renderClerkWorkbench()}
    <div id="clerkSheetHost">${state.clerkSheet ? renderClerkSheet() : ''}</div>
  </div>`;
}

// Update the drawer without remounting the active designer page or its form fields.
let clerkSheetTrigger;
function setClerkSheet(name) {
  const host = $('clerkSheetHost');
  if (name && !state.clerkSheet) clerkSheetTrigger = document.activeElement;
  state.clerkSheet = name;
  if (!host) return;
  host.innerHTML = name ? renderClerkSheet() : '';
  host.parentElement.querySelectorAll('.slimBar, .wbShell').forEach(el => { el.inert = !!name; });
  if (name) host.querySelector('.slideSheet').focus({ preventScroll: true });
  else clerkSheetTrigger?.focus({ preventScroll: true });
}

function renderOrderSheet(prj) {
  const orders = getProjectOrders(prj.id);
  const filters = [['all','全部'], ['active','执行中'], ['completed','已完成']];
  return `<div class="orderToolbar">
    <div class="sheetActions">
      <div class="filterPills">${filters.map(([value, label]) => {
        const count = value === 'all' ? orders.length : orders.filter(o => o.status === value).length;
        return `<button type="button" class="${state.orderFilter === value ? 'on' : ''}" data-order-filter="${value}"
          aria-pressed="${state.orderFilter === value}" onclick="setOrderFilter('${value}')">${label} (${count})</button>`;
      }).join('')}</div>
      <button type="button" class="btn sm primary" onclick="openNewOrderModal()">${ico('Plus',14)}新建要货订单</button>
    </div>
    <label class="searchBox">${ico('Search',15)}
      <input type="search" aria-label="搜索本项目要货订单" placeholder="搜索订单号、合同、物料、供应商或部位"
        value="${h(state.orderSearch)}" oninput="setOrderSearch(this.value)">
    </label>
  </div>
  <div class="orderLedger sheetContent" id="clerkOrderLedger">${renderOrderRows(orders)}</div>`;
}

function refreshOrderLedger(keepScroll = false) {
  const ledger = $('clerkOrderLedger');
  if (!ledger) return;
  document.querySelectorAll('[data-order-filter]').forEach(button => {
    const active = button.dataset.orderFilter === state.orderFilter;
    button.classList.toggle('on', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const top = keepScroll ? ledger.scrollTop : 0;
  ledger.innerHTML = renderOrderRows(getProjectOrders());
  ledger.scrollTop = top;
}

function receivingModeTag(mode) {
  return `<span class="tag ${mode.kind === 'weighing' ? 'cobalt' : 'sage'}" title="收货方式">${h(mode.label)}</span>`;
}

function renderOrderRows(orders) {
  const q = state.orderSearch.trim().toLowerCase();
  const filtered = orders.filter(ord => {
    if (state.orderFilter !== 'all' && ord.status !== state.orderFilter) return false;
    const sup = getSupplier(ord.supplierId);
    return !q || [ord.id, ord.contractId, ord.sitePart, getMaterial(ord.materialId).name, sup.name, sup.shortName]
      .some(value => value?.toLowerCase().includes(q));
  });
  if (!filtered.length) return `<p class="sheetEmpty">${orders.length ? '没有匹配的要货订单，请调整筛选条件。' : '本项目暂无要货订单，可先新建订单。'}</p>`;
  return filtered.map(ord => {
    const mat = getMaterial(ord.materialId);
    const supplier = getSupplier(ord.supplierId);
    const rem = getOrderRemaining(ord);
    const pct = ord.plannedQty > 0 ? Math.min(100, ord.receivedQty / ord.plannedQty * 100) : 0;
    const active = getOrderActiveReceipts(ord.id);
    const receipts = getOrderReceipts(ord.id);
    const activeMode = getReceivingMode(active[0]?.receivingMode || ord.receivingMode);
    const expanded = state.expandedOrderId === ord.id;
    const open = ord.status === 'active';
    return `<article class="orderRow" data-order-id="${ord.id}">
      <div class="orderMain">
        <div class="orderHeading">
          <strong>${h(mat.name)}</strong><span class="orderCode">${ord.id}</span>
          <span class="tag ${open ? 'cobalt' : 'sage'}">${open ? '执行中' : '已完成'}</span>
          ${receivingModeTag(getReceivingMode(ord.receivingMode))}
          ${active.length ? `<span class="tag brass">${active.length} ${activeMode.kind === 'weighing' ? '辆在场' : '笔待验收'}</span>` : ''}
        </div>
        <div class="orderSub">${h(supplier.name)} · ${h(ord.sitePart)}</div>
        <div class="progWrap">
          <div class="progNumbers">
            <span>已收 <strong>${fmt(ord.receivedQty,mat.precision)}</strong> / ${fmt(ord.plannedQty,mat.precision)} ${mat.unit}</span>
            <span>剩余 ${fmt(rem,mat.precision)} ${mat.unit}</span>
          </div>
          <div class="progTrack"><div class="progFill ${open ? '' : 'done'}" style="width:${pct.toFixed(1)}%"></div></div>
        </div>
        <div class="orderActions">
          <button type="button" class="cellLink" aria-expanded="${expanded}" onclick="toggleOrderExpand('${ord.id}')">
            ${expanded ? '收起明细' : `收货记录 (${receipts.length})`}${ico(expanded ? 'ChevronDown' : 'ChevronRight',13)}</button>
          ${open && rem > 0 ? `<button type="button" data-order-action="dispatch" class="btn sm ${active.length ? '' : 'primary'}" onclick="openDispatchModal('${ord.id}')">发起进场收货</button>` : ''}
          ${active.length ? `<button type="button" data-order-action="receive" class="btn sm primary" onclick="openReceiptInWorkbench('${active[0].id}')">${activeMode.kind === 'weighing' ? '进入过磅' : '进入验收'}</button>` : ''}
        </div>
      </div>
      ${expanded ? renderOrderReceipts(ord, mat, receipts) : ''}
    </article>`;
  }).join('');
}

function renderOrderReceipts(ord, mat, receipts) {
  const ctr = getContract(ord.contractId);
  const tpl = getOrderTemplate(ord);
  const mode = getReceivingMode(ord.receivingMode);
  return `<div class="orderDetailTray">
    <div>收货方式 ${h(mode.label)} · ${h(tpl.name)} V${tpl.version}</div>
    <div>合同 ${ctr.id} · ${fmtMoney(ctr.unitPrice)} / ${mat.unit}</div>
    <div>${h(ord.creator)} 制单 · 计划到货 ${h(ord.expectedDate)}</div>
    <div>备注：${h(ord.notes)}</div>
    ${receipts.map(rec => {
      const done = isReceiptDone(rec);
      const step = getWorkbenchSteps(getReceiptTemplate(rec))[rec.step]?.label || RECEIPT_STEPS[rec.step] || '现场作业';
      const modeOverride = rec.receivingMode && rec.receivingMode !== ord.receivingMode
        ? getReceivingMode(rec.receivingMode) : null;
      const weighing = (modeOverride || mode).kind === 'weighing';
      const summary = done ? `锁量 ${fmt(rec.lockedQty,mat.precision)} ${mat.unit}`
        : h(step) + (weighing ? ` · 毛重 ${fmtKg(rec.gross)}` : '');
      return `<div class="trayRecItem">
        <div><strong>${h(rec.plate)}</strong><span class="cellSub mono">${rec.id}</span></div>
        <span>${modeOverride ? receivingModeTag(modeOverride) + ' ' : ''}${summary}</span>
        <button type="button" class="cellLink" onclick="openReceiptInWorkbench('${rec.id}')">${done ? '查看回单' : weighing ? '进入过磅' : '进入验收'}</button>
      </div>`;
    }).join('') || '<div>尚无进场车辆</div>'}
  </div>`;
}

// =========================================================================
// 100% TEMPLATE-DRIVEN CUSTOM MATERIAL CLERK WORKBENCH
// Every shell region (Top Ribbon, Step Bar, Main Grid & Blocks, Bottom Dock)
// is rendered dynamically from Template Studio's Page Designer schema!
// =========================================================================
function renderClerkGatewayBar(gwEval, prj, tpl, rec, canConvert) {
  const { status, degradeMode, caps, reasons } = gwEval;
  const mobile = degradeMode === 'MOBILE';
  if (status === 'full' && !mobile && !rec.convertedFrom) return '';

  let message = '';
  if (status === 'degraded') {
    message = `${ico('Info', 16)}<span>自动降级运行（${h(caps.station)}）：${h(reasons.join('；'))}。同一业务模板无需切换。</span>`;
  } else if (status === 'fault') {
    message = `${ico('TriangleAlert', 16)}<span>硬件离线告警（禁止静默降级）：${h(reasons.join('；'))}。提交将自动触发异常审批。</span>`;
  } else if (status === 'blocked') {
    const primaryId = getProjectGateways(prj.id)[0]?.id || 'GW-EAST-01';
    const reason = caps.isMobile
      ? `当前处于「无网关 · 移动现场模式」，本单绑定的「${h(tpl.name)}」需要地磅硬件（SCALE）`
      : `当前网关「${h(caps.station)}」不可用，${h(reasons.join('；'))}`;
    message = `<div class="wbGuardReason">${ico('CircleAlert', 17)}<span>${reason}</span></div>
      ${primaryId !== caps.gatewayId ? `<button type="button" class="btn secondary" onclick="switchClerkGateway('${primaryId}')">${ico('RadioTower', 14)}切换至 ${h(prj.stationShort)}</button>` : ''}
      ${canConvert ? `<button type="button" class="btn" onclick="openConvertModeModal('${rec.id}')">${ico('ArrowLeftRight', 14)}申请称重转非称重</button>` : ''}`;
  } else if (mobile) {
    message = `<span class="tag sage">${ico('Smartphone', 14)}非称重收货模式（无网关硬依赖）· PC 与移动端通用</span>`;
  }
  return `<div class="wbGatewayBar ${status}${mobile ? ' mobile' : ''}" data-gateway-status="${status}" data-degrade-mode="${degradeMode}" role="${status === 'fault' ? 'alert' : 'status'}">
    ${message}
    ${rec.convertedFrom ? `<span class="tag cobalt">${ico('ArrowLeftRight', 14)}已由「${h(getReceivingMode(rec.convertedFrom.mode).label)}」审批转换为当前非称重模板（保留原单号 ${h(rec.id)} 与预留额度）</span>` : ''}
  </div>`;
}

// Keep clerk-only controls out of the Studio schema and preview. A published page
// can use either the standard footer or a standalone dock inside the canvas.
function renderClerkLivePage(pg, ctx, gatewayBar, convertBtn) {
  const html = renderAmisWorkbench(pg, ctx);
  if (!gatewayBar && !convertBtn) return html;
  const page = document.createElement('template');
  page.innerHTML = html;
  const main = page.content.querySelector('.wbPageMain');
  if (!main) return gatewayBar + html;
  if (gatewayBar) {
    const canvas = main.querySelector('.wbPageBody');
    if (canvas) canvas.insertAdjacentHTML('beforebegin', gatewayBar);
    else main.insertAdjacentHTML('afterbegin', gatewayBar);
  }
  if (convertBtn) {
    const actions = main.querySelector('.wbPageDock .wbActionRow > div') || main.querySelector('.wbActionRow > div');
    const exception = actions?.querySelector('[data-wb-action="exception"]');
    if (exception) exception.insertAdjacentHTML('afterend', convertBtn);
    else actions?.insertAdjacentHTML('afterbegin', convertBtn);
  }
  return page.innerHTML;
}

function renderClerkWorkbench() {
  const prj = getActiveProject();
  const activeCars = getActiveReceipts(prj.id);
  let rec = getReceiptById(state.activeReceiptId);
  if (rec?.projectId !== prj.id) {
    rec = getInitialReceipt(prj.id);
    state.activeReceiptId = rec?.id ?? null;
  }

  if (!rec) {
    return `<main class="wbShell wbLivePage">
      <div class="emptyStage">
        ${ico('ClipboardList', 34)}
        <h2>${h(prj.shortName)}当前无过磅车辆</h2>
        <p>选择本项目执行中的要货订单，登记车辆后即可开始过磅。</p>
        <div class="sheetActions">
          <button type="button" class="btn primary" onclick="toggleClerkSheet('orders')">从要货订单派车</button>
          <button type="button" class="btn" onclick="openNewOrderModal()">${ico('Plus',15)}新建要货订单</button>
        </div>
      </div>
    </main>`;
  }

  const c = calcReceipt(rec);
  const ord = c.ord;
  const mat = c.mat;
  const ctr = c.ctr;
  const orderRem = getOrderRemaining(ord);

  const tpl = getReceiptTemplate(rec);
  const gwEval = evaluateGatewayForTemplate(tpl, state.activeGatewayId);
  const steps = getWorkbenchSteps(tpl);
  const done = isReceiptDone(rec);
  const canConvert = !done && !rec.exceptionPending && getReceivingMode(rec.receivingMode).kind === 'weighing';
  const convertBtn = canConvert ? `<button type="button" class="btn" data-clerk-action="convert-mode" onclick="openConvertModeModal('${rec.id}')">${ico('ArrowLeftRight', 14)}转非称重</button>` : '';
  const gatewayBar = renderClerkGatewayBar(gwEval, prj, tpl, rec, canConvert);
  const stepNode = !done ? (steps[rec.step] || steps[0]) : null;
  const page = stepNode && stepNode.pageId ? tpl.pages?.[stepNode.pageId] : null;
  const wb = getPageWorkbenchConfig(page, stepNode);
  const curMember = getCurrentMember();
  const canEditStudio = curMember && (curMember.sysRole === '管理员' || (curMember.grants || []).includes('平台编排'));

  const mergedFormValues = {
    pourLocation: ord.sitePart,
    pumpType: rec.pumpType,
    unloadChecked: rec.unloadChecked,
    ...(rec.formValues || {})
  };

  let stageBody = '';
  let primaryBtn = '';

  if (rec.exceptionPending) {
    const approverName = rec.pendingApprover || prj.approver;
    const reasonLine = rec.pendingReason || `当前停留在「${stepNode ? stepNode.label : '现场作业'}」`;
    stageBody = `<div class="stageDraftSheet">
      <span class="tag brass" style="margin-bottom:12px">流程审批挂起</span>
      <h2>单据 ${rec.id} 已暂停放行</h2>
      <p class="lead">项目「${h(prj.shortName)}」车牌 ${h(rec.plate)} — ${h(reasonLine)}。审批任务已流转至 <b>${h(approverName)}</b>，核准后自动恢复工作台作业。</p>
      ${rec.pendingConversion ? `<p class="lead">审批通过后将从「${h(getReceivingMode(rec.pendingConversion.toMode).label)}」的首步开始，保留原单号与预留额度。</p>` : ''}
      <div class="sheetActions">
        <button type="button" class="btn primary" onclick="approveException()">${ico('Check', 15)}模拟 ${h(approverName)} 审批通过并恢复</button>
        ${rec.pendingKind === 'DEVICE_FAULT' && canRequestModeConversion(rec) ? `<button type="button" class="btn" onclick="openConvertModeModal('${rec.id}')">申请称重转非称重</button>` : ''}
        <button type="button" class="btn" onclick="toggleClerkSheet('detail')">查看处理轨迹</button>
      </div>
    </div>`;
    primaryBtn = `<button type="button" class="btn primary lg" onclick="approveException()">模拟审批通过</button>`;
  } else if (done) {
    const nextCar = activeCars[0];
    const customPairs = Object.entries(rec.formValues || {})
      .filter(([k, v]) => v !== '' && v !== false && v !== undefined && k !== 'unloadChecked')
      .map(([k, v]) => `<span class="tag">${h(k)}: ${h(String(v))}</span>`).join(' ');

    stageBody = `<div class="stageDraftSheet">
      <span class="tag sage" style="margin-bottom:12px">本车收货已完成并锁量</span>
      <h2>${h(rec.plate)} 确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit} 已入账</h2>
      <p class="lead">已自动扣减「${h(prj.shortName)}」要货订单 ${ord.id} 与供货合同 ${ctr.id} 剩余额度，并同步归集至本项目供应侧结算草稿（模板：${h(tpl.name)} V${rec.templateVersion || tpl.version}）。</p>
      <div class="reconcileGrid" style="margin-top:18px">
        <div class="reconcileCell"><span>单据编号</span><b class="mono" style="font-size:13px">${rec.id}</b></div>
        <div class="reconcileCell"><span>订单累计已收</span><b>${fmt(ord.receivedQty, mat.precision)} ${mat.unit}</b></div>
        <div class="reconcileCell"><span>订单剩余可收</span><b>${fmt(orderRem, mat.precision)} ${mat.unit}</b></div>
        <div class="reconcileCell"><span>影像留证</span><b>${rec.captures} 组</b></div>
      </div>
      ${customPairs ? `<div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="cellSub" style="margin:0">自定义页面采集字段快照：</span>${customPairs}</div>` : ''}
      <div class="sheetActions">
        <button type="button" class="btn" onclick="toggleClerkSheet('orders')">查看本项目要货订单</button>
        <button type="button" class="btn" onclick="openNewOrderModal()">${ico('Plus',15)}新建要货订单</button>
      </div>
    </div>`;
    primaryBtn = nextCar
      ? `<button type="button" class="btn primary lg" onclick="openReceiptInWorkbench('${nextCar.id}')">处理下一辆车 · ${h(nextCar.plate)}</button>`
      : `<button type="button" class="btn primary lg" onclick="toggleClerkSheet('orders')">从要货订单派车</button>`;
  } else if (gwEval.status !== 'blocked') {
    const liveCtx = {
      orderKey: tpl.orderKey,
      liveReceipt: rec,
      liveOrder: ord,
      liveMaterial: mat,
      liveContract: ctr,
      liveProject: prj,
      formValues: mergedFormValues,
      chain: stepNode?.chainId ? tpl.chains?.[stepNode.chainId] : null,
      previewOnly: false,
      showPluginOrigin: false
    };
    const pg = page || { name: stepNode?.label, blocks: [] };
    return `<main class="wbShell wbLivePage studioRoot" data-page-key="${h(rec.id)}-${h(pg.id)}">
      ${renderClerkLivePage(pg, { ...liveCtx, tpl, node: stepNode }, gatewayBar, convertBtn)}
    </main>`;
  }

  // A blocked step keeps navigation and recovery actions but mounts no weighing form or submit button.
  const ctx = { wb, tpl, steps, step: done ? steps.length : rec.step, cars: activeCars,
    liveReceipt: rec, liveProject: prj, liveOrder: ord, liveMaterial: mat };
  const title = done ? '收货回单' : rec.pendingConversion ? '收货方式转换审批'
    : rec.exceptionPending ? '异常审批' : page?.name || stepNode?.label;
  return `<main class="wbShell wbLivePage studioRoot">
    <div class="wbPageLayout stackH5">
      <div class="wbPageMain">
        <header class="wbPageTop">
          <div class="wbPageHeader">
            <div class="wbPageTitle">
              <h2>${h(title)}</h2>
              <span class="tag cobalt">${ico('PanelsTopLeft',12)}${h(tpl.name)} V${rec.templateVersion || tpl.version}</span>
              ${canEditStudio && page ? `<button type="button" class="btn sm ghost" onclick="openPageDesignerForReceipt('${tpl.key}', '${page.id}')">${ico('Pencil',13)}定制此页</button>` : ''}
            </div>
            ${wb.showRibbon ? renderWorkbenchPart('ribbon',ctx) : ''}
          </div>
          <div class="wbPageToolbar"><div class="wbTools">${renderWorkbenchActions(['queue','detail'], ctx)}</div></div>
        </header>
        ${wb.showStepBar && steps.length ? renderWorkbenchPart('steps',ctx) : ''}
        ${gatewayBar}
        <div class="wbPageBody">${stageBody}</div>
        <footer class="wbPageDock">
          <div class="wbActionRow"><div>
            ${!done && !rec.exceptionPending && wb.showExceptionBtn ? renderWorkbenchActions(['exception'],ctx) : ''}
            ${convertBtn}
            ${wb.showCaptureBtn ? renderWorkbenchActions(['capture'],ctx) : ''}
          </div>${primaryBtn}</div>
        </footer>
      </div>
    </div>
  </main>`;
}

function renderStepExecutions(executions = []) {
  const modes = {
    FULL: ['完整模式', 'sage'],
    LEGAL_DEGRADE: ['合法降级', 'cobalt'],
    FAULT_DEGRADED: ['故障降级', 'rust'],
    MOBILE: ['移动模式', 'sage'],
    CONVERTED: ['跨模板转换', 'cobalt']
  };
  return `<section class="stepExecutions" data-section="step-executions">
    <strong>步骤级跨网关执行快照</strong>
    ${executions.length ? `<ol class="stepExecList">
      ${executions.map(step => {
        const [label, tone] = modes[step.degradeMode] || [step.degradeMode, ''];
        return `<li data-gateway-id="${h(step.gatewayId)}" data-degrade-mode="${h(step.degradeMode)}">
          <strong>${h(step.nodeLabel)}</strong>
          <span class="tag ${tone}" title="${h(step.degradeMode)}">${h(label)}</span>
          <time>${h(step.at)}</time>
          <div>${h(step.station)} <span class="mono">${h(step.gatewayId)}</span></div>
        </li>`;
      }).join('')}
    </ol>` : '<p class="cellSub">尚无步骤执行记录。</p>'}
  </section>`;
}

function renderClerkSheet() {
  const prj = getActiveProject();
  const rec = getReceiptById(state.activeReceiptId);
  let title, content;
  if (state.clerkSheet === 'queue') {
    const cars = getActiveReceipts(prj.id);
    title = `${prj.shortName} · 在场队列 (${cars.length})`;
    content = `<div class="sheetContent">
      ${cars.map(car => {
        const order = getOrder(car.orderId);
        const step = getWorkbenchSteps(getReceiptTemplate(car))[car.step]?.label || RECEIPT_STEPS[car.step] || '现场作业';
        const selected = rec?.id === car.id;
        return `<button type="button" class="queueRow ${selected ? 'on' : ''}" onclick="openReceiptInWorkbench('${car.id}')">
          <span><strong>${h(car.plate)}</strong> <span class="mono">${order.id}</span>
            <span class="cellSub">${h(getMaterial(order.materialId).name)} · ${h(order.sitePart)}</span>
          </span>
          <span class="tag ${selected ? 'cobalt' : 'brass'}">${h(step)}</span>
        </button>`;
      }).join('') || '<p class="sheetEmpty">当前项目没有在场待过磅车辆。</p>'}
    </div>
    <div class="sheetActions sheetFoot">
      <button type="button" class="btn primary" onclick="toggleClerkSheet('orders')">${ico('Truck',15)}从要货订单派车</button>
      <button type="button" class="btn" onclick="openNewOrderModal()">${ico('Plus',15)}新建要货订单</button>
    </div>`;
  } else if (state.clerkSheet === 'detail' && rec) {
    const ord = getOrder(rec.orderId);
    const mat = getMaterial(ord.materialId);
    const mode = getReceivingMode(rec.receivingMode || ord.receivingMode);
    const tpl = getReceiptTemplate(rec);
    const origin = rec.convertedFrom;
    title = `订单 ${ord.id} 与收货轨迹`;
    content = `<div class="sheetContent">
      <div class="metaStrip">
        <div><span>所属项目</span><b>${h(prj.name)}</b></div>
        <div><span>关联供货合同</span><b>${ord.contractId} · ${h(getSupplier(ord.supplierId).shortName)}</b></div>
        <div><span>在场车牌</span><b>${h(rec.plate)}</b></div>
        <div><span>收货物料</span><b>${h(mat.name)}</b></div>
        <div><span>收货方式</span><b>${h(mode.label)}</b></div>
        <div><span>执行业务模板</span><b>${h(tpl.name)} V${rec.templateVersion || tpl.version}</b></div>
        ${origin ? `<div style="grid-column:1/-1"><span>审批转换来源</span>
          <b>${h(getReceivingMode(origin.mode).label)} · ${h(origin.tplName)} V${h(origin.tplVersion)}</b>
          <span>${h(origin.at)} · ${h(origin.reason)}</span></div>` : ''}
        <div style="grid-column:1/-1"><span>使用部位</span><b>${h(ord.sitePart)}</b></div>
      </div>
      ${renderStepExecutions(rec.stepExecutions)}
      <strong>本车操作与秤台审计日志</strong>
      <div class="logList">
        ${rec.logs.map(l => `<div class="logRow"><time>${h(l.t)}</time><span>${h(l.text)}</span></div>`).join('')}
      </div>
    </div>
    <div class="sheetActions sheetFoot">
      <button type="button" class="btn primary" onclick="toggleClerkSheet('orders')">${ico('ClipboardList',15)}查看本项目要货订单</button>
    </div>`;
  } else {
    title = `${prj.shortName} · 要货订单`;
    content = renderOrderSheet(prj);
  }
  return `<div class="sheetBackdrop" onclick="toggleClerkSheet(null)"></div>
    <aside class="slideSheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" tabindex="-1"
      onkeydown="if (event.key === 'Escape') toggleClerkSheet(null)">
      <div class="sheetHead"><h3 id="sheetTitle">${h(title)}</h3>
        <button type="button" class="btn sm ghost" onclick="toggleClerkSheet(null)">${ico('X',15)}关闭</button>
      </div>
      ${content}
    </aside>`;
}
