// Libra V4 — Multi-Project Supply-Chain Domain Model + Full 3-Engine Orchestration State

const RECEIPT_STEPS = ['进场称重', '卸货验收', '出场称重', '数量认定'];
const RECEIVING_MODES = [
  { id: 'weighbridge_std', label: '地磅标准过磅', kind: 'weighing', requiredCaps: ['SCALE'], desc: '重车进场称毛重、现场卸货验收、空车回磅皮重并锁定确定量', defaultTemplateKey: 'mix' },
  { id: 'weighbridge_inspect', label: '过磅加检收货', kind: 'weighing', requiredCaps: ['SCALE'], desc: '过磅流程叠加现场专项抽检与条件网关复核', defaultTemplateKey: 'inspection' },
  { id: 'weighbridge_direct', label: '地磅净重直收', kind: 'weighing', requiredCaps: ['SCALE'], desc: '双向过磅净重直算并核验随车批次吊牌或含水扣量', defaultTemplateKey: 'steel' },
  { id: 'return_outbound', label: '离场复磅退租', kind: 'weighing', requiredCaps: ['SCALE'], desc: '装车清点、电子签认、离场复磅并签发电子出门条', defaultTemplateKey: 'return' },
  { id: 'manual_count', label: '非称重 · 人工点数验收', kind: 'non_weighing', requiredCaps: [], desc: '现场点数核单，按单件理重折算并双签确认', defaultTemplateKey: 'mobile_count' },
  { id: 'mobile_photo', label: '非称重 · 移动拍照直收', kind: 'non_weighing', requiredCaps: [], desc: '现场拍照、核实实收数量并签认锁量', defaultTemplateKey: 'mobile_direct' }
];
const ALL_GRANTS = ['要货下单', '过磅收货', '异常审批', '主数据管理', '合同管理', '平台编排', '供应侧结算', '设备运维'];

const PROJECT_STATUS_META = {
  active: { label: '在建运行', tag: 'sage' },
  pilot: { label: '试点联调', tag: 'cobalt' },
  archived: { label: '已竣工归档', tag: '' }
};

const GATEWAY_STATUS_META = {
  online: { label: '在线', tag: 'sage' },
  pilot: { label: '试运行', tag: 'cobalt' },
  offline: { label: '离线', tag: 'rust' }
};

const FIELD_DEVICE_PROTOCOLS = {
  '称重仪表': 'RS-485',
  '车牌识别': 'TCP / SDK',
  '监控枪机': 'RTSP',
  '执法记录仪': 'MQTT'
};

function createGateway({ id, projectId, station, host, name, hasBarrier = false, status = 'pilot', version = 'Rust v1.4.2',
  latencyMs = status === 'offline' ? null : 19, uptimeDays = 0, lastHeartbeat = status === 'offline' ? '暂无' : '刚刚' }) {
  return {
    id, projectId, station, name: name || `${station}边缘网关`, host, version, status, hasBarrier,
    latencyMs, uptimeDays, offlineQueue: 0, lastHeartbeat, tlsMode: '双向证书 mTLS'
  };
}

function createFieldDevice(gateway, { id, name, type, endpoint, status = '在线', detail }) {
  return {
    id, gatewayId: gateway.id, projectId: gateway.projectId, station: gateway.station,
    name, type, protocol: FIELD_DEVICE_PROTOCOLS[type], endpoint, status, detail
  };
}

function createProjectWorkspace(prj) {
  const siteSeed = {
    ...(prj.alarmPolicy === 'record' ? SITES[1] : SITES[0]),
    name: prj.name,
    gate: prj.station,
    terminal: prj.terminal,
    gateway: `${prj.gatewayId} (Rust)`,
    alarmPolicy: prj.alarmPolicy
  };
  const templates = createInitialTemplates(siteSeed);

  if (prj.id === 'PRJ-002' && templates.inspection) {
    const customBridge = clone(templates.inspection);
    customBridge.key = 'c50_bridge';
    customBridge.name = '高架箱梁 C50 商混收货';
    customBridge.summary = '城北高架三标专属：共用称重插件（告警仅留证放行）+ 桥面箱梁坍落度加检 + 泵管残料扣重';
    customBridge.isExample = false;
    customBridge.version = 1;
    customBridge.publishedAt = '2026-12-10 15:20';
    templates.c50_bridge = customBridge;
  } else if (prj.id === 'PRJ-003' && templates.steel) {
    const pilotSand = clone(templates.steel);
    pilotSand.key = 'pilot_sand';
    pilotSand.name = '物流园砂石地坪收货';
    pilotSand.summary = '钱塘物流园一期试点模板：净重直算吨位 + 含水率现场扣量 + 电子签认';
    pilotSand.isExample = false;
    pilotSand.version = 1;
    pilotSand.publishedAt = '2026-12-12 09:40';
    templates.pilot_sand = pilotSand;
  }

  const receivingModeTemplates = {
    weighbridge_std: 'mix',
    weighbridge_inspect: prj.id === 'PRJ-002' && templates.c50_bridge ? 'c50_bridge' : 'inspection',
    weighbridge_direct: prj.id === 'PRJ-003' && templates.pilot_sand ? 'pilot_sand' : 'steel',
    return_outbound: 'return',
    manual_count: 'mobile_count',
    mobile_photo: 'mobile_direct'
  };

  return {
    templates,
    receivingModeTemplates,
    drafts: {},
    undoMap: {},
    customOps: [],
    customFields: []
  };
}

