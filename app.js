'use strict';
const $ = selector => document.querySelector(selector);
const app = $('#app');
const panel = $('#panel');
const subjects = {
  x:{name:'习概',icon:'book',unit:'考点',size:2,practice:10},
  m:{name:'军事理论',icon:'shield',unit:'知识点',size:10,practice:10},
  e:{name:'英语段落',icon:'pen',unit:'段落',size:1,practice:1},
  t:{name:'中译英',icon:'lang',unit:'句子',size:5,practice:5}
};
const all = new Map();
let user, state, screen='home', catalog, current, toastTimer;
let formMode='login';
const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brand = `<div class="brand"><img src="icon-192.png" alt="">拾页<span>期末复习站</span></div>`;
const logo = s => `<div class="subject-icon ${s}">${icon(subjects[s].icon,24)}</div>`;
const button = (action,label,css='',attrs='')=>`<button type="button" data-action="${action}" class="${css}" ${attrs}>${label}</button>`;
const tool = (action,img,label)=>button(action,icon(img),'iconbtn',`aria-label="${label}" title="${label}"`);
const nextIcon=icon('next',17);
const tick=icon('check',17);
function toast(text) {
  $('#toast').textContent=text;
  $('#toast').className='on';
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('#toast').className='',2600);
}
function openPanel(title,html) {
  panel.innerHTML=`<div class="row between"><h2>${title}</h2>${tool('close','close','关闭')}</div>${html}`;
  if(!panel.open) panel.showModal();
}
function report(error) {
  const msg=error.name==='QuotaExceededError'?'本机存储空间不足，请清理空间后重试。':
    error.name==='SecurityError'?'当前浏览器禁止本地存储，请在系统浏览器允许存储后重试。':
    error instanceof SyntaxError?'备份文件格式不正确。':error.message;
  if($('#error')&&(!panel.contains($('#error'))||panel.open)) $('#error').textContent=msg;
  else openPanel('记录未能保存',`<p>${esc(msg)}</p>`);
}
function save() {
  if(state) vault.save(state).catch(report);
}
function showAuth(mode=formMode) {
  formMode=mode;
  const login=mode==='login', importing=mode==='import';
  const last=vault.last();
  app.innerHTML=`<main class="auth">
    <div class="illustration" aria-hidden="true"></div>
    <div class="welcome"><div class="entry">
      ${brand}
      <h1>${login?'欢迎回来':importing?'导入学习进度':'开始你的复习'}</h1>
      <p class="intro">${login?'用同一个云账号，在不同设备接着学。':importing?'选择拾页备份，输入原密码恢复记录。':'创建云账号，四科学习进度自动加密同步。'}</p>
      ${importing?'':`<div class="switch auth-switch">
        ${button('auth:login','登录',login?'active':'')}${button('auth:signup','注册',login?'':'active')}
      </div>`}
      <form id="account">
        ${importing?'<label>备份文件<input type="file" id="backup" accept=".json,application/json" required></label>':''}
        <label>${importing?'本机账号名':'账号'}<span class="field">${icon('user',19)}
          <input id="username" autocomplete="username" required maxlength="20" placeholder="${login?'输入账号':'给自己起个名字'}" value="${login?esc(last):''}" autocapitalize="none" spellcheck="false"></span></label>
        <label>${importing?'备份密码':'密码'}<span class="field">${icon('lock',19)}
          <input id="password" type="password" autocomplete="${login?'current-password':'new-password'}" required maxlength="128" placeholder="${login||importing?'输入密码':'至少 6 位，请用本站专用密码'}">
          ${tool('eye','eye','显示密码')}</span></label>
        <label class="remember"><input id="remember" type="checkbox" checked>在此设备保持登录</label>
        <div role="alert" id="error"></div>
        <button id="submit" class="solid full">${login?'登录':importing?'恢复进度':'注册并开始学习'} ${icon('go',19)}</button>
      </form>
      <p class="auth-info">${login?'旧版账号请先在原入口登录，再点「开启云同步」。':importing?'导入后可在「我的」开启云同步。':'请使用昵称和专用密码。密码忘记后无法找回。'}</p>
      <div class="row between secondary">
        ${importing?button('auth:login','返回登录'):button('auth:import',icon('up',16)+'导入进度')}
        ${button('storage',icon('info',16)+'进度存在哪？')}
      </div>
      ${button('guide',icon('mobile',21)+'<span>添加到手机桌面</span><small>苹果 / 安卓</small>'+nextIcon,'install')}
    </div></div>
  </main>`;
  if(importing) $('#backup').onchange=async e=>{
    try {
      const f=e.target.files[0];
      if(f && f.size<9000000) $('#username').value=JSON.parse(await f.text()).name||'';
    } catch { $('#error').textContent='请选择拾页导出的 JSON 备份。'; }
  };
  $('#account').onsubmit=async event=>{
    event.preventDefault();
    const submit=$('#submit');
    if(submit.disabled)return;
    const name=$('#username').value.trim();
    const pass=$('#password').value;
    const keep=$('#remember').checked;
    const label=submit.innerHTML;
    submit.disabled=true;
    submit.textContent=login?'正在登录…':importing?'正在导入…':'正在注册…';
    $('#error').textContent='';
    try {
      if(!all.size) throw Error('题库仍在加载，请稍后重试。如一直未加载，请刷新网页。');
      const data=await vault.enter(mode,name,pass,$('#backup')?.files[0]);
      const saved=await vault.remember(keep);
      openHome(name,data);
      if(!saved)toast('当前浏览器无法保持登录，下次打开需重新输入密码。');
      if(!localStorage.getItem('shiye.guide') && !standalone()) guide();
    } catch(error) {report(error);}
    finally {submit.disabled=false;submit.innerHTML=label;}
  };
}
function openHome(name,data) {
  state=data;
  user=name;
  history.replaceState({page:'home'},'');
  render('home');
}
function standalone() {
  return navigator.standalone || matchMedia('(display-mode:standalone)').matches;
}
function guide(kind) {
  const ios=kind?kind==='ios':/iP(?:hone|ad|od)/i.test(navigator.userAgent);
  const steps=ios?[
    '在 Safari 浏览器打开本站。',
    '点「共享」按钮，找到「添加到主屏幕」。如果看不到，可在「编辑操作」里添加。',
    '如有「作为网页 App 打开」，将它打开，再点「添加」。'
  ]:[
    '用手机自带的浏览器打开「拾页」。',
    '点浏览器菜单里的「收藏」或星标，将网页加入收藏。',
    '打开「收藏」或「书签」，找到刚收藏的「拾页」。',
    '长按「拾页」，选择「添加到桌面」，再确认添加。'
  ];
  openPanel('添加到手机桌面',`<div class="switch">${button('guide:ios','苹果 iPhone',ios?'active':'')}${button('guide:android','安卓 Android',!ios?'active':'')}</div>
    <ol class="instructions">${steps.map(t=>`<li>${t}</li>`).join('')}</ol>
    ${ios?'':'<p>长按后没有这个选项？回到网页，在浏览器菜单里找「添加到桌面」「添加到主屏幕」或「安装应用」。</p>'}
    <p class="subtle">在 QQ 或微信里，点右上角「…」选择在浏览器打开。添加后，从桌面图标第一次进入时登录同一云账号，即可同步进度。</p>
    <div class="actions">${button('copy','复制网址','outline')}${button('close','知道了','solid')}</div>`);
  try {localStorage.setItem('shiye.guide','1');} catch {}
}
function storageGuide() {
  openPanel('进度存在哪？',`<p>云账号的四科进度、错题、收藏、答题草稿和学习位置会在本机加密后同步到 Supabase 东京数据库。请用昵称和专用密码，密码忘记后无法找回。</p>
    <p>勾选「在此设备保持登录」后，从同一入口打开就能继续学习。公用设备请取消勾选，或用完后在「我的」里退出登录。</p>
    <p>旧版账号只保存在原来的入口，请先在那里开启云同步。换设备前，到「我的」确认已同步。离线时会先保存在本机，恢复网络后自动重试，也可导出加密备份。</p>
    ${button('close','明白了','solid full')}`);
}
const navItems=[['home','home','学习'],['wrong','wrong','错题本'],['stars','star','收藏'],['me','user','我的']];
function frame(page,body) {
  const nav=navItems.map(([key,img,label])=>button('nav:'+key,icon(img,19)+label,(page===key||key==='home'&&['catalog','learn','done'].includes(page))?'selected':'')).join('');
  app.innerHTML=`<header><div class="bar"><button data-action="nav:home" aria-label="回到学习首页">${brand}</button><nav>${nav}</nav>
    ${button('nav:me',esc(user.slice(0,1)),'avatar','aria-label="我的账号"')}</div></header>
    <main class="main ${page}">${body}</main>`;
}
function render(page,top=true) {
  screen=page;
  if(panel.open) panel.close();
  if(panel.querySelector('#promote'))panel.innerHTML='';
  const pages={home:homePage,me:mePage,catalog:catalogPage,learn:studyPage,done:summaryPage,wrong:shelfPage,stars:shelfPage};
  frame(page,pages[page]());
  if(top) window.scrollTo(0,0);
}
function navigate(page) {
  if(page!==screen) history.pushState({page},'');
  render(page);
}
function progress(n,max) {
  return `<div class="track"><i style="width:${max?n*100/max:0}%"></i></div>`;
}
const completed = rows => rows.filter(x=>state.history[x.id]).length;
const mastered = rows => rows.filter(x=>state.history[x.id]?.ok).length;
const subjectData = s => COURSE_DATA[s];
function homePage() {
  const last=state.sessions[state.last];
  const courses=Object.entries(subjects).map(([s,meta])=>{
    const {cards,questions}=subjectData(s);
    const done=completed(cards), practised=completed(questions);
    const pct=Math.round(100*(done+practised)/(cards.length+questions.length));
    return `<section class="course ${s}">
      <div class="row">${logo(s)}<h2>${meta.name}</h2><strong class="percent">${pct}%</strong></div>
      ${progress(done+practised,cards.length+questions.length)}
      <div class="row between counters"><span>已背 <b>${done}</b> / ${cards.length}</span><span>已练 <b>${practised}</b> / ${questions.length}</span></div>
      <div class="actions">${button('catalog:'+s+':cards',icon('cards',19)+'背诵','soft')}${button('catalog:'+s+':questions',icon('pen',18)+'练习','outline')}</div>
    </section>`;
  }).join('');
  const resume=last&&!last.finished;
  return `<section class="hero">
    <div class="banner">
    <h1>${resume?'接着上次学':'从哪一科开始？'}</h1>
    <p>${resume?sessionTitle(last)+(last.ids.length>1?' · '+(last.pos+1)+' / '+last.ids.length:''):'选一科，按顺序学。'}</p>
    ${resume?button('resume:'+state.last,'继续学习 '+icon('go',18),'solid'):''}
    </div><div class="landscape"></div></section>
    ${syncBar()}
    <div class="row between sectionhead"><h2>我的科目</h2>${button('search',icon('search',18)+'查找内容','textbtn')}</div>
    <div class="grid">${courses}</div>`;
}
function syncBar() {
  const info=vault.info();
  return info.cloud?`<div class="syncbar"><span id="sync-status" role="status">${esc(info.status)}</span>${button('sync','立即同步','textbtn')}</div>`:
    `<div class="syncbar local"><span>进度仅在本机</span>${button('promote','开启云同步','textbtn')}</div>`;
}
function promoteDialog() {
  openPanel('开启云同步',`<p>用原密码将此账号的学习记录加密同步到云端。本机保留原记录。若云端已有同名同密码的账号，会合并两边的学习进度。</p>
    <form id="promote"><label>云账号名<span class="field"><input id="newname" autocomplete="username" maxlength="20" required value="${esc(user)}"></span></label>
    <label>原本机密码<span class="field"><input id="original" type="password" autocomplete="current-password" required placeholder="输入原密码确认"></span></label>
    <div role="alert" id="error"></div><button class="solid full" id="submit">开启云同步</button></form>`);
  const form=$('#promote');
  form.onsubmit=async e=>{
    e.preventDefault();
    const ok=$('#submit'), name=$('#newname').value.trim(), pass=$('#original').value;
    if(ok.disabled)return;
    ok.disabled=true;ok.textContent='正在同步…';$('#error').textContent='';
    panel.querySelector('button').disabled=true;
    panel.oncancel=event=>event.preventDefault();
    try {
      const result=await vault.promote(name,pass);
      openHome(name,result.state);
      toast(!result.remembered?'已开启同步，下次打开需重新登录':vault.info().dirty?'已绑定账号，进度等待同步':'已开启云同步');
    }catch(err){ report(err); }
    finally {
      panel.oncancel=null;
      if(panel.querySelector('button'))panel.querySelector('button').disabled=false;
      ok.disabled=false;ok.textContent='开启云同步';
    }
  };
}
function mePage() {
  return `<section class="sheet"><div class="row"><div class="avatar">${esc(user[0])}</div><div><h2>${esc(user)}</h2><small>${vault.info().cloud?'云账号':'本机账号'}</small></div></div>
    ${syncBar()}
    <p class="note">${vault.info().cloud?'进度、错题、收藏和草稿自动同步。换设备前请确认显示「已同步」，再用同一账号登录。':'开启云同步后，从 QQ、微信、浏览器或桌面打开，都能登录同一账号继续学。'}</p>
    ${[['export','download','导出进度备份'],['storage','lock','账号与记录说明'],['guide','mobile','添加到手机桌面'],['copy','copy','复制网站链接'],['logout','logout','退出登录']].map(([key,img,text])=>button(key,icon(img)+text+nextIcon,'rowbtn')).join('')}
    </section>`;
}
function widthFor(s,mode) {
  if(s==='x' && mode==='cards')return state.theorySize||2;
  return mode==='cards'?subjects[s].size:subjects[s].practice;
}
const labelFor = mode=>({cards:'背诵',questions:'练习',wrong:'错题重做',stars:'收藏复习',search:'查找',weak:'回顾'})[mode];
function sessionTitle(run) {
  if(run.s==='x' && run.mode==='questions'){
    const group=theoryPracticeGroups().find(g=>sameRun(g.items,run));
    return '习概 · '+(group?.title||'上次练习');
  }
  return subjects[run.s].name+' · '+labelFor(run.mode)+(run.number?'第 '+run.number+' 组':'');
}
function sameRun(rows,run){
  return !!run && rows.length===run.ids.length && rows.every((r,i)=>r.id===run.ids[i]);
}
function theoryPracticeGroups(){
  const {questions,chapters}=subjectData('x');
  const result=[];
  // The original guide ID determines order within its chapter.
  const objective=questions.filter(q=>q.o).sort((a,b)=>Number(a.id.slice(2))-Number(b.id.slice(2)));
  chapters.forEach((title,chapter)=>{
    const items=objective.filter(q=>q.chapter===chapter);
    if(!items.length)return;
    const single=items.filter(q=>q.kind==='单选').length;
    const multi=items.filter(q=>q.kind==='多选').length;
    result.push({section:'chapter',title,caption:'单选 '+single+' 题 · 多选 '+multi+' 题',items});
  });
  // Preserve existing recall items separately; each objective appears once.
  for(const cards of chunksFor('x','cards')){
    const ids=new Set(cards.map(c=>c.id));
    const items=questions.filter(q=>ids.has(q.link)&&!q.o);
    if(items.length)result.push({section:'recall',title:'考点 '+cards.map(c=>c.id.slice(2).padStart(2,'0')).join('、')+' 自测',caption:'原有要点默写',items});
  }
  // The two existing comprehensive groups retain their order and answers.
  const written=questions.filter(q=>!q.o&&!q.link);
  for(let i=0;i<written.length;i+=subjects.x.practice){
    result.push({section:'written',title:'综合练习 '+(Math.floor(i/subjects.x.practice)+1),caption:'材料分析与论述',items:written.slice(i,i+subjects.x.practice)});
  }
  return result;
}
function chunksFor(s,mode) {
  const items=subjectData(s)[mode];
  const list=[];
  const size=widthFor(s,mode);
  let index=0;
  if(s==='x' && mode==='questions') return theoryPracticeGroups().map(g=>g.items);
  while(index<items.length) {
    let end=Math.min(index+size,items.length);
    if(s==='x' && mode==='cards' && items.length-end===1 && size===2) end++;
    if(s==='x' && mode==='cards' && items.length-end===1 && size===3) end--;
    list.push(items.slice(index,end));
    index=end;
  }
  return list;
}
function topBar(back,title,extra='') {
  return `<div class="row between topbar">${tool(back,'back','返回')}<h2>${title}</h2>${extra||'<div class="iconbtn"></div>'}</div>`;
}
function catalogPage() {
  const {s,mode}=catalog;
  const cards=mode==='cards';
  const theoryGroups=s==='x'&&!cards?theoryPracticeGroups():null;
  const chunks=theoryGroups?theoryGroups.map(g=>g.items):chunksFor(s,mode), rows=subjectData(s)[mode], meta=subjects[s];
  const linked=state.sessions[s+'weak'];
  const key=!cards&&linked&&!linked.finished&&linked.touched>(state.sessions[s+mode]?.touched||0)?s+'weak':s+mode;
  const run=state.sessions[key];
  const resume=run&&!run.finished;
  const resumeIndex=resume?(theoryGroups?chunks.findIndex(group=>sameRun(group,run)):run.number-1):-1;
  const pendingIndex=chunks.findIndex(group=>completed(group)!==group.length);
  const next=Math.max(pendingIndex,0);
  const n=completed(rows);
  const summary=cards?'背诵':'练习';
  const action=resume?'resume:'+key:'group:'+next;
  let pos=0;
  const parts=chunks.map((items,i)=>{
    const from=pos+1;
    pos+=items.length;
    const count=completed(items);
    const finished=count===items.length;
    const focus=resume?i===resumeIndex:i===pendingIndex;
    let title=`第 ${from}–${pos} ${cards?'条':'题'}`;
    if(s==='e')title=items[0].q;
    if(s==='t')title=`第 ${from}–${pos} 句`;
    if(s==='x' && cards)title='考点 '+items.map(item=>item.id.slice(2).padStart(2,'0')).join('、');
    const topics=[...new Set(items.map(item=>subjectData(s).groups[item.g]))];
    let caption=topics.slice(0,2).join(' · ');
    if(theoryGroups){title=theoryGroups[i].title;caption=theoryGroups[i].caption;}
    if(s==='m')caption=cards?'原编号 '+items[0].id.slice(2)+'–'+items.at(-1).id.slice(2):from<=230?'对应背诵第 '+(i+1)+' 组':'综合练习';
    if(s==='t')caption=items[0].q;
    if(s==='e')caption=items[0].a.slice(0,54)+'…';
    const status=finished?tick+' 已完成':count+'/'+items.length;
    return button(resume&&i===resumeIndex?action:'group:'+i,
      `<span class="group-no">${String(i+1).padStart(2,'0')}</span><span class="group-text"><b>${esc(title)}</b><small>${esc(caption)}</small></span>
      <span class="count ${finished?'green':''}">${status}</span>${nextIcon}`,'group '+(focus?'focus':''));
  });
  const groupMarkup=theoryGroups?[
    ['chapter','按章节练习','导论＋17章 · 原题顺序'],
    ['recall','原有考点自测','配套背诵'],
    ['written','综合练习','原材料分析与论述']
  ].map(([section,title,caption])=>`<div class="sectionhead row between"><h3>${title}</h3><small>${caption}</small></div><div class="groups ${section==='chapter'?'chapter-groups':''}">${parts.filter((_,i)=>theoryGroups[i].section===section).join('')}</div>`).join(''):`<div class="groups">${parts.join('')}</div>`;
  const startLabel=resume?(theoryGroups?'继续上次练习':'继续第 '+run.number+' 组'):pendingIndex<0?'从头复习':theoryGroups?'开始下一项练习':'开始第 '+(next+1)+' 组';
  return `${topBar('nav:home',meta.name,tool('search:'+s,'search','搜索本课程'))}
    <div class="sheet ${s}">
    <div class="switch">${button('catalog:'+s+':cards',icon('cards',19)+'背诵',cards?'active':'')}${button('catalog:'+s+':questions',icon('pen',18)+'练习',cards?'':'active')}</div>
    <div class="row between"><h3>${summary}进度</h3><b>${n} / ${rows.length}</b></div>${progress(n,rows.length)}
    <div class="row between controls"><small>${theoryGroups?'18 个章节 · 按原题顺序':'共 '+chunks.length+' 组 · 顺序'+summary}</small>
    ${s==='x'&&cards?`<div class="segment">${[2,3].map(w=>button('size:'+w,w+' 个一组',w===widthFor(s,mode)?'active':'')).join('')}</div>`:s==='x'?'<small>单选与多选同章；综合练习保留</small>':`<small>每组 ${widthFor(s,mode)} ${cards?'条':'题'}</small>`}</div>
    ${button(action,startLabel+icon('go',18),'solid full')}
    </div>
    <div class="sectionhead row between"><h3>分组目录</h3><small>${cards?'已掌握':'已答对'} ${mastered(rows)} / ${rows.length}</small></div>
    ${groupMarkup}`;
}
// Persist a random seed per attempt. All stored choice letters remain canonical,
// so past results, drafts and cross-device resumes keep their meaning.
const choiceLetters='ABCDEF';
function newShuffleSeed() {
  return typeof crypto!=='undefined'&&crypto.getRandomValues?
    crypto.getRandomValues(new Uint32Array(1))[0]:Math.floor(Math.random()*4294967296);
}
function ensureChoiceShuffle(run) {
  if(Number.isInteger(run.shuffleSeed))return false;
  run.shuffleSeed=newShuffleSeed();
  // A legacy attempt may already contain answers: never move those choices.
  run.legacyFixedChoices=Object.keys(run.choices||{});
  return true;
}
function choiceOrder(item,run) {
  const original=Array.from(item.o,(_,i)=>i);
  if(!Number.isInteger(run.shuffleSeed)||(run.legacyFixedChoices||[]).includes(item.id))return original;
  let seed=run.shuffleSeed>>>0;
  for(const c of item.id)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  function random(){
    seed=(seed+0x6D2B79F5)>>>0;
    let t=Math.imul(seed^(seed>>>15),seed|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  }
  // A positional option like "以上都对" must remain after the choices it refers to.
  const dependent=i=>/^(?:以上|上述|前(?:面|两|三|四)).*(?:都|均|全|正确|错误|对)/.test(item.o[i]);
  const main=original.filter(i=>!dependent(i));
  const tail=original.filter(dependent);
  for(let i=main.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [main[i],main[j]]=[main[j],main[i]];
  }
  return [...main,...tail];
}
function displayAnswer(item,run,canonical) {
  return choiceOrder(item,run).map((source,i)=>canonical.includes(choiceLetters[source])?choiceLetters[i]:'').filter(Boolean).join('、');
}
function startRun(s,mode,ids,number=0,pos=0) {
  current=s+mode;
  state.sessions[current]={s,mode,ids,number,pos,results:{},choices:{},revealed:{},shuffleSeed:newShuffleSeed()};
  resumeRun(current);
}
function resumeRun(key) {
  current=key;
  const run=state.sessions[key];
  state.last=key;
  run.touched=Date.now();
  ensureChoiceShuffle(run);
  if(['questions','cards'].includes(run.mode))catalog={s:run.s,mode:run.mode};
  save();
  navigate(run.finished?'done':'learn');
}
function startGroup(index) {
  const {s,mode}=catalog;
  const rows=chunksFor(s,mode)[index];
  if(!rows)return;
  const first=rows.findIndex(r=>!state.history[r.id]);
  startRun(s,mode,rows.map(r=>r.id),index+1,Math.max(0,first));
  if(first>=0) {
    const run=state.sessions[current];
    for(const r of rows) {
      if(state.history[r.id])run.results[r.id]=state.history[r.id].ok;
    }
    save();
  }
}
function relatedIDs(run) {
  return subjectData(run.s).questions.filter(q=>run.ids.includes(q.link)).map(q=>q.id);
}
function formatAnswer(value) {
  return value.split('\n').map(line=>`<p>${esc(line).replace(/^(\d+\. [^：]{1,22}：)/,'<b>$1</b>')}</p>`).join('');
}
// Paragraph breaks follow changes of idea in the nine assigned readings.
function englishPassage(item) {
  const breaks=[[3,5,7],[2,5],[4,6],[],[3],[4],[4,6],[3],[4]][Number(item.id.slice(2))-1]||[];
  const sentences=item.a.match(/\S[\s\S]*?(?:[.!?][”"’']*(?=\s|$)|$)/g)||[item.a];
  const paragraphs=[];
  let start=0;
  for(const end of [...breaks,sentences.length]){
    paragraphs.push('<p>'+esc(sentences.slice(start,end).join(' '))+'</p>');
    start=end;
  }
  return '<div class="english passage" lang="en">'+paragraphs.join(' ')+'</div>';
}
function contentCard(item,run) {
  const s=run.s;
  if(s==='e') {
    return `<h2 lang="en">${esc(item.q)}</h2>${englishPassage(item)}`;
  }
  const body=s==='m'?esc(item.a).replace(/[(（]([^()（）]+)[)）]/g,'<mark>$1</mark>'):formatAnswer(item.a);
  return `<h2 class="stem">${esc(item.q)}</h2>
    ${s==='t'&&item.hint?`<p class="given">指定词　<b>${esc(item.hint)}</b></p>`:''}
    ${s==='x'&&item.hint?`<details><summary>回忆提示</summary><p>${esc(item.hint)}</p></details>`:''}
    <div class="answer ${s==='t'?'english':''}">${body}</div>
    ${item.more?`<details><summary>展开补充知识和常见问法</summary>${formatAnswer(item.more)}</details>`:''}`;
}
// Display one answer position for each correct choice, preserving original data.
// A single answer that already contains several ordered fills is not expanded.
function choiceStem(item) {
  if(item.kind!=='多选')return item.q;
  const blank=/[（(][\s　]*[）)]/g;
  const n=(item.q.match(blank)||[]).length;
  const slots=Array.from({length:item.a.length},()=>'(　)').join('、').replace(/\(/g,'（').replace(/\)/g,'）');
  if(n===1)return item.q.replace(blank,slots);
  if(n===0)return item.q+'　'+slots;
  // Existing explicit multi-position questions already have the matching number.
  return item.q;
}
function choiceBody(item,run,revealed) {
  const picked=run.choices[item.id]||'';
  const opts=choiceOrder(item,run).map((source,i)=>{
    const v=item.o[source],canonical=choiceLetters[source],letter=choiceLetters[i];
    const chosen=picked.includes(canonical);
    const good=item.a.includes(canonical);
    let css=chosen?'chosen':'';
    if(revealed)css=good?'correct':chosen?'incorrect':'';
    return button('pick:'+canonical,`<span>${letter}</span><div>${esc(v)}</div>${revealed&&good?tick:revealed&&chosen?icon('close',18):''}`,'option '+css,
      `aria-pressed="${chosen}" ${revealed?'disabled':''}`);
  }).join('');
  const ok=picked===item.a;
  return `<h2 class="stem">${esc(choiceStem(item))}</h2><div class="options">${opts}</div>
    ${revealed?`<div class="feedback ${ok?'':'mistake'}"><b>${ok?'回答正确':'已加入错题本'}</b><p>你的答案　${displayAnswer(item,run,picked)||'未选择'}</p><p>参考答案　${displayAnswer(item,run,item.a)}</p>
      ${item.note?`<p>${esc(item.note)}</p>`:''}</div>`:''}`;
}
function writtenBody(item,run,revealed) {
  const s=run.s;
  return `<h2 class="stem">${esc(item.q)}</h2>
    ${item.hint&&s==='t'?`<p class="given">指定词　<b>${esc(item.hint)}</b></p>`:item.hint?`<details ${s==='e'?'open':''}><summary>首句提示</summary><p>${esc(item.hint)}</p></details>`:''}
    <textarea id="draft" rows="${s==='e'?7:4}" maxlength="6000" placeholder="${s==='e'?'默写完整段落…':s==='t'?'写下你的英文译文…':'写下答案或先在心里回忆…'}" aria-label="我的答案">${esc(state.drafts[item.id])}</textarea>
    <small>${vault.info().cloud?'草稿自动保存，联网后同步':'草稿自动保存在本机'}</small>
    ${revealed?`<div class="answer"><b>参考${s==='t'?'译文':s==='e'?'原文':'答案'}</b>${s==='e'?englishPassage(item):`<div class="${s==='t'?'english':''}">${formatAnswer(item.a)}</div>`}
    ${item.note?`<p>${esc(item.note)}</p>`:''}</div>`:''}`;
}
function studyPage() {
  const run=state.sessions[current];
  const {ids,pos,s}=run;
  const id=ids[pos], item=all.get(id), star=state.stars[id];
  const cards=id[1]==='c', choice=!!item.o;
  if(choice&&ensureChoiceShuffle(run))save();
  const revealed=run.revealed[id]&&(!choice||!!run.choices[id]);
  const marked=id in run.results;
  let actions;
  if(choice) {
    actions=revealed?button('advance',(pos===ids.length-1?'本组小结':'下一题')+icon('go',18),'solid full'):
      button('reveal','提交答案','solid full',run.choices[id]?'':'disabled');
  } else if(!cards&&!revealed) {
    actions=button('reveal',icon('eye',19)+'查看参考答案','solid full');
  } else {
    actions=`<div class="actions">${button('mark:no',icon('reset',18)+'再练一次','outline')}${button('mark:yes',tick+(cards?'记住了':'答对了'),'solid')}</div>`;
  }
  const subtitle=item.ref||subjectData(s).groups[item.g];
  const num=cards?'第 '+id.slice(2)+' 条':item.kind;
  const content=cards?contentCard(item,run):choice?choiceBody(item,run,revealed):writtenBody(item,run,revealed);
  return `${topBar('leave',sessionTitle(run),tool('jump','list','组内目录'))}
    <div class="sheet study ${s}">
      <div class="row between"><div class="row"><span class="tag">${esc(num)}</span><small>${esc(subtitle)}</small></div>
      ${button('star',icon('star',23,star),'iconbtn '+(star?'gold':''),`aria-label="${star?'取消收藏':'收藏本条'}"`)}</div>
      ${s==='e'&&ids.length===1?'':`<div class="steps">${ids.map((k,i)=>button('jump:'+i,String(i+1),[i===pos?'here':'',k in run.results?(run.results[k]?'yes':'no'):''].join(' '),`aria-label="跳到第 ${i+1} 项"`)).join('')}</div>`}
      <article>${content}</article>
      ${cards&&item.also?`<small>已合并原资料中相同的第 ${item.also.join('、')} 条。</small>`:''}
      ${marked&&!choice?`<small class="selfstatus">本次已标记为「${run.results[id]?'已掌握':'待回顾'}」，可以重新选择。</small>`:''}
      <div class="study-action">${actions}</div>
      <div class="pager row between">${button('previous',icon('back',16)+'上一'+(cards?'条':'题'),'',pos===0?'disabled':'')}
      <small>${pos+1} / ${ids.length}</small>${button('advance',pos===ids.length-1?'查看小结'+nextIcon:(marked?'下一项':'先跳过')+nextIcon)}</div>
    </div>
    ${button('leave','保存并退出本组','leave')}`;
}
function record(ok) {
  const run=state.sessions[current],id=run.ids[run.pos];
  const old=state.history[id]||{tries:0};
  state.history[id]={ok,tries:old.tries+Number(!(id in run.results))};
  run.results[id]=ok;
  save();
}
function move(pos) {
  const run=state.sessions[current];
  if(pos<0||pos>=run.ids.length)return;
  run.pos=pos;
  run.finished=false;
  save();
  render('learn');
}
function advance() {
  const run=state.sessions[current];
  if(run.pos+1<run.ids.length) return move(run.pos+1);
  run.finished=run.ids.every(k=>k in run.results);
  save();
  render('done');
}
function summaryPage() {
  const run=state.sessions[current];
  const {mode,ids,s}=run;
  const pending=ids.filter(k=>!(k in run.results));
  const weak=ids.filter(k=>run.results[k]===false);
  const groups=['cards','questions'].includes(mode)?chunksFor(s,mode):[];
  const groupIndex=s==='x'&&mode==='questions'?groups.findIndex(g=>sameRun(g,run)):run.number-1;
  const next=groupIndex>=0&&groups.length>groupIndex+1;
  const cards=mode==='cards';
  return `${topBar('leave',sessionTitle(run))}
    <section class="sheet summary">
    <div class="bigicon">${icon(pending.length?'cards':'check',32)}</div>
    <h1>${pending.length?'还有 '+pending.length+' 项未完成':'这一组完成了'}</h1>
    <p>${cards?'已掌握':'答对'} ${ids.length-weak.length-pending.length} 项　·　待回顾 ${weak.length} 项</p>
    ${pending.length?button('jump:'+ids.indexOf(pending[0]),'继续未完成的内容','solid full'):''}
    ${cards&&!pending.length?button('related','练这组 '+relatedIDs(run).length+' 题 '+icon('go',18),'solid full'):''}
    ${next&&!pending.length?button('group:'+(groupIndex+1),'下一组'+labelFor(mode)+nextIcon,(cards?'outline':'solid')+' full'):''}
    ${mode==='weak'&&!pending.length&&chunksFor(s,'cards').length>run.number?button('nextcards','继续背下一组'+nextIcon,'solid full'):''}
    ${weak.length?button('retry','重练这 '+weak.length+' 项','outline full'):''}
    ${button('leave','返回目录','textbtn')}</section>`;
}
function leaveRun() {
  const run=state.sessions[current];
  if(run.mode==='wrong'||run.mode==='stars')return navigate(run.mode);
  catalog={s:run.s,mode:run.mode==='questions'?'questions':'cards'};
  navigate('catalog');
}
function search(s='') {
  openPanel('查找内容',`<div class="field">${icon('search')}<input id="search" placeholder="输入关键词或原编号" type="search"></div><div id="hits"></div>`);
  $('#search').oninput=e=>{
    const value=e.target.value.toLowerCase().trim();
    const rows=value?[...all.values()].filter(x=>(!s||x.id[0]===s)&&(/^\d+$/.test(value)?
      [x.id.slice(2),...(x.also||[])].includes(String(Number(value))):[x.q,x.a,x.hint,...(x.o||[])].join(' ').toLowerCase().includes(value))):[];
    $('#hits').innerHTML=rows.length?`<small>${rows.length} 条结果</small>`+rows.map(t=>line(t,'found:'+t.id)).join(''):value?'<p>没有找到匹配内容</p>':'';
  };
  $('#search').focus();
}
function line(t,action) {
  const s=t.id[0];
  return button(action,`<span class="group-text"><small>${subjects[s].name} · ${t.kind||'背诵'} ${t.id.slice(2)}</small><b>${esc(t.q)}</b></span>${nextIcon}`,'group');
}
let shelfSubject='';
function shelfRows(page) {
  return [...all.values()].filter(t=>page==='stars'?state.stars[t.id]:state.history[t.id]?.ok===false);
}
function shelfPage() {
  const source=shelfRows(screen);
  const rows=source.filter(t=>!shelfSubject||t.id[0]===shelfSubject);
  const wrong=screen==='wrong';
  return `<h1>${wrong?'错题本':'我的收藏'}</h1>
    <p class="intro">${wrong?'记不牢的卡片和答错的题都在这里，掌握后自动移出。':'在背诵或做题时点星标，就可以随时回看。'}</p>
    <div class="filters">${['',...Object.keys(subjects)].map(k=>button('filter:'+k,(k?subjects[k].name:'全部')+' '+source.filter(t=>!k||t.id[0]===k).length,k===shelfSubject?'active':'')).join('')}</div>
    ${rows.length?`<div class="groups">${rows.map(t=>line(t,'shelf:'+t.id)).join('')}</div>`:
    `<div class="empty">${icon(wrong?'wrong':'star',34)}<h3>${wrong?'还没有待回顾的内容':'还没有收藏'}</h3>${button('nav:home','去学习','textbtn')}</div>`}`;
}
async function handle(buttonEl) {
  const [key,value,mode]=buttonEl.dataset.action.split(':');
  const run=state?.sessions[current];
  const id=run?.ids[run.pos];
  const item=all.get(id);
  switch(key) {
    case 'close':panel.close();panel.innerHTML='';break;
    case 'auth':showAuth(value);break;
    case 'eye':{
      const input=$('#password');
      input.type=input.type==='text'?'password':'text';
      buttonEl.innerHTML=icon(input.type==='text'?'hide':'eye');
      buttonEl.setAttribute('aria-label',input.type==='text'?'隐藏密码':'显示密码');
      break;
    }
    case 'guide':guide(value);break;
    case 'storage':storageGuide();break;
    case 'copy':{
      const url=location.href.split('#')[0];
      try{await navigator.clipboard.writeText(url);buttonEl.textContent='已复制';}
      catch {openPanel('长按复制网址',`<p>${esc(url)}</p>`);}
      break;
    }
    case 'nav':shelfSubject='';navigate(value);if(value==='home'||value==='me')vault.sync();break;
    case 'promote':promoteDialog();break;
    case 'sync':
      buttonEl.disabled=true;
      try {await vault.sync();toast(vault.info().status);}finally {buttonEl.disabled=false;}
      break;
    case 'logout':
      buttonEl.disabled=true;
      if(vault.info().dirty)await vault.sync(true);
      if(vault.info().dirty){
        buttonEl.disabled=false;
        openPanel('进度还在本机',`<p>有记录尚未上传。退出后本机仍会保留，需在这里再次登录才能补同步。</p><div class="actions">${button('close','暂不退出','solid')}${button('logoutnow','仍然退出','outline')}</div>`);
        break;
      }
    case 'logoutnow':
      if(panel.open)panel.close();
      await vault.logout();
      state=null; current=null;catalog=null;user='';
      history.replaceState(null,'');
      screen='auth';showAuth('login');break;
    case 'export':await vault.exportFile();break;
    case 'catalog':catalog={s:value,mode};navigate('catalog');break;
    case 'size':
      if(widthFor('x','cards')===Number(value))return;
      state.theorySize=Number(value);
      delete state.sessions.xcards;
      delete state.sessions.xweak;
      delete state.sessions.xquestions;
      save();render('catalog',false);break;
    case 'group':startGroup(+value);break;
    case 'resume':resumeRun(value);break;
    case 'filter':shelfSubject=value;render(screen,false);break;
    case 'found':startRun(value[0],'search',[value]);break;
    case 'shelf':{
      const list=shelfRows(screen).filter(t=>t.id[0]===value[0]);
      const start=list.findIndex(t=>t.id===value);
      startRun(value[0],screen,list.slice(start,start+10).map(t=>t.id));break;
    }
    case 'search':search(value);break;
    case 'leave':leaveRun();break;
    case 'star':
      if(state.stars[id])delete state.stars[id];else state.stars[id]=true;
      buttonEl.classList.toggle('gold',!!state.stars[id]);
      buttonEl.innerHTML=icon('star',23,state.stars[id]);
      buttonEl.setAttribute('aria-label',state.stars[id]?'取消收藏':'收藏本条');
      save();toast(state.stars[id]?'已收藏':'已取消收藏');break;
    case 'pick':{
      if(run.revealed[id]&&run.choices[id])return;
      delete run.revealed[id];
      const picked=run.choices[id]||'';
      const result=picked.includes(value)?picked.replace(value,''):[...picked,value].sort().join('');
      run.choices[id]=item.kind==='多选'?result:value;
      save();render('learn',false);break;
    }
    case 'reveal':
      if(item.o&&!run.choices[id])return;
      run.revealed[id]=true;
      if(item.o)record(run.choices[id]===item.a);else save();
      render('learn',false);
      if($('.feedback'))$('.feedback').scrollIntoView({block:'nearest'});
      break;
    case 'mark':record(value==='yes');advance();break;
    case 'previous':move(run.pos-1);break;
    case 'advance':advance();break;
    case 'jump':
      if(value!==undefined)move(Number(value));
      else openPanel('组内目录',run.ids.map((k,i)=>line(all.get(k),'jump:'+i)).join(''));
      break;
    case 'related':startRun(run.s,'weak',relatedIDs(run),run.number);break;
    case 'nextcards':catalog={s:run.s,mode:'cards'};startGroup(run.number);break;
    case 'retry':startRun(run.s,'wrong',run.ids.filter(k=>run.results[k]===false));break;
  }
}
document.addEventListener('click',event=>{
  const control=event.target.closest('button[data-action]');
  if(control&&!control.disabled)handle(control).catch(report);
});
document.addEventListener('input',event=>{
  if(event.target.id!=='draft')return;
  const run=state.sessions[current];
  state.drafts[run.ids[run.pos]]=event.target.value;
  save();
});
window.addEventListener('popstate',e=>{
  if(!state)return;
  if(panel.open)panel.close();
  let page=e.state?.page;
  if(!['stars','wrong','me','catalog'].includes(page)||page==='catalog'&&!catalog)page='home';
  render(page);
});
window.addEventListener('DOMContentLoaded',async()=>{
  if(typeof COURSE_DATA==='undefined') {
    showAuth();
    $('#error').innerHTML='题库加载失败。请检查网络后 '+button('reload','刷新页面','textbtn');
    $('#error button').onclick=()=>location.reload();
    return;
  }
  for(const [key,value] of Object.entries(COURSE_DATA)) {
    for(const row of [...value.cards,...value.questions]) all.set(row.id,row);
  }
  if('serviceWorker' in navigator && location.protocol!=='file:') {
    const hadController=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      if(hadController)toast('新版已就绪，本组完成后刷新即可。');
    });
  }
  vault.watch((text,changed)=>{
    const label=$('#sync-status');
    if(label)label.textContent=text;
    if(!state||!changed||panel.open)return;
    if(screen==='learn' && !state.sessions[current])return navigate('home');
    if(screen==='learn'&&document.activeElement?.id==='draft')return;
    if(screen==='learn'||screen==='done')toast('已载入其他设备的进度');
    if(screen==='done'&&!state.sessions[current])return navigate('home');
    render(screen,false);
  });
  const refresh=()=>{if(state && !document.hidden)vault.sync();};
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',refresh);
  window.addEventListener('pagehide',()=>{if(vault.info().dirty)vault.sync(true);});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){if(vault.info().dirty)vault.sync(true);}
    else refresh();
  });
  setInterval(()=>{if(screen!=='learn'||vault.info().dirty)refresh();},30000);
  const saved=await vault.restore();
  if(saved)openHome(saved.name,saved.state);
  else showAuth();
});

