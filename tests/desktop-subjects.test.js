import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM, VirtualConsole } from "jsdom";

const planner = await readFile(new URL("../desktop/planner.js", import.meta.url), "utf8");
const repeat = await readFile(new URL("../desktop/repeat.js", import.meta.url), "utf8");
const html = (await readFile(new URL("../desktop/index.html", import.meta.url), "utf8"))
  .replace('<script src="repeat.js?v=4"></script>', "<script>" + repeat + "</script>")
  .replace('<script src="planner.js?v=12"></script>', "<script>" + planner + "</script>");
const webPlanner = await readFile(new URL("../web/planner.js", import.meta.url), "utf8");
const webRepeat = await readFile(new URL("../web/repeat.js", import.meta.url), "utf8");
const webFriends = await readFile(new URL("../web/friends.js", import.meta.url), "utf8");
const webAchievements = await readFile(new URL("../web/achievements.js", import.meta.url), "utf8");
const webHtml = (await readFile(new URL("../web/index.html", import.meta.url), "utf8"))
  .replace('<script src="repeat.js?v=4"></script>', "<script>" + webRepeat + "</script>")
  .replace('<script src="planner.js?v=13"></script>', "<script>" + webPlanner + "</script>")
  .replace('<script src="achievements.js?v=2"></script>', "<script>" + webAchievements + "</script>")
  .replace('<script src="friends.js?v=3"></script>', "<script>" + webFriends + "</script>");

test("calendar blocks remain editable after restoring a focus timer", () => {
  const now=new Date();
  const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
  const app = openDashboard(JSON.stringify({
    schemaVersion: 4,
    schedule: [{id:"linked",title:"Revision",subjectId:"math",date:today,time:"12:00",durationMinutes:45}],
    timer: {mode:"focus",subjectId:"math",scheduleId:"linked",startedAt:now.toISOString(),running:false}
  }), webHtml);
  try {
    const {document}=app;
    document.getElementById("plannerTab").click();
    document.querySelector('[data-planner-mode="day"]').click();
    document.querySelector("#plannerGrid .planner-block").click();
    assert.equal(document.getElementById("scheduleDialog").open,true);
    assert.equal(document.getElementById("scheduleTitle").value,"Revision");
    assert.deepEqual(app.errors,[]);
  } finally { app.dom.window.close(); }
});

function openDashboard(savedState, markup = html, configure) {
  const errors = [];
  const console = new VirtualConsole();
  console.on("jsdomError", error => errors.push(error));
  const dom = new JSDOM(markup, {
    url: "https://desktop.test/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: console,
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      window.HTMLDialogElement.prototype.close = function () { this.open = false; };
      configure?.(window);
      if (savedState) window.localStorage.setItem("study-orbit-v4", savedState);
    }
  });
  assert.deepEqual(errors, []);
  return { dom, errors, document: dom.window.document, window: dom.window };
}

function choices(document, id) {
  return Array.from(document.getElementById(id).options, option => [option.value, option.textContent]);
}

test("renames and additions appear immediately in both subject selectors and persist", () => {
  const app = openDashboard();
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("focusSubject").value = "chemistry";
    byId("focusSubject").dispatchEvent(new window.Event("change"));
    byId("subjectsEdit").click();
    document.querySelector(".subject-card-select").click();
    const rename = document.querySelector(".subject-name-input");
    assert.ok(rename);
    rename.value = "Applied Mathematics";
    rename.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    for (const id of ["focusSubject", "scheduleSubject"]) {
      assert.ok(choices(document, id).some(([value, label]) => value === "math" && label === "Applied Mathematics"));
    }
    assert.equal(byId("focusSubject").value, "chemistry");

    document.querySelector(".subject-add-card").click();
    byId("newSubjectName").value = "Biology";
    byId("subjectAddForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    for (const id of ["focusSubject", "scheduleSubject"]) {
      assert.ok(choices(document, id).some(([value, label]) => value === "biology" && label === "Biology"));
    }
    byId("quickAddSession").click();
    assert.equal(byId("scheduleDialog").open, true);
    assert.ok(choices(document, "scheduleSubject").some(([value, label]) => value === "biology" && label === "Biology"));
    assert.deepEqual(app.errors, []);

    const reloaded = openDashboard(window.localStorage.getItem("study-orbit-v4"));
    try {
      assert.deepEqual(choices(reloaded.document, "focusSubject"), choices(document, "focusSubject"));
      assert.deepEqual(choices(reloaded.document, "scheduleSubject"), choices(document, "scheduleSubject"));
    } finally {
      reloaded.dom.window.close();
    }
  } finally {
    app.dom.window.close();
  }
});

