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
      await deviceKey('put',{token,name:active.name,key:active.key});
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
      const raw=localStorage.getItem(id(saved.name));
      if(!raw)return null;
      const data=await unpack(raw,null,saved.key);
      if(localStorage.getItem(sessionId)!==token)return null;
      active={key:data.key,salt:data.salt,name:saved.name,raw};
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
      return {key,state,salt:saved.salt};
    } catch { throw Error('密码不正确，或备份文件已损坏。'); }
  }
  function validName(s) {
    return typeof s==='string' && /^[\u3400-\u9fffA-Za-z0-9_-]{1,20}$/.test(s);
  }
  function save(data) {
    const account=active;
    const snapshot=JSON.stringify(data);
    const persist=async()=>{
      const raw=await pack(account.key,account.salt,account.name,snapshot);
      if(localStorage.getItem(id(account.name))!==account.raw) {
        throw Error('该账号的记录已在其他页面更新，请重新登录后继续。');
      }
      localStorage.setItem(id(account.name),raw);
      account.raw=raw;
    };
    pending=pending.then(persist,persist);
    return pending;
  }
  async function enter(mode,name,pass,file) {
    if(!window.crypto?.subtle) throw Error('请使用系统浏览器打开 HTTPS 网址。');
    if(!validName(name)) throw Error('账号可用 1–20 个汉字、字母、数字、下划线或短横线。');
    if(pass.length<6) throw Error('请设置至少 6 位的本站专用密码。');
    const raw=localStorage.getItem(id(name));
    if(mode!=='login' && raw) throw Error('这个账号在本机已存在，请登录或换个账号名。');
    let user;
    if(mode==='login') {
      if(!raw) throw Error('这里还没有该账号。请在原浏览器登录，或导入原来的备份。');
      user=await unpack(raw,pass);
    } else if(mode==='import') {
      if(!file || file.size>9000000) throw Error('请选择有效的拾页备份文件。');
      user=await unpack(await file.text(),pass);
      if(!user.state.history || !user.state.stars) throw Error('备份内容不完整。');
    } else {
      const salt=base64(random(16));
      user={key:await derive(pass,salt),salt,state:{history:{},stars:{},drafts:{},sessions:{},last:'',size:5}};
    }
    active={key:user.key,salt:user.salt,name,raw};
    if(mode!=='login') await save(user.state);
    localStorage.setItem(prefix+'last',name);
    return user.state;
  }
  async function exportFile() {
    await pending;
    const file=new Blob([active.raw],{type:'application/json'});
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.download='拾页-'+active.name+'-'+new Date().toISOString().slice(0,10)+'.json';
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function logout() {
    await forget();
    await pending.catch(()=>{});
    active=null;
  }
  return {last,enter,remember,restore,save,exportFile,logout};
})();
