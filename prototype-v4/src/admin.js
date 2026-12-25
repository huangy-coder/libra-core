// Libra Architectural Metrology — Admin Console (Day-0 Fresh Boot + 10-Module Multi-Project Governance)

const ADMIN_GROUPS = [
  {
    label: '项目与供货管理',
    items: [
      { id: 'projects', label: '项目管理', icon: 'HardHat', count: state => state.projects.length },
      { id: 'materials', label: '物料管理', icon: 'Box', count: state => state.materials.length },
      { id: 'suppliers', label: '供应商管理', icon: 'Building2', count: state => state.suppliers.length },
      { id: 'contracts', label: '供货合同', icon: 'FileCheck2', count: state => state.contracts.length },
      { id: 'settlement', label: '供应侧结算', icon: 'ReceiptText', count: state => state.settlements.length }
    ]
  },
  {
    label: '平台编排',
    items: [
      { id: 'templates', label: '业务模板', icon: 'Layers3', count: state => Object.keys(state.templates).length },
      { id: 'studio', label: '模板工作室', icon: 'Workflow', count: () => '3 引擎' },
      { id: 'plugins', label: '能力插件中心', icon: 'Blocks', count: () => listInstalledPlugins().length }
    ]
  },
  {
    label: '设施与权限',
    items: [
      { id: 'gateways', label: '网关管理', icon: 'RadioTower', count: state => state.gateways.length },
      { id: 'members', label: '成员授权', icon: 'Users', count: state => state.members.length }
    ]
  }
];

function renderProjectOptions(selectedId) {
  return state.projects.map(p => `<option value="${p.id}" ${p.id === selectedId ? 'selected' : ''}>${h(p.name)}</option>`).join('');
}

function renderLedgerProjectFilter() {
  return `<label class="projSwitcher">
    ${ico('HardHat', 14)}
    <select aria-label="按工程项目筛选" onchange="setAdminProjectScope(this.value)">
      <option value="all" ${state.adminProjectScope === 'all' ? 'selected' : ''}>全部项目</option>
      ${renderProjectOptions(state.adminProjectScope)}
    </select>
  </label>`;
}

function renderLedgerEmpty(iconName, title, desc, actionsHtml = '') {
  return `<section class="ledgerEmpty">
    <span class="ledgerEmptyIcon">${ico(iconName, 26)}</span>
    <h2>${h(title)}</h2>
    <p>${desc}</p>
    ${actionsHtml ? `<div class="ledgerEmptyActions">${actionsHtml}</div>` : ''}
  </section>`;
}

function getDay0Checklist() {
  const publishedCount = getPublishedTemplates().length;
  const hasMasterData = state.materials.length > 0 && state.suppliers.length > 0;
  const configured = state.projects.filter(p => getProjectBoundTemplateCount(p.id) > 0);
  const projectToConfigure = state.projects.find(p => !configured.includes(p)) || getActiveProject();
  const authorized = state.members.filter(m => m.sysRole !== '管理员' &&
    state.projects.some(p => m.projectIds.includes(p.id) || m.projectIds.includes('ALL')));
  const hasCompletedReceipt = state.receipts.some(r => r.lockedQty != null) && state.settlements.length > 0;
  return [
    {
      done: publishedCount > 0,
      title: '编排并发布公司业务模板',
      desc: publishedCount ? `公司模板库已发布 ${publishedCount} 个模板` : '无需先建项目，可直接从空白画布编排',
      act: "setAdminTab('templates')",
      cta: publishedCount ? '去查看' : '去编排'
    },
    {
      done: hasMasterData,
      title: '录入物料与准入供应商',
      desc: `物料 ${state.materials.length} 种 · 供应商 ${state.suppliers.length} 家`,
      act: state.materials.length === 0 ? "setAdminTab('materials')" : "setAdminTab('suppliers')",
      cta: hasMasterData ? '去查看' : (state.materials.length === 0 ? '录物料' : '录供应商')
    },
    {
      done: configured.length > 0,
      title: '创建工程项目并选用模板',
      desc: state.projects.length ? `${configured.length} / ${state.projects.length} 个项目已选用模板` : '按收货方式选用已发布的公司模板',
      act: projectToConfigure ? `setAdminTab('templates','${projectToConfigure.id}')` : 'openAddProjectModal()',
      cta: state.projects.length ? '配模板' : '新建项目'
    },
    {
      done: authorized.length > 0,
      title: '新增现场成员并授权项目',
      desc: authorized.length ? `已为 ${authorized.length} 名现场成员授权项目` : '配置项目范围与收货、审批等权限',
      act: "setAdminTab('members')",
      cta: '去配置'
    },
    {
      done: state.contracts.length > 0,
      title: '登记项目供货合同',
      desc: state.contracts.length ? `生效合同 ${state.contracts.length} 份` : '为项目设定供货单价、总控量与容差',
      act: "setAdminTab('contracts')",
      cta: '去登记'
    },
    {
      done: state.gateways.some(gw => getGatewayDevices(gw.id).length > 0),
      title: '注册网关与挂载设备',
      desc: state.gateways.length ? `已注册 ${state.gateways.length} 台网关 · ${state.devices.length} 台设备` : '接入地磅/车牌/监控（或直接跑无网关移动模式）',
      act: "setAdminTab('gateways')",
      cta: '去注册'
    },
    {
      done: hasCompletedReceipt,
      title: '验证现场收货与结算',
      desc: hasCompletedReceipt ? `已锁量闭环并生成 ${state.settlements.length} 份结算草稿` : '切至物料员端建单、收货锁量并核验结算归集',
      act: "enterRole('clerk')",
      cta: '进入物料员端'
    }
  ];
}