function createInitialState() {
  const east = createGateway({
    id: 'GW-EAST-01', projectId: 'PRJ-001', station: '东门 1 号磅房', host: '127.0.0.1:7890',
    status: 'online', latencyMs: 18, uptimeDays: 41, lastHeartbeat: '2 秒前', hasBarrier: true
  });
  const east2 = createGateway({
    id: 'GW-EAST-02', projectId: 'PRJ-001', station: '西门 2 号临时磅', host: '10.20.2.10:7890',
    status: 'online', latencyMs: 21, uptimeDays: 19, lastHeartbeat: '4 秒前', hasBarrier: false
  });
  const south = createGateway({
    id: 'GW-SOUTH-02', projectId: 'PRJ-002', station: '南门 2 号磅房', host: '10.22.4.10:7890',
    status: 'online', latencyMs: 22, uptimeDays: 29, lastHeartbeat: '3 秒前', hasBarrier: true
  });
  const west = createGateway({
    id: 'GW-WEST-03', projectId: 'PRJ-003', station: '西门临时磅房', host: '10.25.1.18:7890',
    version: 'Rust v1.4.0', status: 'pilot', latencyMs: 24, uptimeDays: 17, lastHeartbeat: '5 秒前'
  });

  const projects = [
    {
      id: 'PRJ-001',
      code: 'DL-2026-BJ02',
      name: '滨江新城二期项目',
      shortName: '滨江新城二期',
      region: '杭州市滨江区',
      address: '杭州市滨江区浦沿街道滨文路 188 号',
      coords: '120.1764°E, 30.1812°N',
      radiusM: 500,
      manager: '林嘉宁',
      approver: '周明远',
      station: '东门 1 号 100t 地磅',
      stationShort: east.station,
      terminal: 'WB-01',
      gatewayId: east.id,
      alarmPolicy: 'review',
      onlineDate: '2026-09-01',
      status: 'active',
      scaleIdleKg: 36840,
      summary: '严格管控模式：设备告警阻断过磅并转异常审批，覆盖主体结构商混、钢筋与砂石大宗收货。'
    },
    {
      id: 'PRJ-002',
      code: 'DL-2026-CB03',
      name: '城北高架三标段',
      shortName: '城北高架三标',
      region: '杭州市拱墅区',
      address: '杭州市拱墅区石祥路北侧高架三标段',
      coords: '120.1489°E, 30.3358°N',
      radiusM: 800,
      manager: '周明远',
      approver: '周明远',
      station: '南门 2 号 120t 地磅',
      stationShort: south.station,
      terminal: 'WB-02',
      gatewayId: south.id,
      alarmPolicy: 'record',
      onlineDate: '2026-10-15',
      status: 'active',
      scaleIdleKg: 41260,
      summary: '高效通行模式：共用同一套称重插件，设备告警仅留证放行，桥面箱梁增设坍落度加检。'
    },
    {
      id: 'PRJ-003',
      code: 'DL-2026-QT01',
      name: '钱塘物流园一期',
      shortName: '钱塘物流园一期',
      region: '杭州市钱塘区',
      address: '杭州市钱塘区江东大道物流港 6 号地块',
      coords: '120.4821°E, 30.2895°N',
      radiusM: 600,
      manager: '陈璐',
      approver: '陈璐',
      station: '西门临时 80t 地磅',
      stationShort: west.station,
      terminal: 'WB-03',
      gatewayId: west.id,
      alarmPolicy: 'review',
      onlineDate: '2026-12-01',
      status: 'pilot',
      scaleIdleKg: 29480,
      summary: '试点联调项目：验证砂石骨料地磅直算与周材退租电子出门条核发流程。'
    }
  ];

  const projectWorkspaces = {};
  for (const p of projects) projectWorkspaces[p.id] = createProjectWorkspace(p);
  const initWs = projectWorkspaces['PRJ-001'];

  const initial = {
    screen: 'login',         // 'login' | 'clerk' | 'admin'
    loginTab: 'password',    // 'password' | 'sso'
    account: 'lin.jianing',
    userName: '林嘉宁',
    userSysRole: '成员',
    userTitle: '项目物料负责人',
    currentProjectId: 'PRJ-001',
    activeGatewayId: east.id,
    adminProjectScope: 'all', // Local filter for the open admin ledger
    project: projects[0].name,
    station: projects[0].station,
    role: null,              // 'clerk' | 'admin'

    // Domain 0: Engineering Projects (Company-wide under 东澜建设集团)
    projects,
    projectWorkspaces,
    projectStatusFilter: 'all', // 'all' | 'active' | 'pilot' | 'archived'

    // Clerk workspace state
    clerkTab: 'workbench',
    orderFilter: 'all',      // 'all' | 'active' | 'completed'
    orderSearch: '',
    expandedOrderId: null,
    activeReceiptId: null,
    camView: 'dual',         // 'dual' | 'front' | 'rear'
    clerkSheet: null,        // null | 'queue' | 'detail' | 'orders'

    // Admin workspace state
    adminTab: 'contracts',   // 'projects' | 'contracts' | 'suppliers' | 'materials' | 'templates' | 'studio' | 'plugins' | 'settlement' | 'gateways' | 'members'
    adminSearch: '',
    gatewayStatusFilter: 'all',
    collapsedGatewayIds: {},

    // Active Project's 3-Engine Studio State (swapped seamlessly when switching projects!)
    templates: initWs.templates,
    receivingModeTemplates: initWs.receivingModeTemplates,
    plugins: clone(INITIAL_PLUGINS),
    drafts: initWs.drafts,
    undoMap: initWs.undoMap,
    customOps: initWs.customOps,
    customFields: initWs.customFields,
    templateKey: 'mix',
    studioView: 'flowable',
    studioFull: false,
    flowCompact: false,
    flowZoom: 1,
    paletteQuery: '',
    chainPaletteQuery: '',
    amisPaletteQuery: '',
    selectedFlowNodeId: 'n_weigh_in',
    connectFromNodeId: null,
    selectedChainId: 'chain_weigh_in',
    selectedChainItemUid: null,
    lfSim: { gross: null, tare: null, ship: null, deviceAlarm: false, plateMatch: true },
    lfSimResult: null,
    selectedPageId: 'page_unload',
    selectedAmisBlockUid: null,
    amisViewport: 'pc',
    amisPreviewMode: false,
    amisLeftTab: 'components',
    amisCompTab: 'system',
    amisRightTab: 'props',
    amisCollapsed: {},
    amisSlots: {},
    amisCanvasFull: false,
    amisPreviewValues: {},

    // Domain 1: Suppliers (Company-wide approved registry)
    suppliers: [
      {
        id: 'SUP-001',
        name: '杭州恒筑商品混凝土有限公司',
        shortName: '杭州恒筑商混',
        creditCode: '91330108MA2B7K419X',
        contact: '陈卫东',
        phone: '138-5712-4091',
        categories: ['商品混凝土'],
        rating: 'A 级',
        deviationRate: 0.42,
        status: 'active',
        address: '杭州市滨江区浦沿工业园 18 号'
      },
      {
        id: 'SUP-002',
        name: '浙江泰和钢材贸易有限公司',
        shortName: '浙江泰和钢材',
        creditCode: '91330109MA2C9R882L',
        contact: '周志平',
        phone: '139-5801-7320',
        categories: ['建筑钢材'],
        rating: 'A 级',
        deviationRate: 0.28,
        status: 'active',
        address: '杭州市萧山区钢铁物流中心 B 区 12 栋'
      },
      {
        id: 'SUP-003',
        name: '钱塘江砂石骨料供应站',
        shortName: '钱塘江骨料',
        creditCode: '91330110MA2D3P116Q',
        contact: '许建军',
        phone: '136-6668-2914',
        categories: ['砂石骨料'],
        rating: 'B 级',
        deviationRate: 1.15,
        status: 'active',
        address: '杭州市钱塘区江东建材码头 3 号泊位'
      },
      {
        id: 'SUP-004',
        name: '华东精工建材科技有限公司',
        shortName: '华东精工建材',
        creditCode: '91330106MA2E6V540N',
        contact: '沈敏',
        phone: '137-3540-9811',
        categories: ['商品混凝土', '干混砂浆'],
        rating: '待复评',
        deviationRate: 2.34,
        status: 'frozen',
        address: '杭州市余杭区仁和大道 204 号'
      }
    ],

    // Domain 2: Materials (Company-wide standard catalog)
    materials: [
      {
        id: 'MAT-001',
        code: 'MAT-HNT-035',
        name: '商品混凝土 C35',
        category: '商品混凝土',
        spec: 'C35 泵送，坍落度 180±20mm',
        unit: 'm³',
        precision: 2,
        calcMode: '净重按容重换算体积',
        density: 2400,
        tolerancePct: 2.0,
        camKey: 'concrete',
        status: 'active'
      },
      {
        id: 'MAT-002',
        code: 'MAT-HNT-040',
        name: '商品混凝土 C40P8',
        category: '商品混凝土',
        spec: 'C40 抗渗 P8，地下室剪力墙/箱梁',
        unit: 'm³',
        precision: 2,
        calcMode: '净重按容重换算体积',
        density: 2420,
        tolerancePct: 2.0,
        camKey: 'concrete',
        status: 'active'
      },
      {
        id: 'MAT-003',
        code: 'MAT-STL-022',
        name: 'HRB400E 螺纹钢 Φ22',
        category: '建筑钢材',
        spec: '定尺 9m，理论重 2.98 kg/m',
        unit: 't',
        precision: 3,
        calcMode: '地磅净重直算吨位',
        density: 1000,
        tolerancePct: 1.5,
        camKey: 'steel',
        status: 'active'
      },
      {
        id: 'MAT-004',
        code: 'MAT-STL-010',
        name: 'HRB400E 盘螺 Φ10',
        category: '建筑钢材',
        spec: '盘卷供货，抗震钢筋',
        unit: 't',
        precision: 3,
        calcMode: '地磅净重直算吨位',
        density: 1000,
        tolerancePct: 1.5,
        camKey: 'steel',
        status: 'active'
      },
      {
        id: 'MAT-005',
        code: 'MAT-AGG-001',
        name: '水洗机制中砂',
        category: '砂石骨料',
        spec: '细度模数 2.6–2.9，含泥量 ≤2%',
        unit: 't',
        precision: 2,
        calcMode: '地磅净重直算吨位',
        density: 1000,
        tolerancePct: 1.8,
        camKey: 'concrete',
        status: 'active'
      },
      {
        id: 'MAT-006',
        code: 'MAT-ZMC-001',
        name: '盘扣脚手架周转料',
        category: '周转材料',
        spec: 'M48 热镀锌立杆与横杆',
        unit: 't',
        precision: 2,
        calcMode: '地磅净重直算吨位',
        density: 1000,
        tolerancePct: 1.5,
        camKey: 'steel',
        status: 'active'
      }
    ],

    // Domain 3: Supply Contracts (Project-Scoped!)
    contracts: [
      {
        id: 'HT-2026-001',
        projectId: 'PRJ-001',
        name: '滨江二期主体结构商品混凝土供应合同',
        supplierId: 'SUP-001',
        materialId: 'MAT-001',
        unitPrice: 425.00,
        totalQuota: 1200,
        usedQuota: 848.00,
        tolerancePct: 2.0,
        validFrom: '2026-09-01',
        validTo: '2027-06-30',
        status: 'active',
        pricingRule: '固定单价，确定量取过磅折算量与送货量较小值'
      },
      {
        id: 'HT-2026-002',
        projectId: 'PRJ-001',
        name: '滨江二期抗震螺纹钢采购框架合同',
        supplierId: 'SUP-002',
        materialId: 'MAT-003',
        unitPrice: 3620.00,
        totalQuota: 450,
        usedQuota: 268.420,
        tolerancePct: 1.5,
        validFrom: '2026-08-15',
        validTo: '2027-05-31',
        status: 'active',
        pricingRule: '网价下浮 30 元/吨，按地磅净重直算确定量'
      },
      {
        id: 'HT-2026-003',
        projectId: 'PRJ-001',
        name: '地下室抗渗混凝土专项供货协议',
        supplierId: 'SUP-001',
        materialId: 'MAT-002',
        unitPrice: 468.00,
        totalQuota: 600,
        usedQuota: 192.50,
        tolerancePct: 2.0,
        validFrom: '2026-10-01',
        validTo: '2027-03-31',
        status: 'active',
        pricingRule: '固定单价，须附现场试块留样与坍落度加检记录'
      },
      {
        id: 'HT-2026-004',
        projectId: 'PRJ-001',
        name: '水洗机制中砂年度供应合同',
        supplierId: 'SUP-003',
        materialId: 'MAT-005',
        unitPrice: 128.00,
        totalQuota: 2500,
        usedQuota: 1120.00,
        tolerancePct: 1.8,
        validFrom: '2026-07-01',
        validTo: '2027-07-01',
        status: 'active',
        pricingRule: '含水率超 6% 现场扣量，过磅净重结算'
      },
      {
        id: 'HT-2026-005',
        projectId: 'PRJ-002',
        name: '城北高架三标箱梁 C40P8 混凝土供应合同',
        supplierId: 'SUP-001',
        materialId: 'MAT-002',
        unitPrice: 462.00,
        totalQuota: 900,
        usedQuota: 418.00,
        tolerancePct: 2.0,
        validFrom: '2026-10-15',
        validTo: '2027-08-31',
        status: 'active',
        pricingRule: '桥梁箱梁专供，按容重 2420 kg/m³ 换算并留存坍落度实测'
      },
      {
        id: 'HT-2026-006',
        projectId: 'PRJ-002',
        name: '城北高架三标桥梁主墩螺纹钢合同',
        supplierId: 'SUP-002',
        materialId: 'MAT-003',
        unitPrice: 3590.00,
        totalQuota: 680,
        usedQuota: 312.600,
        tolerancePct: 1.5,
        validFrom: '2026-10-15',
        validTo: '2027-09-30',
        status: 'active',
        pricingRule: '网价下浮 45 元/吨，过磅净重直算并核验炉批号吊牌'
      },
      {
        id: 'HT-2026-007',
        projectId: 'PRJ-003',
        name: '钱塘物流园一期地坪水洗中砂供应合同',
        supplierId: 'SUP-003',
        materialId: 'MAT-005',
        unitPrice: 132.00,
        totalQuota: 1500,
        usedQuota: 240.00,
        tolerancePct: 1.8,
        validFrom: '2026-12-01',
        validTo: '2027-11-30',
        status: 'active',
        pricingRule: '园区试点项目合同，按地磅锁定净重月度结算'
      }
    ],

    // Domain 4: Purchase / Delivery Orders (Project-Scoped — prerequisite for receiving!)
    orders: [
      {
        id: 'ORD-2612-018',
        projectId: 'PRJ-001',
        receivingMode: 'weighbridge_std',
        contractId: 'HT-2026-001',
        supplierId: 'SUP-001',
        materialId: 'MAT-001',
        plannedQty: 80.00,
        receivedQty: 24.00,
        sitePart: '2 号楼地下室底板 A 区',
        expectedDate: '2026-12-17',
        creator: '林嘉宁',
        status: 'active',
        notes: '连续浇筑班次，间隔不超过 25 分钟，汽车泵送'
      },
      {
        id: 'ORD-2612-019',
        projectId: 'PRJ-001',
        receivingMode: 'weighbridge_direct',
        allowedReceivingModes: ['weighbridge_direct', 'weighbridge_std', 'manual_count', 'mobile_photo'],
        contractId: 'HT-2026-002',
        supplierId: 'SUP-002',
        materialId: 'MAT-003',
        plannedQty: 60.000,
        receivedQty: 20.180,
        sitePart: '3 号楼 4 层梁板加工棚',
        expectedDate: '2026-12-17',
        creator: '林嘉宁',
        status: 'active',
        notes: '须随车附出厂质保书与炉批号吊牌'
      },
      {
        id: 'ORD-2612-020',
        projectId: 'PRJ-001',
        receivingMode: 'weighbridge_inspect',
        contractId: 'HT-2026-003',
        supplierId: 'SUP-001',
        materialId: 'MAT-002',
        plannedQty: 45.00,
        receivedQty: 0.00,
        sitePart: '1 号楼地下室剪力墙',
        expectedDate: '2026-12-18',
        creator: '王志强',
        status: 'active',
        notes: '抗渗等级 P8，进场须同步检测坍落度并制作抗渗试块'
      },
      {
        id: 'ORD-2612-021',
        projectId: 'PRJ-001',
        contractId: 'HT-2026-002',
        supplierId: 'SUP-002',
        materialId: 'MAT-003',
        receivingMode: 'manual_count',
        allowedReceivingModes: ['manual_count', 'mobile_photo'],
        plannedQty: 15.000,
        receivedQty: 0,
        sitePart: '东区零星加工棚（非称重人工点数）',
        expectedDate: '2026-12-18',
        creator: '林嘉宁',
        status: 'active',
        notes: '零星补料不上地磅，现场按捆清点理重签收'
      },
      {
        id: 'ORD-2612-015',
        projectId: 'PRJ-001',
        receivingMode: 'weighbridge_direct',
        contractId: 'HT-2026-004',
        supplierId: 'SUP-003',
        materialId: 'MAT-005',
        plannedQty: 120.00,
        receivedQty: 120.00,
        sitePart: '东区砂浆拌合站料仓',
        expectedDate: '2026-12-16',
        creator: '林嘉宁',
        status: 'completed',
        notes: '已全部收货闭环，转入本期供应侧结算'
      },
      {
        id: 'ORD-2612-101',
        projectId: 'PRJ-002',
        receivingMode: 'weighbridge_inspect',
        contractId: 'HT-2026-005',
        supplierId: 'SUP-001',
        materialId: 'MAT-002',
        plannedQty: 110.00,
        receivedQty: 32.00,
        sitePart: 'K12+400 预制箱梁台座 3 号位',
        expectedDate: '2026-12-17',
        creator: '周明远',
        status: 'active',
        notes: '高架主线连续浇筑，设备告警采用仅留证放行策略'
      },
      {
        id: 'ORD-2612-102',
        projectId: 'PRJ-002',
        receivingMode: 'weighbridge_direct',
        contractId: 'HT-2026-006',
        supplierId: 'SUP-002',
        materialId: 'MAT-003',
        plannedQty: 85.000,
        receivedQty: 40.500,
        sitePart: '北侧主墩盖梁钢筋加工棚',
        expectedDate: '2026-12-18',
        creator: '林嘉宁',
        status: 'active',
        notes: '南门 120t 地磅双向过磅，须核对质保书批次'
      },
      {
        id: 'ORD-2612-201',
        projectId: 'PRJ-003',
        receivingMode: 'weighbridge_direct',
        contractId: 'HT-2026-007',
        supplierId: 'SUP-003',
        materialId: 'MAT-005',
        plannedQty: 90.00,
        receivedQty: 30.00,
        sitePart: '1 号物流仓地坪垫层区',
        expectedDate: '2026-12-18',
        creator: '陈璐',
        status: 'active',
        notes: '试点联调订单，验证地磅数据自动回传'
      }
    ],

    // Domain 5: Receipts (Always bound to a Project & Order!)
    receipts: [
      {
        id: 'REC-261217-1048',
        projectId: 'PRJ-001',
        orderId: 'ORD-2612-018',
        receivingMode: 'weighbridge_std',
        plate: '浙A·6K327',
        step: 0,
        gross: 36840,
        tare: 17420,
        declared: 8.00,
        deduct: 0,
        pumpType: '汽车泵送',
        unloadChecked: false,
        captures: 1,
        exceptionPending: false,
        lockedQty: null,
        logs: [
          { t: '10:21:08', text: '绑定要货订单 ORD-2612-018，合同 HT-2026-001 额度校验通过' },
          { t: '10:24:19', text: '车牌识别命中 浙A·6K327，地磅重车毛重稳定 36,840 kg' }
        ]
      },
      {
        id: 'REC-261217-1049',
        projectId: 'PRJ-001',
        orderId: 'ORD-2612-019',
        receivingMode: 'weighbridge_direct',
        plate: '浙A·9H561',
        step: 1,
        gross: 35620,
        tare: 15440,
        declared: 20.100,
        deduct: 0,
        pumpType: '塔吊卸车',
        unloadChecked: false,
        captures: 2,
        exceptionPending: false,
        lockedQty: null,
        logs: [
          { t: '09:42:12', text: '绑定要货订单 ORD-2612-019，进场毛重 35,620 kg 已锁定' }
        ]
      },
      {
        id: 'REC-261217-1045',
        projectId: 'PRJ-001',
        orderId: 'ORD-2612-018',
        receivingMode: 'weighbridge_std',
        plate: '浙B·5U290',
        step: 2,
        gross: 37160,
        tare: 17840,
        declared: 8.00,
        deduct: 0,
        pumpType: '汽车泵送',
        unloadChecked: true,
        captures: 3,
        exceptionPending: false,
        lockedQty: null,
        logs: [
          { t: '09:08:40', text: '进场毛重 37,160 kg 已锁定，已核验浇筑部位并卸空' },
          { t: '09:51:04', text: '空车回磅就位，当前皮重 17,840 kg 稳定 3.4 秒' }
        ]
      },
      {
        id: 'REC-261217-1051',
        projectId: 'PRJ-001',
        orderId: 'ORD-2612-021',
        receivingMode: 'manual_count',
        plate: '无车直收',
        step: 0,
        gross: 0,
        tare: 0,
        declared: 5.000,
        deduct: 0,
        unloadChecked: false,
        captures: 1,
        formValues: { countedPieces: 180, unitWeightKg: 27.8 },
        exceptionPending: false,
        lockedQty: null,
        logs: [
          { t: '10:32:08', text: '绑定要货订单 ORD-2612-021，现场点验 180 件钢筋并拍照留证' }
        ]
      },
      {
        id: 'REC-261217-1041',
        projectId: 'PRJ-001',
        orderId: 'ORD-2612-018',
        receivingMode: 'weighbridge_std',
        plate: '浙A·3D812',
        step: 4,
        gross: 36920,
        tare: 17560,
        declared: 8.00,
        deduct: 0,
        pumpType: '汽车泵送',
        unloadChecked: true,
        captures: 4,
        exceptionPending: false,
        lockedQty: 8.00,
        logs: [
          { t: '08:45:12', text: '完成 4 步收货并锁定确定量 8.00 m³，已回写订单 ORD-2612-018' }
        ]
      },
      {
        id: 'REC-261217-1039',
        projectId: 'PRJ-001',
        orderId: 'ORD-2612-019',
        receivingMode: 'weighbridge_direct',
        plate: '浙C·7T109',
        step: 4,
        gross: 35580,
        tare: 15400,
        declared: 20.180,
        deduct: 0,
        pumpType: '塔吊卸车',
        unloadChecked: true,
        captures: 4,
        exceptionPending: false,
        lockedQty: 20.180,
        logs: [
          { t: '08:19:50', text: '完成 4 步收货并锁定确定量 20.180 t，已回写订单 ORD-2612-019' }
        ]
      },
      {
        id: 'REC-261217-2012',
        projectId: 'PRJ-002',
        orderId: 'ORD-2612-101',
        receivingMode: 'weighbridge_inspect',
        plate: '浙A·2M806',
        step: 0,
        gross: 41260,
        tare: 17060,
        declared: 10.00,
        deduct: 0,
        pumpType: '汽车泵送',
        unloadChecked: false,
        captures: 1,
        exceptionPending: false,
        lockedQty: null,
        logs: [
          { t: '10:05:18', text: '城北高架南门 2 号磅房入磅，绑定订单 ORD-2612-101，毛重稳定 41,260 kg' }
        ]
      },
      {
        id: 'REC-261217-2009',
        projectId: 'PRJ-002',
        orderId: 'ORD-2612-102',
        receivingMode: 'weighbridge_direct',
        plate: '浙A·5L114',
        step: 4,
        gross: 38420,
        tare: 18170,
        declared: 20.250,
        deduct: 0,
        pumpType: '塔吊卸车',
        unloadChecked: true,
        captures: 4,
        exceptionPending: false,
        lockedQty: 20.250,
        logs: [
          { t: '08:52:30', text: '城北高架三标完成锁量 20.250 t，已回写订单 ORD-2612-102' }
        ]
      },
      {
        id: 'REC-261217-3004',
        projectId: 'PRJ-003',
        orderId: 'ORD-2612-201',
        receivingMode: 'weighbridge_direct',
        plate: '浙A·7R903',
        step: 0,
        gross: 29480,
        tare: 14480,
        declared: 15.00,
        deduct: 0,
        pumpType: '自卸入仓',
        unloadChecked: false,
        captures: 1,
        exceptionPending: false,
        lockedQty: null,
        logs: [
          { t: '09:30:11', text: '钱塘物流园西门磅房试点入磅，绑定订单 ORD-2612-201，毛重稳定 29,480 kg' }
        ]
      }
    ],

    // Domain 6: Supply-Side Settlement (Project-Scoped!)
    settlements: [
      {
        id: 'JS-2612-001',
        projectId: 'PRJ-001',
        contractId: 'HT-2026-001',
        supplierId: 'SUP-001',
        materialId: 'MAT-001',
        lockedQty: 24.00,
        unit: 'm³',
        unitPrice: 425.00,
        adjust: -200,
        adjustReason: '12月15日泵车等待超时扣减 200 元',
        status: '待复核',
        receiptCount: 3
      },
      {
        id: 'JS-2612-002',
        projectId: 'PRJ-001',
        contractId: 'HT-2026-002',
        supplierId: 'SUP-002',
        materialId: 'MAT-003',
        lockedQty: 20.180,
        unit: 't',
        unitPrice: 3620.00,
        adjust: 0,
        adjustReason: '无商务调整',
        status: '草稿',
        receiptCount: 1
      },
      {
        id: 'JS-2612-003',
        projectId: 'PRJ-001',
        contractId: 'HT-2026-004',
        supplierId: 'SUP-003',
        materialId: 'MAT-005',
        lockedQty: 120.00,
        unit: 't',
        unitPrice: 128.00,
        adjust: -360,
        adjustReason: '含水率超标约定扣款 360 元',
        status: '已审核',
        receiptCount: 4
      },
      {
        id: 'JS-2612-004',
        projectId: 'PRJ-002',
        contractId: 'HT-2026-005',
        supplierId: 'SUP-001',
        materialId: 'MAT-002',
        lockedQty: 32.00,
        unit: 'm³',
        unitPrice: 462.00,
        adjust: 0,
        adjustReason: '无商务调整',
        status: '草稿',
        receiptCount: 4
      },
      {
        id: 'JS-2612-005',
        projectId: 'PRJ-003',
        contractId: 'HT-2026-007',
        supplierId: 'SUP-003',
        materialId: 'MAT-005',
        lockedQty: 30.00,
        unit: 't',
        unitPrice: 132.00,
        adjust: 0,
        adjustReason: '试点联调首期归集',
        status: '草稿',
        receiptCount: 2
      }
    ],

    // Domain 7: Edge gateways and their mounted field devices
    gateways: [east, east2, south, west],
    devices: [
      createFieldDevice(east, { id: 'DEV-WB01', name: '东门 1 号 100t 无人值守地磅', type: '称重仪表', endpoint: '/dev/ttyS1 (9600bps)', detail: '稳态锁定 36,840 kg，零点漂移 0 kg' }),
      createFieldDevice(east, { id: 'DEV-LPR1', name: '进场高清车牌识别一体机', type: '车牌识别', endpoint: '10.20.1.14:8000', detail: '识别准确率 99.4%，最近抓拍 浙A·6K327' }),
      createFieldDevice(east, { id: 'DEV-CAM1', name: '车头全景枪机 CAM-01', type: '监控枪机', endpoint: 'rtsp://10.20.1.21/main', detail: '1080p 25fps，推流延迟 110ms' }),
      createFieldDevice(east, { id: 'DEV-CAM2', name: '车尾与车厢俯拍枪机 CAM-02', type: '监控枪机', endpoint: 'rtsp://10.20.1.22/main', detail: '1080p 25fps，推流延迟 124ms' }),
      createFieldDevice(east, { id: 'DEV-XJ08', name: '现场手持执法记录仪 XJ-08', type: '执法记录仪', endpoint: 'mqtt://edge/xj-08', detail: '绑定人林嘉宁，当前电量 82%' }),

      createFieldDevice(east2, { id: 'DEV-WB04', name: '西门 2 号 80t 称重地磅', type: '称重仪表', endpoint: '/dev/ttyS1 (9600bps)', detail: '稳态锁定 17,840 kg，零点漂移 0 kg' }),
      createFieldDevice(east2, { id: 'DEV-CAM4', name: '西门单路车头枪机 CAM-04', type: '监控枪机', endpoint: 'rtsp://10.20.2.21/main', detail: '车头单路抓拍，1080p 25fps' }),

      createFieldDevice(south, { id: 'DEV-WB02', name: '南门 2 号 120t 无人值守地磅', type: '称重仪表', endpoint: '/dev/ttyS2 (9600bps)', detail: '稳态锁定 41,260 kg，零点漂移 0 kg' }),
      createFieldDevice(south, { id: 'DEV-LPR2', name: '高架南门车牌识别一体机', type: '车牌识别', endpoint: '10.22.4.14:8000', detail: '识别准确率 99.6%，最近抓拍 浙A·2M806' }),
      createFieldDevice(south, { id: 'DEV-CAM3', name: '南门双向抓拍枪机 CAM-03/04', type: '监控枪机', endpoint: 'rtsp://10.22.4.21/main', detail: '1080p 25fps，告警仅留证策略已下发' }),

      createFieldDevice(west, { id: 'DEV-WB03', name: '西门临时 80t 称重地磅', type: '称重仪表', endpoint: '/dev/ttyS1 (9600bps)', detail: '试点联调中，稳态锁定 29,480 kg' }),
      createFieldDevice(west, { id: 'DEV-LPR3', name: '西门车牌识别一体机', type: '车牌识别', endpoint: '10.25.1.14:8000', status: '待联调', detail: '试点标定中，待开启自动抬杆' })
    ],

    // Domain 8: Members & Direct Grants (Per-person Functional Grants + Project Scope Grants!)
    members: [
      { id: 'U-01', name: '林嘉宁', account: 'lin.jianing', type: 'member', sysRole: '成员', loginMode: '企业单点登录', projectIds: ['PRJ-001', 'PRJ-002'], grants: ['要货下单', '过磅收货', '异常审批', '合同管理', '平台编排', '供应侧结算'] },
      { id: 'U-02', name: '王志强', account: 'wang.zhiqiang', type: 'member', sysRole: '成员', loginMode: '本地账号', projectIds: ['PRJ-001'], grants: ['要货下单', '过磅收货', '设备运维'] },
      { id: 'U-03', name: '周明远', account: 'zhou.mingyuan', type: 'member', sysRole: '成员', loginMode: '企业单点登录', projectIds: ['PRJ-001', 'PRJ-002'], grants: ['异常审批', '合同管理', '供应侧结算'] },
      { id: 'U-04', name: '陈璐', account: 'chen.lu', type: 'member', sysRole: '成员', loginMode: '企业单点登录', projectIds: ['PRJ-001', 'PRJ-003'], grants: ['主数据管理', '供应侧结算'] },
      { id: 'U-05', name: '赵承启', account: 'admin', type: 'admin', sysRole: '管理员', loginMode: '系统管理员', projectIds: ['ALL'], grants: ['全部能力与实例管理'] }
    ]
  };
  for (const ord of initial.orders) {
    ord.allowedReceivingModes ??= defaultReceivingModes(ord.receivingMode);
  }
  // Reconstruct the earlier steps from the same project templates and mounted devices as the demo.
  const executedAt = {
    'REC-261217-1049': ['09:42:12'],
    'REC-261217-1045': ['09:08:40', '09:47:32'],
    'REC-261217-1041': ['08:02:14', '08:38:21', '08:43:09', '08:45:12'],
    'REC-261217-1039': ['07:36:34', '08:13:52', '08:18:30', '08:19:50'],
    'REC-261217-2009': ['08:11:45', '08:45:19', '08:51:05', '08:52:30']
  };
  for (const rec of initial.receipts) {
    rec.stepExecutions = [];
    if (!rec.step) continue;
    const ws = projectWorkspaces[rec.projectId];
    const tpl = ws.templates[ws.receivingModeTemplates[rec.receivingMode]];
    const nodes = tpl.flow.nodes.filter(n => n.type === 'task');
    const gw = initial.gateways.find(g => g.projectId === rec.projectId);
    const caps = physicalGatewayCapabilities(gw, initial.devices.filter(d => d.gatewayId === gw.id));
    const mode = caps.cameraChannels < 2 ? 'LEGAL_DEGRADE' : 'FULL';
    rec.stepExecutions = executedAt[rec.id].map((at, index) => stepExecution(index, nodes[index], caps, mode, 'PASS', at));
  }
  return initial;
}

