// Libra Architectural Metrology — App Entry, Live Clock & Dialog Backdrop

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  if (state.screen === 'login') root.innerHTML = renderLogin();
  else if (state.screen === 'role') root.innerHTML = renderRoleSelect();
  else if (state.screen === 'clerk') root.innerHTML = renderClerk();
  else root.innerHTML = renderAdmin();
}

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
  setInterval(() => {
    const t = clockNow();
    document.querySelectorAll('.liveClock, .clock').forEach(el => { el.textContent = t; });
  }, 1000);
});
