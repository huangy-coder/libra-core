// System components and company blocks share the renderer, but have separate palettes.
const AMIS_SYSTEM_GROUPS = {
  '布局容器': [
    ['flex','Flex 布局','Rows3'], ['grid-2','分栏','Split'], ['container','容器','Box'],
    ['free-container','自由容器','Focus'], ['status-box','状态容器','Layers3'],
    ['affix-container','吸附容器','MapPin'], ['float-container','悬浮容器','PanelsTopLeft'],
    ['collapse','折叠面板','ChevronsUpDown'], ['panel','面板','PanelLeft'], ['tabs','选项卡','PanelsTopLeft']
  ],
  '数据容器': [
    ['table','表格 2.0','FileSpreadsheet'], ['form-group','表单','ClipboardList'], ['service','服务 Service','Server'],
    ['crud','增删改查','Database'], ['cards','卡片列表','LayoutDashboard'], ['list','列表','ListOrdered'], ['chart','图表','ChartNoAxesCombined']
  ],
  '表单项': [
    ['input-text','文本框','Type'], ['textarea','多行文本框','AlignLeft'], ['input-number','数字框','Hash'],
    ['select','下拉框','ListFilter'], ['nested-select','级联选择器','GitBranch'], ['chained-select','链式下拉框','Workflow'],
    ['dropdown-button','下拉按钮','ChevronDown'], ['checkboxes','复选框','ListChecks'], ['radios','单选框','CircleDot'],
    ['checkbox','勾选框','SquareCheckBig'], ['switch','开关','Settings2'], ['input-range','滑块','SlidersHorizontal'],
    ['input-rating','评分','Sparkles'], ['button-group-select','按钮点选','Rows3'], ['input-date','日期','CalendarDays'],
    ['input-time','时间','Clock3'], ['input-datetime','日期时间','FileClock'], ['input-date-range','日期范围','CalendarDays'],
    ['input-color','颜色选择','Diamond'], ['input-file','文件上传','ArrowUp'], ['input-image','图片上传','Camera'],
    ['tree-select','树形选择','Network'], ['input-tag','标签选择','Tags'], ['input-password','密码框','LockKeyhole']
  ],
  '功能': [
    ['button','按钮','MousePointer2'], ['button-group','按钮组','Blocks'], ['button-toolbar','按钮工具栏','Settings2'],
    ['nav','导航','Menu'], ['breadcrumb','面包屑','ChevronRight'], ['pagination','分页','MoreHorizontal'],
    ['search-box','搜索框','Search'], ['wizard','向导','Route'], ['link','链接','ExternalLink'], ['action-dialog','弹窗按钮','PanelsTopLeft']
  ],
  '展示': [
    ['tpl','文字','Type'], ['heading','标题','Heading'], ['tag','标签','Tags'], ['status','状态','CircleDot'],
    ['image','图片','Images'], ['carousel','轮播图','ArrowLeftRight'], ['avatar','头像','UserRound'], ['card','卡片','PanelLeft'],
    ['property','属性表','ClipboardList'], ['progress','进度条','Percent'], ['steps','步骤条','Route'], ['timeline','时间轴','History'],
    ['qrcode','二维码','ScanLine'], ['video','视频','Video'], ['audio','音频','CirclePlay'], ['stat-card','指标卡','Gauge'],
    ['markdown','Markdown','BookOpen'], ['json-view','JSON 视图','CodeXml']
  ],
  '其他': [
    ['alert','提示横幅','Info'], ['divider','分隔线','Minus'], ['tooltip-wrapper','文字提示','CircleHelp'],
    ['iframe','内嵌页面','ExternalLink'], ['log','实时日志','ScrollText'], ['custom-html','自定义代码','Code2']
  ]
};
const AMIS_WORKBENCH_BLOCKS = [
  ['wb:ribbon','单据信息带','ReceiptText'], ['wb:steps','流程步骤条','Route'],
  ['wb:queue','在场车辆队列','Truck'], ['wb:dock','操作指令底栏','ClipboardCheck']
];
const AMIS_PALETTE = [...Object.values(AMIS_SYSTEM_GROUPS).flat(), ...AMIS_WORKBENCH_BLOCKS]
  .map(([type,label,icon]) => ({type,label,icon}));
const AMIS_FIELDS = new Set([...AMIS_SYSTEM_GROUPS['表单项'].map(([type]) => type), 'table', 'crud', 'search-box']);
const AMIS_MULTI_SLOT = { 'grid-2':'第', tabs:'选项', 'status-box':'状态', wizard:'步骤' };
const AMIS_PATH_OPTIONS = ['主体结构/混凝土','主体结构/钢筋','临时工程/砂石','临时工程/水泥'];
const AMIS_DEMO_IMAGES = { 0:'车头全景', 1:'车尾俯拍', 2:'钢材进场', 3:'钢材出场' };
const AMIS_IMAGE_SHORTCUTS = [
  ['车头抓拍','${receipt.frontPhotoUrl}','车头全景'], ['车尾抓拍','${receipt.rearPhotoUrl}','车尾俯拍'],
  ['随车送货单','${receipt.deliveryNoteImg}'], ['电子签名','${receipt.eSignImg}']
];
const AMIS_DEFAULTS = {
  cards: { label:'到场物料', items:['物料项 A | 0.00 | 待验收','物料项 B | 0.00 | 待复核'] },
  list: { label:'到货清单', items:['待登记车辆 | 磅房 | 待过磅','待验收批次 | 现场区 | 验收中'] },
  chart: { label:'分时收货量', chartType:'bar', unit:'m³', items:['08时|0','09时|0','10时|0','11时|0','12时|0','13时|0'] },
  'input-text': { placeholder:'请输入内容' }, textarea: { placeholder:'请输入内容' },
  'input-number': { label:'数值字段', name:'slumpMm', placeholder:'请输入数值', unit:'mm' },
  select: { options:['合格','不合格'], placeholder:'请选择' },
  'nested-select': { options:AMIS_PATH_OPTIONS, placeholder:'请选择物料分类' },
  'chained-select': { options:AMIS_PATH_OPTIONS, defaultValue:'主体结构/混凝土' },
  'tree-select': { options:AMIS_PATH_OPTIONS, placeholder:'请选择分类或子项' },
  'dropdown-button': { options:['通过验收','待复核','退回'], placeholder:'选择处理方式' },
  checkboxes: { options:['随车单据','外观','规格'] }, radios: { options:['合格','不合格'] },
  checkbox: { defaultValue:false },
  switch: { label:'自动抓拍', defaultValue:true, onText:'开启', offText:'关闭' },
  'input-range': { label:'收货比例', min:0, max:100, step:1, defaultValue:50, unit:'%' },
  'input-rating': { label:'到货质量', defaultValue:5 },
  'button-group-select': { label:'处理方式', options:['接收','复核','退回'], defaultValue:'接收' },
  'input-date': { defaultValue:DAY }, 'input-time': { defaultValue:'08:30' },
  'input-datetime': { defaultValue:DAY + 'T08:30' }, 'input-date-range': { defaultValue:[DAY, DAY] },
  'input-color': { defaultValue:'#2468f2' },
  'input-file': { label:'随车单据', placeholder:'添加模拟附件' },
  'input-image': { label:'现场影像', placeholder:'添加模拟照片' },
  'input-tag': { label:'验收标签', defaultValue:['进场','已核验'], placeholder:'输入标签' },
  'input-password': { placeholder:'请输入密码' },
  button: { label:'确认验收', buttonLevel:'primary', action:'toast', message:'验收确认成功' },
  'button-group': { items:['保存记录','发起复核','提交验收'], buttonLevel:'primary' },
  'button-toolbar': { items:['刷新','导出','打印'], buttonLevel:'default' },
  nav: { items:['要货订单','在场车辆','验收记录'], orientation:'horizontal', active:1 },
  breadcrumb: { items:['项目管理','当前项目','进场收货'] },
  pagination: { max:5, active:1 },
  'search-box': { placeholder:'搜索订单或车牌', items:['订单编号','车牌号','物料名称'] },
  link: { label:'查看收货说明', url:'#workbench', text:'按订单核对车牌、物料与数量，确认后提交验收。' },
  'action-dialog': { label:'查看验收要求', text:'请核对送货凭证、物料规格与现场影像，确认无误后签收。', buttonLevel:'default' },
  tpl: { text:'本次验收须核对随车单据、车牌号与实际过磅数据。' },
  heading: { text:'进场验收记录', level:'h3' },
  tag: { text:'现场验收', tagTone:'cobalt' }, status: { text:'计量设备在线', tagTone:'sage' },
  image: {
    label:'进场抓拍', caption:'${project.stationShort} · ${receipt.plate}', src:'${receipt.frontPhotoUrl}',
    defaultImage:'libra://camera/concrete/front', thumbMode:'cover', imgHeight:196, enlargeAble:true, imageIndex:0
  },
  carousel: { items:['车头全景','车尾俯拍','钢材进场','钢材出场'], active:1 },
  avatar: { text:'${project.operator}', caption:'现场值班人员' },
  card: { label:'随车送货单', text:'${material.name} · ${receipt.declared} ${material.unit}', caption:'${order.id}' },
  property: { label:'本车信息', items:['车牌号 | 待登记车牌','收货物料 | 待关联物料','送货量 | 0.00'] },
  progress: { label:'订单执行进度', percent:0, tagTone:'cobalt' },
  steps: { items:['车辆进场','过磅','卸货验收','完成'], active:1 },
  timeline: { label:'作业轨迹', items:['步骤 1 | 登记进场','步骤 2 | 现场称重与验收'] },
  qrcode: { text:'${order.id}', caption:'扫码查看要货订单' },
  video: { label:'现场监控回放', duration:45, imageIndex:0 },
  audio: { label:'验收语音记录', duration:28 },
  'stat-card': { label:'今日收货量', defaultValue:0, unit:'t', trend:'0%' },
  markdown: { text:'### 验收说明\n请核对**物料规格**和送货凭证。\n- 确认车牌号\n- 留存现场照片' },
  'json-view': { label:'过磅数据', text:'{"plate":"","grossKg":0,"stable":true}' },
  alert: { text:'请核对车辆信息与称重数据', level:'info' }, divider: { label:'验收信息' },
  'tooltip-wrapper': { text:'确定量', caption:'根据合同计量规则计算的最终结算数量' },
  iframe: { label:'项目看板', url:'/libra/project/overview' },
  log: { label:'地磅遥测', items:['等待车辆上磅','地磅回零检测正常'] },
  'custom-html': { text:'<strong>计量记录</strong>\n<p>请核对本车收货信息。</p>' }
};

