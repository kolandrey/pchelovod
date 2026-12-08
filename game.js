// Игра «Береги мёд!» — пчеловод с веником отгоняет медведей от улья.
// Всё рисуется кодом на canvas, картинок и внешних библиотек нет.
(function(){
'use strict';
var W=360,H=460;                         // логический размер поля
var HIVE={x:142,y:304},HS=.44,KS=1.2;                  // точка земли под ульем
var HOME={x:212,y:330};                  // где стоит пчеловод (ступни)
var SHOWN=[[78,114],[282,114],[86,386],[274,386]];   // где голова медведя, когда он вылез
var CORN=[[0,0],[W,0],[0,H],[W,H]];
var JARS=[[110,306],[174,307],[99,313]];
var LS='pch.game.';
function lget(n,d){try{var v=localStorage.getItem(LS+n);return v==null?d:JSON.parse(v);}catch(e){return d;}}
function lset(n,v){try{localStorage.setItem(LS+n,JSON.stringify(v));}catch(e){}}

var cv,ctx,k=1,bg=null,fg=null,raf=0,last=0,visible=false,built=false;
var mute=lget('mute',false);
var g={state:'menu',score:0,lives:3,best:lget('best',0),bears:[],spawnIn:0,time:0,stars:[],pops:[],
       swing:null,lock:0,shake:0,ending:0,lastC:null,flip:false,angry:0,newBest:false};
var bees=[],clouds=[];
(function(){var i;for(i=0;i<8;i++)bees.push({a:Math.random()*6.28,r:18+Math.random()*34,s:(1.4+Math.random()*1.6)*(i%2?1:-1),h:Math.random()*6.28,ry:.45+Math.random()*.3});
  for(i=0;i<3;i++)clouds.push({x:40+i*130,y:26+i*22+(i===1?30:0),s:6+i*3,w:.8+i*.15});})();

// ---------- звук ----------
var ac=null;
function audio(){if(mute)return null;try{if(!ac){var A=window.AudioContext||window.webkitAudioContext;if(!A)return null;ac=new A();}if(ac.state==='suspended')ac.resume();return ac;}catch(e){return null;}}
function tone(f,d,type,vol,to,delay){var a=audio();if(!a)return;var t=a.currentTime+(delay||0),o=a.createOscillator(),gn=a.createGain();
  o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);
  gn.gain.setValueAtTime(vol||.15,t);gn.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(gn);gn.connect(a.destination);o.start(t);o.stop(t+d+.02);}
function noise(d,vol,freq){var a=audio();if(!a)return;var n=Math.floor(a.sampleRate*d),b=a.createBuffer(1,n,a.sampleRate),ch=b.getChannelData(0),i;
  for(i=0;i<n;i++)ch[i]=(Math.random()*2-1)*(1-i/n);
  var s=a.createBufferSource(),f=a.createBiquadFilter(),gn=a.createGain();s.buffer=b;f.type='bandpass';f.frequency.value=freq||1800;f.Q.value=.7;
  gn.gain.value=vol||.3;s.connect(f);f.connect(gn);gn.connect(a.destination);s.start();}
var SND={
  slap:function(){noise(.09,.5,2200);tone(190,.12,'triangle',.25,70);},
  miss:function(){noise(.12,.12,700);},
  steal:function(){tone(330,.18,'sawtooth',.12,160);tone(200,.3,'sawtooth',.12,80,.16);},
  level:function(){tone(523,.09,'square',.07);tone(659,.09,'square',.07,0,.09);tone(784,.14,'square',.07,0,.18);},
  over:function(){tone(392,.2,'triangle',.16);tone(330,.2,'triangle',.16,0,.2);tone(262,.45,'triangle',.16,0,.4);},
  start:function(){tone(440,.08,'square',.06);tone(660,.12,'square',.06,0,.08);}
};
// ---------- мелодия (своя, играется кодом, без файлов) ----------
// 8 тактов по 8 восьмых: [нота MIDI, длительность в восьмых], 0 — пауза
var TUNE=[[76,1],[79,1],[84,2],[79,1],[76,1],[79,2], [81,2],[76,1],[81,1],[84,2],[81,2], [77,1],[81,1],[84,2],[81,1],[77,1],[81,2], [79,2],[83,1],[86,1],[83,2],[79,2],
          [76,1],[79,1],[84,2],[88,2],[84,2], [81,1],[84,1],[88,2],[84,1],[81,1],[76,2], [77,1],[81,1],[84,1],[81,1],[79,1],[83,1],[86,2], [84,4],[0,2],[79,2]];
var BASS=[[60,67],[57,64],[53,60],[55,62],[60,67],[57,64],[53,55],[60,67]];   // по такту: основной тон и квинта
var MEL=(function(){var m={},st=0,i;for(i=0;i<TUNE.length;i++){if(TUNE[i][0])m[st]=TUNE[i];st+=TUNE[i][1];}return m;})();
var mus={on:false,timer:0,next:0,step:0,out:null};
function hz(n){return 440*Math.pow(2,(n-69)/12);}
function mnote(a,n,t,d,type,vol){var o=a.createOscillator(),gn=a.createGain();o.type=type;o.frequency.value=hz(n);
  gn.gain.setValueAtTime(.0001,t);gn.gain.linearRampToValueAtTime(vol,t+.015);gn.gain.exponentialRampToValueAtTime(.0008,t+d);
  o.connect(gn);gn.connect(mus.out);o.start(t);o.stop(t+d+.03);}
function musTick(){
  var a=ac;if(!a||!mus.on)return;
  if(g.state!=='play'||!visible||document.hidden){musStop();return;}
  if(mus.next<a.currentTime)mus.next=a.currentTime+.05;
  var e8=60/(104+Math.min(40,Math.floor(g.score/10)*4))/2;      // темп растёт с уровнем
  while(mus.next<a.currentTime+.3){
    var st=mus.step%64,m=MEL[st],bar=Math.floor(st/8),b=BASS[bar],pos=st%8;
    if(m)mnote(a,m[0],mus.next,m[1]*e8*.95,'triangle',.075);
    if(pos===0||pos===4)mnote(a,(bar===6&&pos===4?b[1]:b[0])-12,mus.next,e8*1.7,'sine',.09);
    else if(pos===2||pos===6){mnote(a,b[0],mus.next,e8*.8,'sine',.035);mnote(a,(bar===6&&pos===6?62:b[1]),mus.next,e8*.8,'sine',.03);}
    mus.next+=e8;mus.step++;
  }
}
function musStart(){
  if(mus.on)return;var a=audio();if(!a)return;
  mus.out=a.createGain();mus.out.gain.value=1;mus.out.connect(a.destination);
  mus.on=true;mus.next=a.currentTime+.12;musTick();mus.timer=setInterval(musTick,90);
}
function musStop(){
  if(!mus.on)return;mus.on=false;clearInterval(mus.timer);
  try{var o=mus.out,t=ac.currentTime;o.gain.setValueAtTime(1,t);o.gain.linearRampToValueAtTime(0,t+.12);setTimeout(function(){try{o.disconnect();}catch(e){}},400);}catch(e){}
}
function musSync(){if(g.state==='play'&&!mute&&visible)musStart();else musStop();}
function buzz(ms){try{if(!mute&&navigator.vibrate)navigator.vibrate(ms);}catch(e){}}

// ---------- помощники рисования ----------
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath();}
function circ(c,x,y,r){c.beginPath();c.arc(x,y,r,0,6.2832);}
function ell(c,x,y,rx,ry){c.beginPath();c.ellipse(x,y,rx,ry,0,0,6.2832);}
function easeOut(t){return 1-Math.pow(1-t,3);}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function seeded(s){return function(){s=(s*16807)%2147483647;return (s-1)/2147483646;};}

