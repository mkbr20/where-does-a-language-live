'use strict';
(function(){
const $=i=>document.getElementById(i);
// Census year: 2021 by default, earlier years from ?year=, each with its own boundaries and counts.
const QS=new URLSearchParams(location.search),YEARS=[2021,2016],YEAR=YEARS.includes(+QS.get('year'))?+QS.get('year'):2021,DP=YEAR===2021?'data/':`data/y${YEAR}/`;
// Languages the Census counted separately differ by year.
if(YEAR!==2021){const gone={2016:['IAL_Guj','IAL_Nepali','Khmer','Malayalam','Portuguese']}[YEAR]||[];for(let i=LANGS.length;i--;)if(gone.includes(LANGS[i].g))LANGS.splice(i,1);
  LANGS.push({n:'Dutch',g:'Dutch',t:null,f:'eur',b:'ne',v:'nl-NL',h:'Hallo, dit is mijn taal.',s:null},{n:'Maltese',g:'Maltese',t:null,f:'eur',b:'se',v:'mt-MT',h:null,s:null})}
const LAYS=['sa1','sa2','lga','ced','sed','ward','vlc','st','sua','sa4'],GEN=['sa2','lga','ced','sed','ward','vlc','st','sua','sa4'];
// From zoom DZ up, boundaries come at full detail from the ABS boundary service.
const DZ={sa1:12,sa2:10,lga:10,ced:10,sed:24,ward:24,vlc:24,st:24,sua:24,sa4:24},ABS=`https://geo.abs.gov.au/arcgis/rest/services/ASGS${YEAR}/`;
const FX=YEAR===2021?{sa1:'sa1_code_2021',sa2:'sa2_code_2021',lga:'lga_code_2021',ced:'ced_code_2021',sed:'sed_code_2021',par:'sa2_code_2021',st:'state_name_2021'}:{sa1:`sa1_maincode_${YEAR}`,sa2:`sa2_maincode_${YEAR}`,lga:`lga_code_${YEAR}`,ced:`ced_code_${YEAR}`,sed:`sed_code_${YEAR}`,par:`sa2_maincode_${YEAR}`,st:null};
const SVC={sa1:['SA1',FX.sa1],sa2:['SA2',FX.sa2],lga:['LGA',FX.lga],ced:['CED',FX.ced],sed:['SED',FX.sed],ward:['SED',FX.sed],vlc:['SED',FX.sed],st:['SED',FX.sed],sua:['SED',FX.sed],sa4:['SED',FX.sed]};
// Between zoom MZ and DZ, finer outlines load state by state, so borders keep their curves when zoomed out.
const MZ=6,MID={};LAYS.forEach(l=>MID[l]={fc:{type:'FeatureCollection',features:[]},st:new Set(),on:false});
// Small areas: lighter shapes from zoom SZ, one file per region, loaded only for the regions in view.
const SZ=8;MID.sa1.have=new Set();MID.sa1.idx=null;
// Small areas at state zoom: very light shapes, one file per state, from zoom SF.
const SF=4.5;const FAR1={fc:{type:'FeatureCollection',features:[]},st:new Set(),have:new Set()};
const DET={};LAYS.forEach(l=>DET[l]={fc:{type:'FeatureCollection',features:[]},have:new Set(),tiles:new Set()});
let NAME={},sa1P=null;
const STYLE='https://tiles.openfreemap.org/styles/positron';
const SELC='#00393a',OCHRE=['#f4e8c8','#ead095','#ddae60','#c98a3e','#a86327'],ASELC='#6e3f17',SEA='#d9ebe7',LAND='#f5f3eb',EDGE='#ffffff',NONE=mix(LAND,'#3d4f4a',0.1);
let D=null,lay='sa2',L=LANGS.find(l=>l.n===QS.get('lang'))||LANGS.find(l=>l.n==='Punjabi'),sel=null,stTot={},br=[],cols=[],ready=false,below;
const wide=()=>innerWidth>760;

const map=new maplibregl.Map({container:'map',style:STYLE,bounds:[[112.5,-44],[154,-10]],
  fitBoundsOptions:{padding:{top:30,bottom:30,left:30,right:wide()?430:30}},
  minZoom:3,maxZoom:15,dragRotate:false,pitchWithRotate:false,touchPitch:false,attributionControl:false});
map.touchZoomRotate.disableRotation();
map.addControl(new maplibregl.AttributionControl({compact:false,customAttribution:'Boundaries and Census '+YEAR+': <a href="https://www.abs.gov.au/" target="_blank" rel="noopener">ABS</a>'}),'bottom-left');
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-left');

// Every unit of the chosen layer as {c,n,s}: small areas come from the census rows, as they have no outline file.
function units(){if(lay!=='sa1')return D.s[lay].features.map(f=>f.properties);return Object.keys(D.g.sa1.rows).map(unit1).filter(Boolean)}
function unit1(c){const p=NAME.sa2[c.slice(0,9)];return p?{c,n:p.n+' (small area '+c.slice(9)+')',s:p.s,b:p.b}:null}
function idx(g){const i=D.g[lay].langs.indexOf(g);return i<0?1e6:6+2*i}
let who='all';
// What the map shades: the number of speakers in each area (the default) or their share of its residents.
let metric='n';const mv=(n,p)=>metric==='n'?n:n/p;
// The four English tiles.
const eng={vw:1,w:1,nw:1,na:1};
function setWho(){const hi=eng.vw||eng.w,lo=eng.nw||eng.na;who=hi&&lo?'all':lo?'nw':hi?'hi':'none'}
// The figure the map shades: everyone who speaks the language, or only those who speak English not well or not at all.
// The four levels come from TableBuilder for councils and federal electorates. Each half (good English, little English) is split by those levels: a small area takes its council's split, a state electorate its state's.
let E4=null;const E4I={};
function e4load(){if(YEAR!==2021)return;Promise.all([getJSON(DP+'e4.json'),A2L?Promise.resolve(A2L):getJSON(DP+'sa2_lga.json'),getJSON(DP+'e4sa2.json').catch(()=>null)]).then(([e,a,s2])=>{if(!A2L)A2L=a;e.sa2=s2&&s2.sa2||{};e.langs.forEach((g,i)=>E4I[g]=i);e.ste={};for(const [c,r] of Object.entries(e.lga)){const t=e.ste[c[3]]=e.ste[c[3]]||new Array(r.length).fill(0);r.forEach((v,i)=>t[i]+=v)}E4=e;if(ready)setLang(L)}).catch(()=>{})}
function e4row(code){if(!E4)return null;if(lay==='lga')return E4.lga[code];if(lay==='ced')return E4.ced[code];const s2=lay==='sa1'?code.slice(0,9):lay==='sa2'?code:null;if(s2&&E4.sa2&&E4.sa2[s2])return E4.sa2[s2];if(s2&&A2L&&E4.lga[A2L[s2]])return E4.lga[A2L[s2]];const st=lay==='sed'||lay==='vlc'||lay==='st'||lay==='sua'||lay==='sa4'?code[3]:s2?s2[0]:null;return st?E4.ste[st]:null}
const four=g=>!!E4&&E4I[g]!==undefined;
function part(t,a,b,on1,on2){if(on1&&on2)return t;if(!on1&&!on2)return 0;const s=a+b;return s>0?t*(on1?a:b)/s:t/2}
function num(code,g){const [n,p,nw]=val(code,g);const hi=Math.max(0,n-nw);if(!four(g))return [who==='none'?0:who==='nw'?nw:who==='hi'?hi:n,p];
  const r=e4row(code),i=E4I[g]*4,q=r?r.slice(i,i+4):[0,0,0,0];return [part(hi,q[0],q[1],eng.vw,eng.w)+part(nw,q[2],q[3],eng.nw,eng.na),p]}
function val(code,g){const r=D.g[lay].rows[code];if(!r)return [0,0,0];const i=idx(g);return [r[i]||0,r[0]||0,r[i+1]||0]}
function nice(v){if(v<=0)return 0;const e=Math.pow(10,Math.floor(Math.log10(v))),m=v/e;return (m<1.5?1:m<2.25?2:m<3.5?2.5:m<7.5?5:10)*e}
function stats(){
  const sh=[];for(const u of units()){const [n,p]=val(u.c,L.g);if(n>0&&p>=100)sh.push(mv(n,p))}sh.sort((a,b)=>a-b);
  const q=f=>sh.length?sh[Math.min(sh.length-1,Math.floor(f*sh.length))]:0;
  br=[];for(const f of [.2,.4,.6,.8,.95]){const v=nice(q(f));if(br.length&&v<=br[br.length-1])continue;br.push(v)}
  const fam=FAM[L.f].c,lo=mix(LAND,fam,.26),hi=mix(fam,'#000000',.45);
  const r=ramp([lo,fam,hi]),k=br.length+1;cols=[...Array(k)].map((_,i)=>r(k===1?1:i/(k-1)))}
function cls(v){let i=0;while(i<br.length&&v>=br[i])i++;return i}
function pctL(v){const x=100*v;return (x>=10?Math.round(x):x>=1?+x.toFixed(1):+x.toPrecision(1))+'%'}
function kL(v){return metric==='n'?fmt(v):pctL(v)}
function key(){const edges=[0,...br];$('key').innerHTML=`<div><i style="background:${NONE}"></i>none</div>`+cols.map((c,i)=>`<div><i style="background:${c}"></i>${i===0?'under '+kL(br[0]||0):kL(edges[i])+'+'}</div>`).join('');$('klbl').textContent=mode!=='lang'?(ashade==='nw'?'Share of residents who speak another language and English not well or not at all':'Share of residents who speak a language other than English at home'):who==='none'?'Tick at least one box above to shade the map':who==='nw'?'Share of residents who speak '+L.n+' and little English':who==='hi'?'Share of residents who speak '+L.n+' and good English':'Share of residents who speak '+L.n+' at home'}
const _key=key;key=function(){_key();const k=$('klbl');k.hidden=true;if(metric==='n')k.textContent=k.textContent.replace(/^Share of residents who speak/,'Number of residents who speak');const e=$('lede');e.textContent=metric==='n'?e.textContent.replace('the share of its residents','the number of its residents'):e.textContent.replace('the number of its residents','the share of its residents')};

function paint(){
  if(!ready)return;
  const groups=cols.map(()=>[]);
  const codes=new Set(DET[lay].have);if(lay==='sa1'){for(const c of MID.sa1.have)codes.add(c);for(const c of FAR1.have)codes.add(c)}else for(const f of D.s[lay].features)codes.add(f.properties.c);
  const none=[];for(const c of codes){const [n,p]=mode!=='lang'?ametric(c):num(c,L.g);if(n>0&&p>=100)groups[cls(mv(n,p))].push(c);else if(p>0)none.push(c)}
  // Areas with no speakers get a light fill of their own, so they read as counted rather than missing.
  const expr=['match',['get','c']];groups.forEach((g,i)=>{if(g.length)expr.push(g,cols[i])});if(none.length)expr.push(none,NONE);
  const color=mode==='catch'&&(C.build||C.pts||(C.ca&&C.cm==='area'))?'rgba(0,0,0,0)':expr.length>2?[...expr,'rgba(0,0,0,0)']:'rgba(0,0,0,0)';
  for(const l of LAYS){const vis=l===lay?'visible':'none';for(const k of ['f-','e-','s-','ff-','fe-','fs-','mf-','me-','ms-','df-','de-','ds-','hs-','hfs-','hms-','hds-'])if(map.getLayer(k+l))map.setLayoutProperty(k+l,'visibility',vis)}
  for(const k of ['f-','ff-','mf-','df-'])if(map.getLayer(k+lay))map.setPaintProperty(k+lay,'fill-color',color);
  const sc=mode==='catch'?[]:mode==='area'?asel.map(u=>u.c):sel?[sel.c]:[],sf=['in',['get','c'],['literal',sc]];
  for(const k of ['s-','fs-','ms-','ds-','hs-','hfs-','hms-','hds-'])if(map.getLayer(k+lay))map.setFilter(k+lay,sf);
  afade();
  const ec=mode!=='lang'?ASELC:SELC;for(const k of ['s-','fs-','ms-','ds-'])if(map.getLayer(k+lay))map.setPaintProperty(k+lay,'line-color',ec);
  alabel();
  hint();
  whereMap();
}
let afar=1;
function afade(){const sc=mode!=='lang'?asel.map(u=>u.c):[],sf=['in',['get','c'],['literal',sc]],t=afar;
  const fade=mode!=='lang'&&asel.length,lo=(hi,l)=>+(hi-(hi-l)*t).toFixed(3),op=(hi,l)=>fade?['case',sf,hi,lo(hi,l)]:hi;
  for(const k of ['f-','mf-','df-'])if(map.getLayer(k+lay))map.setPaintProperty(k+lay,'fill-opacity',['interpolate',['linear'],['zoom'],8,op(0.88,0.14),13,op(0.8,0.1)]);
  if(map.getLayer('ff-'+lay))map.setPaintProperty('ff-'+lay,'fill-opacity',op(0.9,0.14));
  if(map.getLayer('wash')){map.setLayoutProperty('wash','visibility',fade&&t>0.01?'visible':'none');map.setPaintProperty('wash','background-opacity',+(0.5*t).toFixed(3))}}
function setLang(l){L=l;pupd();if(mode!=='lang'){astats();key();aread();paint();return}stats();$('lede').textContent='Pick a language. Each area darkens with the '+(metric==='n'?'number':'share')+' of its residents who speak it at home.';$('title').textContent=L.n==='First Nations languages'?'First Nations language speakers':L.n+' speakers';$('q').value='';$('hear').hidden=!L.h;
  document.querySelectorAll('#chips button[data-l]').forEach(b=>b.classList.toggle('on',b.dataset.l===L.n));requestAnimationFrame(fit2);
  key();sel?show(sel):overview();paint()}
function stateTotals(){stTot={};for(const f of D.s.sa2.features){const s=f.properties,st=STATES[s.s]||'OT',r=D.g.sa2.rows[s.c];if(!r)continue;const t=stTot[st]||(stTot[st]={});for(const l of LANGS){const i=6+2*D.g.sa2.langs.indexOf(l.g);t[l.g]=(t[l.g]||0)+(r[i]||0);t[l.g+'nw']=(t[l.g+'nw']||0)+(r[i+1]||0)}}}
function pad(){const o=$('panel').classList.contains('open');return {top:40,left:40,bottom:!wide()&&o?innerHeight*.52+20:40,right:wide()&&o?440:40}}
function fly(b,minz){const cam=map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:pad(),maxZoom:13});if(!cam)return;if(minz&&cam.zoom<minz)cam.zoom=minz;map.flyTo({...cam,duration:900})}
let rtab='sum';
function ageChart(lines,lab){
  const W=320,H=184,l=36,r=10,t=10,b=38,top=Math.max(...lines.flatMap(x=>x.v)),st=top>25?10:5,mx=Math.max(st,Math.ceil(top/st)*st);
  const X=i=>l+i*(W-l-r)/8,Y=v=>t+(H-t-b)*(1-v/mx);let g='';
  for(let y=0;y<=mx;y+=st)g+=`<line x1="${l}" x2="${W-r}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}" class="ag-grid"/><text x="${l-6}" y="${(Y(y)+4).toFixed(1)}" text-anchor="end" class="ag-ax">${y}%</text>`;
  D.age.bins.forEach((s,i)=>g+=`<text x="${X(i).toFixed(1)}" y="${H-b+16}" text-anchor="middle" class="ag-ax">${s.replace(/–.*/,'')}</text>`);
  g+=`<text x="${(l+W-r)/2}" y="${H-3}" text-anchor="middle" class="ag-ax">Age</text>`;
  lines.slice().reverse().forEach(x=>{g+=`<path d="M${x.v.map((y,i)=>X(i).toFixed(1)+','+Y(y).toFixed(1)).join('L')}" fill="none" stroke="${x.c}" stroke-width="${x.w||2.5}" stroke-linejoin="round" stroke-linecap="round"${x.d?` stroke-dasharray="${x.d}"`:''}/>`;if(!x.d&&!x.np)x.v.forEach((y,i)=>g+=`<circle cx="${X(i).toFixed(1)}" cy="${Y(y).toFixed(1)}" r="3" fill="#fff" stroke="${x.c}" stroke-width="2"><title>${D.age.bins[i]}: ${y.toFixed(1)}%</title></circle>`)});
  return `<svg viewBox="0 0 ${W} ${H}" class="agechart" role="img" aria-label="${esc(lab)}">${g}</svg><div class="ag-key">${lines.map(x=>`<span><i style="border-top:${x.d?'2px dashed':'3px solid'} ${x.c}"></i>${esc(x.label)}</span>`).join('')}</div>`}
function agePeak(v){let k=0;v.forEach((y,i)=>{if(y>v[k])k=i});return `The largest age group is ${D.age.bins[k]}, with ${Math.round(v[k])}% of speakers.`}
function ageNat(){const v=D.age&&D.age.g[L.g];if(!v)return '';const n=D.age.n[L.g];
  return `<h3>Ages of ${esc(L.n)} speakers</h3><p class="sub">Share of ${esc(L.n)} speakers in Australia in each ten-year age group. ${agePeak(v)}</p>${ageChart([{v,c:'#005C5D',label:L.n+' speakers'},{v:D.age.all,c:'#e8a66a',d:'5 4',w:2.5,label:'Everyone in Australia'}],'Ages of '+L.n+' speakers')}`}
const AGEL={lga:'data/age/lga.json',ced:'data/age/ced.json',sed:'data/age/sed.json'},ageLd={};for(let i=1;i<=9;i++)AGEL['sa2_'+i]='data/age/sa2_'+i+'.json';
function ageKey(s,L2){const ly=L2||lay;if(ly==='sa1'){const p=NAME.sa2[s.c.slice(0,9)];return p?['sa2_'+s.c[0],p.n]:null}if(ly==='sa2')return ['sa2_'+s.c[0],s.n];if(ly==='sed'){const d=D.s.sed.features.filter(f=>f.properties.n===s.n).length>1;return ['sed',d?s.n+'|'+s.s:s.n]}return [ly,s.n]}
function ageArea(s){const v=D.age&&D.age.g[L.g];if(!v)return '';const k=ageKey(s);
  const nat=[{v,c:'#4fb3a9',d:'5 4',w:2.5,label:L.n+' speakers, all of Australia'},{v:D.age.all,c:'#e8a66a',d:'5 4',w:2.5,label:'Everyone in Australia'}];
  if(!k||!AGEL[k[0]])return `<h3>Ages of ${esc(L.n)} speakers across Australia</h3><p class="sub">${agePeak(v)}</p>${ageChart([Object.assign({},nat[0],{d:'',w:0}),nat[1]],'Ages of '+L.n+' speakers')}`;
  const ly=k[0];if(!(D.agea&&D.agea[ly])&&!ageLd[ly]){ageLd[ly]=1;getJSON(AGEL[ly]).then(j=>{(D.agea||(D.agea={}))[ly]=j;if(sel===s&&mode==='lang')show(s)}).catch(()=>{(D.agea||(D.agea={}))[ly]={};if(sel===s&&mode==='lang')show(s)})}
  if(!(D.agea&&D.agea[ly]))return `<p class="sub">Loading the ages for ${esc(s.n)}…</p>`;
  const rec=D.agea[ly][k[1]],sh=x=>{const t=x.reduce((p,q)=>p+q,0);return t?x.map(y=>100*y/t):null},a=rec&&rec[L.g]&&sh(rec[L.g]),e=rec&&rec._all&&sh(rec._all),nm=lay==='sa1'?k[1]:s.n;
  const lines=[];if(a)lines.push({v:a,c:'#005C5D',label:L.n+' speakers in '+nm});lines.push(nat[0]);if(e)lines.push({v:e,c:'#b4561f',w:2.5,np:1,label:'Everyone in '+nm});lines.push(nat[1]);
  const pre=lay==='sa1'?`<p class="sub">Small areas are too small for age figures, so these are for the suburb around it, ${esc(nm)}.</p>`:'';
  const msg=a?agePeak(a):`Fewer than 50 ${esc(L.n)} speakers live in ${esc(nm)}, so their line is left out.`;
  return `<h3>Ages of ${esc(L.n)} speakers in ${esc(nm)}</h3>${pre}<p class="sub">${msg}</p>${ageChart(lines,'Ages of '+L.n+' speakers in '+nm)}`}
function rtabs(p){const T=[['sum','Overview'],['langs','Languages'],['ages','Ages'],['where','Where they live'],['svc','Services']].filter(x=>p[x[0]]);if(!T.some(x=>x[0]===rtab))rtab='sum';
  return `<div class="rtabs" role="tablist">${T.map(([k,n])=>`<button type="button" role="tab" data-t="${k}" aria-selected="${rtab===k}">${n}</button>`).join('')}</div>${T.map(([k])=>`<div class="rpane" data-p="${k}"${rtab===k?'':' hidden'}>${p[k]}</div>`).join('')}`}
function wireTabs(){const bs=$('read').querySelectorAll('.rtabs button');bs.forEach(b=>b.onclick=()=>{rtab=b.dataset.t;bs.forEach(x=>x.setAttribute('aria-selected',x===b));$('read').querySelectorAll('.rpane').forEach(q=>q.hidden=q.dataset.p!==rtab);if(rtab==='svc')svcFill();if(rtab==='where'){const ld=$('wload');if(ld&&!ld.disabled)ld.click()}whereMap()});if(rtab==='svc')svcFill()}
// Profile pieces: number tiles, a shaded English bar, and the interpreter table.
function tiles(ts){return `<div class="tiles">${ts.map(t=>`<div><b>${t[0]}</b><span>${esc(t[1])}</span></div>`).join('')}</div>`}
function engBars(bs){return `<div class="eb">${bs.filter(b=>b[2]>0).map(([lab,nw,n])=>`<div class="eb-r"><div class="eb-t"><span>${esc(lab)}</span><b>${pct(nw,n,0)}</b></div><div class="eb-bar" role="img" aria-label="${esc(lab)}: ${pct(nw,n,0)} speak English not well or not at all"><i style="width:${(n?100*nw/n:0).toFixed(1)}%"></i></div></div>`).join('')}<div class="ob-key"><span><i class="k-nw"></i>English not well or not at all</span><span><i class="k-all"></i>English well or very well</span></div></div>`}
// Interpreters and translators listed in NAATI's online directory, where a count has been read.
const NDIR={'Persian (excl. Dari)':'Persian',Tagalog:'Filipino',Filipino:'Filipino',Bengali:'Bangla'};
const NOK=new Set(['Mandarin','Cantonese','Arabic','Vietnamese','Punjabi','Greek','Italian','Hindi','Spanish','Nepali','Tagalog','Filipino','Korean','Urdu','Tamil','Persian (excl. Dari)','Gujarati','Bengali','Malayalam','Sinhalese','Macedonian','Croatian','Serbian','German','French','Russian','Portuguese','Polish','Turkish','Japanese','Thai','Khmer','Indonesian','Samoan','Afrikaans','Dutch','Maltese']);
function naatiURL(n){return 'https://directory.naati.com.au/directory-search-results/?language='+encodeURIComponent(NDIR[n]||n)+'&interpreter_type=spoken_language&service_type=interpreter'}
function supL(){const S=D.sup&&D.sup.langs;return S&&S[L.n]}
function itrHTML(st){if(!NOK.has(L.n))return interp(st);const S=supL(),t=natNW(),nm=esc(L.n);
  let h=`<h3>Interpreters and translators</h3>`;
  if(S)h+=tiles([[fmt(S.all),nm+' interpreters'],[S.tr_all!=null?fmt(S.tr_all):'–',nm+' translators'],[S.all&&t.w?fmt(Math.round(t.w/S.all)):'–','speakers with little English for each interpreter']]);
  else h+=`<p class="sub">The count for ${nm} has not been read from NAATI's directory yet.</p>`;
  h+=`<p class="sub">As listed in NAATI's online directory, where listing is optional. <a href="${naatiURL(L.n)}" target="_blank" rel="noopener">Find ${nm} interpreters in the directory</a></p>`;
  return h+interp(st).replace(/<h3>[^<]*interpreters<\/h3>/,'<h3>By state</h3>')}
function natNW(){const i=6+2*D.g.sa2.langs.indexOf(L.g);let n=0,w=0,p=0;for(const r of Object.values(D.g.sa2.rows)){n+=r[i]||0;w+=r[i+1]||0;p+=r[0]||0}return {n,w,p}}
function interp(st){const sk={Mandarin:'Mandarin',Arabic:'Arabic',Vietnamese:'Vietnamese'}[L.n];if(!sk||!D.sup||!D.sup.langs[sk])return '';const S=D.sup.langs[sk].st,rows=[];
  const add=(nm,c,need)=>rows.push(`<tr${st===nm?' class="on"':''}><th>${esc(nm)}</th><td>${c==null?'–':fmt(c)}</td><td>${fmt(need)}</td><td>${c?fmt(need/c):'–'}</td></tr>`);
  const sts=Object.keys(S).filter(k=>stTot[k]).sort((a,b)=>(stTot[b][L.g+'nw']||0)-(stTot[a][L.g+'nw']||0));if(st&&sts.includes(st)){sts.splice(sts.indexOf(st),1);sts.unshift(st)}
  for(const k of sts.slice(0,st?3:8))add(k,S[k],stTot[k][L.g+'nw']||0);
  return `<h3>${esc(L.n)} interpreters</h3><p class="sub">Interpreters listed in NAATI's directory, against speakers with little English in each state.</p><table class="mini"><thead><tr><th></th><th>Interpreters</th><th>Little English</th><th>Per interpreter</th></tr></thead><tbody>${rows.join('')}</tbody></table>`}
// Where speakers live: one level below what is being looked at, largest first.
let S2C=null,s2cLd=false,wSort='n';
function kids(s){const out=[],i=6+2*D.g.sa2.langs.indexOf(L.g);
  if(!s){const by={};for(const [st,t] of Object.entries(stTot))by[st]={n:t[L.g]||0};const nm=Object.fromEntries(Object.entries(STATES).map(([a,b])=>[b,a]));
    for(const f of D.s.sa2.features){const st=STATES[f.properties.s]||'OT',r=D.g.sa2.rows[f.properties.c];if(r&&by[st])by[st].p=(by[st].p||0)+(r[0]||0)}
    const U={sa1:'small areas',sa2:'suburbs',lga:'councils',ced:'federal electorates',sed:'state electorates',ward:'council wards',vlc:'upper house regions',st:'states and territories',sua:'cities and towns',sa4:'regions'}[lay];
    return {unit:'states and territories',kind:'st',rows:Object.entries(by).map(([k,v])=>({c:k,n:nm[k]||k,v:v.n,p:v.p||0})).filter(x=>x.v>0),
      also:lay==='st'?null:{unit:U,kind:lay,rows:units().map(u=>{const [n,p]=val(u.c,L.g);return {c:u.c,n:u.n,v:n,p}}).filter(x=>x.v>0)}}}
  if(lay==='lga'||lay==='ced'){const sub=lay==='lga'?'sa2':'lga';if(lay==='ced'&&!S2C){if(!s2cLd){s2cLd=true;getJSON(DP+'sa2_ced.json').then(j=>{S2C=j;if(sel===s&&mode==='lang')show(s)}).catch(()=>{S2C={}})}return null}
    if(lay==='lga'&&!A2L){getJSON(DP+'sa2_lga.json').then(j=>{A2L=j;if(sel===s&&mode==='lang')show(s)}).catch(()=>{A2L={}});return null}
    const agg={};for(const [c,r] of Object.entries(D.g.sa2.rows)){if(lay==='lga'?A2L[c]!==s.c:S2C[c]!==s.c)continue;const k=lay==='lga'?c:A2L&&A2L[c];if(!k)continue;const a=agg[k]||(agg[k]={v:0,p:0});a.v+=r[i]||0;a.p+=r[0]||0}
    if(lay==='ced'&&!A2L){getJSON(DP+'sa2_lga.json').then(j=>{A2L=j;if(sel===s&&mode==='lang')show(s)}).catch(()=>{A2L={}});return null}
    return {unit:lay==='lga'?'suburbs':'councils (the part inside this electorate)',kind:sub,rows:Object.entries(agg).map(([c,a])=>({c,n:(NAME[sub][c]||{}).n||c,v:a.v,p:a.p})).filter(x=>x.v>0)}}
  if(lay==='sa4'){const g=D.g.sa2,j=6+2*g.langs.indexOf(L.g),k=s.c.slice(3),fs=D.s.sa2.features.map(f=>f.properties).filter(p=>p.c.slice(0,3)===k&&!AJUNK.test(p.n));
    return {unit:'suburbs',kind:'sa2',rows:fs.map(p=>{const r=g.rows[p.c]||[];return {c:p.c,n:p.n,v:r[j]||0,p:r[0]||0}}).filter(x=>x.v>0)}}
  if(lay==='sua'){if(!S2U){s2uLoad();return null}const g=D.g.sa2,j=6+2*g.langs.indexOf(L.g),fs=Object.keys(S2U).filter(c=>S2U[c]===s.c).map(c=>NAME.sa2[c]).filter(Boolean);
    return {unit:'suburbs',kind:'sa2',rows:fs.map(p=>{const r=g.rows[p.c]||[];return {c:p.c,n:p.n,v:r[j]||0,p:r[0]||0}}).filter(x=>x.v>0)}}
  if(lay==='st'||lay==='vlc'){const sub=lay==='st'?'lga':'sed',g=D.g[sub],j=6+2*g.langs.indexOf(L.g),vr=lay==='vlc'&&VLC.find(x=>x[0]===s.n);if(lay==='vlc'&&!vr&&s.s==='Tasmania')return false;
    const fs=D.s[sub].features.map(f=>f.properties).filter(p=>p.s===s.s&&!AJUNK.test(p.n)&&(!vr||vr[1].includes(p.n)));
    return {unit:lay==='st'?'councils':'state electorates in this region',kind:sub,rows:fs.map(p=>{const r=g.rows[p.c]||[];return {c:p.c,n:p.n,v:r[j]||0,p:r[0]||0}}).filter(x=>x.v>0)}}
  if(lay==='sa2'){if(!D.g.sa1)return {unit:'small areas',kind:'sa1',rows:[],load:true};const j=6+2*D.g.sa1.langs.indexOf(L.g),rows=[];
    for(const [c,r] of Object.entries(D.g.sa1.rows))if(c.startsWith(s.c)&&(r[j]||0)>0)rows.push({c,n:'Small area '+c.slice(9),v:r[j],p:r[0]||0});return {unit:'small areas of about 400 people',kind:'sa1',rows}}
  return false}
function wlist(k,fc){const r=k.rows.slice().filter(x=>wSort==='n'||x.p>=(k.kind==='sa1'?100:300)).sort(wSort==='n'?(a,b)=>b.v-a.v:(a,b)=>b.v/b.p-a.v/a.p);if(!r.length)return '';const mx=wSort==='n'?r[0].v:r[0].v/r[0].p,top=r.slice(0,k.max||40);
  return `<ul class="list wl">${top.map(x=>`<li data-k="${k.kind}" data-c="${esc(x.c)}"><span>${esc(x.n)}</span><b>${wSort==='n'?fmt(x.v):pct(x.v,x.p)}</b><i class="bar" style="width:${(100*(wSort==='n'?x.v:x.v/x.p)/mx).toFixed(1)}%;--fc:${fc}"></i></li>`).join('')}</ul>`}
function whereHTML(s){const k=kids(s);if(k===false)return '';if(k===null)return `<p class="sub">Loading…</p>`;
  if(k.load)return `<p class="sub">Loading its small areas of about 400 people each…</p><button class="ghost" id="wload" type="button" hidden>Show its small areas</button>`;
  const tot=k.rows.reduce((a,x)=>a+x.v,0),fc=FAM[L.f].c;if(!tot)return `<p class="sub">No ${esc(L.n)} speakers were counted in the ${esc(k.unit)} here.</p>`;
  const seg=`<div class="seg" role="group"><button type="button" data-w="n" aria-pressed="${wSort==='n'}">Most speakers</button><button type="button" data-w="s" aria-pressed="${wSort==='s'}">Highest share</button></div>`;
  const n=k.rows.length;
  return `${seg}<h3>${s?'Inside '+esc(s.n):'By state and territory'}</h3><p class="sub">${fmt(tot)} ${esc(L.n)} speakers across ${n} ${esc(k.unit)}. ${s?'Darker on the map means more speakers. Tap one to find it on the map, and tap it again to open it.':'Tap one to go to it.'}</p>${wlist(k,fc)}${n>40?`<p class="sub">Showing the first 40 of ${n}.</p>`:''}
  ${k.also?`<h3>Top ${esc(k.also.unit)}</h3>${wlist(Object.assign(k.also,{max:10}),fc)}`:''}`}
async function goUnit(l,c){if(l==='st'){const fs=D.s.lga.features.filter(f=>(STATES[f.properties.s]||'OT')===c);if(fs.length)fly([Math.min(...fs.map(f=>f.properties.b[0])),Math.min(...fs.map(f=>f.properties.b[1])),Math.max(...fs.map(f=>f.properties.b[2])),Math.max(...fs.map(f=>f.properties.b[3]))]);return}
  if(l!==lay){const b=document.querySelector(`#layers button[data-l="${l}"]`);if(b&&b.onclick)await b.onclick()}
  const u=l==='sa1'?unit1(c):(NAME[l]||{})[c];if(u){sel=u;fly(u.b,DZ[l]);show(u)}}
// A state in Where they live opens a short list of its top suburbs for the language, each one a way in.
function wstTog(li){const nx=li.nextElementSibling;if(nx&&nx.classList.contains('wsub')){nx.remove();li.setAttribute('aria-expanded','false');return}
  li.parentNode.querySelectorAll('.wsub').forEach(x=>{x.previousElementSibling&&x.previousElementSibling.setAttribute('aria-expanded','false');x.remove()});
  const st=li.dataset.c,g=D.g.sa2,j=6+2*g.langs.indexOf(L.g);
  const rows=D.s.sa2.features.map(f=>f.properties).filter(q=>(STATES[q.s]||'OT')===st&&!AJUNK.test(q.n)).map(q=>{const r=g.rows[q.c]||[];return {c:q.c,n:q.n,v:r[j]||0,p:r[0]||0}}).filter(x=>x.v>0).sort((a,b)=>wSort==='n'?b.v-a.v:b.v/b.p-a.v/a.p).slice(0,10);
  const sub=document.createElement('li');sub.className='wsub';
  sub.innerHTML=rows.length?`<ul class="list wl">${rows.map(x=>`<li data-k="sa2" data-c="${esc(x.c)}"><span>${esc(x.n)}</span><b>${wSort==='n'?fmt(x.v):pct(x.v,x.p)}</b></li>`).join('')}</ul>`:`<p class="sub">No suburbs with ${esc(L.n)} speakers here.</p>`;
  li.after(sub);li.setAttribute('aria-expanded','true');sub.querySelectorAll('li[data-c]').forEach(x=>x.onclick=e=>{e.stopPropagation();goUnit('sa2',x.dataset.c)});
  goUnit('st',st)}
