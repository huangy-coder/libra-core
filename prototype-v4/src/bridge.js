// Libra V4 — Unified Helper Bridge for V3 3-Engine Studio (Flowable + LiteFlow + AMIS) & V4 Domain App

const $ = id => document.getElementById(id);
const TODAY = DAY;

const h = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const fmt = (n, d = 2) => Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtNum = (v, d = 2) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtKg = n => Number(n || 0).toLocaleString('zh-CN') + ' kg';
const fmtQty = (key, v) => {
  const o = typeof getOrderOrDefault === 'function' ? getOrderOrDefault(key) : { precision: 2, unit: 't' };
  return fmtNum(v, o.precision ?? 2) + ' ' + (o.unit || 't');
};
const fmtMoney = n => '¥ ' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const clockNow = () => {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':');
};

const ico = (name, size = 16, cls = '') => {
  const body = (window.ICONS && window.ICONS[name]) || '';
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
};

// Studio UI helper primitives expected by v3 engine.js & editors.js
const btn = (text, act, icon = '', style = '', end = '') =>
  `<button type="button" class="btn ${style}" onclick="${act}">${icon ? ico(icon, 15) : ''}${text}${end ? ico(end, 15) : ''}</button>`;
const iconBtn = (icon, label, act) =>
  `<button type="button" title="${h(label)}" aria-label="${h(label)}" class="iconBtn" onclick="${act}">${ico(icon, 17)}</button>`;
const tag = (text, color = 'blue', dot = false) =>
  `<span class="sTag ${color}">${dot ? '<i class="dot"></i>' : ''}${text}</span>`;
const pair = (k, v) => `<div class="pair"><span>${k}</span><strong>${v}</strong></div>`;
const boxHead = (t, r = '') => `<div class="row between"><h3>${t}</h3>${r}</div>`;
const link = (s, act, end = '') => btn(s, act, '', 'link', end);
const field = (t, html) => `<label class="field"><span>${t}</span>${html}</label>`;
const seg = (arr, active) =>
  `<div class="seg">${arr.map(([k, s, fn, icon]) => btn(s, fn, icon || '', active === k ? 'on' : '')).join('')}</div>`;
const cancel = () => btn('取消', 'closeLayer()');
const confirmBtn = (s, fn, icon = '') => btn(s, fn, icon, 'primary');
const emptyBox = t => `<div class="empty">${ico('ClipboardCheck', 28)}<span>${t}</span></div>`;
const intro = (t, right = '', more = '') =>
  `<div class="studioPageHead"><div class="row wrap"><h1>${t}</h1>${more}</div><div class="row tools wrap">${right}</div></div>`;

function renderTable(headers, rows) {
  if (!rows.length) return emptyBox('暂无匹配记录');
  return `<div class="scroll"><table class="sTable"><thead><tr>${headers.map(t => '<th>' + t + '</th>').join('')}</tr></thead><tbody>${rows.map(row => {
    let col = 0;
    return row.replaceAll('<td>', () => `<td data-title="${headers[col++]}">`);
  }).join('')}</tbody></table></div>`;
}

// Unified Toast
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('open');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('open'), 2700);
}

// Unified Architectural Modal Dialog (#layer) serving both Studio & V4 App
function closeLayer() {
  const dlg = $('layer');
  if (!dlg) return;
  if (dlg.open) dlg.close();
  dlg.replaceChildren();
}
function closeModal() { closeLayer(); }

function modal(titleText, bodyHtml, footerHtml = '', wide = false) {
  const t = $('toast');
  if (t) t.classList.remove('open');
  const dlg = $('layer');
  if (!dlg) return;
  dlg.className = wide ? 'wide' : '';
  dlg.innerHTML = `<div class="mHead"><h3>${titleText}</h3><button type="button" class="mClose" onclick="closeLayer()" aria-label="关闭">${ico('X', 16)}</button></div>
    <div class="mBody studioRoot">${bodyHtml}</div>
    ${footerHtml ? `<div class="mFoot">${footerHtml}</div>` : ''}`;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  const firstInput = dlg.querySelector('.mBody input:not([type=hidden]):not([readonly]), .mBody select, .mBody textarea');
  if (firstInput) firstInput.focus({ preventScroll: true });
}

function openModal(title, bodyHtml, footHtml, wide = false) {
  modal(h(title), bodyHtml, footHtml || '', wide);
}

function copyText(text) {
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  toast('已复制到剪贴板');
}

function persistState() {
  // In-memory live session (keeps demo crisp & clean across reloads)
}

// Studio Navigation Bridge
function go(pageKey) {
  const t = $('toast');
  if (t) t.classList.remove('open');
  closeLayer();
  if (['projects', 'templates', 'studio', 'plugins', 'contracts', 'suppliers', 'materials', 'settlement', 'gateways', 'devices', 'members'].includes(pageKey)) {
    state.screen = 'admin';
    state.role = 'admin';
    setAdminTab(pageKey);
  } else {
    if (pageKey === 'work') {
      state.screen = 'clerk';
      state.role = 'clerk';
    }
    render();
  }
  window.scrollTo(0, 0);
}

// Bridge Studio's "新建收发单验证 Vx" CTA straight to Clerk Order flow
function openNewJobModal(tplKey) {
  closeLayer();
  const tpl = state.templates && state.templates[tplKey];
  state.role = 'clerk';
  state.screen = 'clerk';
  state.clerkTab = 'orders';
  render();
  toast(tpl ? `已切换至物料员要货订单，可选择关联合同验证「${tpl.name} V${tpl.version}」` : '已切换至物料员要货订单');
}

