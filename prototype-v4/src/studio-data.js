// Libra V4 — Platform Capability Plugin Registry & Architecture Reference Data (Day-0 Fresh Boot)

const _bootNow = new Date();
const DAY = `${_bootNow.getFullYear()}-${String(_bootNow.getMonth() + 1).padStart(2, '0')}-${String(_bootNow.getDate()).padStart(2, '0')}`;

const clone = x => JSON.parse(JSON.stringify(x));

// Built-in official platform capability plugins (pre-installed on fresh boot)
// plus optional official / third-party extension JARs available in Plugin Center.
const INITIAL_PLUGINS = [
  {
    id: 'libra-plugin-supply-quota',
    name: '供货依据与收货额度',
    jar: 'libra-plugin-supply-quota-1.3.0.jar',
    version: '1.3.0',
    oldVersions: [],
    official: true,
    tone: 'blue',
    icon: 'FileText',
    author: 'Libra 官方团队',
    dbSchema: 'schema_supply_quota',
    installed: true,
    installedAt: '随平台初始化',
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
    oldVersions: [],
    official: true,
    tone: 'purple',
    icon: 'Gauge',
    author: 'Libra 官方团队',
    dbSchema: 'schema_weighing',
    installed: true,
    installedAt: '随平台初始化',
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
        description: '比对车牌识别设备回传结果与单据登记车牌',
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
            defaultValue: 'project',
            options: [
              { value: 'project', label: '沿用收货项目的告警策略' },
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
    oldVersions: [],
    official: true,
    tone: 'blue',
    icon: 'Calculator',
    author: 'Libra 官方团队',
    dbSchema: 'schema_concrete_calc',
    installed: true,
    installedAt: '随平台初始化',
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
          { key: 'density', label: '换算容重', type: 'number', unit: 'kg/m³', min: 1500, max: 3200, defaultValue: 2400, hint: '常用商混容重参考 2400 kg/m³，具体按合同或物料主数据确认' }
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
    installedAt: '随平台初始化',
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
    installedAt: '随平台初始化',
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
        description: '适用于非称重验收、安全巡检、零星直收等无车辆绑定场景，按 AMIS 表单与组件链执行',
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
    installedAt: '随平台初始化',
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
  // Optional / third-party extension JARs — uninstalled on initial boot; install on demand in Plugin Center.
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
    installed: false,
    installedAt: '',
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

const LEGACY_53_MAP = [
  { legacy: '01 商品混凝土磅计 / 02 泵送商混 / 03 夜间商混', target: '地磅标准过磅模板', how: '共用称重与混凝土计量插件，按项目切换告警策略或加检节点' },
  { legacy: '07 钢筋磅计 / 08 钢筋理计 / 09 盘螺收货', target: '地磅净重直收模板', how: '复用称重插件，数量认定节点挂载钢筋净重折吨与吊牌核验' },
  { legacy: '21 钢管退租 / 22 扣件退租 / 23 盘扣退场', target: '离场复磅退租模板', how: '离场方向单据 + 退租清点与手写双签 + 电子出门条许可核发' },
  { legacy: '31 废钢筋外运 / 32 废模板外运', target: '废旧物资外运（可从空白组装）', how: '在插件中心安装废旧分拣定级 JAR，组合称重与出门条节点' },
  { legacy: '41 独立过磅 / 42 现场安全巡检 / 零星非称重', target: '非称重现场验收 / 自定义巡检模板', how: '从空白画布按需组合表单、点数或直收签认，无需地磅网关' },
  { legacy: '50 无证据历史手工补录', target: '明确停用（审计退场）', how: '全部业务操作须留痕与服务端强校验，历史数据保留在旧库只读' }
];