function wireWhere(s){const w=$('read').querySelector('.rpane[data-p="where"]');if(!w)return;
  w.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{wSort=b.dataset.w;w.innerHTML=whereHTML(s);wireWhere(s)});
  w.querySelectorAll('li[data-k="st"]').forEach(li=>{li.classList.add('wst');li.setAttribute('aria-expanded','false')});
  w.querySelectorAll('li[data-c]').forEach(li=>li.onclick=()=>{const c=li.dataset.c;if(li.dataset.k==='st'){wstTog(li);return}if(WO.kind===li.dataset.k&&WO.hi!==c){woPick(c,true);return}goUnit(li.dataset.k,c)});
  const ld=w.querySelector('#wload');if(ld){ld.onclick=async()=>{ld.disabled=true;ld.textContent='Loading…';try{sa1P=sa1P||getJSON(DP+'g13_sa1.json');D.g.sa1=await sa1P}catch(e){sa1P=null}if(sel!==s)return;w.innerHTML=whereHTML(s);wireWhere(s)};if(rtab==='where')ld.click()}
  woMark();whereMap()}
// Where speakers live, on the map: while that tab is open, the areas in its list are drawn inside the picked area,
// darker where more speak the language, and the rest of the map steps back. A row picks its area on the map.
const WO={key:'',kind:'',hi:'',fs:[],tok:0};
async function sa1Shapes(b){const M=MID.sa1;if(!M.idx){try{M.idx=await getJSON(DP+'mid/sa1/index.json')}catch(e){return}}
  const want=M.idx.filter(i=>!M.st.has(i.k)&&i.b[0]<=b[2]&&i.b[2]>=b[0]&&i.b[1]<=b[3]&&i.b[3]>=b[1]);if(!want.length||want.length>30)return;want.forEach(i=>M.st.add(i.k));
  await Promise.all(want.map(async i=>{try{const j=await getJSON(`${DP}mid/sa1/${i.k}.json`);
    for(const f of (j.features||[])){const c=f.properties&&f.properties.c;if(!c||M.have.has(c)||!f.geometry||!/Polygon$/.test(f.geometry.type))continue;
      const q=unit1(c)||{c,n:'Small area '+c,s:''};M.have.add(c);M.fc.features.push({type:'Feature',geometry:f.geometry,properties:q})}
  }catch(e){M.st.delete(i.k)}}));if(map.getSource('m-sa1'))map.getSource('m-sa1').setData(M.fc)}
function woFeats(kind,C){const out=new Map(),fcs=kind==='sa1'?[DET.sa1.fc,MID.sa1.fc]:[DET[kind].fc,MID[kind].fc,D.s[kind]];
  for(const fc of fcs)for(const f of fc.features){const c=f.properties.c;if(C.has(c)&&!out.has(c))out.set(c,f)}return [...out.values()]}
function woBox(g){let a=180,b=90,c=-180,d=-90;const walk=x=>{if(typeof x[0]==='number'){a=Math.min(a,x[0]);c=Math.max(c,x[0]);b=Math.min(b,x[1]);d=Math.max(d,x[1])}else x.forEach(walk)};walk(g.coordinates);return [a,b,c,d]}
function woLayers(){if(map.getSource('wo'))return;
  map.addSource('wo',{type:'geojson',data:{type:'FeatureCollection',features:[]},tolerance:0.15});
  const at=map.getLayer('ste-line')?'ste-line':below;
  map.addLayer({id:'wo-f',type:'fill',source:'wo',layout:{visibility:'none'},paint:{'fill-color':['get','col'],'fill-opacity':0.9}},at);
  map.addLayer({id:'wo-e',type:'line',source:'wo',layout:{visibility:'none','line-join':'round'},paint:{'line-color':'#ffffff','line-width':['interpolate',['linear'],['zoom'],8,0.4,13,1.2]}},at);
  map.addLayer({id:'wo-h',type:'line',source:'wo',filter:['==',['get','c'],''],layout:{visibility:'none','line-join':'round'},paint:{'line-color':SELC,'line-width':3}},at);
  map.on('click','wo-f',e=>{const f=e.features&&e.features[0];if(f)woPick(f.properties.c,false)});
  map.on('mouseenter','wo-f',()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave','wo-f',()=>map.getCanvas().style.cursor='')}
function woBase(){for(const id of ['wo-dim','wo-base'])if(map.getLayer(id))map.removeLayer(id);if(!sel||!map.getSource(lay))return;
  map.addLayer({id:'wo-dim',type:'fill',source:lay,filter:['!=',['get','c'],sel.c],paint:{'fill-color':'#ffffff','fill-opacity':0.6}},'wo-f');
  map.addLayer({id:'wo-base',type:'fill',source:lay,filter:['==',['get','c'],sel.c],paint:{'fill-color':NONE,'fill-opacity':0.95}},'wo-f')}
function woOff(){WO.key='';WO.kind='';WO.hi='';WO.fs=[];if(!map.getSource('wo'))return;for(const id of ['wo-f','wo-e','wo-h'])map.setLayoutProperty(id,'visibility','none');for(const id of ['wo-dim','wo-base'])if(map.getLayer(id))map.removeLayer(id)}
function woHit(pt){return !!(WO.key&&map.getLayer('wo-f')&&map.queryRenderedFeatures(pt,{layers:['wo-f']}).length)}
function woMark(){const w=$('read').querySelector('.rpane[data-p="where"]');if(!w)return;w.querySelectorAll('li[data-c]').forEach(li=>li.classList.toggle('won',li.dataset.k===WO.kind&&li.dataset.c===WO.hi))}
function woPick(c,go){WO.hi=c;if(map.getLayer('wo-h'))map.setFilter('wo-h',['==',['get','c'],c]);woMark();
  const f=WO.fs.find(x=>x.properties.c===c);if(go&&f)fly(woBox(f.geometry));
  if(!go){const li=$('read').querySelector(`.rpane[data-p="where"] li[data-c="${CSS.escape(c)}"]`);if(li)li.scrollIntoView({block:'nearest',behavior:'smooth'})}}
async function whereMap(){if(!ready)return;const s=sel,pane=$('read').querySelector('.rpane[data-p="where"]');
  if(mode!=='lang'||!s||lay==='sa1'||rtab!=='where'||!pane||pane.hidden){woOff();return}
  const k=kids(s);if(!k||k.load||!k.rows){woOff();return}
  let kind=k.kind,all;const g=D.g[kind==='sa1'?'sa1':kind],j=g?6+2*g.langs.indexOf(L.g):0,row=c=>{const r=g.rows[c]||[];return {c,v:r[j]||0,p:r[0]||0}};
  // Every unit inside the picked area, including those with no speakers, so the area reads whole.
  if(kind==='sa1')all=Object.keys(g.rows).filter(c=>c.startsWith(s.c)).map(row);
  else if(lay==='ced'&&S2C){kind='sa2';const g2=D.g.sa2,j2=6+2*g2.langs.indexOf(L.g);all=Object.keys(S2C).filter(c=>S2C[c]===s.c).map(c=>{const r=g2.rows[c]||[];return {c,v:r[j2]||0,p:r[0]||0}})}
  else all=k.rows;
  const key=[s.c,lay,kind,L.g,metric].join('|'),tok=++WO.tok,fresh=WO.key.split('|')[0]!==s.c;
  if(kind==='sa1')await sa1Shapes(s.b);if(tok!==WO.tok)return;
  const vs=all.map(x=>metric==='n'?x.v:(x.p?x.v/x.p:0)),mx=Math.max(0,...vs),n=cols.length;
  const byC=new Map(all.map((x,i)=>[x.c,vs[i]]));
  const fs=woFeats(kind,new Set(byC.keys())).map(f=>{const v=byC.get(f.properties.c)||0;return {type:'Feature',geometry:f.geometry,properties:{c:f.properties.c,n:f.properties.n,col:v>0&&mx>0?cols[Math.min(n-1,Math.max(0,Math.ceil(n*v/mx)-1))]:NONE}}});
  woLayers();woBase();map.getSource('wo').setData({type:'FeatureCollection',features:fs});
  for(const id of ['wo-f','wo-e','wo-h'])map.setLayoutProperty(id,'visibility','visible');
  if(WO.key!==key)WO.hi='';WO.key=key;WO.kind=k.kind==='lga'&&kind==='sa2'?'':kind;WO.fs=fs;map.setFilter('wo-h',['==',['get','c'],WO.hi]);woMark();
  if(fresh)fly(s.b)}
// Services for the language, near the area being looked at.
const SVCK=[['gp','GPs who speak '],['hosp','Hospitals and health services'],['cc','Ethnic communities councils'],['sch','Community language schools teaching '],['eng','English classes for migrants (AMEP)'],['svc','Settlement services']];
function svcHTML(){return `<div id="svcp"><p class="sub svlede">Each service shows how near it is. Switch one on to see where they are on the map, and tap a point for its name and address.</p><div id="svcl"><p class="sub">Loading services…</p></div><div id="plslot"></div></div>`}
const SVG=[['Language help',[['itr'],['eng','English classes for migrants (AMEP)','#6b4e8f'],['sch','Community language schools teaching ','#005C5D']]],['Health',[['gp','GPs who speak ','#a2364f'],['hosp','Hospitals and health services','#1f5fa8']]],['Community',[['svc','Settlement services','#b4561f'],['cc','Ethnic communities councils','#c99a06'],['sbs']]]];
const PLS=[...document.querySelectorAll('#places .lay')].map(sp=>{const b=sp.querySelector('button[data-p]');return {sp,b,k:b.dataset.p,lab:b.textContent}});
function plHome(){const nav=$('places'),box=$('svcl');if(!nav)return;for(const x of PLS){if(x.sp.parentNode===nav)continue;if(box&&box.contains(x.sp))continue;x.b.textContent=x.lab;nav.appendChild(x.sp)}}
function svcFill(){const box=$('svcl');if(!box)return;const s=sel;pload().then(d=>{if(!$('svcl')||sel!==s)return;
  const ctr=s&&s.b?[(s.b[1]+s.b[3])/2,(s.b[0]+s.b[2])/2]:null,km=p=>{const R=6371,t=Math.PI/180,dl=(p[0]-ctr[0])*t,dn=(p[1]-ctr[1])*t,a=Math.sin(dl/2)**2+Math.cos(p[0]*t)*Math.cos(ctr[0]*t)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(a))};
  const kmL=v=>v<10?v.toFixed(1)+' km':Math.round(v)+' km',nm=esc(L.n),from=ctr?esc(s.n):'';
  const card=(k,col,ttl,fig,act)=>`<div class="svcard" data-k="${k}"><div class="svt"><i class="svdot" style="background:${col}"></i><b>${ttl}</b></div><p class="svf">${fig}</p><div class="svact">${act||''}</div></div>`;
  let h='';for(const [g,items] of SVG){let c='';for(const [k,lab,col] of items){
    if(k==='itr'){const S=supL();c+=card('itr','#3d4f4a','Interpreters and translators',S?`${fmt(S.all)} interpreters${S.tr_all!=null?' and '+fmt(S.tr_all)+' translators':''} list ${nm} in NAATI's directory. Where they work is not on the map yet.`:`Where ${nm} interpreters and translators work is not on the map yet.`,`<span class="svsoon">Not on the map yet</span>${NOK.has(L.n)?`<a class="svlink" href="${naatiURL(L.n)}" target="_blank" rel="noopener">NAATI directory</a>`:''}`);continue}
    if(k==='sbs'){c+=L.s?card('sbs','#00393a','SBS '+nm,`News, radio and podcasts in ${nm}.`,`<a class="svlink" href="${esc(L.s)}" target="_blank" rel="noopener">Listen on SBS</a>`):'';continue}
    let ls=d[k]||[];if(k==='sch')ls=ls.filter(r=>r.l&&r.l.includes(L.n));if(k==='gp')ls=ls.filter(gpHas);
    const seen=new Set();ls=ls.filter(r=>{const q=r.n+'|'+r.a;if(seen.has(q))return false;seen.add(q);return true});
    const ttl=esc(k==='sch'||k==='gp'?lab+L.n:lab);let fig;
    if(!ls.length)fig=k==='sch'||k==='gp'?'None found in Victoria.':'None found nearby.';
    else if(ctr){const ds=ls.map(r=>km(r.p)).sort((x,y)=>x-y),w=n=>ds.filter(v=>v<=n).length;fig=`Nearest is ${kmL(ds[0])} from ${from}. ${fmt(w(25))} within 25 km, ${fmt(w(50))} within 50 km.`;if(k==='hosp')fig+=` ${fmt(ls.filter(r=>!r.pr&&km(r.p)<=50).length)} of those within 50 km are public.`}
    else fig=k==='gp'?`${fmt(ls.length)} clinics in a first sample from Melbourne's north and Kilmore. Tap an area on the map to see how near they are.`:`${fmt(ls.length)} in Victoria. Tap an area on the map to see how near they are.`;
    c+=card(k,col,ttl,fig,'')}
    if(c)h+=`<h4 class="svgh">${g}</h4>${c}`}
  box.innerHTML=h;
  for(const x of PLS){const slot=box.querySelector(`.svcard[data-k="${x.k}"] .svact`);if(!slot)continue;x.b.innerHTML='<span class="sw" aria-hidden="true"></span><span class="l-off">Show on the map</span><span class="l-on">On the map</span>';slot.appendChild(x.sp)}
  }).catch(()=>{if($('svcl'))$('svcl').innerHTML='<p class="sub">The services could not load.</p>'})}
function overview(){
  const t=natNW(),top=Object.entries(stTot).sort((a,b)=>(b[1][L.g]||0)-(a[1][L.g]||0))[0];
  $('read').innerHTML=`<h2>${esc(L.n)}</h2><p class="sub">${fmt(t.n)} people speak it at home${top?`, most of them in ${esc((Object.entries(STATES).find(x=>x[1]===top[0])||[top[0]])[0])}`:''}. Tap a place on the map for its readings.</p>
  ${rtabs({sum:`${tiles([[fmt(t.n),'speak '+L.n+' at home'],[pct(t.n,t.p),'of Australia\'s people'],[pct(t.w,t.n,0),'speak English not well or not at all']])}
  <h3>English</h3>${engBars([[L.n+' speakers in Australia',t.w,t.n]])}${itrHTML(null)}${ageNat()}${occHTML(null)}`,where:whereHTML(null),svc:svcHTML()})}`;wireTabs();wireWhere(null);wireOcc(null)}
function show(s){
  const r=D.g[lay].rows[s.c]||[],[n,p,nw]=val(s.c,L.g);
  const langsHere=D.g[lay].langs.filter((g,i)=>!/Oth$|^Oth$/.test(g)&&(r[6+2*i]||0)>=10).length;
  const lote=r[4]||0,lnw=r[5]||0,st=STATES[s.s]||'OT',t=natNW(),wh=whereHTML(s);
  $('read').innerHTML=`<button class="ghost" id="back" type="button">‹ All of Australia</button>
  <h2 style="margin-top:14px">${esc(s.n)}</h2><p class="sub">${esc(s.s)}${s.e?' · '+esc(s.e):''}</p>
  ${rtabs({sum:`<div class="big"><div><b>${fmt(n)}</b><span>speak ${esc(L.n)} at home</span></div><div><b>${pct(n,p)}</b><span>of residents</span></div></div>
  ${tiles([[fmt(p),'residents'],[esc(String(r[2]||'–')),'median age'],[pct(lote,p,0),'speak another language at home'],[String(langsHere),'language groups with 10 or more speakers']])}
  <h3>English</h3><p class="sub">The darker part of each bar is the share who speak English not well or not at all.</p>${engBars([[L.n+' speakers here',nw,n],['Everyone here who speaks another language',lnw,lote],[L.n+' speakers in Australia',t.w,t.n]])}
  ${itrHTML(st)}${olangChart(r)}${ageArea(s)}${occHTML(s)}`,where:wh,svc:svcHTML()})}`;wireTabs();wireWhere(s);wireOcc(s);
  $('back').onclick=()=>{sel=null;overview();paint();fly([112.5,-44,154,-10])};
  $('read').querySelectorAll('li[data-l]').forEach(li=>li.onclick=()=>pick(LANGS.find(l=>l.n===li.dataset.l)));
  open(true);paint()}

// Occupations of employed speakers, by how well they speak English (2021 Census, TableBuilder).
const OCCL={lga:'data/occ_lga.json'},occLd={};let occE='all';
const OCCE=[['all','Everyone',[0,1,2,3]],['good','English well or very well',[0,1]],['little','English not well or not at all',[2,3]]];
function occRec(s){const ly=s?lay:'lga';if(!OCCL[ly])return {ly:null};const o=D.occ&&D.occ[ly];
  if(!o){if(!occLd[ly]){occLd[ly]=1;const re=()=>sel===s&&mode!=='area'&&(s?show(s):overview());getJSON(OCCL[ly]).then(j=>{(D.occ||(D.occ={}))[ly]=j;re()}).catch(()=>{(D.occ||(D.occ={}))[ly]=null;re()})}return {ly,wait:!(D.occ&&ly in D.occ)}}
  if(s)return {ly,o,r:o.rows[s.c]||o.rows[s.n]};const r={};for(const x of Object.values(o.rows))for(const [g,a] of Object.entries(x)){const t=r[g]||(r[g]=a.map(()=>0));a.forEach((v,i)=>t[i]+=v)}return {ly,o,r}}
function occSum(a,lv,nO){return [...Array(nO)].map((_,i)=>lv.reduce((t,j)=>t+(a[i*4+j]||0),0))}
function occHTML(s){const q=occRec(s);if(!q.ly)return '';if(!q.o)return q.wait?`<h3>Jobs</h3><p class="sub">Loading the jobs table…</p>`:'';
  const a=q.r&&q.r[L.g],b=q.r&&q.r._lote,nO=q.o.occ.length,lv=(OCCE.find(x=>x[0]===occE)||OCCE[0])[2],nm=s?s.n:'Australia';
  if(!a)return `<h3>Jobs</h3><p class="sub">Too few employed ${esc(L.n)} speakers in ${esc(nm)} to show their jobs.</p>`;
  const v=occSum(a,lv,nO),w=b?occSum(b,lv,nO):null,tv=v.reduce((x,y)=>x+y,0),tw=w?w.reduce((x,y)=>x+y,0):0;
  const ord=q.o.occ.map((n,i)=>i).sort((i,j)=>v[j]-v[i]),mx=Math.max(...ord.map(i=>Math.max(tv?v[i]/tv:0,tw?w[i]/tw:0)))||1;
  const body=tv<20?`<p class="sub">Fewer than 20 employed ${esc(L.n)} speakers here with ${esc(OCCE.find(x=>x[0]===occE)[1].toLowerCase())}, so the chart is left out.</p>`:
    `<ul class="occ">${ord.map(i=>`<li><span>${esc(q.o.occ[i])}</span><b>${pct(v[i],tv,0)}</b><div class="oc-bar" role="img" aria-label="${esc(q.o.occ[i])}: ${pct(v[i],tv,0)} of employed ${esc(L.n)} speakers${w&&tw?', against '+pct(w[i],tw,0)+' of all who speak another language':''}"><i style="width:${(100*v[i]/tv/mx).toFixed(1)}%"></i>${w&&tw?`<u style="left:${(100*w[i]/tw/mx).toFixed(1)}%"></u>`:''}</div></li>`).join('')}</ul>
    <div class="ob-key"><span><i class="k-occ"></i>Employed ${esc(L.n)} speakers (${fmt(tv)})</span>${w&&tw?`<span><i class="k-tick"></i>Everyone here who speaks another language</span>`:''}</div>`;
  return `<h3>Jobs of ${esc(L.n)} speakers${s?' in '+esc(nm):''}</h3><div class="seg" role="group" id="occseg">${OCCE.map(x=>`<button type="button" data-o="${x[0]}" aria-pressed="${occE===x[0]}">${esc(x[1])}</button>`).join('')}</div><div id="occb">${body}</div>`}
function wireOcc(s){$('read').querySelectorAll('#occseg button').forEach(b=>b.onclick=()=>{occE=b.dataset.o;const h=$('read').querySelector('#occseg');if(!h)return;const t=document.createElement('div');t.innerHTML=occHTML(s);h.parentNode.replaceChild(t.querySelector('#occseg'),h);$('occb').replaceWith(t.querySelector('#occb'));wireOcc(s)})}
const OLC=['#005C5D','#b4561f','#6b4e8f','#2f6fb0','#a2364f','#6f7d22','#8a5a2b','#1f8a8a'];
function olangChart(r){const ls=D.g[lay].langs.map((g,i)=>({g,v:r[6+2*i]||0,w:r[7+2*i]||0})).filter(o=>o.v>0&&!/Oth/.test(o.g)).sort((a,b)=>b.v-a.v).slice(0,8).map(o=>Object.assign(o,{l:LANGS.find(x=>x.g===o.g)})).filter(o=>o.l);
  if(!ls.length)return '';const mx=ls[0].v;
  return `<h3>Languages spoken here</h3><p class="sub">Each bar is everyone who speaks the language at home. The darker part is those who speak English not well or not at all.</p><ul class="list olang">${ls.map((o,i)=>`<li data-l="${esc(o.l.n)}" style="--oc:${OLC[i%OLC.length]}"><span>${esc(o.l.n)}</span><b>${fmt(o.v)}</b><div class="ob" role="img" aria-label="${esc(o.l.n)}: ${fmt(o.v)} speakers, ${fmt(o.w)} with little English"><i class="ob-all" style="width:${(100*o.v/mx).toFixed(1)}%"><i class="ob-nw" style="width:${o.v?(100*o.w/o.v).toFixed(1):0}%"></i></i></div><small>${pct(o.w,o.v,0)} little English</small></li>`).join('')}</ul><div class="ob-key"><span><i class="k-nw"></i>English not well or not at all</span><span><i class="k-all"></i>English well or very well</span></div>`}
function open(o){$('panel').classList.toggle('open',o);$('tab').textContent=o?'›':'‹'}
$('tab').onclick=()=>open(!$('panel').classList.contains('open'));
$('hear').onclick=()=>speak(L);
// Recent picks, autocomplete and the full list of languages.
const BROAD=[['ne','Northern European'],['se','Southern European'],['ee','Eastern European'],['sw','Southwest and Central Asian'],['sa','Southern Asian'],['sea','Southeast Asian'],['ea','Eastern Asian'],['ai','Australian Indigenous languages'],['ot','Other languages']];
const BOF={German:'ne',Afrikaans:'ne',Greek:'se',Italian:'se',Spanish:'se',French:'se',Portuguese:'se',Macedonian:'ee',Croatian:'ee',Serbian:'ee',Russian:'ee',Polish:'ee',Arabic:'sw','Persian (excl. Dari)':'sw',Turkish:'sw',Punjabi:'sa',Hindi:'sa',Nepali:'sa',Urdu:'sa',Tamil:'sa',Gujarati:'sa',Bengali:'sa',Malayalam:'sa',Sinhalese:'sa',Vietnamese:'sea',Tagalog:'sea',Filipino:'sea',Thai:'sea',Khmer:'sea',Indonesian:'sea',Mandarin:'ea',Cantonese:'ea',Korean:'ea',Japanese:'ea','First Nations languages':'ai',Samoan:'ot'};
const broad=l=>l.b||BOF[l.n]||'ot';
const START=['Punjabi','Greek','Mandarin','Arabic','Vietnamese','Italian','Nepali','First Nations languages'];
let recent=START.slice();try{const r=JSON.parse(localStorage.getItem('langmap_recent')||'null');if(Array.isArray(r))recent=r.filter(n=>LANGS.some(l=>l.n===n)).slice(0,8)}catch(e){}
if(!recent.length)recent=START.slice();
function chips(){$('chips').innerHTML=recent.map(n=>`<button type="button" data-l="${esc(n)}"${n===L.n?' class="on"':''}>${esc(n)}</button>`).join('')+'<button type="button" class="sur" id="surprise">Surprise me</button>';
  $('chips').querySelectorAll('button[data-l]').forEach(b=>b.onclick=()=>pick(LANGS.find(l=>l.n===b.dataset.l),false));
  $('surprise').onclick=()=>{const c=LANGS.filter(l=>l!==L&&l.h);pick(c[Math.floor(Math.random()*c.length)]);speak(L)};requestAnimationFrame(fit2)}
// Keep the recent-language chips to two rows, dropping the oldest ones that would start a third.
function fit2(){const box=$('chips');if(!box||!box.offsetParent)return;const bs=[...box.children];bs.forEach(b=>b.hidden=false);
  const rows=()=>new Set(bs.filter(b=>!b.hidden).map(b=>b.offsetTop)).size;
  for(let i=bs.length-2;i>=0&&rows()>2;i--){if(!bs[i].classList.contains('on'))bs[i].hidden=true}}
addEventListener('resize',()=>requestAnimationFrame(fit2));
function pick(l,move=true){if(!l)return;browse(false);setLang(l);
  if(move||!recent.includes(l.n)){recent=[l.n,...recent.filter(n=>n!==l.n)].slice(0,8);try{localStorage.setItem('langmap_recent',JSON.stringify(recent))}catch(e){}}
  chips()}
function lev(a,b){const m=a.length,n=b.length;let p=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]}
const fold=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z ]/g,'');
function matches(q){q=fold(q).trim();if(!q)return[];const out=[];
  LANGS.forEach(l=>{const n=fold(l.n),i=n.indexOf(q);let sc;
    if(i===0)sc=0;else if(i>0)sc=n[i-1]===' '?1:2;else{const tol=q.length<3?0:q.length<6?1:2;let best=9;
      for(const w of [q.length-1,q.length,q.length+1])if(w>0)for(let k=0;k+w<=n.length;k++)best=Math.min(best,lev(q,n.slice(k,k+w)));
      if(best<=tol)sc=3+best}
    if(sc!=null)out.push([sc,l])});
  return out.sort((a,b)=>a[0]-b[0]||a[1].n.localeCompare(b[1].n)).slice(0,8).map(x=>x[1])}
(()=>{const q=$('q'),ul=$('sug');let list=[],ix=-1;
  const close=()=>{ul.hidden=true;q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant');ix=-1};
  const mark=()=>{ul.querySelectorAll('li[data-i]').forEach(li=>li.setAttribute('aria-selected',+li.dataset.i===ix?'true':'false'));if(ix>=0){q.setAttribute('aria-activedescendant','sug'+ix);ul.children[ix].scrollIntoView({block:'nearest'})}};
  const show=()=>{list=matches(q.value);ix=list.length?0:-1;
    if(!q.value.trim()){close();return}
    ul.innerHTML=list.length?list.map((l,i)=>`<li id="sug${i}" role="option" data-i="${i}">${esc(l.n)}<small>${esc(BROAD.find(b=>b[0]===broad(l))[1])}</small></li>`).join(''):'<li class="none">No language matches. Try Show all.</li>';
    ul.hidden=false;q.setAttribute('aria-expanded','true');mark()};
  const choose=i=>{const l=list[i];if(!l)return;q.value='';close();pick(l);q.blur()};
  q.addEventListener('input',show);q.addEventListener('focus',()=>{if(q.value.trim())show()});
  q.addEventListener('keydown',e=>{if(ul.hidden&&e.key==='ArrowDown'){show();e.preventDefault();return}
    if(e.key==='ArrowDown'&&list.length){ix=(ix+1)%list.length;mark();e.preventDefault()}
    else if(e.key==='ArrowUp'&&list.length){ix=(ix-1+list.length)%list.length;mark();e.preventDefault()}
    else if(e.key==='Enter'){if(ix>=0)choose(ix);e.preventDefault()}
    else if(e.key==='Escape'){close()}});
  ul.addEventListener('mousedown',e=>{const li=e.target.closest('li[data-i]');if(li){e.preventDefault();choose(+li.dataset.i)}});
  q.addEventListener('blur',()=>setTimeout(close,120));
})();
function browse(o){const b=$('browse'),btn=$('all');if(o){
    b.innerHTML=`<div class="bhead"><b>All ${LANGS.length} languages on the map</b><button type="button" id="bclose">Close</button></div>`+BROAD.map(([k,t])=>{const ls=LANGS.filter(l=>broad(l)===k).sort((a,c)=>a.n.localeCompare(c.n));return ls.length?`<details><summary><span>${esc(t)}</span><small>${ls.length}</small></summary><ul>${ls.map(l=>`<li><button type="button" data-l="${esc(l.n)}"${l===L?' class="on"':''}>${esc(l.n)}</button></li>`).join('')}</ul></details>`:''}).join('');
    b.querySelectorAll('button[data-l]').forEach(x=>x.onclick=()=>pick(LANGS.find(l=>l.n===x.dataset.l)));
    $('bclose').onclick=()=>{browse(false);btn.focus()}}
  b.hidden=!o;$('panel').classList.toggle('browsing',o);btn.setAttribute('aria-expanded',o);if(o){$('panel').scrollTop=0;$('bclose').focus()}}
$('all').onclick=()=>browse($('browse').hidden);

// Short notes on what each kind of area is.
const AINFO={
  sch:['Language schools','Community language schools in Victoria accredited by the Department of Education for 2025, each teaching one language outside school hours, often on Saturdays in a school or community hall. With a language picked, the map shows the schools that teach it. Victoria only for now.'],
  amep:['English classes','Where the Adult Migrant English Program runs classes, from the Department of Home Affairs list of providers and locations. The program gives eligible migrants and humanitarian entrants free English tuition. Each dot is a class location, with the provider that runs it.'],
  hosp:['Hospitals and health services','Public and private hospitals from the Australian Institute of Health and Welfare\'s MyHospitals list, read in December 2026. The Services tab counts how many are near the place you are looking at.'],
  cc:['Communities councils','The ethnic and multicultural communities councils that belong to FECCA, the national body: a state council in each state and territory, and regional councils in country areas. Each speaks for the community groups in its area.'],
  gp:['GPs','Family doctors who list the languages they speak on their own clinic\'s website, gathered by hand for Melbourne\'s north and the Kilmore area as a first sample. Only Punjabi so far. Each dot is a clinic, with the doctors there who speak the language you have picked. Doctors move between clinics, so ring before going.'],
  svc:['Settlement services','Organisations the federal Department of Home Affairs funds to help migrants and refugees settle in, through its Settlement Engagement and Transition Support program. Each dot is the address on the department\'s list, usually a head office; most work across a wider region.'],
  sa1:['Small areas','The smallest areas the Census reports, each home to about 400 people (the ABS calls them SA1s), on its '+YEAR+' boundaries. With counts this small, the ABS adjusts the numbers slightly to protect people\'s privacy, so a figure of 1 or 2 may not be exact.'],
  sa2:['Suburbs','Suburbs and country towns, on the ABS\'s '+YEAR+' boundaries (Statistical Area 2). Each is home to roughly 3,000 to 25,000 people and is close to what most people think of as their suburb or town.'],
  lga:['Councils','The area each local council looks after, on the ABS\'s '+YEAR+' boundaries. A few councils have merged or changed their borders since.'],
  ced:['Federal electorates','The seats in the House of Representatives in Canberra, on the boundaries used at the '+YEAR+' Census. Some seats have been redrawn since.'],
  eng:['How well they speak English','Each box is a group of people who speak the language at home, by how well they told the Census they speak English. Tick a box to add that group to the map and untick it to take the group off. All shows everyone who speaks the language. Little English shows those who speak English not at all or not well, and Good English those who speak it well or very well. The arrow opens the four levels, to tick or untick one at a time; one always stays ticked. The map shades each area by the share of all its residents in the ticked groups, so with all four ticked it shows everyone who speaks the language. The four counts come from the ABS TableBuilder. Councils and federal electorates have their own; a small area uses its council\'s split between the levels, and a state electorate its state\'s. People who did not say how well they speak English are counted with very well and well.'],
  ward:['Council wards','The wards Victorian councils elect their councillors from, on the 2024 boundaries the Victorian Electoral Commission drew. The Census does not count by ward, so each ward adds up the 2021 small areas whose middle falls inside it, which makes the numbers close estimates. A council with no wards shows as one area. Victoria only.'],
  vlc:['State upper houses','Victoria\'s eight upper house regions and Tasmania\'s fifteen Legislative Council divisions. Each is worked out by adding up the 2021 small areas that fall inside it, so the numbers are close estimates. New South Wales, South Australia and Western Australia elect their upper house from the whole state, so the whole state shows. Queensland, the Northern Territory and the ACT have no upper house.'],
  sa4:['Regions','The regions the ABS splits each state into for its statistics (it calls them SA4s), each home to at least 100,000 people: parts of a capital city, such as Melbourne - West, or a country region, such as Ballarat or the Mallee. The numbers are the ABS\'s own 2021 Census counts for each region.'],
  sua:['Cities and towns','Every city and town of 10,000 people or more, as the ABS draws them for the 2021 Census (Significant Urban Areas). The capital cities are here too, as their built-up area. The numbers are the ABS\'s own Census counts for each city. A city that spills over a state border, such as Albury - Wodonga, is listed under one state.'],
  st:['States and territories','Each whole state and territory, adding up its 2021 suburbs. Pick it to compare the states with each other.'],
  sed:['State electorates',YEAR!==2021?'The seats in each state and territory parliament, as they were at the '+YEAR+' Census. Some have been redrawn since.':'The seats in each state and territory\'s lower house, which is the only house in Queensland, the Northern Territory and the ACT. Victoria\'s are its 2022 boundaries and the others are the ABS\'s 2025 boundaries. The Census does not count by these boundaries, so each seat adds up the 2021 small areas whose middle falls inside it, which makes the numbers close estimates. Tasmania\'s lower house has five divisions that each elect seven members.']};
(()=>{const box=$('ainfo');let pinned=null,open=null;
  const show=b=>{const [t,x]=AINFO[b.dataset.i];box.innerHTML=`<b>${esc(t)}</b>${esc(x)}`;box.hidden=false;
    const r=b.getBoundingClientRect(),w=Math.min(300,innerWidth-16);box.style.maxWidth=w+'px';
    let left=Math.min(Math.max(8,r.left+r.width/2-w/2),innerWidth-w-8);box.style.left=left+'px';
    const h=box.offsetHeight;box.style.top=(r.bottom+8+h<innerHeight?r.bottom+8:Math.max(8,r.top-8-h))+'px';
    document.querySelectorAll('.ai').forEach(x=>x.setAttribute('aria-expanded',x===b?'true':'false'));open=b};
  const hide=()=>{box.hidden=true;pinned=null;open=null;document.querySelectorAll('.ai').forEach(x=>x.setAttribute('aria-expanded','false'))};
  document.querySelectorAll('.ai').forEach(b=>{
    b.addEventListener('mouseenter',()=>{if(!pinned)show(b)});
    b.addEventListener('mouseleave',()=>{if(!pinned)hide()});
    b.addEventListener('focus',()=>{if(!pinned)show(b)});
    b.addEventListener('blur',()=>{if(!pinned)hide()});
    b.addEventListener('click',e=>{e.stopPropagation();if(pinned===b){hide();return}show(b);pinned=b});
  });
  document.addEventListener('click',e=>{if(pinned&&!box.contains(e.target))hide()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){const b=open;hide();b.focus()}});
  $('panel').addEventListener('scroll',()=>{if(open)hide()},{passive:true});
})();
(()=>{const SET={all:['na','nw','w','vw'],lo:['na','nw'],hi:['w','vw']};
  // One segment is always lit: the smallest group that holds every ticked level.
  const seg=()=>{const on=SET.all.filter(k=>eng[k]);return on.every(k=>SET.lo.includes(k))?'lo':on.every(k=>SET.hi.includes(k))?'hi':'all'};
  const draw=()=>{document.querySelectorAll('#who input[data-e]').forEach(c=>c.checked=!!eng[c.dataset.e]);const g=seg();document.querySelectorAll('#wseg button').forEach(b=>{const on=b.dataset.h===g;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});setWho();if(ready)setLang(L)};
  document.querySelectorAll('#wseg button').forEach(b=>b.onclick=()=>{SET.all.forEach(k=>eng[k]=SET[b.dataset.h].includes(k)?1:0);draw()});
  // The last ticked level can't be unticked, so the map never goes blank.
  document.querySelectorAll('#who input[data-e]').forEach(c=>c.onchange=()=>{const k=c.dataset.e;if(!c.checked&&SET.all.filter(x=>eng[x]).length===1){c.checked=true;return}eng[k]=c.checked?1:0;draw()});
  $('wmore').onclick=()=>{const w=$('who'),o=!w.classList.contains('open');w.classList.toggle('open',o);$('wmore').setAttribute('aria-expanded',o);$('wmore').setAttribute('aria-label',o?'Hide the four levels of English':'Show the four levels of English')};
  draw()})();