// Bridge AMIS Widget Preview Helpers (Quota Bar + Field Change + E-Sign + Camera Zoom)
function computeQuota(orderKey) {
  const o = ORDERS[orderKey] || ORDERS.mix;
  let used = o.base || 0;
  let held = 0;
  for (const r of getProjectReceipts()) {
    // Converting a receipt cannot move its reservation to the new template's example order.
    if ((r.quotaOrderKey ?? getReceiptTemplate(r)?.orderKey) !== orderKey) continue;
    if (r.lockedQty != null) used += r.lockedQty;
    else if (!isReceiptDone(r)) held += (r.declared || 0);
  }
  return { used, held, left: o.planned - used - held, total: o.planned };
}

function renderQuotaBlock(orderKey) {
  const q = computeQuota(orderKey);
  const o = ORDERS[orderKey] || ORDERS.mix;
  const pct = v => Math.min(100, Math.max(0, v / Math.max(1, q.total) * 100));
  return `<div class="quotaBody">
    <div class="row between quotaTop"><span>${orderKey === 'return' ? '剩余可退额度' : '剩余可收额度'}</span><strong>${fmtNum(Math.max(q.left, 0), o.precision)} <small>${o.unit}</small></strong></div>
    <div class="bar"><b style="width:${pct(q.used)}%"></b><b style="width:${pct(q.held)}%"></b></div>
    <div class="legend">${pair('<i></i>已完结', fmtQty(orderKey, q.used))}${pair('<i></i>在途预留', fmtQty(orderKey, q.held))}${pair('<i></i>供货总量', fmtQty(orderKey, q.total))}</div>
  </div>`;
}

function updateAmisField(fieldName, val, previewOnly) {
  const rec = !previewOnly && getReceiptById(state.activeReceiptId);
  if (!previewOnly && !rec) return;
  const values = previewOnly ? state.amisPreviewValues : (rec.formValues ||= {});
  values[fieldName] = val;
  const tpl = previewOnly ? null : getReceiptTemplate(rec);
  const pg = previewOnly ? amisContext().pg : tpl.pages[getWorkbenchSteps(tpl)[rec.step]?.pageId];
  const blocks = allAmisBlocks(pg, true);
  const source = blocks.find(b => b.name === fieldName);
  if (rec && ['pumpType', 'unloadChecked'].includes(fieldName)) rec[fieldName] = val;
  notifyAmisEvent(source, 'change');
  if (!amisEventEnabled(source, 'change', 'refresh')) return;
  // Patch bound inputs in place so typing a multi-digit reading keeps its focus.
  document.querySelectorAll('[data-amis-field]').forEach(input => {
    if (input === document.activeElement) return;
    const b = blocks.find(item => item.name === input.dataset.amisField);
    if (!b || (b !== source && !b.binding)) return;
    const next = amisFieldValue(b, values, pg);
    if (b.type === 'checkbox') input.checked = !!next;
    else if (['checkboxes','radios'].includes(b.type)) input.checked = [next].flat().map(String).includes(input.value);
    else input.value = next;
  });
  if (fieldName === 'slumpMm') document.querySelectorAll('.slumpNum').forEach(el => {
    el.innerHTML = `${h(val)} <small>mm</small>`;
  });
  if (fieldName === 'unloadChecked') render();
}

function signWidgetField(fieldName, previewOnly) {
  const rec = !previewOnly && getReceiptById(state.activeReceiptId);
  const mobile = rec && getReceivingMode(rec.receivingMode).kind === 'non_weighing';
  const sig = `${state.userName} / ${mobile ? '现场交货人' : '司机王师傅'} 已签`;
  if (previewOnly) {
    state.amisPreviewValues[fieldName] = sig;
    render();
    toast('预览画布已模拟手写签字存证');
    return;
  }
  if (!rec) return;
  rec.formValues = rec.formValues || {};
  rec.formValues[fieldName] = sig;
  rec.logs.unshift({ t: clockNow(), text: `已完成现场电子手写签字存证（${sig}）` });
  render();
  toast('已完成现场电子签字并写入证据链');
}

function zoomCamera(camKey, isRear, at) {
  const caps = getGatewayCapabilities();
  if (!caps.cameraChannels) return toast('当前无在线监控，请使用手机拍照留证');
  const single = caps.cameraChannels === 1;
  if (single) isRear = false;
  const label = single ? '单路监控' : isRear ? 'CAM-02' : 'CAM-01';
  openModal(single ? `${caps.station} · 单路监控` : isRear ? '车尾与车厢俯拍监控 CAM-02' : '车头全景监控 CAM-01',
    `<div class="camTile zoomCam ${camKey} ${isRear ? 'rear' : ''}">
      <span class="photo"></span>
      <span class="camTag"><i class="liveDot"></i>${label} 实时高清</span>
      <span class="camStamp">${TODAY} ${h(at || clockNow())}</span>
    </div>`,
    `${single ? '' : `<button type="button" class="btn" onclick="zoomCamera('${camKey}', ${!isRear})">${ico('ArrowLeftRight', 14)}切换视角</button>`}
     <button type="button" class="btn primary" onclick="closeModal()">关闭监控放大</button>`,
    true
  );
}
