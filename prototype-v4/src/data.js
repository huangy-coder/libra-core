// Libra V4 — Connected Supply-Chain Domain Model + Full 3-Engine Orchestration State

const RECEIPT_STEPS = ['进场称重', '卸货验收', '出场称重', '数量认定'];
const ALL_GRANTS = ['要货下单', '过磅收货', '异常审批', '主数据管理', '合同管理', '平台编排', '供应侧结算', '设备运维'];

function createInitialState() {
  const studioTemplates = createInitialTemplates(SITE);
  return {
    screen: 'login',       // 'login' | 'role' | 'clerk' | 'admin'
    loginTab: 'password',  // 'password' | 'sso'
    account: 'lin.jianing',
    userName: '林嘉宁',
    userTitle: '项目物料负责人',
    project: SITE.name,
    station: '东门 1 号 100t 地磅',
    role: null,            // 'clerk' | 'admin'

    // Clerk workspace state
    clerkTab: 'orders',    // 'orders' | 'workbench'
    orderFilter: 'all',    // 'all' | 'active' | 'completed'
    orderSearch: '',
    expandedOrderId: 'ORD-2612-018',
    activeReceiptId: 'REC-261217-1048',
    camView: 'dual',       // 'dual' | 'front' | 'rear'
    clerkSheet: null,      // null | 'queue' | 'detail'

    // Admin workspace state
    adminTab: 'contracts', // 'contracts' | 'suppliers' | 'materials' | 'templates' | 'studio' | 'plugins' | 'settlement' | 'devices' | 'members'
    adminSearch: '',

    // Full V3 3-Engine Studio State (Flowable + LiteFlow + AMIS + Plugin Center)
    templates: studioTemplates,
    plugins: clone(INITIAL_PLUGINS),
    drafts: {},
    undoMap: {},
    customOps: [],
    customFields: [],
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
    amisRightTab: 'props',
    amisPreviewValues: {},

    // Domain 1: Suppliers (Admin)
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

    // Domain 2: Materials (Admin — bound live to Studio templates!)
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
        templateKey: 'mix',
        camKey: 'concrete',
        status: 'active'
      },
      {
        id: 'MAT-002',
        code: 'MAT-HNT-040',
        name: '商品混凝土 C40P8',
        category: '商品混凝土',
        spec: 'C40 抗渗 P8，地下室剪力墙',
        unit: 'm³',
        precision: 2,
        calcMode: '净重按容重换算体积',
        density: 2420,
        tolerancePct: 2.0,
        templateKey: 'inspection',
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
        templateKey: 'steel',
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
        templateKey: 'steel',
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
        templateKey: 'steel',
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
        templateKey: 'return',
        camKey: 'steel',
        status: 'active'
      }
    ],

    // Domain 3: Supply Contracts (Admin)
    contracts: [
      {
        id: 'HT-2026-001',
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
      }
    ],

    // Domain 4: Purchase / Delivery Orders (Material Clerk — prerequisite for receiving!)
    orders: [
      {
        id: 'ORD-2612-018',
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
        id: 'ORD-2612-015',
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
      }
    ],

    // Domain 5: Weighbridge Receipts (Always bound to an Order!)
    receipts: [
      {
        id: 'REC-261217-1048',
        orderId: 'ORD-2612-018',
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
        orderId: 'ORD-2612-019',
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
        orderId: 'ORD-2612-018',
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
        id: 'REC-261217-1041',
        orderId: 'ORD-2612-018',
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
        orderId: 'ORD-2612-019',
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
      }
    ],

    // Domain 6: Supply-Side Settlement (Admin)
    settlements: [
      {
        id: 'JS-2612-001',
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
      }
    ],

    // Domain 7: Devices (Admin)
    devices: [
      { id: 'DEV-WB01', name: '东门 1 号 100t 无人值守地磅', type: 'RS-485 称重仪表', endpoint: '/dev/ttyS1 (9600bps)', status: '在线', detail: '稳态锁定 36,840 kg，零点漂移 0 kg' },
      { id: 'DEV-LPR1', name: '进场高清车牌识别一体机', type: '车牌识别 LPR', endpoint: '10.20.1.14:8000', status: '在线', detail: '识别准确率 99.4%，最近抓拍 浙A·6K327' },
      { id: 'DEV-CAM1', name: '车头全景枪机 CAM-01', type: 'RTSP 视频流', endpoint: 'rtsp://10.20.1.21/main', status: '在线', detail: '1080p 25fps，推流延迟 110ms' },
      { id: 'DEV-CAM2', name: '车尾与车厢俯拍枪机 CAM-02', type: 'RTSP 视频流', endpoint: 'rtsp://10.20.1.22/main', status: '在线', detail: '1080p 25fps，推流延迟 124ms' },
      { id: 'DEV-XJ08', name: '现场手持执法记录仪 XJ-08', type: 'MQTT 音视频终端', endpoint: 'mqtt://edge/xj-08', status: '在线', detail: '绑定人林嘉宁，当前电量 82%' },
      { id: 'DEV-GW01', name: 'Libra Rust 边缘称重网关', type: '本地守护进程', endpoint: '127.0.0.1:7890', status: '在线', detail: '连续运行 41 天，离线缓存 0 条待同步' }
    ],

    // Domain 8: Members & Direct Grants (shared with Studio approval nodes via `type`)
    members: [
      { id: 'U-01', name: '林嘉宁', type: 'member', sysRole: '成员', loginMode: '企业单点登录', projects: '滨江新城二期', grants: ['要货下单', '过磅收货', '异常审批', '合同管理', '平台编排', '供应侧结算'] },
      { id: 'U-02', name: '王志强', type: 'member', sysRole: '成员', loginMode: '本地账号', projects: '滨江新城二期', grants: ['要货下单', '过磅收货', '设备运维'] },
      { id: 'U-03', name: '周明远', type: 'member', sysRole: '成员', loginMode: '企业单点登录', projects: '滨江新城二期、城北高架', grants: ['异常审批', '合同管理', '供应侧结算'] },
      { id: 'U-04', name: '陈璐', type: 'member', sysRole: '成员', loginMode: '企业单点登录', projects: '滨江新城二期', grants: ['主数据管理', '供应侧结算'] },
      { id: 'U-05', name: '赵承启', type: 'admin', sysRole: '管理员', loginMode: '系统管理员', projects: '全部项目', grants: ['全部能力与实例管理'] }
    ]
  };
}