const AMIS_PARTS = { page: '页面', ...AMIS_REGIONS, steps: '流程步骤条', dock: '操作指令底栏' };
const AMIS_WIDTHS = { full: '整行 12 栅格', half: '半行 6 栅格', third: '1/3 宽' };

function resetAmisSelection() {
  Object.assign(state, {
    selectedAmisBlockUid: '__page__', amisLeftTab: 'components', amisRightTab: 'props', amisCompTab: 'system',
    amisPaletteQuery: '', amisPreviewMode: false, amisPreviewValues: {}, amisSlots: {}, amisCamView: 'dual'
  });
}

function findAmisBlock(pg, id) {
  let match;
  for (const region of ['body', 'aside']) {
    walkAmisBlocks(region === 'body' ? pg.blocks : pg.asideBlocks, (block, at) => {
      if (block.uid === id) match = { ...at, region };
    });
  }
  return match;
}

function amisContext(tpl = getStudioDraft()) {
  if (!tpl) return { tpl: null, pg: null, node: null, chain: null, at: null, block: null, wb: getPageWorkbenchConfig(null, null) };
  const pg = tpl.pages[state.selectedPageId];
  const node = tpl.flow.nodes.find(n => n.pageId === pg?.id);
  const chain = tpl.chains[node?.chainId];
  const at = pg && findAmisBlock(pg, state.selectedAmisBlockUid);
  return { tpl, pg, node, chain, at, block: at?.block, wb: getPageWorkbenchConfig(pg, node) };
}

function selectAmisBlock(id, reveal = false) {
  state.selectedAmisBlockUid = id;
  let { pg, at } = amisContext();
  while (at?.parent) {
    state.amisSlots[at.parent.uid] = at.slot;
    at = findAmisBlock(pg, at.parent.uid);
  }
  render();
  if (reveal) revealAmisSelection();
}

function revealAmisSelection() {
  const el = document.querySelector('.aeCanvas .amisEditBlock.selected, .aeCanvas .aeRegion.selected');
  const canvas = document.querySelector('.aeCanvas');
  if (canvas && state.selectedAmisBlockUid === '__page__') canvas.scrollTop = 0;
  if (!el || !canvas) return;
  const box = el.getBoundingClientRect(), view = canvas.getBoundingClientRect();
  if (box.top < view.top + 30 || box.bottom > view.bottom) canvas.scrollTop += box.top - view.top - 40;
}

function selectAmisSlot(id, index, design = true) {
  state.amisSlots[id] = index;
  if (design) selectAmisBlock(id);
  else render();
}

function setAmisCamView(view) {
  state.amisCamView = view;
  render();
}

function setAmisTab(key, tab) {
  state[key] = tab;
  if (key === 'amisCompTab') state.amisPaletteQuery = '';
  render();
}

function editAmis(fn, typingKey) {
  const ctx = amisContext();
  mutateDraft(() => fn(ctx), { redraw: !typingKey, coalesceKey: typingKey && `${ctx.pg.id}:${ctx.block?.uid || 'page'}:${typingKey}` });
  // Keep caret/IME composition in the inspector during text edits.
  if (!typingKey) return;
  const canvas = document.querySelector('.aeCanvas');
  if (!canvas) return;
  const top = canvas.scrollTop;
  canvas.innerHTML = renderAmisCanvas(amisContext());
  canvas.scrollTop = top;
  const { pg, node } = ctx;
  if (typingKey === 'name' && !ctx.block) {
    document.querySelector('.aePageSelect option:checked').textContent = pg.name;
    const crumb = document.querySelector('.studioContextPill.pg');
    if (crumb) crumb.innerHTML = ico('PanelsTopLeft',13) + ' ' + h(pg.name);
  }
  if ($('amisJsonBox')) $('amisJsonBox').value = JSON.stringify(toAmisJson(pg, node), null, 2);
  if ($('aeOutline')) $('aeOutline').innerHTML = renderAmisOutline(pg);
}

function aeImageHeight(value) {
  return value === '' ? '' : Math.max(80,Math.min(480,Number(value)));
}

function updateAmisProp(key, value, typing = false) {
  if (key === 'name' && ['__proto__','prototype','constructor'].includes(value)) return toast('请输入有效字段名');
  editAmis(({pg, block}) => {
    const target = block || pg;
    if (key.startsWith('style.')) (target.style ||= {})[key.slice(6)] = value;
    else if (key.startsWith('props.')) (target.props ||= {})[key.slice(6)] = value;
    else if (['options','items'].includes(key) || (key === 'defaultValue' && ['checkboxes','input-tag','input-date-range'].includes(target.type))) {
      const separator = value.includes('\n') ? '\n' : /[,，]/;
      target[key] = value.split(separator).map(v => v.trim()).filter(Boolean);
    } else if (['min','max','step','percent','duration','active','imageIndex'].includes(key) ||
      (key === 'defaultValue' && ['input-number','input-range','input-rating','stat-card'].includes(target.type))) {
      target[key] = value === '' ? '' : Number(value);
    } else if (key === 'imgHeight') target[key] = aeImageHeight(value);
    else if (key === 'enlargeAble') target[key] = value === true || value === 'true';
    else target[key] = value;
  }, typing ? key : null);
}

// Hiding a region preserves its contents. Explicit deletion also removes its subtree.
function selectedAmisRegion(id = state.selectedAmisBlockUid) {
  return Object.keys(AMIS_PARTS).find(key => key !== 'page' && id === `__${key}__`);
}

function isAmisPageCleared(pg) {
  const regions = getPageRegions(pg);
  const wb = getPageWorkbenchConfig(pg);
  return !regions.header && !regions.toolbar && !regions.aside &&
    !wb.showStepBar && !wb.showDock && !pg.blocks?.length && !pg.asideBlocks?.length;
}

function isAmisPageEmpty(pg) {
  return !getPageRegions(pg).body && isAmisPageCleared(pg);
}

function setAmisRegion(key, visible) {
  editAmis(({pg, at}) => {
    pg.regions = { ...getPageRegions(pg), [key]: visible };
    if (!visible && (selectedAmisRegion() === key || at?.region === key)) state.selectedAmisBlockUid = '__page__';
  });
}

function forgetAmisBlocks(blocks, nextSelection) {
  walkAmisBlocks(blocks, b => {
    delete state.amisSlots[b.uid];
    if (b.name) delete state.amisPreviewValues[b.name];
    if (state.selectedAmisBlockUid === b.uid) state.selectedAmisBlockUid = nextSelection;
  });
}

