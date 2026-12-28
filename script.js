const $=s=>document.querySelector(s);
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2700)}

const SAMPLE=`Month,Sales,Profit,Orders,Returns
Jan,12400,3100,312,18
Feb,15800,4200,398,22
Mar,13900,3600,351,15
Apr,18200,5100,460,27
May,21900,6300,552,31
Jun,25400,7400,638,29
Jul,23100,6600,584,34
Aug,26800,7900,671,26
Sep,24500,6900,612,30
Oct,28900,8600,724,38
Nov,31200,9400,780,41
Dec,35600,10800,890,45`;
$("#sampleBtn").onclick=()=>{$("#csvIn").value=SAMPLE;analyze()};

/* ---------- CSV PARSER (handles quoted fields) ---------- */
function parseCSV(text){
 const rows=[];let row=[],field="",inQ=false;
 for(let i=0;i<text.length;i++){
  const c=text[i],n=text[i+1];
  if(inQ){
   if(c==='"'&&n==='"'){field+='"';i++}
   else if(c==='"')inQ=false;
   else field+=c;
  }else if(c==='"')inQ=true;
  else if(c===","){row.push(field);field=""}
  else if(c==="\n"||c==="\r"){if(c==="\r"&&n==="\n")i++;row.push(field);field="";if(row.some(f=>f.trim()!==""))rows.push(row);row=[]}
  else field+=c;
 }
 row.push(field);if(row.some(f=>f.trim()!==""))rows.push(row);
 if(rows.length<2)return null;
 const headers=rows[0].map((h,i)=>h.trim()||("Column "+(i+1)));
 const data=rows.slice(1).map(r=>{const o={};headers.forEach((h,i)=>o[h]=(r[i]??"").trim());return o});
 return{headers,data};
}
function isNumericCol(headers,data,h){
 let n=0;data.forEach(r=>{if(r[h]!==""&&!isNaN(parseFloat(r[h])))n++});
 return n>=Math.max(1,data.length*0.6);
}
function colValues(data,h){return data.map(r=>parseFloat(r[h])).filter(v=>!isNaN(v))}
function stats(vals){
 if(!vals.length)return null;
 const s=[...vals].sort((a,b)=>a-b);const sum=vals.reduce((a,b)=>a+b,0);
 const mean=sum/vals.length;const median=s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2;
 const variance=vals.reduce((a,v)=>a+(v-mean)**2,0)/vals.length;
 return{count:vals.length,sum,mean,median,min:s[0],max:s[s.length-1],std:Math.sqrt(variance)};
}
function fmt(n){if(Math.abs(n)>=1e6)return(n/1e6).toFixed(2)+"M";if(Math.abs(n)>=1e4)return n.toLocaleString("en-IN",{maximumFractionDigits:0});return(+n.toFixed(2)).toString()}