let state = null;
state = createInitialState();

// --- Project Context & Scoped Lookups ---
function getProject(id) {
  return state.projects.find(p => p.id === id) || state.projects[0];
}
function getActiveProject() {
  return getProject(state.currentProjectId);
}
function getCurrentMember() {
  return state.members.find(m => m.name === state.userName) || state.members[0];
}
function getAuthorizedProjects() {
  const m = getCurrentMember();
  if (!m || m.sysRole === '管理员' || (m.projectIds || []).includes('ALL')) {
    return state.projects;
  }
  const list = state.projects.filter(p => (m.projectIds || []).includes(p.id));
  return list.length ? list : [state.projects[0]];
}
function getProjectContracts(scope = state.currentProjectId) {
  if (scope === 'all') return state.contracts;
  return state.contracts.filter(c => c.projectId === scope);
}
function getProjectOrders(scope = state.currentProjectId) {
  if (scope === 'all') return state.orders;
  return state.orders.filter(o => o.projectId === scope);
}
function getProjectReceipts(scope = state.currentProjectId) {
  if (scope === 'all') return state.receipts;
  return state.receipts.filter(r => r.projectId === scope);
}
function isReceiptDone(rec) {
  if (!rec) return false;
  if (rec.lockedQty != null) return true;
  const tpl = getReceiptTemplate(rec);
  const steps = getWorkbenchSteps(tpl);
  return steps.length > 0 ? rec.step >= steps.length : rec.step >= 4;
}
function getActiveReceipts(scope = state.currentProjectId) {
  return getProjectReceipts(scope).filter(r => !isReceiptDone(r));
}
function getInitialReceipt(projectId) {
  // Dispatch prepends new receipts, so the first project record is the latest fallback.
  return getActiveReceipts(projectId)[0] || getProjectReceipts(projectId)[0] || null;
}
function resetClerkWorkbench(projectId) {
  state.clerkTab = 'workbench';
  state.clerkSheet = null;
  state.activeReceiptId = getInitialReceipt(projectId)?.id ?? null;
  state.orderFilter = 'all';
  state.orderSearch = '';
  state.expandedOrderId = null;
  state.camView = 'dual';
}
function getProjectSettlements(scope = state.currentProjectId) {
  if (scope === 'all') return state.settlements;
  return state.settlements.filter(b => b.projectId === scope);
}
function getProjectGateways(scope = 'all') {
  if (scope === 'all') return state.gateways;
  return state.gateways.filter(gw => gw.projectId === scope);
}
function getGateway(id) {
  return state.gateways.find(gw => gw.id === id);
}
function getGatewayDevices(gatewayId) {
  return state.devices.filter(d => d.gatewayId === gatewayId);
}
function physicalGatewayCapabilities(gw, devices) {
  const mounted = type => devices.filter(d => d.type === type);
  const online = d => gw.status !== 'offline' && d.status === '在线';
  const status = list => !list.length ? 'UNCONFIGURED' : list.some(online) ? 'ONLINE' : 'OFFLINE';
  const cameras = mounted('监控枪机');
  return {
    gatewayId: gw.id, station: gw.station, isMobile: false,
    SCALE: status(mounted('称重仪表')), LPR: status(mounted('车牌识别')),
    CAMERA: status(cameras), cameraChannels: cameras.filter(online).length,
    BARRIER: !gw.hasBarrier ? 'UNCONFIGURED' : gw.status === 'offline' ? 'OFFLINE' : 'ONLINE'
  };
}
function getGatewayCapabilities(gatewayId = state.activeGatewayId) {
  const gw = getGateway(gatewayId);
  if (gw) return physicalGatewayCapabilities(gw, getGatewayDevices(gw.id));
  const isMobile = gatewayId === 'MOBILE_NONE';
  return {
    gatewayId, isMobile, station: isMobile ? '无网关 · 移动现场模式' : '未接入网关',
    SCALE: 'UNCONFIGURED', LPR: 'UNCONFIGURED', CAMERA: 'UNCONFIGURED', cameraChannels: 0, BARRIER: 'UNCONFIGURED'
  };
}
function toggleDeviceFault(deviceId) {
  const device = state.devices.find(d => d.id === deviceId);
  if (!device) return toast('未找到现场设备');
  device.status = device.status === '在线' ? '离线故障' : '在线';
  const caps = getGatewayCapabilities(device.gatewayId);
  const key = { '称重仪表': 'SCALE', '车牌识别': 'LPR', '监控枪机': 'CAMERA' }[device.type];
  const impact = key ? `${key}=${caps[key]}` + (key === 'CAMERA' ? ` · ${caps.cameraChannels} 路在线` : '') : '不影响过磅能力';
  const guard = key && caps[key] === 'OFFLINE' ? '，过磅提交将触发故障审计拦截' :
    key === 'CAMERA' && caps.cameraChannels === 1 ? '，过磅改为单路抓拍' : '';
  render();
  toast(`已模拟 ${device.id} ${device.status}（${impact}）${guard}`);
}
function switchClerkGateway(gatewayId) {
  if (gatewayId !== 'MOBILE_NONE' && getGateway(gatewayId)?.projectId !== state.currentProjectId) {
    return toast('请选择当前项目的现场网关');
  }
  state.activeGatewayId = gatewayId;
  state.camView = 'dual';
  const caps = getGatewayCapabilities(gatewayId);
  render();
  toast(`已切换至${caps.station}${caps.isMobile ? '' : `（${gatewayId}）`}`);
}
function getProjectDevices(scope = state.currentProjectId) {
  if (scope === 'all') return state.devices;
  return state.devices.filter(d => d.projectId === scope);
}
function getProjectMemberCount(projectId) {
  return state.members.filter(m => m.sysRole === '管理员' || (m.projectIds || []).includes('ALL') || (m.projectIds || []).includes(projectId)).length;
}
function getProjectTemplateCount(projectId) {
  const ws = projectId === state.currentProjectId ? { templates: state.templates } : state.projectWorkspaces[projectId];
  return ws ? Object.keys(ws.templates || {}).length : 0;
}
function getProjectCustomTemplateCount(projectId) {
  const ws = projectId === state.currentProjectId ? { templates: state.templates } : state.projectWorkspaces[projectId];
  return ws ? Object.values(ws.templates || {}).filter(t => !t.isExample).length : 0;
}

