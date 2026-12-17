const {chromium}=require('playwright')
const path=require('path')
const url=require('url').pathToFileURL(path.resolve(__dirname,'../index.html')).href+'#work'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:960},locale:'zh-CN'})
 p.setDefaultTimeout(2800)
 p.on('pageerror',e=>console.log('ERROR',e.message))
 const click=(t)=>p.getByText(t,{exact:true}).filter({visible:true}).last().click()
 const snap=async name=>{await p.waitForTimeout(300);await p.screenshot({path:__dirname+'/'+name+'.png'});console.log(name,await p.locator('h1').innerText(),await p.evaluate(()=>[innerWidth,document.body.scrollWidth]))}
 await p.goto(url)
 await snap('desk')
 await click('分步模式');await snap('focus')
 await click('磅房模式')
 await p.setViewportSize({width:1280,height:800});await snap('compact')
 await p.setViewportSize({width:390,height:844});await snap('mobile')
 } finally {await browser.close()}
})()