document.querySelectorAll('#layers button[data-l]').forEach(b=>b.onclick=async()=>{
  if(b.dataset.l==='sa1'&&!D.g.sa1){$('read').innerHTML='<p class="sub">Loading the small areas</p>';
    try{sa1P=sa1P||getJSON(DP+'g13_sa1.json');D.g.sa1=await sa1P}catch(e){sa1P=null;$('read').innerHTML='<p class="sub">The small areas could not load. Please try again.</p>';return}}
  lay=b.dataset.l;document.querySelectorAll('#layers button[data-l]').forEach(x=>{x.classList.toggle('on',x===b);x.parentNode.classList.toggle('on',x===b)});sel=null;asel=[];if(apop)apop.remove();setLang(L);detail();mid();lvsync()});
// Areas come in three kinds; the second row shows the choices inside the kind picked, and each kind remembers its last choice.
const LVM={};function lvg(l){const b=document.querySelector(`#layers button[data-l="${l}"]`);const w=b&&b.closest('[data-g]');return w?w.dataset.g:'co'}
function lvsync(){const g=lvg(lay);LVM[g]=lay;document.querySelectorAll('#lvls button').forEach(x=>{const on=x.dataset.g===g;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});document.querySelectorAll('#layers .lsub').forEach(d=>d.hidden=d.dataset.g!==g)}
document.querySelectorAll('#lvls button').forEach(x=>x.onclick=()=>{const g=x.dataset.g;if(lvg(lay)===g)return;const pick={st:'sa2'}[g]||LVM[g]||[...document.querySelectorAll(`#layers [data-g="${g}"] button[data-l]`)].find(y=>!y.closest('.lay').hidden)?.dataset.l;const b=pick&&document.querySelector(`#layers button[data-l="${pick}"]`);if(b)b.click()});
// By area: each area shaded by the share of residents who speak a language other than English at home.
let mode='lang',ashade='all',asel=[],apop=null;
const OTHN={CL_Oth:'Other Chinese languages',IAL_Oth:'Other Indian languages',SAL_Oth:'Other Southeast Asian island languages'};
function arow(c){return D.g[lay].rows[c]}
function ametric(c){const r=arow(c);if(!r)return [0,0];return [ashade==='nw'?r[5]||0:ashade==='hi'?Math.max(0,(r[4]||0)-(r[5]||0)):r[4]||0,r[0]||0]}
function aunit(c){return lay==='sa1'?unit1(c):(NAME[lay]||{})[c]}
function gbox(g){if(!g)return null;let b=[180,90,-180,-90];const w=a=>{if(typeof a[0]==='number'){b=[Math.min(b[0],a[0]),Math.min(b[1],a[1]),Math.max(b[2],a[0]),Math.max(b[3],a[1])]}else a.forEach(w)};w(g.coordinates);return b[0]<=b[2]?b:null}
function abox(u){let b=u&&u.b;if(typeof b==='string')b=JSON.parse(b);return b}
function astats(){const sh=[];for(const c of Object.keys(D.g[lay].rows)){const [n,p]=ametric(c);if(n>0&&p>=100)sh.push(mv(n,p))}sh.sort((a,b)=>a-b);
  const q=f=>sh.length?sh[Math.min(sh.length-1,Math.floor(f*sh.length))]:0;
  br=[];for(const f of [.2,.4,.6,.8,.95]){const v=nice(q(f));if(br.length&&v<=br[br.length-1])continue;br.push(v)}
  const r=ramp(OCHRE),k=br.length+1;cols=[...Array(k)].map((_,i)=>r(k===1?1:i/(k-1)))}
function aread(){if(mode==='catch')return cread();
  if(AL.g&&AL.k!==lay+':'+asel.map(u=>u.c).join()){AL.g=null;setTimeout(clngDraw,0)}

  if(!asel.length){
    const rows=units().map(u=>{const r=arow(u.c)||[];return {u,p:r[0]||0,n:r[4]||0,w:r[5]||0}}).filter(x=>x.p>=300);
    const src=Object.values(D.g.sa2.rows),P=src.reduce((a,r)=>a+(r[0]||0),0),N=src.reduce((a,r)=>a+(r[4]||0),0),W=src.reduce((a,r)=>a+(r[5]||0),0);
    rows.forEach(x=>x.h=Math.max(0,x.n-x.w));const k=ashade==='nw'?'w':ashade==='hi'?'h':'n',top=rows.slice().sort((a,b)=>b[k]/b.p-a[k]/a.p).slice(0,8);
    $('title').textContent='Australia';$('lede').textContent=`${fmt(N)} people, ${pct(N,P)} of residents, speak a language other than English at home. ${fmt(W)} of them speak English not well or not at all.`;
    $('read').innerHTML=`
    <h3>${ashade==='nw'?'Highest share with another language and little English':ashade==='hi'?'Highest share with another language and good English':'Highest share speaking another language'}</h3><ul class="list">${top.map(x=>`<li data-c="${esc(x.u.c)}"><span>${esc(x.u.n)}</span><b>${pct(x[k],x.p)}</b><i class="bar" style="width:${100*(x[k]/x.p)/(top[0][k]/top[0].p)}%;--fc:#c98a3e"></i></li>`).join('')}</ul>
    <p class="sub">Tap an area on the map, or tap the place in the sentence at the bottom of the map, to see its languages. Add more than one to count them together.</p>`;
    $('read').querySelectorAll('li[data-c]').forEach(li=>li.onclick=()=>afocus(aunit(li.dataset.c)));return}
  const ls=D.g[lay].langs,t={p:0,n:0,w:0,a:0,L:ls.map(()=>[0,0])};
  for(const u of asel){const r=arow(u.c)||[];t.p+=r[0]||0;t.n+=r[4]||0;t.w+=r[5]||0;t.a+=r[2]||0;ls.forEach((g,i)=>{t.L[i][0]+=r[6+2*i]||0;t.L[i][1]+=r[7+2*i]||0})}
  if(AL.g&&AL.us.length){const one=asel.length===1,u0=asel[0];$('title').textContent=one?u0.n:asel.length+' areas together';$('lede').textContent=one&&u0.s?u0.s:'';$('read').innerHTML=`<p class="sub" style="margin-top:10px"><b>${one?esc(u0.n):asel.length+' areas together'}</b>${one&&u0.s?' · '+esc(u0.s):''}</p>`+clangHTML(t,ls);clangBind();open(true);return}
  const oth=ls.indexOf('Oth'),items=ls.map((g,i)=>({g,i,v:t.L[i][0],w:t.L[i][1]})).filter(o=>o.v>0&&o.g!=='Oth').sort((a,b)=>b.v-a.v);
  const nm=o=>{const l=LANGS.find(x=>x.g===o.g);return l?l.n:OTHN[o.g]||o.g},one=asel.length===1,u0=asel[0];
  const li=lbar(nm,items.length?items[0].v:1);
  const more=items.length>10;
  const hd=AGRP&&AGRP.k===asel.map(u=>u.c).join()?[AGRP.n,AGRP.sub+' 2022 boundaries, estimated from small areas.']:one?[u0.n,[u0.s,u0.e].filter(Boolean).join(' · ')]:[asel.length+' areas together',''];
  $('title').textContent=hd[0];$('lede').textContent=hd[1];
  $('read').innerHTML=`<div class="abar"><button class="ghost" id="back" type="button">‹ All of Australia</button>${one?'':'<button class="ghost" id="aclear" type="button">Start again</button>'}</div>
  <div id="achips">${one?'':asel.map(u=>`<span class="achip"><span>${esc(u.n)}</span><button type="button" data-x="${esc(u.c)}" aria-label="Remove ${esc(u.n)}">×</button></span>`).join('')}</div>
  ${rtabs({sum:`<div class="big"><div><b>${fmt(t.n)}</b><span>speak another language at home, ${pct(t.n,t.p)} of residents</span></div><div><b>${fmt(t.w)}</b><span>of them speak English not well or not at all, ${pct(t.w,t.n)}</span></div></div>
  <div class="row"><span>Residents</span><b>${fmt(t.p)}</b></div>${one?`<div class="row"><span>Median age</span><b>${esc(String(arow(u0.c)?.[2]||'–'))}</b></div>`:''}
  <h3>Top languages here</h3>${LBKEY}<ul class="list alist lbl2">${items.slice(0,5).map(li).join('')}</ul>
  ${items.length>5?`<button type="button" class="ghost ago" data-t="langs">See all ${items.length} languages</button>`:''}
  <p class="sub" style="margin-top:12px">${one?'To count this area with others, tap another area on the map and press Add.':'Tap another area on the map and press Add to put it in the count.'}</p>`,
  langs:`<h3>Languages spoken here, largest first</h3>${LBKEY}<ul class="list alist lbl2">${items.slice(0,10).map(li).join('')}</ul>
  ${more?`<details class="amore"><summary>Show all ${items.length} languages</summary><ul class="list alist lbl2">${items.slice(10).map(li).join('')}</ul></details>`:''}
  ${oth>=0&&t.L[oth][0]?`<ul class="list alist"><li class="nolink"><span>All other languages</span><b>${fmt(t.L[oth][0])}</b><small>${fmt(t.L[oth][1])} speak English not well or not at all</small></li></ul>`:''}`,
  ages:YEAR===2021?`<div id="amed">${medBlock(asel,items.slice(0,15),nm,()=>{if(mode==='area'&&asel.length)aread()})}</div>`:''})}`;
  wireTabs();$('read').querySelectorAll('.ago').forEach(b=>b.onclick=()=>{const t=$('read').querySelector(`.rtabs button[data-t="${b.dataset.t}"]`);if(t)t.click()});
  $('back').onclick=()=>{aclear();fly([112.5,-44,154,-10])};
  if($('aclear'))$('aclear').onclick=()=>{aclear();fly([112.5,-44,154,-10])};
  $('read').querySelectorAll('#achips button[data-x]').forEach(b=>b.onclick=()=>aremove(b.dataset.x));
  $('read').querySelectorAll('li[data-g]').forEach(x=>x.onclick=()=>alOpen(x.dataset.g));
  open(true);if(!$('panel').classList.contains('browsing'))$('panel').scrollTop=$('read').offsetTop-8}

// Bars for a list of languages: the dark part speaks English not well or not at all, the light part well or very well.
const LBKEY='<div class="ob-key lbkey"><span><i class="k-aw"></i>English not well or not at all</span><span><i class="k-ag"></i>English well or very well</span></div>';
function lbar(nm,mx){return o=>{const lk=LANGS.some(x=>x.g===o.g),w=Math.min(o.w,o.v),W=v=>(100*v/(mx||1)).toFixed(2)+'%';
  return `<li class="lb${lk?'':' nolink'}"${lk?` data-g="${esc(o.g)}"`:''}><span>${esc(nm(o))}</span><b>${fmt(o.v)}</b><div class="lb-bar" role="img" aria-label="${esc(nm(o))}: ${fmt(o.v)} speakers, ${fmt(w)} of them speak English not well or not at all"><i class="lb-w" style="width:${W(w)}"></i><i class="lb-g" style="width:${W(o.v-w)}"></i></div><small>${w?fmt(w)+' speak English not well or not at all':'All speak English well or very well'}</small></li>`}}
// Median age from the Census's ten-year age groups, read off where half the speakers are counted.
function medOf(b){const t=b.reduce((p,q)=>p+q,0);if(t<50)return null;let c=0;for(let i=0;i<b.length;i++){if(c+b[i]>=t/2)return i*10+10*(t/2-c)/(b[i]||1);c+=b[i]}return null}
// Age counts summed over areas; null while a file is still loading, then redo() runs again.
function ageSum(us,redo,L2){const out={all:new Array(9).fill(0),L:{}},seen=new Set();let wait=false;
  for(const u of us){const k=ageKey(u,L2);if(!k||!AGEL[k[0]])continue;const id=k.join('|');if(seen.has(id))continue;seen.add(id);const ly=k[0];
    if(!(D.agea&&D.agea[ly])){wait=true;if(!ageLd[ly]){ageLd[ly]=1;getJSON(AGEL[ly]).then(j=>{(D.agea||(D.agea={}))[ly]=j;redo()}).catch(()=>{(D.agea||(D.agea={}))[ly]={};redo()})}else if(!ageSum.t)ageSum.t=setTimeout(()=>{ageSum.t=0;redo()},500);continue}
    const rec=D.agea[ly][k[1]];if(!rec)continue;for(const [g,b] of Object.entries(rec)){const t=g==='_all'?out.all:(out.L[g]||(out.L[g]=new Array(9).fill(0)));b.forEach((v,i)=>t[i]+=v)}}
  return wait?null:out}
function alist(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1]}
const ACOL=['#005C5D','#c98a3e','#6b4e8f','#a2364f','#1f5fa8','#3c8d5a','#b4561f','#8a7a12','#2a9d8f','#d1495b','#5e60ce','#7a5c3e','#0081a7','#9c6644','#6d597a'];
let AGON=null,AGK='';function medBlock(us,top,nm,redo){if(YEAR!==2021)return '';const a=ageSum(us,redo),H='<h3>Ages of the speakers of each language</h3>';if(!a)return H+'<p class="sub">Loading the ages…</p>';
  const sh=b=>{const t=b.reduce((p,q)=>p+q,0);return t?b.map(v=>100*v/t):null};
  const rows=top.filter(o=>a.L[o.g]&&a.L[o.g].reduce((p,q)=>p+q,0)>=50).slice(0,15);if(!rows.length)return '';
  const lines=rows.map((o,i)=>({g:o.g,v:sh(a.L[o.g]),c:ACOL[i%ACOL.length],w:2.4,np:1,label:nm(o)})),all=sh(a.all);
  if(all)lines.push({g:'_all',v:all,c:'#566563',d:'5 4',w:2.2,label:'Everyone here'});
  const k=rows.map(o=>o.g).join(',');if(k!==AGK||!AGON){AGK=k;AGON=new Set(rows.slice(0,4).map(o=>o.g).concat('_all'))}
  AGLINES=lines;return `${H}<p class="sub">Share of each language’s speakers in each ten-year age group. Tap a language to show or hide its line.</p><div id="agbox">${agBody()}</div>`}
let AGLINES=[];function agBody(){const on=AGLINES.filter(x=>AGON.has(x.g));
  return (on.length?ageChart(on,'Ages of the speakers of each language').replace(/<div class="ag-key">[\s\S]*<\/div>$/,''):'<p class="sub">Tap a language below to draw its line.</p>')+`<div class="agchips">${AGLINES.map(x=>`<button type="button" class="agchip${AGON.has(x.g)?' on':''}" data-g="${esc(x.g)}" aria-pressed="${AGON.has(x.g)}" style="--c:${x.c}"><i${x.d?' class="dash"':''}></i>${esc(x.label)}</button>`).join('')}</div>`}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.agchip');if(!b||!AGON)return;const g=b.dataset.g;AGON.has(g)?AGON.delete(g):AGON.add(g);const x=document.getElementById('agbox');if(x)x.innerHTML=agBody()});
function afly(){if(!asel.length)return;const bs=asel.map(abox).filter(Boolean);if(!bs.length)return;const cam=map.cameraForBounds([[Math.min(...bs.map(b=>b[0])),Math.min(...bs.map(b=>b[1]))],[Math.max(...bs.map(b=>b[2])),Math.max(...bs.map(b=>b[3]))]],{padding:pad(),maxZoom:12});if(cam)map.flyTo({...cam,duration:900})}
function aclear(){asel=[];if(apop)apop.remove();aread();paint();$('panel').scrollTop=0}
function afocus(u){if(!u)return;if(apop)apop.remove();asel=[u];aread();paint();afly()}
// A point well inside an area's largest piece, where its name can sit.
function lpt(c,b){const fs=[DET[lay].fc,MID[lay].fc,lay==='sa1'?FAR1.fc:(D.s[lay]||{features:[]})];let g=null;
  for(const fc of fs){const f=fc.features.find(f=>f.properties&&f.properties.c===c);if(f&&f.geometry){g=f.geometry;break}}
  const mid=b?[(b[0]+b[2])/2,(b[1]+b[3])/2]:null;if(!g)return mid;
  const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];if(!polys.length)return mid;
  const bb=r=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const [x,y] of r){if(x<x0)x0=x;if(y<y0)y0=y;if(x>x1)x1=x;if(y>y1)y1=y}return [x0,y0,x1,y1]};
  let ring=null,box=null,ar=-1;for(const p of polys){const k=bb(p[0]),a=(k[2]-k[0])*(k[3]-k[1]);if(a>ar){ar=a;ring=p[0];box=k}}
  const kx=Math.cos((box[1]+box[3])/2*Math.PI/180);
  const inside=(x,y)=>{let o=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)o=!o}return o};
  const dist=(x,y)=>{let m=1e9;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const ax=ring[j][0]*kx,ay=ring[j][1],bx=ring[i][0]*kx,by=ring[i][1],px=x*kx,dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?((px-ax)*dx+(y-ay)*dy)/l:0;t=Math.max(0,Math.min(1,t));const ex=px-ax-t*dx,ey=y-ay-t*dy,d=ex*ex+ey*ey;if(d<m)m=d}return m};
  let best=null,bd=-1;const N=14;for(let i=1;i<N;i++)for(let j=1;j<N;j++){const x=box[0]+(box[2]-box[0])*i/N,y=box[1]+(box[3]-box[1])*j/N;if(!inside(x,y))continue;const d=dist(x,y);if(d>bd){bd=d;best=[x,y]}}
  return best||mid}
function alabel(){const src=map.getSource('alabel');if(!src)return;const one=mode==='catch'?null:mode==='area'?(asel.length===1?asel[0]:null):sel;
  const pt=one?lpt(one.c,abox(one)):null;src.setData({type:'FeatureCollection',features:pt?[{type:'Feature',properties:{n:one.n},geometry:{type:'Point',coordinates:pt}}]:[]});alabel.one=pt?one:null;if(pt){if(!alabel.m){const el=document.createElement('div');el.className='apill';alabel.m=new maplibregl.Marker({element:el,anchor:'center'})}alabel.m.getElement().textContent=one.n;alabel.m.setLngLat(pt).addTo(map)}else if(alabel.m)alabel.m.remove();afit()}
function abig(b,n){if(!b)return false;const a=map.project([b[0],b[3]]),z=map.project([b[2],b[1]]);return Math.abs(z.x-a.x)>Math.min(n,14)*9*1.4&&Math.abs(z.y-a.y)>48}
function afit(){if(!map.getLayer('alabel'))return;const one=alabel.one;map.setLayoutProperty('alabel','visibility','none');if(alabel.m)alabel.m.getElement().style.visibility=one&&abig(abox(one),one.n.length)?'visible':'hidden';
  let t=1;if(mode!=='lang'&&asel.length){const bs=asel.map(abox).filter(Boolean);if(bs.length){const a=map.project([Math.min(...bs.map(b=>b[0])),Math.max(...bs.map(b=>b[3]))]),z=map.project([Math.max(...bs.map(b=>b[2])),Math.min(...bs.map(b=>b[1]))]),m=Math.max(Math.abs(z.x-a.x),Math.abs(z.y-a.y));t=Math.max(0,Math.min(1,(m-12)/(220-12)))}}
  if(Math.abs(t-afar)>0.02||(t!==afar&&(t===0||t===1))){afar=t;afade()}}
function aremove(c){asel=asel.filter(u=>u.c!==c);if(apop)apop.remove();aread();paint();if(asel.length)afly()}
function aadd(u){if(!u)return;if(apop)apop.remove();if(!asel.some(x=>x.c===u.c))asel.push(u);aread();paint();afly()}
function apin(u,ll){if(!u)return;if(apop)apop.remove();const [n,p]=[(arow(u.c)||[])[4]||0,(arow(u.c)||[])[0]||0],inSel=asel.some(x=>x.c===u.c);
  const el=document.createElement('div');el.className='apin';
  el.innerHTML=`<b>${esc(u.n)}</b><span>${pct(n,p,0)} speak another language</span><div><button type="button" class="go" aria-label="Open ${esc(u.n)}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.4 10.4 14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Open</button>${inSel?`<button type="button" class="add rm" aria-label="Remove ${esc(u.n)} from the selection">Remove</button>`:`<button type="button" class="add" aria-label="Add ${esc(u.n)} to the selection">+ Add</button>`}</div>`;
  el.querySelector('.go').onclick=()=>afocus(u);const ad=el.querySelector('.add');if(ad)ad.onclick=()=>inSel?aremove(u.c):aadd(u);
  apop=new maplibregl.Popup({closeButton:true,closeOnMove:false,offset:8,className:'apop',maxWidth:'260px'}).setLngLat(ll).setDOMContent(el).addTo(map);apin.hook()}
apin.hook=()=>{if(!apin.w){apin.w=1;const shut=()=>{if(apop)apop.remove()};for(const ev of ['wheel','dragstart','dblclick','pitchstart','rotatestart'])map.on(ev,shut);map.on('movestart',e=>{if(e.originalEvent)shut()});map.on('touchstart',e=>{if(e.originalEvent&&e.originalEvent.touches&&e.originalEvent.touches.length>1)shut()});map.getContainer().querySelectorAll('.maplibregl-ctrl-zoom-in,.maplibregl-ctrl-zoom-out').forEach(b=>b.addEventListener('click',shut))}}
function lpin(u,ll){if(apop)apop.remove();const [n,p]=val(u.c,L.g);const el=document.createElement('div');el.className='apin';
  el.innerHTML=`<b>${esc(u.n)}</b><span>${pct(n,p)} speak ${esc(L.n)}</span><div><button type="button" class="go" aria-label="Open ${esc(u.n)}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.4 10.4 14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Open</button></div>`;
  el.querySelector('.go').onclick=()=>{if(apop)apop.remove();sel=u;show(sel);const b=abox(u);if(b){const cam=map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:pad(),maxZoom:lay==='sa1'?14:12});if(cam)map.flyTo({...cam,duration:900})}};
  apop=new maplibregl.Popup({closeButton:true,closeOnMove:false,offset:8,className:'apop',maxWidth:'260px'}).setLngLat(ll).setDOMContent(el).addTo(map);apin.hook()}
