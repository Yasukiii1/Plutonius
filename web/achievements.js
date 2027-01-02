/* Achievement definitions, progress and collection UI. */
const PlutoniusAchievements=(()=>{
  const tiers=["Common","Uncommon","Rare","Epic","Legendary"];
  const categories=["Beginnings","Focus","Consistency","Subjects","Planning","Balance","Social","Timing"];
  // name, category, metric, target, description
  const groups=[
    [
      ["First Light","Beginnings","cycles",1,"Complete your first session."],
      ["Getting Started","Focus","cycles",10,"Complete 10 sessions."],
      ["Curious Mind","Subjects","subjects",3,"Study 3 different subjects."],
      ["Study Circle","Social","friends",1,"Add your first friend."],
      ["Deep Focus","Focus","longFocus",60,"Complete a focus session of at least 60 minutes."],
      ["First Hour","Focus","minutes",60,"Study for 1 hour in total."],
      ["Double Focus","Focus","dailyCycles",2,"Complete 2 sessions in one day."],
      ["Daily Return","Consistency","streak",2,"Study on 2 consecutive days."],
      ["Subject Explorer","Subjects","subjects",2,"Study 2 different subjects."],
      ["Goal Setter","Planning","goals",1,"Reach your daily goal once."],
      ["Planner's Start","Planning","blocks",1,"Create your first study block."],
      ["Rested Mind","Balance","cycles",1,"Complete a study and rest cycle."],
      ["Triple Focus","Focus","dailyCycles",3,"Complete 3 sessions in one day."],
      ["First Schedule","Planning","planned",1,"Complete a planned study block."],
      ["Profile Ready","Beginnings","profile",1,"Customize your profile."],
      ["First Five","Focus","minutes",5,"Study for 5 minutes in total."],
      ["Half Hour","Focus","minutes",30,"Study for 30 minutes in total."]
    ],
    [
      ["On a Roll","Consistency","streak",7,"Study 7 consecutive days."],
      ["Thoughtful Planner","Planning","planned",10,"Complete 10 planned study blocks."],
      ["Comeback","Consistency","returns",1,"Return after 7 days without studying."],
      ["Ten Hours","Focus","minutes",600,"Study for 10 hours."],
      ["Session Collector","Focus","cycles",25,"Complete 25 sessions."],
      ["Steady Steps","Consistency","days",10,"Study on 10 different days."],
      ["Goal Getter","Planning","goals",5,"Reach your daily goal 5 times."],
      ["Subject Trio","Subjects","dailySubjects",3,"Study 3 subjects in one day."],
      ["Balanced Week","Consistency","weekDays",5,"Study on 5 days in one week."],
      ["Focus Stretch","Focus","dailyCycles",4,"Complete 4 sessions in one day."],
      ["Study Partner","Social","friends",2,"Add 2 friends."],
      ["Weekend Scholar","Timing","weekend",1,"Study on both days of a weekend."],
      ["Consistent Planner","Planning","plannedDays",5,"Complete planned blocks on 5 different days."],
      ["Five Hours","Focus","minutes",300,"Study for 5 hours."],
      ["Five Day Rhythm","Consistency","streak",5,"Study 5 consecutive days."]
    ],
    [
      ["Focus Scholar","Focus","minutes",3000,"Study for 50 hours."],
      ["Specialist","Subjects","subjectMinutes",1500,"Study one subject for 25 hours."],
      ["All-Rounder","Subjects","weekSubjects",5,"Study 5 subjects in one week."],
      ["Monthly Scholar","Consistency","monthDays",20,"Study on 20 days in one calendar month."],
      ["Perfect Balance","Balance","cycleRun",10,"Complete 10 consecutive study/rest cycles."],
      ["Friendly Rival","Social","friends",3,"Add 3 shared friend profiles."],
      ["Night Owl","Timing","late",1,"Finish a focus session after 10 PM."],
      ["Early Bird","Timing","early",1,"Finish a focus session before 7 AM."],
      ["Hundred Sessions","Focus","cycles",100,"Complete 100 sessions."],
      ["Thirty Study Days","Consistency","days",30,"Study on 30 different days."],
      ["Goal Champion","Planning","goals",15,"Reach your daily goal 15 times."],
      ["Focus Marathon","Focus","dailyCycles",6,"Complete 6 sessions in one day."],
      ["Balanced Scholar","Subjects","dailySubjects",4,"Study 4 subjects in one day."],
      ["Weekly Rhythm","Consistency","weekDays",7,"Study every day of a Monday–Sunday week."],
      ["Subject Master","Subjects","fiveSubjects",300,"Study 5 subjects for 5 hours each."],
      ["Planning Habit","Planning","planned",25,"Complete 25 planned blocks."],
      ["Returning Scholar","Consistency","returns",3,"Return after 3 separate breaks of 7 or more days."]
    ],
    [
      ["Timekeeper","Focus","minutes",6000,"Study for 100 hours."],
      ["Unbroken","Consistency","streak",30,"Study 30 consecutive days."],
      ["Polymath","Subjects","subjects",10,"Study 10 different subjects."],
      ["Well Organized","Planning","planned",50,"Complete 50 planned study blocks."],
      ["Podium","Social","podium",1,"Finish a recorded friends leaderboard week in the top three."],
      ["Two Hundred","Focus","minutes",12000,"Study for 200 hours."],
      ["Session Veteran","Focus","cycles",500,"Complete 500 sessions."],
      ["Hundred Days","Consistency","days",100,"Study on 100 different days."],
      ["Season Scholar","Consistency","monthRun",3,"Study in 3 consecutive calendar months."],
      ["Goal Master","Planning","goals",50,"Reach your daily goal 50 times."],
      ["Deep Specialist","Subjects","subjectMinutes",3000,"Study one subject for 50 hours."],
      ["Focus Architect","Planning","planned",100,"Complete 100 planned study blocks."],
      ["Diverse Mind","Subjects","monthSubjects",8,"Study 8 subjects in one month."],
      ["Cycle Expert","Balance","cycles",100,"Complete 100 full study/rest cycles."]
    ],
    [
      ["Grand Scholar","Focus","minutes",30000,"Study for 500 hours."],
      ["Eternal Flame","Consistency","streak",100,"Study 100 consecutive days."],
      ["Year in Review","Timing","months",12,"Record study activity in 12 calendar months."],
      ["Thousand Hours","Focus","minutes",60000,"Study for 1,000 hours."],
      ["Thousand Sessions","Focus","cycles",1000,"Complete 1,000 sessions."],
      ["Year of Dedication","Consistency","days",365,"Study on 365 different days."],
      ["Master Scholar","Subjects","subjectMinutes",6000,"Study one subject for 100 hours."],
      ["Golden Planner","Planning","planned",250,"Complete 250 planned study blocks."],
      ["Cycle Legend","Balance","cycles",500,"Complete 500 full study/rest cycles."],
      ["Century of Goals","Planning","goals",100,"Reach your daily goal 100 times."],
      ["Timeless Scholar","Timing","months",24,"Study across 24 calendar months."]
    ]
  ];
  const definitions=groups.flatMap((list,tier)=>list.map(([name,category,metric,target,description])=>
    ({id:name.toLowerCase().replace(/[^a-z0-9]+/g,"-"),name,category,metric,target,description,tier})));
  const ordinal=d=>Date.parse(d+"T00:00:00Z")/86400000;
  function metrics(state){
    const summary=PlutoniusFriends.summarize(state), dates=Object.keys(summary.days).filter(d=>summary.days[d].minutes>0).sort();
    const sessions=(state.sessions||[]).filter(s=>s.mode==="focus");
    const subjects={}, byDay={}, byWeek={}, byMonth={}, monthSubjects={}, weekSubjects={};
    const add=(map,key,value)=>{(map[key]||=new Set()).add(value);};
    for(const d of dates){
      const n=ordinal(d),weekday=(new Date(n*86400000).getUTCDay()+6)%7,week=n-weekday;
      add(byWeek,week,d);add(byMonth,d.slice(0,7),d);
    }
    let dailyCycles=0;
    for(const s of sessions){
      if(s.subjectId&&s.durationMinutes>0){
        subjects[s.subjectId]=(subjects[s.subjectId]||0)+Number(s.durationMinutes);
        add(byDay,s.date,s.subjectId);add(monthSubjects,s.date.slice(0,7),s.subjectId);
        const n=ordinal(s.date);if(Number.isFinite(n))add(weekSubjects,n-(new Date(n*86400000).getUTCDay()+6)%7,s.subjectId);
      }
    }
    for(const d of Object.values(summary.days))dailyCycles=Math.max(dailyCycles,d.cycles);
    const maxSize=m=>Math.max(0,...Object.values(m).map(s=>s.size));
    const months=Object.keys(byMonth).sort();let monthRun=0,run=0,last=-Infinity,returns=0,weekend=0;
    for(const m of months){const n=Number(m.slice(0,4))*12+Number(m.slice(5,7));run=n===last+1?run+1:1;monthRun=Math.max(monthRun,run);last=n;}
    const daySet=new Set(dates.map(ordinal));
    dates.forEach((d,i)=>{const n=ordinal(d);if(i&&n-ordinal(dates[i-1])>=8)returns++;
      if(new Date(n*86400000).getUTCDay()===6&&daySet.has(n+1))weekend=1;});
    const ended=s=>new Date(s.completedAt);
    const validTimes=sessions.filter(s=>Number.isFinite(ended(s).getTime()));
    const subjectTimes=Object.values(subjects).sort((a,b)=>b-a);
    const blocks=state.schedule||[],planned=blocks.filter(b=>b.done);
    return {minutes:summary.minutes,cycles:summary.cycles,days:dates.length,streak:summary.longest,
      subjects:subjectTimes.length,subjectMinutes:subjectTimes[0]||0,fiveSubjects:subjectTimes[4]||0,
      dailySubjects:maxSize(byDay),weekSubjects:maxSize(weekSubjects),monthSubjects:maxSize(monthSubjects),
      weekDays:maxSize(byWeek),monthDays:maxSize(byMonth),months:months.length,monthRun,returns,weekend,
      dailyCycles,longFocus:Math.max(0,...sessions.map(s=>Number(s.durationMinutes)||0)),
      early:Number(validTimes.some(s=>ended(s).getHours()<7)),late:Number(validTimes.some(s=>ended(s).getHours()>=22)),
      blocks:blocks.length,planned:planned.length,plannedDays:new Set(planned.map(b=>b.completedDate||b.date)).size,
      goals:Object.keys(state.goalDays||{}).length,friends:state.friendsData?.friends?.length||0,
      profile:Number(!!(state.friendsData?.profile?.customized||state.friendsData?.profile?.avatar||
        (state.friendsData?.profile?.name&&state.friendsData.profile.name!=="Student")||
        (state.friendsData?.profile?.handle&&state.friendsData.profile.handle!=="student")||
        (state.friendsData?.profile?.color&&state.friendsData.profile.color!=="sage"))),podium:state.achievementPodium||0,
      cycleRun:state.achievementBestCycleRun||0};
  }
  return {tiers,categories,definitions,metrics};
})();

