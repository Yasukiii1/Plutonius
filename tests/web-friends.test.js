import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {TextEncoder,TextDecoder} from "node:util";
import {JSDOM,VirtualConsole} from "jsdom";

const read = name => readFile(new URL("../web/"+name,import.meta.url),"utf8");
const [source,repeat,planner,friends]=await Promise.all(["index.html","repeat.js","planner.js","friends.js"].map(read));
const achievements=await read("achievements.js");
const html=source.replace('<script src="repeat.js?v=4"></script>',"<script>"+repeat+"</script>")
  .replace('<script src="planner.js?v=13"></script>',"<script>"+planner+"</script>")
  .replace('<script src="achievements.js?v=3"></script>',"<script>"+achievements+"</script>")
  .replace('<script src="friends.js?v=3"></script>',"<script>"+friends+"</script>");
function open(saved) {
  const errors=[],console=new VirtualConsole();
  console.on("jsdomError",e=>errors.push(e.message));
  const dom=new JSDOM(html,{url:"https://plutonius.test/",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:console,
    beforeParse(w){
      w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
      w.matchMedia=q=>({matches:q.includes("prefers-reduced-motion"),addEventListener(){},removeEventListener(){}});
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
      w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event("close"));};
      if(saved)w.localStorage.setItem("study-orbit-v4",JSON.stringify(saved));
    }});
  return {dom,w:dom.window,d:dom.window.document,errors,
    state:()=>JSON.parse(dom.window.localStorage.getItem("study-orbit-v4"))};
}
const today=()=>{
  const d=new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
};
const click=(d,text)=>Array.from(d.querySelectorAll("button")).find(b=>b.textContent===text).click();

test("all 74 achievements open compact accessible details",()=>{
  const a=open();
  try{
    a.d.getElementById("friendsTab").click();
    const cards=a.d.querySelectorAll(".achievement-card");
    assert.equal(cards.length,74);
    assert.equal(new Set(Array.from(cards,c=>c.getAttribute("aria-label"))).size,74);
    assert.equal(a.d.querySelectorAll(".achievement-filters").length,0);
    const card=Array.from(cards).find(c=>c.getAttribute("aria-label").startsWith("Grand Scholar"));
    card.click();
    const dialog=a.d.querySelector(".achievement-popover");
    assert.equal(dialog.open,true);
    assert.match(dialog.textContent,/Grand Scholar/);
    assert.match(dialog.textContent,/Study for 500 hours/);
    dialog.querySelector("button").click();
    assert.equal(dialog.open,false);
    assert.equal(a.d.activeElement,card);
    assert.deepEqual(a.errors,[]);
  }finally{a.dom.window.close();}
});

test("achievement dismissal waits for exit motion and supports Escape",()=>{
  const a=open();
  try{
    a.w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
    a.d.getElementById("friendsTab").click();
    const card=a.d.querySelector(".achievement-card"),dialog=a.d.querySelector(".achievement-popover");
    card.click();
    const cancel=new a.w.Event("cancel",{cancelable:true});
    dialog.dispatchEvent(cancel);
    assert.equal(cancel.defaultPrevented,true);
    assert.equal(dialog.open,true);
    assert.equal(dialog.classList.contains("is-closing"),true);
    const end=new a.w.Event("animationend",{bubbles:true});
    Object.defineProperty(end,"animationName",{value:"achievement-out"});
    dialog.dispatchEvent(end);
    assert.equal(dialog.open,false);
    assert.equal(a.d.activeElement,card);
    assert.equal(dialog.classList.contains("is-closing"),false);
    assert.deepEqual(a.errors,[]);
  }finally{a.dom.window.close();}
});