function deleteAmisRegion(key) {
  if (key === 'page' || !Object.hasOwn(AMIS_PARTS, key)) return;
  editAmis(({pg}) => {
    if (key === 'steps' || key === 'dock') {
      (pg.workbench ||= {})[key === 'steps' ? 'showStepBar' : 'showDock'] = false;
    } else {
      pg.regions = { ...getPageRegions(pg), [key]: false };
      if (key === 'aside' || key === 'body') {
        const list = key === 'aside' ? 'asideBlocks' : 'blocks';
        forgetAmisBlocks(pg[list], '__page__');
        pg[list] = [];
      }
    }
    if (selectedAmisRegion() === key) state.selectedAmisBlockUid = '__page__';
  });
  toast(`已删除「${AMIS_PARTS[key]}」，可撤销恢复`);
}

function clearAmisPage() {
  if (isAmisPageCleared(amisContext().pg)) return;
  editAmis(({pg, wb}) => {
    pg.blocks = [];
    pg.asideBlocks = [];
    pg.regions = { ...CLEARED_AMIS_REGIONS };
    pg.workbench = { ...wb, showRibbon: false, showStepBar: false, showDock: false };
    state.selectedAmisBlockUid = '__page__';
    state.amisSlots = {};
    state.amisPreviewValues = {};
    state.amisRightTab = 'props';
  });
  toast('已清空全部页面区块与组件，可从左侧组件库从零搭建（支持撤销恢复）');
}

function updateWorkbenchPrimaryLabel(value) {
  editAmis(({pg, node}) => {
    (pg.workbench ||= {}).primaryLabel = value;
    if (node) node.actionLabel = value;
  }, 'primaryLabel');
}

function toggleWorkbenchProp(key, value) {
  editAmis(({pg}) => {
    (pg.workbench ||= {})[key] = value;
    const region = selectedAmisRegion();
    if (!value && ((key === 'showStepBar' && region === 'steps') || (key === 'showDock' && region === 'dock'))) {
      state.selectedAmisBlockUid = '__page__';
    }
  });
}

function toggleRibbonField(key) {
  editAmis(({pg, wb}) => {
    (pg.workbench ||= {}).ribbonFields = wb.ribbonFields.includes(key) ? wb.ribbonFields.filter(k => k !== key) : [...wb.ribbonFields, key];
  });
}

function toggleToolbarAction(key) {
  editAmis(({pg}) => {
    const keys = getToolbarActions(pg);
    pg.toolbar = keys.includes(key) ? keys.filter(k => k !== key) : [...keys,key];
  });
}

function editAmisData(index, key, value) {
  const entries = Object.entries(amisContext().pg.staticData || {});
  if (index === -1) {
    let n = entries.length + 1;
    while (entries.some(([k]) => k === `key${n}`)) n++;
    entries.push([`key${n}`, '']);
  } else if (!key) entries.splice(index, 1);
  else {
    if (key === 'key' && (!value || entries.some(([k],i) => k === value && i !== index))) {
      render();
      return toast('键名不能为空或重复');
    }
    entries[index][key === 'key' ? 0 : 1] = value;
  }
  editAmis(({pg}) => { pg.staticData = Object.fromEntries(entries); }, key === 'value' ? `data${index}` : null);
}

function newAmisSlot(type, i) {
  const title = type === 'grid-2' ? `第 ${i+1} 列` : AMIS_MULTI_SLOT[type] ? `${AMIS_MULTI_SLOT[type]} ${i+1}` : '内容区';
  return { title, blocks: [] };
}

function resizeAmisSlots(count) {
  editAmis(({block}) => {
    const slots = block.slots;
    while (slots.length < count) slots.push(newAmisSlot(block.type, slots.length));
    const rest = slots.splice(count);
    rest.forEach(slot => slots[count-1].blocks.push(...slot.blocks));
    state.amisSlots[block.uid] = 0;
  });
}

function insertAmisBlock(template, duplicate = false) {
  editAmis(({pg, at, block}) => {
    const copy = clone(template);
    const names = new Set(allAmisBlocks(pg).map(b => b.name));
    walkAmisBlocks([copy], b => {
      b.uid = uid('b');
      if (!b.name) return;
      let suffix = 2, name = b.name;
      while (names.has(name)) name = `${b.name}_${suffix++}`;
      b.name = name;
      names.add(name);
    });
    // A hover tool can target a different block from the current selection.
    const target = duplicate ? findAmisBlock(pg, template.uid) : at;
    const region = target?.region || (state.selectedAmisBlockUid === '__aside__' ? 'aside' : 'body');
    if (!getPageRegions(pg)[region]) pg.regions = { ...getPageRegions(pg), [region]: true };
    if (duplicate) target.list.splice(target.index + 1, 0, copy);
    else if (block?.slots) (block.slots[state.amisSlots[block.uid]] || block.slots[0]).blocks.push(copy);
    else if (at) at.list.splice(at.index + 1, 0, copy);
    else if (region === 'aside') (pg.asideBlocks ||= []).push(copy);
    else (pg.blocks ||= []).push(copy);
    state.selectedAmisBlockUid = copy.uid;
    state.amisRightTab = 'props';
  });
  revealAmisSelection();
}

function addAmisBlock(type) {
  const def = AMIS_PALETTE.find(p => p.type === type);
  if (!def) return;
  const b = { type, source: 'amis', label: def.label, width: 'full', ...AMIS_DEFAULTS[type] };
  if (AMIS_CONTAINERS.includes(type)) {
    const count = type === 'wizard' ? 3 : AMIS_MULTI_SLOT[type] ? 2 : 1;
    b.slots = Array.from({ length: count }, (_, i) => newAmisSlot(type, i));
    if (['panel','collapse','form-group'].includes(type)) b.panelTitle = def.label;
  } else if (AMIS_FIELDS.has(type)) b.name ||= type.replaceAll('-', '_');
  insertAmisBlock(b);
}

function addPluginWidgetBlock(type) {
  const w = listInstalledWidgets().find(w => w.id === type);
  if (!w) return toast('请先安装对应插件');
  insertAmisBlock({ type, source: 'plugin', pluginId: w.pluginId, label: w.name, name: type === 'plugin:e-sign' ? 'eSign' : undefined, width: 'full', props: w.defaultProps || {} });
}

function editAmisStructure(id, action) {
  const at = findAmisBlock(amisContext().pg, id);
  if (!at) return;
  const { block, list, index, region, parent } = at;
  if (action === 'copy') return insertAmisBlock(block, true);
  editAmis(() => {
    if (action === 'delete') {
      forgetAmisBlocks(list.splice(index, 1), parent?.uid || `__${region}__`);
    } else if (action === 'width') {
      block.width = block.width === 'full' ? 'half' : 'full';
    } else {
      const to = index + (action === 'up' ? -1 : 1);
      if (list[to]) [list[index], list[to]] = [list[to], list[index]];
    }
  });
  revealAmisSelection();
}

function saveAmisControl() {
  const { block } = amisContext();
  if (!block) return;
  state.customFields.push(clone(block));
  state.amisCompTab = 'custom';
  state.amisLeftTab = 'components';
  state.amisPaletteQuery = '';
  render();
  toast('已存入公司模板库的「我的控件」');
}

function applyAmisJson() {
  const { pg, node, tpl } = amisContext();
  let parsed;
  try {
    parsed = decodeAmisPage(JSON.parse($('amisJsonBox').value), pg);
  } catch (error) {
    return toast(`Schema 校验失败 · ${error.message}`);
  }
  mutateDraft(() => {
    tpl.pages[pg.id] = parsed;
    if (node) node.actionLabel = parsed.workbench.primaryLabel;
    state.selectedAmisBlockUid = '__page__';
    state.amisPreviewValues = {};
  });
  toast('已校验并应用页面 Schema');
}

function renderAmisTabs(key, defs, cls) {
  return `<div class="${cls}" role="tablist">${defs.map(([value, label, icon]) => {
    const active = state[key] === value;
    return `<button type="button" role="tab" aria-selected="${active}" data-tab="${value}" class="${active ? 'active' : ''}"
      onclick="setAmisTab('${key}','${value}')" title="${label}">${icon ? ico(icon, 17) : ''}<span>${label}</span></button>`;
  }).join('')}</div>`;
}