function atip(s){const r=arow(s.c)||[],p=r[0]||0,n=r[4]||0,w=r[5]||0;return s.n+(s.e?' (estimate)':'')+': '+fmt(n)+' speak another language at home, '+pct(n,p)+' of residents. '+fmt(w)+' of them speak English not well or not at all.'}
function setMode(m){if(m===mode)return;document.querySelectorAll('button[data-p].on').forEach(b=>b.click());const was=mode;mode=m;if(AL.g){AL.g=null;setTimeout(clngDraw,0)}browse(false);if(apop)apop.remove();asel=[];sel=null;
  $('panel').classList.toggle('areamode',m!=='lang');$('panel').classList.toggle('catchmode',m==='catch');document.querySelectorAll('#mode button').forEach(b=>{const on=b.dataset.m===m;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  if(was==='catch')cend();
  if(m==='catch'){cstart();return}
  if(m==='area'){$('title').textContent='Languages at home';$('lede').textContent='Each area darkens with the '+(metric==='n'?'number':'share')+' of its residents who speak a language other than English at home.';astats();key();aread();paint()}
  else setLang(L)}
// By catchment: a circle round a place, a tapped point, a hospital or a Victorian health service's hospitals;
// every suburb whose centre falls inside is counted together.
const C={pts:null,name:'',sub:'',r:10,hs:null,hosOn:false,ca:null,cm:'area',add:[],by:'auto',circOn:true,build:false,drawing:false,dpts:[],dpoly:null,drop:[],back:null,hn:null,cx:new Set(),dpend:false,noTap:0,rs:null,ai:0,shapes:[],hist:[],placing:false,sid:0};let CA_NEXT=null;
function cstart(){if(lay!=='sa2'){const b=document.querySelector('#layers button[data-l="sa2"]');if(b)b.click()}
  $('title').textContent='Languages in a catchment';$('lede').textContent='Pick a place and a distance. The panel counts the languages of everyone who lives within the circle.';
  map.doubleClickZoom.disable();hosBtn();fineLoad();
  csrc();chsLoad();astats();key();if(C.pts)ccomp();cread();paint();if(C.pts)cfly()}
let CPIN=null;function cpin(){setTimeout(cdots,0);const p=mode==='catch'&&C.pts&&C.pts.length===1&&!C.needPlace&&!C.build?C.pts[0]:null;if(!p){if(CPIN){CPIN.remove();CPIN=null}return}if(!CPIN){const el=document.createElement('div');el.className='cpin';el.setAttribute('aria-hidden','true');CPIN=new maplibregl.Marker({element:el,anchor:'bottom'})}CPIN.setLngLat(p).addTo(map)}
function cend(){if(C.build){C.build=false;$('panel').classList.remove('building')}map.doubleClickZoom.enable();map.dragPan.enable();if(CPIN){CPIN.remove();CPIN=null}hshade('');C.hosOn&&PL.on.hosp&&document.querySelector('#places button[data-p="hosp"]').click();C.hosOn=false;for(const k of ['ccirc','hcat','cadd','cin','clng']){const s=map.getSource(k);if(s)s.setData({type:'FeatureCollection',features:[]})}}
function csrc(){if(!map.getSource('hcat')){map.addSource('hcat',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'hcat-f',type:'fill',source:'hcat',filter:['==',['get','k'],'w'],paint:{'fill-color':'#1f5fa8','fill-opacity':0.15}});
  map.addLayer({id:'hcat-l',type:'line',source:'hcat',filter:['==',['get','k'],'w'],paint:{'line-color':'#1f5fa8','line-width':2.4}});
  map.addLayer({id:'hcat-p',type:'line',source:'hcat',filter:['==',['get','k'],'p'],paint:{'line-color':'#1f5fa8','line-width':2.4,'line-dasharray':[1,1.5]}});
  map.addLayer({id:'hcat-u',type:'fill',source:'hcat',filter:['==',['get','k'],'u'],paint:{'fill-color':'#7d8786','fill-opacity':0.2}});
  map.addSource('hsub',{type:'geojson',data:{type:'FeatureCollection',features:[]}});map.addLayer({id:'hsub-f',type:'fill',source:'hsub',paint:{'fill-color':'#c98a3e','fill-opacity':0.3}});map.addLayer({id:'hsub-l',type:'line',source:'hsub',paint:{'line-color':'#b4561f','line-width':2.4}})}
  if(!map.getSource('hall')){map.addSource('hall',{type:'geojson',data:{type:'FeatureCollection',features:[]}});const bf=map.getLayer('hcat-f')?'hcat-f':undefined;
    map.addLayer({id:'hall-f',type:'fill',source:'hall',filter:['==',['get','t'],'f'],paint:{'fill-color':['get','col'],'fill-opacity':0.32}},bf);
    map.addLayer({id:'hall-l',type:'line',source:'hall',paint:{'line-color':['get','col'],'line-width':['case',['==',['get','t'],'f'],0,2.6],'line-opacity':['case',['==',['get','t'],'f'],0.9,1]}},bf)}
  if(!map.getSource('cdraw')){map.addSource('cdraw',{type:'geojson',data:{type:'FeatureCollection',features:[]}});map.addLayer({id:'cdraw-f',type:'fill',source:'cdraw',filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':'#6b4e8f','fill-opacity':0.08}});map.addLayer({id:'cdraw-l',type:'line',source:'cdraw',filter:['!=',['geometry-type'],'Point'],paint:{'line-color':'#6b4e8f','line-width':2.4,'line-dasharray':[2,1]}});map.addLayer({id:'cdraw-p',type:'circle',source:'cdraw',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':['case',['==',['get','f'],1],7,4],'circle-color':'#ffffff','circle-stroke-color':'#6b4e8f','circle-stroke-width':2}})}
  if(!map.getSource('cin')){map.addSource('cin',{type:'geojson',data:{type:'FeatureCollection',features:[]}});map.addLayer({id:'cin-f',type:'fill',source:'cin',paint:{'fill-color':'#005C5D','fill-opacity':0.42}});map.addLayer({id:'cin-l',type:'line',source:'cin',paint:{'line-color':'#ffffff','line-width':0.6,'line-opacity':0.7}})}
  if(!map.getSource('chov')){map.addSource('chov',{type:'geojson',data:{type:'FeatureCollection',features:[]}});map.addLayer({id:'chov-f',type:'fill',source:'chov',paint:{'fill-color':'#f2c14e','fill-opacity':0.35}});map.addLayer({id:'chov-l',type:'line',source:'chov',paint:{'line-color':'#c98a3e','line-width':2}})}
  if(!map.getSource('cadd')){map.addSource('cadd',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    map.addLayer({id:'cadd-f',type:'fill',source:'cadd',paint:{'fill-color':['case',['==',['get','k'],'d'],'#ffffff','#b4561f'],'fill-opacity':['case',['==',['get','k'],'d'],0.75,0.16]}});
    map.addLayer({id:'cadd-l',type:'line',source:'cadd',paint:{'line-color':['case',['==',['get','k'],'d'],'#7d8786','#b4561f'],'line-width':2,'line-dasharray':[2,1.5]}})}
  if(map.getSource('ccirc'))return;map.addSource('ccirc',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'ccirc-f',type:'fill',source:'ccirc',filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':'#005C5D','fill-opacity':0.05}});
  map.addLayer({id:'ccirc-c',type:'line',source:'ccirc',filter:['==',['geometry-type'],'Polygon'],paint:{'line-color':'#ffffff','line-width':4.5,'line-opacity':0.75}});map.addLayer({id:'ccirc-l',type:'line',source:'ccirc',filter:['==',['geometry-type'],'Polygon'],paint:{'line-color':'#003f40','line-width':2.2,'line-dasharray':[3,2]}});
  map.addLayer({id:'ccirc-p',type:'circle',source:'ccirc',filter:['==',['geometry-type'],'Point'],paint:{'circle-color':'#005C5D','circle-radius':4.5,'circle-stroke-color':'#ffffff','circle-stroke-width':1.5}})}
const KX=lat=>111.32*Math.cos(lat*Math.PI/180);
function caddSA2(){const out=[];for(const a of C.add){if(a.k==='sa1')continue;if(a.k==='sa2')out.push(a.c);else if(A2L)for(const [s2,l] of Object.entries(A2L))if(l===a.c)out.push(s2)}return out}
function caddDraw(){const s=map.getSource('cadd');if(!s)return;const fs=[];if(C.build&&false)for(const a of C.add){const g=a.g||((D.s[a.k]||{features:[]}).features.find(x=>x.properties.c===a.c)||{}).geometry;if(g)fs.push({type:'Feature',properties:{k:'a'},geometry:g})}s.setData({type:'FeatureCollection',features:fs})}
const S1C={};let sa1Rows=null;
function sa1At(ll){const k=ll.lng.toFixed(5)+','+ll.lat.toFixed(5);if(S1C[k])return S1C[k];const u=ABS+"SA1/MapServer/0/query?geometry="+ll.lng.toFixed(6)+","+ll.lat.toFixed(6)+"&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=sa1_code_2021,sa2_name_2021&returnGeometry=true&outSR=4326&geometryPrecision=6&f=geojson";
  return S1C[k]=fetch(u,{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>r.json()).then(j=>{const f=j.features&&j.features[0];return f?{k:'sa1',c:String(f.properties.sa1_code_2021),n:'small area in '+f.properties.sa2_name_2021,g:f.geometry}:null}).catch(()=>{delete S1C[k];return null})}
function sa1Load(){if(D.g.sa1)return Promise.resolve(D.g.sa1);sa1P=sa1P||getJSON(DP+'g13_sa1.json');return sa1P.then(j=>D.g.sa1=j).catch(e=>{sa1P=null;throw e})}
function sa2At(p){return D.s.sa2.features.find(x=>{const b=abox(x.properties);return b&&p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3]&&cinGeom(p,x.geometry)})}
function autoBy(ll){const f=sa2At([ll.lng,ll.lat]);if(!f)return 'sa2';const c=f.properties.c,s4=+c.slice(0,3),b=abox(f.properties);if(s4>=206&&s4<=214)return 'sa2';return b&&(b[2]-b[0])*(b[3]-b[1])<0.004?'sa2':'sa1'}
function cunitAt(ll,by){by=by||C.by;const p=[ll.lng,ll.lat];if(by==='lga'){const f=D.s.lga.features.find(x=>{const b=x.properties.b;return b&&p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3]&&cinGeom(p,x.geometry)});return f?{k:'lga',c:f.properties.c,n:f.properties.n.replace(/ \(Vic\.\)| \(.*\)$/,'')}:null}
  const f=D.s.sa2.features.find(x=>{const b=abox(x.properties);return b&&p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3]&&cinGeom(p,x.geometry)});return f?{k:'sa2',c:f.properties.c,n:f.properties.n}:null}
function ctoggle(ll){const by=C.by==='auto'?(C.pts?ccu():autoBy(ll)):C.by;if(by==='sa1'){Promise.all([sa1At(ll),sa1Load()]).then(([u])=>{if(!u)return;const par=u.c.slice(0,9),inC=asel.some(x=>x.c===par&&!C.add.some(a=>a.k==='sa2'&&a.c===par));
    const ai=C.add.findIndex(a=>a.k==='sa1'&&a.c===u.c),di=C.drop.findIndex(a=>a.k==='sa1'&&a.c===u.c);if(ai>=0){if(C.add[ai].ci)C.cx.add(u.c);C.add.splice(ai,1)}else if(di>=0)C.drop.splice(di,1);else if(inC)C.drop.push(u);else if(C.cx.has(u.c)){C.cx.delete(u.c);C.add.push(Object.assign({},u,{ci:1}))}else C.add.push(u);ccomp();cread();paint()}).catch(()=>{});return}
  const u=cunitAt(ll,by);if(!u)return;if(u.k==='lga'&&!A2L){getJSON(DP+'sa2_lga.json').then(j=>{A2L=j;ctoggle(ll)}).catch(()=>{});return}const i=C.add.findIndex(a=>a.k===u.k&&a.c===u.c);if(i>=0)C.add.splice(i,1);else if(u.k==='sa2'&&C.drop.some(d=>d.c===u.c))C.drop=C.drop.filter(d=>d.c!==u.c);else if(u.k==='sa2'&&asel.some(x=>x.c===u.c))C.drop.push(u);else C.add.push(u);ccomp();cread();paint()}
function hosBtn(){const b=$('chos');if(!b)return;const on=!!PL.on.hosp;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.lastChild.textContent=on?'Hide hospitals':'Show hospitals'}
const HCOL=['#e07a5f','#3d85c6','#8e7cc3','#6aa84f','#c27ba0','#f1c232','#e69138','#45818e','#cc4125','#76a5af','#a64d79','#38761d','#b45f06','#674ea7','#0b5394','#bf9000','#990000','#134f5c','#741b47','#4a86e8','#d5a6bd','#93c47d','#ff9900'];
function hat(e){const p=[e.lngLat.lng,e.lngLat.lat];const f=D.s.lga.features.find(x=>{const b=x.properties.b;return b&&p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3]&&cinGeom(p,x.geometry)});if(!f||!HS)return [];const c=f.properties.c,out=[];
  if(HSHADE==='net'){if(HN)HN.nets.forEach((cs,i)=>{if(cs.includes(c))out.push({v:'n'+i,n:HS.nets[i].n+' network'})})}else HS.nets.forEach((n,a)=>n.s.forEach((sv,b)=>{const h=HC[sv.n];if(h&&h.w.includes(c))out.push({v:'s'+a+'_'+b,n:sv.n})}));return out}
function hgo(v){if(HPOP){HPOP.remove();HPOP=null}const c=$('chs');c.value=v;c.dispatchEvent(new Event('change'))}
let HPOP=null;function hpick(e){const hs=hat(e);if(HPOP){HPOP.remove();HPOP=null}if(!hs.length)return;if(hs.length===1){hgo(hs[0].v);return}
  const el=document.createElement('div');el.innerHTML='<p class="sub" style="margin:0 0 6px">This spot is in more than one service’s catchment:</p>'+hs.map(h=>`<button type="button" class="ghost hpk" data-v="${h.v}">${esc(h.n)}</button>`).join('');el.querySelectorAll('.hpk').forEach(b=>b.onclick=()=>hgo(b.dataset.v));
  HPOP=new maplibregl.Popup({closeButton:true,offset:8,className:'apop',maxWidth:'260px'}).setLngLat(e.lngLat).setDOMContent(el).addTo(map)}
function htip(e){const t=$('tip');const hs=hat(e);map.getCanvas().style.cursor=hs.length?'pointer':'';if(!hs.length){t.style.display='none';return}t.textContent=hs.map(h=>h.n).join(' · ');t.style.display='block';t.style.left=e.point.x+12+'px';t.style.top=e.point.y+12+'px'}
let cKind='net',cGrp='h',szK='p',SZI=null,SZG={},szQ='',szBy='r',SZM=null;function cbrowse(o){const b=$('browse'),btn=$('cfind');if(!o){browse(false);btn.setAttribute('aria-expanded','false');return}
  if(!HS||!HS.nets||!HN){chsLoad();b.hidden=false;$('panel').classList.add('browsing');b.innerHTML='<div class="bhead"><b>Find a catchment</b><button type="button" id="bclose">Close</button></div><p class="sub">Loading the catchments…</p>';$('bclose').onclick=()=>cbrowse(false);setTimeout(()=>{if(!b.hidden&&$('panel').classList.contains('browsing'))cbrowse(true)},800);return}
  b.hidden=false;$('panel').classList.add('browsing');btn.setAttribute('aria-expanded','true');cdraw();$('panel').scrollTop=0;$('bclose').focus()}
function cdraw(){const b=$('browse');if(cGrp==='z'){szDraw();return}const sts=STO.filter(x=>D.s.lga.features.some(f=>f.properties.s===x));
  const list=cKind==='net'?`<p class="sub acount">12 network areas, as the Department of Health draws them</p><ul class="aul">${HS.nets.map((n,i)=>`<li><button type="button" class="ao cpk" data-v="n${i}" data-k="net"><i class="sw" style="background:${HCOL[i]}"></i>${esc(n.n)}</button></li>`).join('')}</ul>`
    :`<p class="sub acount">Health services that publish their own catchment, grouped by network</p>`+HS.nets.map((n,a)=>{const ss=n.s.map((sv,j)=>[sv,j]).filter(([sv])=>HC[sv.n]);return ss.length?`<details><summary><span>${esc(n.n)}</span><small>${ss.length}</small></summary><ul class="aul">${ss.map(([sv,j])=>`<li><button type="button" class="ao cpk" data-v="s${a}_${j}">${esc(sv.n)}</button></li>`).join('')}</ul></details>`:''}).join('');
  b.innerHTML=`<div class="bhead"><b>Find a catchment</b><span class="bhr"><button type="button" id="bclose">Close</button></span></div>
  <div class="cstep">Kind of catchment</div><div class="astates" id="cgrp"><button type="button" data-g="h" class="on" aria-pressed="true">Health</button><button type="button" data-g="z" aria-pressed="false">School zones</button></div>
  <div class="cstep">State or territory</div><div class="astates">${sts.map(x=>x==='Victoria'?`<button type="button" class="on" aria-pressed="true">${esc(STATES[x]||x)}</button>`:`<button type="button" disabled title="No health catchments here yet">${esc(STATES[x]||x)}</button>`).join('')}</div>
  <div class="cstep">Catchment</div><nav id="akind" aria-label="Kind of health catchment"><button type="button" data-k="net"${cKind==='net'?' class="on" aria-pressed="true"':' aria-pressed="false"'}>Health networks</button><button type="button" data-k="svc"${cKind==='svc'?' class="on" aria-pressed="true"':' aria-pressed="false"'}>Health service areas</button></nav>${list}`;
  b.querySelectorAll('#akind button').forEach(x=>x.onclick=()=>{cKind=x.dataset.k;cdraw()});b.querySelectorAll('#cgrp button').forEach(x=>x.onclick=()=>{if(x.dataset.g==='z'){cGrp='z';szDraw()}});
  $('bclose').onclick=()=>{cbrowse(false);$('cfind').focus()};
  b.querySelectorAll('.cpk').forEach(x=>x.onclick=()=>{cbrowse(false);if(HSHADE)hshade('');hgo(x.dataset.v)})}
function szIdx(cb){if(SZI&&SZM){cb&&cb();return}Promise.all([getJSON('data/szone_idx.json'),getJSON('data/szone_meta.json').catch(()=>({areas:[],lgas:[],m:{}}))]).then(([j,m])=>{SZI=j;SZM=m;cb&&cb()}).catch(()=>{})}
function szDraw(){const b=$('browse');if(!SZI){b.innerHTML='<div class="bhead"><b>Find a catchment</b><button type="button" id="bclose">Close</button></div><p class="sub">Loading the school zones…</p>';$('bclose').onclick=()=>cbrowse(false);szIdx(()=>{if(!b.hidden&&cGrp==='z')szDraw()});return}
  const all=SZI[szK],f=fold(szQ).trim(),hits=f?all.filter(x=>fold(x[0]).includes(f)):all,show=hits.slice(0,80);
  b.innerHTML=`<div class="bhead"><b>Find a catchment</b><span class="bhr"><button type="button" id="bclose">Close</button></span></div>
  <div class="cstep">Kind of catchment</div><div class="astates" id="cgrp"><button type="button" data-g="h" aria-pressed="false">Health</button><button type="button" data-g="z" class="on" aria-pressed="true">School zones</button></div>
  <div class="cstep">State or territory</div><div class="astates"><button type="button" class="on" aria-pressed="true">Vic.</button></div>
  <div class="cstep">Catchment</div><nav id="akind" aria-label="Kind of school zone"><button type="button" data-k="p"${szK==='p'?' class="on" aria-pressed="true"':' aria-pressed="false"'}>Primary school zones</button><button type="button" data-k="s"${szK==='s'?' class="on" aria-pressed="true"':' aria-pressed="false"'}>Year 7 zones</button></nav>
  <input id="szq" class="szq" type="search" placeholder="Type a school or town" aria-label="Find a school" value="${esc(szQ)}">
  ${f?'':`<nav id="szby" class="cleng sm" aria-label="Group the schools by"><button type="button" data-b="r" class="${szBy==='r'?'on':''}" aria-pressed="${szBy==='r'}">Department region</button><button type="button" data-b="l" class="${szBy==='l'?'on':''}" aria-pressed="${szBy==='l'}">Council</button></nav>`}
  <p class="sub acount">${f?`${fmt(hits.length)} of ${fmt(all.length)}`:fmt(all.length)} ${szK==='p'?'primary school zones':'Year 7 zones for government secondary schools'}, as the Department of Education draws them for 2027.</p>
  ${f?`<ul class="aul">${show.map(szLi).join('')}</ul>`:szTree(all)}`;
  $('bclose').onclick=()=>{cbrowse(false);$('cfind').focus()};
  b.querySelectorAll('#cgrp button').forEach(x=>x.onclick=()=>{cGrp=x.dataset.g;cdraw()});
  b.querySelectorAll('#akind button').forEach(x=>x.onclick=()=>{szK=x.dataset.k;szDraw()});
  b.querySelectorAll('#szby button').forEach(x=>x.onclick=()=>{szBy=x.dataset.b;szDraw()});
  const q=$('szq');q.oninput=()=>{szQ=q.value;const p=q.selectionStart;szDraw();const q2=$('szq');q2.focus();q2.setSelectionRange(p,p)};
  b.querySelectorAll('.szpk').forEach(x=>x.onclick=()=>{cbrowse(false);szPick(szK,+x.dataset.c)})}
const szLi=x=>`<li><button type="button" class="ao szpk" data-c="${x[1]}">${esc(x[0])}</button></li>`;
function szTree(all){const M=SZM||{areas:[],lgas:[],m:{}},det=(t,n,inner,cls)=>`<details${cls?` class="${cls}"`:''}><summary><span>${esc(t)}</span><small>${n}</small></summary>${inner}</details>`;
  if(szBy==='l'){const by={};all.forEach(x=>{const m=M.m[x[1]],k=m?M.lgas[m[1]]:'Other zones';(by[k]=by[k]||[]).push(x)});
    return Object.keys(by).sort((a,b)=>a==='Other zones'?1:b==='Other zones'?-1:a.localeCompare(b)).map(k=>det(k,by[k].length,`<ul class="aul">${by[k].map(szLi).join('')}</ul>`)).join('')}
  const R={};all.forEach(x=>{const m=M.m[x[1]],a=m?M.areas[m[0]]:['Other zones','Other zones'];((R[a[0]]=R[a[0]]||{})[a[1]]=R[a[0]][a[1]]||[]).push(x)});
  return Object.keys(R).sort((a,b)=>a==='Other zones'?1:b==='Other zones'?-1:a.localeCompare(b)).map(r=>{const as=R[r],n=Object.values(as).reduce((t,v)=>t+v.length,0);
    return det(r,n,`<div class="sznest">${Object.keys(as).sort().map(a=>det(a,as[a].length,`<ul class="aul">${as[a].map(szLi).join('')}</ul>`)).join('')}</div>`)}).join('')}
function szPick(k,c){szIdx(()=>{const row=SZI[k].find(x=>x[1]===c);if(!row)return;const go=g=>{const z=g&&g.g[c];if(!z)return;if(HSHADE)hshade('');if(C.pts&&$('cclear'))$('cclear').click();cbySet('sa1');
    cdrawFill({g:z,n:row[0]+(k==='p'?' zone':' Year 7 zone'),sub:(k==='p'?'Its primary school zone':'Its Year 7 zone')+' as the Department of Education draws it for 2027.'});};
  if(SZG[k])go(SZG[k]);else(k==='p'?Promise.all([getJSON('data/szone_p1.json'),getJSON('data/szone_p2.json')]).then(([x,y])=>({g:Object.assign({},x.g,y.g)})):getJSON('data/szone_7.json')).then(j=>{SZG[k]=j;go(j)}).catch(()=>{})})}
let HSM=[],HSHADE='';function hlabZ(){const z=map.getZoom();HSM.forEach(m=>{m.getElement().style.visibility=z>=m.minz?'visible':'hidden'})}map.on('zoom',()=>{if(HSM.length)hlabZ()});function hshade(k){HSHADE=k;if(HPOP){HPOP.remove();HPOP=null}HSM.forEach(m=>m.remove());HSM=[];const s=map.getSource('hall');const key=$('ckey');document.querySelectorAll('#cmaps button[data-k]').forEach(b=>{const on=b.dataset.k===k;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});$('panel').classList.toggle('hshading',!!k);
  if(!k||!s||!HS||!HS.nets){if(s)s.setData({type:'FeatureCollection',features:[]});if(key){key.hidden=true;key.innerHTML=''}return}
  const LG={};D.s.lga.features.forEach(f=>LG[f.properties.c]=FINE&&FINE[f.properties.c]?{properties:f.properties,geometry:FINE[f.properties.c]}:f);const fs=[],items=[];const mid=cs=>{const bs=cs.map(c=>LG[c]&&LG[c].properties.b).filter(Boolean);if(!bs.length)return null;let x=0,y=0;bs.forEach(b=>{x+=(b[0]+b[2])/2;y+=(b[1]+b[3])/2});return [x/bs.length,y/bs.length]};
  if(k==='net'){if(!HN){getJSON('data/hsnet.json').then(j=>{HN=j;hshade(k)}).catch(()=>{});return}
    HN.nets.forEach((cs,i)=>{const col=HCOL[i];cs.forEach(c=>{if(LG[c])fs.push({type:'Feature',properties:{t:'f',col},geometry:LG[c].geometry})});items.push({v:'n'+i,n:HS.nets[i].n,col,p:mid(cs)})})}
  else{let i=0;const own={};HS.nets.forEach((n,a)=>n.s.forEach((sv,b)=>{const h=HC[sv.n];if(!h)return;const col=HCOL[i++%HCOL.length];h.w.forEach(c=>{(own[c]=own[c]||[]).push(col)});items.push({v:'s'+a+'_'+b,n:sv.n,col,p:mid(h.w)})}));
    for(const [c,cs] of Object.entries(own))if(LG[c])fs.push({type:'Feature',properties:{t:'f',col:cs.length>1?'#8f9b99':cs[0]},geometry:LG[c].geometry})}
  s.setData({type:'FeatureCollection',features:fs});
  items.forEach(it=>{if(true)return;const el=document.createElement('div');el.className='hlab';el.textContent=it.n;el.style.setProperty('--c',it.col);const m=new maplibregl.Marker({element:el}).setLngLat(it.p).addTo(map);m.minz=Math.hypot(it.p[0]-144.96,it.p[1]+37.81)<0.7?9:6;HSM.push(m)});hlabZ();
  
  if(key){key.hidden=true;key.innerHTML=''}}
function rr(i){return C.rs&&C.rs[i]!=null?C.rs[i]:C.r}
function ccu(){if(!C.pts)return 'sa2';if(C.by==='auto'&&C.circOn&&C.pts.some((p,i)=>rr(i)>60))return 'sa2';return C.by==='auto'?autoBy({lng:C.pts[0][0],lat:C.pts[0][1]}):C.by}
function ring1(g){return g.type==='Polygon'?g.coordinates[0]:g.type==='MultiPolygon'?g.coordinates[0][0]:[]}
function mostlyIn(g,test,sp){const cs=ring1(g);if(!cs.length)return false;let x0=180,x1=-180,y0=90,y1=-90;for(const [x,y] of cs){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}if(test([(x0+x1)/2,(y0+y1)/2]))return true;let a=0,b=0;for(let i=0;i<8;i++)for(let j=0;j<8;j++){const p=[x0+(i+.5)/8*(x1-x0),y0+(j+.5)/8*(y1-y0)];if(cinGeom(p,g)){a++;if(test(p))b++}}if(a&&b/a>=0.4)return true;if(sp&&sp.length){let k=0;for(const p of sp)if(cinGeom(p,g))k++;if(k/sp.length>=0.4)return true}return false}
function shapeGrid(ring,test){let x0=180,x1=-180,y0=90,y1=-90;for(const [x,y] of ring){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}const out=[];for(let i=0;i<12;i++)for(let j=0;j<12;j++){const p=[x0+(i+.5)/12*(x1-x0),y0+(j+.5)/12*(y1-y0)];if(test(p))out.push(p)}return out}
let CS1={key:'',f:[],seq:0,t:null};
async function sa1Env(bb){const env=bb.map(v=>v.toFixed(5)).join(','),all=[],seen=new Set();for(let off=0;off<20000;off+=1000){const u=ABS+"SA1/MapServer/0/query?geometry="+env+"&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=sa1_code_2021,sa2_name_2021&returnGeometry=true&outSR=4326&geometryPrecision=5&maxAllowableOffset=0.0002&resultOffset="+off+"&resultRecordCount=1000&f=geojson";
  const j=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer'}).then(x=>x.json());const fs=j.features||[],n0=seen.size;for(const f of fs){const c=String(f.properties.sa1_code_2021);if(!seen.has(c)){seen.add(c);all.push(f)}}if(fs.length<1000||seen.size===n0)break}return {features:all}}
function csa1Apply(){const keep=C.add.filter(a=>!a.ci),have=new Set(keep.filter(a=>a.k==='sa1').map(a=>a.c));C.add=keep;if(C.circOn&&!C.needPlace&&C.pts&&ccu()==='sa1')for(const u of CS1.f)if(!have.has(u.c)&&!C.cx.has(u.c))C.add.push(u)}
function csa1Need(){if(!(C.circOn&&!C.needPlace&&C.pts&&ccu()==='sa1')){if(C.add.some(a=>a.ci))C.add=C.add.filter(a=>!a.ci);return}const key=C.pts.map((p,i)=>p.join(',')+'@'+rr(i)).join(';');csa1Apply();if(key===CS1.key)return;clearTimeout(CS1.t);const s=++CS1.seq;CS1.t=setTimeout(()=>csa1Fetch(key,s),250)}
async function csa1Fetch(key,s){const pts=C.pts.slice(),rs0=pts.map((p,i)=>rr(i));cbhint('Filling the small areas inside the circle…');
  try{const got=new Map(),seen=new Set();await sa1Load();
    for(const [pi,p] of pts.entries()){const r=rs0[pi],dx0=r*1.02/KX(p[1]),dy0=r*1.02/110.57,env=[p[0]-dx0,p[1]-dy0,p[0]+dx0,p[1]+dy0].map(v=>v.toFixed(5)).join(',');
      for(let off=0;off<20000;off+=1000){if(s!==CS1.seq)return;const n0=seen.size;const u=ABS+"SA1/MapServer/0/query?geometry="+env+"&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=sa1_code_2021,sa2_name_2021&returnGeometry=true&outSR=4326&geometryPrecision=5&maxAllowableOffset=0.0002&resultOffset="+off+"&resultRecordCount=1000&f=geojson";
        const j=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer'}).then(x=>x.json());const fs=j.features||[];
        for(const f of fs){const g=f.geometry;if(!g)continue;const c=String(f.properties.sa1_code_2021);seen.add(c);if(got.has(c))continue;const inC=q=>{const dx=(q[0]-p[0])*KX(p[1]),dy=(q[1]-p[1])*110.57;return dx*dx+dy*dy<=r*r};
          if(mostlyIn(g,inC)||cinGeom(p,g))got.set(c,{k:'sa1',c,n:'small area in '+f.properties.sa2_name_2021,g,ci:1})}
        if(fs.length<1000||seen.size===n0)break}}
    if(s!==CS1.seq)return;CS1.key=key;CS1.f=[...got.values()];ccomp();cread();paint();cbhint(C.build?'Change the size and the areas inside fill in. Tap any area to add it or take it out.':'')}
  catch(e){if(s===CS1.seq)cbhint('The small areas could not load. Try again, or set taps to Suburb.')}}
function ccircle([x,y],r){const c=[];for(let i=0;i<=72;i++){const a=2*Math.PI*i/72;c.push([x+r*Math.cos(a)/KX(y),y+r*Math.sin(a)/110.57])}return c}
function cinRing(p,ring){let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>p[1])!==(yj>p[1])&&p[0]<(xj-xi)*(p[1]-yi)/(yj-yi)+xi)c=!c}return c}
function cinGeom(p,g){if(!g)return false;const ps=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];return ps.some(poly=>cinRing(p,poly[0])&&!poly.slice(1).some(h=>cinRing(p,h)))}
function hcatDraw(){if(map.getLayer('hall-f'))map.setPaintProperty('hall-f','fill-opacity',C.ca?0.19:0.32);if(map.getLayer('hall-l'))map.setPaintProperty('hall-l','line-opacity',C.ca?0.35:0.9);const s=map.getSource('hcat');if(!s)return;const ca=C.ca;if(!ca){s.setData({type:'FeatureCollection',features:[]});return}
  const g=ugeom((ca.net!=null?'n':'s')+ca.w.join(','),ca.w,()=>{if(C.ca===ca)hcatDraw()});
  const fs=[];if(g)fs.push({type:'Feature',properties:{k:'w'},geometry:g});else ca.w.forEach(c=>{const gg=lg(c);if(gg)fs.push({type:'Feature',properties:{k:'w'},geometry:gg})})
  const pk=new Set(ca.p||[]),uk=new Set(ca.net!=null?hunc(ca.ni):[]);D.s.lga.features.forEach(f=>{const c=f.properties.c;if(!pk.has(c)&&!uk.has(c))return;const gg=lg(c)||f.geometry;if(pk.has(c))fs.push({type:'Feature',properties:{k:'p'},geometry:gg});if(uk.has(c))fs.push({type:'Feature',properties:{k:'u'},geometry:gg})});
  s.setData({type:'FeatureCollection',features:fs})}
let HOVT=null,HOVK='';function chovSet(g){const s=map.getSource('chov');if(s)s.setData({type:'FeatureCollection',features:g?[{type:'Feature',properties:{},geometry:g}]:[]})}
function chov(e){if(C.build&&mode==='catch'){if(!BPOP){map.getCanvas().style.cursor=''}return}if(mode!=='catch'||!C.pts||HSHADE||C.drawing||(!C.build&&C.ca)){chovSet(null);return}const ll=e.lngLat;const sign=u=>{if(!C.build||!u)return;const inn=cinNow(u),t=$('tip');t.textContent=(inn?'− Take out ':'+ Add ')+u.n;t.style.display='block';t.style.left=e.point.x+14+'px';t.style.top=e.point.y+14+'px';if(map.getLayer('chov-f'))map.setPaintProperty('chov-f','fill-color',inn?'#a2364f':'#3c8d5a')};
  const by=C.by==='auto'?autoBy(ll):C.by;if(by==='sa1'){HOVK='';clearTimeout(HOVT);HOVT=setTimeout(()=>sa1At(ll).then(u=>{if(u&&mode==='catch'){chovSet(u.g);sign(u)}}),150);return}const u=cunitAt(ll,by);sign(u);if(!u){chovSet(null);return}if(HOVK===u.k+u.c)return;HOVK=u.k+u.c;chovSet(u.k==='lga'?lg(u.c):(D.s.sa2.features.find(x=>x.properties.c===u.c)||{}).geometry)}
let HSUBN=null,HSH=null,hshLd=1,FINE=null,fineLd=0,TURF=null;const UC={};
function fineLoad(){if(FINE||fineLd||YEAR!==2021)return;fineLd=1;const u=ABS+"LGA/MapServer/0/query?where="+encodeURIComponent("state_name_2021='Victoria'")+"&outFields=lga_code_2021&returnGeometry=true&outSR=4326&geometryPrecision=5&maxAllowableOffset=0.00001&f=geojson";
  fetch(u,{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>r.ok?r.json():Promise.reject(r.status)).then(j=>{const o={};j.features.forEach(f=>{if(f.geometry)o['LGA'+f.properties.lga_code_2021]=f.geometry});FINE=o;if(mode==='catch'){hcatDraw();if(HSHADE)hshade(HSHADE)}}).catch(()=>{fineLd=0})}
function lg(c){if(FINE&&FINE[c])return FINE[c];const f=D.s.lga.features.find(x=>x.properties.c===c);return f?f.geometry:null}
function ugeom(key,cs,done){if(UC[key])return UC[key];if(!FINE)return null;if(UC[key]===0)return null;UC[key]=0;
  (TURF?Promise.resolve(TURF):import('https://cdn.jsdelivr.net/npm/@turf/turf@7.2.0/+esm').then(m=>TURF=m)).then(t=>{const fs=cs.map(c=>FINE[c]).filter(Boolean).map(g=>({type:'Feature',properties:{},geometry:g}));if(!fs.length){delete UC[key];return}
    let u;try{u=fs.length>1?t.union(t.featureCollection(fs)):fs[0]}catch(e){u=null}if(u){UC[key]=u.geometry;done&&done()}else delete UC[key]}).catch(()=>{delete UC[key]});return null}function hsubSet(n){const s=map.getSource('hsub');if(!s)return;const h=n&&HC[n];const g=h?ugeom('s'+h.w.join(','),h.w,()=>{if(HSUBN===n)hsubSet(n)}):null;HSUBN=n;s.setData({type:'FeatureCollection',features:g?[{type:'Feature',properties:{},geometry:g}]:[]})}
const LCOL=['#f3e7cf','#e9cf9b','#dfb46b','#c98a3e','#a8662a','#7a4519'];let LBRK=[];
// A language inside a picked area (By area) uses the catchment's language view, on the suburbs that make up the area.
let S2U=null,s2uP=null;function s2uLoad(){if(!s2uP)s2uP=getJSON('data/sa2_sua.json').then(j=>{S2U=j;if(mode==='lang'&&sel)show(sel);if(mode==='area'&&!$('browse').hidden&&$('panel').classList.contains('browsing'))adraw()}).catch(()=>{S2U={}});return s2uP}
const AL={g:null,us:[],est:false};function LG(){return mode==='area'?AL.g:C.lang}function CW(){return mode==='area'?'area':'catchment'}
function lread(){if(mode==='catch')cread();else if(mode==='area'&&AL.g)aread()}
function ringC(r){let a=0,x=0,y=0;for(let k=0,n=r.length-1;k<n;k++){const [x0,y0]=r[k],[x1,y1]=r[k+1],f=x0*y1-x1*y0;a+=f;x+=(x0+x1)*f;y+=(y0+y1)*f}return a?[x/(3*a),y/(3*a)]:r[0]}
function inGeom(pt,g){const P=g.type==='Polygon'?[g.coordinates]:g.coordinates;let c=false;for(const poly of P)for(const r of poly)for(let k=0,j=r.length-1;k<r.length;j=k++){const [xi,yi]=r[k],[xj,yj]=r[j];if((yi>pt[1])!==(yj>pt[1])&&pt[0]<(xj-xi)*(pt[1]-yi)/(yj-yi)+xi)c=!c}return c}
const S2P={};function s2pt(f){const c=f.properties.c;if(S2P[c])return S2P[c];const g=f.geometry,P=g.type==='Polygon'?[g.coordinates]:g.coordinates;let big=P[0],ba=0;for(const q of P){const r=q[0];let a=0;for(let k=0;k<r.length-1;k++)a+=r[k][0]*r[k+1][1]-r[k+1][0]*r[k][1];if(Math.abs(a)>ba){ba=Math.abs(a);big=q}}let pt=ringC(big[0]);if(!inGeom(pt,g)){const b=f.properties.b;pt=b?[(b[0]+b[2])/2,(b[1]+b[3])/2]:big[0][0]}return S2P[c]=pt}
async function alUnits(){const out=[],seen=new Set(),push=c=>{if(!seen.has(c)&&NAME.sa2[c]){seen.add(c);out.push(NAME.sa2[c])}};AL.est=false;
  if(lay==='sa2')asel.forEach(u=>push(u.c));
  else if(lay==='sa1')asel.forEach(u=>push(u.c.slice(0,9)));
  else if(lay==='lga'){if(!A2L)A2L=await getJSON(DP+'sa2_lga.json').catch(()=>({}));const S=new Set(asel.map(u=>u.c));for(const [c,l] of Object.entries(A2L))if(S.has(l))push(c)}
  else if(lay==='ced'){if(!S2C)S2C=await getJSON(DP+'sa2_ced.json').catch(()=>({}));const S=new Set(asel.map(u=>u.c));for(const [c,l] of Object.entries(S2C))if(S.has(l))push(c)}
  else if(lay==='sa4'){const S=new Set(asel.map(u=>u.c.slice(3)));for(const c in NAME.sa2)if(S.has(c.slice(0,3)))push(c)}
  else if(lay==='sua'){await s2uLoad();const S=new Set(asel.map(u=>u.c));for(const [c,u] of Object.entries(S2U||{}))if(S.has(u))push(c)}
  else if(lay==='st'){const S=new Set(asel.map(u=>u.c[3]));for(const c in NAME.sa2)if(S.has(c[0]))push(c)}
  else{AL.est=true;const gs=asel.map(u=>{const f=D.s[lay].features.find(f=>f.properties.c===u.c);return f&&f.geometry}).filter(Boolean),sts=new Set(asel.map(u=>u.s));
    for(const f of D.s.sa2.features){if(!sts.has(f.properties.s)||AJUNK.test(f.properties.n))continue;const b=f.properties.b,pt=s2pt(f);if(gs.some(g=>inGeom(pt,g)))push(f.properties.c)}}
  return out}
async function alOpen(g){AL.g=g;AL.us=[];AL.k=lay+':'+asel.map(u=>u.c).join();C.leng=C.la=C.lj=C.ltop='all';$('read').innerHTML='<p class="sub">Working out the suburbs in this area…</p>';AL.us=await alUnits();if(AL.g!==g||mode!=='area')return;aread();setTimeout(clngDraw,0);afly&&afly();$('panel').scrollTop=$('read').offsetTop-8}
function clangUnits(ls){const i=ls.indexOf(LG()),out=[];if(i<0)return out;const AS=new Set(asel.map(u=>u.c));if(mode==='area'){const val=r=>{const sp=r[6+2*i]||0,nw=r[7+2*i]||0;return C.leng==='w'?Math.max(0,sp-nw):C.leng==='nw'?nw:sp};if(clSa()&&D.g.sa1&&CL1.ok===AL.g){const j=D.g.sa1.langs.indexOf(LG());const G=new Map();for(const fc of [DET.sa1.fc,MID.sa1.fc])for(const f of fc.features)if(!G.has(f.properties.c))G.set(f.properties.c,f.geometry);const val1=r=>{const sp=r[6+2*j]||0,nw=r[7+2*j]||0;return C.leng==='w'?Math.max(0,sp-nw):C.leng==='nw'?nw:sp};for(const u of AL.us)for(const [c,r] of Object.entries(D.g.sa1.rows))if(c.startsWith(u.c)){const g=G.get(c);if(g&&j>=0)out.push({k:'sa1',c,g,n:'Small area '+c.slice(9),v:val1(r)})}if(out.length)return out}for(const u of AL.us){const r=D.g.sa2.rows[u.c];if(r)out.push({k:'sa2',c:u.c,n:u.n,v:val(r)})}return out}const val=r=>{const sp=r[6+2*i]||0,nw=r[7+2*i]||0;return C.leng==='w'?Math.max(0,sp-nw):C.leng==='nw'?nw:sp};
  for(const u of asel){const r=D.g.sa2.rows[u.c];if(r)out.push({k:'sa2',c:u.c,n:u.n,v:val(r)})}
  if(D.g.sa1)for(const a of C.add)if(a.k==='sa1'&&!AS.has(a.c.slice(0,9))){const r=D.g.sa1.rows[a.c];if(r)out.push({k:'sa1',c:a.c,g:a.g,n:a.n,v:val(r)})}
  return out}
// By area: Where they live shows the area's suburbs, or the small areas of about 400 people inside them.
// An area of one or two suburbs opens on small areas, as its suburbs alone say little.
const CL1={ok:null,ld:null};
function clSa(){return mode==='area'&&!!AL.us&&AL.us.length<=40}
async function clSa1Load(){const g=AL.g;if(CL1.ok===g||CL1.ld===g)return;CL1.ld=g;
  try{sa1P=sa1P||getJSON(DP+'g13_sa1.json');D.g.sa1=await sa1P}catch(e){sa1P=null;CL1.ld=null;return}
  const bs=AL.us.map(u=>u.b).filter(Boolean);if(bs.length){const b=[Math.min(...bs.map(x=>x[0])),Math.min(...bs.map(x=>x[1])),Math.max(...bs.map(x=>x[2])),Math.max(...bs.map(x=>x[3]))];await sa1Shapes(b)}
  CL1.ld=null;if(AL.g!==g||mode!=='area')return;CL1.ok=g;clngDraw();const P=$('panel'),y=P?P.scrollTop:0;lread();if(P)P.scrollTop=y}
function clsaHTML(){const on=clSa()?'sa1':'sa2';return `<nav class="cleng sm clsa" aria-label="Show suburbs or small areas">${[['sa2','Suburbs'],['sa1','Small areas']].map(([k,l])=>`<button type="button" data-sa="${k}" class="${on===k?'on':''}" aria-pressed="${on===k}">${l}</button>`).join('')}</nav>`}
function cltopHTML(){const us=clangUnits(D.g.sa2.langs).filter(u=>u.v>0).sort((a,b)=>b.v-a.v).slice(0,10);if(!us.length)return '';const mx=us[0].v,fc=(FAM[(LANGS.find(x=>x.g===LG())||{}).f]||{c:'#c98a3e'}).c;
  return `<h4 class="svgh">Top 10 suburbs</h4><ul class="list wl cltop">${us.map(u=>`<li><span>${esc(u.n)}</span><b>${fmt(u.v)}</b><i class="bar" style="width:${(100*u.v/mx).toFixed(1)}%;--fc:${fc}"></i></li>`).join('')}</ul>`}
function clngBreaks(vs){const nz=vs.filter(v=>v>0).sort((a,b)=>a-b);if(!nz.length)return [];const q=p=>nz[Math.min(nz.length-1,Math.floor(p*nz.length))];const nice=v=>v<10?Math.max(1,Math.round(v)):v<100?Math.round(v/5)*5:Math.round(v/10)*10;const b=[...new Set([q(.2),q(.4),q(.6),q(.8)].map(nice))].filter(v=>v>0);return b}
function clngDraw(){if(!map.getSource('clng')){map.addSource('clng',{type:'geojson',data:{type:'FeatureCollection',features:[]}});const bf=map.getLayer('ccirc-f')?'ccirc-f':undefined;map.addLayer({id:'clng-o',type:'line',source:'clng',paint:{'line-color':'#005C5D','line-width':5,'line-opacity':1}},bf);map.addLayer({id:'clng-f',type:'fill',source:'clng',paint:{'fill-color':['get','col'],'fill-opacity':1}},bf);map.addLayer({id:'clng-l',type:'line',source:'clng',paint:{'line-color':'#ffffff','line-width':0.5,'line-opacity':0.8}},bf)}
  const s=map.getSource('clng');if(!(mode==='area'&&AL.g&&asel.length)&&(!C.lang||!C.pts||mode!=='catch'||C.build)){s.setData({type:'FeatureCollection',features:[]});cinDraw();return}const ls=D.g.sa2.langs,us=clangUnits(ls);LBRK=clngBreaks(us.map(u=>u.v));const col=v=>{if(!v)return '#dcefea';let k=0;while(k<LBRK.length&&v>=LBRK[k])k++;return LCOL[Math.min(LCOL.length-1,k+1)]};const ix={};D.s.sa2.features.forEach(f=>ix[f.properties.c]=f);
  s.setData({type:'FeatureCollection',features:us.map(u=>{const g=u.k==='sa1'?u.g:(ix[u.c]||{}).geometry;return g?{type:'Feature',properties:{col:col(u.v)},geometry:g}:null}).filter(Boolean)});cinDraw();const lg=$('clleg');if(lg)lg.innerHTML=clegHTML()}
function clegHTML(){if(!LBRK.length)return '<span class="sub">No speakers in these areas.</span>';const labs=['none'].concat(['under '+fmt(LBRK[0])]).concat(LBRK.map((b,i)=>fmt(b)+(i<LBRK.length-1?'–'+fmt(LBRK[i+1]-1):'+')));const cols=['#dcefea'].concat(LCOL.slice(1,LBRK.length+2));return `<div class="clleg">${cols.map((c,i)=>`<span><i style="background:${c}"></i>${labs[i]||''}</span>`).join('')}</div>`}
function clangHTML(t,ls){const i=ls.indexOf(LG()),l=LANGS.find(x=>x.g===LG())||{n:LG()},nm=esc(l.n);if(i<0)return '';const sp=t.L[i][0],nw=t.L[i][1],w=Math.max(0,sp-nw);
  const us=mode==='area'?[...AL.us]:[...asel];if(mode!=='area'&&D.g.sa1){const have=new Set(us.map(u=>u.c));for(const a of C.add)if(a.k==='sa1'){const p=a.c.slice(0,9);if(!have.has(p)&&NAME.sa2[p]){have.add(p);us.push(NAME.sa2[p])}}}
  const a=ageSum(us,lread,mode==='area'?'sa2':undefined),sh=b=>{const s2=b.reduce((p,q)=>p+q,0);return s2?b.map(v=>100*v/s2):null};
  let ages='<p class="sub">Loading the ages…</p>';if(a){const v=a.L[LG()]&&sh(a.L[LG()]),all=sh(a.all);ages=v?ageChart([{v,c:'#c98a3e',w:2.6,label:l.n+' speakers here'},...(all?[{v:all,c:'#566563',d:'5 4',w:2.2,label:'Everyone here'}]:[])],'Ages of '+l.n+' speakers'):'<p class="sub">Too few speakers here for an age breakdown.</p>'}
  const eng=C.leng||'all',ea=C.la||'all',ej=C.lj||'all';
  const grey=m=>`<div class="clna">${m}</div>`;
  return `<p class="cback"><button type="button" class="ghost" id="clback">‹ All languages here</button></p>
  <h2 style="margin-top:6px">${nm} in this ${CW()}</h2>
  <div class="big"><div><b>${fmt(sp)}</b><span>speak ${nm} at home</span></div><div><b>${fmt(nw)}</b><span>speak English not well or not at all, ${pct(nw,sp)}</span></div></div>
  ${csegHTML('t',C.ltop||'all')}
  <h3>Where they live</h3>${csegHTML('w',eng)}<p class="sub">${eng==='all'?'All '+nm+' speakers':eng==='w'?'Those with good English':'Those with little English'} in each ${mode==='area'&&clSa()?(CL1.ok===AL.g?'small area':'small area (loading)'):'suburb'} of the ${CW()}. Darker means more.</p><div id="clleg">${clegHTML()}</div>${mode==='area'&&!clSa()?cltopHTML():''}
  <h3>Ages</h3>${csegHTML('a',ea)}${ea==='all'?ages:cageEng(D.g.sa2.langs.indexOf(LG()),l,ea,a)}
  ${cjobsHTML(D.g.sa2.langs.indexOf(LG()),nm,ej)}
  ${mode==='area'&&AL.est?'<p class="sub" style="margin-top:10px">Ages and jobs come from the suburbs whose middle falls inside this area, so they are close estimates.</p>':''}<p class="sub" style="margin-top:14px"><button type="button" class="linkb" id="clfull">Open the full ${nm} page ›</button></p>`}
const CLT={};function cshare(i){const ls=D.g.sa2.langs,k=ls[i];if(!A2L)return null;let T=CLT[k];if(!T){T=CLT[k]={};for(const [c,r] of Object.entries(D.g.sa2.rows)){const l=A2L[c];if(!l)continue;const x=T[l]||(T[l]=[0,0]);x[0]+=r[6+2*i]||0;x[1]+=r[4]||0}}
  const inn={},add=(c,r,m)=>{const l=A2L[c.slice(0,9)];if(!l)return;const x=inn[l]||(inn[l]=[0,0]);x[0]+=m*(r[6+2*i]||0);x[1]+=m*(r[4]||0)};
  if(mode==='area'){for(const u of AL.us)add(u.c,D.g.sa2.rows[u.c]||[],1)}else{for(const u of asel)add(u.c,D.g.sa2.rows[u.c]||[],1);if(D.g.sa1){const AS=new Set(asel.map(u=>u.c));for(const a of C.add)if(a.k==='sa1'&&!AS.has(a.c.slice(0,9)))add(a.c,D.g.sa1.rows[a.c]||[],1);for(const a of C.drop)if(a.k==='sa1')add(a.c,D.g.sa1.rows[a.c]||[],-1)}}
  const out=[];for(const [l,x] of Object.entries(inn)){const t=T[l]||[0,0],n=((NAME.lga[l]||{}).n||'').trim();if(n)out.push({l,n,f:t[0]?Math.min(1,Math.max(0,x[0]/t[0])):0,fl:t[1]?Math.min(1,Math.max(0,x[1]/t[1])):0})}return out}
function csegHTML(sec,eng){if(!sec){sec='j';eng=C.lj||'all'}return `<nav class="cleng${sec==='t'?'':' sm'}" data-sec="${sec}" aria-label="${sec==='t'?'Speakers, by how well they speak English, for every section':'Speakers, by how well they speak English, for this section'}">${[['all','All'],['nw','Little English'],['w','Good English']].map(([k,lab])=>`<button type="button" data-e="${k}" class="${eng===k?'on':''}" aria-pressed="${eng===k}">${lab}</button>`).join('')}</nav>`}
let caeLd=0;function cageEng(i,l,eng,a){const o=D.ae;if(!o){if(!caeLd){caeLd=1;getJSON('data/age_eng_lga.json').then(j=>{D.ae=j;lread()}).catch(()=>{D.ae={rows:{}}})}return '<p class="sub">Loading the ages…</p>'}
  const sh=cshare(i);if(!sh)return '<p class="sub">Loading the ages…</p>';const g=D.g.sa2.langs[i],off=eng==='w'?0:9,v=new Array(9).fill(0);
  for(const x of sh){const r=(o.rows[x.n]||{})[g];if(r)for(let j=0;j<9;j++)v[j]+=r[off+j]*x.f}
  const tot=v.reduce((p,q)=>p+q,0),who=eng==='w'?l.n+' speakers with good English':l.n+' speakers with little English';
  if(tot<20)return `<p class="sub">Fewer than 20 ${esc(who)} here, so the age chart is left out.</p>`;
  const pc=v.map(x=>100*x/tot),s2=a&&a.all?a.all.reduce((p,q)=>p+q,0):0,all=s2?a.all.map(x=>100*x/s2):null;
  return ageChart([{v:pc,c:'#c98a3e',w:2.6,label:who+' here'},...(all?[{v:all,c:'#566563',d:'5 4',w:2.2,label:'Everyone here'}]:[])],'Ages of '+who)+`<p class="sub">About ${fmt(Math.round(tot/10)*10)} people, from council figures counted in proportion to how many of each council’s ${esc(l.n)} speakers live in the ${CW()}.</p>`}
let cjLd=0;function cjobsHTML(i,nm,eng){const o=D.occ&&D.occ.lga;
  if(!o){if(!cjLd){cjLd=1;getJSON(OCCL.lga).then(j=>{(D.occ||(D.occ={})).lga=j;lread()}).catch(()=>{(D.occ||(D.occ={})).lga=null})}if(!A2L)getJSON(DP+'sa2_lga.json').then(j=>{A2L=j;lread()}).catch(()=>{});return '<h3>Jobs</h3>'+csegHTML()+'<p class="sub">Loading the jobs table…</p>'}
  const sh=cshare(i);if(!sh)return '<h3>Jobs</h3>'+csegHTML()+'<p class="sub">Loading the jobs table…</p>';
  const g=D.g.sa2.langs[i],nO=o.occ.length,lv=eng==='w'?[0,1]:eng==='nw'?[2,3]:[0,1,2,3],v=new Array(nO).fill(0),w=new Array(nO).fill(0);
  for(const x of sh){const rr0=o.rows[x.n]||o.rows[x.n+' ']||{},a=rr0[g],b=rr0._lote;if(a)occSum(a,lv,nO).forEach((y,j)=>v[j]+=y*x.f);if(b)occSum(b,lv,nO).forEach((y,j)=>w[j]+=y*x.fl)}
  const tv=v.reduce((x,y)=>x+y,0),tw=w.reduce((x,y)=>x+y,0),who=eng==='w'?nm+' speakers with good English':eng==='nw'?nm+' speakers with little English':nm+' speakers';
  if(tv<20)return `<h3>Jobs</h3>${csegHTML()}<p class="sub">Fewer than 20 employed ${esc(who)} here, so the chart is left out.</p>`;
  const ord=o.occ.map((n,j)=>j).sort((a,b)=>v[b]-v[a]),mx=Math.max(...ord.map(j=>Math.max(v[j]/tv,tw?w[j]/tw:0)))||1;
  return `<h3>Jobs</h3>${csegHTML()}<p class="sub">Employed ${esc(who)}, about ${fmt(Math.round(tv/10)*10)} people. Each council’s figures count in proportion to how many of its ${esc(nm)} speakers live in the ${CW()}.</p>
  <ul class="occ">${ord.map(j=>`<li><span>${esc(o.occ[j])}</span><b>${pct(v[j],tv,0)}</b><div class="oc-bar" role="img" aria-label="${esc(o.occ[j])}: ${pct(v[j],tv,0)}${tw?', against '+pct(w[j],tw,0)+' of everyone here who speaks another language':''}"><i style="width:${(100*v[j]/tv/mx).toFixed(1)}%"></i>${tw?`<u style="left:${(100*w[j]/tw/mx).toFixed(1)}%"></u>`:''}</div></li>`).join('')}</ul>
  <div class="ob-key"><span><i class="k-occ"></i>${esc(who)}</span>${tw?`<span><i class="k-tick"></i>Everyone here who speaks another language${eng==='all'?'':eng==='w'?' and good English':' and little English'}</span>`:''}</div>`}
function clangBind(){const b=$('clback');if(b)b.onclick=()=>{if(mode==='area'){AL.g=null;aread();clngDraw();return}C.lang=null;cread()};const f=$('clfull');if(f)f.onclick=()=>{const l=LANGS.find(y=>y.g===LG());C.lang=null;AL.g=null;clngDraw();setMode('lang');pick(l)};document.querySelectorAll('.cleng button').forEach(x=>x.onclick=()=>{const v=x.dataset.e,sec=x.parentNode.dataset.sec;if(sec==='t'){C.ltop=C.leng=C.la=C.lj=v}else if(sec==='w')C.leng=v;else if(sec==='a')C.la=v;else C.lj=v;const P=$('panel'),y=P?P.scrollTop:0;lread();if(mode==='area')clngDraw();if(P)P.scrollTop=y});
  document.querySelectorAll('.clsa button').forEach(x=>x.onclick=()=>{C.lsa=x.dataset.sa;const P=$('panel'),y=P?P.scrollTop:0;lread();clngDraw();if(P)P.scrollTop=y});
  if(clSa())clSa1Load()}
let DOTS=[],DPOP2=null,DRT=0;
function cdots(){const want=mode==='catch'&&C.build&&C.circOn&&!C.needPlace&&C.pts&&!(C.ca&&C.cm==='area')?C.pts:[];while(DOTS.length>want.length)DOTS.pop().remove();
  want.forEach((p,i)=>{let m=DOTS[i];if(!m){const el=document.createElement('div');el.className='cdot';el.innerHTML='<i></i>';el.title='Drag to move this circle, or tap for options';m=new maplibregl.Marker({element:el,draggable:true}).setLngLat(p).addTo(map);m._moved=false;
      m.on('dragstart',()=>{m._moved=true;csnap();if(DPOP2){DPOP2.remove();DPOP2=null}});m.on('drag',()=>{const k=DOTS.indexOf(m),q=m.getLngLat();C.pts=C.pts.map((x,j)=>j===k?[q.lng,q.lat]:x);const now=Date.now();if(now-DRT>120){DRT=now;ccomp()}});
      m.on('dragend',()=>{const k=DOTS.indexOf(m),q=m.getLngLat();C.pts=C.pts.map((x,j)=>j===k?[q.lng,q.lat]:x);if(k===0)C.name=pname([q.lng,q.lat]);ccomp();paint();cread();setTimeout(()=>{m._moved=false},50)});
      el.addEventListener('click',ev=>{ev.stopPropagation();if(m._moved)return;cdotPop(DOTS.indexOf(m))});DOTS[i]=m}else m.setLngLat(p);m.getElement().classList.toggle('on',i===C.ai&&want.length>1)})}
function cdotPop(i){if(DPOP2)DPOP2.remove();bpopX();const el=document.createElement('div');el.className='bpop';el.innerHTML=`<b>${i?'Around '+esc(pname(C.pts[i])):esc(C.name||pname(C.pts[i]))} · ${rr(i)} km</b><button type="button" class="bpbtn out2">Move</button><button type="button" class="bpbtn out">Delete circle</button>`;const [mv,dl]=el.querySelectorAll('button');
  mv.onclick=()=>{DPOP2.remove();DPOP2=null;csel(i);C.placing='move';cvCls(true);cbhint('Tap the map where this circle should go, or drag its dot.')};dl.onclick=()=>{DPOP2.remove();DPOP2=null;ciDel(i)};
  DPOP2=new maplibregl.Popup({closeButton:true,closeOnClick:true,offset:16,className:'apop',maxWidth:'240px'}).setLngLat(C.pts[i]).setDOMContent(el).addTo(map);csel(i);clistDraw()}
function svcCol(name){let i=0,col='#005C5D';if(HS&&HS.nets)HS.nets.forEach(n=>n.s.forEach(sv=>{if(!HC[sv.n])return;const c=HCOL[i++%HCOL.length];if(sv.n===name)col=c}));return col}
function cinfo(html){return `<details class="cinfo"><summary aria-label="About this area">i</summary><div class="cinfob">${html}</div></details>`}
function hsvcs(ni){return HS&&HS.nets[ni]?HS.nets[ni].s.map((sv,j)=>({sv,j,h:HC[sv.n]})):[]}
function hunc(ni){if(!HN||!HN.nets[ni])return [];const cov=new Set();hsvcs(ni).forEach(x=>{if(x.h)x.h.w.forEach(c=>cov.add(c))});return HN.nets[ni].filter(c=>!cov.has(c))}
function ccomp(){ccomp0();setTimeout(cinDraw,0);if(C.drop.length){const d=new Set(C.drop.filter(x=>x.k!=='sa1').map(x=>x.c));asel=asel.filter(u=>!d.has(u.c))}if(C.add.length){const have=new Set(asel.map(u=>u.c));for(const c of caddSA2())if(!have.has(c)&&NAME.sa2[c]&&D.g.sa2.rows[c]){asel.push(NAME.sa2[c]);have.add(c)}}caddDraw()}
function ccomp0(){hcatDraw();if(C.ca&&C.cm==='area'&&A2L){const w=new Set(C.ca.w),out=[];for(const f of D.s.sa2.features){const u=f.properties;if(D.g.sa2.rows[u.c]&&w.has(A2L[u.c]))out.push(u)}asel=out;
    const s=map.getSource('ccirc');if(s)s.setData({type:'FeatureCollection',features:C.pts.map((p,i)=>({type:'Feature',properties:{n:(C.hn||[])[i]||''},geometry:{type:'Point',coordinates:p}}))});return}
  const r=C.r,out=[];const cs1=C.circOn&&ccu()==='sa1';if(C.circOn&&!C.needPlace&&!cs1)for(const f of D.s.sa2.features){const u=f.properties;if(!D.g.sa2.rows[u.c])continue;const b=abox(u);if(!b)continue;const x=(b[0]+b[2])/2,y=(b[1]+b[3])/2;
    for(let ii=0;ii<C.pts.length;ii++){const [px,py]=C.pts[ii],r=rr(ii),dx=(x-px)*KX(py),dy=(y-py)*110.57;if(dx*dx+dy*dy<=r*r||(px>=b[0]&&px<=b[2]&&py>=b[1]&&py<=b[3]&&cinGeom([px,py],f.geometry))){out.push(u);break}}}
  asel=out;csa1Need();const s=map.getSource('ccirc');if(s)s.setData({type:'FeatureCollection',features:(C.needPlace?[]:C.pts).flatMap(p=>[...(C.circOn?[{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[ccircle(p,rr(C.pts.indexOf(p)))]}}]:[]),{type:'Feature',properties:{n:(C.hn||[])[C.pts.indexOf(p)]||''},geometry:{type:'Point',coordinates:p}}])})}
function cfly(){if(!C.pts)return;if(C.ca&&C.cm==='area'){const bs=C.ca.w.map(c=>(NAME.lga[c]||{}).b).filter(Boolean);if(bs.length){fly([Math.min(...bs.map(b=>b[0])),Math.min(...bs.map(b=>b[1])),Math.max(...bs.map(b=>b[2])),Math.max(...bs.map(b=>b[3]))]);return}}const xs=C.pts.map(p=>p[0]),ys=C.pts.map(p=>p[1]),dy=C.r/110.57,dx=C.r/KX(ys[0]);fly([Math.min(...xs)-dx,Math.min(...ys)-dy,Math.max(...xs)+dx,Math.max(...ys)+dy])}
function cset(pts,name,sub){C.lang=null;C.zone=false;C.needPlace=false;if(typeof UNDO!=='undefined')UNDO.length=0;C.rs=pts.map(()=>C.r);C.ai=0;C.shapes=[];C.hist=[];C.placing=false;C.hn=C.hnNext||null;C.hnNext=null;if(!CA_NEXT&&HSHADE)hshade('');C.pts=pts;C.name=name;C.sub=sub||'';if(pts.length===1)C.hs=null;C.ca=CA_NEXT;CA_NEXT=null;if(C.ca)C.cm='area';ccomp();cread();paint();cpin();cfly()}
function cread(){setTimeout(clistDraw,0);setTimeout(cdots,0);setTimeout(clngDraw,0);
  if(!C.pts){$('read').innerHTML=`<h2>Pick a centre</h2><p class="sub">Type a suburb, town or hospital above, tap anywhere on the map, or tap a hospital on it. You can also pick a Victorian health service. The panel then counts the languages of everyone who lives within ${C.r} km.</p>`;return}
  const ls=D.g.sa2.langs,t={p:0,n:0,w:0,L:ls.map(()=>[0,0])};
  const addR=(r,m)=>{t.p+=m*(r[0]||0);t.n+=m*(r[4]||0);t.w+=m*(r[5]||0);ls.forEach((g,i)=>{t.L[i][0]+=m*(r[6+2*i]||0);t.L[i][1]+=m*(r[7+2*i]||0)})};
  for(const u of asel)addR(D.g.sa2.rows[u.c]||[],1);
  if(D.g.sa1){const AS=new Set(asel.map(u=>u.c));for(const a of C.add)if(a.k==='sa1'&&!AS.has(a.c.slice(0,9)))addR(D.g.sa1.rows[a.c]||[],1);for(const a of C.drop)if(a.k==='sa1')addR(D.g.sa1.rows[a.c]||[],-1)}
  const oth=ls.indexOf('Oth'),items=ls.map((g,i)=>({g,v:t.L[i][0],w:t.L[i][1]})).filter(o=>o.v>0&&o.g!=='Oth').sort((a,b)=>b.v-a.v);
  const nm=o=>{const l=LANGS.find(x=>x.g===o.g);return l?l.n:OTHN[o.g]||o.g},li=lbar(nm,items.length?items[0].v:1),more=items.length>10;
  $('read').innerHTML=`<div class="abar"><button class="ghost" id="cclear" type="button">Start again</button></div>
  ${C.ca?`<nav class="cmode" aria-label="What to count"><button type="button" data-m="area" class="${C.cm==='area'?'on':''}" aria-pressed="${C.cm==='area'}">${C.ca.net?'The network area':'Its own councils'}</button><button type="button" data-m="circ" class="${C.cm==='circ'?'on':''}" aria-pressed="${C.cm==='circ'}">Within ${C.r} km</button></nav>`:''}
  ${C.ca&&C.cm==='area'&&C.ca.net?`<div class="chead"><h2 style="margin-top:14px">${esc(C.ca.net)} network area</h2>${cinfo(`<p>Councils: ${esc(alist(C.ca.wn))}.</p><p>As the Department of Health draws the network in its <a href="${esc(C.ca.u)}" target="_blank" rel="noopener">${esc(C.ca.src)}</a>.</p><p>${fmt(asel.length)} suburbs count. The dots are its hospitals.</p>${(()=>{const un=hunc(C.ca.ni).map(c=>((NAME.lga[c]||{}).n||c).replace(/ \(Vic\.\)/,''));return un.length?`<p>Grey on the map: ${esc(alist(un))}, not in any listed service’s catchment.</p>`:''})()}`)}</div>`:C.ca&&C.cm==='area'?`<div class="chead"><h2 style="margin-top:14px">${esc(C.name)}</h2>${cinfo(`<p>Councils: ${esc(alist(C.ca.wn))}.</p><p>As ${esc(C.name)} names them in its <a href="${esc(C.ca.u)}" target="_blank" rel="noopener">${esc(C.ca.src)}</a>.</p>${C.ca.pn.length?`<p>It also names part of ${esc(alist(C.ca.pn))}, outlined with a dotted line and not counted.</p>`:''}<p>${fmt(asel.length)} suburbs count. The dots are its hospitals.</p>`)}</div>`:`<h2 style="margin-top:14px">${C.circOn?(C.hist.some(h=>h.t==='c')?`${C.pts.length} circles, starting at ${esc(C.name)}`:`Within ${rr(0)} km of ${esc(C.name)}`):(C.zone?esc(C.name):`Your drawn area${C.name&&C.name!=='the area you drew'?' near '+esc(C.name):''}`)}</h2><p class="sub">${C.sub?esc(C.sub)+' ':''}${!C.circOn?'':ccu()==='sa1'?`${fmt(C.add.filter(x=>x.ci).length)} small areas count: every one whose middle is inside the circle or that lies mostly inside it.`:`${asel.length===1?'One suburb counts':fmt(asel.length)+' suburbs count'}: the one each centre sits in, and every suburb whose middle is inside the circle.`}${C.ca?(C.ca.net?' The shaded councils are the network area.':' The shaded councils are its own catchment.'):''}</p>`}
  ${C.ca&&C.ca.sn&&HS&&HS.nets?(()=>{let ni=-1;HS.nets.forEach((n,i)=>{if(n.s.some(sv=>sv.n===C.ca.sn))ni=i});return ni<0?'':`<p class="cback"><button type="button" class="ghost" id="cup" data-v="n${ni}">‹ Back to the ${esc(HS.nets[ni].n)} network</button></p>`})():''}
  ${C.ca&&C.cm==='area'&&C.ca.net!=null?(()=>{const xs=hsvcs(C.ca.ni),wi=xs.filter(x=>x.h),un=hunc(C.ca.ni).map(c=>((NAME.lga[c]||{}).n||c).replace(/ \(Vic\.\)/,''));
    return !wi.length?'':`<h3>Health services in this network</h3><ul class="hsub">${wi.map(x=>{const col=svcCol(x.sv.n);return `<li><button type="button" class="hsb" style="--sc:${col}" data-v="s${C.ca.ni}_${x.j}" data-n="${esc(x.sv.n)}" data-col="${col}"><i></i><span>${esc(x.sv.n)}</span><b aria-hidden="true">›</b></button></li>`}).join('')}</ul>`})():''}
  ${C.back?`<p class="cback"><button type="button" class="ghost" id="cup" data-v="${esc(C.back.v)}">‹ Back to ${esc(C.back.n)}</button></p><p class="sub">Building ${esc(C.hosp||'this hospital')}’s own catchment. Tap suburbs around it to add them, and tap a counted suburb to drop it.</p>`:''}
  ${C.drop.length?`<p class="sub">Dropped: ${esc(alist(C.drop.map(x=>x.n)))}. Tap one again to put it back.</p>`:''}
  ${C.add.some(x=>x.dr)?`<p class="sub cadded">${C.zone?'In the zone':'Inside your shapes'}: ${C.add.filter(x=>x.dr).length} ${(n=>C.add.find(x=>x.dr).k==='sa1'?(n?'small area':'small areas'):C.add.find(x=>x.dr).k==='lga'?(n?'council':'councils'):(n?'suburb':'suburbs'))(C.add.filter(x=>x.dr).length===1)}.</p>`:''}${C.add.some(x=>!x.dr&&!x.ci)?`<p class="sub cadded">Added by tapping: ${esc(alist(C.add.filter(x=>!x.dr&&!x.ci).map(x=>x.k==='lga'?x.n+' (council)':x.n)))}. Use Remove to take one out.</p>`:''}${!C.circOn&&!C.add.length&&!asel.length?'<p class="sub">Nothing is in the catchment yet. Draw a shape or tap areas to add them.</p>':''}
  ${C.lang&&(asel.length||C.add.length)?clangHTML(t,ls):asel.length||C.add.length?`<div class="big"><div><b>${fmt(t.n)}</b><span>speak another language at home, ${pct(t.n,t.p)} of residents</span></div><div><b>${fmt(t.w)}</b><span>of them speak English not well or not at all, ${pct(t.w,t.n)}</span></div></div>
  <div class="row"><span>Residents</span><b>${fmt(t.p)}</b></div>
  <h3>Languages spoken here, largest first</h3>${LBKEY}<ul class="list alist lbl2">${items.slice(0,10).map(li).join('')}</ul>
  ${more?`<details class="amore"><summary>Show all ${items.length} languages</summary><ul class="list alist lbl2">${items.slice(10).map(li).join('')}</ul></details>`:''}
  ${oth>=0&&t.L[oth][0]?`<ul class="list alist"><li class="nolink"><span>All other languages</span><b>${fmt(t.L[oth][0])}</b><small>${fmt(t.L[oth][1])} speak English not well or not at all</small></li></ul>`:''}
  <div id="amed">${asel.length&&!C.add.some(x=>x.k==='sa1')?medBlock(asel,items.slice(0,15),nm,()=>{if(mode==='catch')cread()}):''}</div>`:C.circOn?'<p class="sub">Try a wider circle.</p>':''}`;
  $('cclear').onclick=()=>{if(C.build)cbuild(false);bpopX();cvCls(false);map.dragPan.enable();CS1={key:'',f:[],seq:CS1.seq+1,t:null};if($('cdrawb'))$('cdrawb').textContent='Draw a shape';UNDO.length=0;C.needPlace=false;C.pts=null;C.shapes=[];C.hist=[];C.placing=false;C.rs=null;C.add=[];C.drop=[];C.cx=new Set();dpopX();C.dpend=false;C.dpoly=null;C.drawing=false;cdrawShow();if($('cdrawx'))$('cdrawx').hidden=true;C.circOn=true;ccircSet();C.back=null;C.hn=null;cpin();if(HSHADE)hshade('');C.hs=null;C.ca=null;asel=[];$('chs').value='';hcatDraw();for(const k of ['ccirc','cin','cadd','chov']){const s=map.getSource(k);if(s)s.setData({type:'FeatureCollection',features:[]})}cread();paint()};
  $('read').querySelectorAll('.cmode button').forEach(b=>b.onclick=()=>{C.cm=b.dataset.m;ccomp();cread();paint();cfly()});
  if($('cup'))$('cup').onclick=()=>{C.back=null;C.drop=[];C.add=[];hgo($('cup').dataset.v)};
  $('read').querySelectorAll('.hsb').forEach(b=>{b.onclick=()=>{hsubSet(null);hgo(b.dataset.v)};b.onmouseenter=b.onfocus=()=>{if(b.dataset.col&&map.getLayer('hsub-f')){map.setPaintProperty('hsub-f','fill-color',b.dataset.col);map.setPaintProperty('hsub-l','line-color',b.dataset.col)}hsubSet(b.dataset.n)};b.onmouseleave=b.onblur=()=>hsubSet(null)});
  $('read').querySelectorAll('li[data-g]').forEach(x=>x.onclick=()=>{C.lang=x.dataset.g;C.leng=C.la=C.lj=C.ltop='all';cread();$('panel').scrollTop=$('read').offsetTop-8});clangBind();
  if(!(C.build&&$('panel').getBoundingClientRect().width>=innerWidth-4))open(true)}
function rset(r,fly){r=+r;if(!(r>0))return rshow(C.r);r=Math.max(0.5,Math.min(1000,r<20?Math.round(r*2)/2:Math.round(r)));C.r=r;if(C.rs&&C.pts)C.rs[Math.min(C.ai||0,C.pts.length-1)]=r;rshow(r);if(C.ca)C.cm='circ';if(C.pts){if(!C.build&&C.circOn)cbuild(true);else{ccomp();paint()}if(fly)cfly()}cread()}
const RV=(()=>{const a=[];for(let v=0.5;v<=5;v+=0.5)a.push(v);for(let v=6;v<=20;v++)a.push(v);for(let v=25;v<=100;v+=5)a.push(v);for(let v=110;v<=200;v+=10)a.push(v);for(let v=225;v<=500;v+=25)a.push(v);for(let v=550;v<=1000;v+=50)a.push(v);return a})();
function ridx(r){let b=0;RV.forEach((v,i)=>{if(Math.abs(v-r)<Math.abs(RV[b]-r))b=i});return b}
function rfmt(r){return r%1?r.toFixed(1):String(r)}
function rshow(r){const sl=$('crng');if(sl){sl.max=RV.length-1;sl.value=ridx(r)}const n=$('crvi');if(n&&document.activeElement!==n)n.value=rfmt(r);const v=$('crv');if(v)v.textContent=rfmt(r)+' km'}
const rstep=(r,d)=>{if(d>0){const n=RV.find(v=>v>r+1e-9);return n==null?1000:n}const p=[...RV].reverse().find(v=>v<r-1e-9);return p==null?0.5:p};
if($('crng')){let rt=null;$('crng').oninput=()=>{const r=RV[+$('crng').value];const n=$('crvi');if(n)n.value=rfmt(r);clearTimeout(rt);rt=setTimeout(()=>rset(r,false),r>100?250:60)};$('crng').onchange=()=>rset(RV[+$('crng').value],true)}
if($('crvi')){const n=$('crvi');n.onchange=()=>rset(n.value,true);n.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();n.blur();rset(n.value,true)}}}
rshow(C.r);
if($('crm'))$('crm').onclick=()=>rset(rstep(C.r,-1),true);if($('crp'))$('crp').onclick=()=>rset(rstep(C.r,1),true);
// Victorian health services, grouped by the Department of Health's Local Health Service Networks.
let HS=null;
let HC={},HN=null;function chsLoad(){szIdx();if(HS)return;HS=1;getJSON('data/hscatch.json').then(j=>HC=j.s||{}).catch(()=>{});getJSON('data/hsnet.json').then(j=>HN=j).catch(()=>{});if(!A2L)getJSON('data/sa2_lga.json').then(j=>{A2L=j}).catch(()=>{});Promise.all([getJSON('data/hsvc.json'),pload()]).then(([h,pl])=>{HS=h;const by={};pl.hosp.forEach(r=>by[r.c]=r);h.by=by;
  $('chs').innerHTML='<option value="">Pick a health service</option>'+h.nets.map((n,i)=>`<optgroup label="${esc(n.n)}"><option value="n${i}">All of the ${esc(n.n)} network</option>${n.s.map((s,j)=>`<option value="s${i}_${j}">${esc(s.n)}</option>`).join('')}</optgroup>`).join('')}).catch(()=>{HS=null})}