let state = null;
state = createInitialState();

// --- Helper Lookups ---
function getSupplier(id) { return state.suppliers.find(s => s.id === id); }
function getMaterial(id) { return state.materials.find(m => m.id === id); }
function getContract(id) { return state.contracts.find(c => c.id === id); }
function getOrder(id) { return state.orders.find(o => o.id === id); }
function getStudioTemplate(key) {
  return (state.templates && state.templates[key]) || Object.values(state.templates)[0];
}
function getActiveReceipts() { return state.receipts.filter(r => r.step < 4); }
function getReceiptById(id) { return state.receipts.find(r => r.id === id); }
function getOrderActiveReceipts(orderId) { return state.receipts.filter(r => r.orderId === orderId && r.step < 4); }
function getOrderReceipts(orderId) { return state.receipts.filter(r => r.orderId === orderId); }
function getSupplierContractCount(supplierId) { return state.contracts.filter(c => c.supplierId === supplierId).length; }
function getContractRemaining(contract) { return Math.max(0, contract.totalQuota - contract.usedQuota); }
function getOrderRemaining(order) { return Math.max(0, order.plannedQty - order.receivedQty); }

function calcReceipt(rec) {
  const ord = getOrder(rec.orderId);
  const mat = ord ? getMaterial(ord.materialId) : null;
  const ctr = ord ? getContract(ord.contractId) : null;
  const net = Math.max(0, rec.gross - rec.tare);
  const density = mat ? mat.density : 2400;
  const tol = ctr ? ctr.tolerancePct : (mat ? mat.tolerancePct : 2.0);
  const weighedQty = net / density;
  const candidate = Math.min(weighedQty, rec.declared);
  const finalQty = Math.max(0, candidate - (Number(rec.deduct) || 0));
  const diffPct = rec.declared > 0 ? Math.abs(weighedQty - rec.declared) / rec.declared * 100 : 0;
  const overTol = diffPct > tol;
  return { net, weighedQty, finalQty, diffPct, tol, overTol, mat, ctr, ord };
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

function submitLogin(e) {
  if (e) e.preventDefault();
  const acc = document.getElementById('inpAccount');
  if (acc && acc.value.trim()) state.account = acc.value.trim();
  state.screen = 'role';
  render();
  toast('账号验证通过，请选择工作身份');
}

function loginSso() {
  state.account = 'lin.jianing@donglan.cn';
  state.screen = 'role';
  render();
  toast('企业单点登录完成，请选择工作身份');
}

function enterRole(role) {
  state.role = role;
  state.screen = role;
  state.clerkSheet = null;
  state.studioFull = false;
  if (role === 'clerk') state.clerkTab = 'orders';
  render();
  toast(role === 'clerk' ? '已进入物料员工作端' : '已进入管理员控制台');
}

function switchRoleQuick() {
  state.screen = 'role';
  state.clerkSheet = null;
  state.studioFull = false;
  render();
}

function logoutApp() {
  state.role = null;
  state.screen = 'login';
  state.clerkSheet = null;
  state.studioFull = false;
  render();
  toast('已安全退出登录');
}

// --- Material Clerk: Orders & Immersive Single-Page Receiving ---
function setClerkTab(tab) {
  state.clerkTab = tab;
  state.clerkSheet = null;
  if (tab === 'workbench') {
    const active = getActiveReceipts();
    if (!getReceiptById(state.activeReceiptId) || getReceiptById(state.activeReceiptId).step >= 4) {
      state.activeReceiptId = active[0] ? active[0].id : null;
    }
  }
  render();
}

function setOrderFilter(f) { state.orderFilter = f; render(); }
function setOrderSearch(v) { state.orderSearch = v; render(); }
function toggleOrderExpand(id) { state.expandedOrderId = state.expandedOrderId === id ? null : id; render(); }

function openNewOrderModal() {
  const activeContracts = state.contracts.filter(c => c.status === 'active' && getContractRemaining(c) > 0);
  if (!activeContracts.length) {
    toast('当前没有可用的生效供货合同，请联系管理员签订合同');
    return;
  }
  const first = activeContracts[0];
  const firstMat = getMaterial(first.materialId);
  const options = activeContracts.map(c => {
    const sup = getSupplier(c.supplierId);
    const mat = getMaterial(c.materialId);
    return `<option value="${c.id}">${c.id} | ${h(sup.shortName)} | ${h(mat.name)} (余量 ${fmt(getContractRemaining(c), mat.precision)} ${mat.unit})</option>`;
  }).join('');

  openModal('新建要货订单',
    `<p class="mLead">要货订单必须关联管理员已生效的供货合同，系统自动校验合同剩余额度。</p>
    <div class="fGroup">
      <label>关联供货合同</label>
      <select id="noContract" onchange="syncOrderContractMeta()">${options}</select>
    </div>
    <div id="noContractMeta" class="metaStrip">
      <div><span>供应商</span><b>${h(getSupplier(first.supplierId).name)}</b></div>
      <div><span>约定物料</span><b>${h(firstMat.name)}</b></div>
      <div><span>合同剩余额度</span><b>${fmt(getContractRemaining(first), firstMat.precision)} ${firstMat.unit}</b></div>
    </div>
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
      <input id="noSite" value="2 号楼 5 层结构梁板" placeholder="例如：2 号楼地下室底板">
    </div>
    <div class="fGroup">
      <label>现场收货备注</label>
      <input id="noNotes" placeholder="例如：泵送方式、随车资料或卸料要求">
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmCreateOrder()">创建要货订单</button>`
  );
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

  if (!qty || qty <= 0) { toast('请输入有效的要货数量'); return; }
  if (qty > rem) { toast(`要货量超出合同剩余额度 (${fmt(rem, mat.precision)} ${mat.unit})`); return; }

  const newId = 'ORD-2612-0' + (21 + state.orders.length);
  state.orders.unshift({
    id: newId,
    contractId: ctr.id,
    supplierId: ctr.supplierId,
    materialId: ctr.materialId,
    plannedQty: qty,
    receivedQty: 0,
    sitePart: site,
    expectedDate: date,
    creator: state.userName,
    status: 'active',
    notes
  });
  state.expandedOrderId = newId;
  closeModal();
  render();
  toast(`已创建要货订单 ${newId}，可直接发起车辆进场收货`);
}

function openDispatchModal(orderId) {
  const ord = getOrder(orderId);
  if (!ord) return;
  const mat = getMaterial(ord.materialId);
  const sup = getSupplier(ord.supplierId);
  const rem = getOrderRemaining(ord);
  const defaultDecl = Math.min(rem, mat.unit === 'm³' ? 8.00 : 20.00);

  openModal('绑定订单并登记车辆进场',
    `<div class="metaStrip">
      <div><span>关联订单</span><b>${ord.id}</b></div>
      <div><span>物料规格</span><b>${h(mat.name)}</b></div>
      <div><span>订单剩余可收</span><b>${fmt(rem, mat.precision)} ${mat.unit}</b></div>
    </div>
    <p class="mLead">供应商：${h(sup.name)}，施工部位：${h(ord.sitePart)}。登记后直接进入沉浸式地磅收货台。</p>
    <div class="fGrid2">
      <div class="fGroup">
        <label>进场车牌号</label>
        <input id="dpPlate" value="浙A·8M312" placeholder="例如：浙A·8M312">
      </div>
      <div class="fGroup">
        <label>随车送货单申报量 (${mat.unit})</label>
        <input id="dpDecl" type="number" step="any" value="${defaultDecl.toFixed(mat.precision)}" min="0.1">
      </div>
    </div>
    <div class="fGroup">
      <label>卸货作业方式</label>
      <select id="dpPump">
        <option>汽车泵送</option>
        <option>地泵泵送</option>
        <option>塔吊卸车</option>
        <option>自卸入仓</option>
      </select>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="confirmDispatch('${orderId}')">登记上磅并开始收货</button>`
  );
}

function confirmDispatch(orderId) {
  const ord = getOrder(orderId);
  const mat = getMaterial(ord.materialId);
  const plate = (document.getElementById('dpPlate').value || '').trim().toUpperCase() || '浙A·8M312';
  const decl = parseFloat(document.getElementById('dpDecl').value) || 8;
  const pump = document.getElementById('dpPump').value;
  const tare = 16800 + Math.round(Math.random() * 1400);
  const gross = tare + Math.round(decl * mat.density * (0.995 + Math.random() * 0.01));
  const recId = 'REC-261217-' + (1050 + state.receipts.length);

  state.receipts.unshift({
    id: recId,
    orderId: ord.id,
    plate,
    step: 0,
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
      { t: clockNow(), text: `由要货订单 ${ord.id} 发起进场收货，车牌 ${plate} 上磅稳态 ${fmtKg(gross)}` }
    ]
  });
  state.activeReceiptId = recId;
  state.clerkTab = 'workbench';
  closeModal();
  render();
  toast(`${plate} 已绑定订单 ${ord.id}，进入过磅收货台`);
}