function getSupplier(id) { return state.suppliers.find(s => s.id === id); }
function getMaterial(id) { return state.materials.find(m => m.id === id); }
function getContract(id) { return state.contracts.find(c => c.id === id); }
function getOrder(id) { return state.orders.find(o => o.id === id); }
function getStudioTemplate(key) {
  return (state.templates && state.templates[key]) || Object.values(state.templates)[0];
}
function getReceivingMode(modeId) {
  return RECEIVING_MODES.find(mode => mode.id === modeId) || RECEIVING_MODES[0];
}
function defaultReceivingModes(modeId) {
  const kind = getReceivingMode(modeId).kind;
  return RECEIVING_MODES.filter(mode => mode.kind === kind).map(mode => mode.id);
}
function getProjectReceivingModeTemplates(projectId = state.currentProjectId) {
  return projectId === state.currentProjectId
    ? state.receivingModeTemplates
    : state.projectWorkspaces[projectId]?.receivingModeTemplates;
}
function getTemplateForReceivingMode(modeId, projectId = state.currentProjectId) {
  const map = getProjectReceivingModeTemplates(projectId) || {};
  const tplKey = map[modeId] || getReceivingMode(modeId).defaultTemplateKey;
  const tpls = projectId === state.currentProjectId
    ? state.templates
    : (state.projectWorkspaces[projectId]?.templates || state.templates);
  return tpls[tplKey] || Object.values(tpls)[0];
}
function getReceivingModesForTemplate(tplKey, projectId = state.currentProjectId) {
  const map = getProjectReceivingModeTemplates(projectId) || {};
  return RECEIVING_MODES.filter(mode => map[mode.id] === tplKey);
}
function setProjectReceivingModeTemplate(modeId, tplKey) {
  const mode = getReceivingMode(modeId);
  if (mode.id !== modeId || !Object.hasOwn(state.templates, tplKey)) return;
  const { requiredCaps } = getTemplateHardwareReqs(state.templates[tplKey]);
  if ((mode.kind === 'weighing') !== requiredCaps.includes('SCALE')) {
    render();
    return toast('请为该收货方式选择匹配的称重或非称重模板');
  }
  state.receivingModeTemplates[modeId] = tplKey;
  syncActiveWorkspaceSnapshot();
  render();
  toast(`已将「${mode.label}」关联至业务模板「${state.templates[tplKey].name}」`);
}
function getOrderTemplate(ord) {
  return getTemplateForReceivingMode(ord?.receivingMode || 'weighbridge_std', ord?.projectId || state.currentProjectId);
}
function getReceiptById(id) { return state.receipts.find(r => r.id === id); }
function getOrderActiveReceipts(orderId) { return state.receipts.filter(r => r.orderId === orderId && !isReceiptDone(r)); }
function getOrderReceipts(orderId) { return state.receipts.filter(r => r.orderId === orderId); }
function getSupplierContractCount(supplierId) { return state.contracts.filter(c => c.supplierId === supplierId).length; }
function getSupplierProjectCount(supplierId) {
  return new Set(state.contracts.filter(c => c.supplierId === supplierId).map(c => c.projectId)).size;
}
function getContractRemaining(contract) { return Math.max(0, contract.totalQuota - contract.usedQuota); }
function getOrderRemaining(order) { return Math.max(0, order.plannedQty - order.receivedQty); }

function stepExecution(stepIndex, node, caps, degradeMode, resultCode, at = clockNow()) {
  return {
    stepIndex, nodeId: node.id, nodeLabel: node.label, gatewayId: caps.gatewayId, station: caps.station,
    capabilitySnapshot: { ...caps }, degradeMode, resultCode, at
  };
}

function calcReceipt(rec) {
  const ord = getOrder(rec.orderId);
  const mat = ord ? getMaterial(ord.materialId) : null;
  const ctr = ord ? getContract(ord.contractId) : null;
  const mobile = getReceivingMode(rec.receivingMode || ord?.receivingMode).kind === 'non_weighing';
  const net = mobile ? 0 : Math.max(0, rec.gross - rec.tare);
  const density = mat ? mat.density : 2400;
  const tol = ctr ? ctr.tolerancePct : (mat ? mat.tolerancePct : 2.0);
  const measurement = mobile && calculateMobileQuantity(rec.formValues, rec.declared, density, rec.deduct);
  const weighedQty = mobile ? measurement.qty : net / density;
  const finalQty = mobile ? measurement.finalQty : Math.max(0, Math.min(weighedQty, rec.declared) - (Number(rec.deduct) || 0));
  const diffPct = rec.declared > 0 ? Math.abs(weighedQty - rec.declared) / rec.declared * 100 : 0;
  const overTol = diffPct > tol;
  return { net, weighedQty, finalQty, diffPct, tol, overTol, mat, ctr, ord };
}

// --- Multi-Project Switching (Isolates Studio Templates, Orders, Receipts, Devices & Scope) ---
function syncActiveWorkspaceSnapshot() {
  if (!state.projectWorkspaces[state.currentProjectId]) return;
  state.projectWorkspaces[state.currentProjectId] = {
    templates: state.templates,
    receivingModeTemplates: state.receivingModeTemplates,
    drafts: state.drafts,
    undoMap: state.undoMap,
    customOps: state.customOps,
    customFields: state.customFields
  };
}

function switchActiveProject(projectId, { silent = false } = {}) {
  const target = state.projects.find(p => p.id === projectId);
  if (!target) return;
  if (state.screen === 'clerk' && !getAuthorizedProjects().some(p => p.id === projectId)) return;

  syncActiveWorkspaceSnapshot();

  state.currentProjectId = target.id;
  state.activeGatewayId = getProjectGateways(target.id)[0]?.id || 'MOBILE_NONE';
  state.project = target.name;
  state.station = target.station;

  if (!state.projectWorkspaces[target.id]) {
    state.projectWorkspaces[target.id] = createProjectWorkspace(target);
  }
  const ws = state.projectWorkspaces[target.id];
  state.templates = ws.templates;
  state.receivingModeTemplates = ws.receivingModeTemplates;
  state.drafts = ws.drafts;
  state.undoMap = ws.undoMap;
  state.customOps = ws.customOps;
  state.customFields = ws.customFields;

  if (!state.templates[state.templateKey]) {
    state.templateKey = Object.keys(state.templates)[0];
  }
  const tpl = state.drafts[state.templateKey] || state.templates[state.templateKey];
  if (tpl) {
    state._lastCoalesceKey = null;
    resetAmisSelection();
    state.selectedFlowNodeId = (tpl.flow.nodes.find(n => n.type === 'task') || tpl.flow.nodes[0])?.id || null;
    state.selectedChainId = Object.keys(tpl.chains || {})[0] || null;
    state.selectedPageId = Object.keys(tpl.pages || {})[0] || null;
    state.selectedChainItemUid = null;
    state.connectFromNodeId = null;
    state.lfSimResult = null;
  }

  resetClerkWorkbench(target.id);

  render();
  if (!silent) toast(`已切换当前项目：${target.name}（${target.station}）`);
}

function setAdminProjectScope(scope) {
  state.adminProjectScope = scope;
  render();
}

// Keep the project ledger's existing row shortcuts on the same entry path.
function enterProjectContext(projectId, nextTarget) {
  return openProjectContext(projectId, nextTarget);
}

function openProjectContext(projectId, nextTarget = 'contracts') {
  const prj = state.projects.find(p => p.id === projectId);
  if (!prj) return;
  if (nextTarget === 'clerk') {
    if (!getAuthorizedProjects().some(p => p.id === projectId)) return toast('未获该项目授权');
    state.role = 'clerk';
    state.screen = 'clerk';
    switchActiveProject(projectId, { silent: true });
    toast(`已进入「${prj.name}」物料员工作端`);
    return;
  }
  state.screen = 'admin';
  state.role = 'admin';
  setAdminTab(nextTarget, projectId);
  toast(`已定位至「${prj.name}」`);
}

// --- Brand Mark & Precision Calibration Ruler SVG ---
function brandMark(size = 24) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="24" height="24" rx="4" fill="#0D4F8B"/>
    <path d="M8 8v12h12" stroke="#FAFBFC" stroke-width="2.6" stroke-linecap="square"/>
    <rect x="13" y="10" width="7" height="2.4" fill="#9BC4EB"/>
    <rect x="13" y="14.5" width="4.5" height="2.4" fill="#FAFBFC"/>
  </svg>`;
}

function calibrationRulerSvg(tickCount = 48) {
  let ticks = '';
  for (let i = 0; i <= tickCount; i++) {
    const x = (i / tickCount) * 480;
    const major = i % 8 === 0;
    const mid = i % 4 === 0 && !major;
    const hTick = major ? 12 : (mid ? 7 : 4);
    const stroke = major ? '#0D4F8B' : '#7E91A6';
    const op = major ? 0.55 : (mid ? 0.38 : 0.22);
    ticks += `<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${hTick}" stroke="${stroke}" stroke-opacity="${op}" stroke-width="1"/>`;
  }
  return `<svg class="calRuler" viewBox="0 0 480 14" preserveAspectRatio="none" aria-hidden="true">${ticks}</svg>`;
}

function weighCurveSvg() {
  const pts = [18, 22, 34, 48, 63, 74, 83, 89, 93, 95, 94.8, 95, 95, 95, 95, 95, 95, 95, 95];
  const poly = pts.map((v, i) => `${(i * 22).toFixed(1)},${(58 - v * 0.5).toFixed(1)}`).join(' ');
  return `<svg class="wCurve" viewBox="0 0 400 62" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="metroFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0D4F8B" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#0D4F8B" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <line x1="0" y1="10.5" x2="400" y2="10.5" stroke="#B6CEE4" stroke-dasharray="3 3" stroke-width="1"/>
    <line x1="0" y1="32" x2="400" y2="32" stroke="#DCE3EC" stroke-width="1"/>
    <line x1="0" y1="54" x2="400" y2="54" stroke="#DCE3EC" stroke-width="1"/>
    <polygon points="0,62 ${poly} 396,62" fill="url(#metroFill)"/>
    <polyline points="${poly}" fill="none" stroke="#0D4F8B" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="396" cy="10.5" r="4" fill="#127053"/>
  </svg>`;
}

// --- Auth & Navigation Actions ---
function setLoginTab(tab) { state.loginTab = tab; render(); }

function quickFillLogin(acc) {
  state.account = acc;
  if (state.loginTab !== 'password') setLoginTab('password');
  const input = document.getElementById('inpAccount');
  if (input) input.value = acc;
}

function resolveMemberByAccount(accountStr) {
  const account = String(accountStr ?? '').trim().toLowerCase();
  const prefix = account.split('@')[0];
  // Demo aliases for the prototype's two workspaces.
  if (account.includes('admin')) return state.members.find(m => m.id === 'U-05');
  return state.members.find(m => m.account === prefix || m.name.toLowerCase() === prefix)
    || state.members.find(m => m.id === 'U-01');
}

function loginWithAccount(account) {
  const member = resolveMemberByAccount(account);
  const isAdmin = member.sysRole === '管理员';
  state.account = String(account ?? '').trim() || member.account;
  state.userName = member.name;
  state.userSysRole = member.sysRole;
  state.role = isAdmin ? 'admin' : 'clerk';
  state.screen = state.role;
  state.clerkSheet = null;
  state.studioFull = false;
  if (isAdmin) {
    state.projectStatusFilter = 'all';
    setAdminTab('projects');
  } else {
    switchActiveProject(getAuthorizedProjects()[0].id, { silent: true });
  }
  toast(`欢迎 ${member.name}，已自动进入${isAdmin ? '管理员控制台' : '物料员工作端'}`);
}

function submitLogin(e) {
  if (e) e.preventDefault();
  const input = document.getElementById('inpAccount');
  // An untouched field may still show the previous account during a programmatic login.
  loginWithAccount(input && (e || input.value !== input.defaultValue) ? input.value : state.account);
}

