'use strict';
// The print is built in paper coordinates. A seeded brush keeps every replay identical.
const W=1600,H=780,PI=Math.PI,TAU=2*PI;
const cream='#eee6d4', black='#202521', carbon='#303630';
let seed=0x281719;
function rand(){seed|=0;seed=seed+0x6D2B79F5|0;let n=Math.imul(seed^seed>>>15,1|seed);n=n+Math.imul(n^n>>>7,61|n)^n;return ((n^n>>>14)>>>0)/4294967296}
const R=(a,b)=>a+(b-a)*rand(), pick=a=>a[Math.floor(rand()*a.length)], mix=(a,b,t)=>a+(b-a)*t, clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const noiseTable=Array.from({length:8192},rand);
function noise(x,y=0){let ix=Math.floor(x),iy=Math.floor(y);let u=ease(x-ix),v=ease(y-iy);let i=ix+iy*137;return mix(mix(noiseTable[i&8191],noiseTable[(i+1)&8191],u),mix(noiseTable[(i+137)&8191],noiseTable[(i+138)&8191],u),v)}
const signed=(x,y=0)=>noise(x,y)*2-1;
function fb(x,y=0){return .6*signed(x,y)+.28*signed(x*2.1,y*2.1+3)+.12*signed(x*5.4,y*5.4+62)}
const point=(x,y)=>({x,y}), blend=(a,b,t)=>point(mix(a.x,b.x,t),mix(a.y,b.y,t));
function spline(arr,t){
  const q=clamp(t)*(arr.length-1), i=Math.min(arr.length-2,Math.floor(q)), f=q-i;
  const a=arr[Math.max(0,i-1)],b=arr[i],c=arr[i+1],d=arr[Math.min(arr.length-1,i+2)];
  const s=(a,b,c,d)=>.5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f*f*f);
  return point(s(a[0],b[0],c[0],d[0]),s(a[1],b[1],c[1],d[1]));
}
function pathFrom(arr){return t=>spline(arr,t)}
function tangent(fn,t){let a=fn(clamp(t-.001)),b=fn(clamp(t+.001));let d=Math.hypot(b.x-a.x,b.y-a.y)||1;return point((b.x-a.x)/d,(b.y-a.y)/d)}
function normal(fn,t){let v=tangent(fn,t);return point(v.y,-v.x)}
function trace(c,fn,steps=80,move=true){for(let i=0;i<=steps;i++){let p=fn(i/steps);if(move&&i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y)}}
function line(c,fn,color,width=1,n=65){c.beginPath();trace(c,fn,n);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
function poly(c,pts,col){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fillStyle=col;c.fill()}
function oval(c,x,y,rx,ry,a,col){if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,a,0,TAU);c.fillStyle=col;c.fill()}
function dab(c,x,y,r,col,ratio=.85,tilt=0){
  c.save();c.translate(x,y);c.rotate(tilt);c.scale(1,ratio);c.beginPath();
  const k=R(0,500);for(let i=0;i<=16;i++){
    const a=i*TAU/16,rad=r*(1+.21*signed(Math.cos(a)*2+k,Math.sin(a)*2+17));
    if(i===0)c.moveTo(rad,0);else c.lineTo(rad*Math.cos(a),rad*Math.sin(a));
  }c.fillStyle=col;c.fill();c.restore();
}
// A loaded brush spreads at its belly, leaves a ragged edge, and lifts to a hairline.
function brush(c,fn,width,col,options={}){
  const n=options.n||55, k=R(0,1900),edges=[[],[]],taper=options.taper??.62;
  let prior=fn(0);
  for(let i=0;i<=n;i++){
    let t=i/n,p=fn(t),next=fn(Math.min(1,t+1/n)),dx=next.x-prior.x,dy=next.y-prior.y,d=Math.hypot(dx,dy)||1;
    let tip=Math.pow(Math.max(.001,Math.sin(PI*t)),taper);
    let w=width*.5*tip*(.66+.50*noise(t*5,k)+.20*signed(t*36,k));
    let l=w*(1+.14*signed(t*82,k+6)),r=w*(1+.15*signed(t*73,k+17));
    edges[0].push([p.x-dy/d*l,p.y+dx/d*l]);edges[1].push([p.x+dy/d*r,p.y-dx/d*r]);prior=p;
  }poly(c,edges[0].concat(edges[1].reverse()),col);
}
function roughSkyline(pts,amp=4,spacing=3){
  let out=[],k=R(0,100);
  for(let i=0;i<pts.length-1;i++){
    const [x0,y0]=pts[i],[x1,y1]=pts[i+1];let n=Math.max(1,Math.ceil((x1-x0)/spacing));
    for(let j=0;j<n;j++){let u=j/n,x=mix(x0,x1,u);
      out.push([x,mix(y0,y1,u)+amp*(fb(x*.025,k)+.20*signed(x*.44,k))]);}
  }out.push(pts.at(-1));return out;
}
function skylineAt(pts,x){let a=0,b=pts.length-1;while(b-a>1){let m=(a+b)>>1;if(pts[m][0]>x)b=m;else a=m}let [x0,y0]=pts[a],[x1,y1]=pts[b];return mix(y0,y1,clamp((x-x0)/(x1-x0)))}
const makeCanvas=(w,h)=>{let v=document.createElement('canvas');v.width=w;v.height=h;return v};
const rasterScale=Math.min(1.5,Math.max(1.15,window.innerWidth*devicePixelRatio/W));
function newLayer(paint){
  let cv=makeCanvas(Math.round(W*rasterScale),Math.round(H*rasterScale)),c=cv.getContext('2d');
  c.scale(cv.width/W,cv.height/H);c.lineJoin='round';c.lineCap='round';paint(c);return cv;
}
function sun(c){
  const cx=1008,cy=228,r=188, k=R(0,220);
  let halo=c.createRadialGradient(cx,cy,r-2,cx,cy,r+13);halo.addColorStop(0,'#c45a3830');halo.addColorStop(.43,'#c45a380e');halo.addColorStop(1,'#c45a3800');
  c.fillStyle=halo;c.fillRect(cx-r-14,cy-r-14,r*2+28,r*2+28);
  let rim=[];for(let i=0;i<1100;i++){let a=i/1100*TAU,dx=Math.cos(a),dy=Math.sin(a),rr=r+fb(dx*28+k,dy*28)*1.8+R(-.55,.55);rim.push([cx+dx*rr,cy+dy*rr]);}
  c.save();poly(c,rim,'#b83f2a');c.clip();
  let g=c.createLinearGradient(900,57,1060,411);g.addColorStop(0,'#b73824');g.addColorStop(.58,'#c2422b');g.addColorStop(1,'#cc5c40');c.fillStyle=g;c.fillRect(cx-r-3,cy-r-3,2*r+6,2*r+6);
  for(let i=0;i<9100;i++){
    let x=R(-r,r),y=R(-r,r);if(x*x+y*y>r*r)continue;
    let v=noise(x*.026,y*.033);
    if(rand()<.23+v*.40){let b=R(.17,1.1)*(v+.25);oval(c,cx+x,cy+y,b,b*R(.45,1.4),0,pick(['#f3c6a34a','#fcdfbd38','#79261520','#e69a752f']));}
  }
  for(let i=0;i<112;i++){let y=R(cy-r,cy+r),x=R(cx-r,cx+r),len=R(3,21),ang=R(-.12,.06);brush(c,t=>point(x+t*len,y+t*len*ang+Math.sin(t*3)*.5),R(.2,.8),'#f5daba48',{n:9});}
  c.restore();
  for(let i=0;i<650;i++){let a=R(0,TAU),rr=r+Math.pow(rand(),3)*4;oval(c,cx+Math.cos(a)*rr,cy+Math.sin(a)*rr,R(.12,.67),R(.1,.55),0,'#b84a302e')}
}
function mountain(c){
  // Distant hills appear through several dilutions of the same grey ink.
  let far=roughSkyline([[-20,455],[130,426],[204,403],[283,412],[375,377],[490,402],[580,381],[660,407],[736,389],[874,408],[985,369],[1080,393],[1224,332],[1305,348],[1385,320],[1450,348],[1550,322],[1620,330]],13);
  poly(c,[...far,[1620,532],[-20,532]],'#a2a29770');
  const ridge=roughSkyline([[281,478],[438,450],[526,435],[622,408],[697,376],[765,347],[818,315],[852,291],[886,261],[914,238],[923,233],[930,236],[940,232],[954,233],[962,229],[978,243],[999,264],[1034,300],[1074,333],[1128,364],[1202,387],[1284,416],[1410,444],[1577,473]],5,2);
  c.save();poly(c,[...ridge,[1608,501],[242,501]],'#95998e');c.clip();
  const g=c.createLinearGradient(0,235,0,490);g.addColorStop(0,'#9b9e91');g.addColorStop(.36,'#868b81');g.addColorStop(.76,'#adb0a3');g.addColorStop(1,'#dad6c5');c.fillStyle=g;c.fillRect(220,200,1390,310);
  // Broken shadow planes establish one lit shoulder and the deep eastern gullies.
  const facets=[
    [[941,232],[951,249],[964,270],[974,313],[1000,351],[980,344],[954,304],[946,272]],
    [[963,233],[991,264],[1008,303],[1037,340],[1082,379],[1053,368],[1002,331],[981,291]],
    [[931,239],[917,269],[903,300],[877,327],[853,362],[801,391],[842,350],[883,304]],
    [[954,254],[970,291],[982,346],[1000,369],[985,366],[963,334],[958,296]]
  ];
  for(let f of facets)poly(c,f,'#4f5c5063');
  // Irregular facets share a summit and fan into the foothills.
  for(let i=0;i<120;i++){
    let u=R(-1,1),x=945+u*R(13,32),y=R(229,243),end=945+u*R(260,620);
    let len=R(.34,1),phase=R(0,10),bend=R(1.2,2.3),w=R(2,25);
    let f=t=>{let v=t*len;return point(mix(x,end,Math.pow(v,bend))+fb(v*9,phase)*v*10,y+v*(495-y))};
    brush(c,f,w,pick(['#48544956','#f3edda5c','#535d544b','#6c746632','#f3edda4f']),{n:50});
  }
  let snow=roughSkyline([[693,362],[769,331],[798,330],[827,306],[817,325],[845,305],[867,296],[865,307],[888,281],[884,304],[899,294],[911,302],[926,287],[932,304],[940,291],[954,305],[951,284],[964,297],[967,284],[985,305],[984,293],[1008,308],[1048,329],[1032,308],[1070,329],[1100,334]],10,1.8);
  poly(c,[[648,190],[1120,190],...snow.reverse()],'#eee8d8');
  for(let i=0;i<135;i++){
    let x=R(788,1110),y=skylineAt(ridge,x)+R(0,42),d=(x-947)/90,dist=R(5,36),j=R(0,500);
    brush(c,t=>point(x+d*t*dist+(fb(t*5,j)-fb(0,j))*2.8,y+t*dist*.72),R(.6,4.8),pick(['#38453c8c','#6b73678f','#90938777','#f7f0dd80']),{n:17})
  }
  for(let i=0;i<135;i++){
    let x=R(667,1199),y=skylineAt(ridge,x)+R(15,86),len=R(9,54),dist=(x-945)*.33+R(-10,10),k=R(0,300);
    brush(c,t=>point(x+dist*t+fb(t*6,k)*4,y+t*len),R(.65,3.6),pick(['#5b665654','#e4e3d092','#6b746461','#d3d5c4a6']),{n:19});
  }
  for(let i=0;i<2100;i++){let x=R(495,1360),y=R(239,488);oval(c,x,y,R(.25,1),R(.2,.68),0,pick(['#f9f0db41','#5f695a2a']))}
  c.restore();
  for(let j=0;j<2;j++){let h=roughSkyline([[-30,473],[170,444],[312,460],[472,428],[563,448],[677,431],[732,438],[822,423],[918,438],[1044,410],[1144,414],[1256,394],[1340,418],[1470,409],[1610,425]].map(([x,y])=>[x,y+j*21]),12);poly(c,[...h,[1620,500],[-40,500]],j?'#afb1a5b0':'#7f887c83')}
}
function sea(c){
  let g=c.createLinearGradient(0,456,0,710);g.addColorStop(0,'#e4dfcc');g.addColorStop(.45,'#cbcdbe');g.addColorStop(1,'#9baba0');c.fillStyle=g;c.fillRect(-20,459,W+40,365);
  for(let k=0;k<760;k++){
    let x=R(-120,1610),y=R(457,758),l=R(5,85)*(1+(y-457)/250),h=R(.35,1.2)*(1+(y-457)/125),s=R(0,105),a=R(.05,.36);
    brush(c,t=>point(x+t*l,y+fb(t*4,s)*h*1.3),h,'rgba(59,72,64,'+a+')',{n:14})
  }
}
function pine(c,x,y,size,flip=1){
  c.save();c.translate(x,y);c.scale(size*flip,size);
  let trunk=pathFrom([[0,2],[-2,-6],[1,-14],[1,-21],[-1,-29],[2,-39]]);
  brush(c,trunk,3.6,'#20271f',{n:19,taper:.27});
  for(let j=0;j<7;j++){
    let h=-7-j*4.2,side=j%2?1:-1,l=(27-j*2.5)*R(.76,1.19),end=side*l;
    brush(c,pathFrom([[0,h],[end*.32,h+1.4],[end*.7,h-3.2],[end,h-5.4]]),2.2,'#232b23',{n:16});
    for(let k=0;k<13;k++){let u=rand(),px=end*(.22+u*.83),py=h-3.7-u*2.1;
      dab(c,px+R(-1,1),py-R(0,3),R(2.4,6),'#30372d',R(.28,.6),R(-.22,.12))}
  }
  dab(c,2,-40,7,'#30362c',.51);c.restore();
}
function island(c){
  let shore=roughSkyline([[1010,484],[1064,479],[1100,465],[1131,470],[1161,451],[1197,451],[1213,433],[1246,438],[1273,419],[1310,415],[1330,405],[1388,404],[1414,393],[1435,401],[1476,383],[1510,372],[1544,379],[1610,354]],5.8,2);
  let floor=roughSkyline([[1010,485],[1060,487],[1110,484],[1130,491],[1190,489],[1230,495],[1280,489],[1320,496],[1388,492],[1433,501],[1482,492],[1530,501],[1630,499]],5,2.9);
  c.save();poly(c,[...shore,...floor.slice().reverse()],'#444b40');c.clip();
  for(let i=0;i<490;i++){
    let x=R(1010,1640),y=R(skylineAt(shore,x)-4,499),l=R(8,59),drop=R(5,34),s=R(0,140),dir=rand()<.8?-1:1;
    brush(c,t=>point(x+dir*t*l+fb(t*8,s)*3,y+t*drop+fb(t*6,s+8)*1.8),R(.7,9),pick(['#afb0a1','#858b7b','#21291f','#293126','#b9baaa','#596052']),{n:16})
  }c.restore();
  for(let i=0;i<83;i++){let x=R(1090,1650),sz=R(.1,.55)*clamp((x-1060)/240,.18,1);pine(c,x,skylineAt(shore,x)+1,sz,pick([-1,1]))}
  [[1222,.64],[1260,.53],[1283,.88],[1410,.61],[1439,1.03],[1453,.71],[1511,1.3],[1560,.86]].forEach(([x,s])=>pine(c,x,skylineAt(shore,x)+1,s,pick([-1,1])));
  for(let j=0;j<93;j++){let x=R(1060,1620),y=skylineAt(floor,x)+R(2,20),l=R(2,31);brush(c,t=>point(x+t*l,y+Math.sin(t*PI)*.7),R(.4,1.6),'#464e415c',{n:9})}
}
function pagoda(c){
  c.save();c.translate(1351,406);c.scale(1.04,1.04);
  const ink='#22271f',trim='#9a9987';
  poly(c,[[-40,1],[41,1],[37,-4],[-37,-4]],ink);
  for(let i=0;i<5;i++){
    let y=-8-i*26, w=50-i*6.5,body=w*.52;
    poly(c,[[-body,y+4],[body,y+4],[body*.90,y-18],[-body*.90,y-18]],'#42473b');
    for(let j=0;j<6;j++){let x=mix(-body,body,j/5);c.fillStyle=ink;c.fillRect(x-1.05,y-16,2.1,19);if(j<5){c.fillStyle='#bbb6a365';c.fillRect(x+2,y-13,Math.max(1,body*.16),8)}}
    c.fillStyle='#292d24';c.fillRect(-body-4,y+1,2*body+8,2);c.fillStyle=trim;c.fillRect(-body-4,y-.3,2*body+8,.8);
    let roof=y-15;
    c.fillStyle=ink;c.beginPath();c.moveTo(-w,roof-8);c.bezierCurveTo(-w*.87,roof-4,-w*.65,roof-7,-w*.37,roof-11);
    c.quadraticCurveTo(-w*.15,roof-15,0,roof-22);c.quadraticCurveTo(w*.34,roof-11,w*.56,roof-9);
    c.quadraticCurveTo(w*.90,roof-4,w,roof-9);c.bezierCurveTo(w*.92,roof-2,w*.85,roof-1,w*.78,roof);
    c.quadraticCurveTo(0,roof+4,-w*.84,roof);c.closePath();c.fill();
    brush(c,pathFrom([[-w+1,roof-7],[-w*.7,roof-4],[0,roof-2],[w*.73,roof-4],[w-1,roof-8]]),1.35,'#d6d1bc',{n:35});
    for(let j=-6;j<=6;j++){let x=j*w/8;line(c,t=>point(mix(x*.32,x,t),mix(roof-13,roof-4,t)+Math.sin(t*PI)*1.2),'#abb09b55',.6,5)}
    if(i===0){for(let j=0;j<8;j++){c.fillStyle='#8d5542';c.fillRect(-body-4+j*8,y-3,1,6)}}
  }
  brush(c,t=>point(.3+t*.3,-144-t*37),2.1,ink,{n:14,taper:.14});
  for(let j=0;j<8;j++){let r=4.3-j*.31;oval(c,.4,-146-j*3,r,1.05,0,ink)}
  dab(c,.55,-174.4,2.5,ink,1.1);c.restore();
}
const outer=pathFrom([[-125,498],[-10,426],[90,328],[180,232],[278,163],[367,126],[450,116],[506,124],[554,149],[586,185],[601,221]]);
const ear=pathFrom([[-170,876],[-27,781],[101,686],[207,575],[271,447],[305,339],[344,263],[389,216],[436,189],[472,181],[499,195]]);
const pocket=pathFrom([[601,221],[585,205],[552,192],[516,193],[483,208],[460,242],[455,289],[474,341],[518,393],[588,441],[686,484],[800,510],[915,520],[1037,509],[1147,491],[1253,494],[1383,519],[1503,527],[1638,507]]);
function surface(c){
  c.beginPath(); trace(c,outer,180);trace(c,pocket,240,false);c.lineTo(1660,850);c.lineTo(-200,850);c.closePath();
}
// Flow lines interpolate between the back of the swell and the hollow of its breaking lip.
function flow(a,b,u,t,k){
  let wobble=.061*Math.sin(PI*clamp(u))*(fb(t*4,u*5+k)*1.4+.56*Math.sin(t*10+u*7));
  let p=blend(a(t),b(t),u+wobble);
  p.x+=fb(t*11,u*2+k)*7.5;p.y+=fb(t*15,u*3+k+41)*6.2;
  return p;
}
function currents(c,at,opt){
  const {count,large,thin}=opt, field=opt.field||0;
  // Broad adjoining sweeps establish the body of the water before the split bristles.
  for(let i=0;i<count;i++){
    let u=R(-.035,1.03),start=R(-.13,.68),len=R(.19,1.23),k=R(0,300),w=R(3,opt.max||26)*(.65+.6*noise(u*4));
    let begin=clamp(start),endAt=clamp(start+len);
    let f=s=>at(u,mix(begin,endAt,s),field);
    brush(c,f,w,pick(large),{n:Math.ceil(len*100),taper:R(.38,1.48)});
    if(rand()<.62){
      let offset=R(-.007,.007),color=pick(thin),end=R(.3,.92);
      brush(c,s=>at(u+offset,mix(begin,mix(begin,endAt,end),s),field+.006),R(.6,1.8),color,{n:55});
    }
  }
  for(let i=0;i<count*(opt.hairs||1.5);i++){
    const u=R(-.015,1.02),start=R(0,.96),len=Math.min(1-start,R(.014,.37)),group=rand()<.22?Math.floor(R(2,5)):1, col=pick(thin);
    for(let j=0;j<group;j++){
      const v=u+j*.0023;
      brush(c,s=>at(v,start+s*len,field),R(.3,1.65),col,{n:Math.ceil(len*100)+4,taper:R(.25,.88)});
    }
  }
}
// Each returning current follows a different elliptical orbit through the hollow,
// then flattens into the surface. The arch and the trough have a common tangent.
function returnCurrent(u,t,k){
  const phase=.57,cu=u+.020*fb(t*4,u*4+k)*Math.sin(PI*u);
  const cx=689-94*cu,cy=283+45*cu,rx=235+485*cu,down=209+208*cu;
  let x,y;
  if(t<phase){
    let a=-PI*.5-PI*t/phase,v=Math.sin(a);
    x=cx+rx*Math.cos(a);y=cy+v*(v<0?101+224*cu:down);
  }else{
    const v=(t-phase)/(1-phase);x=mix(cx,1685,v);
    y=cy+down+ease(v/.22)*(15*Math.sin(v*6.5+cu*3)-14*Math.sin(v*11+cu*1.7)+5*Math.sin(v*17-cu*2));
  }
  const f=Math.sin(t*PI);
  return point(x+f*fb(t*11,u*5+k)*6,y+f*fb(t*12,u*5+k+7)*7);
}
function wave(c){
  c.save();surface(c);c.fillStyle='#222823';c.fill();c.clip();
  currents(c,returnCurrent,{count:172,max:41,field:19,large:['#232722','#161b18','#343b34','#5d6259','#41473f','#929387','#1b211b','#a7ac9d','#484e46'],thin:['#d3d3c0','#8e9586','#d5d5c3','#535b51','#252a24','#adb4a3','#131814']});
  c.beginPath();trace(c,outer,160);trace(c,t=>ear(1-t),160,false);c.closePath();c.fillStyle='#222721';c.fill();
  currents(c,(u,t,k)=>flow(outer,ear,u,t,k),{count:155,max:47,field:7,large:['#2b302a','#1b201d','#111713','#4f544d','#767c71','#a1a496','#3d433c','#141a16','#646b61','#c0c2b3'],thin:['#d3d2c0','#91968a','#ebe5d1','#656e63','#232921','#b9bcac','#131815']});
  // Broken veins wind across adjacent strokes as the water turns over the crest.
  for(let j=0;j<76;j++){
    const u=R(.04,.92),begin=R(.025,.67),span=R(.06,.32),phase=R(0,200);
    const root=t=>flow(outer,ear,u+.030*fb(t*4,phase)+.031*t,begin+span*t,7);
    brush(c,root,R(.8,3.7),pick(['#a3a797','#c6c8b5','#7e8477','#d1d2bd']),{n:38});
    if(j%4===0){let p=root(.45),q=root(.82),v=normal(root,.57);brush(c,t=>point(mix(p.x,q.x,t)+v.x*8*Math.sin(t*PI),mix(p.y,q.y,t)+v.y*8*Math.sin(t*PI)),1.35,'#aeb5a4',{n:22});}
  }
  // Long bristle scars break up the broad bands. Patches share one direction
  // but vary from unbroken ink to the faint, forked tail of a nearly dry brush.
  for(let g=0;g<150;g++){
    let back=rand()<.58,fld=back?7:19;
    let u=R(.03,.96),begin=R(.02,.87),span=R(.04,.21),k=R(0,250),dark=rand()<.52;
    for(let j=0;j<Math.floor(R(3,12));j++){
      let du=R(-.015,.015),s0=R(0,.43),s1=R(.64,1),col=dark?pick(['#101410b8','#222721a6','#2f332db3']):pick(['#dedbca8c','#d2d4c2a6','#ece8d385']);
      brush(c,t=>{let vv=u+du+fb(t*3,k)*.004,tt=begin+span*mix(s0,s1,t);return back?flow(outer,ear,vv,tt,fld):returnCurrent(vv,tt,fld)},R(.3,1.75),col,{n:22,taper:R(.21,.9)});
    }
  }
  // A few foam veins split and rejoin as the sheet of water climbs the back of the wave.
  for(let i=0;i<23;i++){
    const t0=R(.10,.75),u=R(.035,.29),span=R(.035,.13),gap=R(.013,.042),k=R(0,200);
    const vein=(t,side)=>flow(outer,ear,u+side*gap*Math.sin(PI*t)+.006*fb(t*6,k),t0+t*span,7);
    brush(c,t=>vein(t,1),R(.8,2.6),'#d4d6c6',{n:26});
    if(i%3===0)brush(c,t=>vein(t,-.6),R(.7,1.6),'#d9dac8',{n:26});
  }
  // Small catches of pale paper survive in the dry side of the stroke.
  for(let i=0;i<7400;i++){
    let x=R(-5,W+5),y=R(115,790),v=noise(x*.022,y*.038);
    if(v>.44){let w=R(.15,1.38)*v;oval(c,x,y,w,w*R(.3,.86),R(-.9,.45),pick(['#e6e1cc57','#c7cebd61','#141c1759','#ecebd452']))}
  }c.restore();
}
// A foam finger is a tapering, curled filament. Branches split along its outside edge.
function finger(c,x,y,angle,length,width,bend,col,level=0){
  const ax=Math.cos(angle),ay=Math.sin(angle),sideX=-ay,sideY=ax,k=R(0,600);
  const f=t=>{const straight=length*(Math.sin(t*1.65)*.72+t*.29),turn=length*bend*t*t;
    return point(x+ax*straight+sideX*turn+fb(t*7,k)*width*.11,y+ay*straight+sideY*turn+fb(t*7,k+2)*width*.11)};
  let l=[],r=[];for(let i=0;i<=19;i++){
    let t=i/19,p=f(t),v=normal(f,t),w=width*Math.pow(1-t,.64)*(.72+.34*noise(t*6,k));
    l.push([p.x+v.x*w*.55,p.y+v.y*w*.55]);r.push([p.x-v.x*w*.53,p.y-v.y*w*.53]);
  }
  let pts=l.concat(r.reverse());poly(c,pts,col);c.strokeStyle='#30372dda';c.lineWidth=level?.61:.95;c.stroke();
  if(level===0){let parts=length>22?2:1;for(let j=0;j<parts;j++){
    let t=R(.22,.7),p=f(t),v=tangent(f,t);
    finger(c,p.x,p.y,Math.atan2(v.y,v.x)+R(-.8,-.35),length*R(.30,.63),width*R(.32,.60),bend*R(.65,1.4),col,1);
  }}
}
function foam(c){
  const texture=makeCanvas(Math.round(W*rasterScale),Math.round(520*rasterScale));
  const ink=texture.getContext('2d');ink.scale(rasterScale,rasterScale);ink.lineJoin='round';
  const foamColor='#f2eddf';
  const top=[],bottom=[];
  for(let i=0;i<=460;i++){
    const t=mix(.06,1,i/460),p=outer(t),n=normal(outer,t),mass=ease((t-.05)/.70);
    let a=(2+15*mass)*(1+.73*fb(t*44,13))+.9*signed(t*870,5);
    let b=(3+27*mass)*(1+.76*fb(t*59,64))+.9*signed(t*780,47);
    top.push([p.x+n.x*a,p.y+n.y*a]);bottom.push([p.x-n.x*b,p.y-n.y*b]);
  }poly(ink,top.concat(bottom.reverse()),foamColor);
  // The branching tips share a continuous silhouette; only their outside edges hold ink.
  function hook(x,y,v,n,L,lift,width,branch){
    const sweep=R(.61,1.1),curve=R(2.02,2.85),k=R(0,120);
    const f=t=>{let a=L*(.19*t+sweep*t*t),b=lift*(Math.sin(t*curve)+.10*t);
      return point(x+v.x*a+n.x*b+fb(t*5,k)*width*.12,y+v.y*a+n.y*b+fb(t*5,k+7)*width*.12)};
    let left=[],right=[];
    for(let j=0;j<=33;j++){let t=j/33,p=f(t),no=normal(f,t),w=width*Math.pow(1-t,.72)*(.73+.29*noise(t*7,k));
      left.push([p.x+no.x*w*.59,p.y+no.y*w*.59]);right.push([p.x-no.x*w*.51,p.y-no.y*w*.51]);}
    poly(ink,left.concat(right.reverse()),foamColor);
    if(branch){for(let j=0;j<branch;j++){let u=R(.27,.7),p=f(u);hook(p.x,p.y,v,n,L*R(.28,.62),lift*R(.24,.58)*(j===1?-.68:1),width*R(.31,.58),0)}}
    return f;
  }
  // Foam piles up in unequal clusters, then shears forward into hooks and airborne drops.
  for(let i=0;i<40;i++){
    let t=.135+.862*(i+R(-.34,.34))/40,p=outer(t),v=tangent(outer,t),n=normal(outer,t);
    let size=(.27+.98*ease(t/.78))*(.54+.66*noise(t*27,17));
    let rise=R(12,42)*size,reach=R(14,47)*size,offset=R(-5,4);
    if(i===26||i===31||i===38){rise*=1.4;reach*=1.17}
    hook(p.x+n.x*offset,p.y+n.y*offset,v,n,reach,rise,R(13,29)*size,Math.floor(R(1,4)));
  }
  for(let i=0;i<45;i++){
    let t=R(.19,1),p=outer(t),v=tangent(outer,t),n=normal(outer,t),len=R(8,34)*(.4+.76*t);
    hook(p.x-n.x*R(3,12),p.y-n.y*R(3,12),point(-v.x,-v.y),point(-n.x,-n.y),len*.66,len*.72,R(4,12),i%3===0?1:0);
  }
  // A few trapped bubbles break through the white, with grey pigment collected along one side.
  ink.save();ink.globalCompositeOperation='source-atop';
  for(let i=0;i<160;i++){
    let t=R(.2,1),p=outer(t),v=tangent(outer,t),n=normal(outer,t),off=R(-23,15)*t;
    let x=p.x+n.x*off,y=p.y+n.y*off,l=R(3,11),h=R(1.5,4);
    brush(ink,s=>point(x+v.x*s*l+n.x*Math.sin(s*PI)*h,y+v.y*s*l+n.y*Math.sin(s*PI)*h),R(.6,2.4),pick(['#969c8d','#b3b8a9','#c6c9b9']),{n:13});
  }
  ink.restore();ink.globalCompositeOperation='destination-out';
  for(let i=0;i<90;i++){
    let t=R(.25,1),p=outer(t),v=tangent(outer,t),n=normal(outer,t),off=R(-25,4)*t;
    let x=p.x+n.x*off,y=p.y+n.y*off,L=R(1.2,7)*t;
    dab(ink,x,y,L,'black',R(.20,.56),Math.atan2(v.y,v.x)+R(-.6,.45));
  }
  // Offset a single united silhouette to deposit a fine, unbroken tide mark.
  const rim=makeCanvas(texture.width,texture.height),rc=rim.getContext('2d');rc.drawImage(texture,0,0);
  rc.globalCompositeOperation='source-in';rc.fillStyle='#353b32';rc.fillRect(0,0,rim.width,rim.height);
  for(const [x,y] of [[-.95,0],[.95,0],[0,-1],[0,1.35]])c.drawImage(rim,x,y,W,520);
  c.drawImage(texture,0,0,W,520);
  for(let i=0;i<25;i++){
    let t=R(.025,.221),p=pocket(t),n=normal(pocket,t);
    let l=R(2,9);finger(c,p.x,p.y,Math.atan2(n.y,n.x)+R(0,1),l,R(2.4,5.2),R(.2,.7),'#dadccd',1)
  }
}
function spray(c){
  for(let i=0;i<655;i++){
    let t=R(.09,1),p=outer(t),n=normal(outer,t),v=tangent(outer,t);
    let distance=(4+Math.pow(rand(),2.4)*R(8,92))*(.28+.84*t),ahead=R(-19,32)*t;
    let x=p.x+n.x*distance+v.x*ahead,y=p.y+n.y*distance+v.y*ahead,r=Math.pow(rand(),3.2)*3.2+.32;
    if(i%29===0)r*=1.7;
    let ratio=R(.44,1),angle=R(-2,2);
    dab(c,x,y,r,'#454b3fe8',ratio,angle);if(r>1.3)dab(c,x-.14,y-.19,r*.74,'#eee7d4',ratio,angle);
  }
  // Detached beads follow the trajectory of the curling tips.
  for(let j=0;j<38;j++){
    let t=R(.45,1),p=outer(t),v=tangent(outer,t),n=normal(outer,t);
    let d=R(28,76),dx=R(-13,42),x=p.x+n.x*d+v.x*dx,y=p.y+n.y*d+v.y*dx;
    const r=R(1.4,4.25),ratio=R(.45,.86),ang=Math.atan2(v.y,v.x)+R(-1.1,.95);
    dab(c,x,y,r,'#44483d',ratio,ang);dab(c,x-.1,y-.25,r*.74,'#f2ebd9',ratio,ang);
  }
  for(let j=0;j<65;j++){
    let t=R(.34,.75),p=pocket(t);let x=p.x+R(-38,28),y=p.y-R(1,38);
    dab(c,x,y,R(.3,1.5),'#495043a6',R(.42,.96),R(-1,2));
  }
}
// Crossing foreground swell. Its long, broken brush strokes anchor the lower edge.
const shoreWave=pathFrom([[-92,648],[7,640],[88,611],[151,573],[199,558],[240,569],[268,598],[296,634],[358,662],[452,674],[565,660],[665,634],[774,624],[864,643],[973,662],[1090,649],[1195,614],[1290,585],[1386,584],[1476,603],[1608,615],[1670,608]]);
const deepWave=pathFrom([[-92,822],[-12,812],[81,777],[131,748],[183,735],[229,738],[262,755],[304,782],[372,796],[468,805],[566,798],[674,771],[776,755],[873,774],[985,806],[1095,808],[1202,789],[1293,747],[1394,739],[1498,765],[1610,777],[1672,777]]);
function foreground(c){
  c.save();c.beginPath();trace(c,shoreWave,320);c.lineTo(1680,850);c.lineTo(-110,850);c.closePath();c.fillStyle='#272e27';c.fill();c.clip();
  currents(c,(u,t,k)=>flow(shoreWave,deepWave,u,t,k),{count:90,max:37,field:25,hairs:1.15,large:['#343d34','#151d17','#444e42','#606a5d','#242c24','#939c8b','#bec3b0','#1c241d'],thin:['#dadcc7','#b2b9a6','#858f7e','#d1d3bf','#151d17','#e4e3cd']});
  c.restore();
  for(let i=0;i<175;i++){
    let t=R(0,1),p=shoreWave(t),n=normal(shoreWave,t),v=tangent(shoreWave,t),f=Math.pow((Math.sin(t*20-.8)+1)/2,4);
    if(rand()<f*.82){let l=R(3,13),a=Math.atan2(n.y+v.y*.88,n.x+v.x*.88);finger(c,p.x,p.y,a,l,R(3,10),.8,'#e1e0cc',1);
    if(rand()<.65)dab(c,p.x+n.x*R(4,15),p.y+n.y*R(3,17),R(.55,2.1),'#b6bdac',R(.5,.9),a);}
  }
  // Low, wind-torn crests in the foreground break the long runs of dry brush.
  for(const peak of [.177,.568,.820]){
    for(let j=0;j<51;j++){
      let t=peak+R(-.047,.036),p=shoreWave(t),v=tangent(shoreWave,t),n=normal(shoreWave,t),spread=1-Math.min(1,Math.abs(t-peak)/.053);
      let len=R(3,18)*spread+1,offset=R(-3,2.4);
      brush(c,s=>point(p.x+v.x*s*len+n.x*(offset+Math.sin(PI*s)*2.8),p.y+v.y*s*len+n.y*(offset+Math.sin(PI*s)*2.8)),R(.6,2.1),'#e5e4d0',{n:12});
      if(j%4===0){let d=R(2,8)*spread;dab(c,p.x+n.x*d,p.y+n.y*d,R(.5,2),'#dedfcd',R(.45,.94),Math.atan2(v.y,v.x));}
    }
  }
}
function fog(c){
  // Light, horizontal washes dissolve the mountain's foot into the sea air.
  for(let j=0;j<12;j++){
    let x=R(372,1090),y=R(417,466),span=R(120,389),seed=R(0,300);
    brush(c,t=>point(x+t*span,y+Math.sin(PI*t)*(2+j*.18)+fb(t*3,seed)*2.4),R(2,8),'#f1ecda48',{n:56});
  }
  for(let j=0;j<32;j++){const x=R(200,1600),y=R(399,473),w=R(90,265),h=R(3,13);
    c.save();c.translate(x,y);c.scale(w,h);let g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba(237,232,215,'+R(.11,.34)+')');g.addColorStop(.55,'#ece6d41b');g.addColorStop(1,'#ece6d400');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();}
}
function birds(c){
  const flock=[[693,188,14,-.18],[728,164,10,.10],[756,189,7,.23],[793,145,8,-.18],[810,170,5,.12],[1186,204,8,-.24],[1211,193,5,.19]];
  for(let i=0;i<flock.length;i++){let [x,y,s,angle]=flock[i];c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
    let f=i%3===0?pathFrom([[-1.4,-.46],[-.9,-.44],[-.46,-.31],[-.16,-.03],[.04,.04],[.32,-.26],[.67,-.45],[1.09,-.47]]):pathFrom([[-1.3,-.16],[-.79,-.25],[-.32,-.13],[.02,.14],[.28,-.27],[.59,-.60],[.96,-.71]]);
    brush(c,f,.18,'#282d26',{n:28,taper:.67});
    brush(c,pathFrom([[-.19,-.01],[.02,.08],[.16,.06],[.33,.1]]),.16,'#1e241e',{n:10});c.restore();}
}
function inscription(c){
  // Hand-set woodcut cartouche: 波 (wave). The glyph is drawn with carved paths.
  c.save();c.translate(48,43);c.rotate(-.012);
  const glyph=(fn,w)=>brush(c,pathFrom(fn),w,'#353b30',{n:26,taper:.6});
  glyph([[1,11],[5,13],[7,17]],4.3);glyph([[-1,21],[3,22],[5,26]],4.1);glyph([[1,39],[4,35],[9,23]],4.4);
  glyph([[16,14],[21,13],[28,12],[35,10],[32,17]],3.1);
  glyph([[17,13],[16,24],[13,31],[8,39]],3.7);glyph([[24,4],[24,13],[23,22]],3.8);
  glyph([[16,23],[23,22],[30,21],[27,28],[21,35],[13,40]],3.2);
  glyph([[17,23],[21,29],[27,34],[38,39]],3.6);
  c.translate(12,49);let edge=roughSkyline([[0,0],[13,0]],.55,1);poly(c,[...edge,[13.4,15.4],[-.3,15.8]],'#a44332');c.strokeStyle='#efe4cb';c.lineWidth=.72;c.strokeRect(1.7,1.8,9.6,11.8);
  c.beginPath();c.moveTo(4,4);c.lineTo(4,10);c.lineTo(6.1,9);c.lineTo(6.1,4);c.moveTo(8,4);c.lineTo(9.1,4);c.lineTo(9.1,11.5);c.lineTo(7.3,11.5);c.stroke();c.restore();
}
