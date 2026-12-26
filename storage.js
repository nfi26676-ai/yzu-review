// Learning records are encrypted. Remembered sign-ins use a non-exportable CryptoKey.
const vault = (() => {
  const prefix = 'shiye.v1.';
  const sessionId = prefix+'session';
  const encoder = new TextEncoder();
  let active;
  let pending = Promise.resolve();
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  function base64(bytes) {
    let str = '';
    for (let i=0; i<bytes.length; i+=8192) {
      str += String.fromCharCode(...bytes.subarray(i, i+8192));
    }
    return btoa(str);
  }
  const bytes = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0));
  const id = name => prefix + 'data.' + name;
  function last() {
    try { return localStorage.getItem(prefix+'last') || ''; }
    catch { return ''; }
  }
  function deviceKey(operation, value) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('shiye-login', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('session');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error('当前设备暂时无法保持登录。'));
      request.onsuccess = () => {
        const db = request.result;
        try {
          const tx = db.transaction('session', operation==='get'?'readonly':'readwrite');
          const store = tx.objectStore('session');
          const result = operation==='put'?store.put(value,'active'):store[operation]('active');
          tx.oncomplete = () => resolve(result.result);
          tx.onabort = () => reject(tx.error);
        } catch (error) {
          reject(error);
        } finally {
          db.close();
        }
      };
    });
  }
  async function forget() {
    localStorage.removeItem(sessionId);
    await deviceKey('delete').catch(()=>{});
  }
  async function remember(enabled) {
    if(!enabled) {
      await forget();
      return true;
    }
    localStorage.removeItem(sessionId);
    try {
      const token=base64(random(16));
      await deviceKey('put',{token,name:active.name,key:active.key,cloud:active.cloud});
      localStorage.setItem(sessionId,token);
      return true;
    } catch {
      return false;
    }
  }
  async function restore() {
    try {
      const token=localStorage.getItem(sessionId);
      if(!token)return null;
      const saved=await deviceKey('get');
      if(!saved?.key || saved.token!==token || saved.name!==last())return null;
      const raw=localStorage.getItem(saved.cloud?cloudId(saved.name):id(saved.name));
      if(!raw)return null;
      const data=await unpack(raw,null,saved.key);
      if(localStorage.getItem(sessionId)!==token)return null;
      const meta=JSON.parse(raw);
      activate(saved.name,raw,data,saved.cloud,meta.revision,meta.dirty);
      if(saved.cloud)schedule(0);
      return {name:saved.name,state:data.state};
    } catch {
      return null;
    }
  }
  async function derive(pass, salt) {
    const password = await crypto.subtle.importKey('raw',encoder.encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({
      name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:bytes(salt)
    },password,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function pack(key, salt, name, data) {
    const iv = random(12);
    const sealed = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(name)},key,encoder.encode(data));
    return JSON.stringify({app:'shiye-1',name,salt,iv:base64(iv),payload:base64(new Uint8Array(sealed))});
  }
  async function unpack(raw,pass,storedKey) {
    const saved = JSON.parse(raw);
    if(saved.app!=='shiye-1'||!validName(saved.name)) throw Error('请选择拾页导出的备份文件。');
    const key=storedKey??await derive(pass,saved.salt);
    try {
      const buffer=await crypto.subtle.decrypt({
        name:'AES-GCM',iv:bytes(saved.iv),additionalData:encoder.encode(saved.name)
      },key,bytes(saved.payload));
      const state=JSON.parse(new TextDecoder().decode(buffer));
      if(!state.history || !state.sessions || !state.stars || !state.drafts)throw Error();
      return {key,state,salt:saved.salt};
    } catch { throw Error('密码不正确，或备份文件已损坏。'); }
  }
  function validName(s) {
    return typeof s==='string' && /^[\u3400-\u9fffA-Za-z0-9_-]{1,20}$/.test(s);
  }
  // Cloud identity is separate from the random salt used for encrypted backups.
  const endpoint='https://riqboeumpwdmjuchlhlx.supabase.co/rest/v1/rpc/shiye_sync';
  const publishable='sb_publishable_2sPhjK5K4MyxOYBrF5uAyA_BhMsVxqI';
  const cloudId=name=>'shiye.v2.data.'+name;
  const hex=buffer=>Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,'0')).join('');
  const copy=data=>JSON.parse(JSON.stringify(data));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const fields=['history','stars','drafts','sessions'];
  const errors={
    credentials:'账号或密码不正确。旧版账号请在原入口登录后，点「开启云同步」。',
    taken:'这个云账号已注册，请登录或换个名字。',
    slow:'操作过于频繁，请稍后再试。',
    size:'记录太大，暂时无法同步，请先导出备份。',
    network:'暂时连接不上云端，请检查网络后重试。',
    format:'同步数据有误，请先导出备份。'
  };
  function problem(code) {
    const err=Error(errors[code]||errors.network);
    err.code=code;
    return err;
  }
  async function credentials(name,pass) {
    const account=hex(await crypto.subtle.digest('SHA-256',encoder.encode('shiye.v2/'+name)));
    const password=await crypto.subtle.importKey('raw',encoder.encode(pass),'PBKDF2',false,['deriveKey']);
    const proof=await crypto.subtle.deriveKey({
      name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:encoder.encode('shiye.auth.v2/'+account)
    },password,{name:'HMAC',hash:'SHA-256',length:256},false,['sign']);
    return {account,proof};
  }
  async function request(cloud,op,revision=0,raw,closing=false) {
    const auth=hex(await crypto.subtle.sign('HMAC',cloud.proof,encoder.encode('sync/'+cloud.account)));
    const body={op,account:cloud.account,auth,revision};
    if(raw){
      const {iv,salt,payload}=JSON.parse(raw);
      if(payload.length>1450000)throw problem('size');
      body.record={iv,salt,payload};
    }
    const payload=JSON.stringify({body});
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
    let data;
    try {
      const response=await fetch(endpoint,{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},
        body:payload,signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
        keepalive:closing && payload.length<60000});
      if(!response.ok)throw Error();
      data=await response.json();
    } catch {throw problem('network');}
    finally {clearTimeout(timer);}
    if(data?.error)throw problem(data.error);
    if(!Number.isSafeInteger(data?.revision)||data.revision<1)throw problem('network');
    return data;
  }
  function envelope(name,record) {
    const {iv,salt,payload}=record;
    return JSON.stringify({app:'shiye-1',name,iv,salt,payload});
  }
  function eachField(a,b,visit) {
    for(const k of fields) {
      for(const id of new Set([...Object.keys(a[k]),...Object.keys(b[k])])) {
        if(!/^[a-zA-Z0-9_-]{1,60}$/.test(id)||['__proto__','constructor','prototype'].includes(id))continue;
        visit(k+'/'+id,a[k],b[k],id);
      }
    }
    for(const k of ['theorySize','last'])visit(k,a,b,k);
  }
  function stamp(state,old) {
    const times=state._times ||= {};
    let now=Date.now();
    eachField(state,old,(key,a,b,k)=>{
      if(!same(a[k],b[k])){
        times[key]=Math.max(now,(times[key]||0)+1);
        if(key==='sessions/'+state.last)times.last=times[key];
      }
    });
  }
  // Store per-entry change times, including removals, inside the ciphertext.
  function merged(local,remote) {
    const data=copy(local);
    const times=data._times ||= {};
    const other=remote._times||{};
    eachField(data,remote,(key,a,b,k)=>{
      const left=times[key]??(Object.hasOwn(a,k)?1:0);
      const right=other[key]??(Object.hasOwn(b,k)?1:0);
      if(right>left || (right===left && right>0)){
        if(Object.hasOwn(b,k))a[k]=copy(b[k]);
        else delete a[k];
      }
    });
    for(const [k,v] of Object.entries(other))if(Number.isSafeInteger(v)&&v>(times[k]||0))times[k]=v;
    if(!data.sessions[data.last])data.last='';
    return data;
  }
  let syncTimer, notify=()=>{};
  function status(account,text,changed=false) {
    if(account!==active)return;
    account.status=text;
    notify(text,changed);
  }
  function schedule(delay=850) {
    clearTimeout(syncTimer);
    if(active?.cloud)syncTimer=setTimeout(()=>sync(),delay);
  }
  function activate(name,raw,user,cloud=null,revision=0,dirty=false) {
    clearTimeout(syncTimer);
    active={...user,name,raw,cloud,revision,dirty,prior:copy(user.state),storage:cloud?cloudId(name):id(name),
      status:cloud?(dirty?'等待同步':'正在同步'):'仅存本机'};
    return active;
  }
  function cache(account) {
    const snapshot=JSON.stringify(account.state);
    const revision=account.revision,dirty=account.dirty;
    const persist=async()=>{
      let raw=await pack(account.key,account.salt,account.name,snapshot);
      if(account.cloud)raw=JSON.stringify({...JSON.parse(raw),revision,dirty});
      if(localStorage.getItem(account.storage)!==account.raw)
        throw Error('该账号已在其他页面更新，请重新打开本页。');
      localStorage.setItem(account.storage,raw);
      account.raw=raw;
    };
    pending=pending.then(persist,persist);
    return pending;
  }
  function save(data) {
    const a=active;
    if(!a||data!==a.state)return Promise.resolve();
    if(a.cloud){
      stamp(data,a.prior);
      a.prior=copy(data);
      a.dirty=true;
      status(a,'等待同步');
      schedule();
    }
    return cache(a);
  }
  async function transfer(a,closing) {
    for(let i=0;i<5;i++){
      let waiting;
      do {waiting=pending;await waiting;}while(pending!==waiting);
      if(a!==active)return false;
      const sent=a.raw,writing=a.dirty,prior=a.prior;
      const reply=await request(a.cloud,writing?'write':'read',a.revision,writing?sent:null,closing);
      if(a!==active)return false;
      if(reply.record){
        const remote=await unpack(envelope(a.name,reply.record),null,a.key);
        if(a!==active)return false;
        const result=a.dirty?merged(a.state,remote.state):remote.state;
        const changed=!same(a.state,result);
        a.revision=reply.revision;
        a.dirty=!same(result,remote.state);
        if(changed){
          for(const k of Object.keys(a.state))delete a.state[k];
          Object.assign(a.state,result);
          a.prior=copy(a.state);
        }
        await cache(a);
        status(a,a.dirty?'正在同步':'已同步',changed);
      }else if(writing){
        a.revision=reply.revision;
        a.dirty=a.prior!==prior;
        await cache(a);
      }
      if(!a.dirty){status(a,'已同步');return true;}
    }
    schedule(2000);
    status(a,'等待同步');
    return false;
  }
  async function sync(closing=false) {
    const a=active;
    if(!a?.cloud)return true;
    if(a.task)return a.task;
    clearTimeout(syncTimer);
    status(a,'正在同步');
    a.task=transfer(a,closing).catch(err=>{
      status(a,err.code==='network'?(a.dirty?'已存本机，联网后重试':'暂时离线'):err.message);
      if(active===a && a.dirty && err.code==='network')schedule(20000);
      return false;
    }).finally(()=>{a.task=null;});
    return a.task;
  }
  const initial=()=>({history:{},stars:{},drafts:{},sessions:{},last:'',size:5});
  function check(name,pass) {
    if(!window.crypto?.subtle)throw Error('请用支持 HTTPS 的系统浏览器打开网站。');
    if(!validName(name))throw Error('账号可用 1–20 个汉字、字母、数字、下划线或短横线。');
    if(pass.length<6)throw Error('请使用至少 6 位的本站专用密码。');
  }
  async function newCloud(name,pass,state,link=false) {
    const cloud=await credentials(name,pass);
    const salt=base64(random(16)),key=await derive(pass,salt);
    const raw=await pack(key,salt,name,JSON.stringify(state));
    try {
      const result=await request(cloud,'register',0,raw);
      return {user:{state,key,salt},cloud,revision:result.revision};
    } catch(err) {
      if(!link||err.code!=='taken')throw err;
      let existing;
      try { existing=await request(cloud,'read'); }
      catch(e) {
        if(e.code==='credentials')throw Error('这个云账号名已被使用，请换个云账号名，原进度会保留。');
        throw e;
      }
      const user=await unpack(envelope(name,existing.record),pass);
      user.state=merged(state,user.state);
      return {user,cloud,revision:existing.revision,dirty:true};
    }
  }
  async function enter(mode,name,pass,file) {
    check(name,pass);
    const cached=localStorage.getItem(cloudId(name)),local=localStorage.getItem(id(name));
    let a;
    if(mode==='signup'){
      if(cached||local)throw Error('该账号在此设备已存在，请登录或换个账号名。');
      const data=await newCloud(name,pass,initial());
      a=activate(name,null,data.user,data.cloud,data.revision);
      await cache(a);
      a.status='已同步';
    }else if(mode==='import'){
      if(local||cached)throw Error('本机已存在同名账号，请换个本机账号名导入。');
      if(!file||file.size>9000000)throw Error('请选择有效的拾页备份文件。');
      const user=await unpack(await file.text(),pass);
      if(!user.state.history||!user.state.stars)throw Error('备份内容不完整。');
      a=activate(name,null,user);
      await cache(a);
    }else if(cached){
      const user=await unpack(cached,pass),meta=JSON.parse(cached);
      a=activate(name,cached,user,await credentials(name,pass),meta.revision,meta.dirty);
      await sync();
    }else if(local && mode==='login'){
      let old;
      try {old=await unpack(local,pass);}catch{}
      if(old)a=activate(name,local,old);
    }
    if(!a){
      const cloud=await credentials(name,pass);
      const remote=await request(cloud,'read');
      const user=await unpack(envelope(name,remote.record),pass);
      a=activate(name,null,user,cloud,remote.revision);
      await cache(a);
      a.status='已同步';
    }
    localStorage.setItem(prefix+'last',name);
    return a.state;
  }
  async function promote(name,pass) {
    check(name,pass);
    await pending;
    const old=active;
    if(!old||old.cloud)throw Error('请从原本机账号开启云同步。');
    await unpack(old.raw,pass);
    const existing=localStorage.getItem(cloudId(name));
    let state=copy(old.state);
    if(existing){
      const cached=await unpack(existing,pass);
      state=merged(state,cached.state);
    }
    const linked=await newCloud(name,pass,state,true);
    if(active!==old)throw Error('登录信息已变更，请重试。');
    const keep=!!localStorage.getItem(sessionId);
    const a=activate(name,existing,linked.user,linked.cloud,linked.revision,linked.dirty);
    try {await cache(a);}catch(e){active=old;throw e;}
    localStorage.setItem(prefix+'last',name);
    const remembered=await remember(keep);
    if(a.dirty)await sync();
    else a.status='已同步';
    return {state:a.state,remembered};
  }
  function info() {
    return {cloud:!!active?.cloud,status:active?.status||'',dirty:!!active?.dirty};
  }
  function watch(fn){notify=fn;}
  async function exportFile() {
    await pending;
    const file=new Blob([envelope(active.name,JSON.parse(active.raw))],{type:'application/json'});
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.download='拾页-'+active.name+'-'+new Date().toISOString().slice(0,10)+'.json';
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function logout() {
    clearTimeout(syncTimer);
    await forget();
    await pending.catch(()=>{});
    active=null;
  }
  return {last,enter,remember,restore,save,exportFile,logout,promote,info,sync,watch};
})();
