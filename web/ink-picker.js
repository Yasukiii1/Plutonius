(() => {
  const select = document.getElementById("focusSubject");
  const trigger = document.getElementById("inkSubjectButton");
  const list = document.getElementById("inkSubjectList");
  const clockButton = document.getElementById("inkClockButton");
  if (!select || !trigger || !list || !clockButton) return;
  const label = trigger.querySelector(".picker-value");
  const dot = trigger.querySelector(".picker-dot");
  let signature = "";
  function sync() {
    const option = select.selectedOptions[0];
    label.textContent = option?.textContent || "Choose subject";
    dot.style.background = option?.dataset.color || "#829174";
    trigger.disabled = select.disabled;
    if (select.disabled) close(false);
    const next = Array.from(select.options, o => [o.value, o.textContent].join(":")).join("|");
    if (next !== signature) {
      signature = next;
      list.replaceChildren();
      for (const item of select.options) {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("role", "option");
        button.dataset.value = item.value;
        button.textContent = item.textContent;
        button.tabIndex = -1;
        button.addEventListener("click", () => {
          select.value = item.value;
          select.dispatchEvent(new Event("change", {bubbles:true}));
          sync();
          close(true);
        });
        list.append(button);
      }
    }
    for (const button of list.children)
      button.setAttribute("aria-selected", String(button.dataset.value === select.value));
  }
  function close(restore) {
    list.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restore && !trigger.disabled) trigger.focus();
  }
  function open() {
    sync();
    if (select.disabled) return;
    list.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    (list.querySelector('[aria-selected="true"]') || list.firstElementChild)?.focus();
  }
  trigger.addEventListener("click", () => list.hidden ? open() : close(true));
  trigger.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {e.preventDefault();open();}
  });
  list.addEventListener("keydown", e => {
    const items = Array.from(list.children);
    const index = items.indexOf(document.activeElement);
    if (["ArrowDown","ArrowUp","Home","End"].includes(e.key)) {
      e.preventDefault();
      const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 :
        (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    } else if (e.key === "Escape") {e.preventDefault();close(true);}
    else if (e.key === "Tab") close(true);
  });
  document.addEventListener("pointerdown", e => {
    if (!e.target.closest(".ink-picker")) close(false);
  });
  select.addEventListener("change", sync);
  new MutationObserver(sync).observe(select, {childList:true,subtree:true,attributes:true,attributeFilter:["disabled"]});
  window.syncInkSubject = sync;
  clockButton.addEventListener("click", () => document.getElementById("timerEdit").click());
  sync();
})();