function amisGroup(key, label, content, startClosed = false, searching = false) {
  const closed = !searching && (state.amisCollapsed[key] ?? startClosed);
  return `<section class="aeGroup"><button type="button" class="aeGroupHead" aria-expanded="${!closed}"
    onclick="state.amisCollapsed['${key}']=${!closed};render()">${ico(closed ? 'ChevronRight' : 'ChevronDown', 13)}${label}</button>
    ${closed ? '' : `<div class="aeGroupBody">${content}</div>`}</section>`;
}

function renderAmisPalette() {
  const q = state.amisPaletteQuery.trim().toLowerCase();
  const group = (key, label, defs, wide = false) => {
    const matches = defs.filter(([type, name]) => `${label} ${name} ${type}`.toLowerCase().includes(q));
    const tiles = matches.map(([type, name, icon, action]) =>
      `<button type="button" class="aeTile" data-component="${h(type)}" title="${h(name)}" onclick="${action || `addAmisBlock('${type}')`}">
        ${ico(icon || 'Blocks', wide ? 16 : 14)}<span>${h(name)}</span></button>`).join('');
    if (!tiles && q) return '';
    const heading = `${label}<small class="aeGroupCount">${matches.length}</small>`;
    return amisGroup(key, heading, tiles ? `<div class="aeTiles ${wide ? 'wide' : ''}">${tiles}</div>` : '<small>选中组件后可存为我的控件</small>', false, !!q);
  };
  const result = state.amisCompTab === 'system'
    ? Object.entries(AMIS_SYSTEM_GROUPS).map(([name, defs], i) => group(`sys${i}`, name, defs)).join('')
    : group('plugins', 'Libra 插件专用组件', listInstalledWidgets().map(w => [w.id,w.name,w.icon,`addPluginWidgetBlock('${w.id}')`]), true)
      + group('workbench', '工作台业务区块', AMIS_WORKBENCH_BLOCKS, true)
      + group('saved', '我的控件（公司内复用）', state.customFields.map((b,i) => [b.type,b.label,'BookmarkPlus',`insertAmisBlock(state.customFields[${i}])`]), true);
  return result || '<div class="aePlaceholder">没有匹配的组件</div>';
}

function amisClearButton(pg, location) {
  const attrs = { toolbar: 'data-toolbar-action="clear-page"', outline: 'data-action="clear-page"', inspector: 'data-inspector-clear="page"' };
  const label = location === 'inspector' ? '清空全部区块与组件' : '清空页面';
  return `<button type="button" class="btn sm aeClear" ${attrs[location]} onclick="clearAmisPage()"
    ${isAmisPageCleared(pg) ? 'disabled' : ''}>${ico('Trash2',14)}<span>${label}</span></button>`;
}

function renderAmisOutline(pg) {
  const row = (id, name, icon, level, remove = '', action = '') => `<div class="aeTreeRow ${id === state.selectedAmisBlockUid ? 'active' : ''}" style="--depth:${level}">
    <button type="button" onclick="${action || `selectAmisBlock('${id}',true)`}" title="${h(name)}">${ico(icon,14)}<span>${h(name)}</span></button>
    ${remove ? `<button type="button" class="iconBtn" aria-label="删除${h(name)}" title="删除${h(name)}" data-outline-delete="${h(id)}"
      onclick="${remove}">${ico('Trash2',14)}</button>` : ''}</div>`;
  const children = (blocks, depth) => (blocks || []).map(b => {
    const icon = getWidgetDef(b.type)?.icon || AMIS_PALETTE.find(c => c.type === b.type)?.icon || 'Blocks';
    return row(b.uid, b.label, icon, depth, `editAmisStructure('${b.uid}','delete')`) + (b.slots || []).map((s,i) =>
      (b.slots.length > 1 ? row(null, s.title, 'CornerDownRight', depth+1, '', `selectAmisSlot('${b.uid}',${i});revealAmisSelection()`) : '') +
      children(s.blocks, depth + (b.slots.length > 1 ? 2 : 1))).join('');
  }).join('');
  const wb = getPageWorkbenchConfig(pg);
  const visible = { ...getPageRegions(pg), steps: wb.showStepBar, dock: wb.showDock };
  const section = (key, icon, blocks) => visible[key]
    ? row(`__${key}__`, AMIS_PARTS[key], icon, 1, `deleteAmisRegion('${key}')`) + children(blocks, 2) : '';
  return row('__page__','页面 Page','PanelsTopLeft',0) + section('header','Heading') + section('toolbar','Settings2') +
    section('aside','PanelLeft',pg.asideBlocks) + section('steps','Route') +
    section('body','LayoutDashboard',pg.blocks) + section('dock','ClipboardCheck');
}

function renderAmisDrawer({pg, node}) {
  if (state.amisLeftTab === 'outline') return `<h3 class="aeDrawerTitle">页面大纲${amisClearButton(pg,'outline')}</h3>
    <div id="aeOutline" data-ae-scroll="outline" class="aeDrawerBody">${renderAmisOutline(pg)}</div>`;
  if (state.amisLeftTab === 'code') return `<h3 class="aeDrawerTitle">AMIS JSON Schema</h3>
    <textarea id="amisJsonBox" spellcheck="false" aria-label="AMIS JSON Schema" data-ae-scroll="code">${h(JSON.stringify(toAmisJson(pg, node),null,2))}</textarea>
    <div class="aeCodeActions">${btn('复制 JSON', "copyText($('amisJsonBox').value)",'Copy','sm')}${btn('校验并应用','applyAmisJson()','Check','sm primary')}</div>`;
  return `${renderAmisTabs('amisCompTab', [['system','系统组件'],['custom','自定义组件']], 'aeTabs aeCompTabs')}
    <label class="aeSearch">${ico('Search',15)}<input type="search" value="${h(state.amisPaletteQuery)}" placeholder="输入关键字查询组件"
      oninput="state.amisPaletteQuery=this.value;$('aePalette').innerHTML=renderAmisPalette();$('aePalette').scrollTop=0"></label>
    <div class="aeDrawerBody" id="aePalette" data-ae-scroll="${state.amisCompTab}">${renderAmisPalette()}</div>`;
}

function renderAmisRegion(key, content) {
  const id = `__${key}__`;
  return `<div class="aeRegion ae-${key} ${state.selectedAmisBlockUid === id ? 'selected' : ''}" data-region="${key}"
    onclick="event.stopPropagation();selectAmisBlock('${id}')">
    <div class="aeBlueTab aeRegionTools"><span>${AMIS_PARTS[key]}</span>
      <button type="button" data-delete-region="${key}" aria-label="删除${AMIS_PARTS[key]}" title="删除${AMIS_PARTS[key]}"
        onclick="event.stopPropagation();deleteAmisRegion('${key}')">${ico('Trash2',13)}</button></div>
    ${content}</div>`;
}

function renderAmisEditBlock(b, content, width) {
  const selected = state.selectedAmisBlockUid === b.uid;
  const tool = (key, title, icon) => `<button type="button" aria-label="${title}" title="${title}"
    ${key === 'delete' ? `data-delete-block="${h(b.uid)}"` : ''}
    onclick="editAmisStructure('${b.uid}','${key}')">${icon ? ico(icon, 13) : width === 'half' ? '1' : '½'}</button>`;
  return `<div class="amisCell amisEditBlock ${selected ? 'selected' : ''} ${width} ${b.slots ? 'hasSlots' : ''}"
    data-block="${h(b.uid)}" onclick="event.stopPropagation();selectAmisBlock('${b.uid}')">
    <div class="aeBlueTab aeBlockTools" onclick="event.stopPropagation()"><span title="${h(b.label)}">${h(b.label)}</span>
      ${tool('width','切换整行 / 半行')}${tool('up','上移','ArrowUp')}${tool('down','下移','ArrowDown')}${tool('copy','复制','Copy')}${tool('delete','删除','Trash2')}</div>
    ${content}</div>`;
}

function renderAmisCanvas({ tpl, pg, node, chain }) {
  const preview = state.amisPreviewMode;
  const page = renderAmisWorkbench(pg, {
    tpl, node, chain, liveProject: getActiveProject(), orderKey: tpl.orderKey,
    formValues: state.amisPreviewValues, previewOnly: true, design: !preview
  });
  const selected = state.selectedAmisBlockUid === '__page__';
  return `<div class="aePage ${state.amisViewport === 'h5' ? 'h5' : 'pc'} ${preview ? 'preview' : 'design'} ${selected ? 'selected' : ''}"
    ${preview ? '' : `onclick="selectAmisBlock('__page__')"`}>
    ${preview ? '<div id="amisPreviewMsg" role="status"></div>' :
      `<div class="aeBlueTab aePageTools" onclick="event.stopPropagation()">
        <button type="button" onclick="selectAmisBlock('__page__')">页面</button>
        ${iconBtn('ArrowUp','选择页面',"selectAmisBlock('__page__')")}
        ${iconBtn('MoreHorizontal','查看页面大纲',"setAmisTab('amisLeftTab','outline')")}</div>`}
    ${page}</div>`;
}