test("web preview opens the planner and saves a block", async () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("plannerTab").click();
    await new Promise(resolve => window.setTimeout(resolve, 500));
    assert.equal(byId("plannerView").hidden, false);
    byId("plannerAdd").click();
    assert.equal(byId("scheduleDialog").open, true);
    byId("scheduleTitle").value = "Web revision";
    byId("scheduleTime").value = "13:00";
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    assert.match(byId("plannerBlocks").textContent, /Web revision/);
    assert.equal(JSON.parse(window.localStorage.getItem("study-orbit-v4")).schedule.length, 1);
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("calendar plans, edits, completes and removes a block using the shared schedule", async () => {
  const app = openDashboard();
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const wait = () => new Promise(resolve => window.setTimeout(resolve, 500));
  const submit = () => byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  try {
    byId("plannerTab").click();
    await wait();
    assert.equal(byId("studyView").hidden, true);
    assert.equal(byId("plannerView").hidden, false);
    assert.ok(document.querySelectorAll(".planner-cell").length >= 28);
    byId("plannerNext").click();
    const period = byId("plannerPeriod").textContent;
    document.querySelector('[data-planner-mode="week"]').click();
    assert.equal(document.querySelectorAll("#plannerGrid .planner-track").length, 7);
    document.querySelector('[data-planner-mode="day"]').click();
    assert.equal(document.querySelectorAll("#plannerGrid .planner-track").length, 1);
    document.querySelector('[data-planner-mode="month"]').click();
    assert.equal(byId("plannerPeriod").textContent, period);
    byId("plannerAdd").click();
    assert.equal(byId("scheduleDialog").open, true);
    const plannedDay = byId("scheduleDay").value;
    byId("scheduleTitle").value = "Revision";
    byId("scheduleDescription").value = "Practice questions";
    byId("scheduleSubject").value = "chemistry";
    byId("scheduleTime").value = "10:30";
    byId("scheduleDuration").value = "45";
    submit();
    assert.match(byId("plannerBlocks").textContent, /Revision/);
    let saved = JSON.parse(window.localStorage.getItem("study-orbit-v4"));
    assert.equal(saved.schedule[0].date, plannedDay);
    assert.equal(saved.schedule[0].time, "10:30");
    document.querySelector(".planner-block-actions button").click();
    saved = JSON.parse(window.localStorage.getItem("study-orbit-v4"));
    assert.equal(saved.schedule[0].done, true);
    document.querySelectorAll(".planner-block-actions button")[1].click();
    byId("scheduleTitle").value = "Revised title";
    submit();
    assert.match(byId("plannerBlocks").textContent, /Revised title/);
    document.querySelectorAll(".planner-block-actions button")[2].click();
    assert.equal(byId("confirmDialog").open, true);
    byId("confirmDelete").click();
    saved = JSON.parse(window.localStorage.getItem("study-orbit-v4"));
    assert.equal(saved.schedule.length, 0);
    byId("studyTab").click();
    await wait();
    assert.equal(byId("studyView").hidden, false);
    assert.equal(byId("plannerView").hidden, true);
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("block customization offers ten patterns and saves only the applied design", async () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const pause = () => new Promise(resolve => window.setTimeout(resolve, 290));
  try {
    byId("plannerTab").click();
    byId("plannerAdd").click();
    byId("scheduleTitle").value = "Contour study";
    byId("customizeBlock").click();
    assert.equal(byId("blockPatternDialog").open, true);
    assert.equal(byId("scheduleDialog").open, true);
    const choices = [...document.querySelectorAll(".block-pattern-option")];
    assert.equal(choices.length, 10);
    assert.equal(choices[0].dataset.pattern, "none");
    assert.equal(choices[0].getAttribute("aria-pressed"), "true");
    choices.find(choice => choice.dataset.pattern === "contour").click();
    byId("applyBlockPattern").click();
    await pause();
    assert.equal(byId("blockPatternDialog").open, false);
    assert.equal(byId("scheduleDialog").open, true);
    assert.equal(byId("schedulePatternSummary").textContent, "Contour drift");
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    let saved = JSON.parse(window.localStorage.getItem("study-orbit-v4"));
    assert.equal(saved.schedule[0].patternId, "contour");
    assert.match(document.querySelector("#plannerGrid .planner-chip").style.backgroundImage, /data:image\/svg\+xml/);
    document.querySelector('[data-planner-mode="week"]').click();
    let card = document.querySelector("#plannerGrid .planner-block");
    assert.match(card.style.backgroundImage, /data:image\/svg\+xml/);
    card.dispatchEvent(new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 20, clientY: 20 }));
    document.querySelector(".planner-context-action").click();
    assert.equal(byId("schedulePatternId").value, "contour");
    byId("customizeBlock").click();
    document.querySelector('[data-pattern="none"]').click();
    byId("cancelBlockPattern").click();
    await pause();
    assert.equal(byId("schedulePatternSummary").textContent, "Contour drift");
    assert.deepEqual(app.errors, []);
  } finally { app.dom.window.close(); }
});

test("recurring blocks honor the end count and deleted occurrences stay deleted", () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const change = id => byId(id).dispatchEvent(new window.Event("change", { bubbles: true }));
  const read = () => JSON.parse(window.localStorage.getItem("study-orbit-v4"));
  const shift = (key, days) => {
    const [y,m,d] = key.split("-").map(Number);
    const date = new Date(y,m-1,d+days);
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  };
  const visit = day => { byId("scheduleDate").value = day; change("scheduleDate"); };
  try {
    byId("quickAddSession").click();
    const start = byId("scheduleDay").value;
    byId("scheduleTitle").value = "Daily practice";
    byId("repeatFrequency").value = "daily"; change("repeatFrequency");
    byId("repeatEnd").value = "count"; change("repeatEnd");
    byId("repeatCount").value = "3";
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    assert.equal(read().repeatSeries.length, 1);
    visit(shift(start,1)); assert.equal(read().schedule.length, 2);
    document.querySelector("#scheduleList .danger").click();
    byId("confirmDelete").click();
    assert.equal(read().schedule.length, 1);
    visit(shift(start,2)); assert.equal(read().schedule.length, 2);
    visit(shift(start,3)); assert.equal(read().schedule.length, 2);
    visit(shift(start,1)); assert.equal(read().schedule.length, 2);
    assert.ok(!read().schedule.some(b => b.date === shift(start,1)));
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("weekly series can be stopped from a future occurrence", () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const change = id => byId(id).dispatchEvent(new window.Event("change", { bubbles: true }));
  const submit = () => byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  const read = () => JSON.parse(window.localStorage.getItem("study-orbit-v4"));
  const shift = (key, days) => {
    const [y,m,d] = key.split("-").map(Number);
    const date = new Date(y,m-1,d+days);
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  };
  try {
    byId("quickAddSession").click();
    const start = byId("scheduleDay").value;
    byId("scheduleTitle").value = "Weekly review";
    byId("repeatFrequency").value = "weekly"; change("repeatFrequency");
    submit();
    byId("scheduleDate").value = shift(start,7); change("scheduleDate");
    assert.equal(read().schedule.length, 2);
    document.querySelector("#scheduleList .icon-button[title='Edit block']").click();
    byId("repeatScope").value = "future"; change("repeatScope");
    byId("repeatFrequency").value = "never"; change("repeatFrequency");
    submit();
    byId("scheduleDate").value = shift(start,14); change("scheduleDate");
    assert.equal(read().schedule.length, 2);
    assert.ok(!read().schedule.some(b => b.date === shift(start,14)));
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("a day time slot opens a prefilled quick planner and saves", async () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("plannerTab").click();
    await new Promise(resolve => window.setTimeout(resolve, 500));
    document.querySelector('[data-planner-mode="day"]').click();
    const slot = document.querySelectorAll("#plannerGrid .planner-slot")[23];
    slot.getBoundingClientRect = () => ({ top: 100, left: 20, width: 200, height: 48 });
    slot.dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1, clientX: 70, clientY: 101 }));
    assert.equal(byId("quickBlock").hidden, false);
    assert.equal(byId("quickTime").value, "23:00");
    assert.equal(byId("quickDay").value, byId("scheduleDate").value);
    byId("quickTitle").value = "Late review";
    byId("quickBlockForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    assert.equal(byId("quickBlock").hidden, true);
    const saved = JSON.parse(window.localStorage.getItem("study-orbit-v4"));
    assert.equal(saved.schedule[0].title, "Late review");
    assert.equal(saved.schedule[0].time, "23:00");
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("weekly quick planner transfers its date and time to full options", async () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("plannerTab").click();
    await new Promise(resolve => window.setTimeout(resolve, 500));
    document.querySelector('[data-planner-mode="week"]').click();
    const slot = document.querySelector("#plannerGrid .planner-slot:not(:disabled)");
    slot.click();
    assert.equal(byId("quickBlock").hidden, false);
    const day = byId("quickDay").value;
    byId("quickTitle").value = "Weekly slot";
    byId("quickMore").click();
    assert.equal(byId("quickBlock").hidden, true);
    assert.equal(byId("scheduleDialog").open, true);
    assert.equal(byId("scheduleDay").value, day);
    assert.equal(byId("scheduleTitle").value, "Weekly slot");
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("repeat choices live in the repeat control and reveal only relevant settings", () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("quickAddSession").click();
    assert.equal(byId("repeatFrequency").closest(".repeat-control") !== null, true);
    assert.equal(byId("repeatPanel").hidden, true);
    assert.equal(document.querySelector('label[for="repeatFrequency"]').textContent.includes("Frequency"), false);
    byId("repeatFrequency").value = "weekly";
    byId("repeatFrequency").dispatchEvent(new window.Event("change"));
    assert.equal(byId("repeatPanel").hidden, false);
    assert.equal(byId("repeatDays").hidden, false);
    byId("repeatFrequency").value = "never";
    byId("repeatFrequency").dispatchEvent(new window.Event("change"));
    assert.equal(byId("repeatPanel").hidden, true);
    assert.equal(document.querySelector(".quick-head .planner-dialog-kicker"), null);
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("workspace, view and date changes animate even when Windows requests reduced motion in full mode", async () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const calls = [];
  window.matchMedia = () => ({ matches: true });
  window.Element.prototype.animate = function (frames, options) {
    calls.push({ element: this, frames, options });
    return { finished: Promise.resolve(), cancel() {} };
  };
  try {
    document.documentElement.dataset.motion = "full";
    byId("plannerTab").click();
    assert.ok(calls.some(c => c.element === byId("plannerView") && c.frames[0].opacity === 0));
    await Promise.resolve();
    calls.length = 0;
    document.querySelector('[data-planner-mode="week"]').click();
    assert.ok(calls.some(c => c.element.classList.contains("planner-grid-exit")));
    assert.ok(calls.some(c => c.frames[0].transform.includes("24px")));
    calls.length = 0;
    byId("plannerNext").click();
    assert.ok(calls.some(c => c.element.classList.contains("planner-grid-exit")));
    document.documentElement.dataset.motion = "system";
    calls.length = 0;
    byId("plannerPrev").click();
    assert.equal(calls.length, 0);
    assert.equal(document.querySelector(".planner-grid-exit"), null);
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("past blocks can be created, moved and resized, and custom durations survive editing", async () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const pointer = (target, type, x, y) => {
    const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
    Object.defineProperty(event, "pointerId", { value: 1 });
    target.dispatchEvent(event);
  };
  const read = () => JSON.parse(window.localStorage.getItem("study-orbit-v4")).schedule[0];
  const geometry = (top, height, left = 0, width = 200) => ({
    top, bottom: top + height, left, right: left + width, width, height
  });
  try {
    byId("plannerTab").click();
    byId("plannerAdd").click();
    byId("scheduleTitle").value = "Past revision";
    byId("scheduleDay").value = "2000-01-01";
    byId("scheduleTime").value = "08:20";
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    assert.equal(read().date, "2000-01-01");
    document.querySelector('[data-planner-mode="day"]').click();
    const setup = (top, height) => {
      const track = document.querySelector("#plannerGrid .planner-track");
      const card = track.querySelector(".planner-block");
      track.getBoundingClientRect = () => geometry(0, 1728);
      card.getBoundingClientRect = () => geometry(top, height);
      return card;
    };
    let card = setup(600, 30);
    assert.match(card.textContent, /Past revision/);
    pointer(card, "pointerdown", 100, 628);
    pointer(document, "pointermove", 100, 640);
    pointer(document, "pointerup", 100, 640);
    assert.equal(read().durationMinutes, 35);
    card = setup(600, 42);
    pointer(card, "pointerdown", 100, 620);
    pointer(document, "pointermove", 100, 680);
    pointer(document, "pointerup", 100, 680);
    assert.equal(read().time, "09:10");
    card = setup(660, 42);
    pointer(card, "pointerdown", 100, 662);
    pointer(document, "pointermove", 100, 650);
    pointer(document, "pointerup", 100, 650);
    assert.equal(read().time, "09:00");
    assert.equal(read().durationMinutes, 45);
    card = setup(648, 54);
    pointer(card, "pointerdown", 100, 700);
    pointer(document, "pointermove", 100, 724);
    await new Promise(resolve => window.setTimeout(resolve, 40));
    assert.equal(document.querySelector(".planner-gesture-ghost .planner-block-time").textContent, "9am – 10:05am");
    assert.equal(document.querySelector(".planner-drop-preview .planner-block-time").textContent, "9am – 10:05am");
    pointer(document, "pointermove", 100, 712);
    await new Promise(resolve => window.setTimeout(resolve, 40));
    assert.equal(document.querySelector(".planner-gesture-ghost .planner-block-time").textContent, "9am – 9:55am");
    pointer(document, "pointerup", 100, 700);
    assert.equal(read().durationMinutes, 45);
    await new Promise(resolve => window.setTimeout(resolve, 360));
    setup(648, 54).click();
    assert.equal(byId("scheduleDuration").value, "45");
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("new calendar blocks immediately show start and end times in week and day views", () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("plannerTab").click();
    byId("plannerAdd").click();
    byId("scheduleTitle").value = "Noon review";
    byId("scheduleTime").value = "12:00";
    byId("scheduleDuration").value = "60";
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    for (const mode of ["week", "day"]) {
      document.querySelector(`[data-planner-mode="${mode}"]`).click();
      const card = document.querySelector("#plannerGrid .planner-block");
      assert.ok(card);
      assert.equal(card.querySelector(".planner-block-time").textContent, "12pm – 1pm");
    }
    assert.deepEqual(app.errors, []);
  } finally { app.dom.window.close(); }
});

test("weekly blocks move between dates and past time slots remain available", () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const pointer = (target, type, x, y) => {
    const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
    Object.defineProperty(event, "pointerId", { value: 2 });
    target.dispatchEvent(event);
  };
  try {
    byId("plannerTab").click();
    byId("plannerAdd").click();
    byId("scheduleTitle").value = "Weekly revision";
    byId("scheduleDay").value = "2000-01-03";
    byId("scheduleTime").value = "08:20";
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    document.querySelector('[data-planner-mode="week"]').click();
    const tracks = Array.from(document.querySelectorAll("#plannerGrid .planner-track"));
    tracks.forEach((track, i) => {
      track.getBoundingClientRect = () => ({ top: 0, bottom: 1728, height: 1728, left: i * 100, right: (i + 1) * 100, width: 100 });
    });
    assert.equal(tracks[0].querySelector(".planner-slot").disabled, false);
    const card = tracks[0].querySelector(".planner-block");
    card.getBoundingClientRect = () => ({ top: 600, bottom: 630, height: 30, left: 2, right: 98, width: 96 });
    pointer(card, "pointerdown", 50, 615);
    pointer(document, "pointermove", 150, 615);
    pointer(document, "pointerup", 150, 615);
    const saved = JSON.parse(window.localStorage.getItem("study-orbit-v4")).schedule[0];
    assert.equal(saved.date, "2000-01-04");
    assert.equal(saved.time, "08:20");
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("phone quick planner stays open and recenters when the keyboard changes the visual viewport", async () => {
  let viewport;
  const app = openDashboard(undefined, webHtml, window => {
    viewport = new window.EventTarget();
    Object.assign(viewport, { width: 390, height: 700, offsetLeft: 0, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
  });
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("plannerTab").click();
    document.querySelector('[data-planner-mode="day"]').click();
    document.querySelector("#plannerGrid .planner-slot").click();
    const popup = byId("quickBlock");
    assert.equal(popup.hidden, false);
    assert.notEqual(document.activeElement, byId("quickTitle"));
    assert.equal(popup.style.left, "12px");
    Object.assign(viewport, { height: 350, offsetTop: 45 });
    viewport.dispatchEvent(new window.Event("resize"));
    await new Promise(resolve => window.setTimeout(resolve, 40));
    assert.equal(popup.hidden, false);
    assert.equal(popup.style.getPropertyValue("--quick-visible-height"), "350px");
    assert.equal(popup.style.top, "60px");
    assert.deepEqual(app.errors, []);
  } finally {
    app.dom.window.close();
  }
});

test("timer settings persist and apply to focus, rest and reset", () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const read = () => JSON.parse(window.localStorage.getItem("study-orbit-v4"));
  try {
    byId("timerEdit").click();
    assert.equal(byId("timerSettingsDialog").open, true);
    assert.equal(byId("focusMinutes").value, "25");
    assert.equal(byId("restMinutes").value, "5");
    byId("focusMinutes").value = "40";
    byId("restMinutes").value = "10";
    byId("timerSettingsForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    assert.equal(byId("timerClock").textContent, "40:00");
    assert.equal(read().timer.focusMinutes, 40);
    byId("breakMode").click();
    assert.equal(byId("timerClock").textContent, "10:00");
    byId("timerReset").click();
    assert.equal(byId("timerClock").textContent, "10:00");
    byId("focusMode").click();
    byId("timerStart").click();
    const duration = read().timer.durationMinutes;
    byId("timerEdit").click();
    byId("timerDefaults").click();
    byId("timerSettingsForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    assert.equal(read().timer.durationMinutes, duration);
    assert.equal(read().timer.focusMinutes, 25);
    byId("timerReset").click();
    assert.equal(byId("timerClock").textContent, "25:00");
    assert.deepEqual(app.errors, []);
    const reload = openDashboard(window.localStorage.getItem("study-orbit-v4"), webHtml);
    try {
      assert.equal(reload.document.getElementById("timerClock").textContent, "25:00");
      assert.deepEqual(reload.errors, []);
    } finally { reload.dom.window.close(); }
  } finally { app.dom.window.close(); }
});

test("completed phases use the configured next duration", () => {
  const timer = { mode: "focus", durationMinutes: 40, focusMinutes: 40, restMinutes: 8,
    running: true, startedAt: new Date(Date.now() - 2400000).toISOString(), endsAt: Date.now() - 1000 };
  const focus = openDashboard(JSON.stringify({ timer }), webHtml);
  try {
    const saved = JSON.parse(focus.window.localStorage.getItem("study-orbit-v4"));
    assert.equal(saved.sessions[0].durationMinutes, 40);
    assert.equal(saved.timer.mode, "break");
    assert.equal(focus.document.getElementById("timerClock").textContent, "08:00");
    Object.assign(saved.timer, { running: true, startedAt: new Date().toISOString(), endsAt: Date.now() - 1000 });
    const rest = openDashboard(JSON.stringify(saved), webHtml);
    try {
      assert.equal(rest.document.getElementById("timerClock").textContent, "40:00");
      assert.deepEqual(rest.errors, []);
    } finally { rest.dom.window.close(); }
    assert.deepEqual(focus.errors, []);
  } finally { focus.dom.window.close(); }
});

test("overlaps stay wide, unrelated blocks use the full track, and hidden blocks remain editable", () => {
  const d = new Date();
  const date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const schedule = ["Alpha", "Beta", "Gamma", "Delta"].map((title, i) => ({
    id: String(i), title, subjectId: "math", date, time: "10:00", durationMinutes: 45
  }));
  schedule.push({ id: "later", title: "Later", subjectId: "math", date, time: "15:00", durationMinutes: 25 });
  const app = openDashboard(JSON.stringify({ schedule }), webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  try {
    byId("plannerTab").click();
    document.querySelector('[data-planner-mode="day"]').click();
    const cards = Array.from(document.querySelectorAll("#plannerGrid .planner-block"));
    assert.equal(cards.length, 3);
    assert.match(cards[0].style.width, /62%/);
    assert.match(cards[1].style.width, /62%/);
    assert.match(cards[2].style.width, /100%/);
    document.querySelector("#plannerGrid .planner-stack-more").click();
    const rows = document.querySelectorAll(".planner-stack-row");
    assert.equal(rows.length, 4);
    Array.from(rows).find(row => row.textContent.includes("Gamma")).click();
    assert.equal(byId("scheduleDialog").open, true);
    assert.equal(byId("blockColorOptions").querySelectorAll("input").length, 9);
    byId("blockColorOptions").querySelector('[value="red"]').checked = true;
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    const saved = JSON.parse(window.localStorage.getItem("study-orbit-v4"));
    assert.equal(saved.schedule.find(b => b.title === "Gamma").colorId, "red");
    assert.deepEqual(app.errors, []);
  } finally { app.dom.window.close(); }
});

test("dragging horizontally stays aligned with the target track", async () => {
  const d = new Date();
  const date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const app = openDashboard(JSON.stringify({ schedule: [
    { id: "one", title: "Review", subjectId: "math", date, time: "08:20", durationMinutes: 25 }
  ] }), webHtml);
  const { document, window } = app;
  const pointer = (target, type, x, y) => {
    const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
    Object.defineProperty(event, "pointerId", { value: 3 }); target.dispatchEvent(event);
  };
  try {
    document.getElementById("plannerTab").click();
    document.querySelector('[data-planner-mode="day"]').click();
    const track = document.querySelector("#plannerGrid .planner-track");
    track.getBoundingClientRect = () => ({ top: 0, bottom: 1728, height: 1728, left: 0, right: 200, width: 200 });
    const card = track.querySelector(".planner-block");
    card.getBoundingClientRect = () => ({ top: 600, bottom: 630, height: 30, left: 2, right: 198, width: 196 });
    pointer(card, "pointerdown", 100, 615);
    pointer(document, "pointermove", 180, 615);
    await new Promise(resolve => window.setTimeout(resolve, 40));
    const ghost = document.querySelector(".planner-gesture-ghost");
    assert.ok(ghost);
    assert.match(ghost.style.transform, /translate3d\(0px,/);
    pointer(document, "pointerup", 180, 615);
    assert.equal(JSON.parse(window.localStorage.getItem("study-orbit-v4")).schedule[0].time, "08:20");
    assert.deepEqual(app.errors, []);
  } finally { app.dom.window.close(); }
});

test("calendar context menu edits and confirms deletion, and swatches follow the requested order", () => {
  const d = new Date();
  const date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const app = openDashboard(JSON.stringify({ schedule: [
    { id: "one", title: "Review", subjectId: "math", date, time: "10:00", durationMinutes: 45 }
  ] }), webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const openMenu = () => document.querySelector("#plannerGrid .planner-block").dispatchEvent(
    new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 100, clientY: 100, button: 2 })
  );
  try {
    byId("plannerTab").click();
    document.querySelector('[data-planner-mode="week"]').click();
    openMenu();
    assert.equal(document.querySelectorAll('[role="menuitem"]').length, 2);
    document.querySelector('[role="menuitem"]').click();
    assert.equal(byId("scheduleDialog").open, true);
    assert.deepEqual(Array.from(byId("blockColorOptions").querySelectorAll("input"), n => n.value),
      ["red", "orange", "yellow", "green", "blue", "purple", "pink", "grey", "black"]);
    const blue = byId("blockColorOptions").querySelector('[value="blue"]');
    blue.checked = true; blue.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.equal(byId("blockColorOptions").querySelector("output").textContent, "Blue");
    byId("scheduleForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    document.querySelector('[data-planner-mode="day"]').click();
    openMenu();
    document.querySelectorAll('[role="menuitem"]')[1].click();
    assert.equal(byId("confirmDialog").open, true);
    byId("confirmDelete").click();
    assert.equal(JSON.parse(window.localStorage.getItem("study-orbit-v4")).schedule.length, 0);
    assert.deepEqual(app.errors, []);
  } finally { app.dom.window.close(); }
});

test("web study duration supports hours, bounded minutes and saved rollover", () => {
  const app = openDashboard(undefined, webHtml);
  const { document, window } = app;
  const byId = id => document.getElementById(id);
  const submit = () => byId("timerSettingsForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  try {
    byId("timerEdit").click();
    assert.equal(byId("focusHours").min, "0");
    assert.equal(byId("focusHours").max, "23");
    assert.equal(byId("focusMinutes").min, "20");
    assert.equal(byId("focusMinutes").max, "59");
    byId("focusHours").value = "1";
    byId("focusMinutes").value = "32";
    submit();
    assert.equal(byId("timerClock").textContent, "01:32:00");
    assert.ok(byId("timerClock").classList.contains("has-hours"));
    const saved = window.localStorage.getItem("study-orbit-v4");
    const state = JSON.parse(saved);
    assert.equal(state.timer.focusMinutes, 92);
    Object.assign(state.timer, { running: false, remainingSeconds: 3599, startedAt: new Date().toISOString() });
    const reload = openDashboard(JSON.stringify(state), webHtml);
    try {
      assert.equal(reload.document.getElementById("timerClock").textContent, "59:59");
      assert.ok(!reload.document.getElementById("timerClock").classList.contains("has-hours"));
      assert.deepEqual(reload.errors, []);
    } finally { reload.dom.window.close(); }
    byId("timerEdit").click();
    byId("focusHours").value = "23";
    byId("focusMinutes").value = "59";
    submit();
    assert.equal(byId("timerClock").textContent, "23:59:00");
    byId("timerEdit").click();
    byId("focusMinutes").value = "19";
    submit();
    assert.equal(JSON.parse(window.localStorage.getItem("study-orbit-v4")).timer.focusMinutes, 1439);
    assert.deepEqual(app.errors, []);
  } finally { app.dom.window.close(); }
});