// ---------- фон (рисуется один раз) ----------
function makeLayer(){var c=document.createElement('canvas');c.width=Math.round(W*k);c.height=Math.round(H*k);var x=c.getContext('2d');x.setTransform(k,0,0,k,0,0);return {c:c,x:x};}
function buildBg(){
  var L=makeLayer(),c=L.x,rnd=seeded(7),i,x,y,gr;
  gr=c.createLinearGradient(0,0,0,160);gr.addColorStop(0,'#7cc4ee');gr.addColorStop(1,'#e4f5fb');c.fillStyle=gr;c.fillRect(0,0,W,160);
  // солнце
  gr=c.createRadialGradient(258,46,4,258,46,46);gr.addColorStop(0,'rgba(255,244,190,.95)');gr.addColorStop(1,'rgba(255,244,190,0)');c.fillStyle=gr;c.fillRect(200,0,120,100);
  c.fillStyle='#ffe27a';circ(c,258,46,17);c.fill();c.fillStyle='#fff3b8';circ(c,254,42,9);c.fill();
  // дальние холмы
  c.fillStyle='#9fc9a0';c.beginPath();c.moveTo(0,150);for(x=0;x<=W;x+=6)c.lineTo(x,128+Math.sin(x*.021)*9+Math.sin(x*.05+1)*3);c.lineTo(W,160);c.lineTo(0,160);c.fill();
  // дальний лес
  for(x=-6;x<W+10;x+=9+rnd()*5){var th=16+rnd()*16;c.fillStyle=rnd()<.5?'#4f8a52':'#5d9a58';
    if(rnd()<.45){c.beginPath();c.moveTo(x,150);c.lineTo(x+6,150-th);c.lineTo(x+12,150);c.fill();}else{circ(c,x+6,150-th*.55,th*.42);c.fill();c.fillRect(x+5,150-th*.4,2,th*.4);}}
  // луг
  gr=c.createLinearGradient(0,146,0,H);gr.addColorStop(0,'#b5dc74');gr.addColorStop(.5,'#8cc257');gr.addColorStop(1,'#6aa53f');c.fillStyle=gr;c.fillRect(0,146,W,H-146);
  // вытоптанная поляна у улья
  gr=c.createRadialGradient(180,300,10,180,300,150);gr.addColorStop(0,'rgba(226,238,150,.75)');gr.addColorStop(1,'rgba(226,238,150,0)');c.fillStyle=gr;c.save();c.translate(180,300);c.scale(1,.55);c.translate(-180,-300);c.fillRect(0,100,W,400);c.restore();
  // полосы скошенной травы
  c.strokeStyle='rgba(255,255,255,.07)';c.lineWidth=10;for(y=175;y<H;y+=34){c.beginPath();c.moveTo(0,y);c.quadraticCurveTo(180,y+14,W,y);c.stroke();}
  // травинки
  for(i=0;i<230;i++){x=rnd()*W;y=156+rnd()*(H-160);var s=.5+(y-150)/310;c.strokeStyle=rnd()<.5?'rgba(60,120,40,.55)':'rgba(190,230,120,.6)';c.lineWidth=1;
    c.beginPath();c.moveTo(x,y);c.lineTo(x-2*s,y-6*s);c.moveTo(x,y);c.lineTo(x+1*s,y-8*s);c.moveTo(x,y);c.lineTo(x+3*s,y-5*s);c.stroke();}
  // цветы
  for(i=0;i<60;i++){x=rnd()*W;y=162+rnd()*(H-170);if(Math.abs(x-180)<60&&Math.abs(y-300)<70)continue;s=.55+(y-150)/420;var t=rnd();
    c.strokeStyle='#4f8f38';c.lineWidth=1;c.beginPath();c.moveTo(x,y);c.lineTo(x,y-7*s);c.stroke();
    if(t<.4){c.fillStyle='#fff';for(var p=0;p<6;p++){ell(c,x+Math.cos(p*1.047)*3*s,y-7*s+Math.sin(p*1.047)*3*s,1.8*s,1.8*s);c.fill();}c.fillStyle='#f5c518';circ(c,x,y-7*s,1.7*s);c.fill();}
    else if(t<.65){c.fillStyle='#c77ad1';circ(c,x,y-8*s,2.6*s);c.fill();c.fillStyle='#e5b3ea';circ(c,x-.7*s,y-8.8*s,1.2*s);c.fill();}
    else if(t<.85){c.fillStyle='#f7d02c';circ(c,x,y-7.5*s,2.3*s);c.fill();c.fillStyle='#e09a10';circ(c,x,y-7.5*s,1*s);c.fill();}
    else{c.fillStyle='#5a7fd6';for(p=0;p<5;p++){circ(c,x+Math.cos(p*1.257)*2.2*s,y-8*s+Math.sin(p*1.257)*2.2*s,1.5*s);c.fill();}c.fillStyle='#fff';circ(c,x,y-8*s,.9*s);c.fill();}}
  return L.c;
}
function blob(c,list,col){c.fillStyle=col;for(var i=0;i<list.length;i++){circ(c,list[i][0],list[i][1],list[i][2]);c.fill();}}
function buildFg(){
  var L=makeLayer(),c=L.x,rnd=seeded(21),side,i;
  for(side=0;side<2;side++){
    c.save();if(side){c.translate(W,0);c.scale(-1,1);}
    // дерево в верхнем углу
    var gr=c.createLinearGradient(0,0,26,0);gr.addColorStop(0,'#5b3d20');gr.addColorStop(.5,'#7a5530');gr.addColorStop(1,'#4d3219');
    c.fillStyle=gr;c.beginPath();c.moveTo(2,40);c.lineTo(22,40);c.quadraticCurveTo(22,170,30,214);c.lineTo(-4,214);c.quadraticCurveTo(4,170,2,40);c.fill();
    c.strokeStyle='rgba(40,24,10,.45)';c.lineWidth=1;for(i=0;i<5;i++){c.beginPath();c.moveTo(6+i*3.5,70+i*9);c.quadraticCurveTo(8+i*3.5,120,5+i*4,200-i*8);c.stroke();}
    c.fillStyle='rgba(40,90,30,.35)';ell(c,13,214,24,5);c.fill();
    blob(c,[[10,10,50],[52,8,38],[8,54,38],[46,46,31],[88,6,25],[4,90,23]],'#2f6b34');
    blob(c,[[4,4,40],[46,2,30],[2,46,30],[38,38,24],[82,0,18],[0,82,17]],'#3f8a40');
    blob(c,[[16,22,14],[56,14,11],[14,62,11],[44,48,9],[84,8,7]],'#5cab52');
    for(i=0;i<26;i++){var a=rnd()*1.57,r=rnd()*70;c.fillStyle='rgba(190,235,140,.55)';ell(c,Math.cos(a)*r+4,Math.sin(a)*r+4,2.2,1.2);c.fill();}
    // малинник в нижнем углу
    blob(c,[[8,H-8,52],[54,H-4,36],[6,H-58,34],[42,H-40,31],[90,H+2,23],[0,H-94,19]],'#2d6a30');
    blob(c,[[2,H-2,42],[48,H+2,28],[0,H-52,26],[36,H-34,23],[86,H+6,16]],'#3c8a3c');
    blob(c,[[18,H-24,13],[56,H-16,10],[12,H-64,10],[42,H-46,8]],'#58a84c');
    for(i=0;i<16;i++){a=-rnd()*1.57;r=18+rnd()*52;var bx=Math.cos(a)*r+2,by=H+Math.sin(a)*r-2;
      c.fillStyle='#c2264b';circ(c,bx,by,2.6);c.fill();c.fillStyle='#e86a86';circ(c,bx-.8,by-.8,1);c.fill();}
    c.restore();
  }
  return L.c;
}