$('chs').onchange=()=>{const v=$('chs').value;if(!v||!HS||!HS.by)return;let ss,name;
  let NA=null;if(v[0]==='n'){const k=+v.slice(1),n=HS.nets[k];ss=n.s;name='the '+n.n+' network’s hospitals';if(HN&&HN.nets[k]&&HN.nets[k].length)NA={w:HN.nets[k],p:[],wn:HN.names[k],pn:[],src:HN.src,u:HN.u,net:n.n,ni:k}}else{const [i,j]=v.slice(1).split('_').map(Number);ss=[HS.nets[i].s[j]];name=ss[0].n}
  const hs=ss.flatMap(s=>s.h).map(c=>HS.by[c]).filter(Boolean);if(!hs.length)return;CA_NEXT=!A2L?null:NA||(ss.length===1&&HC[ss[0].n]?Object.assign({},HC[ss[0].n],{sn:ss[0].n}):null);
  C.hnNext=hs.map(r=>r.n);C.back=null;C.drop=[];cset(hs.map(r=>[r.p[1],r.p[0]]),name,hs.length===1?'Measured from '+hs[0].n+'.':'Measured from each of its '+hs.length+' hospitals.');C.hs=v;if(C.ca){const k=C.ca.net!=null?'net':'svc';if(HSHADE!==k)hshade(k)}else if(HSHADE)hshade('')};
