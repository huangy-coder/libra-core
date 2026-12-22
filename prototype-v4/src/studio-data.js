// Libra Prototype V3 - Unified Domain Model, Multi-Site Config & Plugin Registry

const DAY = '2026-12-17';
const CURRENT_USER = '林嘉宁';

const SITES = [
  {
    id: 0,
    name: '滨江新城二期项目',
    gate: '东门 1 号磅房',
    orderPrefix: 'PO-202612-',
    prefix: 'SF',
    terminal: 'WB-01',
    gateway: 'GW-EAST-01 (Rust)',
    alarmPolicy: 'review',
    summary: '严格管控模式：设备告警阻断作业并转审批，支持坍落度加检与周材退租出门条。'
  },
  {
    id: 1,
    name: '城北高架三标段',
    gate: '南门 2 号磅房',
    orderPrefix: 'PO-202611-',
    prefix: 'CB',
    terminal: 'WB-02',
    gateway: 'GW-SOUTH-02 (Rust)',
    alarmPolicy: 'record',
    summary: '高效通行模式：共用同一套称重插件，设备告警仅留证放行，称重后增加取样检测节点。'
  }
];

const SITE_ID = Number(new URLSearchParams(location.search).get('site') === '1');
const SITE = SITES[SITE_ID] || SITES[0];
const STORAGE_KEY = 'libra-v3-site-' + SITE.id;

const clone = x => JSON.parse(JSON.stringify(x));

// Minimal Identity: Admin & Member only, per-person grants
const INITIAL_MEMBERS = [
  { id: 'm_lin', name: '林嘉宁', type: 'member', auth: '公司统一身份 SSO', projects: ['滨江新城二期项目', '城北高架三标段'], perms: ['现场作业', '模板配置', '结算草稿'], status: '正常' },
  { id: 'm_zhou', name: '周明远', type: 'member', auth: '公司统一身份 SSO', projects: ['滨江新城二期项目', '城北高架三标段'], perms: ['现场作业', '异常审批', '出门条核发'], status: '正常' },
  { id: 'm_chen', name: '陈璐', type: 'member', auth: '公司统一身份 SSO', projects: ['滨江新城二期项目'], perms: ['异常审批', '结算审核', '供货依据'], status: '正常' },
  { id: 'm_wang', name: '王志强', type: 'member', auth: '本地账号', projects: ['滨江新城二期项目', '城北高架三标段'], perms: ['现场作业', '设备观测'], status: '正常' },
  { id: 'm_admin', name: '赵承启', type: 'admin', auth: '应急本地管理员', projects: ['全部项目'], perms: ['实例管理', '插件安装', '按人授权', '模板发布'], status: '正常' }
];

const DISPATCH_LISTS = [
  { id: 'dl_exc', name: '滨江二期 · 异常审批备选名单', members: ['周明远', '陈璐'], note: '仅用于流程节点任务分派，名单本身不赋予权限' },
  { id: 'dl_gate', name: '东门 1 号磅房 · 放行复核名单', members: ['周明远', '王志强'], note: '用于出门条放行与现场复核派单' }
];

