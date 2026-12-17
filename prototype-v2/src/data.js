// Libra Core Prototype V2 - Domain Model & Seed Data
// Grounded in decision-log.md (D-01 ~ D-46) and system-definition.md

const DAY = '2026-12-17';
const CURRENT_USER = '林嘉宁';

const MEMBERS = [
  { id: 'm_lin', name: '林嘉宁', type: 'member', auth: '公司统一身份 SSO', projects: ['滨江新城二期项目'], perms: ['现场作业', '模板配置', '结算草稿'], status: '正常' },
  { id: 'm_zhou', name: '周明远', type: 'member', auth: '公司统一身份 SSO', projects: ['滨江新城二期项目', '钱塘物流园一期'], perms: ['现场作业', '异常审批', '出门条核发'], status: '正常' },
  { id: 'm_chen', name: '陈璐', type: 'member', auth: '公司统一身份 SSO', projects: ['滨江新城二期项目'], perms: ['异常审批', '结算审核', '供货依据'], status: '正常' },
  { id: 'm_wang', name: '王志强', type: 'member', auth: '本地账号', projects: ['滨江新城二期项目'], perms: ['现场作业', '设备观测'], status: '正常' },
  { id: 'm_admin', name: '赵承启', type: 'admin', auth: '应急本地管理员', projects: ['全部项目'], perms: ['实例管理', '插件安装', '按人授权', '模板发布'], status: '正常' }
];

// D-38: Dispatch-only member lists do NOT grant permissions.
const DISPATCH_LISTS = [
  { id: 'dl_exc', name: '滨江二期 · 异常审批备选名单', members: ['周明远', '陈璐'], note: '仅用于流程节点任务分派，名单本身不赋予权限' },
  { id: 'dl_gate', name: '东门 1 号磅房 · 放行复核名单', members: ['周明远', '王志强'], note: '用于出门条放行与现场复核派单' }
];

