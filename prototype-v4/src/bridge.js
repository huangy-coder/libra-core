// Libra V4 — Unified Helper Bridge for 3-Engine Studio (Flowable + LiteFlow + AMIS) & V4 Domain App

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

// Studio UI helper primitives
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
  toastTimer = setTimeout(() => el.classList.remove('open'), 2900);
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
  dlg.setAttribute('aria-labelledby', 'layerTitle');
  dlg.innerHTML = `<div class="mHead"><h3 id="layerTitle">${titleText}</h3><button type="button" class="mClose" onclick="closeLayer()" aria-label="关闭">${ico('X', 16)}</button></div>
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
  // In-memory live session (reloading starts cleanly from Day-0 fresh boot)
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

function openProjectWithTemplate(tplKey) {
  go('projects');
  openAddProjectModal(tplKey);
}

// The target of a publish action can differ from the current workbench.
function openNewJobModal(tplKey, projectId = state.currentProjectId, modeId = null) {
  closeLayer();
  const prj = getProject(projectId) || getActiveProject();
  if (!prj) return openProjectWithTemplate(tplKey);
  const tpl = state.templates && state.templates[tplKey];
  const modes = tpl ? getReceivingModesForTemplate(tpl.key, prj.id) : [];
  const mode = modeId ? modes.find(m => m.id === modeId) : modes[0];
  if (tpl && !mode) {
    setAdminTab('templates', prj.id);
    return toast(`请先在「业务模板」中将「${tpl.name} V${tpl.version}」绑定到对应收货方式`);
  }
  if (!getAuthorizedProjects().some(p => p.id === prj.id)) return toast('未获该项目授权');
  if (state.currentProjectId !== prj.id) switchActiveProject(prj.id, { silent: true });
  const hasContracts = getProjectContracts(prj.id).some(c => c.status === 'active' && getContractRemaining(c) > 0);
  state.role = 'clerk';
  state.screen = 'clerk';
  state.clerkTab = 'workbench';
  state.clerkSheet = hasContracts ? 'orders' : null;
  render();
  toast(hasContracts
    ? (tpl ? `已切换至物料员端，可选择关联合同与「${mode.label}」验证「${tpl.name} V${tpl.version}」` : '已切换至物料员要货订单')
    : `已切换至「${prj.shortName}」物料员端；当前尚无生效供货合同，请先登记合同后再建单`);
}

// Bridge AMIS Widget Preview Helpers (Quota Bar + Field Change + E-Sign + Camera Zoom)
function computeQuota(orderKey) {
  const liveOrd = (typeof getProjectOrders === 'function' ? getProjectOrders() : []).find(o => o.id === orderKey)
    || (typeof getProjectOrders === 'function' ? getProjectOrders()[0] : null);
  if (liveOrd) {
    let held = 0;
    for (const r of getProjectReceipts()) {
      if (r.orderId !== liveOrd.id) continue;
      if (r.lockedQty == null && !isReceiptDone(r)) held += (r.declared || 0);
    }
    const used = liveOrd.receivedQty || 0;
    const total = liveOrd.plannedQty || 0;
    return { used, held, left: Math.max(0, total - used - held), total, hasLive: true, mat: getMaterial(liveOrd.materialId), order: liveOrd };
  }
  return { used: 0, held: 0, left: 0, total: 0, hasLive: false, mat: null, order: null };
}

function renderQuotaBlock(orderKey) {
  const q = computeQuota(orderKey);
  if (!q.hasLive || !q.total) {
    return `<div class="quotaBody">
      <div class="subSmall">运行期自动关联本车要货订单，实时核算已收、在途预留与剩余可收额度。</div>
    </div>`;
  }
  const unit = q.mat?.unit || 't';
  const precision = q.mat?.precision ?? 2;
  const pct = v => Math.min(100, Math.max(0, v / Math.max(1, q.total) * 100));
  return `<div class="quotaBody">
    <div class="row between quotaTop"><span>剩余可收额度</span><strong>${fmtNum(Math.max(q.left, 0), precision)} <small>${h(unit)}</small></strong></div>
    <div class="bar"><b style="width:${pct(q.used)}%"></b><b style="width:${pct(q.held)}%"></b></div>
    <div class="legend">${pair('<i></i>已完结', `${fmtNum(q.used, precision)} ${h(unit)}`)}${pair('<i></i>在途预留', `${fmtNum(q.held, precision)} ${h(unit)}`)}${pair('<i></i>计划总量', `${fmtNum(q.total, precision)} ${h(unit)}`)}</div>
  </div>`;
}

function updateAmisField(fieldName, val, previewOnly) {
  const rec = !previewOnly && getReceiptById(state.activeReceiptId);
  if (!previewOnly && !rec) return;
  const values = previewOnly ? state.amisPreviewValues : (rec.formValues ||= {});
  values[fieldName] = val;
  const tpl = previewOnly ? null : getReceiptTemplate(rec);
  const pg = previewOnly ? amisContext().pg : tpl?.pages?.[getWorkbenchSteps(tpl)[rec.step]?.pageId];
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
  const sig = `${state.userName} / ${mobile ? '现场交货人' : '送货司机'} 已签`;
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
