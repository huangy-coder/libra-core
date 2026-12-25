// Libra Architectural Metrology — App Entry, Live Clock & Dialog Backdrop

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  const previousPage = root.querySelector('.wbLivePage')?.dataset.pageKey;
  const scroll = new Map([...root.querySelectorAll('[data-ae-scroll]')].map(el => [el.dataset.aeScroll, el.scrollTop]));
  if (state.screen === 'setup') root.innerHTML = renderSetup();
  else if (state.screen === 'login') root.innerHTML = renderLogin();
  else if (state.screen === 'clerk') root.innerHTML = renderClerk();
  else root.innerHTML = renderAdmin();
  root.querySelectorAll('[data-ae-scroll]').forEach(el => { el.scrollTop = scroll.get(el.dataset.aeScroll) || 0; });
  const currentPage = root.querySelector('.wbLivePage')?.dataset.pageKey;
  if (currentPage && currentPage !== previousPage) {
    const receipt = getReceiptById(state.activeReceiptId);
    const tpl = receipt && getReceiptTemplate(receipt);
    const pg = tpl?.pages?.[getWorkbenchSteps(tpl)[receipt.step]?.pageId];
    if (pg) notifyAmisEvent(pg, 'init');
  }
}

window.addEventListener('keydown', event => {
  if (!['Delete', 'Backspace'].includes(event.key) || event.defaultPrevented || event.repeat || event.isComposing ||
      event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  if (state.screen !== 'admin' || state.adminTab !== 'studio' || state.studioView !== 'amis' ||
      state.amisPreviewMode || $('layer')?.open || !document.querySelector('.aeEditor')) return;
  const editable = 'input, textarea, select, [contenteditable]';
  if (event.target.closest?.(editable) || document.activeElement?.closest(editable)) return;
  const region = selectedAmisRegion();
  const { block } = amisContext();
  if (!region && !block) return;
  event.preventDefault();
  if (region) deleteAmisRegion(region);
  else editAmisStructure(block.uid, 'delete');
});

window.addEventListener('DOMContentLoaded', () => {
  const dlg = document.getElementById('layer');
  if (dlg) {
    dlg.addEventListener('cancel', () => dlg.replaceChildren());
    dlg.addEventListener('click', e => {
      const b = dlg.getBoundingClientRect();
      if (e.target === dlg && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) {
        closeLayer();
      }
    });
  }
  render();
  if (state.screen === 'setup') $('setupCompanyName')?.focus({ preventScroll: true });
  setInterval(() => {
    const t = clockNow();
    document.querySelectorAll('.liveClock, .clock').forEach(el => { el.textContent = t; });
  }, 1000);
});