let parsed=null,chartType="bar";
function analyze(){
 const text=$("#csvIn").value.trim();
 if(!text)return toast("Paste CSV data or load the sample 📋");
 parsed=parseCSV(text);
 if(!parsed)return toast("⚠️ Couldn't parse that — check commas & quotes");
 const{headers,data}=parsed;
 const numCols=headers.filter(h=>isNumericCol(headers,data,h));
 const catCols=headers.filter(h=>!numCols.includes(h));
 if(!numCols.length)return toast("⚠️ No numeric columns found to chart");
 $("#parseInfo").textContent=`${data.length} rows · ${headers.length} columns · ${numCols.length} numeric`;
 $("#dash").classList.remove("hidden");
 // selects
 const xSel=$("#xSel"),ySel=$("#ySel");
 const xOptions=[...catCols,...headers.filter(h=>!numCols.includes(h)||headers.indexOf(h)<headers.indexOf(numCols[0]))];
 const xAll=catCols.length?catCols:headers;
 xSel.innerHTML=xAll.map(h=>`<option>${h}</option>`).join("");
 ySel.innerHTML=numCols.map(h=>`<option>${h}</option>`).join("");
 if(numCols.length>1)ySel.selectedIndex=0;
 renderKPIs(numCols);renderInsights(numCols,catCols);renderStats(numCols);renderTable();drawChart();
 $("#dash").scrollIntoView({behavior:"smooth"});
 toast("📊 Analysis ready!");
}
function renderKPIs(numCols){
 const{data}=parsed;const first=numCols[0];const st=stats(colValues(data,first));
 const kpis=[
  [data.length,"rows"],
  [fmt(st.sum),`total ${first}`],
  [fmt(st.mean),`avg ${first}`],
  [fmt(st.max),`max ${first}`],
  [numCols.length,"numeric columns"],
 ];
 $("#kpis").innerHTML=kpis.map(([v,l])=>`<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join("");
}
function renderInsights(numCols,catCols){
 const{headers,data}=parsed;const insights=[];
 const y=$("#ySel").value||numCols[0];const x=$("#xSel").value||headers[0];
 const vals=data.map(r=>parseFloat(r[y])).filter(v=>!isNaN(v));
 if(vals.length){
  const maxI=data.reduce((bi,r,i)=>parseFloat(r[y])>parseFloat(data[bi][y])?i:bi,0);
  const minI=data.reduce((bi,r,i)=>parseFloat(r[y])<parseFloat(data[bi][y])?i:bi,0);
  insights.push(["🚀",`Highest <b>${y}</b>: ${fmt(parseFloat(data[maxI][y]))} at <b>${data[maxI][x]}</b>`]);
  insights.push(["📉",`Lowest <b>${y}</b>: ${fmt(parseFloat(data[minI][y]))} at <b>${data[minI][x]}</b>`]);
  const avg=vals.reduce((a,b)=>a+b,0)/vals.length;
  insights.push(["🎯",`Average ${y} is <b>${fmt(avg)}</b> — the best period beats it by ${fmt(parseFloat(data[maxI][y])-avg)}.`]);
  if(vals.length>2){
   const growth=(vals[vals.length-1]-vals[0])/Math.abs(vals[0])*100;
   insights.push([growth>=0?"📈":"🔻",`From first to last row, ${y} ${growth>=0?"grew":"fell"} by <b>${Math.abs(growth).toFixed(1)}%</b>.`]);
  }
  // best/worst growth step
  let bestStep=null;
  for(let i=1;i<data.length;i++){const a=parseFloat(data[i-1][y]),b=parseFloat(data[i][y]);if(!isNaN(a)&&!isNaN(b)){const d=b-a;if(!bestStep||d>bestStep.d)bestStep={d,from:data[i-1][x],to:data[i][x]}}}
  if(bestStep)insights.push(["⚡",`Biggest jump: <b>${data[0]?bestStep.from:""}</b> → <b>${bestStep.to}</b> (${bestStep.d>=0?"+":""}${fmt(bestStep.d)}).`]);
 }
 numCols.forEach(h=>{
  const vals2=colValues(data,h);if(vals2.length<3)return;
  const st=stats(vals2);const cv=st.mean?st.std/Math.abs(st.mean)*100:0;
  if(cv>40)insights.push(["🎢",`<b>${h}</b> is highly volatile (variation ${cv.toFixed(0)}%).`]);
 });
 // correlation between first two numeric cols
 if(numCols.length>=2){
  const a=colValues(data,numCols[0]),b=colValues(data,numCols[1]);const n=Math.min(a.length,b.length);
  if(n>3){
   const ma=a.reduce((s,v)=>s+v,0)/n,mb=b.reduce((s,v)=>s+v,0)/n;
   let num=0,da=0,db=0;for(let i=0;i<n;i++){num+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)**2;db+=(b[i]-mb)**2}
   const r=da&&db?num/Math.sqrt(da*db):0;
   insights.push(["🔗",`<b>${numCols[0]}</b> and <b>${numCols[1]}</b> are ${Math.abs(r)>0.7?"strongly":Math.abs(r)>0.4?"moderately":"weakly"} ${r>=0?"positively":"negatively"} correlated (r = ${r.toFixed(2)}).`]);
  }
 }
 $("#insights").innerHTML=insights.map(([ic,t])=>`<div class="insight"><span class="ic">${ic}</span><span>${t}</span></div>`).join("")||'<p class="muted">Not enough data for insights.</p>';
}
function renderStats(numCols){
 const{data}=parsed;
 let html=`<table><tr><th>Column</th><th>Count</th><th>Sum</th><th>Mean</th><th>Median</th><th>Min</th><th>Max</th><th>Std</th></tr>`;
 numCols.forEach(h=>{
  const st=stats(colValues(data,h));if(!st)return;
  html+=`<tr><td>${h}</td><td>${st.count}</td><td>${fmt(st.sum)}</td><td>${fmt(st.mean)}</td><td>${fmt(st.median)}</td><td>${fmt(st.min)}</td><td>${fmt(st.max)}</td><td>${fmt(st.std)}</td></tr>`;
 });
 html+="</table>";$("#statsTable").innerHTML=html;
}
function renderTable(){
 const{headers,data}=parsed;
 let html="<tr>"+headers.map(h=>`<th>${h}</th>`).join("")+"</tr>";
 data.forEach(r=>{html+="<tr>"+headers.map(h=>`<td>${r[h]}</td>`).join("")+"</tr>"});
 $("#dataTable").innerHTML=html;
}

/* ---------- CHART ENGINE (custom canvas) ---------- */
const PALETTE=["#22d3ee","#a78bfa","#f472b6","#fbbf24","#34d399","#fb923c","#60a5fa","#f87171"];
function drawChart(){
 if(!parsed)return;
 const{data}=parsed;
 const x=$("#xSel").value,y=$("#ySel").value;
 const labels=data.map(r=>String(r[x]??""));
 const values=data.map(r=>parseFloat(r[y])||0);
 const cv=$("#chart"),ctx=cv.getContext("2d");
 const W=cv.width,H=cv.height;ctx.clearRect(0,0,W,H);
 ctx.fillStyle="#071018";ctx.fillRect(0,0,W,H);
 const pad={l:76,r:24,t:44,b:64};const iw=W-pad.l-pad.r,ih=H-pad.t-pad.b;
 const maxV=Math.max(...values,0)*1.15||1;
 ctx.fillStyle="#ecfeff";ctx.font="800 19px sans-serif";ctx.textAlign="left";
 ctx.fillText(`${y} by ${x}`,pad.l,26);
 ctx.font="12px sans-serif";ctx.fillStyle="#8fb3c7";ctx.fillText(`(${chartType})`,pad.l+ctx.measureText(`${y} by ${x}`).width+10,26);
 if(chartType==="pie"){
  const total=values.reduce((a,b)=>a+b,0)||1;const cx=pad.l+iw/2-70,cy=pad.t+ih/2,R=Math.min(iw,ih)/2-14;
  let ang=-Math.PI/2;
  values.forEach((v,i)=>{
   const slice=v/total*Math.PI*2;
   ctx.fillStyle=PALETTE[i%PALETTE.length];ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,R,ang,ang+slice);ctx.closePath();ctx.fill();
   ang+=slice;
  });
  // legend
  const lx=cx+R+40;let ly=cy-R+16;
  labels.forEach((l,i)=>{ctx.fillStyle=PALETTE[i%PALETTE.length];ctx.fillRect(lx,ly-11,13,13);ctx.fillStyle="#cffafe";ctx.font="13px sans-serif";ctx.fillText(`${l} — ${fmt(values[i])} (${(values[i]/total*100).toFixed(1)}%)`,lx+20,ly);ly+=22});
  return;
 }
 // grid + y axis
 ctx.strokeStyle="#ffffff1e";ctx.fillStyle="#8fb3c7";ctx.font="12px sans-serif";ctx.textAlign="right";
 for(let g=0;g<=4;g++){const v=maxV*g/4,yy=pad.t+ih-(v/maxV)*ih;ctx.beginPath();ctx.moveTo(pad.l,yy);ctx.lineTo(pad.l+iw,yy);ctx.stroke();ctx.fillText(fmt(v),pad.l-10,yy+4)}
 const step=values.length?iw/values.length:iw;
 const labelEvery=values.length>14?2:1;
 const drawLabel=(i)=>{ctx.fillStyle="#cffafe";ctx.font="11.5px sans-serif";ctx.textAlign="center";ctx.fillText(labels[i].slice(0,10),pad.l+step*i+step/2,H-40)};
 if(chartType==="bar"||chartType==="area"){
  if(chartType==="area"){
   const gr=ctx.createLinearGradient(0,pad.t,0,pad.t+ih);gr.addColorStop(0,"#22d3ee88");gr.addColorStop(1,"#a78bfa22");
   ctx.beginPath();values.forEach((v,i)=>{const px=pad.l+step*i+step/2,py=pad.t+ih-(v/maxV)*ih;i===0?ctx.moveTo(px,py):ctx.lineTo(px,py)});
   ctx.strokeStyle="#22d3ee";ctx.lineWidth=3;ctx.stroke();
   ctx.lineTo(pad.l+step*(values.length-1)+step/2,pad.t+ih);ctx.lineTo(pad.l+step/2,pad.t+ih);ctx.closePath();ctx.fillStyle=gr;ctx.fill();
  }else{
   values.forEach((v,i)=>{
    const bh=(v/maxV)*ih;const x0=pad.l+step*i+step*0.18,bw=step*0.64;
    const g=ctx.createLinearGradient(0,pad.t+ih-bh,0,pad.t+ih);g.addColorStop(0,PALETTE[i%PALETTE.length]);g.addColorStop(1,PALETTE[(i+3)%PALETTE.length]);
    ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x0,pad.t+ih-bh,bw,bh,[7,7,0,0]);ctx.fill();
    if(values.length<=16){ctx.fillStyle="#ecfeff";ctx.font="700 11.5px sans-serif";ctx.textAlign="center";ctx.fillText(fmt(v),x0+bw/2,pad.t+ih-bh-7)}
   });
  }
 }else if(chartType==="line"){
  ctx.beginPath();values.forEach((v,i)=>{const px=pad.l+step*i+step/2,py=pad.t+ih-(v/maxV)*ih;i===0?ctx.moveTo(px,py):ctx.lineTo(px,py)});
  ctx.strokeStyle="#22d3ee";ctx.lineWidth=3.5;ctx.lineJoin="round";ctx.stroke();
  values.forEach((v,i)=>{const px=pad.l+step*i+step/2,py=pad.t+ih-(v/maxV)*ih;ctx.fillStyle="#a78bfa";ctx.beginPath();ctx.arc(px,py,5,0,7);ctx.fill();ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(px,py,2.2,0,7);ctx.fill()});
 }
 for(let i=0;i<labels.length;i+=labelEvery)drawLabel(i);
}
document.querySelectorAll("[data-type]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-type]").forEach(x=>x.classList.toggle("active",x===b));chartType=b.dataset.type;drawChart()});
$("#xSel").addEventListener("change",()=>{drawChart();renderInsights(Object.keys(parsed.data[0]).filter(h=>isNumericCol(parsed.headers,parsed.data,h)),parsed.headers.filter(h=>!isNumericCol(parsed.headers,parsed.data,h)))});
$("#ySel").addEventListener("change",drawChart);
$("#analyzeBtn").onclick=analyze;
$("#fileIn").addEventListener("change",async e=>{const f=e.target.files[0];if(f){$("#csvIn").value=await f.text();analyze()}});
$("#pngBtn").onclick=()=>{const a=document.createElement("a");a.href=$("#chart").toDataURL("image/png");a.download="datalens-chart.png";a.click();toast("⬇️ Chart PNG downloaded")};
$("#jsonBtn").onclick=()=>{
 if(!parsed)return;
 const summary={generated:new Date().toISOString(),rows:parsed.data.length,columns:parsed.headers,statistics:{}};
 parsed.headers.filter(h=>isNumericCol(parsed.headers,parsed.data,h)).forEach(h=>summary.statistics[h]=stats(colValues(parsed.data,h)));
 const blob=new Blob([JSON.stringify(summary,null,2)],{type:"application/json"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="datalens-summary.json";a.click();
};
