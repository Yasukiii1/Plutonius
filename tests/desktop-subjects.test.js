import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM, VirtualConsole } from "jsdom";

const html = await readFile(new URL("../desktop/index.html", import.meta.url), "utf8");

function openDashboard(savedState) {
  const errors = [];
  const console = new VirtualConsole();
  console.on("jsdomError", error => errors.push(error));
  const dom = new JSDOM(html, {
    url: "https://desktop.test/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: console,
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      window.HTMLDialogElement.prototype.close = function () { this.open = false; };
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