function loginSso(accountOverride = 'lin.jianing@donglan.cn') {
  loginWithAccount(accountOverride);
}

function enterRole(role) {
  state.role = role;
  state.screen = role;
  state.clerkSheet = null;
  state.studioFull = false;
  if (role === 'clerk') {
    const authPrjs = getAuthorizedProjects();
    if (!authPrjs.some(p => p.id === state.currentProjectId)) {
      switchActiveProject(authPrjs[0].id, { silent: true });
    } else {
      resetClerkWorkbench(state.currentProjectId);
      render();
    }
  } else {
    render();
  }
  toast(role === 'clerk' ? `已进入物料员工作端（${getActiveProject().shortName}）` : '已进入管理员控制台');
}

function logoutApp() {
  state.role = null;
  state.screen = 'login';
  state.clerkSheet = null;
  state.studioFull = false;
  render();
  toast('已安全退出登录');
}

// --- Material Clerk: Project-Scoped Orders & Immersive Single-Page Receiving ---
function setClerkTab(tab) {
  state.clerkTab = 'workbench';
  setClerkSheet(tab === 'orders' ? 'orders' : null);
}

function setOrderFilter(f) { state.orderFilter = f; refreshOrderLedger(); }
function setOrderSearch(v) { state.orderSearch = v; refreshOrderLedger(); }
function toggleOrderExpand(id) {
  state.expandedOrderId = state.expandedOrderId === id ? null : id;
  refreshOrderLedger(true);
}

function renderReceivingModeOptions(selectedId = 'weighbridge_std', allowed = null) {
  return RECEIVING_MODES.filter(mode => !allowed || allowed.includes(mode.id)).map(mode =>
    `<option value="${mode.id}"${mode.id === selectedId ? ' selected' : ''}>${h(mode.label)}</option>`
  ).join('');
}

function getAllowedReceivingModes(ord) {
  const modeId = ord.receivingMode || 'weighbridge_std';
  const allowed = ord.allowedReceivingModes?.length ? ord.allowedReceivingModes : defaultReceivingModes(modeId);
  return RECEIVING_MODES.filter(mode => mode.id === modeId || allowed.includes(mode.id)).map(mode => mode.id);
}

function openNewOrderModal() {
  const prj = getActiveProject();
  const activeContracts = getProjectContracts(prj.id).filter(c => c.status === 'active' && getContractRemaining(c) > 0);
  if (!activeContracts.length) {
    toast(`当前项目「${prj.shortName}」没有可用生效供货合同，请联系管理员登记合同`);
    return;
  }
  const first = activeContracts[0];
  const firstMat = getMaterial(first.materialId);
  const options = activeContracts.map(c => {
    const sup = getSupplier(c.supplierId);
    const mat = getMaterial(c.materialId);
    return `<option value="${c.id}">${c.id} | ${h(sup.shortName)} | ${h(mat.name)} (余量 ${fmt(getContractRemaining(c), mat.precision)} ${mat.unit})</option>`;
  }).join('');

  openModal(`新建要货订单 · ${prj.shortName}`,
    `<p class="mLead">当前项目：<b>${h(prj.name)}</b>（${h(prj.code)}）。要货订单仅关联本项目生效供货合同，系统自动校验合同剩余额度。</p>
    <div class="fGroup">
      <label>关联本项目供货合同</label>
      <select id="noContract" onchange="syncOrderContractMeta()">${options}</select>
    </div>
    <div id="noContractMeta" class="metaStrip">
      <div><span>供应商</span><b>${h(getSupplier(first.supplierId).name)}</b></div>
      <div><span>约定物料</span><b>${h(firstMat.name)}</b></div>
      <div><span>合同剩余额度</span><b>${fmt(getContractRemaining(first), firstMat.precision)} ${firstMat.unit}</b></div>
    </div>
    <div class="fGroup">
      <label for="noReceivingMode">默认收货方式</label>
      <select id="noReceivingMode" onchange="syncOrderReceivingModeMeta()">${renderReceivingModeOptions()}</select>
      <div id="noModeTplHint" class="cellSub"></div>
    </div>
    <details class="softSmall" id="noAllowedModes" onchange="this.dataset.custom='true'">
      <summary>允许使用的收货方式（默认同类方式，可跨类勾选）</summary>
      <div class="fGrid2" style="margin-top:10px">
        ${RECEIVING_MODES.map(mode => `<label class="row">
          <input type="checkbox" name="allowedReceivingModes" value="${mode.id}">${h(mode.label)}
        </label>`).join('')}
      </div>
    </details>
    <div class="fGrid2">
      <div class="fGroup">
        <label>本次要货数量 (<span id="noUnit">${firstMat.unit}</span>)</label>
        <input id="noQty" type="number" step="any" value="40" min="1">
      </div>
      <div class="fGroup">
        <label>计划到货日期</label>
        <input id="noDate" type="date" value="${TODAY}">
      </div>
    </div>
    <div class="fGroup">
      <label>施工使用部位</label>
      <input id="noSite" value="${prj.id === 'PRJ-002' ? 'K12+600 桥面湿接缝' : '2 号楼 5 层结构梁板'}" placeholder="例如：2 号楼地下室底板">
    </div>
    <div class="fGroup">
      <label>现场收货备注</label>
      <input id="noNotes" placeholder="例如：泵送方式、随车资料或卸料要求">
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmCreateOrder()">创建要货订单</button>`
  );
  syncOrderReceivingModeMeta();
}

function syncOrderReceivingModeMeta() {
  const hint = document.getElementById('noModeTplHint');
  if (!hint) return;
  const modeId = $('noReceivingMode')?.value || 'weighbridge_std';
  const tpl = getTemplateForReceivingMode(modeId);
  hint.textContent = `收货方式关联模板：${tpl.name} V${tpl.version}`;
  const list = $('noAllowedModes');
  const defaults = defaultReceivingModes(modeId);
  list?.querySelectorAll('input').forEach(box => {
    box.disabled = box.value === modeId;
    if (!list.dataset.custom || box.disabled) box.checked = defaults.includes(box.value);
  });
}

function syncOrderContractMeta() {
  const sel = document.getElementById('noContract');
  if (!sel) return;
  const ctr = getContract(sel.value);
  if (!ctr) return;
  const sup = getSupplier(ctr.supplierId);
  const mat = getMaterial(ctr.materialId);
  const meta = document.getElementById('noContractMeta');
  const unit = document.getElementById('noUnit');
  if (unit) unit.textContent = mat.unit;
  if (meta) {
    meta.innerHTML = `<div><span>供应商</span><b>${h(sup.name)}</b></div>
      <div><span>约定物料</span><b>${h(mat.name)}</b></div>
      <div><span>合同剩余额度</span><b>${fmt(getContractRemaining(ctr), mat.precision)} ${mat.unit}</b></div>`;
  }
}

function confirmCreateOrder() {
  const ctr = getContract(document.getElementById('noContract').value);
  const mat = getMaterial(ctr.materialId);
  const qty = parseFloat(document.getElementById('noQty').value);
  const date = document.getElementById('noDate').value || TODAY;
  const site = document.getElementById('noSite').value.trim() || '项目现场指定区';
  const notes = document.getElementById('noNotes').value.trim() || '按合同约定标准执行现场验收';
  const rem = getContractRemaining(ctr);
  const receivingMode = getReceivingMode($('noReceivingMode')?.value).id;
  const selected = $('noAllowedModes')?.querySelectorAll('input:checked') || [];
  const allowedReceivingModes = getAllowedReceivingModes({ receivingMode, allowedReceivingModes: Array.from(selected, box => box.value) });

  if (!qty || qty <= 0) { toast('请输入有效的要货数量'); return; }
  if (qty > rem) { toast(`要货量超出合同剩余额度 (${fmt(rem, mat.precision)} ${mat.unit})`); return; }

  const newId = 'ORD-2612-0' + (21 + state.orders.length);
  state.orders.unshift({
    id: newId,
    projectId: ctr.projectId || state.currentProjectId,
    contractId: ctr.id,
    supplierId: ctr.supplierId,
    materialId: ctr.materialId,
    receivingMode,
    allowedReceivingModes,
    plannedQty: qty,
    receivedQty: 0,
    sitePart: site,
    expectedDate: date,
    creator: state.userName,
    status: 'active',
    notes
  });
  state.expandedOrderId = newId;
  state.orderSearch = '';
  state.orderFilter = 'all';
  closeModal();
  setClerkSheet('orders');
  toast(`已在「${getProject(ctr.projectId).shortName}」创建要货订单 ${newId}`);
}

function openDispatchModal(orderId) {
  const ord = getOrder(orderId);
  if (!ord || ord.projectId !== state.currentProjectId || ord.status !== 'active' || getOrderRemaining(ord) <= 0) return;
  const prj = getProject(ord.projectId);
  const mat = getMaterial(ord.materialId);
  const sup = getSupplier(ord.supplierId);
  const rem = getOrderRemaining(ord);
  const defaultDecl = Math.min(rem, mat.unit === 'm³' ? 8.00 : 20.00);

  const mobile = getReceivingMode(ord.receivingMode).kind === 'non_weighing';
  openModal('绑定订单并登记收货',
    `<div class="metaStrip">
      <div><span>所属项目</span><b>${h(prj.shortName)}</b></div>
      <div><span>关联订单</span><b>${ord.id}</b></div>
      <div><span>订单剩余可收</span><b>${fmt(rem, mat.precision)} ${mat.unit}</b></div>
    </div>
    <p class="mLead">物料：${h(mat.name)}，供应商：${h(sup.name)}，部位：${h(ord.sitePart)}。可按现场情况选择订单允许的收货方式。</p>
    <div class="fGroup">
      <label for="dpReceivingMode">本次收货方式</label>
      <select id="dpReceivingMode" onchange="syncDispatchReceivingModeMeta('${orderId}')">${renderReceivingModeOptions(ord.receivingMode, getAllowedReceivingModes(ord))}</select>
      <div id="dpModeTplHint" class="cellSub"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup">
        <label for="dpPlate">车牌号或现场标识</label>
        <input id="dpPlate" value="${mobile ? '无车直收' : '浙A·8M312'}" placeholder="例如：浙A·8M312">
      </div>
      <div class="fGroup">
        <label>送货单申报量 (${mat.unit})</label>
        <input id="dpDecl" type="number" step="any" value="${defaultDecl.toFixed(mat.precision)}" min="0.1">
      </div>
    </div>
    <div class="fGroup" id="dpPumpGroup">
      <label>卸货作业方式</label>
      <select id="dpPump">
        <option>汽车泵送</option>
        <option>地泵泵送</option>
        <option>塔吊卸车</option>
        <option>自卸入仓</option>
      </select>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" id="dpSubmit" onclick="confirmDispatch('${orderId}')">登记并开始收货</button>`
  );
  syncDispatchReceivingModeMeta(orderId);
}

function syncDispatchReceivingModeMeta(orderId) {
  const ord = getOrder(orderId);
  const hint = document.getElementById('dpModeTplHint');
  if (!ord || !hint) return;
  const modeId = document.getElementById('dpReceivingMode')?.value || ord.receivingMode || 'weighbridge_std';
  const tpl = getTemplateForReceivingMode(modeId, ord.projectId);
  hint.textContent = `当前将执行业务模板：${tpl.name} V${tpl.version}`;
  const mobile = getReceivingMode(modeId).kind === 'non_weighing';
  const plate = $('dpPlate');
  if (plate && ['', '浙A·8M312', '无车直收'].includes(plate.value)) plate.value = mobile ? '无车直收' : '浙A·8M312';
  if ($('dpPumpGroup')) $('dpPumpGroup').style.display = mobile ? 'none' : '';
  if ($('dpSubmit')) $('dpSubmit').textContent = mobile ? '开始现场验收' : '登记上磅并开始收货';
}

function confirmDispatch(orderId) {
  const ord = getOrder(orderId);
  if (!ord || ord.projectId !== state.currentProjectId || ord.status !== 'active' || getOrderRemaining(ord) <= 0) return;
  const prj = getProject(ord.projectId);
  const mat = getMaterial(ord.materialId);
  const receivingMode = $('dpReceivingMode')?.value ?? ord.receivingMode;
  if (!getAllowedReceivingModes(ord).includes(receivingMode)) return toast('本订单未允许该收货方式');
  const mobile = getReceivingMode(receivingMode).kind === 'non_weighing';
  const plate = $('dpPlate').value.trim().toUpperCase() || (mobile ? '无车直收' : '浙A·8M312');
  const decl = Number($('dpDecl').value);
  if (!(decl > 0 && Number.isFinite(decl))) return toast('请输入有效的送货单申报量');
  const pump = mobile ? '' : $('dpPump').value;
  const tare = mobile ? 0 : 16800 + Math.round(Math.random() * 1400);
  const gross = mobile ? 0 : tare + Math.round(decl * mat.density * (0.995 + Math.random() * 0.01));
  const recId = 'REC-261217-' + (1050 + state.receipts.length);

  state.receipts.unshift({
    id: recId,
    projectId: ord.projectId || state.currentProjectId,
    orderId: ord.id,
    receivingMode,
    plate,
    step: 0,
    stepExecutions: [],
    formValues: {},
    gross,
    tare,
    declared: decl,
    deduct: 0,
    pumpType: pump,
    unloadChecked: false,
    captures: 1,
    exceptionPending: false,
    lockedQty: null,
    logs: [
      { t: clockNow(), text: `${prj.shortName} · 绑定订单 ${ord.id}，${getReceivingMode(receivingMode).label}，${plate}${mobile ? '' : ` 上磅稳态 ${fmtKg(gross)}`}` }
    ]
  });
  closeModal();
  openReceiptInWorkbench(recId);
  toast(`${plate} 已绑定订单 ${ord.id}，进入${mobile ? '现场验收' : '过磅收货台'}`);
}

function openReceiptInWorkbench(recId) {
  const rec = getReceiptById(recId);
  if (!rec || !getAuthorizedProjects().some(p => p.id === rec.projectId)) return;
  if (rec.projectId !== state.currentProjectId) {
    switchActiveProject(rec.projectId, { silent: true });
  }
  state.activeReceiptId = recId;
  state.clerkTab = 'workbench';
  state.clerkSheet = null;
  render();
}

