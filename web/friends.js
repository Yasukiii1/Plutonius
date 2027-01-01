/* Friends profiles contain only explicitly shared study summaries. */
const PlutoniusFriends = (() => {
  const dayNumber = key => Date.parse(key + "T00:00:00Z") / 86400000;
  const validDay = key => typeof key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(key)
    && Number.isFinite(dayNumber(key)) && new Date(dayNumber(key)*86400000).toISOString().slice(0,10) === key;
  const positive = n => Number.isFinite(Number(n)) ? Math.max(0,Math.floor(Number(n))) : 0;
  function summarize(state) {
    const days = {};
    const add = (date, minutes, cycles) => {
      if (!validDay(date)) return;
      const day = days[date] ||= {minutes:0,cycles:0};
      day.minutes += positive(minutes);
      day.cycles += positive(cycles);
    };
    Object.entries(state.legacyLogs || {}).forEach(([date,minutes]) => add(date,minutes,0));
    (state.sessions || []).filter(s => s.mode === "focus").forEach(s =>
      add(s.date,s.durationMinutes,s.cycleCompletedAt ? 1 : 0));
    const active = Object.keys(days).filter(d => days[d].minutes > 0).sort();
    let longest = 0, run = 0, previous = -Infinity;
    for (const day of active) {
      const n = dayNumber(day);
      run = n === previous + 1 ? run + 1 : 1;
      longest = Math.max(longest,run);
      previous = n;
    }
    return {days,minutes:Object.values(days).reduce((n,d)=>n+d.minutes,0),
      cycles:Object.values(days).reduce((n,d)=>n+d.cycles,0),activeDays:active.length,longest};
  }
  function weekMinutes(days, today) {
    const end = dayNumber(today), start = end - ((new Date(end*86400000).getUTCDay()+6)%7);
    return Object.entries(days || {}).reduce((n,[date,d]) =>
      validDay(date) && dayNumber(date)>=start && dayNumber(date)<=end ? n+positive(d.minutes) : n,0);
  }
  function validate(raw) {
    if (!raw || raw.version !== 1 || typeof raw.id !== "string" || !/^p-[a-f0-9]{12,32}$/.test(raw.id)
      || typeof raw.name !== "string" || !raw.name.trim() || raw.name.length>32 || !raw.stats
      || !raw.days || typeof raw.days !== "object" || Array.isArray(raw.days)) throw Error("Invalid profile code.");
    const days = {};
    for (const [date,day] of Object.entries(raw.days)) {
      if (!validDay(date) || !day || !Number.isSafeInteger(day.minutes) || !Number.isSafeInteger(day.cycles)
        || day.minutes<0 || day.minutes>1000000 || day.cycles<0 || day.cycles>1440) throw Error("Invalid daily summary.");
      days[date] = {minutes:day.minutes,cycles:day.cycles};
    }
    if (Object.keys(days).length>400) throw Error("Profile contains too many days.");
    const stats = {};
    for (const key of ["minutes","cycles","activeDays","longest"]) {
      const n = raw.stats[key];
      if (!Number.isSafeInteger(n) || n<0 || n>100000000) throw Error("Invalid profile statistics.");
      stats[key] = n;
    }
    const handle=typeof raw.handle==="string"&&/^[a-z0-9_]{3,20}$/.test(raw.handle)?raw.handle:"student";
    return {version:1,id:raw.id,name:raw.name.trim(),handle,stats,days};
  }
  function encode(profile) {
    const bytes = new TextEncoder().encode(JSON.stringify(profile));
    let binary = "";
    bytes.forEach(b => binary += String.fromCharCode(b));
    return "PLU1." + btoa(binary);
  }
  function decode(code) {
    const text = code.trim();
    if (!text.startsWith("PLU1.") || text.length>100000) throw Error("Paste a Plutonius profile code.");
    const bytes = Uint8Array.from(atob(text.slice(5)), c=>c.charCodeAt(0));
    return validate(JSON.parse(new TextDecoder().decode(bytes)));
  }
  return {summarize,weekMinutes,validDay,dayNumber,validate,encode,decode};
})();

