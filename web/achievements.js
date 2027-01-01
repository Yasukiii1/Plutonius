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
  let category="All categories",tier="All difficulties",status="All",selected="";
  const expanded=new Set([0]);
  const symbols={Beginnings:"✦",Focus:"◷",Consistency:"♨",Subjects:"▤",Planning:"▦",Balance:"⚖",Social:"♧",Timing:"☼"};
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
    head.append(el("h2","panel-title","Achievement collection"),el("span","mono-label",unlocked.size+" / "+A.definitions.length+" UNLOCKED"));
    section.append(head);
    const body=el("div","achievement-body");
    function draw(){
      body.replaceChildren();
      const list=A.definitions.filter(b=>(category==="All categories"||b.category===category)
        &&(tier==="All difficulties"||A.tiers[b.tier]===tier)
        &&(status==="All"||(status==="Unlocked")===unlocked.has(b.id)));
      let grid=null,lastTier=-1;
      list.forEach(b=>{
        if(b.tier!==lastTier){
          lastTier=b.tier;
          const group=el("details","achievement-tier tier-"+b.tier);
          group.open=expanded.has(b.tier)||tier!=="All difficulties"||category!=="All categories"||status!=="All";
          const members=list.filter(x=>x.tier===b.tier);
          group.append(el("summary","",A.tiers[b.tier]+" · "+members.filter(x=>unlocked.has(x.id)).length+" / "+members.length));
          grid=el("div","achievement-grid");group.append(grid);body.append(group);
          const groupTier=b.tier;
          group.addEventListener("toggle",()=>{if(group.open)expanded.add(groupTier);else expanded.delete(groupTier);});
        }
        const earned=unlocked.has(b.id),card=button("",()=>{selected=selected===b.id?"":b.id;draw();},"achievement-card tier-"+b.tier+(earned?" earned":" locked"));
        card.setAttribute("aria-expanded",String(selected===b.id));
        card.append(el("span","achievement-emblem",symbols[b.category]),el("strong","",b.name),
          el("small","",A.tiers[b.tier]+" · "+b.category));
        if(m&&!earned){
          const bar=el("span","achievement-progress"),fill=el("span");
          fill.style.width=Math.min(100,(m[b.metric]||0)/b.target*100)+"%";bar.append(fill);card.append(bar);
        }
        grid.append(card);
      });
      if(!list.length)body.append(el("p","panel-subtitle","No achievements match these filters."));
      const b=A.definitions.find(x=>x.id===selected);
      if(b&&list.includes(b)){
        const detail=el("div","achievement-detail tier-"+b.tier);
        detail.append(el("strong","",b.name),el("p","",b.description),
          el("small","",unlocked.has(b.id)?("Unlocked"+(isSelf&&state.achievementDates?.[b.id]?" · "+state.achievementDates[b.id]:"")):
            m?"Progress: "+Math.min(m[b.metric]||0,b.target)+" / "+b.target:"Locked"));
        body.prepend(detail);
      }
    }
    const filters=el("div","achievement-filters");
    function select(label,options,value,change){
      const wrap=el("label","",label),s=el("select","field-select");
      options.forEach(v=>{const o=el("option","",v);o.value=v;s.append(o);});s.value=value;
      s.addEventListener("change",()=>{change(s.value);selected="";draw();});wrap.append(s);filters.append(wrap);
    }
    select("Category",["All categories",...A.categories],category,v=>category=v);
    select("Difficulty",["All difficulties",...A.tiers],tier,v=>tier=v);
    select("Status",["All","Unlocked","Locked"],status,v=>status=v);
    section.append(filters,body);draw();return section;
  }
  return {render,progress};
}
