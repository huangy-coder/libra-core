// Libra Architectural Metrology (100% Unified Light Theme) — Login, Role Select & Clerk Workspace

function renderLogin() {
  const activeOrders = state.orders.filter(o => o.status === 'active').length;
  const activeContracts = state.contracts.filter(c => c.status === 'active').length;

  return `<div class="loginPage stageIn">
    <header class="loginTopBar">
      <div class="barLeft">
        <div class="brandLockup">${brandMark(25)}<span class="brandName">Libra</span></div>
        <span class="barDivider"></span>
        <span class="barMeta">建筑材料计量与收货平台</span>
      </div>
      <div class="loginSitePill"><i class="liveDot"></i><span>${h(state.project)}</span><span style="opacity:.45">|</span><span>${h(state.station)}在线</span></div>
    </header>

    <main class="loginStage">
      <section class="loginEditorial">
        <div>
          <h1 class="loginHeadline">每车进场有据可依，<br>每方计量精准入账。</h1>
          <p class="loginLead" style="margin-top:14px">贯穿供货合同管控、现场要货下单、无人值守地磅过磅与供应侧锁量结算，让工地每一笔大宗建材收货都可追溯、不可篡改。</p>
        </div>

        <div class="loginRulerBlock">
          <div class="loginRulerStats">
            <div><span>生效供货合同</span><strong>${activeContracts}<small>份</small></strong></div>
            <div><span>执行中要货订单</span><strong>${activeOrders}<small>笔</small></strong></div>
            <div><span>1 号地磅稳态读数</span><strong>36,840<small>kg</small></strong></div>
          </div>
          <div class="loginRulerStrip">${calibrationRulerSvg(48)}</div>
        </div>

        <div class="loginPreviewMat">
          <div class="camTile concrete">
            <span class="photo"></span>
            <span class="camTag"><i class="liveDot"></i>CAM-01</span>
          </div>
          <div class="loginPreviewMeta">
            <h3>东门 1 号磅房实时接入</h3>
            <p>车牌 浙A·6K327 已入磅，关联订单 ORD-2612-018（商品混凝土 C35），Rust 边缘网关同步延迟 18ms。</p>
            <div class="loginPreviewFoot">
              <span>${ico('FileCheck2', 13)} 合同控量</span>
              <span>${ico('ClipboardList', 13)} 先单后收</span>
              <span>${ico('LockKeyhole', 13)} 锁量结算</span>
            </div>
          </div>
        </div>
      </section>

      <section class="loginCard">
        <h2>登录工作台</h2>
        <p class="loginCardSub">验证工作身份后可进入物料员收货端或管理员控制台</p>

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
            <button type="submit" class="btn primary lg" style="width:100%">登录并选择身份</button>
          </form>
        ` : `
          <div class="ssoBox">
            <div style="font-weight:600;font-size:15px;color:var(--ink)">东澜建设统一身份认证</div>
            <p>支持企业微信或钉钉扫码授权，登录成功后系统按个人授权清单自动加载可用工作端。</p>
            <button type="button" class="btn primary lg" style="width:100%" onclick="loginSso()">使用企业身份登录</button>
          </div>
        `}

        <div class="loginCardFoot">
          <span>单客户独立实例：东澜建设集团</span>
          <span style="color:var(--sage);font-weight:500">网关连接正常</span>
        </div>
      </section>
    </main>
  </div>`;
}

function renderRoleSelect() {
  const activeOrders = state.orders.filter(o => o.status === 'active').length;
  const activeCars = getActiveReceipts().length;
  const activeContracts = state.contracts.filter(c => c.status === 'active').length;
  const activeSups = state.suppliers.filter(s => s.status === 'active').length;
  const pendingBills = state.settlements.filter(b => b.status !== '已审核').length;

  return `<div class="rolePage stageIn">
    <header class="slimBar">
      <div class="barLeft">
        <div class="brandLockup">${brandMark(24)}<span class="brandName">Libra</span></div>
        <span class="barDivider"></span>
        <span class="barMeta">${h(state.project)}</span>
      </div>
      <div class="barRight">
        <span class="barMeta">${h(state.userName)}</span>
        <button type="button" class="btn sm" onclick="logoutApp()">退出登录</button>
      </div>
    </header>

    <main class="roleBody">
      <div class="roleHeader">
        <h1>选择本次工作身份</h1>
        <p>登录账号 ${h(state.account)} 已同时获得现场收货与后台管理授权，进入后可随时在顶栏切换。</p>
      </div>

      <div class="roleFolio">
        <section class="roleWing clerkWing">
          <div class="roleWingHead">
            <h2>物料员端</h2>
            <span class="tag sage"><i class="liveDot"></i>磅房就绪</span>
          </div>
          <p class="roleWingDesc">先建要货订单，再由订单发起车辆进场过磅。沉浸式单页收货台专注称重、监控核验与确定量锁定。</p>
          <div class="roleFacts">
            <div><span>执行中订单</span><strong>${activeOrders}</strong></div>
            <div><span>在场待收车辆</span><strong>${activeCars}</strong></div>
            <div><span>当前秤台稳态</span><strong>36.8t</strong></div>
          </div>
          <ul class="roleScope">
            <li>${ico('ClipboardList', 15)}要货订单创建与履约进度跟踪</li>
            <li>${ico('Scale', 15)}单页沉浸式四步过磅收货台</li>
            <li>${ico('Camera', 15)}双路高清抓拍留证与异常审批申请</li>
          </ul>
          <div class="roleWingFoot">
            <button type="button" class="btn primary lg" style="width:100%" onclick="enterRole('clerk')">进入物料员工作端</button>
          </div>
        </section>

        <section class="roleWing adminWing">
          <div class="roleWingHead">
            <h2>管理员端</h2>
            <span class="tag cobalt">主数据与 3 引擎编排</span>
          </div>
          <p class="roleWingDesc">维护供应商准入、物料计量标准与供货合同额度，统筹 Flowable/LiteFlow/AMIS 平台编排、结算、设备及授权。</p>
          <div class="roleFacts">
            <div><span>生效供货合同</span><strong>${activeContracts}</strong></div>
            <div><span>准入供应商</span><strong>${activeSups}</strong></div>
            <div><span>待处理结算</span><strong>${pendingBills}</strong></div>
          </div>
          <ul class="roleScope">
            <li>${ico('Building2', 15)}供应商准入、物料标准与供货合同管控</li>
            <li>${ico('Workflow', 15)}三引擎业务模板工作室与能力插件中心</li>
            <li>${ico('MonitorCheck', 15)}供应侧锁量结算、设备观测与按人授权</li>
          </ul>
          <div class="roleWingFoot">
            <button type="button" class="btn secondary lg" style="width:100%" onclick="enterRole('admin')">进入管理员控制台</button>
          </div>
        </section>
      </div>
    </main>
  </div>`;
}

// =========================================================================
// MATERIAL CLERK WORKSPACE — Unified Light Orders + Immersive Single-Page Receiving
// =========================================================================
function renderClerk() {
  const activeCars = getActiveReceipts().length;
  const activeOrders = state.orders.filter(o => o.status === 'active').length;

  return `<div class="clerkShell">
    <header class="slimBar">
      <div class="barLeft">
        <div class="brandLockup">${brandMark(24)}<span class="brandName">Libra</span></div>
        <nav class="clerkNav" aria-label="物料员工作模式">
          <button type="button" class="${state.clerkTab === 'orders' ? 'on' : ''}" onclick="setClerkTab('orders')">
            ${ico('ClipboardList', 15)}要货订单 <span class="navCount">${activeOrders}</span>
          </button>
          <button type="button" class="${state.clerkTab === 'workbench' ? 'on' : ''}" onclick="setClerkTab('workbench')">
            ${ico('Scale', 15)}过磅收货台 <span class="navCount">${activeCars}</span>
          </button>
        </nav>
      </div>
      <div class="barRight">
        <span class="tag sage"><i class="liveDot"></i>${h(state.station)}</span>
        <span class="barDivider"></span>
        <button type="button" class="btn sm" onclick="switchRoleQuick()">${ico('ArrowLeftRight', 13)}切换身份</button>
        <button type="button" class="btn sm ghost" onclick="logoutApp()">退出</button>
      </div>
    </header>

    ${state.clerkTab === 'orders' ? renderClerkOrders() : renderClerkWorkbench()}
  </div>`;
}

function renderClerkOrders() {
  const q = state.orderSearch.trim().toLowerCase();
  const filtered = state.orders.filter(o => {
    if (state.orderFilter !== 'all' && o.status !== state.orderFilter) return false;
    if (!q) return true;
    const mat = getMaterial(o.materialId);
    const sup = getSupplier(o.supplierId);
    return (o.id + o.contractId + o.sitePart + mat.name + sup.name).toLowerCase().includes(q);
  });

  const activeOrdCount = state.orders.filter(o => o.status === 'active').length;
  const activeCarCount = getActiveReceipts().length;
  const doneRecCount = state.receipts.filter(r => r.step === 4).length;
  const availContracts = state.contracts.filter(c => c.status === 'active' && getContractRemaining(c) > 0).length;

  return `<main class="pageContainer stageIn">
    <div class="pageHead">
      <div>
        <h1>要货订单</h1>
        <p>现场收货必须先绑定生效要货订单。每笔订单关联管理员签订的供货合同，车辆锁量完成后自动回写订单与合同余量。</p>
      </div>
      <button type="button" class="btn primary" onclick="openNewOrderModal()">${ico('Plus', 15)}新建要货订单</button>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>执行中要货订单</span><strong>${activeOrdCount}<small>笔</small></strong></div>
      <div class="ledgerMetric"><span>在场待收车辆</span><strong>${activeCarCount}<small>辆</small></strong></div>
      <div class="ledgerMetric"><span>今日已锁量车次</span><strong>${doneRecCount}<small>车</small></strong></div>
      <div class="ledgerMetric"><span>可下单生效合同</span><strong>${availContracts}<small>份</small></strong></div>
    </div>

    <div class="toolbarRow">
      <div class="filterPills">
        <button type="button" class="${state.orderFilter === 'all' ? 'on' : ''}" onclick="setOrderFilter('all')">全部 (${state.orders.length})</button>
        <button type="button" class="${state.orderFilter === 'active' ? 'on' : ''}" onclick="setOrderFilter('active')">执行中 (${activeOrdCount})</button>
        <button type="button" class="${state.orderFilter === 'completed' ? 'on' : ''}" onclick="setOrderFilter('completed')">已完成 (${state.orders.length - activeOrdCount})</button>
      </div>
      <label class="searchBox">
        ${ico('Search', 14)}
        <input value="${h(state.orderSearch)}" oninput="setOrderSearch(this.value)" placeholder="搜索订单号、物料、供应商或部位">
      </label>
    </div>

    <div class="orderLedger">
      ${filtered.length ? filtered.map(ord => {
        const mat = getMaterial(ord.materialId);
        const sup = getSupplier(ord.supplierId);
        const ctr = getContract(ord.contractId);
        const rem = getOrderRemaining(ord);
        const pct = Math.min(100, ord.plannedQty > 0 ? (ord.receivedQty / ord.plannedQty * 100) : 0);
        const activeRecs = getOrderActiveReceipts(ord.id);
        const allRecs = getOrderReceipts(ord.id);
        const expanded = state.expandedOrderId === ord.id;

        return `<div class="orderRow">
          <div class="orderMain">
            <div>
              <div style="display:flex;align-items:center;gap:8px">
                <span class="orderCode">${ord.id}</span>
                <span class="tag ${ord.status === 'active' ? 'cobalt' : 'sage'}">${ord.status === 'active' ? '执行中' : '已完成'}</span>
              </div>
              <div class="orderTitle">${h(mat.name)}</div>
              <div class="orderSub">${h(ord.sitePart)}</div>
            </div>

            <div>
              <div style="font-weight:500;color:var(--ink)">${h(sup.name)}</div>
              <div class="orderSub">合同 ${ctr.id}<span style="margin:0 6px;color:var(--rule)">|</span><span class="nowrap">计划到货 ${ord.expectedDate}</span></div>
            </div>

            <div class="progWrap">
              <div class="progNumbers">
                <strong>${fmt(ord.receivedQty, mat.precision)} / ${fmt(ord.plannedQty, mat.precision)} ${mat.unit}</strong>
                <span style="color:var(--muted)">剩余 ${fmt(rem, mat.precision)} ${mat.unit}</span>
              </div>
              <div class="progTrack"><div class="progFill ${ord.status === 'completed' ? 'done' : ''}" style="width:${pct.toFixed(1)}%"></div></div>
            </div>

            <div>
              ${activeRecs.length
                ? `<span class="tag brass">${activeRecs.length} 辆在场过磅</span>`
                : `<span class="tag">已收 ${allRecs.filter(r => r.step === 4).length} 车</span>`}
            </div>

            <div class="orderActions">
              ${activeRecs.length ? `<button type="button" class="btn sm primary" onclick="openReceiptInWorkbench('${activeRecs[0].id}')">进入过磅</button>` : ''}
              ${ord.status === 'active' && rem > 0 ? `<button type="button" class="btn sm ${activeRecs.length ? '' : 'primary'}" onclick="openDispatchModal('${ord.id}')">发起进场收货</button>` : ''}
              <button type="button" class="btn sm ghost" onclick="toggleOrderExpand('${ord.id}')">${expanded ? '收起明细' : `收货记录 (${allRecs.length})`}</button>
            </div>
          </div>

          ${expanded ? `
            <div class="orderDetailTray">
              <div class="trayHead">
                <span>备注：${h(ord.notes)}</span>
                <span>制单人：${h(ord.creator)} | 合同单价：${fmtMoney(ctr.unitPrice)} / ${mat.unit}</span>
              </div>
              ${allRecs.length ? `<div class="trayReceipts">
                ${allRecs.map(r => {
                  const isDone = r.step === 4;
                  return `<div class="trayRecItem">
                    <span class="mono" style="color:var(--muted)">${r.id}</span>
                    <span style="font-weight:600">${h(r.plate)}</span>
                    <span>${isDone ? `确定量已锁定：${fmt(r.lockedQty, mat.precision)} ${mat.unit}` : `当前环节：${RECEIPT_STEPS[r.step]}（毛重 ${fmtKg(r.gross)}）`}</span>
                    <span>${isDone ? '<span class="tag sage">已完成锁量</span>' : `<span class="tag brass">${RECEIPT_STEPS[r.step]}</span>`}</span>
                    <button type="button" class="cellLink" onclick="openReceiptInWorkbench('${r.id}')">${isDone ? '查看回单' : '打开收货台'}</button>
                  </div>`;
                }).join('')}
              </div>` : `<div style="font-size:13px;color:var(--muted);padding:6px 0">该订单尚无进场车辆，点击右上角「发起进场收货」即可开始第一车过磅。</div>`}
            </div>
          ` : ''}
        </div>`;
      }).join('') : `<div style="padding:48px 24px;text-align:center;color:var(--muted)">没有匹配的要货订单，请调整筛选条件或新建订单。</div>`}
    </div>
  </main>`;
}

// IMMERSIVE SINGLE-PAGE RECEIVING WORKBENCH (100% UNIFIED LIGHT, ZERO LEFT-RIGHT SPLIT!)
function renderClerkWorkbench() {
  const rec = getReceiptById(state.activeReceiptId);
  const activeCars = getActiveReceipts();

  if (!rec) {
    return `<main class="wbShell stageIn">
      <div class="emptyStage">
        ${ico('ClipboardList', 34)}
        <h2>当前无过磅车辆</h2>
        <p>所有进场收货必须绑定生效的要货订单。请返回要货订单列表，选择一份执行中订单发起车辆进场收货。</p>
        <button type="button" class="btn primary lg" onclick="setClerkTab('orders')">前往要货订单</button>
      </div>
    </main>`;
  }

  const c = calcReceipt(rec);
  const ord = c.ord;
  const mat = c.mat;
  const ctr = c.ctr;
  const sup = getSupplier(ord.supplierId);
  const orderRem = getOrderRemaining(ord);
  const isTare = rec.step === 2;
  const liveKg = isTare ? rec.tare : rec.gross;

  let stageBody = '';
  let primaryBtn = '';

  if (rec.exceptionPending) {
    stageBody = `<div class="stageDraftSheet">
      <span class="tag brass" style="margin-bottom:12px">异常审批挂起</span>
      <h2>单据 ${rec.id} 已暂停放行</h2>
      <p class="lead">车牌 ${h(rec.plate)} 当前停留在「${RECEIPT_STEPS[rec.step]}」，异常审批已发送至周明远，审批核准后自动恢复秤台操作。</p>
      <div style="margin-top:22px;display:flex;gap:10px">
        <button type="button" class="btn primary" onclick="approveException()">${ico('Check', 15)}模拟审批通过并恢复</button>
        <button type="button" class="btn" onclick="toggleClerkSheet('detail')">查看处理轨迹</button>
      </div>
    </div>`;
    primaryBtn = `<button type="button" class="btn primary" onclick="approveException()">模拟审批通过</button>`;
  } else if (rec.step === 0 || rec.step === 2) {
    stageBody = `
      <div class="wbCamPair ${state.camView !== 'dual' ? 'single' : ''}">
        ${state.camView !== 'rear' ? `
          <button type="button" class="camTile ${mat.camKey}" onclick="zoomCamera('${mat.camKey}', false)">
            <span class="photo"></span>
            <span class="camTag"><i class="liveDot"></i>CAM-01 车头全景</span>
            <span class="camStamp">${TODAY} <span class="liveClock">${clockNow()}</span></span>
            <span class="camZoomHint">${ico('Maximize2', 12)}点击放大</span>
          </button>` : ''}
        ${state.camView !== 'front' ? `
          <button type="button" class="camTile ${mat.camKey} rear" onclick="zoomCamera('${mat.camKey}', true)">
            <span class="photo"></span>
            <span class="camTag"><i class="liveDot"></i>CAM-02 车尾俯拍</span>
            <span class="camStamp">${TODAY} <span class="liveClock">${clockNow()}</span></span>
            <span class="camZoomHint">${ico('Maximize2', 12)}点击放大</span>
          </button>` : ''}
      </div>

      <section class="scaleInstrument">
        <div class="scaleBezelMain">
          <div>
            <div class="scaleStateRow"><i class="liveDot"></i>${isTare ? '出场空车皮重稳态锁定 3.4 秒' : '进场重车毛重稳态锁定 3.2 秒'}</div>
            <div class="scaleBigNum">${fmt(liveKg, 0)}<small>kg</small></div>
          </div>
          <div class="scaleCurveWrap">
            ${weighCurveSvg()}
            <div class="scaleCurveFoot">
              <span>过去 30 秒地磅采样曲线</span>
              <span>零点漂移 0 kg | 回零防作弊校验通过</span>
            </div>
          </div>
          <div class="camSeg" aria-label="监控画面切换">
            <button type="button" class="${state.camView === 'dual' ? 'on' : ''}" onclick="setCamView('dual')">双路</button>
            <button type="button" class="${state.camView === 'front' ? 'on' : ''}" onclick="setCamView('front')">车头</button>
            <button type="button" class="${state.camView === 'rear' ? 'on' : ''}" onclick="setCamView('rear')">车尾</button>
          </div>
        </div>
        <div class="scaleRulerWrap">${calibrationRulerSvg(64)}</div>
      </section>
    `;
    primaryBtn = isTare
      ? `<button type="button" class="btn primary lg" onclick="confirmTareWeight()">确认皮重并核算数量</button>`
      : `<button type="button" class="btn primary lg" onclick="confirmGrossWeight()">确认毛重并放行卸货</button>`;
  } else if (rec.step === 1) {
    stageBody = `<div class="stageDraftSheet">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <h2>现场卸货与质量验收</h2>
          <p class="lead">进场毛重 ${fmtKg(rec.gross)} 已锁定，请核验施工部位、随车送货单与车厢卸空状态。</p>
        </div>
        <span class="tag cobalt">订单 ${ord.id}</span>
      </div>

      <div class="fGrid2" style="margin-top:20px">
        <div class="fGroup">
          <label>订单约定施工部位</label>
          <input value="${h(ord.sitePart)}" readonly>
        </div>
        <div class="fGroup">
          <label>现场卸料方式</label>
          <select onchange="updatePumpType(this.value)">
            <option ${rec.pumpType === '汽车泵送' ? 'selected' : ''}>汽车泵送</option>
            <option ${rec.pumpType === '地泵泵送' ? 'selected' : ''}>地泵泵送</option>
            <option ${rec.pumpType === '塔吊卸车' ? 'selected' : ''}>塔吊卸车</option>
            <option ${rec.pumpType === '自卸入仓' ? 'selected' : ''}>自卸入仓</option>
          </select>
        </div>
      </div>

      <div class="metaStrip">
        <div><span>供应单位</span><b>${h(sup.name)}</b></div>
        <div><span>物料规格</span><b>${h(mat.spec)}</b></div>
        <div><span>随车申报量</span><b>${fmt(rec.declared, mat.precision)} ${mat.unit}</b></div>
      </div>

      <label class="checkBanner ${rec.unloadChecked ? 'checked' : ''}">
        <input type="checkbox" ${rec.unloadChecked ? 'checked' : ''} onchange="toggleUnloadCheck(this.checked)">
        <span>已核验随车送货单、验收物料外观质量并确认车厢完全卸空</span>
      </label>
    </div>`;
    primaryBtn = `<button type="button" class="btn primary lg" onclick="confirmUnload()">确认卸空并回磅称皮</button>`;
  } else if (rec.step === 3) {
    stageBody = `<div class="stageDraftSheet">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <h2>数量认定与订单回写</h2>
          <p class="lead">依据合同 ${ctr.id} 计价规则自动取过磅换算量与送货申报量较小值，锁定后不可在结算单篡改数量。</p>
        </div>
        <span class="tag ${c.overTol ? 'rust' : 'sage'}">偏差 ${fmt(c.diffPct, 2)}% ${c.overTol ? '超出容差' : `符合 ≤${c.tol}% 容差`}</span>
      </div>

      <div class="qtyHeaderBand">
        <div>
          <span>本车待锁定确定量</span>
          <strong>${fmt(c.finalQty, mat.precision)}<small>${mat.unit}</small></strong>
        </div>
        <div style="text-align:right">
          <span>按合同单价 ${fmtMoney(ctr.unitPrice)} 折合金额</span>
          <strong style="font-size:28px;color:var(--ink)">${fmtMoney(c.finalQty * ctr.unitPrice)}</strong>
        </div>
      </div>

      <div class="reconcileGrid">
        <div class="reconcileCell"><span>进场毛重</span><b>${fmtKg(rec.gross)}</b></div>
        <div class="reconcileCell"><span>出场皮重</span><b>${fmtKg(rec.tare)}</b></div>
        <div class="reconcileCell"><span>过磅净重</span><b>${fmtKg(c.net)}</b></div>
        <div class="reconcileCell"><span>换算量 (${mat.density} kg/${mat.unit})</span><b>${fmt(c.weighedQty, mat.precision)} ${mat.unit}</b></div>
      </div>

      <div class="fGrid2">
        <div class="fGroup">
          <label>随车送货单申报量</label>
          <input value="${fmt(rec.declared, mat.precision)} ${mat.unit}" readonly>
        </div>
        <div class="fGroup">
          <label>现场扣量 (${mat.unit}，如含水/杂物扣减)</label>
          <input type="number" step="0.01" min="0" value="${rec.deduct}" onchange="updateReceiptDeduct(this.value)">
        </div>
      </div>
    </div>`;
    primaryBtn = `<button type="button" class="btn primary lg" onclick="lockFinalQuantity()">锁定确定量并回写订单</button>`;
  } else {
    const nextCar = activeCars[0];
    stageBody = `<div class="stageDraftSheet">
      <span class="tag sage" style="margin-bottom:12px">本车收货已完成并锁量</span>
      <h2>${h(rec.plate)} 确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit} 已入账</h2>
      <p class="lead">已自动扣减要货订单 ${ord.id} 与供货合同 ${ctr.id} 剩余额度，并同步归集至管理员端供应侧结算草稿。</p>
      <div class="reconcileGrid" style="margin-top:18px">
        <div class="reconcileCell"><span>单据编号</span><b class="mono" style="font-size:13px">${rec.id}</b></div>
        <div class="reconcileCell"><span>订单累计已收</span><b>${fmt(ord.receivedQty, mat.precision)} ${mat.unit}</b></div>
        <div class="reconcileCell"><span>订单剩余可收</span><b>${fmt(orderRem, mat.precision)} ${mat.unit}</b></div>
        <div class="reconcileCell"><span>影像留证</span><b>${rec.captures} 组</b></div>
      </div>
      <div style="display:flex;gap:10px;margin-top:20px">
        ${nextCar ? `<button type="button" class="btn primary" onclick="openReceiptInWorkbench('${nextCar.id}')">切换下一辆在场车 (${h(nextCar.plate)})</button>` : ''}
        <button type="button" class="btn" onclick="setClerkTab('orders')">返回要货订单列表</button>
      </div>
    </div>`;
    primaryBtn = nextCar
      ? `<button type="button" class="btn primary lg" onclick="openReceiptInWorkbench('${nextCar.id}')">处理下一辆车</button>`
      : `<button type="button" class="btn primary lg" onclick="setClerkTab('orders')">返回要货订单</button>`;
  }

  return `<div class="wbShell stageIn">
    <div class="wbOrderRibbon">
      <div class="wbOrderRibbonInner">
        <div class="wbOrderSpecs">
          <span class="plateTag">${h(rec.plate)}</span>
          <div class="wbOrderSpecItem"><span>关联要货订单</span><strong>${ord.id}</strong></div>
          <span class="wbRibbonSep"></span>
          <div class="wbOrderSpecItem"><span>收货物料</span><strong>${h(mat.name)}</strong></div>
          <span class="wbRibbonSep"></span>
          <div class="wbOrderSpecItem"><span>施工部位</span><strong>${h(ord.sitePart)}</strong></div>
          <span class="wbRibbonSep"></span>
          <div class="wbOrderSpecItem"><span>订单余量</span><strong>${fmt(orderRem, mat.precision)} / ${fmt(ord.plannedQty, mat.precision)} ${mat.unit}</strong></div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="btn sm" onclick="toggleClerkSheet('queue')">${ico('Truck', 14)}在场队列 (${activeCars.length})</button>
          <button type="button" class="btn sm" onclick="toggleClerkSheet('detail')">${ico('FileText', 14)}订单与轨迹</button>
        </div>
      </div>
    </div>

    <div class="wbStepBar">
      <ol class="wbSteps">
        ${RECEIPT_STEPS.map((label, idx) => `
          <li class="${idx < rec.step ? 'past' : idx === rec.step ? 'now' : ''}">
            <b>${idx < rec.step ? ico('Check', 12) : idx + 1}</b><span>${label}</span>
          </li>`).join('')}
      </ol>
    </div>

    <main class="wbStage">${stageBody}</main>

    <footer class="wbDock">
      <div class="wbDockInner">
        <div style="display:flex;align-items:center;gap:10px">
          ${rec.step < 4 ? `<button type="button" class="btn" onclick="openExceptionModal()">${ico('TriangleAlert', 14)}异常申请</button>` : ''}
          <button type="button" class="btn" onclick="capturePhoto()">${ico('Camera', 14)}抓拍留证 (${rec.captures})</button>
        </div>
        <div>${primaryBtn}</div>
      </div>
    </footer>

    ${state.clerkSheet ? renderClerkSheet(rec, ord, mat, ctr, sup, activeCars) : ''}
  </div>`;
}

function renderClerkSheet(rec, ord, mat, ctr, sup, activeCars) {
  return `<div class="sheetBackdrop" onclick="toggleClerkSheet(null)"></div>
  <div class="slideSheet stageIn" role="dialog" aria-label="现场详情抽屉">
    <div class="sheetHead">
      <h3>${state.clerkSheet === 'queue' ? '在场过磅车辆队列' : `订单 ${ord.id} 与收货轨迹`}</h3>
      <button type="button" class="btn sm" onclick="toggleClerkSheet(null)">关闭</button>
    </div>
    ${state.clerkSheet === 'queue' ? `
      <div>
        ${activeCars.length ? activeCars.map(car => {
          const carOrd = getOrder(car.orderId);
          const carMat = getMaterial(carOrd.materialId);
          return `<button type="button" class="queueRow ${car.id === rec.id ? 'on' : ''}" onclick="openReceiptInWorkbench('${car.id}')">
            <div>
              <div style="display:flex;align-items:center;gap:8px">
                <strong>${h(car.plate)}</strong>
                <span class="mono" style="color:var(--muted)">${carOrd.id}</span>
              </div>
              <div class="cellSub">${h(carMat.name)} | ${h(carOrd.sitePart)}</div>
            </div>
            <span class="tag ${car.id === rec.id ? 'cobalt' : 'brass'}">${RECEIPT_STEPS[car.step]}</span>
          </button>`;
        }).join('') : `<p class="mLead">当前没有在场待过磅车辆。</p>`}
        <div style="margin-top:14px">
          <button type="button" class="btn primary" style="width:100%" onclick="setClerkTab('orders')">前往要货订单新增进场车辆</button>
        </div>
      </div>
    ` : `
      <div class="metaStrip">
        <div><span>关联供货合同</span><b>${ctr.id}</b></div>
        <div><span>签约供应商</span><b>${h(sup.name)}</b></div>
        <div><span>合同约定容差</span><b>±${ctr.tolerancePct}%</b></div>
      </div>
      <div style="font-size:13px;font-weight:600;margin-top:6px">本车操作与秤台审计日志</div>
      <div class="logList">
        ${rec.logs.map(l => `<div class="logRow"><time>${l.t}</time><span>${h(l.text)}</span></div>`).join('')}
      </div>
    `}
  </div>`;
}