// ---------- предметы ----------
function drawJar(x,y,s){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.fillStyle='rgba(0,0,0,.15)';ell(ctx,0,1,9,2.5);ctx.fill();
  var gr=ctx.createLinearGradient(-7,0,7,0);gr.addColorStop(0,'#e59a0c');gr.addColorStop(.45,'#ffc93a');gr.addColorStop(1,'#cf8205');
  ctx.fillStyle=gr;rr(ctx,-7,-16,14,16,3.5);ctx.fill();ctx.strokeStyle='#9a5d05';ctx.lineWidth=.8;ctx.stroke();
  ctx.fillStyle='#fff6dc';rr(ctx,-5,-11,10,6,1);ctx.fill();ctx.fillStyle='#c98a12';ctx.fillRect(-3,-9,6,1.2);ctx.fillRect(-2,-7,4,1);
  ctx.fillStyle='#9c2f22';rr(ctx,-6.5,-19.5,13,4.5,1.5);ctx.fill();ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillRect(-5.2,-15,1.4,5);
  ctx.restore();
}
function drawHive(){
  var x=HIVE.x,y=HIVE.y,c=ctx,gr,i;
  c.save();c.translate(x,y);c.scale(HS,HS);c.translate(-x,-y);
  c.fillStyle='rgba(30,60,20,.25)';ell(c,x,y+2,54,9);c.fill();
  c.fillStyle='#6b4a2a';c.fillRect(x-35,y-13,8,13);c.fillRect(x+27,y-13,8,13);c.fillStyle='#4f351c';c.fillRect(x-35,y-3,8,3);c.fillRect(x+27,y-3,8,3);
  c.fillStyle='#8a6236';rr(c,x-42,y-18,84,6,2);c.fill();
  c.fillStyle='#b98d55';c.beginPath();c.moveTo(x-20,y-13);c.lineTo(x+20,y-13);c.lineTo(x+25,y-8);c.lineTo(x-25,y-8);c.fill();
  // нижний корпус
  gr=c.createLinearGradient(x-38,0,x+38,0);gr.addColorStop(0,'#d9b074');gr.addColorStop(.3,'#f3d9a4');gr.addColorStop(1,'#cfa466');
  c.fillStyle=gr;rr(c,x-38,y-54,76,37,3);c.fill();c.strokeStyle='#8f6a3a';c.lineWidth=1;c.stroke();
  c.strokeStyle='rgba(120,80,30,.35)';for(i=1;i<3;i++){c.beginPath();c.moveTo(x-37,y-54+i*12.3);c.lineTo(x+37,y-54+i*12.3);c.stroke();}
  c.fillStyle='#2b1a0c';rr(c,x-15,y-24,30,5.5,2.5);c.fill();
  // верхний корпус
  gr=c.createLinearGradient(x-38,0,x+38,0);gr.addColorStop(0,'#d9b074');gr.addColorStop(.3,'#f3d9a4');gr.addColorStop(1,'#cfa466');
  c.fillStyle=gr;rr(c,x-38,y-91,76,37,3);c.fill();c.strokeStyle='#8f6a3a';c.stroke();
  c.strokeStyle='rgba(120,80,30,.35)';for(i=1;i<3;i++){c.beginPath();c.moveTo(x-37,y-91+i*12.3);c.lineTo(x+37,y-91+i*12.3);c.stroke();}
  c.fillStyle='#2b1a0c';circ(c,x+22,y-66,3.2);c.fill();
  c.fillStyle='#fff6dc';rr(c,x-22,y-80,34,13,2);c.fill();c.strokeStyle='#c98a12';c.lineWidth=.8;c.stroke();
  c.fillStyle='#5a3a1e';c.font='bold 7.5px Georgia,serif';c.textAlign='center';c.textBaseline='middle';c.fillText('ПСАЛОМ',x-5,y-73);
  // соломенная крыша домиком
  gr=c.createLinearGradient(0,y-128,0,y-86);gr.addColorStop(0,'#f1d37c');gr.addColorStop(1,'#c2933a');
  c.fillStyle=gr;c.beginPath();c.moveTo(x,y-130);c.lineTo(x+54,y-88);
  for(i=0;i<=18;i++)c.lineTo(x+54-i*6,y-(i%2?82:88));
  c.closePath();c.fill();c.strokeStyle='#9c7426';c.lineWidth=1;c.stroke();
  c.strokeStyle='rgba(130,92,24,.55)';c.lineWidth=.9;for(i=-8;i<=8;i++){c.beginPath();c.moveTo(x+i*1.2,y-126);c.lineTo(x+i*6.2,y-86);c.stroke();}
  c.strokeStyle='rgba(255,240,180,.6)';for(i=-7;i<=7;i+=2){c.beginPath();c.moveTo(x+i*2.4+1,y-116);c.lineTo(x+i*5+1,y-96);c.stroke();}
  c.strokeStyle='#8f6a22';c.lineWidth=2;c.beginPath();c.moveTo(x-30,y-106);c.quadraticCurveTo(x,y-101,x+30,y-106);c.stroke();
  c.fillStyle='#d9ad4c';c.beginPath();c.moveTo(x-7,y-124);c.lineTo(x,y-136);c.lineTo(x+7,y-124);c.closePath();c.fill();c.strokeStyle='#9c7426';c.lineWidth=1;c.stroke();
  c.restore();
}
function drawSign(){
  var c=ctx,x=180,y=441,w=176,h=27,gr;
  c.fillStyle='rgba(30,60,20,.22)';ell(c,x,y+h/2+3,w/2,4);c.fill();
  c.fillStyle='#b5371f';c.beginPath();c.moveTo(x-w/2-12,y-h/2+4);c.lineTo(x-w/2+6,y-h/2+4);c.lineTo(x-w/2+6,y+h/2+4);c.lineTo(x-w/2-12,y+h/2+4);c.lineTo(x-w/2-5,y+4);c.closePath();c.fill();
  c.beginPath();c.moveTo(x+w/2+12,y-h/2+4);c.lineTo(x+w/2-6,y-h/2+4);c.lineTo(x+w/2-6,y+h/2+4);c.lineTo(x+w/2+12,y+h/2+4);c.lineTo(x+w/2+5,y+4);c.closePath();c.fill();
  gr=c.createLinearGradient(0,y-h/2,0,y+h/2);gr.addColorStop(0,'#fffaf0');gr.addColorStop(1,'#f3e3bd');
  c.fillStyle=gr;rr(c,x-w/2,y-h/2,w,h,6);c.fill();c.strokeStyle='#c98a12';c.lineWidth=1.6;c.stroke();
  c.strokeStyle='rgba(201,138,18,.45)';c.lineWidth=.8;rr(c,x-w/2+3,y-h/2+3,w-6,h-6,4);c.stroke();
  c.fillStyle='#5a3a1e';c.font='bold 15px Georgia,serif';c.textAlign='center';c.textBaseline='middle';c.fillText('УСАДЬБА ПЛЕТНЁВО',x,y+.5);
}
function drawBee(x,y,t,dir){
  var c=ctx;c.save();c.translate(x,y);c.scale(dir,1);
  var w=Math.sin(t*60)*.6;
  c.fillStyle='rgba(255,255,255,.75)';c.save();c.rotate(-.5+w*.4);ell(c,-.5,-3.2,1.6,3.2);c.fill();c.restore();c.save();c.rotate(.3+w*.4);ell(c,.8,-3,1.4,2.8);c.fill();c.restore();
  c.fillStyle='#f4b81a';ell(c,0,0,3.6,2.4);c.fill();c.fillStyle='#2b1a0c';c.fillRect(-1.6,-2.2,1.1,4.4);c.fillRect(.5,-2.2,1.1,4.4);circ(c,3,0,1.5);c.fill();
  c.restore();
}
function drawBees(dt){
  var sp=1+g.angry*2.2,i,b;
  for(i=0;i<bees.length;i++){b=bees[i];b.a+=b.s*dt*sp;b.h+=dt*3;
    var r=b.r*.62*(1+g.angry*.5),x=HIVE.x+Math.cos(b.a)*r,y=HIVE.y-26+Math.sin(b.a)*r*b.ry+Math.sin(b.h)*4;
    drawBee(x,y,g.time+i,(-Math.sin(b.a)*b.s)>0?1:-1);}
}
function drawClouds(dt){
  var c=ctx,i,cl;c.fillStyle='rgba(255,255,255,.9)';
  for(i=0;i<clouds.length;i++){cl=clouds[i];cl.x+=cl.s*dt;if(cl.x>W+60)cl.x=-60;
    c.save();c.translate(cl.x,cl.y);c.scale(cl.w,cl.w);ell(c,0,0,22,8);c.fill();ell(c,-10,-6,11,8);c.fill();ell(c,6,-8,13,10);c.fill();ell(c,18,-2,10,7);c.fill();c.restore();}
}

