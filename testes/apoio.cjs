// Abre o app num navegador de teste, com o banco falso no lugar do Firebase
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');const fs=require('fs'),path=require('path');
const B='http://localhost:8090/';const FM=fs.readFileSync(__dirname+'/banco-falso.js','utf8'),JZ='';
const erros=[];let br;
const api=async(a,d)=>(await fetch(B+'__/'+a,{method:'POST',body:JSON.stringify(d||{})})).json();
const FT='';
async function abrir(quem,o={}){ br=br||await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox']});
 const cx=await br.newContext(Object.assign({viewport:{width:1360,height:820},locale:'pt-BR',timezoneId:'America/Sao_Paulo',acceptDownloads:true,serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']},o.cx||{}));
 cx.setDefaultTimeout(6000);
 await cx.route(/^https?:\/\/(?!localhost)/,async r=>{const u=r.request().url();
  if(o.semFirebase&&/firebasejs/.test(u))return r.abort();
  if(/jszip/.test(u))return r.fulfill({contentType:'text/javascript',body:JZ}); if(/firebase-app/.test(u))return r.fulfill({contentType:'text/javascript',body:FM}); if(/firebasejs/.test(u))return r.fulfill({contentType:'text/javascript',body:''});
  if(/fonts\.googleapis/.test(u))return r.fulfill({contentType:'text/css',body:FT});
  let m;if(m=/documents\/telao\/([^?]+)/.exec(u)){const x=await fetch(B+'rest/telao/'+m[1]);return r.fulfill({status:x.status,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:await x.text()});}
  if(/documents:commit/.test(u)){if(r.request().method()==='OPTIONS')return r.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});const h=r.request().headers().authorization||'';const x=await fetch(B+'rest/commit',{method:'POST',headers:{'x-uid':h.replace('Bearer tok-','')},body:r.request().postData()});return r.fulfill({status:x.status,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:await x.text()});}
  if(m=/liturgia\.up\.railway\.app\/v3\/(\d\d)-(\d\d)-(\d{4})/.exec(u)){ if(o.semLiturgia)return r.fulfill({status:503,body:''});const nm=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
   return r.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify({data:`${m[1]}/${m[2]}/${m[3]}`,celebracoes:[{liturgia:'Liturgia do dia',principal:true,leituras:[{tipo:'salmo',opcoes:[{referencia:'Sl 99',refrao:`Refrão de teste do dia ${+m[1]} de ${nm[+m[2]-1]}`,texto:'— Primeira linha de teste, * segunda linha de teste.\n— Outra estrofe de teste, * fim da estrofe.'}]},{tipo:'aclamacao',opcoes:[{texto:'Versículo de teste para a aclamação deste dia.'}]}]}]})});}
  erros.push({quem,tipo:'rede-bloqueada',u:u.slice(0,120)});return r.abort();});
 if(quem&&quem!=='visitante')await cx.addInitScript(q=>{if(!localStorage.getItem('__mockuser')&&!sessionStorage.getItem('__saiu'))localStorage.setItem('__mockuser',JSON.stringify({uid:'u-'+q,email:q+'@teste.br',displayName:q}));},quem);
 if(!o.boasVindas)await cx.addInitScript(()=>{localStorage.setItem('slidesmissa1:boasVindasVisto','1');});
 if(o.data)await cx.clock.install({time:new Date(o.data)});
 const pg=await cx.newPage(); vigiar(pg,quem); cx.on('page',p=>{if(p!==pg)vigiar(p,quem+'/janela')}); await pg.goto(B+(o.hash||'')); await pg.waitForTimeout(900);
 if(!o.boasVindas){const f=pg.locator('#janelas button',{hasText:/Agora não|Fechar|Pular|Começar a usar|Depois/i}).first(); if(await f.count().catch(()=>0))await f.click().catch(()=>{});}
 pg.shot=(n,x)=>pg.screenshot(Object.assign({path:__dirname+'/shots/'+n+'.png'},x||{})); pg.avisos=()=>pg.locator('#avisos').innerText().catch(()=>''); pg.jan=()=>pg.locator('#janelas').innerText().catch(()=>'');
 return pg; }
function vigiar(p,q){p.on('pageerror',e=>erros.push({quem:q,tipo:'pageerror',m:e.message,s:(e.stack||'').split('\n').slice(1,4).join(' | ')}));p.on('console',m=>{if(m.type()==='error')erros.push({quem:q,tipo:'console',m:m.text().slice(0,300)})});p.on('dialog',d=>{erros.push({quem:q,tipo:'dialog',m:d.message()});d.accept().catch(()=>{});});}
const fim=async()=>{if(br)await br.close();const u={};erros.forEach(e=>{const k=e.quem+'|'+e.tipo+'|'+(e.m||e.u)+'|'+(e.s||'');u[k]=(u[k]||0)+1});console.log('--- ERROS',Object.keys(u).length);Object.entries(u).slice(0,30).forEach(x=>console.log(x[1]+'x',x[0]));};
async function passo(n,f){try{const r=await f();console.log('OK  ',n,r===undefined?'':typeof r==='string'?r.replace(/\s*\n\s*/g,' ⏎ ').slice(0,900):JSON.stringify(r).slice(0,900));return r;}catch(e){console.log('FALHA',n,String(e.message).split('\n').slice(0,3).join(' ').slice(0,300));}}
module.exports={abrir,api,erros,fim,passo,B};