// Type a suburb, town or hospital to centre the circle.
(()=>{const q=$('cq'),ul=$('csug');let list=[],ix=-1;
  const find=s=>{s=fold(s).trim();if(!s)return[];const out=[];
    if(HS&&HS.nets)HS.nets.forEach((n,i)=>{const f=fold(n.n),k=f.indexOf(s);if(k>=0)out.push([k===0?0:2,{k:'c',v:'n'+i,n:n.n+' network',t:'Health network'}]);n.s.forEach((sv,j)=>{const g=fold(sv.n),m=g.indexOf(s);if(m>=0)out.push([m===0?1:3,{k:'c',v:'s'+i+'_'+j,n:sv.n,t:'Health service'}])})});
    if(SZI)for(const [kk,lab] of [['p','Primary school zone'],['s','Year 7 zone']])SZI[kk].forEach(x=>{const g=fold(x[0]),m=g.indexOf(s);if(m>=0)out.push([m===0?1:3,{k:'z',z:kk,c:x[1],n:x[0],t:lab}])});
    for(const u of D.s.sa2.features.map(f=>f.properties)){if(!D.g.sa2.rows[u.c])continue;const n=fold(u.n),i=n.indexOf(s);if(i>=0)out.push([i===0?0:2,{k:'s',u,n:u.n,t:STATES[u.s]||u.s||''}])}
    if(PL.d)PL.d.hosp.forEach(r=>{const n=fold(r.n),i=n.indexOf(s);if(i>=0)out.push([i===0?1:3,{k:'h',r,n:r.n,t:r.pr?'Private hospital':'Public hospital'}])});
    const r=out.sort((a,b)=>a[0]-b[0]||a[1].n.localeCompare(b[1].n)).slice(0,7).map(x=>x[1]);if(s.length>=3)r.push({k:'a',n:'Find the address “'+q.value.trim()+'”',t:'Street address'});return r};
  let GL=0;const geo=txt=>{const now=Date.now();if(now-GL<1200)return;GL=now;ul.innerHTML='<li class="none">Looking up the address…</li>';ul.hidden=false;
    fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=au&limit=5&q='+encodeURIComponent(txt),{headers:{'Accept-Language':'en'}}).then(r=>r.ok?r.json():[]).then(js=>{list=js.map(j=>{const d=j.address||{},st=[d.house_number,d.road].filter(Boolean).join(' '),pl=d.suburb||d.town||d.village||d.city||d.municipality||'';return {k:'g',p:[+j.lon,+j.lat],n:[st||j.name,pl].filter(Boolean).join(', ')||j.display_name.split(', ').slice(0,2).join(', '),t:''}});ix=list.length?0:-1;
      ul.innerHTML=(list.length?list.map((x,i)=>`<li id="csug${i}" role="option" data-i="${i}">${esc(x.n)}</li>`).join(''):'<li class="none">No address matches.</li>')+'<li class="none osm">Address search © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</li>';ul.hidden=false;q.setAttribute('aria-expanded','true');mark();q.focus()}).catch(()=>{ul.innerHTML='<li class="none">The address search is not answering just now.</li>'})};
  const close=()=>{ul.hidden=true;q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant');ix=-1};
  const mark=()=>{ul.querySelectorAll('li[data-i]').forEach(li=>li.setAttribute('aria-selected',+li.dataset.i===ix?'true':'false'));if(ix>=0)q.setAttribute('aria-activedescendant','csug'+ix)};
  const show=()=>{if(!ready)return;list=find(q.value);ix=list.length?0:-1;if(!q.value.trim()){close();return}
    ul.innerHTML=list.length?list.map((x,i)=>`<li id="csug${i}" role="option" data-i="${i}">${esc(x.n)}<small>${esc(x.t)}</small></li>`).join(''):'<li class="none">No suburb, hospital, health service or school matches.</li>';ul.hidden=false;q.setAttribute('aria-expanded','true');mark()};
  const choose=i=>{const x=list[i];if(!x)return;if(x.k==='a'){geo(q.value.trim());return}q.value='';close();q.blur();$('chs').value='';
    if(x.k==='g'){cset([x.p],x.n);return}
    if(x.k==='c'){const c=$('chs');c.value=x.v;c.dispatchEvent(new Event('change'));return}
    if(x.k==='z'){szPick(x.z,x.c);return}
    if(x.k==='h')cset([[x.r.p[1],x.r.p[0]]],x.r.n);else{const b=abox(x.u);cset([lpt(x.u.c,b)||[(b[0]+b[2])/2,(b[1]+b[3])/2]],x.u.n)}};
  q.addEventListener('input',show);q.addEventListener('focus',()=>{if(q.value.trim())show()});
  q.addEventListener('keydown',e=>{if(e.key==='ArrowDown'&&list.length){ix=(ix+1)%list.length;mark();e.preventDefault()}else if(e.key==='ArrowUp'&&list.length){ix=(ix-1+list.length)%list.length;mark();e.preventDefault()}else if(e.key==='Enter'){if(ix>=0)choose(ix);e.preventDefault()}else if(e.key==='Escape')close()});
  ul.addEventListener('mousedown',e=>{const li=e.target.closest('li[data-i]');if(li){e.preventDefault();choose(+li.dataset.i)}});
  q.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==q&&!ul.matches(':hover'))close()},150))})();
// Tap the map to centre the circle there, or on the hospital tapped.
function hstart(f){const n=f.properties.n,p=f.geometry.coordinates,v=C.hs,pn=C.ca?(C.ca.net?'the '+C.ca.net+' network':C.ca.sn):C.name;
  if(HSHADE)hshade('');C.add=[];C.drop=[];CA_NEXT=null;C.circOn=true;ccircSet();C.r=10;rshow(10);cbySet('auto');
  C.dpoly=null;cdrawShow();C.cx=new Set();if($('cdrawx'))$('cdrawx').hidden=true;C.hnNext=[n];cset([p],n,'Started with a 10 km circle round '+n+'.');C.hs=null;C.back={v,n:pn};C.hosp=n;cbuild(true)}
function cdrawShow(){const s=map.getSource('cdraw');if(!s)return;const fs=[];const ps=C.drawing?C.dpts:(C.dpoly||[]);if(ps.length>1)fs.push({type:'Feature',properties:{},geometry:C.drawing?{type:'LineString',coordinates:ps}:{type:'Polygon',coordinates:[[...ps,ps[0]]]}});if(C.drawing)ps.forEach((p,i)=>fs.push({type:'Feature',properties:{f:i===0?1:0},geometry:{type:'Point',coordinates:p}}));s.setData({type:'FeatureCollection',features:fs})}
function cdrawStart(){C.tapMode=null;ctbState();bpopX();dpopX();C.dpend=false;cvCls(true);if(HSHADE)hshade('');chovSet(null);C.drawing=true;C.dpts=[];cdrawShow();map.dragPan.disable();$('cdrawb').textContent='Finish shape';$('cbhint').textContent='Press and drag round the area you want, then let go. You can also tap point by point and tap Finish shape.';map.getCanvas().style.cursor='crosshair'}
function cvCls(on){const c=map.getCanvasContainer();if(c)c.classList.toggle('cdrawing',on)}
let DPOP=null;function dpopX(){if(DPOP){const p=DPOP;DPOP=null;p.remove()}}
function cdrawEnd(){C.drawing=false;cvCls(false);C.noTap=Date.now()+700;map.dragPan.enable();$('cdrawb').textContent='Draw a shape';map.getCanvas().style.cursor='';if(C.dpts.length<3){C.dpts=[];cdrawShow();cbhint();return}C.dpoly=C.dpts.slice();C.dpts=[];cdrawShow();$('cdrawx').hidden=false;dconfirmAsk()}
function dconfirmAsk(){C.dpend=true;dpopX();const xs=C.dpoly.map(p=>p[0]),ys=C.dpoly.map(p=>p[1]),mid=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];
  const el=document.createElement('div');el.className='bpop';el.innerHTML='<b>Use this shape?</b><button type="button" class="bpbtn">Confirm shape</button><button type="button" class="bpbtn out2">Redraw</button>';
  const [ok,re]=el.querySelectorAll('button');ok.onclick=()=>dconfirm();re.onclick=()=>{C.dpend=false;dpopX();C.dpoly=null;cdrawShow();$('cdrawx').hidden=true;cdrawStart()};
  DPOP=new maplibregl.Popup({closeButton:false,closeOnClick:false,closeOnMove:false,offset:8,className:'apop',maxWidth:'240px'}).setLngLat(mid).setDOMContent(el).addTo(map);cbhint('Confirm the shape to fill everything inside it, or redraw it.')}
function dconfirm(){if(!C.dpend)return;C.dpend=false;dpopX();cdrawFill()}
function cbaseSet(m){if(C.pts)csnap();if(m==='circ'&&C.needPlace){C.circOn=true;ccircSet();C.placing='first';cvCls(true);if(C.pts){ccomp();paint();cread()}cbhint('Tap the map to place a circle.');return}C.placing=false;if(m==='circ'){C.shapes=[];C.hist=C.hist.filter(h=>h.t!=='s');dpopX();C.dpend=false;cvCls(false);if(C.drawing){C.drawing=false;C.dpts=[];map.dragPan.enable();$('cdrawb').textContent='Draw a shape';map.getCanvas().style.cursor=''}C.add=C.add.filter(a=>!a.dr);C.dpoly=null;cdrawShow();$('cdrawx').hidden=true;C.circOn=true}else C.circOn=false;ccircSet();
  if(C.pts){if(!C.build)cbuild(true);else{ccomp();paint();cread()}}if(m==='draw'&&!C.dpoly&&!C.drawing)cdrawStart();else if(m==='circ'&&C.build)cbhint('Change the size and the areas inside fill in. Tap any area to add it or take it out.')}
document.querySelectorAll('#cbase button').forEach(b=>b.onclick=()=>{if(b.dataset.m!==C.base||b.dataset.m==='draw'&&!C.dpoly&&!C.drawing)cbaseSet(b.dataset.m)});
function pname(p){const f=sa2At(p);return f?f.properties.n.replace(/ \(Vic\.\)/,'').replace(/ - .*$/,''):'the map'}
function uname(base,list){let n=base,k=2;while(list.includes(n))n=base+' '+k++;return n}
function shRebuild(){const keep=C.add.filter(a=>!a.dr),have=new Set(keep.map(a=>a.c)),out=[];for(const sh of C.shapes)for(const it of sh.items)if(!have.has(it.c)){have.add(it.c);out.push(it)}C.add=keep.concat(out)}
function shDel(id){csnap();C.hl=null;chovSet(null);C.shapes=C.shapes.filter(x=>x.id!==id);C.hist=C.hist.filter(h=>!(h.t==='s'&&h.id===id));shRebuild();if(!C.shapes.length&&$('cdrawb'))$('cdrawb').textContent='Draw a shape';ccomp();paint();cread()}
function ciDel(i){csnap();C.hl=null;chovSet(null);if(!C.pts)return;if(C.pts.length<=1){C.circOn=false;ccircSet();ccomp();paint();cread();cbhint('Circle removed. Choose Circle to bring it back, or draw a shape.');return}C.pts=C.pts.filter((p,k)=>k!==i);C.rs=(C.rs||[]).filter((p,k)=>k!==i);if(C.hn)C.hn=C.hn.filter((p,k)=>k!==i);{const k=C.hist.map(h=>h.t).lastIndexOf('c');if(k>=0)C.hist.splice(k,1)}C.ai=Math.min(C.ai,C.pts.length-1);csel(C.ai);cpin();ccomp();paint();cread()}
function csel(i){C.ai=i;const r=rr(i);C.r=r;rshow(r)}
const UNDO=[];function csnap(){UNDO.push({add:C.add.slice(),drop:C.drop.slice(),cx:new Set(C.cx),shapes:C.shapes.slice(),hist:C.hist.slice(),pts:C.pts&&C.pts.slice(),rs:C.rs&&C.rs.slice(),hn:C.hn&&C.hn.slice(),circOn:C.circOn,ai:C.ai,r:C.r,by:C.by,needPlace:!!C.needPlace,name:C.name});if(UNDO.length>40)UNDO.shift();ctbState()}
function cundo(){const u=UNDO.pop();if(!u){ctoast('Nothing to undo',false);return}bpopX();C.hl=null;chovSet(null);Object.assign(C,{add:u.add,drop:u.drop,cx:u.cx,shapes:u.shapes,hist:u.hist,pts:u.pts,rs:u.rs,hn:u.hn,circOn:u.circOn,ai:u.ai,r:u.r,needPlace:u.needPlace,name:u.name});C.placing=false;cvCls(false);if(u.by!==C.by){C.by=u.by;document.querySelectorAll('#cby button').forEach(x=>{const on=x.dataset.b===C.by;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)})}ccircSet();csel(Math.min(C.ai||0,(C.pts||[0]).length-1));if($('cdrawb'))$('cdrawb').textContent=C.shapes.length?'Add another shape':'Draw a shape';cpin();if(C.pts){ccomp();paint()}cread();ctoast('Undone',true);ctbState()}
function ctbState(){const cc=map.getCanvasContainer&&map.getCanvasContainer();if(cc){cc.classList.toggle('ctadd',C.build&&C.tapMode==='add');cc.classList.toggle('ctrem',C.build&&C.tapMode==='rem');cc.classList.toggle('ctask',C.build&&!C.tapMode)}const u=$('ctundo');if(u)u.disabled=!UNDO.length;[['ctadd','add'],['ctrem','rem']].forEach(([id,m])=>{const b=$(id);if(b){const on=C.tapMode===m;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}})}
function ctap(m){if(C.drawing){ctoast('Finish the shape first',false);return}C.tapMode=C.tapMode===m?null:m;ctbState();cbhint(C.tapMode==='add'?'Tap areas on the map to add them.':C.tapMode==='rem'?'Tap areas on the map to remove them.':'Tap an area to add or remove it.')}
function qtap(ll){const by=C.by==='auto'?(C.pts?ccu():autoBy(ll)):C.by,add=C.tapMode==='add';const go=u=>{if(!u)return;const g=u.k==='sa1'?u.g:u.k==='lga'?lg(u.c):(D.s.sa2.features.find(x=>x.properties.c===u.c)||{}).geometry,inn=cinNow(u);if(add===inn){ctoast(add?u.n+' is already in':u.n+' is not in the catchment',false);return}csnap();ctoggle(ll);cflash(g,add,u.n)};if(by==='sa1')sa1At(ll).then(go);else go(cunitAt(ll,by))}
let CTP=null;function ctoolPos(){const t=$('ctool');if(!t||t.hidden)return;const p=$('panel').getBoundingClientRect(),vw=innerWidth,vh=innerHeight;if(p.width>=vw-4){t.style.left='50%';t.style.bottom=(vh-Math.min(p.top,vh)+8)+'px';t.style.maxWidth=(vw-12)+'px'}else{const right=p.left>0&&p.left<vw?p.left:vw;t.style.left=(right/2)+'px';t.style.bottom='16px';t.style.maxWidth=Math.min(620,right-24)+'px'}}
function caddCircle(){if(C.needPlace){C.placing='first';cvCls(true);cbhint('Tap the map to place a circle.');return}if(!C.pts){cbhint('Drop a pin or pick a place first.');return}C.placing=true;cvCls(true);cbhint('Tap the map where the new circle should go.')}
function cplace(ll){csnap();const P=[ll.lng,ll.lat];if(C.needPlace){C.placing=false;cvCls(false);C.needPlace=false;C.circOn=true;C.pts=[P];C.rs=[C.r];C.hn=null;C.ai=0;C.hs=null;C.name=pname(P);C.hist=[];ccircSet();cpin();ccomp();paint();cread();cbhint('Circle placed. Change its size, tap areas to add or remove them, or add another circle.');return}if(C.placing==='move'){C.placing=false;cvCls(false);C.pts=C.pts.map((p,i)=>i===C.ai?P:p);if(C.ai===0)C.name=pname(P);cpin();ccomp();paint();cread();cbhint('Circle moved.');return}C.placing=false;cvCls(false);C.pts=C.pts.concat([[ll.lng,ll.lat]]);C.rs=(C.rs||C.pts.slice(0,-1).map(()=>C.r)).concat([C.r]);if(C.hn)C.hn=C.hn.concat(['']);C.hist.push({t:'c'});csel(C.pts.length-1);cpin();ccomp();paint();cread();cbhint('Circle added. Change its size with the slider, or add another circle.')}
function chl(key){if(C.hl===key){C.hl=null;chovSet(null);clistDraw();return}C.hl=key;const fs=[];const geo=a=>a.g||(a.k==='lga'?lg(a.c):((D.s.sa2.features.find(x=>x.properties.c===a.c)||{}).geometry));
  if(key[0]==='s'){const sh=C.shapes.find(x=>'s'+x.id===key);if(sh)sh.items.forEach(a=>{const g=geo(a);if(g)fs.push(g)})}else{const i=+key.slice(1),p=C.pts[i],r=rr(i),inC=q=>{const dx=(q[0]-p[0])*KX(p[1]),dy=(q[1]-p[1])*110.57;return dx*dx+dy*dy<=r*r};
    if(ccu()==='sa1')C.add.filter(a=>a.ci&&a.g&&mostlyIn(a.g,inC)).forEach(a=>fs.push(a.g));else asel.forEach(u=>{const b=abox(u);if(b&&inC([(b[0]+b[2])/2,(b[1]+b[3])/2])){const g=geo({k:'sa2',c:u.c});if(g)fs.push(g)}})}
  const s=map.getSource('chov');if(s)s.setData({type:'FeatureCollection',features:fs.map(g=>({type:'Feature',properties:{},geometry:g}))});clistDraw()}
function clistDraw(){const el=$('clist');if(!el)return;const parts=[];if(C.pts&&C.circOn&&!(C.ca&&C.cm==='area'))C.pts.forEach((p,i)=>parts.push(`<div class="cli${C.hl==='c'+i?' hl':''}${i===C.ai&&C.pts.length>1?' on':''}"><button type="button" class="clin" data-ci="${i}"><i class="cic"></i><span>${i?'Around '+esc(pname(p)):esc(C.name||pname(p))}</span><small>${rr(i)} km</small></button><button type="button" class="clix" data-cx="${i}" aria-label="Remove this circle">×</button></div>`));C.shapes.forEach((sh,i)=>parts.push(`<div class="cli${C.hl==='s'+sh.id?' hl':''}"><button type="button" class="clin" data-sh="${sh.id}"><i class="csh"></i><span>${esc(sh.n||'Shape '+(i+1))}</span><small>${sh.items.length}</small></button><button type="button" class="clix" data-sx="${sh.id}" aria-label="Remove this shape">×</button></div>`));
  const showList=parts.length>1||C.shapes.length>0;el.innerHTML=showList?parts.join(''):'';el.hidden=!showList;
  el.querySelectorAll('[data-ci]').forEach(b=>b.onclick=()=>{csel(+b.dataset.ci);chl('c'+b.dataset.ci)});el.querySelectorAll('[data-sh]').forEach(b=>b.onclick=()=>chl('s'+b.dataset.sh));el.querySelectorAll('[data-cx]').forEach(b=>b.onclick=()=>ciDel(+b.dataset.cx));el.querySelectorAll('[data-sx]').forEach(b=>b.onclick=()=>shDel(+b.dataset.sx));if($('cundo'))$('cundo').onclick=cundo}
function cwipe(){if(C.pts)csnap();C.hl=null;C.shapes=[];C.hist=[];C.placing=false;if(C.pts&&C.pts.length>1){C.pts=[C.pts[0]];C.rs=[rr(0)];if(C.hn)C.hn=C.hn.slice(0,1);C.ai=0;cpin()}bpopX();dpopX();C.dpend=false;if(C.drawing){C.drawing=false;C.dpts=[];map.dragPan.enable()}cvCls(false);map.getCanvas().style.cursor='';if($('cdrawb'))$('cdrawb').textContent='Draw a shape';C.add=[];C.drop=[];C.cx=new Set();C.dpoly=null;cdrawShow();if(C.ca){C.ca=null;hcatDraw()}C.circOn=false;C.needPlace=true;cpin();ccircSet();if(C.pts){ccomp();paint()}cread();cbhint('Cleared. Press Circle and tap the map to place a circle, or press Draw to draw a shape.')}
function cdrawClear(){dpopX();C.dpend=false;C.add=C.add.filter(a=>!a.dr);C.dpoly=null;cdrawShow();$('cdrawx').hidden=true;if(C.pts){ccomp();paint()}cread();cbhint()}
function cbhint(t){const h=$('cbhint');if(h)h.textContent=t||'Press Build catchment to change it. Double-tap the map to move the pin.'}
function cdrawFill(Z){const polys=Z?Z.g:[[[...C.dpoly,C.dpoly[0]]]],allR=polys.flat(),outer=polys.map(p=>p[0]).flat(),inR=p=>{let c=false;for(const r of allR)if(cinRing(p,r))c=!c;return c},SP=shapeGrid(outer,inR);const xs=outer.map(p=>p[0]),ys=outer.map(p=>p[1]),mid=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];
  if(!C.pts){C.circOn=false;ccircSet();CA_NEXT=null;cset([mid],Z?Z.n:'the area you drew',Z?Z.sub:'');C.zone=!!Z}
  const id=++C.sid,items=[],by=C.by==='auto'?ccu():C.by,have=new Set([...asel.map(u=>u.c),...C.add.filter(a=>!a.dr).map(a=>a.c)]),done=()=>{csnap();C.shapes.push({id,items,n:uname(Z?Z.n:'Around '+pname(mid),C.shapes.map(x=>x.n))});C.hist.push({t:'s',id});shRebuild();C.dpoly=null;cdrawShow();if($('cdrawb'))$('cdrawb').textContent='Add another shape';ccomp();cread();paint();cbhint('Shape added. Tap an area to add or remove it, or add another shape.')};
  if(by==='lga'){if(!A2L){getJSON(DP+'sa2_lga.json').then(j=>{A2L=j;cdrawFill(Z)});return}D.s.lga.features.forEach(f=>{const b=f.properties.b;if(b&&f.properties.c.startsWith('LGA2')&&inR([(b[0]+b[2])/2,(b[1]+b[3])/2]))items.push({k:'lga',c:f.properties.c,n:f.properties.n.replace(/ \(Vic\.\)/,''),dr:id})});done();return}
  if(by==='sa2'){D.s.sa2.features.forEach(f=>{const u=f.properties,b=abox(u);if(b&&D.g.sa2.rows[u.c]&&!have.has(u.c)&&(inR([(b[0]+b[2])/2,(b[1]+b[3])/2])||mostlyIn(f.geometry,inR,SP)))items.push({k:'sa2',c:u.c,n:u.n,dr:id})});done();return}
  cbhint(Z?'Finding the small areas in the school zone…':'Finding the small areas inside your shape…');
  Promise.all([sa1Env([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]),sa1Load()]).then(([j])=>{(j.features||[]).forEach(f=>{const g=f.geometry;if(!g)return;const cs=(g.type==='Polygon'?g.coordinates[0]:g.coordinates[0][0]);let x0=180,x1=-180,y0=90,y1=-90;cs.forEach(([x,y])=>{if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y});
      const c=String(f.properties.sa1_code_2021);if(have.has(c.slice(0,9))||have.has(c))return;if(inR([(x0+x1)/2,(y0+y1)/2])||mostlyIn(g,inR,SP))items.push({k:'sa1',c,n:'small area in '+f.properties.sa2_name_2021,g,dr:id})});done()}).catch(()=>cbhint('The small areas could not load. Try again, or set taps to Suburb.'))}
function ccircSet(){C.base=C.circOn?'circ':'draw';document.querySelectorAll('#cbase button').forEach(x=>{const on=x.dataset.m===C.base;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});if($('crad'))$('crad').hidden=!C.circOn;if($('caddc'))$('caddc').hidden=!C.circOn;if($('cmovec'))$('cmovec').hidden=!C.circOn;if($('cdrawt'))$('cdrawt').hidden=C.circOn;const b=$('ccirc');if(!b)return;b.classList.toggle('on',C.circOn);b.setAttribute('aria-pressed',C.circOn);b.textContent=C.circOn?'Shown':'Hidden';$('crad').classList.toggle('off',!C.circOn)}
const FH={on:false,used:false,sx:0,sy:0};
function fhDown(x,y){if(mode!=='catch'||!C.drawing)return false;FH.on=true;FH.used=false;FH.sx=x;FH.sy=y;FH.pts=[];return true}
function fhMove(x,y){if(!FH.on)return;if(!FH.used&&Math.hypot(x-FH.sx,y-FH.sy)<6)return;if(!FH.used){FH.used=true;C.dpts=[]}const ll=map.unproject([x,y]);const p=[ll.lng,ll.lat],q=C.dpts[C.dpts.length-1];let far=true;if(q){const q2=map.project(q);far=Math.hypot(q2.x-x,q2.y-y)>4}if(far){C.dpts.push(p);cdrawShow()}}
function fhUp(){if(!FH.on)return;FH.on=false;if(FH.used){cdrawEnd();setTimeout(()=>{FH.used=false},400)}}
(()=>{const cv=map.getCanvasContainer();const xy=ev=>{const r=cv.getBoundingClientRect(),t=ev.touches?ev.touches[0]:ev;return [t.clientX-r.left,t.clientY-r.top]};
  cv.addEventListener('mousedown',ev=>{if(fhDown(...xy(ev))){ev.preventDefault();ev.stopPropagation()}},true);
  window.addEventListener('mousemove',ev=>{if(FH.on)fhMove(...xy(ev))});window.addEventListener('mouseup',fhUp);
  cv.addEventListener('touchstart',ev=>{if(ev.touches.length===1&&fhDown(...xy(ev))){ev.preventDefault();ev.stopPropagation()}},{capture:true,passive:false});
  cv.addEventListener('touchmove',ev=>{if(FH.on){ev.preventDefault();fhMove(...xy(ev))}},{capture:true,passive:false});
  cv.addEventListener('touchend',ev=>{if(FH.on){const was=FH.used;fhUp();if(!was&&C.drawing){const ll=map.unproject([FH.sx,FH.sy]);C.dpts.push([ll.lng,ll.lat]);if(C.dpts.length>3){const q=map.project(C.dpts[0]);if(Math.hypot(q.x-FH.sx,q.y-FH.sy)<16){C.dpts.pop();cdrawEnd();return}}cdrawShow()}}},true)})();
function cbuild(on){bpopX();if(on&&C.lang){C.lang=null;setTimeout(clngDraw,0)}if(on&&!C.pts){cbhint('Drop a pin, pick a hospital or pick a catchment first, or draw a shape.');return}C.build=on;if(!on&&C.drawing){C.drawing=false;cvCls(false);C.dpts=[];cdrawShow();map.dragPan.enable()}
  $('panel').classList.toggle('building',on);cedit(on);$('cbgo').hidden=on;$('cbdone').hidden=!on;chovSet(null);HOVK='';
  if(on&&HSHADE){C.wasShade=HSHADE;hshade('')}cbhint(on?(C.circOn?'Change the size and the areas inside fill in. Tap any area to add it or take it out.':'Draw round the area you want; the areas inside fill in. Tap any area to add it or take it out.'):'');ccomp();paint();cread()}
function cinDraw(){const s=map.getSource('cin');if(!s)return;if(!C.pts||mode!=='catch'||(C.lang&&!C.build)||(C.ca&&C.cm==='area'&&!C.build)){s.setData({type:'FeatureCollection',features:[]});return}const fs=[];const ix={};D.s.sa2.features.forEach(f=>ix[f.properties.c]=f);
  asel.forEach(u=>{const f=ix[u.c];if(f)fs.push({type:'Feature',properties:{},geometry:f.geometry})});C.add.forEach(a=>{if(a.k==='sa1'&&a.g)fs.push({type:'Feature',properties:{},geometry:a.g})});s.setData({type:'FeatureCollection',features:fs})}
let BPOP=null,BPN=0;function bpopX(){if(BPOP){const p=BPOP;BPOP=null;p.remove()}chovSet(null)}
function bpop(ll){bpopX();const n=++BPN,by=C.by==='auto'?(C.pts?ccu():autoBy(ll)):C.by;
  const show=u=>{if(n!==BPN||!u)return;const g=u.k==='sa1'?u.g:u.k==='lga'?lg(u.c):(D.s.sa2.features.find(x=>x.properties.c===u.c)||{}).geometry;chovSet(g||null);
    const inn=cinNow(u),el=document.createElement('div');el.className='bpop';
    if(C.build){el.innerHTML=`<b>${esc(u.n)}</b><button type="button" class="bpbtn${inn?' out':''}">${inn?'− Remove area':'+ Add area'}</button>`;el.querySelector('button').onclick=()=>{bpopX();csnap();ctoggle(ll);cflash(g,!inn,u.n)}}
    else{el.innerHTML=`<b>${esc(u.n)}</b><span class="bpst${inn?' in':''}">${inn?'In your catchment':'Not in your catchment'}</span><button type="button" class="bpbtn out2">Edit catchment</button>`;el.querySelector('button').onclick=()=>{bpopX();cbuild(true)}}
    BPOP=new maplibregl.Popup({closeButton:true,closeOnClick:false,closeOnMove:false,offset:8,className:'apop',maxWidth:'240px'}).setLngLat(ll).setDOMContent(el).addTo(map);const me=BPOP;BPOP.on('close',()=>{if(BPOP===me){BPOP=null;chovSet(null)}})};
  if(by==='sa1'){sa1At(ll).then(show)}else show(cunitAt(ll,by))}
let FLT=null;function cflash(g,added,name){if(!g)return;const s=map.getSource('chov');if(!s)return;if(map.getLayer('chov-f')){map.setPaintProperty('chov-f','fill-color',added?'#005C5D':'#9aa3a2');map.setPaintProperty('chov-f','fill-opacity',0.75);map.setPaintProperty('chov-l','line-color',added?'#003f40':'#6b7574')}chovSet(g);ctoast((added?'+ Added ':'− Removed ')+name,added);clearTimeout(FLT);FLT=setTimeout(()=>{chovSet(null);if(map.getLayer('chov-f')){map.setPaintProperty('chov-f','fill-color','#f2c14e');map.setPaintProperty('chov-f','fill-opacity',0.35);map.setPaintProperty('chov-l','line-color','#c98a3e')}},900)}
let TST=null;function ctoast(t,ok){let el=$('ctoast');if(!el){el=document.createElement('div');el.id='ctoast';map.getContainer().appendChild(el)}el.textContent=t;el.className=ok?'ok':'no';el.style.display='block';clearTimeout(TST);TST=setTimeout(()=>el.style.display='none',1600)}
function cedit(on){const P=$('panel'),narrow=P.getBoundingClientRect().width>=innerWidth-4;if(narrow){if(on){C.wasOpen=P.classList.contains('open');open(false)}else if(C.wasOpen){open(true);C.wasOpen=false}}setTimeout(cpin,0);const t=$('ctool');if(t){t.hidden=!on;clearInterval(CTP);if(on){ctoolPos();CTP=setInterval(ctoolPos,400)}}if(!on){C.tapMode=null;if($('cset'))$('cset').hidden=true;if($('ctset'))$('ctset').classList.remove('on')}ctbState();const t2=document.querySelector('#cbuild .cbh b');if(t2)t2.textContent=on?'Editing your catchment':'Your catchment';const n=$('cbnote');if(n)n.textContent=on?'Use the toolbar at the bottom of the map. Press Done when it looks right.':'Build it on the map with circles, shapes and taps.'}
function cinNow(u){if(!u)return false;if(u.k==='sa1'){if(C.add.some(a=>a.k==='sa1'&&a.c===u.c))return true;if(C.drop.some(a=>a.k==='sa1'&&a.c===u.c))return false;return asel.some(x=>x.c===u.c.slice(0,9))}if(u.k==='lga')return C.add.some(a=>a.k==='lga'&&a.c===u.c);return asel.some(x=>x.c===u.c)}
let CT=null;function cpinAt(e){const fs=map.queryRenderedFeatures(e.point,{layers:['f-sa2','mf-sa2','df-sa2'].filter(i=>map.getLayer(i))}),u=fs.length?NAME.sa2[fs[0].properties.c]:null;
  $('chs').value='';cset([[e.lngLat.lng,e.lngLat.lat]],u?'a point in '+u.n:'the point you tapped')}
map.on('click',e=>{if(mode!=='catch'||!ready)return;
  if(C.drawing){if(FH.used){FH.used=false;return}const p=[e.lngLat.lng,e.lngLat.lat];if(C.dpts.length>2){const q=map.project(C.dpts[0]);if(Math.hypot(q.x-e.point.x,q.y-e.point.y)<14){cdrawEnd();return}}C.dpts.push(p);cdrawShow();return}
  if(C.placing){cplace(e.lngLat);return}
  if(C.dpend||Date.now()<C.noTap)return;
  if(C.build){if(C.tapMode)qtap(e.lngLat);else bpop(e.lngLat);return}
  const hp=map.getLayer('ccirc-p')?map.queryRenderedFeatures([[e.point.x-6,e.point.y-6],[e.point.x+6,e.point.y+6]],{layers:['ccirc-p']}).filter(f=>f.properties.n):[];
  if(hp.length&&C.hs){hstart(hp[0]);return}
  if(HSHADE){hpick(e);return}
  const hl=map.getLayer('pl-hosp')&&map.getLayoutProperty('pl-hosp','visibility')==='visible'?map.queryRenderedFeatures(e.point,{layers:['pl-hosp']}):[];
  if(hl.length&&PL.d){const r=PL.d.hosp[+hl[0].properties.i];if(r){clearTimeout(CT&&CT.t);CT=null;$('chs').value='';cset([[r.p[1],r.p[0]]],r.n);return}}
  if(pHit(e.point))return;
  if(CT&&Date.now()-CT.at<320&&Math.hypot(e.point.x-CT.x,e.point.y-CT.y)<30){clearTimeout(CT.t);CT=null;cpinAt(e);return}
  if(!C.pts){CT={at:Date.now(),x:e.point.x,y:e.point.y,t:null};cpinAt(e);return}
  const ll=e.lngLat;CT={at:Date.now(),x:e.point.x,y:e.point.y,t:setTimeout(()=>{CT=null;bpop(ll)},330)}});