function setCamView(mode) { state.camView = mode; render(); }
function toggleClerkSheet(name) { setClerkSheet(state.clerkSheet === name ? null : name); }

function capturePhoto() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  const caps = getGatewayCapabilities();
  const source = caps.cameraChannels >= 2 ? '双路抓拍' : caps.cameraChannels === 1 ? '单路抓拍' : '手机拍照';
  rec.captures += 1;
  rec.logs.unshift({ t: clockNow(), text: `${caps.station} · ${source}留证（累计 ${rec.captures} 组）` });
  render();
  toast(`已完成抓拍留证（累计 ${rec.captures} 组）`);
}

function confirmGrossWeight() {
  submitCurrentWorkbenchStep();
}

function toggleUnloadCheck(checked) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.unloadChecked = checked;
  rec.formValues = rec.formValues || {};
  rec.formValues.unloadChecked = checked;
  render();
}

function getReceiptTemplate(rec) {
  const ord = rec ? getOrder(rec.orderId) : null;
  const prjId = rec?.projectId || ord?.projectId || state.currentProjectId;
  const tpls = prjId === state.currentProjectId
    ? state.templates
    : (state.projectWorkspaces[prjId]?.templates || state.templates);
  if (rec?.templateKey && tpls[rec.templateKey]) return tpls[rec.templateKey];
  const modeId = rec?.receivingMode || ord?.receivingMode || 'weighbridge_std';
  return getTemplateForReceivingMode(modeId, prjId);
}

function suspendForDeviceFault(rec, node, caps, reasons) {
  const execution = stepExecution(rec.step, node, caps, 'FAULT_DEGRADED', 'DEVICE_FAULT');
  rec.stepExecutions.push(execution);
  rec.exceptionPending = true;
  rec.pendingKind = 'DEVICE_FAULT';
  rec.pendingApprover = getProject(rec.projectId).approver;
  rec.pendingReason = reasons.join('；') + '（禁止静默降级，须人工审批复核）';
  rec.logs.unshift({ t: execution.at, text: `[DEVICE_FAULT] ${caps.station} · ${node.label}：${rec.pendingReason}，已转 ${rec.pendingApprover} 审批` });
  render();
  toast(`设备故障已拦截，等待 ${rec.pendingApprover} 审批复核`);
}

function submitCurrentWorkbenchStep() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || rec.exceptionPending || isReceiptDone(rec) || rec.projectId !== state.currentProjectId) return;
  const tpl = getReceiptTemplate(rec);
  const steps = getWorkbenchSteps(tpl);
  const curNode = steps[rec.step];
  if (!curNode) return;

  // Always re-read the mounted devices at submission. Neither the page nor an earlier step is authoritative.
  const gwEval = evaluateGatewayForTemplate(tpl, state.activeGatewayId);
  if (gwEval.status === 'blocked') return toast(gwEval.reasons.join('；'));
  rec.stepExecutions ||= [];
  if (gwEval.status === 'fault') return suspendForDeviceFault(rec, curNode, gwEval.caps, gwEval.reasons);

  const page = curNode.pageId ? tpl.pages?.[curNode.pageId] : null;
  rec.formValues = rec.formValues || {};
  if (rec.unloadChecked) rec.formValues.unloadChecked = true;
  if (rec.pumpType && !rec.formValues.pumpType) rec.formValues.pumpType = rec.pumpType;

  const chain = curNode.chainId ? tpl.chains?.[curNode.chainId] : null;
  if (!amisEventEnabled(page, 'submit', 'submit')) return toast('主操作提交事件已停用');
  const missing = validateAmisValues(page, rec.formValues, chain);
  if (missing.length) return toast(`请先完成必填项：${missing.join('、')}`);

  // Run bound LiteFlow chain (if configured on this node)
  let chainResultCode = 'PASS';
  if (chain) {
    const res = executeLiteFlowChain(chain, {
      orderKey: tpl.orderKey,
      gross: rec.gross,
      tare: rec.tare,
      ship: rec.declared,
      deduct: rec.deduct,
      material: getMaterial(getOrder(rec.orderId).materialId),
      stage: curNode.capabilityId === 'cap_weigh_tare' ? 'tare' : 'gross',
      capabilities: gwEval.caps,
      plate: rec.plate,
      captures: rec.captures,
      plateMatch: true,
      deviceAlarm: false,
      formValues: rec.formValues
    });
    chainResultCode = res.resultCode;
    if (chainResultCode === 'DEVICE_FAULT') return suspendForDeviceFault(rec, curNode, gwEval.caps, res.warnings);
    if (chainResultCode === 'EVIDENCE_REQUIRED' || chainResultCode === 'INVALID_QUANTITY') return toast(res.warnings.join('；'));
  }
  const manualPlate = String(rec.formValues.manualPlate ?? '').trim().toUpperCase();
  if (gwEval.degradeMode === 'LEGAL_DEGRADE' && gwEval.caps.LPR === 'UNCONFIGURED' && manualPlate) {
    rec.plate = manualPlate;
  }
  notifyAmisEvent(page, 'submit');
  const execution = stepExecution(rec.step, curNode, gwEval.caps, gwEval.degradeMode, chainResultCode);
  rec.stepExecutions.push(execution);

  // Evaluate downstream Flowable gateway (supports field-driven routing e.g. Slump >= 180mm!)
  const nextRoute = findNextFlowTarget(tpl.flow, curNode.id, chainResultCode, rec.formValues);
  if (nextRoute.target && nextRoute.target.type === 'approval' && nextRoute.gwMatchedField) {
    rec.exceptionPending = true;
    rec.pendingKind = 'FIELD_GATE';
    rec.pendingApprover = nextRoute.target.approver || getProject(rec.projectId).approver;
    rec.pendingReason = `${nextRoute.target.label}（触发条件：${formatGatewayCondition(nextRoute.viaGateway)}）`;
    rec.logs.unshift({ t: clockNow(), text: `节点「${curNode.label}」触发条件网关 → 路由至 ${rec.pendingApprover} 审批` });
    render();
    toast(`已触发「${nextRoute.target.label}」，等待 ${rec.pendingApprover} 复核`);
    return;
  }

  let detail = '表单校验与组件链通过';
  if (curNode.capabilityId === 'cap_weigh_gross') {
    detail = `锁定进场毛重 ${fmtKg(rec.gross)}`;
  } else if (curNode.capabilityId === 'cap_weigh_tare') {
    detail = `锁定出场皮重 ${fmtKg(rec.tare)}，净重 ${fmtKg(calcReceipt(rec).net)}`;
  }
  rec.logs.unshift({ t: execution.at, text: `[${curNode.label}] ${execution.station} · ${gwEval.label}，${detail}` });
  if (rec.step >= steps.length - 1) return lockFinalQuantity();
  rec.step += 1;
  render();
  toast(`已完成「${curNode.label}」，进入「${steps[rec.step].label}」`);
}

function openPageDesignerForReceipt(tplKey, pageId) {
  state.role = 'admin';
  state.screen = 'admin';
  state.adminTab = 'studio';
  state.templateKey = tplKey;
  drillToPage(pageId);
  toast('已打开该工作台页面的自定义设计器，发布后物料员端即时生效');
}

function updatePumpType(val) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.pumpType = val;
}

function confirmUnload() {
  submitCurrentWorkbenchStep();
}

function confirmTareWeight() {
  submitCurrentWorkbenchStep();
}

function updateReceiptDeduct(val) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.deduct = Math.max(0, parseFloat(val) || 0);
  render();
}

function lockFinalQuantity() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || rec.exceptionPending || isReceiptDone(rec)) return;
  const c = calcReceipt(rec);
  const ord = c.ord;
  const ctr = c.ctr;
  const mat = c.mat;
  const prjId = rec.projectId || ord.projectId || state.currentProjectId;

  rec.step = getWorkbenchSteps(getReceiptTemplate(rec)).length || 4;
  rec.lockedQty = Number(c.finalQty.toFixed(mat.precision));
  rec.templateVersion = getReceiptTemplate(rec).version;
  rec.logs.unshift({ t: clockNow(), text: `锁定确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit}，同步回写订单 ${ord.id} 与合同 ${ctr.id}` });

  ord.receivedQty = Number((ord.receivedQty + rec.lockedQty).toFixed(mat.precision));
  if (ord.receivedQty >= ord.plannedQty) ord.status = 'completed';
  ctr.usedQuota = Number((ctr.usedQuota + rec.lockedQty).toFixed(mat.precision));

  let bill = state.settlements.find(b => b.projectId === prjId && b.contractId === ctr.id && b.status !== '已审核');
  if (bill) {
    bill.lockedQty = Number((bill.lockedQty + rec.lockedQty).toFixed(mat.precision));
    bill.receiptCount += 1;
  } else {
    state.settlements.unshift({
      id: 'JS-2612-00' + (state.settlements.length + 1),
      projectId: prjId,
      contractId: ctr.id,
      supplierId: ctr.supplierId,
      materialId: ctr.materialId,
      lockedQty: rec.lockedQty,
      unit: mat.unit,
      unitPrice: ctr.unitPrice,
      adjust: 0,
      adjustReason: '自动归集新锁定收货单',
      status: '草稿',
      receiptCount: 1
    });
  }

  render();
  toast(`确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit} 已锁定，订单与项目结算草稿已同步更新`);
}

function canRequestModeConversion(rec) {
  return rec && rec.projectId === state.currentProjectId && !isReceiptDone(rec) &&
    getReceivingMode(rec.receivingMode).kind === 'weighing' &&
    (!rec.exceptionPending || rec.pendingKind === 'DEVICE_FAULT');
}

function openConvertModeModal(recId = state.activeReceiptId) {
  const rec = getReceiptById(recId);
  if (!canRequestModeConversion(rec)) return toast('仅作业中的称重单或设备故障挂起单可申请转换');
  const tpl = getReceiptTemplate(rec);
  const modes = RECEIVING_MODES.filter(m => m.kind === 'non_weighing').map(m => m.id);
  openModal('申请变更收货方式（称重转非称重）',
    `<p class="mLead">${h(rec.id)} · ${h(rec.plate)} · ${h(tpl.name)} V${tpl.version}。经 ${h(getProject(rec.projectId).approver)} 审批后从新模板首步开始，保留原单号、订单预留额度和现场证据。</p>
     <div class="fGroup">
       <label for="cvToMode">目标收货方式</label>
       <select id="cvToMode">${renderReceivingModeOptions(modes[0], modes)}</select>
     </div>
     <div class="fGroup">
       <label for="cvReason">转换原因</label>
       <textarea id="cvReason" required>地磅传感器故障无法正常称重，申请经审批转为非称重现场验收</textarea>
     </div>`,
    cancel() + confirmBtn('提交转换审批', `submitConvertModeRequest('${rec.id}')`, 'Send'));
}

function submitConvertModeRequest(recId = state.activeReceiptId) {
  const rec = getReceiptById(recId);
  if (!canRequestModeConversion(rec)) return toast('该收货单当前不可申请转换');
  const toMode = $('cvToMode')?.value;
  const reason = $('cvReason')?.value.trim();
  if (getReceivingMode(toMode).kind !== 'non_weighing') return toast('请选择非称重收货方式');
  if (!reason) return toast('请填写转换原因');
  rec.exceptionPending = true;
  rec.pendingKind = 'WEIGH2MOBILE';
  rec.pendingApprover = getProject(rec.projectId).approver;
  rec.pendingConversion = { fromMode: rec.receivingMode, toMode, reason };
  rec.pendingReason = '申请变更收货方式（称重转非称重）：' + reason;
  rec.logs.unshift({ t: clockNow(), text: `[WEIGH2MOBILE] ${rec.pendingReason}，申请转为「${getReceivingMode(toMode).label}」，等待 ${rec.pendingApprover} 审批` });
  state.activeReceiptId = rec.id;
  state.clerkSheet = null;
  closeModal();
  render();
  toast(`转换申请已提交，等待 ${rec.pendingApprover} 审批`);
}

function openExceptionModal() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || isReceiptDone(rec)) return;
  if (rec.pendingKind === 'DEVICE_FAULT') return openConvertModeModal(rec.id);
  if (rec.exceptionPending) return toast('该单据已有待审批申请');
  const prj = getProject(rec.projectId);
  const mobile = getReceivingMode(rec.receivingMode).kind === 'non_weighing';
  openModal('发起现场异常申请',
    `<p class="mLead">当前项目「${h(prj.shortName)}」单据 ${rec.id}（${h(rec.plate)}），提交后暂停当前收货环节，流转至项目审批人 ${h(prj.approver)}。</p>
    <div class="fGroup">
      <label>异常类型</label>
      <select id="excKind" onchange="if (this.value === 'WEIGH2MOBILE') openConvertModeModal('${rec.id}')">
        <option>超容差偏差核准</option>
        ${mobile ? '<option>现场点验数量复核</option><option>影像与随车单不符</option>' : `
        <option>车牌识别异常人工复核</option>
        <option>二次过磅重测申请</option>
        <option value="WEIGH2MOBILE">地磅故障转移动收货</option>`}
      </select>
    </div>
    <div class="fGroup">
      <label>现场情况说明</label>
      <textarea id="excNote" placeholder="请写明异常原因与已采集的现场证据">${mobile ? '现场实收数量与申报量存在偏差，已拍摄实物及单据留证。' : '现场复核随车送货单与过磅重量存在偏差，已同步抓拍车厢俯拍图留证。'}</textarea>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="submitException()">提交审批申请</button>`
  );
}

function submitException() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec || isReceiptDone(rec) || rec.exceptionPending) return;
  const prj = getProject(rec.projectId);
  const kind = document.getElementById('excKind').value;
  if (kind === 'WEIGH2MOBILE') return openConvertModeModal(rec.id);
  rec.exceptionPending = true;
  rec.logs.unshift({ t: clockNow(), text: `发起「${kind}」审批，单据挂起等待 ${prj.approver} 处理` });
  closeModal();
  render();
  toast('异常申请已提交，当前单据暂停作业');
}

