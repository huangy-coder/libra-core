const fs = require('fs')
const path = require('path')
process.chdir(__dirname)
const {icons} = require('lucide')
const read = name => fs.readFileSync(name,'utf8')
const body=['model','app','runtime','studio','editors'].map(name=>read(name+'.js')).join('\n')+'\nboot()'
const names=Object.keys(icons).filter(name=>body.includes("'"+name+"'"))
const svg = {}
for (const name of names) {
 svg[name] = icons[name].map(([el,props])=>'<'+el+' '+Object.entries(props).filter(([k])=>k!=="key").map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
}
const license=read(path.join(path.dirname(require.resolve('lucide')), '../../LICENSE'))
new (require('node:vm').Script)(body)
const html=`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Libra · 工程现场作业平台</title>
<style>.photo{background-image:url(data:image/png;base64,${fs.readFileSync("cameras.png").toString("base64")})}
${read('style.css')}\n${read('studio.css')}</style></head>
<body><div id="app"></div><dialog id="layer" aria-label="业务详情"></dialog><div id="toast" role="status"></div>
<!-- ${license} -->
<script>const icons = ${JSON.stringify(svg)}
${body}</script></body></html>`
fs.writeFileSync('../index.html',html)