// D-25 ~ D-31: Same-process Java JAR plugins with independent DB schema ownership
const PLUGINS = [
  {
    id: 'libra-plugin-supply-quota',
    name: '供货依据与收货额度插件',
    jar: 'libra-plugin-supply-quota-1.3.0.jar',
    version: '1.3.0',
    oldVersions: ['1.2.0'],
    official: true,
    author: 'Libra 官方团队',
    dbSchema: 'schema_supply_quota',
    installed: true,
    installedAt: '2026-11-18',
    summary: '同步外部 ERP/CLM 只读供货依据，本地维护按行收货额度（预留、消费、释放、超收阻断）。',
    capabilities: [
      {
        id: 'cap_bind_quota',
        name: '供货依据绑定与额度预留',
        icon: 'FileText',
        description: '校验外部只读订单状态并预留本车收货额度',
        resultCodes: [
          { code: 'PASS', label: '额度充足', tone: 'green' },
          { code: 'QUOTA_EXCEEDED', label: '超出可收额度', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_order_sync_check',
        name: '供货依据只读校验',
        kind: 'common',
        icon: 'FileText',
        description: '验证外部合同/订单投影有效且未关闭',
        paramsSchema: [
          { key: 'requireActiveOrder', label: '要求订单处于执行中', type: 'boolean', defaultValue: true }
        ]
      },
      {
        id: 'cmp_quota_reserve',
        name: '收货额度预留',
        kind: 'common',
        icon: 'Scale',
        description: '按行扣除已收量与在途预留量，判断是否超收',
        paramsSchema: [
          { key: 'allowOverQuotaPct', label: '允许额度上浮容差', type: 'number', unit: '%', min: 0, max: 20, defaultValue: 0, hint: '0% 表示任何超额都触发异常结果码' },
          { key: 'reserveTtlHours', label: '预留自动释放时限', type: 'number', unit: '小时', min: 1, max: 72, defaultValue: 12 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:quota-bar',
        name: '收货额度控制条',
        icon: 'Gauge',
        description: '实时展示供货依据已收、在途预留与剩余可收额度',
        previewBadge: '额度插件 V1.3',
        defaultProps: { showLegend: true }
      }
    ]
  },
  {
    id: 'libra-plugin-weighing',
    name: '称重采集与影像留证插件',
    jar: 'libra-plugin-weighing-2.4.0.jar',
    version: '2.4.0',
    oldVersions: ['2.3.1'],
    official: true,
    author: 'Libra 官方团队',
    dbSchema: 'schema_weighing',
    installed: true,
    installedAt: '2026-12-01',
    summary: '消费 Rust 网关的地磅稳态读数、车牌识别和双路相机抓拍观测事件，按模板参数执行留证或告警路由。',
    capabilities: [
      {
        id: 'cap_weigh_gross',
        name: '进场毛重采集',
        icon: 'Gauge',
        description: '采集稳态毛重、车牌核验与进场抓拍，返回 PASS 或 DEVICE_ALARM',
        resultCodes: [
          { code: 'PASS', label: '称重通过', tone: 'green' },
          { code: 'DEVICE_ALARM', label: '触发设备告警', tone: 'orange' }
        ]
      },
      {
        id: 'cap_weigh_tare',
        name: '出场皮重采集',
        icon: 'Gauge',
        description: '采集空车皮重并完成出场抓拍，计算毛皮净重',
        resultCodes: [
          { code: 'PASS', label: '皮重确认', tone: 'green' },
          { code: 'DEVICE_ALARM', label: '触发设备告警', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_lpr_match',
        name: '车牌识别一致性核验',
        kind: 'common',
        icon: 'ScanEye',
        description: '比对 LPR-01 识别车牌与单据登记车牌',
        paramsSchema: [
          { key: 'strictPlate', label: '车牌不符触发告警', type: 'boolean', defaultValue: true }
        ]
      },
      {
        id: 'cmp_stable_weight',
        name: '地磅稳态读数校验',
        kind: 'common',
        icon: 'Gauge',
        description: '验证 Rust 网关连续稳态窗口与波动幅度',
        paramsSchema: [
          { key: 'stableSeconds', label: '稳态保持窗口', type: 'number', unit: '秒', min: 1, max: 15, defaultValue: 3 },
          { key: 'maxDriftKg', label: '允许最大抖动', type: 'number', unit: 'kg', min: 0, max: 100, defaultValue: 20 }
        ]
      },
      {
        id: 'cmp_dual_capture',
        name: '相机抓拍与水印留证',
        kind: 'common',
        icon: 'Camera',
        description: '调用 CAM-01/CAM-02 抓拍并写入可信时间戳证据',
        paramsSchema: [
          { key: 'proofMode', label: '抓拍通道策略', type: 'select', defaultValue: '双向抓拍', options: [{ value: '双向抓拍', label: '车头 + 车尾双向抓拍' }, { value: '车头抓拍', label: '仅车头单路抓拍' }] }
        ]
      },
      {
        id: 'cmp_alarm_policy',
        name: '设备告警策略判定',
        kind: 'if',
        icon: 'GitBranch',
        description: '读取 Rust 网关观测告警，按模板参数决定仅留证或返回 DEVICE_ALARM',
        paramsSchema: [
          { key: 'alarmAction', label: '告警处置方式', type: 'select', defaultValue: 'review', options: [{ value: 'review', label: '阻断步骤并走异常审批' }, { value: 'record', label: '仅留证并放行继续' }] }
        ]
      },
      {
        id: 'cmp_pause_approval',
        name: '输出告警阻断结果码',
        kind: 'common',
        icon: 'TriangleAlert',
        description: '向 Flowable 返回 DEVICE_ALARM，由流程网关路由至审批节点',
        paramsSchema: []
      },
      {
        id: 'cmp_record_only',
        name: '告警仅写审计留证',
        kind: 'common',
        icon: 'StickyNote',
        description: '写入证据日志并返回 PASS，不中断现场称重',
        paramsSchema: []
      }
    ],
    widgets: [
      {
        id: 'plugin:weigh-meter',
        name: '地磅实时读数仪',
        icon: 'Gauge',
        description: '插件专用实时组件：展示地磅读数、稳态状态和 30 秒波动曲线',
        previewBadge: '称重插件 V2.4',
        defaultProps: { showCurve: true, mode: 'auto' }
      },
      {
        id: 'plugin:dual-camera',
        name: '双路监控与抓拍视图',
        icon: 'Video',
        description: '插件专用视频组件：车头/车尾实时画面、时间戳与手动抓拍',
        previewBadge: '称重插件 V2.4',
        defaultProps: { showRear: true }
      }
    ]
  },
  {
    id: 'libra-plugin-concrete-calc',
    name: '商品混凝土数量认定插件',
    jar: 'libra-plugin-concrete-calc-1.2.0.jar',
    version: '1.2.0',
    oldVersions: ['1.1.0'],
    official: true,
    author: 'Libra 官方团队',
    dbSchema: 'schema_concrete_calc',
    installed: true,
    installedAt: '2026-12-03',
    summary: '按净重与换算容重计算商品混凝土方量，核对送货量偏差并生成不可变确定量计算快照。',
    capabilities: [
      {
        id: 'cap_concrete_qty',
        name: '混凝土方量认定与容差校验',
        icon: 'Calculator',
        description: '执行密度换算与偏差校验，返回 PASS 或 OVER_TOLERANCE',
        resultCodes: [
          { code: 'PASS', label: '偏差在容差内', tone: 'green' },
          { code: 'OVER_TOLERANCE', label: '偏差超限需审批', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_density_calc',
        name: '净重转方量计算',
        kind: 'common',
        icon: 'Calculator',
        description: '净重(kg) ÷ 换算容重(kg/m³)，保留 2 位小数',
        paramsSchema: [
          { key: 'density', label: '换算容重', type: 'number', unit: 'kg/m³', min: 1800, max: 3000, defaultValue: 2400, hint: 'C35 常规示范值 2400，试点前须业务负责人签字确认' }
        ]
      },
      {
        id: 'cmp_tolerance_check',
        name: '数量偏差容差校验',
        kind: 'common',
        icon: 'ShieldCheck',
        description: '对比实测确定量与供方送货单量，超限时返回 OVER_TOLERANCE',
        paramsSchema: [
          { key: 'tolerance', label: '允许数量偏差', type: 'number', unit: '%', min: 0, max: 20, defaultValue: 2 }
        ]
      },
      {
        id: 'cmp_snapshot_lock',
        name: '确定量快照固化',
        kind: 'common',
        icon: 'LockKeyhole',
        description: '固化计算公式、参数值与插件版本，供结算草稿只读引用',
        paramsSchema: [
          { key: 'precision', label: '数量保留小数位', type: 'number', unit: '位', min: 1, max: 4, defaultValue: 2 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:calc-receipt',
        name: '确定量计算依据卡',
        icon: 'Calculator',
        description: '插件专用核验卡：毛重/皮重/净重、换算公式、容差对比与锁定状态',
        previewBadge: '计量插件 V1.2',
        defaultProps: { showFormula: true }
      }
    ]
  },
  {
    id: 'libra-plugin-rebar-calc',
    name: '钢筋计量与理计核验插件',
    jar: 'libra-plugin-rebar-calc-2.1.0.jar',
    version: '2.1.0',
    oldVersions: [],
    official: true,
    author: 'Libra 官方团队',
    dbSchema: 'schema_rebar_calc',
    installed: true,
    installedAt: '2026-11-26',
    summary: '支持钢筋磅计净重折吨（3 位小数）与吊牌理计交叉比对，超负差自动阻断。',
    capabilities: [
      {
        id: 'cap_rebar_qty',
        name: '钢筋净重计量与负差校验',
        icon: 'Ruler',
        description: '净重折吨并校验允许负差，返回 PASS 或 OVER_TOLERANCE',
        resultCodes: [
          { code: 'PASS', label: '负差合格', tone: 'green' },
          { code: 'OVER_TOLERANCE', label: '偏差超限需审批', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_rebar_ton_calc',
        name: '钢筋净重折吨计算',
        kind: 'common',
        icon: 'Scale3D',
        description: '净重(kg) ÷ 1000，保留 3 位小数，支持吊牌理计辅助对比',
        paramsSchema: [
          { key: 'unitFactor', label: '换算系数', type: 'number', unit: 'kg/t', min: 1000, max: 1000, defaultValue: 1000 },
          { key: 'checkBundleTag', label: '核验钢厂吊牌炉批号', type: 'boolean', defaultValue: true }
        ]
      }
    ],
    widgets: []
  },
  {
    id: 'libra-plugin-site-matters',
    name: '现场验收与出门条事项插件',
    jar: 'libra-plugin-site-matters-1.1.0.jar',
    version: '1.1.0',
    oldVersions: [],
    official: true,
    author: 'Libra 官方团队',
    dbSchema: 'schema_site_matters',
    installed: true,
    installedAt: '2026-12-05',
    summary: '承载卸货验收、电子签名存证、异常申请、复核与出门条放行许可（带类型、范围、有效期）。',
    capabilities: [
      {
        id: 'cap_unload_inspect',
        name: '现场卸货与质量验收',
        icon: 'PackageCheck',
        description: '由现场成员核验规格、浇筑/使用部位及自定义 AMIS 表单字段',
        resultCodes: [
          { code: 'PASS', label: '验收通过', tone: 'green' },
          { code: 'REJECT_LOAD', label: '退货/现场异常', tone: 'orange' }
        ]
      },
      {
        id: 'cap_return_count',
        name: '周材退租清点与损毁核验',
        icon: 'PackageOpen',
        description: '核对退租数量、完好率与扣损说明，形成离场确定量',
        resultCodes: [
          { code: 'PASS', label: '清点完成', tone: 'green' },
          { code: 'DAMAGE_REVIEW', label: '存在损毁需复核', tone: 'orange' }
        ]
      },
      {
        id: 'cap_gate_pass',
        name: '出门条放行许可核发',
        icon: 'BadgeCheck',
        description: '生成带类型、放行范围与有效期的出门条许可，供门岗核销',
        resultCodes: [
          { code: 'PASS', label: '许可已签发', tone: 'green' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_form_validate',
        name: 'AMIS 验收表单服务端校验',
        kind: 'common',
        icon: 'ListChecks',
        description: '服务端强校验当前节点 AMIS 表单的必填项与范围约束（D-01）',
        paramsSchema: [
          { key: 'requireUnloadCheck', label: '强制确认卸空勾选', type: 'boolean', defaultValue: true }
        ]
      },
      {
        id: 'cmp_return_damage_calc',
        name: '周材退租净量与损毁判定',
        kind: 'common',
        icon: 'PackageOpen',
        description: '校验退租数量并判断损毁比例是否超过复核阈值',
        paramsSchema: [
          { key: 'maxDamagePct', label: '免复核最大损毁率', type: 'number', unit: '%', min: 0, max: 30, defaultValue: 3 }
        ]
      },
      {
        id: 'cmp_gate_pass_issue',
        name: '出门条许可签发',
        kind: 'common',
        icon: 'BadgeCheck',
        description: '签发带有效期的出门条凭证（不等同于审批通过，D-20）',
        paramsSchema: [
          { key: 'passType', label: '出门条类型', type: 'select', defaultValue: '周材退租离场', options: [{ value: '周材退租离场', label: '周材退租离场' }, { value: '废旧物资外运', label: '废旧物资外运' }, { value: '调拨出场', label: '项目调拨出场' }] },
          { key: 'validHours', label: '放行有效期', type: 'number', unit: '小时', min: 1, max: 48, defaultValue: 4 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:e-sign',
        name: '现场电子手写签名板',
        icon: 'Signature',
        description: '插件专用手写签字组件：供司机或现场验收员手写签名并留证',
        previewBadge: '事项插件 V1.1',
        defaultProps: { signerRole: '送货司机 / 现场验收人' }
      },
      {
        id: 'plugin:gate-pass',
        name: '出门条放行许可卡',
        icon: 'BadgeCheck',
        description: '插件专用许可凭证卡：展示放行编号、类型、有效期与门岗核销码',
        previewBadge: '事项插件 V1.1',
        defaultProps: { showQr: true }
      }
    ]
  },
  {
    id: 'libra-plugin-oa-adapter',
    name: '企业 OA 复杂审批适配插件',
    jar: 'libra-plugin-oa-adapter-1.0.0.jar',
    version: '1.0.0',
    oldVersions: [],
    official: true,
    author: 'Libra 官方团队',
    dbSchema: 'schema_oa_adapter',
    installed: true,
    installedAt: '2026-11-20',
    summary: '通过 Outbox 与幂等回调对接客户现有 OA，承接会签、多级会审等复杂审批（D-16、D-35）。',
    capabilities: [
      {
        id: 'cap_oa_wait',
        name: '外部 OA 审批等待节点',
        icon: 'ExternalLink',
        description: '发起 OA 流程并挂起 Flowable 实例，待幂等回调后恢复',
        resultCodes: [
          { code: 'APPROVED', label: 'OA 审批通过', tone: 'green' },
          { code: 'REJECTED', label: 'OA 驳回', tone: 'red' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_oa_outbox_push',
        name: 'OA Outbox 事务消息投递',
        kind: 'common',
        icon: 'Send',
        description: '提交本地事务后异步推送 OA，保证幂等不重复改单',
        paramsSchema: [
          { key: 'oaTemplateCode', label: '外部 OA 流程编码', type: 'text', defaultValue: 'OA_SITE_EXCEPTION_V2' }
        ]
      }
    ],
    widgets: []
  },
  // Installable Unofficial Plugin (proves D-28: open install, source tag, installer bears risk!)
  {
    id: 'vendor-slump-ai',
    name: '混凝土坍落度 AI 视觉检测插件',
    jar: 'vendor-slump-ai-0.9.0.jar',
    version: '0.9.0',
    oldVersions: [],
    official: false,
    author: '第三方生态作者 · 智建算法组',
    dbSchema: 'schema_ext_slump_ai',
    installed: false,
    installedAt: '',
    summary: '非官方扩展插件：接入卸料口视觉模型估算坍落度并比对设计区间。安装后可直接在 LiteFlow 组件链与 AMIS 页面设计器中选用。',
    capabilities: [
      {
        id: 'cap_slump_ai_check',
        name: '坍落度 AI 抽检核验',
        icon: 'Sparkles',
        description: '调用视觉模型识别坍落度并校验设计区间，返回 PASS 或 SLUMP_OUT_OF_RANGE',
        resultCodes: [
          { code: 'PASS', label: '坍落度合格', tone: 'green' },
          { code: 'SLUMP_OUT_OF_RANGE', label: '坍落度超标', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_slump_ai_eval',
        name: '坍落度区间合规校验',
        kind: 'common',
        icon: 'Sparkles',
        description: '校核实测或 AI 识别坍落度是否在 [最小, 最大] mm 区间内',
        paramsSchema: [
          { key: 'minSlump', label: '最小坍落度', type: 'number', unit: 'mm', min: 60, max: 240, defaultValue: 140 },
          { key: 'maxSlump', label: '最大坍落度', type: 'number', unit: 'mm', min: 100, max: 260, defaultValue: 200 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:slump-ai-cam',
        name: '坍落度 AI 识别仪（非官方）',
        icon: 'Sparkles',
        description: '第三方插件专用组件：展示卸料口坍落度识别值与合格区间指示',
        previewBadge: '非官方插件 V0.9',
        defaultProps: { targetRange: '140 ~ 200 mm' }
      }
    ]
  },
  // Installable Official Plugin for Waste/Scrap expansion (D-11)
  {
    id: 'libra-plugin-scrap-grading',
    name: '废旧物资分拣定级插件',
    jar: 'libra-plugin-scrap-grading-1.0.0.jar',
    version: '1.0.0',
    oldVersions: [],
    official: true,
    author: 'Libra 官方团队',
    dbSchema: 'schema_scrap_grading',
    installed: false,
    installedAt: '',
    summary: '官方扩展插件：面向废旧钢筋头、废模板外运场景，提供含杂扣重与品类定级计算组件。',
    capabilities: [
      {
        id: 'cap_scrap_grade',
        name: '废旧物资含杂扣重认定',
        icon: 'Archive',
        description: '按现场含杂比例扣重并固化外运确定量',
        resultCodes: [
          { code: 'PASS', label: '扣重认定完成', tone: 'green' },
          { code: 'HIGH_IMPURITY', label: '含杂率过高需复核', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_impurity_deduct',
        name: '废旧含杂率扣重计算',
        kind: 'common',
        icon: 'Archive',
        description: '从地磅净重中扣除含杂比例，超阈值触发复核结果码',
        paramsSchema: [
          { key: 'deductPct', label: '默认含杂扣重比例', type: 'number', unit: '%', min: 0, max: 30, defaultValue: 5 },
          { key: 'reviewAbovePct', label: '触发复核阈值', type: 'number', unit: '%', min: 1, max: 50, defaultValue: 10 }
        ]
      }
    ],
    widgets: []
  }
];

// D-08, D-17: External read-only supply basis + local quota
const ORDERS = {
  mix: {
    key: 'mix',
    name: '商品混凝土',
    spec: 'C35',
    vendor: '杭州恒筑商品混凝土有限公司',
    unit: 'm³',
    price: 425,
    note: '2 号楼 · 地下室底板',
    code: 'PO-202612-0186',
    sourceSys: '外部 ERP · 采购订单',
    planned: 1200,
    base: 832,
    qty: 8,
    gross: 36840,
    tare: 17640,
    precision: 2
  },
  steel: {
    key: 'steel',
    name: '螺纹钢筋',
    spec: 'HRB400E Φ20',
    vendor: '浙江泰和钢材有限公司',
    unit: 't',
    price: 3620,
    note: '3 号楼 · 主体结构',
    code: 'PO-202612-0213',
    sourceSys: '外部 CLM · 供货合同行',
    planned: 300,
    base: 105,
    qty: 20.2,
    gross: 31860,
    tare: 11680,
    precision: 3
  },
  return: {
    key: 'return',
    name: '盘扣脚手架周材',
    spec: 'Φ48×3.2 立杆/横杆',
    vendor: '宁波通达周转材料租赁有限公司',
    unit: 't',
    price: 26,
    note: '1 号楼 · 外架拆除退租',
    code: 'RENT-202611-0092',
    sourceSys: '外部 ERP · 租赁退场指令',
    planned: 180,
    base: 64.5,
    qty: 12.5,
    gross: 24800,
    tare: 12300,
    precision: 2
  }
};

// D-11: Legacy 53 business types mapping sample
const LEGACY_53_MAP = [
  { legacy: '01 商品混凝土磅计收货 / 02 泵送商混 / 03 夜间商混', target: '商品混凝土收货 V3', how: '同一 Flowable 模板 + 混凝土容重插件，夜间仅切换审批人参数' },
  { legacy: '07 钢筋磅计 / 08 钢筋理计 / 09 盘螺收货', target: '螺纹钢筋收货 V2', how: '复用称重插件，数量认定节点挂载钢筋计量插件 V2.1' },
  { legacy: '21 钢管退租 / 22 扣件退租 / 23 盘扣退场 / 24 顶托退租', target: '周材退租离场 V1', how: '离场方向物资收发单 + 退租清点插件 + 出门条许可节点' },
  { legacy: '31 废钢筋外运 / 32 废模板外运', target: '废旧物资外运（可由模板克隆组装）', how: '安装废旧分拣插件 + 称重插件 + 出门条核发' },
  { legacy: '41 独立过磅（无订单） / 42 项目间调拨进场', target: '独立过磅模板 / 调拨模板', how: '裁剪供货依据节点或切换调拨指令投影，不写死新模块' },
  { legacy: '50 历史手工补录（旧系统特例）', target: '明确停用（审计退场）', how: '按 D-01/D-11 停用无证据手工补录，历史单留在旧库只读查询' }
];

// Initial Business Templates (each is a full runnable Flowable + LiteFlow + AMIS bundle)
function createInitialTemplates() {
  return {
    mix: {
      key: 'mix',
      name: '商品混凝土收货',
      orderKey: 'mix',
      version: 3,
      publishedAt: '2026-12-15 16:40',
      summary: '双向过磅 + 卸货验收 + 密度换算方量 + 超差/告警自动走简单审批节点',
      pluginPins: {
        'libra-plugin-supply-quota': '1.3.0',
        'libra-plugin-weighing': '2.4.0',
        'libra-plugin-concrete-calc': '1.2.0',
        'libra-plugin-site-matters': '1.1.0'
      },
      flow: {
        nodes: [
          { id: 'n_start', type: 'start', label: '车辆到场', x: 16, y: 42 },
          {
            id: 'n_weigh_in', type: 'task', label: '进场称重', x: 148, y: 26,
            capabilityId: 'cap_weigh_gross', chainId: 'chain_weigh_in', pageId: 'page_weigh_in',
            actionLabel: '确认毛重'
          },
          {
            id: 'n_gw_alarm', type: 'gateway', label: '告警网关', x: 334, y: 32,
            sourceResultSource: 'cap_weigh_gross'
          },
          {
            id: 'n_approve_alarm', type: 'approval', label: '设备告警审批', x: 300, y: 168,
            approver: '周明远'
          },
          {
            id: 'n_unload', type: 'task', label: '卸货验收', x: 454, y: 26,
            capabilityId: 'cap_unload_inspect', chainId: 'chain_unload', pageId: 'page_unload',
            actionLabel: '确认验收'
          },
          {
            id: 'n_weigh_out', type: 'task', label: '出场称重', x: 454, y: 288,
            capabilityId: 'cap_weigh_tare', chainId: 'chain_weigh_out', pageId: 'page_weigh_out',
            actionLabel: '确认皮重'
          },
          {
            id: 'n_qty', type: 'task', label: '数量认定', x: 268, y: 288,
            capabilityId: 'cap_concrete_qty', chainId: 'chain_qty_mix', pageId: 'page_qty_mix',
            actionLabel: '确认收货'
          },
          {
            id: 'n_gw_tol', type: 'gateway', label: '容差网关', x: 150, y: 294,
            sourceResultSource: 'cap_concrete_qty'
          },
          {
            id: 'n_approve_tol', type: 'approval', label: '超差审批', x: 116, y: 400,
            approver: '周明远'
          },
          { id: 'n_end', type: 'end', label: '锁定确定量', x: 16, y: 304, endAction: 'lock_qty' }
        ],
        edges: [
          { id: 'e1', from: 'n_start', to: 'n_weigh_in', conditionCode: '', label: '预留额度' },
          { id: 'e2', from: 'n_weigh_in', to: 'n_gw_alarm', conditionCode: '', label: '' },
          { id: 'e3', from: 'n_gw_alarm', to: 'n_unload', conditionCode: 'PASS', label: 'PASS' },
          { id: 'e4', from: 'n_gw_alarm', to: 'n_approve_alarm', conditionCode: 'DEVICE_ALARM', label: 'DEVICE_ALARM' },
          { id: 'e5', from: 'n_approve_alarm', to: 'n_unload', conditionCode: 'APPROVED', label: '通过放行' },
          { id: 'e6', from: 'n_unload', to: 'n_weigh_out', conditionCode: 'PASS', label: '验收通过' },
          { id: 'e7', from: 'n_weigh_out', to: 'n_qty', conditionCode: 'PASS', label: '皮重确认' },
          { id: 'e8', from: 'n_qty', to: 'n_gw_tol', conditionCode: '', label: '' },
          { id: 'e9', from: 'n_gw_tol', to: 'n_end', conditionCode: 'PASS', label: 'PASS' },
          { id: 'e10', from: 'n_gw_tol', to: 'n_approve_tol', conditionCode: 'OVER_TOLERANCE', label: 'OVER_TOLERANCE' },
          { id: 'e11', from: 'n_approve_tol', to: 'n_end', conditionCode: 'APPROVED', label: '批准锁定' }
        ]
      },
      chains: {
        chain_weigh_in: {
          id: 'chain_weigh_in',
          name: '进场毛重采集与告警链',
          description: '在进场称重单次提交内并行校验稳态读数与双向抓拍，再按模板策略判定设备告警。',
          items: [
            { uid: 'ci_1', type: 'node', compId: 'cmp_lpr_match', enabled: true, params: { strictPlate: true } },
            {
              uid: 'ci_2', type: 'when', label: '并行采集与稳态校验',
              children: [
                { uid: 'ci_2a', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 20 } },
                { uid: 'ci_2b', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
              ]
            },
            {
              uid: 'ci_3', type: 'if',
              conditionCompId: 'cmp_alarm_policy', conditionParams: { alarmAction: 'review' },
              trueCompId: 'cmp_pause_approval', trueParams: {},
              falseCompId: 'cmp_record_only', falseParams: {}
            }
          ]
        },
        chain_unload: {
          id: 'chain_unload',
          name: '卸货验收表单校验链',
          description: '校验现场勾选与自定义 AMIS 表单字段，确认卸空后放行出场称重。',
          items: [
            { uid: 'ci_u1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } }
          ]
        },
        chain_weigh_out: {
          id: 'chain_weigh_out',
          name: '出场皮重采集链',
          description: '空车上磅稳态校验与出场抓拍留证。',
          items: [
            {
              uid: 'ci_o1', type: 'when', label: '皮重与出场留证并行',
              children: [
                { uid: 'ci_o1a', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 20 } },
                { uid: 'ci_o1b', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
              ]
            }
          ]
        },
        chain_qty_mix: {
          id: 'chain_qty_mix',
          name: '商混密度换算与容差认定链',
          description: '按插件参数换算方量、比对送货单偏差并固化计算快照。',
          items: [
            { uid: 'ci_q1', type: 'node', compId: 'cmp_density_calc', enabled: true, params: { density: 2400 } },
            { uid: 'ci_q2', type: 'node', compId: 'cmp_tolerance_check', enabled: true, params: { tolerance: 2 } },
            { uid: 'ci_q3', type: 'node', compId: 'cmp_snapshot_lock', enabled: true, params: { precision: 2 } }
          ]
        }
      },
      pages: {
        page_weigh_in: {
          id: 'page_weigh_in',
          name: '进场称重作业页',
          pageKind: 'hybrid',
          description: '插件专用地磅读数仪与双路视频监控，结合 AMIS 备注字段。',
          blocks: [
            { uid: 'b_w1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '地磅实时读数仪', width: 'full', props: { showCurve: true, stage: 'gross' } },
            { uid: 'b_w2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '进场双路监控抓拍', width: 'full', props: { showRear: true } }
          ]
        },
        page_unload: {
          id: 'page_unload',
          name: '卸货验收表单页',
          pageKind: 'amis-form',
          description: '标准 AMIS 表单，可自由增删坍落度、浇筑部位、电子签名等字段。',
          blocks: [
            { uid: 'b_u1', source: 'amis', type: 'alert', label: '现场验收提示', level: 'info', text: '请核对搅拌站随车送货单、混凝土标号及浇筑部位，确认卸空后提交。', width: 'full' },
            { uid: 'b_u2', source: 'amis', type: 'input-text', name: 'pourLocation', label: '实测浇筑部位', defaultValue: '2 号楼 · 地下室底板', required: true, placeholder: '输入具体轴线或楼层部位', width: 'half' },
            { uid: 'b_u3', source: 'amis', type: 'select', name: 'pumpType', label: '卸料方式', defaultValue: '汽车泵送', options: ['汽车泵送', '地泵泵送', '塔吊料斗', '自卸直倒'], required: true, width: 'half' },
            { uid: 'b_u4', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已核对物资规格、送货单和卸货部位，车辆已卸空', required: true, defaultValue: false, width: 'full' },
            { uid: 'b_u5', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '卸货现场实时画面', width: 'full', props: { showRear: true } }
          ]
        },
        page_weigh_out: {
          id: 'page_weigh_out',
          name: '出场称重作业页',
          pageKind: 'hybrid',
          description: '空车皮重稳态采集与出场抓拍。',
          blocks: [
            { uid: 'b_o1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '空车皮重读数仪', width: 'full', props: { showCurve: true, stage: 'tare' } },
            { uid: 'b_o2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '出场双路监控抓拍', width: 'full', props: { showRear: true } }
          ]
        },
        page_qty_mix: {
          id: 'page_qty_mix',
          name: '数量认定确认页',
          pageKind: 'hybrid',
          description: '确定量计算插件卡 + 备注说明，确认后数量永久锁定。',
          blocks: [
            { uid: 'b_q1', source: 'plugin', type: 'plugin:calc-receipt', pluginId: 'libra-plugin-concrete-calc', label: '确定量计算与容差卡', width: 'full', props: { showFormula: true } },
            { uid: 'b_q2', source: 'amis', type: 'textarea', name: 'qtyRemark', label: '数量认定备注（选填）', placeholder: '如有余料回退或特殊情况可在此补充留痕', required: false, width: 'full' }
          ]
        }
      }
    },

    steel: {
      key: 'steel',
      name: '螺纹钢筋收货',
      orderKey: 'steel',
      version: 2,
      publishedAt: '2026-12-11 10:15',
      summary: '复用同一套称重插件，替换数量认定节点为钢筋净重折吨插件（3 位小数，1% 容差）。',
      pluginPins: {
        'libra-plugin-supply-quota': '1.3.0',
        'libra-plugin-weighing': '2.4.0',
        'libra-plugin-rebar-calc': '2.1.0',
        'libra-plugin-site-matters': '1.1.0'
      },
      flow: {
        nodes: [
          { id: 'n_start', type: 'start', label: '车辆到场', x: 24, y: 42 },
          {
            id: 'n_weigh_in', type: 'task', label: '进场称重', x: 185, y: 28,
            capabilityId: 'cap_weigh_gross', chainId: 'chain_weigh_in', pageId: 'page_weigh_in',
            actionLabel: '确认毛重'
          },
          {
            id: 'n_unload', type: 'task', label: '卸货与吊牌核验', x: 395, y: 28,
            capabilityId: 'cap_unload_inspect', chainId: 'chain_unload', pageId: 'page_unload_steel',
            actionLabel: '确认验收'
          },
          {
            id: 'n_weigh_out', type: 'task', label: '出场称重', x: 520, y: 220,
            capabilityId: 'cap_weigh_tare', chainId: 'chain_weigh_out', pageId: 'page_weigh_out',
            actionLabel: '确认皮重'
          },
          {
            id: 'n_qty', type: 'task', label: '钢筋数量认定', x: 315, y: 220,
            capabilityId: 'cap_rebar_qty', chainId: 'chain_qty_steel', pageId: 'page_qty_steel',
            actionLabel: '确认收货'
          },
          {
            id: 'n_gw_tol', type: 'gateway', label: '负差网关', x: 175, y: 226,
            sourceResultSource: 'cap_rebar_qty'
          },
          {
            id: 'n_approve_tol', type: 'approval', label: '负差审批', x: 140, y: 350,
            approver: '陈璐'
          },
          { id: 'n_end', type: 'end', label: '锁定确定量', x: 24, y: 235, endAction: 'lock_qty' }
        ],
        edges: [
          { id: 'se1', from: 'n_start', to: 'n_weigh_in', conditionCode: '', label: '预留额度' },
          { id: 'se2', from: 'n_weigh_in', to: 'n_unload', conditionCode: 'PASS', label: '毛重确认' },
          { id: 'se3', from: 'n_unload', to: 'n_weigh_out', conditionCode: 'PASS', label: '吊牌核验通过' },
          { id: 'se4', from: 'n_weigh_out', to: 'n_qty', conditionCode: 'PASS', label: '皮重确认' },
          { id: 'se5', from: 'n_qty', to: 'n_gw_tol', conditionCode: '', label: '' },
          { id: 'se6', from: 'n_gw_tol', to: 'n_end', conditionCode: 'PASS', label: 'PASS' },
          { id: 'se7', from: 'n_gw_tol', to: 'n_approve_tol', conditionCode: 'OVER_TOLERANCE', label: 'OVER_TOLERANCE' },
          { id: 'se8', from: 'n_approve_tol', to: 'n_end', conditionCode: 'APPROVED', label: '批准锁定' }
        ]
      },
      chains: {
        chain_weigh_in: {
          id: 'chain_weigh_in',
          name: '钢筋进场称重链',
          description: '车牌核验 + 稳态毛重 + 双向抓拍',
          items: [
            { uid: 'si_1', type: 'node', compId: 'cmp_lpr_match', enabled: true, params: { strictPlate: true } },
            {
              uid: 'si_2', type: 'when', label: '称重抓拍并行',
              children: [
                { uid: 'si_2a', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 10 } },
                { uid: 'si_2b', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
              ]
            },
            {
              uid: 'si_3', type: 'if',
              conditionCompId: 'cmp_alarm_policy', conditionParams: { alarmAction: 'review' },
              trueCompId: 'cmp_pause_approval', trueParams: {},
              falseCompId: 'cmp_record_only', falseParams: {}
            }
          ]
        },
        chain_unload: {
          id: 'chain_unload',
          name: '吊牌与外观验收链',
          description: '校验炉批号与外观质保书勾选',
          items: [
            { uid: 'si_u1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } }
          ]
        },
        chain_weigh_out: {
          id: 'chain_weigh_out',
          name: '空车皮重采集链',
          description: '钢筋卸货后空车称重留证',
          items: [
            { uid: 'si_o1', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 10 } },
            { uid: 'si_o2', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
          ]
        },
        chain_qty_steel: {
          id: 'chain_qty_steel',
          name: '钢筋净重折吨与负差链',
          description: '净重除以 1000 折吨（保留 3 位小数），执行 1% 负差控制。',
          items: [
            { uid: 'si_q1', type: 'node', compId: 'cmp_rebar_ton_calc', enabled: true, params: { unitFactor: 1000, checkBundleTag: true } },
            { uid: 'si_q2', type: 'node', compId: 'cmp_tolerance_check', enabled: true, params: { tolerance: 1 } },
            { uid: 'si_q3', type: 'node', compId: 'cmp_snapshot_lock', enabled: true, params: { precision: 3 } }
          ]
        }
      },
      pages: {
        page_weigh_in: {
          id: 'page_weigh_in',
          name: '钢筋进场称重页',
          pageKind: 'hybrid',
          description: '复用称重插件读数仪与双路相机。',
          blocks: [
            { uid: 'sb_w1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '地磅实时读数仪', width: 'full', props: { showCurve: true, stage: 'gross' } },
            { uid: 'sb_w2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '双路监控抓拍', width: 'full', props: { showRear: true } }
          ]
        },
        page_unload_steel: {
          id: 'page_unload_steel',
          name: '钢筋卸货与吊牌验收页',
          pageKind: 'amis-form',
          description: 'AMIS 配置的钢筋专有验收字段（炉批号、捆数、质保书）。',
          blocks: [
            { uid: 'sb_u1', source: 'amis', type: 'input-text', name: 'batchNo', label: '钢厂炉批号', defaultValue: 'SG-202612-8841', required: true, width: 'half' },
            { uid: 'sb_u2', source: 'amis', type: 'input-number', name: 'bundleCount', label: '实收捆数', defaultValue: 10, unit: '捆', required: true, width: 'half' },
            { uid: 'sb_u3', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已核对钢筋牌号 HRB400E、吊牌炉批号及质保书，车辆已卸空', required: true, defaultValue: false, width: 'full' },
            { uid: 'sb_u4', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '卸货现场抓拍', width: 'full', props: { showRear: true } }
          ]
        },
        page_weigh_out: {
          id: 'page_weigh_out',
          name: '钢筋出场称重页',
          pageKind: 'hybrid',
          description: '空车皮重采集。',
          blocks: [
            { uid: 'sb_o1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '空车皮重读数仪', width: 'full', props: { showCurve: true, stage: 'tare' } },
            { uid: 'sb_o2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '出场双路抓拍', width: 'full', props: { showRear: true } }
          ]
        },
        page_qty_steel: {
          id: 'page_qty_steel',
          name: '钢筋确定量认定页',
          pageKind: 'hybrid',
          description: '展示净重折吨与 1% 容差校验。',
          blocks: [
            { uid: 'sb_q1', source: 'plugin', type: 'plugin:calc-receipt', pluginId: 'libra-plugin-concrete-calc', label: '钢筋确定量核算卡', width: 'full', props: { showFormula: true } }
          ]
        }
      }
    },

    return: {
      key: 'return',
      name: '周材退租离场',
      orderKey: 'return',
      version: 1,
      publishedAt: '2026-12-14 09:20',
      summary: '展示离场业务组装能力：清点验收 + 过磅计量 + 指定成员审核 + 出门条许可签发（D-15、D-20）。',
      pluginPins: {
        'libra-plugin-weighing': '2.4.0',
        'libra-plugin-site-matters': '1.1.0'
      },
      flow: {
        nodes: [
          { id: 'n_start', type: 'start', label: '退租进场', x: 24, y: 50 },
          {
            id: 'n_count', type: 'task', label: '装车清点与损毁核验', x: 185, y: 36,
            capabilityId: 'cap_return_count', chainId: 'chain_return_count', pageId: 'page_return_count',
            actionLabel: '提交清点'
          },
          {
            id: 'n_weigh_out', type: 'task', label: '离场复磅计量', x: 405, y: 36,
            capabilityId: 'cap_weigh_gross', chainId: 'chain_return_weigh', pageId: 'page_weigh_in',
            actionLabel: '确认离场重'
          },
          {
            id: 'n_approve_exit', type: 'approval', label: '离场放行审批', x: 405, y: 210,
            approver: '周明远'
          },
          {
            id: 'n_gate_pass', type: 'task', label: '签发电子出门条', x: 185, y: 210,
            capabilityId: 'cap_gate_pass', chainId: 'chain_gate_pass', pageId: 'page_gate_pass',
            actionLabel: '签发并放行'
          },
          { id: 'n_end', type: 'end', label: '离场锁定', x: 24, y: 224, endAction: 'issue_gate_pass' }
        ],
        edges: [
          { id: 're1', from: 'n_start', to: 'n_count', conditionCode: '', label: '开始装车' },
          { id: 're2', from: 'n_count', to: 'n_weigh_out', conditionCode: 'PASS', label: '清点完成' },
          { id: 're3', from: 'n_weigh_out', to: 'n_approve_exit', conditionCode: 'PASS', label: '计量完成' },
          { id: 're4', from: 'n_approve_exit', to: 'n_gate_pass', conditionCode: 'APPROVED', label: '同意离场' },
          { id: 're5', from: 'n_gate_pass', to: 'n_end', conditionCode: 'PASS', label: '核发许可' }
        ]
      },
      chains: {
        chain_return_count: {
          id: 'chain_return_count',
          name: '周材清点与损毁校验链',
          description: '校验退租数量与损毁率上限',
          items: [
            { uid: 'ri_1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } },
            { uid: 'ri_2', type: 'node', compId: 'cmp_return_damage_calc', enabled: true, params: { maxDamagePct: 3 } }
          ]
        },
        chain_return_weigh: {
          id: 'chain_return_weigh',
          name: '退租离场称重链',
          description: '稳态称重 + 双向抓拍',
          items: [
            {
              uid: 'ri_w1', type: 'when', label: '离场称重抓拍并行',
              children: [
                { uid: 'ri_w1a', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 20 } },
                { uid: 'ri_w1b', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
              ]
            }
          ]
        },
        chain_gate_pass: {
          id: 'chain_gate_pass',
          name: '出门条许可签发链',
          description: '生成带类型与 4 小时有效期的门岗放行许可',
          items: [
            { uid: 'ri_g1', type: 'node', compId: 'cmp_gate_pass_issue', enabled: true, params: { passType: '周材退租离场', validHours: 4 } }
          ]
        }
      },
      pages: {
        page_return_count: {
          id: 'page_return_count',
          name: '周材退租清点页',
          pageKind: 'hybrid',
          description: 'AMIS 清点表单 + 电子手写签名板插件。',
          blocks: [
            { uid: 'rb_1', source: 'amis', type: 'input-number', name: 'returnBundle', label: '退租总件数', defaultValue: 420, unit: '根', required: true, width: 'half' },
            { uid: 'rb_2', source: 'amis', type: 'input-number', name: 'damagePct', label: '变形/损毁率估算', defaultValue: 1.5, unit: '%', required: true, width: 'half' },
            { uid: 'rb_3', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '租赁双方已现场复点数目与外观完好情况', required: true, defaultValue: false, width: 'full' },
            { uid: 'rb_4', source: 'plugin', type: 'plugin:e-sign', pluginId: 'libra-plugin-site-matters', label: '租赁方与现场双签确认', width: 'full', props: { signerRole: '退租车司机 / 物资员' } }
          ]
        },
        page_weigh_in: {
          id: 'page_weigh_in',
          name: '离场复磅页',
          pageKind: 'hybrid',
          description: '复用称重插件采集离场总重。',
          blocks: [
            { uid: 'rb_w1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '地磅实时读数仪', width: 'full', props: { showCurve: true, stage: 'gross' } },
            { uid: 'rb_w2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '离场双路抓拍', width: 'full', props: { showRear: true } }
          ]
        },
        page_gate_pass: {
          id: 'page_gate_pass',
          name: '电子出门条核发页',
          pageKind: 'hybrid',
          description: '展示出门条许可范围与有效期，门岗扫码核销放行。',
          blocks: [
            { uid: 'rb_g1', source: 'plugin', type: 'plugin:gate-pass', pluginId: 'libra-plugin-site-matters', label: '出门条放行许可凭证', width: 'full', props: { showQr: true } },
            { uid: 'rb_g2', source: 'amis', type: 'select', name: 'exitGate', label: '指定放行门岗', defaultValue: '东门 1 号门岗', options: ['东门 1 号门岗', '南门 2 号门岗'], required: true, width: 'full' }
          ]
        }
      }
    }
  };
}

// D-13, D-43: Rust edge gateway + central device access layer (all 7 capabilities)
const DEVICES = [
  { id: 'WB-01', name: '地磅传感器', kind: '称重', protocol: 'RS485 / Modbus-RTU', gateway: 'GW-EAST-01 (Rust)', status: '在线', latest: '36,840 kg · 稳态 3.2s', ota: 'v1.4.2' },
  { id: 'LPR-01', name: '进场车牌识别一体机', kind: '车牌识别', protocol: 'TCP / SDK Bridge', gateway: 'GW-EAST-01 (Rust)', status: '在线', latest: '浙A·6K327 (置信度 99.2%)', ota: 'v1.4.2' },
  { id: 'CAM-01', name: '车头全景相机与录像', kind: '相机与录像', protocol: 'RTSP / ONVIF', gateway: 'GW-EAST-01 (Rust)', status: '在线', latest: '1080P@25fps · NVR 同步中', ota: 'v1.4.2' },
  { id: 'CAM-02', name: '车尾全景相机与录像', kind: '相机与录像', protocol: 'RTSP / ONVIF', gateway: 'GW-EAST-01 (Rust)', status: '在线', latest: '1080P@25fps · NVR 同步中', ota: 'v1.4.2' },
  { id: 'BODY-03', name: '验收员执法记录仪', kind: '执法记录仪', protocol: '4G GB28181', gateway: '中心接入层 (Rust)', status: '在线', latest: '林嘉宁佩戴 · 录像待命', ota: 'v2.1.0' },
  { id: 'AI-DH01', name: '大华 AI 压边/防作弊盒', kind: '大华 AI', protocol: 'HTTP Event Stream', gateway: 'GW-EAST-01 (Rust)', status: '在线', latest: '无压边 · 车轮完全入磅', ota: 'v1.8.5' },
  { id: 'RF-01', name: '射频干扰检测仪', kind: '射频检测', protocol: 'UART Telemetry', gateway: 'GW-EAST-01 (Rust)', status: '在线', latest: '频谱正常 (-92 dBm)', ota: 'v1.1.0' }
];

const clone = x => JSON.parse(JSON.stringify(x));