map.on('mousemove','pl-hosp',e=>{if(mode!=='catch')return;const f=e.features&&e.features[0];if(!f||!PL.d)return;const r=PL.d.hosp[+f.properties.i];if(!r)return;const t=$('tip');t.textContent=r.n+(r.pr?' (private hospital)':' (public hospital)');t.style.display='block';t.style.left=e.point.x+12+'px';t.style.top=e.point.y+12+'px'});
map.on('mousemove',e=>{if(mode==='catch')chov(e)});map.getCanvas().addEventListener('mouseleave',()=>{chovSet(null);HOVK='';$('tip').style.display='none'});
map.on('mouseleave','pl-hosp',()=>{if(mode==='catch')$('tip').style.display='none'});
document.querySelectorAll('#mode button').forEach(b=>b.onclick=()=>setMode(b.dataset.m));
function cbySet(k){if(k===C.by)return;if(C.pts)csnap();C.by=k;document.querySelectorAll('#cby button').forEach(x=>{const on=x.dataset.b===k;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});if(C.pts){ccomp();paint();cread()}chovSet(null)}
document.querySelectorAll('#cby button').forEach(b=>b.onclick=()=>{if(C.by!==b.dataset.b)cbySet(b.dataset.b)});
if($('ccirc'))$('ccirc').onclick=()=>{C.circOn=!C.circOn;ccircSet();if(C.pts){ccomp();paint()}cread()};
if($('cdrawb'))$('cdrawb').onclick=()=>{if(!C.build&&C.pts)cbuild(true);C.drawing?cdrawEnd():cdrawStart()};
if($('cbgo'))$('cbgo').onclick=()=>cbuild(true);if($('cbdone'))$('cbdone').onclick=()=>{if(C.drawing&&C.dpts.length>=3){cdrawEnd();dconfirm()}else if(C.dpend)dconfirm();cbuild(false)};if($('cdrawx'))$('cdrawx').onclick=cdrawClear;if($('cwipe'))$('cwipe').onclick=cwipe;if($('caddc'))$('caddc').onclick=caddCircle;if($('cmovec'))$('cmovec').onclick=()=>{if(!C.pts||C.needPlace)return;C.placing='move';cvCls(true);cbhint('Tap the map where this circle should go.')};if($('ctadd'))$('ctadd').onclick=()=>ctap('add');if($('ctrem'))$('ctrem').onclick=()=>ctap('rem');if($('ctundo'))$('ctundo').onclick=cundo;if($('ctset'))$('ctset').onclick=()=>{const c=$('cset');c.hidden=!c.hidden;$('ctset').classList.toggle('on',!c.hidden)};addEventListener('resize',ctoolPos);
if($('chos'))$('chos').onclick=()=>{const b=document.querySelector('#places button[data-p="hosp"]');if(b)b.click();setTimeout(()=>{C.hosOn=!!PL.on.hosp;hosBtn()},50)};
document.querySelectorAll('#cmaps button[data-k]').forEach(b=>b.onclick=()=>hshade(HSHADE===b.dataset.k?'':b.dataset.k));
$('cfind').onclick=()=>cbrowse($('browse').hidden||!$('panel').classList.contains('browsing'));
// Census year switch: reloads the map with that year's areas and counts, keeping the view, the language and the kind of area.
{const ys=$('ysel');ys.value=String(YEAR);
  ys.onchange=()=>{const y=+ys.value;if(y===YEAR)return;const q=new URLSearchParams();if(y!==2021)q.set('year',y);if(mode!=='lang')q.set('mode',mode);if(L)q.set('lang',L.n);if(lay!=='sa2')q.set('lay',lay);const c=map.getCenter();q.set('at',[c.lng.toFixed(3),c.lat.toFixed(3),map.getZoom().toFixed(2)].join(','));location.search=q.toString()}}