// ---------- медведь ----------
function bearPos(b){var s=SHOWN[b.c],c=CORN[b.c],hx=c[0]+(s[0]-c[0])*-.35,hy=c[1]+(s[1]-c[1])*-.35;return {x:hx+(s[0]-hx)*b.e,y:hy+(s[1]-hy)*b.e,hx:hx,hy:hy};}
function drawBear(b){
  var c=ctx,p=bearPos(b),x=p.x,y=p.y,i;
  var tx=HIVE.x-x,ty=HIVE.y-40-y,tl=Math.sqrt(tx*tx+ty*ty);tx/=tl;ty/=tl;       // направление на улей
  var hit=b.state==='hit',steal=b.state==='steal';
  // туловище тянется из угла
  c.strokeStyle='#75491f';c.lineWidth=58;c.lineCap='round';c.beginPath();c.moveTo(p.hx,p.hy);c.lineTo(x-tx*10,y-ty*10);c.stroke();
  c.strokeStyle='#8a5a2b';c.lineWidth=44;c.beginPath();c.moveTo(p.hx,p.hy);c.lineTo(x-tx*10,y-ty*10);c.stroke();
  // лапы
  var reach=steal?1:hit?0:clamp((b.t/b.T-.4)/.6,0,1);
  if(reach>0){var d=24+reach*24,px=-ty,py=tx;
    for(i=-1;i<=1;i+=2){var ax=x+tx*d+px*21*i,ay=y+ty*d+py*21*i+Math.sin(g.time*9+i)*1.5*reach;
      c.strokeStyle='#8a5a2b';c.lineWidth=15;c.beginPath();c.moveTo(x+px*20*i,y+py*20*i);c.lineTo(ax,ay);c.stroke();
      c.fillStyle='#75491f';circ(c,ax,ay,10.5);c.fill();c.fillStyle='#e2c08f';circ(c,ax+tx*1,ay+ty*1,4.5);c.fill();
      for(var q=-1;q<=1;q++){circ(c,ax+tx*8+px*5*q,ay+ty*8+py*5*q,2);c.fill();}}
    if(steal)drawJar(x+tx*(d+2),y+ty*(d+2)+8,1.15);}
  c.save();c.translate(x,y);
  if(hit){var sq=Math.min(1,b.st/.08);c.scale(1+.16*sq,1-.14*sq);c.rotate(Math.sin(b.st*30)*.08);}
  else c.rotate(Math.sin(g.time*4+b.c)*.03);
  // уши
  for(i=-1;i<=1;i+=2){c.fillStyle='#75491f';circ(c,23*i,-24,11.5);c.fill();c.fillStyle='#d9a071';circ(c,23*i,-24,6);c.fill();}
  // голова
  var gr=c.createRadialGradient(-8,-12,4,0,0,36);gr.addColorStop(0,'#a8703a');gr.addColorStop(1,'#7a4d22');
  c.fillStyle=gr;ell(c,0,0,34,30.5);c.fill();
  c.fillStyle='#8f5e2e';ell(c,-25,6,9,11);c.fill();ell(c,25,6,9,11);c.fill();   // щёки
  // морда
  c.fillStyle='#e8c99a';ell(c,0,11,17.5,13.5);c.fill();
  c.fillStyle='#2b1a0c';ell(c,0,4.5,7.5,5.2);c.fill();c.fillStyle='rgba(255,255,255,.6)';ell(c,-2,3,2.2,1.2);c.fill();
  c.strokeStyle='#2b1a0c';c.lineWidth=1.8;c.lineCap='round';
  if(hit){c.beginPath();c.moveTo(-8,17);c.quadraticCurveTo(-4,13,0,17);c.quadraticCurveTo(4,21,8,17);c.stroke();}
  else if(steal){c.fillStyle='#7a1f1f';c.beginPath();c.moveTo(-10,13);c.quadraticCurveTo(0,26,10,13);c.closePath();c.fill();c.stroke();c.fillStyle='#fff';c.fillRect(-5,13.5,10,2.4);}
  else{c.beginPath();c.moveTo(0,9.5);c.lineTo(0,13);c.moveTo(-7,14);c.quadraticCurveTo(-3.5,18,0,13);c.quadraticCurveTo(3.5,18,7,14);c.stroke();
    if(reach>.25){c.fillStyle='#e8627c';ell(c,2.5,18.5,3.2,3.6*Math.min(1,reach*1.5));c.fill();}}
  // глаза
  if(hit){c.lineWidth=2.4;for(i=-1;i<=1;i+=2){c.beginPath();c.moveTo(12*i-4,-11);c.lineTo(12*i+4,-3);c.moveTo(12*i+4,-11);c.lineTo(12*i-4,-3);c.stroke();}}
  else{for(i=-1;i<=1;i+=2){c.fillStyle='#fff';ell(c,12*i,-7,5.6,6.2);c.fill();c.fillStyle='#2b1a0c';circ(c,12*i+tx*2.4,-7+ty*2.4,3.1);c.fill();c.fillStyle='#fff';circ(c,12*i+tx*2.4-1,-8.2+ty*2.4,1);c.fill();
      c.strokeStyle='#4a2c12';c.lineWidth=2.4;c.beginPath();c.moveTo(12*i-6*i,-13-(steal?3:0));c.lineTo(12*i+6*i,-16+(steal?0:1));c.stroke();}}
  if(hit){   // шишка и звёздочки вокруг
    c.fillStyle='#c97a6a';ell(c,4,-29,8,6);c.fill();
    for(i=0;i<3;i++){var an=b.st*9+i*2.094;star(c,Math.cos(an)*26+2,-40+Math.sin(an)*7,4.5,'#ffd84a');}}
  c.restore();
  // шкала: сколько осталось до кражи
  if(b.state==='in'&&b.e>.85){var left=1-b.t/b.T;c.lineWidth=4.5;c.lineCap='round';c.strokeStyle='rgba(255,255,255,.55)';c.beginPath();c.arc(x,y,43,0,6.2832);c.stroke();
    c.strokeStyle=left>.5?'#f2b01e':left>.25?'#f07a1a':'#e0321e';c.beginPath();c.arc(x,y,43,-1.5708,-1.5708+6.2832*left);c.stroke();}
}
function star(c,x,y,r,col){c.save();c.translate(x,y);c.fillStyle=col;c.beginPath();for(var i=0;i<10;i++){var a=i*.6283-1.5708,q=i%2?r*.45:r;c.lineTo(Math.cos(a)*q,Math.sin(a)*q);}c.closePath();c.fill();c.restore();}