function previewWorkbenchAction(action) {
  if (action === 'submit') return validateAmisPreview();
  const { tpl } = amisContext();
  const messages = { queue: `在场车辆 · ${getActiveReceipts().length} 辆`, detail: `关联模板 · ${tpl?.name || '未选择模板'}`,
    exception: '预览模式 · 已模拟异常申请', capture: '预览模式 · 已模拟抓拍留证' };
  toast(messages[action]);
}

function validateAmisPreview() {
  const {pg, tpl, node, chain} = amisContext();
  const values = state.amisPreviewValues;
  const missing = validateAmisValues(pg, values, chain);
  let text;
  if (missing.length) text = `请先完成必填项 · ${missing.join('、')}`;
  else if (!amisEventEnabled(pg, 'submit', 'submit')) text = '主操作提交事件已停用';
  else {
    const result = chain ? executeLiteFlowChain(chain, { orderKey: tpl.orderKey, formValues: values }) : null;
    const next = node && findNextFlowTarget(tpl.flow, node.id, result?.resultCode || 'PASS', values);
    text = `表单校验通过 · ${result?.resultCode || 'PASS'} → ${next?.target?.label || '完成'}`;
    notifyAmisEvent(pg,'submit');
  }
  const msg = $('amisPreviewMsg');
  if (msg) {
    msg.className = missing.length ? 'invalid' : 'valid';
    msg.textContent = text;
    msg.scrollIntoView({block:'nearest'});
  }
  return !missing.length;
}

function renderAmisEditor(tpl) {
  const ctx = amisContext(tpl);
  if (!ctx.pg) return emptyBox('请先为现场作业节点配置页面');
  if (!ctx.block && !Object.keys(AMIS_PARTS).some(k => `__${k}__` === state.selectedAmisBlockUid)) state.selectedAmisBlockUid = '__page__';
  const { node, pg } = ctx;
  const preview = state.amisPreviewMode, full = state.amisCanvasFull;
  return `<section class="aeEditor ${full ? 'aeFull' : ''} ${preview ? 'previewing' : ''} ${state.amisLeftTab === 'code' ? 'coding' : ''}">
    <div class="aeToolbar">
      <div class="aeToolsLeft"><b>amis <span>可视化编辑器</span></b>
        <select class="aePageSelect" aria-label="工作台页面" onchange="drillToPage(this.value)">
          ${Object.values(tpl.pages).map(p => `<option value="${h(p.id)}" ${p.id === pg.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}
        </select>${node ? `<span class="aeBound" title="绑定 Flowable 节点">${ico('Workflow',13)}${h(node.label)}</span>` : ''}</div>
      ${renderAmisTabs('amisViewport', [['pc','PC','Monitor'],['h5','H5','Smartphone']], 'aeDevice')}
      <div class="aeToolsRight">
        ${preview ? '' : `<button type="button" class="btn sm aeContextBtn" data-toolbar-action="context-preview"
          title="查看当前页可用上下文" onclick="openAmisContextPreview()">${ico('Code2',14)}<span>上下文</span></button>
          ${amisClearButton(pg,'toolbar')}`}
        ${btn(preview ? '返回编辑' : '预览', 'toggleAmisPreview()', preview ? 'Pencil' : 'Eye','primary sm')}
        ${iconBtn(full ? 'Minimize' : 'Maximize2', full ? '退出全屏' : '全屏画布','state.amisCanvasFull=!state.amisCanvasFull;render()')}
      </div>
    </div>
    <div class="aeWorkspace">
      ${preview ? '' : `${renderAmisTabs('amisLeftTab', [['components','组件','Blocks'],['outline','大纲','ListOrdered'],['code','代码','Code2']], 'aeRail')}
        <aside class="aeDrawer">${renderAmisDrawer(ctx)}</aside>`}
      <div class="aeCanvas" data-ae-scroll="${pg.id}-${preview}-${state.amisViewport}">${renderAmisCanvas(ctx)}</div>
      ${preview ? '' : `<aside class="aeInspector">${renderAmisTabs('amisRightTab', [['props','属性'],['style','外观'],['events','事件']], 'aeTabs aeRightTabs')}
        <div class="aeInspectorBody" data-ae-scroll="${state.amisRightTab}-${state.selectedAmisBlockUid}">${renderAmisInspector(ctx)}</div></aside>`}
    </div>
  </section>`;
}

function toggleAmisPreview() {
  state.amisPreviewMode = !state.amisPreviewMode;
  render();
  if (state.amisPreviewMode) notifyAmisEvent(amisContext().pg, 'init');
}

// Inspector controls use local schema keys rather than DOM positions.
function aeInputControl(key, value, placeholder, type, handler, extra = '') {
  const attrs = `data-prop="${h(key)}" placeholder="${h(placeholder)}" ${extra}
    oninput="${handler || 'updateAmisProp(this.dataset.prop,this.value,true)'}"`;
  return type === 'textarea' ? `<textarea rows="2" ${attrs}>${h(value)}</textarea>` :
    `<input type="${h(type)}" value="${h(value)}" ${attrs}>`;
}

function aeInput(label, key, value, placeholder = '', type = 'text', handler = '', extra = '') {
  return `<label class="aeField"><span>${label}</span>${aeInputControl(key,value,placeholder,type,handler,extra)}</label>`;
}

function aeResolution(value) {
  if (!value || typeof describeAmisResolvedValue !== 'function') return '';
  const { found, isExpr, displayText, isImage } = describeAmisResolvedValue(value, amisContext());
  if (isExpr && !found) {
    return `<span class="unresolved">${ico('TriangleAlert',13)}未在当前上下文找到该变量，运行时将降级为兜底图或空值</span>`;
  }
  if (!found && !isImage && !/^https?:\/\/\S+$/i.test(value)) return '';
  const shortcut = AMIS_IMAGE_SHORTCUTS.find(([, expr]) => expr === value && displayText.startsWith('data:image/'));
  const text = h(shortcut ? shortcut[0] + ' · ' + displayText : displayText || value);
  return `<span title="实时解析：${text}">${ico('Check',13)}<span>实时解析：${text}</span></span>`;
}

function updateAmisVarInput(input) {
  const { prop } = input.dataset;
  updateAmisProp(prop, input.value, true);
  const preview = input.closest('.aeVarField').querySelector('.aeResolvePreview');
  if (preview) preview.innerHTML = aeResolution(input.value);
  if (prop === 'src') document.querySelectorAll('.aeVarQuickChip').forEach(chip => {
    chip.setAttribute('aria-pressed', chip.dataset.quickExpr === input.value);
  });
}

function aeVarInput(label, key, value, placeholder = '', opts = {}) {
  const { multiline = false, preferType = null, mode = 'replace', showPreview = false, type = 'text' } = opts;
  const id = `aeVar-${h(key)}`;
  return `<div class="aeField aeVarField">
    <label for="${id}">${h(label)}</label>
    <div class="aeVarWrap">
      ${aeInputControl(key,value,placeholder,multiline ? 'textarea' : type,'updateAmisVarInput(this)',`id="${id}"`)}
      <button type="button" class="aeVarBtn" data-var-picker="${h(key)}" data-mode="${mode}" data-prefer-type="${h(preferType)}"
        title="插入系统上下文变量" aria-label="选择${h(label)}上下文变量" aria-haspopup="dialog"
        onclick="openAmisVarPicker(this.dataset.varPicker,this.dataset.mode,this.dataset.preferType)">{x}</button>
    </div>
    ${showPreview ? `<output class="aeResolvePreview" for="${id}">${aeResolution(value)}</output>` : ''}
  </div>`;
}

function applyAmisVarPick(propKey, expr, mode = 'replace') {
  const { block } = amisContext();
  if (!block) return;
  const id = `aeVar-${propKey}`;
  const current = $(id)?.value ?? block[propKey] ?? '';
  closeLayer();
  updateAmisProp(propKey, mode === 'append' ? current + expr : expr);
  const input = $(id);
  input?.focus();
  if (input?.selectionStart != null) input.setSelectionRange(input.value.length, input.value.length);
  toast(`已绑定变量 ${expr}`);
}

function aeVarThumb(src) {
  const cam = resolveLibraCameraToken(src);
  if (cam) return `<span class="aeVarThumb camTile ${h(cam.camKey)} ${cam.rear ? 'rear' : ''}" aria-hidden="true">
    <span class="photo"></span></span>`;
  const url = amisImageSource(src);
  const image = url ? `<img src="${h(url)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
  return `<span class="aeVarThumb" aria-hidden="true">${ico('Images',15)}${image}</span>`;
}