function openReceiptInWorkbench(recId) {
  state.activeReceiptId = recId;
  state.clerkTab = 'workbench';
  state.clerkSheet = null;
  render();
}

function setCamView(mode) { state.camView = mode; render(); }
function toggleClerkSheet(name) { state.clerkSheet = state.clerkSheet === name ? null : name; render(); }

function capturePhoto() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.captures += 1;
  rec.logs.unshift({ t: clockNow(), text: `手动抓拍双路高清证据图（累计 ${rec.captures} 组）` });
  render();
  toast(`已完成抓拍留证（累计 ${rec.captures} 组）`);
}

function confirmGrossWeight() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.step = 1;
  rec.logs.unshift({ t: clockNow(), text: `确认进场毛重 ${fmtKg(rec.gross)}，抬杆放行至卸货区` });
  render();
  toast('已锁定进场毛重，进入卸货验收');
}

function toggleUnloadCheck(checked) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.unloadChecked = checked;
  render();
}

function updatePumpType(val) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.pumpType = val;
}

function confirmUnload() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  if (!rec.unloadChecked) {
    toast('请先勾选确认送货单核验与卸空检查');
    return;
  }
  rec.step = 2;
  rec.logs.unshift({ t: clockNow(), text: `完成卸货核验（${rec.pumpType}），通知车辆回磅测皮重` });
  render();
  toast('卸货验收完成，请车辆上磅称皮重');
}