// ---------- пчеловод ----------
function keeperPose(){
  var sw=g.swing,x=HOME.x,y=HOME.y,flip=g.flip,ang=-1.2+Math.sin(g.time*2.2)*.05,arc=null;
  if(sw){
    var B=SHOWN[sw.c],sx0=HOME.x,sy0=HOME.y-52*KS,dx=sx0-B[0],dy=sy0-B[1],dl=Math.sqrt(dx*dx+dy*dy);
    var tx=B[0]+dx/dl*86*KS,ty=B[1]+dy/dl*86*KS+52*KS;
    var t=sw.t,s=t<.11?easeOut(t/.11):t<.27?1:Math.max(0,1-(t-.27)/.22);
    x=HOME.x+(tx-HOME.x)*s;y=HOME.y+(ty-HOME.y)*s;flip=B[0]<HOME.x;
    var th=Math.atan2(B[1]-(y-52*KS),Math.abs(B[0]-x)),q=easeOut(clamp(t/.13,0,1)),back=clamp((t-.3)/.19,0,1);
    var a0=th-1.25,a1=th+.12;ang=a0+(a1-a0)*q;ang=ang+(-1.2-ang)*back;
    if(t<.22)arc={a0:a0,a1:ang,al:1-t/.22};
  }
  return {x:x,y:y,flip:flip,ang:ang,arc:arc,bob:sw?0:Math.sin(g.time*2.2)*1.2};
}
function drawKeeper(P){
  var c=ctx,i;c.save();c.translate(P.x,P.y);
  c.fillStyle='rgba(30,60,20,.25)';ell(c,0,2,21,6);c.fill();
  c.scale(P.flip?-KS:KS,KS);
  // ноги и сапоги
  c.fillStyle='#f1ebdc';c.strokeStyle='#c9bfa6';c.lineWidth=1;rr(c,-10,-31,9.5,24,3);c.fill();c.stroke();rr(c,1,-31,9.5,24,3);c.fill();c.stroke();
  c.fillStyle='#4a3320';rr(c,-12,-9,12,9,3);c.fill();rr(c,0,-9,13,9,3);c.fill();c.fillStyle='#2f1f12';c.fillRect(-12,-2,12,2);c.fillRect(0,-2,13,2);
  c.translate(0,P.bob);
  // дальняя рука
  c.strokeStyle='#e6dfcc';c.lineWidth=7.5;c.lineCap='round';c.beginPath();c.moveTo(-10,-54);c.lineTo(-16,-38);c.stroke();c.fillStyle='#e0a92e';circ(c,-16.5,-36,4.6);c.fill();
  // куртка
  var gr=c.createLinearGradient(-14,0,14,0);gr.addColorStop(0,'#efe8d6');gr.addColorStop(.5,'#fffdf5');gr.addColorStop(1,'#e9e1cc');
  c.fillStyle=gr;rr(c,-14.5,-62,29,35,9);c.fill();c.strokeStyle='#c9bfa6';c.lineWidth=1;c.stroke();
  c.beginPath();c.moveTo(0,-58);c.lineTo(0,-28);c.stroke();rr(c,3.5,-43,8,7.5,2);c.stroke();c.fillStyle='#d8cfb8';rr(c,-14.5,-32,29,5,2.5);c.fill();
  // голова, борода
  c.fillStyle='#f1c9a0';circ(c,1,-71,10);c.fill();
  c.fillStyle='#f4f4f0';c.beginPath();c.moveTo(-7,-69);c.quadraticCurveTo(-6,-55,3,-56);c.quadraticCurveTo(11,-56,10.5,-69);c.quadraticCurveTo(3,-64,-7,-69);c.fill();
  c.fillStyle='#d9d9d2';c.beginPath();c.moveTo(-1,-67.5);c.quadraticCurveTo(4,-64.5,9,-67.5);c.quadraticCurveTo(4,-66.5,-1,-67.5);c.fill();
  c.fillStyle='#3a2413';circ(c,2.5,-73,1.2);c.fill();circ(c,7.5,-73,1.2);c.fill();c.fillStyle='#e3a98a';circ(c,5.5,-70.5,1.6);c.fill();
  // сетка
  c.fillStyle='rgba(70,70,60,.16)';c.beginPath();c.moveTo(-17,-78);c.lineTo(-13,-58);c.quadraticCurveTo(0,-54,14,-58);c.lineTo(18,-78);c.closePath();c.fill();
  c.strokeStyle='rgba(50,50,40,.22)';c.lineWidth=.6;for(i=-14;i<=16;i+=3.4){c.beginPath();c.moveTo(i*1.1,-78);c.lineTo(i*.9,-57);c.stroke();}
  for(i=-74;i<-58;i+=4){c.beginPath();c.moveTo(-16,i);c.lineTo(17,i);c.stroke();}
  // шляпа
  c.fillStyle='#e6c873';rr(c,-9,-91,20,15,7);c.fill();c.fillStyle='#a9432e';c.fillRect(-9,-82,20,3.2);
  c.fillStyle='#dcb95e';ell(c,1,-78,19,4.8);c.fill();c.strokeStyle='#b08f3a';c.lineWidth=1;c.stroke();
  c.strokeStyle='rgba(150,115,40,.5)';c.lineWidth=.7;c.beginPath();c.moveTo(-5,-90);c.lineTo(-5,-83);c.moveTo(1,-91);c.lineTo(1,-83);c.moveTo(7,-90);c.lineTo(7,-83);c.stroke();
  // след взмаха
  var sx=8,sy=-54;
  if(P.arc){c.strokeStyle='rgba(255,255,255,'+(.5*P.arc.al)+')';c.lineWidth=26;c.lineCap='butt';c.beginPath();c.arc(sx,sy,70,P.arc.a0,P.arc.a1);c.stroke();}
  // рука с веником
  var hx=sx+Math.cos(P.ang)*20,hy=sy+Math.sin(P.ang)*20;
  c.save();c.translate(hx,hy);c.rotate(P.ang);
  gr=c.createLinearGradient(0,-14,0,14);gr.addColorStop(0,'#f0c765');gr.addColorStop(.5,'#dba63c');gr.addColorStop(1,'#c18a25');
  c.fillStyle=gr;c.beginPath();c.moveTo(22,-5);c.lineTo(62,-15);c.lineTo(65,-9);c.lineTo(63,-3);c.lineTo(67,2);c.lineTo(63,8);c.lineTo(65,14);c.lineTo(22,5);c.closePath();c.fill();
  c.strokeStyle='rgba(140,95,20,.6)';c.lineWidth=.8;for(i=-4;i<=4;i++){c.beginPath();c.moveTo(22,i*1.1);c.lineTo(63,i*3.4);c.stroke();}
  c.fillStyle='#c9973a';rr(c,-8,-3.2,32,6.4,3);c.fill();c.strokeStyle='#8f6a22';c.lineWidth=.8;c.stroke();
  c.strokeStyle='#b5371f';c.lineWidth=2.2;c.beginPath();c.moveTo(25,-5.5);c.lineTo(25,5.5);c.moveTo(33,-7.5);c.lineTo(33,7.5);c.stroke();
  c.restore();
  c.strokeStyle='#f1ebdc';c.lineWidth=8;c.lineCap='round';c.beginPath();c.moveTo(sx,sy);c.lineTo(hx,hy);c.stroke();
  c.strokeStyle='#c9bfa6';c.lineWidth=1;c.beginPath();c.arc(sx,sy,4,0,6.2832);c.stroke();
  c.fillStyle='#e0a92e';circ(c,hx,hy,5);c.fill();c.strokeStyle='#b88417';c.stroke();
  c.restore();
}

