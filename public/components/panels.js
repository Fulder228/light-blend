/** Right panel tabs: Lessons / Assistant. */
let selectTab = null;

/** Let other modules (lesson list, mode switch) bring a tab forward. */
export function showPanelTab(index) {
  if (selectTab) selectTab(index);
}

export function mountPanels() {
  const tabs = [document.getElementById('tab-lessons'), document.getElementById('tab-assistant')];
  const panels = [document.getElementById('panel-lessons'), document.getElementById('panel-assistant')];
  if (tabs.some((tab) => !tab)) return;

  const select = (index, { focus = false } = {}) => {
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      panels[i].hidden = !on;
      if (on && focus) tab.focus();
    });
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        select(index === 0 ? 1 : 0, { focus: true });
      }
    });
  });

  selectTab = select;

  if (window.location.hash === '#assistant') select(1);
}
