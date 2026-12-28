// Banco falso com as regras de firestore.rules portadas à mão
const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const APP=path.join(__dirname,'..'), PORT=+process.argv[2]||8090;
let DB={},LOG=[],REGRAS_ANTIGAS=false,LENTO=0;
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const g=(o,k,d)=>o&&k in o?o[k]:d;
function rules(uid,col,id,op,ant,novo){ // op: read create update delete
  const u=uid&&DB['usuarios/'+uid]; const aprov=!!(u&&u.ativo===true&&u.papel!=='pendente'),coord=aprov&&['coordenador','admin'].includes(u.papel),adm=aprov&&u.papel==='admin';
  const keysOnly=(o,ks)=>Object.keys(o).every(k=>ks.includes(k));
  switch(col){
    case 'usuarios': if(op==='read')return !!uid&&(uid===id||adm); if(op==='create')return !!uid&&uid===id&&novo.papel==='pendente'&&novo.ativo===false;
      if(op==='update'){const af=new Set([...Object.keys(ant),...Object.keys(novo)].filter(k=>JSON.stringify(ant[k])!==JSON.stringify(novo[k])));return adm||(uid===id&&[...af].every(k=>['prefs','atualizado'].includes(k)));} return adm;
    case 'itens': if(op==='read')return true; if(op==='create')return aprov&&(g(novo,'oficial',false)===false||coord); if(op==='update')return coord||(aprov&&g(ant,'oficial',false)===false&&g(novo,'oficial',false)===false); return coord||(aprov&&g(ant,'oficial',false)===false);
    case 'missas': { if(op==='read')return true; if(op==='create')return aprov&&novo.criadoPor===uid;
      if(op==='update'){const gr=g(ant,'grupo','')&&DB['grupos/'+ant.grupo];const ab=gr&&gr.editaJunto===true&&uid in (gr.membros||{});return coord||(aprov&&ant.criadoPor===uid)||(aprov&&ab&&g(novo,'criadoPor','')===g(ant,'criadoPor','')&&g(novo,'grupo','')===g(ant,'grupo','')&&g(novo,'apagado',false)===false);}
      return coord||(aprov&&ant.criadoPor===uid);}
    case 'grupos': case 'escala': if(REGRAS_ANTIGAS)return false; return op==='read'?aprov:coord;
    case 'escala_publica': if(REGRAS_ANTIGAS)return false; return op==='read'||coord;
    case 'trocas': { if(REGRAS_ANTIGAS)return false; if(op==='read')return aprov; if(op==='delete')return coord||(aprov&&ant.uid===uid); const gr=DB['grupos/'+novo.grupo]; return aprov&&novo.uid===uid&&id===novo.linha+'_'+uid&&keysOnly(novo,['linha','data','hora','grupo','uid','nome','texto','criado'])&&novo.texto.length<=200&&novo.nome.length<=80&&!!gr&&uid in (gr.membros||{}); }
    case 'imagens': return op==='read'||aprov;
    case 'config': if(id==='geral')return op==='read'||coord; if(id==='seguranca')return coord; return false;
    case 'telao': { if(op==='read')return true; const ks=['codigoPareamento','telaOnlineEm','ativo'];
      const hb=ant&&ant.heartbeat, ms=hb==null?null:(hb.__ts||hb), exp=!ant||hb==null||Date.now()-ms>60000;
      if(op==='create')return aprov||(keysOnly(novo,ks)&&novo.ativo===false);
      if(op==='update')return adm||(aprov&&(g(ant,'ativo',false)===false||g(ant,'operadorUid','')===uid||exp))||((g(ant,'ativo',false)===false||exp)&&keysOnly(novo,ks)&&novo.ativo===false); return coord;}
  } return false; }
function resolve(v){ if(Array.isArray(v))return v.map(resolve); if(v&&typeof v==='object'){ if(v.__srv)return {__ts:Date.now()}; const o={};for(const k in v)o[k]=resolve(v[k]);return o;} return v; }
function valida(v,emArr){ if(Array.isArray(v)){ if(emArr)throw 'nested-array'; v.forEach(x=>valida(x,true)); } else if(v&&typeof v==='object')Object.keys(v).forEach(k=>{ if(!k||/^__.*__$/.test(k))throw 'campo-invalido:'+k; valida(v[k],false);}); }
function merge(a,b){const o={...a};for(const k in b){if(b[k]&&b[k].__del){delete o[k];continue;}o[k]=(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&!b[k].__ts&&o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k]))?merge(o[k],b[k]):b[k];}return o;}
const socks=new Set();
function mudou(c){const s=JSON.stringify({c});socks.forEach(w=>{try{w.send(s)}catch(e){}});}
function escrever(uid,ws){ const plano=[],tmp={}; for(const w of ws){const [col,id]=w.p.split('/');const ant=tmp[w.p]!==undefined?tmp[w.p]:(DB[w.p]||null);let novo=null,op='delete';
    if(w.op!=='delete'){ const d=resolve(w.d); try{valida(d)}catch(e){LOG.push({t:Date.now(),erro:'invalid-argument',det:String(e),p:w.p,uid});return 'invalid-argument';} if(JSON.stringify(d).length>1048576){LOG.push({t:Date.now(),erro:'doc>1MB',p:w.p});return 'invalid-argument';} if(w.op==='update'&&!ant)return 'not-found'; novo=(w.merge||w.op==='update')&&ant?merge(ant,d):d; op=ant?'update':'create'; }
    if(!ant&&op==='delete')continue;
    if(!rules(uid,col,id,op,ant,novo)){LOG.push({t:Date.now(),erro:'permission-denied',op,p:w.p,uid});return 'permission-denied';} tmp[w.p]=novo;plano.push([w.p,novo,op]);}
  const cs=new Set(); plano.forEach(([p,n,op])=>{ if(n===null)delete DB[p]; else DB[p]=n; cs.add(p.split('/')[0]); LOG.push({t:Date.now(),op,p,uid,bytes:n?JSON.stringify(n).length:0});}); cs.forEach(mudou); return null; }