// ---------- интерфейс на поле ----------
function drawHud(){
  var c=ctx,i;
  c.fillStyle='rgba(255,250,240,.9)';rr(c,132,8,96,44,12);c.fill();c.strokeStyle='#c98a12';c.lineWidth=1.5;c.stroke();
  c.fillStyle='#7c6650';c.font='600 9px -apple-system,Segoe UI,Roboto,Arial,sans-serif';c.textAlign='center';c.textBaseline='alphabetic';c.fillText('СЧЁТ',180,21);
  c.fillStyle='#3a2413';c.font='bold 25px Georgia,serif';c.fillText(String(g.score),180,45);
  for(i=0;i<3;i++){c.globalAlpha=i<g.lives?1:.22;drawJar(160+i*20,78,.95);}c.globalAlpha=1;
  c.font='600 9px -apple-system,Segoe UI,Roboto,Arial,sans-serif';c.fillStyle='rgba(58,36,19,.75)';c.fillText('рекорд '+Math.max(g.best,g.score)+' · уровень '+(1+Math.floor(g.score/10)),180,93);
}
function addPop(x,y,text,col,big){g.pops.push({x:x,y:y,t:0,text:text,col:col,big:big});}
function drawFx(dt){
  var c=ctx,i,s,p;
  for(i=g.stars.length-1;i>=0;i--){s=g.stars[i];s.t+=dt;if(s.t>s.l){g.stars.splice(i,1);continue;}s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=260*dt;
    c.globalAlpha=1-s.t/s.l;c.save();c.translate(s.x,s.y);c.rotate(s.t*8);star(c,0,0,s.r,s.col);c.restore();}
  c.globalAlpha=1;
  for(i=g.pops.length-1;i>=0;i--){p=g.pops[i];p.t+=dt;if(p.t>.9){g.pops.splice(i,1);continue;}
    var sc=p.t<.12?p.t/.12*1.25:1.25-Math.min(.25,(p.t-.12)*2);
    c.save();c.translate(clamp(p.x,48,W-48),p.y-p.t*34);c.scale(sc,sc);c.rotate(p.big?-.1:0);c.globalAlpha=p.t>.6?1-(p.t-.6)/.3:1;
    c.font='bold '+(p.big?22:15)+'px Georgia,serif';c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=5;c.strokeStyle='#fffaf0';c.strokeText(p.text,0,0);c.fillStyle=p.col;c.fillText(p.text,0,0);c.restore();}
  c.globalAlpha=1;
}

