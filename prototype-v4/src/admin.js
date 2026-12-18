// Libra Architectural Metrology — Admin Console (Full 9-Module Governance + 3-Engine Studio)

const ADMIN_GROUPS = [
  {
    label: '主数据与供货契约',
    items: [
      { id: 'contracts', label: '供货合同', icon: 'FileCheck2', count: () => state.contracts.length },
      { id: 'suppliers', label: '供应商管理', icon: 'Building2', count: () => state.suppliers.length },
      { id: 'materials', label: '物料管理', icon: 'Box', count: () => state.materials.length }
    ]
  },
  {
    label: '平台编排',
    items: [
      { id: 'templates', label: '业务模板', icon: 'Layers3', count: () => Object.keys(state.templates).length },
      { id: 'studio', label: '模板工作室', icon: 'Workflow', count: () => '3 引擎' },
      { id: 'plugins', label: '能力插件中心', icon: 'Blocks', count: () => listInstalledPlugins().length }
    ]
  },
  {
    label: '结算、设施与权限',
    items: [
      { id: 'settlement', label: '供应侧结算', icon: 'ReceiptText', count: () => state.settlements.length },
      { id: 'devices', label: '设备管理', icon: 'MonitorCheck', count: () => state.devices.length },
      { id: 'members', label: '成员授权', icon: 'Users', count: () => state.members.length }
    ]
  }
];

function renderAdmin() {
  const flatItems = ADMIN_GROUPS.flatMap(g => g.items);
  const current = flatItems.find(i => i.id === state.adminTab) || flatItems[0];
  const isStudio = state.adminTab === 'studio';
  const isStudioRoute = ['templates', 'studio', 'plugins'].includes(state.adminTab);

  return `<div class="adminShell">
    <aside class="adminRail">
      <div class="railBrand">
        ${brandMark(26)}
        <div>
          <span class="brandName" style="display:block;line-height:1.1">Libra</span>
          <small>管理员控制台</small>
        </div>
      </div>

      <nav class="railGroups" aria-label="管理员功能导航">
        ${ADMIN_GROUPS.map(g => `
          <div>
            <div class="railGroupLabel">${g.label}</div>
            <div class="railGroupBtns">
              ${g.items.map(item => `
                <button type="button" class="railBtn ${state.adminTab === item.id ? 'on' : ''}" onclick="setAdminTab('${item.id}')">
                  <span class="railBtnLeft">${ico(item.icon, 15)}<span>${item.label}</span></span>
                  <span class="railCount">${item.count()}</span>
                </button>`).join('')}
            </div>
          </div>`).join('')}
      </nav>

      <div class="railFoot">
        <button type="button" class="railBtn" onclick="enterRole('clerk')">
          <span class="railBtnLeft">${ico('Scale', 15)}<span>切换物料员端</span></span>
        </button>
        <button type="button" class="railBtn" onclick="logoutApp()">
          <span class="railBtnLeft">${ico('ArrowLeft', 15)}<span>退出登录</span></span>
        </button>
      </div>
    </aside>

    <div class="adminWorkspace">
      <header class="adminTop">
        <div class="barLeft">
          <strong style="font-size:15px">${h(current.label)}</strong>
          <span class="barDivider"></span>
          <span class="barMeta">${h(state.project)}</span>
        </div>
        <div class="barRight">
          <span class="tag sage"><i class="liveDot"></i>Rust 称重网关在线</span>
          <span class="barMeta">${h(state.userName)}</span>
        </div>
      </header>

      <main class="adminContent ${isStudio ? 'studioFluid' : ''} ${isStudioRoute ? 'studioRoot' : ''} stageIn">${renderAdminModule()}</main>
    </div>
  </div>`;
}

function renderAdminModule() {
  switch (state.adminTab) {
    case 'contracts': return renderAdminContracts();
    case 'suppliers': return renderAdminSuppliers();
    case 'materials': return renderAdminMaterials();
    case 'templates': return templatesCatalogPage();
    case 'studio': return studioPage();
    case 'plugins': return pluginCenterPage();
    case 'settlement': return renderAdminSettlement();
    case 'devices': return renderAdminDevices();
    case 'members': return renderAdminMembers();
    default: return renderAdminContracts();
  }
}