function createAchievementCollection({getState,saveState,todayKey,el,button}){
  const A=PlutoniusAchievements;
  const reduced=()=>document.documentElement.dataset.motion==="system" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const paths={
    Beginnings:"M12 2 14.8 9.2 22 12 14.8 14.8 12 22 9.2 14.8 2 12 9.2 9.2Z",
    Focus:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 7v5l4 2",
    Consistency:"M13 2c2 5 6 7 6 13a7 7 0 0 1-14 0c0-4 2-7 5-10 0 4 2 5 2 5Z",
    Subjects:"M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3Z M12 7v14",
    Planning:"M4 6h16v15H4Z M4 10h16 M8 3v5 M16 3v5 M8 14h3 M13 17h3",
    Balance:"M12 3v17 M6 21h12 M4 8l8-3 8 3 M4 8l-3 7h6Z M20 8l-3 7h6Z",
    Social:"M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M2 21v-3c0-5 14-5 14 0v3 M16 5a4 4 0 0 1 0 8 M18 15c3 0 4 2 4 5",
    Timing:"M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z M12 1v3 M12 20v3 M1 12h3 M20 12h3 M4 4l2 2 M18 18l2 2 M4 20l2-2 M18 6l2-2"
  };
  const metricPaths={
    minutes:"M6 3h12 M6 21h12 M7 3c0 5 2 6 5 9-3 3-5 4-5 9 M17 3c0 5-2 6-5 9 3 3 5 4 5 9",
    cycles:"M20 8a8 8 0 0 0-14-3L3 8 M3 3v5h5 M4 16a8 8 0 0 0 14 3l3-3 M21 21v-5h-5",
    dailyCycles:"M4 6h16v4H4Z M4 14h16v4H4Z",
    longFocus:"M12 2 21 8v8l-9 6-9-6V8Z M12 7v5l4 2",
    streak:"M13 2c2 5 6 7 6 13a7 7 0 0 1-14 0c0-4 2-7 5-10 0 4 2 5 3 5Z",
    days:"M4 6h16v15H4Z M4 10h16 M8 3v5 M16 3v5 M8 14h3 M13 17h3",
    subjects:"M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3Z M12 7v14",
    subjectMinutes:"M4 4h12v15H4Z M7 8h6 M7 11h6 M16 12l5 3v6h-5",
    planned:"M4 6h16v15H4Z M4 10h16 M8 3v5 M16 3v5 M8 15l3 3 5-6",
    goals:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z M12 12h.1",
    friends:paths.Social
  };
  function emblem(b){
    const mark=el("span","achievement-emblem tier-"+b.tier);
    mark.setAttribute("aria-hidden","true");
    const ns="http://www.w3.org/2000/svg",svg=mark.ownerDocument.createElementNS(ns,"svg");
    svg.setAttribute("viewBox","0 0 24 24");
    const path=mark.ownerDocument.createElementNS(ns,"path");
    path.setAttribute("d",metricPaths[b.metric]||paths[b.category]);svg.append(path);mark.append(svg);return mark;
  }
  function progress(){
    const state=getState(),m=A.metrics(state);
    return A.definitions.filter(b=>(m[b.metric]||0)>=b.target).map(b=>b.id);
  }
  function record(){
    const state=getState(),ids=progress();state.achievementDates||={};
    let changed=false;
    ids.forEach(id=>{if(!state.achievementDates[id]){state.achievementDates[id]=todayKey();changed=true;}});
    if(changed)saveState();
  }
  function render(profile,isSelf){
    if(isSelf)record();
    const state=getState(),m=isSelf?A.metrics(state):null;
    const unlocked=new Set(isSelf?progress():(profile.achievementIds||[]));
    const section=el("section","panel friends-panel achievement-collection");
    const head=el("div","friends-section-head");
    head.append(el("h2","panel-title","Achievements"),el("span","mono-label",unlocked.size+" / "+A.definitions.length+" UNLOCKED"));
    section.append(head);
    const grid=el("div","achievement-grid");
    const browser=el("dialog","achievement-browser");
    browser.setAttribute("aria-label","Browse achievements");
    const more=button("Browse all achievements",()=>browser.showModal(),"achievement-browse-button");
    const browserHead=el("div","achievement-browser-head");
    function closeBrowser(){
      if(browser.classList.contains("is-closing"))return;
      if(reduced()){browser.close();return;}
      browser.classList.add("is-closing");
      setTimeout(()=>{if(browser.open)browser.close();browser.classList.remove("is-closing");},420);
    }
    const dismissBrowser=button("×",closeBrowser,"achievement-dismiss");
    dismissBrowser.setAttribute("aria-label","Close achievement browser");
    browserHead.append(el("h2","","Achievement collection"),dismissBrowser);
    const search=el("input","field-input");search.type="search";search.placeholder="Search achievements";
    search.setAttribute("aria-label","Search achievements");
    const category=el("select","field-input");category.setAttribute("aria-label","Filter by category");
    ["All categories",...A.categories].forEach(name=>{const opt=el("option","",name);opt.value=name;category.append(opt);});
    const full=el("div","achievement-grid achievement-full"),pagination=el("div","achievement-pagination");
    let page=0;
    const prev=button("Previous",()=>{page--;paintPage("back");}),next=button("Next",()=>{page++;paintPage("forward");});
    const pageLabel=el("span","");pagination.append(prev,pageLabel,next);
    browser.append(browserHead,search,category,full,pagination);
    browser.addEventListener("close",()=>more.focus());
    browser.addEventListener("cancel",e=>{e.preventDefault();closeBrowser();});
    const dialog=el("dialog","achievement-popover");
    const view=dialog.ownerDocument.defaultView;
    let closeTimer=0;
    function finishClose(){
      view.clearTimeout(closeTimer);closeTimer=0;
      if(typeof dialog.close==="function")dialog.close();
      else {dialog.removeAttribute("open");dialog._trigger?.focus();}
      dialog.classList.remove("is-closing");
    }
    function close(){
      if(!dialog.open||dialog.classList.contains("is-closing"))return;
      if(reduced()){finishClose();return;}
      dialog.classList.add("is-closing");
      // The timeout also handles interrupted animations and background tabs.
      closeTimer=view.setTimeout(finishClose,420);
    }
    function show(b,trigger){
      const earned=unlocked.has(b.id);
      dialog.className="achievement-popover tier-"+b.tier;
      const top=el("div","achievement-popover-head"),title=el("div");
      const heading=el("h3","",b.name);heading.id="achievement-dialog-title";
      title.append(el("small","achievement-rarity",A.tiers[b.tier]+" · "+b.category),heading);
      const dismiss=button("×",close,"achievement-dismiss");
      dismiss.setAttribute("aria-label","Close achievement details");
      top.append(emblem(b),title,dismiss);
      const description=el("p","",b.description);
      const status=el("div","achievement-status",earned
        ? "Unlocked"+(isSelf&&state.achievementDates?.[b.id]?" · "+state.achievementDates[b.id]:"")
        : m?"Progress · "+Math.min(m[b.metric]||0,b.target)+" / "+b.target:"Locked");
      dialog.replaceChildren(top,description,status);
      if(m&&!earned){
        const bar=el("div","achievement-progress"),fill=el("span");
        fill.style.width=Math.min(100,(m[b.metric]||0)/b.target*100)+"%";bar.append(fill);dialog.append(bar);
      }
      dialog.setAttribute("aria-labelledby",heading.id);
      dialog._trigger=trigger;
      dialog.classList.remove("is-closing");
      if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
    }
    dialog.addEventListener("close",()=>{
      view.clearTimeout(closeTimer);closeTimer=0;
      dialog.classList.remove("is-closing");dialog._trigger?.focus();
    });
    dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
    dialog.addEventListener("animationend",e=>{
      if(e.target===dialog&&e.animationName==="achievement-out"&&dialog.classList.contains("is-closing"))finishClose();
    });
    dialog.addEventListener("click",e=>{if(e.target===dialog){
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
    }});
    const ordered=[...A.definitions].sort((a,b)=>Number(unlocked.has(b.id))-Number(unlocked.has(a.id)));
    function makeCard(b){
      const earned=unlocked.has(b.id);
      const card=button("",()=>show(b,card),"achievement-card tier-"+b.tier+(earned?" earned":" locked"));
      card.setAttribute("aria-label",b.name+" · "+A.tiers[b.tier]+(earned?" · Unlocked":" · Locked"));
      card.setAttribute("aria-haspopup","dialog");card.title=b.name;
      const text=el("span","achievement-card-text");
      text.append(el("strong","",b.name),el("small","",earned?"Unlocked":b.category));
      card.append(emblem(b),text);return card;
    }
    function paintPage(direction=""){
      const q=search.value.trim().toLowerCase();
      const filtered=ordered.filter(b=>(category.value==="All categories"||b.category===category.value)
        && (b.name+" "+b.description+" "+b.category).toLowerCase().includes(q));
      const pages=Math.max(1,Math.ceil(filtered.length/9));page=Math.max(0,Math.min(page,pages-1));
      full.dataset.direction=direction;
      full.replaceChildren(...filtered.slice(page*9,page*9+9).map(makeCard));
      if(!filtered.length)full.append(el("p","panel-subtitle","No matching achievements."));
      pageLabel.textContent=(page+1)+" / "+pages;prev.disabled=page===0;next.disabled=page===pages-1;
    }
    search.addEventListener("input",()=>{page=0;paintPage();});
    category.addEventListener("change",()=>{page=0;paintPage();});
    ordered.slice(0,3).forEach(b=>grid.append(makeCard(b)));
    more.textContent="Browse all "+A.definitions.length+" achievements";
    paintPage();section.append(grid,more,browser,dialog);return section;
  }
  return {render,progress};
}
