'use strict';
{
const VERSION='1.5';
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
const ergaenze=d=>{if(!d)return d;for(const k of ['fluege','unterkuenfte','touren','vorbereitung','packliste','notruf','vertretungen','infos','notfallschritte'])if(!Array.isArray(d[k]))d[k]=[];d.zeitversatz=d.zeitversatz||0;d.touren.forEach(t=>{t.wp=t.wp||[];t.orte=t.orte||[];t.hinweise=t.hinweise||[]});d.tage.forEach(t=>{t.ablauf=t.ablauf||[];t.fahrten=t.fahrten||[];t.ziele=t.ziele||[]});return d};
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
/* Farbwelt je Tag: aus dem Feld szene oder aus Titel und Tour erkannt */
const SZ=['stadt','kueste','berge','tal','felsen','canyon'];
/* Palmen nur im Süden, sonst Nadelbäume */
const sued=()=>{const u=R&&(R.unterkuenfte[0]||null),t=R&&R.touren[0],b=u&&u.lat?u.lat:t?t.strecke[0]/1e5:50;return Math.abs(b)<38};
const szene=(T,i)=>{if(!T)return 'berge';if(T.szene)return T.szene;const t=T.tour&&R.touren.find(x=>x.id===T.tour),x=T.titel+' '+(t?t.name:''),o=t?t.orte.flat().join(' '):'';
 for(const [n,m] of [['heim',/Rückreise|Heimreise|Abreise/i],['flug',/Anreise|Hinflug|Anfahrt/i],['kueste',/Küste|Strand|Meer|Insel|Beach|Hafen|see\b/i],['stadt',/Stadt|City|Museum|Markt|Altstadt|\bDom\b/i]])if(m.test(x))return n;
 if(/Oase/i.test(x+o))return 'oase';for(const [n,m] of [['felsen',/Fels|Stein/i],['canyon',/Canyon|Schlucht|Klamm|Valley/i],['berge',/Pass|Gipfel|Berg|Alm|Kamm/i],['tal',/Wasserf|Tal|Wald/i]])if(m.test(x))return n;return SZ[(i||0)%SZ.length]};
const szeneTour=t=>{const i=R.tage.findIndex(T=>T.tour===t.id);return szene(i>=0?R.tage[i]:{titel:t.name,tour:t.id},i)};
const pf=(d,c,x)=>svg('path',Object.assign({d,class:c},x||{}));
const palme=(x,y,g)=>svg('g',{transform:`translate(${x} ${y}) scale(${g})`},pf('M0 3C-2 -9 1 -19 5 -29','stamm'),pf('M5 -29q-9 -9 -17 -1M5 -29q-5 -13 -15 -12M5 -29q1 -13 9 -15M5 -29q9 -11 17 -5M5 -29q11 -4 15 6M5 -29q-9 -2 -12 8','blatt'));
const tanne=(x,y,g)=>svg('g',{transform:`translate(${x} ${y}) scale(${g})`},pf('M0 3V-8','stamm'),pf('M0 -44L10 -26H5L14 -12H-14L-5 -26H-10Z','nadel'));
/* Stadtsilhouette mit beleuchteten Fenstern, Grundlinie bei y, Breite rund 210 */
const stadt=(x,y,g)=>svg('g',{transform:`translate(${x} ${y}) scale(${g})`},pf('M0 6V-34H22V-52H40V-26H54V-70L62 -92L70 -70V-26H84V-46H108V-22H120V-60H128V-68H140V-60H148V-30H160V-44Q173 -62 186 -44V-24H210V6Z','turm'),pf('M173 -53V-64','mast'),pf('M5 -28h4v5h-4zM13 -28h4v5h-4zM5 -16h4v5h-4zM27 -45h4v5h-4zM27 -33h4v5h-4zM60 -62h4v7h-4zM60 -46h4v7h-4zM89 -39h4v5h-4zM98 -39h4v5h-4zM89 -27h4v5h-4zM98 -15h4v5h-4zM125 -53h4v5h-4zM134 -53h4v5h-4zM125 -40h4v5h-4zM134 -28h4v5h-4zM166 -36h4v7h-4zM176 -36h4v7h-4zM194 -17h4v5h-4z','licht'));
const leuchtturm=(x,y,g)=>svg('g',{transform:`translate(${x} ${y}) scale(${g})`},pf('M-7 2L-5 -36H5L7 2Z','weiss'),pf('M-6.300 -10L-5.900 -18H5.900L6.300 -10ZM-5.400 -28L-5 -36H5L5.400 -28Z','rot'),pf('M-5 -36V-43H5V-36ZM-7 -43L0 -50L7 -43Z','turm'));
const boot=(x,y,g)=>svg('g',{transform:`translate(${x} ${y}) scale(${g})`},pf('M-14 0H14L7 7H-7Z','rot'),pf('M-1 -2V-30L19 -5Z','weiss'),pf('M-4 -2V-24L-17 -5Z','weiss'));
const haeuser=(x,y,g)=>!sued()?svg('g',{transform:`translate(${x} ${y}) scale(${g})`},pf('M0 2V-10H16V2ZM20 2V-13H36V2Z','haus'),pf('M-3 -9L8 -19L19 -9ZM17 -12L28 -23L39 -12Z','dach'),pf('M5 -6h4v5h-4zM25 -8h4v5h-4z','fenster')):svg('g',{transform:`translate(${x} ${y}) scale(${g})`},pf('M0 2V-13H11V-20H23V-11H34V2Z','haus'),pf('M4 -8h3v4h-3zM15 -15h3v4h-3zM15 -6h3v8h-3zM27 -7h3v4h-3z','fenster'));
const stein=(x,y,b,ho,c)=>pf(`M${x} ${y}q${-b*.12} ${-ho*.75} ${b*.32} ${-ho}q${b*.42} ${-ho*.12} ${b*.6} ${ho*.42}q${b*.14} ${ho*.3} ${b*.06} ${ho*.58}Z`,c);
const flieger=(x,y,g)=>svg('g',{transform:`translate(${x} ${y}) scale(${g}) rotate(-14)`},pf('M-92 0H-20','spur'),pf('M-16 -3 L12 -4 Q22 -3 24 0 Q22 3 12 4 L-16 2 L-21 -10 L-16 -10 Z','weiss'),pf('M-3 1 L-13 17 H-8 L9 1 Z','weiss'),pf('M0 -4 L-8 -14 H-4 L9 -4 Z','weiss'));
const wolke=(x,y,g)=>pf(`M${x} ${y}h${46*g}q${7*g} ${-9*g} ${-6*g} ${-11*g}q${-3*g} ${-14*g} ${-17*g} ${-9*g}q${-13*g} ${-7*g} ${-16*g} ${7*g}q${-13*g} 0 ${-7*g} ${13*g}Z`,'wolke');
const bild=(n,a)=>{const B=400,H=170,b=[];const mi=a?Math.min(...a):0,sp=a?Math.max(Math.max(...a)-mi,60):1,y=x=>a?H-16-(a[Math.max(0,Math.min(100,Math.round(x/B*100)))]-mi)/sp*50:H-26-9*Math.sin(x/62)-5*Math.sin(x/23);
 const auf=(x,g)=>(sued()||n==='oase'?palme:tanne)(x,y(x)+2,g);
 if(n==='heim')b.push(pf('M58 30h1M120 14h1M172 44h1M236 20h1M20 62h1M366 26h1M328 58h1M96 58h1','stern'));
 b.push(svg('circle',{cx:n==='heim'?86:306,cy:n==='heim'?96:58,r:46,class:'hof'}),svg('circle',{cx:n==='heim'?86:306,cy:n==='heim'?96:58,r:33,class:'hof'}),svg('circle',{cx:n==='heim'?86:306,cy:n==='heim'?96:58,r:21,class:'sonne'}));
 if(n!=='kueste')b.push(pf('M0 112L38 82L66 98L112 60L150 92L190 72L232 104L284 78L322 100L362 70L400 94V170H0Z','fern'));
 if(n==='flug'||n==='heim')b.push(wolke(34,34,1),wolke(330,34,.8));
 if(n==='kueste')b.push(pf('M0 84H400V170H0Z','meer'),pf('M0 84L0 52Q26 46 52 58Q66 40 88 62L92 84H74Q70 68 58 70Q48 72 48 84Z','mittel'),pf('M112 97q9 -6 18 0t18 0t18 0M250 104q9 -6 18 0t18 0t18 0t18 0M176 114q9 -6 18 0t18 0t18 0M30 112q9 -6 18 0t18 0M330 118q9 -6 18 0t18 0','welle'),boot(210,97,1));
 else if(n==='canyon'||n==='oase')b.push(pf('M0 40H34L46 58H70L80 84H104L118 116L176 170H0Z','mittel'),pf('M400 46H372L360 62H338L326 92H300L286 122L226 170H400Z','mittel'),pf('M0 58H40M0 76H70M0 94H88M400 66H352M400 84H332M400 102H306','schicht'));
 else if(n==='stadt')b.push(pf('M0 122Q60 96 120 112T250 104T400 112V170H0Z','mittel'),stadt(-4,150,.95),stadt(198,150,.98));
 else if(n==='flug'||n==='heim')b.push(pf('M0 118Q50 88 104 106T210 100T312 104T400 92V170H0Z','mittel'),stadt(96,148,.8));
 else if(n==='felsen')b.push(pf('M0 122Q60 96 120 116T250 108T400 116V170H0Z','mittel'),stein(26,132,74,58,'f1'),stein(88,134,52,36,'f2'),stein(214,130,66,48,'f3'),stein(262,132,86,70,'f1'),stein(336,134,58,40,'f4'));
 else b.push(pf(n==='berge'?'M0 128L30 104L58 116L104 74L128 94L152 82L196 122L246 92L276 108L330 66L364 98L400 84V170H0Z':'M0 118Q50 88 104 106T210 100T312 104T400 92V170H0Z','mittel'));
 if(n==='berge')b.push(pf('M104 74L128 94L118 93L111 99L100 90L90 87Z M330 66L352 86L340 85L332 94L322 82L311 83Z','schnee'));
 if(n==='tal')b.push(pf('M196 101V140M202 101V142M208 101V138','fall'));
 let d=`M0 ${H}`;for(let x=0;x<=B;x+=4)d+=`L${x} ${y(x).toFixed(1)}`;b.push(pf(d+`L${B} ${H}Z`,'vorn'));
 const st={flug:[[30,.9],[52,.65],[352,1]],heim:[[356,1],[334,.7]],tal:[[34,1],[60,.75],[118,.8],[330,1.05],[356,.75]],canyon:[[62,.95],[338,1],[362,.7]],oase:[[24,1.1],[50,.8],[92,1],[150,.7],[262,.8],[318,1.15],[346,.85],[378,1]],felsen:[[372,.7]],berge:[[24,.7]],kueste:[[372,1.05],[392,.75]],stadt:[[190,.6],[384,.75]]}[n]||[];
 for(const [x,g] of st)b.push(auf(x,g));
 if(n==='berge')b.push(haeuser(196,y(212)+3,1),haeuser(236,y(250)+4,.8));if(n==='kueste')b.push(leuchtturm(330,y(330)+3,1.1));
 if(n==='flug')b.push(flieger(190,34,.95));if(n==='heim')b.push(flieger(262,40,.95));
 if(['tal','berge','canyon'].includes(n))b.push(pf('M168 34q6 -6 10 0q4 -6 10 0M200 48q5 -5 8 0q3 -5 8 0','vogel'));
 return svg('svg',{viewBox:`0 0 ${B} ${H}`,preserveAspectRatio:'xMidYMax slice','aria-hidden':'true',class:'bild'},...b)};
/* Titelbild für jede Reise: Berge, Stadt und Meer an einem Sonnentag */
const ff=(d,f)=>pf(d,'',{fill:f}),strich=(d,f,b)=>pf(d,'',{fill:'none',stroke:f,'stroke-width':b});
const stadtTag=(x,y,g)=>svg('g',{transform:`translate(${x} ${y}) scale(${g})`},
 ff('M0 0V-34H24V0Z','#f4c95d'),ff('M-3 -33L12 -47L27 -33Z','#c9503a'),ff('M24 0V-56H46V0Z','#fff3df'),ff('M22 -55H48V-60H22Z','#d9694a'),
 ff('M46 0V-28H66V0Z','#ef8a6b'),ff('M43 -27L56 -39L69 -27Z','#a93f36'),ff('M66 0V-70H82V0Z','#f7e3bf'),ff('M63 -69L74 -98L85 -69Z','#2f8f86'),
 ff('M82 0V-40H104V0Z','#8fc7d8'),ff('M80 -39H106V-44H80Z','#3f7f9b'),ff('M104 0V-26H122V0Z','#fff3df'),ff('M101 -25L113 -37L125 -25Z','#c9503a'),
 ff('M122 0V-62H146V0Z','#f29f58'),ff('M120 -61H148V-66H120Z','#b5532f'),ff('M146 0V-34H180V0Z','#fff8ec'),ff('M149 -34Q163 -62 177 -34Z','#2f8f86'),strich('M163 -50V-60','#2f8f86',2.5),
 ff('M180 0V-30H200V0Z','#f4c95d'),ff('M177 -29L190 -42L203 -29Z','#a93f36'),
 ff('M6 -25h5v7h-5zM14 -25h5v7h-5zM6 -12h5v7h-5zM29 -48h5v7h-5zM37 -48h5v7h-5zM29 -34h5v7h-5zM37 -34h5v7h-5zM29 -20h5v7h-5zM37 -20h5v7h-5zM51 -20h5v7h-5zM58 -20h5v7h-5zM71 -60h6v9h-6zM71 -42h6v9h-6zM71 -24h6v9h-6zM87 -32h5v7h-5zM95 -32h5v7h-5zM87 -18h5v7h-5zM95 -18h5v7h-5zM110 -18h6v7h-6zM127 -54h5v7h-5zM136 -54h5v7h-5zM127 -40h5v7h-5zM136 -40h5v7h-5zM127 -26h5v7h-5zM136 -26h5v7h-5zM152 -25h5v9h-5zM161 -25h5v9h-5zM170 -25h5v9h-5zM187 -21h5v7h-5z','#33668c'));
const titelbild=()=>svg('svg',{viewBox:'0 0 400 520',preserveAspectRatio:'xMidYMax slice','aria-hidden':'true',class:'bild'},
 svg('circle',{cx:262,cy:196,r:74,fill:'#ffffff',opacity:.22}),...Array.from({length:12},(_,i)=>{const w=i*Math.PI/6,c=Math.cos(w),n=Math.sin(w);return strich(`M${(262+c*54).toFixed(1)} ${(196+n*54).toFixed(1)}L${(262+c*68).toFixed(1)} ${(196+n*68).toFixed(1)}`,'#ffdf5e',5)}),svg('circle',{cx:262,cy:196,r:43,fill:'#ffd63f'}),
 wolke(16,226,1.25),wolke(326,176,1),wolke(48,162,.7),flieger(142,186,.9),
 ff('M0 318L40 276L78 300L128 232L176 292L214 262L262 310L316 226L362 284L400 250V420H0Z','#7f9fc6'),ff('M128 232L156 266L143 263L131 274L119 262L103 266ZM316 226L346 264L331 260L319 273L306 259L292 263Z','#ffffff'),ff('M128 232L176 292L160 306L134 274ZM316 226L362 284L350 296L322 272Z','#6687b3'),
 ff('M0 352L58 312L104 340L160 302L226 350L284 318L344 292L400 330V420H0Z','#69b36b'),ff('M0 378Q70 336 150 366T300 356T400 346V420H0Z','#4a9a58'),
 stadtTag(8,404,1.12),ff('M262 410Q318 372 356 366T400 352V410Z','#2f8049'),tanne(300,392,.6),tanne(364,372,.85),tanne(390,360,1),leuchtturm(334,388,1.05),
 ff('M0 400H400V520H0Z','#1a9fc2'),ff('M0 400H400V409Q300 403 200 408T0 407Z','#8fe3e6'),ff('M0 470Q100 458 200 470T400 468V520H0Z','#1387ad'),
 strich('M232 424h64M244 440h40M228 456h72','#fff6c2',4),strich('M20 430q9 -6 18 0t18 0t18 0M150 446q9 -6 18 0t18 0M318 434q9 -6 18 0t18 0t18 0M36 486q9 -6 18 0t18 0t18 0M300 494q9 -6 18 0t18 0t18 0M170 500q9 -6 18 0t18 0','#d6f7f8',2.6),
 boot(112,474,1.5),boot(338,462,.85));
/* Kurz beim Öffnen zeigen, Tippen schließt sofort; höchstens alle 30 Minuten, nie vor Notfall oder Standort */
const start=()=>{if(!R||!['','#heute'].includes(location.hash)||matchMedia('(prefers-reduced-motion:reduce)').matches||Date.now()-lies('start',0)<18e5)return;schreib('start',Date.now());
 const a=R.tage[0].datum,z=R.tage[R.tage.length-1].datum,n=tageBis(a),km=R.touren.reduce((x,t)=>x+t.m,0)/1000,i=R.tage.findIndex(t=>t.datum===heuteIso());
 const e=h('div',{class:'start','aria-hidden':'true'},titelbild(),h('div',{class:'titel'},h('p',{},`${datum(a)} bis ${datum(z)}`),h('strong',{},R.titel),h('p',{class:'zahl'},n>0?`Noch ${n} ${n===1?'Tag':'Tage'}`:i>=0?`Tag ${i+1} von ${R.tage.length}`:'Schöne Erinnerungen'),R.touren.length>0&&h('p',{},`${R.touren.length} ${R.touren.length===1?'Tour':'Touren'}, ${komma(km,0)} km`)));
 const weg=()=>{if(e.classList.contains('aus'))return;e.classList.add('aus');setTimeout(()=>e.remove(),450)};e.addEventListener('click',weg);addEventListener('hashchange',weg,{once:true});document.body.append(e);setTimeout(weg,2200)};
const IC={weg:'M5 20c0-6 14-5 14-11a4 4 0 0 0-8 0M5 20h.01M15 5h.01',auf:'M3 19 10 7l4 6 2-3 5 9zM17 3v4M15 5l2-2 2 2',ab:'M3 19 10 7l4 6 2-3 5 9zM17 3v4M15 5l2 2 2-2',zeit:'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',auto:'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2M8 14h.01M16 14h.01',bett:'M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11h.01',stift:'M4 20l1-4L16 5l3 3L8 19z',flug:'M10 13 3 10l1-2 8 1 5-5c2-1 3 0 2 2l-5 5 1 8-2 1-3-7-3 3v2l-1 1-2-3-3-2 1-1h2z',tasche:'M6 8h12v12H6zM9 8V5h6v3M6 13h12',haken:'M4 12l5 5L20 6',sonne:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M19 5l-1 1M6 18l-1 1',not:'M12 3 2 20h20zM12 10v4M12 17h.01',handy:'M7 3h10v18H7zM11 18h2',info:'M12 11v6M12 7h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'};
const ic=n=>svg('svg',{viewBox:'0 0 24 24',class:'ic','aria-hidden':'true'},svg('path',{d:IC[n]}));
const kopf=(n,t)=>h('h2',{class:'mit'},h('span',{class:'rund'},ic(n)),t);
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
const werte=t=>h('div',{class:'werte'},[[komma(t.m/1000)+' km','Strecke','weg'],[t.auf+' m','Aufstieg','auf'],[t.abst+' m','Abstieg','ab'],[dauer(t.sek),'reine Gehzeit','zeit']].map(w=>h('div',{class:'w-'+w[2]},ic(w[2]),h('b',{},w[0]),h('span',{},w[1]))));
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
 return [h('section',{class:'band'},h('div',{class:'tagwahl',role:'group','aria-label':'Reisetag wählen'},R.tage.map((x,j)=>h('button',{type:'button','data-s':szene(x,j),'aria-pressed':String(i===j),onclick:()=>{tag=j;zeig()}},datum(x.datum)))),h('p',{},`${st}, ${datum(T.datum)}`),h('h1',{},T.titel),so&&h('p',{},`Hell von ${so[0]} bis ${so[1]} Uhr Ortszeit`),bild(szene(T,i),t&&t.hoehe)),
 t&&[werte(t),h('a',{class:'knopf haupt breit',href:'#tour-'+t.id},'Tour ansehen: '+t.name)],
 T.ablauf.length>0&&kopf('zeit','Ablauf'),T.ablauf.length>0&&h('ul',{class:'ablauf'},T.ablauf.map(a=>a[0]?h('li',{},h('span',{},a[0]),h('span',{},a[1])):h('li',{class:'ohne'},a[1]))),
 T.hinweis&&h('div',{class:'feld acht'},ic('not'),h('p',{},T.hinweis)),
 T.ziele.length>0&&[kopf('weg','Das schauen wir an'),T.ziele.map(z=>h('div',{class:'feld'},h('h3',{},z.name),z.text&&h('p',{},z.text),z.lat!=null&&h('div',{class:'reihe'},h('a',{class:'knopf',href:geo(z.lat,z.lng,z.name)},'In Karten-App'))))],
 T.fahrten.length>0&&[kopf('auto','Mit dem Auto'),T.fahrten.map(fahrt)],
 u&&[kopf('bett','Übernachtung'),haus(u)],
 kopf('stift','Notiz'),notiz(T.datum)]},
reise(){const F=R.tage.flatMap(T=>T.fahrten.map(f=>[T,f]));return [R.fluege.length>0&&kopf('flug','Flüge'),R.fluege.map(f=>h('div',{class:'feld'},h('h3',{},`${f.nr}, ${datum(f.tag)}`),h('p',{},`${f.von} → ${f.nach}`),h('p',{class:'leise'},`${f.dauer}, jeweils örtliche Zeit`))),
 kopf('sonne',R.tage.length+' Tage'),h('ul',{class:'liste tage'},R.tage.map((T,j)=>{const t=T.tour&&tour(T.tour);const d=datum(T.datum).split(' ');return h('li',{'data-s':szene(T,j)},h('a',{class:'zeile',href:'#heute',onclick:()=>{tag=j}},h('span',{class:'marke'},h('small',{},d[0]),d[1]),h('b',{},T.titel),h('span',{class:'leise'},[t&&`${komma(t.m/1000)} km, ${t.auf} Hm`,T.schlaf&&unterkunft(T.schlaf).name].filter(Boolean).join(' · ')||'Ohne Tour'),t&&silhouette(t.hoehe,84,40)))})),
 F.length>0&&[kopf('auto','Fahrten'),h('p',{},`Zusammen ${komma(F.reduce((a,x)=>a+x[1].km,0),0)} km. Ohne Internet klappt die Route nur mit geladener Offlinekarte.`),h('ul',{class:'liste'},F.map(([T,f])=>h('li',{},h('p',{},h('b',{},`${datum(T.datum)} ${f.von} → ${f.nach}`)),h('p',{class:'leise'},`${dauerMin(f.min)}, ${komma(f.km,f.km<20?1:0)} km, über ${f.ueber}`))))],
 R.unterkuenfte.length>0&&kopf('bett','Unterkünfte'),R.unterkuenfte.map(haus),R.infos.length>0&&kopf('info','Gut zu wissen'),R.infos.map(x=>h('p',{},h('b',{},x[0]+': '),x[1]))]},
touren(){if(!R.touren.length)return [h('h2',{},'Touren'),h('p',{},'In dieser Reise sind keine Touren hinterlegt.')];return [h('h2',{},R.touren.length+(R.touren.length===1?' Tour, ':' Touren, ')+komma(R.touren.reduce((a,t)=>a+t.m,0)/1000)+' km'),h('ul',{class:'karten'},R.touren.map(t=>h('li',{'data-s':szeneTour(t)},h('a',{href:'#tour-'+t.id},h('span',{class:'himmel'},bild(szeneTour(t),t.hoehe),h('span',{class:'schild'},datum(t.datum))),h('span',{class:'text'},h('b',{},t.name),h('span',{},`${komma(t.m/1000)} km · ${t.auf} Hm · ${dauer(t.sek)}`)))))),h('p',{class:'leise'},'Gehzeiten laut Komoot, ohne Pausen.')]},
tour(id){const t=tour(id);if(!t)return S.touren();const o=linie(t).p[0],so=sonne(t.datum,...o),nah=L.fix&&Date.now()-L.fix.t<36e5?L.fix:null;
 return [h('section',{class:'band'},h('p',{},`${datum(t.datum)}, ab ${t.ab}, ${t.grad}`),h('h1',{},t.name),bild(szeneTour(t),t.hoehe)),werte(t),karte(t,nah),h('p',{class:'leise'},'Nur die Streckenlinie, keine Wege oder Gefahren. Ziehen verschiebt, zwei Finger zoomen.'),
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
 return [h('h2',{},'Wo bin ich?'),t&&h('div',{class:'tagwahl hell',role:'group','aria-label':'Tour wählen'},R.touren.map(x=>h('button',{type:'button',class:'knopf','data-s':szeneTour(x),'aria-pressed':String(x===t),onclick:()=>{wahl=x.id;zeig(true)}},datum(x.datum)))),t&&h('p',{},h('b',{},t.name)),
 h('div',{class:'reihe'},h('button',{type:'button',class:'knopf haupt',onclick:()=>gpsStart(false)},'Standort bestimmen'),aktiv&&gps.dauer?h('button',{type:'button',class:'knopf',onclick:()=>{gpsStopp();gps={lage:'pause',text:''};zeig(true)}},'Mitlaufen beenden'):h('button',{type:'button',class:'knopf',onclick:()=>gpsStart(true)},'Mitlaufen')),
 h('div',{'aria-live':'polite'},gps.lage==='suche'&&h('p',{class:'feld'},'Suche GPS-Signal. Das kann im Freien bis zu drei Minuten dauern.'),gps.lage==='fehler'&&h('div',{class:'feld warn'},h('b',{},'GPS nicht verfügbar'),h('p',{},gps.text),L.fix&&h('p',{},'Unten steht der letzte bekannte Standort.')),aktiv&&gps.dauer&&gps.lage==='ok'&&h('p',{class:'gut'},'Läuft mit, solange das Display an ist.')),
 lage||h('p',{class:'leise'},'Noch kein Standort gespeichert.'),
 h('div',{class:'feld'},h('b',{},'Grenzen'),h('p',{},'GPS braucht kein Internet. In Schluchten kann es um viele Meter falsch liegen. Die App zeigt keine Wege, Abgründe oder Sperrungen und ersetzt weder Garmin noch Karte.'))]},
mehr(){const z=[['#pack','Packliste',zaehl('pack'),'tasche'],['#vorb','Vorbereitung zu Hause',zaehl('vorb'),'haken'],['#notizen','Alle Notizen',Object.values(L.notizen).filter(Boolean).length+' Einträge','stift'],['#wetter','Wetter','nur auf Knopfdruck','sonne'],['#notfall','Notfall','Nummern, Standort, Kontakte','not'],['#app','App und Daten','Offline-Check, Reisedatei','handy']];return [h('h2',{},'Mehr'),h('ul',{class:'kacheln'},z.map(x=>h('li',{'data-s':'v-'+x[0].slice(1)},h('a',{href:x[0]},ic(x[3]),h('b',{},x[1]),h('span',{},x[2])))))]},
pack(){return liste('pack','Packliste',R.packliste)},vorb(){return liste('vorb','Vorbereitung im WLAN',R.vorbereitung)},
notizen(){const text=()=>R.tage.filter(T=>L.notizen[T.datum]).map(T=>`${datum(T.datum)} ${T.titel}\n${L.notizen[T.datum]}`).join('\n\n');return [h('h2',{},'Notizen'),h('p',{class:'leise'},'Nur auf diesem Handy gespeichert.'),R.tage.map(T=>[h('h3',{},`${datum(T.datum)} ${T.titel}`),notiz(T.datum)]),h('div',{class:'reihe'},h('button',{type:'button',class:'knopf',onclick:e=>kopiere(text()||'Keine Notizen',e.target)},'Alle Notizen kopieren'))]},
wetter(){const w=L.wetter,m=h('p',{'aria-live':'polite'});const holen=async b=>{b.disabled=true;m.textContent='Lade…';const u=R.unterkuenfte,url='https://api.open-meteo.com/v1/forecast?latitude='+u.map(x=>x.lat.toFixed(2)).join()+'&longitude='+u.map(x=>x.lng.toFixed(2)).join()+'&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=GMT&forecast_days=9';
  try{const a=new AbortController(),z=setTimeout(()=>a.abort(),25e3),r=await fetch(url,{signal:a.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});const t=await r.text();clearTimeout(z);if(!r.ok)throw 0;const d=JSON.parse(t);L.wetter={t:Date.now(),d:(Array.isArray(d)?d:[d]).map(x=>x.daily)};L.verbrauch.push([Date.now(),'Wetter',t.length+1500]);sichern();zeig()}catch(e){m.textContent='Kein Abruf möglich. Der gespeicherte Stand bleibt.';b.disabled=false}};
 return [h('h2',{},'Wetter'),h('p',{},'Lädt nur, wenn du tippst. Ein Abruf braucht wenige Kilobyte.'),h('button',{type:'button',class:'knopf haupt',onclick:e=>holen(e.target)},'Wetter jetzt laden'),m,
 w?[h('p',{class:'leise'},`Stand: ${datum(new Date(w.t).toISOString().slice(0,10))}, ${uhr(w.t)} Uhr Ortszeit (${vor(w.t)})`),R.unterkuenfte.map((u,i)=>{const d=w.d[i];const z=d&&d.time.map((x,j)=>[x,j]).filter(x=>x[0]>=u.von&&x[0]<=u.bis);return h('section',{},h('h3',{},u.ort),z&&z.length?h('table',{class:'wetter'},h('tr',{},['Tag','Temperatur','Regen','Wind'].map(x=>h('th',{},x))),z.map(([x,j])=>h('tr',{},h('td',{},datum(x)),h('td',{},h('span',{class:'grad '+(d.temperature_2m_max[j]<12?'g1':d.temperature_2m_max[j]<18?'g2':d.temperature_2m_max[j]<25?'g3':'g4')},`${Math.round(d.temperature_2m_min[j])} bis ${Math.round(d.temperature_2m_max[j])} °C`)),h('td',{},`${d.precipitation_probability_max[j]??'?'} %, ${komma(d.precipitation_sum[j]||0)} mm`),h('td',{},Math.round(d.wind_speed_10m_max[j])+' km/h')))):h('p',{class:'leise'},'Für diese Tage liegt noch keine Vorhersage vor.'))})]:h('p',{class:'leise'},'Noch kein Wetter gespeichert.'),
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
const liste=(a,titel,fest)=>{const fuell=h('i',{}),bal=()=>{const l=[...fest,...L.eigene[a]];fuell.style.width=(l.length?l.filter(x=>L.haken[a+x]).length/l.length*100:0)+'%'};bal();const z=h('p',{class:'leise','aria-live':'polite'},zaehl(a)),n=h('input',{type:'text',id:'neu',placeholder:'Eigener Punkt'});const eins=(x,ei)=>h('li',{},h('label',{},h('input',{type:'checkbox',an:!!L.haken[a+x],onchange:e=>{L.haken[a+x]=e.target.checked;sichern();z.textContent=zaehl(a);bal()}}),h('span',{},x)),ei&&h('button',{type:'button',class:'weg','aria-label':x+' löschen',onclick:()=>{L.eigene[a]=L.eigene[a].filter(y=>y!==x);delete L.haken[a+x];sichern();zeig(true)}},'✕'));
 const neu=()=>{const v=n.value.trim();if(v&&!L.eigene[a].includes(v)&&!fest.includes(v)){L.eigene[a].push(v);sichern();zeig(true)}};return [h('h2',{},titel),z,h('div',{class:'balken','aria-hidden':'true'},fuell),h('ul',{class:'liste haken'},fest.map(x=>eins(x)),L.eigene[a].map(x=>eins(x,true))),h('div',{class:'feld'},h('label',{for:'neu'},'Punkt hinzufügen'),h('p',{},n),h('button',{type:'button',class:'knopf',onclick:neu},'Hinzufügen'))]};
const notiz=d=>h('textarea',{id:'n-'+d,'aria-label':'Notiz '+datum(d),placeholder:'Was war heute?',wert:L.notizen[d]||'',oninput:e=>{L.notizen[d]=e.target.value;if(!sichern())e.target.setAttribute('aria-invalid','true')}});

/* ---------- Rahmen ---------- */
const TITEL={reise:'Reiseplan',touren:'Touren',tour:'Tour',standort:'Standort',mehr:'Mehr',pack:'Packliste',vorb:'Vorbereitung',notizen:'Notizen',wetter:'Wetter',notfall:'Notfall',app:'App und Daten'};
const zeig=bleib=>{const y=scrollY,[v,id]=(location.hash.slice(1)||'heute').split('-'),n=S[v]?v:'heute';kartenNeu=null;const M=$('main'),tt=n==='tour'&&R&&tour(id);document.documentElement.dataset.s=!R?'start':n==='heute'?szene(R.tage[tagIndex()],tagIndex()):tt?szeneTour(tt):'v-'+n;const mf=$('meta[name=theme-color]');if(mf)mf.content=farbe('--band');
 $('#titel').textContent=R?(TITEL[n]||R.titel):'Reisebegleiter';const unter=['pack','vorb','notizen','wetter','notfall','app','tour'].includes(n);$('#zurueck').hidden=!unter||!R;$('#zurueck').href=n==='tour'?'#touren':'#mehr';$('#sos').hidden=!R;$('nav').hidden=!R;$('nav a[href="#touren"]').hidden=!R||!R.touren.length;
 document.querySelectorAll('nav a').forEach(a=>{const h=a.getAttribute('href').slice(1),an=h===n||(n==='tour'&&h==='touren')||(unter&&n!=='tour'&&h==='mehr');an?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 const inh=R?S[n](id):[h('section',{class:'band willkommen'},h('h1',{},'Willkommen'),h('p',{},'Dein Reisebegleiter für unterwegs, auch ohne Internet.'),titelbild()),h('p',{},'Die App ist noch leer. Lade einmal deine Reisedatei. Sie bleibt nur auf diesem Handy.'),einleser()];
 M.replaceChildren(...[!speicherOk&&h('p',{class:'feld warn'},h('b',{},'Speichern klappt nicht. '),'Notizen gehen verloren.'),inh].flat(9).filter(x=>x!=null&&x!==false));scrollTo(0,bleib?y:0);const g=M.querySelector('.tagwahl [aria-pressed=true]');if(g)g.parentNode.scrollLeft=g.offsetLeft-g.parentNode.offsetLeft-60};
addEventListener('hashchange',()=>{if(!['#standort','#notfall'].includes(location.hash))gpsStopp();zeig()});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();anfrage=e;if(location.hash==='#app')zeig(true)});
if('serviceWorker' in navigator&&!window.VORSCHAU&&location.protocol.startsWith('http'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'all'}).then(()=>{if(!L.verbrauch.length){L.verbrauch.push([Date.now(),'App-Download',5e4]);sichern()}}).catch(()=>{}));
zeig();start();
}
