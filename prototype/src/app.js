const orders = {
  mix: { name:'商品混凝土', spec:'C35', vendor:'杭州恒筑商品混凝土有限公司', unit:'m³', price:425, note:'2 号楼 · 地下室底板', code:'PO-202612-0186', planned:1200, base:832, qty:8, gross:36840, tare:17640, precision:2 },
  steel:{ name:'螺纹钢筋', spec:'HRB400E Φ20', vendor:'浙江泰和钢材有限公司', unit:'t', price:3620, note:'3 号楼 · 主体结构', code:'PO-202612-0213', planned:300, base:105, qty:20.2, gross:31860, tare:11680, precision:3 }
}
const siteId=Number(new URLSearchParams(location.search).get('site')==='1')
const site=sites[siteId]
if(siteId)for(const o of Object.values(orders))o.code=o.code.replace(sites[0].order,site.order)
const storageKey='libra-studio-1-'+siteId
const catalog={},jobs=[],requests=[],bills=[],customOps=[],customFields=[]
let current, page='templates', focused=location.hash==='#focus', narrow=false, drawer=false
let tab='active',query='',typeFilter='all',templateKey=null,mode='pending'
const day='2026-12-17'
let ticks=10*3600+26*60+32
const clock=()=>new Date(ticks*1000).toISOString().slice(11,19)
setInterval(()=>{ticks++; document.querySelectorAll('.clock').forEach(el=>el.textContent=clock())},1000)
const user='林嘉宁'
const app=document.getElementById('app'), layer=document.getElementById('layer')
const $=id=>document.getElementById(id)
const h=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const n=(v,d=2)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
const kg=v=>n(v,0)+' kg'
const qty=(key,v)=>n(v,orders[key].precision)+' '+orders[key].unit
const money=v=>'¥'+n(v)
const title=key=>orders[key].name+' '+orders[key].spec
const id=j=>site.prefix+'-261217-'+j.id
const find=num=>jobs.find(j=>j.id==num)
const issue=j=>requests.find(r=>r.job===j.id && !r.resubmitted && r.state!=='通过')
const billOf=j=>bills.find(b=>b.ids.includes(j.id))
const here=j=>j.policy.nodes[j.index]
const done=j=>!here(j)
const computation=j=>runQuantity(j.policy,j.ship,j.gross,j.tare)
const count=j=>j.final??computation(j).value
const diff=j=>computation(j).deviation
const mismatch=j=>here(j)?.kind==='count' && computation(j).exceeded && !requests.some(r=>r.job===j.id && r.kind==='数量超差' && r.state==='通过')
const audit=(j,event,by=user,at=clock())=>j.logs.unshift({at,event,by})
const latest=key=>catalog[key]?.versions.at(-1)
function quota(key){
  const o=orders[key]
  let used=o.base, held=0
  for(const j of jobs.filter(j=>j.key===key)){
    if(j.final!=null) used+=j.final
    else if(!done(j)&&!j.unreserved&&j.ship) held+=j.ship
  }
  return {used,held,left:o.planned-held-used,total:o.planned}
}
const ico=(name,size=17)=>'<svg class="ico" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'
const btn=(text,act,icon='',style='',end='')=>`<button type="button" class="btn ${style}" onclick="${act}">${icon?ico(icon):''}${text}${end?ico(end):''}</button>`
const iconBtn=(icon,label,act)=>`<button type="button" title="${label}" aria-label="${label}" class="iconBtn" onclick="${act}">${ico(icon,19)}</button>`
const tag=(text,color='blue',dot=false)=>`<span class="tag ${color}">${dot?'<i class="dot"></i>':''}${text}</span>`
const pair=(k,v)=>`<div class="pair"><span>${k}</span><strong>${v}</strong></div>`
const boxHead=(t,r='')=>`<div class="row between"><h3>${t}</h3>${r}</div>`
const status=j=>issue(j)?tag(issue(j).state==='驳回'?'待重提':'待审批','orange',true):tag(h(here(j)?.name||(j.final==null?'作业完成':'收货完成')),done(j)?'green':here(j).kind==='unload'?'purple':'blue',true)
const link=(s,act,end)=>btn(s,act,'','link',end)
const field=(t,html)=>`<label class="field"><span>${t}</span>${html}</label>`
const choices=(arr,value)=>arr.map(([v,t])=>`<option value="${v}" ${v===value?'selected':''}>${t}</option>`).join('')
const seg=(arr,active)=>`<div class="seg">${arr.map(([k,s,fn,icon])=>btn(s,fn,icon||'',active===k?'on':'')).join('')}</div>`
const badge=(value)=>value?`<span class="num">${value}</span>`:''
function toast(s){
  $('toast').textContent=s;$('toast').classList.add('open')
  clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('open'),2900)
}
function closeLayer(){layer.close();layer.replaceChildren()}
layer.addEventListener('cancel',()=>layer.replaceChildren())
function modal(t,body,footer='',wide=false){
  $('toast').classList.remove('open')
  drawer=false
  layer.className=wide?'wide':''
  layer.innerHTML=`<div class="dialogTitle">${t}${iconBtn('X','关闭','closeLayer()')}</div><div class="dialogBody">${body}</div>${footer?'<div class="dialogFoot">'+footer+'</div>':''}`
  if(!layer.open) layer.showModal()
  layer.scrollTop=0
}
layer.addEventListener('click',e=>{
  const b=layer.getBoundingClientRect()
  if(e.target===layer&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)) closeLayer()
})
const cancel=()=>btn('取消','closeLayer()')
const confirmBtn=(s,fn,icon='')=>btn(s,fn,icon,'primary')
const empty=t=>`<div class="empty">${ico('ClipboardCheck',30)}${t}</div>`
const intro=(t,right='',more='')=>`<div class="pageHead"><div class="row"><h1>${t}</h1>${more}</div><div class="row tools">${right}</div></div>`
const navItems=[
  ['现场作业',['work','LayoutDashboard','现场工作台'],['jobs','ClipboardList','作业单据'],['orders','FileText','供货依据']],
  ['审核与结算',['requests','ClipboardCheck','作业审批'],['bills','ReceiptText','供应商对账']],
  ['设计中心',['templates','Layers3','业务模板'],['studio','Workflow','模板设计器'],['plugins','Blocks','插件中心']],
  ['系统管理',['devices','MonitorCheck','设备管理']]
]
const pending=()=>requests.filter(r=>r.state==='待审批').length
function shell(content){
 const nav=navItems.map(([title,...items])=>`<div class="navGroup"><div class="navTitle">${title}</div>${items.map(([k,icon,label])=>`<button title="${label}" class="navLink ${page===k?'selected':''}" onclick="go('${k}')">${ico(icon,19)}<span>${label}</span>${k==='requests'?badge(pending()):''}</button>`).join('')}</div>`).join('')
 return `<div class="layout ${narrow?'narrow':''} ${drawer?'opened':''}">
 <div class="scrim" onclick="toggleNav()"></div>
 <aside>
 <button class="brand" onclick="go('work')" aria-label="Libra 工作台"><svg width="37" height="36" viewBox="0 0 38 36" fill="none"><path d="M2 22L11 2H21L12 22H2Z" fill="#255DFF"/><path d="M16 22L22.6 7H32L25.5 22H16Z" fill="#73ABFF"/><path d="M2 25H36L32 34H9L2 25Z" fill="#1745DE"/></svg><span>Libra</span></button>
 <nav>${nav}</nav>
 <div class="sideFoot"><button class="navLink" title="原型说明" onclick="help() ">${ico('CircleHelp',18)}<span>原型说明</span></button><button class="navLink" onclick="resetDemo()" title="重置演示">${ico('RotateCcw',17)}<span>重置演示</span></button></div>
 </aside>
 <section class="surface"><header>
 <div class="row topLeft">${iconBtn('PanelLeft','展开或收起导航','toggleNav()')}<span class="sep"></span>
 <button class="project row" onclick="projectInfo()">${ico('Building2',18)}${site.name}${ico('ChevronDown',14)}</button><span class="place">${site.gate}</span></div>
 <div class="row headerEnd"><span class="sample">模拟数据</span><button class="online row" onclick="go('devices')"><i class="dot"></i>设备在线</button><div class="bell">${iconBtn('Bell','待办审批',"go('requests')")}${pending()?'<i></i>':''}</div><span class="sep"></span><button class="row profile" onclick="profile()"><span class="avatar">林</span><span>${user}</span>${ico('ChevronDown',14)}</button></div>
 </header><main>${content}</main></section></div>`
}
function go(k){
  $('toast').classList.remove('open')
  if(k==='requests') mode='pending'
  if(k==='studio'&&!templateKey)return nameDialog('new')
  if(k==='studio'&&page!=='studio')openDraft(templateKey)
  page=k;drawer=false;query='';tab=k==='jobs'?'all':category(current);typeFilter='all'
  closeLayer();render();window.scrollTo(0,0)
 history.replaceState(null,'','#'+k)
}
function toggleNav(){
  if(innerWidth<=960)drawer=!drawer;else narrow=!narrow
  const layout=document.querySelector('.layout');layout.classList.toggle('narrow',narrow);layout.classList.toggle('opened',drawer)
}
function help(){
 modal('原型说明',`<div class="prose"><h3>从空白开始</h3><p>在业务模板中点击“新建模板”，只填名称。添加自定义表单并设计页面，或选择组件任务，再编排组件。可以按需接入审批、称重和数量认定。试跑通过后发布并发起作业。</p>${siteId?'':'<h3>直接体验混凝土加检</h3><p>打开加检模板，点击“预览试跑”，再点“新建收货”。坍落度达到 180 mm 时转陈璐复核。数量认定先扣 480 kg 再换算方量。两个值都只是演示参数。</p>'}<h3>用同一份模板搭建现场作业</h3><p>选择进场称重，点击左侧的现场检查。切到页面设计，添加必填字段。选择数量认定，在组件编排中添加定额扣重。</p><h3>试算、发布，再办一车</h3><p>预览试跑会列出各节点和计算结果，不占用额度。发布后新建收货，按刚才的流程过磅。之前的车辆继续使用旧版本。</p><h3>核对供应商结算量</h3><p>在现场工作台确认毛重，验收后确认皮重。遇到超差可模拟指定成员审批。锁定数量，生成结算草稿。点击草稿中的收发单号查验依据。</p><p class="hint">仅用于交互评审。Flowable、LiteFlow、AMIS 和 amis-editor 均模拟交互。项目、参数、照片和设备都是样例。演示进度仅保存在此浏览器，不连接真实服务。</p></div>`,btn('前往工作台',"go('work')")+(siteId?confirmBtn('打开设计器',"go('studio')"):confirmBtn('体验加检模板',"design('inspection')")))
}
function projectInfo(){
 modal('切换项目',pair('公司','东澜建设集团')+sites.map((s,i)=>`<button class="pick" onclick="changeSite(${i})"><span>${s.name} · ${s.gate}</span>${i===siteId?tag('当前项目','green'):ico('ChevronRight')}</button>`).join('')+'<p class="hint">项目分别保存模板与单据。城北高架项目在称重后增加取样检测，设备告警仅留证。</p>',btn('查看设备',"go('devices')",'MonitorCheck'))
}
function changeSite(i){
 if(i===siteId)return closeLayer()
 persist()
 location.href=location.pathname+'?site='+i+'#'+page
}
function profile(){
 modal('当前成员',pair('姓名',user)+pair('身份','管理员')+pair('项目',site.name)+pair('演示权限','现场收货、结算、模板维护')+'<p class="hint">审批时可模拟切换到指定成员。</p>',btn('原型说明','help()','CircleHelp'))
}
function resetDemo(){modal('重置本项目演示','<p>重置将清除本项目在此浏览器里的模拟单据、自定义组件、草稿与发布版本，并恢复初始样例。其他项目不变。</p>',cancel()+confirmBtn('重置演示','resetProject()'))}
const jobRef=j=>h(j.plate||id(j))
const jobTitle=j=>j.plate?title(j.key):h(j.policy.name)
const plate=j=>j.plate?`<span class="plate">${jobRef(j)}</span>`:tag(id(j),'gray')
function jobHead(j){
 return `<div class="jobHead row between"><div class="row">${plate(j)}<h2>${jobTitle(j)}</h2>${done(j)?status(j):''}</div>${btn('单据详情','trace('+j.id+')','','quiet','ChevronRight')}</div>`
}
function camera(key,back,label,at){
 return `<button class="camera ${key} ${back?'rear':''}" onclick="zoomCamera('${key}',${back},'${at||''}')" aria-label="放大${label}"><span class="photo"></span><span class="camLabel"><i class="dot"></i>${label}</span><span class="stamp">${day} <span class="${at?'':'clock'}">${at||clock()}</span></span><span class="expand">${ico('Maximize2',15)}</span></button>`
}
function live(j,at='',one=false){
 return '<div class="feeds '+(one?'one':'')+'">'+camera(j.key,false,'车头全景',at)+(one?'':camera(j.key,true,'车尾全景',at))+'</div>'
}
function zoomCamera(key,back,at){
 modal((back?'车尾':'车头')+'全景 · 模拟画面',`<div class="camera zoom ${key} ${back?'rear':''}"><span class="photo"></span><span class="stamp">${day} ${at||clock()}</span></div>`,btn('切换视角',`zoomCamera('${key}',${!back},'${at}')`,'ArrowLeftRight')+btn('关闭','closeLayer()','','primary'),true)
}
function graph(){
 const line='M0 60 L7 59 13 60 19 59 24 56 29 46 34 51 39 46 45 48 51 31 57 36 64 23 70 31 77 27 84 30 90 18 97 24 104 26 110 21 116 24 123 19 130 22 137 20 144 22 151 21 158 23 166 21 172 21 180 21 189 22 198 21 207 21 216 21 224 21 234 21 244 21 252 21 261 21 271 21 282 21 292 21 303 21 312 21 323 21 333 21 342 21 352 21 366 21'
 return `<div class="graph"><svg viewBox="0 0 372 70" preserveAspectRatio="none">
 <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4185ff" stop-opacity=".23"/><stop offset="1" stop-color="#4185ff" stop-opacity="0"/></linearGradient></defs>
 <path d="M0 6H366 M0 26H366 M0 46H366 M0 66H366" stroke="#dce7ff" stroke-dasharray="3 3"/>
 <path d="${line} V70 H0Z" fill="url(#fill)"/><path d="${line}" stroke="#3174ff" fill="none" vector-effect="non-scaling-stroke" stroke-width="2.1" stroke-linejoin="round"/>
 <circle cx="366" cy="21" r="6" fill="#3779ff" opacity=".2"/><circle cx="366" cy="21" r="3.2" fill="#2766f8"/></svg>
 <div class="between row"><span>30 秒前</span><span>当前</span></div></div>`
}
function meter(j){
 const o=readingSource(j.policy),v=o[here(j).kind]
 return `<div class="meter"><div><div class="row meterTitle">${ico('Gauge',18)}实时重量 ${tag('已稳定 '+opValue(here(j),'stable')+' 秒','green',true)}</div>
 <div class="reading">${n(v,0)}<small>kg</small></div></div>${graph()}</div>`
}
function info(j){
 if(!j.plate)return `<section class="card info workInfo">${boxHead('作业信息',iconBtn('History','作业历史','trace('+j.id+')'))}
 <div class="infoList">${pair('作业单号',link(id(j),'trace('+j.id+')'))}${pair('业务模板',h(j.policy.name)+' V'+j.policy.v)}${pair('所属项目',site.name)}${pair('发起人',user)}${pair('发起时间',j.at)}${pair('当前状态',status(j))}
 ${j.gross?pair('毛重',kg(j.gross)):''}${j.tare?pair('皮重',kg(j.tare)):''}</div></section>`
 const o=orders[j.key]
 return `<section class="card info">${boxHead('收货信息',iconBtn('History','作业记录','trace('+j.id+')'))}
 <div class="infoList">${pair('收发单号',link(id(j),'trace('+j.id+')'))}${pair('供应商',o.vendor)}${pair(j.key==='mix'?'浇筑部位':'使用部位',o.note)}${pair('送货单号','DH-1217-'+j.id)}${pair('送货量','<b>'+qty(j.key,j.ship)+'</b>')}${j.gross?pair('毛重',kg(j.gross)):pair('进场时间',j.at)}${j.tare?pair('皮重',kg(j.tare)):''}${pair('业务模板',h(j.policy.name)+' V'+j.policy.v)}</div>
 <div class="quota">${boxHead('收货额度',link(o.code,`orderDetail('${j.key}')`,'ArrowUpRight'))}${quotaBlock(j.key)}</div></section>`
}
function quotaBlock(key){
 const q=quota(key),o=orders[key], percent=v=>Math.min(100,Math.max(0,v/q.total*100))
 return `<div class="quotaBody"><div class="row between quotaTop"><span>剩余可收</span><strong>${n(Math.max(q.left,0),o.precision)} <small>${o.unit}</small></strong></div>
 <div class="bar"><b style="width:${percent(q.used)}%"></b><b style="width:${percent(q.held)}%"></b></div>
 <div class="legend">${pair('<i></i>已收',qty(key,q.used))}${pair('<i></i>已预留',qty(key,q.held))}${pair('<i></i>订单总量',qty(key,q.total))}</div></div>`
}
function switchMode(v){focused=v;render()}
function pickup(num){current=find(num);go('work')}
function chooseJob(){
 modal('切换作业',jobs.map(j=>`<button class="pick" onclick="pickup(${j.id})"><b>${jobRef(j)}</b><span>${jobTitle(j)}</span>${status(j)}</button>`).join(''))
}
function capture(){
 const j=current
 j.images.unshift({label:'手动抓拍',at:clock()});audit(j,'手动抓拍 · 车头和车尾')
 persist()
 modal('抓拍已留存',live(j,clock())+'<p class="hint">两张模拟抓拍图已关联到 '+id(j)+'。</p>',link('查看留证','trace('+j.id+')')+confirmBtn('继续作业','closeLayer()'),true)
}
const category=j=>issue(j)?'pending':done(j)?'done':'active'
const filters={all:'全部',active:'作业中',pending:'待处理',done:'已完成'}
function tableCard(){
 return `<section class="card tableCard"><div class="row between tableHead"><div class="row"><h3>${page==='jobs'?'全部单据':'今日作业'}</h3><div class="tabs">${Object.entries(filters).filter(([k])=>k!=='all'||page==='jobs').map(([k,t])=>`<button class="${tab===k?'picked':''}" onclick="tab='${k}';render()">${t}<span>${jobs.filter(j=>k==='all'||category(j)===k).length}</span></button>`).join('')}</div></div>
 <div class="row"><label class="search">${ico('Search',16)}<input aria-label="搜索模板、车牌或单号" value="${h(query)}" oninput="query=this.value;$('records').innerHTML=jobRows()" placeholder="搜索模板、车牌或单号"></label>
 <button class="btn filter ${typeFilter!=='all'?'chosen':''}" onclick="filterTypes()">${ico('ListFilter',16)}${typeFilter==='all'?'筛选':orders[typeFilter]?.name||'无物资'}</button></div></div>
 <div id="records">${jobRows()}</div></section>`
}
function filterTypes(){modal('物资筛选',[['all','全部作业'],['none','未关联物资'],['mix',title('mix')],['steel',title('steel')]].map(([k,s])=>`<button class="pick" onclick="typeFilter='${k}';closeLayer();render()">${s}${k===typeFilter?ico('Check'):''}</button>`).join(''))}
function table(headers,rows){return rows.length?`<div class="scroll"><table><thead><tr>${headers.map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>{let column=0;return row.replaceAll('<td>',()=>'<td data-title="'+headers[column++]+'">')}).join('')}</tbody></table></div>`:empty('暂无匹配记录')}
function jobRows(){
 const search=s=>s.replaceAll('·','').trim().toUpperCase()
 const visible=jobs.filter(j=>(tab==='all'||category(j)===tab)&&(typeFilter==='all'||(j.key||'none')===typeFilter)&&search([j.plate,id(j),j.policy.name,j.ship?'DH-1217-'+j.id:''].join(' ')).includes(search(query)))
 return table(['作业单号','业务模板','作业信息','发起时间','当前状态','操作'],visible.map(j=>{
  const open=page==='work'&&j===current
  const detail=j.plate?jobRef(j)+' · '+qty(j.key,j.ship):user+' · '+(j.index<j.policy.nodes.length?j.index+1:j.index)+' / '+j.policy.nodes.length+' 步'
  return `<tr class="${open?'current':''}"><td><b>${id(j)}</b></td><td>${h(j.policy.name)} V${j.policy.v}</td><td>${detail}</td><td>${j.at}</td><td>${status(j)}</td><td>${open||done(j)?link('查看详情','trace('+j.id+')'):link(issue(j)?'查看审批':'继续作业','pickup('+j.id+')')}</td></tr>`
 }))
}
function render(){
 const editingStudio=page==='studio'&&document.querySelector('.studio')
 const scroll=editingStudio?[...document.querySelectorAll('.lib,.assetScroll,.scrollPane,.inspector')].map(e=>[e.className,e.scrollLeft,e.scrollTop]):[]
 const sameView=editingStudio&&editingStudio.classList.contains(view+'View')
 const content=page==='work'?workplace():page==='jobs'?intro('作业单据',confirmBtn('发起作业','newJob()','Plus'))+tableCard():({orders:orderPage,requests:requestPage,bills:billPage,templates:templatePage,studio:studioPage,plugins:pluginPage,devices:devicePage})[page]()
 app.innerHTML=shell(content)
 if(page==='studio'){
   layoutStudio()
   if(sameView)for(const [name,x,y] of scroll)document.querySelector('.'+name)?.scrollTo(x,y)
 }
 if(page==='work'){
   if(here(current)?.kind==='entry'&&!issue(current))initEntry($('siteTask'),current.policy)
   const node=document.querySelector(done(current)?'.workspace .step:last-child':'.workspace .step.now')
   if(node&&node.parentElement.scrollWidth>node.parentElement.clientWidth){
     const parent=node.parentElement
     parent.scrollLeft=node.offsetLeft-parent.offsetLeft-parent.clientWidth/2+node.clientWidth/2
   }
 }
 persist()
}
function receiveFor(key){
 const k=Object.keys(catalog).find(id=>latest(id)?.key===key&&stage(latest(id),'entry'))
 if(!k)return modal('暂无关联模板','请先发布包含进场登记、并绑定该订单的模板。',cancel()+confirmBtn('业务模板',"go('templates')"))
 newJob(k)
}
function orderPage(){
 return intro('供货依据',tag('订单只读同步','gray'))+`<div class="twoCols">${Object.keys(orders).map(k=>`<article class="card pad">${boxHead(title(k),tag('执行中','green',true))}<p class="hint">${orders[k].vendor}　·　${orders[k].code}</p>${quotaBlock(k)}<div class="dialogFoot">${link('订单详情',`orderDetail('${k}')`)}${confirmBtn('新建收货',`receiveFor('${k}')`,'Plus')}</div></article>`).join('')}</div>`
}
function orderDetail(k){
 const o=orders[k]
 modal('供货依据 · 只读',pair('上游订单',o.code)+pair('供应商',o.vendor)+pair('物资',title(k))+pair('含税单价',money(o.price)+' / '+o.unit)+quotaBlock(k)+'<div class="divider"></div>'+boxHead('本日关联单据')+jobs.filter(j=>j.key===k&&j.ship).map(j=>pair(link(id(j),'trace('+j.id+')'),h(j.plate)+'　'+(j.unreserved||done(j)&&j.final==null?'未占额度':qty(k,j.final??j.ship)))).join('')+'<p class="hint">此前累计已收 '+qty(k,o.base)+'。额度记录仅用于收货控制。</p>',confirmBtn('新建收货',`receiveFor('${k}')`,'Plus'))
}
function report(reason){
 const j=current
 const fixed=reason||issue(j)?.kind||(mismatch(j)?'数量超差':'')
 const list=fixed?[[fixed,fixed]]:[['设备告警','设备告警'],['单据信息异常','单据信息异常'],['现场复核','现场复核']]
 const text=issue(j)?.reason||(fixed==='数量超差'?'按实测值计算，偏差 '+n(diff(j))+'%，申请按 '+qty(j.key,count(j))+' 收货。':fixed==='额度不足'?'本次确定量超出剩余额度，申请继续收货。':'现场已复核车牌和随车单据，申请继续作业。')
 modal('异常申请',`<div class="row">${plate(j)}<b>${h(here(j).name)}</b></div>
 ${field('异常类型','<select id="caseType" onchange="reportCopy()">'+choices(list,fixed)+'</select>')}
 ${field('情况说明','<textarea maxlength="350" id="reason" required>'+h(text)+'</textarea>')}
 ${j.plate||j.images.length?boxHead('关联证据',tag('模拟抓拍','gray'))+live(j,clock()):recordedFields(j)}
 <div id="handler"></div>`,cancel()+confirmBtn('提交申请','submitIssue()','Send'))
 reportCopy()
}
function reportCopy(){
 const only=alarmMode(current)==='record'&&$('caseType').value==='设备告警'
 $('handler').innerHTML=only?'<p class="hint">本单模板规定设备告警只留证，不中断作业。</p>':pair('指定审批人',approverFor(current))+'<p class="hint">提交后暂停当前环节。审批通过后继续办理。</p>'
 layer.querySelector('.dialogFoot .primary').lastChild.textContent=only?'记录告警':'提交申请'
}
function submitIssue(){
 const reason=$('reason').value.trim(),kind=$('caseType').value,j=current
 if(!reason){$('reason').value='';return $('reason').reportValidity()}
 const old=issue(j)
 if(old&&old.state==='驳回')old.resubmitted=true
 if(j.plate||j.images.length)j.images.unshift({label:kind,at:clock()})
 if(alarmMode(j)==='record'&&kind==='设备告警'){
   audit(j,'设备告警仅留证 · '+reason);closeLayer();render();return toast('告警已记录，可继续作业')
 }
 const request=addRequest(j,kind,reason,clock(),!!old?.resume);closeLayer();tab='pending';render();toast('已提交给'+request.who+'审批')
}
function requestPage(){
 const arr=requests.filter(r=>(r.state==='待审批')===(mode==='pending'))
 return intro('作业审批',seg([['pending','待审批 '+pending(),"mode='pending';render()"],['history','已处理',"mode='history';render()"]],mode))+
 '<section class="card tableCard">'+table(['车牌或单号','申请类型','申请环节','申请时间','审批人','状态','操作'],arr.map(r=>`<tr><td><b>${jobRef(find(r.job))}</b></td><td>${r.kind}</td><td>${h(r.stage)}</td><td>${r.at}</td><td>${r.who}</td><td>${tag(r.state,r.state==='通过'?'green':'orange',true)}</td><td>${link(r.state==='待审批'?'去审批':'查看详情','review('+r.id+')')}</td></tr>`))+'</section>'
}
function review(rid){
 const r=requests.find(a=>a.id===rid),j=find(r.job),pending=r.state==='待审批'
 modal(r.kind+' · '+r.state,`<div class="row">${plate(j)}<b>${jobTitle(j)}</b></div>
 ${pair('关联单据',link(id(j),'trace('+j.id+')'))}${pair('申请人',user+' · '+r.at)}${pair('申请环节',h(r.stage))}
 <p class="soft">${h(r.reason)}</p>${recordedFields(j)}${j.plate||j.images.length?live(j,r.at):''}
 ${pending?field('审批意见','<textarea id="comment" maxlength="200" placeholder="驳回时请说明原因"></textarea>')+'<div class="hint">模拟以指定成员 '+r.who+' 的身份审批。通过后，现场人员可以继续操作。</div>':pair('审批人',r.who)+pair('审批意见',h(r.comment||'无'))}`,pending?btn('驳回','decide('+rid+',false)','','reject')+confirmBtn('审批通过','decide('+rid+',true)','Check'):confirmBtn('查看单据','trace('+j.id+')'))
}
function decide(rid,ok){
 const r=requests.find(a=>a.id===rid),j=find(r.job)
 if(r.state!=='待审批')return
 const comment=$('comment').value.trim()
 if(!ok&&!comment){$('comment').value='';$('comment').required=true;return $('comment').reportValidity()}
 r.state=ok?'通过':'驳回';r.comment=comment
 if(ok&&r.kind==='额度不足'){j.unreserved=false;j.overridden=true}
 audit(j,r.kind+'审批'+r.state+(comment?' · '+comment:''),r.who)
 if(ok&&r.resume)nextNode(j)
 else if(ok&&r.kind==='额度不足')enterNode(j)
 pickup(j.id);toast(!ok?'已驳回，等待现场重新申请':done(j)?'审批通过，作业已完成':'审批通过，已恢复作业')
}
const eligible=()=>jobs.filter(j=>done(j)&&j.final!=null&&!billOf(j))
const billNum=b=>'JS-2612-00'+b.id
const billTotal=b=>Number((b.amount*b.unitPrice).toFixed(2))
function billPage(){
 const list=bills.map(b=>`<tr><td>${link(billNum(b),'billDetail('+b.id+')')}</td><td>${orders[b.key].vendor}</td><td>${qty(b.key,b.amount)}</td><td>${money(billTotal(b))}</td><td>${tag(b.status,b.status==='草稿'?'blue':'green')}</td><td>${link('查看草稿','billDetail('+b.id+')')}</td></tr>`)
 return intro('供应商对账',tag('2026 年 12 月 · 供应商结算','gray'))+
 `<div class="card tableCard"><div class="cardTitle">${boxHead('本期结算草稿')}</div>${list.length?table(['草稿编号','供应商','确定量合计','结算金额','状态','操作'],list):empty('本期暂无草稿，请从下方已收货单据生成')}</div>
 <div class="card tableCard spacer"><div class="cardTitle">${boxHead('待结算收发单',tag('数量已锁定','gray'))}</div>
 ${table(['收发单号','物资','车牌号','供货依据','确定量','操作'],eligible().map(j=>`<tr><td>${link(id(j),'trace('+j.id+')')}</td><td>${title(j.key)}</td><td>${h(j.plate)}</td><td>${orders[j.key].code}</td><td>${qty(j.key,j.final)}</td><td>${link('生成草稿','prepareBill('+j.id+')')}</td></tr>`))}</div>`
}
function prepareBill(num){
 const j=find(num),o=orders[j.key],others=eligible().filter(a=>a.key===j.key)
 if(billOf(j))return billDetail(billOf(j).id)
 if(!others.includes(j))return toast('仅已完成且锁定数量的作业可结算')
 modal('生成结算草稿',pair('供应商',o.vendor)+pair('结算周期','2026 年 12 月')+pair('供货依据',o.code)+pair('订单单价',money(o.price)+' / '+o.unit)+
 '<p class="hint">可合并同一项目、同一订单的已收货单据。结算数量取自确定量。</p>'+
 others.map(a=>`<label class="pick"><input type="checkbox" name="billInput" value="${a.id}" ${a===j?'checked disabled':''} onchange="recalc()"><span>${id(a)}　${h(a.plate)}</span><b>${qty(a.key,a.final)}</b></label>`).join('')+'<div id="sum"></div>',cancel()+confirmBtn('生成草稿','makeBill()','ReceiptText'))
 recalc()
}
const selectedItems=()=>Array.from(layer.querySelectorAll('input[name=billInput]:checked'),el=>find(el.value))
function recalc(){
 const items=selectedItems(),k=items[0].key,amount=items.reduce((a,j)=>a+j.final,0)
 $('sum').innerHTML=pair('确定量合计',qty(k,amount))+pair('草稿金额','<b>'+money(amount*orders[k].price)+'</b>')
 return {ids:items.map(j=>j.id),key:k,amount,unitPrice:orders[k].price}
}
function makeBill(){
 const b={...recalc(),id:bills.length+1,status:'草稿'}
 bills.unshift(b)
 b.ids.forEach(num=>audit(find(num),'生成结算草稿 '+billNum(b)))
 go('bills');billDetail(b.id)
}
function billDetail(num){
 const b=bills.find(a=>a.id===num),o=orders[b.key]
 const next=b.status==='草稿'?confirmBtn('提交内部审核','billAction('+num+')','Send'):b.status==='审核中'?confirmBtn('模拟内部审核','billAction('+num+')','ClipboardCheck'):btn('导出草稿','exportBill('+num+')','Download','primary')
 const external=b.status==='已导出'?btn('模拟财务回填','billAction('+num+')','Database'):''
 modal('结算草稿 · '+billNum(b),`<div class="row between"><h3>${o.vendor}</h3>${tag(b.status,'blue',true)}</div>
 <p class="sub">2026 年 12 月　·　${site.name}　·　${o.code}</p>
 <div class="billSum">${pair('确定量合计',qty(b.key,b.amount))}${pair('合同单价',money(b.unitPrice))}${pair('草稿金额',money(billTotal(b)))}</div>
 ${table(['收发单号','车牌号','确定量','金额'],b.ids.map(num=>{const j=find(num);return `<tr><td>${link(id(j),'trace('+num+')')}</td><td>${h(j.plate)}</td><td>${qty(j.key,j.final)}</td><td>${money(j.final*b.unitPrice)}</td></tr>`}))}
 <p class="hint">${ico('LockKeyhole',14)} 数量锁定。点击收发单号可查看称重记录、证据与计算规则。</p>
 ${b.verdict?pair('外部财务定案金额 · 只读',money(b.verdict)):''}`,external+next,true)
}
function billAction(num){
 const b=bills.find(a=>a.id===num)
 if(b.status==='草稿'){b.status='审核中';render();return billDetail(num)}
 const approve=b.status==='审核中'
 modal(approve?'内部审核':'外部财务结果回填',pair('草稿编号',billNum(b))+pair('草稿金额',money(billTotal(b)))+'<p class="hint">'+(approve?'模拟指定成员陈璐审核。内部审核通过后可导出草稿，最终结算由外部财务系统决定。':'模拟从财务系统接收同额定案结果。本次操作不会连接真实财务系统。')+'</p>',approve?btn('驳回草稿','setBill('+num+',0)'):cancel(),false)
 layer.querySelector('.dialogFoot').insertAdjacentHTML('beforeend',confirmBtn(approve?'审核通过':'模拟回填','setBill('+num+','+(approve?1:2)+')'))
}
function setBill(num,step){
 const b=bills.find(a=>a.id===num)
 b.status=['草稿','审核通过','已定案'][step]
 if(step===2)b.verdict=billTotal(b)
 b.ids.forEach(i=>audit(find(i),'结算草稿 · '+b.status,step===2?'外部财务':'陈璐'))
 render();billDetail(num)
}
function exportBill(num){
 const b=bills.find(a=>a.id===num),o=orders[b.key]
 const csv=['演示草稿,供应商,订单,收发单号,车牌号,确定量,单位,含税单价,金额',...b.ids.map(i=>{
  const j=find(i);return [billNum(b),o.vendor,o.code,id(j),j.plate,j.final,o.unit,b.unitPrice,(j.final*b.unitPrice).toFixed(2)].join(',')
 })].join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='Libra-演示-'+billNum(b)+'.csv';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 if(b.status==='审核通过')b.status='已导出'
 render();billDetail(num)
}
function devicePage(){
 const devices=[['地磅',site.terminal,here(current)&&isWeight(here(current))?kg(readingSource(current.policy)[here(current).kind]):'等待上磅'],['车牌识别','LPR-01',h(current.plate||'等待识别')],['车头相机','CAM-01','在线'],['车尾相机','CAM-02','在线']]
 return intro('设备管理',tag('模拟网关在线','green',true))+`<div class="card pad">${boxHead(site.gate,link('现场工作台',"go('work')",'ArrowRight'))}<p class="sub">现场网关 GW-01　·　当前单据 ${id(current)}</p>${live(current)}</div><div class="card tableCard spacer">${table(['设备','编号','最新观测','连接状态'],devices.map(([a,b,c])=>`<tr><td>${a}</td><td>${b}</td><td>${c}</td><td>${tag('在线','green',true)}</td></tr>`))}</div>`
}