test("profile editor saves theme and shares the chosen appearance",()=>{
  const a=open(),b=open();
  try{
    a.d.getElementById("friendsTab").click();click(a.d,"Edit profile");
    const editor=a.d.querySelector(".profile-editor");
    assert.ok(editor.querySelector('input[type="file"]'));
    editor.querySelector('[data-color="plum"]').click();
    assert.equal(editor.querySelector(".friends-avatar").dataset.color,"plum");
    editor.dispatchEvent(new a.w.Event("submit",{bubbles:true,cancelable:true}));
    assert.equal(a.state().friendsData.profile.color,"plum");
    click(a.d,"Share profile");
    const code=a.d.querySelector(".friends-dialog textarea").value;
    b.d.getElementById("friendsTab").click();click(b.d,"+ Add friend");
    const form=b.d.querySelector(".friends-dialog form");
    form.querySelector("textarea").value=code;
    form.dispatchEvent(new b.w.Event("submit",{bubbles:true,cancelable:true}));
    assert.equal(b.state().friendsData.friends[0].color,"plum");
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
  }finally{a.dom.window.close();b.dom.window.close();}
});

test("focus and rest count as one cycle only after the paired rest finishes",()=>{
  const a=open({schemaVersion:4,sessions:[],timer:{mode:"focus",running:true,endsAt:Date.now()-1000,
    startedAt:new Date(Date.now()-40*60000).toISOString(),durationMinutes:40,focusMinutes:40,restMinutes:5}});
  let b,c;
  try{
    let s=a.state();
    assert.equal(s.sessions.length,1);
    assert.equal(s.sessions[0].durationMinutes,40);
    assert.equal(s.sessions[0].cycleCompletedAt,undefined);
    s.timer.running=true;s.timer.endsAt=Date.now()-1000;s.timer.startedAt=new Date().toISOString();
    b=open(s);s=b.state();
    assert.ok(s.sessions[0].cycleCompletedAt);
    b.d.getElementById("friendsTab").click();
    const metrics=Array.from(b.d.querySelectorAll(".friends-metric strong"),n=>n.textContent);
    assert.deepEqual(metrics,["40m","1","1","1 day"]);
    c=open({...s,sessions:[{...s.sessions[0],cycleCompletedAt:undefined}],
      timer:{...s.timer,mode:"break",running:false,pendingSessionId:s.sessions[0].id}});
    c.d.getElementById("timerReset").click();
    assert.equal(c.state().timer.pendingSessionId,"");
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);assert.deepEqual(c.errors,[]);
  }finally{a.dom.window.close();b?.dom.window.close();c?.dom.window.close();}
});

test("profile codes import summaries, update existing friends and reject invalid codes",()=>{
  const a=open({sessions:[{id:"s",mode:"focus",date:today(),durationMinutes:40,cycleCompletedAt:new Date().toISOString()}]}),
    b=open();
  try{
    a.d.getElementById("friendsTab").click();
    click(a.d,"Share profile");
    const code=a.d.querySelector(".friends-dialog textarea").value;
    assert.ok(code.startsWith("PLU1."),JSON.stringify(a.errors));
    b.d.getElementById("friendsTab").click();click(b.d,"+ Add friend");
    const dialog=b.d.querySelector(".friends-dialog"),field=dialog.querySelector("textarea"),form=dialog.querySelector("form");
    field.value="bad";form.dispatchEvent(new b.w.Event("submit",{bubbles:true,cancelable:true}));
    assert.ok(dialog.querySelector('[role="alert"]').textContent);
    field.value=code;form.dispatchEvent(new b.w.Event("submit",{bubbles:true,cancelable:true}));
    assert.equal(b.d.querySelector(".friends-dialog"),null);
    assert.equal(b.state().friendsData.friends.length,1);
    assert.equal(b.d.querySelector(".friends-metric strong").textContent,"40m");
    click(b.d,"+ Add friend");
    const form2=b.d.querySelector(".friends-dialog form");
    form2.querySelector("textarea").value=code;
    form2.dispatchEvent(new b.w.Event("submit",{bubbles:true,cancelable:true}));
    assert.equal(b.state().friendsData.friends.length,1);
    assert.equal(b.d.querySelectorAll(".friends-heat-grid button").length,365);
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
  }finally{a.dom.window.close();b.dom.window.close();}
});