// ---------- ход игры ----------
function curT(){return Math.max(.82,2.5-g.score*.024);}
function gap(){return Math.max(.32,1.25-g.score*.014)*(.7+Math.random()*.6);}
function spawn(){
  var free=[],c;for(c=0;c<4;c++){if(!g.bears.some(function(b){return b.c===c;}))free.push(c);}
  if(!free.length)return;
  if(free.length>1&&g.lastC!=null&&Math.random()<.65)free=free.filter(function(x){return x!==g.lastC;});
  c=free[Math.floor(Math.random()*free.length)];g.lastC=c;
  g.bears.push({c:c,t:0,T:curT(),state:'in',st:0,e:0,e0:0});
}
function update(dt){
  var i,b;g.time+=dt;g.angry=Math.max(0,g.angry-dt*.8);g.shake=Math.max(0,g.shake-dt);
  if(g.swing){g.swing.t+=dt;if(g.swing.t>.5){g.flip=SHOWN[g.swing.c][0]<HOME.x;g.swing=null;}}
  if(g.state!=='play')return;
  if(g.ending>0){g.ending-=dt;if(g.ending<=0){gameOver();return;}}
  else{
    g.spawnIn-=dt;
    var max=g.score<12?1:g.score<35?2:3,act=g.bears.filter(function(x){return x.state==='in';}).length;
    if(g.spawnIn<=0&&act<max){spawn();g.spawnIn=gap();}
  }
  for(i=g.bears.length-1;i>=0;i--){b=g.bears[i];
    if(b.state==='in'){b.t+=dt;b.e=easeOut(Math.min(1,b.t/(b.T*.4)));
      if(b.t>=b.T&&g.ending<=0){b.state='steal';b.st=0;b.e0=b.e;loseLife(b);}}
    else{b.st+=dt;var d=b.state==='steal'?.45:.22;if(b.st>d)b.e=Math.max(0,b.e0*(1-(b.st-d)/.4));if(b.st>d+.42)g.bears.splice(i,1);}
  }
}
function loseLife(b){
  g.lives--;g.shake=.35;g.angry=1;SND.steal();buzz(120);
  var s=SHOWN[b.c];addPop(s[0],s[1]-50,'Унёс мёд!','#b5281a');
  if(g.lives<=0){g.ending=.9;g.bears.forEach(function(x){if(x.state==='in'){x.state='steal';x.st=0;x.e0=x.e;}});}
}
function tap(c){
  if(g.state!=='play'||g.ending>0||g.time<g.lock)return;
  var b=null,i;for(i=0;i<g.bears.length;i++){if(g.bears[i].c===c&&g.bears[i].state==='in'&&g.bears[i].e>.15)b=g.bears[i];}
  g.swing={c:c,t:0};var s=SHOWN[c];
  if(b){b.state='hit';b.st=0;b.e0=b.e;g.score++;g.lock=g.time+.09;SND.slap();buzz(18);
    addPop(s[0],s[1]-52,'ШЛЁП!','#b5371f',true);
    for(i=0;i<9;i++){var a=Math.random()*6.28,v=70+Math.random()*110;g.stars.push({x:s[0],y:s[1]-14,vx:Math.cos(a)*v,vy:Math.sin(a)*v-70,t:0,l:.5+Math.random()*.3,r:3+Math.random()*3.5,col:i%3?'#ffd84a':'#fff'});}
    if(g.score%10===0){addPop(180,190,'Уровень '+(1+g.score/10),'#5a3a1e',true);SND.level();}
    if(g.score%30===0&&g.lives<3){g.lives++;addPop(180,120,'+1 банка мёда','#8a5a08');}
  }else{g.lock=g.time+.36;SND.miss();addPop(s[0],s[1]-30,'мимо','#7c6650');}
}
function startGame(){
  g.state='play';g.score=0;g.lives=3;g.bears=[];g.stars=[];g.pops=[];g.swing=null;g.lock=0;g.spawnIn=.9;g.ending=0;g.lastC=null;g.angry=0;g.newBest=false;mus.step=0;
  overlay();
}
function gameOver(){
  g.state='over';g.bears=[];
  if(g.score>g.best){g.best=g.score;g.newBest=true;lset('best',g.best);}
  SND.over();overlay();
}
function pause(){if(g.state==='play'){g.state='pause';overlay();}}
function resume(){if(g.state==='pause'){g.state='play';last=0;overlay();}}

