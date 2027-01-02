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
    const avatar=validAvatar(raw.avatar)?raw.avatar:"";
    const color=profileColor(raw.color);
    const achievementIds=Array.isArray(raw.achievementIds)?raw.achievementIds.filter(id=>typeof id==="string"&&PlutoniusAchievements.definitions.some(b=>b.id===id)):[];
    const actualName=typeof raw.actualName==="string"?raw.actualName.trim().slice(0,48):"";
    const background=validBackground(raw.background)?raw.background:"";
    return {version:1,id:raw.id,name:raw.name.trim(),actualName,handle,avatar,background,color,stats,days,achievementIds};
  }
  function validAvatar(value) {
    return typeof value==="string" && value.length<70000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  }
  function validBackground(value) {
    return typeof value==="string" && value.length<700000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  }
  function profileColor(value) {
    return ["sage","ocean","plum","clay","gold"].includes(value)?value:"sage";
  }
  function encode(profile) {
    const bytes = new TextEncoder().encode(JSON.stringify(profile));
    let binary = "";
    bytes.forEach(b => binary += String.fromCharCode(b));
    return "PLU1." + btoa(binary);
  }
  function decode(code) {
    const text = code.trim();
    if (!text.startsWith("PLU1.") || text.length>160000) throw Error("Paste a Plutonius profile code.");
    const bytes = Uint8Array.from(atob(text.slice(5)), c=>c.charCodeAt(0));
    return validate(JSON.parse(new TextDecoder().decode(bytes)));
  }
  return {summarize,weekMinutes,validDay,dayNumber,validate,encode,decode,validAvatar,validBackground,profileColor};
})();

