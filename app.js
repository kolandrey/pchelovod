(function(){
'use strict';
var MONTHS=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
var MGEN=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
var MSHORT=['Я','Ф','М','А','М','И','И','А','С','О','Н','Д'];
var CUM=[0,31,59,90,120,151,181,212,243,273,304,334];
var DAY=86400000;
var KINDS={check:'Осмотр',feed:'Подкормка',treat:'Обработка',honey:'Откачка мёда',queen:'Работа с маткой',other:'Другое'};
var QUEEN={'':'не отмечено',seen:'видел матку',eggs:'есть засев',cells:'маточники',none:'матки нет'};
var REPS=[['none','Не повторять'],['7','Каждые 7 дней'],['9','Каждые 9 дней'],['14','Каждые 14 дней'],['21','Каждый 21 день'],['30','Каждые 30 дней'],['year','Каждый год']];

// ---- хранилище (может быть недоступно) ----
var mem={};
function load(k,d){try{var v=localStorage.getItem('pch.'+k);return v===null?d:JSON.parse(v);}catch(e){return (k in mem)?mem[k]:d;}}
function save(k,v){mem[k]=v;try{localStorage.setItem('pch.'+k,JSON.stringify(v));}catch(e){}}

var st={
  zone: load('zone','central'),
  adj: load('adj',0),
  lead: load('lead',3),
  onlyKey: load('onlyKey',true),
  done: load('done',{}),
  sent: load('sent',{}),
  custom: load('custom',[]),
  hives: load('hives',[]),
  recs: load('recs',[]),
  month: new Date().getMonth(),
  open: null
};
function $(id){return document.getElementById(id);}
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
function today(){var d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
function pad(n){return (n<10?'0':'')+n;}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function parseIso(s){var p=String(s).split('-');return new Date(+p[0],+p[1]-1,+p[2]);}
function addDays(d,n){var x=new Date(d.getTime());x.setDate(x.getDate()+n);return x;}
function zone(){return ZONES.filter(function(z){return z.id===st.zone;})[0]||ZONES[1];}
function doy(md){var p=md.split('-');return CUM[+p[0]-1]+(+p[1]);}
function shiftOf(t){
  var z=zone();
  if(t.s==='sp')return z.sp+st.adj;
  if(t.s==='su')return z.su+Math.round(st.adj/2);
  if(t.s==='au')return z.au-st.adj;
  return 0;
}
function clamp(n){return Math.max(1,Math.min(365,n));}
function occ(year){
  return TASKS.map(function(t){
    var sh=shiftOf(t), a=clamp(doy(t.from)+sh), b=clamp(doy(t.to)+sh);
    return {t:t,year:year,a:a,b:b,start:new Date(year,0,a),end:new Date(year,0,b),id:year+':'+t.id};
  });
}
function days(a,b){return Math.round((b-a)/DAY);}
function fmt(d){return d.getDate()+' '+MGEN[d.getMonth()];}
function fmtY(d){return fmt(d)+' '+d.getFullYear();}
function range(o){return fmt(o.start)+' — '+fmt(o.end);}
function plural(n,a,b,c){var m=n%100,k=n%10;return (m>10&&m<20)?c:k===1?a:(k>=2&&k<=4)?b:c;}
function nDays(n){return n+' '+plural(n,'день','дня','дней');}
function inDays(n){return 'через '+nDays(n);}
function cap(s){return s.charAt(0).toUpperCase()+s.slice(1);}

// ================= календарь работ =================
function taskCard(o,mode){
  var t=o.t,c=CATS[t.cat],done=!!st.done[o.id],td=today(),badge='';
  if(mode!=='plain'){
    if(td<o.start)badge='<span class="badge">'+inDays(days(td,o.start))+'</span>';
    else if(td<=o.end){var left=days(td,o.end);badge='<span class="badge now">идёт'+(left>0?', ещё '+nDays(left):', последний день')+'</span>';}
    else if(!done)badge='<span class="badge late">срок прошёл</span>';
  }
  return '<div class="card task'+(done?' done':'')+'">'+
    '<input class="chk" type="checkbox" data-id="'+o.id+'"'+(done?' checked':'')+' aria-label="Выполнено: '+h(t.title)+'">'+
    '<div><div class="t-title">'+t.title+'</div>'+
    '<div class="t-meta"><span>'+range(o)+'</span><span><i class="dot" style="background:'+c.color+'"></i>'+c.name+'</span>'+
    (t.key?'<span class="key">ключевая работа</span>':'')+badge+'</div></div>'+
    '<div class="t-text">'+t.text+'</div></div>';
}
function repLabel(c){
  if(c.rep==='none'||!c.rep)return '';
  for(var i=0;i<REPS.length;i++)if(REPS[i][0]===c.rep)return REPS[i][1].toLowerCase();
  return '';
}
// карточка своего напоминания; when — дата показа (для повторов в месяце), primary — ближайший срок
function customCard(c,when,plain){
  var d=when||parseIso(c.date),td=today(),n=days(td,d),badge='',primary=!when||iso(when)===c.date,rl=repLabel(c);
  if(!plain){
    if(n<0)badge='<span class="badge late">просрочено на '+nDays(-n)+'</span>';
    else if(n===0)badge='<span class="badge now">сегодня</span>';
    else badge='<span class="badge">'+inDays(n)+'</span>';
  }
  return '<div class="card task own">'+
    (primary?'<input class="chk" type="checkbox" data-cid="'+c.id+'" aria-label="Выполнено: '+h(c.title)+'">':'<span class="chk-ph"></span>')+
    '<div><div class="t-title">'+h(c.title)+'</div>'+
    '<div class="t-meta"><span>'+(d.getFullYear()===td.getFullYear()?fmt(d):fmtY(d))+(c.time?' в '+h(c.time):'')+'</span><span><i class="dot" style="background:var(--lilac)"></i>Своё напоминание</span>'+
    (rl?'<span>'+rl+'</span>':'')+badge+'</div></div>'+
    (c.note?'<div class="t-text">'+h(c.note)+'</div>':'')+'</div>';
}
function activeCustom(){return st.custom.filter(function(c){return !c.done;});}
function completeCustom(id){
  var c=st.custom.filter(function(x){return x.id===id;})[0];if(!c)return;
  if(c.rep==='year'){var d=parseIso(c.date);c.date=iso(new Date(d.getFullYear()+1,d.getMonth(),d.getDate()));}
  else if(c.rep&&c.rep!=='none')c.date=iso(addDays(today(),+c.rep));
  else c.done=true;
  save('custom',st.custom);
}

function upcoming(){
  var td=today(),y=td.getFullYear();
  var all=occ(y).concat(occ(y+1));
  var now=all.filter(function(o){return o.start<=td&&td<=o.end;});
  var soon=all.filter(function(o){var n=days(td,o.start);return n>0&&n<=30;}).sort(function(a,b){return a.start-b.start;});
  return {now:now,soon:soon};
}

function renderToday(){
  var z=zone(),u=upcoming(),td=today(),cs=activeCustom();
  $('todayLbl').textContent=fmtY(td);
  $('zoneNote').innerHTML='<div class="card zone-note"><p><b>'+z.name+'.</b> '+z.where+'.</p>'+
    '<p><b>Медоносы и взяток:</b> '+z.flow+'.</p><p>'+z.note+'</p></div>';
  var nowC=cs.filter(function(c){return days(td,parseIso(c.date))<=0;}).sort(function(a,b){return a.date<b.date?-1:1;});
  var nowHtml=nowC.map(function(c){return customCard(c);}).join('')+u.now.map(function(o){return taskCard(o);}).join('');
  $('nowList').innerHTML=nowHtml||'<p class="empty">На сегодня работ нет.</p>';
  var soon=u.soon.map(function(o){return {d:o.start,html:taskCard(o)};});
  cs.forEach(function(c){var d=parseIso(c.date),n=days(td,d);if(n>0&&n<=30)soon.push({d:d,html:customCard(c)});});
  soon.sort(function(a,b){return a.d-b.d;});
  $('soonList').innerHTML=soon.length?soon.map(function(x){return x.html;}).join(''):'<p class="empty">В ближайшие 30 дней новых работ не начинается.</p>';
  var due=dueList(u),al=$('alert');
  if(due.length){
    al.className='alert show';
    al.innerHTML='<b>Пора обратить внимание</b><ul>'+due.map(function(d){return '<li>'+h(d.text)+'</li>';}).join('')+'</ul>';
  }else{al.className='alert';al.innerHTML='';}
}

// что требует сигнала
function dueList(u){
  u=u||upcoming();var td=today(),out=[];
  activeCustom().forEach(function(c){
    var n=days(td,parseIso(c.date));
    if(n<0)out.push({key:'c:'+c.id+':'+c.date+':late',fresh:true,text:'Просрочено: '+c.title});
    else if(n===0){
      var nw=new Date(),hm=pad(nw.getHours())+':'+pad(nw.getMinutes());
      if(c.time&&hm<c.time)out.push({key:'c:'+c.id+':'+c.date+':soon',fresh:true,text:'Сегодня в '+c.time+': '+c.title});
      else out.push({key:'c:'+c.id+':'+c.date+':start',fresh:true,text:(c.time?'Пора ('+c.time+'): ':'Сегодня: ')+c.title});
    }
    else if(n<=st.lead)out.push({key:'c:'+c.id+':'+c.date+':pre',fresh:true,text:cap(inDays(n))+': '+c.title});
  });
  u.now.forEach(function(o){
    if(st.done[o.id]||(st.onlyKey&&!o.t.key))return;
    var n=days(o.start,td);
    out.push({key:o.id+':start',fresh:n<=3,text:(n===0?'Сегодня начинается: ':'Идёт срок: ')+o.t.title+' (до '+fmt(o.end)+')'});
  });
  u.soon.forEach(function(o){
    if(st.done[o.id]||(st.onlyKey&&!o.t.key))return;
    var n=days(td,o.start);
    if(n<=st.lead)out.push({key:o.id+':pre',fresh:true,text:cap(inDays(n))+': '+o.t.title+' (с '+fmt(o.start)+')'});
  });
  return out;
}

function customDatesIn(c,ms,me){
  var out=[],d=parseIso(c.date);
  if(c.rep&&c.rep!=='none'&&c.rep!=='year'){
    var step=+c.rep,guard=0;
    while(d<=me&&guard++<400){if(d>=ms)out.push(d);d=addDays(d,step);}
  }else if(d>=ms&&d<=me)out.push(d);
  return out;
}
function renderMonths(){
  var y=today().getFullYear(),cm=today().getMonth();
  $('yearLbl').textContent=y+' · '+zone().name;
  $('months').innerHTML=MONTHS.map(function(m,i){
    return '<button data-m="'+i+'" class="'+(i===st.month?'on':'')+(i===cm?' cur':'')+'">'+m+'</button>';
  }).join('');
  var ms=new Date(y,st.month,1),me=new Date(y,st.month+1,0);
  var list=occ(y).filter(function(o){return o.start<=me&&o.end>=ms;}).map(function(o){return {d:o.start,html:taskCard(o,'plain')};});
  activeCustom().forEach(function(c){customDatesIn(c,ms,me).forEach(function(d){list.push({d:d,html:customCard(c,d,true)});});});
  list.sort(function(a,b){return a.d-b.d;});
  $('monthList').innerHTML=list.length?list.map(function(x){return x.html;}).join(''):'<p class="empty">В этом месяце работ нет.</p>';
  var on=$('months').querySelector('.on');
  if(on&&on.scrollIntoView&&$('v-month').className==='on')on.scrollIntoView({block:'nearest',inline:'center'});
}

function renderYear(){
  var td=today(),y=td.getFullYear(),tdoy=CUM[td.getMonth()]+td.getDate();
  var rows=occ(y).sort(function(a,b){return a.a-b.a;}).map(function(o){
    var l=(o.a-1)/365*100,w=(o.b-o.a+1)/365*100,c=CATS[o.t.cat].color;
    return '<tr><td class="nm">'+o.t.title+'</td><td><div class="track" title="'+range(o)+'">'+
      '<div class="bar" style="left:'+l.toFixed(2)+'%;width:'+w.toFixed(2)+'%;background:'+c+'"></div>'+
      '<div class="todayline" style="left:'+((tdoy-.5)/365*100).toFixed(2)+'%"></div></div></td></tr>';
  }).join('');
  $('gantt').innerHTML='<table><thead><tr><th style="text-align:left">'+zone().name+', '+y+'</th><th><div class="mhead">'+
    MSHORT.map(function(m,i){return '<span title="'+MONTHS[i]+'">'+m+'</span>';}).join('')+'</div></th></tr></thead><tbody>'+rows+'</tbody></table>';
  $('legend').innerHTML=Object.keys(CATS).map(function(k){return '<span><i class="dot" style="background:'+CATS[k].color+'"></i>'+CATS[k].name+'</span>';}).join('')+
    '<span><i class="dot" style="background:#b5533c;border-radius:0;width:2px;height:11px"></i>сегодня</span>';
}

// ================= медоносы =================
var pState={type:'all',sort:'honey'};
function num(n){return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,' ');}
function renderPlants(){
  var list=PLANTS.filter(function(p){return pState.type==='all'||p.t===pState.type;}).slice();
  if(pState.sort==='honey')list.sort(function(a,b){return (b.from+b.to)-(a.from+a.to);});
  else if(pState.sort==='bloom')list.sort(function(a,b){return a.m[0]-b.m[0]||a.m[1]-b.m[1];});
  else list.sort(function(a,b){return a.n.localeCompare(b.n,'ru');});
  $('plantList').innerHTML=list.map(function(p){
    var c=PLANT_TYPES[p.t].color;
    return '<div class="card plant"><div class="p-name">'+p.n+'</div><div class="p-val">'+p.from+'–'+p.to+' <small>кг/га</small></div>'+
      '<div class="p-track"><div class="p-bar" style="left:'+(p.from/10)+'%;width:'+((p.to-p.from)/10)+'%;background:'+c+'"></div></div>'+
      '<div class="p-meta">Цветёт: '+p.bloom+'. '+p.note+'</div></div>';
  }).join('');
  $('plantLegend').innerHTML=Object.keys(PLANT_TYPES).map(function(k){return '<span><i class="dot" style="background:'+PLANT_TYPES[k].color+'"></i>'+PLANT_TYPES[k].name+'</span>';}).join('')+'<span>шкала: 0–1000 кг/га</span>';
}
function renderCalc(){
  var p=PLANTS[+$('calcPlant').value],ha=parseFloat(String($('calcHa').value).replace(',','.'));
  if(!p||!(ha>0)){$('calcOut').textContent='Укажите площадь.';return;}
  var a=p.from*ha,b=p.to*ha;
  $('calcOut').innerHTML='Запас нектара в пересчёте на мёд: <b>'+num(a)+'–'+num(b)+' кг</b>.<br>'+
    'Пчёлы обычно берут от трети до половины запаса: <b>'+num(a/3)+'–'+num(b/2)+' кг</b> на всю пасеку.';
}
(function(){
  $('pType').innerHTML='<option value="all">Все медоносы</option>'+Object.keys(PLANT_TYPES).map(function(k){return '<option value="'+k+'">'+PLANT_TYPES[k].name+'</option>';}).join('');
  var idx=PLANTS.map(function(p,i){return i;}).sort(function(a,b){return PLANTS[a].n.localeCompare(PLANTS[b].n,'ru');});
  $('calcPlant').innerHTML=idx.map(function(i){return '<option value="'+i+'">'+PLANTS[i].n+'</option>';}).join('');
  $('pType').addEventListener('change',function(){pState.type=this.value;renderPlants();});
  $('pSort').addEventListener('change',function(){pState.sort=this.value;renderPlants();});
  $('calcPlant').addEventListener('change',renderCalc);
  $('calcHa').addEventListener('input',renderCalc);
  renderPlants();renderCalc();
})();

// ================= мёд =================
var KLBL={fast:'быстрая кристаллизация',mid:'средняя кристаллизация',slow:'медленная кристаллизация'};
function ru(n,d){return n.toFixed(d).replace('.',',');}
function renderHoney(){
  $('densRows').innerHTML=DENSITY.map(function(r){
    return '<tr class="'+(r[0]<=19?'ok':r[0]>=21?'bad':'')+'"><td>'+r[0]+' %</td><td>'+ru(r[1],3)+' г/см³</td><td>'+ru(r[1],2)+' кг</td></tr>';
  }).join('');
  $('honeyList').innerHTML=HONEYS.map(function(x){
    return '<div class="card honey"><div class="h-head"><i class="swatch" style="background:'+x.c+'"></i><span class="p-name">'+x.n+'</span><span class="badge k-'+x.k+'">'+KLBL[x.k]+'</span></div>'+
      '<dl><dt>Цвет</dt><dd>'+x.look+'.</dd><dt>Вкус и аромат</dt><dd>'+x.taste+'.</dd><dt>Кристаллизация</dt><dd>'+x.cryst+'.</dd><dt>Где добывают</dt><dd>'+x.where+'.</dd></dl></div>';
  }).join('');
}
function renderHoneyCalc(){
  var m=parseFloat(String($('hMass').value).replace(',','.')),v=parseFloat(String($('hVol').value).replace(',','.')),o=$('hOut');
  if(!(m>0)||!(v>0)){o.textContent='Укажите вес и объём.';return;}
  var d=m/v;
  if(d<1.37||d>1.47){o.innerHTML='Плотность <b>'+ru(d,3)+' г/см³</b> — для мёда так не бывает. Проверьте вес (без тары) и объём.';return;}
  var w=16+(1.443-d)/0.007,verdict;
  if(w<=18.5)verdict='Зрелый мёд, хорошо хранится.';
  else if(w<=20)verdict='В пределах нормы.';
  else verdict='Выше нормы: мёд незрелый, есть риск брожения.';
  o.innerHTML='Плотность <b>'+ru(d,3)+' г/см³</b>, влажность примерно <b>'+(w<15?'меньше 15':ru(w,1))+' %</b>. '+verdict;
}
$('hMass').addEventListener('input',renderHoneyCalc);
$('hVol').addEventListener('input',renderHoneyCalc);
renderHoney();renderHoneyCalc();

// ================= журнал пасеки =================
function hive(id){return st.hives.filter(function(x){return x.id===id;})[0];}
function hiveRecs(id){
  return st.recs.filter(function(r){return r.hive===id;}).sort(function(a,b){return a.date===b.date?(a.id<b.id?1:-1):(a.date<b.date?1:-1);});
}
function lastVal(recs,f){for(var i=0;i<recs.length;i++)if(recs[i][f]!==''&&recs[i][f]!=null)return recs[i][f];return '';}
var ACTS={check:'Осмотр',feed:'Подкормка',treat:'Обработка',honey:'Откачка мёда',queenChange:'Смена матки'};
function has(v){return v!==''&&v!=null;}
function queenAge(y){
  if(!(+y))return '';
  var a=today().getFullYear()-(+y);
  if(a<0)return 'с '+y+' г.';
  return a<=0?'сеголетка':a+' '+plural(a,'год','года','лет');
}
function queenLbl(x){
  if(!x.queenYear)return '';
  return '<span>матка '+h(x.queenYear)+' г. ('+queenAge(x.queenYear)+')</span>';
}
function hiveNum(x){var k=parseInt(String(x.name).replace(/\D+/g,''),10);return isNaN(k)?1e9:k;}
function indicators(recs){
  var p=lastVal(recs,'power'),s=lastVal(recs,'strength'),mt=lastVal(recs,'mites'),fr=lastVal(recs,'frames'),su=lastVal(recs,'supers'),
      b=lastVal(recs,'brood'),f=lastVal(recs,'feed'),q=lastVal(recs,'queen'),out=[];
  if(has(p))out.push('<span>сила <b>'+h(p)+'</b>/5</span>');
  else if(has(s))out.push('<span><b>'+h(s)+'</b> улочек</span>');
  if(has(mt))out.push('<span>клещ <b>'+h(mt)+'</b>/5</span>');
  if(has(fr))out.push('<span><b>'+h(fr)+'</b> '+plural(+fr,'рамка','рамки','рамок')+'</span>');
  if(has(su)&&+su>0)out.push('<span>магазинов: <b>'+h(su)+'</b></span>');
  if(has(b))out.push('<span><b>'+h(b)+'</b> рамок расплода</span>');
  if(has(f))out.push('<span><b>'+h(f)+'</b> кг корма</span>');
  if(q)out.push('<span>матка: '+QUEEN[q]+'</span>');
  return out.length?'<div class="ind">'+out.join('')+'</div>':'';
}
function recLine(r){
  var p=[];
  if(has(r.power))p.push('сила '+h(r.power)+'/5');
  if(has(r.strength))p.push(h(r.strength)+' ул.');
  if(has(r.mites))p.push('клещ '+h(r.mites)+'/5');
  if(has(r.frames))p.push(h(r.frames)+' '+plural(+r.frames,'рамка','рамки','рамок'));
  if(has(r.supers))p.push(+r.supers>0?'магазинов: '+h(r.supers):'без магазина');
  if(has(r.brood))p.push('расплод '+h(r.brood)+' рам.');
  if(has(r.feed))p.push('корм '+h(r.feed)+' кг');
  if(r.queen)p.push('матка: '+QUEEN[r.queen]);
  if(has(r.honey))p.push('мёд '+h(r.honey)+' кг');
  if(has(r.newQueen))p.push('новая матка '+h(r.newQueen)+' г.');
  return p.join(' · ');
}
function recBadges(r){
  var a=r.acts&&r.acts.length?r.acts.map(function(k){return ACTS[k];}):(r.kind?[KINDS[r.kind]]:['Запись']);
  return a.map(function(t){return '<span class="badge">'+t+'</span>';}).join('');
}
function renderJournal(){
  var box=$('journal'),td=today(),y=td.getFullYear();
  var hv=st.open&&hive(st.open);
  if(!hv){
    st.open=null;
    var honey=0;st.recs.forEach(function(r){if(r.date.slice(0,4)===String(y)&&r.honey!=='')honey+=parseFloat(r.honey)||0;});
    var nbad=st.hives.filter(function(x){return x.problem;}).length;
    var html='<h2>Журнал пасеки <small>'+st.hives.length+' '+plural(st.hives.length,'улей','улья','ульев')+
      (nbad?' · <span class="badcount">проблемных: '+nbad+'</span>':'')+
      (honey?' · мёда за '+y+': '+(Math.round(honey*10)/10)+' кг':'')+'</small></h2>'+
      '<div class="row"><button class="btn" data-act="addHive">＋ Добавить ульи</button></div>';
    if(!st.hives.length)html+='<p class="empty">Пока нет ни одного улья. Добавьте ульи по номерам — сразу один или целую пасеку. Потом заходите в улей и отмечайте осмотр, силу семьи, клеща, рамки и магазины.</p>';
    html+='<div class="hgrid">'+st.hives.slice().sort(function(a,b){return hiveNum(a)-hiveNum(b)||String(a.name).localeCompare(String(b.name),'ru');}).map(function(x){
      var recs=hiveRecs(x.id),last=recs[0],ago=last?days(parseIso(last.date),td):null,p=lastVal(recs,'power');
      return '<div class="card hive htile'+(x.problem?' bad':'')+'" data-act="openHive" data-id="'+x.id+'" role="button" tabindex="0">'+
        '<div class="t-title">'+h(x.name)+'</div>'+
        (x.problem?'<div class="badtag">проблемный</div>':'')+
        '<div class="hint">'+(has(p)?'сила '+h(p)+'/5':'сила —')+'</div>'+
        '<div class="hint">'+(last?(ago>0?nDays(ago)+' назад':'сегодня'):'нет записей')+'</div></div>';
    }).join('')+'</div>';
    box.innerHTML=html;return;
  }
  var recs=hiveRecs(hv.id);
  var prev=neighbor(hv.id,-1),next=neighbor(hv.id,1),flash=st.flash;st.flash=null;
  box.innerHTML='<div class="row hnav"><button class="btn back" data-act="back">← Все ульи</button><span class="hnav-r">'+
    (prev?'<button class="btn sec" data-act="openHive" data-id="'+prev.id+'">‹ '+h(prev.name)+'</button>':'')+
    (next?'<button class="btn sec" data-act="openHive" data-id="'+next.id+'">'+h(next.name)+' ›</button>':'')+'</span></div>'+
    (flash?'<p class="flash" role="status">'+h(flash)+'</p>':'')+
    '<h2 style="margin-top:6px">'+h(hv.name)+'</h2>'+
    '<div class="t-meta">'+(hv.type?'<span>'+h(hv.type)+'</span>':'')+queenLbl(hv)+'</div>'+
    (hv.note?'<p class="hint">'+h(hv.note)+'</p>':'')+indicators(recs)+
    '<label class="pbl'+(hv.problem?' on':'')+'"><input type="checkbox" data-problem="'+hv.id+'"'+(hv.problem?' checked':'')+'> Проблемный улей</label>'+
    recFormHtml(hv,recs)+
    '<div class="row">'+
    '<button class="btn sec" data-act="remindHive" data-id="'+hv.id+'">Напомнить об осмотре</button></div>'+
    (recs.length?recs.map(function(r){
      var line=recLine(r);
      return '<div class="card rec"><div class="t-meta"><b>'+fmtY(parseIso(r.date))+'</b>'+recBadges(r)+'</div>'+
        (line?'<div class="recline">'+line+'</div>':'')+(r.text?'<div class="t-text" style="margin-top:4px">'+h(r.text)+'</div>':'')+
        '<div><button class="link danger" data-act="delRec" data-id="'+r.id+'">Удалить запись</button></div></div>';
    }).join(''):'<p class="empty">Записей пока нет.</p>')+
    '<div class="row" style="margin-top:18px"><button class="btn sec" data-act="editHive" data-id="'+hv.id+'">Изменить улей</button>'+
    '<button class="link danger" data-act="delHive" data-id="'+hv.id+'">Удалить улей</button></div>'+
    '<button class="btn back wide" data-act="back">← Вернуться ко всем ульям</button>';
}

// ---- окно ввода ----
var dlg=$('dlg'),dlgSave=null;
function field(label,html){return '<label>'+label+html+'</label>';}
function openDlg(title,body,onSave){
  dlgSave=onSave;
  $('dlgForm').innerHTML='<h3>'+title+'</h3>'+body+'<p class="err" id="dlgErr"></p>'+
    '<div class="row"><button class="btn" type="submit">Сохранить</button><button class="btn sec" type="button" data-act="closeDlg">Отмена</button></div>';
  if(dlg.showModal){try{dlg.showModal();}catch(e){dlg.setAttribute('open','');}}else dlg.setAttribute('open','');
}
function closeDlg(){if(dlg.close)dlg.close();else dlg.removeAttribute('open');}
function val(n){var el=$('dlgForm').elements[n];return el?String(el.value).trim():'';}
$('dlgForm').addEventListener('submit',function(e){
  e.preventDefault();
  var err=dlgSave?dlgSave():null;
  if(err){$('dlgErr').textContent=err;return;}
  closeDlg();renderAll();
});

function hiveDlg(x){
  x=x||{};
  openDlg(x.id?'Изменить улей':'Новый улей',
    field('Номер или название','<input name="name" type="text" maxlength="40" required value="'+h(x.name||'')+'" placeholder="Например: № 1">')+
    '<div class="grid2">'+field('Тип улья','<input name="type" type="text" maxlength="30" value="'+h(x.type||'')+'" placeholder="Дадан, Рута, лежак">')+
    field('Год матки','<input name="queenYear" type="number" min="2015" max="2100" value="'+h(x.queenYear||'')+'">')+'</div>'+
    field('Заметка','<textarea name="note" rows="2" maxlength="300" placeholder="Порода, происхождение, особенности">'+h(x.note||'')+'</textarea>'),
    function(){
      if(!val('name'))return 'Укажите номер или название улья.';
      var o=x.id?hive(x.id):{id:uid(),created:iso(today())};
      o.name=val('name');o.type=val('type');o.queenYear=val('queenYear');o.note=val('note');
      if(!x.id){st.hives.push(o);st.open=o.id;}
      save('hives',st.hives);
    });
}
function chk(n){var el=$('dlgForm').elements[n];return !!(el&&el.checked);}
function chips(name,n){
  var o='<div class="chips">';
  for(var i=1;i<=n;i++)o+='<label><input type="radio" name="'+name+'" value="'+i+'"><span>'+i+'</span></label>';
  return o+'</div>';
}
function numOpts(n,sel,empty){
  var o=empty?'<option value="">—</option>':'';
  for(var i=1;i<=n;i++)o+='<option value="'+i+'"'+(String(sel)===String(i)?' selected':'')+'>'+i+'</option>';
  return o;
}
function rchips(name,vals,sel,cls){
  return '<div class="chips'+(cls?' '+cls:'')+'">'+vals.map(function(v){
    return '<label><input type="radio" name="'+name+'" value="'+v[0]+'"'+(String(sel)===String(v[0])?' checked':'')+'><span>'+v[1]+'</span></label>';
  }).join('')+'</div>';
}
function seq(a,b){var o=[];for(var i=a;i<=b;i++)o.push([i,i]);return o;}
// форма записи прямо на странице улья: всё выбирается кнопками
function recFormHtml(hv,recs){
  var fr=lastVal(recs,'frames'),su=lastVal(recs,'supers'),y=today().getFullYear();
  var y1=Math.max(2030,y+4),years=seq(2026,y1); // с 2026 года и вперёд
  if(+hv.queenYear&&(+hv.queenYear<2026||+hv.queenYear>y1))years.push([hv.queenYear,hv.queenYear]);
  return '<form id="recForm" class="card recform" data-id="'+hv.id+'" novalidate>'+
    '<h3>Состояние улья</h3><p class="hint" style="margin:0">Показаны последние отметки. Измените нужное и нажмите «Сохранить».</p>'+
    '<label class="fl">Дата<input name="date" type="date" required value="'+iso(today())+'"></label>'+
    '<div class="flab">Что сделано</div><div class="chips wide">'+Object.keys(ACTS).map(function(k){
      return '<label><input type="checkbox" name="act_'+k+'"'+(k==='check'?' checked':'')+'><span>'+ACTS[k]+'</span></label>';}).join('')+'</div>'+
    '<div class="flab">Сила семьи: 1 — слабая, 5 — очень сильная</div>'+rchips('power',seq(1,5),lastVal(recs,'power'),'g5')+
    '<div class="flab">Заклещёванность: 1 — почти нет, 5 — очень сильная</div>'+rchips('mites',seq(1,5),lastVal(recs,'mites'),'g5')+
    '<div class="flab">Количество рамок</div>'+rchips('frames',seq(1,30),fr,'g6')+
    '<div class="flab">Расплодных рамок</div>'+rchips('brood',seq(0,8),lastVal(recs,'brood'),'g9')+
    '<div class="flab">Магазины</div>'+rchips('supers',[[0,'Нет']].concat(seq(1,6)),su,'g7')+
    '<div class="flab">Год матки'+(hv.queenYear?' — сейчас '+h(hv.queenYear)+' ('+queenAge(hv.queenYear)+')':'')+'</div>'+rchips('queenYear',years,hv.queenYear||'','g6')+
    '<p class="hint" style="margin:6px 0 0">Сменили матку — отметьте «Смена матки» и выберите её год.</p>'+
    '<details class="more"><summary>Дополнительно: корм, мёд, матка</summary><div class="grid2">'+
    '<label class="fl">Корм, кг<input name="feed" type="number" min="0" max="80" step="0.5" inputmode="decimal"></label>'+
    '<label class="fl">Отобрано мёда, кг<input name="honey" type="number" min="0" max="200" step="0.5" inputmode="decimal"></label>'+
    '<label class="fl">Матка<select name="queen">'+Object.keys(QUEEN).map(function(k){return '<option value="'+k+'">'+cap(QUEEN[k])+'</option>';}).join('')+'</select></label>'+
    '</div></details>'+
    '<label class="fl">Заметка<textarea name="text" rows="2" maxlength="600" placeholder="Что увидели, что сделали, чем обработали"></textarea></label>'+
    '<p class="err" id="recErr"></p>'+
    '<div class="row"><button class="btn" type="submit">Сохранить</button></div></form>';
}
$('journal').addEventListener('submit',function(e){
  var f=e.target;if(!f||f.id!=='recForm')return;
  e.preventDefault();
  var hid=f.getAttribute('data-id'),hv=hive(hid);
  function v(n){var el=f.elements[n];return el?String(el.value).trim():'';}
  function c(n){var el=f.elements[n];return !!(el&&el.checked);}
  if(!v('date')){$('recErr').textContent='Укажите дату.';return;}
  var r={id:uid(),hive:hid,date:v('date'),acts:Object.keys(ACTS).filter(function(k){return c('act_'+k);}),
    power:v('power'),mites:v('mites'),frames:v('frames'),supers:v('supers'),
    brood:v('brood'),feed:v('feed'),honey:v('honey'),queen:v('queen'),text:v('text')};
  var qy=v('queenYear');
  if(qy&&c('act_queenChange'))r.newQueen=qy;
  if(qy&&qy!==String(hv.queenYear||'')){hv.queenYear=qy;save('hives',st.hives);}
  var old=st.recs.filter(function(x){return x.hive===hid&&x.date===r.date;})[0];
  if(old){ // запись за этот день уже есть — обновляем её, а не плодим дубли
    ['feed','honey','queen','text'].forEach(function(k){if(!has(r[k]))r[k]=old[k]||'';});
    if(!r.newQueen&&old.newQueen)r.newQueen=old.newQueen;
    r.id=old.id;st.recs[st.recs.indexOf(old)]=r;
  }else st.recs.push(r);
  save('recs',st.recs);
  st.flash='Запись за '+fmt(parseIso(r.date))+(old?' обновлена.':' сохранена.');
  renderJournal();window.scrollTo(0,0);
});
$('journal').addEventListener('change',function(e){
  var el=e.target,id=el&&el.getAttribute&&el.getAttribute('data-problem');
  if(!id)return;
  var hv=hive(id);if(!hv)return;
  hv.problem=el.checked;save('hives',st.hives);
  el.parentNode.classList.toggle('on',el.checked); // без перерисовки, чтобы не сбросить начатую запись
});
function neighbor(id,step){
  var hs=st.hives.slice().sort(function(a,b){return hiveNum(a)-hiveNum(b)||String(a.name).localeCompare(String(b.name),'ru');});
  for(var i=0;i<hs.length;i++)if(hs[i].id===id)return hs[i+step]||null;
  return null;
}
function nextNum(){var m=0;st.hives.forEach(function(x){var k=hiveNum(x);if(k<1e9&&k>m)m=k;});return m+1;}
function bulkDlg(){
  var n=nextNum();
  openDlg('Добавить ульи',
    '<p class="hint">Укажите номера — ульи создадутся сразу все. Для одного улья поставьте одинаковые номера.</p><div class="grid2">'+
    field('С номера','<input name="from" type="number" min="1" max="9999" step="1" inputmode="numeric" required value="'+n+'">')+
    field('По номер','<input name="to" type="number" min="1" max="9999" step="1" inputmode="numeric" required value="'+n+'">')+
    field('Тип улья','<input name="type" type="text" maxlength="30" placeholder="Дадан, Рута, лежак">')+
    field('Год матки','<input name="queenYear" type="number" min="2015" max="2100">')+'</div>'+
    '<p class="hint">Тип и год матки запишутся во все добавляемые ульи; потом их можно поправить в каждом улье.</p>',
    function(){
      var a=parseInt(val('from'),10),b=parseInt(val('to'),10);
      if(!(a>=1)||!(b>=a))return 'Проверьте номера: «по» должен быть не меньше «с».';
      if(b-a+1>300)return 'За один раз можно добавить не больше 300 ульев.';
      var names={},added=0;st.hives.forEach(function(x){names[x.name]=1;});
      for(var i=a;i<=b;i++){
        var nm='№ '+i;if(names[nm])continue;
        st.hives.push({id:uid()+'-'+i,created:iso(today()),name:nm,type:val('type'),queenYear:val('queenYear'),note:''});added++;
      }
      if(!added)return 'Ульи с такими номерами уже есть.';
      save('hives',st.hives);
    });
}
function customDlg(c,preset){
  c=c||{};preset=preset||{};
  var rep=c.rep||preset.rep||'none';
  openDlg(c.id?'Изменить напоминание':'Своё напоминание',
    field('Что нужно сделать','<input name="title" type="text" maxlength="80" required value="'+h(c.title||preset.title||'')+'" placeholder="Например: проверить маточники">')+
    '<div class="grid2">'+field('Когда','<input name="date" type="date" required value="'+h(c.date||preset.date||iso(today()))+'">')+
    field('Время (необязательно)','<input name="time" type="time" value="'+h(c.time||preset.time||'')+'">')+
    field('Повтор','<select name="rep">'+REPS.map(function(r){return '<option value="'+r[0]+'"'+(r[0]===rep?' selected':'')+'>'+r[1]+'</option>';}).join('')+'</select>')+'</div>'+
    field('Заметка','<textarea name="note" rows="2" maxlength="300">'+h(c.note||'')+'</textarea>')+
    '<p class="hint">Повторяющееся напоминание после отметки «выполнено» переносится на следующий срок.</p>',
    function(){
      if(!val('title'))return 'Напишите, что нужно сделать.';
      if(!val('date'))return 'Укажите дату.';
      var o=c.id?c:{id:uid()};
      o.title=val('title');o.date=val('date');o.time=val('time');o.rep=val('rep');o.note=val('note');o.done=false;
      if(!c.id)st.custom.push(o);
      save('custom',st.custom);
    });
}

function renderCustomList(){
  var list=st.custom.slice().sort(function(a,b){return (a.done?1:0)-(b.done?1:0)||(a.date<b.date?-1:1);});
  $('customList').innerHTML=list.length?list.map(function(c){
    var rl=repLabel(c);
    return '<div class="crow'+(c.done?' done':'')+'"><div><b>'+h(c.title)+'</b><br><span class="hint">'+fmtY(parseIso(c.date))+(c.time?' в '+h(c.time):'')+(rl?' · '+rl:'')+(c.done?' · выполнено':'')+'</span></div>'+
      '<div class="cbtn"><button class="link" data-act="editCustom" data-id="'+c.id+'">Изменить</button>'+
      '<button class="link danger" data-act="delCustom" data-id="'+c.id+'">Удалить</button></div></div>';
  }).join(''):'<p class="hint">Своих напоминаний пока нет.</p>';
}

function renderSettings(){
  renderCustomList();
  $('lead').value=String(st.lead);
  $('onlyKey').checked=st.onlyKey;
  $('adj').value=st.adj;
  $('adjLbl').textContent=st.adj===0?'Без поправки: сроки как в среднем по зоне.':
    (st.adj>0?'Холоднее: весенние работы на '+st.adj+' дн. позже, осенние — на '+st.adj+' дн. раньше.'
             :'Теплее: весенние работы на '+(-st.adj)+' дн. раньше, осенние — на '+(-st.adj)+' дн. позже.');
  var s=$('notifState'),b=$('notifBtn');
  if(!('Notification' in window)){s.textContent='Этот браузер не поддерживает уведомления. Сигналы видны при открытии приложения; для напоминаний используйте календарь телефона.';b.disabled=true;}
  else if(Notification.permission==='granted'){s.textContent='Уведомления включены. Они приходят, когда приложение открыто или установлено на главный экран и запускалось в этот день.';b.textContent='Уведомления включены';b.disabled=true;}
  else if(Notification.permission==='denied'){s.textContent='Уведомления запрещены в настройках браузера для этого сайта — разрешите их там.';b.disabled=true;}
  else s.textContent='Нажмите кнопку и разрешите уведомления в окне браузера.';
}

function renderAll(){renderToday();renderMonths();renderYear();renderJournal();renderSettings();}

// ================= уведомления =================
var swReg=null;
if('serviceWorker' in navigator){try{navigator.serviceWorker.register('sw.js').then(function(r){swReg=r;}).catch(function(){});}catch(e){}}
function notify(title,body,tag){
  if(!('Notification' in window)||Notification.permission!=='granted')return false;
  var opt={body:body,icon:'icon-192.png',badge:'icon-192.png',tag:tag||'pch',lang:'ru'};
  try{
    if(swReg&&swReg.showNotification){swReg.showNotification(title,opt);return true;}
    new Notification(title,opt);return true;
  }catch(e){return false;}
}
function checkSignals(){
  var due=dueList().filter(function(d){return d.fresh&&!st.sent[d.key];});
  if(!due.length)return;
  var body=due.slice(0,4).map(function(d){return '• '+d.text;}).join('\n')+(due.length>4?'\n…и ещё '+(due.length-4):'');
  if(notify('Календарь пчеловода',body,'pch-'+today().getTime())){
    due.forEach(function(d){st.sent[d.key]=1;});save('sent',st.sent);
  }
}

// ================= файлы =================
function download(name,text,type){
  var url=URL.createObjectURL(new Blob([text],{type:type}));
  var a=document.createElement('a');a.href=url;a.download=name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},4000);
}
function icsDate(d){return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());}
function esc(s){return String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');}
function fold(line){var out='';while(line.length>60){out+=line.slice(0,60)+'\r\n ';line=line.slice(60);}return out+line;}
function buildIcs(){
  var td=today(),y=td.getFullYear(),z=zone(),stamp=icsDate(td)+'T000000Z';
  var list=occ(y).filter(function(o){return o.end>=td;}).concat(occ(y+1));
  if(st.onlyKey)list=list.filter(function(o){return o.t.key;});
  var L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Usadba Pletnevo//Kalendar pchelovoda//RU','CALSCALE:GREGORIAN','X-WR-CALNAME:Календарь пчеловода'];
  list.forEach(function(o){
    L.push('BEGIN:VEVENT','UID:'+o.t.id+'-'+o.year+'-'+z.id+'@pletenevo.ru','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+icsDate(o.start),'DTEND;VALUE=DATE:'+icsDate(addDays(o.end,1)),
      fold('SUMMARY:'+esc('Пасека: '+o.t.title)),
      fold('DESCRIPTION:'+esc(o.t.text+'\nЗона: '+z.name+'. Усадьба Плетнёво — календарь пчеловода.')),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM','ACTION:DISPLAY',fold('DESCRIPTION:'+esc('Сегодня начинается: '+o.t.title)),'TRIGGER:PT9H','END:VALARM',
      'BEGIN:VALARM','ACTION:DISPLAY',fold('DESCRIPTION:'+esc(cap(inDays(st.lead))+': '+o.t.title)),'TRIGGER:-PT'+(st.lead*24-9)+'H','END:VALARM',
      'END:VEVENT');
  });
  var cs=activeCustom();
  cs.forEach(function(c){
    var d=parseIso(c.date);
    L.push('BEGIN:VEVENT','UID:own-'+c.id+'@pletenevo.ru','DTSTAMP:'+stamp,
      (c.time?'DTSTART:'+icsDate(d)+'T'+c.time.replace(':','')+'00':'DTSTART;VALUE=DATE:'+icsDate(d)),
      (c.time?'DURATION:PT30M':'DTEND;VALUE=DATE:'+icsDate(addDays(d,1))),
      fold('SUMMARY:'+esc('Пасека: '+c.title)));
    if(c.note)L.push(fold('DESCRIPTION:'+esc(c.note)));
    if(c.rep==='year')L.push('RRULE:FREQ=YEARLY');
    else if(c.rep&&c.rep!=='none')L.push('RRULE:FREQ=DAILY;INTERVAL='+(+c.rep));
    L.push('TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY',fold('DESCRIPTION:'+esc(c.title)),(c.time?'TRIGGER:PT0M':'TRIGGER:PT9H'),'END:VALARM','END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return {text:L.join('\r\n'),count:list.length+cs.length};
}
var BACKUP=['zone','adj','lead','onlyKey','done','custom','hives','recs'];
function exportData(){
  var o={app:'pchelovod',v:1,saved:new Date().toISOString()};
  BACKUP.forEach(function(k){o[k]=st[k];});
  try{download('pasieka-kopiya-'+iso(today())+'.json',JSON.stringify(o,null,1),'application/json');
    $('backupState').textContent='Копия сохранена в файл: '+st.hives.length+' '+plural(st.hives.length,'улей','улья','ульев')+', '+st.recs.length+' '+plural(st.recs.length,'запись','записи','записей')+'.';
  }catch(e){$('backupState').textContent='Не удалось сохранить файл в этом окне.';}
}
function importData(file){
  var fr=new FileReader();
  fr.onload=function(){
    try{
      var o=JSON.parse(fr.result);
      if(!o||o.app!=='pchelovod'||!Array.isArray(o.hives)||!Array.isArray(o.recs))throw 0;
      BACKUP.forEach(function(k){if(k in o){st[k]=o[k];save(k,o[k]);}});
      st.open=null;$('zone').value=zone().id;renderAll();
      $('backupState').textContent='Копия загружена: '+st.hives.length+' '+plural(st.hives.length,'улей','улья','ульев')+', '+st.recs.length+' '+plural(st.recs.length,'запись','записи','записей')+'.';
    }catch(e){$('backupState').textContent='Это не файл копии календаря пчеловода.';}
  };
  fr.readAsText(file);
}

// ================= события =================
function go(v){
  Array.prototype.forEach.call(document.querySelectorAll('nav button'),function(x){x.classList.toggle('on',x.getAttribute('data-v')===v);});
  Array.prototype.forEach.call(document.querySelectorAll('main section'),function(s){s.className=s.id==='v-'+v?'on':'';});
  if(v==='month')renderMonths();
  document.body.classList.toggle('g',v==='game');
  window.scrollTo(0,0);
  if(window.PchGame){if(v==='game')window.PchGame.show();else window.PchGame.hide();}
}
var zs=$('zone');
zs.innerHTML=ZONES.map(function(z){return '<option value="'+z.id+'">'+z.name+'</option>';}).join('');
zs.value=zone().id;
zs.addEventListener('change',function(){st.zone=zs.value;save('zone',st.zone);renderAll();checkSignals();});

document.addEventListener('change',function(e){
  var el=e.target;
  if(!el.classList||!el.classList.contains('chk'))return;
  if(el.getAttribute('data-cid')){completeCustom(el.getAttribute('data-cid'));renderAll();return;}
  if(el.checked)st.done[el.getAttribute('data-id')]=1;else delete st.done[el.getAttribute('data-id')];
  save('done',st.done);renderToday();renderMonths();
});
function sure(b){ // удаление в два нажатия
  if(b.getAttribute('data-sure'))return true;
  b.setAttribute('data-sure','1');b.textContent='Точно удалить?';return false;
}
var ACT={
  closeDlg:function(){closeDlg();},
  refView:function(id){
    $('paneP').hidden=id!=='p';$('paneH').hidden=id!=='h';
    Array.prototype.forEach.call($('refSeg').children,function(b){b.classList.toggle('on',b.getAttribute('data-id')===id);});
  },
  calView:function(id){
    $('paneM').hidden=id!=='m';$('paneY').hidden=id!=='y';
    Array.prototype.forEach.call($('calSeg').children,function(b){b.classList.toggle('on',b.getAttribute('data-id')===id);});
  },
  addHive:function(){bulkDlg();},
  editHive:function(id){hiveDlg(hive(id));},
  openHive:function(id){st.open=id;renderJournal();window.scrollTo(0,0);},
  back:function(){st.open=null;renderJournal();},
  addRec:function(id){recDlg(id);},
  delRec:function(id,b){if(!sure(b))return;st.recs=st.recs.filter(function(r){return r.id!==id;});save('recs',st.recs);renderJournal();},
  delHive:function(id,b){if(!sure(b))return;st.hives=st.hives.filter(function(x){return x.id!==id;});st.recs=st.recs.filter(function(r){return r.hive!==id;});
    save('hives',st.hives);save('recs',st.recs);st.open=null;renderJournal();},
  remindHive:function(id){var x=hive(id);customDlg(null,{title:'Осмотр: '+x.name,date:iso(addDays(today(),9))});},
  addCustom:function(){customDlg();},
  editCustom:function(id){customDlg(st.custom.filter(function(c){return c.id===id;})[0]);},
  delCustom:function(id,b){if(!sure(b))return;st.custom=st.custom.filter(function(c){return c.id!==id;});save('custom',st.custom);renderAll();},
  exportData:function(){exportData();},
  importData:function(){$('importFile').click();}
};
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-act]');if(!b)return;
  var f=ACT[b.getAttribute('data-act')];if(f)f(b.getAttribute('data-id'),b);
});
document.addEventListener('keydown',function(e){
  if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('hive')){e.preventDefault();e.target.click();}
});
$('importFile').addEventListener('change',function(){if(this.files&&this.files[0])importData(this.files[0]);this.value='';});
$('months').addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b)return;st.month=+b.getAttribute('data-m');renderMonths();
});
document.querySelector('nav').addEventListener('click',function(e){
  var b=e.target.closest('button');if(b)go(b.getAttribute('data-v'));
});
$('lead').addEventListener('change',function(){st.lead=+this.value;save('lead',st.lead);renderToday();});
$('onlyKey').addEventListener('change',function(){st.onlyKey=this.checked;save('onlyKey',st.onlyKey);renderToday();});
$('adj').addEventListener('input',function(){st.adj=+this.value;save('adj',st.adj);renderToday();renderMonths();renderYear();renderSettings();});
$('notifBtn').addEventListener('click',function(){
  if(!('Notification' in window))return;
  try{
    var p=Notification.requestPermission(function(){renderSettings();checkSignals();});
    if(p&&p.then)p.then(function(){renderSettings();checkSignals();}).catch(function(){renderSettings();});
  }catch(e){renderSettings();}
});
$('testBtn').addEventListener('click',function(){
  var ok=notify('Календарь пчеловода','Сигнал работает. Так будут приходить напоминания о работах на пасеке.','pch-test');
  $('notifState').textContent=ok?'Пробный сигнал отправлен.':'Сигнал не отправлен: сначала включите уведомления (или они недоступны в этом окне).';
});
$('icsBtn').addEventListener('click',function(){
  var r=buildIcs();
  try{
    download('kalendar-pchelovoda-'+zone().id+'.ics',r.text,'text/calendar;charset=utf-8');
    $('icsState').textContent='Файл подготовлен: '+r.count+' '+plural(r.count,'событие','события','событий')+' для зоны «'+zone().name+'». Откройте его на телефоне, чтобы добавить в календарь.';
  }catch(e){$('icsState').textContent='Не удалось скачать файл в этом окне.';}
});
$('resetBtn').addEventListener('click',function(){
  var y=String(today().getFullYear());
  Object.keys(st.done).forEach(function(k){if(k.indexOf(y+':')===0)delete st.done[k];});
  save('done',st.done);renderAll();
});

