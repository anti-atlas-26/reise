'use strict';
{
const VERSION='1.1';
const $=s=>document.querySelector(s);
/* Elemente immer über Text bauen, nie über HTML aus Daten */
const h=(tag,att,...kinder)=>{const e=document.createElement(tag);for(const k in att||{}){const v=att[k];if(v===false||v==null)continue;if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='wert')e.value=v;else if(k==='an')e.checked=v;else e.setAttribute(k,v===true?'':v)}for(const c of kinder.flat())if(c!=null&&c!==false)e.append(c);return e};
const svg=(tag,att,...k)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const a in att)e.setAttribute(a,att[a]);e.append(...k);return e};
const komma=(n,s=1)=>n.toFixed(s).replace('.',',');

/* ---------- Speicher ---------- */
let speicherOk=true;
const lies=(k,sonst)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):sonst}catch(e){return sonst}};
const schreib=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));speicherOk=true}catch(e){speicherOk=false}return speicherOk};
/* Fehlende Teile einer Reisedatei auffüllen, damit jede Reise funktioniert */
const ergaenze=d=>{if(!d)return d;for(const k of ['fluege','unterkuenfte','touren','vorbereitung','packliste','notruf','vertretungen','infos','notfallschritte'])if(!Array.isArray(d[k]))d[k]=[];d.zeitversatz=d.zeitversatz||0;d.touren.forEach(t=>{t.wp=t.wp||[];t.orte=t.orte||[];t.hinweise=t.hinweise||[]});d.tage.forEach(t=>{t.ablauf=t.ablauf||[];t.fahrten=t.fahrten||[]});return d};
const kennung=d=>d.titel+'|'+d.tage[0].datum;
let R=ergaenze(lies('reise',null));
const leer={haken:{},eigene:{pack:[],vorb:[]},notizen:{},kontakte:[],tel:{},fix:null,wetter:null,verbrauch:[]};
let L=Object.assign({},leer,lies('lokal',{}));
const sichern=()=>schreib('lokal',L);
if(!R&&window.VORSCHAU)R=ergaenze(window.VORSCHAU);

