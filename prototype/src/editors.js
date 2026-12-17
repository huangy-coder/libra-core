function assetCanvas(){
 const chain=view==='chain',s=active(),names=draft.nodes.filter(n=>editableIn(n,view)).map(n=>[n.id,h(n.name)])
 const bar=`<div class="assetBar row between"><label class="row">${chain?'所属节点':'作业节点'}${selectBox(names,s.id,`changeView('${view}',this.value)`)}</label>${chain?btn('试跑组件','preview()', 'Play','mini'):btn('预览页面','pagePreview()', 'Eye','mini')}</div>`
 const detail=chain?chainBoard(s):formBoard(s)
 return bar+`<div class="assetScroll"><div class="assetTitle row between"><span class="row">${ico(views[view][1],16)}${views[view][2]}</span>${chain?tag('节点内执行','gray'):link('查看 Schema','viewSchema()','CodeXml')}</div>${detail}</div>`
}
function chainBoard(s){
 const cards=s.chain.map((c,i)=>{
  const selected=c===asset(),[,icon,pid]=ops[c.op],p=plugins[pid]
  return `<div class="chainSlot" ${targetAttrs(i)}><button class="row chainItem ${selected?'chosen':''}" ${selected?'data-active':''} onclick="selectItem('${c.id}')" draggable="${!immovable(c)}" ondragstart="startDrag(event,'move',${i})">
  <span class="row">${chip(icon,p[3])}<span class="nodeCopy"><b ${selected?'id="itemName"':''}>${h(c.name)}</b><small>${h(opSummary(c))}</small></span></span><span class="row chainSource">${p[0]} v${p[1]} ${ico(immovable(c)?'LockKeyhole':'GripVertical',15)}</span></button></div>`
 }).join('')
 return `<div class="chainBoard"><h2>${h(s.name)}组件链</h2><p class="sub">按顺序执行，锁定的组件由插件提供。</p>${cards}<button class="addTarget row" ${targetAttrs(s.chain.length)} onclick="customOpDialog()">${ico('Plus',16)}添加自定义组件</button>
 ${s.chain.length?`<div class="elCode"><div class="row">${ico('CodeXml',16)}LiteFlow EL</div><code>THEN(${s.chain.map((c,i)=>c.op+'_'+(i+1)).join(', ')})</code></div>`:''}</div>`
}
function formBoard(s){
 return `<div class="paper"><div class="row between"><h2 id="pageTitle">${h(s.page.title)}</h2><span class="sub">${s.page.fields.length} 个控件</span></div>
 ${s.kind==='entry'&&draft.key?'<div class="soft">'+pair('供货依据',orders[draft.key].code)+pair('供应商',orders[draft.key].vendor)+'</div>':''}
 <div class="formGrid formDesign">${s.page.fields.map((f,i)=>`<div class="mockField f${f.width} ${asset()===f?'chosen':''}" ${targetAttrs(i)} role="button" tabindex="0" aria-label="编辑${h(f.label)}" draggable="true" ondragstart="startDrag(event,'move',${i})" onclick="selectItem('${f.id}')" onkeydown="if(event.key==='Enter')selectItem('${f.id}')" ${asset()===f?'data-active':''}>
 <div inert>${fieldView(f,'',true)}</div><span class="corner">${ico('GripVertical',14)}</span></div>`).join('')}</div>
 <button class="addTarget row" ${targetAttrs(s.page.fields.length)} onclick="addItem('input-text')">${ico('Plus',16)}添加控件</button></div>`
}
function inputText(label,value,target,limit=30){
 return field(label,`<input maxlength="${limit}" value="${h(value)}" oninput="change(()=>${target}=this.value,false)">`)
}
function opParam(c,creating=false){
 const [,,,label,,unit,min,max]=ops[c.op]
 const attrs=creating?'id="newValue" required':`id="opValue" ${unit==='text'?'oninput="change(()=>asset().value=this.value,false)"':Array.isArray(unit)?'onchange="change(()=>asset().value=this.value)"':'oninput="change(()=>asset().value=this.valueAsNumber,false)"'}`
 if(c.value===null&&min===undefined)return pair('处理方式',label)
 if(Array.isArray(unit))return field(label,`<select ${attrs}>${choices(unit.map(v=>[v,v]),c.value)}</select>`)
 if(unit==='text')return field(label,`<input ${attrs} maxlength="70" value="${h(c.value)}">`)
 return field(label+'（'+unit+'）',`<input type="number" ${attrs} step="0.01" min="${min}" max="${max}" value="${Number.isFinite(c.value)?c.value:''}">`)
}
function assetPanel(){
 const isChain=view==='chain',obj=asset(),s=active()
 let head=`<div class="row between panelHead"><h2>${isChain?'组件属性':'控件属性'}</h2>${obj?selectionTools(obj):''}</div>`
 if(!isChain)head+=`<div class="panelContent">${inputText('页面标题',s.page.title,'active().page.title')}</div>`
 if(!obj)return head+empty(isChain?'请从组件库添加组件':'请从控件库添加控件')
 if(isChain){
   const op=ops[obj.op],p=plugins[op[2]]
   return head+`<div class="panelContent">${inputText('组件名称',obj.name,'asset().name')}${pair('能力插件',p[0])}${pair('插件版本','v'+p[1])}${pair('来源',tag(p[5]||'官方',p[5]?'orange':'blue'))}</div>`+
    configBlock('参数设置',opParam(obj)+(immovable(obj)?'<p class="hint">基础组件不可删除。参数随模板版本固定。</p>':btn('存为我的组件','saveAsset()','BookmarkPlus','outlineBlue')))+
    configBlock('执行方式',pair('执行环节',h(s.name))+pair('调用顺序','第 '+(s.chain.indexOf(obj)+1)+' 个')+link('返回流程编排',"changeView('flow')",'ArrowRight'))
 }
 const f=obj
 const options='options' in f?field('选项（以逗号分隔）',`<textarea maxlength="160" oninput="change(()=>asset().options=this.value,false)">${h(f.options)}</textarea>`):''
 const content=pair('控件类型',fieldTypes[f.type][0])+inputText('字段标题',f.label,'asset().label',60)+
 (!['checkbox','divider','radio'].includes(f.type)?inputText('占位提示',f.placeholder,'asset().placeholder',60):'')+options+
 (f.type!=='divider'?field('布局宽度',selectBox([[12,'整行'],[6,'半行']],f.width,'change(()=>asset().width=+this.value)'))+`<label class="row between toggleLabel">必填校验<input type="checkbox" class="toggle" aria-label="设为必填" ${f.required?'checked':''} ${f.bind?'disabled':''} onchange="change(()=>asset().required=this.checked)"></label>`:'')
 return head+configBlock('字段设置',content)+(f.bind?'<p class="hint inset">业务必填字段，可改标题与布局，不可删除。</p>':`<div class="panelContent">${btn('存为我的控件','saveAsset()','BookmarkPlus','outlineBlue')}</div>`)
}
function saveAsset(){
 const isOp=view==='chain',obj=asset(),name=isOp?obj.name:obj.label,target=isOp?customOps:customFields
 if(!name.trim())return toast('请先填写名称')
 if(target.some(c=>(isOp?c.name:c.label)===name))return toast('名称已存在，请更换名称后再保存')
 if(isOp&&$('opValue')&&!$('opValue').reportValidity())return
 if(isOp&&(obj.value===''||Number.isNaN(obj.value)))return toast('请先填写有效参数')
 target.push({...obj,id:uid()});render();toast('已保存到当前项目，可在同类节点复用')
}
function customOpDialog(){
 const opts=availableOps(active()).map(op=>[op,ops[op][0]+' · '+plugins[ops[op][2]][0]])
 modal('新建组件',`<form id="componentForm" onsubmit="event.preventDefault();createOp()">${field('基础能力',selectBox(opts,opts[0][0],'updateOpFields()','id="baseOp"'))}${field('组件名称','<input required maxlength="28" id="customName" placeholder="例如 泵管残料扣重">')}<div id="opFields"></div><p id="problem" role="alert"></p></form><p class="hint">使用插件开放的能力和参数创建可复用组件。添加后可在本项目的同类节点中再次使用。</p>`,cancel()+confirmBtn('创建并添加','createOp()','Plus'))
 updateOpFields()
}
function updateOpFields(){const c=makeOp($('baseOp').value);$('opFields').innerHTML=opParam(c,true);$('customName').placeholder='例如 '+c.name+'（本项目）'}
function createOp(){
 if(!$('componentForm').reportValidity())return
 const c=makeOp($('baseOp').value)
 c.name=$('customName').value.trim()
 if(!c.name||customOps.some(x=>x.name===c.name))return $('problem').textContent='请填写不重复的组件名称'
 if($('newValue'))c.value=$('newValue').type==='number'?$('newValue').valueAsNumber:$('newValue').value.trim()
 if(c.value==='')return $('problem').textContent='请填写参数内容'
 if(!['note','confirm','loss','deduct'].includes(c.op)&&active().chain.some(x=>x.op===c.op))return $('problem').textContent='该能力已在当前节点使用，请先移除原组件'
 customOps.push(c);closeLayer();addItem(c.id);toast('已添加至组件链和我的组件')
}
function pagePreview(mobile=false){
 const s=active()
 modal('页面预览',`<div class="row between">${tag('AMIS · '+h(s.name),'blue')}${seg([[false,'电脑','pagePreview(false)','Monitor'],[true,'手机','pagePreview(true)','Smartphone']],mobile)}</div><div class="previewForm ${mobile?'phonePreview':''}"><h2>${h(s.page.title)}</h2><form id="previewForm" onsubmit="event.preventDefault();checkPreview()">${renderFields(s)}${extras(s)}</form><p id="formResult"></p></div>`,btn('返回设计','closeLayer()')+confirmBtn('校验表单','checkPreview()','CircleCheck'),true)
}
function checkPreview(){const form=$('previewForm');$('formResult').textContent=form.reportValidity()?'表单校验通过，未提交业务数据。':'请填写必填项。'}
function viewSchema(){modal('页面 Schema',`<pre>${h(JSON.stringify(pageSchema(active()),null,2))}</pre>`,btn('返回设计','closeLayer()'),true)}
function gateInputs(){
 const fields=new Map()
 for(const s of draft.nodes.filter(s=>s.kind==='branch'&&s.input)){
  const f=gateFields(draft,s).find(f=>f.id===s.input)
  fields.set(f.id,f)
 }
 if(!fields.size)return ''
 return '<div class="trialGate">'+[...fields.values()].map(f=>{
  const id='trial'+f.id
  const input=f.type==='input-number'?`<input type="number" id="${id}" step="any" oninput="updateTrial()">`:selectBox(optionList(f).map(x=>[h(x),h(x)]),'','updateTrial()',`id="${id}"`)
  return field(h(f.source+' · '+f.label),input)
 }).join('')+'</div>'
}
function preview(){
 if(!validDraft())return
 const o=readingSource(draft)
 const number=(label,id,v)=>field(label,`<input type="number" min="0.001" step="any" id="${id}" value="${v}" oninput="updateTrial()">`)
 const inputs=[['gross','模拟毛重（kg）','testGross',o.gross],['tare','模拟皮重（kg）','testTare',o.tare],['entry','送货量（'+o.unit+'）','testShip',o.qty]]
   .filter(([kind])=>stage(draft,kind)).map(([,label,id,v])=>number(label,id,v)).join('')
 const start=changed()?confirmBtn('发布模板','publish()','Send'):confirmBtn(workLabel(draft),`newJob('${templateKey}')`,'Play')
 modal('预览试跑 · '+h(draft.name),`${inputs?'<div class="trialInputs">'+inputs+'</div>':''}
 ${gateInputs()}${stage(draft,'gross')?'<label class="row check"><input id="testAlarm" type="checkbox" onchange="updateTrial()">模拟进场设备告警</label>':''}
 <div id="trial"></div><p class="hint">试跑不创建作业，审批按通过模拟。</p>`,btn('返回编辑','closeLayer()')+start,true)
 updateTrial()
}
function updateTrial(){
 const alert=$('testAlarm')?.checked,gross=$('testGross')?.valueAsNumber,tare=$('testTare')?.valueAsNumber,ship=$('testShip')?.valueAsNumber,el=$('trial')
 const needsCount=stage(draft,'count')
 const invalid=[gross,tare,ship].some(v=>v!==undefined&&!(v>0))
 const calc=needsCount&&!invalid?runQuantity(draft,ship,gross,tare):null
 const error=invalid?'请填写大于零的模拟读数。':calc&&!(calc.value>0)?'毛重须大于皮重，扣减后数量必须大于零。':''
 layer.querySelector('.primary').disabled=!!error
 if(error){el.innerHTML='<p class="warning">'+error+'</p>';return}
 const route=[]
 for(const s of draft.nodes){
   route.push(h(s.name))
   const m=opValue(s,'warning')
   if(m&&(s.kind==='gross'?gross:tare)>m)route.push('<b>重量超限 · '+s.assignee+'审批</b>')
   if(s.kind==='branch'&&testGate(s,s.input?$('trial'+s.input).value:ship)||s.kind==='gross'&&alert)route.push('<b>'+(s.route==='review'?s.assignee+'审批':'仅记录')+'</b>')
   if(s.kind==='count'&&calc.exceeded)route.push('<b>超差 · '+s.assignee+'审批</b>')
   if(s.kind==='approve')route.push('<b>'+s.assignee+'审批</b>')
 }
 const summary=calc?`<div class="calcHead row between"><div><span>试算确定量</span><h2>${qty(draft.key,calc.value)}</h2></div>${calc.exceeded?tag('偏差超限 · 需审批','orange'):tag('数量校验通过','green',true)}</div>${boxHead('计算明细')}${calc.trace.map(r=>pair(h(r.name)+' · '+h(r.description),r.output)).join('')}`:
 boxHead('作业步骤')+draft.nodes.map(s=>pair(h(s.name),h(isForm(s)?s.page.title:describe(s)))).join('')
 el.innerHTML=`${summary}<div class="divider"></div>${boxHead('执行路径')}<div class="row pathLine">${route.map(t=>'<span>'+t+'</span>').join(ico('ChevronRight',13))}</div>`
}
