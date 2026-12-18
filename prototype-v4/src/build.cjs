const fs = require('fs');
const path = require('path');
const vm = require('vm');

const srcDir = __dirname;
const outFile = path.resolve(srcDir, '../index.html');

const iconsJson = fs.readFileSync(path.join(srcDir, 'icons.json'), 'utf8');
const iconsObj = JSON.parse(iconsJson);
const camerasB64 = fs.readFileSync(path.join(srcDir, 'cameras.png')).toString('base64');

const css = [
  fs.readFileSync(path.join(srcDir, 'style.css'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'studio.css'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'studio-amis.css'), 'utf8')
].join('\n\n');

const jsParts = [
  fs.readFileSync(path.join(srcDir, 'studio-data.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'bridge.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'studio-context.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'studio-engine.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'studio-amis.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'studio-editors.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'data.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'clerk.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'admin.js'), 'utf8'),
  fs.readFileSync(path.join(srcDir, 'app.js'), 'utf8')
];
const js = jsParts.join('\n\n');

// Check JS syntax strictly before emitting HTML
new vm.Script(js, { filename: 'libra-v4-full-bundle.js' });

// Verify every referenced icon exists in icons.json
const missingIcons = new Set();
for (const m of js.matchAll(/ico\('([A-Za-z0-9]+)'/g)) {
  if (!iconsObj[m[1]]) missingIcons.add(m[1]);
}
for (const m of js.matchAll(/icon:\s*'([A-Za-z0-9]+)'/g)) {
  if (!iconsObj[m[1]]) missingIcons.add(m[1]);
}
if (missingIcons.size) {
  console.error('Missing icons in icons.json:', [...missingIcons].join(', '));
  process.exit(1);
}

const camCss = `.camTile .photo,.camera .photo{background-image:url(data:image/png;base64,${camerasB64})}`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Libra 建筑材料计量与收货平台</title>
<style>
${css}
${camCss}
</style>
</head>
<body>
<div id="app"></div>
<dialog id="layer"></dialog>
<div id="toast" role="status" aria-live="polite"></div>
<script>
window.ICONS = ${iconsJson};
const icons = window.ICONS;
${js}
</script>
</body>
</html>`;

fs.writeFileSync(outFile, html, 'utf8');
console.log(`Built prototype-v4/index.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB, syntax OK, 0 missing icons)`);
