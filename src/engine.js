// A small arrival-time field records when wet bristles pass through each part of the sheet.
function arrivalMap(){
  const w=600,h=293,s=w/W,field=new Float32Array(w*h).fill(.995);
  function stamp(x,y,r,t){
    x*=s;y*=s;r*=s;let r2=r*r;
    for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(h-1,y+r);j++){
      let dy=j-y,lim=Math.sqrt(Math.max(0,r2-dy*dy));
      for(let i=Math.max(0,Math.ceil(x-lim));i<=Math.min(w-1,x+lim);i++){
        let d=Math.sqrt((i-x)*(i-x)+dy*dy)/r,at=t+.36*d;
        let idx=j*w+i;if(at<field[idx])field[idx]=at;
      }
    }
  }
  const marks=[
    [[[110,632],[147,557],[198,443],[254,324],[335,222],[436,159],[525,158],[605,219]],0,.40,105],
    [[[105,638],[54,614],[0,540],[-55,479]],.035,.27,152],
    [[[-70,509],[72,372],[180,264],[296,172],[445,119],[552,147]],.15,.49,96],
    [[[170,670],[248,598],[317,473],[357,353],[412,246],[503,195]],.10,.43,121],
    [[[568,196],[482,220],[453,294],[495,371],[586,443],[742,504],[940,512],[1207,492],[1595,520]],.32,.78,143],
    [[[-40,727],[159,624],[269,558],[373,519],[480,552],[652,595],[876,604],[1191,569],[1605,616]],.17,.79,170],
    [[[-40,817],[161,705],[278,689],[452,750],[666,695],[802,658],[982,723],[1210,679],[1453,646],[1630,709]],.25,.81,207],
    [[[606,227],[543,181],[462,157],[323,194],[216,308],[107,456],[-30,573]],.43,.55,210]
  ];
  for(const [pts,begin,end,r] of marks){let f=pathFrom(pts);for(let j=0;j<=72;j++){let u=j/72,p=f(u);stamp(p.x,p.y,r,mix(begin,end,u))}}
  let cv=makeCanvas(w,h),c=cv.getContext('2d'),im=c.createImageData(w,h);for(let i=0;i<field.length;i++){let v=Math.round(clamp(field[i])*249);im.data.set([v,v,v,255],i*4)}c.putImageData(im,0,0);return cv;
}
function paperTile(){
  const s=768,cv=makeCanvas(s,s),c=cv.getContext('2d'),im=c.createImageData(s,s);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    let chalk=(rand()+rand()+rand()-1.5)*10.1+(Math.sin(TAU*x/s*7+Math.cos(TAU*y/s*3))+Math.sin(TAU*y/s*8+Math.cos(TAU*x/s*4)))*.78+signed(x*.24,y*.25)*2;
    const i=(x+y*s)*4;im.data[i]=239+chalk;im.data[i+1]=232+chalk;im.data[i+2]=214+chalk;im.data[i+3]=255;
  }c.putImageData(im,0,0);
  for(let i=0;i<4700;i++){
    let x=R(0,s),y=R(0,s),l=R(.5,6),a=R(-PI,PI);c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(a+.25)*l*.63,y+Math.sin(a+.25)*l*.63,x+Math.cos(a)*l,y+Math.sin(a)*l);
    c.strokeStyle=pick(['#8b76501a','#fff6dc70','#8e826716','#fffbe954']);c.lineWidth=R(.22,.63);c.stroke();
  }
  return cv;
}
let art=document.querySelector('#art');
const shell=document.querySelector('.shell'),plate=document.querySelector('.plate');
let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let time=playing?0:12,lastFrame=0,raf=0,dirty=true,ready=false,scrubbing=false;
const DURATION=12;
const passes=[
  {name:'sun',paint:sun,start:6.5,end:8.75,type:1},
  {name:'mountain',paint:mountain,start:3.9,end:6.2,type:2},
  {name:'sea',paint:sea,start:3.8,end:5.55,type:3},
  {name:'fog',paint:fog,start:6.3,end:10.3,type:4},
  {name:'island',paint:island,start:4.75,end:6.65,type:5},
  {name:'pagoda',paint:pagoda,start:5.40,end:7.3,type:6},
  {name:'birds',paint:birds,start:8.1,end:9.9,type:7},
  {name:'wave',paint:wave,start:.15,end:3.95,type:8},
  {name:'foreground',paint:foreground,start:.72,end:4.6,type:9},
  {name:'foam',paint:foam,start:1.80,end:4.75,type:10},
  {name:'spray',paint:spray,start:2.2,end:5.15,type:11},
  {name:'inscription',paint:inscription,start:0,end:.4,type:12}
];
const bounds={sun:[801,18,416,420],mountain:[0,204,1600,333],sea:[0,450,1600,330],fog:[0,367,1600,146],island:[966,270,634,257],pagoda:[1283,202,138,209],birds:[665,124,576,98],wave:[0,102,1600,678],foreground:[0,520,1600,260],foam:[0,0,733,520],spray:[0,0,800,540],inscription:[32,33,70,86]};
let paper,arrival,renderer,layout;
function dimensions(){
  let rect=art.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,1.85,2450/Math.max(1,rect.width));
  art.width=Math.max(1,Math.round(rect.width*dpr));art.height=Math.max(1,Math.round(rect.height*dpr));
  let aspect=rect.width/rect.height, h=clamp(W/aspect,610,930),w=h*aspect,wide=ease((aspect-.85)/1.06),sx=mix(.76,1,wide)*Math.max(1,w/W),sy=mix(.9,1,wide);
  let waveX=mix(w*.48-601*sx,0,wide),waveY=h-H*sy;
  let shared=[waveX,waveY,sx,sy],fg=[mix(-80,0,wide),waveY,mix(.69,1,wide)*Math.max(1,w/W),sy];
  const anchored=(x,y,tx,ty,s)=>[tx-x*s,ty-y*s,s,s];
  let sunS=mix(Math.min(.84,w*.29/188),1,wide);
  let sunT=anchored(1008,228,w*mix(.68,1008/W,wide),mix(h*.312,228+(h-H)*.74,wide),sunS);
  let mS=mix(.8,1,wide),mT=anchored(947,233,w*mix(.59,947/W,wide),mix(waveY+238*sy,233+(h-H),wide),mS);
  let shoreS=mix(.68,1,wide),shoreT=anchored(1351,406,w*mix(.855,1351/W,wide),mix(waveY+423*sy,406+h-H,wide),shoreS);
  let seaT=[0,mix(shoreT[1]+459*shoreS-459, h-H,wide),Math.max(1,w/W),1];
  let skyS=mix(.69,1,wide),birdsT=anchored(755,172,w*mix(.47,.472,wide),mix(h*.40,172+h-H,wide),skyS);
  let inscriptionS=mix(.77,1,wide);
  layout={w,h,sun:sunT,mountain:mT,island:shoreT,pagoda:shoreT,sea:seaT,fog:mT,birds:birdsT,wave:shared,foam:shared,spray:shared,foreground:fg,inscription:[0,0,inscriptionS,inscriptionS]};
  if(aspect>2.13){
    const k=h/H, kx=w/W;
    for(const name of ['mountain','island','sea','fog','wave','foam','spray','foreground'])layout[name]=[0,0,kx,k];
    layout.sun=anchored(1008,228,1008*kx,228*k,k);
    layout.pagoda=anchored(1351,406,1351*kx,406*k,k);
    layout.birds=anchored(755,172,755*kx,172*k,k);
  }
  dirty=true;
}
const vert=`
attribute vec2 pos;
varying vec2 v;
void main(){v=vec2((pos.x+1.)*.5,(1.-pos.y)*.5);gl_Position=vec4(pos,0.,1.);}`;
const frag=`
precision highp float;
varying vec2 v;
uniform vec2 world;
uniform vec4 transform;
uniform vec4 paintRect;
uniform sampler2D sheet;
uniform sampler2D plateTex;
uniform sampler2D arrival;
uniform float clock;
uniform float progress;
uniform int kind;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float rough(vec2 p){return noise(p)*.58+noise(p*2.41)*.28+noise(p*5.72)*.14;}
void main(){
  vec2 screen=v*world;
  vec2 paperUV=fract(screen/628.);vec3 paper=texture2D(sheet,paperUV).rgb;
  if(kind==0){
    float m=rough(screen*.012)-.51;
    gl_FragColor=vec4(paper+vec3(m*.021),1.);return;
  }
  float t=clock, breath=sin(t*.32),push=.008*(1.-exp(-t*.065))+.0011*sin(t*.13);
  vec2 camera=(screen-world*vec2(.52,.53))/(1.+push)+world*vec2(.52,.53);
  if(kind==12)camera=screen;
  vec2 p=(camera-transform.xy)/transform.zw;
  if(kind==8||kind==9||kind==10||kind==11||kind==13){
    float d=kind==9?1.36:1.;
    p.x-=(2.9*sin(t*.40+p.y*.005)+1.2*sin(t*.25+p.x*.005))*d;
    p.y-=(3.65*sin(p.x*.0052-t*.55)+1.6*sin(t*.28+p.x*.012+p.y*.004))*d;
    if(kind==11){p.y+=2.4*sin(t*.74+p.x*.041);p.x+=1.4*sin(t*.56+p.y*.04);}
  }else if(kind==4){p.x-=22.*sin(t*.105)+7.*sin(t*.27+p.y*.035);p.y-=1.7*sin(t*.18+p.x*.003);}
  else if(kind==7){float g=floor(p.x/180.);p.x-=10.*sin(t*.16)+2.*sin(t*.37+g);p.y-=3.4*sin(t*.34+p.x*.018);p.y+=1.15*sin(t*1.55+p.x*.067)*sin(p.x*.13);}
  else if(kind!=12){p.x-=breath*.85;}
  if(kind==13){
    float a=0.;float radius=0.;
    for(int i=0;i<4;i++){
      float j=float(i);vec2 center=vec2(110.,632.)+vec2(sin(j*8.3)*j*14.,cos(j*6.1)*j*10.);
      float age=t-.045-j*.084;if(age>=0.){radius=(4.+9.*(1.-exp(-age*5.)))/(1.+j*.25);
      float dist=length((p-center)*vec2(1.,1.11));float edge=radius*(.84+.32*noise(p*.19));
      a=max(a,(1.-smoothstep(edge-.65,edge+1.,dist))*.96);a=max(a,(1.-smoothstep(edge,edge+4.5,dist))*.17);}
    }
    gl_FragColor=vec4(vec3(.115,.137,.105)*a,a);return;
  }
  if(kind==14){
    float alpha=0.;
    for(int i=0;i<17;i++){
      float j=float(i);vec2 base=vec2(440.+mod(j*83.7,421.),128.+mod(j*57.5,298.));
      base+=vec2(7.*sin(t*.26+j)+3.*sin(t*.5+j*2.4),9.*sin(t*.23+j*.72));
      float d=length(p-base);
      alpha=max(alpha,(1.-smoothstep(.15,1.1+mod(j,3.)*.29,d))*(.14+.13*sin(t*.6+j)));
    }
    gl_FragColor=vec4(vec3(.15,.18,.13)*alpha*progress,alpha*progress);return;
  }
  vec2 uv=p/vec2(1600,780),local=(p-paintRect.xy)/paintRect.zw;
  if(min(local.x,local.y)<0.||max(local.x,local.y)>1.)discard;
  vec4 col=texture2D(plateTex,local);if(col.a<.001)discard;
  float coverage=1.;
  if(progress<.9999){
    float n=rough(p*.035),paperNoise=noise(p*.49),threshold=0.;
    if(kind==8||kind==9){
      threshold=texture2D(arrival,uv).r+(n-.5)*.135+(paperNoise-.5)*.044;
      threshold+=.029*sin(p.y*.13+p.x*.06+7.*noise(p*.009));
    }else if(kind==10||kind==11){
      threshold=.07+uv.x*.97+.1*sin(p.x*.009)+.13*(n-.5)+.12*noise(vec2(p.x*.02,p.y*.009));
    }else if(kind==1){
      vec2 q=(p-vec2(1008.,228.))/188.;threshold=length(q)*.89+.17*(rough(p*.017)-.5)+.08*(n-.5)+.045*(paperNoise-.5);
    }else if(kind==2){
      threshold=.11+distance(p*vec2(.46,.94),vec2(947.,235.)*vec2(.46,.94))*.0021+.33*(rough(p*.013)-.5)+.13*n;
    }else if(kind==6){
      threshold=(410.-p.y)/214.+.095*n+.065*sin(p.x*.24)+.024*paperNoise;
    }else if(kind==5){
      threshold=.12+(1600.-p.x)*.00132+(480.-p.y)*.0024+.21*(n-.5);
    }else if(kind==7){
      threshold=.13+(p.x-670.)*.0013+.11*n;
    }else if(kind==12){threshold=.05+n*.65;}
    else{threshold=.2+.54*rough(vec2(p.x*.006,p.y*.021))+.12*n;}
    float wet=(kind==2||kind==3||kind==4)? .22 : (kind==1?.055:.036);
    coverage=smoothstep(threshold-wet,threshold+wet,mix(kind==8?-.055:-.18,1.19,progress));
  }
  vec3 color=col.rgb/max(.0001,col.a);
  if(kind==8||kind==9){
    float density=rough(p*vec2(.038,.052));
    float value=dot(color,vec3(.25,.53,.22));
    float shadow=(1.-smoothstep(.08,.38,value));
    color=mix(color,vec3(value*.94,value*.955,value*.936),.54);
    color-=vec3(.037*shadow);
    color+=vec3((density-.49)*.073);
  }
  float grain=paper.r-.937;
  color+=grain*(kind==1?.95:.73);
  if(kind==1){float cloud=rough(p*.024)-.5;color+=vec3(cloud*.077,cloud*.058,cloud*.041);}
  if(kind==8||kind==9||kind==5||kind==2){
    float dry=smoothstep(.967,.997,hash(floor(p*1.6)))*(.2+.8*noise(p*vec2(.021,.058)));
    color=mix(color,paper,dry*.48);
  }
  float alpha=col.a*coverage;
  gl_FragColor=vec4(color*alpha,alpha);
}`;
function gpu(){
  let gl=art.getContext('webgl',{alpha:false,antialias:false,premultipliedAlpha:true,powerPreference:'default',preserveDrawingBuffer:false});
  if(!gl)return null;
  function shader(type,code){let s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
  const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);const loc={};for(let k of ['world','transform','paintRect','sheet','plateTex','arrival','clock','progress','kind'])loc[k]=gl.getUniformLocation(program,k);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  let pos=gl.getAttribLocation(program,'pos');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  function tex(cv){let id=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,id);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,cv);return id}
  gl.activeTexture(gl.TEXTURE1);tex(paper);gl.uniform1i(loc.sheet,1);
  gl.activeTexture(gl.TEXTURE2);tex(arrival);gl.uniform1i(loc.arrival,2);
  gl.activeTexture(gl.TEXTURE0);gl.uniform1i(loc.plateTex,0);
  // Only upload the occupied part of each block. A flying bird needs very little texture memory.
  for(let pass of passes){
    const full=newLayer(pass.paint),[x,y,w,h]=bounds[pass.name],scale=full.width/W;
    const crop=makeCanvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
    crop.getContext('2d').drawImage(full,x*scale,y*full.height/H,w*scale,h*full.height/H,0,0,crop.width,crop.height);
    pass.texture=tex(crop);full.width=1;crop.width=1;
  }
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.SCISSOR_TEST);
  function draw(kind,amount,tr,box){
    if(box){
      const [x,y,w,h]=box,[ox,oy,sx,sy]=tr,dx=art.width/layout.w,dy=art.height/layout.h,pad=27;
      const left=Math.max(0,Math.floor((ox+x*sx-pad)*dx)),right=Math.min(art.width,Math.ceil((ox+(x+w)*sx+pad)*dx));
      const top=Math.max(0,Math.floor((oy+y*sy-pad)*dy)),bottom=Math.min(art.height,Math.ceil((oy+(y+h)*sy+pad)*dy));
      if(right<=left||bottom<=top)return;
      gl.scissor(left,art.height-bottom,right-left,bottom-top);gl.uniform4f(loc.paintRect,...box);
    }else gl.scissor(0,0,art.width,art.height);
    gl.uniform1i(loc.kind,kind);gl.uniform1f(loc.progress,amount);gl.uniform4f(loc.transform,...tr);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  return t=>{
    gl.viewport(0,0,art.width,art.height);gl.uniform2f(loc.world,layout.w,layout.h);gl.uniform1f(loc.clock,t);
    draw(0,1,[0,0,1,1]);
    if(t<4.1)draw(13,1,layout.wave,[54,601,128,92]);
    for(let pass of passes){
      if(t<pass.start)continue;
      gl.bindTexture(gl.TEXTURE_2D,pass.texture);draw(pass.type,clamp((t-pass.start)/(pass.end-pass.start)),layout[pass.name],bounds[pass.name]);
    }
    if(t>8.6)draw(14,ease((t-8.6)/2),layout.wave,[421,104,469,359]);
  }
}
// Software renderer for browsers without WebGL. The mask uses the same bristle-arrival field.
function software(canvas){
  for(const p of passes)p.canvas=newLayer(p.paint);
  const c=canvas.getContext('2d'), mw=400,mh=195,temp=makeCanvas(Math.round(W*rasterScale),Math.round(H*rasterScale)),tc=temp.getContext('2d');
  const miniature=makeCanvas(mw,mh),mc=miniature.getContext('2d',{willReadFrequently:true});mc.drawImage(arrival,0,0,mw,mh);
  let arrivals=mc.getImageData(0,0,mw,mh).data,mask=mc.createImageData(mw,mh);
  for(let p of passes){p.field=new Uint8Array(mw*mh);
    for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){
      let i=x+y*mw,px=x*W/mw,py=y*H/mh,n=fb(px*.031,py*.031),v=.4+n*.39;
      if(p.type===8||p.type===9)v=arrivals[i*4]/255+n*.14;
      if(p.type===10||p.type===11)v=.08+px/W*.99+Math.sin(px*.009)*.10+n*.15;
      if(p.type===1)v=Math.hypot(px-1008,py-228)/188*.86+n*.12;
      if(p.type===2)v=.16+Math.hypot((px-947)*.46,(py-235)*.94)*.0021+n*.27;
      if(p.type===6)v=(410-py)/214+.08+n*.09;
      if(p.type===5)v=.12+(1600-px)*.00132+(480-py)*.0024+n*.17;
      if(p.type===7)v=.17+(px-670)*.0013+n*.09;
      p.field[i]=Math.round(clamp(v)*255);
    }
  }
  const pattern=c.createPattern(paper,'repeat');
  return t=>{
    c.setTransform(canvas.width/layout.w,0,0,canvas.height/layout.h,0,0);c.fillStyle=pattern;c.fillRect(0,0,layout.w,layout.h);
    if(t<3.9){c.save();let [x,y,sx,sy]=layout.wave;c.translate(x,y);c.scale(sx,sy);for(let j=0;j<4;j++){let age=t-.045-j*.084;if(age<0)continue;oval(c,110+Math.sin(j*8.3)*j*14,632+Math.cos(j*6.1)*j*10,(4+9*(1-Math.exp(-age*5)))/(1+j*.25),(3.6+8*(1-Math.exp(-age*5)))/(1+j*.25),0,'#24291f')}c.restore()}
    for(let p of passes){if(t<p.start)continue;let prog=clamp((t-p.start)/(p.end-p.start)),img=p.canvas;
      if(prog<1){
        let value=mix(-32,298,prog),soft=p.type===2?44:15;
        for(let i=0;i<p.field.length;i++)mask.data[i*4+3]=clamp((value-p.field[i])/soft+.5)*255;
        mc.putImageData(mask,0,0);tc.globalCompositeOperation='source-over';tc.clearRect(0,0,temp.width,temp.height);tc.drawImage(p.canvas,0,0);tc.globalCompositeOperation='destination-in';tc.drawImage(miniature,0,0,temp.width,temp.height);img=temp;
      }
      let [x,y,sx,sy]=layout[p.name],wx=0,wy=0;
      if([8,9,10,11].includes(p.type)){wx=Math.sin(t*.37)*2.8;wy=Math.sin(t*.51)*2.4;}
      if(p.type===4)wx=Math.sin(t*.105)*22;
      if(p.type===7){wx=Math.sin(t*.16)*10;wy=Math.sin(t*.34)*3.2}
      c.save();if(p.type!==12){let push=1+.008*(1-Math.exp(-t*.065));c.translate(layout.w*.52,layout.h*.53);c.scale(push,push);c.translate(-layout.w*.52,-layout.h*.53)}
      c.drawImage(img,x+wx,y+wy,W*sx,H*sy);c.restore();
    }
  }
}
const play=document.querySelector('#play'),icon=document.querySelector('#playIcon'),seek=document.querySelector('#seek'),stage=document.querySelector('#stage'),clockLabel=document.querySelector('#clock');
function controls(){
  const s=Math.min(DURATION,time),sec=Math.floor(s);
  if(!scrubbing)seek.value=s;
  seek.style.setProperty('--progress',s/DURATION*100+'%');
  const label=time<.75?'First ink':time<2.6?'Drawing the wave':time<4.7?'Breaking foam':time<5.6?'Mountain wash':time<6.8?'Raising the pagoda':time<8.5?'Vermilion bloom':time<10?'Birds in flight':time<12?'Settling mist':'Living painting';
  if(stage.textContent!==label)stage.textContent=label;
  clockLabel.textContent='0:'+String(sec).padStart(2,'0')+' / 0:12';
  seek.setAttribute('aria-valuetext',sec+' seconds, '+label);
  play.setAttribute('aria-label',playing?'Pause painting':'Resume painting');play.title=playing?'Pause (Space)':'Resume (Space)';
  icon.setAttribute('d',playing?'M4 2h2.6v12H4zM9.4 2H12v12H9.4z':'M4 2l9 6-9 6z');
}
function draw(){if(!ready)return;renderer(time);controls();dirty=false}
function tick(now){
  raf=0;if(document.hidden||!ready)return;
  if(playing&&!scrubbing&&lastFrame)time+=(now-lastFrame)/1000;
  lastFrame=now;if(playing||dirty)draw();if(playing&&!scrubbing)raf=requestAnimationFrame(tick);
}
function requestDraw(){dirty=true;lastFrame=0;if(!raf&&ready)raf=requestAnimationFrame(tick)}
function toggle(){playing=!playing;controls();requestDraw()}
function replay(){time=0;playing=true;requestDraw()}
play.addEventListener('click',toggle);document.querySelector('#replay').addEventListener('click',replay);
seek.addEventListener('pointerdown',()=>{scrubbing=true});
function endScrub(){if(!scrubbing)return;scrubbing=false;requestDraw()}
window.addEventListener('pointerup',endScrub);window.addEventListener('pointercancel',endScrub);seek.addEventListener('blur',endScrub);
seek.addEventListener('input',()=>{time=Number(seek.value);dirty=true;lastFrame=0;draw()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;lastFrame=0}else requestDraw()});
document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;if(e.code==='Space'&&!['BUTTON','INPUT'].includes(e.target.tagName)){e.preventDefault();toggle()}if(e.key.toLowerCase()==='r')replay();if(e.key.toLowerCase()==='f')full();if(e.key==='Escape'&&shell.classList.contains('immersive')){shell.classList.remove('immersive');fullLabel()}});
const fullButton=document.querySelector('#full');
function fullLabel(){const on=document.fullscreenElement||shell.classList.contains('immersive');fullButton.setAttribute('aria-label',on?'Exit full screen':'Enter full screen');fullButton.title=on?'Exit full screen (F)':'Full screen (F)'}
async function full(){try{if(document.fullscreenElement)await document.exitFullscreen();else if(shell.classList.contains('immersive'))shell.classList.remove('immersive');else if(shell.requestFullscreen)await shell.requestFullscreen();else shell.classList.add('immersive')}catch{shell.classList.toggle('immersive')}fullLabel()}
fullButton.addEventListener('click',full);document.addEventListener('fullscreenchange',fullLabel);
new ResizeObserver(()=>{dimensions();requestDraw()}).observe(plate);
const paintingSeed=seed;
function boot(){
  seed=paintingSeed;dimensions();paper=paperTile();arrival=arrivalMap();
  try{renderer=gpu()}catch(error){
    // A browser can reserve a WebGL canvas before rejecting its shader or texture allocation.
    // Give the software renderer a fresh drawing surface in that case.
    const fresh=art.cloneNode(false);art.replaceWith(fresh);art=fresh;renderer=null;
    seed=paintingSeed;paper=paperTile();arrival=arrivalMap();
  }
  if(!renderer)renderer=software(art);
  ready=true;draw();requestDraw();
}
art.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);raf=0;ready=false});
art.addEventListener('webglcontextrestored',()=>{seed=0x281719;boot()});
requestAnimationFrame(()=>requestAnimationFrame(boot));
