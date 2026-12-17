const fs = require('fs');
const path = require('path');

process.chdir(__dirname);
const read = name => fs.readFileSync(name, 'utf8');

const icons = read('icons.json');
const camerasB64 = fs.readFileSync('cameras.png').toString('base64');
const css = read('style.css');
const scripts = ['data.js', 'engine.js', 'editors.js', 'operations.js', 'app.js']
  .map(f => `\n/* ===== ${f} ===== */\n` + read(f))
  .join('\n');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Libra · 建设工程现场插件化作业流程平台（完整交互原型）</title>
  <style>
.photo{background-image:url(data:image/png;base64,${camerasB64})}
${css}
  </style>
</head>
<body>
  <div id="app"></div>
  <dialog id="layer" aria-label="业务详情"></dialog>
  <div id="toast" role="status"></div>
  <script>
const icons = ${icons};
${scripts}
  </script>
</body>
</html>`;

fs.writeFileSync('../index.html', html);
console.log('Built ../index.html (' + (html.length / 1024).toFixed(1) + ' KB)');
