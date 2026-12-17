const {chromium}=require('playwright')
const path=require('path')
const url=require('url').pathToFileURL(path.resolve(__dirname,'../index.html')).href+'#work'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await browser.newPage({viewport:{width:1440,height:960},locale:'zh-CN'})
  p.setDefaultTimeout(2500)
  p.on('pageerror',e=>console.log('ERROR',e.message))
  const click=t=>p.getByText(t,{exact:true}).filter({visible:true}).last().click()
  await p.goto(url)
  await click('确认毛重')
  await p.check('#unload')
  for(const t of ['分步模式','磅房模式']){
    await click(t)
    await click('单据详情')
    console.log(t,await p.locator('.dialogTitle').innerText(),await p.locator('dialog .pair').filter({hasText:'进场毛重'}).innerText())
    await p.keyboard.press('Escape')
    console.log(t,await p.locator('#app .plate').innerText(),await p.locator('.inspection').innerText(),await p.locator('#unload').isChecked())
  }
  await click('确认验收')
  await p.reload()
  const screens=[320,360,375,390,412,720,721,768,960,961,1024,1152,1280,1366,1440,1920]
  for(const page of ['现场工作台','作业单据','供货依据','作业审批','业务模板','模板设计器','供应商对账','插件中心','设备管理']){
    await p.setViewportSize({width:1440,height:960})
    await p.locator('nav').getByText(page).click()
    if(page==='模板设计器'){
      await p.getByLabel('模板名称').fill('现场巡检')
      await click('进入设计器')
    }
    const result=[]
    for(const w of screens){
      await p.setViewportSize({width:w,height:850})
      const areas=await p.evaluate(()=>Array.from(document.querySelectorAll('body,header,main,.jobHead,.action,.steps,.pageHead,.meter,.designBar,.panes,.tableHead')).filter(a=>a.clientWidth&&a.scrollWidth>a.clientWidth+1).map(a=>a.className||a.tagName))
      if(areas.length)result.push([w,areas.join('/')])
    }
    console.log(page,'overflow',JSON.stringify(result))
  }
  console.log('sampled widths',screens)
 }finally{await browser.close()}
})()