document.querySelectorAll('#ashade button').forEach(b=>b.onclick=()=>{ashade=b.dataset.s;document.querySelectorAll('#ashade button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});astats();key();if(!asel.length||mode==='catch')aread();paint()});
(()=>{const q=$('aq'),ul=$('asug');let list=[],ix=-1;
  const find=s=>{s=fold(s).trim();if(!s)return[];const us=units(),out=[];for(const u of us){const n=fold(u.n),i=n.indexOf(s);if(i<0)continue;out.push([i===0?0:n[i-1]===' '?1:2,u]);}
    if(out.length<3&&s.length>=4&&lay!=='sa1'){const tol=s.length<6?1:2;for(const u of us){const n=fold(u.n);if(n.includes(s))continue;let best=9;for(const w of [s.length-1,s.length,s.length+1])for(let k=0;k+w<=n.length;k++)best=Math.min(best,lev(s,n.slice(k,k+w)));if(best<=tol)out.push([3+best,u])}}
    return out.sort((a,b)=>a[0]-b[0]||a[1].n.localeCompare(b[1].n)).slice(0,8).map(x=>x[1])};
  const close=()=>{ul.hidden=true;q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant');ix=-1};
  const mark=()=>{ul.querySelectorAll('li[data-i]').forEach(li=>li.setAttribute('aria-selected',+li.dataset.i===ix?'true':'false'));if(ix>=0){q.setAttribute('aria-activedescendant','asug'+ix);ul.children[ix].scrollIntoView({block:'nearest'})}};
  const show=()=>{if(!ready)return;list=find(q.value);ix=list.length?0:-1;if(!q.value.trim()){close();return}
    ul.innerHTML=list.length?list.map((u,i)=>`<li id="asug${i}" role="option" data-i="${i}">${esc(u.n)}<small>${esc(STATES[u.s]||u.s||'')}</small></li>`).join(''):'<li class="none">No area matches. Try another spelling, or another kind of area below.</li>';
    ul.hidden=false;q.setAttribute('aria-expanded','true');mark()};
  const choose=i=>{const u=list[i];if(!u)return;q.value='';close();afocus(aunit(u.c)||u);q.blur()};
  q.addEventListener('input',show);q.addEventListener('focus',()=>{if(q.value.trim())show()});
  q.addEventListener('keydown',e=>{if(ul.hidden&&e.key==='ArrowDown'){show();e.preventDefault();return}
    if(e.key==='ArrowDown'&&list.length){ix=(ix+1)%list.length;mark();e.preventDefault()}
    else if(e.key==='ArrowUp'&&list.length){ix=(ix-1+list.length)%list.length;mark();e.preventDefault()}
    else if(e.key==='Enter'){if(ix>=0)choose(ix);e.preventDefault()}else if(e.key==='Escape')close()});
  ul.addEventListener('mousedown',e=>{const li=e.target.closest('li[data-i]');if(li){e.preventDefault();choose(+li.dataset.i)}});
  q.addEventListener('blur',()=>setTimeout(close,120))})();
// Find an area: pick a state, then electorates, councils, or suburbs grouped under their council.
let A2L=null,aSt=null,aKind='p';
const STO=['New South Wales','Victoria','Queensland','South Australia','Western Australia','Tasmania','Northern Territory','Australian Capital Territory','Other Territories'];
const AJUNK=/Migratory|No usual address|Outside Australia/;
async function abrowse(o){const b=$('browse'),btn=$('afind');
  if(!o){browse(false);btn.setAttribute('aria-expanded','false');return}
  if(!A2L){try{A2L=await getJSON(DP+'sa2_lga.json')}catch(e){A2L={}}}
  b.hidden=false;$('panel').classList.add('browsing');btn.setAttribute('aria-expanded','true');adraw();$('panel').scrollTop=0;$('bclose').focus()}
function aitems(l,fs){return fs.filter(p=>!AJUNK.test(p.n)).sort((a,c)=>a.n.localeCompare(c.n)).map(p=>{const on=lay===l&&asel.some(u=>u.c===p.c);return `<li><button type="button" class="ao" data-l="${l}" data-c="${esc(p.c)}">${esc(p.n)}</button><button type="button" class="aa" data-l="${l}" data-c="${esc(p.c)}" aria-label="${on?'Remove':'Add'} ${esc(p.n)}" aria-pressed="${on}"${on?' data-on="1"':''}>${on?'Remove':'+ Add'}</button></li>`}).join('')}
function adraw(){const b=$('browse'),of=l=>D.s[l].features.map(f=>f.properties).filter(p=>p.s===aSt);
  const sts=STO.filter(s=>D.s.lga.features.some(f=>f.properties.s===s));
  let body='<p class="sub" style="margin-top:12px">Pick a state or territory.</p>';
  if(aSt){// Each kind is one way of cutting up the map; more can be added to this list.
    const kinds=[['p','Places'],['e','Electorates'],['c','Councils']];if(!kinds.some(k=>k[0]===aKind))aKind='p';
    body=`<nav id="akind" aria-label="Kind of area">${kinds.map(([k,t])=>`<button type="button" data-k="${k}"${k===aKind?' class="on" aria-pressed="true"':' aria-pressed="false"'}>${t}</button>`).join('')}</nav>`;
    if(aKind==='p'){const sf=D.s.st.features.find(f=>f.properties.s===aSt);if(sf)body+=`<details open><summary><span>State</span><small>1</small></summary><ul class="aul">${aitems('st',[{...sf.properties,n:'All of '+sf.properties.n}])}</ul></details>`;
      const rs=D.s.sa4?of('sa4').sort((a,c)=>a.n.localeCompare(c.n)):[];if(rs.length)body+=`<details class="asub"><summary><span>Regions</span><small>${rs.length}</small></summary>`+rs.map(p=>{const subs=of('sa2').filter(q=>q.c.slice(0,3)===p.c.slice(3)&&!AJUNK.test(q.n));return `<details><summary><span>${esc(p.n)}</span><small>${subs.length} suburbs</small></summary><ul class="aul">${aitems('sa4',[{...p,n:'All of '+p.n}])}</ul><ul class="aul">${aitems('sa2',subs)}</ul></details>`}).join('')+'</details>';
      const cs=D.s.sua?of('sua').sort((a,c)=>a.n.localeCompare(c.n)):[];if(cs.length&&!S2U){s2uLoad();body+='<p class="sub" style="margin-top:12px">Loading the cities…</p>'}else if(cs.length)body+=`<details class="asub"><summary><span>Cities and towns</span><small>${cs.length}</small></summary>`+cs.map(p=>{const subs=Object.keys(S2U).filter(c=>S2U[c]===p.c).map(c=>NAME.sa2[c]).filter(Boolean);return `<details><summary><span>${esc(p.n)}</span><small>${subs.length} suburbs</small></summary><ul class="aul">${aitems('sua',[{...p,n:'All of '+p.n}])}</ul><ul class="aul">${aitems('sa2',subs)}</ul></details>`}).join('')+'</details>';
      {const by={};for(const p of of('sa2')){const k=A2L[p.c]||'';(by[k]=by[k]||[]).push(p)}const cn=c=>(NAME.lga[c]||{}).n||'Other areas';
      body+=`<details class="asub"><summary><span>Suburbs, by council</span><small>${of('sa2').filter(p=>!AJUNK.test(p.n)).length}</small></summary>`+Object.keys(by).filter(k=>by[k].some(p=>!AJUNK.test(p.n))).sort((a,c)=>cn(a).localeCompare(cn(c))).map(k=>`<details><summary><span>${esc(cn(k))}</span><small>${by[k].filter(p=>!AJUNK.test(p.n)).length}</small></summary><ul class="aul">${aitems('sa2',by[k])}</ul></details>`).join('')+'</details>'}}
    else if(aKind==='e'){const ce=of('ced'),se=of('sed');const vl=D.s.vlc?of('vlc'):[];body+=`<details open><summary><span>Federal electorates</span><small>${ce.length}</small></summary><ul class="aul">${aitems('ced',ce)}</ul></details><details><summary><span>State lower house</span><small>${se.length}</small></summary><ul class="aul">${aitems('sed',se)}</ul></details>`;if(vl.length)body+=`<details><summary><span>${aSt==='Victoria'?'State upper house regions':aSt==='Tasmania'?'State upper house divisions':'State upper house (whole state)'}</span><small>${vl.length}</small></summary><ul class="aul">${aitems('vlc',vl)}</ul></details>`;else if(aSt==='Victoria'){const vs=se.map(p=>p.n);body+=`<details><summary><span>State upper house regions</span><small>${VLC.length}</small></summary><ul class="aul">${VLC.map(([n,ds],i)=>`<li><button type="button" class="ao agrp" data-g="${i}">${esc(n)}</button><small class="agn">${ds.filter(d=>vs.includes(d)).length} seats</small></li>`).join('')}</ul></details>`}else body+=`<p class="sub">${esc(aSt)} has no upper house.</p>`}
    else{const cs=of('lga').filter(p=>!AJUNK.test(p.n)),ws=D.s.ward?of('ward'):[];body+=`<details open><summary><span>Councils</span><small>${cs.length}</small></summary><ul class="aul">${aitems('lga',cs)}</ul></details>`+(ws.length?`<details><summary><span>Council wards</span><small>${ws.length}</small></summary><ul class="aul">${aitems('ward',ws)}</ul></details>`:'');}}
  b.innerHTML=`<div class="bhead"><b>Find an area</b><span class="bhr">${asel.length>1?`<button type="button" id="ashow" class="ghost">Show ${asel.length} on the map</button>`:''}<button type="button" id="bclose">Close</button></span></div><div class="astates">${sts.map(s=>`<button type="button" data-st="${esc(s)}"${s===aSt?' class="on" aria-pressed="true"':' aria-pressed="false"'}>${esc(STATES[s]||s)}</button>`).join('')}</div>${body}`;
  b.querySelectorAll('.astates button').forEach(x=>x.onclick=()=>{aSt=x.dataset.st;adraw()});
  b.querySelectorAll('#akind button').forEach(x=>x.onclick=()=>{if(x.dataset.k==='w'){const f=D.s.st.features.find(f=>f.properties.s===aSt);if(f){abrowse(false);agoto('st',f.properties.c,false)}return}aKind=x.dataset.k;adraw()});
  $('bclose').onclick=()=>{abrowse(false);$('afind').focus()};
  if($('ashow'))$('ashow').onclick=()=>abrowse(false);
  b.querySelectorAll('.ao:not(.agrp)').forEach(x=>x.onclick=()=>{abrowse(false);agoto(x.dataset.l,x.dataset.c,false)});
  b.querySelectorAll('.agrp').forEach(x=>x.onclick=()=>{abrowse(false);agroup(x.dataset.g)});
  b.querySelectorAll('.aa').forEach(x=>x.onclick=()=>{const was=!!x.dataset.on,n=x.closest('li').querySelector('.ao').textContent;
    if(was)aremove(x.dataset.c);else agoto(x.dataset.l,x.dataset.c,true);
    const on=!was;if(on)x.dataset.on='1';else delete x.dataset.on;x.textContent=on?'Remove':'+ Add';x.setAttribute('aria-pressed',on);x.setAttribute('aria-label',(on?'Remove ':'Add ')+n);
    const h=b.querySelector('.bhr');h.innerHTML=`${asel.length>1?`<button type="button" id="ashow" class="ghost">Show ${asel.length} on the map</button>`:''}<button type="button" id="bclose">Close</button>`;
    if($('ashow'))$('ashow').onclick=()=>abrowse(false);$('bclose').onclick=()=>{abrowse(false);$('afind').focus()}})}
const VLC=[['Eastern Victoria Region',['Bass','Evelyn','Gippsland East','Gippsland South','Hastings','Monbulk','Mornington','Morwell','Narracan','Nepean','Pakenham']],
 ['North-Eastern Metropolitan Region',['Bayswater','Box Hill','Bulleen','Bundoora','Croydon','Eltham','Glen Waverley','Ivanhoe','Mill Park','Ringwood','Warrandyte']],
 ['Northern Metropolitan Region',['Broadmeadows','Brunswick','Essendon','Greenvale','Kalkallo','Melbourne','Northcote','Pascoe Vale','Preston','Richmond','Thomastown']],
 ['Northern Victoria Region',['Benambra','Bendigo East','Bendigo West','Eildon','Euroa','Macedon','Mildura','Murray Plains','Ovens Valley','Shepparton','Yan Yean']],
 ['South-Eastern Metropolitan Region',['Berwick','Carrum','Clarinda','Cranbourne','Dandenong','Frankston','Mordialloc','Mulgrave','Narre Warren North','Narre Warren South','Rowville']],
 ['Southern Metropolitan Region',['Albert Park','Ashwood','Bentleigh','Brighton','Caulfield','Hawthorn','Kew','Malvern','Oakleigh','Prahran','Sandringham']],
 ['Western Metropolitan Region',['Footscray','Kororoit','Laverton','Niddrie','Point Cook','St Albans','Sunbury','Sydenham','Tarneit','Werribee','Williamstown']],
 ['Western Victoria Region',['Bellarine','Eureka','Geelong','Lara','Lowan','Melton','Polwarth','Ripon','South Barwon','South-West Coast','Wendouree']]];
let AGRP=null;
function agroup(g){if(lay!=='sed')document.querySelector('#layers button[data-l="sed"]').click();const vic=D.s.sed.features.map(f=>f.properties).filter(p=>p.s==='Victoria');
  const ps=g==='vic'?vic:vic.filter(p=>VLC[+g][1].includes(p.n));if(!ps.length)return;if(apop)apop.remove();asel=ps.map(p=>aunit(p.c)).filter(Boolean);
  AGRP={k:asel.map(u=>u.c).join(),n:g==='vic'?'Victoria':VLC[+g][0],sub:g==='vic'?'All 88 Legislative Assembly seats, added up.':'Upper house region: its 11 Legislative Assembly seats, added up.'};aread();paint();afly()}
function agoto(l,c,add){if(lay!==l)document.querySelector(`#layers button[data-l="${l}"]`).click();const u=aunit(c);if(!u)return;add?aadd(u):afocus(u)}
$('afind').onclick=()=>abrowse($('browse').hidden||!$('panel').classList.contains('browsing'));
function hint(){$('zin').hidden=!(ready&&lay==='sa1'&&map.getZoom()<SF)}
$('zin').onclick=()=>{const c=map.getCenter();map.flyTo({center:c,zoom:SF+0.6,duration:900})};

// Full-detail outlines for the part of the map in view, fetched in tiles and kept once loaded.
function tileKeys(z){const b=map.getBounds(),n=2**z,lx=x=>Math.floor((x+180)/360*n),ly=y=>{const r=y*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n)};
  const out=[];for(let x=lx(Math.max(b.getWest(),-180));x<=lx(Math.min(b.getEast(),179.999));x++)for(let y=ly(Math.min(b.getNorth(),85));y<=ly(Math.max(b.getSouth(),-85));y++)out.push([x,y,z]);return out}
function tileBox([x,y,z]){const n=2**z,lon=v=>v/n*360-180,lat=v=>Math.atan(Math.sinh(Math.PI*(1-2*v/n)))*180/Math.PI;return [lon(x),lat(y+1),lon(x+1),lat(y)]}
let busy=0;
async function detail(){
  if(!ready)return;const l=lay,z=DZ[l];if(map.getZoom()<z)return;
  const todo=tileKeys(z).filter(t=>!DET[l].tiles.has(t.join('/'))).slice(0,16);if(!todo.length)return;
  todo.forEach(t=>DET[l].tiles.add(t.join('/')));busy++;
  const [svc,cf]=SVC[l],fields=[cf,FX.st,l==='sa1'?FX.par:l+'_name_'+YEAR].filter(Boolean).join(',');
  await Promise.all(todo.map(async t=>{
    const bb=tileBox(t).map(v=>v.toFixed(6)).join(',');
    const u=`${ABS}${svc}/MapServer/0/query?geometry=${bb}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=${fields}&returnGeometry=true&outSR=4326&geometryPrecision=5&f=geojson`;
    try{const r=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw new Error(r.status);const j=await r.json();
      for(const f of (j.features||[])){const p=f.properties||{},raw=String(p[cf]||'');if(!/^\d{1,11}$/.test(raw))continue;
        const c=l==='lga'||l==='ced'||l==='sed'?l.toUpperCase()+raw:raw;if(DET[l].have.has(c))continue;
        if(!f.geometry||!/Polygon$/.test(f.geometry.type))continue;
        const g=l==='sa1'?NAME.sa2[String(p[FX.par])]:NAME[l][c];
        const n=l==='sa1'?(g?g.n:'Area')+' (small area '+raw.slice(9)+')':(g?g.n:String(p[l+'_name_'+YEAR]||''));
        DET[l].have.add(c);DET[l].fc.features.push({type:'Feature',geometry:f.geometry,properties:{c,n,s:g?g.s:String(FX.st&&p[FX.st]||'')}})}
    }catch(e){DET[l].tiles.delete(t.join('/'))}
  }));
  busy--;map.getSource('d-'+l).setData(DET[l].fc);if(l===lay)paint();
}

async function farSa1(){
  const z=map.getZoom();if(z<SF-0.5||z>=SZ+0.5)return;
  const b=map.getBounds(),F=FAR1,ctr=map.getCenter(),bb=f=>{let q=f.properties.b;if(typeof q==='string')q=JSON.parse(q);return q};
  // At state zoom, the state under the middle of the view; closer in, every state in view.
  let want=D.s.ste.features.filter(f=>{const q=bb(f),c=String(f.properties.c);return q&&/^[1-8]$/.test(c)&&q[0]<=b.getEast()&&q[2]>=b.getWest()&&q[1]<=b.getNorth()&&q[3]>=b.getSouth()});
  if(z<6.5)want=want.filter(f=>{const q=bb(f);return ctr.lng>=q[0]&&ctr.lng<=q[2]&&ctr.lat>=q[1]&&ctr.lat<=q[3]});
  want=want.map(f=>String(f.properties.c)).filter(s=>!F.st.has(s));
  if(!want.length)return;want.forEach(s=>F.st.add(s));
  await Promise.all(want.map(async s=>{try{const j=await getJSON(`${DP}far/sa1/${s}.json`);
    for(const f of (j.features||[])){const c=f.properties&&f.properties.c;if(!c||F.have.has(c)||!f.geometry||!/Polygon$/.test(f.geometry.type))continue;
      const p=unit1(c)||{c,n:'Small area '+c,s:''};F.have.add(c);F.fc.features.push({type:'Feature',geometry:f.geometry,properties:p})}
    map.getSource('f1-sa1').setData(F.fc);if(lay==='sa1')paint();
  }catch(e){F.st.delete(s)}}));
}
async function midSa1(){
  farSa1();const M=MID.sa1;if(map.getZoom()<SZ-0.5)return;
  if(!M.idx){try{M.idx=await getJSON(DP+'mid/sa1/index.json')}catch(e){return}}
  const b=map.getBounds();
  const want=M.idx.filter(i=>!M.st.has(i.k)&&i.b[0]<=b.getEast()&&i.b[2]>=b.getWest()&&i.b[1]<=b.getNorth()&&i.b[3]>=b.getSouth());
  if(!want.length||want.length>30)return;want.forEach(i=>M.st.add(i.k));
  await Promise.all(want.map(async i=>{try{const j=await getJSON(`${DP}mid/sa1/${i.k}.json`);
    for(const f of (j.features||[])){const c=f.properties&&f.properties.c;if(!c||M.have.has(c)||!f.geometry||!/Polygon$/.test(f.geometry.type))continue;
      const p=unit1(c)||{c,n:'Small area '+c,s:''};M.have.add(c);M.fc.features.push({type:'Feature',geometry:f.geometry,properties:p})}
  }catch(e){M.st.delete(i.k)}}));
  map.getSource('m-sa1').setData(M.fc);
  if(lay==='sa1')paint();
}
async function mid(){
  if(!ready)return;const l=lay;if(l==='sa1')return midSa1();if(map.getZoom()<MZ-0.5)return;
  const b=map.getBounds(),M=MID[l];
  const want=D.s.ste.features.filter(f=>{let q=f.properties.b;if(typeof q==='string')q=JSON.parse(q);return q&&q[0]<=b.getEast()&&q[2]>=b.getWest()&&q[1]<=b.getNorth()&&q[3]>=b.getSouth()}).map(f=>String(f.properties.c)).filter(s=>/^\d$/.test(s)&&!M.st.has(s)&&(l==='vlc'?(s==='2'||s==='6'):(!['ward','st'].includes(l)||s==='2')));
  if(!want.length)return;want.forEach(s=>M.st.add(s));
  await Promise.all(want.map(async s=>{try{const j=await getJSON(`${DP}mid/${l}/${s}.json`);
    for(const f of (j.features||[])){const p=NAME[l][f.properties&&f.properties.c];if(p&&f.geometry&&/Polygon$/.test(f.geometry.type))M.fc.features.push({type:'Feature',geometry:f.geometry,properties:p})}
  }catch(e){M.st.delete(s)}}));
  map.getSource('m-'+l).setData(M.fc);
  if(!M.on&&M.fc.features.length){M.on=true;for(const k of ['f-','e-','s-'])map.setLayerZoomRange(k+l,0,MZ)}
  if(l===lay)paint();
}

// Base map: recolour the light street map to the green sea and cream land,
// and let place names come and go by zoom, as the ONS census maps do.
function restyle(){
  const layers=map.getStyle().layers;
  for(const l of layers){
    const id=l.id,sl=l['source-layer']||'';
    if(l.type==='background')map.setPaintProperty(id,'background-color',LAND);
    else if(sl==='water'&&l.type==='fill')map.setPaintProperty(id,'fill-color',SEA);
    else if(sl==='waterway'&&l.type==='line')map.setPaintProperty(id,'line-color',SEA);
    else if(sl==='poi'||sl==='housenumber'||sl==='aerodrome_label'||sl==='mountain_peak')map.setLayoutProperty(id,'visibility','none');
    else if(sl==='place'&&l.type==='symbol'){
      const r=/other|hamlet|neighbo|isolated|locality/.test(id)?null:/suburb/.test(id)?[11,15]:/village/.test(id)?[10,15]:/town/.test(id)?[7,15]:/state/.test(id)?[3,6]:/countr|continent/.test(id)?[0,4]:/city|capital/.test(id)?[0,15]:null;
      if(!r)map.setLayoutProperty(id,'visibility','none');else map.setLayerZoomRange(id,r[0],r[1]);
    }
  }
  below=(layers.find(l=>l.type==='symbol'&&l['source-layer']==='place')||layers.find(l=>l.type==='symbol')||{}).id;
}
function addData(){
  for(const l of GEN){NAME[l]={};for(const f of D.s[l].features)NAME[l][f.properties.c]=f.properties}
  map.addSource('ste',{type:'geojson',data:D.s.ste,tolerance:0.3});
  // A white wash over the base map, shown only while areas are picked, so the picked ones stand forward.
  map.addLayer({id:'wash',type:'background',layout:{visibility:'none'},paint:{'background-color':'#ffffff','background-opacity':0.5}},below);
  map.on('zoom',afit);map.addSource('alabel',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  {let tf=below&&map.getLayoutProperty(below,'text-font');if(!Array.isArray(tf)||typeof tf[0]!=='string')tf=['Noto Sans Regular'];else tf=tf.map(f=>f.replace(/Bold|Italic/,'Regular'));
   map.addLayer({id:'alabel',type:'symbol',source:'alabel',layout:{'text-field':['get','n'],'text-font':tf,'text-size':['interpolate',['linear'],['zoom'],6,12.5,12,16],'text-max-width':9,'text-allow-overlap':true,'text-ignore-placement':true,'text-letter-spacing':0.04},paint:{'text-color':'#fffaf0','text-halo-color':'rgba(92,52,20,0.45)','text-halo-width':1.4,'text-halo-blur':1.6}})}
  for(const l of LAYS){
    const fo=['interpolate',['linear'],['zoom'],8,0.82,13,0.62],ew=l==='sa2'||l==='sa1'?['interpolate',['linear'],['zoom'],10,0.6,13,1.2]:['interpolate',['linear'],['zoom'],10,1,13,1.4];
    map.addSource('d-'+l,{type:'geojson',data:DET[l].fc,tolerance:0.2});
    map.addLayer({id:'df-'+l,type:'fill',source:'d-'+l,minzoom:DZ[l],layout:{visibility:'none'},paint:{'fill-color':'rgba(0,0,0,0)','fill-opacity':fo}},below);
    map.addLayer({id:'de-'+l,type:'line',source:'d-'+l,minzoom:DZ[l],layout:{visibility:'none','line-join':'round'},paint:{'line-color':EDGE,'line-opacity':0.85,'line-width':ew}},below);
  }
  for(const l of GEN){
    map.addSource(l,{type:'geojson',data:D.s[l],tolerance:0.3});
    map.addLayer({id:'f-'+l,type:'fill',source:l,maxzoom:DZ[l],layout:{visibility:'none'},paint:{'fill-color':'rgba(0,0,0,0)','fill-opacity':['interpolate',['linear'],['zoom'],8,0.82,13,0.62]}},below);
    map.addLayer({id:'e-'+l,type:'line',source:l,maxzoom:DZ[l],layout:{visibility:'none','line-join':'round'},paint:{'line-color':EDGE,'line-opacity':0.85,'line-width':['interpolate',['linear'],['zoom'],4,l==='sa2'?0.15:0.4,9,l==='sa2'?0.6:1,13,1.4]}},below);
    map.addSource('m-'+l,{type:'geojson',data:MID[l].fc,tolerance:0.25});
    map.addLayer({id:'mf-'+l,type:'fill',source:'m-'+l,minzoom:MZ,maxzoom:DZ[l],layout:{visibility:'none'},paint:{'fill-color':'rgba(0,0,0,0)','fill-opacity':['interpolate',['linear'],['zoom'],8,0.82,13,0.62]}},below);
    map.addLayer({id:'me-'+l,type:'line',source:'m-'+l,minzoom:MZ,maxzoom:DZ[l],layout:{visibility:'none','line-join':'round'},paint:{'line-color':EDGE,'line-opacity':0.85,'line-width':['interpolate',['linear'],['zoom'],4,l==='sa2'?0.15:0.4,9,l==='sa2'?0.6:1,13,1.4]}},below);
  }
  map.addSource('f1-sa1',{type:'geojson',data:FAR1.fc,tolerance:0.5});
  map.addLayer({id:'ff-sa1',type:'fill',source:'f1-sa1',minzoom:SF,maxzoom:SZ,layout:{visibility:'none'},paint:{'fill-color':'rgba(0,0,0,0)','fill-opacity':0.85}},below);
  map.addLayer({id:'fe-sa1',type:'line',source:'f1-sa1',minzoom:6.5,maxzoom:SZ,layout:{visibility:'none','line-join':'round'},paint:{'line-color':EDGE,'line-opacity':['interpolate',['linear'],['zoom'],6.5,0,8,0.6],'line-width':0.1}},below);
  map.addLayer({id:'fs-sa1',type:'line',source:'f1-sa1',minzoom:SF,maxzoom:SZ,filter:['==',['get','c'],''],layout:{visibility:'none','line-join':'round'},paint:{'line-color':SELC,'line-width':2}},below);
  map.addSource('m-sa1',{type:'geojson',data:MID.sa1.fc,tolerance:0.3});
  map.addLayer({id:'mf-sa1',type:'fill',source:'m-sa1',minzoom:SZ,maxzoom:DZ.sa1,layout:{visibility:'none'},paint:{'fill-color':'rgba(0,0,0,0)','fill-opacity':['interpolate',['linear'],['zoom'],8,0.82,13,0.62]}},below);
  map.addLayer({id:'me-sa1',type:'line',source:'m-sa1',minzoom:SZ,maxzoom:DZ.sa1,layout:{visibility:'none','line-join':'round'},paint:{'line-color':EDGE,'line-opacity':0.8,'line-width':['interpolate',['linear'],['zoom'],8,0.1,10,0.3,12,0.6]}},below);
  map.addLayer({id:'ms-sa1',type:'line',source:'m-sa1',minzoom:SZ,maxzoom:DZ.sa1,filter:['==',['get','c'],''],layout:{visibility:'none','line-join':'round'},paint:{'line-color':SELC,'line-width':2}},below);
  map.addLayer({id:'ste-line',type:'line',source:'ste',paint:{'line-color':'#566563','line-width':['interpolate',['linear'],['zoom'],4,0.9,10,1.8]}},below);
  for(const l of LAYS)map.addLayer({id:'ds-'+l,type:'line',source:'d-'+l,minzoom:DZ[l],filter:['==',['get','c'],''],layout:{visibility:'none','line-join':'round'},paint:{'line-color':SELC,'line-width':2}},below);
  for(const l of GEN)map.addLayer({id:'ms-'+l,type:'line',source:'m-'+l,minzoom:MZ,maxzoom:DZ[l],filter:['==',['get','c'],''],layout:{visibility:'none','line-join':'round'},paint:{'line-color':SELC,'line-width':2}},below);
  for(const l of GEN)map.addLayer({id:'s-'+l,type:'line',source:l,maxzoom:DZ[l],filter:['==',['get','c'],''],layout:{visibility:'none','line-join':'round'},paint:{'line-color':SELC,'line-width':2}},below);
  for(const l of LAYS)for(const k of ['s-','fs-','ms-','ds-']){const id=k+l,y=map.getLayer(id);if(!y)continue;const o={id:'h'+id,type:'line',source:y.source,filter:['==',['get','c'],''],layout:{visibility:'none','line-join':'round'},paint:{'line-color':'rgba(0,0,0,0)','line-width':0}};if(y.minzoom)o.minzoom=y.minzoom;if(y.maxzoom&&y.maxzoom<24)o.maxzoom=y.maxzoom;map.addLayer(o,id)}
  const tip=$('tip');
  for(const l of LAYS)for(const k of l==='sa1'?['ff-','mf-','df-']:['f-','mf-','df-']){
    map.on('click',k+l,e=>{if(pHit(e.point)||woHit(e.point))return;const f=e.features&&e.features[0];if(!f)return;if(mode==='catch')return;if(mode==='area'){const c=f.properties.c;apin(aunit(c)||{...f.properties,b:abox(f.properties)},e.lngLat);return}const u={...f.properties};if(typeof u.b==='string')u.b=JSON.parse(u.b);if(!u.b){const w=lay==='sa1'?null:(NAME[lay]||{})[u.c];u.b=w&&w.b||gbox(f.geometry)}lpin(u,e.lngLat)});
    map.on('mousemove',k+l,e=>{if(mode==='catch'&&C.build)return;if(mode==='catch'){const hp=map.getLayer('ccirc-p')?map.queryRenderedFeatures([[e.point.x-6,e.point.y-6],[e.point.x+6,e.point.y+6]],{layers:['ccirc-p']}).filter(f=>f.properties.n):[];if(hp.length){const t=$('tip');t.textContent=hp[0].properties.n+(C.hs?' · tap to build its catchment':'');t.style.display='block';t.style.left=e.point.x+12+'px';t.style.top=e.point.y+12+'px';map.getCanvas().style.cursor='pointer';return}}if(mode==='catch'&&HSHADE){htip(e);return}const f=e.features&&e.features[0];if(!f)return;const s=f.properties,[n,p,nw]=val(s.c,L.g);map.getCanvas().style.cursor='pointer';tip.style.display='block';tip.style.left=(e.originalEvent.clientX+14)+'px';tip.style.top=(e.originalEvent.clientY+14)+'px';{const u=s.n?s:(lay==='sa1'?unit1(s.c):(NAME[lay]||{})[s.c])||{};tip.textContent=(u.n||'')+(s.e?' (estimate)':'');if(!u.n)tip.style.display='none'}});
    map.on('mouseleave',k+l,()=>{map.getCanvas().style.cursor='';tip.style.display='none'});
  }
}

// Campaign places: community language schools (Victoria) and settlement services (Australia).
const PL={d:null,on:{sch:false,svc:false,eng:false,gp:false,hosp:false,cc:false},all:false,pop:null,ld:null};
const PCOL={sch:'#005C5D',svc:'#b4561f',eng:'#6b4e8f',gp:'#a2364f',hosp:'#1f5fa8',cc:'#c99a06'};
const GPL=['Punjabi'],gpHas=r=>GPL.includes(L.n)&&r.d&&r.d.some(x=>x.l.includes(L.n));
function pfc(k){if(!PL.d)return{type:'FeatureCollection',features:[]};const ls=PL.d[k],out=[];
  for(let i=0;i<ls.length;i++){const r=ls[i];if(k==='sch'&&!PL.all&&!r.l.includes(L.n))continue;if(k==='gp'&&!gpHas(r))continue;out.push({type:'Feature',properties:{k,i},geometry:{type:'Point',coordinates:[r.p[1],r.p[0]]}})}
  return{type:'FeatureCollection',features:out}}
function pnote(){const n=$('pnote');if(!PL.on.sch||!PL.d){n.hidden=true;return}
  const c=PL.d.sch.filter(r=>r.l.includes(L.n)),sc=new Set(c.map(r=>r.n)).size;
  n.hidden=false;n.textContent='';
  const t=document.createElement('span');t.textContent=PL.all?`All ${PL.d.sch.length} campuses, every language.`:c.length?`${sc} ${sc===1?'school teaches':'schools teach'} ${L.n} at ${c.length} ${c.length===1?'campus':'campuses'} in Victoria.`:`No accredited school in Victoria teaches ${L.n}.`;n.appendChild(t);
  const lb=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=PL.all;cb.onchange=()=>{PL.all=cb.checked;pupd()};lb.appendChild(cb);lb.appendChild(document.createTextNode('Show schools for every language'));n.appendChild(lb)}
function pupd(){if(!PL.d||!map.getSource('pl-sch'))return;map.getSource('pl-sch').setData(pfc('sch'));if(map.getSource('pl-gp'))map.getSource('pl-gp').setData(pfc('gp'));pnote();if(PL.pop)PL.pop.remove()}
function pload(){if(PL.d)return Promise.resolve(PL.d);PL.ld=PL.ld||(async()=>{const [a,b,c,e,f]=await Promise.all([getJSON('data/campaign/places.json'),getJSON('data/campaign/amep.json').catch(()=>({eng:[]})),getJSON('data/campaign/gp.json').catch(()=>({gp:[]})),getJSON('data/campaign/hosp.json').catch(()=>({hosp:[]})),getJSON('data/campaign/cc.json').catch(()=>({cc:[]}))]);a.eng=b.eng;a.gp=c.gp||[];a.hosp=e.hosp||[];a.cc=f.cc||[];PL.d=a;
  for(const k of ['hosp','cc','eng','svc','gp','sch']){if(map.getSource('pl-'+k))continue;map.addSource('pl-'+k,{type:'geojson',data:pfc(k)});
    map.addLayer({id:'pl-'+k,type:'circle',source:'pl-'+k,layout:{visibility:'none'},paint:{'circle-color':PCOL[k],'circle-radius':['interpolate',['linear'],['zoom'],4,3.5,10,6,14,8],'circle-stroke-color':'#ffffff','circle-stroke-width':['interpolate',['linear'],['zoom'],4,1,10,2]}});
    map.on('mouseenter','pl-'+k,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave','pl-'+k,()=>map.getCanvas().style.cursor='');
    map.on('click','pl-'+k,e=>{if(mode==='catch'&&k==='hosp')return;e.preventDefault();const f=e.features&&e.features[0];if(!f)return;ppop(f.properties.k,+f.properties.i)})}
  return a})().catch(e=>{PL.ld=null;PL.d=null;throw e});return PL.ld}
function pHit(pt){const ids=['pl-sch','pl-svc','pl-eng','pl-gp','pl-hosp','pl-cc'].filter(i=>map.getLayer(i)&&map.getLayoutProperty(i,'visibility')==='visible');return ids.length&&map.queryRenderedFeatures(pt,{layers:ids}).length>0}
function safeUrl(u){try{const x=new URL(u);return x.protocol==='https:'||x.protocol==='http:'?x.href:null}catch(e){return null}}
function ppop(k,i){const ls=PL.d[k],r0=ls[i];if(!r0)return;const ll=[r0.p[1],r0.p[0]],el=document.createElement('div'),at=ls.filter(r=>r.p[0]===r0.p[0]&&r.p[1]===r0.p[1]).filter(r=>k!=='sch'||PL.all||r.l.includes(L.n)).filter(r=>k!=='gp'||gpHas(r));
  const kk=document.createElement('div');kk.className='pk';kk.textContent=k==='cc'?'Ethnic communities council':k==='hosp'?(r0.pr?'Private hospital':'Public hospital'):k==='gp'?'GP clinic':k==='sch'?'Community language school':k==='eng'?'English classes for migrants (AMEP)':'Settlement service';el.appendChild(kk);
  for(const r of at.slice(0,8)){const d=document.createElement('div');d.className='pr';const b=document.createElement('b');b.textContent=r.n;d.appendChild(b);
    if(k==='sch'){const l=document.createElement('div');l.className='pl';l.textContent=r.lt+(r.c?' · '+r.c+' campus':'');d.appendChild(l)}
    if(k==='eng'&&r.v){const l=document.createElement('div');l.className='pl';l.textContent=r.v;d.appendChild(l)}
    if(k==='gp'){const l=document.createElement('div');l.className='pl';l.textContent=r.d.filter(x=>x.l.includes(L.n)).map(x=>x.n).join(', ')+' '+(r.d.filter(x=>x.l.includes(L.n)).length===1?'speaks ':'speak ')+L.n;d.appendChild(l)}
    if(r.a){const a=document.createElement('div');a.textContent=r.a;d.appendChild(a)}
    if(k==='gp'){if(r.ph){const ph=document.createElement('div');ph.textContent=r.ph;d.appendChild(ph)}const u=safeUrl(r.w);if(u){const w=document.createElement('a');w.href=u;w.target='_blank';w.rel='noopener noreferrer';w.textContent=new URL(u).hostname.replace(/^www\./,'');d.appendChild(w)}}
    if(k==='eng'&&r.ph){const ph=document.createElement('div');ph.textContent=r.ph;d.appendChild(ph)}
    if(k==='svc'){if(r.ar){const w=document.createElement('div');w.textContent='Works in: '+r.ar;d.appendChild(w)}if(r.ph){const ph=document.createElement('div');ph.textContent=r.ph;d.appendChild(ph)}
      const u=safeUrl(r.w);if(u){const w=document.createElement('a');w.href=u;w.target='_blank';w.rel='noopener noreferrer';w.textContent=new URL(u).hostname.replace(/^www\./,'');d.appendChild(w)}}
    el.appendChild(d)}
  if(PL.pop)PL.pop.remove();PL.pop=new maplibregl.Popup({closeButton:true,offset:10,className:'ppop',maxWidth:'280px'}).setLngLat(ll).setDOMContent(el).addTo(map)}
document.querySelectorAll('#places button[data-p]').forEach(b=>b.onclick=async()=>{const k=b.dataset.p,on=!PL.on[k];
  try{await pload()}catch(e){$('pnote').hidden=false;$('pnote').textContent='The places could not load. Please try again.';return}
  PL.on[k]=on;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);map.setLayoutProperty('pl-'+k,'visibility',on?'visible':'none');if(!on&&PL.pop)PL.pop.remove();pupd()});
// Whole states and territories: the state outlines, with each one's suburbs added up.
function stFC(d){return {type:'FeatureCollection',features:d.ste.features.filter(f=>/^[1-9]$/.test(String(f.properties.c))).map(f=>({type:'Feature',geometry:f.geometry,properties:{c:'STE'+f.properties.c,n:f.properties.n,s:f.properties.s,b:f.properties.b,e:'Adds up the state\'s suburbs'}}))}}
function stRows(d){const g=d.gsa2,rows={},ma={};for(const [c,r] of Object.entries(g.rows)){const k='STE'+c[0],t=rows[k]=rows[k]||new Array(r.length).fill(0);r.forEach((v,i)=>{if(i!==2)t[i]+=v||0});ma[k]=(ma[k]||0)+(r[2]||0)*(r[0]||0)}for(const k in rows)rows[k][2]=rows[k][0]?Math.round(ma[k]/rows[k][0]):0;return {cols:g.cols,langs:g.langs,rows}}
const wardP=YEAR===2021?Promise.all([getJSON('data/ward.geojson'),getJSON('data/g13_ward.json')]).catch(()=>null):Promise.resolve(null);
const sa4P=YEAR===2021?Promise.all([getJSON('data/sa4.geojson'),getJSON('data/g13_sa4.json')]).catch(()=>null):Promise.resolve(null);
const sedXP=YEAR===2021?Promise.all([getJSON('data/sed_b.geojson'),getJSON('data/sed_c.geojson')]).catch(()=>null):Promise.resolve(null);
const suaP=YEAR===2021?Promise.all([getJSON('data/sua.geojson'),getJSON('data/g13_sua.json')]).catch(()=>null):Promise.resolve(null);
const vlcP=YEAR===2021?Promise.all([getJSON('data/vlc.geojson'),getJSON('data/g13_vlc.json')]).catch(()=>null):Promise.resolve(null);
const dataP=loadAll({sa2:DP+'sa2.geojson',lga:DP+'lga.geojson',ced:DP+'ced.geojson',sed:DP+'sed.geojson',gsed:DP+'g13_sed.json',ste:DP+'ste.geojson',gsa2:DP+'g13_sa2.json',glga:DP+'g13_lga.json',gced:DP+'g13_ced.json',sup:'data/supply.json',age:'data/age/nat.json'},$('load'));
const mapP=new Promise(res=>map.on('load',res));
open(true);
Promise.all([dataP,mapP,wardP,vlcP,suaP,sa4P,sedXP]).then(([d,m0,wd,vd,ud,r4,sx])=>{
  if(sx)for(const x of sx)d.sed.features=d.sed.features.concat(x.features);
  // Council names before 2021 carry a type mark such as (C) or (S); the 2021 names don't, so drop it.
  if(YEAR!==2021)for(const f of d.lga.features)f.properties.n=String(f.properties.n).replace(/ \((?:C|S|A|M|T|B|R|RC|DC|AC|SC|CGC|RegC|Sh|IS)\)/g,'');
  D={s:{sa2:d.sa2,lga:d.lga,ced:d.ced,sed:d.sed,ste:d.ste,ward:wd?wd[0]:{type:'FeatureCollection',features:[]},vlc:vd?vd[0]:{type:'FeatureCollection',features:[]},st:stFC(d),sua:ud?ud[0]:{type:'FeatureCollection',features:[]},sa4:r4?r4[0]:{type:'FeatureCollection',features:[]}},g:{sa2:d.gsa2,lga:d.glga,ced:d.gced,sed:d.gsed,ward:wd?wd[1]:{cols:d.gsed.cols,langs:d.gsed.langs,rows:{}},vlc:vd?vd[1]:{cols:d.gsed.cols,langs:d.gsed.langs,rows:{}},st:stRows(d),sua:ud?ud[1]:{cols:d.gsed.cols,langs:d.gsed.langs,rows:{}},sa4:r4?r4[1]:{cols:d.gsed.cols,langs:d.gsed.langs,rows:{}}},sup:d.sup,age:YEAR===2021?d.age:null};
  if(wd)for(const f of wd[0].features){const p=f.properties,m=/^(.*) Ward, (.*)$/.exec(p.n||'');if(m&&m[1].toLowerCase().startsWith(m[2].toLowerCase())&&/Shire|City|Borough/.test(m[1])){p.n=m[2]+' (no wards)';p.e='Council with no wards, estimated from small areas'}}
  for(const [l,ok] of [['ward',wd&&wd[0].features.length],['vlc',vd&&vd[0].features.length],['sua',ud&&ud[0].features.length],['sa4',r4&&r4[0].features.length]]){const wb=document.querySelector(`#layers button[data-l="${l}"]`);if(wb&&!ok)wb.closest('.lay').hidden=true}
  lvsync();
  restyle();addData();ready=true;e4load();
  $('load').remove();chips();
  stateTotals();setLang(L);
  {const w=QS.get('lay');if(w&&w!=='sa2'&&LAYS.includes(w)){const b=document.querySelector(`#layers button[data-l="${w}"]`);if(b)b.click()}}
  if(QS.get('mode')==='area'||QS.get('mode')==='catch')setMode(QS.get('mode'));
  {const a=(QS.get('at')||'').split(',').map(Number);if(a.length===3&&a.every(Number.isFinite)&&Math.abs(a[0])<=180&&Math.abs(a[1])<=90)map.jumpTo({center:[a[0],a[1]],zoom:Math.min(15,Math.max(3,a[2]))})}
  map.on('moveend',()=>{detail();mid()});map.on('zoom',hint);detail();mid();
}).catch(err=>{$('load').textContent='The map could not load. Please refresh the page.';console.error(err)});

// Trial (20 Dec): the Areas switch floats along the bottom of the map, so the panel holds the languages. To undo, delete this block and the #areabar rules in style.css.
(()=>{const nav=$('layers');if(!nav)return;const lbl=nav.previousElementSibling,bar=document.createElement('div');bar.id='areabar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Areas');document.body.appendChild(bar);if(lbl&&lbl.classList.contains('lbl'))lbl.id='laylbl';nav._home=document.createComment('areas home');nav.parentNode.insertBefore(nav._home,nav);bar.appendChild(nav);
  const pos=()=>{const P=$('panel');bar.hidden=P.classList.contains('catchmode')||document.body.classList.contains('bdock')||document.body.classList.contains('bhide');if(bar.hidden)return;const p=P.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
    const lft=true;bar.classList.toggle('bleft',false);
    if(p.width>=vw-4){bar.style.left='50%';bar.style.bottom=(vh-Math.min(p.top,vh)+8)+'px';bar.style.maxWidth=(vw-12)+'px'}else{const right=p.left>0&&p.left<vw?p.left:vw;bar.style.bottom='16px';bar.style.maxWidth=Math.min(820,right-24)+'px';if(lft){bar.classList.add('bleft');bar.style.left='12px'}else bar.style.left=(right/2)+'px'}};
  bar._pos=pos;
  // The picked area's own figures sit in the bar as one line that opens to the full numbers.
  const fig=document.createElement('details');fig.id='areafig';fig.hidden=true;bar.insertBefore(fig,nav);
  const orig=aread;aread=function(){const r=orig.apply(this,arguments);try{figSync()}catch(e){}return r};
  function figSync(){fig.hidden=true;return;const R=$('read');if(mode!=='area'||!asel.length||AL.g){fig.hidden=true;fig.innerHTML='';pos();return}
    const h=R.querySelector('h2'),sub=h&&h.nextElementSibling&&h.nextElementSibling.matches('p.sub')?h.nextElementSibling:null,big=R.querySelector('.big'),rows=[...R.querySelectorAll(':scope > .row')];if(!h||!big){fig.hidden=true;return}
    const res=rows.find(x=>/Residents/.test(x.textContent)),nb=big.querySelector('b');const was=fig.open;
    fig.innerHTML=`<summary><b>${esc(h.textContent)}</b>${res?' · '+esc(res.querySelector('b').textContent)+' residents':''}${nb?' · '+esc(nb.textContent)+' speak another language':''}</summary>`;const body=document.createElement('div');body.className='afbody';
    if(sub)body.appendChild(sub);body.appendChild(big);rows.forEach(x=>body.appendChild(x));fig.appendChild(body);fig.open=was;h.remove();fig.hidden=false;pos()}
  fig.addEventListener('toggle',pos);
  new MutationObserver(pos).observe($('panel'),{attributes:true,attributeFilter:['class','style']});addEventListener('resize',pos);$('panel').addEventListener('transitionend',pos);pos()})();

// Map legend (21 Dec, layout D picked): a sentence at the bottom left says what the map shows; each underlined part opens a menu upward, from big kinds into smaller ones.
(()=>{const bar=$('areabar');if(!bar)return;const P=$('panel'),nav=$('layers');
  const hold=[nav,document.querySelector('.lblai.langonly'),$('who'),$('ashade'),document.querySelector('.lbl.areaonly'),$('kmet'),$('klbl'),$('key')].filter(Boolean);
  const ph=new Map();hold.forEach(n=>{if(n._home){ph.set(n,n._home);return}const c=document.createComment('legend home');n.parentNode.insertBefore(c,n);ph.set(n,c)});
  const mk=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e};
  const head=mk('div','bhead'),keyw=mk('div','bkey'),box=mk('div','bhold'),menu=mk('div','bmenu'),dim=mk('div','bdim');
  const apk=$('apick'),apHome=document.createComment('area finder home');if(apk)apk.parentNode.insertBefore(apHome,apk);
  const apBack=()=>{if(apk&&apk.parentNode!==apHome.parentNode)apHome.parentNode.insertBefore(apk,apHome)};
  menu.setAttribute('role','dialog');menu.hidden=true;dim.hidden=true;bar.classList.add('bv4');bar.append(head,keyw,box,menu);document.body.appendChild(dim);
  let away=null,dock=localStorage.getItem('langmap.dock')==='1';
  const dk=mk('button','bdockb','<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>');dk.type='button';dk.title='Put these in the side panel';dk.setAttribute('aria-label','Put these in the side panel');bar.prepend(dk);
  const fl=mk('button','bfloat','<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Float on the map');fl.type='button';
  const md=$('mode');if(md)md.after(fl);
  function setDock(d){dock=d;localStorage.setItem('langmap.dock',d?'1':'0');document.body.classList.toggle('bdock',d);closeM();sync();bar._pos&&bar._pos();if(typeof shSync==='function')shSync()}
  dk.onclick=()=>{setDock(true);if(!P.classList.contains('open'))open(true)};fl.onclick=()=>setDock(false);
  document.body.classList.toggle('bdock',dock);
  // The card can also be put away altogether; a small button at the bottom left brings it back.
  let hide=localStorage.getItem('langmap.bhide')==='1';
  const hd=mk('button','bhideb','<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>');hd.type='button';hd.title='Hide this';hd.setAttribute('aria-label','Hide this');bar.prepend(hd);
  const sh=mk('button','bshow','<svg viewBox="0 0 14 10" width="14" height="10" aria-hidden="true"><rect x="0" y="2" width="4" height="6" rx="1" fill="#e9cf9b"/><rect x="5" y="2" width="4" height="6" rx="1" fill="#c98a3e"/><rect x="10" y="2" width="4" height="6" rx="1" fill="#7a4519"/></svg>Show the map key');sh.type='button';document.body.appendChild(sh);
  const shSync=()=>{sh.hidden=!(hide&&!dock&&!P.classList.contains('catchmode'))};
  function setHide(h){hide=h;localStorage.setItem('langmap.bhide',h?'1':'0');document.body.classList.toggle('bhide',h);closeM();shSync();bar._pos&&bar._pos()}
  hd.onclick=()=>setHide(true);sh.onclick=()=>setHide(false);document.body.classList.toggle('bhide',hide);shSync();
  function place(){const on=!P.classList.contains('catchmode')&&!dock;document.body.classList.toggle('baron',on);if(on===away)return;away=on;
    if(on){hold.forEach(n=>(n.id==='key'||n.id==='klbl'?keyw:box).appendChild(n))}else{closeM();hold.forEach(n=>{const c=ph.get(n);c.parentNode.insertBefore(n,c)})}
    // With the card out, the panel opens on the search box; the area's name sits under it.
    {const t=$('title'),ld=$('lede'),pk=$('pick'),home=apk&&apk.previousSibling===apHome;if(t&&ld&&pk&&apHome.parentNode){if(on){t.before(apHome);if(home)apHome.after(apk);t.before(pk)}else{ld.after(pk);ld.after(apHome);if(home)apHome.after(apk)}}}}
  const $$=s=>[...document.querySelectorAll(s)],tx=b=>b.textContent.trim();
  const engOn=()=>$$('#who input[data-e]').filter(c=>c.checked).map(c=>c.dataset.e).join();
  function setEng(want){const W=new Set(want);const bs=$$('#who input[data-e]');bs.forEach(c=>{if(W.has(c.dataset.e)&&!c.checked)c.click()});bs.forEach(c=>{if(!W.has(c.dataset.e)&&c.checked)c.click()})}
  const EP={'na,nw,w,vw':'at any English level','na,nw':'with little English','w,vw':'with good English',na:'with no English',nw:'with English not well',w:'with English well',vw:'with English very well'};
  const NOUN={States:'state',Regions:'region',Cities:'city or town',Suburbs:'suburb',Federal:'federal electorate','State lower':'state lower house seat','State upper':'upper house region',Councils:'council',Wards:'ward','Small areas':'small area'};
  // What each underlined part offers: rows, some of which open a smaller list.
  const M={
    areas:()=>({t:'Show the map by',rows:$$('#lvls button[data-g]').map(g=>{const ks=$$(`.lsub[data-g="${g.dataset.g}"] button[data-l]`);return{label:tx(g),hint:ks.map(tx).join(', '),on:g.classList.contains('on'),kids:()=>({t:tx(g),rows:ks.map(b=>({label:tx(b),on:b.classList.contains('on'),act:()=>{if(!g.classList.contains('on'))g.click();b.click()}}))})}})}),
    who:()=>{if(P.classList.contains('areamode'))return{t:'Speakers, by how well they speak English',rows:$$('#ashade button').map(b=>({label:tx(b),on:b.classList.contains('on'),act:()=>b.click()}))};
      const e=engOn(),r=(label,set,hint)=>({label,hint,on:e===set.join(),act:()=>setEng(set)});
      return{t:'Speakers, by how well they speak English',rows:[r('All','na,nw,w,vw'.split(','),'Everyone who speaks the language'),
        {label:'Little English',hint:'Not well, or not at all',on:['na,nw','na','nw'].includes(e),kids:()=>({t:'Little English',rows:[r('Both','na,nw'.split(','),'Not well, or not at all'),r('Not at all',['na']),r('Not well',['nw'])]})},
        {label:'Good English',hint:'Well, or very well',on:['w,vw','w','vw'].includes(e),kids:()=>({t:'Good English',rows:[r('Both','w,vw'.split(','),'Well, or very well'),r('Well',['w']),r('Very well',['vw'])]})}]}},
    place:()=>({t:'Place',apick:true,rows:[{label:'All of Australia',on:!asel.length,act:()=>{aclear();fly([112.5,-44,154,-10])}},...asel.map(u=>({label:u.n,hint:u.s||'',on:true,act:()=>afocus(u)}))]}),
    show:()=>({t:'Shade the map by',rows:$$('#kmet button').map(b=>({label:tx(b),on:b.classList.contains('on'),act:()=>b.click()}))}),
    year:()=>{const ys=$('ysel');return{t:'Census year',rows:[...ys.options].map(o=>({label:o.textContent,on:o.value===ys.value,act:()=>{ys.value=o.value;ys.dispatchEvent(new Event('change'))}}))}},
    lang:()=>({t:'Language',search:true,rows:[
      {label:'By part of the world',hint:'All '+LANGS.length+' languages',kids:()=>({t:'By part of the world',rows:BROAD.map(([k,t])=>{const ls=LANGS.filter(l=>broad(l)===k).sort((a,c)=>a.n.localeCompare(c.n));return ls.length?{label:t,hint:ls.length+' languages',kids:()=>({t,rows:ls.map(l=>({label:l.n,on:l===L,act:()=>pick(l)}))})}:null}).filter(Boolean)})},
      ...recent.map(n=>LANGS.find(l=>l.n===n)).filter(l=>l&&l!==L).slice(0,4).map(l=>({label:l.n,act:()=>pick(l,false)})),
      {label:'Hear '+L.n+' spoken',cls:'sur',act:()=>speak(L)},
      {label:'Surprise me',cls:'sur',act:()=>{const c=LANGS.filter(l=>l!==L&&l.h);pick(c[Math.floor(Math.random()*c.length)]);speak(L)}}]})};
  let stack=[],openK='';
  const tick='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // Rows that hold smaller ones open in place, indented, and close again on a second tap; one open at a time on each level.
  function drawM(){const m=stack[0];if(!m)return;
    menu.innerHTML=`<div class="mh"><b>${esc(m.t)}</b><button type="button" class="mx" aria-label="Close">&times;</button></div>${m.search?'<input class="mq" placeholder="Type a language" aria-label="Type a language" autocomplete="off" spellcheck="false">':''}<div class="mlist" role="list"></div>`;
    const list=menu.querySelector('.mlist');
    if(m.apick&&apk){menu.insertBefore(apk,list);const q2=$('aq');if(q2&&matchMedia('(hover:hover)').matches)q2.focus()}
    const row=(r,d)=>{const b=document.createElement('button');b.type='button';b.className='mrow'+(r.on?' on':'')+(r.cls?' '+r.cls:'')+(r.kids?' mpar':'');
      b.innerHTML=`<span class="ml"><span>${esc(r.label)}</span>${r.hint?`<small>${esc(r.hint)}</small>`:''}</span>${r.kids?'<span class="mgo" aria-hidden="true"><svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>':r.on?tick:''}`;
      if(!r.kids){b.onclick=()=>{closeM();r.act()};return b}
      const wrap=document.createElement('div'),sub=document.createElement('div');sub.className='msub';sub.hidden=true;b.setAttribute('aria-expanded','false');wrap.append(b,sub);
      const tog=o=>{if(o&&!sub.childElementCount)r.kids().rows.forEach(k=>sub.appendChild(row(k,d+1)));sub.hidden=!o;b.setAttribute('aria-expanded',o);b.classList.toggle('open',o)};
      b.onclick=()=>{const o=sub.hidden;if(o)[...wrap.parentNode.children].forEach(w=>{if(w!==wrap&&w._tog)w._tog(false)});tog(o);if(o)requestAnimationFrame(()=>b.scrollIntoView({block:'nearest'}))};wrap._tog=tog;if(r.on)tog(true);return wrap};
    const fill=rs=>{list.innerHTML='';rs.forEach(r=>list.appendChild(row(r,0)))};
    let cur=m.rows;fill(cur);
    const q=menu.querySelector('.mq');if(q){q.oninput=()=>{const s=q.value.trim();cur=s?matches(s).map(l=>({label:l.n,hint:BROAD.find(b=>b[0]===broad(l))[1],on:l===L,act:()=>pick(l)})):m.rows;if(cur.length)fill(cur);else list.innerHTML='<p class="mnone">No language matches. Try By part of the world.</p>'};
      q.onkeydown=e=>{if(e.key==='Enter'&&q.value.trim()&&cur[0]&&!cur[0].kids){closeM();cur[0].act()}};if(matchMedia('(hover:hover)').matches)q.focus()}
    menu.querySelector('.mx').onclick=closeM;
    fitM()}
  function fitM(){if(menu.hidden)return;const sheet=P.getBoundingClientRect().width>=innerWidth-4;menu.classList.toggle('sheet',sheet);dim.hidden=!sheet;const home=sheet?document.body:bar;if(menu.parentNode!==home)home.appendChild(menu);
    const l=menu.querySelector('.mlist');if(!l)return;l.style.maxHeight='';
    if(sheet)l.style.maxHeight=Math.round(innerHeight*0.62)+'px';else{const room=bar.getBoundingClientRect().top-8-56-(l.getBoundingClientRect().top-menu.getBoundingClientRect().top)-12;l.style.maxHeight=Math.max(140,room)+'px'}}
  function openM(k){if(openK===k){closeM();return}openK=k;stack=[M[k]()];menu.hidden=false;drawM();sig='';render()}
  function closeM(){if(!openK)return;apBack();openK='';stack=[];menu.hidden=true;dim.hidden=true;menu.innerHTML='';sig='';render()}
  head.addEventListener('click',e=>{const b=e.target.closest('[data-o]');if(b)openM(b.dataset.o)});
  document.addEventListener('click',e=>{if(openK&&!bar.contains(e.target)&&!menu.contains(e.target)&&!e.target.closest('#ainfo'))closeM()},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeM()});addEventListener('resize',()=>setTimeout(fitM,50));
  let sig='';
  // The card reads as a row of chips, each an icon and a word or two; each chip opens its menu.
  const IC={
    lang:'<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M2 2.5h10v6.5H6.2L3.2 11.5V9H2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    areas:'<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M2 4.2 6.2 2l5.8 2.3-1 6.6-5.6 1.3L2 9.6z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-dasharray="2.2 1.4"/></svg>',
    place:'<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M7 1.6A3.6 3.6 0 0 0 3.4 5.2C3.4 8 7 12.4 7 12.4s3.6-4.4 3.6-7.2A3.6 3.6 0 0 0 7 1.6z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="7" cy="5.2" r="1.3" fill="currentColor"/></svg>',
    year:'<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><rect x="2" y="3" width="10" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2 6h10M5 1.6v2.4M9 1.6v2.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'};
  const bars=n=>`<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">${[3,5,7,9].map((h,i)=>`<rect x="${1+i*3.3}" y="${12-h}" width="2.3" height="${h}" rx=".6" fill="currentColor" opacity="${i<n?1:.25}"/>`).join('')}</svg>`;
  const ESH={'na,nw,w,vw':['Any English',4],'na,nw':['Little English',1],'w,vw':['Good English',3],na:['No English',0],nw:['English not well',1],w:['English well',3],vw:['English very well',4]};
  const PLN={States:'States',Regions:'Regions',Cities:'Cities and towns',Suburbs:'Suburbs',Federal:'Federal seats','State lower':'State lower seats','State upper':'Upper house regions',Councils:'Councils',Wards:'Wards','Small areas':'Small areas'};
  const met=mk('div','bmet');met.setAttribute('role','group');met.setAttribute('aria-label','Shade by count or share');keyw.prepend(met);
  function render(){const am=P.classList.contains('areamode'),area=tx(document.querySelector('#layers button[data-l].on')||{textContent:'Areas'});
    const es=am?({all:['Any English',4],nw:['Little English',1],hi:['Good English',3]}[(document.querySelector('#ashade button.on')||{dataset:{}}).dataset.s]||['Any English',4]):(ESH[engOn()]||['Some English levels',2]);
    const mb=$$('#kmet button'),shw=tx(document.querySelector('#kmet button.on')||{textContent:'Number of people'}),yr=$('ysel').value,ln=am?'All other languages':L.n,pl=asel.length===1?asel[0].n:asel.length?asel.length+' areas':'Australia',s=[openK,area,es[0],shw,yr,am,ln,pl].join('|');if(s===sig)return;sig=s;
    const c=(k,icon,t)=>`<button type="button" class="phr bchip${openK===k?' on':''}" data-o="${k}" aria-expanded="${openK===k}" aria-haspopup="dialog">${icon}<span>${esc(t)}</span><svg class="bcar" viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    head.innerHTML=`<div class="bchips">${am?`<span class="bchip bfix">${IC.lang}<span>${esc(ln)}</span></span>`:c('lang',IC.lang,ln)}${c('who',bars(es[1]),es[0])}${c('areas',IC.areas,PLN[area]||area)}${am?c('place',IC.place,pl):''}${c('year',IC.year,yr)}</div>`;
    met.innerHTML=mb.map((b,i)=>`<button type="button" data-i="${i}" class="${b.classList.contains('on')?'on':''}" aria-pressed="${b.classList.contains('on')}" title="${esc(tx(b))}">${i===0?'123':'%'}</button>`).join('');
    met.querySelectorAll('button').forEach(x=>x.onclick=()=>{const b=mb[+x.dataset.i];if(b)b.click()});
    bar._pos&&bar._pos()}
  const sync=()=>{place();shSync();bar.classList.toggle('areamode',P.classList.contains('areamode'));sig='';render();fitM()};
  new MutationObserver(sync).observe(P,{attributes:true,attributeFilter:['class']});
  new MutationObserver(()=>render()).observe(bar,{subtree:true,childList:true,attributes:true,attributeFilter:['class'],characterData:true});
  if($('afind'))$('afind').addEventListener('click',()=>setTimeout(closeM,0));
  new MutationObserver(()=>{if(openK==='place')closeM();sig='';render()}).observe($('title'),{childList:true,characterData:true,subtree:true});
  sync()})();
// The places switches live in the Services tab when it is showing, and in the panel otherwise.
const PLB=document.getElementById('plbox');
function placePl(){plHome();const g=i=>document.getElementById(i),b=PLB;if(!b)return;const slot=g('plslot'),home=g('plhome');const to=slot||home;if(to&&b.parentNode!==to)to.appendChild(b);b.classList.toggle('insvc',!!slot)}
new MutationObserver(placePl).observe(document.getElementById('read'),{childList:true,subtree:true});placePl();

document.querySelectorAll('#kmet button').forEach(b=>b.onclick=()=>{metric=b.dataset.m;document.querySelectorAll('#kmet button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});if(mode!=='lang')astats();else stats();key();paint();if(mode==='catch')cread()});
})();