// ================= установка на телефон =================
var ua=navigator.userAgent||'';
var isIos=/iPhone|iPad|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
var isAndroid=/Android/.test(ua);
var standalone=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
var installEvt=null;
var SHARE='<svg class="share-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';
var IOS_STEPS='<ol><li>Откройте эту страницу именно в Safari. Если вы перешли по ссылке из мессенджера (MAX, Telegram, WhatsApp) — скопируйте ссылку кнопкой ниже и вставьте её в Safari.</li><li>Нажмите «Поделиться» '+SHARE+' внизу экрана.</li><li>Найдите пункт «На экран „Домой“». Если его не видно — нажмите «Ещё» (три точки) или прокрутите список вниз.</li><li>Нажмите «Добавить».</li></ol>'+
  '<div class="row"><button class="btn sec" data-act="copyLink">Скопировать ссылку</button></div>'+
  '<p class="hint">Пункта «На экран „Домой“» нет? Значит, страница открыта не в Safari, а внутри другого приложения. На экране появится иконка с логотипом усадьбы. Уведомления на айфоне работают только в установленном приложении. Если вы уже вели журнал в браузере — перенесите его через «Копию данных».</p>';
var ANDROID_STEPS='<ol><li>Откройте меню браузера (три точки вверху).</li><li>Выберите «Установить приложение» или «Добавить на главный экран».</li></ol>';
function renderInstall(){
  var box=$('install'),card=$('installCard'),help=$('installHelp');
  if(standalone){box.className='alert install';box.innerHTML='';card.hidden=true;return;}
  var body='';
  if(installEvt)body='<p>Приложение можно установить на это устройство — оно будет открываться с главного экрана и работать без интернета.</p><div class="row"><button class="btn" data-act="install">Установить</button></div>';
  else if(isIos)body=IOS_STEPS;
  else if(isAndroid)body=ANDROID_STEPS;
  card.hidden=!body;help.innerHTML=body;
  if(body&&!load('installHide',false)){
    box.className='alert install show';
    box.innerHTML='<b>Установите приложение на телефон</b>'+body+'<div class="row"><button class="link" data-act="hideInstall">Скрыть</button></div>';
  }else{box.className='alert install';box.innerHTML='';}
}
ACT.install=function(){
  if(!installEvt)return;
  var ev=installEvt;installEvt=null;
  try{ev.prompt();if(ev.userChoice)ev.userChoice.then(renderInstall,renderInstall);}catch(e){renderInstall();}
};
ACT.copyLink=function(id,b){
  var url=location.href.split('#')[0];
  function ok(){b.textContent='Ссылка скопирована';}
  function manual(){b.outerHTML='<input type="text" readonly value="'+h(url)+'" style="width:100%;padding:9px 12px;border:1px solid var(--line);border-radius:10px" onfocus="this.select()">';}
  try{navigator.clipboard.writeText(url).then(ok,manual);}catch(e){manual();}
};
ACT.hideInstall=function(){save('installHide',true);renderInstall();};
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();installEvt=e;renderInstall();});
window.addEventListener('appinstalled',function(){standalone=true;installEvt=null;renderInstall();});

renderAll();
renderInstall();
setTimeout(checkSignals,1500);
setInterval(function(){renderToday();checkSignals();},60000);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&!dlg.open){renderToday();renderMonths();renderYear();checkSignals();}});
})();
