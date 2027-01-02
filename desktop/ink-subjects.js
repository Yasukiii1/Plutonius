// Original line illustrations for subject cards and their detail dialogs.
function subjectEmblem(name) {
  const n=name.toLowerCase();
  let drawing;
  if(n.includes("math")) drawing='<path d="M12 37L23 10l11 27M16 28h14M23 10l-2-4 4-2 2 4M9 40h31"/><circle cx="24" cy="11" r="3"/>';
  else if(n.includes("chem")) drawing='<path d="M18 5h13m-10 0v14L9 38q-2 5 4 5h23q6 0 3-5L28 19V5M15 30q8-4 18 0"/><circle cx="22" cy="35" r="2"/><circle cx="29" cy="26" r="2"/>';
  else if(n.includes("phys")) drawing='<ellipse cx="24" cy="24" rx="20" ry="8" transform="rotate(-32 24 24)"/><ellipse cx="24" cy="24" rx="20" ry="8" transform="rotate(32 24 24)"/><ellipse cx="24" cy="24" rx="20" ry="8" transform="rotate(90 24 24)"/><circle cx="24" cy="24" r="3"/>';
  else if(n.includes("ict")||n.includes("computer")) drawing='<path d="M5 9l37 1-1 25-36-1zM10 14l27 1v15l-27-1zM18 35l-3 6m16-6 3 6M10 42h30M16 20l-3 3 3 3m12-6 4 3-4 3"/>';
  else if(n.includes("business")) drawing='<path d="M7 40V9m0 31h36M13 35l7-9 7 3 12-16m-8 1 8-1-1 8M15 40v-5m10 5v-7m10 7V25"/>';
  else if(n.includes("english")) drawing='<path d="M5 11q10-4 19 3 10-8 20-3l-1 26q-10-4-19 3-10-7-19-3zM24 14v26M10 17q6-2 10 2m-10 5q6-2 10 2m9-7q6-4 10-2m-10 9q6-4 10-2"/>';
  else if(n.includes("malay")||n.includes("chinese")) drawing='<path d="M5 10q17-7 34 0v21q-15 5-24 1l-8 7 2-10zM13 17h19m-15 6h13M32 37l7 5 5-2"/>';
  else drawing='<path d="M10 7l28 1-1 34-28-1zM15 8v32m5-24h12m-12 6h12m-12 6h8"/>';
  const span=document.createElement("span");
  span.className="subject-emblem";span.setAttribute("aria-hidden","true");
  span.innerHTML='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+drawing+'</svg>';
  return span;
}