function confirmTareWeight() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.step = 3;
  const c = calcReceipt(rec);
  rec.logs.unshift({ t: clockNow(), text: `确认出场皮重 ${fmtKg(rec.tare)}，净重 ${fmtKg(c.net)}，进入数量认定` });
  render();
  toast('已锁定出场皮重，请复核并锁定确定量');
}

function updateReceiptDeduct(val) {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.deduct = Math.max(0, parseFloat(val) || 0);
  render();
}

function lockFinalQuantity() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  const c = calcReceipt(rec);
  const ord = c.ord;
  const ctr = c.ctr;
  const mat = c.mat;

  rec.step = 4;
  rec.lockedQty = Number(c.finalQty.toFixed(mat.precision));
  rec.logs.unshift({ t: clockNow(), text: `锁定确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit}，同步回写订单 ${ord.id} 与合同 ${ctr.id}` });

  ord.receivedQty = Number((ord.receivedQty + rec.lockedQty).toFixed(mat.precision));
  if (ord.receivedQty >= ord.plannedQty) ord.status = 'completed';
  ctr.usedQuota = Number((ctr.usedQuota + rec.lockedQty).toFixed(mat.precision));

  let bill = state.settlements.find(b => b.contractId === ctr.id && b.status !== '已审核');
  if (bill) {
    bill.lockedQty = Number((bill.lockedQty + rec.lockedQty).toFixed(mat.precision));
    bill.receiptCount += 1;
  } else {
    state.settlements.unshift({
      id: 'JS-2612-00' + (state.settlements.length + 1),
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
  toast(`确定量 ${fmt(rec.lockedQty, mat.precision)} ${mat.unit} 已锁定，订单与结算草稿已同步更新`);
}

function openExceptionModal() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  openModal('发起现场异常申请',
    `<p class="mLead">当前单据 ${rec.id}（${h(rec.plate)}），提交后暂停当前过磅环节，流转至项目审批人周明远。</p>
    <div class="fGroup">
      <label>异常类型</label>
      <select id="excKind">
        <option>超容差偏差核准</option>
        <option>车牌识别异常人工复核</option>
        <option>二次过磅重测申请</option>
        <option>地磅故障转移动收货</option>
      </select>
    </div>
    <div class="fGroup">
      <label>现场情况说明</label>
      <textarea id="excNote" placeholder="请写明异常原因与已采集的现场证据">现场复核随车送货单与过磅重量存在偏差，已同步抓拍车厢俯拍图留证。</textarea>
    </div>`,
    `<button type="button" class="btn" onclick="closeModal()">取消</button>
     <button type="button" class="btn primary" onclick="submitException()">提交审批申请</button>`
  );
}

function submitException() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  const kind = document.getElementById('excKind').value;
  rec.exceptionPending = true;
  rec.logs.unshift({ t: clockNow(), text: `发起「${kind}」审批，单据挂起等待周明远处理` });
  closeModal();
  render();
  toast('异常申请已提交，当前车辆暂缓放行');
}