function renderOnboardingCard() {
  if (state.onboardingDismissed) return '';
  const items = getDay0Checklist();
  const doneCount = items.filter(i => i.done).length;
  const pct = Math.round(doneCount / items.length * 100);
  return `<section class="day0Guide" data-section="day0-onboarding" aria-label="从零启用初始化指引">
    <div class="day0Head">
      <div>
        <div class="day0TitleRow">
          <span class="tag cobalt">首次启动 · 从 0 验证指引</span>
          <strong>初始化进度 ${doneCount} / ${items.length}</strong>
        </div>
        <p>先在公司模板库发布业务模板，再由项目按收货方式选用。完成现场收货后，可在供应侧结算中核对锁定数量。</p>
      </div>
      <button type="button" class="btn sm ghost" onclick="dismissOnboarding()">收起指引</button>
    </div>
    <div class="progTrack" style="height:5px;margin:12px 0 14px"><div class="progFill ${doneCount === items.length ? 'done' : ''}" style="width:${pct}%"></div></div>
    <ol class="day0Steps">
      ${items.map((item, idx) => `
        <li class="day0Step ${item.done ? 'done' : ''}">
          <span class="day0StepIdx">${item.done ? ico('Check', 13) : idx + 1}</span>
          <div class="day0StepBody">
            <b>${h(item.title)}</b>
            <span>${h(item.desc)}</span>
          </div>
          <button type="button" class="cellLink nowrap" onclick="${item.act}">${h(item.cta)}</button>
        </li>`).join('')}
    </ol>
  </section>`;
}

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
                  <span class="railCount">${item.count(state)}</span>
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
          <strong>${h(current.label)}</strong>
          <span class="barDivider"></span>
          <button type="button" class="companyPill" onclick="openCompanySettingsModal()" title="点击配置企业实例名称与身份源">
            ${ico('Building2', 13)}
            <span>${h(state.companyName)}</span>
            ${state.companyInitialized ? '' : '<em class="setupDot">点击命名</em>'}
          </button>
        </div>
        <div class="barRight">
          <span class="barMeta">${h(state.userName)}</span>
          <span class="tag cobalt">${state.userSysRole === '管理员' ? '公司管理员' : h(state.userSysRole)}</span>
        </div>
      </header>

      <main class="adminContent ${isStudio ? 'studioFluid' : ''} ${isStudioRoute ? 'studioRoot' : ''} stageIn">${renderAdminModule()}</main>
    </div>
  </div>`;
}

function renderAdminModule() {
  switch (state.adminTab) {
    case 'projects': return renderAdminProjects();
    case 'contracts': return renderAdminContracts();
    case 'suppliers': return renderAdminSuppliers();
    case 'materials': return renderAdminMaterials();
    case 'templates': return templatesCatalogPage();
    case 'studio': return studioPage();
    case 'plugins': return pluginCenterPage();
    case 'settlement': return renderAdminSettlement();
    case 'gateways': return renderAdminGateways();
    case 'members': return renderAdminMembers();
    default: return renderAdminProjects();
  }
}

// 0. Projects Management (Multi-Project Master Data, Geofence, Gateway, Alarm Policy & Isolation)
function renderAdminProjects() {
  const q = state.adminSearch.trim().toLowerCase();
  const rows = state.projects.filter(p => {
    if (state.projectStatusFilter !== 'all' && p.status !== state.projectStatusFilter) return false;
    if (!q) return true;
    return (p.code + p.name + p.region + p.address + p.manager + p.station).toLowerCase().includes(q);
  });

  const activeCount = state.projects.filter(p => p.status === 'active').length;
  const pilotCount = state.projects.filter(p => p.status === 'pilot').length;
  const totalStations = state.devices.filter(d => d.type === '称重仪表' && d.status === '在线').length;
  const totalActiveCars = state.receipts.filter(r => !isReceiptDone(r)).length;

  return `
    <div class="pageHead">
      <div>
        <h1>项目管理</h1>
        <p>各项目按收货方式选用公司业务模板，独立管理合同、要货订单、结算与现场网关。</p>
      </div>
      <div class="gwActions">
        ${state.onboardingDismissed ? `<button type="button" class="btn" onclick="reopenOnboarding()">${ico('ListChecks', 15)}展开从 0 指引</button>` : ''}
        <button type="button" class="btn primary" onclick="openAddProjectModal()">${ico('Plus', 15)}新建工程项目</button>
      </div>
    </div>

    ${renderOnboardingCard()}

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>集团纳入项目总数</span><strong>${state.projects.length}<small>个</small></strong></div>
      <div class="ledgerMetric"><span>在建运行项目</span><strong>${activeCount}<small>个</small></strong></div>
      <div class="ledgerMetric"><span>试点联调项目</span><strong>${pilotCount}<small>个</small></strong></div>
      <div class="ledgerMetric"><span>在线地磅 / 在场车辆</span><strong>${totalStations}<small>座 / ${totalActiveCars} 辆</small></strong></div>
    </div>

    ${!state.projects.length ? renderLedgerEmpty(
      'HardHat',
      '当前实例尚未创建任何工程项目',
      '可先发布公司业务模板，再在新建项目时选用。项目创建后也可随时通过「配模板」调整。',
      `<button type="button" class="btn primary" onclick="openAddProjectModal()">${ico('Plus', 15)}新建首个工程项目</button>`
    ) : `
    <div class="toolbarRow">
      <div class="filterPills">
        <button type="button" class="${state.projectStatusFilter === 'all' ? 'on' : ''}" onclick="setProjectStatusFilter('all')">全部 (${state.projects.length})</button>
        <button type="button" class="${state.projectStatusFilter === 'active' ? 'on' : ''}" onclick="setProjectStatusFilter('active')">在建运行 (${activeCount})</button>
        <button type="button" class="${state.projectStatusFilter === 'pilot' ? 'on' : ''}" onclick="setProjectStatusFilter('pilot')">试点联调 (${pilotCount})</button>
        <button type="button" class="${state.projectStatusFilter === 'archived' ? 'on' : ''}" onclick="setProjectStatusFilter('archived')">已归档 (${state.projects.filter(p => p.status === 'archived').length})</button>
      </div>
      <label class="searchBox">
        ${ico('Search', 14)}
        <input value="${h(state.adminSearch)}" oninput="setAdminSearch(this.value)" placeholder="搜索项目编码、名称、区域或负责人">
      </label>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>项目编码与名称</th>
            <th>负责人与围栏</th>
            <th>主磅房与告警策略</th>
            <th>项目台账与已选模板</th>
            <th>上线状态</th>
            <th>快捷操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(p => {
            const ctrs = getProjectContracts(p.id);
            const ords = getProjectOrders(p.id);
            const activeCars = getActiveReceipts(p.id);
            const gws = getProjectGateways(p.id);
            const devs = getProjectDevices(p.id);
            const membersCount = getProjectMemberCount(p.id);
            const tplCount = getProjectBoundTemplateCount(p.id);
            const stMeta = PROJECT_STATUS_META[p.status] || { label: p.status, tag: '' };
            const primaryGw = gws[0];

            return `<tr data-project-id="${p.id}">
              <td>
                <div class="mono nowrap" style="color:var(--cobalt);font-weight:600">${h(p.code)}</div>
                <div class="cellPrimary" style="margin-top:2px">${h(p.name)}</div>
                <div class="cellSub">${ico('MapPin', 11)} ${h(p.address)}</div>
              </td>
              <td>
                <div class="nowrap">负责人：<b>${h(p.manager)}</b><span style="color:var(--muted);margin-left:6px">审批 ${h(p.approver)}</span></div>
                <div class="cellSub">围栏半径 ${p.radiusM}m · ${h(p.region)}</div>
              </td>
              <td>
                <div class="cellPrimary nowrap">${h(primaryGw ? primaryGw.station : '未配置物理网关')}</div>
                <div style="display:flex;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap">
                  <span class="tag ${p.alarmPolicy === 'record' ? 'sage' : 'brass'}">${p.alarmPolicy === 'record' ? '告警仅留证放行' : '告警阻断转审批'}</span>
                  <span class="cellSub mono">${primaryGw ? h(primaryGw.id) + ' (Rust)' : '支持移动态收货'}</span>
                </div>
              </td>
              <td class="nowrap">
                <div class="projStatChips">
                  <span><b>${ctrs.length}</b> 合同</span>
                  <span><b>${ords.length}</b> 订单</span>
                  <span><b>${activeCars.length}</b> 在场车</span>
                  <span data-bound-templates="${tplCount}"><b>${tplCount}</b> 已选模板</span>
                </div>
                <div class="cellSub">${gws.length} 网关 · ${devs.length} 设备 · ${membersCount} 成员</div>
              </td>
              <td class="nowrap">
                <span class="tag ${stMeta.tag}">${stMeta.label}</span>
                <div class="cellSub">创建 ${h(p.onlineDate)}</div>
              </td>
              <td class="nowrap">
                <div class="projActGrid">
                  <button type="button" class="cellLink" onclick="enterProjectContext('${p.id}', 'contracts')">合同台账</button>
                  <button type="button" class="cellLink" onclick="enterProjectContext('${p.id}', 'templates')">配模板</button>
                  <button type="button" class="cellLink" onclick="enterProjectContext('${p.id}', 'clerk')">物料员端</button>
                  <button type="button" class="cellLink" style="color:var(--inkSub)" onclick="openEditProjectModal('${p.id}')">配置</button>
                </div>
              </td>
            </tr>`;
          }).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:32px">没有匹配的工程项目</td></tr>`}
        </tbody>
      </table>
    </div>`}`;
}