function renderAmisVarRow(v, preview, plate) {
  const types = { image:'图片', number:'数值', string:'文本', boolean:'布尔' };
  const action = preview ? '复制' : '插入';
  const title = `${action} ${h(v.expr)}`;
  const photo = plate && AMIS_IMAGE_SHORTCUTS.find(([,expr]) => expr === v.expr);
  const sample = photo ? `${photo[2] || photo[0]} · ${plate}` : v.sample;
  return `<button type="button" class="aeVarRow" data-var-expr="${h(v.expr)}" data-var-type="${h(v.valueType)}"
    title="${title}" aria-label="${title} · ${h(v.label)}">
    <span class="aeVarIdentity">
      ${v.valueType === 'image' ? aeVarThumb(v.rawValue) : ''}
      <span><strong>${h(v.label)}</strong><code>${h(v.expr)}</code></span>
    </span>
    <span class="aeVarSample" title="${h(v.sample)}">${h(sample)}</span>
    <span class="aeVarType">${types[v.valueType]}</span>
    <span class="aeVarCue">${ico(preview ? 'Copy' : 'Plus',13)}${action}</span>
  </button>`;
}

function renderAmisVarGroups(groups, query, filter, imagesFirst, preview) {
  return groups.map(group => {
    const vars = group.vars.filter(v => {
      const image = v.valueType === 'image';
      if ((filter === 'image' && !image) || (filter === 'text' && image)) return false;
      return `${group.id} ${group.label} ${v.label} ${v.expr} ${v.path}`.toLowerCase().includes(query);
    });
    if (!vars.length && (query || filter !== 'all')) return '';
    if (imagesFirst) vars.sort((a,b) => Number(b.valueType === 'image') - Number(a.valueType === 'image'));
    const plate = group.vars.find(v => v.path === 'receipt.plate')?.sample;
    return `<section class="aeVarGroup" data-var-group="${h(group.id)}">
      <h4>${ico(group.icon,16)}${h(group.label)}<small>${vars.length}</small></h4>
      ${vars.map(v => renderAmisVarRow(v,preview,plate)).join('') || '<p>当前页暂无此类变量</p>'}
    </section>`;
  }).join('') || '<p class="aeVarEmpty" role="status">没有匹配的变量，请调整关键词或类型筛选</p>';
}

async function copyAmisContextText(text) {
  const status = $('aeVarStatus');
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // Some local previews have no Clipboard API. Keep selection inside the native dialog.
    if (!status.isConnected) return;
    const active = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;inset:0;width:1px;height:1px;opacity:0';
    $('layer').append(field);
    field.select();
    copied = document.execCommand?.('copy');
    field.remove();
    active?.focus({preventScroll:true});
  }
  status.textContent = copied ? '已复制到剪贴板' : '复制失败，请检查剪贴板权限';
  setTimeout(() => { status.textContent = ''; }, 2200);
}

function openAmisVarPicker(propKey, mode = 'replace', preferType = null) {
  openAmisVarDialog({ propKey, mode, preferType });
}

function openAmisContextPreview() {
  openAmisVarDialog({});
}

function openAmisVarDialog({ propKey, mode, preferType }) {
  const { groups, snapshot } = buildAmisRuntimeContext(amisContext());
  const preview = !propKey, imagesFirst = preferType === 'image';
  const tabs = preview ? `<div class="aeVarTabs" role="tablist" aria-label="上下文视图">
    <button type="button" role="tab" id="aeVarListTab" data-var-tab="list" aria-controls="aeVarList" aria-selected="true">分组变量清单</button>
    <button type="button" role="tab" id="aeVarJsonTab" data-var-tab="json" aria-controls="aeVarJson" aria-selected="false" tabindex="-1">实时上下文 JSON</button>
    <output id="aeVarStatus"></output>
  </div>` : '';
  const filters = [['all','全部'],['image','图片'],['text','文本与数值']].map(([id,label]) =>
    `<button type="button" data-var-filter="${id}" aria-pressed="${id === 'all'}" title="${id === 'image' ? '仅看图片' : label}">${label}</button>`).join('');
  const json = preview ? `<div id="aeVarJson" role="tabpanel" aria-labelledby="aeVarJsonTab" hidden>
    <button type="button" class="btn sm secondary" data-action="copy-context-json">${ico('Copy',14)}复制上下文 JSON</button>
    <pre class="aeVarJsonBox" tabindex="0">${h(JSON.stringify(snapshot,null,2))}</pre>
  </div>` : '';
  modal(preview ? '当前页可用上下文' : '插入系统上下文变量', `<div class="aeVarModal">
    ${tabs}
    <div id="aeVarList" ${preview ? 'role="tabpanel" aria-labelledby="aeVarListTab"' : ''}>
      <label class="aeSearch">${ico('Search',16)}
        <input id="aeVarSearch" type="search" aria-label="搜索上下文变量" placeholder="搜索变量中文名、表达式路径或所属分组...">
      </label>
      <div class="aeVarFilterBar">${filters}
        ${imagesFirst ? `<span>${ico('Images',14)}已优先置顶「图片」类型上下文变量</span>` : ''}
      </div>
      <div class="aeVarGroups">${renderAmisVarGroups(groups,'','all',imagesFirst,preview)}</div>
    </div>
    ${json}
  </div>`,'',true);

  const root = $('layer').querySelector('.aeVarModal');
  const search = $('aeVarSearch'), list = root.querySelector('.aeVarGroups');
  const refresh = () => {
    const filter = root.querySelector('[data-var-filter][aria-pressed="true"]').dataset.varFilter;
    list.innerHTML = renderAmisVarGroups(groups,search.value.trim().toLowerCase(),filter,imagesFirst,preview);
    list.scrollTop = 0;
  };
  search.oninput = refresh;
  search.onkeydown = event => {
    if (event.isComposing || event.key !== 'ArrowDown') return;
    event.preventDefault();
    list.querySelector('.aeVarRow')?.focus();
  };
  const buttons = root.querySelectorAll('[data-var-filter]');
  buttons.forEach(button => {
    button.onclick = () => {
      buttons.forEach(el => el.setAttribute('aria-pressed',el === button));
      refresh();
    };
  });
  list.onclick = event => {
    const row = event.target.closest('.aeVarRow');
    if (!row) return;
    if (preview) copyAmisContextText(row.dataset.varExpr);
    else applyAmisVarPick(propKey,row.dataset.varExpr,mode);
  };
  if (!preview) return;
  const views = root.querySelectorAll('[data-var-tab]');
  views.forEach((tab,index) => {
    tab.onclick = () => views.forEach(el => {
      el.tabIndex = el === tab ? 0 : -1;
      el.setAttribute('aria-selected',el === tab);
      $(el.getAttribute('aria-controls')).hidden = el !== tab;
    });
    tab.onkeydown = event => {
      if (!['ArrowRight','ArrowLeft'].includes(event.key)) return;
      event.preventDefault();
      const other = views[1-index];
      other.click();
      other.focus();
    };
  });
  root.querySelector('[data-action="copy-context-json"]').onclick = () => copyAmisContextText(root.querySelector('.aeVarJsonBox').textContent);
}

function aeSelect(label, key, value, options, handler = '') {
  return `<label class="aeField"><span>${label}</span><select data-prop="${key}" onchange="${handler || `updateAmisProp('${key}',this.value)`}">
    ${Object.entries(options).map(([k, v]) => `<option value="${h(k)}" ${String(value) === k ? 'selected' : ''}>${h(v)}</option>`).join('')}</select></label>`;
}

function aeSwitch(label, key, value, handler = '') {
  return `<label class="aeSwitch"><span>${label}</span><input type="checkbox" role="switch" data-prop="${key}" ${value ? 'checked' : ''}
    onchange="${handler || `updateAmisProp('${key}',this.checked)`}"></label>`;
}

function aeChecks(values, checked, fn, group) {
  return `<div class="aeChecks ${group}">${Object.entries(values).map(([k, label]) =>
    `<label><input type="checkbox" value="${k}" ${checked.includes(k) ? 'checked' : ''} onchange="${fn}('${k}',this.checked)">${label}</label>`).join('')}</div>`;
}

function aeWorkbenchSwitch(wb, label, key) {
  return aeSwitch(label, key, wb[key], `toggleWorkbenchProp('${key}',this.checked)`);
}