function approveException() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec?.exceptionPending || isReceiptDone(rec) || rec.projectId !== state.currentProjectId) return;
  const prj = getProject(rec.projectId);
  const approver = rec.pendingApprover || prj.approver;
  const kind = rec.pendingKind;
  const conv = rec.pendingConversion;
  if (conv && (conv.fromMode !== rec.receivingMode || getReceivingMode(conv.fromMode).kind !== 'weighing' ||
      getReceivingMode(conv.toMode).kind !== 'non_weighing')) return toast('收货方式已变更，请重新核对转换申请');
  rec.exceptionPending = false;
  rec.pendingKind = null;
  rec.pendingApprover = null;
  rec.pendingReason = null;
  if (conv) {
    const oldTpl = getReceiptTemplate(rec);
    const at = clockNow();
    const node = { id: 'WEIGH2MOBILE', label: '跨模板方式转换' };
    (rec.stepExecutions ||= []).push({
      ...stepExecution(rec.step, node, getGatewayCapabilities(), 'CONVERTED', 'CONVERTED', at),
      fromMode: conv.fromMode, toMode: conv.toMode, reason: conv.reason, approver,
      gross: rec.gross, tare: rec.tare, formValues: clone(rec.formValues || {})
    });
    rec.convertedFrom = { mode: conv.fromMode, tplName: oldTpl.name, tplVersion: oldTpl.version, reason: conv.reason, at };
    rec.quotaOrderKey = oldTpl.orderKey;
    rec.receivingMode = conv.toMode;
    delete rec.templateKey;
    rec.step = 0;
    rec.pendingConversion = null;
    // Keep weighing evidence in the conversion record. New confirmations and signatures must be collected afresh.
    rec.gross = rec.tare = 0;
    rec.unloadChecked = false;
    rec.formValues = {};
    const newTpl = getReceiptTemplate(rec);
    rec.logs.unshift({ t: at, text: `${approver} 审批通过，原模板 ${oldTpl.name} V${oldTpl.version} 已以 CONVERTED 终结 → 切换为非称重模板 ${newTpl.name} V${newTpl.version}，原单号与预留额度保持不变` });
    render();
    return toast(`审批通过，已转为「${newTpl.name}」，请继续现场验收`);
  }
  if (kind === 'DEVICE_FAULT') {
    rec.logs.unshift({ t: clockNow(), text: `${approver} 已完成故障复核，恢复当前步骤，重新提交时将再次核查网关状态` });
    render();
    return toast('故障复核已通过，请恢复设备或切换网关后重新提交');
  }
  rec.logs.unshift({ t: clockNow(), text: `审批人 ${approver} 已核准放行，恢复现场作业` });
  if (kind === 'FIELD_GATE') {
    const tpl = getReceiptTemplate(rec);
    const steps = getWorkbenchSteps(tpl);
    if (rec.step < steps.length - 1) rec.step += 1;
  }
  render();
  toast('异常审批已通过，已恢复工作台作业');
}

// --- Admin Actions ---
function setAdminTab(tab, projectId = 'all') {
  if (tab === 'devices') tab = 'gateways';
  state.adminTab = tab;
  state.adminProjectScope = ['contracts', 'settlement', 'gateways'].includes(tab) ? projectId : 'all';
  if (tab === 'gateways') state.gatewayStatusFilter = 'all';
  state.adminSearch = '';
  state.studioFull = false;
  if (projectId !== 'all' && (tab === 'templates' || tab === 'studio')) {
    switchActiveProject(projectId, { silent: true });
  } else {
    render();
  }
}
function setAdminSearch(v) { state.adminSearch = v; render(); }
function setProjectStatusFilter(f) { state.projectStatusFilter = f; render(); }

// 0. Projects Management (Create, Edit, Status Toggle)
function openAddProjectModal() {
  const memberOpts = state.members.filter(m => m.sysRole !== '管理员').map(m => `<option value="${h(m.name)}">${h(m.name)}</option>`).join('');
  openModal('新建工程项目',
    `<p class="mLead">项目是供货合同、要货订单、业务模板、磅房设备与成员授权的隔离边界。新建项目后将自动初始化独立的模板工作室与网关接入配置。</p>
    <div class="fGrid2">
      <div class="fGroup"><label>项目名称</label><input id="apName" placeholder="例如：萧山机场东区枢纽项目"></div>
      <div class="fGroup"><label>项目编码</label><input id="apCode" value="DL-2026-XS0${state.projects.length + 1}"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>所在区域</label><input id="apRegion" value="杭州市萧山区"></div>
      <div class="fGroup"><label>收货电子围栏半径 (m)</label><input id="apRadius" type="number" value="600" min="100" max="5000"></div>
    </div>
    <div class="fGroup"><label>项目现场地址</label><input id="apAddr" value="杭州市萧山区机场东路枢纽标段 2 号门"></div>
    <div class="fGrid2">
      <div class="fGroup"><label>项目负责人</label><select id="apMgr">${memberOpts}</select></div>
      <div class="fGroup"><label>默认异常审批人</label><select id="apApprover">${memberOpts}</select></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>主磅房名称</label><input id="apStation" value="北门 1 号 100t 地磅"></div>
      <div class="fGroup"><label>设备告警默认策略</label>
        <select id="apAlarm">
          <option value="review">阻断作业并转异常审批（严格管控）</option>
          <option value="record">仅留证并放行继续（高效通行）</option>
        </select>
      </div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>Rust 边缘网关地址</label><input id="apGw" value="10.28.1.10:7890"></div>
      <div class="fGroup"><label>上线状态</label>
        <select id="apStatus">
          <option value="pilot">试点联调</option>
          <option value="active">在建运行</option>
        </select>
      </div>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmAddProject()">创建项目并初始化</button>`
  );
}

function shortStationName(station) {
  return station.replace(/\s*(?:\d+(?:\.\d+)?\s*t\s*)?地磅$/i, '磅房');
}

function nextGatewayId() {
  return 'GW-SITE-' + String(state.gateways.length + 1).padStart(2, '0');
}

function confirmAddProject() {
  const name = (document.getElementById('apName').value || '').trim();
  if (!name) { toast('请填写项目名称'); return; }
  const id = 'PRJ-00' + (state.projects.length + 1);
  const station = (document.getElementById('apStation').value || '').trim() || '1 号 100t 地磅';
  const stationShort = shortStationName(station);
  const alarmPolicy = document.getElementById('apAlarm').value || 'review';
  const gwAddr = (document.getElementById('apGw').value || '').trim() || '10.28.1.10:7890';
  const terminal = 'WB-' + String(state.devices.filter(d => d.type === '称重仪表').length + 1).padStart(2, '0');
  const newPrj = {
    id,
    code: (document.getElementById('apCode').value || '').trim() || `DL-2026-0${state.projects.length + 1}`,
    name,
    shortName: name.replace(/项目$/, '').slice(0, 8),
    region: (document.getElementById('apRegion').value || '').trim() || '杭州市',
    address: (document.getElementById('apAddr').value || '').trim() || '项目现场主入口',
    coords: '120.3120°E, 30.2285°N',
    radiusM: parseInt(document.getElementById('apRadius').value, 10) || 600,
    manager: document.getElementById('apMgr').value || state.userName,
    approver: document.getElementById('apApprover').value || '周明远',
    station,
    stationShort,
    terminal,
    gatewayId: nextGatewayId(),
    alarmPolicy,
    onlineDate: TODAY,
    status: document.getElementById('apStatus').value || 'pilot',
    scaleIdleKg: 0,
    summary: alarmPolicy === 'record'
      ? '高效通行模式：设备告警仅留证放行，支持按项目定制业务模板。'
      : '严格管控模式：设备告警阻断过磅并转项目审批人处理。'
  };

  state.projects.push(newPrj);
  state.projectWorkspaces[id] = createProjectWorkspace(newPrj);

  const gateway = createGateway({
    id: newPrj.gatewayId, projectId: id, station: stationShort, host: gwAddr,
    status: newPrj.status === 'pilot' ? 'pilot' : 'online'
  });
  state.gateways.push(gateway);
  state.devices.push(createFieldDevice(gateway, {
    id: `DEV-${terminal}`, name: station, type: '称重仪表', endpoint: '/dev/ttyS1 (9600bps)',
    detail: '已接入项目地磅，当前空秤归零 0 kg'
  }));

  // Auto-grant the creator & manager access to this new project
  for (const m of state.members) {
    if (m.sysRole !== '管理员' && (m.name === state.userName || m.name === newPrj.manager)) {
      if (!m.projectIds.includes(id)) m.projectIds.push(id);
    }
  }

  closeModal();
  render();
  toast(`已创建项目「${name}」，并自动初始化模板空间与地磅网关`);
}

function openEditProjectModal(projectId) {
  const p = getProject(projectId);
  if (!p) return;
  const memberOpts = sel => state.members.filter(m => m.sysRole !== '管理员').map(m => `<option value="${h(m.name)}" ${m.name === sel ? 'selected' : ''}>${h(m.name)}</option>`).join('');
  openModal(`项目配置 · ${p.name}`,
    `<div class="metaStrip">
      <div><span>项目编码</span><b class="mono">${h(p.code)}</b></div>
      <div><span>上线日期</span><b>${h(p.onlineDate)}</b></div>
      <div><span>经纬度坐标</span><b class="mono" style="font-size:12px">${h(p.coords)}</b></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>项目名称</label><input id="epName" value="${h(p.name)}"></div>
      <div class="fGroup"><label>收货电子围栏半径 (m)</label><input id="epRadius" type="number" value="${p.radiusM}"></div>
    </div>
    <div class="fGroup"><label>现场地址</label><input id="epAddr" value="${h(p.address)}"></div>
    <div class="fGrid2">
      <div class="fGroup"><label>项目负责人</label><select id="epMgr">${memberOpts(p.manager)}</select></div>
      <div class="fGroup"><label>默认异常审批人</label><select id="epApprover">${memberOpts(p.approver)}</select></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>主磅房名称</label><input id="epStation" value="${h(p.station)}"></div>
      <div class="fGroup"><label>设备告警默认策略</label>
        <select id="epAlarm">
          <option value="review" ${p.alarmPolicy === 'review' ? 'selected' : ''}>阻断作业并转异常审批</option>
          <option value="record" ${p.alarmPolicy === 'record' ? 'selected' : ''}>仅留证并放行继续</option>
        </select>
      </div>
    </div>
    <div class="fGroup"><label>运行状态</label>
      <select id="epStatus">
        <option value="active" ${p.status === 'active' ? 'selected' : ''}>在建运行</option>
        <option value="pilot" ${p.status === 'pilot' ? 'selected' : ''}>试点联调</option>
        <option value="archived" ${p.status === 'archived' ? 'selected' : ''}>已竣工归档</option>
      </select>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmEditProject('${p.id}')">保存项目配置</button>`
  );
}

function confirmEditProject(projectId) {
  const p = getProject(projectId);
  if (!p) return;
  const name = (document.getElementById('epName').value || '').trim();
  if (name) {
    p.name = name;
    p.shortName = name.replace(/项目$/, '').slice(0, 8);
  }
  p.radiusM = parseInt(document.getElementById('epRadius').value, 10) || p.radiusM;
  p.address = (document.getElementById('epAddr').value || '').trim() || p.address;
  p.manager = document.getElementById('epMgr').value || p.manager;
  p.approver = document.getElementById('epApprover').value || p.approver;
  const station = document.getElementById('epStation').value.trim();
  if (station && station !== p.station) {
    p.station = station;
    p.stationShort = shortStationName(station);
    const primary = getGateway(p.gatewayId);
    primary.station = p.stationShort;
    primary.name = `${primary.station}边缘网关`;
    for (const d of getGatewayDevices(primary.id)) d.station = primary.station;
  }
  p.alarmPolicy = document.getElementById('epAlarm').value || p.alarmPolicy;
  p.status = document.getElementById('epStatus').value || p.status;
  if (state.currentProjectId === p.id) {
    state.project = p.name;
    state.station = p.station;
  }
  closeModal();
  render();
  toast(`已更新项目「${p.name}」配置`);
}

function toggleProjectStatus(projectId) {
  const p = getProject(projectId);
  if (!p) return;
  const order = ['pilot', 'active', 'archived'];
  const idx = order.indexOf(p.status);
  p.status = order[(idx + 1) % order.length];
  render();
  toast(`项目「${p.shortName}」状态已切换为「${PROJECT_STATUS_META[p.status].label}」`);
}

// 1. Suppliers
function openAddSupplierModal() {
  openModal('新增准入供应商',
    `<div class="fGroup"><label>供应商全称</label><input id="asName" placeholder="例如：宁波永固水泥建材有限公司"></div>
    <div class="fGrid2">
      <div class="fGroup"><label>统一社会信用代码</label><input id="asCode" value="91330200MA2H8K104R"></div>
      <div class="fGroup"><label>主营供货品类</label><input id="asCat" value="商品混凝土"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>商务联系人</label><input id="asContact" value="陆明华"></div>
      <div class="fGroup"><label>联系电话</label><input id="asPhone" value="138-0574-6619"></div>
    </div>
    <div class="fGroup"><label>厂区或注册地址</label><input id="asAddr" value="杭州市余杭区良渚建材大道 88 号"></div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmAddSupplier()">保存并准入</button>`
  );
}

function confirmAddSupplier() {
  const name = (document.getElementById('asName').value || '').trim();
  if (!name) { toast('请填写供应商全称'); return; }
  const id = 'SUP-00' + (state.suppliers.length + 1);
  state.suppliers.unshift({
    id,
    name,
    shortName: name.slice(0, 6),
    creditCode: document.getElementById('asCode').value.trim(),
    contact: document.getElementById('asContact').value.trim() || '联系人',
    phone: document.getElementById('asPhone').value.trim(),
    categories: [document.getElementById('asCat').value.trim() || '建材'],
    rating: 'A 级',
    deviationRate: 0.00,
    status: 'active',
    address: document.getElementById('asAddr').value.trim()
  });
  closeModal();
  render();
  toast(`已准入供应商「${name}」，可在任意项目供货合同中选择`);
}

function toggleSupplierStatus(id) {
  const s = getSupplier(id);
  if (!s) return;
  s.status = s.status === 'active' ? 'frozen' : 'active';
  render();
  toast(`${s.shortName} 状态已切换为「${s.status === 'active' ? '正常合作' : '已冻结'}」`);
}