// 1. Supply Contracts (Project-Scoped!)
function renderAdminContracts() {
  const scope = state.adminProjectScope;
  const scopedContracts = getProjectContracts(scope);
  const q = state.adminSearch.trim().toLowerCase();
  const rows = scopedContracts.filter(c => {
    if (!q) return true;
    const sup = getSupplier(c.supplierId);
    const mat = getMaterial(c.materialId);
    const prj = getProject(c.projectId);
    return (c.id + c.name + (sup?.name || '') + (mat?.name || '') + (prj?.name || '')).toLowerCase().includes(q);
  });

  const activeCount = scopedContracts.filter(c => c.status === 'active').length;
  const totalValue = scopedContracts.reduce((acc, c) => acc + c.totalQuota * c.unitPrice, 0);
  const usedValue = scopedContracts.reduce((acc, c) => acc + c.usedQuota * c.unitPrice, 0);
  const linkedOrders = getProjectOrders(scope).length;

  const hasProjects = state.projects.some(p => p.status !== 'archived');
  const hasSuppliers = state.suppliers.some(s => s.status === 'active');
  const hasMaterials = state.materials.some(m => m.status === 'active');
  const missingActions = [];
  if (!hasProjects) missingActions.push(`<button type="button" class="btn" onclick="setAdminTab('projects')">${ico('HardHat', 14)}前往新建项目</button>`);
  if (!hasMaterials) missingActions.push(`<button type="button" class="btn" onclick="setAdminTab('materials')">${ico('Box', 14)}前往新增物料</button>`);
  if (!hasSuppliers) missingActions.push(`<button type="button" class="btn" onclick="setAdminTab('suppliers')">${ico('Building2', 14)}前往新增供应商</button>`);
  const ready = hasProjects && hasSuppliers && hasMaterials;

  return `
    <div class="pageHead">
      <div>
        <h1>供货合同</h1>
        <p>按工程项目管控供应商、物料单价、总控量与容差约定。生效合同直接作为所属项目物料员端创建要货订单的额度来源。</p>
      </div>
      <button type="button" class="btn primary" onclick="openAddContractModal()">${ico('Plus', 15)}登记供货合同</button>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>履约中供货合同</span><strong>${activeCount}<small>份</small></strong></div>
      <div class="ledgerMetric"><span>合同总控额</span><strong>${fmt(totalValue / 10000, 1)}<small>万元</small></strong></div>
      <div class="ledgerMetric"><span>累计已履约金额</span><strong>${fmt(usedValue / 10000, 1)}<small>万元</small></strong></div>
      <div class="ledgerMetric"><span>下游关联要货订单</span><strong>${linkedOrders}<small>笔</small></strong></div>
    </div>

    ${!state.contracts.length ? renderLedgerEmpty(
      'FileCheck2',
      '尚未登记任何供货合同',
      ready
        ? '项目、物料与供应商均已就绪，点击下方按钮登记首份供货合同，即可作为现场要货订单的额度依据。'
        : '登记供货合同前，请先完成基础主数据准备（工程项目、启用物料与准入供应商）。',
      ready
        ? `<button type="button" class="btn primary" onclick="openAddContractModal()">${ico('Plus', 15)}登记首份供货合同</button>`
        : missingActions.join('')
    ) : `
    <div class="toolbarRow ledgerFilters">
      ${renderLedgerProjectFilter()}
      <label class="searchBox">
        ${ico('Search', 14)}
        <input value="${h(state.adminSearch)}" oninput="setAdminSearch(this.value)" placeholder="搜索合同编号、项目、供应商或物料">
      </label>
      <span class="barMeta">共 ${rows.length} 份合同</span>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>合同编号与名称</th>
            <th>归属项目</th>
            <th>签约供应商</th>
            <th>约定物料与单价</th>
            <th style="min-width:205px">合同履约进度</th>
            <th>容差与效期</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(c => {
            const prj = getProject(c.projectId);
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
              <td class="nowrap">
                <button type="button" class="tag" onclick="setAdminProjectScope('${prj.id}')" title="筛选该项目的合同">${h(prj.shortName)}</button>
                <div class="cellSub mono">${h(prj.code)}</div>
              </td>
              <td>
                <div class="cellPrimary nowrap">${h(sup.shortName)}</div>
                <div class="cellSub nowrap">${h(sup.contact)} ${h(sup.phone)}</div>
              </td>
              <td>
                <div class="cellPrimary nowrap">${h(mat.name)}</div>
                <div class="cellSub nowrap">${fmtMoney(c.unitPrice)} / ${h(mat.unit)}</div>
              </td>
              <td>
                <div class="progWrap">
                  <div class="progNumbers">
                    <strong>${fmt(c.usedQuota, mat.precision)} / ${fmt(c.totalQuota, mat.precision)} ${h(mat.unit)}</strong>
                    <span style="color:var(--muted)">${pct.toFixed(0)}%</span>
                  </div>
                  <div class="progTrack"><div class="progFill" style="width:${pct.toFixed(1)}%"></div></div>
                  <div class="cellSub">剩余可下单额度 ${fmt(rem, mat.precision)} ${h(mat.unit)}</div>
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
          }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:32px">没有符合筛选条件的供货合同</td></tr>`}
        </tbody>
      </table>
    </div>`}`;
}

// 2. Suppliers (Company-wide registry, shows cross-project service coverage)
function renderAdminSuppliers() {
  const q = state.adminSearch.trim().toLowerCase();
  const rows = state.suppliers.filter(s => {
    if (!q) return true;
    return (s.id + s.name + s.creditCode + s.contact + s.categories.join(' ')).toLowerCase().includes(q);
  });

  const activeSups = state.suppliers.filter(s => s.status === 'active').length;
  const frozenSups = state.suppliers.length - activeSups;
  const avgDev = state.suppliers.length
    ? (state.suppliers.reduce((a, b) => a + b.deviationRate, 0) / state.suppliers.length).toFixed(2)
    : null;

  return `
    <div class="pageHead">
      <div>
        <h1>供应商管理</h1>
        <p>集团统一管理供应侧准入档案、信用资质与历史过磅偏差率，准入后可供全部在建项目签订供货合同。</p>
      </div>
      <button type="button" class="btn primary" onclick="openAddSupplierModal()">${ico('Plus', 15)}新增准入供应商</button>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>准入供应商总数</span><strong>${state.suppliers.length}<small>家</small></strong></div>
      <div class="ledgerMetric"><span>正常合作供应商</span><strong>${activeSups}<small>家</small></strong></div>
      <div class="ledgerMetric"><span>已冻结暂停</span><strong>${frozenSups}<small>家</small></strong></div>
      <div class="ledgerMetric"><span>平均称重偏差率</span><strong>${avgDev !== null ? `${avgDev}<small>%</small>` : '—'}</strong></div>
    </div>

    ${!state.suppliers.length ? renderLedgerEmpty(
      'Building2',
      '尚未录入准入供应商',
      '请先新增企业准入的建材供应商档案，随后可在任意工程项目下签订供货合同。',
      `<button type="button" class="btn primary" onclick="openAddSupplierModal()">${ico('Plus', 15)}新增首家供应商</button>`
    ) : `
    <div class="toolbarRow">
      <div style="font-size:13px;color:var(--muted)">按近 90 天全部项目实测过磅净重与随车送货单差额自动统计偏差率。</div>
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
            <th>服务项目与合同</th>
            <th>历史称重偏差</th>
            <th>合作评级</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(s => {
            const ctrCount = getSupplierContractCount(s.id);
            const prjCount = getSupplierProjectCount(s.id);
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
              <td class="nowrap">
                <div><strong class="num" style="font-size:15px">${prjCount}</strong> 个项目</div>
                <div class="cellSub">${ctrCount} 份供货合同</div>
              </td>
              <td class="nowrap"><span class="num" style="font-weight:600;color:${s.deviationRate > 1.8 ? 'var(--rust)' : 'var(--ink)'}">±${s.deviationRate.toFixed(2)}%</span></td>
              <td class="nowrap"><span class="tag ${s.rating === 'A 级' ? 'cobalt' : s.rating === 'B 级' ? '' : 'brass'}">${h(s.rating)}</span></td>
              <td class="nowrap"><span class="tag ${s.status === 'active' ? 'sage' : 'rust'}">${s.status === 'active' ? '正常合作' : '已冻结'}</span></td>
              <td class="nowrap">
                <button type="button" class="cellLink" onclick="toggleSupplierStatus('${s.id}')">${s.status === 'active' ? '冻结准入' : '恢复合作'}</button>
              </td>
            </tr>`;
          }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:32px">没有匹配的供应商</td></tr>`}
        </tbody>
      </table>
    </div>`}`;
}

// 3. Company-wide material master data
function renderAdminMaterials() {
  const { materials } = state;
  const q = state.adminSearch.trim().toLowerCase();
  const rows = materials.filter(m => {
    if (!q) return true;
    return (m.code + m.name + m.category + m.spec).toLowerCase().includes(q);
  });

  const activeMats = materials.filter(m => m.status === 'active').length;
  const categories = new Set(materials.map(m => m.category)).size;
  const calcModes = new Set(materials.map(m => m.calcMode)).size;

  return `
    <div class="pageHead">
      <div>
        <h1>物料管理</h1>
        <p>集团统一维护物料编码、规格标准、主计价单位、换算基准与默认容差。业务模板按收货方式独立配置，不与物料绑定。</p>
      </div>
      <button type="button" class="btn primary" onclick="openAddMaterialModal()">${ico('Plus', 15)}新增物料</button>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>主数据物料总数</span><strong>${materials.length}<small>种</small></strong></div>
      <div class="ledgerMetric"><span>启用中物料</span><strong>${activeMats}<small>种</small></strong></div>
      <div class="ledgerMetric"><span>涵盖物料品类</span><strong>${categories}<small>类</small></strong></div>
      <div class="ledgerMetric"><span>计量换算口径</span><strong>${calcModes}<small>种</small></strong></div>
    </div>

    ${!materials.length ? renderLedgerEmpty(
      'Box',
      '尚未建立物料主数据目录',
      '物料主数据仅定义规格、主计价单位、换算基准与默认容差，与收货业务模板彻底解耦。',
      `<button type="button" class="btn primary" onclick="openAddMaterialModal()">${ico('Plus', 15)}新增首个物料</button>`
    ) : `
    <div class="toolbarRow">
      <span class="barMeta">物料主数据按公司级共享，仅维护规格与计量基准，不绑定具体收货业务模板。</span>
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
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(m => `
            <tr>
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
              <td class="nowrap"><span class="tag ${m.status === 'active' ? 'sage' : ''}">${m.status === 'active' ? '已启用' : '已停用'}</span></td>
              <td class="nowrap">
                <button type="button" class="cellLink" onclick="toggleMaterialStatus('${m.id}')">${m.status === 'active' ? '停用' : '启用'}</button>
              </td>
            </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:32px">没有匹配的物料</td></tr>`}
        </tbody>
      </table>
    </div>`}`;
}

// 4. Supply-Side Settlement (Project-Scoped!)
function renderAdminSettlement() {
  const scope = state.adminProjectScope;
  const bills = getProjectSettlements(scope);
  const totalAmount = bills.reduce((sum, b) => sum + b.lockedQty * b.unitPrice + b.adjust, 0);
  const totalAdjust = bills.reduce((sum, b) => sum + b.adjust, 0);
  const approved = bills.filter(b => b.status === '已审核').length;
  const periodLabel = `${TODAY.slice(0, 4)} 年 ${Number(TODAY.slice(5, 7))} 月结算周期`;

  return `
    <div class="pageHead">
      <div>
        <h1>供应侧结算</h1>
        <p>按项目、供应商与合同汇总物料员端锁定的确定量。确定量只读不可篡改，仅允许记录带审批原因的商务调整。</p>
      </div>
    </div>

    <div class="ledgerMetrics">
      <div class="ledgerMetric"><span>本期结算单总数</span><strong>${bills.length}<small>份</small></strong></div>
      <div class="ledgerMetric"><span>本期应付总额</span><strong>${fmt(totalAmount / 10000, 2)}<small>万元</small></strong></div>
      <div class="ledgerMetric"><span>累计商务调减</span><strong>${fmtMoney(totalAdjust)}</strong></div>
      <div class="ledgerMetric"><span>已完成审核</span><strong>${approved}<small>份</small></strong></div>
    </div>

    ${!state.settlements.length ? renderLedgerEmpty(
      'ReceiptText',
      '本期尚无供应侧结算草稿',
      '当物料员端完成现场收货并锁定确定量后，系统将自动按项目、供应商与供货合同归集生成只读确定量结算草稿。',
      state.projects.length ? `<button type="button" class="btn primary" onclick="enterRole('clerk')">${ico('Scale', 15)}前往物料员端收货</button>` : `<button type="button" class="btn primary" onclick="setAdminTab('projects')">${ico('HardHat', 15)}先创建工程项目</button>`
    ) : `
    <div class="toolbarRow">
      ${renderLedgerProjectFilter()}
      <span class="barMeta">${periodLabel}</span>
    </div>

    <div class="tableShell">
      <table class="ledgerTable settlementTable">
        <thead>
          <tr>
            <th>结算单号与合同</th>
            <th>归属项目</th>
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
          ${bills.map(b => {
            const prj = getProject(b.projectId);
            const sup = getSupplier(b.supplierId);
            const mat = getMaterial(b.materialId);
            const amount = b.lockedQty * b.unitPrice + b.adjust;
            return `<tr>
              <td class="nowrap">
                <div class="mono" style="color:var(--cobalt);font-weight:600">${b.id}</div>
                <div class="cellSub">合同 ${b.contractId}，归集 ${b.receiptCount} 车</div>
              </td>
              <td class="nowrap">
                <button type="button" class="tag" onclick="setAdminProjectScope('${prj.id}')" title="筛选该项目的结算单">${h(prj.shortName)}</button>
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
          }).join('') || `<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:32px">没有符合筛选条件的结算单</td></tr>`}
        </tbody>
      </table>
    </div>`}`;
}

// 5. Project gateways and their mounted devices
function renderGatewayCapability(caps, key, label = '') {
  const status = caps[key];
  const [text, tone] = {
    ONLINE: [key === 'CAMERA' ? `${caps.cameraChannels}路在线` : '在线', 'sage'],
    UNCONFIGURED: ['未配置', 'muted'],
    OFFLINE: ['离线故障', 'rust']
  }[status];
  return `<span class="tag ${tone}" data-capability="${key}" data-cap-state="${status}">${label ? h(label) + ' ' : ''}${text}</span>`;
}

function renderGatewayDevices(gw, devices) {
  if (!devices.length) return '<p class="gwEmpty">尚未挂载设备，可使用上方「挂载设备」接入地磅、车牌识别或监控枪机。</p>';
  return `<table class="ledgerTable gwDeviceTable" aria-label="${h(gw.name)}下挂设备">
    <thead>
      <tr>
        <th>设备编号与名称</th><th>设备类型</th><th>接入协议与地址</th><th>状态</th><th>最新观测数据</th><th>操作</th>
      </tr>
    </thead>
    <tbody>
      ${devices.map(d => `<tr data-device-id="${d.id}">
        <td><div class="mono">${h(d.id)}</div><div class="cellPrimary">${h(d.name)}</div></td>
        <td data-label="设备类型">${h(d.type)}</td>
        <td data-label="接入协议与地址"><span class="gwProtocol">${h(d.protocol)}</span> <span class="mono">${h(d.endpoint)}</span></td>
        <td data-label="状态"><span class="tag ${d.status === '在线' ? 'sage' : d.status === '待联调' ? 'brass' : 'rust'}">${h(d.status)}</span></td>
        <td data-label="最新观测数据">${h(d.detail)}</td>
        <td data-label="操作"><button type="button" class="cellLink" data-device-fault="${d.id}" onclick="toggleDeviceFault('${d.id}')">${d.status === '在线' ? '模拟故障' : '恢复在线'}</button></td>
      </tr>`).join('')}
    </tbody>
  </table>`;
}

function renderGatewayCard({ gw, devices }) {
  const project = getProject(gw.projectId);
  const caps = getGatewayCapabilities(gw.id);
  const expanded = !state.collapsedGatewayIds[gw.id];
  const status = GATEWAY_STATUS_META[gw.status];
  return `<article class="gwCard" id="card-${gw.id}" data-gateway-id="${gw.id}">
    <header class="gwHead">
      <div class="gwCardTop">
        <div class="gwIdentity">
          <span class="gwCode mono">${ico('RadioTower', 17)}${h(gw.id)}</span>
          <h2>${h(gw.name)}</h2>
          <span class="tag" title="${h(project?.name || '')}">${h(project?.shortName || gw.projectId)}</span>
          <span class="tag ${status.tag}"><i class="liveDot"></i>${status.label}</span>
        </div>
        <div class="gwActions">
          <button type="button" class="btn sm" onclick="pingSingleGateway('${gw.id}')">${ico('Activity', 14)}心跳自检</button>
          <button type="button" class="btn sm" onclick="toggleGatewayOnline('${gw.id}')">${gw.status === 'offline' ? '恢复在线' : '模拟断网'}</button>
          <button type="button" class="btn sm" onclick="openAddDeviceModal('${gw.id}')">${ico('Plus', 14)}挂载设备</button>
          <button type="button" class="btn sm ghost gwToggle" id="toggle-${gw.id}" aria-expanded="${expanded}" aria-controls="devices-${gw.id}" onclick="toggleGatewayExpand('${gw.id}')">
            ${expanded ? '收起' : '展开'}设备 (${devices.length})${ico('ChevronDown', 14)}
          </button>
        </div>
      </div>
      <dl class="gwTelemetry">
        <div><dt>地址</dt><dd class="mono" title="${h(gw.tlsMode)}">${h(gw.host)} ${ico('ShieldCheck', 13)}</dd></div>
        <div><dt>心跳延迟</dt><dd>${gw.status === 'offline' ? '—' : gw.latencyMs + 'ms'}</dd></div>
        <div><dt>连续在线</dt><dd>${gw.uptimeDays} 天</dd></div>
        <div><dt>离线队列</dt><dd>${gw.offlineQueue} 条</dd></div>
        <div><dt>版本</dt><dd class="mono">${h(gw.version)}</dd></div>
        <div><dt>最近心跳</dt><dd>${h(gw.lastHeartbeat)}</dd></div>
      </dl>
      <div class="gwCaps" role="group" aria-label="硬件能力画像" data-gateway-caps="${gw.id}">
        ${renderGatewayCapability(caps, 'SCALE', '地磅 SCALE')}
        ${renderGatewayCapability(caps, 'LPR', '车牌 LPR')}
        ${renderGatewayCapability(caps, 'CAMERA', '监控 CAM')}
        ${renderGatewayCapability(caps, 'BARRIER', '道闸 BARRIER')}
      </div>
    </header>
    <div id="devices-${gw.id}" ${expanded ? '' : 'hidden'}>${expanded ? renderGatewayDevices(gw, devices) : ''}</div>
  </article>`;
}

function renderAdminGateways() {
  const gateways = getProjectGateways(state.adminProjectScope);
  const devices = getProjectDevices(state.adminProjectScope);
  const connected = gateways.filter(gw => gw.status === 'online' || gw.status === 'pilot').length;
  const onlineDevices = devices.filter(d => d.status === '在线').length;
  const onlineRate = devices.length ? (onlineDevices / devices.length * 100).toFixed(1) + '%' : '—';
  const matches = status => status === 'all' ? gateways : gateways.filter(gw => gw.status === status);
  const visible = matches(state.gatewayStatusFilter).map(gw => ({ gw, devices: getGatewayDevices(gw.id) }));
  const visibleDeviceCount = visible.reduce((sum, card) => sum + card.devices.length, 0);
  const filters = { all: { label: '全部' }, ...GATEWAY_STATUS_META };

  return `
    <div class="pageHead gwPageHead">
      <div>
        <h1>网关管理</h1>
        <p>统筹各工程项目 Rust 边缘称重网关的三态能力画像（ONLINE / UNCONFIGURED / OFFLINE），以及下挂地磅、车牌识别、监控与执法终端状态。</p>
      </div>
      <div class="gwActions">
        <button type="button" class="btn" onclick="openAddGatewayModal()">${ico('Plus', 15)}注册网关</button>
        <button type="button" class="btn" onclick="openAddDeviceModal()">${ico('Plus', 15)}挂载设备</button>
        <button type="button" class="btn primary" onclick="pingAllGateways()">${ico('Activity', 15)}全网心跳巡检</button>
      </div>
    </div>

    <div class="ledgerMetrics gwMetrics">
      <div class="ledgerMetric"><span>纳管项目网关</span><strong>${gateways.length}<small>台</small></strong></div>
      <div class="ledgerMetric"><span>在线连接网关</span><strong>${connected}<small> / ${gateways.length} 台</small></strong></div>
      <div class="ledgerMetric"><span>下挂现场设备</span><strong>${devices.length}<small>台</small></strong></div>
      <div class="ledgerMetric"><span>设备在线率</span><strong>${onlineRate}</strong></div>
    </div>

    ${!state.projects.length ? renderLedgerEmpty(
      'RadioTower',
      '请先创建工程项目再注册现场网关',
      '边缘网关归属于具体工程项目；如仅验证非称重收货，也可在不配置物理网关的情况下以移动现场模式运行。',
      `<button type="button" class="btn primary" onclick="setAdminTab('projects')">${ico('HardHat', 15)}前往项目管理</button>`
    ) : !state.gateways.length ? renderLedgerEmpty(
      'RadioTower',
      '尚未注册现场边缘网关',
      '注册 Rust 边缘网关并按现场实况挂载地磅、车牌识别与监控枪机，即可实时生成网关三态能力画像并验证模板自动降级与故障拦截。',
      `<button type="button" class="btn primary" onclick="openAddGatewayModal()">${ico('Plus', 15)}注册首台边缘网关</button>`
    ) : `
    <div class="toolbarRow ledgerFilters gwFilters">
      ${renderLedgerProjectFilter()}
      <div class="filterPills" role="group" aria-label="网关连接状态">
        ${Object.entries(filters).map(([key, meta]) => `
          <button type="button" class="${state.gatewayStatusFilter === key ? 'on' : ''}" aria-pressed="${state.gatewayStatusFilter === key}"
            onclick="setGatewayStatusFilter('${key}')">${meta.label} (${matches(key).length})</button>`).join('')}
      </div>
      <span class="barMeta">共 ${visible.length} 台网关 · ${visibleDeviceCount} 台设备</span>
    </div>
    <div class="gwList">
      ${visible.map(renderGatewayCard).join('') || '<p class="gwEmpty">没有符合筛选条件的网关</p>'}
    </div>`}`;
}

// 6. Members & Direct Grants (Interactive Project Scope Grants + Functional Grants!)
function renderAdminMembers() {
  return `
    <div class="pageHead">
      <div>
        <h1>成员授权</h1>
        <p>平台仅保留管理员与成员两级系统身份，直接按具体成员点选授予<strong>项目范围权限</strong>与<strong>业务功能权限</strong>；新增成员后可立即使用其账号登录验证。</p>
      </div>
      <div class="gwActions">
        <span class="tag">独立实例：${h(state.companyName)}</span>
        <button type="button" class="btn primary" onclick="openAddMemberModal()">${ico('Plus', 15)}新增成员</button>
      </div>
    </div>

    <div class="tableShell">
      <table class="ledgerTable">
        <thead>
          <tr>
            <th>姓名与账号</th>
            <th>系统身份</th>
            <th>登录方式</th>
            <th style="min-width:230px">授权项目范围（点击即时切换）</th>
            <th>功能权限（点击即时切换）</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${state.members.map(m => `<tr>
            <td class="nowrap">
              <div class="cellPrimary">${h(m.name)}</div>
              <div class="cellSub mono">${h(m.account)}</div>
            </td>
            <td class="nowrap"><span class="tag ${m.sysRole === '管理员' ? 'cobalt' : ''}">${h(m.sysRole)}</span></td>
            <td class="nowrap">${h(m.loginMode)}</td>
            <td>
              ${m.sysRole === '管理员'
                ? `<span class="tag cobalt">全部项目（含新建项目）</span>`
                : state.projects.length
                  ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
                      ${state.projects.map(p => {
                        const hasPrj = (m.projectIds || []).includes(p.id);
                        return `<button type="button" class="grantChip projChip ${hasPrj ? 'on' : ''}" onclick="toggleMemberProject('${m.id}', '${p.id}')">${hasPrj ? ico('Check', 11) : ''}${h(p.shortName)}</button>`;
                      }).join('')}
                    </div>`
                  : `<span class="cellSub">暂无项目（创建项目后可在此勾选授权）</span>`}
            </td>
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
            <td class="nowrap">
              ${m.id === 'U-01'
                ? `<span class="cellSub">初始管理员</span>`
                : m.account === state.account
                  ? `<span class="cellSub">当前登录</span>`
                  : `<button type="button" class="cellLink" style="color:var(--rust)" onclick="removeMember('${m.id}')">移除</button>`}
            </td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    ${state.members.length === 1 ? `<div class="day0InlineHint">
      ${ico('Info', 15)}
      <span>当前仅存在初始化时创建的管理员账号（<code>${h(state.members[0]?.account || 'admin')}</code>）。点击右上角「新增成员」即可添加物料员、项目负责人或审批人，并测试多账号登录与按项目权限隔离。</span>
    </div>` : ''}`;
}