// Same-process Java JAR capability plugins with independent DB schema ownership
const INITIAL_PLUGINS = [
  {
    id: 'libra-plugin-supply-quota',
    name: '供货依据与收货额度',
    jar: 'libra-plugin-supply-quota-1.3.0.jar',
    version: '1.3.0',
    oldVersions: ['1.2.0'],
    official: true,
    tone: 'blue',
    icon: 'FileText',
    author: 'Libra 官方团队',
    dbSchema: 'schema_supply_quota',
    installed: true,
    installedAt: '2026-11-18',
    summary: '同步外部 ERP / CLM 只读供货依据，本地按订单行维护收货额度（预留、消费、释放与超收控制）。',
    capabilities: [
      {
        id: 'cap_bind_quota',
        name: '进场登记与额度预留',
        icon: 'FileText',
        description: '校验外部只读供货依据状态并按本车申报量预留收货额度',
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
        icon: 'FileSearch',
        description: '验证外部合同或订单投影有效且处于执行中',
        paramsSchema: [
          { key: 'requireActiveOrder', label: '要求订单处于执行中', type: 'boolean', defaultValue: true }
        ]
      },
      {
        id: 'cmp_quota_reserve',
        name: '收货额度预留',
        kind: 'common',
        icon: 'Database',
        description: '扣除已收量与在途预留量，判断是否超收',
        paramsSchema: [
          { key: 'allowOverQuotaPct', label: '允许额度上浮容差', type: 'number', unit: '%', min: 0, max: 20, defaultValue: 0 },
          { key: 'reserveTtlHours', label: '预留自动释放时限', type: 'number', unit: '小时', min: 1, max: 72, defaultValue: 12 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:quota-bar',
        name: '收货额度控制条',
        icon: 'Gauge',
        description: '展示供货依据已收、在途预留与剩余可收额度进度条',
        previewBadge: '额度插件 V1.3',
        defaultProps: { showLegend: true }
      }
    ]
  },
  {
    id: 'libra-plugin-weighing',
    name: '现场称重与影像留证',
    jar: 'libra-plugin-weighing-2.4.0.jar',
    version: '2.4.0',
    oldVersions: ['2.3.1'],
    official: true,
    tone: 'purple',
    icon: 'Gauge',
    author: 'Libra 官方团队',
    dbSchema: 'schema_weighing',
    installed: true,
    installedAt: '2026-12-01',
    summary: '消费 Rust 网关的地磅稳态读数、车牌识别和双路相机抓拍观测事件，按模板策略执行留证或告警路由。',
    capabilities: [
      {
        id: 'cap_weigh_gross',
        name: '进场毛重采集',
        icon: 'Gauge',
        description: '采集稳态毛重、车牌一致性核验与进场抓拍',
        resultCodes: [
          { code: 'PASS', label: '称重通过', tone: 'green' },
          { code: 'DEVICE_ALARM', label: '触发设备告警', tone: 'orange' },
          { code: 'WEIGHT_OVER_LIMIT', label: '重量超过上限', tone: 'orange' }
        ]
      },
      {
        id: 'cap_weigh_tare',
        name: '出场皮重采集',
        icon: 'Gauge',
        description: '采集空车皮重并完成出场抓拍留证',
        resultCodes: [
          { code: 'PASS', label: '皮重确认', tone: 'green' },
          { code: 'DEVICE_ALARM', label: '触发设备告警', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_lpr_cap_router', name: '车牌识别三态路由', kind: 'switch', icon: 'GitBranch',
        description: '按当前网关 LPR 能力切换自动识别、手工核验与故障审批',
        paramsSchema: [{ key: 'strictPlate', label: '车牌不符触发告警', type: 'boolean', defaultValue: true }]
      },
      {
        id: 'cmp_manual_plate_photo', name: '手工车牌与车头照核验', kind: 'common', icon: 'Camera',
        description: '未配置车牌识别时，核验手工登记的车牌与车头影像', paramsSchema: []
      },
      {
        id: 'cmp_lpr_fault_escalate', name: '车牌识别故障上报', kind: 'common', icon: 'TriangleAlert',
        description: '识别设备离线时返回 DEVICE_FAULT，保留故障快照并转人工审批', paramsSchema: []
      },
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
        icon: 'Activity',
        description: '验证 Rust 网关连续稳态窗口与最大抖动幅度',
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
        description: '调用双路全景相机抓拍并写入网关可信时间戳水印',
        paramsSchema: [
          {
            key: 'proofMode',
            label: '抓拍通道策略',
            type: 'select',
            defaultValue: '双向抓拍',
            options: [
              { value: '双向抓拍', label: '车头 + 车尾双向抓拍' },
              { value: '车头抓拍', label: '仅车头单路抓拍' }
            ]
          }
        ]
      },
      {
        id: 'cmp_weight_limit',
        name: '重量上限复核校验',
        kind: 'common',
        icon: 'CircleAlert',
        description: '读数超过设定上限时返回重量超限结果码',
        paramsSchema: [
          { key: 'maxWeightKg', label: '重量上限阈值', type: 'number', unit: 'kg', min: 1000, max: 120000, defaultValue: 45000 }
        ]
      },
      {
        id: 'cmp_alarm_policy',
        name: '设备告警策略判定',
        kind: 'if',
        icon: 'GitBranch',
        description: '按模板参数决定告警仅写入审计留证，或输出阻断结果码转交审批',
        paramsSchema: [
          {
            key: 'alarmAction',
            label: '告警处置方式',
            type: 'select',
            defaultValue: 'review',
            options: [
              { value: 'review', label: '暂停作业并走异常审批' },
              { value: 'record', label: '仅留证并放行继续' }
            ]
          }
        ]
      },
      {
        id: 'cmp_pause_approval',
        name: '输出告警阻断结果码',
        kind: 'common',
        icon: 'TriangleAlert',
        description: '返回 DEVICE_ALARM 结果码交由主流程网关路由审批',
        paramsSchema: []
      },
      {
        id: 'cmp_record_only',
        name: '告警仅写审计留证',
        kind: 'common',
        icon: 'StickyNote',
        description: '记录观测告警影像与日志并返回 PASS，不中断现场作业',
        paramsSchema: []
      }
    ],
    widgets: [
      {
        id: 'plugin:weigh-meter',
        name: '地磅实时读数仪',
        icon: 'Gauge',
        description: '展示实时重量、稳态锁定指示与 30 秒波动曲线',
        previewBadge: '称重插件 V2.4',
        defaultProps: { showCurve: true, stage: 'gross' }
      },
      {
        id: 'plugin:plate-capture',
        name: '智能车牌采集组件',
        icon: 'ScanLine',
        description: '按网关 LPR 三态能力自动切换识别/手工降级/故障审批态',
        previewBadge: '三态自适应 V2.4',
        defaultProps: { requirePhotoOnDegrade: true }
      },
      {
        id: 'plugin:dual-camera',
        name: '双路监控与抓拍视图',
        icon: 'Video',
        description: '车头 / 车尾全景画面、可信时间戳与一键放大查看',
        previewBadge: '称重插件 V2.4',
        defaultProps: { showRear: true }
      }
    ]
  },
  {
    id: 'libra-plugin-concrete-calc',
    name: '数量认定与方量换算',
    jar: 'libra-plugin-concrete-calc-1.2.0.jar',
    version: '1.2.0',
    oldVersions: ['1.1.0'],
    official: true,
    tone: 'blue',
    icon: 'Calculator',
    author: 'Libra 官方团队',
    dbSchema: 'schema_concrete_calc',
    installed: true,
    installedAt: '2026-12-03',
    summary: '按净重、扣重与换算容重计算商品混凝土方量，校验送货量偏差并固化不可变确定量计算快照。',
    capabilities: [
      {
        id: 'cap_concrete_qty',
        name: '混凝土方量认定与容差校验',
        icon: 'Calculator',
        description: '依次执行净重、扣重、密度换算与偏差校验，返回 PASS 或 OVER_TOLERANCE',
        resultCodes: [
          { code: 'PASS', label: '偏差在容差内', tone: 'green' },
          { code: 'OVER_TOLERANCE', label: '偏差超限需审批', tone: 'orange' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_net_weight',
        name: '计算实测净重',
        kind: 'common',
        icon: 'Scale',
        description: '由进场毛重减去出场皮重得出货物净重（kg）',
        paramsSchema: []
      },
      {
        id: 'cmp_density_calc',
        name: '密度换算方量',
        kind: 'common',
        icon: 'Box',
        description: '当前重量 (kg) ÷ 换算容重 (kg/m³)',
        paramsSchema: [
          { key: 'density', label: '换算容重', type: 'number', unit: 'kg/m³', min: 1500, max: 3200, defaultValue: 2400, hint: 'C35 示范容重 2400 kg/m³，试点前须业务确认' }
        ]
      },
      {
        id: 'cmp_cap_to_ship',
        name: '申报量封顶',
        kind: 'common',
        icon: 'ArrowDownToLine',
        description: '取换算数量与供方送货量中的较小值，防止多算',
        paramsSchema: []
      },
      {
        id: 'cmp_tolerance_check',
        name: '数量偏差容差校验',
        kind: 'common',
        icon: 'ShieldCheck',
        description: '比对实测数量与供方送货量，超出允许偏差时返回 OVER_TOLERANCE',
        paramsSchema: [
          { key: 'tolerance', label: '允许数量偏差', type: 'number', unit: '%', min: 0, max: 20, defaultValue: 2 }
        ]
      },
      {
        id: 'cmp_snapshot_lock',
        name: '确定量快照固化',
        kind: 'common',
        icon: 'LockKeyhole',
        description: '固化公式、参数与插件版本快照，供结算草稿只读引用',
        paramsSchema: [
          { key: 'precision', label: '保留小数位', type: 'number', unit: '位', min: 1, max: 4, defaultValue: 2 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:calc-receipt',
        name: '确定量计算依据卡',
        icon: 'Calculator',
        description: '实时展示毛重 / 皮重 / 净重、扣减明细、换算公式与偏差状态',
        previewBadge: '计量插件 V1.2',
        defaultProps: { showFormula: true }
      }
    ]
  },
  {
    id: 'libra-plugin-rebar-calc',
    name: '钢筋计量与理计核验',
    jar: 'libra-plugin-rebar-calc-2.1.0.jar',
    version: '2.1.0',
    oldVersions: [],
    official: true,
    tone: 'purple',
    icon: 'Ruler',
    author: 'Libra 官方团队',
    dbSchema: 'schema_rebar_calc',
    installed: true,
    installedAt: '2026-11-26',
    summary: '支持钢筋净重折吨（3 位小数）与钢厂吊牌炉批号核验，负差超限时自动触发审批路由。',
    capabilities: [
      {
        id: 'cap_rebar_qty',
        name: '钢筋净重折吨与负差校验',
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
        description: '当前净重 (kg) ÷ 1000 折算为吨，支持核验吊牌炉批号',
        paramsSchema: [
          { key: 'unitFactor', label: '折吨换算系数', type: 'number', unit: 'kg/t', min: 1000, max: 1000, defaultValue: 1000 },
          { key: 'checkBundleTag', label: '核验钢厂吊牌炉批号', type: 'boolean', defaultValue: true }
        ]
      }
    ],
    widgets: []
  },
  {
    id: 'libra-plugin-site-matters',
    name: '现场验收与出门条事项',
    jar: 'libra-plugin-site-matters-1.1.0.jar',
    version: '1.1.0',
    oldVersions: [],
    official: true,
    tone: 'teal',
    icon: 'ClipboardCheck',
    author: 'Libra 官方团队',
    dbSchema: 'schema_site_matters',
    installed: true,
    installedAt: '2026-12-05',
    summary: '承载现场检查、取样、卸货验收、自定义表单、电子手写签名与带有效期的电子出门条放行许可。',
    capabilities: [
      {
        id: 'cap_unload_inspect',
        name: '现场卸货与质量验收',
        icon: 'PackageCheck',
        description: '核验物资规格、卸货部位与 AMIS 表单字段，支持附件留痕',
        resultCodes: [
          { code: 'PASS', label: '验收通过', tone: 'green' },
          { code: 'REJECT_LOAD', label: '现场异常', tone: 'orange' }
        ]
      },
      {
        id: 'cap_site_check',
        name: '现场检查与取样',
        icon: 'ClipboardCheck',
        description: '执行进场质量检查、坍落度实测或取样编号记录',
        resultCodes: [
          { code: 'PASS', label: '检查完成', tone: 'green' },
          { code: 'CHECK_FAIL', label: '检查不合格', tone: 'orange' }
        ]
      },
      {
        id: 'cap_custom_form',
        name: '通用表单与现场任务',
        icon: 'PanelsTopLeft',
        description: '适用于安全巡检、零星验收等无车辆绑定场景，纯按 AMIS 表单与组件链执行',
        resultCodes: [
          { code: 'PASS', label: '提交完成', tone: 'green' }
        ]
      },
      {
        id: 'cap_return_count',
        name: '周材退租清点与损毁核验',
        icon: 'PackageOpen',
        description: '清点周转材料件数与损毁比例，形成离场确定量',
        resultCodes: [
          { code: 'PASS', label: '清点完成', tone: 'green' },
          { code: 'DAMAGE_REVIEW', label: '损毁率超标需复核', tone: 'orange' }
        ]
      },
      {
        id: 'cap_gate_pass',
        name: '电子出门条许可核发',
        icon: 'BadgeCheck',
        description: '签发带类型、放行范围与有效期的电子出门条，供门岗扫码核销',
        resultCodes: [
          { code: 'PASS', label: '许可已签发', tone: 'green' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_mobile_qty', name: '现场验收数量核算', kind: 'common', icon: 'Calculator',
        description: '按实收数量或件数与理论单件重折算，扣减后按物料计价单位锁量', paramsSchema: []
      },
      {
        id: 'cmp_form_validate',
        name: '表单必填服务端校验',
        kind: 'common',
        icon: 'ListChecks',
        description: '服务端强校验当前节点 AMIS 表单的必填项与取值范围',
        paramsSchema: [
          { key: 'requireUnloadCheck', label: '强制校验勾选确认项', type: 'boolean', defaultValue: true }
        ]
      },
      {
        id: 'cmp_hint_note',
        name: '作业提醒横幅',
        kind: 'common',
        icon: 'MessageSquareText',
        description: '在现场工作台当前步骤顶部展示操作提醒',
        paramsSchema: [
          { key: 'text', label: '提示内容', type: 'text', defaultValue: '请仔细核对随车单据与现场实物状态' }
        ]
      },
      {
        id: 'cmp_extra_confirm',
        name: '额外确认勾选',
        kind: 'common',
        icon: 'SquareCheckBig',
        description: '要求现场人员在提交前勾选特定安全或合规确认项',
        paramsSchema: [
          { key: 'text', label: '确认条款内容', type: 'text', defaultValue: '我已检查作业区警示标识并确认安全' }
        ]
      },
      {
        id: 'cmp_return_damage_calc',
        name: '周材退租损毁判定',
        kind: 'common',
        icon: 'PackageOpen',
        description: '核算退租净重并判断损毁率是否超过免复核阈值',
        paramsSchema: [
          { key: 'maxDamagePct', label: '免复核最大损毁率', type: 'number', unit: '%', min: 0, max: 30, defaultValue: 3 }
        ]
      },
      {
        id: 'cmp_gate_pass_issue',
        name: '出门条许可签发',
        kind: 'common',
        icon: 'BadgeCheck',
        description: '生成独立放行许可凭证并设定有效时长',
        paramsSchema: [
          {
            key: 'passType',
            label: '出门条类型',
            type: 'select',
            defaultValue: '周材退租离场',
            options: [
              { value: '周材退租离场', label: '周材退租离场' },
              { value: '废旧物资外运', label: '废旧物资外运' },
              { value: '独立过磅放行', label: '独立过磅放行' },
              { value: '项目调拨出场', label: '项目调拨出场' }
            ]
          },
          { key: 'validHours', label: '放行有效期', type: 'number', unit: '小时', min: 1, max: 48, defaultValue: 4 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:e-sign',
        name: '现场电子手写签名板',
        icon: 'Signature',
        description: '供送货司机与现场验收员手写签名并写入证据链',
        previewBadge: '事项插件 V1.1',
        defaultProps: { signerRole: '送货司机 / 现场验收人' }
      },
      {
        id: 'plugin:gate-pass',
        name: '出门条放行许可卡',
        icon: 'BadgeCheck',
        description: '展示放行编号、许可类型、有效期与门岗核销状态',
        previewBadge: '事项插件 V1.1',
        defaultProps: { showQr: true }
      }
    ]
  },
  {
    id: 'libra-plugin-oa-adapter',
    name: '企业 OA 复杂审批适配',
    jar: 'libra-plugin-oa-adapter-1.0.0.jar',
    version: '1.0.0',
    oldVersions: [],
    official: true,
    tone: 'blue',
    icon: 'ExternalLink',
    author: 'Libra 官方团队',
    dbSchema: 'schema_oa_adapter',
    installed: true,
    installedAt: '2026-11-20',
    summary: '通过可靠 Outbox 消息与幂等回调对接企业 OA，承接多级会签、转办等复杂审批场景。',
    capabilities: [
      {
        id: 'cap_oa_wait',
        name: '外部 OA 审批等待',
        icon: 'ExternalLink',
        description: '推送企业 OA 审批并挂起流程，等待幂等回调后恢复',
        resultCodes: [
          { code: 'APPROVED', label: 'OA 审批通过', tone: 'green' },
          { code: 'REJECTED', label: 'OA 驳回', tone: 'red' }
        ]
      }
    ],
    components: [
      {
        id: 'cmp_oa_outbox_push',
        name: 'OA Outbox 事务投递',
        kind: 'common',
        icon: 'Send',
        description: '提交本地事务后可靠投递至企业 OA 并按业务键去重',
        paramsSchema: [
          { key: 'oaTemplateCode', label: '外部 OA 流程编码', type: 'text', defaultValue: 'OA_SITE_EXCEPTION_V2' }
        ]
      }
    ],
    widgets: []
  },
  {
    id: 'vendor-weight-deduct',
    name: '计量扣减扩展',
    jar: 'vendor-weight-deduct-1.1.0.jar',
    version: '1.1.0',
    oldVersions: [],
    official: false,
    tone: 'orange',
    icon: 'Scale',
    author: '生态伙伴 · 工程计量插件组',
    dbSchema: 'schema_ext_deduct',
    installed: true,
    installedAt: '2026-12-08',
    summary: '非官方计量扣减插件：支持在净重与换算之间插入定额扣重（如泵管残料）或比例扣重（如包装含水）。',
    capabilities: [],
    components: [
      {
        id: 'cmp_fixed_deduct',
        name: '定额扣重',
        kind: 'common',
        icon: 'Minus',
        description: '从当前净重中扣除固定重量（kg），如泵管残料或托盘皮重',
        paramsSchema: [
          { key: 'deductKg', label: '扣除重量', type: 'number', unit: 'kg', min: 0, max: 10000, defaultValue: 120 }
        ]
      },
      {
        id: 'cmp_pct_deduct',
        name: '比例扣重',
        kind: 'common',
        icon: 'Percent',
        description: '按固定百分比扣减重量（如含水率或包装折减）',
        paramsSchema: [
          { key: 'deductPct', label: '扣除比例', type: 'number', unit: '%', min: 0, max: 50, defaultValue: 1 }
        ]
      }
    ],
    widgets: []
  },
  // Installable JARs (demonstrate runtime plugin expansion!)
  {
    id: 'vendor-slump-ai',
    name: '混凝土坍落度 AI 视觉检测',
    jar: 'vendor-slump-ai-0.9.0.jar',
    version: '0.9.0',
    oldVersions: [],
    official: false,
    tone: 'orange',
    icon: 'Sparkles',
    author: '第三方生态作者 · 智建算法组',
    dbSchema: 'schema_ext_slump_ai',
    installed: false,
    installedAt: '',
    summary: '非官方扩展插件：接入卸料口视觉模型估算坍落度并校核设计区间。安装后立即可在流程、组件链和页面设计中选用。',
    capabilities: [
      {
        id: 'cap_slump_ai_check',
        name: '坍落度 AI 抽检核验',
        icon: 'Sparkles',
        description: '调用视觉模型识别坍落度并校验设计区间',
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
        description: '校核实测或 AI 识别坍落度是否在允许区间内',
        paramsSchema: [
          { key: 'minSlump', label: '最小坍落度', type: 'number', unit: 'mm', min: 60, max: 240, defaultValue: 140 },
          { key: 'maxSlump', label: '最大坍落度', type: 'number', unit: 'mm', min: 100, max: 260, defaultValue: 200 }
        ]
      }
    ],
    widgets: [
      {
        id: 'plugin:slump-ai-cam',
        name: '坍落度 AI 识别仪',
        icon: 'Sparkles',
        description: '展示卸料口坍落度 AI 估算值与设计合格区间指示',
        previewBadge: '非官方插件 V0.9',
        defaultProps: { targetRange: '140 ~ 200 mm' }
      }
    ]
  },
  {
    id: 'libra-plugin-scrap-grading',
    name: '废旧物资分拣定级',
    jar: 'libra-plugin-scrap-grading-1.0.0.jar',
    version: '1.0.0',
    oldVersions: [],
    official: true,
    tone: 'teal',
    icon: 'Archive',
    author: 'Libra 官方团队',
    dbSchema: 'schema_scrap_grading',
    installed: false,
    installedAt: '',
    summary: '官方扩展插件：面向废旧钢筋头、废模板外运场景，提供含杂率扣重与超阈值复核能力。',
    capabilities: [
      {
        id: 'cap_scrap_grade',
        name: '废旧物资含杂扣重认定',
        icon: 'Archive',
        description: '按含杂比例扣重并固化外运确定量',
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
        description: '从地磅净重中扣除含杂比例并折吨，超阈值返回复核结果码',
        paramsSchema: [
          { key: 'deductPct', label: '含杂扣重比例', type: 'number', unit: '%', min: 0, max: 30, defaultValue: 5 },
          { key: 'reviewAbovePct', label: '触发复核阈值', type: 'number', unit: '%', min: 1, max: 50, defaultValue: 10 }
        ]
      }
    ],
    widgets: []
  }
];

function createOrdersForSite(site) {
  return {
    mix: {
      key: 'mix',
      name: '商品混凝土',
      spec: 'C35',
      vendor: '杭州恒筑商品混凝土有限公司',
      unit: 'm³',
      price: 425,
      note: site.id === 1 ? '北侧主墩 · 承台浇筑' : '2 号楼 · 地下室底板',
      code: site.orderPrefix + '0186',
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
      note: site.id === 1 ? '高架箱梁 · 预制场' : '3 号楼 · 主体结构',
      code: site.orderPrefix + '0213',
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
      note: site.id === 1 ? '南段支架 · 拆除退租' : '1 号楼 · 外架拆除退租',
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
}

const ORDERS = createOrdersForSite(SITE);

const LEGACY_53_MAP = [
  { legacy: '01 商品混凝土磅计 / 02 泵送商混 / 03 夜间商混', target: '商品混凝土收货', how: '共用称重与混凝土计量插件，按项目切换告警策略或加检节点' },
  { legacy: '07 钢筋磅计 / 08 钢筋理计 / 09 盘螺收货', target: '螺纹钢筋收货', how: '复用称重插件，数量认定节点挂载钢筋净重折吨与吊牌核验' },
  { legacy: '21 钢管退租 / 22 扣件退租 / 23 盘扣退场', target: '周材退租离场', how: '离场方向单据 + 退租清点与手写双签 + 电子出门条许可核发' },
  { legacy: '31 废钢筋外运 / 32 废模板外运', target: '废旧物资外运（可从空白组装）', how: '在插件中心安装废旧分拣定级 JAR，组合称重与出门条节点' },
  { legacy: '41 独立过磅 / 42 现场安全巡检', target: '独立作业 / 自定义巡检模板', how: '从空白画布按需组合表单、称重或出门条，无需绑定采购订单' },
  { legacy: '50 无证据历史手工补录', target: '明确停用（审计退场）', how: '全部业务操作须留痕与服务端强校验，历史数据保留在旧库只读' }
];

const INITIAL_DEVICES = [
  { id: SITE.terminal, name: '地磅称重仪表', kind: '称重', protocol: 'RS485 / Modbus-RTU', gateway: SITE.gateway, status: '在线', latest: '36,840 kg · 稳态 3.2s', ota: 'v1.4.2' },
  { id: 'LPR-01', name: '进场车牌识别一体机', kind: '车牌识别', protocol: 'TCP / SDK Bridge', gateway: SITE.gateway, status: '在线', latest: '浙A·6K327 (置信度 99.2%)', ota: 'v1.4.2' },
  { id: 'CAM-01', name: '车头全景相机与录像', kind: '相机与录像', protocol: 'RTSP / ONVIF', gateway: SITE.gateway, status: '在线', latest: '1080P@25fps · NVR 同步中', ota: 'v1.4.2' },
  { id: 'CAM-02', name: '车尾全景相机与录像', kind: '相机与录像', protocol: 'RTSP / ONVIF', gateway: SITE.gateway, status: '在线', latest: '1080P@25fps · NVR 同步中', ota: 'v1.4.2' },
  { id: 'BODY-03', name: '验收员执法记录仪', kind: '执法记录仪', protocol: '4G GB28181', gateway: '中心接入层 (Rust)', status: '在线', latest: '林嘉宁佩戴 · 录像待命', ota: 'v2.1.0' },
  { id: 'AI-DH01', name: '大华 AI 压边防作弊盒', kind: '大华 AI', protocol: 'HTTP Event Stream', gateway: SITE.gateway, status: '在线', latest: '无压边 · 车轮完全入磅', ota: 'v1.8.5' },
  { id: 'RF-01', name: '射频干扰检测仪', kind: '射频检测', protocol: 'UART Telemetry', gateway: SITE.gateway, status: '在线', latest: '频谱正常 (-92 dBm)', ota: 'v1.1.0' }
];

// Clean, spacious non-overlapping BPMN templates (2 rows with generous gaps so labels NEVER collide!)
function createInitialTemplates(site) {
  const alarmAct = site.alarmPolicy;
  const mixNodes = [
    { id: 'n_start', type: 'start', label: '车辆到场', x: 18, y: 54 },
    {
      id: 'n_weigh_in', type: 'task', label: '进场称重', x: 164, y: 36,
      capabilityId: 'cap_weigh_gross', chainId: 'chain_weigh_in', pageId: 'page_weigh_in', actionLabel: '确认毛重'
    },
    { id: 'n_gw_alarm', type: 'gateway', label: '告警网关', x: 374, y: 42, routeMode: 'resultCode' },
    { id: 'n_approve_alarm', type: 'approval', label: '设备告警审批', x: 340, y: 174, approver: '周明远' },
    {
      id: 'n_unload', type: 'task', label: '卸货验收', x: 526, y: 36,
      capabilityId: 'cap_unload_inspect', chainId: 'chain_unload', pageId: 'page_unload', actionLabel: '确认验收'
    },
    {
      id: 'n_weigh_out', type: 'task', label: '出场称重', x: 526, y: 300,
      capabilityId: 'cap_weigh_tare', chainId: 'chain_weigh_out', pageId: 'page_weigh_out', actionLabel: '确认皮重'
    },
    {
      id: 'n_qty', type: 'task', label: '数量认定', x: 306, y: 300,
      capabilityId: 'cap_concrete_qty', chainId: 'chain_qty_mix', pageId: 'page_qty_mix', actionLabel: '确认收货'
    },
    { id: 'n_gw_tol', type: 'gateway', label: '容差网关', x: 164, y: 306, routeMode: 'resultCode' },
    { id: 'n_approve_tol', type: 'approval', label: '超差审批', x: 130, y: 426, approver: '周明远' },
    { id: 'n_end', type: 'end', label: '锁定确定量', x: 18, y: 318, endAction: 'lock_qty' }
  ];
  const mixEdges = [
    { id: 'e1', from: 'n_start', to: 'n_weigh_in', conditionCode: '', label: '预留额度' },
    { id: 'e2', from: 'n_weigh_in', to: 'n_gw_alarm', conditionCode: '', label: '' },
    { id: 'e3', from: 'n_gw_alarm', to: 'n_unload', conditionCode: 'PASS', label: 'PASS' },
    { id: 'e4', from: 'n_gw_alarm', to: 'n_approve_alarm', conditionCode: 'DEVICE_ALARM', label: '设备告警' },
    { id: 'e5', from: 'n_approve_alarm', to: 'n_unload', conditionCode: 'APPROVED', label: '通过放行' },
    { id: 'e6', from: 'n_unload', to: 'n_weigh_out', conditionCode: 'PASS', label: '验收通过' },
    { id: 'e7', from: 'n_weigh_out', to: 'n_qty', conditionCode: 'PASS', label: '皮重确认' },
    { id: 'e8', from: 'n_qty', to: 'n_gw_tol', conditionCode: '', label: '' },
    { id: 'e9', from: 'n_gw_tol', to: 'n_end', conditionCode: 'PASS', label: 'PASS' },
    { id: 'e10', from: 'n_gw_tol', to: 'n_approve_tol', conditionCode: 'OVER_TOLERANCE', label: '偏差超限' },
    { id: 'e11', from: 'n_approve_tol', to: 'n_end', conditionCode: 'APPROVED', label: '批准锁定' }
  ];

  const mixPages = {
    page_weigh_in: {
      id: 'page_weigh_in', name: '进场称重工作台页', pageKind: 'hybrid',
      workbench: {
        showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
        showQueueBtn: true, showDetailBtn: true, showStepBar: true,
        layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
        primaryLabel: '确认毛重并放行卸货'
      },
      blocks: [
        { uid: 'b_w2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '进场双路监控抓拍', width: 'full', props: { showRear: true } },
        { uid: 'b_w1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '地磅实时读数仪', width: 'full', props: { showCurve: true, stage: 'gross' } }
      ]
    },
    page_unload: {
      id: 'page_unload', name: '卸货验收工作台页', pageKind: 'hybrid',
      workbench: {
        showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
        showQueueBtn: true, showDetailBtn: true, showStepBar: true,
        layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
        primaryLabel: '确认卸空并回磅称皮'
      },
      blocks: [
        { uid: 'b_u1', source: 'amis', type: 'alert', label: '现场验收提示', level: 'info', text: '进场毛重已锁定，请核对搅拌站随车送货单、混凝土标号及施工部位，确认车厢卸空后提交。', width: 'full' },
        { uid: 'b_u2', source: 'amis', type: 'input-text', name: 'pourLocation', label: '实测浇筑部位', defaultValue: ORDERS.mix.note, required: true, placeholder: '输入具体轴线或楼层部位', width: 'half' },
        { uid: 'b_u3', source: 'amis', type: 'select', name: 'pumpType', label: '现场卸料方式', defaultValue: '汽车泵送', options: ['汽车泵送', '地泵泵送', '塔吊卸车', '自卸入仓'], required: true, width: 'half' },
        { uid: 'b_u4', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已核验随车送货单、验收物料外观质量并确认车厢完全卸空', required: true, defaultValue: false, width: 'full' }
      ]
    },
    page_weigh_out: {
      id: 'page_weigh_out', name: '出场称重工作台页', pageKind: 'hybrid',
      workbench: {
        showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
        showQueueBtn: true, showDetailBtn: true, showStepBar: true,
        layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
        primaryLabel: '确认皮重并核算数量'
      },
      blocks: [
        { uid: 'b_o2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '出场双路监控抓拍', width: 'full', props: { showRear: true } },
        { uid: 'b_o1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '空车皮重读数仪', width: 'full', props: { showCurve: true, stage: 'tare' } }
      ]
    },
    page_qty_mix: {
      id: 'page_qty_mix', name: '数量认定工作台页', pageKind: 'hybrid',
      workbench: {
        showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
        showQueueBtn: true, showDetailBtn: true, showStepBar: true,
        layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
        primaryLabel: '锁定确定量并回写订单'
      },
      blocks: [
        { uid: 'b_q1', source: 'plugin', type: 'plugin:calc-receipt', pluginId: 'libra-plugin-concrete-calc', label: '确定量计算依据卡', width: 'full', props: { showFormula: true } },
        { uid: 'b_q2', source: 'amis', type: 'textarea', name: 'qtyRemark', label: '数量认定备注（选填）', placeholder: '如有余料回退或特殊情况可在此补充留痕', required: false, width: 'full' }
      ]
    }
  };

  const mixChains = {
    chain_weigh_in: {
      id: 'chain_weigh_in', name: '进场毛重采集与告警链',
      items: [
        { uid: 'ci_1', type: 'node', compId: 'cmp_lpr_cap_router', enabled: true, params: { strictPlate: true } },
        {
          uid: 'ci_2', type: 'when', label: '稳态读数与抓拍并行',
          children: [
            { uid: 'ci_2a', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 20 } },
            { uid: 'ci_2b', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
          ]
        },
        {
          uid: 'ci_3', type: 'if',
          conditionCompId: 'cmp_alarm_policy', conditionParams: { alarmAction: alarmAct },
          trueCompId: 'cmp_pause_approval', trueParams: {},
          falseCompId: 'cmp_record_only', falseParams: {}
        }
      ]
    },
    chain_unload: {
      id: 'chain_unload', name: '卸货验收校验链',
      items: [
        { uid: 'ci_u1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } }
      ]
    },
    chain_weigh_out: {
      id: 'chain_weigh_out', name: '出场皮重采集链',
      items: [
        { uid: 'ci_o0', type: 'node', compId: 'cmp_lpr_cap_router', enabled: true, params: { strictPlate: true } },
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
      id: 'chain_qty_mix', name: '商混密度换算与容差链',
      items: [
        { uid: 'ci_q0', type: 'node', compId: 'cmp_net_weight', enabled: true, params: {} },
        { uid: 'ci_q1', type: 'node', compId: 'cmp_density_calc', enabled: true, params: { density: 2400 } },
        { uid: 'ci_q2', type: 'node', compId: 'cmp_tolerance_check', enabled: true, params: { tolerance: 2 } },
        { uid: 'ci_q3', type: 'node', compId: 'cmp_snapshot_lock', enabled: true, params: { precision: 2 } }
      ]
    }
  };

  // Site 1 (城北高架三标段) automatically demonstrates sampling step + record-only alarm policy
  if (site.id === 1) {
    mixNodes.splice(4, 0, {
      id: 'n_sample', type: 'task', label: '取样检测', x: 526, y: 36,
      capabilityId: 'cap_site_check', chainId: 'chain_sample', pageId: 'page_sample', actionLabel: '提交取样'
    });
    mixNodes.find(n => n.id === 'n_unload').x = 720;
    mixNodes.find(n => n.id === 'n_weigh_out').x = 720;
    mixEdges.find(e => e.id === 'e3').to = 'n_sample';
    mixEdges.find(e => e.id === 'e5').to = 'n_sample';
    mixEdges.push({ id: 'e_samp', from: 'n_sample', to: 'n_unload', conditionCode: 'PASS', label: '取样完成' });
    mixChains.chain_sample = {
      id: 'chain_sample', name: '取样检测校验链',
      items: [
        { uid: 'cs_1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: false } },
        { uid: 'cs_2', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
      ]
    };
    mixPages.page_sample = {
      id: 'page_sample', name: '混凝土取样检测页', pageKind: 'amis-form',
      blocks: [
        { uid: 'bs_1', source: 'amis', type: 'input-text', name: 'sampleCode', label: '试块样品编号', defaultValue: 'YP-CB-01', required: true, width: 'half' },
        { uid: 'bs_2', source: 'amis', type: 'select', name: 'sampleStatus', label: '取样外观结论', defaultValue: '合格', options: ['合格', '需复检'], required: true, width: 'half' }
      ]
    };
  }

  const mixTpl = {
    key: 'mix',
    requiredCaps: ['SCALE'], optionalCaps: ['LPR', 'DUAL_CAMERA', 'BARRIER'],
    name: '商品混凝土收货',
    orderKey: 'mix',
    isExample: true,
    version: 3,
    publishedAt: '2026-12-15 16:40',
    summary: site.id === 1
      ? '双向过磅 + 取样检测 + 卸货验收 + 密度换算，设备告警仅留证放行'
      : '双向过磅 + 卸货验收 + 密度换算方量，设备告警与超差自动路由指定成员审批',
    pluginPins: {
      'libra-plugin-supply-quota': '1.3.0',
      'libra-plugin-weighing': '2.4.0',
      'libra-plugin-concrete-calc': '1.2.0',
      'libra-plugin-site-matters': '1.1.0'
    },
    flow: { nodes: mixNodes, edges: mixEdges },
    chains: mixChains,
    pages: mixPages,
    history: [
      { version: 1, publishedAt: '2026-11-28 09:15', note: '项目初始版本：基础称重与容重 2400 换算' },
      { version: 2, publishedAt: '2026-12-06 14:20', note: '接入车牌一致性核验与双向全景抓拍并行组' },
      { version: 3, publishedAt: '2026-12-15 16:40', note: site.id === 1 ? '增加取样检测，设备告警设为仅留证' : '完善容差 2% 网关与周明远审批路由' }
    ]
  };

  // Inspection example (fuses V1's famous Slump >= 180 conditional gate + 480kg residual deduction onto V2's 2D BPMN + LiteFlow!)
  const inspTpl = {
    key: 'inspection',
    requiredCaps: ['SCALE'], optionalCaps: ['LPR', 'DUAL_CAMERA', 'BARRIER'],
    name: '混凝土加检收货',
    orderKey: 'mix',
    isExample: true,
    version: 1,
    publishedAt: '2026-12-16 11:20',
    summary: '演示表单字段驱动条件网关（坍落度 ≥ 180 mm 转陈璐复核）与泵管残料定额扣重 480 kg',
    pluginPins: {
      'libra-plugin-supply-quota': '1.3.0',
      'libra-plugin-weighing': '2.4.0',
      'libra-plugin-concrete-calc': '1.2.0',
      'libra-plugin-site-matters': '1.1.0',
      'vendor-weight-deduct': '1.1.0'
    },
    flow: {
      nodes: [
        { id: 'n_start', type: 'start', label: '车辆到场', x: 24, y: 58 },
        {
          id: 'n_weigh_in', type: 'task', label: '进场称重', x: 184, y: 40,
          capabilityId: 'cap_weigh_gross', chainId: 'chain_weigh_in', pageId: 'page_weigh_in', actionLabel: '确认毛重'
        },
        {
          id: 'n_check', type: 'task', label: '现场检查', x: 396, y: 40,
          capabilityId: 'cap_site_check', chainId: 'chain_check', pageId: 'page_check', actionLabel: '提交检查'
        },
        {
          id: 'n_gw_slump', type: 'gateway', label: '坍落度复核', x: 618, y: 46,
          routeMode: 'field', fieldSourceNodeId: 'n_check', fieldName: 'slumpMm', fieldLabel: '坍落度 (mm)', operator: 'gte', threshold: 180
        },
        { id: 'n_approve_slump', type: 'approval', label: '坍落度复核审批', x: 584, y: 182, approver: '陈璐' },
        {
          id: 'n_unload', type: 'task', label: '卸货验收', x: 778, y: 40,
          capabilityId: 'cap_unload_inspect', chainId: 'chain_unload', pageId: 'page_unload', actionLabel: '确认验收'
        },
        {
          id: 'n_weigh_out', type: 'task', label: '出场称重', x: 778, y: 312,
          capabilityId: 'cap_weigh_tare', chainId: 'chain_weigh_out', pageId: 'page_weigh_out', actionLabel: '确认皮重'
        },
        {
          id: 'n_qty', type: 'task', label: '数量认定', x: 472, y: 312,
          capabilityId: 'cap_concrete_qty', chainId: 'chain_qty_insp', pageId: 'page_qty_mix', actionLabel: '确认收货'
        },
        { id: 'n_gw_tol', type: 'gateway', label: '容差网关', x: 266, y: 318, routeMode: 'resultCode' },
        { id: 'n_approve_tol', type: 'approval', label: '超差审批', x: 232, y: 444, approver: '周明远' },
        { id: 'n_end', type: 'end', label: '锁定确定量', x: 24, y: 330, endAction: 'lock_qty' }
      ],
      edges: [
        { id: 'ie1', from: 'n_start', to: 'n_weigh_in', conditionCode: '', label: '预留额度' },
        { id: 'ie2', from: 'n_weigh_in', to: 'n_check', conditionCode: 'PASS', label: '毛重确认' },
        { id: 'ie3', from: 'n_check', to: 'n_gw_slump', conditionCode: '', label: '' },
        { id: 'ie4', from: 'n_gw_slump', to: 'n_unload', conditionCode: 'DEFAULT', label: '正常放行' },
        { id: 'ie5', from: 'n_gw_slump', to: 'n_approve_slump', conditionCode: 'FIELD_MATCH', label: '坍落度 ≥ 180' },
        { id: 'ie6', from: 'n_approve_slump', to: 'n_unload', conditionCode: 'APPROVED', label: '复核通过' },
        { id: 'ie7', from: 'n_unload', to: 'n_weigh_out', conditionCode: 'PASS', label: '验收通过' },
        { id: 'ie8', from: 'n_weigh_out', to: 'n_qty', conditionCode: 'PASS', label: '皮重确认' },
        { id: 'ie9', from: 'n_qty', to: 'n_gw_tol', conditionCode: '', label: '' },
        { id: 'ie10', from: 'n_gw_tol', to: 'n_end', conditionCode: 'PASS', label: 'PASS' },
        { id: 'ie11', from: 'n_gw_tol', to: 'n_approve_tol', conditionCode: 'OVER_TOLERANCE', label: '偏差超限' },
        { id: 'ie12', from: 'n_approve_tol', to: 'n_end', conditionCode: 'APPROVED', label: '批准锁定' }
      ]
    },
    chains: {
      chain_weigh_in: clone(mixChains.chain_weigh_in),
      chain_check: {
        id: 'chain_check', name: '现场检查校验链',
        items: [
          { uid: 'ic_1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: false } }
        ]
      },
      chain_unload: clone(mixChains.chain_unload),
      chain_weigh_out: clone(mixChains.chain_weigh_out),
      chain_qty_insp: {
        id: 'chain_qty_insp', name: '残料扣重与方量认定链',
        items: [
          { uid: 'iq_0', type: 'node', compId: 'cmp_net_weight', enabled: true, params: {} },
          { uid: 'iq_1', type: 'node', compId: 'cmp_fixed_deduct', customName: '泵管残料扣重', enabled: true, params: { deductKg: 480 } },
          { uid: 'iq_2', type: 'node', compId: 'cmp_density_calc', enabled: true, params: { density: 2400 } },
          { uid: 'iq_3', type: 'node', compId: 'cmp_tolerance_check', enabled: true, params: { tolerance: 2 } },
          { uid: 'iq_4', type: 'node', compId: 'cmp_snapshot_lock', enabled: true, params: { precision: 2 } }
        ]
      }
    },
    pages: {
      page_weigh_in: clone(mixPages.page_weigh_in),
      page_check: {
        id: 'page_check', name: '现场检查记录', pageKind: 'amis-form',
        blocks: [
          { uid: 'ib_1', source: 'amis', type: 'radios', name: 'checkResult', label: '外观检查结果', options: ['合格', '不合格'], defaultValue: '合格', required: true, width: 'half' },
          { uid: 'ib_2', source: 'amis', type: 'input-number', name: 'slumpMm', label: '坍落度 (mm)', unit: 'mm', placeholder: '请输入实测坍落度，如 180', defaultValue: '', required: true, width: 'half' },
          { uid: 'ib_3', source: 'amis', type: 'textarea', name: 'checkNote', label: '检查说明', placeholder: '选填现场和易性或拌合物说明', required: false, width: 'full' }
        ]
      },
      page_unload: clone(mixPages.page_unload),
      page_weigh_out: clone(mixPages.page_weigh_out),
      page_qty_mix: clone(mixPages.page_qty_mix)
    },
    history: [
      { version: 1, publishedAt: '2026-12-16 11:20', note: '演示坍落度条件网关与 480 kg 残料扣重' }
    ]
  };

  const steelTpl = {
    key: 'steel',
    requiredCaps: ['SCALE'], optionalCaps: ['LPR', 'DUAL_CAMERA', 'BARRIER'],
    name: '螺纹钢筋收货',
    orderKey: 'steel',
    isExample: true,
    version: 2,
    publishedAt: '2026-12-11 10:15',
    summary: '复用称重插件，替换数量认定为钢筋净重折吨（3 位小数，1% 容差）并核验炉批号吊牌',
    pluginPins: {
      'libra-plugin-supply-quota': '1.3.0',
      'libra-plugin-weighing': '2.4.0',
      'libra-plugin-rebar-calc': '2.1.0',
      'libra-plugin-site-matters': '1.1.0'
    },
    flow: {
      nodes: [
        { id: 'n_start', type: 'start', label: '车辆到场', x: 24, y: 58 },
        {
          id: 'n_weigh_in', type: 'task', label: '进场称重', x: 204, y: 40,
          capabilityId: 'cap_weigh_gross', chainId: 'chain_weigh_in', pageId: 'page_weigh_in', actionLabel: '确认毛重'
        },
        {
          id: 'n_unload', type: 'task', label: '卸货与吊牌核验', x: 446, y: 40,
          capabilityId: 'cap_unload_inspect', chainId: 'chain_unload', pageId: 'page_unload_steel', actionLabel: '确认验收'
        },
        {
          id: 'n_weigh_out', type: 'task', label: '出场称重', x: 566, y: 266,
          capabilityId: 'cap_weigh_tare', chainId: 'chain_weigh_out', pageId: 'page_weigh_out', actionLabel: '确认皮重'
        },
        {
          id: 'n_qty', type: 'task', label: '钢筋数量认定', x: 344, y: 266,
          capabilityId: 'cap_rebar_qty', chainId: 'chain_qty_steel', pageId: 'page_qty_steel', actionLabel: '确认收货'
        },
        { id: 'n_gw_tol', type: 'gateway', label: '负差网关', x: 186, y: 272, routeMode: 'resultCode' },
        { id: 'n_approve_tol', type: 'approval', label: '负差审批', x: 152, y: 398, approver: '陈璐' },
        { id: 'n_end', type: 'end', label: '锁定确定量', x: 24, y: 284, endAction: 'lock_qty' }
      ],
      edges: [
        { id: 'se1', from: 'n_start', to: 'n_weigh_in', conditionCode: '', label: '预留额度' },
        { id: 'se2', from: 'n_weigh_in', to: 'n_unload', conditionCode: 'PASS', label: '毛重确认' },
        { id: 'se3', from: 'n_unload', to: 'n_weigh_out', conditionCode: 'PASS', label: '吊牌通过' },
        { id: 'se4', from: 'n_weigh_out', to: 'n_qty', conditionCode: 'PASS', label: '皮重确认' },
        { id: 'se5', from: 'n_qty', to: 'n_gw_tol', conditionCode: '', label: '' },
        { id: 'se6', from: 'n_gw_tol', to: 'n_end', conditionCode: 'PASS', label: 'PASS' },
        { id: 'se7', from: 'n_gw_tol', to: 'n_approve_tol', conditionCode: 'OVER_TOLERANCE', label: '超负差' },
        { id: 'se8', from: 'n_approve_tol', to: 'n_end', conditionCode: 'APPROVED', label: '批准锁定' }
      ]
    },
    chains: {
      chain_weigh_in: {
        id: 'chain_weigh_in', name: '钢筋进场称重链',
        items: [
          { uid: 'si_1', type: 'node', compId: 'cmp_lpr_cap_router', enabled: true, params: { strictPlate: true } },
          {
            uid: 'si_2', type: 'when', label: '称重抓拍并行',
            children: [
              { uid: 'si_2a', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 10 } },
              { uid: 'si_2b', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
            ]
          },
          {
            uid: 'si_3', type: 'if',
            conditionCompId: 'cmp_alarm_policy', conditionParams: { alarmAction: alarmAct },
            trueCompId: 'cmp_pause_approval', trueParams: {},
            falseCompId: 'cmp_record_only', falseParams: {}
          }
        ]
      },
      chain_unload: {
        id: 'chain_unload', name: '吊牌与外观验收链',
        items: [{ uid: 'si_u1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } }]
      },
      chain_weigh_out: {
        id: 'chain_weigh_out', name: '空车皮重采集链',
        items: [
          { uid: 'si_o0', type: 'node', compId: 'cmp_lpr_cap_router', enabled: true, params: { strictPlate: true } },
          { uid: 'si_o1', type: 'node', compId: 'cmp_stable_weight', enabled: true, params: { stableSeconds: 3, maxDriftKg: 10 } },
          { uid: 'si_o2', type: 'node', compId: 'cmp_dual_capture', enabled: true, params: { proofMode: '双向抓拍' } }
        ]
      },
      chain_qty_steel: {
        id: 'chain_qty_steel', name: '钢筋净重折吨与负差链',
        items: [
          { uid: 'si_q0', type: 'node', compId: 'cmp_net_weight', enabled: true, params: {} },
          { uid: 'si_q1', type: 'node', compId: 'cmp_rebar_ton_calc', enabled: true, params: { unitFactor: 1000, checkBundleTag: true } },
          { uid: 'si_q2', type: 'node', compId: 'cmp_tolerance_check', enabled: true, params: { tolerance: 1 } },
          { uid: 'si_q3', type: 'node', compId: 'cmp_snapshot_lock', enabled: true, params: { precision: 3 } }
        ]
      }
    },
    pages: {
      page_weigh_in: {
        id: 'page_weigh_in', name: '钢筋进场称重工作台页', pageKind: 'hybrid',
        workbench: {
          showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
          showQueueBtn: true, showDetailBtn: true, showStepBar: true,
          layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
          primaryLabel: '确认毛重并放行卸货'
        },
        blocks: [
          { uid: 'sb_w2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '双路监控抓拍', width: 'full', props: { showRear: true } },
          { uid: 'sb_w1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '地磅实时读数仪', width: 'full', props: { showCurve: true, stage: 'gross' } }
        ]
      },
      page_unload_steel: {
        id: 'page_unload_steel', name: '钢筋卸货与吊牌验收页', pageKind: 'hybrid',
        workbench: {
          showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
          showQueueBtn: true, showDetailBtn: true, showStepBar: true,
          layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
          primaryLabel: '确认吊牌与卸空并回磅'
        },
        blocks: [
          { uid: 'sb_u1', source: 'amis', type: 'input-text', name: 'batchNo', label: '钢厂炉批号', defaultValue: 'SG-202612-8841', required: true, width: 'half' },
          { uid: 'sb_u2', source: 'amis', type: 'input-number', name: 'bundleCount', label: '实收捆数', defaultValue: 10, unit: '捆', required: true, width: 'half' },
          { uid: 'sb_u3', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已核对钢筋牌号 HRB400E、吊牌炉批号及质保书，车辆已卸空', required: true, defaultValue: false, width: 'full' }
        ]
      },
      page_weigh_out: {
        id: 'page_weigh_out', name: '钢筋出场称重工作台页', pageKind: 'hybrid',
        workbench: {
          showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
          showQueueBtn: true, showDetailBtn: true, showStepBar: true,
          layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
          primaryLabel: '确认皮重并核算吨位'
        },
        blocks: [
          { uid: 'sb_o2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '出场双路抓拍', width: 'full', props: { showRear: true } },
          { uid: 'sb_o1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '空车皮重读数仪', width: 'full', props: { showCurve: true, stage: 'tare' } }
        ]
      },
      page_qty_steel: {
        id: 'page_qty_steel', name: '钢筋确定量认定工作台页', pageKind: 'hybrid',
        workbench: {
          showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
          showQueueBtn: true, showDetailBtn: true, showStepBar: true,
          layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true,
          primaryLabel: '锁定确定量并回写订单'
        },
        blocks: [
          { uid: 'sb_q1', source: 'plugin', type: 'plugin:calc-receipt', pluginId: 'libra-plugin-concrete-calc', label: '钢筋确定量核算卡', width: 'full', props: { showFormula: true } }
        ]
      }
    },
    history: [
      { version: 1, publishedAt: '2026-12-01 10:00', note: '初始发布：钢筋磅计折吨' },
      { version: 2, publishedAt: '2026-12-11 10:15', note: '增加吊牌炉批号字段与 1% 负差审批网关' }
    ]
  };

  const returnTpl = {
    key: 'return',
    requiredCaps: ['SCALE'], optionalCaps: ['LPR', 'DUAL_CAMERA', 'BARRIER'],
    name: '周材退租离场',
    orderKey: 'return',
    isExample: true,
    version: 1,
    publishedAt: '2026-12-14 09:20',
    summary: '离场业务组合示例：装车清点与电子双签 + 离场复磅 + 成员审核 + 电子出门条许可核发',
    pluginPins: {
      'libra-plugin-weighing': '2.4.0',
      'libra-plugin-site-matters': '1.1.0'
    },
    flow: {
      nodes: [
        { id: 'n_start', type: 'start', label: '退租进场', x: 24, y: 58 },
        {
          id: 'n_count', type: 'task', label: '装车清点与损毁核验', x: 196, y: 40,
          capabilityId: 'cap_return_count', chainId: 'chain_return_count', pageId: 'page_return_count', actionLabel: '提交清点'
        },
        {
          id: 'n_weigh_out', type: 'task', label: '离场复磅计量', x: 438, y: 40,
          capabilityId: 'cap_weigh_gross', chainId: 'chain_return_weigh', pageId: 'page_weigh_in', actionLabel: '确认离场重'
        },
        { id: 'n_approve_exit', type: 'approval', label: '离场放行审批', x: 438, y: 232, approver: '周明远' },
        {
          id: 'n_gate_pass', type: 'task', label: '签发电子出门条', x: 196, y: 232,
          capabilityId: 'cap_gate_pass', chainId: 'chain_gate_pass', pageId: 'page_gate_pass', actionLabel: '签发并放行'
        },
        { id: 'n_end', type: 'end', label: '离场锁定', x: 24, y: 250, endAction: 'issue_gate_pass' }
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
        id: 'chain_return_count', name: '周材清点与损毁校验链',
        items: [
          { uid: 'ri_1', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck: true } },
          { uid: 'ri_2', type: 'node', compId: 'cmp_return_damage_calc', enabled: true, params: { maxDamagePct: 3 } }
        ]
      },
      chain_return_weigh: {
        id: 'chain_return_weigh', name: '退租离场称重链',
        items: [
          { uid: 'ri_w0', type: 'node', compId: 'cmp_lpr_cap_router', enabled: true, params: { strictPlate: true } },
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
        id: 'chain_gate_pass', name: '出门条许可签发链',
        items: [{ uid: 'ri_g1', type: 'node', compId: 'cmp_gate_pass_issue', enabled: true, params: { passType: '周材退租离场', validHours: 4 } }]
      }
    },
    pages: {
      page_return_count: {
        id: 'page_return_count', name: '周材退租清点页', pageKind: 'hybrid',
        blocks: [
          { uid: 'rb_1', source: 'amis', type: 'input-number', name: 'returnBundle', label: '退租总件数', defaultValue: 420, unit: '根', required: true, width: 'half' },
          { uid: 'rb_2', source: 'amis', type: 'input-number', name: 'damagePct', label: '变形/损毁率估算', defaultValue: 1.5, unit: '%', required: true, width: 'half' },
          { uid: 'rb_3', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '租赁双方已现场复点数目与外观完好情况', required: true, defaultValue: false, width: 'full' },
          { uid: 'rb_4', source: 'plugin', type: 'plugin:e-sign', pluginId: 'libra-plugin-site-matters', label: '租赁方与现场双签确认', width: 'full', props: { signerRole: '退租车司机 / 物资员' } }
        ]
      },
      page_weigh_in: {
        id: 'page_weigh_in', name: '离场复磅页', pageKind: 'hybrid',
        blocks: [
          { uid: 'rb_w1', source: 'plugin', type: 'plugin:weigh-meter', pluginId: 'libra-plugin-weighing', label: '地磅实时读数仪', width: 'full', props: { showCurve: true, stage: 'gross' } },
          { uid: 'rb_w2', source: 'plugin', type: 'plugin:dual-camera', pluginId: 'libra-plugin-weighing', label: '离场双路抓拍', width: 'full', props: { showRear: true } }
        ]
      },
      page_gate_pass: {
        id: 'page_gate_pass', name: '电子出门条核发页', pageKind: 'hybrid',
        blocks: [
          { uid: 'rb_g1', source: 'plugin', type: 'plugin:gate-pass', pluginId: 'libra-plugin-site-matters', label: '出门条放行许可凭证', width: 'full', props: { showQr: true } },
          { uid: 'rb_g2', source: 'amis', type: 'select', name: 'exitGate', label: '指定放行门岗', defaultValue: site.gate.replace('磅房', '门岗'), options: ['东门 1 号门岗', '南门 2 号门岗'], required: true, width: 'full' }
        ]
      }
    },
    history: [
      { version: 1, publishedAt: '2026-12-14 09:20', note: '首版发布：周材退租清点与电子出门条许可' }
    ]
  };

  const mobileWorkbench = primaryLabel => ({
    showRibbon: true, ribbonFields: ['order', 'material', 'sitePart', 'remaining'],
    showQueueBtn: true, showDetailBtn: true, showStepBar: true,
    layout: 'single', showDock: true, showExceptionBtn: true, showCaptureBtn: true, primaryLabel
  });
  const mobileChain = (id, name, requireUnloadCheck) => ({
    id, name, items: [
      { uid: id + '_check', type: 'node', compId: 'cmp_form_validate', enabled: true, params: { requireUnloadCheck } },
      { uid: id + '_qty', type: 'node', compId: 'cmp_mobile_qty', enabled: true, params: {} }
    ]
  });
  const mobileSign = uid => ({
    uid, source: 'plugin', type: 'plugin:e-sign', pluginId: 'libra-plugin-site-matters', name: 'eSign',
    label: '电子手写签字板', required: true, width: 'full', props: { signerRole: '交货人 / 现场验收人' }
  });
  const mobileCount = {
    key: 'mobile_count', name: '移动人工点数验收', orderKey: 'steel',
    requiredCaps: [], optionalCaps: ['CAMERA'],
    isExample: true, version: 1, publishedAt: '2026-12-15 10:00',
    summary: '非称重模板：无地磅硬依赖，支持手机/无网关点验件数、理重折算与双签确认',
    pluginPins: { 'libra-plugin-site-matters': '1.1.0' },
    flow: {
      nodes: [
        { id: 'n_start', type: 'start', label: '现场到货登记', x: 24, y: 58 },
        { id: 'n_count', type: 'task', label: '现场点数核单', x: 204, y: 40, capabilityId: 'cap_custom_form',
          chainId: 'chain_mc_count', pageId: 'page_mc_count', actionLabel: '确认点数并拍照' },
        { id: 'n_confirm', type: 'task', label: '确认数量签认', x: 446, y: 40, capabilityId: 'cap_custom_form',
          chainId: 'chain_mc_confirm', pageId: 'page_mc_confirm', actionLabel: '锁定点数确定量' },
        { id: 'n_end', type: 'end', label: '锁定确定量', x: 688, y: 58, endAction: 'lock_qty' }
      ],
      edges: [
        { id: 'mc1', from: 'n_start', to: 'n_count', conditionCode: '', label: '预留额度' },
        { id: 'mc2', from: 'n_count', to: 'n_confirm', conditionCode: 'PASS', label: '点数完成' },
        { id: 'mc3', from: 'n_confirm', to: 'n_end', conditionCode: 'PASS', label: '双签确认' }
      ]
    },
    chains: {
      chain_mc_count: mobileChain('chain_mc_count', '现场点数与理重折算', false),
      chain_mc_confirm: mobileChain('chain_mc_confirm', '复核理重与签认锁量', true)
    },
    pages: {
      page_mc_count: {
        id: 'page_mc_count', name: '现场点数核单', pageKind: 'amis-form', workbench: mobileWorkbench('确认点数并拍照'),
        blocks: [
          { uid: 'mc_pieces', source: 'amis', type: 'input-number', name: 'countedPieces', label: '实点件数', unit: '件', min: 1, step: 1, required: true, width: 'half' },
          { uid: 'mc_weight', source: 'amis', type: 'input-number', name: 'unitWeightKg', label: '理论单件重', unit: 'kg', required: true, width: 'half' },
          { uid: 'mc_calc', source: 'amis', type: 'alert', label: '理重折算', level: 'info', text: '${chain.formulaText}', width: 'full' },
          { uid: 'mc_note', source: 'amis', type: 'textarea', name: 'sitePhotoNote', label: '现场拍照核验说明', placeholder: '记录包装、件数、批号与现场照片核对结果', width: 'full' }
        ]
      },
      page_mc_confirm: {
        id: 'page_mc_confirm', name: '确认数量签认', pageKind: 'hybrid', workbench: mobileWorkbench('锁定点数确定量'),
        blocks: [
          { uid: 'mc_result', source: 'amis', type: 'alert', label: '确认数量', level: 'info', text: '${material.name} · ${chain.formulaText}', width: 'full' },
          { uid: 'mc_check', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已复核现场件数、理论单件重和折算数量', required: true, defaultValue: false, width: 'full' },
          mobileSign('mc_sign')
        ]
      }
    },
    history: [{ version: 1, publishedAt: '2026-12-15 10:00', note: '首版发布：现场点数、理重折算与双签锁量' }]
  };
  const mobileDirect = {
    key: 'mobile_direct', name: '移动拍照直收签认', orderKey: 'mix',
    requiredCaps: [], optionalCaps: ['CAMERA'],
    isExample: true, version: 1, publishedAt: '2026-12-15 10:00',
    summary: '非称重模板：零星辅材与无磅工地现场拍照核单直收，无需地磅网关',
    pluginPins: { 'libra-plugin-site-matters': '1.1.0' },
    flow: {
      nodes: [
        { id: 'n_start', type: 'start', label: '现场到货登记', x: 24, y: 58 },
        { id: 'n_direct', type: 'task', label: '现场拍照直收', x: 204, y: 40, capabilityId: 'cap_custom_form',
          chainId: 'chain_md_direct', pageId: 'page_md_direct', actionLabel: '确认直收并锁量' },
        { id: 'n_end', type: 'end', label: '锁定确定量', x: 446, y: 58, endAction: 'lock_qty' }
      ],
      edges: [
        { id: 'md1', from: 'n_start', to: 'n_direct', conditionCode: '', label: '预留额度' },
        { id: 'md2', from: 'n_direct', to: 'n_end', conditionCode: 'PASS', label: '签认完成' }
      ]
    },
    chains: { chain_md_direct: mobileChain('chain_md_direct', '现场直收核单与锁量', true) },
    pages: {
      page_md_direct: {
        id: 'page_md_direct', name: '现场拍照直收', pageKind: 'hybrid', workbench: mobileWorkbench('确认直收并锁量'),
        blocks: [
          { uid: 'md_hint', source: 'amis', type: 'alert', label: '直收提示', level: 'info', text: '请拍摄现场实物与随车单，按 ${material.unit} 填写实收数量并双签确认。', width: 'full' },
          { uid: 'md_qty', source: 'amis', type: 'input-number', name: 'directQty', label: '实收数量', binding: '${receipt.declared}', required: true, width: 'full' },
          { uid: 'md_note', source: 'amis', type: 'textarea', name: 'photoEvidence', label: '现场影像与随车单备注', placeholder: '记录随车单编号及现场照片核对结果', width: 'full' },
          { uid: 'md_check', source: 'amis', type: 'checkbox', name: 'unloadChecked', label: '已核对现场实物、影像与实收数量', required: true, defaultValue: false, width: 'full' },
          mobileSign('md_sign')
        ]
      }
    },
    history: [{ version: 1, publishedAt: '2026-12-15 10:00', note: '首版发布：移动拍照核单与直收签认' }]
  };
  return { mix: mixTpl, inspection: inspTpl, steel: steelTpl, return: returnTpl, mobile_count: mobileCount, mobile_direct: mobileDirect };
}