// 1. Supply Contracts
function renderAdminContracts() {
  const q = state.adminSearch.trim().toLowerCase();
  const rows = state.contracts.filter(c => {
    if (!q) return true;
    const sup = getSupplier(c.supplierId);
    const mat = getMaterial(c.materialId);
    return (c.id + c.name + sup.name + mat.name).toLowerCase().includes(q);
  });

  const activeCount = state.contracts.filter(c => c.status === 'active').length;
  const totalValue = state.contracts.reduce((acc, c) => acc + c.totalQuota * c.unitPrice, 0);
  const usedValue = state.contracts.reduce((acc, c) => acc + c.usedQuota * c.unitPrice, 0);
  const linkedOrders = state.orders.length;

  return `
    <div class="pageHead">
      <div>
        <h1>供货合同</h1>
        <p>管控供应商、物料单价、总控量与容差约定。生效合同直接作为物料员端创建要货订单的额度来源。</p>
      </div>
      <button type="button" class="btn primary" onclick="openAddContractModal()">${ico('Plus', 15)}登记供货合同</button>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>履约中供货合同</span><strong>${activeCount}<small>份</small></strong></div>
      <div class="ledgerMetric"><span>合同总控额</span><strong>${fmt(totalValue / 10000, 1)}<small>万元</small></strong></div>
      <div class="ledgerMetric"><span>累计已履约金额</span><strong>${fmt(usedValue / 10000, 1)}<small>万元</small></strong></div>
      <div class="ledgerMetric"><span>下游关联要货订单</span><strong>${linkedOrders}<small>笔</small></strong></div>
    </div>

    <div class="toolbarRow">
      <div style="font-size:13px;color:var(--muted)">物料员每完成一车过磅锁量，此处合同已履约量将实时递增。</div>
      <label class="searchBox">
        ${ico('Search', 14)}
        <input value="${h(state.adminSearch)}" oninput="setAdminSearch(this.value)" placeholder="搜索合同编号、名称、供应商或物料">
      </label>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>合同编号与名称</th>
            <th>签约供应商</th>
            <th>约定物料与单价</th>
            <th style="min-width:210px">合同履约进度</th>
            <th>容差与效期</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(c => {
            const sup = getSupplier(c.supplierId);
            const mat = getMaterial(c.materialId);
            const rem = getContractRemaining(c);
            const pct = Math.min(100, c.totalQuota > 0 ? (c.usedQuota / c.totalQuota * 100) : 0);
            return `<tr>
              <td>
                <div class="mono" style="color:var(--cobalt);font-weight:600">${c.id}</div>
                <div class="cellPrimary">${h(c.name)}</div>
                <div class="cellSub">${h(c.pricingRule)}</div>
              </td>
              <td>
                <div class="cellPrimary nowrap">${h(sup.shortName)}</div>
                <div class="cellSub nowrap">${h(sup.contact)} ${h(sup.phone)}</div>
              </td>
              <td>
                <div class="cellPrimary nowrap">${h(mat.name)}</div>
                <div class="cellSub nowrap">${fmtMoney(c.unitPrice)} / ${mat.unit}</div>
              </td>
              <td>
                <div class="progWrap">
                  <div class="progNumbers">
                    <strong>${fmt(c.usedQuota, mat.precision)} / ${fmt(c.totalQuota, mat.precision)} ${mat.unit}</strong>
                    <span style="color:var(--muted)">${pct.toFixed(0)}%</span>
                  </div>
                  <div class="progTrack"><div class="progFill" style="width:${pct.toFixed(1)}%"></div></div>
                  <div class="cellSub">剩余可下单额度 ${fmt(rem, mat.precision)} ${mat.unit}</div>
                </div>
              </td>
              <td class="nowrap">
                <div>容差 ±${c.tolerancePct}%</div>
                <div class="cellSub">至 ${c.validTo}</div>
              </td>
              <td class="nowrap"><span class="tag ${c.status === 'active' ? 'sage' : 'brass'}">${c.status === 'active' ? '履约中' : '暂停下单'}</span></td>
              <td class="nowrap">
                <button type="button" class="cellLink" onclick="toggleContractStatus('${c.id}')">${c.status === 'active' ? '暂停下单' : '恢复履约'}</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

// 2. Suppliers
function renderAdminSuppliers() {
  const q = state.adminSearch.trim().toLowerCase();
  const rows = state.suppliers.filter(s => {
    if (!q) return true;
    return (s.id + s.name + s.creditCode + s.contact + s.categories.join(' ')).toLowerCase().includes(q);
  });

  const activeSups = state.suppliers.filter(s => s.status === 'active').length;
  const frozenSups = state.suppliers.length - activeSups;
  const avgDev = state.suppliers.reduce((a, b) => a + b.deviationRate, 0) / Math.max(1, state.suppliers.length);

  return `
    <div class="pageHead">
      <div>
        <h1>供应商管理</h1>
        <p>管理供应侧准入档案、信用资质与历史过磅偏差率。冻结状态的供应商将无法签订新供货合同。</p>
      </div>
      <button type="button" class="btn primary" onclick="openAddSupplierModal()">${ico('Plus', 15)}新增准入供应商</button>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>准入供应商总数</span><strong>${state.suppliers.length}<small>家</small></strong></div>
      <div class="ledgerMetric"><span>正常合作供应商</span><strong>${activeSups}<small>家</small></strong></div>
      <div class="ledgerMetric"><span>已冻结暂停</span><strong>${frozenSups}<small>家</small></strong></div>
      <div class="ledgerMetric"><span>平均称重偏差率</span><strong>${avgDev.toFixed(2)}<small>%</small></strong></div>
    </div>

    <div class="toolbarRow">
      <div style="font-size:13px;color:var(--muted)">按近 90 天实测过磅净重与随车送货单差额自动统计偏差率。</div>
      <label class="searchBox">
        ${ico('Search', 14)}
        <input value="${h(state.adminSearch)}" oninput="setAdminSearch(this.value)" placeholder="搜索供应商名称、信用代码或联系人">
      </label>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>供应商名称与信用代码</th>
            <th>主营供货品类</th>
            <th>商务联系人</th>
            <th>关联合同</th>
            <th>历史称重偏差</th>
            <th>合作评级</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(s => {
            const ctrCount = getSupplierContractCount(s.id);
            return `<tr>
              <td>
                <div class="cellPrimary">${h(s.name)}</div>
                <div class="cellSub mono">${h(s.creditCode)}</div>
              </td>
              <td>${s.categories.map(c => `<span class="tag" style="margin-right:4px">${h(c)}</span>`).join('')}</td>
              <td class="nowrap">
                <div>${h(s.contact)}</div>
                <div class="cellSub">${h(s.phone)}</div>
              </td>
              <td class="nowrap"><strong class="num" style="font-size:16px">${ctrCount}</strong> 份</td>
              <td class="nowrap"><span class="num" style="font-weight:600;color:${s.deviationRate > 1.8 ? 'var(--rust)' : 'var(--ink)'}">±${s.deviationRate.toFixed(2)}%</span></td>
              <td class="nowrap"><span class="tag ${s.rating === 'A 级' ? 'cobalt' : s.rating === 'B 级' ? '' : 'brass'}">${h(s.rating)}</span></td>
              <td class="nowrap"><span class="tag ${s.status === 'active' ? 'sage' : 'rust'}">${s.status === 'active' ? '正常合作' : '已冻结'}</span></td>
              <td class="nowrap">
                <button type="button" class="cellLink" onclick="toggleSupplierStatus('${s.id}')">${s.status === 'active' ? '冻结准入' : '恢复合作'}</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

// 3. Materials (Bound live to Studio templates!)
function renderAdminMaterials() {
  const q = state.adminSearch.trim().toLowerCase();
  const rows = state.materials.filter(m => {
    if (!q) return true;
    return (m.code + m.name + m.category + m.spec).toLowerCase().includes(q);
  });

  const activeMats = state.materials.filter(m => m.status === 'active').length;
  const categories = new Set(state.materials.map(m => m.category)).size;
  const tplCount = Object.keys(state.templates).length;

  return `
    <div class="pageHead">
      <div>
        <h1>物料管理</h1>
        <p>统一定义物料编码、计价单位、容重换算系数、默认容差与绑定的平台编排模板，点击模板可直接进入工作室编辑。</p>
      </div>
      <button type="button" class="btn primary" onclick="openAddMaterialModal()">${ico('Plus', 15)}新增物料</button>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>主数据物料总数</span><strong>${state.materials.length}<small>种</small></strong></div>
      <div class="ledgerMetric"><span>启用中物料</span><strong>${activeMats}<small>种</small></strong></div>
      <div class="ledgerMetric"><span>涵盖物料品类</span><strong>${categories}<small>类</small></strong></div>
      <div class="ledgerMetric"><span>已编排业务模板</span><strong>${tplCount}<small>套</small></strong></div>
    </div>

    <div class="toolbarRow">
      <div style="font-size:13px;color:var(--muted)">过磅收货台按此处维护的容重或换算系数执行实时数量核算，模板版本与工作室实时同步。</div>
      <label class="searchBox">
        ${ico('Search', 14)}
        <input value="${h(state.adminSearch)}" oninput="setAdminSearch(this.value)" placeholder="搜索物料编码、名称或规格">
      </label>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>物料编码与名称</th>
            <th>品类与规格标准</th>
            <th>计价单位</th>
            <th>计量换算规则</th>
            <th>默认容差</th>
            <th>绑定编排模板（点击编排）</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(m => {
            const tpl = getStudioTemplate(m.templateKey);
            return `<tr>
              <td class="nowrap">
                <div class="mono" style="color:var(--cobalt);font-weight:600">${h(m.code)}</div>
                <div class="cellPrimary">${h(m.name)}</div>
              </td>
              <td>
                <div>${h(m.category)}</div>
                <div class="cellSub">${h(m.spec)}</div>
              </td>
              <td class="nowrap"><strong>${h(m.unit)}</strong></td>
              <td class="nowrap">
                <div>${h(m.calcMode)}</div>
                <div class="cellSub">系数 ${m.density} kg/${h(m.unit)}</div>
              </td>
              <td class="num nowrap" style="font-weight:600">±${m.tolerancePct}%</td>
              <td class="nowrap">
                <button type="button" class="tag cobalt" style="cursor:pointer" onclick="openTemplateInStudio('${tpl.key}')" title="在模板工作室中打开">
                  ${ico('Workflow', 12)}${h(tpl.name)} V${tpl.version}
                </button>
              </td>
              <td class="nowrap"><span class="tag ${m.status === 'active' ? 'sage' : ''}">${m.status === 'active' ? '已启用' : '已停用'}</span></td>
              <td class="nowrap">
                <button type="button" class="cellLink" onclick="toggleMaterialStatus('${m.id}')">${m.status === 'active' ? '停用' : '启用'}</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

// 4. Supply-Side Settlement
function renderAdminSettlement() {
  const totalAmount = state.settlements.reduce((sum, b) => sum + b.lockedQty * b.unitPrice + b.adjust, 0);
  const totalAdjust = state.settlements.reduce((sum, b) => sum + b.adjust, 0);
  const approved = state.settlements.filter(b => b.status === '已审核').length;

  return `
    <div class="pageHead">
      <div>
        <h1>供应侧结算</h1>
        <p>结算草稿直接汇总物料员端锁定的确定量与合同单价。确定量只读不可篡改，仅允许记录带审批原因的商务调整。</p>
      </div>
      <span class="tag cobalt">2026 年 12 月结算周期</span>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>本期结算单总数</span><strong>${state.settlements.length}<small>份</small></strong></div>
      <div class="ledgerMetric"><span>本期应付总额</span><strong>${fmt(totalAmount / 10000, 2)}<small>万元</small></strong></div>
      <div class="ledgerMetric"><span>累计商务调减</span><strong>${fmtMoney(totalAdjust)}</strong></div>
      <div class="ledgerMetric"><span>已完成审核</span><strong>${approved}<small>份</small></strong></div>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>结算单号与合同</th>
            <th>供应商与物料</th>
            <th>锁定确定量（只读）</th>
            <th>合同单价</th>
            <th>商务调整与原因</th>
            <th>结算金额</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${state.settlements.map(b => {
            const sup = getSupplier(b.supplierId);
            const mat = getMaterial(b.materialId);
            const amount = b.lockedQty * b.unitPrice + b.adjust;
            return `<tr>
              <td class="nowrap">
                <div class="mono" style="color:var(--cobalt);font-weight:600">${b.id}</div>
                <div class="cellSub">合同 ${b.contractId}，归集 ${b.receiptCount} 车</div>
              </td>
              <td class="nowrap">
                <div class="cellPrimary">${h(sup.shortName)}</div>
                <div class="cellSub">${h(mat.name)}</div>
              </td>
              <td class="nowrap">
                <strong class="num" style="font-size:16px">${fmt(b.lockedQty, mat.precision)} ${h(b.unit)}</strong>
                <span style="margin-left:5px;color:var(--muted)" title="现场锁定量不可改量">${ico('LockKeyhole', 13)}</span>
              </td>
              <td class="num nowrap">${fmtMoney(b.unitPrice)}</td>
              <td>
                <div class="num" style="font-weight:600;color:${b.adjust < 0 ? 'var(--brass)' : 'var(--muted)'}">${b.adjust === 0 ? '¥ 0.00' : fmtMoney(b.adjust)}</div>
                <div class="cellSub">${h(b.adjustReason)}</div>
              </td>
              <td class="nowrap"><strong class="num" style="font-size:16px">${fmtMoney(amount)}</strong></td>
              <td class="nowrap"><span class="tag ${b.status === '已审核' ? 'sage' : b.status === '待复核' ? 'cobalt' : ''}">${h(b.status)}</span></td>
              <td class="nowrap">
                ${b.status !== '已审核' ? `
                  <div style="display:flex;gap:12px">
                    <button type="button" class="cellLink" onclick="adjustSettlement('${b.id}', -100)">调减 100</button>
                    <button type="button" class="cellLink" onclick="advanceSettlement('${b.id}')">推进状态</button>
                  </div>` : `<span style="font-size:12.5px;color:var(--muted)">已归档</span>`}
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

// 5. Devices
function renderAdminDevices() {
  return `
    <div class="pageHead">
      <div>
        <h1>设备管理</h1>
        <p>实时观测东门 1 号磅房地磅仪表、车牌相机、双路监控、执法记录仪与 Rust 边缘称重网关运行状态。</p>
      </div>
      <button type="button" class="btn primary" onclick="pingDevices()">${ico('RefreshCw', 14)}执行全链路自检</button>
    </div>

    <div class="grid2">
      ${state.devices.map(d => `
        <div class="panelBox" style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
            <strong>${h(d.name)}</strong>
            <span class="tag sage"><i class="liveDot"></i>${h(d.status)}</span>
          </div>
          <div style="display:flex;gap:12px;font-size:12.5px;color:var(--muted)">
            <span>${h(d.type)}</span>
            <span class="mono">${h(d.endpoint)}</span>
          </div>
          <div style="font-size:13px;color:var(--inkSub);padding-top:8px;border-top:1px solid var(--ruleSoft)">${h(d.detail)}</div>
        </div>`).join('')}
    </div>`;
}

// 6. Members & Direct Grants
function renderAdminMembers() {
  return `
    <div class="pageHead">
      <div>
        <h1>成员授权</h1>
        <p>平台仅保留管理员与成员两级系统身份，不维护繁杂角色树，直接按具体成员点选授予对应业务功能权限。</p>
      </div>
      <span class="tag">单客户独立实例：东澜建设集团</span>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>姓名</th>
            <th>系统身份</th>
            <th>登录方式</th>
            <th>授权项目</th>
            <th>功能权限（点击即时切换）</th>
          </tr>
        </thead>
        <tbody>
          ${state.members.map(m => `<tr>
            <td class="cellPrimary nowrap">${h(m.name)}</td>
            <td class="nowrap"><span class="tag ${m.sysRole === '管理员' ? 'cobalt' : ''}">${h(m.sysRole)}</span></td>
            <td class="nowrap">${h(m.loginMode)}</td>
            <td class="nowrap">${h(m.projects)}</td>
            <td>
              ${m.sysRole === '管理员'
                ? `<span class="tag cobalt">全部平台治理、主数据与实例权限</span>`
                : `<div style="display:flex;gap:6px;flex-wrap:wrap">
                    ${ALL_GRANTS.map(g => {
                      const has = m.grants.includes(g);
                      return `<button type="button" class="grantChip ${has ? 'on' : ''}" onclick="toggleMemberGrant('${m.id}', '${g}')">${has ? ico('Check', 11) : ''}${g}</button>`;
                    }).join('')}
                  </div>`}
            </td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}
