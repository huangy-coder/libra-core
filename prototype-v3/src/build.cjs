const fs = require('fs');
const vm = require('node:vm');

process.chdir(__dirname);
const read = name => fs.readFileSync(name, 'utf8');

const icons = JSON.parse(read('icons.json'));
const camerasB64 = fs.readFileSync('cameras.png').toString('base64');
const css = read('style.css');
const scriptFiles = ['data.js', 'engine.js', 'editors.js', 'operations.js', 'app.js'];
const scripts = scriptFiles
  .map(f => `\n/* ===== ${f} ===== */\n` + read(f))
  .join('\n');

// Validate JavaScript syntax at build time (inspired by V1)
const fullScript = `const icons = ${JSON.stringify(icons)};\n${scripts}`;
new vm.Script(fullScript, { filename: 'libra-v3-bundle.js' });

// Verify every icon referenced via ico('Name') exists in icons.json
const missingIcons = new Set();
for (const m of scripts.matchAll(/\bico\(\s*'([A-Za-z0-9]+)'/g)) {
  if (!icons[m[1]]) missingIcons.add(m[1]);
}
if (missingIcons.size) {
  console.warn('WARNING: Missing icon names:', [...missingIcons].join(', '));
}

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Libra · 工程现场插件化作业平台</title>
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
${fullScript}
  </script>
</body>
</html>`;

fs.writeFileSync('../index.html', html);
console.log(`Built ../index.html (${(html.length / 1024).toFixed(1)} KB, ${Object.keys(icons).length} icons, syntax OK)`);
