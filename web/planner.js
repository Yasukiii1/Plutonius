/* Desktop calendar. Study blocks share the dashboard's existing local state. */
function createDesktopPlanner(api){
  const {getState,todayKey,parseDate,subjectById,subjectName,formatTime,formatMinutes,ensureRepeats,
    openScheduleDialog,openDeleteConfirmation,showToast,update,isActiveBlock,getSubjects,saveQuickBlock}=api;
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
  let gridMotion=null,gridTimer=0;
  const motionAllowed=()=>document.documentElement.dataset.motion!=="system"||
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const ease="cubic-bezier(.22,1,.36,1)";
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
    if(!gridMotion)return;
    gridMotion.animations.forEach(a=>a.cancel());
    gridMotion.overlay.remove();gridMotion=null;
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
  let slotSource=null,slotAnchor=null;
  const itemsFor=key=>getState().schedule.filter(b=>b.date===key)
    .sort((a,b)=>String(a.time).localeCompare(String(b.time)));
  const color=(element,id)=>{
    const c=subjectById(id)?.color;
    if(c)element.style.setProperty("--block-color",c);
  };
  function selectDate(key){
    closeQuick(false);clearGridMotion();selected=key;refresh(true);
  }
  function openBlock(id,source){
    const item=getState().schedule.find(b=>b.id===id);
    if(!item)return;
    if(item.date<todayKey()){showToast("Past days are view-only.");return;}
    if(isActiveBlock(id)){showToast("Reset or finish the active focus session before editing this block.");return;}
    openScheduleDialog(id,source);
  }
  function chip(item){
    const chip=node("span","planner-chip"+(item.done?" is-done":""),subjectName(item.subjectId));
    color(chip,item.subjectId);chip.title=item.title;return chip;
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
    color(card,item.subjectId);
    card.append(node("small","",formatTime(item.time)+" · "+item.durationMinutes+" min"),
      node("strong","",item.title));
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
      if(selected>=todayKey()){
        const actions=node("div","planner-block-actions");
        const done=button("",item.done?"Mark planned":"Mark done",()=>{item.done=!item.done;update();});
        const edit=button("","Edit",()=>openBlock(item.id,edit));
        const del=button("","Delete",()=>{
          if(isActiveBlock(item.id)){showToast("Reset or finish the active focus session before deleting this block.");return;}
          openDeleteConfirmation(item.id,row,del);
        });
        actions.append(done,edit,del);row.append(actions);
      }
      list.append(row);
    });
    $("plannerAdd").disabled=selected<todayKey();
    $("plannerAdd").title=selected<todayKey()?"Past days are view-only":"Plan a study block for the selected day";
  }
  function closeQuick(restore=true){
    const popup=$("quickBlock");
    if(popup.hidden)return;
    popup.hidden=true;
    const source=slotSource;slotSource=null;slotAnchor=null;
    source?.classList.remove("is-slot-active");
    if(restore)source?.focus({preventScroll:true});
  }
  function openQuick(day,time,source,event){
    if(day<todayKey()){showToast("Past days are view-only.");return;}
    closeQuick(false);clearGridMotion();
    selected=day;agenda();
    document.querySelectorAll(".planner-day-heading").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.date===day)));
    document.querySelectorAll(".planner-track").forEach(t=>t.classList.toggle("is-selected-day",t.dataset.date===day));
    slotSource=source;source.classList.add("is-slot-active");
    $("quickTitle").value="";
    $("quickDay").min=todayKey();$("quickDay").value=day;$("quickTime").value=time;
    $("quickDuration").value="25";
    const subjects=$("quickSubject");subjects.replaceChildren();
    getSubjects().forEach(s=>{const o=node("option","",s.name);o.value=s.id;subjects.append(o);});
    const preferred=getState().timer?.subjectId;
    if(preferred)subjects.value=preferred;
    const popup=$("quickBlock");popup.hidden=false;
    const rect=source.getBoundingClientRect(),box=popup.getBoundingClientRect();
    slotAnchor={top:rect.top,left:rect.left};
    const x=event.detail?event.clientX:rect.left+Math.min(60,rect.width/2);
    const y=event.detail?event.clientY:rect.top;
    const width=box.width||320,height=box.height||300;
    const left=x+14+width<=window.innerWidth-12?x+14:x-width-14;
    popup.style.left=Math.max(12,Math.min(left,window.innerWidth-width-12))+"px";
    popup.style.top=Math.max(12,Math.min(y-20,window.innerHeight-height-12))+"px";
    $("quickTitle").focus({preventScroll:true});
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
    if(!draft.date||draft.date<todayKey()||!draft.time){showToast("Choose a valid date and time.");return;}
    closeQuick(false);openScheduleDialog("",source,draft.date,draft);
  });
  document.addEventListener("pointerdown",event=>{
    if(!$("quickBlock").hidden&&!$("quickBlock").contains(event.target)&&!event.target.closest(".planner-slot"))closeQuick(false);
  });
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("quickBlock").hidden){event.preventDefault();closeQuick();}});
  $("plannerGrid").addEventListener("scroll",()=>{
    if(!slotSource||!slotAnchor)return;
    const rect=slotSource.getBoundingClientRect();
    if(Math.abs(rect.top-slotAnchor.top)>1||Math.abs(rect.left-slotAnchor.left)>1)closeQuick(false);
  },{passive:true});
  window.addEventListener("resize",()=>closeQuick(false));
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
        slot.disabled=key<todayKey();
        slot.addEventListener("keydown",event=>{
          if(event.key!=="ArrowUp"&&event.key!=="ArrowDown")return;
          event.preventDefault();
          const next=track.children[hour+(event.key==="ArrowUp"?-1:1)];
          if(next instanceof HTMLButtonElement)next.focus();
        });
        track.append(slot);
      }
      const entries=itemsFor(todayKey(day)).map(item=>{
        const [h,m]=String(item.time||"00:00").split(":").map(Number);
        return {item,start:(h||0)*60+(m||0),length:Number(item.durationMinutes)||25};
      }).sort((a,b)=>a.start-b.start);
      const ends=[];
      entries.forEach(entry=>{
        let lane=ends.findIndex(end=>end<=entry.start);
        if(lane<0)lane=ends.length;
        ends[lane]=entry.start+entry.length;entry.lane=lane;
      });
      entries.forEach(({item,start,length,lane})=>{
        const card=blockCard(item,true);
        card.style.top="calc(var(--hour-height) * "+start/60+")";
        card.style.height="calc(var(--hour-height) * "+Math.min(length,1440-start)/60+")";
        card.style.left="calc("+lane/ends.length*100+"% + 2px)";
        card.style.width="calc("+100/ends.length+"% - 4px)";
        track.append(card);
      });
      grid.append(track);
    });
    return grid;
  }
  function refresh(force=false){
    if(!force&&$("plannerView").hidden)return;
    const d=parseDate(selected),start=monday(d),end=shift(start,6);
    const first=mode==="month"?new Date(d.getFullYear(),d.getMonth(),1):mode==="week"?start:d;
    const last=mode==="month"?new Date(d.getFullYear(),d.getMonth()+1,0):mode==="week"?end:d;
    ensureRepeats(todayKey(first),todayKey(last));
    $("plannerCaption").textContent={month:"MONTHLY OVERVIEW",week:"WEEKLY SCHEDULE",day:"DAILY FOCUS"}[mode];
    $("plannerPeriod").textContent=mode==="month"?fmt(d,{month:"long",year:"numeric"}):
      mode==="day"?fmt(d,{day:"numeric",month:"long",year:"numeric"}):
      fmt(start,{day:"numeric",month:"short"})+" – "+fmt(end,{day:"numeric",month:"short",year:"numeric"});
    document.querySelectorAll("[data-planner-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.plannerMode===mode)));
    const wrap=$("plannerGrid"),oldScroll=wrap.scrollTop;
    wrap.replaceChildren(mode==="month"?monthGrid():timeGrid());
    wrap.classList.toggle("is-time-grid",mode!=="month");
    if(mode!=="month")wrap.scrollTop=oldScroll||352;
    agenda();
  }
  function switchWorkspace(next){
    if(next===workspace)return;
    closeQuick(false);clearGridMotion();
    const previous=workspace;
    workspace=next;clearTimeout(transition);
    const study=$("studyView"),calendar=$("plannerView"),target=next==="study"?study:calendar;
    $("studyTab").setAttribute("aria-pressed",String(next==="study"));
    $("plannerTab").setAttribute("aria-pressed",String(next==="calendar"));
    document.querySelector(".workspace-switch").dataset.active=next;
    const visible=previous==="study"?study:calendar;
    animations.forEach(a=>a.cancel());animations=[];
    [study,calendar].forEach(v=>{
      v.classList.remove("is-entering","is-leaving","workspace-exit-layer");
      v.inert=false;v.removeAttribute("aria-hidden");
      if(v!==visible)v.hidden=true;
    });
    const finish=()=>{
      animations.forEach(a=>a.cancel());animations=[];
      study.hidden=target!==study;calendar.hidden=target!==calendar;
      [study,calendar].forEach(v=>{v.classList.remove("workspace-exit-layer");v.inert=false;v.removeAttribute("aria-hidden");});
    };
    target.hidden=false;
    if(target===calendar)refresh(true);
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
  $("plannerToday").addEventListener("click",()=>{
    const today=todayKey();
    if(selected===today)return;
    closeQuick(false);changeCalendar(()=>selectDate(today),today>selected?1:-1);
  });
  document.querySelectorAll("[data-planner-mode]").forEach(b=>b.addEventListener("click",()=>{
    if(mode===b.dataset.plannerMode)return;
    closeQuick(false);
    const order=["month","week","day"],direction=order.indexOf(b.dataset.plannerMode)>order.indexOf(mode)?1:-1;
    changeCalendar(()=>{mode=b.dataset.plannerMode;refresh(true);},direction);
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
