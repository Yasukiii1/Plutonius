/* Desktop calendar. Study blocks share the dashboard's existing local state. */
function createDesktopPlanner(api){
  const {getState,todayKey,parseDate,subjectById,subjectName,formatTime,formatMinutes,ensureRepeats,
    openScheduleDialog,openDeleteConfirmation,showToast,update,getSubjects,saveQuickBlock,blockColor,blockPatternImage}=api;
  const $=id=>document.getElementById(id);
  const node=(tag,cls,text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
  };
  const button=(cls,text,action)=>{
    const b=node("button",cls,text);b.type="button";b.addEventListener("click",action);return b;
  };
  const shift=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
  const monday=d=>shift(d,-((d.getDay()+6)%7));
  const fmt=(d,options)=>d.toLocaleDateString("en-GB",options);
  let selected=todayKey(),mode="month",workspace="study",animations=[],transition=0;
  let calendarDirty=true,calendarIdleCancel=null;
  let gridMotion=null,gridTimer=0,modeEffects=[];
  const motionAllowed=()=>document.documentElement.dataset.motion!=="system"||
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const ease="cubic-bezier(.22,1,.36,1)";
  const durationEffects=new WeakMap();
  function rangeClock(minutes){
    const n=((Math.round(minutes)%1440)+1440)%1440,h=Math.floor(n/60),m=n%60;
    return (h%12||12)+(m?":"+String(m).padStart(2,"0"):"")+(h<12?"am":"pm");
  }
  function timeMinutes(time){
    const [h,m]=String(time||"00:00").split(":").map(Number);
    return (h||0)*60+(m||0);
  }
  function rangeText(start,length){return rangeClock(start)+" – "+rangeClock(start+Number(length||0));}
  function renderRange(element,start,length,animate=false){
    if(!element)return;
    const hour=Math.floor((start+Number(length||0))/60),previous=element.dataset.endHour;
    element.dataset.endHour=String(hour);element.textContent=rangeText(start,length);
    if(animate&&previous!==undefined&&previous!==String(hour)){
      durationEffects.get(element)?.cancel();
      const effect=play(element,[{opacity:.45,transform:"translateY(2px)"},{opacity:1,transform:"translateY(0)"}],150);
      if(effect){durationEffects.set(element,effect);effect.finished.then(()=>{
        if(durationEffects.get(element)===effect){effect.cancel();durationEffects.delete(element);}
      }).catch(()=>{});}
    }
  }
  function play(element,frames,duration=420){
    if(!motionAllowed())return null;
    if(typeof element.animate==="function"){
      try{return element.animate(frames,{duration,easing:ease,fill:"both"});}catch{}
    }
    // CSS fallback for older desktop WebViews.
    const first=frames[0],last=frames[frames.length-1];
    element.style.setProperty("--pm-from-opacity",first.opacity??1);
    element.style.setProperty("--pm-to-opacity",last.opacity??1);
    element.style.setProperty("--pm-from-transform",first.transform||"none");
    element.style.setProperty("--pm-to-transform",last.transform||"none");
    element.style.setProperty("--pm-duration",duration+"ms");
    element.classList.add("planner-motion-fallback");
    let timer;
    const cancel=()=>{
      clearTimeout(timer);element.classList.remove("planner-motion-fallback");
      ["--pm-from-opacity","--pm-to-opacity","--pm-from-transform","--pm-to-transform","--pm-duration"].forEach(p=>element.style.removeProperty(p));
    };
    const finished=new Promise(resolve=>{timer=setTimeout(resolve,duration);});
    return {cancel,finished};
  }
  function clearGridMotion(){
    clearTimeout(gridTimer);
    modeEffects.forEach(a=>a.cancel());modeEffects=[];
    if(!gridMotion)return;
    gridMotion.animations.forEach(a=>a.cancel());
    gridMotion.overlay.remove();gridMotion=null;
  }
  function revealScheduleMode(next){
    clearGridMotion();
    mode=next;refresh(true);
    const view=$("plannerView"),grid=$("plannerGrid");
    view.dataset.scheduleMode=next;
    if(!motionAllowed())return;
    const effect=play(grid,[
      {opacity:.3,transform:"translateY(-5px)",clipPath:"inset(0 0 96% 0 round 12px)"},
      {opacity:1,transform:"translateY(0)",clipPath:"inset(0 0 0 0 round 12px)"}
    ],next==="day"?360:480);
    if(effect)modeEffects.push(effect);
    const headings=[...grid.querySelectorAll(".planner-day-heading")];
    headings.forEach((heading,i)=>{
      if(typeof heading.animate!=="function")return;
      const a=heading.animate([{opacity:0,transform:"translateY(-5px) rotate(-2deg)"},
        {opacity:1,transform:"translateY(0) rotate(0)"}],
        {duration:250,delay:i*22,easing:ease,fill:"backwards"});
      modeEffects.push(a);
    });
    const current=modeEffects;
    Promise.all(current.map(a=>a.finished)).then(()=>{
      if(modeEffects===current){current.forEach(a=>a.cancel());modeEffects=[];}
    }).catch(()=>{});
  }
  function changeCalendar(change,direction=1){
    clearGridMotion();
    const grid=$("plannerGrid");
    if(!motionAllowed()||$("plannerView").hidden){change();return;}
    const overlay=grid.cloneNode(true),scroll=grid.scrollTop;
    overlay.removeAttribute("id");
    overlay.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id"));
    overlay.classList.add("planner-grid-exit");overlay.inert=true;overlay.setAttribute("aria-hidden","true");
    Object.assign(overlay.style,{left:grid.offsetLeft+"px",top:grid.offsetTop+"px",width:grid.offsetWidth+"px",height:grid.offsetHeight+"px"});
    grid.parentElement.append(overlay);overlay.scrollTop=scroll;
    change();
    const content=grid.firstElementChild;
    const effects=[
      play(overlay,[{opacity:1,transform:"translateX(0)"},{opacity:0,transform:"translateX("+(-direction*22)+"px)"}]),
      content&&play(content,[{opacity:0,transform:"translateX("+(direction*24)+"px) scale(.99)"},{opacity:1,transform:"translateX(0) scale(1)"}])
    ].filter(Boolean);
    gridMotion={overlay,animations:effects};
    gridTimer=window.setTimeout(clearGridMotion,460);
  }
  let slotSource=null,slotAnchor=null,quickPositionFrame=0;
  const mobileQuick=()=>window.matchMedia?.("(max-width: 700px), (pointer: coarse)").matches||window.innerWidth<=700;
  function positionQuick(){
    const popup=$("quickBlock");
    if(popup.hidden||!slotAnchor)return;
    if(mobileQuick()){
      // Safari's layout viewport stays tall when the keyboard opens.
      const viewport=window.visualViewport;
      const width=viewport?.width||window.innerWidth,height=viewport?.height||window.innerHeight;
      const x=viewport?.offsetLeft||0,y=viewport?.offsetTop||0;
      popup.style.setProperty("--quick-visible-width",width+"px");
      popup.style.setProperty("--quick-visible-height",height+"px");
      const boxWidth=popup.offsetWidth||Math.min(440,width-24);
      const boxHeight=popup.offsetHeight||Math.min(320,height-24);
      popup.style.left=Math.max(x+12,x+(width-boxWidth)/2)+"px";
      popup.style.top=Math.max(y+12,y+(height-boxHeight)/2)+"px";
      return;
    }
    popup.style.removeProperty("--quick-visible-width");popup.style.removeProperty("--quick-visible-height");
    const width=popup.offsetWidth||320,height=popup.offsetHeight||300;
    const {x,y}=slotAnchor;
    const left=x+14+width<=window.innerWidth-12?x+14:x-width-14;
    popup.style.left=Math.max(12,Math.min(left,window.innerWidth-width-12))+"px";
    popup.style.top=Math.max(12,Math.min(y-20,window.innerHeight-height-12))+"px";
    const bounds=popup.getBoundingClientRect();
    popup.style.setProperty("--quick-origin",Math.max(0,Math.min(width,x-bounds.left))+"px "+Math.max(0,Math.min(height,y-bounds.top))+"px");
  }
  function queueQuickPosition(){
    if(quickPositionFrame||$("quickBlock").hidden)return;
    quickPositionFrame=requestAnimationFrame(()=>{quickPositionFrame=0;positionQuick();});
  }
  const itemsFor=key=>getState().schedule.filter(b=>b.date===key)
    .sort((a,b)=>String(a.time).localeCompare(String(b.time)));
  const color=(element,item)=>{
    const c=blockColor(item);
    if(c)element.style.setProperty("--block-color",c);
  };
  function selectDate(key){
    closeQuick(false);clearGridMotion();selected=key;refresh(true);
  }
  function openBlock(id,source){
    const item=getState().schedule.find(b=>b.id===id);
    if(!item)return;
    openScheduleDialog(id,source);
  }
  function chip(item){
    const chip=node("span","planner-chip"+(item.done?" is-done":""),subjectName(item.subjectId));
    color(chip,item);
    const pattern=blockPatternImage(item.patternId);
    if(pattern){chip.style.backgroundImage=pattern;chip.style.backgroundSize="120px 68px";}
    chip.title=item.title;return chip;
  }
  function monthGrid(){
    const date=parseDate(selected),first=new Date(date.getFullYear(),date.getMonth(),1);
    const start=monday(first),days=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
    const count=Math.ceil((((first.getDay()+6)%7)+days)/7)*7;
    const wrap=node("div"),head=node("div","planner-weekdays"),grid=node("div","planner-month");
    ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].forEach(day=>head.append(node("span","",day)));
    for(let i=0;i<count;i++){
      const d=shift(start,i),key=todayKey(d),items=itemsFor(key);
      if(d.getMonth()!==date.getMonth()){
        const blank=node("div","planner-cell is-outside");blank.setAttribute("aria-hidden","true");grid.append(blank);continue;
      }
      const cell=button("planner-cell","",()=>selectDate(key));
      cell.classList.toggle("is-selected",key===selected);
      cell.classList.toggle("is-today",key===todayKey());
      cell.setAttribute("aria-pressed",String(key===selected));
      cell.setAttribute("aria-label",fmt(d,{weekday:"long",day:"numeric",month:"long",year:"numeric"})+", "+items.length+" blocks");
      cell.append(node("span","planner-number",d.getDate()));
      items.slice(0,2).forEach(item=>cell.append(chip(item)));
      if(items.length>2)cell.append(node("span","planner-chip more","+"+(items.length-2)+" more"));
      grid.append(cell);
    }
    wrap.append(head,grid);return wrap;
  }
  function blockCard(item,compact=false){
    const card=button("planner-block"+(item.done?" is-done":""),"",()=>openBlock(item.id,card));
    color(card,item);
    const pattern=blockPatternImage(item.patternId);
    card.style.backgroundImage=pattern;
    if(pattern)card.style.backgroundSize="120px 68px";
    const meta=node("small","");
    const range=node("span","planner-block-time");renderRange(range,timeMinutes(item.time),item.durationMinutes);
    meta.append(range);
    card.append(node("strong","",item.title),meta);
    card.title=item.title+" · "+rangeText(timeMinutes(item.time),item.durationMinutes);
    if(!compact){
      card.append(node("small","",subjectName(item.subjectId)+(item.done?" · Completed":"")));
      if(item.description)card.append(node("p","",item.description));
    }
    return card;
  }
  function agenda(){
    const items=itemsFor(selected),total=items.reduce((sum,b)=>sum+(Number(b.durationMinutes)||0),0);
    $("plannerDayTitle").textContent=fmt(parseDate(selected),{weekday:"short",day:"numeric",month:"short"});
    $("plannerDaySummary").textContent=formatMinutes(total)+" planned · "+items.length+" "+(items.length===1?"block":"blocks");
    const list=$("plannerBlocks");list.replaceChildren();
    if(!items.length)list.append(node("p","planner-empty","No study blocks planned."));
    items.forEach(item=>{
      const row=node("div","planner-agenda-row"),card=blockCard(item);
      row.append(card);
      {
        const actions=node("div","planner-block-actions");
        const done=button("",item.done?"Mark planned":"Mark done",()=>{item.done=!item.done;update();});
        const edit=button("","Edit",()=>openBlock(item.id,edit));
        const del=button("","Delete",()=>{
          openDeleteConfirmation(item.id,row,del);
        });
        actions.append(done,edit,del);row.append(actions);
      }
      list.append(row);
    });
    $("plannerAdd").disabled=false;
    $("plannerAdd").title="Plan a study block for the selected day";
  }
  function closeQuick(restore=true){
    const popup=$("quickBlock");
    if(popup.hidden)return;
    popup.hidden=true;
    if(quickPositionFrame){cancelAnimationFrame(quickPositionFrame);quickPositionFrame=0;}
    const source=slotSource;slotSource=null;slotAnchor=null;
    source?.classList.remove("is-slot-active");
    if(restore)source?.focus({preventScroll:true});
  }
  function openQuick(day,time,source,event){
    closeQuick(false);clearGridMotion();
    selected=day;agenda();
    document.querySelectorAll(".planner-day-heading").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.date===day)));
    document.querySelectorAll(".planner-track").forEach(t=>t.classList.toggle("is-selected-day",t.dataset.date===day));
    slotSource=source;source.classList.add("is-slot-active");
    $("quickTitle").value="";
    $("quickDay").removeAttribute("min");$("quickDay").value=day;$("quickTime").value=time;
    $("quickDuration").value="25";
    const subjects=$("quickSubject");subjects.replaceChildren();
    getSubjects().forEach(s=>{const o=node("option","",s.name);o.value=s.id;subjects.append(o);});
    const preferred=getState().timer?.subjectId;
    if(preferred)subjects.value=preferred;
    const popup=$("quickBlock");popup.hidden=false;
    const rect=source.getBoundingClientRect();
    const x=event.detail?event.clientX:rect.left+Math.min(60,rect.width/2);
    const y=event.detail?event.clientY:rect.top;
    slotAnchor={top:rect.top,left:rect.left,x,y};
    positionQuick();
    // On phones, open the keyboard only when the title is tapped.
    if(!mobileQuick())$("quickTitle").focus({preventScroll:true});
  }
  function quickDraft(){
    return {title:$("quickTitle").value,date:$("quickDay").value,time:$("quickTime").value,
      subjectId:$("quickSubject").value,durationMinutes:Number($("quickDuration").value)};
  }
  $("quickClose").addEventListener("click",()=>closeQuick());
  $("quickBlockForm").addEventListener("submit",event=>{
    event.preventDefault();
    if(saveQuickBlock(quickDraft()))closeQuick(false);
    else showToast("Enter a title and a valid date, time and subject.");
  });
  $("quickMore").addEventListener("click",()=>{
    const draft=quickDraft(),source=slotSource;
    if(!draft.date||!draft.time){showToast("Choose a valid date and time.");return;}
    closeQuick(false);openScheduleDialog("",source,draft.date,draft);
  });
  document.addEventListener("pointerdown",event=>{
    if(!$("quickBlock").hidden&&!$("quickBlock").contains(event.target)&&!event.target.closest(".planner-slot"))closeQuick(false);
  });
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("quickBlock").hidden){event.preventDefault();closeQuick();}});
  $("plannerGrid").addEventListener("scroll",()=>{
    if(!slotSource||!slotAnchor)return;
    if(mobileQuick()){queueQuickPosition();return;}
    const rect=slotSource.getBoundingClientRect();
    if(Math.abs(rect.top-slotAnchor.top)>1||Math.abs(rect.left-slotAnchor.left)>1)closeQuick(false);
  },{passive:true});
  window.addEventListener("resize",queueQuickPosition,{passive:true});
  window.visualViewport?.addEventListener("resize",queueQuickPosition,{passive:true});
  window.visualViewport?.addEventListener("scroll",queueQuickPosition,{passive:true});
  // Pointer gestures operate in calendar minutes, with five-minute snapping.
  const snap=n=>Math.round(n/5)*5;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const clockTime=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  let gesture=null,suppressCard=null;
  let blockMenu=null,menuSource=null;
  function closeBlockMenu(restore=false){
    if(!blockMenu)return;
    blockMenu.remove();blockMenu=null;
    menuSource?.setAttribute("aria-expanded","false");
    if(restore)menuSource?.focus({preventScroll:true});
    menuSource=null;
  }
  function showBlockMenu(item,card,x,y){
    closeBlockMenu();closeQuick(false);clearGridMotion();
    const menu=node("div","planner-context-menu");
    menu.setAttribute("role","menu");menu.setAttribute("aria-label","Actions for "+item.title);
    const action=(label,path,run,danger=false)=>{
      const b=button("planner-context-action"+(danger?" is-danger":""),"",()=>{
        closeBlockMenu();run();
      });
      b.setAttribute("role","menuitem");
      const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");
      icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");
      const stroke=document.createElementNS("http://www.w3.org/2000/svg","path");
      stroke.setAttribute("d",path);icon.append(stroke);b.append(icon,node("span","",label));return b;
    };
    menu.append(
      action("Edit","m4 20 4-1 11-11-3-3L5 16Z M14 7l3 3",()=>openBlock(item.id,card)),
      action("Delete","M4 7h16 M9 7V4h6v3 M7 7l1 13h8l1-13 M10 10v7 M14 10v7",()=>{
        openDeleteConfirmation(item.id,card,card);
      },true)
    );
    document.body.append(menu);blockMenu=menu;menuSource=card;
    card.setAttribute("aria-haspopup","menu");card.setAttribute("aria-expanded","true");
    const viewport=window.visualViewport, left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0;
    const width=viewport?.width||window.innerWidth,height=viewport?.height||window.innerHeight;
    menu.style.left=clampMenu(x,left+8,left+width-(menu.offsetWidth||164)-8)+"px";
    menu.style.top=clampMenu(y,top+8,top+height-(menu.offsetHeight||88)-8)+"px";
    menu.addEventListener("keydown",event=>{
      const buttons=Array.from(menu.querySelectorAll("button")),index=buttons.indexOf(document.activeElement);
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();closeBlockMenu(true);}
      else if(event.key==="Tab")closeBlockMenu(true);
      else if(["ArrowDown","ArrowUp","Home","End"].includes(event.key)){
        event.preventDefault();
        const next=event.key==="Home"?0:event.key==="End"?buttons.length-1:
          (index+(event.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length;
        buttons[next].focus();
      }
    });
    menu.querySelector("button").focus({preventScroll:true});
  }
  function clampMenu(n,lo,hi){return Math.max(lo,Math.min(n,Math.max(lo,hi)));}
  document.addEventListener("pointerdown",event=>{if(blockMenu&&!blockMenu.contains(event.target))closeBlockMenu();},true);
  document.addEventListener("contextmenu",event=>{if(blockMenu&&!blockMenu.contains(event.target))closeBlockMenu();},true);
  window.addEventListener("resize",()=>closeBlockMenu());
  window.addEventListener("scroll",()=>closeBlockMenu(),{passive:true});
  $("plannerGrid").addEventListener("scroll",()=>closeBlockMenu(),{passive:true});
  function attachBlockGestures(card,item){
    card.classList.add("is-gesturable");
    card.setAttribute("aria-haspopup","menu");card.setAttribute("aria-expanded","false");
    card.addEventListener("contextmenu",event=>{
      event.preventDefault();event.stopPropagation();showBlockMenu(item,card,event.clientX,event.clientY);
    });
    card.addEventListener("keydown",event=>{
      if(event.key==="ContextMenu"||(event.shiftKey&&event.key==="F10")){
        event.preventDefault();const r=card.getBoundingClientRect();showBlockMenu(item,card,r.left+8,r.top+8);
      }
    });
    const edgeAt=(y,r)=>y-r.top<=Math.min(7,r.height/4)?"top":
      r.bottom-y<=Math.min(7,r.height/4)?"bottom":"move";
    card.addEventListener("pointermove",event=>{
      if(!gesture){const r=card.getBoundingClientRect();card.style.cursor=edgeAt(event.clientY,r)==="move"?"grab":"ns-resize";}
    });
    card.addEventListener("click",event=>{
      if(suppressCard===card){event.preventDefault();event.stopImmediatePropagation();suppressCard=null;}
    },true);
    card.addEventListener("pointerdown",event=>{
      if(event.button!==0||gesture)return;
      clearGridMotion();
      const rect=card.getBoundingClientRect(),kind=edgeAt(event.clientY,rect);
      const [h,m]=String(item.time||"00:00").split(":").map(Number);
      gesture={card,item,kind,pointer:event.pointerId,x:event.clientX,y:event.clientY,
        lastX:event.clientX,lastY:event.clientY,rect,start:(h||0)*60+(m||0),length:Math.min(1440,Number(item.durationMinutes)||25),
        trackTop:card.closest(".planner-track").getBoundingClientRect().top,
        day:item.date,active:false,preview:null,ghost:null,frame:0};
    });
  }
  // Allocate lanes per connected overlap group, so an unrelated busy hour
  // never narrows the rest of the day.
  function layoutEntries(entries){
    const groups=[];
    entries.sort((a,b)=>a.start-b.start||b.length-a.length||String(a.item.id).localeCompare(String(b.item.id)));
    for(const entry of entries){
      let group=groups[groups.length-1];
      if(!group||entry.start>=group.end){
        group={start:entry.start,end:entry.start,ends:[],entries:[]};groups.push(group);
      }
      let lane=group.ends.findIndex(end=>end<=entry.start);
      if(lane<0)lane=group.ends.length;
      group.ends[lane]=entry.start+entry.length;group.end=Math.max(group.end,entry.start+entry.length);
      entry.lane=lane;entry.group=group;group.entries.push(entry);
    }
    return groups;
  }
  function placement(entry){
    const count=Math.min(2,entry.group.ends.length);
    return count===1?{left:0,width:100}:{left:Math.min(entry.lane,count-1)*38/(count-1),width:62};
  }
  function positionCard(card,entry){
    const p=placement(entry);
    card.style.left="calc("+p.left+"% + 2px)";
    card.style.width="calc("+p.width+"% - 4px)";
    card.style.setProperty("--lane-index",String(Math.min(entry.lane,1)+2));
  }
  function entriesForTrack(day){
    return itemsFor(day).map(item=>{
      const [h,m]=String(item.time||"00:00").split(":").map(Number);
      const start=(h||0)*60+(m||0);
      return {item,start,length:Math.min(Number(item.durationMinutes)||25,1440-start)};
    });
  }
  function showStack(group,source){
    const dialog=node("dialog","dialog planner-stack-dialog");
    const inner=node("div","dialog-inner"),head=node("div","dialog-head");
    const title=node("h2","","Overlapping blocks");title.id="plannerStackTitle";
    dialog.setAttribute("aria-labelledby",title.id);
    const close=()=>{if(dialog.open&&dialog.close)dialog.close();dialog.remove();};
    const dismiss=button("dialog-close","×",close);dismiss.setAttribute("aria-label","Close overlapping blocks");
    head.append(title,dismiss);inner.append(head);
    group.entries.forEach(({item})=>{
      const row=button("planner-stack-row",item.title+" · "+rangeText(timeMinutes(item.time),item.durationMinutes),()=>{
        close();openBlock(item.id,source);
      });
      color(row,item);inner.append(row);
    });
    dialog.append(inner);document.body.append(dialog);
    dialog.addEventListener("cancel",event=>{event.preventDefault();close();source.focus();});
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
  }
  function measureGesture(g){
    const grid=$("plannerGrid");
    g.gridRect=grid.getBoundingClientRect();
    g.tracks=Array.from(grid.querySelectorAll(".planner-track"),track=>({track,rect:track.getBoundingClientRect()}));
  }
  function trackAt(g,x){
    const tracks=g.tracks;
    return tracks.find(({rect:r})=>x>=r.left&&x<=r.right)||
      (x<tracks[0]?.rect.left?tracks[0]:tracks[tracks.length-1]);
  }
  function updateGesture(){
    const g=gesture;if(!g||!g.active)return;
    const original=g.card.closest(".planner-track");
    const entry=g.kind==="move"?trackAt(g,g.lastX):g.tracks.find(t=>t.track===original);
    if(!entry)return;
    const {track,rect:r}=entry,perMinute=r.height/1440;
    if(!perMinute)return;
    let start=g.start,length=g.length;
    if(g.kind==="move"){
      start=clamp(snap((g.lastY-r.top-(g.y-g.rect.top))/perMinute),0,1440-length);
    }else{
      const delta=snap(((g.lastY-r.top)-(g.y-g.trackTop))/perMinute);
      if(g.kind==="top"){
        const end=Math.min(1440,g.start+g.length);
        start=clamp(g.start+delta,0,end-5);length=end-start;
      }else length=clamp(g.length+delta,5,1440-g.start);
    }
    const changed=g.targetStart!==start||g.targetLength!==length||g.track!==track;
    g.targetStart=start;g.targetLength=length;g.day=track.dataset.date;g.track=track;
    if(g.preview.parentElement!==track)track.append(g.preview);
    if(changed){
      const candidate={item:g.item,start,length};
      layoutEntries([...entriesForTrack(g.day).filter(e=>e.item.id!==g.item.id),candidate]);
      const p=placement(candidate);
      g.placement=p;
      g.preview.style.left="calc("+p.left+"% + 2px)";
      g.preview.style.width="calc("+p.width+"% - 4px)";
      g.preview.style.top="calc(var(--hour-height) * "+start/60+")";
      g.preview.style.height="calc(var(--hour-height) * "+length/60+")";
      renderRange(g.previewTime,start,length,true);
      renderRange(g.ghostTime,start,length,true);
    }
    const p=g.placement||{left:0,width:100};
    const left=r.left+r.width*p.left/100+2,width=Math.max(20,r.width*p.width/100-4);
    if(g.ghost.style.width!==width+"px")g.ghost.style.width=width+"px";
    if(g.kind==="move"){
      const top=clamp(g.lastY-(g.y-g.rect.top),r.top,r.top+(1440-length)*perMinute);
      g.ghost.style.transform="translate3d("+(left-g.rect.left)+"px,"+(top-g.rect.top)+"px,0)";
    }else{
      const rawDelta=((g.lastY-r.top)-(g.y-g.trackTop))/perMinute;
      const end=Math.min(1440,g.start+g.length);
      const liveStart=g.kind==="top"?clamp(g.start+rawDelta,0,end-5):g.start;
      const liveLength=g.kind==="top"?end-liveStart:clamp(g.length+rawDelta,5,1440-g.start);
      const top=r.top+liveStart*perMinute;
      g.ghost.style.transform="translate3d("+(left-g.rect.left)+"px,"+(top-g.rect.top)+"px,0)";
      const height=Math.max(5,liveLength*perMinute)+"px";
      if(g.ghost.style.height!==height)g.ghost.style.height=height;
    }
  }
  function gestureFrame(){
    const g=gesture;if(!g||!g.active)return;
    g.frame=0;
    const grid=$("plannerGrid"),r=g.gridRect;
    let scrolling=false;
    if(g.lastX>=r.left&&g.lastX<=r.right){
      const speed=g.lastY<r.top+70?-8:g.lastY>r.bottom-36?8:0;
      if(speed){
        const before=grid.scrollTop;grid.scrollTop+=speed;
        if(grid.scrollTop!==before){measureGesture(g);scrolling=true;}
      }
    }
    updateGesture();
    if(scrolling)g.frame=requestAnimationFrame(gestureFrame);
  }
  function queueGesture(){
    if(gesture?.active&&!gesture.frame)gesture.frame=requestAnimationFrame(gestureFrame);
  }
  function beginGesture(g){
    g.active=true;closeQuick(false);clearGridMotion();
    measureGesture(g);
    document.body.classList.add("planner-is-dragging");
    g.card.classList.add("is-gesture-source");
    try{g.card.setPointerCapture(g.pointer);}catch{}
    const ghost=g.card.cloneNode(true);
    ghost.classList.add("planner-gesture-ghost");ghost.classList.remove("is-gesture-source");
    ghost.setAttribute("aria-hidden","true");ghost.tabIndex=-1;ghost.inert=true;
    Object.assign(ghost.style,{left:g.rect.left+"px",top:g.rect.top+"px",width:g.rect.width+"px",
      height:g.rect.height+"px",transformOrigin:"top left"});
    document.body.append(ghost);g.ghost=ghost;
    g.ghostTime=ghost.querySelector(".planner-block-time");
    g.preview=node("div","planner-drop-preview");g.preview.setAttribute("aria-hidden","true");
    g.previewTime=node("span","planner-block-time");
    renderRange(g.previewTime,g.start,g.length);
    g.preview.append(g.previewTime);
  }
  document.addEventListener("pointermove",event=>{
    const g=gesture;if(!g||event.pointerId!==g.pointer)return;
    g.lastX=event.clientX;g.lastY=event.clientY;
    if(!g.active&&Math.hypot(g.lastX-g.x,g.lastY-g.y)>=5)beginGesture(g);
    if(g.active){event.preventDefault();queueGesture();}
  },{passive:false});
  function endGesture(cancel=false){
    const g=gesture;if(!g)return;
    gesture=null;cancelAnimationFrame(g.frame);
    if(!g.active)return;
    suppressCard=g.card;setTimeout(()=>{if(suppressCard===g.card)suppressCard=null;},350);
    document.body.classList.remove("planner-is-dragging");
    g.card.classList.remove("is-gesture-source");
    try{g.card.releasePointerCapture(g.pointer);}catch{}
    const preview=g.preview?.getBoundingClientRect(),from=g.ghost.getBoundingClientRect();
    g.preview?.remove();
    if(!cancel&&g.track&&g.targetStart!==undefined){
      const time=clockTime(g.targetStart);
      if(g.item.date!==g.day||g.item.time!==time||Number(g.item.durationMinutes)!==g.targetLength){
        g.item.date=g.day;g.item.time=time;g.item.durationMinutes=g.targetLength;
        selected=g.day;getState().selectedDate=g.day;
        $("scheduleDate").value=g.day;update();
      }
    }
    if(!cancel&&preview&&from.width&&from.height&&motionAllowed()){
      // Rebase the compositor transform before the existing drop animation.
      Object.assign(g.ghost.style,{left:from.left+"px",top:from.top+"px",transform:"none"});
      const dx=preview.left-from.left,dy=preview.top-from.top;
      const sx=preview.width/from.width,sy=preview.height/from.height;
      const effect=play(g.ghost,[{opacity:1,transform:"translate(0,0) scale(1)"},
        {opacity:0,transform:"translate("+dx+"px,"+dy+"px) scale("+sx+","+sy+")"}],190);
      setTimeout(()=>{effect?.cancel();g.ghost.remove();},220);
    }else g.ghost.remove();
  }
  document.addEventListener("pointerup",event=>{
    if(!gesture||event.pointerId!==gesture.pointer)return;
    if(gesture.active){gesture.lastX=event.clientX;gesture.lastY=event.clientY;updateGesture();}
    endGesture();
  });
  $("plannerGrid").addEventListener("scroll",()=>{
    if(gesture?.active){measureGesture(gesture);queueGesture();}
  },{passive:true});
  document.addEventListener("pointercancel",event=>{if(gesture&&event.pointerId===gesture.pointer)endGesture(true);});
  window.addEventListener("blur",()=>endGesture(true));
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&gesture){event.preventDefault();endGesture(true);}});
  function timeGrid(){
    const d=parseDate(selected),start=mode==="week"?monday(d):d;
    const days=Array.from({length:mode==="week"?7:1},(_,i)=>shift(start,i));
    const grid=node("div","planner-week"+(mode==="day"?" planner-single-day":""));
    grid.append(node("div","planner-week-head","Time"));
    days.forEach(day=>{
      const head=node("div","planner-week-head"),key=todayKey(day);
      const b=button("planner-day-heading","",()=>selectDate(key));
      b.dataset.date=key;
      b.append(node("small","",fmt(day,{weekday:"short"})),node("strong","",day.getDate()));
      if(key===todayKey())b.classList.add("is-today");
      b.setAttribute("aria-pressed",String(key===selected));head.append(b);grid.append(head);
    });
    const hours=node("div","planner-hours");
    for(let h=0;h<24;h++)hours.append(node("span","",String(h).padStart(2,"0")+":00"));
    grid.append(hours);
    days.forEach(day=>{
      const key=todayKey(day),track=node("div","planner-track"+(day.getDay()===0||day.getDay()===6?" is-weekend":""));
      track.dataset.date=key;track.classList.toggle("is-selected-day",key===selected);
      for(let hour=0;hour<24;hour++){
        const slot=button("planner-slot","",event=>{
          const rect=slot.getBoundingClientRect();
          const fraction=event.detail===0?0:Math.max(0,Math.min(.999,(event.clientY-rect.top)/(rect.height||1)));
          const minutes=Math.floor(fraction*4)*15;
          const time=String(hour).padStart(2,"0")+":"+String(minutes).padStart(2,"0");
          openQuick(key,time,slot,event);
        });
        slot.setAttribute("aria-label","Plan "+fmt(day,{weekday:"long",day:"numeric",month:"long"})+" at "+String(hour).padStart(2,"0")+":00");
        slot.tabIndex=hour===8?0:-1;
        slot.disabled=false;
        slot.addEventListener("keydown",event=>{
          if(event.key!=="ArrowUp"&&event.key!=="ArrowDown")return;
          event.preventDefault();
          const next=track.children[hour+(event.key==="ArrowUp"?-1:1)];
          if(next instanceof HTMLButtonElement)next.focus();
        });
        track.append(slot);
      }
      const groups=layoutEntries(entriesForTrack(key));
      groups.forEach(group=>{
      group.entries.filter(entry=>entry.lane<2).forEach(entry=>{
        const {item,start,length}=entry;
        const card=blockCard(item,true);
        card.classList.toggle("is-short",length<=20);
        card.classList.toggle("is-tall",length>=45);
        attachBlockGestures(card,item);
        card.style.top="calc(var(--hour-height) * "+start/60+")";
        card.style.height="calc(var(--hour-height) * "+Math.min(length,1440-start)/60+")";
        positionCard(card,entry);
        track.append(card);
      });
      const hidden=group.entries.filter(entry=>entry.lane>=2).length;
      if(hidden){
        const more=button("planner-stack-more","+"+hidden+" more",()=>showStack(group,more));
        const firstHidden=group.entries.find(entry=>entry.lane>=2);
        more.style.top="calc(var(--hour-height) * "+firstHidden.start/60+" + 2px)";
        more.setAttribute("aria-label","View all "+group.entries.length+" overlapping blocks");
        track.append(more);
      }
      });
      grid.append(track);
    });
    return grid;
  }
  function refresh(force=false){
    const view=$("plannerView");
    if(!force&&view.hidden){
      calendarDirty=true;
      if(!calendarIdleCancel){
        const refreshWhenIdle=()=>{
          calendarIdleCancel=null;
          if(view.hidden&&calendarDirty)refresh(true);
        };
        if(typeof window.requestIdleCallback==="function"){
          const id=window.requestIdleCallback(refreshWhenIdle,{timeout:900});
          calendarIdleCancel=()=>window.cancelIdleCallback?.(id);
        }else{
          const id=window.setTimeout(refreshWhenIdle,120);
          calendarIdleCancel=()=>window.clearTimeout(id);
        }
      }
      return;
    }
    calendarIdleCancel?.();
    calendarIdleCancel=null;
    closeBlockMenu();
    const d=parseDate(selected),start=monday(d),end=shift(start,6);
    const first=mode==="month"?new Date(d.getFullYear(),d.getMonth(),1):mode==="week"?start:d;
    const last=mode==="month"?new Date(d.getFullYear(),d.getMonth()+1,0):mode==="week"?end:d;
    ensureRepeats(todayKey(first),todayKey(last));
    $("plannerCaption").textContent={month:"MONTHLY SCHEDULE",week:"WEEKLY SCHEDULE",day:"DAILY SCHEDULE"}[mode];
    $("plannerPeriod").textContent=mode==="month"?fmt(d,{month:"long",year:"numeric"}):
      mode==="day"?fmt(d,{day:"numeric",month:"long",year:"numeric"}):
      fmt(start,{day:"numeric",month:"short"})+" – "+fmt(end,{day:"numeric",month:"short",year:"numeric"});
    document.querySelectorAll("[data-planner-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.plannerMode===mode)));
    const wrap=$("plannerGrid"),oldScroll=wrap.scrollTop;
    wrap.replaceChildren(mode==="month"?monthGrid():timeGrid());
    wrap.classList.toggle("is-time-grid",mode!=="month");
    if(mode!=="month")wrap.scrollTop=oldScroll||576;
    agenda();
    calendarDirty=false;
  }
  function switchWorkspace(next){
    if(next===workspace)return;
    closeQuick(false);closeBlockMenu();clearGridMotion();
    const previous=workspace;
    workspace=next;clearTimeout(transition);
    const study=$("studyView"),calendar=$("plannerView"),friendView=$("friendsView");
    const views={study,calendar,friends:friendView},target=views[next];
    $("studyTab").setAttribute("aria-pressed",String(next==="study"));
    $("plannerTab").setAttribute("aria-pressed",String(next==="calendar"));
    $("friendsTab").setAttribute("aria-pressed",String(next==="friends"));
    document.querySelector(".workspace-switch").dataset.active=next;
    const visible=views[previous];
    animations.forEach(a=>a.cancel());animations=[];
    Object.values(views).forEach(v=>{
      v.classList.remove("is-entering","is-leaving","workspace-exit-layer");
      v.inert=false;v.removeAttribute("aria-hidden");
      if(v!==visible)v.hidden=true;
    });
    const finish=()=>{
      animations.forEach(a=>a.cancel());animations=[];
      Object.values(views).forEach(v=>{v.hidden=v!==target;v.classList.remove("workspace-exit-layer");v.inert=false;v.removeAttribute("aria-hidden");});
    };
    // Keep Calendar ready while hidden. Updates mark it dirty and are rebuilt
    // during idle time; this is the fallback if it is opened before that work runs.
    if(target===calendar&&calendarDirty)refresh(true);
    target.hidden=false;
    if(target===friendView){
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(workspace!==next||target.hidden)return;
        api.refreshFriends?.();
      }));
    }
    if(visible===target||!motionAllowed()){finish();return;}
    visible.classList.add("workspace-exit-layer");visible.inert=true;visible.setAttribute("aria-hidden","true");
    animations=[
      play(visible,[{opacity:1,transform:"translateY(0) scale(1)"},{opacity:0,transform:"translateY(-12px) scale(.99)"}]),
      play(target,[{opacity:0,transform:"translateY(16px) scale(.985)"},{opacity:1,transform:"translateY(0) scale(1)"}])
    ].filter(Boolean);
    const current=animations;
    Promise.all(current.map(a=>a.finished)).then(()=>{if(animations===current){clearTimeout(transition);finish();}}).catch(()=>{});
    transition=window.setTimeout(()=>{if(animations===current)finish();},460);
  }
  $("studyTab").addEventListener("click",()=>switchWorkspace("study"));
  $("plannerTab").addEventListener("click",()=>switchWorkspace("calendar"));
  $("friendsTab").addEventListener("click",()=>switchWorkspace("friends"));
  $("plannerToday").addEventListener("click",()=>{
    const today=todayKey();
    if(selected===today)return;
    closeQuick(false);changeCalendar(()=>selectDate(today),today>selected?1:-1);
  });
  document.querySelectorAll("[data-planner-mode]").forEach(b=>b.addEventListener("click",()=>{
    if(mode===b.dataset.plannerMode)return;
    closeQuick(false);
    revealScheduleMode(b.dataset.plannerMode);
  }));
  function navigate(n){
    closeQuick(false);
    changeCalendar(()=>{
      const d=parseDate(selected);
      if(mode==="month"){
        const first=new Date(d.getFullYear(),d.getMonth()+n,1);
        const last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
        selected=todayKey(new Date(first.getFullYear(),first.getMonth(),Math.min(d.getDate(),last)));
      }else selected=todayKey(shift(d,n*(mode==="week"?7:1)));
      refresh(true);
    },n);
  }
  $("plannerPrev").addEventListener("click",()=>navigate(-1));
  $("plannerNext").addEventListener("click",()=>navigate(1));
  $("plannerAdd").addEventListener("click",()=>openScheduleDialog("",$("plannerAdd"),selected));
  return {refresh,selectSavedDay:key=>{if(workspace==="calendar")selected=key;}};
}
