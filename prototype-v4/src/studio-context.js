// AMIS runtime data is built from the same project, receipt and LiteFlow inputs as the workbench.
function isAmisImageLikeValue(val) {
  return typeof val === 'string' && /^(https?:\/\/|data:image\/|libra:\/\/camera\/|\/[^\s]+\.(png|jpe?g|webp|gif|svg))/i.test(val);
}

function resolveLibraCameraToken(src) {
  const match = typeof src === 'string' && /^libra:\/\/camera\/(concrete|steel)\/(front|rear)$/i.exec(src);
  if (!match) return null;
  const rear = match[2].toLowerCase() === 'rear';
  return { camKey: match[1].toLowerCase(), rear, label: rear ? '车尾抓拍俯拍图' : '车头抓拍全景图' };
}

// Escape XML text before encoding the whole document, including values supplied by a page schema.
function amisSvgText(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function buildDeliveryNoteDataUri({ orderId, plate, materialName, qtyText, sitePart, projectName } = {}) {
  const rows = [['工程项目', projectName], ['施工部位', sitePart], ['物料名称', materialName]];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"
      font-family="PingFang SC, Microsoft YaHei, sans-serif" fill="#183854">
    <rect width="960" height="540" fill="#eef3f7"/>
    <rect x="18" y="16" width="924" height="508" rx="6" fill="#fff" stroke="#cbd7e2"/>
    <path d="M48 46h7v44h-7z" fill="#23649e"/>
    <text x="74" y="82" font-size="39" font-weight="700" letter-spacing="5">随车送货单</text>
    <text x="910" y="54" font-size="17" text-anchor="end" fill="#52708c" letter-spacing="2">要货订单编号</text>
    <text x="910" y="89" font-size="29" text-anchor="end" font-family="Menlo, monospace">${amisSvgText(orderId)}</text>
    <path fill="#f2f7fb" d="M48 120h170v310H48zM510 336h150v94H510z"/>
    <path fill="none" stroke="#afc2d4" stroke-width="1.6" d="M48 120H912V430H48ZM218 120V430M48 192H912M48 264H912M48 336H912M510 336V430M660 336V430"/>
    ${rows.map(([label, value], i) => `<g transform="translate(0 ${165 + i * 72})">
      <text x="133" text-anchor="middle" fill="#52708c" font-size="24">${label}</text>
      <text x="242" font-size="27" font-weight="500">${amisSvgText(value)}</text>
    </g>`).join('')}
    <g font-size="24" fill="#52708c" text-anchor="middle">
      <text x="133" y="393">运输车牌</text><text x="585" y="393">申报数量</text>
    </g>
    <g font-size="32" font-weight="700">
      <text x="242" y="395">${amisSvgText(plate)}</text>
      <text x="686" y="395" fill="#15568f">${amisSvgText(qtyText)}</text>
    </g>
    <text x="48" y="484" font-size="19" fill="#627b92" letter-spacing="2">收货联　 /　 进场核验留存</text>
    <g transform="translate(796 473) rotate(-5)" fill="#b55448" stroke="#b55448">
      <rect x="-110" y="-24" width="220" height="48" rx="3" fill="none" stroke-width="2.5"/>
      <text y="8" text-anchor="middle" font-size="23" letter-spacing="5" stroke="none">随车单据专用</text>
    </g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function buildESignDataUri({ signer, plate, receiptId } = {}) {
  const now = new Date();
  const day = typeof DAY === 'string' ? DAY : now.toISOString().slice(0, 10);
  const time = typeof clockNow === 'function' ? clockNow() : now.toTimeString().slice(0, 8);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"
      font-family="PingFang SC, Microsoft YaHei, sans-serif" fill="#526b82">
    <rect width="960" height="540" fill="#fff"/>
    <g font-size="23">
      <text x="56" y="65" letter-spacing="3">司机电子签名</text>
      <text x="904" y="65" text-anchor="end" font-family="Menlo, monospace">${amisSvgText(receiptId)}</text>
      <text x="56" y="474">签收车辆　${amisSvgText(plate)}</text>
    </g>
    <path d="M56 94H904M56 408H904" stroke="#c2d0dd" stroke-width="1.5"/>
    <g transform="translate(451 299) rotate(-8) skewX(-14)" fill="#142d4d">
      <text text-anchor="middle" font-size="146" letter-spacing="-9"
        font-family="Xingkai SC, STXingkai, Kaiti SC, KaiTi, cursive">${amisSvgText(signer)}</text>
      <path d="M-291 23Q-177 -4 25 32T311 17Q236 72 27 43T-291 23"/>
      <path d="M115 79C138 40 245 14 287 -39C318 -80 250 -40 197 52" stroke="#142d4d" stroke-width="4" stroke-linecap="round" fill="none"/>
    </g>
    <g transform="translate(738 443) rotate(-4)" fill="#b34b40" text-anchor="middle">
      <rect x="-165" y="-44" width="330" height="88" rx="4" stroke="#b34b40" stroke-width="3" fill="#fff"/>
      <text y="-6" font-weight="600" letter-spacing="5" font-size="24">电子签收时间戳</text>
      <text y="25" font-size="22" font-family="Menlo, monospace">${day} ${time}</text>
    </g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function lookupAmisPath(data, path) {
  if (typeof path !== 'string') return;
  const keys = path.split('.');
  if (keys.some(k => !k || k === '__proto__' || k === 'constructor' || k === 'prototype')) return;
  // Older pages also refer to form fields as ${data.fieldName}.
  if (keys[0] === 'data' && keys.length > 1 &&
      !(data && Object.hasOwn(data, 'data') && data.data != null && Object.hasOwn(data.data, keys[1]))) keys.shift();
  let value = data;
  for (const key of keys) {
    if (value == null || !Object.hasOwn(value, key)) return;
    value = value[key];
  }
  return value;
}

function resolveAmisExpr(expr, ctx = {}) {
  if (expr == null || expr === '') return '';
  if (typeof expr !== 'string' || !expr.includes('${')) return expr;
  const data = (ctx.amisRuntime || buildAmisRuntimeContext(ctx)).data;
  const single = /^\$\{\s*([\w.]+)\s*\}$/.exec(expr);
  if (single) return lookupAmisPath(data, single[1]);
  return expr.replace(/\$\{\s*([\w.]+)\s*\}/g, (_, path) => String(lookupAmisPath(data, path) ?? ''));
}

function amisPreviewJsonValue(key, value) {
  if (typeof value !== 'string' || !/^data:image\//i.test(value)) return value;
  return value.split(/[;,]/, 1)[0] + ',…';
}

function amisValueSample(value) {
  if (value == null || value === '') return '—';
  const text = typeof value === 'object' ? JSON.stringify(value, amisPreviewJsonValue) : String(amisPreviewJsonValue('', value));
  return text.length > 80 ? text.slice(0, 79) + '…' : text;
}

function describeAmisResolvedValue(expr, ctx = {}) {
  const isExpr = typeof expr === 'string' && /\$\{\s*[\w.]+\s*\}/.test(expr);
  const rawValue = resolveAmisExpr(expr, ctx);
  const found = rawValue != null && rawValue !== '';
  const displayText = found ? amisValueSample(rawValue) : '未解析到值';
  return { expr, isExpr, found, rawValue, displayText, isImage: isAmisImageLikeValue(rawValue) };
}

function amisVariable(path, label, rawValue, fieldType) {
  let valueType = 'string';
  if (isAmisImageLikeValue(rawValue) || ['image', 'input-image'].includes(fieldType)) valueType = 'image';
  else if (typeof rawValue === 'number' || ['input-number', 'input-rating', 'input-range', 'stat-card'].includes(fieldType)) valueType = 'number';
  else if (['switch', 'checkbox'].includes(fieldType) || (typeof rawValue === 'boolean' && fieldType !== 'static')) valueType = 'boolean';
  return { expr: '${' + path + '}', path, label, valueType, sample: amisValueSample(rawValue), rawValue };
}

function buildAmisRuntimeContext(input = {}) {
  const session = typeof state !== 'undefined' ? state : null;
  // The three-argument field API is also used on submit and while patching bound inputs.
  let live = input.liveReceipt;
  if (!live && session?.screen === 'clerk' && !input.previewOnly && !input.design && typeof getReceiptById === 'function') {
    const selected = getReceiptById(session.activeReceiptId);
    const scope = input.liveProject?.id || input.liveOrder?.projectId || session.currentProjectId;
    if (selected?.projectId === scope && (!input.liveOrder || selected?.orderId === input.liveOrder.id)) live = selected;
  }
  const projectId = live?.projectId || input.liveOrder?.projectId;
  const prj = input.liveProject || (projectId && typeof getProject === 'function' && getProject(projectId)) ||
    (typeof getActiveProject === 'function' && getActiveProject()) || {};
  const cars = input.cars || (!live && prj.id && typeof getActiveReceipts === 'function' && getActiveReceipts(prj.id)) || [];
  const rec = live || cars.find(r => !input.liveOrder?.id || r.orderId === input.liveOrder.id) || {};
  const ord = input.liveOrder || (rec.orderId && typeof getOrder === 'function' && getOrder(rec.orderId)) || {};
  const contract = input.liveContract || (ord.contractId && typeof getContract === 'function' && getContract(ord.contractId));
  const materialId = ord.materialId || contract?.materialId;
  const supplierId = ord.supplierId || contract?.supplierId;
  const mat = input.liveMaterial || (materialId && typeof getMaterial === 'function' && getMaterial(materialId));
  const vendor = supplierId && typeof getSupplier === 'function' && getSupplier(supplierId);

  const liveTpl = !input.tpl && live && typeof getReceiptTemplate === 'function' && getReceiptTemplate(live);
  const studio = !input.tpl && !liveTpl && typeof amisContext === 'function' ? amisContext() : {};
  const tpl = input.tpl || liveTpl || studio.tpl ||
    (rec.orderId && typeof getReceiptTemplate === 'function' && getReceiptTemplate(rec));
  const evaluation = typeof evaluateGatewayForTemplate === 'function' && typeof getGatewayCapabilities === 'function'
    ? evaluateGatewayForTemplate(tpl, prj.id ? session?.activeGatewayId : 'MOBILE_NONE') : null;
  const capabilities = evaluation?.caps;
  const gateway = capabilities && {
    id: capabilities.gatewayId, station: capabilities.station, isMobile: capabilities.isMobile, capabilities, evaluation
  };
  const steps = input.steps || (tpl?.flow?.edges && typeof getWorkbenchSteps === 'function'
    ? getWorkbenchSteps(tpl) : tpl?.flow?.nodes?.filter(n => n.type === 'task') || []);
  const activeNode = steps[rec.step ?? 0];
  const page = input.page || input.pg || tpl?.pages?.[input.node?.pageId] || studio.pg ||
    (!live && tpl?.pages?.[session?.selectedPageId]) || tpl?.pages?.[activeNode?.pageId] || {};
  const node = input.node || (page === studio.pg && studio.node) ||
    (page.id ? tpl?.flow?.nodes?.find(n => n.pageId === page.id) : activeNode);
  const boundChain = tpl?.chains?.[node?.chainId] || (page === studio.pg && studio.chain);
  const chain = input.chain === undefined ? boundChain : input.chain;
  const formValues = input.formValues ?? (live ? rec.formValues : session?.amisPreviewValues) ?? {};
  const staticData = page.staticData || {};
  const blocks = typeof allAmisBlocks === 'function' ? allAmisBlocks(page) : page.blocks || [];
  const orderKey = tpl?.orderKey ?? input.orderKey ?? null;
  const sample = typeof getOrderOrDefault === 'function' ? getOrderOrDefault(orderKey) : {};
  const gross = Number(rec.gross ?? rec.grossKg ?? (live ? 0 : sample.gross) ?? prj.scaleIdleKg ?? 0);
  const tare = Number(rec.tare ?? rec.tareKg ?? (live ? 0 : sample.tare) ?? 0);
  const ship = Number(rec.declared ?? (live ? 0 : sample.qty) ?? 0);
  const netKg = Math.max(0, gross - tare);
  const camKey = mat?.camKey === 'steel' || (!mat?.camKey && orderKey === 'steel') ? 'steel' : 'concrete';
  const project = {
    id: prj.id || '', name: prj.name || '未选择项目', shortName: prj.shortName || prj.name || '未选择项目',
    station: prj.station || '未配置磅房',
    stationShort: prj.stationShort || prj.station || '未配置磅房', gatewayId: prj.gatewayId || '',
    alarmPolicy: prj.alarmPolicy || 'review',
    operator: prj.operator ?? session?.userName ?? prj.manager ?? '系统管理员',
    weightKg: prj.weightKg ?? prj.scaleIdleKg ?? gross
  };
  const orderMode = ord.receivingMode || 'weighbridge_std';
  const receiptMode = rec.receivingMode || orderMode;
  const receivingModeLabel = modeId => typeof getReceivingMode === 'function' ? getReceivingMode(modeId).label : modeId;
  const order = {
    id: ord.id || rec.orderId || sample.code || '未关联订单', sitePart: ord.sitePart ?? sample.note ?? '待指定施工部位',
    receivingMode: orderMode, receivingModeLabel: receivingModeLabel(orderMode),
    plannedQty: ord.plannedQty ?? sample.planned ?? 0, receivedQty: ord.receivedQty ?? sample.base ?? 0,
    expectedDate: ord.expectedDate ?? (typeof DAY === 'string' ? DAY : '')
  };
  order.remainingQty = typeof getOrderRemaining === 'function' ? getOrderRemaining(order) : Math.max(0, order.plannedQty - order.receivedQty);
  const material = {
    name: mat?.name ?? sample.name ?? '待关联物料', spec: mat?.spec ?? sample.spec ?? '—', unit: mat?.unit ?? sample.unit ?? 't',
    density: mat?.density ?? (sample.unit === 'm³' ? 2400 : 1000)
  };
  const supplier = { name: vendor?.name ?? sample.vendor ?? '待关联供应商', shortName: vendor?.shortName ?? vendor?.name ?? sample.vendor ?? '待关联供应商' };
  const id = rec.id || 'REC-PREVIEW';
  const plate = rec.plate || '待登记车牌';
  const receipt = {
    id, plate, declared: ship, grossKg: gross, tareKg: tare, netKg, captures: rec.captures ?? 0,
    receivingMode: receiptMode, receivingModeLabel: receivingModeLabel(receiptMode),
    stepLabel: rec.stepLabel || activeNode?.label || node?.label || '进场称重',
    frontPhotoUrl: `libra://camera/${camKey}/front`, rearPhotoUrl: `libra://camera/${camKey}/rear`,
    deliveryNoteImg: buildDeliveryNoteDataUri({
      orderId: order.id, plate, materialName: material.name, sitePart: order.sitePart, projectName: project.name,
      qtyText: `${ship.toFixed(mat?.precision ?? sample.precision ?? 2)} ${material.unit || ''}`
    }),
    eSignImg: buildESignDataUri({ signer: formValues.driverName || rec.driverName || rec.signer || '现场签收人', plate, receiptId: id })
  };

  const stage = node?.capabilityId === 'cap_weigh_tare' ? 'tare' : 'gross';
  const result = chain && typeof executeLiteFlowChain === 'function'
    ? executeLiteFlowChain(chain, { orderKey, gross, tare, ship, stage, formValues, gateway, alarmPolicy: project.alarmPolicy,
        plate, captures: receipt.captures, material: mat || material, deduct: rec.deduct })
    : typeof computeTemplateQuantity === 'function' ? computeTemplateQuantity(tpl, gross, tare, ship, formValues) : {};
  const outputs = {
    resultCode: evaluation?.status === 'fault' ? 'DEVICE_FAULT' : evaluation?.status === 'blocked' ? 'BLOCKED' : result.resultCode ?? 'PASS',
    netKg: result.net ?? netKg,
    computedQty: result.computedQty ?? result.value ?? netKg / material.density,
    diffPct: result.diffPct ?? result.deviation ?? 0, tolerance: result.tolerance ?? contract?.tolerancePct ?? 2,
    formulaText: result.formulaText || `${gross} kg − ${tare} kg = ${netKg} kg`,
    proofMode: result.proofMode ?? '双向抓拍', slumpMm: Number(result.slumpMm ?? formValues.slumpMm ?? 175)
  };
  const initData = { ...staticData, projectId: project.id, projectName: project.shortName,
    station: gateway?.station || project.stationShort, operator: project.operator, weightKg: project.weightKg };
  const sections = { receipt, order, material, supplier, chain: outputs, form: { ...formValues }, data: initData, project, gateway };
  // Match the controls' initial display without recording untouched defaults as submitted form values.
  const defaults = Object.fromEntries(blocks.filter(b => b.name && b.defaultValue != null).map(b => [b.name, b.defaultValue]));
  const data = { ...defaults, ...initData, ...formValues, ...sections };

  const vars = labels => Object.entries(labels).map(([path, label]) => amisVariable(path, label, lookupAmisPath(data, path)));
  const hasSlump = Object.hasOwn(formValues, 'slumpMm') || result.trace?.some(item => item.compId === 'cmp_slump_ai_eval') ||
    blocks.some(b => b.name === 'slumpMm' || b.type === 'plugin:slump-ai-cam');
  const fields = blocks.filter(b => b.name).map(b => {
    const value = Object.hasOwn(formValues, b.name) ? formValues[b.name] :
      (b.binding ? resolveAmisExpr(b.binding, { amisRuntime: { data } }) : undefined) ?? b.defaultValue ?? '';
    return amisVariable(b.name, b.label || b.name, value, b.type);
  });
  const groups = [
    { id: 'receipt', label: '当前过磅单与抓拍影像', icon: 'Truck', vars: vars({
      'receipt.frontPhotoUrl': '车头抓拍全景图', 'receipt.rearPhotoUrl': '车尾抓拍俯拍图',
      'receipt.deliveryNoteImg': '随车送货单扫描件', 'receipt.eSignImg': '司机电子签名图',
      'receipt.receivingMode': '本次收货方式编码', 'receipt.receivingModeLabel': '本次收货方式',
      'receipt.declared': '申报数量',
      'receipt.id': '过磅单编号', 'receipt.plate': '车牌号', 'receipt.grossKg': '毛重 (kg)',
      'receipt.tareKg': '皮重 (kg)', 'receipt.netKg': '净重 (kg)', 'receipt.captures': '抓拍组数', 'receipt.stepLabel': '当前作业步骤'
    }) },
    { id: 'order', label: '关联要货订单与物料', icon: 'ClipboardList', vars: vars({
      'order.id': '要货订单编号', 'order.sitePart': '施工部位', 'order.remainingQty': '订单剩余可收量',
      'order.receivingMode': '订单收货方式编码', 'order.receivingModeLabel': '订单收货方式',
      'order.plannedQty': '计划数量', 'order.receivedQty': '已收数量', 'order.expectedDate': '预计到货日期',
      'material.name': '物料名称', 'material.spec': '物料规格', 'material.unit': '计量单位', 'material.density': '换算密度',
      'supplier.name': '供应商名称', 'supplier.shortName': '供应商简称'
    }) },
    { id: 'chain', label: '绑定组件链输出 (LiteFlow)', icon: 'Workflow', vars: vars({
      'chain.resultCode': '执行结果码', 'chain.netKg': '过磅净重 (kg)', 'chain.computedQty': '换算数量',
      'chain.diffPct': '数量偏差 (%)', 'chain.tolerance': '允许偏差 (%)', 'chain.formulaText': '计算公式',
      'chain.proofMode': '抓拍模式', ...(hasSlump && { 'chain.slumpMm': '坍落度 (mm)' })
    }) },
    { id: 'page', label: '本页表单字段与静态数据', icon: 'FileText', vars: [
      ...fields, ...Object.entries(staticData).map(([key, value]) => amisVariable('data.' + key, '静态数据 · ' + key, value, 'static'))
    ] },
    { id: 'project', label: '项目与值班环境', icon: 'HardHat', vars: vars({
      'project.id': '项目编号', 'project.name': '项目名称', 'project.shortName': '项目简称',
      'project.station': '磅房名称', 'project.stationShort': '磅房简称', 'project.gatewayId': '项目默认网关',
      'gateway.id': '当前网关编号', 'gateway.station': '当前作业点', 'gateway.isMobile': '无网关移动态',
      'gateway.capabilities.SCALE': '地磅状态', 'gateway.capabilities.LPR': '车牌识别状态',
      'gateway.capabilities.CAMERA': '监控状态', 'gateway.capabilities.cameraChannels': '监控在线路数',
      'gateway.capabilities.BARRIER': '道闸状态', 'gateway.evaluation.degradeMode': '网关运行模式',
      'gateway.evaluation.label': '模板适配结论',
      'project.alarmPolicy': '告警策略', 'project.operator': '值班人员', 'project.weightKg': '地磅读数 (kg)'
    }) }
  ];
  const snapshot = JSON.parse(JSON.stringify(sections, amisPreviewJsonValue));
  return { data, groups, snapshot, gateway };
}
