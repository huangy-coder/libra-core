const {chromium}=require('playwright')
const path=require('path')
const url=require('url').pathToFileURL(path.resolve(__dirname,'../index.html')).href+'#work'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const p=await browser.newPage({viewport:{width:1440,height:960},locale:'zh-CN'})
 p.setDefaultTimeout(2800)
 p.on('pageerror',e=>console.log('ERROR',e.message))
 const click=(t,scope='body')=>p.locator(scope).getByText(t,{exact:true}).filter({visible:true}).last().click()
 const modal=t=>click(t,'dialog')
 const snap=async(name,ms=300)=>{await p.waitForTimeout(ms);await p.screenshot({path:__dirname+'/'+name+'.png'});console.log(name,await p.locator('h1').innerText(),await p.evaluate(()=>[innerWidth,document.body.scrollWidth]))}
 const show=async text=>console.log((await p.locator(text).innerText()).replaceAll('\n',' · ').substring(0,240))
 const fresh=async()=>{await p.setViewportSize({width:1440,height:960});await p.goto(url);await p.evaluate(()=>localStorage.removeItem('libra-studio-1-0'));await p.reload()}
 const run=async(name,flow)=>{
   try {console.log('▶',name);await fresh();await flow()}
   catch(e){await snap('err-'+name);console.log(e.message.substring(0,350));process.exitCode=1}
 }
 try{
 await run('main',async()=>{
   await click('确认毛重');await click('确认验收');await show('#toast')
   await p.check('#unload');await click('确认验收');await show('.reading')
   await click('确认皮重');await show('.calc');await snap('quantity',3000)
   await click('确认收货');await modal('确认并锁定')
   await click('生成结算草稿');await modal('生成草稿');await show('dialog');await snap('bill')
   await modal('SF-261217-1048');await show('.timeline');await snap('evidence');await modal('查看结算草稿')
   await modal('提交内部审核');await modal('模拟内部审核');await modal('审核通过')
   const [dl]=await Promise.all([p.waitForEvent('download'),modal('导出草稿')]);console.log(dl.suggestedFilename(),require('fs').readFileSync(await dl.path(),'utf8'))
   await modal('模拟财务回填');await modal('模拟回填');await show('dialog')
 })
 await run('exception',async()=>{
   await click('异常申请');await modal('提交申请');await show('.taskNotice')
   await click('模拟审批');await snap('approval');await p.fill('#comment','重新核对车牌');await modal('驳回')
   await click('重新申请');await modal('提交申请');await click('模拟审批');await modal('审批通过')
   await click('确认毛重');await show('.inspection')
   await click('作业审批','nav');await click('已处理');await show('tbody')
 })
 await run('blank',async()=>{
   for(const row of await require('./blank-run.cjs')(p))console.log(row)
 })
 await run('template',async()=>{
   const studioRun=require('./studio-run.cjs')
   for(const row of await studioRun(p))console.log(row)
 })
 await run('steel',async()=>{
   await click('新建收货');await p.locator('#kind').selectOption('steel')
   await modal('登记进场');await click('分步模式');await snap('steel',2900)
   await click('确认毛重');await p.check('#unload');await click('确认验收');await click('确认皮重');await show('.calc')
   await click('确认收货');await modal('确认并锁定');await click('生成结算草稿');await p.locator('[name=billInput]:enabled').check();await modal('生成草稿');await show('dialog')
 })
 await run('quota',async()=>{
   await click('供货依据','nav');await click('订单详情');await modal('新建收货');await p.fill('#amount','350');await show('#limit')
   await modal('登记进场');await show('.taskNotice');await click('模拟审批');await modal('审批通过')
   await click('抓拍留证');await modal('查看留证');await show('.timeline')
   await modal('关闭');await click('设备管理','nav');await show('tbody')
 })
 await run('mobile',async()=>{
   await p.setViewportSize({width:390,height:844})
   await click('确认毛重');await p.check('#unload');await click('确认验收');await click('确认皮重');await snap('mobile-quantity')
   await click('确认收货');await modal('确认并锁定');await click('生成结算草稿');await modal('生成草稿');await snap('mobile-bill')
   await p.keyboard.press('Escape')
   await p.getByLabel('展开或收起导航').click();await click('业务模板','nav');await click('新建模板');await p.fill('#packageName','现场巡检');await modal('进入设计器');await snap('mobile-template')
 })
 }finally{await browser.close()}
})()