function createFriendsDashboard({getState,saveState,todayKey,showToast}) {
  const root = document.getElementById("friendsDashboard");
  let selected = "self", period = "week", selectedDay = "", selectedBadge = "";
  const el = (tag,cls,text) => {
    const node = document.createElement(tag);
    if (cls) node.className=cls;
    if (text !== undefined) node.textContent=text;
    return node;
  };
  const button = (label,action,cls="secondary-button") => {
    const b=el("button",cls,label); b.type="button"; b.addEventListener("click",action); return b;
  };
  function cameraButton(label,action,cls){
    const b=button("",action,cls);
    b.setAttribute("aria-label",label);b.title=label;
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
    svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
    path.setAttribute("d","M3 7h4l2-3h6l2 3h4v13H3z M12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z");
    svg.append(path);b.append(svg);return b;
  }
  const collection=createAchievementCollection({getState,saveState,todayKey,el,button});
  const format = minutes => {
    const h=Math.floor(minutes/60),m=minutes%60;
    return h ? h+"h"+(m?" "+m+"m":"") : m+"m";
  };
  const dateText = key => new Date(PlutoniusFriends.dayNumber(key)*86400000).toLocaleDateString(undefined,
    {timeZone:"UTC",month:"short",day:"numeric",year:"numeric"});
  const displayId = p => "@"+(p.handle||"student")+"#"+p.id.slice(-8);
  const daysLabel = n => n+(n===1?" day":" days");
  const localDirectory=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
  let navigationBusy=false,refreshBusy=false,lastPublished="",publishBusy=false,leaderboardMotion="";
  const reduced=()=>document.documentElement.dataset.motion==="system" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function viewProfile(id) {
    const target=id==="self"?data().profile.id:id;
    const current=selected==="self"?data().profile.id:selected;
    if(navigationBusy||target===current)return;
    navigationBusy=true;
    const veil=el("div","friend-journey"),card=el("div","friend-journey-card");
    veil.setAttribute("role","status");veil.setAttribute("aria-live","polite");
    const dog=el("img","friend-journey-dog");dog.src="pocket-dog.svg";dog.alt="";
    const track=el("div","friend-journey-track");track.append(el("span","friend-journey-progress"));
    card.append(dog,el("strong","","Opening profile…"),track);veil.append(card);document.body.append(veil);
    await wait(2750);
    selected=id;selectedDay="";selectedBadge="";refresh();
    window.scrollTo({top:0,behavior:"instant"});
    veil.classList.add("is-finished");navigationBusy=false;
    await wait(reduced()?0:350);veil.remove();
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
    return {version:1,id:p.id,name:p.name,actualName:p.actualName||"",handle:p.handle||"student",avatar:PlutoniusFriends.validAvatar(p.avatar)?p.avatar:"",background:PlutoniusFriends.validBackground(p.background)?p.background:"",color:PlutoniusFriends.profileColor(p.color),achievementIds:collection.progress(),stats:{minutes:s.minutes,cycles:s.cycles,activeDays:s.activeDays,longest:s.longest},days:s.days};
  }
  function shared() {
    const p=own(), cutoff=PlutoniusFriends.dayNumber(todayKey())-370;
    p.days=Object.fromEntries(Object.entries(p.days).filter(([d])=>PlutoniusFriends.dayNumber(d)>=cutoff));
    return p;
  }
  async function publishProfile(){
    if(publishBusy)return null;
    const body=JSON.stringify(shared());
    if(body===lastPublished)return data().profile.sharedCode||null;
    publishBusy=true;
    try{
      const response=await fetch("/api/profiles",{method:"POST",headers:{"Content-Type":"application/json"},body});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||"Could not share profile.");
      lastPublished=body;
      const p=data().profile;
      if(!p.sharedLive||p.sharedCode!==result.code){
        p.sharedLive=true;p.sharedCode=result.code;saveState();
      }
      return result.code;
    }finally{publishBusy=false;}
  }
  async function refreshFriendsLive(manual=false){
    if(!localDirectory){
      if(manual)showToast("Ask friends for an updated profile code to refresh their totals.");
      return;
    }
    if(refreshBusy)return;
    const f=data();refreshBusy=true;
    const control=root.querySelector(".leaderboard-refresh");
    if(manual&&control){control.disabled=true;control.classList.add("is-refreshing");}
    let changed=false,failed=false;
    try{
      const updates=await Promise.all(f.friends.map(async p=>{
        try{
          const r=await fetch("/api/profile-snapshots/"+encodeURIComponent(p.id),{cache:"no-store"});
          if(!r.ok){failed=true;return p;}
          return PlutoniusFriends.validate(await r.json());
        }catch{failed=true;return p;}
      }));
      if(JSON.stringify(updates)!==JSON.stringify(f.friends)){
        f.friends=updates;saveState();changed=true;
      }
      if(changed&&!document.querySelector("dialog[open]")&&!navigationBusy){
        const y=window.scrollY;refresh();window.scrollTo({top:y,behavior:"instant"});
      }
      if(manual)showToast(failed?"Some profiles could not be refreshed.":"Leaderboard updated.");
    }finally{
      refreshBusy=false;
      if(control){control.disabled=false;control.classList.remove("is-refreshing");}
    }
  }
  window.setInterval(()=>{
    if(document.hidden||!localDirectory)return;
    if(getState().friendsData?.profile?.sharedLive)publishProfile().catch(()=>{});
    if(!document.getElementById("friendsView").hidden&&!document.querySelector("dialog[open]")&&!navigationBusy)
      refreshFriendsLive().catch(()=>{});
  },10000);
  window.addEventListener("focus",()=>{
    if(!document.getElementById("friendsView").hidden&&!document.querySelector("dialog[open]"))
      refreshFriendsLive().catch(()=>{});
  });
  function dialog(title,build) {
    const d=el("dialog","dialog friends-dialog"), head=el("div","dialog-head");
    d.setAttribute("aria-label",title);
    const close=(immediate=false)=>{
      if(d.classList.contains("is-closing"))return;
      if(immediate===true){d.close();return;}
      d.classList.add("is-closing");
      if(reduced())d.close();
      else window.setTimeout(()=>{if(d.open)d.close();},420);
    };
    d.dataset.kind=title==="Edit profile"?"edit":title==="Share your profile"?"share":"other";
    head.append(el("h2","",title),button("×",close,"dialog-close"));
    head.lastChild.setAttribute("aria-label","Close");
    const content=el("div","friends-dialog-content");
    d.append(head,content); document.body.append(d);
    d.addEventListener("close",()=>d.remove(),{once:true});
    d.addEventListener("cancel",e=>{e.preventDefault();close();});
    build(content,close); d.showModal();
  }
  function editProfile() {
    dialog("Edit profile",(content,close)=>{
      const current=data().profile;
      let avatar=PlutoniusFriends.validAvatar(current.avatar)?current.avatar:"",color=PlutoniusFriends.profileColor(current.color);
      let background=PlutoniusFriends.validBackground(current.background)?current.background:"";
      const form=el("form","friends-form profile-editor"),label=el("label","","Display name"),input=el("input","field-input");
      const preview=el("div","profile-preview profile-cover-editor"),portrait=el("div","friends-avatar");
      const portraitWrap=el("div","profile-portrait-wrap"),coverControls=el("div","cover-controls");
      portraitWrap.append(portrait);
      const paint=()=>{
        portrait.replaceChildren();portrait.dataset.color=color;
        if(avatar){const img=el("img");img.src=avatar;img.alt="";portrait.append(img);}
        else portrait.textContent=(input.value.trim()||"Student").split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase();
        preview.dataset.color=color;
        preview.style.backgroundImage=background?'url("'+background+'")':"";
        preview.classList.toggle("has-custom-cover",!!background);
        removePhoto.hidden=!avatar;removeCover.hidden=!background;
      };
      input.value=data().profile.name;input.required=true;input.maxLength=32;label.append(input);
      const actualLabel=el("label","","Name (optional)"),actualName=el("input","field-input");
      actualName.value=current.actualName||"";actualName.maxLength=48;actualName.placeholder="Your name";
      actualLabel.append(actualName);
      const upload=el("input");upload.type="file";upload.accept="image/jpeg,image/png,image/webp";upload.hidden=true;
      const error=el("p","friends-error");error.setAttribute("role","alert");
      const coverUpload=el("input");coverUpload.type="file";coverUpload.accept="image/jpeg,image/png,image/webp";coverUpload.hidden=true;
      const removePhoto=button("Remove photo",()=>{avatar="";paint();},"cover-text-button");
      const removeCover=button("Remove background",()=>{background="";paint();},"cover-text-button");
      portraitWrap.append(cameraButton("Choose profile photo",()=>upload.click(),"portrait-camera"));
      coverControls.append(cameraButton("Choose background photo",()=>coverUpload.click(),"cover-camera"));
      const removeControls=el("div","cover-remove-controls");removeControls.append(removePhoto,removeCover);
      preview.append(coverControls,portraitWrap,removeControls);
      coverUpload.addEventListener("change",()=>{
        const file=coverUpload.files?.[0];coverUpload.value="";if(!file)return;
        if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12*1024*1024){
          error.textContent="Choose a JPEG, PNG or WebP image up to 12 MB.";return;
        }
        const url=URL.createObjectURL(file),img=new Image();
        img.onerror=()=>{URL.revokeObjectURL(url);error.textContent="Could not open this image.";};
        img.onload=()=>{
          URL.revokeObjectURL(url);
          const canvas=el("canvas"),scale=Math.min(1,1000/img.width,500/img.height);
          canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
          canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
          const result=canvas.toDataURL("image/jpeg",.72);
          if(!PlutoniusFriends.validBackground(result)){error.textContent="This image is too large to save.";return;}
          background=result;error.textContent="";paint();
        };
        img.src=url;
      });
      const cropHost=el("div","profile-crop-host");cropHost.hidden=true;
      upload.addEventListener("change",()=>{
        const file=upload.files?.[0];upload.value="";if(!file)return;
        error.textContent="";
        if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12*1024*1024){
          error.textContent="Choose a JPEG, PNG or WebP image up to 12 MB.";return;
        }
        const url=URL.createObjectURL(file),img=new Image();
        img.onerror=()=>{URL.revokeObjectURL(url);error.textContent="This image could not be opened.";};
        img.onload=()=>{
          URL.revokeObjectURL(url);
          cropHost.replaceChildren();cropHost.hidden=false;
          const canvas=el("canvas","profile-crop-canvas");canvas.width=canvas.height=256;
          const frame=el("div","profile-crop-frame");frame.append(canvas,el("div","profile-crop-ring"));
          const zoom=el("input");zoom.type="range";zoom.min="1";zoom.max="4";zoom.step=".01";zoom.value="1";
          zoom.setAttribute("aria-label","Crop zoom");
          let rotation=0,dx=0,dy=0,drag=null;
          const draw=()=>{
            const swapped=rotation%2!==0,w=swapped?img.height:img.width,h=swapped?img.width:img.height;
            const scale=Math.max(256/w,256/h)*Number(zoom.value);
            const limitX=Math.max(0,(w*scale-256)/2),limitY=Math.max(0,(h*scale-256)/2);
            dx=Math.max(-limitX,Math.min(limitX,dx));dy=Math.max(-limitY,Math.min(limitY,dy));
            const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);
            ctx.save();ctx.translate(128+dx,128+dy);ctx.rotate(rotation*Math.PI/2);ctx.scale(scale,scale);
            ctx.drawImage(img,-img.width/2,-img.height/2);ctx.restore();
          };
          canvas.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
          canvas.addEventListener("pointermove",e=>{
            if(!drag)return;const ratio=256/canvas.getBoundingClientRect().width;
            dx+=(e.clientX-drag.x)*ratio;dy+=(e.clientY-drag.y)*ratio;drag={x:e.clientX,y:e.clientY};draw();
          });
          for(const event of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(event,()=>drag=null);
          zoom.addEventListener("input",draw);
          const controls=el("div","profile-photo-actions");
          controls.append(button("Rotate",()=>{rotation=(rotation+1)%4;dx=dy=0;draw();}),
            button("Cancel crop",()=>{cropHost.hidden=true;cropHost.replaceChildren();}),
            button("Apply crop",()=>{
              const result=canvas.toDataURL("image/jpeg",.78);
              if(!PlutoniusFriends.validAvatar(result)){error.textContent="Could not save this crop.";return;}
              avatar=result;paint();cropHost.hidden=true;cropHost.replaceChildren();
            },"primary-button"));
          cropHost.append(el("strong","","Crop your photo"),el("small","","Drag to position. Adjust zoom to fit the circle."),frame,zoom,controls);draw();
        };
        img.src=url;
      });
      const save=el("button","primary-button","Save profile");save.type="submit";
      const palette=el("div","profile-palette");palette.setAttribute("aria-label","Profile color");
      const colors=["sage","ocean","plum","clay","gold"];
      const updateColors=()=>palette.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.color===color)));
      colors.forEach(c=>{const b=button(c,()=>{color=c;updateColors();paint();},"profile-color");b.dataset.color=c;b.title=c;palette.append(b);});
      input.addEventListener("input",paint);
      form.append(preview,upload,coverUpload,cropHost,error,label,actualLabel,el("small","","Profile color"),palette,save);
      content.append(form);updateColors();paint();
      form.addEventListener("submit",e=>{
        e.preventDefault();const name=input.value.trim();if(!name)return;
        Object.assign(data().profile,{name,actualName:actualName.value.trim(),avatar,background,color,customized:true});saveState();close();refresh();showToast("Profile saved.");
      });
    });
  }
  function share() {
    dialog("Share your profile",(content)=>{
      content.classList.add("profile-share");
      const p=own(),summary=el("div","share-profile-summary");
      summary.append(el("strong","",p.name),el("small","",p.actualName||"Your profile"));
      const included=el("div","share-included");
      included.append(el("strong","","Included in your profile code"));
      ["Profile names, photo and background","Study totals and achievements","Daily activity for the past year"].forEach(t=>included.append(el("span","",t)));
      content.append(summary,included);
      const status=el("p","friends-error");
      const code=localDirectory?el("div","share-short-code","Preparing code…"):el("textarea","field-input");
      if(!localDirectory){code.readOnly=true;code.value=PlutoniusFriends.encode(shared());code.setAttribute("aria-label","Profile code");}
      code.setAttribute("aria-live","polite");content.append(code,status);
      const copy=button("Copy profile code",async()=>{
        try {await navigator.clipboard.writeText(localDirectory?code.textContent:code.value);showToast("Profile code copied.");}
        catch {if(!localDirectory){code.focus();code.select();}status.textContent="Select the code above to copy it.";}
      },"primary-button");
      copy.disabled=localDirectory;content.append(copy);
      content.append(el("small","share-live-note",localDirectory?"Sharing keeps your snapshot updated while this app is open.":"Share this code again after your study totals change."));
      if(localDirectory)publishProfile()
        .then(result=>{if(!result)throw Error("Please retry.");code.textContent=result;copy.disabled=false;})
        .catch(()=>{code.textContent="Code unavailable";status.textContent="Start the local profile server and reopen sharing.";});
    });
  }
  function addFriend() {
    dialog("Add a friend",(content,close)=>{
      content.append(el("p","",localDirectory?"Enter the six-character code shared by your friend.":"Paste the profile code shared by your friend."));
      const form=el("form","friends-form"),field=el("input","field-input friend-code-input"),error=el("p","friends-error");
      field.placeholder=localDirectory?"e.g. a3b7k2":"PLU1.…";field.required=true;
      if(localDirectory){field.maxLength=6;field.pattern="[a-zA-Z0-9]{6}";}
      field.setAttribute("aria-label","Friend profile code");
      error.setAttribute("role","alert");
      const submit=el("button","primary-button","Add or update friend");submit.type="submit";
      form.append(field,error,submit);content.append(form);
      form.addEventListener("submit",async e=>{
        e.preventDefault();
        try {
          let p;
          if(localDirectory){
            const response=await fetch("/api/profiles/"+encodeURIComponent(field.value.trim().toLowerCase()));
            const result=await response.json();
            if(!response.ok)throw Error(result.error||"Profile code not found.");
            p=PlutoniusFriends.validate(result);
          }else p=PlutoniusFriends.decode(field.value);
          const f=data();
          if(p.id===f.profile.id)throw Error("This is your own profile.");
          const i=f.friends.findIndex(x=>x.id===p.id);
          if(i<0)f.friends.push(p);else f.friends[i]=p;
          saveState();close(true);viewProfile(p.id);showToast("Friend profile saved.");
        } catch(err) { error.textContent=err.message || "Invalid profile code."; }
      });
    });
  }
  function refresh() {
    const socialState=getState(), today=PlutoniusFriends.dayNumber(todayKey());
    const monday=today-((new Date(today*86400000).getUTCDay()+6)%7), weekStart=monday-7;
    const friends=socialState.friendsData?.friends||[];
    if(!socialState.achievementPodium&&friends.length){
      const score=days=>Object.entries(days||{}).reduce((n,[d,v])=>{
        const day=PlutoniusFriends.dayNumber(d);return day>=weekStart&&day<monday?n+(Number(v.minutes)||0):n;
      },0);
      const mine=score(PlutoniusFriends.summarize(socialState).days);
      const others=friends.map(f=>score(f.days));
      if(mine>0&&others.some(n=>n>0)&&others.filter(n=>n>mine).length<3){
        socialState.achievementPodium=1;saveState();
      }
    }
    const oldScroll=root.querySelector(".friends-heat-scroll")?.scrollLeft;
    const f=data(), self=own(), all=[self,...f.friends], profile=all.find(p=>p.id===selected)||self;
    const isSelf=profile.id===self.id;
    root.replaceChildren();
    const header=el("div","friends-profile");
    header.dataset.color=PlutoniusFriends.profileColor(profile.color);
    if(PlutoniusFriends.validBackground(profile.background)){
      header.style.backgroundImage='url("'+profile.background+'")';header.classList.add("has-custom-cover");
    }
    const avatar=el("div","friends-avatar",profile.name.split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase());
    avatar.dataset.color=PlutoniusFriends.profileColor(profile.color);
    if(PlutoniusFriends.validAvatar(profile.avatar)){
      const img=el("img");img.src=profile.avatar;img.alt="";avatar.replaceChildren(img);
    }
    avatar.setAttribute("aria-hidden","true");
    const identity=el("div","friends-identity");
    identity.append(el("h1","",profile.name));
    if(profile.actualName)identity.append(el("div","friends-actual-name",profile.actualName));
    const profileStack=el("div","friends-profile-stack");
    profileStack.append(avatar,identity);header.append(profileStack);
    if(!isSelf){
      root.append(button("← Back to my profile",()=>viewProfile("self"),"friends-back-button"));
    }
    const actions=el("div","friends-actions");
    if(isSelf)actions.append(button("Edit profile",editProfile),button("Share profile",share));
    else actions.append(button("Remove friend",()=>dialog("Remove friend?",(c,close)=>{
        c.append(el("p","","Remove this saved profile from your friends list?"),
          button("Remove",()=>{f.friends=f.friends.filter(p=>p.id!==profile.id);saveState();close(true);viewProfile("self");},"primary-button"),
          button("Cancel",close));
      })));
    header.append(actions);root.append(header);
    const metrics=el("div","friends-metrics");
    [["Study time",format(profile.stats.minutes)],["Sessions",profile.stats.cycles],
      ["Study days",profile.stats.activeDays],["Longest streak",daysLabel(profile.stats.longest)]].forEach(([label,value])=>{
      const card=el("article","friends-metric");card.append(el("strong","",value),el("span","",label));metrics.append(card);
    });
    root.append(metrics);
    root.append(collection.render(profile,isSelf));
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
        label.style.left=(Math.floor((n-start+pad)/7)*17)+"px";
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
    scroll.append(months,grid);heat.append(scroll);
    requestAnimationFrame(()=>{scroll.scrollLeft=oldScroll??scroll.scrollWidth;});
    const legend=el("div","friends-legend","Less ");
    for(let i=0;i<=4;i++)legend.append(el("span","friends-heat-cell level-"+i));
    legend.append(document.createTextNode(" More"));heat.append(legend,
      el("p","friends-scale-note","Daily minutes · 0 / 1–24 / 25–59 / 60–119 / 120+"));
    if(selectedDay){
      const d=profile.days[selectedDay]||{minutes:0,cycles:0};
      heat.append(el("p","friends-detail",dateText(selectedDay)+" · "+format(d.minutes)+" · "+d.cycles+" sessions"));
    }
    root.append(heat);
    const social=el("section","panel friends-panel"),title=el("div","friends-section-head");
    title.append(el("h2","panel-title","Friends leaderboard"),button("+ Add friend",addFriend,"primary-button"));
    social.append(title);
    social.append(el("p","panel-subtitle","Ranked by recorded focus time."));
    const tabs=el("div","friends-actions");
    [["week","This week"],["all","All time"]].forEach(([key,label])=>{
      const b=button(label,()=>{
        if(period===key)return;
        leaderboardMotion=key==="week"?"back":"forward";period=key;refresh();
        root.querySelector('[data-period="'+key+'"]')?.focus({preventScroll:true});
        leaderboardMotion="";
      });b.dataset.period=key;b.setAttribute("aria-pressed",String(period===key));tabs.append(b);
    });
    const reload=button("↻ Refresh",()=>refreshFriendsLive(true),"secondary-button leaderboard-refresh");
    tabs.append(reload);
    social.append(tabs);
    const ranked=all.map(p=>({p,score:period==="week"?PlutoniusFriends.weekMinutes(p.days,todayKey()):p.stats.minutes}))
      .sort((a,b)=>b.score-a.score||a.p.name.localeCompare(b.p.name)||a.p.id.localeCompare(b.p.id));
    const list=el("div","friends-ranks");
    const maxScore=Math.max(1,...ranked.map(r=>r.score));
    ranked.forEach(({p,score},i)=>{
      const row=button("",()=>viewProfile(p.id===self.id?"self":p.id),"friends-rank"+(p.id===self.id?" is-self":""));
      const mini=el("span","friends-mini-avatar",p.name[0].toUpperCase());mini.dataset.color=PlutoniusFriends.profileColor(p.color);
      if(PlutoniusFriends.validAvatar(p.avatar)){const img=el("img");img.src=p.avatar;img.alt="";mini.replaceChildren(img);}
      const info=el("span","friends-rank-info"),track=el("span","friends-rank-track"),fill=el("span","friends-rank-fill");
      fill.style.width=(score/maxScore*100)+"%";track.setAttribute("aria-hidden","true");track.append(fill);
      info.append(el("strong","",p.name+(p.id===self.id?" (you)":"")));
      if(score>0)info.append(track);
      row.append(el("span","friends-rank-number",i+1),mini,info,el("span","friends-rank-score",format(score)));
      list.append(row);
    });
    if(leaderboardMotion){list.dataset.direction=leaderboardMotion;
      [...list.children].forEach((row,i)=>row.style.setProperty("--rank-index",Math.min(i,6)));}
    social.append(list);
    if(!f.friends.length)social.append(el("p","panel-subtitle","Add a shared profile to compare study time."));
    root.append(social);
  }
  return {refresh};
}
