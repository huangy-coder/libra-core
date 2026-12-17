const views={flow:['流程编排','Workflow','Flowable BPMN'],chain:['组件编排','Blocks','LiteFlow'],form:['页面设计','PanelsTopLeft','AMIS · amis-editor']}
const nodeGroups=[
 ['通用节点',['form','task','approve','branch']],
 ['现场作业',['check','sample','proof','unload']],
 ['物资收发',['entry','gross','tare','count']]
]
const singleton=new Set(['entry','gross','tare','count'])
const insertable=kind=>!singleton.has(kind)||!stage(draft,kind)
const chip=(icon,tone='blue',size=18)=>`<span class="glyph ${tone}">${ico(icon,size)}</span>`
const symbol=(kind)=>chip(nodeTypes[kind][1],nodeTypes[kind][2])
const selectBox=(items,v,change,extra='')=>`<select ${extra} onchange="${change}">${choices(items,v)}</select>`
const memberPick=(v,fn)=>selectBox(people.map(n=>[n,n]),v,fn)
const smallBtn=(icon,title,fn,disabled=false)=>`<button class="iconBtn" title="${title}" aria-label="${title}" ${disabled?'disabled':''} onclick="${fn}">${ico(icon,16)}</button>`
const configBlock=(name,content,tools='')=>`<section class="group">${boxHead(name,tools)}${content}</section>`
let view='flow',draft,selected,item,compact=false,zoom=1,full=false,undo=[],redo=[],drag,editing=false
const active=()=>draft.nodes.find(s=>s.id===selected)
const assetList=()=>view==='chain'?active().chain:view==='form'?active().page.fields:draft.nodes
const asset=()=>assetList().find(x=>x.id===item)
const editableIn=(s,v)=>v==='flow'||(v==='chain'?!['branch','approve'].includes(s.kind):isForm(s))
const firstNode=p=>(p.uid==='inspection'&&stage(p,'branch')||(['mix','steel'].includes(p.uid)&&stage(p,'gross'))||p.nodes[0])?.id
const changed=()=>JSON.stringify(draft)!==JSON.stringify(latest(templateKey))
function openDraft(k){
 templateKey=k;draft=catalog[k].draft||clone(latest(k));selected=firstNode(draft)
 view='flow';item=null;compact=false;zoom=draft.nodes.length>5?0:1;undo=[];redo=[];editing=false
}
function design(k){templateKey=k;if(page==='studio'){openDraft(k);closeLayer();render()}else go('studio');history.replaceState(null,'',k==='inspection'?'#inspection':'#studio')}
function keepDraft(){
 if(changed()||!latest(templateKey))catalog[templateKey].draft=draft
 else delete catalog[templateKey].draft
 persist()
}
function change(fn,redraw=true){
 if(editing!==document.activeElement||redraw){undo.push(clone(draft));if(undo.length>40)undo.shift()}
 editing=redraw?null:document.activeElement;redo=[];fn();keepDraft()
 if(redraw)render()
 else{
  const d=$('draftState');if(d)d.innerHTML=versionState()
  const cur=document.querySelector('[data-active]')
  if(view==='form'){
   $('pageTitle').textContent=active().page.title
   if(cur)cur.querySelector('[inert]').innerHTML=fieldView(asset(),'',true)
  }else if(cur){
   cur.querySelector('b').textContent=(view==='flow'?active():asset()).name||'未命名'
   cur.querySelector('small').textContent=view==='flow'?describe(active()):opSummary(asset())
   if(view==='flow')cur.setAttribute('aria-label',active().name)
  }
  const save=$('undo');if(save)save.disabled=false
 }
}
function undoChange(back){
 const stack=back?undo:redo
 if(!stack.length)return
 ;(back?redo:undo).push(draft);draft=stack.pop();editing=false
 if(!active()||!editableIn(active(),view)){
   selected=draft.nodes.find(s=>editableIn(s,view))?.id
   if(!selected){view='flow';selected=firstNode(draft)}
 }
 if(!asset())item=assetList()[0]?.id
 keepDraft();render()
}
function saveDraft(){
 keepDraft();render();toast(!changed()?'当前版本没有修改':canStore?'已保存至本项目的演示草稿':'本次演示只保存在当前页面')
}
function addEditor(v){
 closeLayer();view='flow'
 addItem(v==='form'?'form':'task')
 changeView(v)
}
function changeView(v,id){
 const s=draft.nodes.find(n=>n.id===(id||selected))
 const source=s?.kind==='branch'&&s.input?gateFields(draft,s).find(f=>f.id===s.input):null
 const preferred=v==='form'?draft.nodes.find(n=>n.id===source?.step):v==='chain'?stage(draft,'count'):null
 const target=s&&editableIn(s,v)?s:preferred||draft.nodes.find(n=>editableIn(n,v))
 if(!target){
   if(v==='flow')return
   const label=v==='form'?'自定义表单':'组件任务'
   return modal(views[v][0],'<p>当前流程没有可编辑的'+(v==='form'?'表单':'组件链')+'。可先添加「'+label+'」节点，再从空白开始配置。</p>',cancel()+confirmBtn('添加'+label,`addEditor('${v}')`,'Plus'))
 }
 view=v;selected=target.id;item=v==='flow'?null:(v==='form'&&source?source.id:assetList()[0]?.id);editing=false;zoom=v==='flow'&&draft.nodes.length>5?0:1
 closeLayer();render()
}
function selectItem(id,open=true){
 if(view==='flow')selected=id;else item=id
 editing=false;render()
 if(open&&innerWidth<820)document.querySelector('.inspector')?.scrollIntoView({block:'start',behavior:'smooth'})
}
function versionState(){
 const base=latest(templateKey)
 return changed()?tag('V'+((base?.v||0)+1)+' 草稿','orange',true):tag('V'+base.v+' 已发布','green',true)
}
function studioPage(){
 if(!draft)openDraft(templateKey)
 const title=`<div class="row editName">${smallBtn('ArrowLeft','返回业务模板',"go('templates')")}<span class="sep"></span><h1><button onclick="switchTemplate()">${h(draft.name)} ${ico('ChevronDown',17)}</button></h1><span id="draftState">${versionState()}</span>${smallBtn('Pencil','修改模板名称',"nameDialog('rename')")}</div>`
 const actions=`<div class="row mainActions">${btn('保存草稿','saveDraft()','Save')}${btn('预览试跑','preview()','Play')}${confirmBtn('发布模板','publish()','Send')}</div>`
 const tabs=Object.entries(views).map(([v,[name,icon]])=>`<button class="${v===view?'currentTab':''}" onclick="changeView('${v}')">${ico(icon,17)}${name}</button>`).join('')
 const tools=`<div class="row hist"><button id="undo" class="iconBtn" title="撤销" aria-label="撤销" onclick="undoChange(true)" ${undo.length?'':'disabled'}>${ico('Undo2',17)}</button>${smallBtn('Redo2','重做','undoChange(false)',!redo.length)}<span class="sep"></span>${btn('版本记录','historyModal()','History','quiet')}${smallBtn(full?'Minimize':'Maximize',full?'退出全屏':'全屏编辑','full=!full;render()')}</div>`
 return `<div class="studio ${full?'maximized':''} ${view}View"><div class="designHead row between">${title}${actions}</div>
 <div class="designBar row between"><div class="row editTabs">${tabs}</div>${tools}</div>
 <div class="panes">${library()}<div class="workArea">${view==='flow'?flowCanvas():assetCanvas()}</div>
 <div class="inspector">${view==='flow'?nodePanel():assetPanel()}</div></div></div>`
}
function library(){
 const names={flow:'节点库',chain:'组件库',form:'控件库'}
 const group=(title,labels)=>labels.length?`<div class="libGroup"><h4>${title}</h4>${labels.map(([id,name,icon,tone])=>`<button class="paletteItem row" draggable="true" ondragstart="startDrag(event,'new','${id}')" onclick="addItem('${id}')" data-search="${h(name)}" title="点击添加${h(name)}，或拖入画布">${chip(icon,tone,17)}<span>${h(name)}</span>${ico('GripVertical',15)}</button>`).join('')}</div>`:''
 const nodeRow=k=>[k,...nodeTypes[k].slice(0,3)]
 let html
 if(view==='flow')html=nodeGroups.map(([label,kinds])=>group(label,kinds.filter(insertable).map(nodeRow))).join('')
 if(view==='chain'){
   const allowed=availableOps(active())
   html=group('插件能力',allowed.map(op=>[op,ops[op][0],ops[op][1],plugins[ops[op][2]][3]]))+group('我的组件',customOps.filter(c=>allowed.includes(c.op)).map(c=>[c.id,c.name,ops[c.op][1],'purple']))
 }
 if(view==='form')html=group('基础控件',Object.entries(fieldTypes).map(([id,[name,icon]])=>[id,name,icon,'blue']))+group('业务控件',[['location','浇筑部位','MapPin','teal'],['ticket','随车单号','FileText','teal'],['slump','坍落度','Ruler','teal']])+group('我的控件',customFields.map(f=>[f.id,f.label,fieldTypes[f.type][1],'purple']))
 return `<div class="lib"><div class="libTitle row between"><h2>${names[view]}</h2></div>
 <label class="search">${ico('Search',15)}<input aria-label="搜索${names[view]}" placeholder="搜索${names[view].slice(0,2)}" oninput="filterPalette(this.value)"></label>
 ${html}<p id="noResults" class="sub" hidden>没有匹配项</p>
 ${view==='chain'?btn('新建组件','customOpDialog()','Plus','outlineBlue'):''}
 <div class="libFoot row">${ico('MousePointer2',15)}点击添加或拖入画布</div></div>`
}
function filterPalette(q){
 let total=0
 for(const g of document.querySelectorAll('.libGroup')){
   let count=0
   for(const b of g.querySelectorAll('button')){b.hidden=!b.dataset.search.includes(q.trim());if(!b.hidden)count++}
   total+=count;g.hidden=!count
 }
 $('noResults').hidden=!!total
}
function describe(s){
 switch(s.kind){
   case 'entry':return draft.key?orders[draft.key].name+' · 预留额度':'请选择供货依据'
   case 'gross':case 'tare':return (s.kind==='gross'?'毛重':'皮重')+' · '+opValue(s,'photo')
   case 'count':return !draft.key?'待绑定进场登记':(draft.key==='mix'?'密度换算':'净重折吨')+' · 容差 '+(opValue(s,'tolerance')??'')+'%'
   case 'task':return s.chain.length+' 个组件'
   case 'approve':return '指定成员 · '+s.assignee
   case 'branch':return gateLabel(s,draft)
   case 'proof':return opValue(s,'photo')
   case 'unload':return '核对物资与卸货部位'
   default:return s.page.fields.length+' 个字段 · '+s.chain.length+' 个组件'
 }
}
const immovable=obj=>view==='chain'&&!availableOps(active()).includes(obj.op)
const removable=obj=>!immovable(obj)&&!obj.bind
function selectionTools(obj){
 const i=assetList().indexOf(obj),disabled=immovable(obj)
 return `<div class="row itemTools">${smallBtn('ArrowUp','上移',`moveItem(${i},${i-1})`,disabled||i===0)}${smallBtn('ArrowDown','下移',`moveItem(${i},${i+1})`,disabled||i===assetList().length-1)}${smallBtn('Trash2','删除','removeItem()',!removable(obj))}</div>`
}
function startDrag(e,type,key){drag={type,key};e.dataTransfer.setData('text/plain',key);e.dataTransfer.effectAllowed=type==='new'?'copy':'move'}
function targetAttrs(i){return `data-slot="${i}" ondragover="showSlot(event,this)" ondragleave="if(!this.contains(event.relatedTarget))this.classList.remove('over')" ondrop="dropItem(event,${i})"`}
function showSlot(e,target){if(!drag)return;e.preventDefault();e.stopPropagation();target.classList.add('over')}
function dropItem(e,i){
 e.preventDefault();e.stopPropagation();e.currentTarget.classList.remove('over');if(!drag)return
 if(drag.type==='new')addItem(drag.key,i)
 else{const start=Number(drag.key);moveItem(start,start<i?i-1:i)}
 drag=null
}
document.addEventListener('dragend',()=>{drag=null;document.querySelectorAll('.over').forEach(el=>el.classList.remove('over'))})
function moveItem(i,to){
 const list=assetList(),obj=list[i]
 to=Math.min(list.length-1,Math.max(0,to));if(i===to||immovable(obj))return
 change(()=>{list.splice(i,1);list.splice(to,0,obj);if(view==='flow')selected=obj.id;else item=obj.id})
}
function removeItem(){
 const list=assetList(),obj=view==='flow'?active():asset(),i=list.indexOf(obj)
 if(!removable(obj))return
 change(()=>{
   list.splice(i,1)
   const next=list[Math.max(0,i-1)]?.id
   if(view==='flow'){
     selected=next
     if(obj.kind==='entry')draft.key=null
     if(!list.length){zoom=1;compact=false}
   }else item=next
 })
}
function addItem(key,i){
 const list=assetList(),s=active()
 let obj
 if(view==='flow'){
   if(!insertable(key))return
   obj=makeNode(key,draft.key)
   if(obj.assignee&&draft.approver)obj.assignee=draft.approver
   i??=s?list.indexOf(s)+1:list.length
 }else if(view==='chain'){
   const saved=customOps.find(c=>c.id===key)
   obj=saved?{...saved,id:uid()}:makeOp(key)
   if(!['note','confirm','loss','deduct'].includes(obj.op)&&list.some(c=>c.op===obj.op))return toast('该组件已在当前节点中')
   if(['loss','deduct'].includes(obj.op))i??=list.findIndex(c=>['density','ton'].includes(c.op))
   if(obj.op==='limit')i??=list.findIndex(c=>c.op==='tolerance')
   i??=list.length
 }else{
   const saved=customFields.find(f=>f.id===key)
   obj=saved?{...saved,id:uid()}:key==='location'?makeField('input-text','浇筑部位',true):key==='ticket'?makeField('input-text','随车单号',true):key==='slump'?makeField('input-number','坍落度（mm）',true):makeField(key)
   i??=list.length
 }
 change(()=>{list.splice(i,0,obj);if(view==='flow')selected=obj.id;else item=obj.id})
 if(innerWidth>=820)document.querySelector('[data-active]')?.scrollIntoView({block:'nearest',inline:'nearest'})
 else document.querySelector('.workArea').scrollIntoView({block:'start'})
}
function insertAfter(i){
 const caption=i<0?'选择第一个节点':'放在「'+h(draft.nodes[i].name)+'」之后'
 modal('插入流程节点',`<p class="sub">${caption}</p><div class="twoCols nodePicker">${nodeGroups.flatMap(([,kinds])=>kinds.filter(insertable)).map(k=>`<button class="paletteItem row" onclick="closeLayer();addItem('${k}',${i+1})">${symbol(k)}${nodeTypes[k][0]}</button>`).join('')}</div>`,cancel())
}
function connector(after){
 const label=after<0?'在开始后插入节点':'在'+draft.nodes[after].name+'后插入节点'
 return `<div class="line" ${targetAttrs(after+1)}><button title="插入节点" aria-label="${h(label)}" onclick="insertAfter(${after})">${ico('Plus',13)}</button></div>`
}
function sideRoute(s){
 if(!['gross','count','branch'].includes(s.kind))return ''
 const label={gross:'设备告警',count:'数量超差',branch:'符合条件'}[s.kind]
 const review=s.route==='review'
 return `<button class="routeBox" aria-label="${label}分支" onclick="routeEdit('${s.id}')"><span class="forkLine"></span><span class="forkHead row">${ico('GitBranch',15)}${label}</span><span class="forkBody row">${ico(review?'UserRound':'Camera',14)}${review?s.assignee+'审批':'仅记录'}</span></button>`
}
function routeEdit(id){selectItem(id);$('ruleBox')?.scrollIntoView({block:'nearest'});$('ruleBox')?.classList.add('focusRule')}
function flowCanvas(){
 const rows=draft.nodes.map((s,i)=>{
   const chosen=selected===s.id
   return `<div class="flowRow ${chosen?'isSelected':''}" ${targetAttrs(i)}>
   <button class="flowNode row" ${chosen?'data-active':''} draggable="${!immovable(s)}" ondragstart="startDrag(event,'move',${i})" onclick="selectItem('${s.id}')" aria-label="${h(s.name)}">${symbol(s.kind)}<span class="nodeCopy"><b ${chosen?'id="itemName"':''}>${h(s.name)}</b><small>${h(describe(s))}</small></span>${ico(immovable(s)?'LockKeyhole':'GripVertical',15)}</button>
   ${sideRoute(s)}
   </div>${connector(i)}`
 }).join('')
 const emptyFlow=`<div class="line arrow"></div><button class="emptyDrop" ${targetAttrs(0)} onclick="insertAfter(-1)">
   ${chip('Plus','blue',21)}<b>添加第一个节点</b><span>从节点库拖入，或点击这里选择</span>
 </button><div class="line arrow"></div>`
 return `<div class="dotCanvas ${compact?'compact':''}"><div class="canvasLabel row">${ico('Workflow',16)}Flowable BPMN</div>
 <div class="canvasSwitch row">${smallBtn('Workflow','流程图','compact=false;zoom=1;render()')}${smallBtn('ListOrdered','紧凑清单','compact=true;zoom=1;render()')}</div>
 <div class="scrollPane" id="flowScroll"><div class="mapWrap"><div class="flowMap ${!rows?'blankMap':''}" id="flowMap"><div class="endPoint begin"><i></i>开始</div>${rows?connector(-1)+rows:emptyFlow}<div class="endPoint end"><i></i>结束</div></div></div></div>
 <div class="scaleBar row">${smallBtn('Minus','缩小','rescale(-.1)')}<button title="恢复原始比例" id="percent" onclick="zoom=1;layoutStudio()">100%</button>${smallBtn('Plus','放大','rescale(.1)')}<span class="sep"></span>${smallBtn('Scan','适应画布','fitFlow()')}</div></div>`
}
window.addEventListener('resize',layoutStudio)
function rescale(n){zoom=Math.min(1.65,Math.max(.5,zoom+n));layoutStudio()}
function fitFlow(){zoom=0;$('flowMap').style.zoom=1;layoutStudio();$('flowScroll').scrollTo(0,0)}
function layoutStudio(){
 if(!$('flowMap'))return
 const map=$('flowMap')
 if(zoom===0){
   const container=$('flowScroll')
   zoom=Math.max(.56,Math.min(1,(container.clientHeight-40)/map.offsetHeight,(container.clientWidth-28)/map.offsetWidth))
 }
 map.style.zoom=zoom
 const shell=$('flowScroll')
 shell.parentElement.classList.toggle('scrollable',$('flowMap').offsetHeight*zoom+36>shell.clientHeight)
 $('percent').textContent=Math.round(zoom*100)+'%'
}
function bindGate(id){
 const s=active(),f=gateFields(draft,s).find(f=>f.id===id)
 const eq=f&&f.type!=='input-number'
 change(()=>{s.input=id;s.operator=eq?'eq':'gte';s.threshold=eq?optionList(f)[0]:f?1:orders[draft.key]?.qty??null})
}
function gateSettings(s){
 const fields=gateFields(draft,s),f=fields.find(f=>f.id===s.input)
 const ship=canUseShipment(draft,s)
 const choices=[['',ship?'送货量（'+orders[draft.key].unit+'）':'请选择前置字段'],...fields.map(v=>[v.id,h(v.source+' · '+v.label)])]
 if(s.input&&!f)choices.push([s.input,'原字段已失效，请重选'])
 const input=field('判断字段',selectBox(choices,s.input||'','bindGate(this.value)'))
 if(!f&&(!ship||s.input))return input+(fields.length?'':'<p class="hint">在前面的表单中添加数字、单选或下拉字段，作为分支的判断依据。</p>')
 if(f&&s.operator==='eq'){
   const vs=optionList(f).map(v=>[h(v),h(v)])
   if(!optionList(f).includes(s.threshold))vs.unshift(['','请重选'])
   return input+field('字段等于',selectBox(vs,h(s.threshold),'change(()=>active().threshold=this.value)'))
 }
 return input+field('判断条件',selectBox([['gte','大于或等于'],['lt','小于']],s.operator,'change(()=>active().operator=this.value)'))+
 field('比较值',`<input type="number" step="any" value="${Number.isFinite(s.threshold)?s.threshold:''}" oninput="change(()=>active().threshold=this.valueAsNumber,false)">`)
}
function rulePanel(s){
 const isCount=s.kind==='count',isGate=s.kind==='branch'
 const options=[['review','暂停作业，审批后继续'],['record','只留证，继续作业']]
 return `<div id="ruleBox">${configBlock('分支规则',
 (isGate?gateSettings(s):'')+
 field(isGate?'符合条件时':isCount?'数量超差时':'设备告警时',isCount?'<input disabled value="暂停作业，审批后继续">':selectBox(options,s.route,'change(()=>active().route=this.value)'))+
 (s.route==='review'?field('指定审批人',memberPick(s.assignee,'change(()=>active().assignee=this.value)')):'')
 )}</div>`
}
function bindOrder(key){
 change(()=>{
   draft.key=key||null
   const q=stage(draft,'count')
   if(!q||!key)return
   const i=q.chain.findIndex(c=>['density','ton'].includes(c.op)),op=key==='steel'?'ton':'density'
   if(q.chain[i].op!==op)q.chain[i]=makeOp(op)
 })
}
function nodePanel(){
 const s=active()
 if(!s)return `<div class="panelHead row between"><h2>模板属性</h2>${smallBtn('Pencil','编辑名称',"nameDialog('rename')")}</div>
 <div class="panelContent">${pair('模板名称',h(draft.name))}${pair('所属项目',site.name)}</div>
 ${configBlock('设计步骤',[
   ['Workflow','编排流程','选择作业节点，安排先后顺序。'],
   ['Blocks','组合组件','为节点添加插件能力，设置参数。'],
   ['PanelsTopLeft','设计页面','添加表单控件，配置必填项。']
 ].map(([icon,label,tip])=>`<div class="emptyTip row">${chip(icon)}<div><b>${label}</b><p>${tip}</p></div></div>`).join(''))}`
 const p=plugins[nodeTypes[s.kind][3]]
 const basics=field('节点名称',`<input maxlength="20" value="${h(s.name)}" oninput="change(()=>active().name=this.value,false)">`)+
 `<div class="pair"><span>能力插件</span><strong>${p[0]} <small>v${p[1]}</small></strong></div>`
 const binding=s.kind==='entry'?field('供货依据',selectBox([['','请选择订单'],...Object.keys(orders).map(k=>[k,title(k)+' · '+orders[k].code])],draft.key||'','bindOrder(this.value)')):''
 const chain=editableIn(s,'chain')?configBlock(`组件链 <small>${s.chain.length}</small>`,
 `<div class="miniChain">${!s.chain.length?link('添加组件',"changeView('chain')"):''}${s.chain.map(c=>`<button class="row" onclick="openOp('${c.id}')">${ico(ops[c.op][1],16)}<b>${h(c.name)}</b><small>${h(c.value===null?'':opSummary(c))}</small>${ico('ChevronRight',14)}</button>`).join('')}</div>`,link('编排组件',"changeView('chain')",'ArrowRight')):''
 const screen=isForm(s)?configBlock('作业页面',`<button class="binding row" onclick="changeView('form')">${chip('PanelsTopLeft')}<span>${h(s.page.title)}</span>${ico('ChevronRight',16)}</button>`,link('设计页面',"changeView('form')",'ArrowRight')):isWeight(s)?configBlock('作业页面',`<button class="binding row" onclick="previewWeight()">${chip('Monitor','purple')}<span>实时称重台</span>${tag('插件页面','gray')}${ico('ChevronRight',16)}</button>`):''
 return `<div class="panelHead row between"><h2>节点属性</h2>${selectionTools(s)}</div><div class="panelContent">${basics}${binding}</div>${chain}${screen}${s.kind==='approve'?configBlock('审批设置',field('指定审批人',memberPick(s.assignee,'change(()=>active().assignee=this.value)'))):s.assignee?rulePanel(s):''}`
}
function openOp(id){changeView('chain');selectItem(id,false)}
function previewWeight(){
 const j={key:draft.key,policy:draft,index:draft.nodes.indexOf(active())}
 modal('实时称重台 · 插件页面',meter(j)+'<div class="spacer"></div>'+live(j,'',opValue(active(),'photo')==='车头抓拍')+'<p class="hint">现场称重插件提供实时读数与视频。普通表单可在页面设计中修改。</p>',btn('返回编辑','closeLayer()'),true)
}
function switchTemplate(){
 modal('切换业务模板',Object.entries(catalog).map(([key,t])=>{const p=t.draft||latest(key);return `<button class="pick" onclick="design('${key}')">${chip('Layers3')}<span>${h(p.name)}</span>${t.draft?tag('草稿','orange'):tag('V'+p.v,'green')}${key===templateKey?ico('Check'):''}</button>`}).join(''),btn('管理模板',"go('templates')")+confirmBtn('新建模板',"nameDialog('new')",'Plus'))
}
function nameDialog(mode,k=templateKey){
 const source=catalog[k]?.draft||latest(k)
 const name=mode==='new'?'':source.name+(mode==='copy'?'副本':'')
 modal({new:'新建业务模板',copy:'复制模板',rename:'修改模板名称'}[mode],
 field('模板名称',`<input id="packageName" maxlength="24" required value="${h(name)}" placeholder="例如 现场安全巡检" onkeydown="if(event.key==='Enter'&&!event.isComposing)nameSubmit('${mode}','${k}')">`)+
 (mode==='new'?'<p class="sub">从空白画布开始，按需添加节点、组件和页面。</p>':'')+'<div id="problem" role="alert"></div>',cancel()+confirmBtn(mode==='rename'?'确定':'进入设计器',`nameSubmit('${mode}','${k}')`))
 $('packageName').focus()
}
function nameSubmit(mode,k){
 const name=$('packageName').value.trim()
 if(!name||Object.keys(catalog).some(id=>(mode!=='rename'||id!==k)&&[latest(id)?.name,catalog[id].draft?.name].includes(name)))return $('problem').textContent='请填写不重复的模板名称'
 if(mode==='rename'){closeLayer();return change(()=>draft.name=name)}
 const p=emptyTemplate(name)
 if(mode==='copy'){
   const src=clone(catalog[k].draft||latest(k))
   p.key=src.key;p.nodes=src.nodes;p.approver=src.approver
 }
 catalog[p.uid]={draft:p,versions:[]};design(p.uid)
}
function templatePage(){
 const examples=['mix','steel','inspection'].filter(k=>catalog[k])
 const project=Object.keys(catalog).filter(k=>!examples.includes(k)).reverse()
 const templateTable=keys=>table(['模板名称','作业流程','发布版本','状态','操作'],keys.map(k=>{
    const t=catalog[k]
   const p=t.draft||latest(k),v=latest(k)
   return `<tr><td><button class="row nameCell" onclick="design('${k}')">${chip('Layers3')}<b>${h(p.name)}</b></button></td><td>${p.nodes.length?p.nodes.length+' 个节点':'空白画布'}</td><td>${v?'V'+v.v:'未发布'}</td><td>${t.draft?tag('有草稿','orange',true):tag('已发布','green',true)}</td><td>${link('编辑',`design('${k}')`)}　${link('复制',`nameDialog('copy','${k}')`)}${v?'　'+link(workLabel(v),`newJob('${k}')`):''}</td></tr>`
 }))
 const start=`<button class="startBlank" onclick="nameDialog('new')">${chip('Plus','blue',23)}<b>从空白开始</b><span>自由组合流程节点、组件和作业页面</span></button>`
 return intro('业务模板',confirmBtn('新建模板',"nameDialog('new')",'Plus'))+
 `<section class="card tableCard"><div class="cardTitle">${boxHead('项目模板',tag(project.length+' 个','gray'))}</div>${project.length?templateTable(project):start}</section>
 <section class="card tableCard spacer"><div class="cardTitle">${boxHead('示例模板',tag('可复制到项目','gray'))}</div>${templateTable(examples)}</section>`
}
function pluginPage(){
 const cards=Object.entries(plugins).map(([id,[name,version,icon,tone,desc,origin]])=>`<section class="card pad pluginCard"><div class="row">${chip(icon,tone,21)}<h2>${name}</h2>${tag(origin||'官方',origin?'orange':'blue')}</div><p class="sub">${desc}</p><div class="row between"><span>v${version} · Java JAR</span>${link('查看能力',`pluginDetail('${id}')`,'ChevronRight')}</div></section>`).join('')
 return intro('插件中心',btn('模板设计器',"go('studio')",'Workflow'))+`<div class="plugins">${cards}</div>`
}
function pluginDetail(id){
 const [name,v,,,desc,origin]=plugins[id]
 modal(name+' · v'+v,`<p class="sub">${desc}</p>`+pair('插件来源',origin||'官方')+pair('交付形式','同进程 Java JAR')+pair('已发布模板引用',Object.keys(catalog).filter(k=>latest(k)?.versions[id]).map(k=>h(latest(k).name)).join('、')||'暂无')+'<div class="divider"></div>'+boxHead('开放能力')+Object.values(ops).filter(op=>op[2]===id).map(op=>pair(op[0],op[3])).join('')+(id==='flow'?pair('流程控制','审批、条件分支'):'')+(origin?'<p class="warning">该插件来自非官方团队。安装者承担使用风险。</p>':''),btn('关闭','closeLayer()')+confirmBtn('打开设计器',"go('studio')"))
}
function historyModal(){
 const t=catalog[templateKey]
 modal('版本记录',`<h3>${h(draft.name)}</h3>`+(t.draft?pair('未发布草稿',latest(templateKey)?link('放弃修改','discardDialog()'):tag('尚未发布','orange')):'')+[...t.versions].reverse().map(p=>`<div class="soft">${boxHead('V'+p.v,latest(templateKey)===p?tag('当前使用','green'):tag('历史版本','gray'))}<p class="sub">${h(p.message)}</p>${pair('执行节点',p.nodes.map(s=>h(s.name)).join('、'))}${stage(p,'count')?pair('策略参数',stage(p,'count').chain.map(c=>h(opSummary(c))).join(' · ')):''}${pair('绑定单据',jobs.filter(j=>j.policy.uid===p.uid&&j.policy.v===p.v).length+' 张')}${link('以此版本编辑草稿',`restoreVersion(${p.v})`)}</div>`).join(''),btn('关闭','closeLayer()'))
}
function discardDialog(){
 modal('放弃修改','<p>恢复当前已发布版本的配置。在途单据不会改变。</p>',cancel()+confirmBtn('恢复已发布配置',`restoreVersion(${latest(templateKey).v})`))
}
function restoreVersion(v){
 closeLayer();change(()=>{draft=clone(catalog[templateKey].versions.find(p=>p.v===v));draft.v=latest(templateKey).v;selected=firstNode(draft);view='flow';item=null})
}
function validDraft(){
 const error=validateTemplate(draft)
 if(!error)return true
 modal('请先完成配置',`<p>${h(error)}</p>`,btn('返回编辑','closeLayer()'));return false
}
function publish(){
 if(!validDraft())return
 const p=freezePackage(draft)
 modal('发布模板 · V'+(p.v+1),pair('业务模板',h(p.name))+pair('生效项目',site.name)+pair('作业流程',p.nodes.length+' 个节点 · '+p.nodes.reduce((a,s)=>a+s.chain.length,0)+' 个组件')+pair('绑定页面',p.nodes.filter(isForm).map(s=>h(s.page.title)).join('、')||'无')+pair('固定插件版本',Object.entries(p.versions).map(([id,v])=>plugins[id][0]+' v'+v).join('、'))+'<div class="divider"></div>'+field('版本说明','<input id="versionNote" maxlength="100" placeholder="例如 增加进场质量检查">')+'<p class="hint">新版本只用于之后发起的作业。已开始的作业保持原有配置。</p>',cancel()+confirmBtn('确认发布','publishNow()','Send'))
}
function publishNow(){
 const p=freezePackage(draft),t=catalog[templateKey]
 p.v++;p.message=$('versionNote').value.trim()||'发布于 '+day+' '+clock()+' · '+user
 t.versions.push(p);delete t.draft;openDraft(templateKey);render()
 modal('发布成功',`<div class="published"><div>${ico('CircleCheckBig',34)}</div><h2>${h(p.name)} V${p.v}</h2><p>${site.name}的新作业将使用此版本。</p></div>`+pair('已固定',p.nodes.length+' 个节点 · '+Object.keys(p.versions).length+' 个插件版本')+pair('原版本单据','保持不变'),btn('返回设计器','closeLayer()')+confirmBtn(workLabel(p),`newJob('${templateKey}')`,'Play'))
}