// 2. Materials (Company-wide standard catalog)
function openAddMaterialModal() {
  openModal('新增物料主数据',
    `<div class="fGrid2">
      <div class="fGroup"><label>物料名称</label><input id="amName" placeholder="例如：商品混凝土 C30"></div>
      <div class="fGroup"><label>物料编码</label><input id="amCode" value="MAT-HNT-030"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>物料品类</label><select id="amCat"><option>商品混凝土</option><option>建筑钢材</option><option>砂石骨料</option><option>周转材料</option></select></div>
      <div class="fGroup"><label>主计价单位</label><select id="amUnit"><option value="m³">立方米 (m³)</option><option value="t">吨 (t)</option></select></div>
    </div>
    <div class="fGroup"><label>规格与技术标准</label><input id="amSpec" value="C30 泵送，坍落度 180mm"></div>
    <div class="fGrid2">
      <div class="fGroup"><label>换算系数 / 容重 (kg/单位)</label><input id="amDensity" type="number" value="2380"></div>
      <div class="fGroup"><label>默认允许容差 (%)</label><input id="amTol" type="number" step="0.1" value="2.0"></div>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmAddMaterial()">保存物料</button>`
  );
}

function confirmAddMaterial() {
  const name = (document.getElementById('amName').value || '').trim();
  if (!name) { toast('请填写物料名称'); return; }
  const unit = document.getElementById('amUnit').value;
  const cat = document.getElementById('amCat').value;
  const id = 'MAT-00' + (state.materials.length + 1);
  state.materials.unshift({
    id,
    code: document.getElementById('amCode').value.trim() || id,
    name,
    category: cat,
    spec: document.getElementById('amSpec').value.trim() || '标准规格',
    unit,
    precision: unit === 't' ? 3 : 2,
    calcMode: unit === 'm³' ? '净重按容重换算体积' : '地磅净重直算吨位',
    density: parseFloat(document.getElementById('amDensity').value) || (unit === 'm³' ? 2400 : 1000),
    tolerancePct: parseFloat(document.getElementById('amTol').value) || 2.0,
    camKey: cat === '建筑钢材' ? 'steel' : 'concrete',
    status: 'active'
  });
  closeModal();
  render();
  toast(`已新增物料「${name}」，可在各项目新建供货合同时选用`);
}

function toggleMaterialStatus(id) {
  const m = getMaterial(id);
  if (!m) return;
  m.status = m.status === 'active' ? 'disabled' : 'active';
  render();
  toast(`${m.name} 已${m.status === 'active' ? '启用' : '停用'}`);
}

// 3. Supply Contracts (Project-Scoped!)
function openAddContractModal() {
  const projects = state.projects.filter(p => p.status !== 'archived');
  const defaultPrj = projects.find(p => p.id === state.adminProjectScope) || projects[0];
  if (!defaultPrj) return toast('请先建立可签约的工程项目');
  const prjOpts = projects.map(p => `<option value="${p.id}" ${p.id === defaultPrj.id ? 'selected' : ''}>${h(p.name)} (${h(p.code)})</option>`).join('');
  const supOpts = state.suppliers.filter(s => s.status === 'active').map(s => `<option value="${s.id}">${h(s.name)}</option>`).join('');
  const matOpts = state.materials.filter(m => m.status === 'active').map(m => `<option value="${m.id}">${h(m.name)} (${m.code} / ${m.unit})</option>`).join('');

  openModal('登记供货合同',
    `<p class="mLead">合同归属具体工程项目；生效后仅归属项目的物料员端可依据合同剩余额度发起要货订单与进场收货。</p>
    <div class="fGroup"><label>归属工程项目</label><select id="acPrj">${prjOpts}</select></div>
    <div class="fGroup"><label>合同名称</label><input id="acName" value="${h(defaultPrj.shortName)}补充商品混凝土供应合同"></div>
    <div class="fGrid2">
      <div class="fGroup"><label>签约供应商</label><select id="acSup">${supOpts}</select></div>
      <div class="fGroup"><label>供应物料</label><select id="acMat">${matOpts}</select></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>合同总控量</label><input id="acQuota" type="number" value="500"></div>
      <div class="fGroup"><label>含税合同单价 (元)</label><input id="acPrice" type="number" step="0.01" value="430.00"></div>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label>约定容差阈值 (%)</label><input id="acTol" type="number" step="0.1" value="2.0"></div>
      <div class="fGroup"><label>合同有效期至</label><input id="acEnd" type="date" value="2027-09-30"></div>
    </div>
    <div class="fGroup"><label>计价与验收规则</label><input id="acRule" value="固定单价，按地磅锁定确定量月度对账"></div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmAddContract()">签订并生效</button>`
  );
}

function confirmAddContract() {
  const projectId = document.getElementById('acPrj').value;
  const name = (document.getElementById('acName').value || '').trim();
  const supplierId = document.getElementById('acSup').value;
  const materialId = document.getElementById('acMat').value;
  const totalQuota = parseFloat(document.getElementById('acQuota').value) || 500;
  const unitPrice = parseFloat(document.getElementById('acPrice').value) || 400;
  const tolerancePct = parseFloat(document.getElementById('acTol').value) || 2.0;
  const id = 'HT-2026-00' + (state.contracts.length + 1);

  state.contracts.unshift({
    id,
    projectId,
    name: name || `${getProject(projectId).shortName} ${getSupplier(supplierId).shortName} 供货合同`,
    supplierId,
    materialId,
    unitPrice,
    totalQuota,
    usedQuota: 0,
    tolerancePct,
    validFrom: TODAY,
    validTo: document.getElementById('acEnd').value || '2027-09-30',
    status: 'active',
    pricingRule: document.getElementById('acRule').value.trim()
  });
  closeModal();
  render();
  toast(`合同 ${id} 已生效并归属「${getProject(projectId).shortName}」`);
}

function toggleContractStatus(id) {
  const c = getContract(id);
  if (!c) return;
  c.status = c.status === 'active' ? 'paused' : 'active';
  render();
  toast(`合同 ${c.id} 已切换为「${c.status === 'active' ? '履约中' : '暂停下单'}」`);
}

// 4. Settlement
function adjustSettlement(id, delta) {
  const b = state.settlements.find(x => x.id === id);
  if (!b) return;
  b.adjust += delta;
  b.adjustReason = `管理员现场商务调减 ${Math.abs(b.adjust)} 元（锁定确定量不变）`;
  render();
  toast(`${b.id} 商务调整已更新，锁定量保持只读`);
}
function advanceSettlement(id) {
  const b = state.settlements.find(x => x.id === id);
  if (!b) return;
  const seq = ['草稿', '待复核', '已审核'];
  const i = seq.indexOf(b.status);
  b.status = seq[Math.min(i + 1, seq.length - 1)];
  render();
  toast(`结算单 ${b.id} 状态已推进至「${b.status}」`);
}

// 5. Rust edge gateways and field devices
function setGatewayStatusFilter(f) {
  state.gatewayStatusFilter = f;
  render();
}

function toggleGatewayExpand(gwId) {
  state.collapsedGatewayIds[gwId] = !state.collapsedGatewayIds[gwId];
  render();
  $('toggle-' + gwId)?.focus({ preventScroll: true });
}

// Simulate the prototype's heartbeat responses without contacting the field network.
function probeGateway(gw) {
  if (gw.status === 'offline') return null;
  gw.latencyMs = 15 + Math.floor(Math.random() * 13);
  gw.lastHeartbeat = '刚刚';
  return gw.latencyMs;
}

function pingSingleGateway(gwId) {
  const gw = getGateway(gwId);
  if (!gw) return;
  const ms = probeGateway(gw);
  render();
  toast(ms === null ? `${gw.id} 心跳超时，请检查网关连接` : `${gw.id} 心跳正常，往返延迟 ${ms}ms`);
}

function pingAllGateways() {
  const responses = state.gateways.map(probeGateway).filter(ms => ms !== null);
  const average = responses.length ? Math.round(responses.reduce((sum, ms) => sum + ms, 0) / responses.length) : 0;
  render();
  toast(`全网心跳巡检完成，${responses.length}/${state.gateways.length} 台网关响应` +
    (responses.length ? `，平均延迟 ${average}ms` : '，请检查网关连接'));
}

function showGatewayAfterSave(gw) {
  if (state.adminProjectScope !== 'all') state.adminProjectScope = gw.projectId;
  if (state.gatewayStatusFilter !== gw.status) state.gatewayStatusFilter = 'all';
  delete state.collapsedGatewayIds[gw.id];
  closeModal();
  render();
  $('card-' + gw.id)?.scrollIntoView({ block: 'nearest' });
}

function openAddGatewayModal() {
  openModal('注册网关',
    `<form class="gwForm" id="gwForm" onsubmit="event.preventDefault(); confirmAddGateway()">
    <p class="mLead">网关将使用双向证书 mTLS 接入所选项目。注册后，可在该网关下挂载现场设备。</p>
    <div class="fGroup"><label for="agPrj">归属工程项目</label>
      <select id="agPrj">${renderProjectOptions(state.adminProjectScope)}</select>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="agStation">磅房名称</label><input id="agStation" required placeholder="例如：东门 2 号磅房"></div>
      <div class="fGroup"><label for="agName">网关名称（可选）</label><input id="agName" placeholder="默认按磅房名称生成"></div>
    </div>
    <div class="fGroup"><label for="agHost">网关地址（主机与端口）</label><input id="agHost" required placeholder="例如：10.20.1.11:7890"></div>
    <div class="fGrid2">
      <div class="fGroup"><label for="agId">网关编号</label><input id="agId" readonly value="${nextGatewayId()}"></div>
      <div class="fGroup"><label for="agStatus">接入状态</label>
        <select id="agStatus"><option value="pilot">试运行</option><option value="online">在线</option><option value="offline">离线</option></select>
      </div>
    </div></form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="gwForm" class="btn primary">注册网关</button>`
  );
}

function validateGatewayForm() {
  const form = $('gwForm');
  for (const input of form.querySelectorAll('input[required]')) input.value = input.value.trim();
  return form.reportValidity();
}

function confirmAddGateway() {
  if (!validateGatewayForm()) return;
  const gw = createGateway({
    id: nextGatewayId(), projectId: $('agPrj').value, station: $('agStation').value, host: $('agHost').value,
    name: $('agName').value.trim(), status: $('agStatus').value
  });
  state.gateways.push(gw);
  showGatewayAfterSave(gw);
  toast(`${gw.id} 已注册至「${getProject(gw.projectId).shortName}」`);
}

function openAddDeviceModal(presetGwId = null) {
  const scoped = getProjectGateways(state.adminProjectScope);
  const parent = getGateway(presetGwId) || scoped.find(gw => gw.status === state.gatewayStatusFilter) || scoped[0];
  if (!parent) return toast('请先为项目注册网关');
  const location = gw => h(`${getProject(gw.projectId).name} · ${gw.station}`);
  const gatewayOptions = state.gateways.map(gw =>
    `<option value="${gw.id}" data-location="${location(gw)}" ${gw.id === parent.id ? 'selected' : ''}>${gw.id} · ${h(gw.name)}</option>`
  ).join('');
  openModal('挂载设备',
    `<form class="gwForm" id="gwForm" onsubmit="event.preventDefault(); confirmAddDevice()">
    <div class="fGroup">
      <label for="adGw">所属网关</label>
      <select id="adGw" onchange="$('adLocation').textContent = this.selectedOptions[0].dataset.location">${gatewayOptions}</select>
      <output class="cellSub" id="adLocation" for="adGw">${location(parent)}</output>
    </div>
    <div class="fGrid2">
      <div class="fGroup"><label for="adName">设备名称</label><input id="adName" required placeholder="例如：东门车牌识别相机"></div>
      <div class="fGroup"><label for="adType">设备类型与接入协议</label>
        <select id="adType">
          ${Object.entries(FIELD_DEVICE_PROTOCOLS).map(([type, protocol]) =>
            `<option value="${type}">${type} · ${protocol}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="fGroup"><label for="adEnd">接入地址 / 端点</label><input id="adEnd" required placeholder="输入串口、主机与端口或视频流地址"></div>
    </form>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="submit" form="gwForm" class="btn primary">挂载设备</button>`
  );
}

function confirmAddDevice() {
  const gw = getGateway($('adGw').value);
  if (!gw || !validateGatewayForm()) return;
  const name = $('adName').value;
  const endpoint = $('adEnd').value;
  const pending = gw.status === 'offline';
  state.devices.push(createFieldDevice(gw, {
    id: 'DEV-EXT-' + (state.devices.length + 1), name, type: $('adType').value, endpoint,
    status: pending ? '待联调' : '在线',
    detail: pending ? '网关离线，等待恢复连接' : '设备已接入，心跳探测正常'
  }));
  showGatewayAfterSave(gw);
  toast(`已将「${name}」挂载至 ${gw.id}（${gw.station}）`);
}

// 6. Members (Functional Grants + Project Scope Grants!)
function toggleMemberGrant(uid, grant) {
  const m = state.members.find(x => x.id === uid);
  if (!m || m.sysRole === '管理员') return;
  const idx = m.grants.indexOf(grant);
  if (idx >= 0) m.grants.splice(idx, 1);
  else m.grants.push(grant);
  render();
  toast(`已更新 ${m.name} 的「${grant}」功能授权`);
}

function toggleMemberProject(uid, projectId) {
  const m = state.members.find(x => x.id === uid);
  if (!m || m.sysRole === '管理员') return;
  const prj = getProject(projectId);
  const idx = m.projectIds.indexOf(projectId);
  if (idx >= 0) {
    if (m.projectIds.length <= 1) {
      toast('成员至少保留一个授权项目');
      return;
    }
    m.projectIds.splice(idx, 1);
    if (m.name === state.userName && state.currentProjectId === projectId) {
      switchActiveProject(m.projectIds[0], { silent: true });
    }
  } else {
    m.projectIds.push(projectId);
  }
  render();
  toast(`已更新 ${m.name} 的项目范围授权（${prj.shortName}）`);
}