function aeRibbonFields(wb) {
  return `<div class="aeField"><span>单据信息带字段</span>${aeChecks(RIBBON_FIELD_OPTIONS,wb.ribbonFields,'toggleRibbonField','aeChips')}</div>`;
}

function aeDockProps(wb) {
  return aeInput('主提交按钮文案','primaryLabel',wb.primaryLabel,'请输入操作名称','text','updateWorkbenchPrimaryLabel(this.value)') +
    aeWorkbenchSwitch(wb,'显示异常申请','showExceptionBtn') + aeWorkbenchSwitch(wb,'显示抓拍留证','showCaptureBtn');
}

function renderAmisPageProps({pg, wb}) {
  const regions = getPageRegions(pg);
  const region = selectedAmisRegion();
  const selected = region ? `<div class="aeRegionAction">
    <span>当前选中区块：<strong>${AMIS_PARTS[region]}</strong></span>
    <button type="button" class="btn sm aeDanger" data-inspector-delete="region" onclick="deleteAmisRegion('${region}')">${ico('Trash2',14)}移除此区块</button>
  </div>` : '';
  const basic = `<div class="aeField"><span>区域展示</span>
    ${aeChecks(AMIS_REGIONS, Object.keys(regions).filter(k => regions[k]),'setAmisRegion','aeRegions')}</div>
    ${aeInput('页面标题','name',pg.name,'请输入页面标题')}
    ${aeInput('副标题','subTitle',pg.subTitle,'请输入副标题','textarea')}
    ${aeSwitch('控件提示','showHint',pg.showHint !== false)}
    ${aeSwitch('边栏宽度可调节','asideResizable',pg.asideResizable)}
    ${aeSwitch('边栏固定','asideFixed',pg.asideFixed)}
    ${region ? '' : amisClearButton(pg,'inspector')}`;
  const interaction = `${aeDockProps(wb)}
    ${aeWorkbenchSwitch(wb,'显示流程步骤条','showStepBar')}
    ${aeWorkbenchSwitch(wb,'显示操作指令底栏','showDock')}
    ${aeWorkbenchSwitch(wb,'显示顶部单据信息带','showRibbon')}
    ${wb.showRibbon ? aeRibbonFields(wb) : ''}
    <div class="aeField"><span>工具栏操作</span>${aeChecks(WB_ACTIONS,getToolbarActions(pg),'toggleToolbarAction','aeChips')}</div>
    ${aeSelect('工作台布局','layout',wb.layout,{single:'标准栅格','two-col':'双列布局'},"toggleWorkbenchProp('layout',this.value)")}`;
  const data = Object.entries(pg.staticData || {});
  const entries = data.map(([key, value],i) => `<div class="aeDatum">
    <input aria-label="键名" value="${h(key)}" onchange="editAmisData(${i},'key',this.value)">
    <input aria-label="值" placeholder="值" value="${h(typeof value === 'object' ? JSON.stringify(value) : value)}" oninput="editAmisData(${i},'value',this.value)">
    ${iconBtn('Trash2','删除数据',`editAmisData(${i})`)}</div>`).join('');
  return selected + amisGroup('pageBasic','基本',basic) +
    amisGroup('wb','工作台交互',interaction, !['__header__','__toolbar__','__dock__','__steps__'].includes(state.selectedAmisBlockUid)) +
    amisGroup('data','数据',`<div class="aeDataLabel">组件静态数据<button type="button" onclick="editAmisData(-1)">${ico('Plus',13)}新增</button></div>
      <div class="aeStatic">${entries || '<code>{ }</code>'}</div>
      ${aeInput('初始化接口','initApi',pg.initApi,'api/libra/workbench/init')}
      <button type="button" class="btn sm secondary aeContextBtn" data-action="context-preview"
        onclick="openAmisContextPreview()">${ico('Code2',14)}查看当前页可用上下文 (5 组)</button>`) +
    amisGroup('mobile','移动端',aeSwitch('H5 自动单栏堆叠','h5Stack',pg.h5Stack !== false));
}

function renderAmisImageProps(props) {
  const quick = AMIS_IMAGE_SHORTCUTS.map(([label,expr]) => `<button type="button" class="aeVarQuickChip" title="${expr}"
    data-quick-expr="${expr}" aria-pressed="${props.src === expr}" onclick="applyAmisVarPick('src',this.dataset.quickExpr)">${label}</button>`).join('');
  // An imported image can have only a name, binding or demo index. Keep its source empty.
  return aeVarInput('图片地址 (src)','src',props.src || '','${receipt.frontPhotoUrl} 或 https://...', {
    preferType:'image', mode:'replace', showPreview:true
  }) + `<div class="aeVarQuickRow">${quick}</div>` +
    aeInput('字段名 (name)','name',props.name,'可选，如 receipt.frontPhotoUrl') +
    aeVarInput('默认/兜底图','defaultImage',props.defaultImage || '','加载失败或无图时的兜底地址',{preferType:'image',mode:'replace'}) +
    aeSelect('填充模式','thumbMode',props.thumbMode || 'cover',{cover:'裁剪填满',contain:'完整居中'}) +
    aeInput('图片高度 (px)','imgHeight',props.imgHeight ?? AMIS_DEFAULTS.image.imgHeight,'80–480','number','',
      'min="80" max="480" onblur="this.value=aeImageHeight(this.value)"') +
    aeSwitch('允许点击放大','enlargeAble',props.enlargeAble !== false) +
    aeVarInput('说明文字','caption',props.caption || '','${project.stationShort} · ${receipt.plate}',{mode:'append'}) +
    aeSelect('无地址时的内置演示图','imageIndex',props.imageIndex ?? 0,AMIS_DEMO_IMAGES);
}

function renderSystemProps(b) {
  const {type} = b;
  if (type === 'image') return renderAmisImageProps(b);
  const props = { ...AMIS_DEFAULTS[type], ...b };
  const num = (label,key) => aeInput(label,key,props[key],'','number');
  let fields = '';
  if (AMIS_FIELDS.has(type)) {
    fields += aeInput('字段名','name',b.name,'字段标识');
    if ('placeholder' in (AMIS_DEFAULTS[type] || {})) fields += aeInput('占位提示','placeholder',props.placeholder);
    if (b.options) {
      const paths = ['tree-select','chained-select','nested-select'].includes(type);
      fields += aeInput(paths ? '选项路径（分组/子项）' : '选项','options',b.options.map(o => o?.label ?? o).join('\n'),'每行一项，也可用逗号分隔','textarea');
    }
    if (type === 'input-range') fields += num('最小值','min') + num('最大值','max') + num('步长','step');
    if (type === 'switch') fields += aeInput('开启文案','onText',props.onText) + aeInput('关闭文案','offText',props.offText);
    if (['switch','checkbox'].includes(type)) fields += aeSwitch('默认选中','defaultValue',b.defaultValue);
    else if (!['table','crud','input-image','input-file','input-password'].includes(type)) {
      const inputType = { 'input-number':'number','input-rating':'number','input-range':'number','input-date':'date',
        'input-time':'time','input-datetime':'datetime-local','input-color':'color' }[type] || 'text';
      fields += aeInput('默认值','defaultValue',b.defaultValue,type === 'input-date-range' ? '开始日期,结束日期' : '',inputType);
    }
    fields += aeSwitch('必填','required',b.required) + aeSwitch('只读','readOnly',b.readOnly);
  }
  if (['input-number','input-range','stat-card','chart'].includes(type)) fields += aeInput('单位','unit',b.unit);
  if (type === 'stat-card') fields += num('指标数值','defaultValue') + aeInput('同比变化','trend',props.trend);
  if (type === 'chart') fields += aeSelect('图表类型','chartType',props.chartType,{bar:'柱状图',line:'折线图',ring:'环形图'});
  if (type === 'heading') fields += aeSelect('标题层级','level',props.level,{h2:'H2',h3:'H3',h4:'H4'});
  if (type === 'alert') fields += aeSelect('提示类型','level',props.level,{info:'提示',warning:'警告',success:'成功'});
  if (type === 'progress') fields += num('进度 (%)','percent');
  if (props.tagTone) fields += aeSelect('色调','tagTone',props.tagTone,{cobalt:'蓝色',sage:'绿色',brass:'琥珀色',rust:'红色'});
  if (props.buttonLevel) fields += aeSelect('按钮样式','buttonLevel',props.buttonLevel,{primary:'主要',default:'默认',danger:'危险',link:'链接'});
  if (type === 'button') {
    fields += aeSelect('点击动作','action',props.action,{toast:'提示消息',submit:'提交工作台'});
    if (props.action !== 'submit') fields += aeInput('提示消息','message',props.message);
  }
  if (type === 'nav') fields += aeSelect('排列方向','orientation',props.orientation,{horizontal:'横向',vertical:'纵向'});
  if (type === 'pagination') fields += num('总页数','max');
  if ('active' in props) fields += num(type === 'pagination' ? '当前页' : '当前项（从 1 开始）','active');
  if (props.items) {
    const format = {chart:'横轴 | 数值',property:'属性 | 内容',cards:'标题 | 说明 | 状态',list:'标题 | 说明 | 状态',timeline:'时间 | 事件'}[type];
    fields += aeInput(format || '项目列表','items',props.items.join('\n'),'每行一项，也可用逗号分隔','textarea');
  }
  if ('imageIndex' in props) fields += aeSelect('画面','imageIndex',props.imageIndex,AMIS_DEMO_IMAGES);
  if ('duration' in props) fields += num('时长（秒）','duration');
  if ('url' in props) fields += aeVarInput('链接地址','url',props.url,'',{mode:'replace'});
  if ('text' in props) {
    const label = {tpl:'模板文字',markdown:'Markdown 内容','json-view':'JSON 数据','custom-html':'代码（仅显示）',qrcode:'二维码内容（最多 78 字节）'}[type] || '显示内容';
    if (AMIS_TEMPLATE_TEXT_TYPES.has(type)) {
      fields += aeVarInput(label,'text',props.text,type === 'tpl' ? '${data.xxx}' : '',{
        multiline:true, mode:type === 'qrcode' ? 'replace' : 'append'
      });
    } else fields += aeInput(label,'text',props.text,'','textarea');
  }
  if ('caption' in props) fields += type === 'card' ? aeVarInput('说明文字','caption',props.caption,'',{mode:'append'}) :
    aeInput('说明文字','caption',props.caption);
  return fields;
}