// ---------- кадр ----------
function frame(ts){
  raf=0;if(!visible)return;
  var dt=last?Math.min(.05,(ts-last)/1000):0;last=ts;
  if(g.state==='pause')dt=0;
  update(dt);draw(dt);
  raf=requestAnimationFrame(frame);
}
function draw(dt){
  var c=ctx,i;c.setTransform(k,0,0,k,0,0);
  if(g.shake>0)c.translate((Math.random()-.5)*7*g.shake/.35,(Math.random()-.5)*7*g.shake/.35);
  c.drawImage(bg,0,0,W,H);
  drawClouds(dt);
  for(i=0;i<g.bears.length;i++)drawBear(g.bears[i]);
  var P=keeperPose(),behind=P.y<HIVE.y+4;
  if(behind)drawKeeper(P);
  drawHive();
  for(i=0;i<g.lives&&i<3;i++)drawJar(JARS[i][0],JARS[i][1],1);
  drawBees(dt);
  if(!behind)drawKeeper(P);
  c.drawImage(fg,0,0,W,H);
  drawSign();
  drawFx(dt);
  drawHud();
}

// ---------- страница ----------
function $(id){return document.getElementById(id);}
function overlay(){
  var o=$('gOv'),h='';
  if(g.state==='menu')h='<h2>Береги мёд!</h2><p>Медведи лезут к улью из четырёх углов. Нажмите на тот угол, откуда вылез медведь, — пчеловод шлёпнет его веником.</p><p>Не успели — медведь унесёт банку мёда. Банок три.</p>'+(g.best?'<p class="g-rec">Ваш рекорд: <b>'+g.best+'</b></p>':'')+'<button class="btn" data-g="start">Играть</button>';
  else if(g.state==='over')h='<h2>Мёд унесли!</h2><p class="g-score">Отбито медведей: <b>'+g.score+'</b></p><p class="g-rec">'+(g.newBest&&g.score>0?'Новый рекорд!':'Рекорд: <b>'+g.best+'</b>')+'</p><button class="btn" data-g="start">Ещё раз</button>';
  else if(g.state==='pause')h='<h2>Пауза</h2><button class="btn" data-g="resume">Продолжить</button>';
  o.innerHTML=h;o.hidden=!h;musSync();
  $('gPause').disabled=g.state!=='play';
  $('gSound').textContent=mute?'Звук и музыка выключены':'Звук и музыка включены';$('gSound').setAttribute('aria-pressed',mute?'false':'true');
}
function resize(){
  var box=$('gBox');if(!box)return;
  var top=box.getBoundingClientRect().top+(window.pageYOffset||0),nav=document.querySelector('nav'),navH=nav?nav.offsetHeight:64;
  var availH=window.innerHeight-Math.min(top,window.innerHeight*.35)-navH-70;
  var w=Math.floor(Math.max(230,Math.min(box.parentNode.clientWidth,480,availH*W/H)));
  box.style.width=w+'px';
  var dpr=Math.min(3,window.devicePixelRatio||1),nk=w*dpr/W;
  if(Math.abs(nk-k)>.001||!bg){k=nk;cv.width=Math.round(W*k);cv.height=Math.round(H*k);bg=buildBg();fg=buildFg();}
}
function build(){
  if(built)return;built=true;
  cv=$('gCanvas');ctx=cv.getContext('2d');
  cv.addEventListener('pointerdown',function(e){
    e.preventDefault();var r=cv.getBoundingClientRect();
    tap((e.clientX-r.left<r.width/2?0:1)+(e.clientY-r.top<r.height/2?0:2));
  });
  $('v-game').addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-g]'):null;if(!b)return;var a=b.getAttribute('data-g');
    if(a==='start')startGame();else if(a==='resume')resume();else if(a==='pause')pause();
    else if(a==='sound'){mute=!mute;lset('mute',mute);overlay();if(!mute)SND.start();}
  });
  var KEYS={q:0,'й':0,'7':0,e:1,'у':1,w:1,'ц':1,'9':1,a:2,'ф':2,'1':2,d:3,'в':3,s:3,'ы':3,'3':3};
  document.addEventListener('keydown',function(e){
    if(!visible||e.repeat)return;var key=(e.key||'').toLowerCase();
    if(KEYS.hasOwnProperty(key)){tap(KEYS[key]);e.preventDefault();}
    else if(key===' '||key==='enter'){if(g.state==='pause')resume();else if(g.state!=='play')startGame();else if(key===' ')pause();e.preventDefault();}
  });
  window.addEventListener('resize',function(){if(visible)resize();});
  document.addEventListener('visibilitychange',function(){if(document.hidden)pause();});
}
window.PchGame={
  show:function(){build();visible=true;resize();overlay();last=0;if(!raf)raf=requestAnimationFrame(frame);},
  hide:function(){if(!visible)return;visible=false;pause();musStop();if(raf){cancelAnimationFrame(raf);raf=0;}},
  _g:g,_tap:tap,_step:update,_mus:mus
};
})();
