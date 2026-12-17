let canStore=true
function persist(){
 if(!canStore)return
 try{localStorage.setItem(storageKey,JSON.stringify({catalog,jobs,bills,requests,customOps,customFields,last:current.id,templateKey,ticks}))}
 catch{canStore=false;toast('浏览器存储不可用，本次演示仅在当前页面有效')}
}
function resetProject(){
 try{localStorage.removeItem(storageKey)}catch{}
 location.reload()
}
function boot(){
 let saved
 try{saved=JSON.parse(localStorage.getItem(storageKey))}catch{}
 if(saved){
   Object.assign(catalog,saved.catalog)
   for(const [key,arr] of Object.entries({jobs,requests,bills,customOps,customFields}))arr.push(...saved[key])
   ticks=saved.ticks;current=find(saved.last)
   if(catalog[saved.templateKey])templateKey=saved.templateKey
 }else{
   for(const k of Object.keys(orders))catalog[k]={versions:[receiptExample(k,siteId)]}
   seedJobs();current=jobs[0]
 }
 if(!siteId&&!catalog.inspection)catalog.inspection={versions:[inspectionExample()]}
 const hash=location.hash.slice(1)
 if(hash==='inspection'&&catalog.inspection){templateKey='inspection';page='studio'}
 if(navItems.some(([, ...items])=>items.some(([key])=>key===hash)))page=hash
 if(focused)page='work'
 if(page==='jobs')tab='all'
 const startBlank=page==='studio'&&!templateKey
 if(startBlank)page='templates'
 render()
 if(startBlank)nameDialog('new')
}
window.addEventListener('hashchange',()=>{
 const hash=location.hash.slice(1)
 if(hash==='inspection'&&catalog.inspection)design('inspection')
 else if(navItems.some(([, ...items])=>items.some(([key])=>key===hash)))go(hash)
})
function newRecord(p,at,num){
 const j={key:p.key,index:-1,at,id:num,policy:clone(p),entries:{},logs:[],images:[]}
 audit(j,'发起作业 · '+p.name+' V'+p.v,user,at)
 return j
}
function bindVehicle(j,plate,ship,at){
 Object.assign(j,{plate,ship})
 audit(j,'登记车辆，绑定订单 '+orders[j.key].code+' · '+qty(j.key,ship),user,at)
}
function seedJobs(){
 const rows=[['mix','浙A·6K327','gross','10:23:16'],['steel','浙A·9H561','unload','10:16:04'],['mix','浙B·5U290','tare','10:08:52'],['mix','浙A·3P896','gross','09:57:10'],['mix','浙A·1F206','done','09:36:41'],['steel','浙D·8G309','done','09:04:15']]
 rows.forEach(([k,plate,kind,at],i)=>{
   const j=newRecord(latest(k),at,1048-i)
   bindVehicle(j,plate,orders[k].qty,at);j.index=1
   while(here(j)&&here(j).kind!==kind){
     const s=here(j)
     if(isWeight(s))j[s.kind]=orders[k][s.kind]
     if(opValue(s,'photo'))j.images.push({label:s.name,at})
     if(s.kind==='sample')j.entries[s.id]={[s.page.fields[0].id]:'YP-'+j.id,[s.page.fields[1].id]:'合格'}
     if(s.kind==='count')j.final=count(j)
     audit(j,s.name+(isWeight(s)?' '+kg(j[s.kind]):s.kind==='count'?' · 确定量 '+qty(k,j.final):'通过'),user,at)
     j.index++
   }
   jobs.push(j)
 })
 const j=jobs[3];j.images.push({label:'设备告警',at:'09:58:32'})
 if(siteId===0)addRequest(j,'设备告警','车牌识别与登记信息不符，已核对随车送货单及现场照片，申请继续过磅。','09:58:32')
 else audit(j,'设备告警只留证，不暂停作业',user,'09:58:32')
}
const alarmMode=j=>here(j)?.route||stage(j.policy,'gross')?.route||'review'
const approverFor=j=>here(j)?.assignee||j.policy.approver||people[0]
function addRequest(j,kind,reason,at=clock(),resume=false){
 const s=here(j)
 const r={job:j.id,stage:s.name,nodeId:s.id,kind,reason,at,who:approverFor(j),state:'待审批',id:requests.length+1,resume}
 requests.unshift(r)
 audit(j,'发起'+kind+'申请，等待'+r.who+'审批',user,at)
 return r
}
function nextNode(j){
 j.index++
 enterNode(j)
}
function enterNode(j){
 const s=here(j)
 if(!s)return audit(j,'作业完成')
 if(s.kind==='approve')addRequest(j,'人工审批',s.name+' · 请核对作业信息及现场记录。',clock(),true)
 if(s.kind==='branch'){
   const f=gateFields(j.policy,s).find(f=>f.id===s.input)
   const value=f?j.entries[f.step]?.[f.id]:j.ship
   const match=testGate(s,value),text=`${s.name} · ${f?f.label+' '+(value||'未填'):'送货量 '+qty(j.key,j.ship)} ${match?'命中':'未命中'}条件 ${gateLabel(s,j.policy)}`
   audit(j,text)
   if(match&&s.route==='review')addRequest(j,'条件复核',text,clock(),true)
   else nextNode(j)
 }
}
function renderFields(s,values={},inactive=false){
 return `<div class="formGrid">${s.page.fields.map(f=>fieldView(f,values[f.id]??values[f.bind],inactive)).join('')}</div>`
}
function fieldView(f,value='',inactive=false){
 const key=f.bind||f.id, label=h(f.label), mark=f.required?'<em>*</em>':''
 const attr=`name="${key}" ${f.required?'required':''} ${inactive?'disabled':''} aria-label="${label}"`
 const input=`${attr} id="${key}" placeholder="${h(f.placeholder)}"`
 let control=''
 if(f.type==='divider')return `<h3 class="formLine">${label}</h3>`
 if(f.type==='checkbox')return `<label class="check row f${f.width}"><input type="checkbox" id="${key}" ${attr} ${value?'checked':''}><span>${mark}${label}</span></label>`
 if(f.type==='select')control=`<select ${input}>${choices([['',h(f.placeholder||'请选择')],...optionList(f).map(v=>[h(v),h(v)])],h(value))}</select>`
 else if(f.type==='radio')control=`<div class="row radioChoices">${optionList(f).map(v=>`<label class="row"><input type="radio" name="${key}" ${f.required?'required':''} ${inactive?'disabled':''} value="${h(v)}" ${v===value?'checked':''}>${h(v)}</label>`).join('')}</div>`
 else if(f.type==='textarea')control=`<textarea ${input} maxlength="350">${h(value)}</textarea>`
 else control=`<input ${input} type="${f.type.slice(6)}" ${f.type==='input-number'?'step="any"':''} maxlength="80" value="${h(value)}">`
 return `<div class="field f${f.width}"><span>${mark}<label for="${key}">${label}</label></span>${control}</div>`
}
function extras(s,entries={}){
 return s.chain.map(c=>c.op==='note'?`<div class="hint">${ico('Info',15)} ${h(c.value)}</div>`:c.op==='confirm'?fieldView(makeField('checkbox',c.value,true,{id:c.id}),entries[c.id]):'').join('')
}
function entriesFor(form,s){
 const data=new FormData(form)
 return Object.fromEntries([...s.page.fields.filter(f=>f.type!=='divider'),...s.chain.filter(c=>c.op==='confirm')].map(f=>[f.id,data.get(f.bind||f.id)||'']))
}
function addEntries(j,form,s){
 j.entries[s.id]=entriesFor(form,s)
 const data=entryValues(j,s)
 if(data.length)audit(j,s.name+' · '+data.map(([name,v])=>name+' '+v).join('，'))
}
function entryValues(j,s){
 const saved=j.entries[s.id]||{}
 return [...s.page.fields,...s.chain.filter(c=>c.op==='confirm')].filter(f=>saved[f.id]&&!(s.kind==='entry'&&f.bind)).map(f=>[f.label||f.value,f.type==='checkbox'||f.op==='confirm'?'已确认':saved[f.id]])
}
function newJob(k){
 const published=Object.keys(catalog).filter(key=>latest(key))
 if(!k)return modal('选择业务模板',published.reverse().map(key=>{
   const p=latest(key)
   return `<button class="pick" onclick="newJob('${key}')"><b>${h(p.name)} · V${p.v}</b><span>${p.nodes.length} 个节点</span>${ico('ChevronRight')}</button>`
 }).join(''),cancel())
 const p=latest(k),entry=p.nodes[0].kind==='entry'
 const options=published.map(key=>[key,h(latest(key).name)+' · V'+latest(key).v])
 const details=entry?entryPanel(p,p.nodes[0]):
   '<div class="soft">'+pair('所属项目',site.name)+pair('发起人',user)+pair('作业流程',p.nodes.map(s=>h(s.name)).join(' → '))+'</div>'
 modal(workLabel(p),`<form id="entry" onsubmit="event.preventDefault();startJob()">
 ${field('业务模板',selectBox(options,k,'newJob(this.value)','id="kind"'))}
 ${details}</form>`,cancel()+confirmBtn(entry?'登记进场':'开始作业','startJob()',entry?'Truck':'Play'))
 if(entry)initEntry($('entry'),p)
}
function entryPanel(p,s,values){
 const o=orders[p.key],q=quota(p.key)
 const defaults={vehicle:'浙A·5K'+(jobs.length+180),amount:o.qty}
 return `<div class="soft">${pair('供货依据',o.code)}${pair('供应商',o.vendor)}${pair('剩余可收',qty(p.key,Math.max(0,q.left)))}</div>
 <h3>${h(s.page.title)}</h3>${renderFields(s,{...defaults,...values})}${extras(s,values)}
 <div id="limit" class="hint"></div><p class="problem" role="alert"></p>`
}
function initEntry(form,p){
 const {amount}=form.elements,k=p.key,o=orders[k],limit=form.querySelector('#limit')
 const q=quota(k)
 amount.min=amount.step=k==='mix'?'0.01':'0.001'
 amount.oninput=()=>{
   const tooMuch=amount.valueAsNumber>q.left
   limit.className=tooMuch?'warning':'hint'
   limit.textContent=tooMuch?'超出可收额度，登记后暂停作业并发起超收审批。':'计量单位为 '+o.unit+'。登记后预留本车额度，按 V'+p.v+' 规则执行。'
 }
 amount.oninput()
}
function register(j,form){
 const plate=form.elements.vehicle.value.toUpperCase().replace(/[ ·.]/g,'')
 const normalized=plate.slice(0,2)+'·'+plate.slice(2)
 const error=form.querySelector('.problem')
 if(!/^[\u4e00-\u9fff][A-Z][A-Z0-9]{5,6}$/.test(plate)){error.textContent='请输入完整车牌号，例如浙A·12345';return false}
 if(jobs.some(r=>r!==j&&!done(r)&&r.plate===normalized)){error.textContent='该车已有未完结的收发单，请先完成原单。';return false}
 const lim=quota(j.key).left,ship=form.elements.amount.valueAsNumber
 bindVehicle(j,normalized,ship,clock());addEntries(j,form,here(j))
 if(ship>lim){
   j.unreserved=true
   addRequest(j,'额度不足','申请收货 '+qty(j.key,ship)+'，超出可收额度 '+qty(j.key,ship-Math.max(lim,0))+'。',clock(),true)
 }else nextNode(j)
 return true
}
function startJob(){
 const form=$('entry')
 if(!form.reportValidity())return
 const p=latest($('kind').value),j=newRecord(p,clock(),Math.max(...jobs.map(j=>j.id))+1)
 nextNode(j)
 if(here(j)?.kind==='entry'&&!register(j,form))return
 jobs.unshift(j);pickup(j.id)
 toast(j.unreserved?'已提交超收审批':done(j)?'作业已完成':j.plate?'已登记进场并预留额度':'作业已发起')
}
function stepsBar(j){
 const list=j.policy.nodes
 return `<div class="steps ${list.length>5?'extended':''}">${list.map((s,i)=>`<div class="step ${i===j.index?'now':i<j.index?'past':''}" title="${h(s.name)}"><b>${i<j.index?ico('Check',14):i+1}</b><span>${h(s.name)}</span></div>`).join('')}</div>`
}
function math(j){
 const calc=computation(j)
 return `<div class="math"><div class="triple">${pair('毛重',kg(j.gross))}${pair('皮重',kg(j.tare))}${pair('净重',kg(j.gross-j.tare))}</div>
 <div class="formula">${calc.trace.slice(1,-1).map(row=>pair(h(row.name)+' · '+h(row.description),'<b>'+row.output+'</b>')).join('')}</div></div>`
}
function recordedFields(j){
 return j.policy.nodes.flatMap(s=>entryValues(j,s).map(([k,v])=>pair(h(k),h(v)))).join('')
}
function task(j){
 const o=orders[j.key],r=issue(j),s=here(j)
 if(r)return `<div class="taskNotice">${ico('CircleAlert',30)}<h2>${r.kind} · ${r.state==='驳回'?'申请被驳回':'等待'+r.who+'审批'}</h2><p>${h(r.comment||r.reason)}</p><small>当前停在${h(s.name)}，审批通过后才能继续。</small></div>${j.plate||j.images.length?live(j):recordedFields(j)}`
 if(!s&&j.final==null)return `<div class="inspection finishedWork">${boxHead('作业已完成',tag('已归档','green',true))}<p>${h(j.policy.name)} · V${j.policy.v} · 共 ${j.policy.nodes.length} 个节点</p>${recordedFields(j)||pair('作业单号',id(j))}</div>`
 if(!s||s.kind==='count'){
   const calc=computation(j)
   return `<div class="calc"><div class="calcHead row between"><div><span>${!s?'确定量':'待认定数量'}</span><h2>${qty(j.key,count(j))}</h2></div>${!s?tag('已锁定','green',true):mismatch(j)?tag('偏差超限','orange',true):tag('可确认','green',true)}</div>
   ${math(j)}${pair('送货量',qty(j.key,j.ship))}${pair('数量偏差',n(diff(j))+'%　·　容差 '+calc.tolerance+'%')}${pair('计算依据',h(j.policy.name)+'　·　V'+j.policy.v)}${mismatch(j)?'<p class="warning">超出模板容差，须申请审批后再确认。</p>':''}</div>`+(s?extras(s,j.entries[s.id]):'')
 }
 const entries=j.entries[s.id],photo=opValue(s,'photo')
 if(s.kind==='entry')return entryPanel(j.policy,s,entries)
 const summary=j.plate?`<p>${o.note}　·　${title(j.key)}　·　${qty(j.key,j.ship)}</p>`:''
 const body=isWeight(s)?meter(j):s.kind==='proof'?`<p class="hint">确认时将保存${photo}影像。</p>`:s.kind==='task'?boxHead(h(s.name)):
   `<div class="inspection">${boxHead(h(s.page.title),j.gross?tag('毛重 '+kg(j.gross)):'')}${summary}${renderFields(s,entries)}</div>`
 return body+extras(s,entries)+(photo||s.kind==='unload'?live(j,'',photo==='车头抓拍'):'')
}
function footer(j){
 const r=issue(j),b=billOf(j),s=here(j)
 let left='',right=''
 if(r){
   left=link('查看单据','trace('+j.id+')')
   right=r.state==='驳回'?confirmBtn('重新申请','report()','RotateCcw'):confirmBtn('模拟审批','review('+r.id+')','ClipboardCheck')
 }else if(!s){
   left=btn(j.final==null?'查看作业记录':'查看依据','trace('+j.id+')','FileSearch')
   right=j.final==null?confirmBtn('再次发起',`newJob('${j.policy.uid}')`,'Play'):confirmBtn(b?'查看结算草稿':'生成结算草稿',b?'billDetail('+b.id+')':'prepareBill('+j.id+')','ReceiptText')
 }else{
   const action={entry:'登记进场',task:'确认完成',gross:'确认毛重',tare:'确认皮重',unload:'确认验收',count:'确认收货',proof:'确认抓拍'}[s.kind]||'提交记录'
   const onsite=j.plate||isWeight(s)||opValue(s,'photo')
   left=onsite?btn('异常申请','report()','TriangleAlert','exception'):link('作业记录','trace('+j.id+')')
   right=(onsite&&s.kind!=='count'?btn('抓拍留证','capture()','Camera'):'')+(mismatch(j)?confirmBtn('申请超差审批','report()','ClipboardCheck'):btn(action,'advance()','','primary major','ArrowRight'))
 }
 return `<div class="action row between"><div class="row">${left}</div><div class="row">${right}</div></div>`
}
function workplace(){
 const j=current,s=here(j)
 const switcher=seg([[false,j.key?'磅房模式':'总览模式','switchMode(false)','PanelsTopLeft'],[true,'分步模式','switchMode(true)','ListOrdered']],focused)
 const head=intro('现场工作台',switcher+confirmBtn(workLabel(latest(j.policy.uid)),`newJob('${j.policy.uid}')`,'Plus'),`<span class="workDate">${ico('CalendarDays',15)}${day}</span>`)
 const work=`<article class="card workspace">${jobHead(j)}${focused?'':stepsBar(j)}<form class="task" id="siteTask" onsubmit="event.preventDefault();advance()" oninput="current.entries[here(current).id]=entriesFor(this,here(current));persist()">${task(j)}</form>${footer(j)}</article>`
 const guide=`<section class="card guide">${boxHead('作业进度',tag(done(j)?'已完成':(j.index+1)+' / '+j.policy.nodes.length))}${stepsBar(j)}<p class="hint">${s?'当前环节 · '+h(s.name):j.final==null?'本次作业已完成。':'确定量已锁定，可以生成结算草稿。'}</p>${btn('切换作业','chooseJob()','ArrowLeftRight')}</section>`
 return head+`<div class="desk ${focused?'focus':''}">${focused?guide:''}${work}${focused?'':info(j)}</div>${focused?'<div class="focusInfo">'+info(j)+'</div>':tableCard()}`
}
function advance(){
 const j=current,s=here(j),o=readingSource(j.policy)
 if(!s||issue(j)||mismatch(j)||!$('siteTask').reportValidity())return
 if(s.kind==='entry'){
   if(register(j,$('siteTask'))){tab=category(j);render();toast(j.unreserved?'已提交超收审批':done(j)?'作业已完成':'已登记进场')}
   return
 }
 if(s.kind==='count'){
   if(count(j)>quota(j.key).left+j.ship+0.00001&&!j.overridden)return report('额度不足')
   return modal('确认收货',pair('车牌号',h(j.plate))+pair('物资',title(j.key))+pair('确定量',qty(j.key,count(j)))+'<p class="hint">确认后锁定数量并更新收货额度。结算草稿只能引用此数量。</p>',cancel()+confirmBtn('确认并锁定','finish()','LockKeyhole'))
 }
 if(isWeight(s)){
   const max=opValue(s,'warning')
   if(max&&o[s.kind]>max&&!requests.some(r=>r.job===j.id&&r.nodeId===s.id&&r.kind==='重量超限'&&r.state==='通过')){
     addRequest(j,'重量超限',`地磅读数 ${kg(o[s.kind])} 超出上限 ${kg(max)}，请复核。`);render();return
   }
   j[s.kind]=o[s.kind]
 }
 addEntries(j,$('siteTask'),s)
 const photo=opValue(s,'photo')
 if(photo)j.images.unshift({label:s.name,at:clock(),one:photo==='车头抓拍'})
 audit(j,s.name+(isWeight(s)?' · '+kg(j[s.kind])+' · 稳定 '+opValue(s,'stable')+' 秒':'完成')+(photo?' · '+photo:''))
 nextNode(j);tab=category(j);render();toast(issue(j)?'已提交审批':done(j)?'作业已完成':s.name+'已完成')
}
function finish(){
 const j=current
 if(here(j)?.kind!=='count'||issue(j)||mismatch(j))return
 addEntries(j,$('siteTask'),here(j));j.final=count(j);audit(j,'确认收货 · 确定量 '+qty(j.key,j.final));nextNode(j)
 closeLayer();tab=category(j);render();toast(done(j)?'收货完成，确定量已锁定':'确定量已锁定，继续后续作业')
}
function trace(num){
 const j=find(num),o=orders[j.key],p=j.policy,b=billOf(j)
 const ctas=!done(j)?confirmBtn('回到作业','pickup('+j.id+')','ArrowLeft'):j.final==null?'':b?confirmBtn('查看结算草稿','billDetail('+b.id+')'):confirmBtn('生成结算草稿','prepareBill('+j.id+')')
 const custom=recordedFields(j),q=stage(p,'count')
 const order=j.plate?pair('供货依据',link(o.code,`orderDetail('${j.key}')`))+pair('供应商',o.vendor)+pair('送货量',qty(j.key,j.ship)):''
 const weight=q&&j.gross&&j.tare&&j.ship?boxHead('数量依据',j.final!=null?tag('已锁定 '+qty(j.key,j.final),'green'):tag('待认定'))+math(j):
   (j.gross?pair('进场毛重',kg(j.gross)):'')+(j.tare?pair('出场皮重',kg(j.tare)):'')
 modal((j.plate?'物资收发单':'作业单')+' · '+id(j),`<div class="row">${plate(j)}<h3>${jobTitle(j)}</h3>${status(j)}</div>
 <div class="soft">${order}${pair('建单时模板',h(p.name)+' V'+p.v)}${q?pair('参数快照',q.chain.filter(c=>c.value!==null).map(c=>h(opSummary(c))).join(' · ')):''}
 <details><summary>插件版本与执行链</summary>${p.nodes.map(s=>pair(h(s.name),s.chain.map(c=>h(c.name)+' '+p.versions[ops[c.op][2]]).join(' · ')||s.assignee||'表单提交')).join('')}</details></div>
 ${custom?boxHead('现场记录')+custom+'<div class="divider"></div>':''}
 ${weight}
 ${j.images.length?'<div class="divider"></div>'+boxHead('影像证据',tag(j.images.length+' 组','gray')):''}
 ${j.images.map(a=>`<p class="sub">${h(a.label)} · ${a.at} · ${site.terminal}</p>${live(j,a.at,a.one)}`).join('')}
 <div class="divider"></div>${boxHead('操作记录')}<div class="timeline">${j.logs.map(l=>`<div><time>${l.at}</time><span>${h(l.event)}</span><b>${l.by}</b></div>`).join('')}</div>`,btn('关闭','closeLayer()')+ctas,true)
}