function approveException() {
  const rec = getReceiptById(state.activeReceiptId);
  if (!rec) return;
  rec.exceptionPending = false;
  rec.logs.unshift({ t: clockNow(), text: '审批人周明远已核准放行，恢复现场过磅' });
  render();
  toast('异常审批已通过，已恢复过磅作业');
}

// --- Admin Actions ---
function setAdminTab(tab) {
  state.adminTab = tab;
  state.adminSearch = '';
  state.studioFull = false;
  render();
}
function setAdminSearch(v) { state.adminSearch = v; render(); }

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
  toast(`已准入供应商「${name}」，可在供货合同中选择`);
}

function toggleSupplierStatus(id) {
  const s = getSupplier(id);
  if (!s) return;
  s.status = s.status === 'active' ? 'frozen' : 'active';
  render();
  toast(`${s.shortName} 状态已切换为「${s.status === 'active' ? '正常合作' : '已冻结'}」`);
}

// 2. Materials (Linked directly to Studio templates!)
function openAddMaterialModal() {
  const tplOpts = Object.values(state.templates).map(t => `<option value="${t.key}">${h(t.name)} (V${t.version})</option>`).join('');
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
    </div>
    <div class="fGroup"><label>默认绑定平台编排模板</label><select id="amTpl">${tplOpts}</select></div>`,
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
    templateKey: document.getElementById('amTpl').value,
    camKey: cat === '建筑钢材' ? 'steel' : 'concrete',
    status: 'active'
  });
  closeModal();
  render();
  toast(`已新增物料「${name}」，可在新建供货合同时选用`);
}

function toggleMaterialStatus(id) {
  const m = getMaterial(id);
  if (!m) return;
  m.status = m.status === 'active' ? 'disabled' : 'active';
  render();
  toast(`${m.name} 已${m.status === 'active' ? '启用' : '停用'}`);
}

// 3. Supply Contracts
function openAddContractModal() {
  const supOpts = state.suppliers.filter(s => s.status === 'active').map(s => `<option value="${s.id}">${h(s.name)}</option>`).join('');
  const matOpts = state.materials.filter(m => m.status === 'active').map(m => `<option value="${m.id}">${h(m.name)} (${m.code} / ${m.unit})</option>`).join('');
  openModal('登记供货合同',
    `<p class="mLead">合同生效后，物料员端可直接依据合同剩余额度发起要货订单与进场收货。</p>
    <div class="fGroup"><label>合同名称</label><input id="acName" value="滨江二期零星混凝土补充供应合同"></div>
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
  const name = (document.getElementById('acName').value || '').trim();
  const supplierId = document.getElementById('acSup').value;
  const materialId = document.getElementById('acMat').value;
  const totalQuota = parseFloat(document.getElementById('acQuota').value) || 500;
  const unitPrice = parseFloat(document.getElementById('acPrice').value) || 400;
  const tolerancePct = parseFloat(document.getElementById('acTol').value) || 2.0;
  const id = 'HT-2026-00' + (state.contracts.length + 1);

  state.contracts.unshift({
    id,
    name: name || `${getSupplier(supplierId).shortName} 供货合同`,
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
  toast(`合同 ${id} 已生效，物料员端现可基于此合同下达要货订单`);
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

// 5. Devices
function pingDevices() {
  render();
  toast('全部 6 台磅房设备与 Rust 边缘网关自检通过（延迟 < 130ms）');
}

// 6. Members
function toggleMemberGrant(uid, grant) {
  const m = state.members.find(x => x.id === uid);
  if (!m || m.sysRole === '管理员') return;
  const idx = m.grants.indexOf(grant);
  if (idx >= 0) m.grants.splice(idx, 1);
  else m.grants.push(grant);
  render();
  toast(`已更新 ${m.name} 的「${grant}」功能授权`);
}
