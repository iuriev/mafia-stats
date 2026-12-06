/* Приватная часть приложения: «Подготовка к игре», «Спросить», «Ники».
   Не отдаётся как отдельный файл: серверная функция (functions/_middleware.js)
   вставляет этот код в страницу только после входа владельца. */
/* Сортировка таблицы ников по клику на заголовок: S.nsk — колонка, S.nsd — 1 по возрастанию, -1 по убыванию. */
const NSK={n:r=>r.n.toLowerCase(),g:r=>r.g,p:r=>r.first,lg:r=>r.lg,u:r=>r.u!=null?name(r.u).toLowerCase():null,m:r=>['manual','exact','nick','likely','none'].indexOf(r.m)};
function nsortFn(){const f=NSK[S.nsk]||NSK.g,d=S.nsk&&NSK[S.nsk]?S.nsd||1:-1;
  return(a,b)=>{const x=f(a),y=f(b);if(x==null||x==='')return y==null||y===''?b.g-a.g:1;if(y==null||y==='')return -1;return(x<y?-1:x>y?1:0)*d||b.g-a.g}}
function nth(k,t){const on=(S.nsk||'g')===k,d=S.nsk&&NSK[S.nsk]?S.nsd||1:-1;return `<th data-nsk="${k}" style="cursor:pointer;user-select:none" aria-sort="${on?(d>0?'ascending':'descending'):'none'}">${t}<span aria-hidden="true">${on?(d>0?' ↑':' ↓'):''}</span></th>`}
function nicks(){
  const LI={};D.G.forEach(g=>{if(g[1]==='i')g[6].forEach(s=>{if(s[0]>0&&!(LI[s[0]]>=g[4]))LI[s[0]]=g[4]})});// последняя игра на imafia
  const rows=D.FN.map(n=>{const st=D.FS[n]||[0,'',''];const u=mapNick(n);const li=u!=null&&LI[u]||'';return{n,g:st[0],first:st[1],last:st[2],u,m:method(n),lg:li>st[2]?li:st[2]}});
  const q=S.nq.toLowerCase();
  const L=rows.filter(r=>(!q||r.n.toLowerCase().includes(q)||(r.u!=null&&name(r.u).toLowerCase().includes(q)))&&(S.nf==='all'||(S.nf==='check'&&(r.m==='likely'||r.m==='manual'))||(S.nf==='linked'&&r.u!=null)||(S.nf==='none'&&r.u==null))).sort(nsortFn());
  const linked=rows.filter(r=>r.u!=null),linkedU=new Set(linked.map(r=>r.u)).size,unl=rows.filter(r=>r.u==null);
  const TG={exact:['t-exact','точно: та же игра'],nick:['t-nick','ник совпадает'],likely:['t-likely','вероятно, проверь'],manual:['t-manual','задано вручную'],none:['t-none','не связан']};
  const opts=Object.entries(D.PL).sort((a,b)=>a[1].localeCompare(b[1]));
  return `<div class="grid">
  <div class="kpis full">${[[linked.length,'ников fiim связано'],[linkedU,'игроков imafia найдено'],[unl.length,'ников только на fiim'],[linked.reduce((a,r)=>a+r.g,0)+'/'+rows.reduce((a,r)=>a+r.g,0),'мест в играх fiim связано']].map(([v,l])=>`<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('')}</div>
  <div class="pan full"><h2>Сопоставление ников</h2>
  <p class="mut" style="margin-top:0">Связь говорит, что ник на fiim и аккаунт на imafia — один человек. От неё зависит вся общая статистика. «Точно» — та же игра записана на обоих сайтах с одинаковой рассадкой и ролями. Правки сохраняются сразу и применяются ко всем вкладкам. Эту вкладку видишь и меняешь только ты как владелец страницы.</p>
  <div class="row"><div class="seg" id="nfSeg">${[['check','Проверить'],['all','Все'],['linked','Связанные'],['none','Не связанные']].map(([v,t])=>`<button data-v="${v}" class="${S.nf===v?'on':''}">${t}</button>`).join('')}</div><input type="search" id="nq" value="${esc(S.nq)}" placeholder="Поиск ника" aria-label="Поиск ника"><span class="mut" id="nsave">Правки сохраняются на сервере</span></div>
  <div class="scroll"><table><thead><tr>${nth('n','Ник на fiim')}${nth('g','Игр')}${nth('p','Период')}${nth('lg','Последняя игра')}${nth('u','Аккаунт imafia')}${nth('m','Как связан')}<th></th></tr></thead><tbody>${L.map(r=>`<tr><td>${esc(r.n)}</td><td>${r.g}</td><td>${r.first.slice(0,7)} – ${r.last.slice(0,7)}</td><td>${r.lg?fd(r.lg):'—'}</td><td>${S.ne===r.n?`<select data-ns="${esc(r.n)}" aria-label="Аккаунт imafia для ${esc(r.n)}"><option value="">— не связан —</option>${opts.map(([id,n])=>`<option value="${id}" ${String(r.u)===id?'selected':''}>${esc(n)}</option>`).join('')}</select>`:(r.u!=null?nm(r.u):'<span class="mut">—</span>')}</td><td><span class="tag ${TG[r.m][0]}">${TG[r.m][1]}</span></td><td>${S.ne===r.n?`<button class="btn ghost sm" data-nd="1">Готово</button>`:`${r.m==='likely'&&r.u!=null?`<button class="btn sm" data-nok="${esc(r.n)}">Подтвердить</button> `:''}<button class="btn ghost sm" data-ne="${esc(r.n)}">Изменить</button>${Object.prototype.hasOwnProperty.call(OV,r.n)?` <button class="btn ghost sm" data-nr="${esc(r.n)}">Сбросить</button>`:''}`}</td></tr>`).join('')||'<tr><td colspan="7" class="empty">Ничего не найдено</td></tr>'}</tbody></table></div>
  </div></div>`;
}
async function saveOV(){
  OVV++;cache={};try{localStorage.setItem('mafOV',JSON.stringify(OV))}catch(e){}
  const el=document.getElementById('nsave');
  try{const r=await fetch('/api/nickmap',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({ov:OV})});
    if(el)el.textContent=r.ok?'Сохранено':r.status===501?'Сохранено только в этом браузере: на сервере не настроено хранилище':'Не удалось сохранить на сервере, правка осталась в браузере'}
  catch(e){if(el)el.textContent='Не удалось сохранить на сервере, правка осталась в браузере'}
}
/* ---- ask ---- */
const CH={log:[],busy:false,off:false,ctl:null,status:''};
const SUG=['Кого я чаще всего убиваю первым, когда я дон?','Кто чаще всего убивает меня первым, когда он дон?','С кем в одной команде я выигрываю чаще всего (минимум 10 игр вместе)?','Против кого мне тяжелее всего играть за город?','Как менялся мой процент побед по месяцам?','Кто в клубе лучший шериф (минимум 15 игр)?','Кто из донов чаще всех стреляет шерифа первой ночью?','Как я играю за мафию в паре с Кайфова?','Сколько раз меня заголосовали при 10 и при 9 игроках за столом?'];
function ask(){
  const {A,M}=data();
  const head=CH.off?`<div class="pan"><p style="margin:0">Вопросы своими словами пока недоступны: на сервере не задан ключ Anthropic API (переменная ANTHROPIC_API_KEY). Остальные вкладки работают.</p></div>`:'';
  return `<div class="ask"><div>${head}<div class="log" id="log">${CH.log.length?'':`<div class="pan"><h2>Спроси что угодно про игры</h2><p class="mut" style="margin:0">Claude посчитает ответ кодом по ${A.length} играм текущего фильтра; «я» — это ${nm(ME)} (${M.length} игр). Например: «как я играю за шерифа против Sarmat», «кого чаще всего проверяют первым шерифы», «мой лучший месяц».</p></div>`}</div>
  <form class="askbox" id="af"><textarea id="aq" rows="2" placeholder="Например: кого я чаще всего убиваю первым, когда я дон?" aria-label="Вопрос"></textarea><button class="btn" id="ab" type="submit">Спросить</button></form>
  <div class="row" style="margin-top:10px"><button class="btn ghost sm" id="aclear" type="button">Новый разговор</button><span class="mut" id="ast"></span></div></div>
  <div class="pan"><h2>Готовые вопросы</h2><div class="sugg">${SUG.map(s=>`<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div></div></div>`;
}
function drawLog(){
  const L=document.getElementById('log');if(!L||!CH.log.length)return;L.setAttribute('data-notr','');L.textContent='';
  CH.log.forEach(m=>{const d=document.createElement('div');d.className='msg '+(m.role==='user'?'q':'a')+(m.err?' err':'');d.textContent=m.content||'…';L.appendChild(d)});
  const b=document.getElementById('ab');if(b)b.disabled=CH.busy;const st=document.getElementById('ast');if(st)st.textContent=CH.busy?CH.status:'';
}
/* Речи по видео для «Спросить»: alive в разметке — сколько игроков осталось без уходящего, поэтому за столом было alive+1. */
function askVideo(g){const v=VD.st==='ok'?vdGame(g.id):null,sp=v&&v[3];if(!sp||!sp.length)return{video:null,speeches:null,outs:null};
  const who=n=>{const s=g.seats[n-1];return s?{player:String(s.k),nick:name(s.k),role:RE[s.r]}:{}};
  const url=t=>'https://youtu.be/'+v[0]+'?t='+Math.max(0,Math.round(t));
  return{video:'https://youtu.be/'+v[0]+'?t='+v[1],
    speeches:sp.map(x=>({seat:x[0],...who(x[0]),kind:x[3],alive:typeof x[5]==='number'?x[5]:null,why:x[3]==='last'?(x[6]||'other'):null,text:x[4],url:url(x[1])})),
    outs:sp.filter(x=>x[3]==='last').map((x,i)=>({order:i+1,seat:x[0],...who(x[0]),how:x[6]||'other',atTable:typeof x[5]==='number'?x[5]+1:null,url:url(x[1])}))}}
function askVideoLoad(){vdLoad();return new Promise(r=>{const t=setInterval(()=>{if(VD.st!=='loading'){clearInterval(t);r()}},100)})}
function toolData(){
  const {A}=data();
  return A.map(g=>({id:g.id,source:g.src==='i'?'imafia':'fiim',kind:g.src==='f'?(g.kind==='n'?'unrated':'club'):(g.kind==='t'?'tournament':'club'),date:g.date,winner:g.win===1?'red':g.win===2?'black':'draw',seats:g.seats.map((s,i)=>({seat:i+1,player:String(s.k),nick:name(s.k),role:RE[s.r],team:s.r>=3?'black':'red',extra:s.ex,firstKilled:!!s.fk,bestMove:s.bm})),...askVideo(g)}));
}
function runCode(code,TD){return new Promise((res,rej)=>{let w;try{w=new Worker(URL.createObjectURL(new Blob([`onmessage=e=>{try{const f=new Function('games','ME',e.data.c);const r=f(e.data.g,'${ME}');postMessage({ok:1,r:JSON.stringify(r===undefined?null:r)})}catch(x){postMessage({ok:0,e:String(x)})}}`],{type:'text/javascript'})))}catch(x){rej(new Error('worker unavailable'));return}
  const t=setTimeout(()=>{w.terminate();rej(new Error('timeout 6s'))},6000);
  w.onmessage=m=>{clearTimeout(t);w.terminate();m.data.ok?res((m.data.r||'null').slice(0,7000)):rej(new Error(m.data.e))};
  w.onerror=e=>{clearTimeout(t);w.terminate();rej(new Error(e.message||'worker error'))};w.postMessage({c:code,g:TD})})}
async function send(q){
  q=q.trim();if(!q||CH.busy||!OWNER)return;
  CH.log.push({role:'user',content:q});const a={role:'assistant',content:''};CH.log.push(a);CH.busy=true;CH.status='Думаю…';drawLog();
  await askVideoLoad();
  const TD=toolData();const cnt=new Map();TD.forEach(g=>g.seats.forEach(s=>cnt.set(s.player,(cnt.get(s.player)||0)+1)));
  const roster=[...cnt].filter(([,n])=>n>=3).sort((x,y)=>y[1]-x[1]).map(([k,n])=>`${k}=${name(isNaN(k)?k:+k)} (${n})`).join('; ');
  const SYS=`Ты — аналитик спортивной мафии (правила ФИИМ, 10 игроков: 6 мирных, шериф, 2 мафии, дон). Вопросы задаются от лица игрока ${name(ME)} (его id "${ME}"): «я», «мои игры» — это он. Данные — игры клуба Cappuccino Mafia Club с двух сайтов: imafia.org (с 14.08.2026) и fiim.world (сентябрь 2024 — август 2026), уже отфильтрованные приложением: источник = ${S.src==='all'?'оба (дубли убраны)':S.src==='i'?'только imafia':'только fiim'}, период = ${document.getElementById('per').selectedOptions[0].textContent}. Всего ${TD.length} игр.
${LANG==='uk'?'Отвечай по-украински':'Отвечай по-русски'}, коротко, с точными цифрами. Для любых подсчётов ОБЯЗАТЕЛЬНО вызывай инструмент run_analysis (тело JS-функции с аргументами games и ME, используй return). Не считай в уме. При ошибке исправь код и попробуй ещё (до 3 раз).
games[i] = {id, source:'imafia'|'fiim', kind:'club'|'tournament'|'unrated', date:'YYYY-MM-DD', winner:'red'|'black'|'draw', seats:[{seat:1..10, player (id-строка; у игроков imafia — число строкой, у тех кто есть только на fiim — 'f:ник'), nick, role:'civilian'|'sheriff'|'mafia'|'don', team:'red'|'black', extra (доп. баллы), firstKilled (убит первой ночью), bestMove (угадано чёрных в лучшем ходе или null)}], video, speeches, outs}.
Первую ночь отстреливает мафия, решение обычно за доном. В протоколах нет ни голосований, ни ночных выстрелов после первой ночи, ни проверок шерифа.
Часть игр (${TD.filter(g=>g.outs).length} из ${TD.length}) есть на видео, и для них речи размечены моделью по расшифровке (возможны неточности); у остальных video, speeches и outs = null:
- video — ссылка на начало игры;
- outs — кто и как выбыл, по порядку последних слов: [{order, seat, player, nick, role, how:'vote' (заголосован)|'night' (убит ночью)|'other' (удалён), atTable (сколько игроков было за столом в момент ухода, включая уходящего), url}]. «Заголосовали при 9 игроках» — how==='vote' && atTable===9. Дожившие до конца в outs не попадают;
- speeches — все речи: [{seat, player, nick, role, kind:'day' (дневная минута)|'split' (попил)|'last' (последнее слово)|'other', alive (сколько игроков в игре; у last — уже без уходящего), why (у last: как и в outs.how), text (краткий пересказ: кого выставил, кого подозревает), url}].
На вопросы про голосования, ночные убийства после первой ночи и речи отвечай по играм с video и всегда говори, по скольким играм посчитано (сколько игр игрока с видео из всех его игр). Давай 1–3 ссылки url на конкретные моменты, если они к месту.
Игроки (id=ник (игр)): ${roster}`;
  const hist=CH.log.slice(0,-1).filter(m=>!m.err).map(m=>({role:m.role,content:m.content}));hist[0]={role:'user',content:SYS+'\n\nВопрос: '+hist[0].content};
  CH.ctl=new AbortController();
  const tools=[{name:'run_analysis',description:'Выполняет тело JS-функции с аргументами (games, ME) и возвращает JSON результата (до 7000 символов). Используй return.',input_schema:{type:'object',properties:{code:{type:'string',description:'Тело функции. Пример: return games.filter(g=>g.seats.some(s=>s.player===ME&&s.role==="don")).length;'}},required:['code']}}];
  const call=async messages=>{const r=await fetch('/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({messages,tools}),signal:CH.ctl.signal});const j=await r.json().catch(()=>({}));
    if(!r.ok){const e=new Error(j.error||('HTTP '+r.status));e.code=r.status===429?'rate_limited':r.status===401?'not_granted':j.error==='no_key'?'no_key':'';throw e}return j};
  try{let msgs=hist;
    for(let step=0;step<8;step++){
      const j=await call(msgs);const txt=(j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();if(txt){a.content=txt;drawLog()}
      if(j.stop_reason!=='tool_use')break;
      msgs=[...msgs,{role:'assistant',content:j.content}];const res=[];
      for(const b of j.content.filter(b=>b.type==='tool_use')){CH.status='Считаю по играм…';drawLog();let out,err=false;try{out=await runCode(b.input.code,TD)}catch(x){out='Ошибка: '+x.message;err=true}res.push({type:'tool_result',tool_use_id:b.id,content:out,is_error:err})}
      msgs=[...msgs,{role:'user',content:res}];CH.status='Думаю…';drawLog()}
    a.content=a.content||'Пустой ответ';
  }catch(e){if(e.code==='no_key'){CH.off=true;CH.log.pop();CH.log.pop();CH.busy=false;render();return}
    a.content=e.name==='AbortError'?'Остановлено.':e.code==='rate_limited'?'Слишком много запросов подряд, подожди минуту.':e.code==='not_granted'?'Сессия истекла — войди заново.':'Ошибка: '+e.message;a.err=true}
  CH.busy=false;drawLog();
}

function fcLines(t){const seen=new Set();return String(t||'').split(/[\n,;]+/).map(x=>x.replace(/^\s*[-•*–]?\s*\d+(?:[.):\-]\s*|\s+)/,'').replace(/^\s*[-•*–]\s*/,'').replace(/[«»"`]/g,'').replace(/\s+/g,' ').trim()).filter(x=>x&&!seen.has(x.toLowerCase())&&seen.add(x.toLowerCase()))}
const lgt=p=>Math.log(p/(1-p)),sig=x=>1/(1+Math.exp(-x));
let FCS={k:null};
function fcStats(){const {A}=data();if(FCS.k===cache.k)return FCS;
  const mk=()=>({1:[0,0,0,0,0],2:[0,0,0,0,0],3:[0,0,0,0,0],4:[0,0,0,0,0]});// n,w,exW,nL->exL
  const C=mk(),P=new Map();let red=0,tot=0;
  A.forEach(g=>{if(!g.win)return;tot++;if(g.win===1)red++;g.seats.forEach(s=>{if(!s.r)return;const w=team(s.r)===g.win;let p=P.get(s.k);if(!p){p=mk();p.g=0;P.set(s.k,p)}p.g++;[C,p].forEach(o=>{const a=o[s.r];a[0]++;if(w){a[1]++;a[2]+=s.ex}else a[3]+=s.ex})})});
  FCS={k:cache.k,C,P,red:tot?red/tot:.45};return FCS}
function fcModel(k){const {C,P}=fcStats();const p=k==null?null:P.get(k);const M=12,MX=6;const o={g:p?p.g:0,r:{}};
  [1,2,3,4].forEach(r=>{const c=C[r],cp=c[0]?c[1]/c[0]:.5,cW=c[1]?c[2]/c[1]:0,cL=c[0]-c[1]?c[3]/(c[0]-c[1]):0;const a=p?p[r]:[0,0,0,0];
    const pr=(a[1]+M*cp)/(a[0]+M);o.r[r]={sk:lgt(Math.min(.97,Math.max(.03,pr)))-lgt(cp),exW:(a[2]+MX*cW)/(a[1]+MX),exL:(a[3]+MX*cL)/((a[0]-a[1])+MX),n:a[0],w:a[1]}});
  o.wr=p?([1,2,3,4].reduce((x,r)=>x+p[r][1],0)/p.g):null;return o}
function rng32(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function fcSim(keys,G,N=4000){const n=keys.length,R=rng32(20261202),mods=keys.map(fcModel),avgM=fcModel(null),base=lgt(fcStats().red);
  const tot=keys.map(()=>new Float32Array(N)),place=keys.map(()=>new Float64Array(n)),wins=new Float64Array(n),played=new Float64Array(n);
  const ROLES=[1,1,1,1,1,1,2,3,3,4];
  for(let s=0;s<N;s++){const pts=new Float64Array(n),cnt=new Float64Array(n);
    for(let gi=0;gi<G;gi++){let table;
      if(n<=10)table=[...Array(n).keys()];else{table=[...Array(n).keys()].map(i=>[cnt[i]+R()*.9,i]).sort((a,b)=>a[0]-b[0]).slice(0,10).map(x=>x[1])}
      while(table.length<10)table.push(-1);
      const rl=ROLES.slice();for(let i=9;i>0;i--){const j=Math.floor(R()*(i+1));[rl[i],rl[j]]=[rl[j],rl[i]]}
      let L=base;table.forEach((pi,i)=>{const m=pi<0?avgM:mods[pi];const sk=m.r[rl[i]].sk;L+=rl[i]>=3?-sk:sk});
      const win=R()<sig(L)?1:2;
      table.forEach((pi,i)=>{if(pi<0)return;const m=mods[pi].r[rl[i]];const w=team(rl[i])===win;pts[pi]+=(w?1:0)+(w?m.exW:m.exL);cnt[pi]++;if(w)wins[pi]++;played[pi]++})}
    const ord=[...Array(n).keys()].map(i=>[pts[i]+R()*1e-6,i]).sort((a,b)=>b[0]-a[0]);ord.forEach(([,i],pl)=>{place[i][pl]++;tot[i][s]=pts[i]})}
  return keys.map((k,i)=>{const t=Array.from(tot[i]).sort((a,b)=>a-b);const mean=t.reduce((a,b)=>a+b,0)/N;const pd=Array.from(place[i]).map(x=>x/N);
    return{k,i,m:mods[i],mean,p10:t[Math.floor(N*.1)],p90:t[Math.floor(N*.9)],pd,p1:pd[0],top3:pd.slice(0,3).reduce((a,b)=>a+b,0),ep:pd.reduce((a,p,j)=>a+p*(j+1),0),gwr:played[i]?wins[i]/played[i]:0,gp:played[i]/N}})}
function forecast(){
  const lines=fcLines(S.fq);const opts=fcIndex();
  const rows=lines.map(q=>{const c=fcMatch(q);const pick=S.fpick[q];let k=null,st;
    if(pick!==undefined&&pick!==''&&pick!=='none'){k=fromCode(pick);st='ok'}else if(pick==='none'){k=null;st='new'}else if(c[0]&&c[0].sc>=.9){k=c[0].k;st='ok'}else if(c[0]&&c[0].sc>=.6){k=c[0].k;st='mb'}else st='no';
    return{q,c,k,st}});
  const keys=[];rows.forEach(r=>{if(r.k!=null&&keys.includes(r.k)){r.dup=true}else if(r.k!=null)keys.push(r.k)});
  const newbies=rows.filter(r=>r.k==null);
  const all=[...keys,...newbies.map(r=>'new:'+r.q)];
  const gOpts=[1,2,3,4,5,6,7,8,9,10,12].map(v=>`<option value="${v}"${v===S.fgn?' selected':''}>${v}</option>`).join('');
  const inp=`<div class="pan full"><h2>Кто сегодня играет</h2>
   <div class="fc-in"><div><textarea id="fq" spellcheck="false" placeholder="Вставь список игроков — по одному в строке или через запятую.&#10;Номера, точки и лишние пробелы уберу сам.&#10;&#10;1. KHARKIV&#10;2. Sarmat&#10;3. Білка…">${esc(S.fq||'')}</textarea>
   <div class="fc-ctl"><button class="btn" id="fgo" type="button">Составить прогноз</button><label for="fgn">Игр за вечер <select id="fgn">${gOpts}</select></label><button class="btn ghost sm" id="fclr" type="button">Очистить</button></div><p class="mut" style="font-size:13px;margin:8px 0 0">Список запоминается в этом браузере — при следующем заходе он будет на месте. Чтобы ввести новый состав, нажми «Очистить».</p></div>
   <div><h3 style="margin:0 0 10px">Кого я узнал ${lines.length?`<span class="mut" style="font-weight:600">· ${keys.length} из ${lines.length}</span>`:''}</h3>${lines.length?`<div class="fcm">${rows.map(r=>{
      const cn=r.k!=null?(roster().list.find(([k])=>k===r.k)||[0,0])[1]:0;
      const lab=r.dup?'<span class="fst no">повтор</span>':r.st==='ok'?'<span class="fst ok">узнал</span>':r.st==='mb'?'<span class="fst mb">проверь</span>':r.st==='new'?'<span class="fst mb">новичок</span>':'<span class="fst no">не нашёл</span>';
      return `<span class="q" title="${esc(r.q)}">${esc(r.q)}</span><button type="button" class="fpb${r.k==null?' none':''}" data-fpb="${esc(r.q)}" aria-haspopup="listbox" aria-label="Игрок для «${esc(r.q)}»: изменить"><span>${r.k!=null?`${nm(r.k)}${isF(r.k)?' <span class="src">fiim</span>':''} <span class="mut">· ${cn}</span>`:'— новичок / нет в базе'}</span><span class="caret" aria-hidden="true"></span></button>${lab}`}).join('')}</div>
      <p class="mut" style="font-size:13px;margin:12px 0 0">Если я ошибся — нажми на игрока и начни вписывать его ник, я запомню выбор. «Проверь» — нашёл похожего, но не уверен.</p>`:'<div class="empty">Здесь появятся игроки из списка с найденными профилями.</div>'}</div></div></div>`;
  if(all.length<2)return `<div class="grid">${inp}</div>`;
  const keyed=[...keys];const res=fcSim(keyed.concat(newbies.map(()=>null)).map(k=>k),S.fgn).map((x,i)=>({...x,label:i<keys.length?name(keys[i]):newbies[i-keys.length].q,isNew:i>=keys.length}));
  res.sort((a,b)=>b.mean-a.mean);const n=res.length;const mx=Math.max(...res.map(r=>r.mean),.1);
  const trs=res.map((r,pl)=>{const mxp=Math.max(...r.pd);const few=!r.isNew&&r.m.g<20;
    return `<tr class="${r.k===D.ME?'me':''}"><td class="pl">${pl+1}</td><td><b>${esc(r.label)}</b>${r.isNew?'<div class="warn">нет в базе — считаю как среднего игрока</div>':few?`<div class="warn">мало игр (${r.m.g}) — прогноз грубый</div>`:`<div class="mut" style="font-size:12px">${r.m.g} игр · ${Math.round(r.m.wr*100)}% побед</div>`}</td>
     <td class="pts"><b>${r.mean.toFixed(1)}</b><span class="rng">обычно ${r.p10.toFixed(1)}–${r.p90.toFixed(1)}</span><div class="pbar"><span style="width:${r.mean/mx*100}%"></span></div></td>
     <td><b>${Math.round(r.p1*100)}%</b></td><td>${Math.round(r.top3*100)}%</td>
     <td><div class="pd" title="Вероятность каждого места: слева 1-е, справа ${n}-е">${r.pd.map((p,j)=>`<i class="${p<.005?'e':''}" style="${p>=.005?`opacity:${(.15+.85*p/mxp).toFixed(2)}`:''}" title="${j+1}-е место: ${Math.round(p*100)}%"></i>`).join('')}</div></td></tr>`}).join('');
  const f=res[0],s2=res[1];const gap=(res[Math.min(2,n-1)].mean-res[Math.min(6,n-1)].mean);
  const dark=res.slice(3).filter(r=>r.top3>=.25).map(r=>esc(r.label));
  const unk=res.filter(r=>r.isNew||r.m.g<20).map(r=>esc(r.label));
  const meR=res.findIndex(r=>r.k===D.ME);
  let txt=`<p><b>Фаворит — ${esc(f.label)}</b>: в среднем ≈${f.mean.toFixed(1)} балла за ${S.fgn} ${S.fgn===1?'игру':S.fgn<5?'игры':'игр'}, первое место примерно в ${Math.round(f.p1*100)}% вечеров. ${f.p1-s2.p1<.05?`Почти вровень с ним по шансам ${esc(s2.label)} (${Math.round(s2.p1*100)}%) — тут фактически двое фаворитов.`:`Ближайший преследователь — ${esc(s2.label)} (${Math.round(s2.p1*100)}%).`}</p>`;
  if(meR>=0)txt+=`<p>Ты по прогнозу на <b>${meR+1}-м месте</b>: ≈${res[meR].mean.toFixed(1)} балла, шанс на топ-3 — ${Math.round(res[meR].top3*100)}%.</p>`;
  if(dark.length)txt+=`<p>Тёмные лошадки (в среднем ниже, но в топ-3 попадают часто): ${dark.join(', ')}.</p>`;
  txt+=`<p>Разница между 3-м и ${Math.min(7,n)}-м местом всего ≈${gap.toFixed(1)} балла — ${gap<1?'меньше одной выигранной игры':'примерно '+Math.round(gap)+' '+(Math.round(gap)<5?'победы':'побед')}. Даже у фаворита шанс выиграть вечер редко выше 30%: в мафии за 4–8 игр решает рассадка ролей и удача.</p>`;
  if(unk.length)txt+=`<p class="mut">Мало данных: ${unk.join(', ')} — для них прогноз близок к среднему игроку клуба.</p>`;
  if(n>10)txt+=`<p class="mut">Игроков ${n} — больше одного стола. Считаю, что в каждой игре садятся 10 человек и все играют примерно поровну (≈${(S.fgn*10/n).toFixed(1)} игр на человека).</p>`;
  if(n<10)txt+=`<p class="mut">Игроков меньше 10 — свободные места заполняю «средним игроком клуба», в таблице их нет.</p>`;
  return `<div class="grid">${inp}
   <div class="pan full" id="fcres"><h2>Прогноз: кто какое место займёт</h2>
   <div class="tw"><table class="fct"><thead><tr><th>Место</th><th>Игрок</th><th>≈ Баллы за вечер</th><th>Шанс<br>на 1-е</th><th>В топ-3</th><th>Шансы на каждое место<br><span class="mut" style="font-weight:600">1-е → ${n}-е</span></th></tr></thead><tbody>${trs}</tbody></table></div>
   <div class="summary">${txt}</div>
   <details style="margin-top:14px"><summary style="cursor:pointer;font-weight:700">Как я считаю</summary><div class="mut" style="font-size:14px;line-height:1.55;margin-top:8px">
   <p>Для каждого игрока беру процент побед и средние допы отдельно за мирного, шерифа, мафию и дона — по играм с учётом фильтров «Источник» и «Период» сверху. Если игр мало, результат подтягиваю к среднему по клубу, чтобы 3 игры не делали из новичка гения.</p>
   <p>Потом 4000 раз «проигрываю» вечер: в каждой игре случайно раздаю роли, шанс победы команды зависит от силы тех, кто в ней оказался. Баллы за игру = 1 за победу + допы (средние для этого игрока в этой роли). Итоговое место — по сумме баллов; шансы на места — как часто так вышло в 4000 вечерах.</p>
   <p>Не учитываются: рассадка по номерам, штрафы, форма дня и кто с кем в ссоре.</p></div></details></div>${fcLineup(keys)}${fcFacts(keys)}${fcTips(keys)}</div>`;
}
/* ---- интересные факты о сегодняшних игроках ---- */
const TL=(ru,uk)=>LANG==='uk'?uk:ru;
const plRu=(n,a,b,c)=>{const m=n%10,h=n%100;return m===1&&h!==11?a:m>=2&&m<=4&&(h<12||h>14)?b:c};
const RAZ=n=>LANG==='uk'?plRu(n,'раз','рази','разів'):plRu(n,'раз','раза','раз');
const GAM=n=>LANG==='uk'?plRu(n,'гра','гри','ігор'):plRu(n,'игра','игры','игр');
function fcFacts(keys){
  const ks=keys.filter(k=>k!=null);if(ks.length<2)return '';
  const {A}=data();const {C}=fcStats();const set=new Set(ks);
  const clubR={};[1,2,3,4].forEach(r=>clubR[r]=C[r][0]?C[r][1]/C[r][0]:.5);
  const P=new Map();ks.forEach(k=>P.set(k,{n:0,w:0,role:{1:[0,0],2:[0,0],3:[0,0],4:[0,0]},seat:[...Array(10)].map(()=>[0,0]),cell:[...Array(10)].map(()=>({1:[0,0],2:[0,0],3:[0,0],4:[0,0]})),rn:0,fk:0,dn:0,ds:0,res:[]}));
  const pair=new Map(),tab=new Map(),tgt=new Map();let cRed=0,cFk=0,cDon=0,cDs=0;
  A.forEach(g=>{if(!g.win)return;const fkS=g.seats.find(s=>s.fk);
    g.seats.forEach((s,i)=>{const won=team(s.r)===g.win;if(s.r<3){cRed++;if(s.fk)cFk++}if(s.r===4){cDon++;if(fkS&&fkS.r===2)cDs++}
      const o=P.get(s.k);if(!o)return;o.n++;if(won)o.w++;o.role[s.r][0]++;if(won)o.role[s.r][1]++;o.seat[i][0]++;if(won)o.seat[i][1]++;o.cell[i][s.r][0]++;if(won)o.cell[i][s.r][1]++;
      if(s.r<3){o.rn++;if(s.fk)o.fk++}if(s.r===4){o.dn++;if(fkS&&fkS.r===2)o.ds++}o.res.push(won)});
    const here=g.seats.filter(s=>set.has(s.k));const dn=here.find(s=>s.r===4);if(dn&&fkS&&fkS.r<3&&set.has(fkS.k)){}if(dn)here.forEach(s=>{if(s.r<3){const id=String(dn.k)+'>'+String(s.k);const o=tgt.get(id)||{d:dn.k,v:s.k,n:0,k:0};o.n++;if(s.fk)o.k++;tgt.set(id,o)}});for(let a=0;a<here.length;a++)for(let b=a+1;b<here.length;b++){const x=here[a],y=here[b];{const id=[x.k,y.k].map(String).sort().join('|');const o=tab.get(id)||{a:x.k,b:y.k,n:0,bb:0,ab:0,bbk:0};o.n++;const xa=String(x.k)===String(o.a);const ra=xa?x.r:y.r,rb=xa?y.r:x.r;if(ra>=3)o.ab++;if(rb>=3)o.bbk++;if(x.r>=3&&y.r>=3)o.bb++;tab.set(id,o)}if(team(x.r)!==team(y.r))continue;const id=[x.k,y.k].map(String).sort().join('|');const o=pair.get(id)||{a:x.k,b:y.k,n:0,w:0};o.n++;if(team(x.r)===g.win)o.w++;pair.set(id,o)}});
  const z=(w,n,p)=>n?(w-n*p)/Math.sqrt(n*p*(1-p)||1e-9):0;const P1=x=>Math.round(x*100)+'%';
  const RI={1:TL('мирным','мирним'),2:TL('шерифом','шерифом'),3:TL('мафией','мафією'),4:TL('доном','доном')};
  const RP={1:.6,2:.1,3:.2,4:.1};const nmF=k=>`<b>${nm(k)}</b>`;const ofT=(w,n)=>TL(`${w} из ${n}`,`${w} з ${n}`);
  const ONE=p=>{const n=Math.max(2,Math.round(1/p));return TL(`При случайной раздаче карт такое совпадение выпадает примерно 1 раз из ${n} — редкая случайность.`,`За випадкової роздачі карт такий збіг випадає приблизно 1 раз із ${n} — рідкісний випадок.`)};
  const F=[];const add=(k,type,cls,score,html)=>F.push({k,type,cls,score,html});
  P.forEach((o,k)=>{if(!o.n)return;const avg=o.w/o.n;
    o.seat.forEach(([n],i)=>{if(n<6)return;[2,3,4,1].forEach(r=>{if(o.cell[i][r][0])return;const p0=Math.pow(1-RP[r],n);if(p0<=.15)add(k,TL('Ни разу','Жодного разу'),'nv',Math.sqrt(-2*Math.log(p0)),TL(`${nmF(k)} ${n} ${RAZ(n)} сидел на ${i+1}-м слоте и ни разу не был ${RI[r]}.`,`${nmF(k)} ${n} ${RAZ(n)} сидів на ${i+1}-му слоті й жодного разу не був ${RI[r]}.`))})});
    o.seat.forEach(([n,w],i)=>{if(n<12)return;const zz=z(w,n,avg);if(Math.abs(zz)>=2)add(k,zz>0?TL('Счастливый слот','Щасливий слот'):TL('Неудачный слот','Невдалий слот'),zz>0?'up':'dn',Math.abs(zz),TL(`${nmF(k)} на ${i+1}-м слоте выигрывает ${P1(w/n)} (${ofT(w,n)}) при своих обычных ${P1(avg)}.`,`${nmF(k)} на ${i+1}-му слоті виграє ${P1(w/n)} (${ofT(w,n)}) за своїх звичних ${P1(avg)}.`))});
    o.cell.forEach((c,i)=>[1,2,3,4].forEach(r=>{const [n,w]=c[r];if(n<5)return;const rn=o.role[r][0],own=rn?(o.role[r][1]+2*clubR[r])/(rn+2):clubR[r];const zz=z(w,n,own);if(Math.abs(zz)>=2.3&&(w===n||w===0||Math.abs(w/n-own)>=.35))add(k,TL('Слот + роль','Слот + роль'),zz>0?'up':'dn',Math.abs(zz)*.9,TL(`${nmF(k)} ${RI[r]} на ${i+1}-м слоте: ${ofT(w,n)} побед.`,`${nmF(k)} ${RI[r]} на ${i+1}-му слоті: ${ofT(w,n)} перемог.`))}));
    if(o.rn>=15&&cRed){const p=cFk/cRed,zz=z(o.fk,o.rn,p);if(Math.abs(zz)>=2)add(k,TL('Отстрел','Відстріл'),zz>0?'dn':'up',Math.abs(zz),zz>0?TL(`${nmF(k)} убивают первым в ${P1(o.fk/o.rn)} игр за город (${ofT(o.fk,o.rn)}) — в клубе обычно ${P1(p)}.`,`${nmF(k)} вбивають першим у ${P1(o.fk/o.rn)} ігор за місто (${ofT(o.fk,o.rn)}) — у клубі зазвичай ${P1(p)}.`):TL(`${nmF(k)} почти не убивают первым: ${P1(o.fk/o.rn)} игр за город (${ofT(o.fk,o.rn)}) при клубных ${P1(p)}.`,`${nmF(k)} майже не вбивають першим: ${P1(o.fk/o.rn)} ігор за місто (${ofT(o.fk,o.rn)}) за клубних ${P1(p)}.`))}
    if(o.dn>=8&&cDon){const p=cDs/cDon,zz=z(o.ds,o.dn,p);if(zz>=2)add(k,TL('Нюх на шерифа','Нюх на шерифа'),'up',zz,TL(`${nmF(k)} доном убивает шерифа первой ночью в ${ofT(o.ds,o.dn)} игр (${P1(o.ds/o.dn)}) — в клубе ${P1(p)}. Шерифу рядом с ним опасно.`,`${nmF(k)} доном убиває шерифа першої ночі в ${ofT(o.ds,o.dn)} ігор (${P1(o.ds/o.dn)}) — у клубі ${P1(p)}. Шерифу поруч із ним небезпечно.`))}
    const R=o.res;if(R.length>=5){const last=R[R.length-1];let s=0;for(let i=R.length-1;i>=0&&R[i]===last;i--)s++;const pr=last?avg:1-avg;const p0=Math.pow(pr,s);if(s>=4&&p0<=.08)add(k,TL('Серия','Серія'),last?'up':'dn',Math.sqrt(-2*Math.log(p0))*.9,last?TL(`${nmF(k)} выиграл ${s} последних игр подряд.`,`${nmF(k)} виграв ${s} останніх ігор поспіль.`):TL(`${nmF(k)} проиграл ${s} последних игр подряд.`,`${nmF(k)} програв ${s} останніх ігор поспіль.`))}
    if(R.length>=60){const l=R.slice(-20),lw=l.filter(Boolean).length,zz=z(lw,20,avg);if(Math.abs(zz)>=2)add(k,TL('Форма','Форма'),zz>0?'up':'dn',Math.abs(zz)*.9,TL(`${nmF(k)} в последних 20 играх — ${P1(lw/20)} побед, а обычно ${P1(avg)}. ${zz>0?'На подъёме.':'Сейчас не его полоса.'}`,`${nmF(k)} в останніх 20 іграх — ${P1(lw/20)} перемог, а зазвичай ${P1(avg)}. ${zz>0?'На підйомі.':'Зараз не його смуга.'}`))}
  });
  pair.forEach(o=>{if(o.n<8)return;const pa=P.get(o.a),pb=P.get(o.b);const base=((pa.w/pa.n)+(pb.w/pb.n))/2;const zz=z(o.w,o.n,base);if(Math.abs(zz)>=2)add(o.a,TL('Пара','Пара'),zz>0?'up':'dn',Math.abs(zz),TL(`${nmF(o.a)} и ${nmF(o.b)} в одной команде: ${ofT(o.w,o.n)} побед (${P1(o.w/o.n)}). ${zz>0?'Если окажутся вместе — сильная связка.':'Вместе у них не складывается.'}`,`${nmF(o.a)} і ${nmF(o.b)} в одній команді: ${ofT(o.w,o.n)} перемог (${P1(o.w/o.n)}). ${zz>0?'Якщо опиняться разом — сильна зв’язка.':'Разом у них не складається.'}`))});
  tab.forEach(o=>{if(o.bb||o.n<15)return;const lo=Math.min(o.ab,o.bbk);const p0=Math.pow(2/3,lo);if(lo>=5&&p0<=.12)add(o.a,TL('Ни разу вместе','Жодного разу разом'),'nv',Math.sqrt(-2*Math.log(p0)),TL(`${nmF(o.a)} и ${nmF(o.b)} сыграли за одним столом ${o.n} ${GAM(o.n)}. В мафии за эти игры: ${nm(o.a)} — ${o.ab} ${RAZ(o.ab)}, ${nm(o.b)} — ${o.bbk}, но ни разу вместе.`,`${nmF(o.a)} і ${nmF(o.b)} зіграли за одним столом ${o.n} ${GAM(o.n)}. У мафії за ці ігри: ${nm(o.a)} — ${o.ab} ${RAZ(o.ab)}, ${nm(o.b)} — ${o.bbk}, але жодного разу разом.`))});
  tgt.forEach(o=>{if(o.n<5||o.k<3)return;const zz=z(o.k,o.n,1/7);if(zz>=2.5)add(o.d,TL('Мишень','Мішень'),'dn',zz*.95,TL(`${nmF(o.d)} доном начинал отстрел с ${nmF(o.v)} в ${o.k} из ${o.n} игр, где ${nm(o.v)} был красным.`,`${nmF(o.d)} доном починав відстріл з ${nmF(o.v)} у ${o.k} з ${o.n} ігор, де ${nm(o.v)} був червоним.`))});
  F.sort((a,b)=>b.score-a.score);
  const out=[],cnt=new Map();F.forEach(f=>{const c=cnt.get(f.k)||0;if(c<2){out.push(f);cnt.set(f.k,c+1)}});F.forEach(f=>{if(!out.includes(f))out.push(f)});
  const tops=S.fall?out:out.slice(0,12);
  const cards=tops.map(f=>`<div class="fact ${f.cls}"><span class="ftag">${f.type}</span><p>${f.html}</p></div>`).join('');
  return `<div class="pan full" id="fcfacts" data-notr><h2>${TL('Интересные факты о сегодняшних игроках','Цікаві факти про сьогоднішніх гравців')}</h2>
   <p class="mut" style="margin-top:-4px">${TL(`Нашёл ${F.length} необычных закономерностей. Показываю только то, что вряд ли объясняется случайностью малой выборки; самое неожиданное — сверху.`,`Знайшов ${F.length} незвичних закономірностей. Показую лише те, що навряд чи пояснюється випадковістю малої вибірки; найнесподіваніше — зверху.`)}</p>
   ${F.length?`<div class="facts">${cards}</div>${out.length>12?`<button class="btn ghost sm" id="fall" type="button" style="margin-top:12px">${S.fall?TL('Свернуть','Згорнути'):TL(`Показать все (${out.length})`,`Показати всі (${out.length})`)}</button>`:''}`:`<div class="empty">${TL('Ничего аномального — у всех статистика в пределах обычного разброса.','Нічого аномального — у всіх статистика в межах звичайного розкиду.')}</div>`}</div>`;
}
function fcLineup(keys){
  const ks=keys.filter(k=>k!=null);if(ks.length<4)return '';const set=new Set(ks);const {A}=data();
  const G=A.filter(g=>g.win).map(g=>({g,c:g.seats.filter(s=>set.has(s.k)).length}));
  const lv=[];for(let L=Math.min(10,ks.length);L>=Math.max(4,ks.length-4);L--)lv.push([L,G.filter(x=>x.c>=L).length]);
  const pick=(lv.find(([,n])=>n>=6)||lv.at(-1));const [L,NL]=pick;const GG=G.filter(x=>x.c>=L).map(x=>x.g);
  const lvTxt=lv.map(([l,n])=>`<span class="lvl${l===L?' on':''}"><b>${n}</b> ${TL(l===ks.length?'всем составом':`≥${l} из ${ks.length}`,l===ks.length?'усім складом':`≥${l} з ${ks.length}`)}</span>`).join('');
  if(!GG.length)return `<div class="pan full" data-notr><h2>${TL('Этот состав за одним столом','Цей склад за одним столом')}</h2><div class="lvls">${lvTxt}</div><p class="mut">${TL('Такой компанией ещё не играли.','Такою компанією ще не грали.')}</p></div>`;
  const red=GG.filter(g=>g.win===1).length;const {A:AA}=data();const cr=AA.filter(g=>g.win===1).length/AA.filter(g=>g.win).length;
  const rows=ks.map(k=>{let n=0,w=0,rn=0,rw=0,bn=0,bw=0;GG.forEach(g=>{const s=g.seats.find(x=>x.k===k);if(!s)return;const won=team(s.r)===g.win;n++;if(won)w++;if(s.r<3){rn++;if(won)rw++}else{bn++;if(won)bw++}});
    const o=fcStats().P.get(k);let an=0,aw=0;if(o)[1,2,3,4].forEach(r=>{an+=o[r][0];aw+=o[r][1]});return{k,n,w,rn,rw,bn,bw,avg:an?aw/an:null}}).filter(r=>r.n).sort((a,b)=>b.w/b.n-a.w/a.n||b.n-a.n);
  const P1=x=>Math.round(x*100)+'%';
  const tr=rows.map(r=>{const d=r.avg!=null?r.w/r.n-r.avg:0;return `<tr><td><b>${nm(r.k)}</b></td><td>${r.n}</td><td><b>${P1(r.w/r.n)}</b> <span class="mut">${r.w}/${r.n}</span></td><td>${r.rn?`${r.rw}/${r.rn}`:'—'}</td><td>${r.bn?`${r.bw}/${r.bn}`:'—'}</td><td style="color:${r.n<5?'var(--mut)':d>=.1?'var(--ok)':d<=-.1?'var(--red)':'var(--mut)'};font-weight:700">${r.avg==null?'—':(d>=0?'+':'')+Math.round(d*100)+' п.п.'}</td></tr>`}).join('');
  const best=rows.filter(r=>r.n>=Math.min(5,NL)),b0=best[0],b1=best.at(-1);
  const txt=TL(`<p>${L===ks.length?`Ровно этим составом сыграно <b>${NL}</b> ${GAM(NL)}.`:`Всем составом вместе ещё не играли${lv[0][1]?` (${lv[0][1]})`:''}, поэтому беру игры, где за столом было хотя бы <b>${L} из ${ks.length}</b> сегодняшних игроков: таких <b>${NL}</b>.`} Город в них выиграл ${P1(red/GG.length)} (в клубе ${P1(cr)}).</p>${b0&&b1&&b0!==b1?`<p>В этой компании лучше всех — <b>${nm(b0.k)}</b> (${b0.w} из ${b0.n}), хуже всех — <b>${nm(b1.k)}</b> (${b1.w} из ${b1.n}).</p>`:''}`,
    `<p>${L===ks.length?`Саме цим складом зіграно <b>${NL}</b> ${GAM(NL)}.`:`Усім складом разом ще не грали${lv[0][1]?` (${lv[0][1]})`:''}, тому беру ігри, де за столом було хоча б <b>${L} з ${ks.length}</b> сьогоднішніх гравців: таких <b>${NL}</b>.`} Місто в них виграло ${P1(red/GG.length)} (у клубі ${P1(cr)}).</p>${b0&&b1&&b0!==b1?`<p>У цій компанії найкраще — <b>${nm(b0.k)}</b> (${b0.w} з ${b0.n}), найгірше — <b>${nm(b1.k)}</b> (${b1.w} з ${b1.n}).</p>`:''}`);
  return `<div class="pan full" id="fcline" data-notr><h2>${TL('Этот состав за одним столом','Цей склад за одним столом')}</h2>
   <div class="lvls">${lvTxt}</div>
   <div class="tw"><table class="fct"><thead><tr><th>${TL('Игрок','Гравець')}</th><th>${TL('Игр','Ігор')}</th><th>${TL('Побед','Перемог')}</th><th>${TL('За город','За місто')}</th><th>${TL('За мафию','За мафію')}</th><th>${TL('Против его<br>обычного','Проти його<br>звичного')}</th></tr></thead><tbody>${tr}</tbody></table></div>
   <div class="summary">${txt}<p class="mut" style="margin:0">${TL('«Против его обычного» — насколько в этой компании он выигрывает чаще или реже, чем вообще (в процентных пунктах).','«Проти його звичного» — наскільки в цій компанії він виграє частіше або рідше, ніж загалом (у відсоткових пунктах).')}</p></div></div>`;
}
/* ---- советы на вечер ---- */
function fcTips(keys){
  const {M}=data();const {C,P}=fcStats();
  const cr=(rs)=>{let n=0,w=0;rs.forEach(r=>{n+=C[r][0];w+=C[r][1]});return n?w/n:.5};
  const clubB=cr([3,4]),clubR=cr([1,2]),clubS=cr([2]);
  const pr=(p,rs,base,m)=>{let n=0,w=0;if(p)rs.forEach(r=>{n+=p[r][0];w+=p[r][1]});return{n,w,p:(w+m*base)/(n+m),raw:n?w/n:null}};
  const myR=M.filter(g=>g.role<3),myB=M.filter(g=>g.role>=3);
  const myRA=myR.length?myR.filter(g=>g.won).length/myR.length:.5,myBA=myB.length?myB.filter(g=>g.won).length/myB.length:.5;
  const h2h=(k,meRed)=>{const a=(meRed?myR:myB).filter(g=>g.seats.some(s=>s.k===k&&(meRed?s.r>=3:s.r<3)));const n=a.length,w=a.filter(g=>g.won).length;const base=meRed?myRA:myBA;return{n,w,p:(w+15*base)/(n+15),base}};
  const others=keys.filter(k=>k!==ME&&k!=null);if(others.length<2)return '';
  const rows=others.map(k=>{const p=P.get(k);const B=pr(p,[3,4],clubB,10),R=pr(p,[1,2],clubR,15),Sh=pr(p,[2],clubS,6);const hb=h2h(k,true),hr=h2h(k,false);
    let fkN=0,fkK=0;data().A.forEach(g=>{const s=g.seats.find(x=>x.k===k);if(s&&s.r<3){fkN++;if(s.fk)fkK++}});
    return{k,g:p?p.g:0,B,R,Sh,hb,hr,fk:fkN?fkK/fkN:null,fkN,
      sSher:(B.p-clubB)/.05+.4*(hb.base-hb.p)/.08,
      sCiv:(hb.base-hb.p)/.06+.3*(B.p-clubB)/.05,
      sBuy:(hr.p-hr.base)/.06-.3*(R.p-clubR)/.05,
      sShoot:(R.p-clubR)/.05+(hr.base-hr.p)/.08+(Sh.p-clubS)/.15,
      sDon:(Sh.p-clubS)/.08+(R.p-clubR)/.1}});
  const P100=x=>Math.round(x*100)+'%';
  const few=r=>r.g<20?' <span class="fst mb">мало игр</span>':'';
  const card=(title,sub,list,why)=>`<div class="tip"><h3>${title}</h3><p class="mut tip-s">${sub}</p><ol>${list.map(r=>`<li><b>${nm(r.k)}</b>${few(r)}<div class="tip-w">${why(r)}</div></li>`).join('')}</ol></div>`;
  const by=f=>[...rows].sort((a,b)=>b[f]-a[f]).slice(0,3);
  const sher=card('Я шериф — кого проверять первым','Самые опасные в чёрной роли: если он мафия, город без проверки, скорее всего, проиграет.',by('sSher'),r=>{const t=[];if(r.B.n)t.push(`в мафии выигрывает ${P100(r.B.raw)} (${r.B.w} из ${r.B.n}; клуб ${P100(clubB)})`);if(r.hb.n)t.push(`когда он чёрный, а ты красный, — ты выигрываешь ${r.hb.w} из ${r.hb.n} (обычно ${P100(r.hb.base)})`);return t.join(' · ')||'нет данных — считаю как среднего'});
  const shoot=card('Я мафия — кого стрелять','Самые сильные красные: с ними в городе мафия чаще проигрывает.',by('sShoot'),r=>{const t=[];if(r.R.n)t.push(`за город выигрывает ${P100(r.R.raw)} (${r.R.w} из ${r.R.n}; клуб ${P100(clubR)})`);if(r.hr.n)t.push(`когда он красный, а ты чёрный, — ты выигрываешь ${r.hr.w} из ${r.hr.n} (обычно ${P100(r.hr.base)})`);if(r.fk!=null&&r.fkN>=10)t.push(`клуб стреляет его первым в ${P100(r.fk)} игр за город`);return t.join(' · ')||'нет данных — считаю как среднего'});
  const don=card('Я дон — кого проверять на шерифа','Кто опаснее всего, если он шериф: найти его — главная задача дона.',by('sDon'),r=>{const t=[];if(r.Sh.n)t.push(`шерифом выигрывает ${r.Sh.w} из ${r.Sh.n} (клуб ${P100(clubS)})`);if(r.R.n)t.push(`за город в целом ${P100(r.R.raw)}`);return t.join(' · ')||'нет данных'});
  const civ=card('Я мирный — кого искать','Кто обыгрывает именно тебя: когда он был чёрным, а ты красным, город с тобой проигрывал чаще обычного.',by('sCiv'),r=>{const t=[];if(r.hb.n)t.push(`он чёрный, ты красный — ты выиграл ${r.hb.w} из ${r.hb.n} (${P100(r.hb.w/r.hb.n)}; обычно ${P100(r.hb.base)})${r.hb.n<10?' — <b style="color:var(--gold)">мало общих игр</b>':''}`);if(r.B.n)t.push(`в мафии вообще выигрывает ${P100(r.B.raw)}`);return t.join(' · ')||'нет общих игр'});
  const buy=card('Я мафия — кого покупать','Кого тебе легче всего переиграть: когда он красный, а ты чёрный, ты выигрываешь чаще обычного. Его проще убедить и держать на своей стороне — и выгоднее оставить в живых.',by('sBuy'),r=>{const t=[];if(r.hr.n)t.push(`он красный, ты чёрный — ты выиграл ${r.hr.w} из ${r.hr.n} (${P100(r.hr.w/r.hr.n)}; обычно ${P100(r.hr.base)})${r.hr.n<10?' — <b style="color:var(--gold)">мало общих игр</b>':''}`);if(r.R.n)t.push(`за город вообще выигрывает ${P100(r.R.raw)}`);return t.join(' · ')||'нет общих игр'});
  const inList=keys.includes(ME);
  return `<div class="pan full" id="fctips"><h2>Советы на вечер: ${nm(ME)}</h2>
   <p class="mut" style="margin-top:-4px">${inList?'':`${nm(ME)} нет в списке игроков — советы всё равно посчитаны для него. Сменить игрока можно в главном выборе сверху. `}Учитываю только тех, кто сегодня за столом.</p>
   <h3 class="tgh red">Если я красный</h3><div class="tips two">${sher}${civ}</div><h3 class="tgh blk">Если я чёрный</h3><div class="tips">${shoot}${buy}${don}</div>
   <p class="note">Это подсказка из статистики, а не из игры: роли раздаются случайно, и решать надо по тому, что происходит за столом — речи, голосования, реакции. Цифры с маленьким числом игр подтянуты к среднему по клубу. Если с игроком мало общих игр, сравнение «ты против него» почти не влияет на порядок.</p></div>`;
}

/* ---- поиск игрока для строки прогноза ---- */
let FP=null;
function fpClose(focusBack){if(!FP)return;FP.el.remove();const q=FP.q;FP=null;if(focusBack)document.querySelector(`[data-fpb="${CSS.escape(q)}"]`)?.focus()}
function fpItems(){const t=FP.inp.value.trim().toLowerCase(),tn=normNick(t);const items=[{v:'none',lab:'— новичок / нет в базе',n:null}];
  const seen=new Set();const add=(k,n,h)=>{if(seen.has(k))return;seen.add(k);items.push({v:code(k),k,n,h})};
  if(!t){fcMatch(FP.q).filter(x=>x.sc>.35).forEach((x,i)=>add(x.k,x.n,i===0?'Похожие':null));let first=true;roster().list.forEach(([k,n])=>{if(!seen.has(k)){add(k,n,first?'Все игроки':null);first=false}})}
  else fcIndex().filter(e=>e.raw.includes(t)||(tn&&e.nn.includes(tn))).sort((a,b)=>(b.raw.startsWith(t)-a.raw.startsWith(t))||b.n-a.n).forEach(e=>add(e.k,e.n,null));
  return items}
function fpDraw(){const it=fpItems();FP.items=it;if(FP.act>=it.length)FP.act=0;
  FP.list.innerHTML=it.slice(0,120).map((x,i)=>`${x.h?`<div class="fh">${x.h}</div>`:''}<button type="button" class="wi${i===FP.act?' act':''}" role="option" data-fi="${i}">${x.k==null?'<span class="ava f">?</span>':`<span class="ava${isF(x.k)?' f':''}">${esc(initial(x.k))}</span>`}<span class="nm2">${x.k==null?esc(x.lab):nm(x.k)+(isF(x.k)?' <span class="src">fiim</span>':'')}</span><span class="c">${x.n!=null?x.n+' игр':''}</span></button>`).join('')+(it.length<2&&FP.inp.value.trim()?'<div class="empty" style="padding:10px">Никого не нашлось — проверь ник или выбери «новичок»</div>':'')}
function fpPick(i){const x=FP.items[i];if(!x)return;const q=FP.q;fpClose();S.fpick[q]=x.v;render();setTimeout(()=>document.querySelector(`[data-fpb="${CSS.escape(q)}"]`)?.focus(),0)}
function fpOpen(btn){fpClose();const q=btn.dataset.fpb;const el=document.createElement('div');el.className='fpop';el.setAttribute('role','dialog');el.setAttribute('aria-label','Выбор игрока для «'+q+'»');
  el.innerHTML=`<input type="search" placeholder="Начни вписывать ник" aria-label="Найти игрока" autocomplete="off"><div class="fl" role="listbox"></div>`;document.body.appendChild(el);
  FP={el,q,inp:el.querySelector('input'),list:el.querySelector('.fl'),act:0,items:[]};
  const r=btn.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;let left=Math.min(Math.max(12,r.left),innerWidth-w-12);let top=r.bottom+6;if(top+Math.min(h,440)>innerHeight-8)top=Math.max(8,r.top-6-Math.min(h,440));el.style.left=left+'px';el.style.top=top+'px';
  fpDraw();const h2=el.offsetHeight;if(r.bottom+6+h2>innerHeight-8)el.style.top=Math.max(8,r.top-6-h2)+'px';
  FP.inp.addEventListener('input',()=>{FP.act=FP.inp.value.trim()?1:0;fpDraw();if(FP.act>=FP.items.length){FP.act=0;fpDraw()}});
  FP.inp.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();FP.act=Math.min(FP.items.length-1,FP.act+1);fpDraw();FP.list.querySelector('.act')?.scrollIntoView({block:'nearest'})}else if(e.key==='ArrowUp'){e.preventDefault();FP.act=Math.max(0,FP.act-1);fpDraw();FP.list.querySelector('.act')?.scrollIntoView({block:'nearest'})}else if(e.key==='Enter'){e.preventDefault();fpPick(FP.act)}else if(e.key==='Escape'){e.preventDefault();fpClose(true)}});
  FP.list.addEventListener('click',e=>{const b=e.target.closest('[data-fi]');if(b)fpPick(+b.dataset.fi)});
  setTimeout(()=>FP&&FP.inp.focus(),0)}
document.addEventListener('mousedown',e=>{if(FP&&!FP.el.contains(e.target)&&!e.target.closest('[data-fpb]'))fpClose()});
window.addEventListener('resize',()=>fpClose());
document.addEventListener('scroll',e=>{if(FP&&!FP.el.contains(e.target))fpClose()},true);

/* ---- видео с играми ---- */
const VD={st:'idle',V:{},G:{},pair:null,lim:30,here:()=>/^#(videos|analysis)/.test(location.hash)};
function vdLoad(){if(VD.st!=='idle')return;VD.st='loading';
  fetch('/api/videos').then(r=>r.ok?r.json():Promise.reject(new Error('HTTP '+r.status))).then(j=>{VD.V=j.V||{};VD.G=j.G||{};VD.st='ok';if(VD.here())render()})
    .catch(()=>{VD.st='err';if(VD.here())render()})}
function vdGame(id){if(!VD.pair){VD.pair=new Map();D.G.forEach(g=>{if(g[7]){VD.pair.set(g[0],g[7]);VD.pair.set(g[7],g[0])}})}
  return VD.G[id]||VD.G[VD.pair.get(id)]||null}
const vdKind=k=>k==='last'?TL('последнее слово','останнє слово'):k==='other'?TL('на голосовании','на голосуванні'):'';
/* этап речи: «в 0», «при 9 · попил», «при 9 · последнее слово (ПУ)»; у старой разметки этапа нет — только вид речи */
function vdStage(sp){
  const [,,,k,,alive,why]=sp;
  if(alive==null)return vdKind(k);
  const at=alive===10?TL('в 0','в 0'):TL('при','при')+' '+alive;
  if(k==='split')return at+' · '+TL('попил','попил');
  if(k==='other')return at+' · '+TL('на голосовании','на голосуванні');
  if(k!=='last')return at;
  const w=why==='night'?(alive===9?TL('первый убитый','перший убитий'):TL('убит ночью','убитий вночі')):why==='vote'?TL('заголосован','заголосований'):why==='other'?TL('удалён','вилучений'):'';
  return at+' · '+TL('последнее слово','останнє слово')+(w?` (${w})`:'');
}
/* стол и итог игры под карточкой: кто где сидел, роли, баллы */
const vdFin=e=>e==='3x3'?TL('3 в 3','3 у 3'):e==='2x2'?TL('2 в 2','2 у 2'):e==='1x1'?TL('1 в 1','1 у 1'):e==='guess'?TL('в угадайке','в угадайці'):'';
function vdTable(g,end){
  const fin=vdFin(end);
  const res=(g.win===1?TL('победа города','перемога міста'):g.win===2?TL('победа мафии','перемога мафії'):TL('ничья','нічия'))+(fin?' · '+fin:'');
  const mafia=g.seats.map((s,i)=>s.r>=3?i+1:0).filter(Boolean).join(', ');
  return `<details class="vdg"><summary>${TL('Стол и итог','Стіл і підсумок')}: <b style="color:${g.win===2?'var(--blk)':'var(--red)'}">${res}</b><span class="mut"> · ${TL('мафия','мафія')} ${mafia}</span></summary>
    ${g.seats.map((s,i)=>`<div class="st ${s.k===ME?'me':''}"><span class="mut">${i+1}</span>${badge(s.r)}<span>${nm(s.k)}${s.fk?` <span class="fk" title="${TL('Убит первым','Убитий першим')}">${TL('ПУ','ПВ')}${s.bm!=null?' · '+'ЛХ'+' '+s.bm:''}</span>`:''}</span><span class="p">${s.pts!=null?s.pts+' / ':''}${s.ex}</span></div>`).join('')}</details>`;
}
function videos(){
  vdLoad();
  if(VD.st==='loading'||VD.st==='idle')return `<div class="loading">${TL('Загружаю видео…','Завантажую відео…')}</div>`;
  if(VD.st==='err')return `<div class="pan"><p style="margin:0">${TL('Не удалось загрузить базу видео. Обнови страницу.','Не вдалося завантажити базу відео. Онови сторінку.')}</p></div>`;
  const {M}=data();const L=[...M].reverse().map(g=>({g,v:vdGame(g.id)})).filter(x=>x.v);
  const withSp=L.filter(x=>x.v[3]).length;
  const head=`<div class="pan full"><p class="mut" style="margin:0">${TL(`Игр ${esc(name(ME))} с видео: ${L.length} из ${M.length}, речи размечены в ${withSp}. Нажми на время — видео откроется с этого места. Описания речей сделаны автоматически по записи игры и могут ошибаться. «Стол и итог» под карточкой — кто где сидел и кто выиграл.`,`Ігор ${esc(name(ME))} з відео: ${L.length} з ${M.length}, промови розмічені в ${withSp}. Натисни на час — відео відкриється з цього місця. Описи промов зроблено автоматично за записом гри, вони можуть помилятися. «Стіл і підсумок» під карткою — хто де сидів і хто виграв.`)}</p></div>`;
  if(!L.length)return `<div class="grid">${head}<div class="pan full"><p class="empty">${TL('Видео с играми этого игрока пока нет.','Відео з іграми цього гравця поки немає.')}</p></div></div>`;
  const cards=L.slice(0,VD.lim).map(({g,v})=>{
    const si=g.seats.findIndex(s=>s.k===ME);const me=g.seats[si];const won=(me.r>=3?2:1)===g.win;
    const c=me.r>=3?'var(--blk)':(me.r===2?'var(--gold)':'var(--red)');
    const sp=(v[3]||[]).filter(s=>s[0]===si+1);
    const list=!v[3]?`<p class="mut vdn">${TL('Речи ещё не размечены.','Промови ще не розмічені.')}</p>`
      :sp.length?`<ul class="vdl">${sp.map(s=>`<li><button type="button" class="vdt" data-vt="${esc(v[0])}" data-vs="${s[1]}">${fmtT(s[1])}</button><span data-notr>${vdStage(s)?`<b class="vds">${vdStage(s)}</b> `:''}${esc(s[4])}</span></li>`).join('')}</ul>`
      :`<p class="mut vdn">${TL('Речей не нашлось — возможно, убит в первую ночь.','Промов не знайшлося — можливо, вбитий першої ночі.')}</p>`;
    return `<article class="gc vdc" style="border-top-color:${c}"><h3><span>${gtitle(g)} · ${TL('слот','слот')} ${si+1}</span><span class="mut">${fd(g.date)} · ${RN[me.r]} · ${won?TL('победа','перемога'):TL('поражение','поразка')}${vdFin(v[5])?' · '+vdFin(v[5]):''}</span></h3>
      <div class="vdh"><button type="button" class="btn ghost sm" data-vt="${esc(v[0])}" data-vs="${v[1]}">▶ ${TL('Игра с начала','Гра з початку')} · ${fmtT(v[1])}</button><span class="mut vdv" data-notr>${esc(VD.V[v[0]]?.[0]||'')}</span>${v[4]?`<a class="btn sm vda" href="#analysis.${esc(g.id in VD.G?g.id:VD.pair.get(g.id))}-${code(ME)}">${TL('Разбор игры','Розбір гри')} →</a>`:''}</div>${list}${vdTable(g,v[5])}</article>`}).join('');
  const more=L.length>VD.lim?`<div class="full" style="text-align:center"><button type="button" class="btn ghost" id="vdMore">${TL('Показать ещё','Показати ще')} (${L.length-VD.lim})</button></div>`:'';
  return `<div class="grid">${head}<div class="vdcards full">${cards}</div>${more}</div>`;
}
/* ---- разбор одной игры: #analysis.<id игры>-<игрок> ---- */
function analysis(){
  vdLoad();
  if(VD.st==='loading'||VD.st==='idle')return `<div class="loading">${TL('Загружаю разбор…','Завантажую розбір…')}</div>`;
  const back=`<a class="btn ghost sm" href="#videos-${code(ME)}">← ${TL('К видео с играми','До відео з іграми')}</a>`;
  const id=HARG,v=VD.G[id],raw=D.G.find(x=>x[0]===id),A=v&&v[4];
  if(VD.st==='err'||!A||!raw)return `<div class="grid"><div class="pan full">${back}<p class="empty">${VD.st==='err'?TL('Не удалось загрузить базу видео. Обнови страницу.','Не вдалося завантажити базу відео. Онови сторінку.'):TL('Разбора этой игры пока нет.','Розбору цієї гри поки немає.')}</p></div></div>`;
  const g={id:raw[0],src:raw[1],kind:raw[2],no:raw[3],date:raw[4],win:raw[5],seats:raw[6].map(s=>({k:KEY(s[0]),r:s[1],ex:s[3]||0,fk:s[4]}))};
  const vid=v[0],tb=(t,cls='vdt')=>t==null?'':`<button type="button" class="${cls}" data-vt="${esc(vid)}" data-vs="${t}">${fmtT(t)}</button>`;
  const col=r=>r>=3?'var(--blk)':(r===2?'var(--gold)':'var(--red)');
  const res=g.win===1?TL('Победа города','Перемога міста'):g.win===2?TL('Победа мафии','Перемога мафії'):TL('Ничья','Нічия');
  const mafia=g.seats.map((s,i)=>s.r>=3?i+1:0).filter(Boolean).join(', ');
  const head=`<div class="pan full anh">${back}
    <h2>${gtitle(g)} · ${fd(g.date)}</h2>
    <p class="anres"><b style="color:${g.win===2?'var(--blk)':'var(--red)'}">${res}</b> <span class="mut">· ${TL('мафия','мафія')}: ${mafia}</span></p>
    <div class="vdh"><button type="button" class="btn ghost sm" data-vt="${esc(vid)}" data-vs="${v[1]}">▶ ${TL('Игра с начала','Гра з початку')} · ${fmtT(v[1])}</button><span class="mut vdv" data-notr>${esc(VD.V[vid]?.[0]||'')}</span></div>
    <p class="ansum" data-notr>${esc(A.sum)}</p>
    ${A.key?`<p class="ankey"><b>${TL('Решающий момент','Вирішальний момент')}:</b> ${tb(A.key[0])} <span data-notr>${esc(A.key[1])}</span></p>`:''}</div>`;
  const GR={1:['▲',TL('помог своей команде','допоміг своїй команді'),'up'],'-1':['▼',TL('навредил своей команде','зашкодив своїй команді'),'dn'],0:['•',TL('без заметного влияния','без помітного впливу'),'mid']};
  const sp=v[3]||[];
  const pls=A.pl.map(([slot,gr,text])=>{const s=g.seats[slot-1];if(!s)return '';const G=GR[gr]||GR[0];const mine=s.k===ME;
    const times=sp.filter(x=>x[0]===slot).map(x=>tb(x[1],'vdt sm')).join('');
    return `<li class="anp${mine?' me':''}" style="border-left-color:${col(s.r)}"><div class="anph"><span class="ans">${slot}</span><b data-notr>${esc(name(s.k))}</b><span class="anr" style="color:${col(s.r)}">${RN[s.r]}</span>${s.ex?`<span class="mut">${s.ex>0?'+':''}${s.ex}</span>`:''}<span class="ang ${G[2]}" title="${G[1]}" aria-label="${G[1]}">${G[0]}</span></div>
      <p data-notr>${esc(text)}</p>${times?`<div class="ant"><span class="mut">${TL('Речи','Промови')}:</span>${times}</div>`:''}</li>`}).join('');
  const tl=A.tl.map(([t,st,text])=>`<li>${t!=null?tb(t):'<span class="vdt nt"></span>'}<span data-notr>${st?`<b>${esc(st)}.</b> `:''}${esc(text)}</span></li>`).join('');
  return `<div class="grid">${head}
    <div class="pan full"><h2>${TL('Игроки','Гравці')}</h2><p class="mut ann">${TL('▲ помог своей команде · ▼ навредил · ✓/✗ — верно или ошибочно прочитал стол. Разбор сделан автоматически по субтитрам и настоящим ролям и может ошибаться.','▲ допоміг своїй команді · ▼ зашкодив · ✓/✗ — правильно чи помилково прочитав стіл. Розбір зроблено автоматично за субтитрами та справжніми ролями, він може помилятися.')}</p><ul class="anpl">${pls}</ul></div>
    <div class="pan full"><h2>${TL('Ход игры','Перебіг гри')}</h2><ul class="vdl">${tl}</ul></div></div>`;
}
const fmtT=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60,p=n=>String(n).padStart(2,'0');return h?`${h}:${p(m)}:${p(x)}`:`${m}:${p(x)}`};
function vdOpen(id,t){
  const ext=`https://youtu.be/${encodeURIComponent(id)}?t=${Math.max(0,t-3)}`;
  if(VD.V[id]&&VD.V[id][2]===0){window.open(ext,'_blank','noopener');return}
  let d=document.getElementById('vidDlg');
  if(!d){d=document.createElement('dialog');d.id='vidDlg';d.setAttribute('aria-label',TL('Видео игры','Відео гри'));
    d.innerHTML=`<div class="vdbar"><a id="vdExt" target="_blank" rel="noopener">${TL('Открыть на YouTube','Відкрити на YouTube')} ↗</a><button type="button" class="btn ghost sm" id="vdClose">${TL('Закрыть','Закрити')}</button></div><div class="vdframe"><iframe id="vdIf" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" title="YouTube"></iframe></div>`;
    document.body.appendChild(d);
    d.addEventListener('close',()=>{document.getElementById('vdIf').src='about:blank'});
    d.addEventListener('click',e=>{if(e.target.id==='vdClose'){d.close();return}if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()})}
  document.getElementById('vdExt').href=ext;
  document.getElementById('vdIf').src=`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?start=${Math.max(0,t-3)}&autoplay=1&playsinline=1&rel=0`;
  d.showModal();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-vt]');if(b){vdOpen(b.dataset.vt,+b.dataset.vs);return}
  if(e.target.id==='vdMore'){VD.lim+=30;render()}
});
{const st=document.createElement('style');st.textContent=`
.vds{display:inline-block;margin-right:4px;padding:0 6px;border-radius:6px;background:var(--line);font-size:12px;font-weight:600;white-space:nowrap}
.vdg{margin-top:12px;border-top:1px solid var(--line);padding-top:8px}.vdg summary{cursor:pointer;font-size:14px;padding:4px 0}.vdg .st{font-size:13px}
.vdcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:14px}
.vdh{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:6px}.vdv{font-size:12px;min-width:0;overflow-wrap:anywhere}
.vdl{list-style:none;margin:0;padding:0;display:grid;gap:8px}.vdl li{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.4}
.vdt{flex:none;font:inherit;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:3px 8px;cursor:pointer;min-width:64px}
.vdt:hover,.vdt:focus-visible{border-color:var(--ink)}.vdt.sm{min-width:0;font-size:12px;padding:1px 6px}.vdt.nt{visibility:hidden}
.vda{margin-left:auto}.vda,.anh>a.btn{text-decoration:none}
.anh h2{margin:12px 0 4px}.anres{margin:0 0 10px}.ansum{margin:10px 0 0;line-height:1.5}.ankey{margin:10px 0 0;line-height:1.5;display:flex;flex-wrap:wrap;gap:6px;align-items:baseline}
.ann{margin:-4px 0 12px;font-size:13px}
.anpl{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:10px}
.anp{background:var(--bg);border:1px solid var(--line);border-left:4px solid;border-radius:10px;padding:10px 12px}.anp.me{outline:2px solid var(--ink);outline-offset:-1px}
.anp p{margin:6px 0 0;font-size:14px;line-height:1.45}.anph{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}
.ans{flex:none;width:24px;height:24px;border-radius:50%;background:var(--side);display:grid;place-items:center;font-weight:700;font-size:13px}
.anr{font-size:13px;font-weight:700}.ang{margin-left:auto;font-size:14px;font-weight:700}.ang.up{color:#1f9d55}.ang.dn{color:var(--red)}.ang.mid{color:var(--mut)}
.ant{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-top:8px;font-size:12px}.vdn{margin:4px 0 0;font-size:14px}
#vidDlg{border:0;border-radius:14px;background:var(--pan);color:var(--ink);padding:10px;width:min(960px,calc(100vw - 16px),calc((100dvh - 80px) * 16 / 9 + 20px));max-width:none}
#vidDlg::backdrop{background:rgb(0 0 0/.7)}.vdbar{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.vdframe{position:relative;aspect-ratio:16/9;background:#000;border-radius:8px;overflow:hidden}.vdframe iframe{position:absolute;inset:0;width:100%;height:100%;border:0}`;document.head.appendChild(st)}