/* ---------- Ortszeit am Reiseziel ---------- */
const jetzt=()=>new Date(Date.now()+((R&&R.zeitversatz)||0)*36e5);
const heuteIso=()=>jetzt().toISOString().slice(0,10);
const uhr=ms=>new Date(ms+((R&&R.zeitversatz)||0)*36e5).toISOString().slice(11,16);
const WT=['So','Mo','Di','Mi','Do','Fr','Sa'];
const datum=iso=>{const d=new Date(iso+'T12:00:00Z');return WT[d.getUTCDay()]+' '+d.getUTCDate()+'.'+(d.getUTCMonth()+1)+'.'};
const tageBis=iso=>Math.round((Date.parse(iso)-Date.parse(heuteIso()))/864e5);
const vor=ms=>{const m=Math.round((Date.now()-ms)/6e4);return m<1?'gerade eben':m<60?`vor ${m} min`:m<1440?`vor ${Math.floor(m/60)} h ${m%60} min`:`vor ${Math.floor(m/1440)} Tagen`};
/* Sonnenauf- und -untergang, Näherung auf wenige Minuten */
const sonne=(iso,lat,lng)=>{const r=Math.PI/180,d=Date.parse(iso+'T12:00:00Z')/864e5-10957.5,g=(357.529+.98560028*d)*r,q=280.459+.98564736*d,l=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*r,e=23.439*r,dek=Math.asin(Math.sin(e)*Math.sin(l));
 let ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/r,zg=((q-ra)%360+540)%360-180;const mittag=12-lng/15-zg/15,w=Math.acos((Math.sin(-.833*r)-Math.sin(lat*r)*Math.sin(dek))/(Math.cos(lat*r)*Math.cos(dek)))/r/15;
 const f=x=>{const m=Math.round((x+((R&&R.zeitversatz)||0))*60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};return [f(mittag-w),f(mittag+w)]};

/* ---------- Geometrie ---------- */
const rad=Math.PI/180;
const abstand=(a,b)=>Math.hypot((b[1]-a[1])*rad*Math.cos((a[0]+b[0])/2*rad),(b[0]-a[0])*rad)*6371000;
const richtung=(a,b)=>['nördlich','nordöstlich','östlich','südöstlich','südlich','südwestlich','westlich','nordwestlich'][Math.round(((Math.atan2((b[1]-a[1])*Math.cos(a[0]*rad),b[0]-a[0])/rad)+360)%360/45)%8];
const puffer={};
const linie=t=>{if(puffer[t.id])return puffer[t.id];let a=0,b=0;const p=[],k=[0];for(let i=0;i<t.strecke.length;i+=2){a+=t.strecke[i];b+=t.strecke[i+1];p.push([a/1e5,b/1e5])}for(let i=1;i<p.length;i++)k.push(k[i-1]+abstand(p[i-1],p[i]));const f=t.m/k[k.length-1];return puffer[t.id]={p,k:k.map(x=>x*f)}};
const punktBei=(t,m)=>{const {p,k}=linie(t);let i=1;while(i<k.length-1&&k[i]<m)i++;const f=Math.max(0,Math.min(1,(m-k[i-1])/((k[i]-k[i-1])||1)));return [p[i-1][0]+(p[i][0]-p[i-1][0])*f,p[i-1][1]+(p[i][1]-p[i-1][1])*f]};
/* nächster Punkt der Strecke; bei Hin- und Rückweg mehrere mögliche Kilometer */
const aufStrecke=(t,o)=>{const {p,k}=linie(t),c=Math.cos(o[0]*rad),tr=[];for(let i=1;i<p.length;i++){const ax=(p[i-1][1]-o[1])*c,ay=p[i-1][0]-o[0],dx=(p[i][1]-p[i-1][1])*c,dy=p[i][0]-p[i-1][0],q=dx*dx+dy*dy;let u=q?-(ax*dx+ay*dy)/q:0;u=Math.max(0,Math.min(1,u));tr.push({m:Math.hypot(ax+u*dx,ay+u*dy)*rad*6371000,k:k[i-1]+(k[i]-k[i-1])*u,o:[p[i-1][0]+(p[i][0]-p[i-1][0])*u,p[i-1][1]+(p[i][1]-p[i-1][1])*u]})}
 tr.sort((a,b)=>a.m-b.m);const b=tr[0],z=tr.find(x=>Math.abs(x.k-b.k)>400&&x.m<b.m+25&&!(b.k<200&&x.k>t.m-200)&&!(x.k<200&&b.k>t.m-200));return {m:b.m,k:b.k,o:b.o,zweit:z?z.k:null}};
const meter=m=>m<950?Math.round(m/10)*10+' m':komma(m/1000)+' km';

/* ---------- Zeichnungen ---------- */
const flaeche=(a,b,H)=>{const mi=Math.min(...a),ma=Math.max(...a),sp=Math.max(ma-mi,60);return 'M0 '+H+a.map((v,i)=>'L'+(i/(a.length-1)*b).toFixed(1)+' '+(H-6-(v-mi)/sp*(H-12)).toFixed(1)).join('')+'L'+b+' '+H+'Z'};
const silhouette=(a,b,H,kl)=>svg('svg',{viewBox:`0 0 ${b} ${H}`,preserveAspectRatio:'none','aria-hidden':'true',class:kl||''},svg('path',{d:flaeche(a,b,H)}));
const profil=(t,mark)=>{const a=t.hoehe,mi=Math.min(...a),ma=Math.max(...a),sp=Math.max(ma-mi,40),B=360,H=150,x=i=>46+i/100*(B-56),y=v=>H-26-(v-mi)/sp*(H-52);
 const aus=h('p',{class:'leise','aria-live':'polite'},'Tippe ins Profil für die Höhe an einer Stelle.');
 const s=svg('svg',{viewBox:`0 0 ${B} ${H}`,class:'profil',role:'img','aria-label':`Höhenprofil von ${mi} bis ${ma} Metern`});
 for(const v of [mi,ma]){s.append(svg('line',{x1:46,x2:B-10,y1:y(v),y2:y(v),class:'g'}));const x1=svg('text',{x:0,y:y(v)+5});x1.textContent=v+' m';s.append(x1)}
 s.append(svg('path',{class:'f',d:`M46 ${H-22}`+a.map((v,i)=>`L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')+`L${B-10} ${H-22}Z`}));
 const n=t.m>12000?4:2;for(let k=0;k*1000<=t.m-n*400;k+=n){const e=svg('text',{x:x(k*1e5/t.m),y:H-4});e.textContent=k?k+' km':'0';s.append(e)}
 const st=svg('line',{class:'m',y1:8,y2:H-22,x1:-9,x2:-9});s.append(st);const setz=i=>{st.setAttribute('x1',x(i));st.setAttribute('x2',x(i))};if(mark!=null)setz(mark/t.m*100);
 s.addEventListener('pointerdown',e=>{const r=s.getBoundingClientRect(),i=Math.max(0,Math.min(100,Math.round(((e.clientX-r.left)/r.width*B-46)/(B-56)*100)));setz(i);aus.textContent=`Bei ${komma(i*t.m/1e5)} km: ${a[i]} m Höhe.`});return h('div',{},s,aus)};
const farbe=n=>{const e=h('i',{style:`color:var(${n})`});document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c};
let kartenNeu=null;
const karte=(t,fix)=>{const c=h('canvas',{role:'img','aria-label':'Streckenverlauf '+t.name}),{p}=linie(t),co=Math.cos(p[0][0]*rad);
 const X=o=>o[1]*co*111195,Y=o=>-o[0]*111195,alle=p.map(o=>[X(o),Y(o)]);let bx0=Math.min(...alle.map(a=>a[0])),bx1=Math.max(...alle.map(a=>a[0])),by0=Math.min(...alle.map(a=>a[1])),by1=Math.max(...alle.map(a=>a[1]));
 let mx,my,z=0;const ganz=()=>{mx=(bx0+bx1)/2;my=(by0+by1)/2;z=Math.min((c.clientWidth-70)/(bx1-bx0||1),(c.clientHeight-70)/(by1-by0||1))};
 const mal=()=>{const W=c.clientWidth,H=c.clientHeight;if(!W)return;if(!z)ganz();const d=Math.min(devicePixelRatio||1,3);c.width=W*d;c.height=H*d;const g=c.getContext('2d');g.scale(d,d);const P=(x,y)=>[(x-mx)*z+W/2,(y-my)*z+H/2],Q=o=>P(X(o),Y(o)),blau=farbe('--blau'),ink=farbe('--ink'),bg=farbe('--bg'),berg=farbe('--berg');
  g.lineJoin=g.lineCap='round';const zug=(b,f)=>{g.beginPath();alle.forEach((a,i)=>g[i?'lineTo':'moveTo'](...P(...a)));g.lineWidth=b;g.strokeStyle=f;g.stroke()};zug(9,bg);zug(5,blau);
  g.font='bold 13px Calibri,Roboto,Arial';g.textAlign='center';g.textBaseline='middle';
  const schild=(o,tx,f,sf,r=11)=>{const [x,y]=Q(o);g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=f;g.fill();g.lineWidth=2;g.strokeStyle=bg;g.stroke();g.fillStyle=sf;g.fillText(tx,x,y+1)};
  const marken=[p[0],...t.wp.map(w=>punktBei(t,w[1]*1000))].map(Q);const sch=z*1000>70?1:z*1000>30?2:5;for(let k=sch;k*1000<t.m-300;k+=sch){const o=punktBei(t,k*1000),[x,y]=Q(o);g.beginPath();g.arc(x,y,4,0,7);g.fillStyle=bg;g.fill();g.lineWidth=2;g.strokeStyle=blau;g.stroke();if(marken.some(q=>Math.abs(q[0]-x)<36&&Math.abs(q[1]-y+14)<24))continue;g.lineWidth=4;g.strokeStyle=bg;g.strokeText(k+' km',x,y-14);g.fillStyle=ink;g.fillText(k+' km',x,y-14)}
  t.wp.forEach((w,i)=>schild(punktBei(t,w[1]*1000),String(i+1),berg,'#171a24'));schild(p[0],'S',ink,bg,13);
  if(fix){const [x,y]=Q([fix.lat,fix.lng]);g.beginPath();g.arc(x,y,Math.max(9,fix.g*z),0,7);g.fillStyle='#ff5a1f33';g.fill();g.beginPath();g.arc(x,y,8,0,7);g.fillStyle='#ff5a1f';g.fill();g.lineWidth=3;g.strokeStyle='#fff';g.stroke()}
  const m=[50,100,200,500,1000,2000,5000].filter(v=>v*z<W/3).pop()||50;g.fillStyle=ink;g.fillRect(12,H-16,m*z,3);g.textAlign='left';g.fillText(m<1000?m+' m':m/1000+' km',12,H-27);g.textAlign='center';g.fillText('N',24,18);g.beginPath();g.moveTo(24,26);g.lineTo(18,40);g.lineTo(30,40);g.fill()};
 const zoom=f=>{z=Math.max(.002,Math.min(3,z*f));mal()};const fin=new Map();let wa=0;
 c.addEventListener('pointerdown',e=>{try{c.setPointerCapture(e.pointerId)}catch(x){}fin.set(e.pointerId,[e.clientX,e.clientY]);wa=0});
 c.addEventListener('pointermove',e=>{const a=fin.get(e.pointerId);if(!a)return;const n=[e.clientX,e.clientY];if(fin.size===1){mx-=(n[0]-a[0])/z;my-=(n[1]-a[1])/z}fin.set(e.pointerId,n);if(fin.size===2){const [u,v]=[...fin.values()],w=Math.hypot(u[0]-v[0],u[1]-v[1]);if(wa)z=Math.max(.002,Math.min(3,z*w/wa));wa=w}mal()});
 for(const n of ['pointerup','pointercancel'])c.addEventListener(n,e=>{fin.delete(e.pointerId);wa=0});
 kartenNeu=mal;requestAnimationFrame(mal);
 return h('div',{class:'karte'},c,h('div',{class:'zoom'},h('button',{type:'button','aria-label':'Vergrößern',onclick:()=>zoom(1.6)},'+'),h('button',{type:'button','aria-label':'Verkleinern',onclick:()=>zoom(1/1.6)},'−'),fix&&h('button',{type:'button',onclick:()=>{mx=X([fix.lat,fix.lng]);my=Y([fix.lat,fix.lng]);z=Math.max(z,.12);mal()}},'Ich'),h('button',{type:'button',onclick:()=>{ganz();mal()}},'Alles')))};
addEventListener('resize',()=>kartenNeu&&kartenNeu());

/* ---------- GPS ---------- */
let gps={lage:'aus',text:''},wache=null,wtimer=null;
const gpsStopp=()=>{if(wache!=null){navigator.geolocation.clearWatch(wache);wache=null}clearTimeout(wtimer)};
const FEHLER={1:'Standort ist nicht erlaubt. Android: Einstellungen, Apps, Chrome, Berechtigungen, Standort.',2:'Kein GPS-Signal. In Schluchten und Häusern ist das normal. Geh ins Freie und versuche es erneut.',3:'Zeit abgelaufen. Ohne Internet braucht der erste Fix oft einige Minuten bei freiem Himmel.'};
const gpsStart=dauer=>{gpsStopp();if(!navigator.geolocation){gps={lage:'fehler',text:'Dieses Gerät bietet hier kein GPS an.'};return zeig()}
 gps={lage:'suche',text:'',dauer};zeig();
 wache=navigator.geolocation.watchPosition(p=>{const c=p.coords;L.fix={lat:c.latitude,lng:c.longitude,g:Math.round(c.accuracy),h:c.altitude==null?null:Math.round(c.altitude),t:p.timestamp||Date.now()};sichern();gps={lage:'ok',text:'',dauer};if(!dauer&&c.accuracy<=30)gpsStopp();else if(!dauer){clearTimeout(wtimer);wtimer=setTimeout(gpsStopp,2e4)}zeigGps()},e=>{gpsStopp();gps={lage:'fehler',text:FEHLER[e.code]||'GPS nicht verfügbar.'};zeigGps()},{enableHighAccuracy:true,maximumAge:0,timeout:18e4})};
const zeigGps=()=>{if(['#standort','#notfall'].includes(location.hash))zeig(true)};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&wache!=null){gpsStopp();gps={lage:L.fix?'pause':'aus',text:''}}else if(!document.hidden)zeigGps()});

/* ---------- Kopieren, Dateien ---------- */
const kopiere=async(text,b)=>{const alt=b.textContent;try{await navigator.clipboard.writeText(text);b.textContent='Kopiert'}catch(e){const f=h('textarea',{wert:text});document.body.append(f);f.select();try{document.execCommand('copy');b.textContent='Kopiert'}catch(x){b.textContent='Bitte abtippen'}f.remove()}setTimeout(()=>b.textContent=alt,1800)};
const alsDatei=(name,text)=>{const a=h('a',{href:URL.createObjectURL(new Blob([text],{type:'application/json'})),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
const JE_REISE=['haken','eigene','notizen','tel','fix','wetter'];
/* Neue Reise: alte Reise samt Notizen und Haken ins Archiv legen; Kontakte und Verbrauch bleiben */
const wechsel=d=>{const a=lies('archiv',[]);if(R&&kennung(R)!==kennung(d)){const alt={R,L:{}};JE_REISE.forEach(k=>alt.L[k]=L[k]);const rest=a.filter(x=>kennung(x.R)!==kennung(R)&&kennung(x.R)!==kennung(d)),da=a.find(x=>kennung(x.R)===kennung(d));if(!schreib('archiv',[...rest,alt]))throw 1;const neu=da?da.L:JSON.parse(JSON.stringify(leer));JE_REISE.forEach(k=>L[k]=neu[k]);sichern()}};
const pruefe=t=>{const d=JSON.parse(t);if(d.format!=='reisebegleiter'||!Array.isArray(d.tage)||!Array.isArray(d.touren))throw 0;if(!d.titel||!d.tage.length)throw 0;d.touren.forEach(x=>{if(!Array.isArray(x.strecke)||x.hoehe.length!==101)throw 0});return ergaenze(d)};
const ladeReise=(t,wo)=>{try{const d=pruefe(t);wechsel(d);if(!schreib('reise',d)){wo.textContent='Speichern fehlgeschlagen. Ist das ein Inkognito-Fenster?';return}R=d;for(const k in puffer)delete puffer[k];tag=null;wahl=null;gps={lage:'aus',text:''};if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});location.hash='#heute';zeig()}catch(e){wo.textContent=e===1?'Speicher voll. Bitte erst Notizen sichern.':'Das ist keine gültige Reisedatei.'}};
const einleser=()=>{const m=h('p',{class:'leise','aria-live':'polite'}),i=h('input',{type:'file',id:'reisedatei',accept:'.json,application/json,text/plain,application/octet-stream',onchange:async e=>{const f=e.target.files[0];if(f)ladeReise(await f.text(),m)}});return h('div',{class:'feld'},h('label',{for:'reisedatei'},h('b',{},'Reisedatei auswählen')),h('p',{},i),m)};

/* ---------- Bausteine ---------- */
const tour=id=>R.touren.find(t=>t.id===id),unterkunft=id=>R.unterkuenfte.find(u=>u.id===id);
const dauer=s=>`${Math.floor(s/3600)}:${String(Math.round(s%3600/60)).padStart(2,'0')} h`;
const werte=t=>h('div',{class:'werte'},[[komma(t.m/1000)+' km','Strecke'],[t.auf+' m','Aufstieg'],[t.abst+' m','Abstieg'],[dauer(t.sek),'reine Gehzeit']].map(w=>h('div',{},h('b',{},w[0]),h('span',{},w[1]))));
const telFeld=n=>n.replace(/[^\d+*#]/g,'');
const nummer=n=>n.replace(/^(\+212)(\d{3})(\d{2})(\d{2})(\d{2})$/,'$1 $2 $3 $4 $5');
const ruf=(name,nr,info)=>h('div',{class:'ruf'},h('b',{},name),h('a',{class:'knopf',href:'tel:'+telFeld(nr)},nummer(nr)),info&&h('span',{class:'leise'},info));
const geo=(lat,lng,n)=>`geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(n)})`;
const dauerMin=m=>m<60?m+' min':`${Math.floor(m/60)} h ${m%60?m%60+' min':''}`.trim();
const nav=(lat,lng)=>{const z=`www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;return /Android/.test(navigator.userAgent)?`intent://${z}#Intent;scheme=https;package=com.google.android.apps.maps;end`:'https://'+z};
const fahrt=f=>h('div',{class:'feld'},h('h3',{},`${f.von} → ${f.nach}`),h('p',{},`${dauerMin(f.min)}, ${komma(f.km,f.km<20?1:0)} km, über ${f.ueber}`),h('div',{class:'reihe'},h('a',{class:'knopf haupt',href:nav(f.lat,f.lng)},'Route in Google Maps'),h('a',{class:'knopf',href:geo(f.lat,f.lng,f.nach)},'Nur Ziel zeigen')));
const haus=u=>{const nr=L.tel[u.id]||u.tel;return h('div',{class:'feld'},h('h3',{},u.name),h('p',{},u.adresse),h('p',{class:'leise'},[`${datum(u.von)} bis ${datum(u.bis)}`,u.preis].filter(Boolean).join(', ')),u.notiz&&h('p',{class:'leise'},u.notiz),h('div',{class:'reihe'},nr&&h('a',{class:'knopf',href:'tel:'+telFeld(nr)},'Anrufen'),h('a',{class:'knopf',href:geo(u.lat,u.lng,u.name)},'In Karten-App'),h('button',{class:'knopf',type:'button',onclick:e=>kopiere(u.name+', '+u.adresse,e.target)},'Adresse kopieren')),h('label',{class:'leise',for:'tel-'+u.id},'Telefon'),h('input',{type:'tel',id:'tel-'+u.id,wert:nr?nummer(nr):'',placeholder:'aus der Booking-Bestätigung',onchange:e=>{L.tel[u.id]=e.target.value.trim();sichern();zeig(true)}}))};
let tag=null;
const tagIndex=()=>{if(tag!=null)return tag;const i=R.tage.findIndex(t=>t.datum===heuteIso());return i>=0?i:(heuteIso()>R.tage[R.tage.length-1].datum?R.tage.length-1:0)};

/* ---------- Ansichten ---------- */
const S={
heute(){const i=tagIndex(),T=R.tage[i],t=T.tour&&tour(T.tour),u=T.schlaf&&unterkunft(T.schlaf),letzte=R.unterkuenfte[R.unterkuenfte.length-1],ort=t?linie(t).p[0]:u?[u.lat,u.lng]:letzte?[letzte.lat,letzte.lng]:null,so=ort&&sonne(T.datum,...ort),n=tageBis(T.datum),nah=tageBis(R.tage[0].datum);
 const st=n===0?'Heute':nah>0&&i===0?`Noch ${nah} ${nah===1?'Tag':'Tage'}`:`Tag ${i+1} von ${R.tage.length}`;
 return [h('section',{class:'band'+(t?'':' flach')},h('div',{class:'tagwahl',role:'group','aria-label':'Reisetag wählen'},R.tage.map((x,j)=>h('button',{type:'button','aria-pressed':String(i===j),onclick:()=>{tag=j;zeig()}},datum(x.datum)))),h('p',{},`${st}, ${datum(T.datum)}`),h('h1',{},T.titel),so&&h('p',{},`Hell von ${so[0]} bis ${so[1]} Uhr Ortszeit`),t&&silhouette(t.hoehe,640,92,'berg')),
 t&&[werte(t),h('a',{class:'knopf haupt breit',href:'#tour-'+t.id},'Tour ansehen: '+t.name)],
 h('h2',{},'Ablauf'),h('ul',{class:'ablauf'},T.ablauf.map(a=>a[0]?h('li',{},h('span',{},a[0]),h('span',{},a[1])):h('li',{class:'ohne'},a[1]))),
 T.hinweis&&h('div',{class:'feld'},h('b',{},'Achtung: '),T.hinweis),
 T.fahrten.length>0&&[h('h2',{},'Mit dem Auto'),T.fahrten.map(fahrt)],
 u&&[h('h2',{},'Übernachtung'),haus(u)],
 h('h2',{},'Notiz'),notiz(T.datum)]},
reise(){const F=R.tage.flatMap(T=>T.fahrten.map(f=>[T,f]));return [R.fluege.length>0&&h('h2',{},'Flüge'),R.fluege.map(f=>h('div',{class:'feld'},h('h3',{},`${f.nr}, ${datum(f.tag)}`),h('p',{},`${f.von} → ${f.nach}`),h('p',{class:'leise'},`${f.dauer}, jeweils örtliche Zeit`))),
 h('h2',{},R.tage.length+' Tage'),h('ul',{class:'liste'},R.tage.map((T,j)=>{const t=T.tour&&tour(T.tour);return h('li',{},h('a',{class:'zeile',href:'#heute',onclick:()=>{tag=j}},h('b',{},`${datum(T.datum)} ${T.titel}`),h('span',{class:'leise'},[t&&`${komma(t.m/1000)} km, ${t.auf} Hm`,T.schlaf&&unterkunft(T.schlaf).name].filter(Boolean).join(' · ')||'Ohne Tour'),t&&silhouette(t.hoehe,84,40)))})),
 F.length>0&&[h('h2',{},'Fahrten'),h('p',{},`Zusammen ${komma(F.reduce((a,x)=>a+x[1].km,0),0)} km. Ohne Internet klappt die Route nur mit geladener Offlinekarte.`),h('ul',{class:'liste'},F.map(([T,f])=>h('li',{},h('p',{},h('b',{},`${datum(T.datum)} ${f.von} → ${f.nach}`)),h('p',{class:'leise'},`${dauerMin(f.min)}, ${komma(f.km,f.km<20?1:0)} km, über ${f.ueber}`))))],
 R.unterkuenfte.length>0&&h('h2',{},'Unterkünfte'),R.unterkuenfte.map(haus),R.infos.length>0&&h('h2',{},'Gut zu wissen'),R.infos.map(x=>h('p',{},h('b',{},x[0]+': '),x[1]))]},
touren(){if(!R.touren.length)return [h('h2',{},'Touren'),h('p',{},'In dieser Reise sind keine Touren hinterlegt.')];return [h('h2',{},R.touren.length+(R.touren.length===1?' Tour, ':' Touren, ')+komma(R.touren.reduce((a,t)=>a+t.m,0)/1000)+' km'),h('ul',{class:'liste'},R.touren.map(t=>h('li',{},h('a',{class:'zeile',href:'#tour-'+t.id},h('b',{},t.name),h('span',{class:'leise'},`${datum(t.datum)} · ${komma(t.m/1000)} km · ${t.auf} Hm · ${dauer(t.sek)}`),silhouette(t.hoehe,84,40))))),h('p',{class:'leise'},'Gehzeiten laut Komoot, ohne Pausen.')]},
tour(id){const t=tour(id);if(!t)return S.touren();const o=linie(t).p[0],so=sonne(t.datum,...o),nah=L.fix&&Date.now()-L.fix.t<36e5?L.fix:null;
 return [h('h2',{},t.name),h('p',{class:'leise'},`${datum(t.datum)}, ab ${t.ab}, ${t.grad}`),werte(t),karte(t,nah),h('p',{class:'leise'},'Nur die Streckenlinie, keine Wege oder Gefahren. Ziehen verschiebt, zwei Finger zoomen.'),
 h('div',{class:'reihe'},h('a',{class:'knopf haupt',href:'#standort',onclick:()=>{wahl=t.id}},'Wo bin ich?'),h('a',{class:'knopf',href:geo(o[0],o[1],'Start '+t.name)},'Start in Karten-App')),
 h('h2',{},'Höhenprofil'),profil(t),h('h2',{},'Wichtig'),h('ul',{},t.hinweise.map(x=>h('li',{},x)),h('li',{},`Tageslicht ${so[0]} bis ${so[1]} Uhr. Bis zum Dunkelwerden mindestens eine Stunde Reserve lassen.`)),t.belag&&h('p',{class:'leise'},t.belag+' (Komoot)'),
 t.wp.length>0&&[h('h2',{},'Stationen'),h('ol',{},t.wp.map(w=>h('li',{},`${w[0]}, km ${komma(w[1])}`)))],
 t.orte.length>0&&[h('h2',{},'Orte'),t.orte.map(x=>h('p',{},h('b',{},x[0]+': '),x[1]))]]},
standort(){const t=tour(wahl)||tour(R.tage[tagIndex()].tour)||R.touren[0]||null,f=L.fix,frisch=f&&Date.now()-f.t<3e5&&gps.lage!=='fehler',aktiv=wache!=null;let lage=null;
 if(f&&!t)lage=h('div',{class:'feld'},h('b',{},frisch?'Aktueller Standort':'Letzter bekannter Standort'),h('p',{class:'gross'},`${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`),h('p',{class:'leise'},`${uhr(f.t)} Uhr Ortszeit, ${vor(f.t)}, Genauigkeit ± ${f.g} m`));
 else if(f){const s=aufStrecke(t,[f.lat,f.lng]),ab=s.m>Math.max(60,f.g*1.5),fern=s.m>2e4;const u=R.unterkuenfte.map(x=>[abstand([f.lat,f.lng],[x.lat,x.lng]),x]).sort((a,b)=>a[0]-b[0])[0];
  lage=[h('div',{class:'feld'+(ab&&frisch&&!fern?' warn':'')},h('b',{},frisch?'Aktueller Standort':'Letzter bekannter Standort'),h('p',{class:'leise'},`${uhr(f.t)} Uhr Ortszeit, ${vor(f.t)}, Genauigkeit ± ${f.g} m`+(f.h!=null?`, GPS-Höhe ca. ${f.h} m`:'')),
   fern?h('p',{},`Diese Tour ist ${meter(s.m)} entfernt.`):[h('p',{class:'gross'},ab?`${meter(s.m)} neben der Strecke`:`Auf der Strecke bei km ${komma(s.k/1000)}`),ab?h('p',{},`Die Strecke liegt ${richtung([f.lat,f.lng],s.o)} von dir (Luftlinie).`):s.zweit!=null?h('p',{},`Oder bei km ${komma(s.zweit/1000)}: Hin- und Rückweg liegen hier nah beieinander.`):h('p',{},`Noch ${komma((t.m-s.k)/1000)} km bis zum Ziel.`)],
   u&&h('p',{class:'leise'},`Nächste Unterkunft: ${u[1].name}, ${meter(u[0])} Luftlinie ${richtung([f.lat,f.lng],[u[1].lat,u[1].lng])}.`)),karte(t,f),!fern&&!ab&&profil(t,s.k)]}
 return [h('h2',{},'Wo bin ich?'),t&&h('div',{class:'tagwahl hell',role:'group','aria-label':'Tour wählen'},R.touren.map(x=>h('button',{type:'button',class:'knopf','aria-pressed':String(x===t),onclick:()=>{wahl=x.id;zeig(true)}},datum(x.datum)))),t&&h('p',{},h('b',{},t.name)),
 h('div',{class:'reihe'},h('button',{type:'button',class:'knopf haupt',onclick:()=>gpsStart(false)},'Standort bestimmen'),aktiv&&gps.dauer?h('button',{type:'button',class:'knopf',onclick:()=>{gpsStopp();gps={lage:'pause',text:''};zeig(true)}},'Mitlaufen beenden'):h('button',{type:'button',class:'knopf',onclick:()=>gpsStart(true)},'Mitlaufen')),
 h('div',{'aria-live':'polite'},gps.lage==='suche'&&h('p',{class:'feld'},'Suche GPS-Signal. Das kann im Freien bis zu drei Minuten dauern.'),gps.lage==='fehler'&&h('div',{class:'feld warn'},h('b',{},'GPS nicht verfügbar'),h('p',{},gps.text),L.fix&&h('p',{},'Unten steht der letzte bekannte Standort.')),aktiv&&gps.dauer&&gps.lage==='ok'&&h('p',{class:'gut'},'Läuft mit, solange das Display an ist.')),
 lage||h('p',{class:'leise'},'Noch kein Standort gespeichert.'),
 h('div',{class:'feld'},h('b',{},'Grenzen'),h('p',{},'GPS braucht kein Internet. In Schluchten kann es um viele Meter falsch liegen. Die App zeigt keine Wege, Abgründe oder Sperrungen und ersetzt weder Garmin noch Karte.'))]},
mehr(){const z=[['#pack','Packliste',zaehl('pack')],['#vorb','Vorbereitung zu Hause',zaehl('vorb')],['#notizen','Alle Notizen',Object.values(L.notizen).filter(Boolean).length+' Einträge'],['#wetter','Wetter','nur auf Knopfdruck, braucht Internet'],['#notfall','Notfall','Nummern, Standort, Kontakte'],['#app','App und Daten','Offline-Check, Verbrauch, Reisedatei']];return [h('h2',{},'Mehr'),h('ul',{class:'liste'},z.map(x=>h('li',{},h('a',{class:'zeile',href:x[0]},h('b',{},x[1]),h('span',{class:'leise'},x[2])))))]},
pack(){return liste('pack','Packliste',R.packliste)},vorb(){return liste('vorb','Vorbereitung im WLAN',R.vorbereitung)},
notizen(){const text=()=>R.tage.filter(T=>L.notizen[T.datum]).map(T=>`${datum(T.datum)} ${T.titel}\n${L.notizen[T.datum]}`).join('\n\n');return [h('h2',{},'Notizen'),h('p',{class:'leise'},'Nur auf diesem Handy gespeichert.'),R.tage.map(T=>[h('h3',{},`${datum(T.datum)} ${T.titel}`),notiz(T.datum)]),h('div',{class:'reihe'},h('button',{type:'button',class:'knopf',onclick:e=>kopiere(text()||'Keine Notizen',e.target)},'Alle Notizen kopieren'))]},
wetter(){const w=L.wetter,m=h('p',{'aria-live':'polite'});const holen=async b=>{b.disabled=true;m.textContent='Lade…';const u=R.unterkuenfte,url='https://api.open-meteo.com/v1/forecast?latitude='+u.map(x=>x.lat.toFixed(2)).join()+'&longitude='+u.map(x=>x.lng.toFixed(2)).join()+'&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=GMT&forecast_days=9';
  try{const a=new AbortController(),z=setTimeout(()=>a.abort(),25e3),r=await fetch(url,{signal:a.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});const t=await r.text();clearTimeout(z);if(!r.ok)throw 0;const d=JSON.parse(t);L.wetter={t:Date.now(),d:(Array.isArray(d)?d:[d]).map(x=>x.daily)};L.verbrauch.push([Date.now(),'Wetter',t.length+1500]);sichern();zeig()}catch(e){m.textContent='Kein Abruf möglich. Der gespeicherte Stand bleibt.';b.disabled=false}};
 return [h('h2',{},'Wetter'),h('p',{},'Lädt nur, wenn du tippst. Ein Abruf braucht wenige Kilobyte.'),h('button',{type:'button',class:'knopf haupt',onclick:e=>holen(e.target)},'Wetter jetzt laden'),m,
 w?[h('p',{class:'leise'},`Stand: ${datum(new Date(w.t).toISOString().slice(0,10))}, ${uhr(w.t)} Uhr Ortszeit (${vor(w.t)})`),R.unterkuenfte.map((u,i)=>{const d=w.d[i];const z=d&&d.time.map((x,j)=>[x,j]).filter(x=>x[0]>=u.von&&x[0]<=u.bis);return h('section',{},h('h3',{},u.ort),z&&z.length?h('table',{class:'wetter'},h('tr',{},['Tag','Temperatur','Regen','Wind'].map(x=>h('th',{},x))),z.map(([x,j])=>h('tr',{},h('td',{},datum(x)),h('td',{},`${Math.round(d.temperature_2m_min[j])} bis ${Math.round(d.temperature_2m_max[j])} °C`),h('td',{},`${d.precipitation_probability_max[j]??'?'} %, ${komma(d.precipitation_sum[j]||0)} mm`),h('td',{},Math.round(d.wind_speed_10m_max[j])+' km/h')))):h('p',{class:'leise'},'Für diese Tage liegt noch keine Vorhersage vor.'))})]:h('p',{class:'leise'},'Noch kein Wetter gespeichert.'),
 h('p',{class:'leise'},'Quelle: Open-Meteo. Übertragen werden nur gerundete Koordinaten der Unterkünfte.')]},
notfall(){const f=L.fix,k=f?`${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`:null,n=h('input',{type:'text',id:'kname',placeholder:'Name'}),t=h('input',{type:'tel',id:'ktel',placeholder:'Nummer mit +49'});
 return [h('h2',{},'Notruf'+(R.land?' '+R.land:'')),R.notruf.map(x=>ruf(...x)),h('p',{},'Anrufe brauchen Mobilfunk. Diese App ist kein Notrufsystem.'),
 h('h2',{},'Dein Standort'),f?h('div',{class:'feld'},h('p',{class:'gross'},k),h('p',{class:'leise'},`${uhr(f.t)} Uhr Ortszeit, ${vor(f.t)}, ± ${f.g} m`),h('div',{class:'reihe'},h('button',{type:'button',class:'knopf',onclick:e=>kopiere(k,e.target)},'Kopieren'),h('a',{class:'knopf',href:'sms:?body='+encodeURIComponent(`Mein Standort (${uhr(f.t)} Uhr Ortszeit): ${k}`)},'Als SMS'))):h('p',{},'Noch kein Standort gespeichert.'),
 h('button',{type:'button',class:'knopf haupt',onclick:()=>gpsStart(false)},'Standort neu bestimmen'),gps.lage==='suche'&&h('p',{},'Suche GPS-Signal…'),gps.lage==='fehler'&&h('p',{class:'feld warn'},h('b',{},'GPS nicht verfügbar. '),gps.text),
 h('h2',{},'Eigene Kontakte'),L.kontakte.map((x,i)=>h('div',{},ruf(x[0],x[1]),h('button',{type:'button',class:'weg',onclick:()=>{L.kontakte.splice(i,1);sichern();zeig(true)}},x[0]+' entfernen'))),
 h('div',{class:'feld'},h('label',{for:'kname'},'Kontakt hinzufügen'),h('p',{},n),h('p',{},t),h('button',{type:'button',class:'knopf',onclick:()=>{if(n.value.trim()&&telFeld(t.value)){L.kontakte.push([n.value.trim(),t.value.trim()]);sichern();zeig(true)}}},'Speichern')),
 R.vertretungen.length>0&&h('h2',{},'Deutsche Vertretungen'),R.vertretungen.map(x=>ruf(...x)),h('h2',{},'Unterkünfte'),R.unterkuenfte.map(u=>{const nr=L.tel[u.id]||u.tel;return nr?ruf(u.name,nr):h('p',{},u.name+': Nummer fehlt noch. Eintragen unter Reise.')}),
 h('h2',{},'Wenn etwas passiert'),h('ol',{},(R.notfallschritte.length?R.notfallschritte:['Stehen bleiben, Lage prüfen, warm halten.','Koordinaten oben ablesen.','Notruf wählen.','Ohne Netz: Anhöhe suchen, SMS versuchen.']).map(x=>h('li',{},x)))]},
app(){const p=h('ul',{class:'liste'}),zl=(ok,a,b)=>p.append(h('li',{},h('p',{},h('span',{class:ok?'gut':''},ok?'Ja: ':'Noch nicht: '),h('b',{},a)),h('p',{class:'leise'},b)));
 (async()=>{let reg=null,dau=false,cache=false;try{reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();cache=!!reg&&(await caches.keys()).length>0}catch(e){}try{dau=await navigator.storage.persisted()}catch(e){}
  zl(cache&&!!reg.active,'App ist offline gespeichert','Sonst einmal mit WLAN neu öffnen.');zl(!!lies('reise',null),'Reisedaten sind gespeichert','Datei unten laden.');zl(speicherOk,'Speichern funktioniert','Inkognito-Fenster können nichts behalten.');zl(matchMedia('(display-mode: standalone)').matches,'Als App installiert','Chrome-Menü, „Zum Startbildschirm hinzufügen“.');zl(dau,'Speicher ist geschützt','Android vergibt das oft erst nach der Installation. Notfalls Sicherung unten nutzen.')})();
 const sum=L.verbrauch.reduce((a,x)=>a+x[2],0),kb=b=>b<1e6?Math.max(1,Math.round(b/1000))+' KB':komma(b/1e6)+' MB',m=h('p',{'aria-live':'polite'});
 return [h('h2',{},'Offline-Check'),p,anfrage&&h('button',{type:'button',class:'knopf haupt',onclick:async()=>{anfrage.prompt();await anfrage.userChoice;anfrage=null;zeig()}},'App installieren'),
 h('h2',{},'Datenverbrauch'),h('p',{class:'gross'},'ca. '+kb(sum)),h('p',{},'Geschätzt, seit Installation. Gezählt werden App-Download und Wetter.'),h('ul',{},L.verbrauch.slice(-6).reverse().map(x=>h('li',{},`${datum(new Date(x[0]).toISOString().slice(0,10))} ${x[1]}: ${kb(x[2])}`))),h('p',{class:'leise'},'Beim Öffnen mit Internet kann Chrome kurz nach einer neuen App-Version fragen, etwa 1 KB. Andere Apps zählt diese Anzeige nicht mit.'),
 h('div',{class:'reihe'},h('button',{type:'button',class:'knopf',onclick:async()=>{m.textContent='Prüfe…';try{const r=await navigator.serviceWorker.getRegistration();await r.update();const n=r.installing||r.waiting;if(!n){m.textContent='Du hast die neueste Version.';return}const los=()=>{L.verbrauch.push([Date.now(),'App-Update',5e4]);sichern();navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});n.postMessage('uebernehmen')};if(n.state==='installed')los();else n.addEventListener('statechange',()=>n.state==='installed'&&los())}catch(e){m.textContent='Prüfung nicht möglich. Die App läuft weiter.'}}},'App-Update suchen')),m,
 h('h2',{},'Reisedaten'),h('p',{},'Geladen: ',h('b',{},R.titel),'. Eine neue Datei startet eine neue Reise. Die alte wandert mit Notizen und Haken ins Archiv.'),einleser(),lies('archiv',[]).length>0&&[h('h3',{},'Frühere Reisen'),h('ul',{class:'liste'},lies('archiv',[]).map(x=>h('li',{},h('button',{type:'button',class:'knopf',onclick:()=>ladeReise(JSON.stringify(x.R),m)},`${x.R.titel}, ${datum(x.R.tage[0].datum)}${x.R.tage[0].datum.slice(0,4)} öffnen`))))],h('div',{class:'reihe'},h('button',{type:'button',class:'knopf',onclick:()=>alsDatei('Sicherung_Notizen.json',JSON.stringify({format:'sicherung',L}))},'Notizen und Listen sichern')),h('div',{class:'feld'},h('label',{for:'sich'},h('b',{},'Sicherung zurückspielen')),h('p',{},h('input',{type:'file',id:'sich',accept:'.json,application/json',onchange:async e=>{try{const d=JSON.parse(await e.target.files[0].text());if(d.format!=='sicherung')throw 0;L=Object.assign({},leer,d.L);sichern();m2.textContent='Zurückgespielt.'}catch(x){m2.textContent='Das ist keine gültige Sicherung.'}}})),m2),h('p',{class:'leise'},'Version '+VERSION)]}
};
const m2=h('p',{'aria-live':'polite'});let wahl=null,anfrage=null;
const alleP=a=>a==='pack'?R.packliste:R.vorbereitung,zaehl=a=>{const l=[...alleP(a),...L.eigene[a]];return `${l.filter(x=>L.haken[a+x]).length} von ${l.length} erledigt`};
const liste=(a,titel,fest)=>{const z=h('p',{class:'leise','aria-live':'polite'},zaehl(a)),n=h('input',{type:'text',id:'neu',placeholder:'Eigener Punkt'});const eins=(x,ei)=>h('li',{},h('label',{},h('input',{type:'checkbox',an:!!L.haken[a+x],onchange:e=>{L.haken[a+x]=e.target.checked;sichern();z.textContent=zaehl(a)}}),h('span',{},x)),ei&&h('button',{type:'button',class:'weg','aria-label':x+' löschen',onclick:()=>{L.eigene[a]=L.eigene[a].filter(y=>y!==x);delete L.haken[a+x];sichern();zeig(true)}},'✕'));
 const neu=()=>{const v=n.value.trim();if(v&&!L.eigene[a].includes(v)&&!fest.includes(v)){L.eigene[a].push(v);sichern();zeig(true)}};return [h('h2',{},titel),z,h('ul',{class:'liste haken'},fest.map(x=>eins(x)),L.eigene[a].map(x=>eins(x,true))),h('div',{class:'feld'},h('label',{for:'neu'},'Punkt hinzufügen'),h('p',{},n),h('button',{type:'button',class:'knopf',onclick:neu},'Hinzufügen'))]};
const notiz=d=>h('textarea',{id:'n-'+d,'aria-label':'Notiz '+datum(d),placeholder:'Was war heute?',wert:L.notizen[d]||'',oninput:e=>{L.notizen[d]=e.target.value;if(!sichern())e.target.setAttribute('aria-invalid','true')}});

/* ---------- Rahmen ---------- */
const TITEL={reise:'Reiseplan',touren:'Touren',tour:'Tour',standort:'Standort',mehr:'Mehr',pack:'Packliste',vorb:'Vorbereitung',notizen:'Notizen',wetter:'Wetter',notfall:'Notfall',app:'App und Daten'};
const zeig=bleib=>{const y=scrollY,[v,id]=(location.hash.slice(1)||'heute').split('-'),n=S[v]?v:'heute';kartenNeu=null;const M=$('main');
 $('#titel').textContent=R?(TITEL[n]||R.titel):'Reisebegleiter';const unter=['pack','vorb','notizen','wetter','notfall','app','tour'].includes(n);$('#zurueck').hidden=!unter||!R;$('#zurueck').href=n==='tour'?'#touren':'#mehr';$('#sos').hidden=!R;$('nav').hidden=!R;
 document.querySelectorAll('nav a').forEach(a=>{const h=a.getAttribute('href').slice(1),an=h===n||(n==='tour'&&h==='touren')||(unter&&n!=='tour'&&h==='mehr');an?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 const inh=R?S[n](id):[h('h2',{},'Willkommen'),h('p',{},'Die App ist noch leer. Lade einmal deine Reisedatei. Sie bleibt nur auf diesem Handy.'),einleser()];
 M.replaceChildren(...[!speicherOk&&h('p',{class:'feld warn'},h('b',{},'Speichern klappt nicht. '),'Notizen gehen verloren.'),inh].flat(9).filter(x=>x!=null&&x!==false));scrollTo(0,bleib?y:0);const g=M.querySelector('.tagwahl [aria-pressed=true]');if(g)g.parentNode.scrollLeft=g.offsetLeft-g.parentNode.offsetLeft-60};
addEventListener('hashchange',()=>{if(!['#standort','#notfall'].includes(location.hash))gpsStopp();zeig()});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();anfrage=e;if(location.hash==='#app')zeig(true)});
if('serviceWorker' in navigator&&!window.VORSCHAU&&location.protocol.startsWith('http'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'all'}).then(()=>{if(!L.verbrauch.length){L.verbrauch.push([Date.now(),'App-Download',5e4]);sichern()}}).catch(()=>{}));
zeig();
}