function toRest(v){ if(v===null||v===undefined)return{nullValue:null}; if(typeof v==='string')return{stringValue:v}; if(typeof v==='boolean')return{booleanValue:v}; if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}; if(Array.isArray(v))return{arrayValue:{values:v.map(toRest)}}; if(v.__ts)return{timestampValue:new Date(v.__ts).toISOString()}; const f={};for(const k in v)f[k]=toRest(v[k]);return{mapValue:{fields:f}}; }
const srv=http.createServer((q,r)=>{ const u=new URL(q.url,'http://x'); let b='';q.on('data',c=>b+=c);q.on('end',()=>{ const J=(c,o)=>{r.writeHead(c,{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'*'});r.end(JSON.stringify(o));};
  if(q.method==='OPTIONS')return J(200,{});
  if(u.pathname.startsWith('/__/')){ const d=b?JSON.parse(b):{}; const a=u.pathname.slice(4);
    if(a==='get'){const[c,i]=d.p.split('/');if(!rules(d.uid,c,i,'read'))return J(200,{erro:'permission-denied'});LOG.push({t:Date.now(),op:'read',p:d.p,uid:d.uid});return J(200,{d:DB[d.p]||null});}
    if(a==='list'){if(!(d.c==='usuarios'?rules(d.uid,d.c,'*','read'):rules(d.uid,d.c,'*','read')))return J(200,{erro:'permission-denied'});const o=Object.keys(DB).filter(k=>k.startsWith(d.c+'/')).sort().map(k=>[k.split('/')[1],DB[k]]).filter(x=>{if(!d.f)return true;const a=x[1][d.f];if(a===undefined||typeof a!==typeof d.v)return false;return d.op==='>='?a>=d.v:d.op==='<'?a<d.v:d.op==='=='?a===d.v:a>d.v;});LOG.push({t:Date.now(),op:'list',p:d.c,n:o.length,uid:d.uid});return J(200,{l:o});}
    if(a==='write')return J(200,{erro:escrever(d.uid,d.ws)});
    if(a==='seed'){DB=d.db;LOG=[];Object.keys(DB).map(k=>k.split('/')[0]).filter((x,i,s)=>s.indexOf(x)===i).forEach(mudou);return J(200,{ok:1});}
    if(a==='put'){Object.assign(DB,d.db);new Set(Object.keys(d.db).map(k=>k.split('/')[0])).forEach(mudou);return J(200,{ok:1});}
    if(a==='dump')return J(200,DB); if(a==='log'){const l=LOG;if(d.limpa)LOG=[];return J(200,l);} if(a==='lento'){LENTO=d.v||0;return J(200,{});} if(a==='antigas'){REGRAS_ANTIGAS=!!d.v;return J(200,{});} }
  const m=/^\/rest\/telao\/([^/]+)$/.exec(u.pathname); if(m){const d=DB['telao/'+m[1]];LOG.push({t:Date.now(),op:'read-rest',p:'telao/'+m[1]});if(!d)return J(404,{});const f={};for(const k in d)f[k]=toRest(d[k]);return J(200,{fields:f});}
  if(u.pathname==='/rest/commit'){const w=JSON.parse(b).writes[0];const f={};for(const k in w.update.fields){const v=w.update.fields[k];f[k]='booleanValue'in v?v.booleanValue:v.stringValue;}f.telaOnlineEm={__srv:1};const e=escrever(q.headers['x-uid']||'',[{op:'set',p:'telao/'+w.update.name.split('/').pop(),d:f}]);return e?J(403,{error:{message:e}}):J(200,{});}
  if(LENTO===-1)return q.socket.destroy(); if(LENTO){LOG.push({op:'arq',p:u.pathname});setTimeout(()=>arq(u,r),LENTO);}else arq(u,r); }); });
function arq(u,r){  let f=path.join(APP,decodeURIComponent(u.pathname));if(u.pathname.endsWith('/'))f+='index.html'; if(!f.startsWith(APP)||!fs.existsSync(f)){r.writeHead(404);return r.end();}
  r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(r); }
new WebSocketServer({server:srv,path:'/__ws'}).on('connection',w=>{socks.add(w);w.on('close',()=>socks.delete(w));});
srv.listen(PORT,()=>console.log('ok '+PORT));
