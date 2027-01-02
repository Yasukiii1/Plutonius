(() => {
  const trigger=document.getElementById("appSettingsButton");
  if(!trigger)return;
  const ns="http://www.w3.org/2000/svg";
  const characters=[["sage","Sage"],["pip","Pip"],["miso","Miso"],["rowan","Rowan"],["wren","Wren"],["nori","Nori"],["pebble","Pebble"]];
  const scenes=[
    ["workspace","Study default","The original illustrated valley."],
    ["meadow","Meadow","Rolling hills in warm daylight."],
    ["coast","Coastal village","A lighthouse beside the water."],
    ["orchard","Orchard","Fruit trees along rolling fields."],
    ["city","City rooftops","A skyline at the edges of the page."],
    ["canyon","Canyon","Layered cliffs and open skies."]
  ];
  const key="plutonius-appearance-v1";
  let prefs={character:"sage",scene:"workspace"};
  try{
    const saved=JSON.parse(localStorage.getItem(key)||"{}");
    if(characters.some(([id])=>id===saved.character))prefs.character=saved.character;
    if(scenes.some(([id])=>id===saved.scene))prefs.scene=saved.scene;
  }catch{}
  function apply(){
    document.documentElement.dataset.scene=prefs.scene;
    document.querySelectorAll(".study-character use").forEach(use=>use.setAttribute("href","characters.svg#"+prefs.character));
  }
  function persist(){
    apply();
    try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}
  }
  apply();
  const dialog=document.createElement("dialog");
  dialog.className="app-settings";
  dialog.setAttribute("aria-labelledby","appSettingsTitle");
  dialog.innerHTML='<div class="settings-head"><h2 id="appSettingsTitle">Settings</h2><button type="button" class="settings-close" aria-label="Close settings">×</button></div><div class="settings-tabs" role="tablist" aria-label="Settings sections"></div><div class="settings-panels"></div><p class="settings-note" role="status" aria-live="polite"></p>';
  document.body.append(dialog);
  const tabs=dialog.querySelector(".settings-tabs"),panels=dialog.querySelector(".settings-panels");
  const status=dialog.querySelector(".settings-note");
  const tabNames=["Character","Background"];
  const tabButtons=[],tabPanels=[];
  function portrait(id){
    const svg=document.createElementNS(ns,"svg"),use=document.createElementNS(ns,"use");
    svg.setAttribute("viewBox",["rowan","wren","nori","pebble"].includes(id)?"0 0 100 120":"0 0 64 64");svg.setAttribute("aria-hidden","true");
    use.setAttribute("href","characters.svg#"+id);svg.append(use);return svg;
  }
  function selectTab(i,focus=false){
    tabButtons.forEach((b,n)=>{b.setAttribute("aria-selected",String(n===i));b.tabIndex=n===i?0:-1;});
    tabPanels.forEach((p,n)=>p.hidden=n!==i);
    status.textContent="";
    if(focus)tabButtons[i].focus();
  }
  function updateChoices(){
    dialog.querySelectorAll("[data-choice]").forEach(b=>{
      b.setAttribute("aria-pressed",String(prefs[b.dataset.group]===b.dataset.choice));
    });
  }
  tabNames.forEach((name,i)=>{
    const b=document.createElement("button");
    b.type="button";b.id="appearance-tab-"+i;b.textContent=name;b.setAttribute("role","tab");
    b.setAttribute("aria-controls","appearance-panel-"+i);
    b.addEventListener("click",()=>selectTab(i));
    b.addEventListener("keydown",e=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
      e.preventDefault();selectTab(e.key==="Home"?0:e.key==="End"?1:1-i,true);
    });
    tabs.append(b);tabButtons.push(b);
    const p=document.createElement("section");p.id="appearance-panel-"+i;
    p.setAttribute("role","tabpanel");p.setAttribute("aria-labelledby",b.id);
    const hint=document.createElement("p");hint.className="settings-hint";
    hint.textContent=i===0?"Choose your study companion.":"Choose a background for Study.";
    const grid=document.createElement("div");grid.className=i===0?"character-choices":"scene-choices";
    const items=i===0?characters:scenes;
    items.forEach(([id,label,description])=>{
      const choice=document.createElement("button");choice.type="button";
      choice.className="appearance-choice";choice.dataset.choice=id;choice.dataset.group=i===0?"character":"scene";
      const art=document.createElement("span");art.className=i===0?"character-art":"scene-art";
      if(i===0)art.append(portrait(id));else {
        art.dataset.scene=id;
        const svg=document.createElementNS(ns,"svg"),use=document.createElementNS(ns,"use");
        svg.setAttribute("viewBox","0 0 180 64");svg.setAttribute("aria-hidden","true");
        use.setAttribute("href","scene-previews.svg#"+id);svg.append(use);art.append(svg);
      }
      const title=document.createElement("strong");title.textContent=label;
      choice.append(art,title);
      if(description){const desc=document.createElement("small");desc.textContent=description;choice.append(desc);}
      choice.addEventListener("click",()=>{
        prefs[choice.dataset.group]=id;persist();updateChoices();status.textContent=label+" selected.";
      });
      grid.append(choice);
    });
    p.append(hint,grid);panels.append(p);tabPanels.push(p);
  });
  selectTab(0);updateChoices();
  let closing=false;
  function close(){
    if(closing||!dialog.open)return;
    closing=true;
    const reduce=document.documentElement.dataset.motion==="system"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(reduce){dialog.close();return;}
    dialog.classList.add("is-closing");
    setTimeout(()=>{if(dialog.open)dialog.close();},200);
  }
  trigger.addEventListener("click",()=>{closing=false;dialog.classList.remove("is-closing");selectTab(0);dialog.showModal();});
  dialog.querySelector(".settings-close").addEventListener("click",close);
  dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
  dialog.addEventListener("click",e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
  });
  dialog.addEventListener("close",()=>{closing=false;dialog.classList.remove("is-closing");trigger.focus();});
})();