function renderAmisBlockProps(b, wb) {
  let basic = aeInput(['button','action-dialog'].includes(b.type) ? '按钮文字' : '组件标题','label',b.label);
  if (b.slots) {
    if (['panel','collapse','form-group'].includes(b.type)) basic += aeInput('面板标题','panelTitle',b.panelTitle);
    if (AMIS_MULTI_SLOT[b.type]) {
      const options = Object.fromEntries(Array.from({ length: Math.max(b.slots.length, 4) }, (_, i) => [i+1, i+1]));
      basic += aeSelect(b.type === 'grid-2' ? '分栏数' : '区域数','columns',b.slots.length,options,'resizeAmisSlots(Number(this.value))');
      basic += b.slots.map((s,i) => aeInput(`区域 ${i+1} 标题`,'slot'+i,s.title,'','text',
        `editAmis(({block})=>block.slots[${i}].title=this.value,'slot${i}')`)).join('');
    }
  } else if (b.source === 'plugin') {
    const p = b.props || {};
    if (b.type === 'plugin:weigh-meter') basic += aeSelect('称重阶段','props.stage',p.stage,{gross:'进场毛重',tare:'出场皮重'}) + aeSwitch('显示采样曲线','props.showCurve',p.showCurve !== false);
    if (b.type === 'plugin:dual-camera') basic += aeSwitch('显示车尾画面','props.showRear',p.showRear !== false);
    if (b.type === 'plugin:e-sign') basic += aeInput('签字人身份','props.signerRole',p.signerRole) + aeInput('字段名','name',b.name || 'eSign') + aeSwitch('必填','required',b.required);
    if (b.type === 'plugin:slump-ai-cam') basic += aeInput('设计区间','props.targetRange',p.targetRange);
  } else if (b.type === 'wb:ribbon') {
    basic += aeRibbonFields(wb) + aeWorkbenchSwitch(wb,'显示在场队列','showQueueBtn') + aeWorkbenchSwitch(wb,'显示订单与轨迹','showDetailBtn');
  } else if (b.type === 'wb:dock') {
    basic += aeDockProps(wb);
  } else if (b.type === 'wb:steps' || b.type === 'wb:queue') {
    basic += `<p class="subSmall">${b.type === 'wb:steps'
      ? '自动读取当前模板的流程节点，并高亮本车所在步骤。'
      : '实时显示本项目的在场车辆，点击车牌可切换收货单。'}</p>`;
  } else basic += renderSystemProps(b);
  const actions = `<div class="aeBlockActions">
    ${btn('存为我的控件','saveAmisControl()','BookmarkPlus','sm')}
    <button type="button" class="btn sm aeDanger" data-inspector-delete="block" onclick="editAmisStructure('${b.uid}','delete')">${ico('Trash2',14)}删除此组件</button>
  </div>`;
  return amisGroup('blockBasic','基本',basic) + actions +
    amisGroup('binding','数据',aeVarInput('数据字段绑定','binding',b.binding,'${data.xxx}',{
      showPreview:true, preferType:b.type === 'image' ? 'image' : null
    }) + aeInput('服务端校验提示','validationHint',b.validationHint,'请输入提示信息'));
}

function renderAmisStyle(target) {
  const s = target.style || {};
  return amisGroup('appearance','布局与样式',
    aeSelect('宽度','width',target.width || 'full',AMIS_WIDTHS) +
    aeSelect('内边距','style.padding',s.padding || 'standard',{compact:'紧凑',standard:'标准',loose:'宽松'}) +
    aeSelect('背景','style.surface',s.surface || 'none',{white:'白底卡片',gray:'浅灰面板',none:'无背景'}) +
    aeSelect('边框','style.border',s.border || 'none',{solid:'实线边框',dashed:'虚线边框',none:'无边框'}) +
    aeInput('自定义类名','className',target.className,'className'));
}

function amisEventEnabled(target, event, action) {
  return getAmisEvents(target || {}, event !== 'change').some(e => e.enabled !== false && e.event === event && e.action === action);
}

function notifyAmisEvent(target, event) {
  const actions = target?.events?.filter(e => e.enabled && e.event === event && e.action === 'toast');
  if (actions?.length) queueMicrotask(() => toast(actions.map(e => e.message).join(' · ')));
}

function changeAmisEvent(index, key, value) {
  editAmis(({pg,block}) => {
    const target = block || pg;
    const events = target.events = getAmisEvents(target, !block);
    if (index === -1) events.push({event: block ? 'change' : 'init', action: 'toast', enabled: true, message: '操作已完成'});
    else if (key) events[index][key] = value;
    else events.splice(index,1);
  }, key === 'message' ? `msg${index}` : null);
}

function renderAmisEvents({pg, block, chain}) {
  const labels = { init:'页面初始化', submit:'主操作提交', change:'字段变更', click:'点击' };
  const desc = { initApi:`调用初始化接口 · ${pg.initApi || '未设置'}`, submit:`校验表单 → ${chain ? `执行 LiteFlow 链「${chain.name}」 → ` : ''}Flowable 路由`,
    refresh:'刷新联动字段', toast:'显示提示消息' };
  const events = getAmisEvents(block || pg,!block);
  const actions = events.map((e,i) => `<div class="aeEvent">
    ${aeSwitch(`${labels[e.event]} (${e.event})`, `event${i}`, e.enabled,`changeAmisEvent(${i},'enabled',this.checked)`)}
    <div class="aeEventAction">${ico('CornerDownRight',14)}<span>${h(desc[e.action])}</span></div>
    ${e.action === 'toast' ? `${!block ? aeSelect('触发时机','event',e.event,{init:'页面初始化',submit:'主操作提交'},`changeAmisEvent(${i},'event',this.value)`) : ''}
      ${aeInput('消息内容','message',e.message,'','text',`changeAmisEvent(${i},'message',this.value)`)}
      <button type="button" class="cellLink" onclick="changeAmisEvent(${i})">删除动作</button>` : ''}</div>`).join('');
  return amisGroup('events','事件动作', actions + btn('新增事件动作','changeAmisEvent(-1)','Plus','sm') +
    btn('组件编排 (LiteFlow)',chain ? 'drillToChain(amisContext().node.chainId)' : "switchStudioTab('liteflow')",'Workflow','sm'));
}

function renderAmisInspector(ctx) {
  if (state.amisRightTab === 'style') return renderAmisStyle(ctx.block || ctx.pg);
  if (state.amisRightTab === 'events') return renderAmisEvents(ctx);
  return ctx.block ? renderAmisBlockProps(ctx.block,ctx.wb) : renderAmisPageProps(ctx);
}
