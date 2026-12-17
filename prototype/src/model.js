const sites = [
  {name:'滨江新城二期项目', gate:'东门 1 号磅房', order:'PO-202612-', prefix:'SF', terminal:'WB-01'},
  {name:'城北高架三标段', gate:'南门 2 号磅房', order:'PO-202611-', prefix:'CB', terminal:'WB-02'}
]
const clone = value => structuredClone(value)
const uid = () => 'x'+Math.random().toString(36).slice(2,11)
const people = ['周明远','陈璐','林嘉宁','张文博']
const plugins = {
  supply:['供货依据','1.3','FileText','blue','读取订单行，按本车送货量预留收货额度。'],
  weigh:['现场称重','2.4','Gauge','purple','读取地磅和车牌观测，保留称重影像。'],
  inspect:['现场验收','1.6','ClipboardCheck','teal','记录现场检查结果、取样信息和随车单据。'],
  quantity:['数量认定','2.1','Calculator','blue','根据称重记录和物资单位计算确定量。'],
  concrete:['混凝土方量换算','1.2','Box','purple','按项目选定的密度，将净重换算为方量。'],
  flow:['作业控制','1.0','GitBranch','orange','按业务结果分支，由指定成员通过或驳回。'],
  adjust:['计量扣减','1.1','Scale','teal','在计量前扣除包装或附着物的重量。','非官方']
}
const nodeTypes = {
  entry:['进场登记','FileText','blue','supply',['order','reserve']],
  gross:['进场称重','Gauge','purple','weigh',['stable','photo']],
  unload:['卸货验收','PackageCheck','teal','inspect',['verify']],
  tare:['出场称重','Gauge','purple','weigh',['stable','photo']],
  count:['数量认定','Calculator','blue','quantity',['net','density','tolerance']],
  check:['现场检查','ClipboardCheck','teal','inspect',['verify']],
  sample:['取样检测','FlaskConical','purple','inspect',['verify','photo']],
  proof:['拍照留证','Camera','blue','weigh',['photo']],
  form:['自定义表单','PanelsTopLeft','blue','inspect',[]],
  task:['组件任务','Blocks','purple','inspect',[]],
  approve:['人工审批','UserRoundCheck','orange','flow',[]],
  branch:['条件分支','GitBranch','orange','flow',[]]
}
const ops = {
  order:['读取订单','FileSearch','supply','供货依据'],
  reserve:['预留收货额度','Database','supply','剩余可收'],
  stable:['稳定读数','Activity','weigh','稳定窗口',3,'秒',1,10],
  photo:['抓拍留证','Camera','weigh','抓拍范围','双向抓拍',['双向抓拍','车头抓拍']],
  verify:['核对表单','ClipboardCheck','inspect','校验必填项'],
  net:['计算净重','Scale','quantity','毛重减皮重'],
  density:['密度换算','Box','concrete','换算密度',2400,'kg/m³',100,6000],
  ton:['净重折吨','Scale','quantity','1,000 kg / t'],
  tolerance:['偏差校验','ShieldCheck','quantity','允许数量偏差',2,'%',0,100],
  deduct:['定额扣重','Minus','adjust','扣除重量',120,'kg',0,9999],
  loss:['比例扣重','Percent','adjust','扣除比例',1,'%',0,50],
  limit:['申报量封顶','ArrowDownToLine','quantity','取换算量和送货量的较小值'],
  warning:['重量上限校验','CircleAlert','weigh','超过此重量申请复核',40000,'kg',1,100000],
  note:['作业提示','MessageSquareText','inspect','提示内容','请核对现场信息','text'],
  confirm:['额外确认','SquareCheckBig','inspect','确认内容','我已核对现场信息','text']
}
const fieldTypes = {
  'input-text':['单行文本','Type','请输入'], 'input-number':['数字输入','Hash','请输入数值'],
  textarea:['多行文本','AlignLeft','请输入备注'], select:['下拉选择','ListFilter','请选择'],
  checkbox:['勾选确认','SquareCheckBig',''], 'input-date':['日期','CalendarDays',''],
  radio:['单选项','CircleDot',''], divider:['分组标题','Heading','']
}
const makeOp = op => ({id:uid(),op,name:ops[op][0],value:ops[op][4]??null})
const makeField = (type,label,required=false,props={}) => ({id:uid(),type,label:label||fieldTypes[type][0],required,width:12,placeholder:fieldTypes[type][2],...(['radio','select'].includes(type)?{options:'合格,不合格'}:{}),...props})
function makeNode(kind,key) {
  const [name,,,,defaults]=nodeTypes[kind]
  const chain=defaults.map(op=>makeOp(op==='density'&&key==='steel'?'ton':op))
  if(kind==='count'&&key==='steel')chain.at(-1).value=1
  const fields={
    entry:[makeField('input-text','车牌号',true,{bind:'vehicle',width:6}),makeField('input-number','本车送货量',true,{bind:'amount',width:6})],
    unload:[makeField('checkbox','已核对物资规格、送货单和卸货部位，车辆已卸空',true,{bind:'unload'})],
    check:[makeField('radio','检查结果',true),makeField('textarea','检查说明')],
    sample:[makeField('input-text','样品编号',true),makeField('select','检测结果',true)],
    form:[]
  }[kind]||[]
  return {id:uid(),kind,name,chain,page:{title:kind==='entry'?'进场登记单':name+'记录',fields},
    ...(['approve','branch','count','gross','tare'].includes(kind)?{assignee:people[0],route:'review'}:{}),
    ...(kind==='branch'?{threshold:key?orders[key].qty:null,operator:'gte'}:{})}
}
function emptyTemplate(name){
  return {uid:uid(),name,v:0,key:null,nodes:[]}
}
function receiptExample(key,siteId) {
  const name=key==='mix'?'商品混凝土收货':'螺纹钢筋收货'
  const nodes=['entry','gross','unload','tare','count'].map(k=>makeNode(k,key))
  const approver=key==='mix'?'周明远':'陈璐'
  for(const step of nodes)if(step.assignee)step.assignee=approver
  if(siteId===1){
    nodes[1].route='record'; nodes[3].route='record'; nodes.splice(2,0,makeNode('sample',key))
  }
  return freezePackage({uid:key,key,v:key==='mix'?3:2,name,approver,nodes,message:'项目初始版本'})
}
function inspectionExample() {
  const p=receiptExample('mix',0)
  p.uid='inspection';p.name='混凝土加检收货';p.v=1
  p.message='演示坍落度复核和泵管残料扣减，参数仅作示例'
  const check=makeNode('check','mix'),gate=makeNode('branch','mix')
  const slump=makeField('input-number','坍落度（mm）',true)
  check.page.fields.splice(1,0,slump)
  Object.assign(gate,{name:'坍落度复核',input:slump.id,operator:'gte',threshold:180,assignee:'陈璐'})
  p.nodes.splice(2,0,check,gate)
  stage(p,'count').chain.splice(1,0,{...makeOp('deduct'),name:'泵管残料扣重',value:480})
  return freezePackage(p)
}
function freezePackage(draft) {
  const pkg=clone(draft)
  const ids=new Set(pkg.nodes.flatMap(node=>[nodeTypes[node.kind][3],...node.chain.map(c=>ops[c.op][2])]))
  pkg.versions=Object.fromEntries([...ids].map(id=>[id,plugins[id][1]]))
  return pkg
}
const stage=(p,kind)=>p.nodes.find(s=>s.kind===kind)
const workLabel=p=>p.nodes[0]?.kind==='entry'?'新建收货':'发起作业'
const readingSource=p=>orders[p.key]||{gross:28500,tare:12400}
const canUseShipment=(p,s)=>p.key&&p.nodes.slice(0,p.nodes.indexOf(s)).some(n=>n.kind==='entry')
const isWeight=s=>['gross','tare'].includes(s.kind)
const opValue=(s,op)=>s.chain.find(c=>c.op===op)?.value
const isForm=s=>['entry','check','sample','form','unload'].includes(s.kind)
const opSummary=c=>{
  const [,,,label,,unit]=ops[c.op]
  return c.value===null?label:Array.isArray(unit)||unit==='text'?String(c.value):label+' '+c.value+' '+unit
}
function availableOps(s) {
  if(s.kind==='count')return ['deduct','loss','limit','note','confirm']
  if(isWeight(s))return ['warning','note','confirm']
  return ['note','confirm',...((isForm(s)||s.kind==='task')&&s.kind!=='entry'?['photo']:[])]
}
function runQuantity(p,ship,gross,tare) {
  const key=p.key, o=orders[key]
  let value=gross-tare,unit='kg',deviation=0,tolerance=0
  const trace=[]
  for(const c of stage(p,'count').chain){
    const v=Number(c.value)
    let description=opSummary(c)
    switch(c.op){
      case 'net': description=`${kg(gross)} − ${kg(tare)}`;break
      case 'deduct':value-=v;description='扣除 '+v+' kg';break
      case 'loss':value*=1-v/100;description='扣除 '+v+'%';break
      case 'density':value/=v;unit=o.unit;description=`÷ ${n(v,Number.isInteger(v)?0:2)} kg/m³`;break
      case 'ton':value/=1000;unit=o.unit;description='÷ 1,000 kg/t';break
      case 'limit':value=Math.min(ship,value);break
      case 'tolerance':
        value=Number(value.toFixed(o.precision));tolerance=v
        deviation=Math.abs(value-ship)/ship*100
        trace.push({name:c.name,description,output:n(deviation)+'%'});continue
      default:continue
    }
    trace.push({name:c.name,description,output:unit==='kg'?n(value,Number.isInteger(value)?0:2)+' kg':qty(key,value)})
  }
  return {value,trace,tolerance,deviation,exceeded:deviation>tolerance+1e-8}
}
function gateFields(p,s){
  return p.nodes.slice(0,p.nodes.indexOf(s)).flatMap(n=>n.page.fields
    .filter(f=>!f.bind&&['select','radio','input-number'].includes(f.type))
    .map(f=>({...f,step:n.id,source:n.name})))
}
function gateLabel(s,p){
  const f=gateFields(p,s).find(f=>f.id===s.input)
  if(!f&&(s.input||!canUseShipment(p,s)))return '请选择前置字段'
  return (f?.label||'送货量')+' '+({gte:'≥',lt:'<',eq:'='}[s.operator])+' '+(s.threshold??'')+(f?'':' '+orders[p.key].unit)
}
function testGate(s,value){
  if(value===undefined||value==='')return false
  if(s.operator==='eq')return value===s.threshold
  return s.operator==='gte'?Number(value)>=s.threshold:Number(value)<s.threshold
}
function validateTemplate(p) {
  if(!p.name.trim())return '请填写模板名称'
  if(!p.nodes.length)return '画布还是空的。请先添加一个作业节点。'
  const kinds=p.nodes.map(s=>s.kind)
  if(kinds.includes('entry')&&!p.key)return '请在进场登记中选择供货依据'
  const countAt=kinds.indexOf('count')
  if(countAt!==-1){
    const before=kinds.slice(0,countAt)
    const missing=['entry','gross','tare'].filter(k=>!before.includes(k))
    if(missing.length)return '数量认定需要前置数据，请在它之前放置'+missing.map(k=>nodeTypes[k][0]).join('、')
  }
  for(const s of p.nodes){
    if(!s.name.trim())return '节点名称不能为空'
    if(s.kind==='task'&&!s.chain.length)return s.name+'需要至少一个组件'
    if(s.kind==='branch'){
      if(!s.input&&!canUseShipment(p,s))return s.name+'需要引用前面步骤的判断字段'
      const f=gateFields(p,s).find(f=>f.id===s.input)
      if(s.input&&!f)return s.name+'引用的字段不在前置节点中，请重新选择判断字段'
      if(s.operator==='eq'?(!f||!optionList(f).includes(s.threshold)):!Number.isFinite(s.threshold))return s.name+'的比较值无效，请重新选择'
    }
    if(isForm(s)&&(!s.page.title.trim()||!s.page.fields.some(f=>f.type!=='divider')))return s.name+'需要页面标题和至少一个输入项'
    if(s.page.fields.some(f=>!f.label.trim()||('options' in f&&!optionList(f).length)))return s.name+'的字段标题或选项不能为空'
    for(const c of s.chain){const [,,,label,,unit,min,max]=ops[c.op]
      if(!c.name.trim()||(unit==='text'&&!c.value.trim()))return s.name+'的组件名称和提示内容不能为空'
      if(min!==undefined&&!(Number.isFinite(c.value)&&c.value>=min&&c.value<=max&&Number(c.value.toFixed(2))===c.value))return `${s.name}的${label}应在 ${min} 到 ${max} 之间，最多两位小数`
    }
    if(s.kind==='count'){
      const list=s.chain.map(c=>c.op), pos=list.findIndex(key=>key==='ton'||key==='density')
      if(list.some((op,i)=>['loss','deduct'].includes(op)&&(i<list.indexOf('net')||i>pos)||op==='limit'&&(i<pos||i>list.indexOf('tolerance'))))return '请在净重与换算之间扣重，在换算后、偏差校验前封顶'
    }
  }
  if(countAt!==-1){
    const o=orders[p.key]
    if(!(runQuantity(p,o.qty,o.gross,o.tare).value>0))return '扣减后数量必须大于零'
  }
}
const optionList=f=>[...new Set(f.options.split(/[,，\n]/).map(v=>v.trim()).filter(Boolean))]
function pageSchema(node){
  return {type:'page',title:node.page.title,body:[{type:'form',mode:'normal',wrapWithPanel:false,body:node.page.fields.map(f=>{
    if(f.type==='divider')return {type:'divider',title:f.label}
    return {type:f.type==='radio'?'radios':f.type,name:f.bind||f.id,label:f.type==='checkbox'?false:f.label,option:f.type==='checkbox'?f.label:undefined,placeholder:f.placeholder||undefined,required:f.required,options:f.options?optionList(f).map(value=>({label:value,value})):undefined,columnRatio:f.width}
  })}]}
}