function createFriendsDashboard({getState,saveState,todayKey,showToast}) {
  const root = document.getElementById("friendsDashboard");
  let selected = "self", period = "week", selectedDay = "", selectedBadge = "";
  const badges = [
    ["first","First Step","Complete 1 study and rest cycle",s=>s.cycles,1,"✦"],
    ["ten","Getting Started","Complete 10 study and rest cycles",s=>s.cycles,10,"◈"],
    ["fifty","Focus Scholar","Study for 50 hours",s=>s.minutes,3000,"▤"],
    ["century","Century","Study for 100 hours",s=>s.minutes,6000,"✧"],
    ["week","On a Roll","Study 7 days in a row",s=>s.longest,7,"♨"],
    ["month","Steady Scholar","Study 30 days in a row",s=>s.longest,30,"♜"]
  ];
  const el = (tag,cls,text) => {
    const node = document.createElement(tag);
    if (cls) node.className=cls;
    if (text !== undefined) node.textContent=text;
    return node;
  };
  const button = (label,action,cls="secondary-button") => {
    const b=el("button",cls,label); b.type="button"; b.addEventListener("click",action); return b;
  };
  const format = minutes => {
    const h=Math.floor(minutes/60),m=minutes%60;
    return h ? h+"h"+(m?" "+m+"m":"") : m+"m";
  };
  const dateText = key => new Date(PlutoniusFriends.dayNumber(key)*86400000).toLocaleDateString(undefined,
    {timeZone:"UTC",month:"short",day:"numeric",year:"numeric"});
  const displayId = p => "@"+(p.handle||"student")+"#"+p.id.slice(-8);
  const daysLabel = n => n+(n===1?" day":" days");
  function viewProfile(id) {
    selected=id;selectedDay="";selectedBadge="";refresh();
    root.scrollIntoView?.({block:"start",behavior:"auto"});
  }
  function data() {
    const state=getState();
    if (!state.friendsData || typeof state.friendsData !== "object") {
      const id="p-"+crypto.randomUUID().replaceAll("-","").slice(0,16);
      state.friendsData={profile:{id,name:"Student",handle:"student"},friends:[]};
      saveState();
    }
    if (!Array.isArray(state.friendsData.friends)) state.friendsData.friends=[];
    return state.friendsData;
  }
  function own() {
    const p=data().profile, s=PlutoniusFriends.summarize(getState());
    return {version:1,id:p.id,name:p.name,handle:p.handle||"student",stats:{minutes:s.minutes,cycles:s.cycles,activeDays:s.activeDays,longest:s.longest},days:s.days};
  }
  function shared() {
    const p=own(), cutoff=PlutoniusFriends.dayNumber(todayKey())-370;
    p.days=Object.fromEntries(Object.entries(p.days).filter(([d])=>PlutoniusFriends.dayNumber(d)>=cutoff));
    return p;
  }
  function dialog(title,build) {
    const d=el("dialog","dialog friends-dialog"), head=el("div","dialog-head");
    d.setAttribute("aria-label",title);
    head.append(el("h2","",title),button("×",()=>d.close(),"dialog-close"));
    head.lastChild.setAttribute("aria-label","Close");
    const content=el("div","friends-dialog-content");
    d.append(head,content); document.body.append(d);
    d.addEventListener("close",()=>d.remove(),{once:true});
    build(content,()=>d.close()); d.showModal();
  }
  function editProfile() {
    dialog("Edit profile",(content,close)=>{
      const form=el("form","friends-form"),label=el("label","","Display name"),input=el("input","field-input");
      input.value=data().profile.name;input.required=true;input.maxLength=32;label.append(input);
      const handleLabel=el("label","","Profile handle"),handle=el("input","field-input");
      handle.value=data().profile.handle||"student";handle.required=true;handle.minLength=3;handle.maxLength=20;
      handle.pattern="[a-z0-9_]{3,20}";handle.title="Use 3–20 lowercase letters, numbers or underscores.";
      handleLabel.append(handle);
      const save=el("button","primary-button","Save profile");save.type="submit";
      form.append(label,handleLabel,el("small","","Your ID ends in #"+data().profile.id.slice(-8)),save);content.append(form);
      form.addEventListener("submit",e=>{
        e.preventDefault();const name=input.value.trim();if(!name)return;
        if(!/^[a-z0-9_]{3,20}$/.test(handle.value))return;
        data().profile.name=name;data().profile.handle=handle.value;saveState();close();refresh();showToast("Profile saved.");
      });
    });
  }
  function share() {
    dialog("Share your profile",(content)=>{
      content.append(el("p","","This code includes your display name, ID, totals and recent daily study activity. Share it only with people you choose."));
      const field=el("textarea","field-input");field.readOnly=true;field.value=PlutoniusFriends.encode(shared());
      field.setAttribute("aria-label","Profile code");content.append(field);
      content.append(button("Copy profile code",async()=>{
        try { await navigator.clipboard.writeText(field.value);showToast("Profile code copied."); }
        catch { field.focus();field.select();showToast("Select and copy the profile code."); }
      },"primary-button"));
    });
  }
  function addFriend() {
    dialog("Add a friend",(content,close)=>{
      content.append(el("p","","Paste a profile code shared by your friend. Adding it saves their current summary on this device."));
      const form=el("form","friends-form"),field=el("textarea","field-input"),error=el("p","friends-error");
      field.placeholder="PLU1.…";field.required=true;field.setAttribute("aria-label","Friend profile code");
      error.setAttribute("role","alert");
      const submit=el("button","primary-button","Add or update friend");submit.type="submit";
      form.append(field,error,submit);content.append(form);
      form.addEventListener("submit",e=>{
        e.preventDefault();
        try {
          const p=PlutoniusFriends.decode(field.value), f=data();
          if(p.id===f.profile.id)throw Error("This is your own profile.");
          const i=f.friends.findIndex(x=>x.id===p.id);
          if(i<0)f.friends.push(p);else f.friends[i]=p;
          saveState();close();viewProfile(p.id);showToast("Friend profile saved.");
        } catch(err) { error.textContent=err.message || "Invalid profile code."; }
      });
    });
  }
  function refresh() {
    const oldScroll=root.querySelector(".friends-heat-scroll")?.scrollLeft||0;
    const f=data(), self=own(), all=[self,...f.friends], profile=all.find(p=>p.id===selected)||self;
    const isSelf=profile.id===self.id;
    root.replaceChildren();
    const header=el("div","friends-profile");
    const avatar=el("div","friends-avatar",profile.name.split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase());
    avatar.setAttribute("aria-hidden","true");
    header.append(avatar,el("div","eyebrow",isSelf?"YOUR PROFILE":"FRIEND PROFILE"),
      el("h1","",profile.name),el("div","friends-id",displayId(profile)));
    const actions=el("div","friends-actions");
    if(isSelf)actions.append(button("Edit profile",editProfile),button("Share profile",share));
    else actions.append(button("Back to my profile",()=>viewProfile("self")),
      button("Remove friend",()=>dialog("Remove friend?",(c,close)=>{
        c.append(el("p","","Remove this saved profile from your friends list?"),
          button("Remove",()=>{f.friends=f.friends.filter(p=>p.id!==profile.id);saveState();selected="self";close();refresh();},"primary-button"),
          button("Cancel",close));
      })));
    header.append(actions);root.append(header);
    const metrics=el("div","friends-metrics");
    [["Study time",format(profile.stats.minutes)],["Sessions",profile.stats.cycles],
      ["Study days",profile.stats.activeDays],["Longest streak",daysLabel(profile.stats.longest)]].forEach(([label,value])=>{
      const card=el("article","friends-metric");card.append(el("strong","",value),el("span","",label));metrics.append(card);
    });
    root.append(metrics);
    const achievement=el("section","panel friends-panel");
    achievement.append(el("h2","panel-title","Achievements"),el("p","panel-subtitle","Milestones from completed study activity."));
    const badgeList=el("div","friends-badges");
    badges.forEach(([id,name,desc,measure,goal,icon])=>{
      const unlocked=measure(profile.stats)>=goal;
      const b=button("",()=>{selectedBadge=selectedBadge===id?"":id;refresh();},"friends-badge"+(unlocked?"":" is-locked"));
      b.setAttribute("aria-pressed",String(selectedBadge===id));
      b.append(el("span","friends-badge-icon",icon),el("strong","",name),el("small","",unlocked?"Unlocked":"Locked"));
      b.title=desc;badgeList.append(b);
    });
    achievement.append(badgeList);
    const badge=badges.find(b=>b[0]===selectedBadge);
    if(badge)achievement.append(el("p","friends-detail",badge[1]+" · "+badge[2]+" · "+Math.min(badge[4],badge[3](profile.stats))+" / "+badge[4]));
    root.append(achievement);
    const heat=el("section","panel friends-panel");
    heat.append(el("h2","panel-title","Study activity"),el("p","panel-subtitle","Daily focus time over the last 365 days."));
    const scroll=el("div","friends-heat-scroll"),grid=el("div","friends-heat-grid");
    const months=el("div","friends-heat-months");
    const end=PlutoniusFriends.dayNumber(todayKey()),start=end-364;
    const pad=(new Date(start*86400000).getUTCDay()+6)%7;
    let lastMonth=-1;
    for(let i=0;i<pad;i++)grid.append(el("span","friends-heat-pad"));
    for(let n=start;n<=end;n++){
      const key=new Date(n*86400000).toISOString().slice(0,10),d=profile.days[key]||{minutes:0,cycles:0};
      const date=new Date(n*86400000),month=date.getUTCMonth();
      if(month!==lastMonth){
        const label=el("span","",date.toLocaleDateString("en",{month:"short",timeZone:"UTC"}));
        label.style.left=(Math.floor((n-start+pad)/7)*14)+"px";
        months.append(label);lastMonth=month;
      }
      const level=d.minutes===0?0:d.minutes<25?1:d.minutes<60?2:d.minutes<120?3:4;
      const cell=button("",()=>{selectedDay=key;refresh();root.querySelector('[data-heat-day="'+key+'"]')?.focus({preventScroll:true});},"friends-heat-cell level-"+level);
      cell.dataset.heatDay=key;
      cell.tabIndex=key===(selectedDay||todayKey())?0:-1;
      cell.addEventListener("keydown",e=>{
        const step={ArrowUp:-1,ArrowDown:1,ArrowLeft:-7,ArrowRight:7}[e.key];
        if(!step)return;
        const next=n+step;
        if(next<start||next>end)return;
        e.preventDefault();
        const target=grid.querySelector('[data-heat-day="'+new Date(next*86400000).toISOString().slice(0,10)+'"]');
        if(target){grid.querySelectorAll("button").forEach(b=>b.tabIndex=-1);target.tabIndex=0;target.focus();}
      });
      const label=dateText(key)+" · "+format(d.minutes)+" · "+d.cycles+" sessions";
      cell.title=label;cell.setAttribute("aria-label",label);grid.append(cell);
    }
    scroll.append(months,grid);heat.append(scroll);scroll.scrollLeft=oldScroll;
    const legend=el("div","friends-legend","Less ");
    for(let i=0;i<=4;i++)legend.append(el("span","friends-heat-cell level-"+i));
    legend.append(document.createTextNode(" More"));heat.append(legend);
    if(selectedDay){
      const d=profile.days[selectedDay]||{minutes:0,cycles:0};
      heat.append(el("p","friends-detail",dateText(selectedDay)+" · "+format(d.minutes)+" · "+d.cycles+" sessions"));
    }
    root.append(heat);
    const social=el("section","panel friends-panel"),title=el("div","friends-section-head");
    title.append(el("h2","panel-title","Friends leaderboard"),button("+ Add friend",addFriend,"primary-button"));
    social.append(title);
    const tabs=el("div","friends-actions");
    [["week","This week"],["all","All time"]].forEach(([key,label])=>{
      const b=button(label,()=>{period=key;refresh();});b.setAttribute("aria-pressed",String(period===key));tabs.append(b);
    });
    social.append(tabs);
    const ranked=all.map(p=>({p,score:period==="week"?PlutoniusFriends.weekMinutes(p.days,todayKey()):p.stats.minutes}))
      .sort((a,b)=>b.score-a.score||a.p.name.localeCompare(b.p.name)||a.p.id.localeCompare(b.p.id));
    const list=el("div","friends-ranks");
    ranked.forEach(({p,score},i)=>{
      if(i>=3&&p.id!==self.id)return;
      const row=button("",()=>viewProfile(p.id===self.id?"self":p.id),"friends-rank"+(p.id===self.id?" is-self":""));
      row.append(el("span","friends-rank-number",i+1),el("span","friends-mini-avatar",p.name[0].toUpperCase()),
        el("strong","",p.name+(p.id===self.id?" (you)":"")),el("span","friends-rank-score",format(score)));
      list.append(row);
    });
    social.append(list);
    if(!f.friends.length)social.append(el("p","panel-subtitle","Add a shared profile to compare study time."));
    if(f.friends.length){
      const links=el("div","friends-actions");
      f.friends.forEach(p=>links.append(button(p.name,()=>viewProfile(p.id))));
      social.append(el("h3","friends-list-title","All friends"),links,
        el("p","panel-subtitle","Friend summaries update when you import a new profile code."));
    }
    root.append(social);
  }
  return {refresh};
}
