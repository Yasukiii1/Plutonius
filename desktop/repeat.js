/* Recurring study blocks. Occurrences are created only for dates being viewed. */
function createStudyRepeats({getState,saveState,todayKey,parseDate,makeId}){
  const $=id=>document.getElementById(id);
  const dayMs=86400000;
  const ordinal=key=>{
    const [y,m,d]=key.split("-").map(Number);
    return Math.floor(Date.UTC(y,m-1,d)/dayMs);
  };
  const keyOf=n=>new Date(n*dayMs).toISOString().slice(0,10);
  const weekday=n=>(new Date(n*dayMs).getUTCDay()+6)%7;
  const addDays=(key,n)=>keyOf(ordinal(key)+n);
  const initialRule=day=>({frequency:"never",interval:1,days:[weekday(ordinal(day))],end:"never",endDate:addDays(day,30),count:10});
  const seriesFor=item=>item?.seriesId?getState().repeatSeries.find(s=>s.id===item.seriesId):null;

  function ensure(from,to){
    const state=getState();
    if(!state.repeatSeries?.length)return;
    const lo=ordinal(from),hi=ordinal(to);
    if(!Number.isFinite(lo)||!Number.isFinite(hi)||hi<lo)return;
    let changed=false;
    for(const series of state.repeatSeries){
      const r=series.rule,anchor=ordinal(series.start);
      if(!r||!Number.isFinite(anchor)||anchor>hi||r.frequency==="never")continue;
      const limit=Math.min(hi,series.until?ordinal(series.until):hi);
      // Bound malformed or extremely distant input without blocking the interface.
      if(limit-anchor>366000)continue;
      const base=new Date(anchor*dayMs),baseMonth=base.getUTCFullYear()*12+base.getUTCMonth();
      const interval=Math.max(1,Math.min(99,Number(r.interval)||1));
      const weekStart=anchor-weekday(anchor);
      const existing=new Set(state.schedule.filter(b=>b.seriesId===series.id).map(b=>b.occurrenceDate));
      const excluded=new Set(series.excluded||[]);
      let count=0;
      for(let n=anchor;n<=limit;n++){
        const d=new Date(n*dayMs),month=d.getUTCFullYear()*12+d.getUTCMonth();
        let match=n===anchor;
        if(!match&&r.frequency==="daily")match=(n-anchor)%interval===0;
        if(!match&&r.frequency==="weekly")match=Math.floor((n-weekStart)/7)%interval===0&&(r.days||[]).includes(weekday(n));
        if(!match&&(r.frequency==="monthly"||r.frequency==="yearly")){
          const step=r.frequency==="yearly"?interval*12:interval;
          const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
          match=(month-baseMonth)%step===0&&d.getUTCDate()===Math.min(base.getUTCDate(),last);
        }
        if(!match)continue;
        const key=keyOf(n);
        if(r.end==="date"&&key>r.endDate)break;
        if(r.end==="count"&&count>=r.count)break;
        count++;
        if(n<lo||existing.has(key)||excluded.has(key))continue;
        state.schedule.push({...series.template,id:series.id+"@"+key,date:key,seriesId:series.id,occurrenceDate:key,done:false});
        existing.add(key);changed=true;
      }
    }
    if(changed)saveState();
  }
  function removeOccurrence(item){
    const series=seriesFor(item);
    if(series&&item.occurrenceDate){
      series.excluded=Array.from(new Set([...(series.excluded||[]),item.occurrenceDate]));
    }
  }
  function startSeries(item,rule){
    const state=getState();
    if(rule.frequency==="never")return;
    const id=makeId();
    const template={title:item.title,description:item.description,subjectId:item.subjectId,time:item.time,durationMinutes:item.durationMinutes};
    state.repeatSeries.push({id,start:item.date,rule,template,excluded:[]});
    item.seriesId=id;item.occurrenceDate=item.date;
  }
  function apply(item,old,rule,scope){
    const state=getState(),series=seriesFor(old);
    if(series&&scope==="single"){
      item.seriesId=old.seriesId;item.occurrenceDate=old.occurrenceDate;return;
    }
    if(series){
      const cutoff=old.occurrenceDate;
      series.until=addDays(cutoff,-1);
      // Keep completed occurrences and all earlier blocks intact.
      state.schedule=state.schedule.filter(b=>b.id===old.id||b.seriesId!==series.id||b.done||b.occurrenceDate<cutoff);
    }
    startSeries(item,rule);
  }

  let openedItem=null,openedDay="";
  function sync(){
    const frequency=$("repeatFrequency").value;
    const single=!!seriesFor(openedItem)&&$("repeatScope").value==="single";
    const active=frequency!=="never"&&!single;
    $("repeatFrequency").disabled=single;
    $("repeatInterval").disabled=!active;
    $("repeatIntervalRow").hidden=frequency==="never";
    $("repeatDays").hidden=frequency!=="weekly";
    $("repeatDays").querySelectorAll("input").forEach(n=>n.disabled=!active||frequency!=="weekly");
    $("repeatEndRow").hidden=frequency==="never";
    $("repeatEnd").disabled=!active;
    $("repeatEndDate").hidden=$("repeatEnd").value!=="date";
    $("repeatEndDate").disabled=!active||$("repeatEnd").value!=="date";
    $("repeatCount").hidden=$("repeatEnd").value!=="count";
    $("repeatCount").disabled=!active||$("repeatEnd").value!=="count";
    $("repeatSummary").textContent=frequency==="never"?"Never":({daily:"Daily",weekly:"Weekly",monthly:"Monthly",yearly:"Yearly"}[frequency]||"Never");
    $("repeatScopeHelp").hidden=!seriesFor(openedItem)||$("repeatScope").value!=="future";
  }
  function open(item,day){
    openedItem=item||null;openedDay=day;
    const series=seriesFor(item),r=series?.rule||initialRule(day);
    $("repeatPanel").hidden=true;$("repeatToggle").setAttribute("aria-expanded","false");
    $("repeatScopeRow").hidden=!series;$("repeatScope").value="single";
    $("repeatFrequency").value=r.frequency;
    $("repeatInterval").value=r.interval||1;
    $("repeatEnd").value=r.end||"never";
    $("repeatEndDate").value=r.endDate||addDays(day,30);
    $("repeatEndDate").min=day;
    $("repeatCount").value=r.count||10;
    $("repeatDays").querySelectorAll("input").forEach(n=>n.checked=(r.days||[]).includes(Number(n.value)));
    sync();
  }
  function read(day){
    const series=seriesFor(openedItem),scope=series?$("repeatScope").value:"future";
    if(series&&scope==="single")return {scope,rule:series.rule};
    const frequency=$("repeatFrequency").value,interval=Number($("repeatInterval").value);
    const days=Array.from($("repeatDays").querySelectorAll("input:checked"),n=>Number(n.value));
    const end=$("repeatEnd").value,endDate=$("repeatEndDate").value,count=Number($("repeatCount").value);
    if(frequency!=="never"&&(!Number.isInteger(interval)||interval<1||interval>99))return null;
    if(frequency==="weekly"&&!days.length){$("repeatPanel").hidden=false;$("repeatToggle").setAttribute("aria-expanded","true");$("repeatDays").querySelector("input").focus();return null;}
    if(frequency!=="never"&&end==="date"&&(!endDate||endDate<day))return null;
    if(frequency!=="never"&&end==="count"&&(!Number.isInteger(count)||count<1||count>999))return null;
    return {scope,rule:{frequency,interval,days,end,endDate,count}};
  }
  $("repeatToggle").addEventListener("click",()=>{
    const panel=$("repeatPanel");panel.hidden=!panel.hidden;
    $("repeatToggle").setAttribute("aria-expanded",String(!panel.hidden));
  });
  ["repeatFrequency","repeatEnd","repeatScope"].forEach(id=>$(id).addEventListener("change",sync));
  $("scheduleDay").addEventListener("change",()=>{
    const day=$("scheduleDay").value;
    if(!day)return;
    $("repeatEndDate").min=day;
    const checked=Array.from($("repeatDays").querySelectorAll("input:checked"));
    if(openedDay&&checked.length===1&&Number(checked[0].value)===weekday(ordinal(openedDay))){
      checked[0].checked=false;
      $("repeatDays").querySelector('input[value="'+weekday(ordinal(day))+'"]').checked=true;
    }
    openedDay=day;
  });
  return {ensure,open,read,apply,removeOccurrence};
}
