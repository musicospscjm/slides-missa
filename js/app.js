/* Slides da Missa — tela e armazenamento. A lógica dos slides fica em MissaCore (core.js). */
(function () {
  'use strict';
  const C = window.MissaCore;
  C.definirLarguras(window.MISSA_LARGURAS);
  const MODELO = window.MISSA_MODELO;

  /* ───────────── utilidades de tela ───────────── */
  function acrescenta(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { acrescenta(el, x); }); return; }
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  /** cria um elemento: h('button', {class:'x', onclick:f}, 'texto', filho…) — texto sempre como texto, nunca HTML */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      const v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') el[k] = !!v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (let i = 2; i < arguments.length; i++) acrescenta(el, arguments[i]);
    return el;
  }
  const $ = function (sel, raiz) { return (raiz || document).querySelector(sel); };
  function limpa(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function espera(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function adia(fn, ms) { let t; const f = function () { const a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; f.agora = function () { clearTimeout(t); fn(); }; f.cancela = function () { clearTimeout(t); }; return f; }
  function novoId(pref) { return pref + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function hojeISO() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dataBR(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function dataCurta(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + (m[1] !== String(new Date().getFullYear()) ? '/' + m[1].slice(2) : '') : ''; }
  const compara = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }).compare;
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  function aviso(texto, tipo) {
    const caixa = $('#avisos');
    const el = h('div', { class: 'aviso' + (tipo ? ' ' + tipo : ''), role: 'status' }, texto);
    caixa.appendChild(el);
    setTimeout(function () { el.classList.add('some'); setTimeout(function () { el.remove(); }, 400); }, tipo === 'erro' ? 7000 : 3800);
  }

  /* janela (modal) simples: o conteúdo é um elemento; fecha com Esc, clique fora ou o botão */
  let janelaAtual = null;
  function abrirJanela(titulo, conteudo, opcoes) {
    fecharJanela();
    opcoes = opcoes || {};
    const quemTinhaFoco = document.activeElement;
    const fechar = function () { fecharJanela(); if (opcoes.aoFechar) opcoes.aoFechar(); };
    const caixa = h('div', { class: 'janela' + (opcoes.extra ? ' extra' : (opcoes.larga ? ' larga' : '')), role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      h('div', { class: 'janela-cab' }, h('h2', null, titulo), h('button', { class: 'bt quieto fechar', type: 'button', 'aria-label': 'Fechar', onclick: fechar }, '×')),
      h('div', { class: 'janela-corpo' }, conteudo));
    const fundo = h('div', { class: 'janela-fundo', onmousedown: function (e) { if (e.target === fundo) fechar(); } }, caixa);
    const tecla = function (e) { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('keydown', tecla, true);
    $('#janelas').appendChild(fundo);
    janelaAtual = { fundo: fundo, tecla: tecla, foco: quemTinhaFoco };
    const alvo = caixa.querySelector('[data-foco]') || caixa.querySelector('input,textarea,select,button.primario') || caixa.querySelector('button');
    if (alvo) setTimeout(function () { alvo.focus(); }, 30);
    return caixa;
  }
  function fecharJanela() {
    if (!janelaAtual) return;
    document.removeEventListener('keydown', janelaAtual.tecla, true);
    janelaAtual.fundo.remove();
    const f = janelaAtual.foco; janelaAtual = null;
    if (f && f.focus && document.contains(f)) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  }
  /** pergunta de confirmação (o navegador não mostra confirm() aqui dentro) */
  function confirmar(titulo, texto, rotuloSim, perigo) {
    return new Promise(function (resolve) {
      let respondeu = false;
      const fim = function (v) { if (respondeu) return; respondeu = true; fecharJanela(); resolve(v); };
      abrirJanela(titulo, h('div', { class: 'confirma' },
        h('p', null, texto),
        h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt', type: 'button', onclick: function () { fim(false); } }, 'Cancelar'),
          h('button', { class: 'bt ' + (perigo ? 'perigo' : 'primario'), type: 'button', 'data-foco': true, onclick: function () { fim(true); } }, rotuloSim || 'Confirmar'))),
        { aoFechar: function () { if (!respondeu) { respondeu = true; resolve(false); } } });
    });
  }

  /* ───────────── dados: Firebase Firestore (compartilhado), nuvem (Claude) ou local ───────────── */
  const CHAVE = 'slidesmissa1:';
  const PIN_COORD_PADRAO_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4'; // sha256('1234')

  /** SHA-256 puro em JS (funciona em HTTPS, HTTP e arquivo local file://) */
  function sha256Hex(str) {
    const utf8 = unescape(encodeURIComponent(String(str == null ? '' : str)));
    const bytes = [];
    for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255, (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const rrot = function (x, n) { return (x >>> n) | (x << (32 - n)); };
    const W = new Array(64);
    for (let o = 0; o < bytes.length; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = ((bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3]) >>> 0;
      for (let i = 16; i < 64; i++) {
        const s0 = rrot(W[i - 15], 7) ^ rrot(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rrot(W[i - 2], 17) ^ rrot(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h0 = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h0 + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h0 = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h0) >>> 0;
    }
    return H.map(function (v) { return ('00000000' + v.toString(16)).slice(-8); }).join('');
  }
  function hashPin(p) { return sha256Hex(String(p || '').trim()); }

  const Dados = {
    modo: 'carregando', somenteLeitura: false, desatualizado: false,
    itens: new Map(), missas: new Map(), lixeiraItens: new Map(), lixeiraMissas: new Map(),
    usuarios: new Map(), config: null,
    db: null, fb: null, auth: null, usuario: null, perfil: null,
    _unsubPerfil: null, _unsubUsuarios: null,
    downloads: null, _img: new Map(), _ouvintes: [],
    _coordPinHash: PIN_COORD_PADRAO_HASH, _segExiste: false,
    ouvir: function (fn) { this._ouvintes.push(fn); },
    _avisa: function (tipo) { this._ouvintes.forEach(function (fn) { try { fn(tipo); } catch (e) { console.error(e); } }); }
  };
  function lerLocal(nome, padrao) { try { const v = localStorage.getItem(CHAVE + nome); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } }
  function gravarLocal(nome, v) { try { localStorage.setItem(CHAVE + nome, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function lerSessao(nome, padrao) { try { const v = sessionStorage.getItem(CHAVE + nome); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } }
  function gravarSessao(nome, v) { try { if (v == null) sessionStorage.removeItem(CHAVE + nome); else sessionStorage.setItem(CHAVE + nome, JSON.stringify(v)); } catch (e) { /* ok */ } }
  function mapaParaObj(m) { const o = {}; m.forEach(function (v, k) { o[k] = v; }); return o; }

  /** extrai os campos do firebaseConfig mesmo quando colado direto do console do Firebase */
  function parseFirebaseConfigTexto(txt) {
    const s = String(txt || '').trim();
    if (!s) return null;
    try {
      const j = JSON.parse(s);
      if (j && j.apiKey && j.projectId) return j;
    } catch (e) { /* segue para regex */ }
    const campos = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
    const out = {};
    campos.forEach(function (k) {
      const m = new RegExp('["\']?' + k + '["\']?\\s*:\\s*["\']([^"\']+)["\']').exec(s);
      if (m) out[k] = m[1].trim();
    });
    return (out.apiKey && out.projectId) ? out : null;
  }

  function obterCredenciaisFirebase() {
    const emb = window.MISSA_FIREBASE || {};
    if (String(emb.apiKey || '').trim() && String(emb.projectId || '').trim()) {
      return Object.assign({}, emb, { origem: 'html' });
    }
    const loc = lerLocal('firebase', null);
    if (loc && String(loc.apiKey || '').trim() && String(loc.projectId || '').trim()) {
      return Object.assign({}, loc, { origem: 'local' });
    }
    return null;
  }

  function mensagemErro(e) {
    const c = e && (e.code || e.message);
    if (c === 'PIN_COORD_NECESSARIO') return 'Ação restrita ao Coordenador. Clique em "Coordenador" no topo e digite o PIN.';
    if (c === 'PIN_MISSA_NECESSARIO') return 'Esta missa está protegida por PIN. Destrave com o PIN ou clique em "Duplicar para mim".';
    if (c === 'CONFLITO_VERSAO') return 'Outro aparelho alterou esta missa há pouco.';
    if (c === 'PIN_CURTO') return 'O PIN precisa ter pelo menos 4 dígitos ou caracteres.';
    if (c === 'permission-denied') return 'Sem permissão no Firestore. Confira as Regras (Rules) do Firestore no painel do Firebase.';
    if (c === 'quota_exceeded') return 'O banco está cheio. Apague itens antigos para guardar novos.';
    if (c === 'invalid_argument') return 'Não foi possível salvar. Nesta página você só tem permissão para ver.';
    if (c === 'resource_exhausted' || c === 'resource-exhausted') return 'Muitas gravações seguidas. Espere alguns segundos e tente de novo.';
    if (c === 'revoked' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed') return 'O acesso ao banco foi interrompido. Recarregue a página.';
    return 'Não foi possível salvar agora. Confira a conexão e tente de novo.';
  }

  async function gravarDoc(caminho, dados, apagar) {
    if (Dados.modo !== 'nuvem') return;
    const ref = Dados.db.doc(caminho);
    const tenta = function () { return apagar ? ref.delete() : ref.set(dados); };
    try { await tenta(); }
    catch (e) {
      if (e && (e.code === 'unavailable' || e.code === 'resource_exhausted')) { await espera(e.code === 'unavailable' ? 700 + Math.random() * 600 : 2200); await tenta(); }
      else { if (e && e.code === 'invalid_argument' && !apagar && JSON.stringify(dados).length < 200000 && !Dados.somenteLeitura) { Dados.somenteLeitura = true; setTimeout(mostrarAba, 0); } throw e; }
    }
  }
  function semId(o) { const c = Object.assign({}, o); delete c.id; return c; }

  Dados.sincronizar = async function (interativo) {
    if (Dados.modo !== 'firebase') return false;
    if (!Dados.fb) {
      if (interativo) location.reload();
      return false;
    }
    try {
      const reqs = [
        Dados.fb.collection('itens').get(),
        Dados.fb.collection('missas').get(),
        Dados.fb.doc('config/geral').get()
      ];
      if (Dados.usuario) reqs.push(Dados.fb.doc('config/seguranca').get().catch(function () { return null; }));
      const r = await Promise.all(reqs);
      aplicarSnapItensFb(r[0]);
      aplicarSnapMissasFb(r[1]);
      if (r[2].exists) { Dados.config = JSON.parse(JSON.stringify(r[2].data())); gravarLocal('cache_config', Dados.config); Dados._avisa('config'); }
      if (r[3] && r[3].exists && r[3].data().coordPinHash) { Dados._coordPinHash = r[3].data().coordPinHash; Dados._segExiste = true; }
      if (Dados.desatualizado) { Dados.desatualizado = false; Dados._avisa('estado'); }
      return true;
    } catch (e) {
      console.error('sync firebase', e);
      return false;
    }
  };

  function aplicarSnapItensFb(snap) {
    const ativos = new Map(), lixo = new Map();
    snap.docs.forEach(function (d) {
      const obj = Object.assign({ id: d.id }, d.data());
      obj.oficial = !!obj.oficial;
      if (obj.apagado) lixo.set(d.id, obj); else ativos.set(d.id, obj);
    });
    Dados.itens = ativos; Dados.lixeiraItens = lixo;
    gravarLocal('cache_itens', mapaParaObj(ativos));
    Dados._avisa('itens');
  }
  function aplicarSnapMissasFb(snap) {
    const ativas = new Map(), lixo = new Map();
    snap.docs.forEach(function (d) {
      const obj = Object.assign({ id: d.id }, d.data());
      obj.temPin = !!(obj.temPin && obj.pinHash);
      if (obj.apagado) lixo.set(d.id, obj); else ativas.set(d.id, obj);
    });
    Dados.missas = ativas; Dados.lixeiraMissas = lixo;
    gravarLocal('cache_missas', mapaParaObj(ativas));
    Dados._avisa('missas');
  }

  Dados.verificarCoord = async function (pin) {
    if (Dados.modo !== 'firebase') return true;
    const p = String(pin || '').trim();
    if (!p) return false;
    try {
      const s = await Dados.fb.doc('config/seguranca').get();
      if (s.exists && s.data().coordPinHash) {
        Dados._coordPinHash = s.data().coordPinHash;
        Dados._segExiste = true;
      }
    } catch (e) { /* usa o hash atual em memória */ }
    const ok = hashPin(p) === (Dados._coordPinHash || PIN_COORD_PADRAO_HASH);
    if (ok && !Dados._segExiste) {
      Dados.fb.doc('config/seguranca').set({ coordPinHash: Dados._coordPinHash, atualizado: Date.now() }).catch(function () {});
    }
    return ok;
  };
  Dados.trocarPinCoord = async function (pinAtual, pinNovo) {
    if (Dados.modo !== 'firebase') return true;
    if (!(await Dados.verificarCoord(pinAtual))) { const err = new Error('PIN_COORD_NECESSARIO'); err.code = 'PIN_COORD_NECESSARIO'; throw err; }
    const novo = String(pinNovo || '').trim();
    if (novo.length < 4) { const err = new Error('PIN_CURTO'); err.code = 'PIN_CURTO'; throw err; }
    const hNovo = hashPin(novo);
    await Dados.fb.doc('config/seguranca').set({ coordPinHash: hNovo, atualizado: Date.now() });
    Dados._coordPinHash = hNovo; Dados._segExiste = true;
    return true;
  };
  Dados.verificarPinMissa = async function (id, pin) {
    if (Dados.modo !== 'firebase') return true;
    const p = String(pin || '').trim();
    if (!p) return false;
    if (await Dados.verificarCoord(p)) return true;
    let m = Dados.missas.get(id);
    if (!m || !m.pinHash) {
      const s = await Dados.fb.doc('missas/' + id).get();
      if (s.exists) m = s.data();
    }
    return !!(m && m.pinHash && m.pinHash === hashPin(p));
  };

  Dados.salvarItem = async function (item) {
    const it = Object.assign({}, item, { apagado: false, atualizado: Date.now() });
    if (!it.criado) it.criado = it.atualizado;
    const autorUid = Dados.usuario ? Dados.usuario.uid : '';
    const autorNome = nomeUsuarioAtual();
    if (Dados.modo === 'firebase') {
      const ant = Dados.itens.get(it.id);
      const coord = ehCoordenador();
      if (ant && ant.oficial && !coord) { const err = new Error('PIN_COORD_NECESSARIO'); err.code = 'PIN_COORD_NECESSARIO'; throw err; }
      it.oficial = coord ? !!it.oficial : (ant ? !!ant.oficial : false);
      if (ant && ant.criadoPor) { it.criadoPor = ant.criadoPor; it.criadoPorNome = ant.criadoPorNome || ''; }
      else if (autorUid) { it.criadoPor = autorUid; it.criadoPorNome = autorNome; }
      if (autorUid) it.editadoPor = autorUid;
      if (autorNome) it.editadoPorNome = autorNome;
      await Dados.fb.doc('itens/' + it.id).set(semId(it));
      Dados.itens.set(it.id, it);
      Dados.lixeiraItens.delete(it.id);
      Dados._avisa('itens');
    } else if (Dados.modo === 'nuvem') {
      await gravarDoc('itens/' + it.id, semId(it));
    } else {
      Dados.itens.set(it.id, it); gravarLocal('itens', mapaParaObj(Dados.itens)); Dados._avisa('itens');
    }
    return it;
  };
  Dados.apagarItem = async function (id) {
    if (Dados.modo === 'firebase') {
      const ant = Dados.itens.get(id);
      if (ant && ant.oficial && !ehCoordenador()) { const err = new Error('PIN_COORD_NECESSARIO'); err.code = 'PIN_COORD_NECESSARIO'; throw err; }
      const ts = Date.now();
      await Dados.fb.doc('itens/' + id).set({ apagado: true, atualizado: ts, editadoPorNome: nomeUsuarioAtual() || '' }, { merge: true });
      if (ant) { ant.apagado = true; ant.atualizado = ts; Dados.lixeiraItens.set(id, ant); }
      Dados.itens.delete(id);
      Dados._avisa('itens');
    } else if (Dados.modo === 'nuvem') {
      await gravarDoc('itens/' + id, null, true);
    } else {
      Dados.itens.delete(id); gravarLocal('itens', mapaParaObj(Dados.itens)); Dados._avisa('itens');
    }
  };
  Dados.restaurarItem = async function (id) {
    if (Dados.modo !== 'firebase') return;
    if (!ehCoordenador()) { const err = new Error('PIN_COORD_NECESSARIO'); err.code = 'PIN_COORD_NECESSARIO'; throw err; }
    const ts = Date.now();
    await Dados.fb.doc('itens/' + id).set({ apagado: false, atualizado: ts }, { merge: true });
    const ant = Dados.lixeiraItens.get(id);
    if (ant) { ant.apagado = false; ant.atualizado = ts; Dados.itens.set(id, ant); }
    Dados.lixeiraItens.delete(id);
    Dados._avisa('itens');
  };
  Dados.salvarMissa = async function (m, opt) {
    opt = opt || {};
    const agora = Date.now();
    const c = Object.assign({}, m, { apagado: false, atualizado: agora });
    if (Dados.modo === 'firebase') {
      const ref = Dados.fb.doc('missas/' + c.id);
      const pinAtual = opt.pinMissa || (S.pinsMissa && S.pinsMissa[c.id]) || '';
      const coord = ehCoordenador();
      const autorUid = Dados.usuario ? Dados.usuario.uid : '';
      const autorNome = nomeUsuarioAtual();
      const esperado = opt.forcar ? null : (opt.esperadoEm != null ? opt.esperadoEm : (m.atualizado || null));
      let salvoFinal = null;
      await Dados.fb.runTransaction(async function (tx) {
        const snap = await tx.get(ref);
        const ant = snap.exists ? snap.data() : null;
        if (ant && esperado && (ant.atualizado || 0) > esperado) {
          const err = new Error('CONFLITO_VERSAO'); err.code = 'CONFLITO_VERSAO'; throw err;
        }
        if (ant && ant.temPin && ant.pinHash && !coord) {
          if (!pinAtual || hashPin(pinAtual) !== ant.pinHash) {
            const err = new Error('PIN_MISSA_NECESSARIO'); err.code = 'PIN_MISSA_NECESSARIO'; throw err;
          }
        }
        let temPin = ant ? !!(ant.temPin && ant.pinHash) : false;
        let pinHash = ant ? (ant.pinHash || '') : '';
        if (opt.removerPin) {
          temPin = false; pinHash = '';
        } else if (opt.novoPin) {
          const np = String(opt.novoPin).trim();
          if (np.length < 4) { const err = new Error('PIN_CURTO'); err.code = 'PIN_CURTO'; throw err; }
          temPin = true; pinHash = hashPin(np);
        }
        const payload = semId(c);
        payload.temPin = temPin;
        payload.pinHash = pinHash;
        payload.apagado = false;
        payload.atualizado = agora;
        if (ant && ant.criadoPor) { payload.criadoPor = ant.criadoPor; payload.criadoPorNome = ant.criadoPorNome || ''; }
        else if (autorUid) { payload.criadoPor = autorUid; payload.criadoPorNome = autorNome; }
        if (autorUid) payload.editadoPor = autorUid;
        if (autorNome) payload.editadoPorNome = autorNome;
        tx.set(ref, payload);
        salvoFinal = Object.assign({ id: c.id }, payload);
      });
      Dados.missas.set(c.id, salvoFinal);
      Dados.lixeiraMissas.delete(c.id);
      Dados._avisa('missas');
      return salvoFinal;
    } else if (Dados.modo === 'nuvem') {
      await gravarDoc('missas/' + c.id, semId(c));
    } else {
      Dados.missas.set(c.id, c); gravarLocal('missas', mapaParaObj(Dados.missas)); Dados._avisa('missas');
    }
    return c;
  };
  Dados.apagarMissa = async function (id, pinMissa) {
    if (Dados.modo === 'firebase') {
      const ant = Dados.missas.get(id);
      const pinAtual = pinMissa || (S.pinsMissa && S.pinsMissa[id]) || '';
      if (ant && ant.temPin && ant.pinHash && !ehCoordenador()) {
        if (!pinAtual || hashPin(pinAtual) !== ant.pinHash) {
          const err = new Error('PIN_MISSA_NECESSARIO'); err.code = 'PIN_MISSA_NECESSARIO'; throw err;
        }
      }
      const ts = Date.now();
      await Dados.fb.doc('missas/' + id).set({ apagado: true, atualizado: ts }, { merge: true });
      if (ant) { ant.apagado = true; ant.atualizado = ts; Dados.lixeiraMissas.set(id, ant); }
      Dados.missas.delete(id);
      Dados._avisa('missas');
    } else if (Dados.modo === 'nuvem') {
      await gravarDoc('missas/' + id, null, true);
    } else {
      Dados.missas.delete(id); gravarLocal('missas', mapaParaObj(Dados.missas)); Dados._avisa('missas');
    }
  };
  Dados.restaurarMissa = async function (id) {
    if (Dados.modo !== 'firebase') return;
    if (!ehCoordenador()) { const err = new Error('PIN_COORD_NECESSARIO'); err.code = 'PIN_COORD_NECESSARIO'; throw err; }
    const ts = Date.now();
    await Dados.fb.doc('missas/' + id).set({ apagado: false, atualizado: ts }, { merge: true });
    const ant = Dados.lixeiraMissas.get(id);
    if (ant) { ant.apagado = false; ant.atualizado = ts; Dados.missas.set(id, ant); }
    Dados.lixeiraMissas.delete(id);
    Dados._avisa('missas');
  };
  Dados.salvarConfig = async function (cfg) {
    if (Dados.modo === 'firebase') {
      if (!ehCoordenador()) { const err = new Error('PIN_COORD_NECESSARIO'); err.code = 'PIN_COORD_NECESSARIO'; throw err; }
      const payload = Object.assign({}, cfg, { atualizado: Date.now() });
      await Dados.fb.doc('config/geral').set(payload);
      Dados.config = cfg;
      Dados._avisa('config');
    } else if (Dados.modo === 'nuvem') {
      await gravarDoc('config/geral', cfg);
    } else {
      Dados.config = cfg; gravarLocal('config', cfg); Dados._avisa('config');
    }
  };
  Dados.salvarImagem = async function (id, im) {       // im: { ext, b64 }
    Dados._img.set(id, Promise.resolve(im));
    if (Dados.modo === 'firebase') {
      await Dados.fb.doc('imagens/' + id).set({ ext: im.ext === 'png' ? 'png' : 'jpeg', b64: String(im.b64 || '') });
      gravarLocal('img:' + id, im);
    } else if (Dados.modo === 'nuvem') {
      await gravarDoc('imagens/' + id, im);
    } else {
      gravarLocal('img:' + id, im);
    }
  };
  Dados.imagem = function (id) {                        // → Promise<{ext,b64}|null>
    if (Dados._img.has(id)) return Dados._img.get(id);
    let p;
    if (Dados.modo === 'firebase') {
      const loc = lerLocal('img:' + id, null);
      if (loc && loc.b64) p = Promise.resolve(loc);
      else p = Dados.fb.doc('imagens/' + id).get()
        .then(function (s) {
          if (s.exists && s.data().b64) {
            const im = { ext: s.data().ext, b64: s.data().b64 };
            gravarLocal('img:' + id, im);
            return im;
          }
          return null;
        }).catch(function () { return null; });
    } else if (Dados.modo === 'nuvem') {
      p = Dados.db.doc('imagens/' + id).get().then(function (s) { return s.exists ? s.data() : null; }).catch(function () { return null; });
    } else {
      p = Promise.resolve(lerLocal('img:' + id, null));
    }
    Dados._img.set(id, p);
    return p;
  };

  Dados.enviarTelao = async function (sala, estado, merge) {
    if (Dados.modo !== 'firebase' || !Dados.fb) return;
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    const limpo = JSON.parse(JSON.stringify(Object.assign({}, estado || {}, { atualizado: Date.now() })));
    if (merge) await Dados.fb.doc('telao/' + s).set(limpo, { merge: true });
    else await Dados.fb.doc('telao/' + s).set(limpo);
  };
  Dados.lerTelao = async function (sala) {
    if (Dados.modo !== 'firebase' || !Dados.fb) return null;
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    try {
      const snap = await Dados.fb.doc('telao/' + s).get();
      return snap.exists ? snap.data() : null;
    } catch (e) { return null; }
  };
  Dados.ouvirTelao = function (sala, cb, onErr) {
    if (Dados.modo !== 'firebase' || !Dados.fb) return function () {};
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    return Dados.fb.doc('telao/' + s).onSnapshot(
      function (snap) { cb(snap.exists ? snap.data() : null); },
      function (e) { if (onErr) onErr(e); else console.error('telao', e); }
    );
  };
  Dados.atualizarUsuario = async function (uid, patch) {
    if (Dados.modo !== 'firebase' || !Dados.fb || !uid) return;
    const dados = Object.assign({}, patch, { atualizado: Date.now() });
    await Dados.fb.doc('usuarios/' + uid).set(dados, { merge: true });
  };

  async function iniciarDados() {
    let db = null, downloads = null, user = null;
    Dados.dentroDoClaude = !!(window.claude && typeof window.claude.use === 'function');
    if (Dados.dentroDoClaude) {
      const pegar = function (nome) { try { return Promise.resolve(window.claude.use(nome)).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } };
      const r = await Promise.all([pegar('db'), pegar('downloads'), pegar('user')]); db = r[0]; downloads = r[1]; user = r[2];
    }
    Dados.downloads = downloads;

    // 1) Se o Firebase estiver configurado (no HTML ou em Ajustes), conecta ao Firestore em tempo real
    const fbCfg = obterCredenciaisFirebase();
    if (fbCfg && !db) {
      const carregarCacheLocal = function () {
        const ci = lerLocal('cache_itens', null), cm = lerLocal('cache_missas', null), cc = lerLocal('cache_config', null);
        if (ci) Object.keys(ci).forEach(function (k) { if (!Dados.itens.has(k)) Dados.itens.set(k, ci[k]); });
        if (cm) Object.keys(cm).forEach(function (k) { if (!Dados.missas.has(k)) Dados.missas.set(k, cm[k]); });
        if (cc && !Dados.config) Dados.config = cc;
      };
      carregarCacheLocal();
      if (!window.firebase || typeof window.firebase.firestore !== 'function') {
        Dados.modo = 'firebase';
        Dados.desatualizado = true;
        aviso('Sem internet para carregar o Firebase. Mostrando cópia em cache.', 'erro');
        return;
      }
      try {
        const appFb = window.firebase.apps && window.firebase.apps.length
          ? window.firebase.app()
          : window.firebase.initializeApp({
              apiKey: fbCfg.apiKey,
              authDomain: fbCfg.authDomain || '',
              projectId: fbCfg.projectId,
              storageBucket: fbCfg.storageBucket || '',
              messagingSenderId: fbCfg.messagingSenderId || '',
              appId: fbCfg.appId || ''
            });
        Dados.fb = appFb.firestore();
        // No iPhone (especialmente "Adicionar à Tela de Início") o WebChannel do Firestore pode travar; Long Polling resolve
        const ehIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const ehStandalone = !!(window.navigator && window.navigator.standalone) || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
        try {
          if (ehIOS || ehStandalone) Dados.fb.settings({ experimentalForceLongPolling: true, useFetchStreams: false });
          else Dados.fb.settings({ experimentalAutoDetectLongPolling: true });
        } catch (eSet) {
          try { Dados.fb.settings({ experimentalForceLongPolling: true }); } catch (eSet2) { /* já configurado */ }
        }
        // Cache offline nativo do Firestore para manter tudo funcionando se o Wi-Fi da igreja cair
        try {
          Dados.fb.enablePersistence({ synchronizeTabs: true }).catch(function () {});
        } catch (ePers) { /* ok */ }
        Dados.modo = 'firebase';
        let conectou = false;
        const primeira = function () { let ok; const p = new Promise(function (r) { ok = r; }); return { p: p, ok: ok }; };
        const a = primeira(), b = primeira(), c = primeira();
        const marcarOnline = function () {
          conectou = true;
          if (Dados.desatualizado) { Dados.desatualizado = false; Dados._avisa('estado'); }
        };
        let unsubItens = null, unsubMissas = null, unsubGeral = null, unsubSeg = null;
        const anexarOuvintesPrincipais = function (silencioso) {
          if (unsubItens) { try { unsubItens(); } catch (e) {} }
          if (unsubMissas) { try { unsubMissas(); } catch (e) {} }
          if (unsubGeral) { try { unsubGeral(); } catch (e) {} }
          const falha = function (quem) {
            return function (e) {
              console.error('firestore', e);
              quem.ok();
              if (!silencioso && e && e.code === 'permission-denied' && Dados.usuario) aviso(mensagemErro(e), 'erro');
            };
          };
          unsubItens = Dados.fb.collection('itens').onSnapshot(function (s) { aplicarSnapItensFb(s); a.ok(); marcarOnline(); }, falha(a));
          unsubMissas = Dados.fb.collection('missas').onSnapshot(function (s) { aplicarSnapMissasFb(s); b.ok(); marcarOnline(); }, falha(b));
          unsubGeral = Dados.fb.doc('config/geral').onSnapshot(function (s) {
            if (s.exists) { Dados.config = JSON.parse(JSON.stringify(s.data())); gravarLocal('cache_config', Dados.config); }
            c.ok(); marcarOnline(); Dados._avisa('config');
          }, falha(c));
        };
        anexarOuvintesPrincipais(true);

        // Autenticação (Firebase Auth)
        if (typeof appFb.auth === 'function') {
          try {
            Dados.auth = appFb.auth();
            Dados.auth.onAuthStateChanged(function (userFb) {
              const mudou = (Dados.usuario ? Dados.usuario.uid : '') !== (userFb ? userFb.uid : '');
              Dados.usuario = userFb || null;
              if (Dados._unsubPerfil) { try { Dados._unsubPerfil(); } catch (e) {} Dados._unsubPerfil = null; }
              if (Dados._unsubUsuarios) { try { Dados._unsubUsuarios(); } catch (e) {} Dados._unsubUsuarios = null; }
              if (unsubSeg) { try { unsubSeg(); } catch (e) {} unsubSeg = null; }
              Dados.perfil = null;
              Dados.usuarios = new Map();
              if (userFb) {
                unsubSeg = Dados.fb.doc('config/seguranca').onSnapshot(function (s) {
                  if (s.exists && s.data().coordPinHash) { Dados._coordPinHash = s.data().coordPinHash; Dados._segExiste = true; }
                }, function () {});
                const refP = Dados.fb.doc('usuarios/' + userFb.uid);
                Dados._unsubPerfil = refP.onSnapshot(function (snap) {
                  if (snap.exists) {
                    Dados.perfil = Object.assign({ uid: userFb.uid }, snap.data());
                    if (Dados.perfil.ativo && Dados.perfil.papel === 'admin' && !Dados._unsubUsuarios) {
                      Dados._unsubUsuarios = Dados.fb.collection('usuarios').onSnapshot(function (uSnap) {
                        const mp = new Map();
                        uSnap.docs.forEach(function (d) { mp.set(d.id, Object.assign({ uid: d.id }, d.data())); });
                        Dados.usuarios = mp;
                        Dados._avisa('usuarios');
                      }, function () {});
                    }
                    if (Dados.perfil.ativo && (Dados.itens.size === 0 || Dados.missas.size === 0)) {
                      anexarOuvintesPrincipais(false);
                    }
                  } else {
                    const novoPerf = {
                      nome: userFb.displayName || (userFb.email ? userFb.email.split('@')[0] : 'Músico'),
                      email: userFb.email || '',
                      papel: 'pendente',
                      ativo: false,
                      criado: Date.now()
                    };
                    Dados.perfil = Object.assign({ uid: userFb.uid }, novoPerf);
                    refP.set(novoPerf).catch(function () {});
                  }
                  Dados._avisa('auth');
                }, function () { Dados._avisa('auth'); });
              }
              if (mudou) anexarOuvintesPrincipais(true);
              Dados._avisa('auth');
            });
          } catch (eAuth) { console.warn('Firebase Auth indisponível:', eAuth); }
        }

        const snapOk = Promise.all([a.p, b.p, c.p]).then(function () { return 'snap'; });
        // Se o stream em tempo real demorar (comum ao acordar o app no iPhone), busca direto via get()
        const fallbackGet = espera(3200).then(async function () {
          if (conectou) return 'snap';
          const ok = await Dados.sincronizar(false);
          if (ok) { marcarOnline(); return 'get'; }
          return 'espera';
        });
        const r = await Promise.race([
          snapOk,
          fallbackGet.then(function (v) { return v === 'get' ? 'get' : espera(15000).then(function () { return 'tempo'; }); }),
          espera(10000).then(function () { return 'tempo'; })
        ]);
        if (r === 'tempo' && !conectou) {
          Dados.desatualizado = true;
          snapOk.then(function () { marcarOnline(); });
        }
        if (S.coordPin && hashPin(S.coordPin) !== Dados._coordPinHash) {
          S.coordPin = ''; gravarSessao('coordPin', null);
        }
        // Reconexão automática ao voltar para o app no iPhone/celular ou quando a internet volta
        let ultimoAcordar = Date.now();
        const reconectarSePreciso = function () {
          const agora = Date.now();
          if (Dados.desatualizado || (agora - ultimoAcordar > 25000)) {
            ultimoAcordar = agora;
            Dados.sincronizar(false);
          }
        };
        window.addEventListener('online', reconectarSePreciso);
        window.addEventListener('pageshow', function (ev) { if (ev.persisted || Dados.desatualizado) reconectarSePreciso(); });
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reconectarSePreciso(); });
        return;
      } catch (e) {
        console.error('Erro ao iniciar Firebase:', e);
        Dados.modo = 'firebase';
        Dados.desatualizado = true;
        aviso('Não consegui conectar ao Firebase. Confira a conexão ou toque em Offline para tentar de novo.', 'erro');
        return;
      }
    }

    if (db && user && typeof user.can === 'function') {
      try {
        const pode = await Promise.race([user.can('data.write'), espera(3000).then(function () { return null; })]);
        if (pode === false) Dados.somenteLeitura = true;
      } catch (e) { /* as gravações decidem */ }
    }
    if (!db) {
      Dados.modo = 'local';
      const it = lerLocal('itens', {}), ms = lerLocal('missas', {});
      Object.keys(it).forEach(function (k) { Dados.itens.set(k, it[k]); });
      Object.keys(ms).forEach(function (k) { Dados.missas.set(k, ms[k]); });
      Dados.config = lerLocal('config', null);
      if (!Dados.dentroDoClaude && /^https?:$/.test(location.protocol)) {
        try {
          const resp = await Promise.race([fetch('banco.json', { cache: 'no-store' }), espera(8000).then(function () { return null; })]);
          const c = resp && resp.ok ? await resp.json() : null;
          if (c && c.app === 'slides-da-missa' && Array.isArray(c.itens)) {
            c.itens.forEach(function (it) { if (it && /^[A-Za-z0-9_-]+$/.test(it.id || '') && (typeof it.texto === 'string' || typeof it.cifra === 'string')) Dados.itens.set(it.id, { id: it.id, titulo: String(it.titulo || 'Sem nome'), parte: String(it.parte || 'outro'), texto: String(it.texto || ''), cifra: String(it.cifra || ''), tom: String(it.tom || ''), obs: String(it.obs || ''), tempos: normalizarTempos(it.tempos), oficial: !!it.oficial, criado: it.criado || 0, atualizado: it.atualizado || 0 }); });
            const imgs = c.imagens || {};
            Object.keys(imgs).forEach(function (id) { if (/^[A-Za-z0-9_-]+$/.test(id) && imgs[id] && imgs[id].b64) Dados._img.set(id, Promise.resolve({ ext: imgs[id].ext === 'png' ? 'png' : 'jpeg', b64: String(imgs[id].b64) })); });
            if (!Dados.config && c.config) Dados.config = c.config;
            Dados.doSite = c.itens.length;
            gravarLocal('itens', mapaParaObj(Dados.itens));
          }
        } catch (e) { /* site sem banco.json: segue só com o banco deste navegador */ }
      }
      return;
    }
    Dados.db = db; Dados.modo = 'nuvem';
    const primeira = function () { let ok; const p = new Promise(function (r) { ok = r; }); return { p: p, ok: ok }; };
    const a = primeira(), b = primeira(), c = primeira();
    const falha = function (quem) { return function (e) { console.error('db', e); quem.ok(); aviso(mensagemErro(e), 'erro'); }; };
    const paraMapa = function (snap) { const m = new Map(); snap.docs.forEach(function (d) { m.set(d.id, Object.assign({ id: d.id }, d.data())); }); return m; };
    const confirmado = function (s) { return !(s.metadata && s.metadata.fromCache); };
    db.collection('itens').onSnapshot(function (s) { Dados.itens = paraMapa(s); if (confirmado(s)) a.ok(); Dados._avisa('itens'); }, falha(a));
    db.collection('missas').onSnapshot(function (s) { Dados.missas = paraMapa(s); if (confirmado(s)) b.ok(); Dados._avisa('missas'); }, falha(b));
    db.doc('config/geral').onSnapshot(function (s) { Dados.config = s.exists ? JSON.parse(JSON.stringify(s.data())) : null; if (confirmado(s)) c.ok(); Dados._avisa('config'); }, falha(c));
    const r = await Promise.race([Promise.all([a.p, b.p, c.p]), espera(10000).then(function () { return 'tempo'; })]);
    if (r === 'tempo') { Dados.desatualizado = true; Promise.all([a.p, b.p, c.p]).then(function () { Dados.desatualizado = false; Dados._avisa('estado'); }); }
  }

  /* ───────────── estado da tela ───────────── */
  const CORES = [
    { k: 'verde', nome: 'Verde · Tempo Comum' },
    { k: 'roxo', nome: 'Roxo · Advento e Quaresma' },
    { k: 'branco', nome: 'Branco · Natal, Páscoa e festas' },
    { k: 'vermelho', nome: 'Vermelho · Paixão, Pentecostes e mártires' },
    { k: 'rosa', nome: 'Rosa · Gaudete e Laetare' }
  ];
  const TEMPOS_LIT = [
    { k: 'comum', nome: 'Tempo Comum', curto: 'Comum', cor: '#1E6B4E' },
    { k: 'advento', nome: 'Advento', curto: 'Advento', cor: '#5A3A8E' },
    { k: 'natal', nome: 'Tempo do Natal', curto: 'Natal', cor: '#C59200' },
    { k: 'quaresma', nome: 'Quaresma', curto: 'Quaresma', cor: '#6D3FA8' },
    { k: 'pascoa', nome: 'Tempo da Páscoa', curto: 'Páscoa', cor: '#D49A00' },
    { k: 'pentecostes', nome: 'Pentecostes / Espírito', curto: 'Pentecostes', cor: '#B3141A' },
    { k: 'mariano', nome: 'Mariano / Nossa Senhora', curto: 'Mariano', cor: '#2B66A6' },
    { k: 'solenidades', nome: 'Festas e Solenidades', curto: 'Solenidades', cor: '#A87900' }
  ];
  const TEMPOS_MAP = {};
  TEMPOS_LIT.forEach(function (t) { TEMPOS_MAP[t.k] = t; });
  function normalizarTempos(v) {
    const arr = Array.isArray(v) ? v : (typeof v === 'string' && v ? [v] : []);
    const vistos = {};
    arr.forEach(function (k) { if (TEMPOS_MAP[k]) vistos[k] = true; });
    return TEMPOS_LIT.map(function (t) { return t.k; }).filter(function (k) { return !!vistos[k]; });
  }
  function textoTemposNorm(it) {
    return normalizarTempos(it && it.tempos).map(function (k) { return TEMPOS_MAP[k].nome; }).join(' ');
  }
  function elTagsTempos(tempos, curto) {
    const lista = normalizarTempos(tempos);
    if (!lista.length) return null;
    return h('div', { class: 'tempo-tags' },
      lista.map(function (k) {
        const t = TEMPOS_MAP[k];
        return h('span', { class: 'tempo-tag', title: t.nome },
          h('i', { class: 'tempo-dot', style: 'background:' + t.cor, 'aria-hidden': 'true' }),
          curto ? t.curto : t.nome);
      }));
  }
  function elSeletorTempos(temposAtuais, desabilitado, aoMudar) {
    let sel = normalizarTempos(temposAtuais);
    const wrap = h('div', { class: 'ed-tempos-chips', role: 'group', 'aria-label': 'Tempos litúrgicos' });
    const desenhar = function () {
      limpa(wrap);
      TEMPOS_LIT.forEach(function (t) {
        const ativo = sel.indexOf(t.k) >= 0;
        wrap.appendChild(h('button', {
          type: 'button',
          class: 'tempo-chip' + (ativo ? ' sel' : ''),
          title: t.nome,
          'aria-pressed': ativo ? 'true' : 'false',
          disabled: !!desabilitado,
          onclick: function () {
            if (ativo) sel = sel.filter(function (x) { return x !== t.k; });
            else sel = normalizarTempos(sel.concat([t.k]));
            desenhar();
            aoMudar(sel.slice());
          }
        }, h('i', { class: 'tempo-dot', style: 'background:' + t.cor, 'aria-hidden': 'true' }), t.curto));
      });
    };
    desenhar();
    return wrap;
  }

  const S = {
    aba: 'montar', ajustesAba: 'slides', mobileMontarVista: 'roteiro',
    missa: null, missaSuja: false, mudancas: 0, slideSel: 0, montada: [],
    coordPin: lerSessao('coordPin', '') || '',
    pinsMissa: lerSessao('pinsMissa', {}) || {},
    banco: { busca: '', parte: '', tempo: '', sel: '', rascunho: null, sujo: false, modo: 'slides', tomTeste: '' },
    cifrasOp: Object.assign({ tam: 'normal', colunas: 1, quebra: false, incluirSemCifra: false }, lerLocal('cifrasOp', null) || {}),
    palcoOp: Object.assign({ fs: 16, colunas: 1, vel: 2, seguir: true }, lerLocal('palcoOp', null) || {}),
    importar: { arquivos: [] }
  };

  function ehCelular() {
    const uaMob = /Android|iPhone|iPod|Windows Phone|Mobile/i.test(navigator.userAgent || '');
    return window.innerWidth <= 768 || (uaMob && Math.min(window.innerWidth, window.innerHeight) <= 768);
  }
  function atualizarModoMobile() {
    const mob = ehCelular();
    const mudou = document.body.classList.contains('modo-mobile') !== mob;
    document.body.classList.toggle('modo-mobile', mob);
    if (mudou) {
      desenharAbas();
      medirTopo();
    }
  }

  const SALAS_PADRAO = [
    { id: 'matriz', nome: 'Igreja Matriz' },
    { id: 'capela', nome: 'Capela' },
    { id: 'salao', nome: 'Salão Paroquial' }
  ];
  function normalizarSalaId(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  }
  function salasTelao() {
    const lista = Dados.config && Array.isArray(Dados.config.salas) && Dados.config.salas.length ? Dados.config.salas : SALAS_PADRAO;
    return lista.filter(function (x) { return x && x.id; }).map(function (x) { return { id: String(x.id), nome: String(x.nome || x.id) }; });
  }
  function salaPadraoId() {
    const ls = salasTelao();
    return ls.length ? ls[0].id : 'matriz';
  }
  function nomeDaSala(id) {
    const s = String(id || '');
    const ach = salasTelao().filter(function (x) { return x.id === s; })[0];
    return ach ? ach.nome : (s === 'principal' ? salasTelao()[0].nome : (s || salasTelao()[0].nome));
  }
  function resolverSalaId(s) {
    const norm = String(s || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!norm || norm === 'principal') return salaPadraoId();
    return norm;
  }
  function nomeUsuarioAtual() {
    if (Dados.perfil && Dados.perfil.nome) return Dados.perfil.nome;
    if (Dados.usuario) return Dados.usuario.displayName || Dados.usuario.email || 'Músico';
    if (S.coordPin) return 'Coordenador';
    return '';
  }
  function papelUsuarioAtual() {
    if (Dados.perfil && Dados.perfil.ativo) return Dados.perfil.papel || 'musico';
    if (Dados.usuario) return 'pendente';
    if (S.coordPin) return 'coordenador';
    return 'visitante';
  }
  function ehAdmin() {
    if (Dados.modo !== 'firebase') return true;
    return !!(Dados.perfil && Dados.perfil.ativo && Dados.perfil.papel === 'admin');
  }
  function ehCoordenador() {
    if (Dados.modo !== 'firebase') return true;
    if (Dados.perfil && Dados.perfil.ativo && (Dados.perfil.papel === 'coordenador' || Dados.perfil.papel === 'admin')) return true;
    return !!S.coordPin;
  }
  function ehUsuarioAprovado() {
    if (Dados.modo !== 'firebase') return true;
    if (Dados.perfil && Dados.perfil.ativo && Dados.perfil.papel && Dados.perfil.papel !== 'pendente') return true;
    return !!S.coordPin;
  }
  function missaEhMinha(m) {
    if (!m || !Dados.usuario) return false;
    return !!m.criadoPor && m.criadoPor === Dados.usuario.uid;
  }
  function podeEditarMissa(m) {
    if (!m || Dados.somenteLeitura) return false;
    if (Dados.modo !== 'firebase') return true;
    if (!ehUsuarioAprovado()) return false;
    if (ehCoordenador()) return true;
    if (m.criadoPor) return missaEhMinha(m);
    if (!m.temPin) return true;
    return !!(S.pinsMissa && S.pinsMissa[m.id]);
  }
  function podeEditarItem(it) {
    if (Dados.somenteLeitura) return false;
    if (Dados.modo !== 'firebase') return true;
    if (!ehUsuarioAprovado()) return false;
    if (!it || !it.id) return true;
    return !it.oficial || ehCoordenador();
  }
  function missasSemDono() {
    return Array.from(Dados.missas.values()).filter(function (m) { return m && !m.criadoPor; });
  }
  async function vincularMissasAntigasAoUsuarioAtual() {
    if (Dados.modo !== 'firebase' || !Dados.usuario || !ehAdmin()) {
      aviso('Apenas Administradores logados podem vincular missas antigas.', 'erro');
      return 0;
    }
    const lista = missasSemDono();
    if (!lista.length) {
      aviso('Todas as missas já estão vinculadas a um usuário.');
      return 0;
    }
    const uid = Dados.usuario.uid;
    const nome = nomeUsuarioAtual() || Dados.usuario.email || 'Administrador';
    let ok = 0;
    for (const ms of lista) {
      try {
        await Dados.fb.doc('missas/' + ms.id).set({ criadoPor: uid, criadoPorNome: nome }, { merge: true });
        ms.criadoPor = uid;
        ms.criadoPorNome = nome;
        if (S.missa && S.missa.id === ms.id) { S.missa.criadoPor = uid; S.missa.criadoPorNome = nome; }
        ok++;
      } catch (e) { console.error('vincular missa', ms.id, e); }
    }
    Dados._avisa('missas');
    aviso(plural(ok, 'missa vinculada', 'missas vinculadas') + ' à sua conta (' + nome + ')!');
    return ok;
  }
  function dataHoraCurta(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function abrirModalConta() {
    if (Dados.modo !== 'firebase') {
      aviso('O controle de contas funciona quando o banco online (Firebase) está conectado em Ajustes.');
      return;
    }
    const auth = Dados.auth;
    if (Dados.usuario) {
      const u = Dados.usuario;
      const p = Dados.perfil || { nome: u.displayName || u.email, email: u.email, papel: 'pendente', ativo: false };
      const papel = p.ativo ? (p.papel || 'musico') : 'pendente';
      const nomesPapel = { admin: 'Administrador', coordenador: 'Coordenador', musico: 'Músico aprovado', pendente: 'Aguardando aprovação' };
      const podePromover = papel !== 'admin' && (!!S.coordPin || !Dados._segExiste);
      const wrap = h('div', { class: 'auth-box' },
        h('div', { class: 'auth-card' },
          h('div', { class: 'linha-botoes' },
            h('strong', null, p.nome || u.displayName || 'Usuário'),
            h('span', { class: 'badge-papel ' + papel }, nomesPapel[papel] || papel)),
          h('span', { class: 'apagado' }, u.email || p.email || ''),
          papel === 'pendente'
            ? h('p', { class: 'nota' }, 'Sua conta foi criada! Peça a um Administrador para aprovar em Ajustes → Usuários (ou destrave com o PIN do Coordenador abaixo para se promover a Administrador inicial).')
            : null),
        podePromover ? h('button', { class: 'bt primario', type: 'button', onclick: async function () {
          try {
            await Dados.atualizarUsuario(u.uid, { nome: p.nome || u.displayName || (u.email ? u.email.split('@')[0] : 'Admin'), email: u.email || '', papel: 'admin', ativo: true });
            fecharJanela();
            aviso('Conta promovida a Administrador! Agora você pode gerenciar usuários em Ajustes e publicar o firestore.rules.');
            mostrarAba();
          } catch (e) { aviso(mensagemErro(e), 'erro'); }
        } }, '★ Promover minha conta a Administrador') : null,
        h('div', { class: 'linha-botoes fim' },
          !ehCoordenador() ? h('button', { class: 'bt', type: 'button', style: 'margin-right:auto', onclick: function () { fecharJanela(); abrirModalCoordenador(function () { abrirModalConta(); }); } }, 'Destravar com PIN Coord.') : null,
          ehAdmin() ? h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); irParaAjustes('usuarios'); } }, 'Gerenciar usuários') : null,
          ehCoordenador() ? h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); abrirTrocarPinCoord(); } }, 'PIN Coord.') : null,
          h('button', { class: 'bt perigo', type: 'button', onclick: async function () {
            try { if (auth) await auth.signOut(); } catch (e) {}
            S.coordPin = ''; gravarSessao('coordPin', null);
            fecharJanela(); aviso('Você saiu da conta.'); mostrarAba();
          } }, 'Sair')));
      abrirJanela('Minha conta', wrap);
      return;
    }

    // Não logado: oferece Login com Google, E-mail/Senha, Criar Conta ou PIN legado
    let modoCadastro = false;
    const cont = h('div', { class: 'auth-box' });
    const desenharAuth = function () {
      limpa(cont);
      if (!auth) {
        cont.appendChild(h('p', null, 'O módulo de login por e-mail/Google ainda não carregou. Você pode usar o PIN do Coordenador normalmente.'));
        cont.appendChild(h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt primario', type: 'button', onclick: function () { fecharJanela(); abrirModalCoordenador(); } }, 'Usar PIN do Coordenador')));
        return;
      }
      const inpNome = h('input', { type: 'text', placeholder: 'Ex.: Pedro Zancanaro', autocomplete: 'name' });
      const inpEmail = h('input', { type: 'text', inputmode: 'email', placeholder: 'seuemail@exemplo.com', autocomplete: 'email', 'data-foco': true });
      const inpSenha = h('input', { type: 'password', placeholder: 'Mínimo 6 caracteres', autocomplete: modoCadastro ? 'new-password' : 'current-password' });
      const erroEl = h('p', { class: 'erro' });

      const entrarGoogle = async function () {
        erroEl.textContent = '';
        try {
          const prov = new window.firebase.auth.GoogleAuthProvider();
          await auth.signInWithPopup(prov);
          fecharJanela();
          aviso('Bem-vindo! Conta conectada com Google.');
        } catch (e) {
          if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/cancelled-popup-request')) {
            try { await auth.signInWithRedirect(new window.firebase.auth.GoogleAuthProvider()); return; } catch (e2) { erroEl.textContent = 'Não foi possível abrir o login Google: ' + (e2.message || ''); }
          } else if (e && e.code === 'auth/operation-not-allowed') {
            erroEl.textContent = 'Ative o provedor Google em Firebase Console → Authentication → Sign-in method.';
          } else if (e && e.code === 'auth/unauthorized-domain') {
            erroEl.textContent = 'Adicione este domínio em Firebase Console → Authentication → Settings → Authorized domains.';
          } else {
            erroEl.textContent = (e && e.message) ? e.message : 'Erro ao entrar com Google.';
          }
        }
      };

      const enviarEmail = async function () {
        const em = inpEmail.value.trim(), se = inpSenha.value;
        if (!em || !se) { erroEl.textContent = 'Preencha e-mail e senha.'; return; }
        erroEl.textContent = '';
        try {
          if (modoCadastro) {
            const nm = inpNome.value.trim() || em.split('@')[0];
            if (se.length < 6) { erroEl.textContent = 'A senha precisa ter pelo menos 6 caracteres.'; return; }
            const cred = await auth.createUserWithEmailAndPassword(em, se);
            if (cred.user) {
              try { await cred.user.updateProfile({ displayName: nm }); } catch (eP) {}
              await Dados.fb.doc('usuarios/' + cred.user.uid).set({ nome: nm, email: em, papel: 'pendente', ativo: false, criado: Date.now() }).catch(function () {});
            }
            fecharJanela();
            aviso('Conta criada! Aguarde aprovação do Administrador ou promova sua conta com o PIN do Coordenador.');
          } else {
            await auth.signInWithEmailAndPassword(em, se);
            fecharJanela();
            aviso('Login realizado com sucesso!');
          }
        } catch (e) {
          const c = e && e.code;
          if (c === 'auth/operation-not-allowed') erroEl.textContent = 'Ative E-mail/Senha em Firebase Console → Authentication → Sign-in method.';
          else if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/user-not-found') erroEl.textContent = 'E-mail ou senha incorretos.';
          else if (c === 'auth/email-already-in-use') erroEl.textContent = 'Este e-mail já tem conta. Clique em "Já tenho conta".';
          else erroEl.textContent = (e && e.message) || 'Não foi possível entrar agora.';
        }
      };
      inpSenha.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); enviarEmail(); } });

      cont.appendChild(h('p', { class: 'apagado' }, 'Entre com sua conta da paróquia para identificar suas edições, proteger suas missas e operar o Telão com segurança.'));
      cont.appendChild(h('button', { class: 'bt primario', type: 'button', onclick: entrarGoogle }, 'Entrar com Google'));
      cont.appendChild(h('div', { class: 'auth-sep' }, 'ou use e-mail e senha'));
      if (modoCadastro) cont.appendChild(h('label', { class: 'campo' }, h('span', null, 'Seu nome / Ministério'), inpNome));
      cont.appendChild(h('label', { class: 'campo' }, h('span', null, 'E-mail'), inpEmail));
      cont.appendChild(h('label', { class: 'campo' }, h('span', null, 'Senha'), inpSenha));
      cont.appendChild(erroEl);
      cont.appendChild(h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt quieto', type: 'button', style: 'margin-right:auto', onclick: function () { modoCadastro = !modoCadastro; desenharAuth(); } }, modoCadastro ? 'Já tenho conta' : 'Criar conta'),
        !modoCadastro ? h('button', { class: 'bt quieto', type: 'button', onclick: async function () {
          const em = inpEmail.value.trim();
          if (!em) { erroEl.textContent = 'Digite seu e-mail acima para recuperar a senha.'; return; }
          try { await auth.sendPasswordResetEmail(em); aviso('Link de redefinição enviado para ' + em); }
          catch (e) { erroEl.textContent = (e && e.message) || 'Erro ao enviar e-mail.'; }
        } }, 'Esqueci a senha') : null,
        h('button', { class: 'bt primario', type: 'button', onclick: enviarEmail }, modoCadastro ? 'Criar conta' : 'Entrar')));
      cont.appendChild(h('div', { class: 'auth-sep' }, 'acesso legado'));
      cont.appendChild(h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt mini', type: 'button', onclick: function () { fecharJanela(); abrirModalCoordenador(); } },
          S.coordPin ? '🔓 Modo Coordenador (PIN ativo)' : '🔒 Entrar só com PIN do Coordenador')));
    };
    desenharAuth();
    abrirJanela('Entrar · Controle de Usuários', cont);
  }
  function guardarPinMissaSessao(id, pin) {
    S.pinsMissa = S.pinsMissa || {};
    if (pin) S.pinsMissa[id] = pin; else delete S.pinsMissa[id];
    gravarSessao('pinsMissa', S.pinsMissa);
  }
  function duplicarMissaParaMim(m) {
    if (Dados.modo === 'firebase' && !ehUsuarioAprovado()) {
      aviso('Entre na sua conta aprovada para duplicar e salvar sua própria missa.', 'erro');
      abrirModalConta();
      return;
    }
    const c = JSON.parse(JSON.stringify(m));
    c.id = novoId('m');
    c.criado = Date.now();
    c.criadoPor = Dados.usuario ? Dados.usuario.uid : '';
    c.criadoPorNome = nomeUsuarioAtual() || '';
    c.temPin = false;
    c.pinHash = '';
    delete c.atualizado;
    c.titulo = (c.titulo || 'Missa') + ' (cópia)';
    abrirMissa(c);
    missaMudou();
    aviso('Cópia criada e vinculada à sua conta!');
  }

  function abrirModalCoordenador(aoDestravar) {
    if (Dados.modo !== 'firebase') {
      aviso('O PIN do Coordenador funciona quando o banco online (Firebase) está conectado em Ajustes.');
      return;
    }
    if (S.coordPin) {
      abrirJanela('Modo Coordenador ativo', h('div', { class: 'pin-form' },
        h('p', null, 'Você está com acesso de Coordenador neste navegador: pode editar músicas oficiais, ajustar o roteiro da paróquia, restaurar da Lixeira e destravar qualquer missa.'),
        h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); abrirTrocarPinCoord(); } }, 'Trocar PIN'),
          h('button', { class: 'bt perigo', type: 'button', onclick: function () {
            S.coordPin = ''; gravarSessao('coordPin', null);
            fecharJanela(); aviso('Modo Coordenador encerrado.'); mostrarAba();
          } }, 'Sair do modo Coordenador'))));
      return;
    }
    const inp = h('input', { type: 'password', inputmode: 'numeric', class: 'pin-input', placeholder: '••••', autocomplete: 'off', 'data-foco': true });
    const erroEl = h('p', { class: 'erro' });
    const entrar = async function () {
      const pin = inp.value.trim();
      if (!pin) { erroEl.textContent = 'Digite o PIN.'; inp.focus(); return; }
      erroEl.textContent = '';
      try {
        const ok = await Dados.verificarCoord(pin);
        if (!ok) { erroEl.textContent = 'PIN incorreto. Tente novamente.'; inp.select(); return; }
        S.coordPin = pin; gravarSessao('coordPin', pin);
        fecharJanela(); aviso('Modo Coordenador liberado.');
        mostrarAba();
        if (aoDestravar) aoDestravar();
      } catch (e) { erroEl.textContent = mensagemErro(e); }
    };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); entrar(); } });
    abrirJanela('Entrar como Coordenador', h('div', { class: 'pin-form' },
      h('p', null, 'Digite o PIN dos coordenadores para editar músicas oficiais, alterar ajustes da paróquia ou destravar missas protegidas.'),
      h('label', { class: 'campo' }, h('span', null, 'PIN do Coordenador'), inp),
      erroEl,
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
        h('button', { class: 'bt primario', type: 'button', onclick: entrar }, 'Destravar'))));
  }

  function abrirTrocarPinCoord() {
    const inpAtual = h('input', { type: 'password', inputmode: 'numeric', class: 'pin-input', value: S.coordPin || '', placeholder: '••••', autocomplete: 'off' });
    const inpNovo = h('input', { type: 'password', inputmode: 'numeric', class: 'pin-input', placeholder: 'Novo PIN (4+)', autocomplete: 'off', 'data-foco': true });
    const inpConf = h('input', { type: 'password', inputmode: 'numeric', class: 'pin-input', placeholder: 'Repita o novo PIN', autocomplete: 'off' });
    const erroEl = h('p', { class: 'erro' });
    const salvar = async function () {
      const a = inpAtual.value.trim(), n = inpNovo.value.trim(), c = inpConf.value.trim();
      if (n.length < 4) { erroEl.textContent = 'O novo PIN precisa ter pelo menos 4 caracteres.'; inpNovo.focus(); return; }
      if (n !== c) { erroEl.textContent = 'Os dois novos PINs não conferem.'; inpConf.focus(); return; }
      erroEl.textContent = '';
      try {
        await Dados.trocarPinCoord(a, n);
        S.coordPin = n; gravarSessao('coordPin', n);
        fecharJanela(); aviso('PIN do Coordenador atualizado.');
      } catch (e) { erroEl.textContent = mensagemErro(e); }
    };
    abrirJanela('Trocar PIN do Coordenador', h('div', { class: 'pin-form' },
      h('label', { class: 'campo' }, h('span', null, 'PIN atual'), inpAtual),
      h('label', { class: 'campo' }, h('span', null, 'Novo PIN'), inpNovo),
      h('label', { class: 'campo' }, h('span', null, 'Confirmar novo PIN'), inpConf),
      erroEl,
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
        h('button', { class: 'bt primario', type: 'button', onclick: salvar }, 'Salvar novo PIN'))));
  }

  function abrirDestravarMissa(m, aoDestravar) {
    const inp = h('input', { type: 'password', inputmode: 'numeric', class: 'pin-input', placeholder: '••••', autocomplete: 'off', 'data-foco': true });
    const erroEl = h('p', { class: 'erro' });
    const tentar = async function () {
      const pin = inp.value.trim();
      if (!pin) { erroEl.textContent = 'Digite o PIN da missa (ou do Coordenador).'; inp.focus(); return; }
      erroEl.textContent = '';
      try {
        const ok = await Dados.verificarPinMissa(m.id, pin);
        if (!ok) { erroEl.textContent = 'PIN incorreto.'; inp.select(); return; }
        guardarPinMissaSessao(m.id, pin);
        fecharJanela(); aviso('Missa destravada para edição neste navegador.');
        if (aoDestravar) aoDestravar(pin); else mostrarAba();
      } catch (e) { erroEl.textContent = mensagemErro(e); }
    };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); tentar(); } });
    abrirJanela('Destravar missa', h('div', { class: 'pin-form' },
      h('p', null, 'Digite o PIN escolhido por quem montou "' + (m.titulo || 'esta missa') + '" (o PIN do Coordenador também destrava).'),
      h('label', { class: 'campo' }, h('span', null, 'PIN da missa'), inp),
      erroEl,
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', style: 'margin-right:auto', onclick: function () { fecharJanela(); duplicarMissaParaMim(m); } }, 'Duplicar para mim'),
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
        h('button', { class: 'bt primario', type: 'button', onclick: tentar }, 'Destravar'))));
  }

  function abrirProtegerMissa(m) {
    if (Dados.modo !== 'firebase') {
      aviso('A proteção por PIN fica disponível quando o banco online (Firebase) está conectado em Ajustes.');
      return;
    }
    if (m.temPin && !podeEditarMissa(m)) { abrirDestravarMissa(m); return; }
    const inpMin = h('input', { type: 'text', value: m.ministerio || '', placeholder: 'Ex.: Dom 19h · Min. Sagrados Corações', autocomplete: 'off' });
    const inpPin = h('input', { type: 'password', inputmode: 'numeric', class: 'pin-input', placeholder: 'Ex.: 4820', autocomplete: 'off', 'data-foco': true });
    const erroEl = h('p', { class: 'erro' });

    const aplicar = async function (remover) {
      if (!remover) {
        const pin = inpPin.value.trim();
        if (pin.length < 4) { erroEl.textContent = 'Escolha um PIN de pelo menos 4 dígitos.'; inpPin.focus(); return; }
        m.ministerio = inpMin.value.trim();
        try {
          const salva = await Dados.salvarMissa(m, { novoPin: pin, esperadoEm: m.atualizado || null });
          m.atualizado = salva.atualizado; m.temPin = true; S.missaSuja = false;
          guardarPinMissaSessao(m.id, pin);
          fecharJanela(); aviso('Missa protegida com PIN! Só quem tiver o PIN (ou o Coordenador) pode editar.');
          mostrarAba();
        } catch (e) { erroEl.textContent = mensagemErro(e); }
      } else {
        try {
          const salva = await Dados.salvarMissa(m, { removerPin: true, esperadoEm: m.atualizado || null });
          m.atualizado = salva.atualizado; m.temPin = false; S.missaSuja = false;
          guardarPinMissaSessao(m.id, null);
          fecharJanela(); aviso('Proteção por PIN removida desta missa.');
          mostrarAba();
        } catch (e) { erroEl.textContent = mensagemErro(e); }
      }
    };

    abrirJanela(m.temPin ? 'PIN desta missa' : 'Proteger missa com PIN', h('div', { class: 'pin-form' },
      h('p', null, m.temPin
        ? 'Esta missa está protegida por PIN. Outros músicos podem abrir, baixar e usar no Modo Palco, mas não conseguem alterar nem apagar.'
        : 'Defina um PIN de 4 dígitos para ninguém alterar ou apagar esta missa por engano. Outros músicos ainda podem ver, baixar e usar no Modo Palco.'),
      h('label', { class: 'campo' }, h('span', null, 'Horário / Ministério (opcional)'), inpMin),
      h('label', { class: 'campo' }, h('span', null, m.temPin ? 'Novo PIN (para trocar)' : 'PIN de 4 dígitos'), inpPin),
      erroEl,
      h('div', { class: 'linha-botoes fim' },
        m.temPin ? h('button', { class: 'bt', type: 'button', style: 'margin-right:auto', title: 'Trava a edição agora neste computador (exige o PIN de novo para mexer)', onclick: async function () {
          if (S.missaSuja) await salvarMissaDepois.agora();
          guardarPinMissaSessao(m.id, null);
          fecharJanela(); aviso('Missa travada neste computador.'); mostrarAba();
        } }, 'Travar agora') : null,
        m.temPin ? h('button', { class: 'bt quieto perigo', type: 'button', onclick: function () { aplicar(true); } }, 'Remover PIN') : null,
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
        h('button', { class: 'bt primario', type: 'button', onclick: function () { aplicar(false); } }, m.temPin ? 'Trocar PIN' : 'Proteger missa'))));
  }

  function roteiro() { return (Dados.config && Array.isArray(Dados.config.roteiro) && Dados.config.roteiro.length) ? Dados.config.roteiro : C.roteiroPadrao(); }
  function estilo() { return Object.assign({ max: 48, maiusc: true, evitarQuebra: 0, pretoEntre: true, pretoNoFim: false, corNosSlides: true, exigirPareamento: true, msgEspera: 'Paróquia Sagrados Corações de Jesus e Maria' }, Dados.config && Dados.config.estilo); }
  // cores litúrgicas de alto contraste otimizadas para projeção em fundo preto
  const COR_SLIDE = { verde: '7CF5A8', roxo: 'DFB8FF', branco: 'FFE066', vermelho: 'FF948A', rosa: 'FFB6D9' };
  function estiloDaMissa() { return Object.assign({}, estilo(), { tituloDestaque: !!corDestaque() }); }   // o título da missa também vai na cor litúrgica
  function corDestaque() { return estilo().corNosSlides ? (COR_SLIDE[(S.missa && S.missa.cor) || 'verde'] || '') : ''; }
  function parteDoRoteiro(k) { return roteiro().filter(function (p) { return p.k === k; })[0] || null; }
  function nomeDaParte(k) { const p = parteDoRoteiro(k); return p ? p.nome : (k === 'outro' ? 'Outros' : k); }
  function itensDaParte(k) {
    const r = []; Dados.itens.forEach(function (it) { if (it.parte === k) r.push(it); });
    return r.sort(function (a, b) { return compara(a.titulo || '', b.titulo || ''); });
  }
  function novaMissa() {
    return {
      id: novoId('m'), titulo: '', ministerio: '', data: hojeISO(), cor: 'verde',
      ativos: {}, escolhas: {}, tons: {}, temPin: false, criado: Date.now(),
      criadoPor: Dados.usuario ? Dados.usuario.uid : '',
      criadoPorNome: nomeUsuarioAtual() || ''
    };
  }
  /** última data em que cada item foi usado (fora a missa aberta) */
  function usoDosItens() {
    const uso = new Map();
    Dados.missas.forEach(function (m) {
      if (S.missa && m.id === S.missa.id) return;
      const e = m.escolhas || {};
      Object.keys(e).forEach(function (k) { if (e[k] && e[k].m === 'item' && (!uso.has(e[k].id) || uso.get(e[k].id) < (m.data || ''))) uso.set(e[k].id, m.data || ''); });
    });
    return uso;
  }
  /** o que entra em cada parte desta missa */
  function resolver(p, m, uso) {
    const ativo = (m.ativos && p.k in m.ativos) ? !!m.ativos[p.k] : p.ativo !== false;
    const e = m.escolhas && m.escolhas[p.k];
    if (e && e.m === 'texto') return { ativo: ativo, tipo: 'texto', texto: e.t || '', cifra: e.c || '', tom: e.tom || '' };
    if (e && e.m === 'item') {
      const it = Dados.itens.get(e.id);
      return it ? { ativo: ativo, tipo: 'item', item: it, texto: it.texto || '' } : { ativo: ativo, tipo: 'vazio', texto: '', sumiu: true };
    }
    if (e && e.m === 'nada') return { ativo: ativo, tipo: 'vazio', texto: '' };
    if (p.modo === 'texto') return { ativo: ativo, tipo: 'texto', texto: '', cifra: '', tom: '' };
    if (p.fixo) {                                  // parte fixa: preenche sozinha
      const lista = itensDaParte(p.k);
      let it = p.padrao ? Dados.itens.get(p.padrao) : null;
      if (!it && lista.length === 1) it = lista[0];
      if (!it && lista.length > 1) {
        uso = uso || usoDosItens();
        const usados = lista.filter(function (x) { return uso.has(x.id); }).sort(function (a, b) { return uso.get(a.id) < uso.get(b.id) ? 1 : -1; });
        if (usados.length) it = usados[0];
      }
      if (it) return { ativo: ativo, tipo: 'item', item: it, texto: it.texto || '', auto: true };
    }
    return { ativo: ativo, tipo: 'vazio', texto: '' };
  }
  function partesDaMissa(m) {
    const uso = usoDosItens(), out = [];
    roteiro().forEach(function (p) {
      const r = resolver(p, m, uso);
      if (!r.ativo || !String(r.texto).trim()) return;
      const marcado = /(^|\n)\s*\*/.test(r.texto);          // em textos do dia, sem nenhum * tudo sai em negrito
      out.push({ k: p.k, nome: p.nome, curto: p.curto || p.nome, texto: r.texto, tudoNegrito: r.tipo === 'texto' && !!p.negrito && !marcado });
    });
    return out;
  }
  function missaVazia(m) { return !String(m.titulo || '').trim() && !Object.keys(m.escolhas || {}).length && !Object.keys(m.ativos || {}).length; }

  const estadoSalvo = { texto: '' };
  function marcaSalvo(t) { estadoSalvo.texto = t; const el = $('#m-salvo'); if (el) el.textContent = t; }
  const salvarMissaDepois = adia(async function () {
    if (!S.missa || !S.missaSuja || !podeEditarMissa(S.missa)) return;
    if (missaVazia(S.missa) && !Dados.missas.has(S.missa.id)) { S.missaSuja = false; return; }
    const copia = JSON.parse(JSON.stringify(S.missa));
    const versao = S.mudancas;
    try {
      const salva = await Dados.salvarMissa(copia);
      if (S.mudancas === versao) S.missaSuja = false; else salvarMissaDepois();
      if (S.missa && S.missa.id === copia.id) S.missa.atualizado = (salva && salva.atualizado) || Date.now();
      try { localStorage.setItem(CHAVE + 'aberta', S.missa.id); } catch (e) { /* sem lembrança neste navegador */ }
      marcaSalvo('Salva às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch (e) {
      marcaSalvo('Não salvou');
      if (e && e.code === 'CONFLITO_VERSAO') {
        await Dados.sincronizar(true);
        const rem = Dados.missas.get(copia.id);
        abrirJanela('Esta missa foi alterada em outro aparelho', h('div', { class: 'confirma' },
          h('p', null, 'Enquanto você editava, alguém salvou uma versão mais recente desta mesma missa. O que você prefere fazer?'),
          h('div', { class: 'linha-botoes fim' },
            h('button', { class: 'bt', type: 'button', onclick: function () {
              fecharJanela();
              if (rem) abrirMissa(rem);
            } }, 'Carregar versão mais nova'),
            h('button', { class: 'bt primario', type: 'button', onclick: async function () {
              fecharJanela();
              try {
                const s2 = await Dados.salvarMissa(copia, { forcar: true });
                if (S.missa && S.missa.id === copia.id) S.missa.atualizado = (s2 && s2.atualizado) || Date.now();
                S.missaSuja = false;
                marcaSalvo('Salva às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
                aviso('Sua versão foi salva.');
              } catch (e2) { aviso(mensagemErro(e2), 'erro'); }
            } }, 'Manter a minha versão'))));
        return;
      }
      aviso(mensagemErro(e), 'erro');
    }
  }, 1400);
  function missaMudou() {
    if (!podeEditarMissa(S.missa)) { marcaSalvo('Visualização (não altera a original)'); return; }
    S.missaSuja = true; S.mudancas++;
    marcaSalvo('Salvando…'); salvarMissaDepois();
  }

  /* ───────────── desenho de um slide na tela (mesmas medidas do .pptx) ───────────── */
  const SLD = C.SLD;
  const pct = function (v, total) { return (v / total * 100).toFixed(3) + '%'; };
  const cqw = function (emu) { return (emu / SLD.cx * 100).toFixed(3) + 'cqw'; };
  function elSlideNoDoc(doc, d) {
    const mk = function (tag, cls, css) {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (css) e.style.cssText = css;
      return e;
    };
    const el = mk('div', 'slide' + (d.branco ? ' preto' : ''));
    if (d.branco) return el;
    d.formas.forEach(function (f) {
      const pos = 'left:' + pct(f.x, SLD.cx) + ';top:' + pct(f.y, SLD.cy) + ';width:' + pct(f.cx, SLD.cx) + ';height:' + pct(f.cy, SLD.cy) + ';';
      if (f.tipo === 'img') {
        const img = mk('img', 'sl-img', pos);
        img.alt = '';
        Dados.imagem(f.id).then(function (im) { if (im && im.b64) img.src = 'data:image/' + im.ext + ';base64,' + im.b64; else img.classList.add('falta'); });
        el.appendChild(img);
        return;
      }
      const cx = mk('div', 'sl-cx', pos + 'justify-content:' + (f.ancora === 'ctr' ? 'center' : f.ancora === 'b' ? 'flex-end' : 'flex-start') + ';padding:' + cqw(f.ins.t) + ' ' + cqw(f.ins.r) + ' ' + cqw(f.ins.b) + ' ' + cqw(f.ins.l) + ';');
      f.paras.forEach(function (p) {
        const pe = mk('div', 'sl-p', 'text-align:' + (p.algn === 'ctr' ? 'center' : p.algn === 'r' ? 'right' : 'left') + ';font-size:' + (p.pt / 960 * 100).toFixed(3) + 'cqw;line-height:' + (C.FATOR_LINHA * p.esp / 100).toFixed(3) + ';');
        if (!p.runs.length) pe.appendChild(doc.createTextNode(' '));
        p.runs.forEach(function (r) {
          const sp = mk('span', (r.b ? 'b ' : '') + (r.i ? 'i ' : '') + (r.a ? 'az' : ''));
          sp.textContent = r.t;
          pe.appendChild(sp);
        });
        cx.appendChild(pe);
      });
      el.appendChild(cx);
    });
    return el;
  }
  function elSlide(d) { return elSlideNoDoc(document, d); }
  /** prévia de um texto marcado: lista de slides com o tamanho da letra */
  function elPrevia(texto, opcoes) {
    const est = estilo();
    const slides = C.apararBrancos(C.parseTexto(texto));
    const caixa = h('div', { class: 'previa' });
    if (!slides.length) { caixa.appendChild(h('p', { class: 'vazio' }, 'Os slides aparecem aqui conforme você escreve.')); return caixa; }
    slides.forEach(function (s, i) {
      const d = C.desenharSlide(s, { max: est.max, maiusc: est.maiusc, evitarQuebra: est.evitarQuebra, tudoNegrito: !!(opcoes && opcoes.tudoNegrito) });
      const apertado = !d.branco && (d.estourou || d.pt < 36);
      caixa.appendChild(h('figure', { class: 'previa-item' + (apertado ? ' apertado' : '') },
        elSlide(d),
        h('figcaption', null, h('span', { class: 'num' }, String(i + 1)),
          d.branco ? 'slide preto' : (d.pt + ' pt' + (d.estourou ? ' · não cabe: divida em dois slides' : (d.pt < 36 ? ' · texto demais: vale dividir' : ''))))));
    });
    return caixa;
  }


  /* ───────────── helpers visuais de cifras e transposição ───────────── */
  function tomOriginalDoItem(item) {
    if (!item) return '';
    return C.canonizarTom(item.tom) || C.detectarTom(item.cifra) || '';
  }
  function tomDaParte(p, m, item) {
    const orig = tomOriginalDoItem(item);
    const esc = m && m.tons && m.tons[p.k];
    return C.canonizarTom(esc) || orig;
  }
  /** renderiza o texto de uma cifra em um <pre class="cf-pre"> com acordes destacados na cor litúrgica */
  function elCifraPre(texto, classe) {
    const pre = h('pre', { class: classe || 'cf-pre' });
    const linhas = C.limparTextoCifra(texto).split('\n');
    const reIn = /\[([A-G][#b]?(?:\((?:maj|min|dim|aug|sus|add|M|m|[#b+\-°ºø]|\d|\/)+\)|(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\+|-|Δ)|[#b+\-]\d{1,2}|\d{1,2}[#b+\-M]?|\/[#b+\-]?\d{1,2}[#b+\-M]?)*(?:\/[A-G][#b]?)?)\]/g;
    linhas.forEach(function (l, idx) {
      if (idx > 0) pre.appendChild(document.createTextNode('\n'));
      const a = C.analisarLinhaCifra(l);
      if (a.tipo === 'vazia') return;
      if (a.tipo === 'cifra' || a.tipo === 'tom') {
        pre.appendChild(h('span', { class: 'cf-ac' }, l));
      } else if (a.tipo === 'cifra_pref') {
        pre.appendChild(h('span', { class: 'cf-sec' }, a.prefixo));
        pre.appendChild(h('span', { class: 'cf-ac' }, a.corpo));
      } else if (a.tipo === 'secao') {
        pre.appendChild(h('span', { class: 'cf-sec' }, l));
      } else if (a.tipo === 'inline') {
        let ult = 0;
        reIn.lastIndex = 0;
        l.replace(reIn, function (match, ac, off) {
          if (off > ult) pre.appendChild(h('span', { class: 'cf-let' }, l.slice(ult, off)));
          pre.appendChild(h('span', { class: 'cf-ac' }, '[' + ac + ']'));
          ult = off + match.length;
          return match;
        });
        if (ult < l.length) pre.appendChild(h('span', { class: 'cf-let' }, l.slice(ult)));
      } else {
        pre.appendChild(h('span', { class: 'cf-let' }, l));
      }
    });
    return pre;
  }
  /** <select> com todos os tons maiores e menores (para escolher tom original) */
  function selectTodosTons(valor, id, ariaLabel, aoMudar) {
    const canon = C.canonizarTom(valor);
    const sel = h('select', { id: id || null, 'aria-label': ariaLabel || 'Tom', onchange: function (e) { aoMudar(e.target.value); } },
      h('option', { value: '', selected: !canon }, 'Automático / não definido'),
      h('optgroup', { label: 'Tons maiores' }, C.TOMS_MAIORES.map(function (t) { return h('option', { value: t, selected: canon === t }, t); })),
      h('optgroup', { label: 'Tons menores' }, C.TOMS_MENORES.map(function (t) { return h('option', { value: t, selected: canon === t }, t); })));
    return sel;
  }
  /** controle compacto (− [Tom] +) para escolher o tom de uma música numa missa */
  function controleTomParte(p, m, item, desabilitado, aoMudar) {
    const orig = tomOriginalDoItem(item);
    const atual = tomDaParte(p, m, item);
    if (!orig) return null;
    const lista = C.tonsDoMesmoModo(orig);
    const transposto = !!atual && atual !== orig;
    const definir = function (novo) {
      m.tons = m.tons || {};
      if (!novo || novo === orig) delete m.tons[p.k]; else m.tons[p.k] = novo;
      missaMudou();
      if (aoMudar) aoMudar(novo);
    };
    const sel = h('select', { class: 'sel-tom', disabled: !!desabilitado, 'aria-label': 'Tom de ' + (item.titulo || p.nome), title: transposto ? ('Transposto de ' + orig + ' para ' + atual) : ('Tom original: ' + orig),
      onchange: function (e) { definir(e.target.value); } },
      lista.map(function (t) { return h('option', { value: t, selected: t === atual }, t + (t === orig ? ' ★' : '')); }));
    return h('div', { class: 'parte-tom' + (transposto ? ' transposto' : ''), title: transposto ? ('Tom original: ' + orig + ' → tocando em ' + atual) : ('Tom original: ' + orig) },
      h('button', { class: 'bt tom-passo', type: 'button', disabled: !!desabilitado, title: 'Descer meio tom (−½)', 'aria-label': 'Descer meio tom', onclick: function () { definir(C.deslocarTom(atual || orig, -1)); } }, '−'),
      sel,
      h('button', { class: 'bt tom-passo', type: 'button', disabled: !!desabilitado, title: 'Subir meio tom (+½)', 'aria-label': 'Subir meio tom', onclick: function () { definir(C.deslocarTom(atual || orig, 1)); } }, '+'));
  }

  /** extrai dados de cifra de qualquer parte da missa (seja item do banco ou texto do dia como Salmo/Aclamação) */
  function cifraDaParte(p, m, r) {
    if (!r) return null;
    if (r.tipo === 'item' && r.item) {
      const it = r.item;
      const cif = it.cifra || '';
      return {
        cifra: cif,
        tomOrig: cif.trim() ? tomOriginalDoItem(it) : '',
        titulo: it.titulo || 'Sem nome',
        origem: 'item',
        item: it
      };
    }
    if (r.tipo === 'texto') {
      const cif = r.cifra || '';
      const prim = C.textoPuro(r.texto).split('\n').filter(Boolean)[0] || '';
      const tit = prim ? (prim.length > 64 ? prim.slice(0, 61).replace(/\s+\S*$/, '') + '…' : prim) : p.nome;
      return {
        cifra: cif,
        tomOrig: cif.trim() ? (C.canonizarTom(r.tom) || C.detectarTom(cif) || '') : '',
        titulo: tit,
        origem: 'texto',
        item: null
      };
    }
    return null;
  }

  /** janela para colar/editar a cifra de uma parte digitada só para esta missa (ex.: Salmo, Aclamação) */
  function abrirCifraDaParte(p, aoSalvar) {
    const m = S.missa; if (!m) return;
    const eAtual = m.escolhas && m.escolhas[p.k] && m.escolhas[p.k].m === 'texto' ? m.escolhas[p.k] : null;
    const st = {
      cifra: eAtual ? (eAtual.c || '') : '',
      tom: eAtual ? (eAtual.tom || '') : '',
      tomTeste: ''
    };
    const cont = h('div', { class: 'cifra-parte-modal' });
    const previaBox = h('div', { class: 'cifra-previa-box' });
    const boxTeste = h('div', { class: 'campo' });

    const desenharPrevia = function () {
      limpa(previaBox);
      if (!st.cifra.trim()) {
        previaBox.appendChild(h('p', { class: 'vazio' }, 'Cole aqui a cifra completa (ex.: refrão + estrofes do Salmo). Ela vai aparecer no Modo Palco e no Caderno de Cifras sem alterar o banco.'));
        return;
      }
      const orig = C.canonizarTom(st.tom) || C.detectarTom(st.cifra) || '';
      const dest = C.canonizarTom(st.tomTeste) || orig;
      const textoExibido = (orig && dest) ? C.transporCifra(st.cifra, orig, dest) : st.cifra;
      previaBox.appendChild(h('div', { class: 'cifra-previa-cab' },
        h('strong', null, 'Prévia' + (dest && orig && dest !== orig ? ' (teste)' : '')),
        dest ? h('span', { class: 'cf-tom-tag' }, 'Tom: ' + dest + (orig && dest !== orig ? ' (orig. ' + orig + ')' : '')) : null));
      previaBox.appendChild(elCifraPre(textoExibido));
    };
    const refazPrevia = adia(desenharPrevia, 160);

    const selOrig = selectTodosTons(st.tom, 'cp-tom', 'Tom original da cifra', function (v) {
      st.tom = v; st.tomTeste = ''; desenharTeste(); desenharPrevia();
    });
    const desenharTeste = function () {
      limpa(boxTeste);
      const origEf = C.canonizarTom(st.tom) || C.detectarTom(st.cifra) || '';
      if (!origEf) return;
      const dest = C.canonizarTom(st.tomTeste) || origEf;
      const lista = C.tonsDoMesmoModo(origEf);
      boxTeste.appendChild(h('span', null, 'Testar em outro tom'));
      boxTeste.appendChild(h('div', { class: 'cifra-teste' },
        h('button', { class: 'bt mini', type: 'button', onclick: function () { st.tomTeste = C.deslocarTom(dest, -1); desenharTeste(); desenharPrevia(); } }, '−½'),
        h('select', { 'aria-label': 'Testar transposição', onchange: function (e) { st.tomTeste = e.target.value === origEf ? '' : e.target.value; desenharTeste(); desenharPrevia(); } },
          lista.map(function (t) { return h('option', { value: t, selected: t === dest }, t + (t === origEf ? ' ★' : '')); })),
        h('button', { class: 'bt mini', type: 'button', onclick: function () { st.tomTeste = C.deslocarTom(dest, 1); desenharTeste(); desenharPrevia(); } }, '+½')));
    };

    const btDetectar = h('button', { class: 'bt mini', type: 'button', onclick: function () {
      if (!st.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
      const det = C.detectarTom(st.cifra);
      if (!det) { aviso('Não consegui identificar acordes suficientes.', 'erro'); return; }
      st.tom = det; selOrig.value = det; st.tomTeste = ''; desenharTeste(); desenharPrevia();
      aviso('Tom detectado: ' + det);
    } }, 'Detectar');

    const ta = h('textarea', { id: 'cp-cifra', spellcheck: 'false', 'data-foco': true, 'aria-label': 'Cifra de ' + p.nome,
      placeholder: 'Cole a cifra do ' + p.nome + ' (refrão e estrofes):\n\nRefrão:\nG          D/F#      Em7\n  O Senhor é meu pastor, nada me faltará\n\n1.\nC9           G/B       Am7       D7\n  Pelos prados e campinas verdejantes...',
      oninput: function (e) {
        st.cifra = e.target.value;
        if (!st.tom) {
          const det = C.detectarTom(st.cifra);
          if (det) { st.tom = det; selOrig.value = det; }
        }
        desenharTeste(); refazPrevia();
      } });
    ta.value = st.cifra;

    const salvar = function (copiarRefrao) {
      const limpaC = String(st.cifra || '').replace(/\s+$/, '');
      const tomOrigAnt = eAtual ? (C.canonizarTom(eAtual.tom) || C.detectarTom(eAtual.c || '') || '') : '';
      const tomFinal = limpaC ? (C.canonizarTom(st.tom) || C.detectarTom(limpaC) || '') : '';
      let txtSlide = eAtual ? (eAtual.t || '') : '';
      if (copiarRefrao && limpaC) {
        const letra = C.extrairLetraDaCifra(limpaC);
        const primeira = letra.split(/\n\s*\n/).filter(function (b) { return b.trim(); })[0] || '';
        if (primeira) txtSlide = primeira.replace(/^\*/gm, '');
      }
      const novo = { m: 'texto', t: txtSlide };
      if (limpaC) { novo.c = limpaC; if (tomFinal) novo.tom = tomFinal; }
      m.escolhas[p.k] = novo;
      if (m.tons) {
        if (!limpaC) delete m.tons[p.k];
        else if (st.tomTeste && st.tomTeste !== tomFinal) m.tons[p.k] = st.tomTeste;
        else if (tomOrigAnt && tomFinal !== tomOrigAnt) delete m.tons[p.k];
      }
      missaMudou();
      fecharJanela();
      desenharRoteiro();
      desenharTelao();
      aviso(limpaC ? ('Cifra de ' + p.nome + ' salva para esta missa.') : ('Cifra de ' + p.nome + ' removida.'));
      if (aoSalvar) aoSalvar();
    };

    const btPuxarSlide = h('button', { class: 'bt mini', type: 'button', title: 'Salva a cifra e copia a 1ª estrofe (refrão) como texto do slide', onclick: function () {
      if (!st.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
      salvar(true);
    } }, 'Salvar e usar 1ª estrofe no slide');

    desenharTeste();
    desenharPrevia();

    cont.appendChild(h('div', { class: 'cifra-barra' },
      h('div', { class: 'campo' }, h('span', null, 'Tom original'), h('div', { class: 'cifra-teste' }, selOrig, btDetectar)),
      boxTeste,
      h('div', { class: 'campo', style: 'margin-left:auto' }, h('span', null, 'Atalho'), btPuxarSlide)));
    cont.appendChild(h('div', { class: 'cifra-parte-grid' }, ta, previaBox));
    cont.appendChild(h('div', { class: 'linha-botoes fim' },
      st.cifra.trim() ? h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: function () { st.cifra = ''; st.tom = ''; st.tomTeste = ''; salvar(false); } }, 'Limpar cifra') : null,
      h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
      h('button', { class: 'bt primario', type: 'button', onclick: function () { salvar(false); } }, 'Salvar cifra')));

    abrirJanela('Cifra · ' + p.nome + ' (desta missa)', cont, { larga: true });
  }

  /** janela para adicionar ou editar a cifra de uma música do banco ali mesmo (sem sair da tela atual) */
  function abrirCifraDoItem(item, aoSalvar) {
    if (!item || !item.id) return;
    const itAtual = Dados.itens.get(item.id) || item;
    if (!podeEditarItem(itAtual)) {
      abrirJanela('Cifra · ' + (itAtual.titulo || 'Sem nome'), h('div', { class: 'confirma' },
        h('p', null, '★ Este item é oficial da paróquia. Entre como Coordenador para adicionar ou alterar a cifra dele.'),
        h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Fechar'),
          h('button', { class: 'bt primario', type: 'button', onclick: function () { fecharJanela(); abrirModalCoordenador(function () { abrirCifraDoItem(itAtual, aoSalvar); }); } }, 'Entrar como Coordenador'))));
      return;
    }
    const st = {
      cifra: itAtual.cifra || '',
      tom: itAtual.tom || '',
      tomTeste: ''
    };
    const cont = h('div', { class: 'cifra-parte-modal' });
    const previaBox = h('div', { class: 'cifra-previa-box' });
    const boxTeste = h('div', { class: 'campo' });

    const desenharPrevia = function () {
      limpa(previaBox);
      if (!st.cifra.trim()) {
        previaBox.appendChild(h('p', { class: 'vazio' }, 'Cole a cifra ao lado (pode vir direto do CifraClub). Ela será salva no banco para todas as próximas missas.'));
        return;
      }
      const orig = C.canonizarTom(st.tom) || C.detectarTom(st.cifra) || '';
      const dest = C.canonizarTom(st.tomTeste) || orig;
      const textoExibido = (orig && dest) ? C.transporCifra(st.cifra, orig, dest) : st.cifra;
      previaBox.appendChild(h('div', { class: 'cifra-previa-cab' },
        h('strong', null, 'Prévia' + (dest && orig && dest !== orig ? ' (teste)' : '')),
        dest ? h('span', { class: 'cf-tom-tag' }, 'Tom: ' + dest + (orig && dest !== orig ? ' (orig. ' + orig + ')' : '')) : null));
      previaBox.appendChild(elCifraPre(textoExibido));
    };
    const refazPrevia = adia(desenharPrevia, 160);

    const selOrig = selectTodosTons(st.tom, 'ci-tom', 'Tom original da cifra', function (v) {
      st.tom = v; st.tomTeste = ''; desenharTeste(); desenharPrevia();
    });
    const desenharTeste = function () {
      limpa(boxTeste);
      const origEf = C.canonizarTom(st.tom) || C.detectarTom(st.cifra) || '';
      if (!origEf) return;
      const dest = C.canonizarTom(st.tomTeste) || origEf;
      const lista = C.tonsDoMesmoModo(origEf);
      boxTeste.appendChild(h('span', null, 'Testar em outro tom'));
      boxTeste.appendChild(h('div', { class: 'cifra-teste' },
        h('button', { class: 'bt mini', type: 'button', onclick: function () { st.tomTeste = C.deslocarTom(dest, -1); desenharTeste(); desenharPrevia(); } }, '−½'),
        h('select', { 'aria-label': 'Testar transposição', onchange: function (e) { st.tomTeste = e.target.value === origEf ? '' : e.target.value; desenharTeste(); desenharPrevia(); } },
          lista.map(function (t) { return h('option', { value: t, selected: t === dest }, t + (t === origEf ? ' ★' : '')); })),
        h('button', { class: 'bt mini', type: 'button', onclick: function () { st.tomTeste = C.deslocarTom(dest, 1); desenharTeste(); desenharPrevia(); } }, '+½')));
    };

    const btDetectar = h('button', { class: 'bt mini', type: 'button', onclick: function () {
      if (!st.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
      const det = C.detectarTom(st.cifra);
      if (!det) { aviso('Não consegui identificar acordes suficientes.', 'erro'); return; }
      st.tom = det; selOrig.value = det; st.tomTeste = ''; desenharTeste(); desenharPrevia();
      aviso('Tom detectado: ' + det);
    } }, 'Detectar');

    const ta = h('textarea', { id: 'ci-cifra', spellcheck: 'false', 'data-foco': true, 'aria-label': 'Cifra de ' + (itAtual.titulo || 'Sem nome'),
      placeholder: 'Cole a cifra no tom original (por exemplo, direto do CifraClub):\n\n[Intro] G  D/F#  Em7  C9\n\nG          D/F#        Em7\n  Hoje é tempo de louvar a Deus',
      oninput: function (e) {
        st.cifra = e.target.value;
        if (!st.tom) {
          const det = C.detectarTom(st.cifra);
          if (det) { st.tom = det; selOrig.value = det; }
        }
        desenharTeste(); refazPrevia();
      } });
    ta.value = st.cifra;

    const salvar = async function () {
      const limpaC = String(st.cifra || '').replace(/\s+$/, '');
      const tomFinal = limpaC ? (C.canonizarTom(st.tom) || C.detectarTom(limpaC) || '') : '';
      const base = Dados.itens.get(itAtual.id) || itAtual;
      const novo = Object.assign({}, base, { cifra: limpaC, tom: tomFinal });
      try {
        const salvo = await Dados.salvarItem(novo);
        fecharJanela();
        if (S.aba === 'montar') { desenharRoteiro(); desenharTelao(); }
        aviso(limpaC ? ('Cifra de "' + (salvo.titulo || 'item') + '" salva no banco.') : ('Cifra de "' + (salvo.titulo || 'item') + '" removida.'));
        if (aoSalvar) aoSalvar(salvo);
      } catch (e) { aviso(mensagemErro(e), 'erro'); }
    };

    desenharTeste();
    desenharPrevia();

    cont.appendChild(h('div', { class: 'cifra-barra' },
      h('div', { class: 'campo' }, h('span', null, 'Tom original'), h('div', { class: 'cifra-teste' }, selOrig, btDetectar)),
      boxTeste));
    cont.appendChild(h('div', { class: 'cifra-parte-grid' }, ta, previaBox));
    cont.appendChild(h('div', { class: 'linha-botoes fim' },
      st.cifra.trim() ? h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: function () { st.cifra = ''; st.tom = ''; st.tomTeste = ''; salvar(); } }, 'Limpar cifra') : null,
      h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
      h('button', { class: 'bt primario', type: 'button', onclick: salvar }, 'Salvar cifra no banco')));

    abrirJanela('Cifra · ' + (itAtual.titulo || 'Sem nome'), cont, { larga: true });
  }

  /** músicas ativas da missa para o caderno de cifras */
  function musicasParaCifras(m, incluirSemCifra) {
    const uso = usoDosItens(), comCifra = [], semCifra = [];
    roteiro().forEach(function (p) {
      const r = resolver(p, m, uso);
      if (!r.ativo) return;
      const cf = cifraDaParte(p, m, r);
      if (!cf) return;
      if (cf.cifra && cf.cifra.trim()) {
        const tomOrig = cf.tomOrig;
        const tomAtual = tomDaParte(p, m, { tom: tomOrig, cifra: cf.cifra });
        const textoFinal = (tomOrig && tomAtual) ? C.transporCifra(cf.cifra, tomOrig, tomAtual) : cf.cifra;
        comCifra.push({ parte: p, parteNome: p.nome, item: cf.item, origem: cf.origem, titulo: cf.titulo, tomOrig: tomOrig, tomAtual: tomAtual, cifraBase: cf.cifra, textoFinal: textoFinal, semCifra: false });
      } else if (cf.origem === 'item' && !p.fixo) {
        semCifra.push({ parte: p, parteNome: p.nome, item: cf.item, origem: 'item', titulo: cf.titulo, tomOrig: '', tomAtual: '', cifraBase: C.textoPuro(cf.item.texto), textoFinal: C.textoPuro(cf.item.texto), semCifra: true });
      } else if (cf.origem === 'texto' && (p.k === 'salmo' || p.k === 'aclamacao') && r.texto.trim()) {
        semCifra.push({ parte: p, parteNome: p.nome, item: null, origem: 'texto', titulo: cf.titulo, tomOrig: '', tomAtual: '', cifraBase: C.textoPuro(r.texto), textoFinal: C.textoPuro(r.texto), semCifra: true });
      }
    });
    if (!incluirSemCifra) return { musicas: comCifra, faltando: semCifra };
    // mantém a ordem do roteiro quando inclui as sem cifra
    const todas = [];
    const mapa = new Map();
    comCifra.forEach(function (x) { mapa.set(x.parte.k, x); });
    semCifra.forEach(function (x) { mapa.set(x.parte.k, x); });
    roteiro().forEach(function (p) { if (mapa.has(p.k)) todas.push(mapa.get(p.k)); });
    return { musicas: todas, faltando: semCifra };
  }

  function prepararImpressaoCifras(caderno, op) {
    const area = $('#area-impressao'); if (!area) return;
    limpa(area);
    const corHex = '#' + (C.COR_PRINT[caderno.cor] || C.COR_PRINT.verde);
    area.style.setProperty('--imp-cor', corHex);
    area.appendChild(h('header', { class: 'imp-cab' },
      h('div', { class: 'imp-par' }, 'Paróquia Sagrados Corações de Jesus e Maria'),
      h('h1', null, caderno.titulo || 'Missa'),
      h('div', { class: 'imp-sub' }, (caderno.dataBR ? caderno.dataBR + ' · ' : '') + 'Caderno de Cifras')));
    const corpo = h('div', { class: 'imp-corpo tam-' + op.tam + (op.colunas === 2 ? ' duas-col' : '') });
    caderno.musicas.forEach(function (m, idx) {
      const sec = h('section', { class: 'imp-musica' + (op.quebra && idx > 0 ? ' quebra' : '') },
        h('div', { class: 'imp-musica-cab' },
          h('div', null, h('div', { class: 'imp-musica-parte' }, m.parteNome), h('div', { class: 'imp-musica-tit' }, m.titulo)),
          m.tomAtual ? h('div', { class: 'imp-musica-tom' }, 'Tom: ' + m.tomAtual + (m.tomOrig && m.tomOrig !== m.tomAtual ? ' (orig. ' + m.tomOrig + ')' : '')) : null));
      // divide em estrofes para que o navegador não quebre uma estrofe no meio da folha
      String(m.textoFinal || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '').split(/\n\s*\n/).forEach(function (est) {
        if (!est.trim()) return;
        sec.appendChild(h('div', { class: 'imp-bloco' }, elCifraPre(est, 'imp-pre')));
      });
      corpo.appendChild(sec);
    });
    area.appendChild(corpo);
  }

  function abrirCadernoCifras() {
    const m = S.missa; if (!m) return;
    const op = S.cifrasOp;
    if (!op.vista) op.vista = 'split';
    const salvarOp = function () { gravarLocal('cifrasOp', op); };
    const cont = h('div', { class: 'caderno' });
    let selParte = '';

    const montarCaderno = function () {
      const dados = musicasParaCifras(m, op.incluirSemCifra);
      return {
        titulo: m.titulo || 'Missa',
        data: m.data || '',
        dataBR: dataBR(m.data),
        cor: m.cor || 'verde',
        musicas: dados.musicas,
        faltando: dados.faltando
      };
    };

    const criarControlesMusica = function (x) {
      const ctrl = h('div', { class: 'caderno-musica-ctrl' });
      if (!x.semCifra) {
        const fonte = x.item || { titulo: x.titulo, tom: x.tomOrig, cifra: x.cifraBase };
        const ct = controleTomParte(x.parte, m, fonte, false, function () { desenhar(); desenharRoteiro(); });
        if (ct) ctrl.appendChild(ct);
        if (x.tomOrig && x.tomAtual && x.tomAtual !== x.tomOrig) {
          ctrl.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Voltar para o tom original (' + x.tomOrig + ')', onclick: function () {
            if (m.tons) delete m.tons[x.parte.k]; missaMudou(); desenhar(); desenharRoteiro();
          } }, 'Original (' + x.tomOrig + ')'));
        }
      } else {
        ctrl.appendChild(h('span', { class: 'etiqueta' }, 'sem cifra · só letra'));
      }
      ctrl.appendChild(h('button', { class: 'bt quieto mini', type: 'button', onclick: function () {
        if (x.item) abrirCifraDoItem(x.item, function () { abrirCadernoCifras(); });
        else abrirCifraDaParte(x.parte, function () { abrirCadernoCifras(); });
      } }, x.semCifra ? 'Adicionar cifra' : 'Editar'));
      return ctrl;
    };

    const desenhar = function () {
      const navAnt = $('.caderno-nav', cont), lerAnt = $('.caderno-leitura .caderno-musica-corpo', cont), lstAnt = $('.caderno-lista', cont);
      const scNav = navAnt ? navAnt.scrollTop : 0, scLer = lerAnt ? lerAnt.scrollTop : 0, scLst = lstAnt ? lstAnt.scrollTop : 0;

      limpa(cont);
      const cad = montarCaderno();
      const temAlgo = cad.musicas.length > 0;
      if (temAlgo && !cad.musicas.some(function (x) { return x.parte.k === selParte; })) selParte = cad.musicas[0].parte.k;

      const baixarDocx = async function (ev) {
        if (!temAlgo) { aviso('Nenhuma cifra para baixar ainda.', 'erro'); return; }
        if (!window.JSZip) { aviso('Uma parte da página não carregou. Confira a internet e recarregue.', 'erro'); return; }
        const bt = ev.currentTarget, txtOrig = bt.textContent;
        bt.disabled = true; bt.textContent = 'Gerando .docx…';
        try {
          const blob = await C.gerarDocxCifras(cad, { JSZip: window.JSZip, tam: op.tam, colunas: op.colunas, quebra: op.quebra, tipo: 'blob' });
          const nome = nomeSeguro('Cifras - ' + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.docx';
          if (S.missaSuja) salvarMissaDepois.agora();
          if (await entregarArquivo(nome, blob)) aviso('Cifras prontas: ' + nome);
        } catch (e) { console.error(e); aviso('Não foi possível gerar o arquivo .docx.', 'erro'); }
        finally { bt.disabled = false; bt.textContent = txtOrig; }
      };
      const baixarHtml = async function () {
        if (!temAlgo) { aviso('Nenhuma cifra para baixar ainda.', 'erro'); return; }
        const html = C.gerarHtmlCifras(cad, { tam: op.tam, colunas: op.colunas, quebra: op.quebra });
        const nome = nomeSeguro('Cifras - ' + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.html';
        if (await entregarArquivo(nome, new Blob([html], { type: 'text/html;charset=utf-8' }))) aviso('Caderno interativo pronto: ' + nome);
      };
      const baixarTxt = async function () {
        if (!temAlgo) { aviso('Nenhuma cifra para baixar ainda.', 'erro'); return; }
        const txt = C.gerarTxtCifras(cad);
        const nome = nomeSeguro('Cifras - ' + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.txt';
        if (await entregarArquivo(nome, new Blob([txt], { type: 'text/plain;charset=utf-8' }))) aviso('Arquivo .txt pronto: ' + nome);
      };
      const imprimirPdf = function () {
        if (!temAlgo) { aviso('Nenhuma cifra para imprimir.', 'erro'); return; }
        prepararImpressaoCifras(cad, op);
        const titOrig = document.title;
        document.title = nomeSeguro('Cifras - ' + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : ''));
        const restaurar = function () { document.title = titOrig; window.removeEventListener('afterprint', restaurar); };
        window.addEventListener('afterprint', restaurar);
        window.print();
      };
      const copiarTudo = async function () {
        if (!temAlgo) { aviso('Nenhuma cifra para copiar.', 'erro'); return; }
        const txt = C.gerarTxtCifras(cad);
        try { await navigator.clipboard.writeText(txt); aviso('Cifras copiadas para a área de transferência.'); }
        catch (e) { aviso('Não foi possível copiar automaticamente. Use Baixar .txt.', 'erro'); }
      };

      cont.appendChild(h('div', { class: 'caderno-acoes' },
        h('button', { class: 'bt primario', type: 'button', disabled: !temAlgo, onclick: baixarDocx }, 'Baixar .docx (Word)'),
        h('button', { class: 'bt', type: 'button', disabled: !temAlgo, onclick: imprimirPdf }, 'Imprimir / Salvar PDF'),
        h('button', { class: 'bt', type: 'button', disabled: !temAlgo, onclick: baixarHtml }, 'Baixar .html (tablet/celular)'),
        h('button', { class: 'bt', type: 'button', disabled: !temAlgo, onclick: baixarTxt }, 'Baixar .txt'),
        h('button', { class: 'bt quieto', type: 'button', disabled: !temAlgo, onclick: copiarTudo }, 'Copiar texto')));

      cont.appendChild(h('div', { class: 'caderno-opcoes' },
        h('label', null, 'Letra:',
          h('select', { onchange: function (e) { op.tam = e.target.value; salvarOp(); desenhar(); } },
            h('option', { value: 'pequena', selected: op.tam === 'pequena' }, 'Pequena (9 pt)'),
            h('option', { value: 'normal', selected: op.tam === 'normal' }, 'Normal (10,5 pt)'),
            h('option', { value: 'grande', selected: op.tam === 'grande' }, 'Grande (12 pt)'))),
        h('label', null, 'Layout:',
          h('select', { onchange: function (e) { op.colunas = +e.target.value; salvarOp(); desenhar(); } },
            h('option', { value: '1', selected: op.colunas !== 2 }, '1 coluna'),
            h('option', { value: '2', selected: op.colunas === 2 }, '2 colunas'))),
        h('label', null, h('input', { type: 'checkbox', checked: !!op.quebra, onchange: function (e) { op.quebra = e.target.checked; salvarOp(); } }), 'Nova página por música'),
        cad.faltando.length ? h('label', null, h('input', { type: 'checkbox', checked: !!op.incluirSemCifra, onchange: function (e) { op.incluirSemCifra = e.target.checked; salvarOp(); desenhar(); } }), 'Incluir sem cifra') : null,
        temAlgo ? h('div', { class: 'caderno-modo', role: 'tablist', 'aria-label': 'Modo de visualização' },
          h('button', { type: 'button', class: op.vista !== 'completo' ? 'sel' : '', onclick: function () { op.vista = 'split'; salvarOp(); desenhar(); } }, 'Por música'),
          h('button', { type: 'button', class: op.vista === 'completo' ? 'sel' : '', onclick: function () { op.vista = 'completo'; salvarOp(); desenhar(); } }, 'Todas juntas')) : null));

      if (!temAlgo) {
        cont.appendChild(h('div', { class: 'ed-vazio' },
          h('h2', null, 'Nenhuma cifra cadastrada para as músicas desta missa'),
          h('p', null, 'Abra uma música no Banco, clique na aba Cifra, cole a cifra no tom em que você tiver e salve. Depois você pode trocar o tom de cada música aqui e baixar tudo transposto.')));
      } else if (op.vista === 'completo') {
        const lista = h('div', { class: 'caderno-wrap caderno-lista tam-' + op.tam + (op.colunas === 2 ? ' duas-col' : '') });
        cad.musicas.forEach(function (x) {
          lista.appendChild(h('article', { class: 'caderno-musica' },
            h('div', { class: 'caderno-musica-cab' },
              h('div', { class: 'caderno-musica-tit' }, h('small', null, x.parteNome), h('strong', null, x.titulo)),
              criarControlesMusica(x)),
            h('div', { class: 'caderno-musica-corpo' }, elCifraPre(x.textoFinal))));
        });
        cont.appendChild(lista);
        if (scLst) lista.scrollTop = scLst;
      } else {
        const atual = cad.musicas.filter(function (x) { return x.parte.k === selParte; })[0] || cad.musicas[0];
        const nav = h('div', { class: 'caderno-nav', role: 'listbox', 'aria-label': 'Músicas da missa' });
        cad.musicas.forEach(function (x) {
          const ativa = x.parte.k === atual.parte.k;
          const transp = !x.semCifra && x.tomOrig && x.tomAtual && x.tomAtual !== x.tomOrig;
          nav.appendChild(h('button', { type: 'button', class: 'caderno-nav-item' + (ativa ? ' sel' : ''), role: 'option', 'aria-selected': ativa ? 'true' : 'false',
            onclick: function () { selParte = x.parte.k; desenhar(); } },
            h('div', { class: 'caderno-nav-txt' }, h('small', null, x.parteNome), h('strong', null, x.titulo)),
            x.semCifra ? h('span', { class: 'caderno-nav-tom' }, 'letra')
              : (x.tomAtual ? h('span', { class: 'caderno-nav-tom' + (transp ? ' transp' : ''), title: transp ? ('Transposta de ' + x.tomOrig + ' para ' + x.tomAtual) : ('Tom original: ' + x.tomAtual) }, x.tomAtual) : null)));
        });
        const corpoLeitura = h('div', { class: 'caderno-musica-corpo' }, elCifraPre(atual.textoFinal));
        const leitura = h('article', { class: 'caderno-leitura' },
          h('div', { class: 'caderno-musica-cab' },
            h('div', { class: 'caderno-musica-tit' }, h('small', null, atual.parteNome), h('strong', null, atual.titulo)),
            criarControlesMusica(atual)),
          corpoLeitura);
        cont.appendChild(h('div', { class: 'caderno-wrap caderno-split tam-' + op.tam }, nav, leitura));
        if (scNav) nav.scrollTop = scNav;
        if (scLer) corpoLeitura.scrollTop = scLer;
      }

      if (cad.faltando.length && !op.incluirSemCifra) {
        cont.appendChild(h('div', { class: 'caderno-sem-cifra' },
          h('strong', null, plural(cad.faltando.length, 'música desta missa ainda está sem cifra:', 'músicas desta missa ainda estão sem cifra:')),
          cad.faltando.map(function (f) {
            return h('div', { class: 'caderno-sem-cifra-item' },
              h('span', null, f.parteNome + ' — ', h('strong', null, f.titulo)),
              h('button', { class: 'bt mini', type: 'button', onclick: function () { if (f.item) abrirCifraDoItem(f.item, function () { abrirCadernoCifras(); }); else abrirCifraDaParte(f.parte, function () { abrirCadernoCifras(); }); } }, 'Adicionar cifra'));
          })));
      }
    };

    desenhar();
    abrirJanela('Cifras da missa', cont, { extra: true });
  }
  function editarItemNoBanco(id, modo) {
    S.aba = 'banco';
    try { if (location.hash !== '#banco') history.replaceState(null, '', '#banco'); } catch (e) { location.hash = 'banco'; }
    const it = Dados.itens.get(id);
    if (it) {
      S.banco.sel = id;
      S.banco.rascunho = { id: id, titulo: it.titulo || '', parte: it.parte || 'outro', texto: it.texto || '', cifra: it.cifra || '', tom: it.tom || '', obs: it.obs || '', tempos: normalizarTempos(it.tempos), oficial: !!it.oficial };
      S.banco.sujo = false;
      S.banco.modo = modo || 'slides';
      S.banco.tomTeste = '';
    }
    mostrarAba();
  }

  /* ───────────── Modo Palco (músico solo: cifra + controle de slides + telão 2ª tela) ───────────── */
  function textoDoDesenho(d) {
    if (!d || d.branco || !d.formas) return '';
    const out = [];
    d.formas.forEach(function (f) {
      if (f.tipo !== 'texto' || f.papel === 'credito') return;
      (f.paras || []).forEach(function (p) {
        const s = (p.runs || []).map(function (r) { return r.t; }).join('');
        if (s.trim()) out.push(s);
      });
    });
    return out.join(' ');
  }
  function letrasDaEstrofeCifra(est) {
    return C.limparTextoCifra(est).split('\n').filter(function (l) {
      const t = C.analisarLinhaCifra(l).tipo;
      return t === 'letra' || t === 'inline';
    }).map(function (l) { return l.replace(/\[[^\]]+\]/g, ''); }).join(' ');
  }
  function melhorEstrofeParaSlide(estrofesNorm, slideTxt, prog) {
    const sNorm = C.normalizar(slideTxt);
    if (!sNorm || sNorm.length < 4) return -1;
    const sWords = sNorm.split(' ').filter(function (w) { return w.length >= 2; });
    if (!sWords.length) return -1;
    let melhorIdx = -1, melhorScore = 0;
    const total = Math.max(1, estrofesNorm.length - 1);
    estrofesNorm.forEach(function (eNorm, idx) {
      if (!eNorm) return;
      let sc = 0;
      if (eNorm.indexOf(sNorm) >= 0) sc += 1.6;
      else if (sNorm.indexOf(eNorm) >= 0 && eNorm.length >= 8) sc += 1.3;
      const eSet = {};
      eNorm.split(' ').forEach(function (w) { if (w.length >= 2) eSet[w] = true; });
      let hits = 0;
      sWords.forEach(function (w) { if (eSet[w]) hits++; });
      sc += hits / sWords.length;
      if (sc < 0.45) return;
      const dist = Math.abs((idx / total) - prog);
      sc += 0.12 * (1 - dist);
      if (sc > melhorScore) { melhorScore = sc; melhorIdx = idx; }
    });
    return melhorIdx;
  }

  function linkTelaoRemoto(sala) {
    const s = resolverSalaId(sala);
    const base = (location.origin && location.origin !== 'null' ? location.origin + location.pathname : location.href.split('#')[0]).split('?')[0];
    return base + '#telao/' + s;
  }

  function gerarCodigoPareamento() {
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  function salaEstaAoVivo(d) {
    if (!d || !d.ativo) return false;
    const ref = d.heartbeat || d.atualizado || 0;
    return (Date.now() - ref) < 48000;
  }

  function elTelaEspera(titulo, subtitulo, salaNome, codigoPin) {
    const brasao = $('#brasao');
    return h('div', { class: 'remoto-espera' },
      brasao ? h('img', { src: brasao.src, alt: '' }) : null,
      h('h1', null, titulo || estilo().msgEspera || 'Paróquia Sagrados Corações de Jesus e Maria'),
      subtitulo ? h('p', null, subtitulo) : null,
      codigoPin ? h('div', { class: 'remoto-pin-box' },
        h('span', null, (salaNome ? salaNome + ' · ' : '') + 'Código do Telão'),
        h('strong', null, codigoPin)) : null);
  }

  function abrirSeletorTelaoRemoto() {
    const salas = salasTelao();
    if (salas.length <= 1) { abrirTelaoRemoto(salaPadraoId()); return; }
    const listaEl = h('div', { class: 'sala-lista' });
    salas.forEach(function (sl) {
      listaEl.appendChild(h('div', { class: 'sala-card' },
        h('div', { class: 'sala-info' },
          h('strong', null, sl.nome),
          h('small', null, 'Link direto: #telao/' + sl.id)),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt mini', type: 'button', onclick: async function () {
            const url = linkTelaoRemoto(sl.id);
            try { await navigator.clipboard.writeText(url); aviso('Link de ' + sl.nome + ' copiado.'); }
            catch (e) { aviso('Link: ' + url); }
          } }, 'Copiar link'),
          h('button', { class: 'bt mini primario', type: 'button', onclick: function () { fecharJanela(); abrirTelaoRemoto(sl.id); } }, 'Abrir Telão'))));
    });
    abrirJanela('Abrir Telão Remoto · Escolha a sala', h('div', { class: 'pin-form' },
      h('p', { class: 'apagado' }, 'Escolha qual projetor/TV Box esta tela vai representar. Cada sala recebe slides de forma independente.'),
      listaEl));
  }

  let remotoAtivo = null;
  function abrirTelaoRemoto(sala) {
    if (palcoAtivo) palcoAtivo.fechar();
    if (remotoAtivo) remotoAtivo.fechar();
    if (Dados.modo !== 'firebase' || !Dados.fb) {
      aviso('O Telão Remoto precisa do banco online (Firebase) conectado.', 'erro');
      return;
    }
    const salaNorm = resolverSalaId(sala);
    const salaNome = nomeDaSala(salaNorm);
    const codigoLocal = gerarCodigoPareamento();
    try {
      const alvoHash = '#telao/' + salaNorm;
      if (location.hash !== alvoHash) history.replaceState(null, '', alvoHash);
    } catch (e) { /* ok */ }

    const elPalco = h('div', { class: 'remoto-palco' });
    const elDot = h('span', { class: 'palco-dot' });
    const elTxt = h('span', null, salaNome + ' · aguardando transmissão…');
    const salasDisp = salasTelao();
    const selSala = salasDisp.length > 1 ? h('select', { 'aria-label': 'Trocar sala do telão', onclick: function (e) { e.stopPropagation(); }, onchange: function (e) { abrirTelaoRemoto(e.target.value); } },
      salasDisp.map(function (sl) { return h('option', { value: sl.id, selected: sl.id === salaNorm }, sl.nome); })) : null;
    const btFs = h('button', { class: 'bt primario', type: 'button', onclick: function (e) { e.stopPropagation(); toggleFs(); } }, 'Tela cheia');
    const btCopiar = h('button', { class: 'bt', type: 'button', title: 'Copia o link direto deste Telão Remoto', onclick: async function (e) {
      e.stopPropagation();
      const url = linkTelaoRemoto(salaNorm);
      try { await navigator.clipboard.writeText(url); aviso('Link de ' + salaNome + ' copiado.'); }
      catch (err) { aviso('Link: ' + url); }
    } }, 'Copiar link');
    const btSair = h('button', { class: 'bt', type: 'button', onclick: function (e) { e.stopPropagation(); fechar(); } }, 'Sair');
    const elBar = h('div', { class: 'remoto-bar' },
      h('span', { class: 'remoto-st' }, elDot, elTxt),
      selSala, btFs, btCopiar, btSair);
    const raiz = h('div', { class: 'remoto', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Telão Remoto — ' + salaNome }, elPalco, elBar);

    let wakeLock = null;
    const pedirWake = async function () {
      try { if (navigator.wakeLock && navigator.wakeLock.request) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ok */ }
    };
    pedirWake();
    const aoVis = function () { if (document.visibilityState === 'visible') pedirWake(); };
    document.addEventListener('visibilitychange', aoVis);

    let tIdle = 0;
    const mostrarBar = function () {
      elBar.classList.remove('oculto');
      raiz.classList.remove('inativo');
      clearTimeout(tIdle);
      tIdle = setTimeout(function () {
        elBar.classList.add('oculto');
        raiz.classList.add('inativo');
      }, 4000);
    };
    const toggleFs = function () {
      try {
        if (!document.fullscreenElement) raiz.requestFullscreen();
        else document.exitFullscreen();
      } catch (e) { /* ok */ }
    };
    const aoFs = function () {
      btFs.textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia';
    };
    document.addEventListener('fullscreenchange', aoFs);
    raiz.addEventListener('mousemove', mostrarBar);
    raiz.addEventListener('touchstart', mostrarBar, { passive: true });
    raiz.addEventListener('dblclick', toggleFs);
    mostrarBar();

    let ultimoDado = null;
    let ultimoEmissor = '', ultimoSeq = -1;
    const publicarPresencaOciosa = function () {
      if (ultimoDado && salaEstaAoVivo(ultimoDado)) return;
      Dados.fb.doc('telao/' + salaNorm).set({
        ativo: false,
        codigoPareamento: codigoLocal,
        telaOnlineEm: Date.now()
      }, { merge: true }).catch(function () {});
    };

    const desenharEstado = function (d) {
      ultimoDado = d;
      if (d && d.emissorId && typeof d.seq === 'number') {
        if (d.emissorId === ultimoEmissor && d.seq < ultimoSeq) return;
        ultimoEmissor = d.emissorId;
        ultimoSeq = d.seq;
      } else if (!d || !d.ativo) {
        ultimoEmissor = '';
        ultimoSeq = -1;
      }
      limpa(elPalco);
      if (!d || !d.ativo) {
        elDot.className = 'palco-dot';
        elTxt.textContent = salaNome + ' · aguardando transmissão (cód. ' + codigoLocal + ')';
        const pinExibir = estilo().exigirPareamento !== false ? codigoLocal : '';
        elPalco.appendChild(elTelaEspera(estilo().msgEspera || 'Paróquia Sagrados Corações de Jesus e Maria', salaNome + ' · Telão pronto', salaNome, pinExibir));
        if (!d || d.codigoPareamento !== codigoLocal || !d.telaOnlineEm || (Date.now() - d.telaOnlineEm > 30000)) {
          publicarPresencaOciosa();
        }
        return;
      }
      if (d.corDestaque) raiz.style.setProperty('--sl-az', '#' + d.corDestaque);
      else raiz.style.removeProperty('--sl-az');
      elDot.className = 'palco-dot live';
      const posTxt = d.total ? (' · Slide ' + ((d.idx || 0) + 1) + '/' + d.total) : '';
      const pNome = d.parteNome ? (' · ' + d.parteNome) : '';
      const opTxt = d.operadorNome ? (' · ' + d.operadorNome) : '';
      if (d.modoEspera) {
        elTxt.textContent = 'Tela de espera (' + salaNome + '): ' + (d.titulo || 'Missa') + opTxt;
        elPalco.appendChild(elTelaEspera(d.esperaTexto || estilo().msgEspera || 'Paróquia Sagrados Corações de Jesus e Maria', d.titulo || '', salaNome, ''));
      } else {
        elTxt.textContent = (d.blackout ? 'Tela preta' : 'Ao vivo') + ' (' + salaNome + '): ' + (d.titulo || 'Missa') + posTxt + pNome + opTxt;
        const des = (d.blackout || !d.desenho) ? { branco: true, pt: 0, formas: [] } : d.desenho;
        elPalco.appendChild(elSlide(des));
      }
      if (d.alertaTexto && String(d.alertaTexto).trim()) {
        elPalco.appendChild(h('div', { class: 'remoto-alerta' }, String(d.alertaTexto).trim()));
      }
    };
    desenharEstado(null);
    const intPresenca = setInterval(publicarPresencaOciosa, 45000);

    const unsub = Dados.ouvirTelao(salaNorm, desenharEstado, function (e) {
      if (e && e.code === 'permission-denied') {
        aviso('Falta liberar a coleção "telao" nas Regras do Firestore no painel do Firebase.', 'erro');
      } else {
        aviso('Erro na conexão do Telão Remoto. Tentando reconectar…', 'erro');
      }
    });

    const aoTecla = function (e) {
      if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFs(); }
      else if (e.key === 'Escape' && !document.fullscreenElement) { e.preventDefault(); fechar(); }
    };
    document.addEventListener('keydown', aoTecla, true);

    const fechar = function () {
      clearTimeout(tIdle);
      clearInterval(intPresenca);
      try { unsub(); } catch (e) { /* ok */ }
      document.removeEventListener('keydown', aoTecla, true);
      document.removeEventListener('visibilitychange', aoVis);
      document.removeEventListener('fullscreenchange', aoFs);
      try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* ok */ }
      try { if (wakeLock) wakeLock.release(); } catch (e) { /* ok */ }
      raiz.remove();
      remotoAtivo = null;
      try { if (location.hash.indexOf('#telao') === 0) history.replaceState(null, '', '#' + (S.aba || 'montar')); } catch (e) { /* ok */ }
    };

    document.body.appendChild(raiz);
    remotoAtivo = { fechar: fechar, sala: salaNorm };
  }

  let palcoAtivo = null;
  function abrirModoPalco(opcoesPalco) {
    opcoesPalco = (opcoesPalco && typeof opcoesPalco === 'object' && !('target' in opcoesPalco)) ? opcoesPalco : {};
    if (remotoAtivo) { remotoAtivo.fechar(); }
    if (palcoAtivo) { palcoAtivo.fechar(); }
    const m = S.missa; if (!m) return;
    if (S.missaSuja) salvarMissaDepois.agora();
    const montada = C.montarMissa(m.titulo, partesDaMissa(m), estiloDaMissa());
    if (!montada.length) { aviso('Ainda não há slides nesta missa. Escolha as músicas primeiro.', 'erro'); return; }
    S.montada = montada;
    if (S.slideSel >= montada.length) S.slideSel = 0;

    const op = S.palcoOp;
    const salvarOp = function () { gravarLocal('palcoOp', op); };
    const st = {
      idx: S.slideSel,
      blackout: false,
      modoEspera: false,
      alertaTexto: '',
      mousePe: false,
      rolando: false,
      transmitindo: false,
      seguindo: false,
      salaAtual: resolverSalaId(opcoesPalco.sala || S.palcoOp.ultimaSala || salaPadraoId()),
      codigosPareados: lerSessao('pareados', {}) || {},
      heartbeatInt: 0,
      emissorId: novoId('em'),
      seqRemoto: 0,
      inicioTx: 0,
      enviandoRemoto: false,
      pendenteRemoto: false,
      txConfirmadoIdx: -1,
      txConfirmadoBlk: false,
      unsubTx: null,
      unsubSeguir: null,
      remotoDesenho: null,
      ultimoPe: 0,
      parteAtualCifra: '',
      ultimaEstrofeAtiva: -1,
      winTelao: null,
      raf: 0,
      lastTs: 0,
      scrollAcc: 0,
      wakeLock: null,
      relogioInt: 0
    };

    const uso = usoDosItens();
    const mapaPartes = {};
    const listaRoteiro = [];
    const vistos = {};
    roteiro().forEach(function (p) {
      mapaPartes[p.k] = { parte: p, r: resolver(p, m, uso) };
    });
    montada.forEach(function (x, i) {
      if (!vistos[x.parte]) {
        const info = mapaPartes[x.parte];
        const reg = {
          k: x.parte,
          nome: x.parte === 'titulo' ? 'Título' : x.nome,
          item: info && info.r.tipo === 'item' ? info.r.item : null,
          parteObj: info ? info.parte : null,
          firstIdx: i,
          firstContentIdx: x.separador ? -1 : i,
          count: 0
        };
        vistos[x.parte] = reg;
        listaRoteiro.push(reg);
      }
      const reg = vistos[x.parte];
      if (x.separador) {
        x.parteIdx = -1;
      } else {
        x.parteIdx = reg.count;
        reg.count++;
        if (reg.firstContentIdx < 0) reg.firstContentIdx = i;
      }
      x.textoNorm = C.normalizar(textoDoDesenho(x.desenho)).slice(0, 80);
    });

    const el = h('div', { class: 'palco', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Modo Palco' });
    const elRelogio = h('span', { class: 'palco-relogio' });
    const elDotTelao = h('span', { class: 'palco-dot' });
    const btTelao = h('button', { class: 'bt bt-so-desktop', type: 'button', title: 'Abre uma janela limpa no mesmo computador para arrastar ao projetor (Tela 2)', onclick: function (e) { e.currentTarget.blur(); abrirTelao(); } }, elDotTelao, h('span', { id: 'p-telao-txt' }, 'Tela 2 (HDMI)'));

    const podeRemoto = Dados.modo === 'firebase' && !!Dados.fb;
    const elSalaTag = h('span', { class: 'palco-sala-tag' }, 'Local · Ensaio');
    const elDotTx = h('span', { class: 'palco-dot' });
    const btTx = podeRemoto ? h('button', { class: 'bt', type: 'button', title: 'Escolhe a sala do projetor e transmite os slides ao vivo', onclick: function (e) { e.currentTarget.blur(); if (st.transmitindo) alternarTransmitir(false); else abrirModalSalaPalco('transmitir'); } }, elDotTx, h('span', { id: 'p-tx-txt' }, 'Transmitir Telão')) : null;
    const btLinkTx = podeRemoto ? h('button', { class: 'bt oculto', type: 'button', title: 'Copiar link do Telão Remoto desta sala', onclick: async function (e) {
      e.currentTarget.blur();
      const url = linkTelaoRemoto(st.salaAtual);
      try { await navigator.clipboard.writeText(url); aviso('Link de ' + nomeDaSala(st.salaAtual) + ' copiado.'); }
      catch (err) { aviso('Abra no projetor: ' + url); }
    } }, '🔗 Link Telão') : null;
    const elDotSeg = h('span', { class: 'palco-dot' });
    const btSeguir = podeRemoto ? h('button', { class: 'bt', type: 'button', title: 'Acompanha automaticamente o slide que outro músico estiver transmitindo (sua cifra muda junto)', onclick: function (e) { e.currentTarget.blur(); if (st.seguindo) alternarSeguir(false); else abrirModalSalaPalco('seguir'); } }, elDotSeg, h('span', { id: 'p-seg-txt' }, 'Seguir ao vivo')) : null;

    const btEspera = h('button', { class: 'bt', type: 'button', title: 'Exibe o brasão da paróquia no telão antes/depois da missa (atalho: W)', onclick: function (e) { e.currentTarget.blur(); alternarEspera(); } }, 'Espera (W)');
    const btAlerta = h('button', { class: 'bt', type: 'button', title: 'Envia um aviso discreto no rodapé do telão sem sair do slide atual', onclick: function (e) { e.currentTarget.blur(); abrirModalAlertaPalco(); } }, 'Aviso');
    const btPreto = h('button', { class: 'bt', type: 'button', title: 'Deixa o telão todo preto sem perder o slide atual (atalho: B)', onclick: function (e) { e.currentTarget.blur(); alternarBlackout(); } }, 'Tela preta (B)');
    const btPe = h('button', { class: 'bt bt-so-desktop', type: 'button', title: 'Ativa o controle pelo pé (mouse ou pedal): clique esquerdo avança, direito volta (atalho: M)', onclick: function (e) { e.currentTarget.blur(); alternarMousePe(); } }, 'Modo Pedal (M)');
    const btRotMob = h('button', { class: 'bt bt-palco-rot', type: 'button', title: 'Pular para qualquer música ou parte da missa', onclick: function (e) { e.currentTarget.blur(); abrirRoteiroMobile(); } }, '📋 Roteiro');
    const btSair = h('button', { class: 'bt quieto', type: 'button', onclick: function () { fechar(); } }, 'Sair (Esc)');

    const elAvisoVivo = h('div', { class: 'palco-aviso-vivo oculto' });
    const elCifraCab = h('div', { class: 'palco-cifra-cab' });
    const elCifraCorpo = h('div', { class: 'palco-cifra-corpo' });
    const elSlideAtualBox = h('div', { class: 'palco-slide-atual' });
    const elBadgeAr = h('span', { class: 'palco-badge-ar' }, 'NO AR');
    const elContAr = h('span', null);
    const btAnt = h('button', { class: 'bt', type: 'button', onclick: function (e) { e.currentTarget.blur(); irSlide(st.idx - 1); } }, '‹ Anterior');
    const btProx = h('button', { class: 'bt primario', type: 'button', onclick: function (e) { e.currentTarget.blur(); irSlide(st.idx + 1); } }, 'Próximo ›');
    const elProxSlide = h('div', { class: 'palco-prox-wrap' });
    const elRoteiro = h('div', { class: 'palco-roteiro' });

    // Gesto de deslizar (swipe) na prévia do slide no tablet/celular
    let touchX0 = 0, touchY0 = 0;
    elSlideAtualBox.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length === 1) { touchX0 = e.touches[0].clientX; touchY0 = e.touches[0].clientY; }
    }, { passive: true });
    elSlideAtualBox.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchX0;
      const dy = e.changedTouches[0].clientY - touchY0;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) irSlide(st.idx + 1); else irSlide(st.idx - 1);
      }
    }, { passive: true });

    el.appendChild(h('header', { class: 'palco-topo' },
      h('div', { class: 'palco-tit' }, h('strong', null, m.titulo || 'Missa'), elSalaTag, elRelogio),
      h('div', { class: 'palco-ctrl' }, btRotMob, btTx, btLinkTx, btSeguir, btEspera, btAlerta, btPreto, btTelao, btPe, btSair)));
    el.appendChild(elAvisoVivo);

    el.appendChild(h('div', { class: 'palco-corpo' },
      h('section', { class: 'palco-cifra', 'aria-label': 'Cifra da música atual' }, elCifraCab, elCifraCorpo),
      h('aside', { class: 'palco-dir', 'aria-label': 'Controle dos slides' },
        h('div', { class: 'palco-card palco-card-ar' },
          h('div', { class: 'palco-card-cab' }, elBadgeAr, elContAr),
          elSlideAtualBox,
          h('div', { class: 'palco-nav-bts' }, btAnt, btProx)),
        h('div', { class: 'palco-card palco-card-prox' },
          h('div', { class: 'palco-card-cab' }, h('span', null, 'Próximo slide')),
          elProxSlide),
        elRoteiro,
        h('div', { class: 'palco-dica' }, '→ / Espaço / PgDn: Próximo · ← / PgUp: Voltar · B: Tela preta · R: Rolar cifra · M: Modo Pedal'))));

    // Camada de captura para o Modo Pedal
    const capaPe = h('div', { class: 'palco-pe-capa oculto' },
      h('div', { class: 'palco-pe-aviso', onmousedown: function (e) { e.stopPropagation(); }, onclick: function (e) { e.stopPropagation(); }, oncontextmenu: function (e) { e.preventDefault(); e.stopPropagation(); } },
        h('strong', null, 'MODO PEDAL ATIVO'),
        h('span', null, 'Clique esquerdo: Próximo · Direito: Voltar · Meio: Tela preta'),
        h('button', { class: 'bt mini primario', type: 'button', onclick: function () { alternarMousePe(false); } }, 'Desativar (Esc)')));
    capaPe.addEventListener('mousedown', function (e) {
      e.preventDefault(); e.stopPropagation();
      const agora = Date.now();
      if (agora - st.ultimoPe < 320) return;
      st.ultimoPe = agora;
      if (e.button === 0) irSlide(st.idx + 1);
      else if (e.button === 2) irSlide(st.idx - 1);
      else if (e.button === 1) alternarBlackout();
    });
    capaPe.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });

    const atualizaRelogio = function () {
      const d = new Date();
      elRelogio.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    };
    atualizaRelogio();
    st.relogioInt = setInterval(atualizaRelogio, 15000);

    // Wake Lock para não apagar a tela durante a missa
    const pedirWake = async function () {
      try { if (navigator.wakeLock && navigator.wakeLock.request) st.wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ok */ }
    };
    pedirWake();
    const aoVis = function () { if (document.visibilityState === 'visible') pedirWake(); };
    document.addEventListener('visibilitychange', aoVis);

    const atualizarStatusTelao = function () {
      const aberto = !!(st.winTelao && !st.winTelao.closed);
      elDotTelao.classList.toggle('on', aberto);
      const t = $('#p-telao-txt', btTelao);
      if (t) t.textContent = aberto ? 'Tela 2 ativa' : 'Tela 2 (HDMI)';
      btTelao.classList.toggle('ativo', aberto);
    };

    const atualizarContadorAr = function () {
      const base = (st.idx + 1) + ' / ' + montada.length;
      if (st.transmitindo) {
        const ok = st.txConfirmadoIdx === st.idx && st.txConfirmadoBlk === !!st.blackout;
        elContAr.textContent = base + (ok ? ' · Telão ✓' : ' · enviando…');
      } else {
        elContAr.textContent = base;
      }
    };

    const nomeOperadorAtual = function () {
      const nm = nomeUsuarioAtual();
      const min = (m.ministerio || '').trim();
      if (nm && min) return nm + ' · ' + min;
      return nm || min || 'Operador';
    };

    const montarPayloadRemoto = function (ativoFlag) {
      const cur = montada[st.idx];
      st.seqRemoto++;
      if (ativoFlag === false) {
        return { ativo: false, blackout: true, modoEspera: false, alertaTexto: '', emissorId: st.emissorId, seq: st.seqRemoto };
      }
      return {
        ativo: true,
        sala: st.salaAtual,
        missaId: m.id,
        titulo: m.titulo || 'Missa',
        operadorUid: Dados.usuario ? Dados.usuario.uid : '',
        operadorNome: nomeOperadorAtual(),
        heartbeat: Date.now(),
        idx: st.idx,
        total: montada.length,
        parte: cur ? cur.parte : '',
        parteNome: cur ? cur.nome : '',
        parteIdx: cur && typeof cur.parteIdx === 'number' ? cur.parteIdx : -1,
        separador: !!(cur && cur.separador),
        textoNorm: cur ? (cur.textoNorm || '') : '',
        blackout: !!st.blackout,
        modoEspera: !!st.modoEspera,
        esperaTexto: estilo().msgEspera || 'Paróquia Sagrados Corações de Jesus e Maria',
        alertaTexto: st.alertaTexto || '',
        corDestaque: corDestaque() || '',
        desenho: (st.blackout || st.modoEspera || !cur) ? { branco: true, pt: 0, formas: [] } : cur.desenho,
        emissorId: st.emissorId,
        seq: st.seqRemoto
      };
    };

    // Fila serial: garante que o Firestore sempre receba os slides na ordem exata e termine no st.idx atual
    const drenarEnvioRemoto = async function () {
      if (!podeRemoto || st.enviandoRemoto) return;
      st.enviandoRemoto = true;
      try {
        while (st.pendenteRemoto && st.transmitindo) {
          st.pendenteRemoto = false;
          const payload = montarPayloadRemoto(true);
          try {
            await Dados.enviarTelao(st.salaAtual, payload);
          } catch (e) {
            console.error('telao remoto', e);
            if (e && e.code === 'permission-denied') {
              st.transmitindo = false;
              st.pendenteRemoto = false;
              encerrarOuvinteTx();
              atualizarBotoesRemoto();
              aviso('Sem permissão para transmitir no Telão. Verifique seu login ou as regras do Firestore.', 'erro');
              break;
            }
          }
        }
      } finally {
        st.enviandoRemoto = false;
        if (st.pendenteRemoto && st.transmitindo) drenarEnvioRemoto();
      }
    };

    const agendarEnvioRemoto = function () {
      if (!st.transmitindo) return;
      st.pendenteRemoto = true;
      atualizarContadorAr();
      drenarEnvioRemoto();
    };

    const atualizarBotoesRemoto = function () {
      if (btTx) {
        btTx.classList.toggle('ativo', st.transmitindo);
        elDotTx.className = 'palco-dot' + (st.transmitindo ? ' live' : '');
        const t = $('#p-tx-txt', btTx);
        if (t) t.textContent = st.transmitindo ? ('Ao vivo · ' + nomeDaSala(st.salaAtual)) : 'Transmitir Telão';
      }
      if (btLinkTx) btLinkTx.classList.toggle('oculto', !st.transmitindo);
      if (btSeguir) {
        btSeguir.classList.toggle('ativo', st.seguindo);
        elDotSeg.className = 'palco-dot' + (st.seguindo ? ' follow' : '');
        const t = $('#p-seg-txt', btSeguir);
        if (t) t.textContent = st.seguindo ? ('Seguindo · ' + nomeDaSala(st.salaAtual)) : 'Seguir ao vivo';
      }
      if (elSalaTag) {
        elSalaTag.className = 'palco-sala-tag' + (st.transmitindo ? ' live' : (st.seguindo ? ' follow' : ''));
        elSalaTag.textContent = st.transmitindo ? ('● NO AR · ' + nomeDaSala(st.salaAtual)) : (st.seguindo ? ('👁 SEGUINDO · ' + nomeDaSala(st.salaAtual)) : 'Local · Ensaio');
      }
      atualizarContadorAr();
    };

    const encerrarOuvinteTx = function () {
      if (st.unsubTx) { try { st.unsubTx(); } catch (e) { /* ok */ } st.unsubTx = null; }
      if (st.heartbeatInt) { clearInterval(st.heartbeatInt); st.heartbeatInt = 0; }
      st.txConfirmadoIdx = -1;
    };

    const alternarTransmitir = function (forcar, salaEscolhida) {
      if (!podeRemoto) return;
      const novo = typeof forcar === 'boolean' ? forcar : !st.transmitindo;
      if (novo && st.seguindo) alternarSeguir(false);
      if (novo && salaEscolhida) {
        st.salaAtual = resolverSalaId(salaEscolhida);
        op.ultimaSala = st.salaAtual;
        salvarOp();
      }
      const salaAnterior = st.salaAtual;
      st.transmitindo = novo;
      st.pendenteRemoto = false;
      encerrarOuvinteTx();
      atualizarBotoesRemoto();
      if (st.transmitindo) {
        st.inicioTx = Date.now();
        st.unsubTx = Dados.ouvirTelao(st.salaAtual, function (d) {
          if (!st.transmitindo || !d) return;
          if (d.emissorId === st.emissorId) {
            st.txConfirmadoIdx = Number(d.idx);
            st.txConfirmadoBlk = !!d.blackout;
            atualizarContadorAr();
          } else if (d.ativo && d.emissorId && (d.atualizado || 0) > st.inicioTx + 600) {
            st.transmitindo = false;
            st.pendenteRemoto = false;
            encerrarOuvinteTx();
            atualizarBotoesRemoto();
            aviso((d.operadorNome || 'Outro aparelho') + ' assumiu o Telão de ' + nomeDaSala(st.salaAtual) + '. Transmissão pausada aqui.', 'erro');
          }
        });
        st.heartbeatInt = setInterval(function () {
          if (!st.transmitindo) return;
          Dados.enviarTelao(st.salaAtual, { heartbeat: Date.now() }, true).catch(function () {});
        }, 20000);
        agendarEnvioRemoto();
        aviso('Transmitindo ao vivo para ' + nomeDaSala(st.salaAtual) + '!');
      } else {
        Dados.enviarTelao(salaAnterior, montarPayloadRemoto(false)).catch(function () {});
        aviso('Transmissão para ' + nomeDaSala(salaAnterior) + ' encerrada.');
      }
    };

    const abrirModalSalaPalco = async function (intencao) {
      if (!podeRemoto) return;
      const salas = salasTelao();
      const wrap = h('div', { class: 'pin-form' }, h('p', { class: 'apagado' }, 'Verificando status das salas ao vivo…'));
      abrirJanela(intencao === 'transmitir' ? 'Transmitir para o Telão' : 'Seguir Telão ao vivo', wrap);

      const estados = await Promise.all(salas.map(async function (sl) {
        const d = await Dados.lerTelao(sl.id);
        return { sala: sl, dado: d };
      }));

      // Se for "seguir" e houver apenas 1 sala ao vivo, conecta direto sem clique extra
      if (intencao === 'seguir') {
        const vivas = estados.filter(function (x) { return salaEstaAoVivo(x.dado); });
        if (vivas.length === 1) {
          fecharJanela();
          alternarSeguir(true, vivas[0].sala.id);
          return;
        }
      }

      const tentarIniciarTx = function (item) {
        if (!ehUsuarioAprovado()) {
          aviso('Entre com uma conta aprovada para transmitir ao vivo para o Telão.', 'erro');
          fecharJanela();
          abrirModalConta();
          return;
        }
        const d = item.dado;
        const sl = item.sala;
        const ocupada = salaEstaAoVivo(d) && d.emissorId !== st.emissorId;
        const mesmoOperador = !!(ocupada && d && d.operadorUid && Dados.usuario && d.operadorUid === Dados.usuario.uid);
        const podeAssumir = ehAdmin() || mesmoOperador;
        const pinTela = (!ocupada && d && d.codigoPareamento && d.telaOnlineEm && (Date.now() - d.telaOnlineEm < 150000)) ? String(d.codigoPareamento) : '';
        const precisaPin = estilo().exigirPareamento !== false && !!pinTela && st.codigosPareados[sl.id] !== pinTela;

        if (!ocupada && !precisaPin) {
          fecharJanela();
          alternarTransmitir(true, sl.id);
          return;
        }

        // Mostra confirmação de sala ocupada OU campo de código de pareamento
        const box = h('div', { class: 'pin-form' });
        if (ocupada) {
          box.appendChild(h('p', null,
            h('strong', null, (d.operadorNome || 'Outro operador')),
            ' já está controlando o Telão de ',
            h('strong', null, sl.nome),
            d.titulo ? (' (' + d.titulo + ')') : '',
            '.'));
          box.appendChild(h('p', { class: 'apagado' }, podeAssumir
            ? 'Se você está tocando na mesma missa, use "Acompanhar ao vivo". Como Administrador (ou mesmo operador), você também pode assumir o controle.'
            : 'Para não derrubar a projeção ao vivo, apenas um Administrador pode assumir uma sala em uso. Use "Acompanhar ao vivo" para seguir os slides com sua cifra.'));
          box.appendChild(h('div', { class: 'linha-botoes fim' },
            h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Fechar'),
            h('button', { class: 'bt primario', type: 'button', onclick: function () { fecharJanela(); alternarSeguir(true, sl.id); } }, 'Acompanhar ao vivo (Seguidor)'),
            podeAssumir ? h('button', { class: 'bt perigo', type: 'button', onclick: function () { fecharJanela(); alternarTransmitir(true, sl.id); } }, mesmoOperador ? 'Retomar controle' : 'Assumir controle (Admin)') : null));
          abrirJanela('Telão já em uso · ' + sl.nome, box);
          return;
        }

        const inpCod = h('input', { type: 'text', inputmode: 'numeric', maxlength: '4', class: 'pin-input', placeholder: '0000', autocomplete: 'off', 'data-foco': true });
        const erroCod = h('p', { class: 'erro' });
        const validar = function () {
          const v = inpCod.value.trim();
          if (v !== pinTela) { erroCod.textContent = 'Código incorreto. Confira os 4 dígitos no canto da tela do projetor.'; inpCod.select(); return; }
          st.codigosPareados[sl.id] = pinTela;
          gravarSessao('pareados', st.codigosPareados);
          fecharJanela();
          alternarTransmitir(true, sl.id);
        };
        inpCod.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); validar(); } });
        box.appendChild(h('p', null, 'Para evitar que alguém em casa derrube o projetor por engano, digite o código de 4 dígitos que está aparecendo na tela de ', h('strong', null, sl.nome), ':'));
        box.appendChild(h('label', { class: 'campo' }, h('span', null, 'Código do projetor'), inpCod));
        box.appendChild(erroCod);
        box.appendChild(h('div', { class: 'linha-botoes fim' },
          ehCoordenador() ? h('button', { class: 'bt quieto', type: 'button', style: 'margin-right:auto', onclick: function () { fecharJanela(); alternarTransmitir(true, sl.id); } }, 'Transmitir sem código (Coord.)') : null,
          h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
          h('button', { class: 'bt primario', type: 'button', onclick: validar }, 'Conectar e transmitir')));
        abrirJanela('Parear com ' + sl.nome, box);
      };

      limpa(wrap);
      wrap.appendChild(h('p', { class: 'apagado' }, intencao === 'transmitir'
        ? 'Escolha para qual sala você vai enviar os slides. O sistema avisa automaticamente se outra pessoa já estiver no ar.'
        : 'Escolha qual sala você quer acompanhar. Suas cifras vão mudar automaticamente conforme os slides passam no telão.'));
      const lista = h('div', { class: 'sala-lista' });
      estados.forEach(function (item) {
        const sl = item.sala, d = item.dado;
        const ocupada = salaEstaAoVivo(d) && d.emissorId !== st.emissorId;
        const telaPronta = !ocupada && d && d.codigoPareamento && d.telaOnlineEm && (Date.now() - d.telaOnlineEm < 150000);
        const cls = ocupada ? ' ocupada' : (telaPronta ? ' online' : '');
        const badge = ocupada
          ? h('span', { class: 'sala-badge ocupada' }, '🔴 Ao vivo: ' + (d.operadorNome || 'Em uso'))
          : (telaPronta ? h('span', { class: 'sala-badge pronta' }, '🟢 Projetor ligado · aguardando') : h('span', { class: 'sala-badge livre' }, '⚪ Livre'));
        const det = ocupada
          ? (d.titulo ? ('Missa: ' + d.titulo + ' · Slide ' + ((d.idx || 0) + 1) + '/' + (d.total || '?')) : 'Transmissão ativa')
          : (telaPronta ? 'Exibindo código de pareamento na tela' : 'Nenhum projetor conectado agora (pode iniciar antes)');
        const acoes = h('div', { class: 'linha-botoes' });
        if (intencao === 'transmitir') {
          const mesmoOp = !!(ocupada && d && d.operadorUid && Dados.usuario && d.operadorUid === Dados.usuario.uid);
          if (ocupada) {
            acoes.appendChild(h('button', { class: 'bt mini primario', type: 'button', onclick: function () { fecharJanela(); alternarSeguir(true, sl.id); } }, 'Acompanhar'));
            if (ehAdmin() || mesmoOp) {
              acoes.appendChild(h('button', { class: 'bt mini quieto perigo', type: 'button', onclick: function () { tentarIniciarTx(item); } }, mesmoOp ? 'Retomar' : 'Assumir (Admin)'));
            }
          } else {
            acoes.appendChild(h('button', { class: 'bt mini primario', type: 'button', onclick: function () { tentarIniciarTx(item); } }, 'Transmitir aqui'));
          }
        } else {
          acoes.appendChild(h('button', { class: 'bt mini ' + (ocupada ? 'primario' : ''), type: 'button', onclick: function () { fecharJanela(); alternarSeguir(true, sl.id); } }, ocupada ? 'Seguir ao vivo' : 'Aguardar nesta sala'));
        }
        lista.appendChild(h('div', { class: 'sala-card' + cls },
          h('div', { class: 'sala-info' }, h('strong', null, sl.nome), badge, h('small', null, det)),
          acoes));
      });
      wrap.appendChild(lista);
    };

    const abrirModalAlertaPalco = function () {
      const inp = h('input', { type: 'text', value: st.alertaTexto || '', placeholder: 'Ex.: Veículo prata placa ABC-1234 está bloqueando a saída', 'data-foco': true });
      const aplicar = function (txt) {
        st.alertaTexto = String(txt || '').trim();
        btAlerta.classList.toggle('alerta', !!st.alertaTexto);
        btAlerta.textContent = st.alertaTexto ? 'Aviso ●' : 'Aviso';
        fecharJanela();
        empurrarTelao();
        aviso(st.alertaTexto ? 'Aviso exibido no rodapé do telão.' : 'Aviso removido do telão.');
      };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); aplicar(inp.value); } });
      abrirJanela('Aviso rápido no Telão (rodapé)', h('div', { class: 'pin-form' },
        h('p', { class: 'apagado' }, 'Exibe uma faixa discreta na parte inferior do telão sem sair do slide atual da missa.'),
        h('label', { class: 'campo' }, h('span', null, 'Mensagem do aviso'), inp),
        h('div', { class: 'linha-botoes fim' },
          st.alertaTexto ? h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: function () { aplicar(''); } }, 'Remover aviso') : null,
          h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
          h('button', { class: 'bt primario', type: 'button', onclick: function () { aplicar(inp.value); } }, 'Exibir no telão'))));
    };

    const encontrarSlideLocalParaRemoto = function (d) {
      if (!d) return st.idx;
      if (d.parte) {
        if (typeof d.parteIdx === 'number') {
          const exato = montada.findIndex(function (x) {
            return x.parte === d.parte && !!x.separador === !!d.separador && x.parteIdx === d.parteIdx;
          });
          if (exato >= 0) return exato;
        }
        if (d.textoNorm) {
          const porTxt = montada.findIndex(function (x) {
            return x.parte === d.parte && x.textoNorm && x.textoNorm === d.textoNorm;
          });
          if (porTxt >= 0) return porTxt;
        }
      }
      return Math.max(0, Math.min(montada.length - 1, Number(d.idx) || 0));
    };

    const alternarSeguir = function (forcar, salaEscolhida) {
      if (!podeRemoto) return;
      const novo = typeof forcar === 'boolean' ? forcar : !st.seguindo;
      if (novo && st.transmitindo) alternarTransmitir(false);
      if (novo && salaEscolhida) {
        st.salaAtual = resolverSalaId(salaEscolhida);
        op.ultimaSala = st.salaAtual;
        salvarOp();
      }
      if (st.unsubSeguir) { try { st.unsubSeguir(); } catch (e) { /* ok */ } st.unsubSeguir = null; }
      st.remotoDesenho = null;
      elAvisoVivo.classList.add('oculto');
      limpa(elAvisoVivo);
      st.seguindo = novo;
      atualizarBotoesRemoto();
      if (!st.seguindo) { atualizarTelaPalco(); aviso('Modo seguir ao vivo desativado.'); return; }
      aviso('Seguindo ' + nomeDaSala(st.salaAtual) + ': sua cifra vai acompanhar o telão.');
      let segEmissor = '', segSeq = -1;
      st.unsubSeguir = Dados.ouvirTelao(st.salaAtual, function (d) {
        if (!st.seguindo || !d || !d.ativo || d.emissorId === st.emissorId) return;
        if (d.emissorId && typeof d.seq === 'number') {
          if (d.emissorId === segEmissor && d.seq < segSeq) return;
          segEmissor = d.emissorId;
          segSeq = d.seq;
        }
        if (d.missaId && d.missaId !== m.id) {
          const outra = Dados.missas.get(d.missaId);
          limpa(elAvisoVivo);
          elAvisoVivo.appendChild(h('span', null, 'Ao vivo em ' + nomeDaSala(st.salaAtual) + ': ', h('strong', null, d.titulo || 'outra missa')));
          if (outra) {
            elAvisoVivo.appendChild(h('button', { class: 'bt mini primario', type: 'button', onclick: function () {
              fechar();
              abrirMissa(outra);
              setTimeout(function () { abrirModoPalco({ seguir: true, sala: st.salaAtual }); }, 60);
            } }, 'Abrir e acompanhar'));
          }
          elAvisoVivo.classList.remove('oculto');
          return;
        }
        elAvisoVivo.classList.add('oculto');
        const novoIdx = encontrarSlideLocalParaRemoto(d);
        const novoBlk = !!d.blackout;
        st.remotoDesenho = d.desenho || null;
        if (novoIdx !== st.idx || novoBlk !== st.blackout || st.remotoDesenho) {
          st.idx = novoIdx;
          st.blackout = novoBlk;
          atualizarTelaPalco();
        }
      }, function (e) {
        if (e && e.code === 'permission-denied') {
          st.seguindo = false;
          atualizarBotoesRemoto();
          aviso('Falta liberar a coleção "telao" nas Regras do Firestore.', 'erro');
        }
      });
    };

    const empurrarTelao = function () {
      atualizarStatusTelao();
      agendarEnvioRemoto();
      if (!st.winTelao || st.winTelao.closed) return;
      try {
        const wdoc = st.winTelao.document;
        const c = corDestaque();
        if (c) wdoc.documentElement.style.setProperty('--sl-az', '#' + c);
        else wdoc.documentElement.style.removeProperty('--sl-az');
        const box = wdoc.getElementById('proj-palco');
        if (!box) return;
        while (box.firstChild) box.removeChild(box.firstChild);
        if (st.modoEspera) {
          const esp = wdoc.createElement('div');
          esp.className = 'proj-espera';
          const br = $('#brasao');
          if (br) { const im = wdoc.createElement('img'); im.src = br.src; esp.appendChild(im); }
          const h1 = wdoc.createElement('h1'); h1.textContent = estilo().msgEspera || 'Paróquia Sagrados Corações de Jesus e Maria'; esp.appendChild(h1);
          if (m.titulo) { const p = wdoc.createElement('p'); p.textContent = m.titulo; esp.appendChild(p); }
          box.appendChild(esp);
        } else {
          const cur = montada[st.idx];
          const des = (st.blackout || !cur) ? { branco: true, pt: 0, formas: [] } : cur.desenho;
          box.appendChild(elSlideNoDoc(wdoc, des));
        }
        if (st.alertaTexto && st.alertaTexto.trim()) {
          const al = wdoc.createElement('div');
          al.className = 'proj-alerta';
          al.textContent = st.alertaTexto.trim();
          box.appendChild(al);
        }
      } catch (e) { /* janela pode ter sido fechada */ }
    };

    const abrirTelao = function () {
      if (st.winTelao && !st.winTelao.closed) {
        st.winTelao.focus();
        empurrarTelao();
        return;
      }
      const w = window.open('', 'telao-slides-missa', 'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no');
      if (!w) { aviso('O navegador bloqueou a janela do telão. Libere pop-ups para esta página e clique de novo.', 'erro'); return; }
      st.winTelao = w;
      const htmlProj = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Telão — Slides da Missa</title><style>' +
        '*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center;font-family:Arial,"Liberation Sans",Helvetica,sans-serif;user-select:none}' +
        '#proj-palco{width:min(100vw,calc(100vh * 16 / 9));height:min(100vh,calc(100vw * 9 / 16));position:relative}' +
        '.slide{position:relative;width:100%;height:100%;overflow:hidden;background:#000;color:#fff;container-type:inline-size;font-family:Arial,"Liberation Sans",Helvetica,sans-serif}' +
        '.sl-cx{position:absolute;display:flex;flex-direction:column}.sl-p{margin:0;overflow-wrap:break-word}.sl-p .b{font-weight:700}.sl-p .i{font-style:italic}.sl-p .az{color:var(--sl-az,#7CC7FF)}.sl-img{position:absolute;object-fit:fill}' +
        '#proj-bar{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:999px;background:rgba(20,18,12,.88);border:1px solid #514a31;color:#f5f1dd;font:500 14px/1.2 "Segoe UI",Arial,sans-serif;transition:opacity .3s}' +
        '#proj-bar button{padding:6px 12px;border-radius:999px;border:0;background:#6FCBA4;color:#0f1410;font:700 13px inherit;cursor:pointer}' +
        '#proj-bar.oculto{opacity:0;pointer-events:none}:fullscreen #proj-bar{display:none!important}' +
        '.proj-espera{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;text-align:center;background:radial-gradient(circle,#1b1810,#070604 75%);color:#f5f1dd;padding:5%}' +
        '.proj-espera img{width:180px;height:180px;border-radius:50%;background:#fdfce0;box-shadow:0 0 0 3px rgba(253,193,11,.45)}' +
        '.proj-espera h1{margin:0;font:700 42px/1.15 Georgia,serif}.proj-espera p{margin:0;font:500 24px/1.3 Arial,sans-serif;color:#cfc6a6}' +
        '.proj-alerta{position:absolute;left:3%;right:3%;bottom:3.5%;padding:14px 24px;border-radius:10px;background:rgba(15,13,9,.92);border:2px solid var(--sl-az,#FDC10B);color:#fff;text-align:center;font:700 30px/1.25 Arial,sans-serif}' +
        '</style></head><body>' +
        '<div id="proj-bar"><span>Arraste esta janela para o projetor</span><button id="proj-fs" type="button">Tela cheia</button></div>' +
        '<div id="proj-palco"></div></body></html>';
      w.document.open();
      w.document.write(htmlProj);
      w.document.close();

      const bar = w.document.getElementById('proj-bar');
      const btFs = w.document.getElementById('proj-fs');
      let tIdle = 0;
      const mostrarBar = function () {
        if (!bar) return;
        bar.classList.remove('oculto');
        clearTimeout(tIdle);
        tIdle = setTimeout(function () { if (bar) bar.classList.add('oculto'); }, 5000);
      };
      const toggleFs = function () {
        try {
          if (!w.document.fullscreenElement) w.document.documentElement.requestFullscreen();
          else w.document.exitFullscreen();
        } catch (e) { /* ok */ }
      };
      if (btFs) btFs.addEventListener('click', toggleFs);
      w.document.addEventListener('dblclick', toggleFs);
      w.addEventListener('mousemove', mostrarBar);
      mostrarBar();
      w.addEventListener('keydown', aoTecla);
      w.addEventListener('beforeunload', function () { setTimeout(atualizarStatusTelao, 60); });
      empurrarTelao();
    };

    // Rolagem automática da cifra (suave com requestAnimationFrame)
    const VELOCIDADES = [10, 18, 28, 42, 60]; // px/seg
    const pararRolagem = function () {
      st.rolando = false;
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
      const b = $('#p-bt-rolar', elCifraCab);
      if (b) { b.classList.remove('ativo'); b.textContent = '▶ Rolar'; }
    };
    const passoRolagem = function (ts) {
      if (!st.rolando) return;
      if (!st.lastTs) st.lastTs = ts;
      const dt = Math.min(0.1, (ts - st.lastTs) / 1000);
      st.lastTs = ts;
      const pxPerSec = VELOCIDADES[Math.max(0, Math.min(VELOCIDADES.length - 1, (op.vel || 2) - 1))];
      st.scrollAcc += pxPerSec * dt;
      if (st.scrollAcc >= 1) {
        const inc = Math.floor(st.scrollAcc);
        st.scrollAcc -= inc;
        const antes = elCifraCorpo.scrollTop;
        elCifraCorpo.scrollTop = antes + inc;
        if (elCifraCorpo.scrollTop === antes && antes > 0) { pararRolagem(); return; }
      }
      st.raf = requestAnimationFrame(passoRolagem);
    };
    const alternarRolagem = function (forcar) {
      const novo = typeof forcar === 'boolean' ? forcar : !st.rolando;
      if (!novo) { pararRolagem(); return; }
      st.rolando = true; st.lastTs = 0; st.scrollAcc = 0;
      const b = $('#p-bt-rolar', elCifraCab);
      if (b) { b.classList.add('ativo'); b.textContent = '⏸ Pausar'; }
      st.raf = requestAnimationFrame(passoRolagem);
    };

    // Render da cifra da parte atual (com destaque por estrofe — vale para músicas do banco e para Salmo/Aclamação)
    let estrofesAtuais = [];
    let estrofesNorm = [];
    const resolverVivo = function (parteK) {
      const info = mapaPartes[parteK];
      if (!info) return null;
      info.r = resolver(info.parte, m, uso);
      return info;
    };
    const desenharCifraPalco = function (forcarTopo) {
      const cur = montada[st.idx];
      const parteK = cur ? cur.parte : '';
      const info = resolverVivo(parteK);
      const cf = info ? cifraDaParte(info.parte, m, info.r) : null;
      const temCifra = !!(cf && cf.cifra && cf.cifra.trim());
      const item = cf ? cf.item : null;

      elCifraCorpo.style.setProperty('--p-fs', (op.fs || 16) + 'px');
      elCifraCorpo.classList.toggle('duas-col', op.colunas === 2 && temCifra);

      const mudouParte = st.parteAtualCifra !== parteK;
      if (mudouParte || forcarTopo) {
        pararRolagem();
        st.parteAtualCifra = parteK;
        st.ultimaEstrofeAtiva = -1;
      }

      limpa(elCifraCab);
      limpa(elCifraCorpo);
      estrofesAtuais = [];
      estrofesNorm = [];

      const tituloParte = parteK === 'titulo' ? 'Abertura' : (info ? info.parte.nome : (cur ? cur.nome : ''));
      const tituloMusica = cf ? cf.titulo : (parteK === 'titulo' ? (m.titulo || 'Celebração') : tituloParte);

      const ferr = h('div', { class: 'palco-cifra-ferr' });
      if (temCifra && info) {
        const fonteTom = item || { titulo: cf.titulo, tom: cf.tomOrig, cifra: cf.cifra };
        const ct = controleTomParte(info.parte, m, fonteTom, false, function () { desenharCifraPalco(false); desenharRoteiroPalco(); });
        if (ct) ferr.appendChild(ct);
      }
      ferr.appendChild(h('button', { class: 'bt mini', type: 'button', title: 'Diminuir letra da cifra', onclick: function (e) { e.currentTarget.blur(); op.fs = Math.max(11, (op.fs || 16) - 1); salvarOp(); elCifraCorpo.style.setProperty('--p-fs', op.fs + 'px'); } }, 'A−'));
      ferr.appendChild(h('button', { class: 'bt mini', type: 'button', title: 'Aumentar letra da cifra', onclick: function (e) { e.currentTarget.blur(); op.fs = Math.min(26, (op.fs || 16) + 1); salvarOp(); elCifraCorpo.style.setProperty('--p-fs', op.fs + 'px'); } }, 'A+'));
      if (temCifra) {
        ferr.appendChild(h('button', { class: 'bt mini' + (op.colunas === 2 ? ' ativo' : ''), type: 'button', title: 'Exibir cifra em 2 colunas para caber sem rolar', onclick: function (e) { e.currentTarget.blur(); op.colunas = op.colunas === 2 ? 1 : 2; salvarOp(); desenharCifraPalco(false); } }, op.colunas === 2 ? '1 col' : '2 col'));
        const lblVel = h('span', { class: 'palco-vel', title: 'Velocidade da rolagem (1 a 5)' }, (op.vel || 2) + 'x');
        ferr.appendChild(h('div', { class: 'palco-rolar-grp' },
          h('button', { class: 'bt mini' + (st.rolando ? ' ativo' : ''), id: 'p-bt-rolar', type: 'button', title: 'Rolagem automática da cifra (atalho: R)', onclick: function (e) { e.currentTarget.blur(); alternarRolagem(); } }, st.rolando ? '⏸ Pausar' : '▶ Rolar'),
          h('button', { class: 'bt mini', type: 'button', title: 'Mais devagar', onclick: function (e) { e.currentTarget.blur(); op.vel = Math.max(1, (op.vel || 2) - 1); salvarOp(); lblVel.textContent = op.vel + 'x'; } }, '−'),
          lblVel,
          h('button', { class: 'bt mini', type: 'button', title: 'Mais rápido', onclick: function (e) { e.currentTarget.blur(); op.vel = Math.min(5, (op.vel || 2) + 1); salvarOp(); lblVel.textContent = op.vel + 'x'; } }, '+')));
        if (cf.origem === 'texto' && info) {
          ferr.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Editar cifra desta parte', onclick: function (e) { e.currentTarget.blur(); abrirCifraDaParte(info.parte, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } }, 'Editar'));
        } else if (item && podeEditarItem(item)) {
          ferr.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Editar cifra desta música no banco', onclick: function (e) { e.currentTarget.blur(); abrirCifraDoItem(item, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } }, 'Editar'));
        }
        ferr.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Voltar cifra ao topo', onclick: function (e) { e.currentTarget.blur(); elCifraCorpo.scrollTop = 0; } }, 'Topo'));
      }

      elCifraCab.appendChild(h('div', { class: 'palco-cifra-tit' },
        h('small', null, tituloParte),
        h('strong', null, tituloMusica),
        cur && cur.separador ? h('span', { class: 'palco-aviso-preto' }, 'Telão preto · próxima música pronta abaixo') : null));
      elCifraCab.appendChild(ferr);

      if (temCifra) {
        const tomOrig = cf.tomOrig;
        const tomAtual = tomDaParte(info.parte, m, { tom: tomOrig, cifra: cf.cifra });
        const textoFinal = (tomOrig && tomAtual) ? C.transporCifra(cf.cifra, tomOrig, tomAtual) : cf.cifra;
        const blocos = C.limparTextoCifra(textoFinal).replace(/\s+$/, '').split(/\n\s*\n/).filter(function (b) { return b.trim(); });
        blocos.forEach(function (bloco) {
          const dEst = h('div', { class: 'palco-est' }, elCifraPre(bloco));
          estrofesAtuais.push(dEst);
          estrofesNorm.push(C.normalizar(letrasDaEstrofeCifra(bloco)));
          elCifraCorpo.appendChild(dEst);
        });
        if (mudouParte || forcarTopo) elCifraCorpo.scrollTop = 0;
      } else {
        const textoLimpo = info && info.r && info.r.texto ? C.textoPuro(info.r.texto) : textoDoDesenho(cur && cur.desenho);
        const btAdd = item
          ? h('div', null, h('button', { class: 'bt primario mini', type: 'button', onclick: function (e) { e.currentTarget.blur(); abrirCifraDoItem(item, function () { desenharCifraPalco(true); desenharRoteiroPalco(); }); } }, '+ Adicionar cifra agora'))
          : (info && info.r && info.r.tipo === 'texto'
              ? h('div', null, h('button', { class: 'bt mini', type: 'button', onclick: function (e) { e.currentTarget.blur(); abrirCifraDaParte(info.parte, function () { desenharCifraPalco(true); desenharRoteiroPalco(); }); } }, '+ Adicionar cifra de ' + info.parte.nome))
              : null);
        elCifraCorpo.appendChild(h('div', { class: 'palco-sem-cifra-box' },
          h('span', { class: 'etiqueta' }, item ? 'Música sem cifra cadastrada' : 'Texto / parte litúrgica'),
          h('pre', { class: 'palco-letra-solo' }, textoLimpo || 'Slide sem texto.'),
          btAdd));
        if (mudouParte || forcarTopo) elCifraCorpo.scrollTop = 0;
      }
      atualizarDestaqueEstrofe();
    };

    const atualizarDestaqueEstrofe = function () {
      if (!estrofesAtuais.length) return;
      const cur = montada[st.idx];
      let alvo = -1;
      if (cur && !cur.separador && !cur.desenho.branco) {
        const reg = vistos[cur.parte];
        const posNaParte = reg && reg.firstContentIdx >= 0 ? Math.max(0, st.idx - reg.firstContentIdx) : 0;
        const prog = reg && reg.count > 1 ? (posNaParte / (reg.count - 1)) : 0;
        alvo = melhorEstrofeParaSlide(estrofesNorm, textoDoDesenho(cur.desenho), prog);
      }
      estrofesAtuais.forEach(function (d, i) { d.classList.toggle('ativa', i === alvo); });
      if (alvo >= 0 && alvo !== st.ultimaEstrofeAtiva && !st.rolando && op.colunas !== 2) {
        st.ultimaEstrofeAtiva = alvo;
        try { estrofesAtuais[alvo].scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* ok */ }
      }
    };

    let drawerRot = null;
    const fecharRoteiroMobile = function () { if (drawerRot) { drawerRot.remove(); drawerRot = null; } };
    const abrirRoteiroMobile = function () {
      fecharRoteiroMobile();
      const cur = montada[st.idx];
      const listaEl = h('div', { class: 'palco-rot-sheet-lista' });
      listaRoteiro.forEach(function (reg) {
        const ativa = cur && cur.parte === reg.k;
        const infoR = resolverVivo(reg.k);
        const cfR = infoR ? cifraDaParte(infoR.parte, m, infoR.r) : null;
        const temCif = !!(cfR && cfR.cifra && cfR.cifra.trim());
        const tom = (temCif && reg.parteObj) ? tomDaParte(reg.parteObj, m, { tom: cfR.tomOrig, cifra: cfR.cifra }) : '';
        listaEl.appendChild(h('button', { type: 'button', class: 'palco-rot-item' + (ativa ? ' sel' : ''), onclick: function () {
          fecharRoteiroMobile();
          irSlide(reg.firstContentIdx >= 0 ? reg.firstContentIdx : reg.firstIdx);
        } },
          h('div', { class: 'palco-rot-txt' },
            h('small', null, reg.nome),
            reg.item && reg.item.titulo ? h('span', null, reg.item.titulo) : null),
          h('div', { class: 'palco-rot-meta' },
            tom ? h('span', { class: 'palco-rot-tom' }, tom) : null,
            h('span', null, reg.count + ' sl'))));
      });
      drawerRot = h('div', { class: 'palco-rot-drawer', onclick: function (e) { if (e.target === drawerRot) fecharRoteiroMobile(); } },
        h('div', { class: 'palco-rot-sheet' },
          h('div', { class: 'palco-rot-sheet-cab' },
            h('strong', null, 'Pular para música / parte'),
            h('button', { class: 'bt mini quieto', type: 'button', onclick: fecharRoteiroMobile }, 'Fechar')),
          listaEl));
      el.appendChild(drawerRot);
    };

    const desenharRoteiroPalco = function () {
      limpa(elRoteiro);
      elRoteiro.appendChild(h('div', { class: 'palco-rot-cab' }, 'Roteiro da missa · clique para pular'));
      const cur = montada[st.idx];
      listaRoteiro.forEach(function (reg) {
        const ativa = cur && cur.parte === reg.k;
        const infoR = resolverVivo(reg.k);
        const cfR = infoR ? cifraDaParte(infoR.parte, m, infoR.r) : null;
        const temCif = !!(cfR && cfR.cifra && cfR.cifra.trim());
        const tom = (temCif && reg.parteObj) ? tomDaParte(reg.parteObj, m, { tom: cfR.tomOrig, cifra: cfR.cifra }) : '';
        const bt = h('button', { type: 'button', class: 'palco-rot-item' + (ativa ? ' sel' : ''),
          onclick: function (e) {
            e.currentTarget.blur();
            irSlide(reg.firstContentIdx >= 0 ? reg.firstContentIdx : reg.firstIdx);
          } },
          h('div', { class: 'palco-rot-txt' },
            h('small', null, reg.nome),
            reg.item && reg.item.titulo ? h('span', null, reg.item.titulo) : null),
          h('div', { class: 'palco-rot-meta' },
            tom ? h('span', { class: 'palco-rot-tom' }, tom) : null,
            h('span', null, reg.count + ' sl')));
        elRoteiro.appendChild(bt);
        if (ativa && bt.scrollIntoView) {
          setTimeout(function () { try { bt.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ok */ } }, 0);
        }
      });
    };

    const atualizarTelaPalco = function () {
      const cur = montada[st.idx];
      const prox = montada[st.idx + 1] || null;
      S.slideSel = st.idx;

      const desAtual = (st.seguindo && st.remotoDesenho) ? st.remotoDesenho : (cur ? cur.desenho : { branco: true, pt: 0, formas: [] });
      elBadgeAr.textContent = st.modoEspera ? 'TELA DE ESPERA (W)' : (st.blackout ? 'TELA PRETA (B)' : (desAtual && desAtual.branco ? 'SLIDE PRETO' : (st.transmitindo ? 'NO AR' : 'PRÉVIA LOCAL')));
      elBadgeAr.classList.toggle('preto', st.blackout || st.modoEspera || (desAtual && desAtual.branco));
      atualizarContadorAr();
      elSlideAtualBox.classList.toggle('em-blackout', st.blackout || st.modoEspera);
      limpa(elSlideAtualBox).appendChild(elSlide(desAtual));
      btAnt.disabled = st.idx <= 0;
      btProx.disabled = st.idx >= montada.length - 1;

      btPreto.classList.toggle('alerta', st.blackout);
      btPreto.textContent = st.blackout ? 'Voltar telão (B)' : 'Tela preta (B)';
      btEspera.classList.toggle('ativo', st.modoEspera);
      btEspera.textContent = st.modoEspera ? 'Sair Espera (W)' : 'Espera (W)';

      limpa(elProxSlide);
      if (prox) {
        elProxSlide.appendChild(elSlide(prox.desenho));
        const txtProx = textoDoDesenho(prox.desenho);
        elProxSlide.appendChild(h('div', { class: 'palco-prox-info' },
          h('strong', null, prox.parte === 'titulo' ? 'Título' : prox.nome),
          h('span', null, prox.desenho.branco ? 'Slide preto (pausa)' : (txtProx.slice(0, 72) + (txtProx.length > 72 ? '…' : '')))));
      } else {
        elProxSlide.appendChild(h('div', { class: 'slide preto' }));
        elProxSlide.appendChild(h('div', { class: 'palco-prox-info' }, h('strong', null, 'Fim da missa'), h('span', null, 'Este é o último slide.')));
      }

      if (!cur || cur.parte !== st.parteAtualCifra) desenharCifraPalco(true);
      else {
        const av = $('.palco-aviso-preto', elCifraCab);
        if (av && !cur.separador) av.remove();
        else if (!av && cur.separador) {
          const tit = $('.palco-cifra-tit', elCifraCab);
          if (tit) tit.appendChild(h('span', { class: 'palco-aviso-preto' }, 'Telão preto · próxima música pronta abaixo'));
        }
        atualizarDestaqueEstrofe();
      }
      desenharRoteiroPalco();
      empurrarTelao();
    };

    const irSlide = function (novo) {
      const clamped = Math.max(0, Math.min(montada.length - 1, novo));
      if (clamped === st.idx && !st.blackout) return;
      st.remotoDesenho = null;
      st.idx = clamped;
      atualizarTelaPalco();
    };
    const alternarBlackout = function (forcar) {
      st.blackout = typeof forcar === 'boolean' ? forcar : !st.blackout;
      if (st.blackout) st.modoEspera = false;
      atualizarTelaPalco();
    };
    const alternarEspera = function (forcar) {
      st.modoEspera = typeof forcar === 'boolean' ? forcar : !st.modoEspera;
      if (st.modoEspera) st.blackout = false;
      atualizarTelaPalco();
    };
    const alternarMousePe = function (forcar) {
      st.mousePe = typeof forcar === 'boolean' ? forcar : !st.mousePe;
      btPe.classList.toggle('ativo', st.mousePe);
      capaPe.classList.toggle('oculto', !st.mousePe);
      if (st.mousePe) aviso('Modo Pedal ativado. Clique esquerdo avança, direito volta.');
    };

    const aoTecla = function (e) {
      if (janelaAtual || e.repeat) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'Enter') { e.preventDefault(); irSlide(st.idx + 1); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') { e.preventDefault(); irSlide(st.idx - 1); }
      else if (k === 'Home') { e.preventDefault(); irSlide(0); }
      else if (k === 'End') { e.preventDefault(); irSlide(montada.length - 1); }
      else if (k === 'b' || k === 'B' || k === '.') { e.preventDefault(); alternarBlackout(); }
      else if (k === 'w' || k === 'W') { e.preventDefault(); alternarEspera(); }
      else if (k === 'r' || k === 'R') { e.preventDefault(); alternarRolagem(); }
      else if (k === 'm' || k === 'M') { e.preventDefault(); alternarMousePe(); }
      else if (k === 'Escape') {
        e.preventDefault();
        if (st.mousePe) alternarMousePe(false);
        else fechar();
      }
    };

    const fechar = function () {
      pararRolagem();
      clearInterval(st.relogioInt);
      st.pendenteRemoto = false;
      encerrarOuvinteTx();
      if (st.transmitindo) { st.transmitindo = false; Dados.enviarTelao(st.salaAtual, montarPayloadRemoto(false)).catch(function () {}); }
      if (st.unsubSeguir) { try { st.unsubSeguir(); } catch (e) { /* ok */ } st.unsubSeguir = null; }
      document.removeEventListener('keydown', aoTecla, true);
      document.removeEventListener('visibilitychange', aoVis);
      try { if (st.wakeLock) st.wakeLock.release(); } catch (e) { /* ok */ }
      try { if (st.winTelao && !st.winTelao.closed) st.winTelao.close(); } catch (e) { /* ok */ }
      el.remove();
      capaPe.remove();
      palcoAtivo = null;
      if (S.aba === 'montar') { desenharRoteiro(); selecionarSlide(S.slideSel); }
    };

    document.addEventListener('keydown', aoTecla, true);
    document.body.appendChild(el);
    document.body.appendChild(capaPe);
    palcoAtivo = { fechar: fechar, irSlide: irSlide, abrirTelao: abrirTelao };
    atualizarTelaPalco();
    atualizarBotoesRemoto();
    if (opcoesPalco.seguir && podeRemoto) alternarSeguir(true, opcoesPalco.sala || st.salaAtual);
  }


  /* ───────────── aba: Montar missa ───────────── */
  function telaMontar() {
    const m = S.missa;
    const vistaMob = S.mobileMontarVista === 'previa' ? 'previa' : 'roteiro';
    const raiz = h('section', { class: 'montar mob-v-' + vistaMob });
    const vazioBanco = Dados.itens.size === 0;
    const travada = !podeEditarMissa(m);
    const visitante = Dados.modo === 'firebase' && !Dados.usuario && !S.coordPin;
    const pendente = Dados.modo === 'firebase' && Dados.usuario && (!Dados.perfil || !Dados.perfil.ativo);
    const deOutroUsuario = !visitante && !pendente && travada && !!m.criadoPor && (!Dados.usuario || m.criadoPor !== Dados.usuario.uid);

    const avisoAcesso = visitante
      ? h('div', { class: 'faixa-trava', role: 'note' },
          h('div', null, h('strong', null, '👁 Modo visualização.'), ' Você pode consultar as missas, baixar slides/cifras e abrir o Modo Palco. Entre na sua conta para criar ou editar.'),
          h('button', { class: 'bt primario mini', type: 'button', onclick: abrirModalConta }, 'Entrar'))
      : (pendente
          ? h('div', { class: 'faixa-trava', role: 'note' },
              h('div', null, h('strong', null, '⏳ Conta aguardando aprovação.'), ' Peça a um Administrador para ativar seu acesso em Ajustes → Usuários.'),
              h('button', { class: 'bt primario mini', type: 'button', onclick: abrirModalConta }, 'Minha conta'))
          : null);

    const mobTabs = h('div', { class: 'mob-montar-tabs', role: 'tablist', 'aria-label': 'Alternar visualização' },
      h('button', { type: 'button', role: 'tab', class: vistaMob === 'roteiro' ? 'sel' : '', 'aria-selected': vistaMob === 'roteiro' ? 'true' : 'false', onclick: function () {
        S.mobileMontarVista = 'roteiro';
        raiz.classList.add('mob-v-roteiro'); raiz.classList.remove('mob-v-previa');
        mobTabs.children[0].classList.add('sel'); mobTabs.children[1].classList.remove('sel');
      } }, '📋 Roteiro'),
      h('button', { type: 'button', role: 'tab', id: 'mob-tab-previa', class: vistaMob === 'previa' ? 'sel' : '', 'aria-selected': vistaMob === 'previa' ? 'true' : 'false', onclick: function () {
        S.mobileMontarVista = 'previa';
        raiz.classList.add('mob-v-previa'); raiz.classList.remove('mob-v-roteiro');
        mobTabs.children[1].classList.add('sel'); mobTabs.children[0].classList.remove('sel');
        desenharTelao();
      } }, '📺 Prévia'));
    raiz.appendChild(mobTabs);

    const esquerda = h('div', { class: 'col-roteiro' },
      avisoAcesso,
      vazioBanco ? h('div', { class: 'chamada' },
        h('div', null, h('strong', null, 'Seu banco ainda está vazio.'), ' Importe os slides que você já fez: cada música e cada parte fixa vira um item, pronto para escolher aqui.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario', type: 'button', onclick: function () { irPara('importar'); } }, 'Importar slides antigos'),
          h('button', { class: 'bt', type: 'button', onclick: function () { irPara('ajuda'); } }, 'Como usar'))) : null,
      deOutroUsuario ? h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, '🔒 Missa de ' + (m.criadoPorNome || 'outro músico')), m.ministerio ? (' (' + m.ministerio + ')') : '', '. Você pode visualizar, usar no Modo Palco e baixar tudo. Para criar a sua versão editável, duplique para você.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario mini', type: 'button', onclick: function () { duplicarMissaParaMim(m); } }, 'Duplicar para mim'))) : null,
      (!deOutroUsuario && !visitante && !pendente && travada && m.temPin) ? h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, '🔒 Missa protegida por PIN'), m.ministerio ? (' (' + m.ministerio + ')') : '', '. Você pode ver os slides, usar o Modo Palco e baixar tudo. Para alterar, destrave com o PIN ou duplique para você.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario mini', type: 'button', onclick: function () { abrirDestravarMissa(m); } }, 'Destravar com PIN'),
          h('button', { class: 'bt mini', type: 'button', onclick: function () { duplicarMissaParaMim(m); } }, 'Duplicar para mim'))) : null,
      h('div', { class: 'cab-missa' },
        h('label', { class: 'campo cresce', for: 'm-titulo' }, h('span', null, 'Celebração'),
          h('input', { id: 'm-titulo', type: 'text', value: m.titulo, disabled: travada, placeholder: '16º Domingo do Tempo Comum', autocomplete: 'off', oninput: function (e) { m.titulo = e.target.value; missaMudou(); telaoDepois(); } })),
        h('label', { class: 'campo', for: 'm-min', style: 'flex: 1 1 200px' }, h('span', null, 'Horário / Ministério'),
          h('input', { id: 'm-min', type: 'text', value: m.ministerio || '', disabled: travada, placeholder: 'Dom 19h · Min. Música', autocomplete: 'off', oninput: function (e) { m.ministerio = e.target.value; missaMudou(); } })),
        h('label', { class: 'campo', for: 'm-data' }, h('span', null, 'Data'),
          h('input', { id: 'm-data', type: 'date', value: m.data || '', disabled: travada, onchange: function (e) { m.data = e.target.value; missaMudou(); } })),
        h('div', { class: 'campo' }, h('span', { id: 'rot-cor' }, 'Cor litúrgica'),
          h('div', { class: 'cores', role: 'radiogroup', 'aria-labelledby': 'rot-cor' }, CORES.map(function (c) {
            return h('button', { type: 'button', class: 'cor cor-' + c.k, role: 'radio', disabled: travada, 'aria-checked': m.cor === c.k ? 'true' : 'false', title: c.nome, 'aria-label': c.nome,
              onclick: function () {
                if (travada) return;
                m.cor = c.k; aplicarCor(); missaMudou();
                raiz.querySelectorAll('.cor').forEach(function (b) { b.setAttribute('aria-checked', b.classList.contains('cor-' + c.k) ? 'true' : 'false'); });
                const n = $('#cor-nome'); if (n) n.textContent = c.nome;
              } });
          }), h('span', { class: 'cor-nome', id: 'cor-nome', 'aria-live': 'polite' }, (CORES.filter(function (c) { return c.k === (m.cor || 'verde'); })[0] || CORES[0]).nome)))),
      h('div', { class: 'linha-botoes' },
        h('button', { class: 'bt', type: 'button', onclick: acaoNovaMissa }, 'Nova missa'),
        h('button', { class: 'bt', type: 'button', onclick: abrirMissasAnteriores }, 'Missas anteriores'),
        Dados.modo === 'firebase' ? h('button', { class: 'bt' + (m.temPin ? ' tem-cifra' : ''), type: 'button', onclick: function () { abrirProtegerMissa(m); } },
          m.temPin ? (travada ? '🔒 Destravar PIN' : '🔓 Protegida (PIN)') : '🔒 Proteger com PIN') : null,
        h('span', { class: 'salvo', id: 'm-salvo', 'aria-live': 'polite' }, estadoSalvo.texto)),
      h('div', { id: 'roteiro' }));
    const direita = h('aside', { class: 'col-telao', 'aria-label': 'Prévia dos slides' },
      (function () {
        let tx0 = 0, ty0 = 0;
        return h('div', { class: 'telao', id: 'telao', tabindex: '0', 'aria-label': 'Slide selecionado. Use as setas ou deslize para passar.',
          ontouchstart: function (e) { if (e.touches && e.touches.length === 1) { tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY; } },
          ontouchend: function (e) {
            if (!e.changedTouches || !e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - tx0, dy = e.changedTouches[0].clientY - ty0;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
              if (dx < 0) selecionarSlide(S.slideSel + 1); else selecionarSlide(S.slideSel - 1);
            }
          },
          onkeydown: function (e) {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); selecionarSlide(S.slideSel + 1); }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); selecionarSlide(S.slideSel - 1); }
          } });
      })(),
      h('div', { class: 'telao-nav' },
        h('button', { class: 'bt quieto', type: 'button', 'aria-label': 'Slide anterior', onclick: function () { selecionarSlide(S.slideSel - 1); } }, '‹'),
        h('span', { id: 'telao-pos' }),
        h('button', { class: 'bt quieto', type: 'button', 'aria-label': 'Próximo slide', onclick: function () { selecionarSlide(S.slideSel + 1); } }, '›')),
      h('div', { class: 'telao-acoes' },
        h('button', { class: 'bt primario grande', type: 'button', id: 'bt-palco', title: 'Abre o painel do músico com cifra + controle de slides e telão na 2ª tela', onclick: abrirModoPalco }, 'Modo Palco'),
        h('button', { class: 'bt grande', type: 'button', id: 'bt-baixar', onclick: baixarPptx }, 'Baixar .pptx'),
        h('button', { class: 'bt grande', type: 'button', id: 'bt-cifras', onclick: abrirCadernoCifras }, 'Baixar cifras'),
        h('button', { class: 'bt', type: 'button', onclick: copiarRoteiro }, 'Copiar roteiro')),
      h('p', { class: 'faltas', id: 'telao-faltas', 'aria-live': 'polite' }),
      h('div', { class: 'fita', id: 'fita' }));
    raiz.appendChild(esquerda); raiz.appendChild(direita);
    raiz.appendChild(h('div', { class: 'barra-fixa' },
      h('button', { class: 'bt primario', type: 'button', id: 'bt-palco-fixo', onclick: abrirModoPalco }, 'Modo Palco'),
      h('button', { class: 'bt', type: 'button', id: 'bt-cifras-fixo', onclick: abrirCadernoCifras }, 'Cifras'),
      h('button', { class: 'bt', type: 'button', id: 'bt-baixar-fixo', onclick: baixarPptx }, 'Baixar .pptx')));
    setTimeout(function () { desenharRoteiro(); desenharTelao(); }, 0);
    return raiz;
  }

  function desenharRoteiro() {
    const caixa = $('#roteiro'); if (!caixa) return;
    const m = S.missa, uso = usoDosItens();
    const scrollX = window.scrollX, scrollY = window.scrollY;
    // guarda foco e cursor de quem está digitando
    const ativo = document.activeElement; let foco = null;
    if (ativo && caixa.contains(ativo) && ativo.dataset && ativo.dataset.k) foco = { k: ativo.dataset.k, a: ativo.selectionStart, b: ativo.selectionEnd };
    const frag = document.createDocumentFragment();
    let bloco = null, secAtual = null;
    roteiro().forEach(function (p) {
      const sec = C.SECOES.filter(function (s) { return s.k === p.secao; })[0];
      if (!bloco || (sec && sec.k !== secAtual)) {            // nome da seção sempre que ela muda, na ordem real do roteiro
        bloco = h('div', { class: 'secao' }, h('h3', null, sec ? sec.nome : 'Outras partes'));
        secAtual = sec ? sec.k : '';
        frag.appendChild(bloco);
      }
      bloco.appendChild(linhaParte(p, m, uso));
    });
    if (caixa.replaceChildren) caixa.replaceChildren(frag);
    else { limpa(caixa); caixa.appendChild(frag); }
    caixa.querySelectorAll('textarea').forEach(autoAltura);
    if (foco) {
      const el = caixa.querySelector('textarea[data-k="' + foco.k + '"]');
      if (el) {
        try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
        try { el.setSelectionRange(foco.a, foco.b); } catch (e) { /* ok */ }
      }
    }
    if (Math.abs(window.scrollY - scrollY) > 1) window.scrollTo(scrollX, scrollY);
  }

  function autoAltura(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 300) + 'px'; }
  function linhaParte(p, m, uso) {
    const r = resolver(p, m, uso);
    const trav = !podeEditarMissa(m);
    const n = (r.ativo && r.texto.trim()) ? C.apararBrancos(C.parseTexto(r.texto)).length : 0;
    const falta = r.ativo && !n && Dados.itens.size > 0;
    const linha = h('div', { class: 'parte' + (r.ativo ? '' : ' desligada') + (falta ? ' falta' : ''), 'data-k': p.k });
    linha.appendChild(h('input', { type: 'checkbox', id: 'liga-' + p.k, class: 'liga', checked: r.ativo, disabled: trav, title: 'Usar nesta missa', 'aria-label': 'Usar ' + p.nome + ' nesta missa',
      onchange: function (e) { m.ativos = m.ativos || {}; m.ativos[p.k] = e.target.checked; missaMudou(); desenharRoteiro(); desenharTelao(); } }));
    linha.appendChild(h('div', { class: 'parte-nome' }, h('span', null, p.nome)));
    const escolha = h('div', { class: 'parte-escolha' });
    if (r.tipo === 'texto') {
      const ta = h('textarea', { 'data-k': p.k, id: 'txt-' + p.k, rows: '1', spellcheck: 'true', lang: 'pt-BR', disabled: !r.ativo || trav,
        'aria-label': p.nome + ' desta missa', placeholder: p.negrito ? 'Digite a resposta do povo' : 'Digite o texto desta missa (linha em branco = novo slide)',
        oninput: function (e) {
          const ant = m.escolhas[p.k] && m.escolhas[p.k].m === 'texto' ? m.escolhas[p.k] : null;
          const novo = { m: 'texto', t: e.target.value };
          if (ant && ant.c) { novo.c = ant.c; if (ant.tom) novo.tom = ant.tom; }
          m.escolhas[p.k] = novo;
          autoAltura(e.target);
          missaMudou(); telaoDepois(); contagemDepois();
        } });
      ta.value = r.texto;
      escolha.appendChild(ta);
      const temCifTexto = !!(r.cifra && r.cifra.trim());
      escolha.appendChild(h('button', { class: 'bt mini' + (temCifTexto ? ' tem-cifra' : ' quieto'), type: 'button', disabled: !r.ativo || trav,
        title: temCifTexto ? 'Ver ou editar a cifra desta parte (desta missa)' : 'Colar a cifra desta parte só para esta missa (ex.: Salmo completo)',
        onclick: function () { abrirCifraDaParte(p); } }, temCifTexto ? 'Cifra ♪' : '+ Cifra'));
      if (temCifTexto) {
        const ct = controleTomParte(p, m, { titulo: p.nome, tom: r.tom, cifra: r.cifra }, !r.ativo || trav, function () { desenharRoteiro(); });
        if (ct) escolha.appendChild(ct);
      }
      escolha.appendChild(h('button', { class: 'bt quieto mini', type: 'button', disabled: !r.ativo || trav, title: 'Escolher do banco em vez de digitar', onclick: function () { abrirEscolha(p); } }, 'ou do banco'));
    } else {
      const rotulo = r.tipo === 'item' ? (r.item.titulo || 'Sem nome') : (r.sumiu ? 'O item escolhido foi apagado' : 'Escolher…');
      escolha.appendChild(h('button', { class: 'escolher' + (r.tipo === 'item' ? '' : ' vazio'), type: 'button', disabled: !r.ativo || trav, 'aria-label': p.nome + ': ' + rotulo + '. Trocar', onclick: function () { abrirEscolha(p); } },
        h('span', { class: 'esc-titulo' }, rotulo), (r.auto && r.ativo) ? h('span', { class: 'etiqueta', title: 'Preenchido sozinho com o item de sempre desta parte. Clique para trocar só nesta missa.' }, 'automático') : null));
      if (r.tipo === 'item' && r.item) {
        const temCifItem = !!(r.item.cifra && r.item.cifra.trim());
        if (temCifItem) {
          const ct = controleTomParte(p, m, r.item, !r.ativo || trav, function () { desenharRoteiro(); });
          if (ct) escolha.appendChild(ct);
          escolha.appendChild(h('button', { class: 'bt mini tem-cifra', type: 'button', disabled: !r.ativo || Dados.somenteLeitura,
            title: 'Ver ou editar a cifra desta música no banco',
            onclick: function () { abrirCifraDoItem(r.item); } }, '♪'));
        } else if (!p.fixo) {
          escolha.appendChild(h('button', { class: 'bt quieto mini', type: 'button', disabled: !r.ativo || Dados.somenteLeitura,
            title: 'Colar e salvar a cifra desta música agora mesmo (fica salva no banco)',
            onclick: function () { abrirCifraDoItem(r.item); } }, '+ Cifra'));
        }
      }
    }
    linha.appendChild(escolha);
    linha.appendChild(h('div', { class: 'parte-n', title: n ? plural(n, 'slide', 'slides') : (falta ? 'Sem conteúdo' : '') }, n ? String(n) : (falta ? 'falta' : '')));
    return linha;
  }
  const contagemDepois = adia(function () {
    // atualiza só as contagens (sem recriar as caixas de texto de quem está digitando)
    const m = S.missa, uso = usoDosItens();
    roteiro().forEach(function (p) {
      const linha = $('#roteiro .parte[data-k="' + p.k + '"]'); if (!linha) return;
      const r = resolver(p, m, uso);
      const n = (r.ativo && r.texto.trim()) ? C.apararBrancos(C.parseTexto(r.texto)).length : 0;
      const falta = r.ativo && !n && Dados.itens.size > 0;
      linha.classList.toggle('falta', falta);
      const c = linha.querySelector('.parte-n'); if (c) c.textContent = n ? String(n) : (falta ? 'falta' : '');
    });
  }, 250);

  function desenharTelao() {
    const m = S.missa; if (!m || !$('#telao')) return;
    S.montada = C.montarMissa(m.titulo, partesDaMissa(m), estiloDaMissa());
    if (S.slideSel >= S.montada.length) S.slideSel = Math.max(0, S.montada.length - 1);
    const fita = limpa($('#fita'));
    let ultima = null;
    S.montada.forEach(function (x, i) {
      const rot = x.parte !== ultima ? (x.parte === 'titulo' ? 'Título' : (x.curto || nomeCurto(x.parte))) : '';
      ultima = x.parte;
      fita.appendChild(h('button', { class: 'mini-slide' + (i === S.slideSel ? ' sel' : ''), type: 'button', 'data-i': String(i), 'aria-label': 'Slide ' + (i + 1) + ' — ' + x.nome, onclick: function () { selecionarSlide(i); } },
        elSlide(x.desenho), h('span', { class: 'leg' }, h('b', null, String(i + 1)), rot ? ' ' + rot : '')));
    });
    const rotulo = S.montada.length ? 'Baixar .pptx · ' + plural(S.montada.length, 'slide', 'slides') : 'Baixar .pptx';
    document.querySelectorAll('#bt-baixar, #bt-baixar-fixo').forEach(function (b) { b.textContent = rotulo; });
    const mtp = $('#mob-tab-previa');
    if (mtp) mtp.textContent = S.montada.length ? ('📺 Prévia (' + S.montada.length + ')') : '📺 Prévia';
    const nCif = musicasParaCifras(m, false).musicas.length;
    const btC = $('#bt-cifras'); if (btC) btC.textContent = nCif ? 'Baixar cifras · ' + nCif : 'Baixar cifras';
    const btCF = $('#bt-cifras-fixo'); if (btCF) btCF.textContent = nCif ? 'Cifras (' + nCif + ')' : 'Cifras';
    const faltas = $('#telao-faltas');
    if (faltas) {
      const uso = usoDosItens(), nomes = [];
      if (Dados.itens.size) roteiro().forEach(function (p) { const r = resolver(p, m, uso); if (r.ativo && !String(r.texto).trim()) nomes.push(p.nome); });
      faltas.textContent = nomes.length ? (nomes.length === 1 ? 'Falta 1 parte: ' : 'Faltam ' + nomes.length + ' partes: ') + nomes.join(', ') + '. Preencha ou desligue a caixinha.' : '';
    }
    mostrarSlideSel();
  }
  function nomeCurto(k) { const p = parteDoRoteiro(k); return p ? (p.curto || p.nome) : k; }
  const telaoDepois = adia(desenharTelao, 260);
  function mostrarSlideSel() {
    const tel = $('#telao'); if (!tel) return;
    limpa(tel);
    const x = S.montada[S.slideSel];
    if (!x) {
      tel.appendChild(h('div', { class: 'slide preto' }, h('div', { class: 'telao-vazio' }, 'Escreva a celebração e escolha as músicas: os slides aparecem aqui.')));
      $('#telao-pos').textContent = 'nenhum slide';
      return;
    }
    tel.appendChild(elSlide(x.desenho));
    $('#telao-pos').textContent = (S.slideSel + 1) + ' de ' + S.montada.length + ' · ' + (x.parte === 'titulo' ? 'Título' : x.nome) + (x.desenho.branco ? ' (slide preto)' : '');
  }
  function selecionarSlide(i) {
    if (!S.montada.length) return;
    S.slideSel = Math.max(0, Math.min(S.montada.length - 1, i));
    document.querySelectorAll('#fita .mini-slide').forEach(function (b) { b.classList.toggle('sel', +b.dataset.i === S.slideSel); });
    const fita = $('#fita'), sel = $('#fita .mini-slide.sel');
    if (fita && sel) {
      const top = sel.offsetTop - fita.offsetTop;
      const bot = top + sel.offsetHeight;
      if (top < fita.scrollTop) fita.scrollTop = top;
      else if (bot > fita.scrollTop + fita.clientHeight) fita.scrollTop = bot - fita.clientHeight;
    }
    mostrarSlideSel();
  }

  async function acaoNovaMissa() {
    if (S.missaSuja) salvarMissaDepois.agora();
    S.missa = novaMissa(); S.slideSel = 0; marcaSalvo('');
    try { localStorage.removeItem(CHAVE + 'aberta'); } catch (e) { /* ok */ }
    aplicarCor(); mostrarAba();
    const t = $('#m-titulo'); if (t) t.focus();
  }
  function abrirMissa(m) {
    if (S.missaSuja) salvarMissaDepois.agora();
    S.missa = JSON.parse(JSON.stringify(m)); S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {};
    S.slideSel = 0; S.missaSuja = false; marcaSalvo('');
    try { localStorage.setItem(CHAVE + 'aberta', m.id); } catch (e) { /* ok */ }
    aplicarCor(); S.aba = 'montar'; mostrarAba();
  }
  function abrirMissasAnteriores(filtroInicial) {
    const todas = Array.from(Dados.missas.values()).sort(function (a, b) { return (b.data || '').localeCompare(a.data || '') || (b.atualizado || 0) - (a.atualizado || 0); });
    const minhas = Dados.usuario ? todas.filter(missaEhMinha) : [];
    let filtro = filtroInicial || (Dados.usuario && minhas.length > 0 ? 'minhas' : 'todas');
    const wrap = h('div', null);

    const desenhar = function () {
      limpa(wrap);
      const semDono = missasSemDono();
      if (Dados.modo === 'firebase' && ehAdmin() && semDono.length > 0) {
        wrap.appendChild(h('div', { class: 'faixa-migracao' },
          h('span', null, h('strong', null, plural(semDono.length, 'missa antiga', 'missas antigas') + ' sem usuário vinculado.'), ' Clique ao lado para vincular à sua conta.'),
          h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
            await vincularMissasAntigasAoUsuarioAtual();
            abrirMissasAnteriores('minhas');
          } }, 'Vincular à minha conta')));
      }
      if (Dados.modo === 'firebase' && Dados.usuario) {
        wrap.appendChild(h('div', { class: 'missas-filtros' },
          h('div', { class: 'seg-ctrl', role: 'tablist', 'aria-label': 'Filtrar missas' },
            h('button', { type: 'button', role: 'tab', class: filtro === 'minhas' ? 'sel' : '', onclick: function () { filtro = 'minhas'; desenhar(); } }, 'Minhas missas (' + minhas.length + ')'),
            h('button', { type: 'button', role: 'tab', class: filtro === 'todas' ? 'sel' : '', onclick: function () { filtro = 'todas'; desenhar(); } }, 'Todas da paróquia (' + todas.length + ')')),
          h('span', { class: 'apagado', style: 'font-size:.86rem' }, 'Cada missa fica vinculada a quem criou')));
      }
      const lista = filtro === 'minhas' ? minhas : todas;
      const corpo = h('div', { class: 'lista-missas' });
      if (!lista.length) {
        corpo.appendChild(h('p', { class: 'vazio' }, filtro === 'minhas'
          ? 'Você ainda não tem missas vinculadas à sua conta. Crie uma "Nova missa" ou clique em "Todas da paróquia".'
          : 'Nenhuma missa guardada ainda. Cada missa que você montar fica guardada aqui, para reabrir ou usar de base.'));
      }
      lista.forEach(function (m) {
        const n = Object.keys(m.escolhas || {}).filter(function (k) { return m.escolhas[k] && m.escolhas[k].m === 'item'; }).length;
        const sua = missaEhMinha(m);
        const podeApagar = podeEditarMissa(m);
        corpo.appendChild(h('div', { class: 'missa-item' + (S.missa && S.missa.id === m.id ? ' atual' : '') },
          h('div', { class: 'missa-info' },
            h('div', { class: 'linha-botoes' },
              h('strong', null, m.titulo || 'Sem título'),
              sua ? h('span', { class: 'etiqueta sua' }, 'Sua') : (m.criadoPorNome ? h('span', { class: 'etiqueta dono' }, '👤 ' + m.criadoPorNome) : null),
              m.temPin ? h('span', { class: 'etiqueta pin', title: 'Protegida por PIN' }, '🔒 PIN') : null),
            h('span', null, (m.ministerio ? m.ministerio + ' · ' : '') + dataBR(m.data) + ' · ' + plural(n, 'item do banco', 'itens do banco') + (m.editadoPorNome && m.editadoPorNome !== m.criadoPorNome ? (' · editado por ' + m.editadoPorNome) : ''))),
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); abrirMissa(m); } }, 'Abrir'),
            ehUsuarioAprovado() ? h('button', { class: 'bt', type: 'button', title: 'Cria uma missa nova sua com as mesmas escolhas', onclick: function () {
              const c = JSON.parse(JSON.stringify(m));
              c.id = novoId('m'); c.data = hojeISO(); c.titulo = ''; c.ministerio = '';
              c.temPin = false; c.pinHash = ''; c.criado = Date.now();
              c.criadoPor = Dados.usuario ? Dados.usuario.uid : '';
              c.criadoPorNome = nomeUsuarioAtual() || '';
              delete c.atualizado;
              ['salmo', 'aclamacao', 'preces'].forEach(function (k) { if (c.escolhas && c.escolhas[k] && c.escolhas[k].m === 'texto') { delete c.escolhas[k]; if (c.tons) delete c.tons[k]; } });
              fecharJanela(); abrirMissa(c); missaMudou(); aviso('Missa nova criada na sua conta com as mesmas músicas.');
            } }, 'Usar de base') : null,
            podeApagar ? h('button', { class: 'bt quieto perigo', type: 'button', onclick: async function () {
              const executarApagar = async function (pinExtra) {
                if (!(await confirmar('Apagar missa', 'Apagar "' + (m.titulo || 'Sem título') + '" de ' + dataBR(m.data) + '? As músicas continuam no banco.', 'Apagar', true))) { abrirMissasAnteriores(filtro); return; }
                try {
                  await Dados.apagarMissa(m.id, pinExtra);
                  if (S.missa && S.missa.id === m.id) { S.missa = novaMissa(); S.missaSuja = false; mostrarAba(); }
                  aviso('Missa apagada.');
                } catch (e) { aviso(mensagemErro(e), 'erro'); }
                abrirMissasAnteriores(filtro);
              };
              if (m.temPin && !podeEditarMissa(m)) abrirDestravarMissa(m, executarApagar);
              else executarApagar();
            } }, 'Apagar') : null)));
      });
      wrap.appendChild(corpo);
    };
    desenhar();
    abrirJanela('Missas anteriores', wrap, { larga: true });
  }

  /* ───────────── escolher um item para uma parte ───────────── */
  function abrirEscolha(p) {
    const m = S.missa, uso = usoDosItens();
    const est = { busca: '', tempo: '', todos: false, sel: '', aba: 'slides', editandoCifra: false };
    const atual = resolver(p, m, uso);
    if (atual.tipo === 'item') est.sel = atual.item.id;
    const lista = h('div', { class: 'esc-lista', role: 'listbox', 'aria-label': 'Itens do banco' });
    const previa = h('div', { class: 'esc-previa' });
    const usar = function (id) {
      const scrollX = window.scrollX, scrollY = window.scrollY;
      const mudou = !(m.escolhas[p.k] && m.escolhas[p.k].m === 'item' && m.escolhas[p.k].id === id);
      m.escolhas[p.k] = { m: 'item', id: id };
      if (mudou && m.tons) delete m.tons[p.k];
      if (m.ativos) delete m.ativos[p.k];
      missaMudou(); fecharJanela(); desenharRoteiro(); desenharTelao();
      if (Math.abs(window.scrollY - scrollY) > 1) window.scrollTo(scrollX, scrollY);
    };
    const atualizarSelecaoLista = function () {
      lista.querySelectorAll('.esc-item').forEach(function (el) {
        const ativo = el.dataset.id === est.sel;
        el.classList.toggle('sel', ativo);
        el.setAttribute('aria-selected', ativo ? 'true' : 'false');
      });
    };
    const mostrarPrevia = function () {
      limpa(previa);
      const it = Dados.itens.get(est.sel);
      if (!it) { previa.appendChild(h('p', { class: 'vazio' }, 'Toque num item para ver os slides ou a cifra.')); return; }
      const temCifra = !!(it.cifra && it.cifra.trim());
      const tom = tomOriginalDoItem(it);
      previa.appendChild(h('div', { class: 'esc-previa-cab' }, h('strong', null, it.titulo || 'Sem nome'),
        h('button', { class: 'bt primario', type: 'button', onclick: function () { usar(it.id); } }, 'Usar esta')));
      previa.appendChild(h('div', { class: 'esc-previa-abas' },
        h('button', { class: 'bt mini' + (est.aba === 'slides' ? ' primario' : ''), type: 'button', onclick: function () { est.aba = 'slides'; est.editandoCifra = false; mostrarPrevia(); } }, 'Slides'),
        h('button', { class: 'bt mini' + (est.aba === 'cifra' ? ' primario' : ''), type: 'button', onclick: function () { est.aba = 'cifra'; est.editandoCifra = !temCifra; mostrarPrevia(); } }, temCifra ? ('Cifra' + (tom ? ' (' + tom + ')' : '')) : '+ Cifra'),
        (est.aba === 'cifra' && temCifra && !est.editandoCifra && podeEditarItem(it)) ? h('button', { class: 'bt quieto mini', type: 'button', onclick: function () { est.editandoCifra = true; mostrarPrevia(); } }, 'Editar cifra') : null));
      const tagsPrev = elTagsTempos(it.tempos, false);
      if (tagsPrev) previa.appendChild(h('div', { style: 'margin-bottom:8px' }, tagsPrev));
      if (it.obs) previa.appendChild(h('p', { class: 'obs' }, it.obs));
      if (est.aba === 'cifra') {
        if (temCifra && !est.editandoCifra) {
          previa.appendChild(elCifraPre(it.cifra));
        } else if (!podeEditarItem(it)) {
          previa.appendChild(h('div', { class: 'faixa-trava' },
            h('div', null, '★ Item oficial da paróquia. Entre como Coordenador para adicionar ou editar a cifra.'),
            h('button', { class: 'bt primario mini', type: 'button', onclick: function () { abrirModalCoordenador(function () { abrirEscolha(p); }); } }, 'Coordenador')));
        } else {
          const rasc = { cifra: it.cifra || '', tom: it.tom || '' };
          const selTom = selectTodosTons(rasc.tom, null, 'Tom original da cifra', function (v) { rasc.tom = v; });
          const ta = h('textarea', { spellcheck: 'false', 'aria-label': 'Cifra de ' + (it.titulo || 'Sem nome'),
            placeholder: 'Cole a cifra aqui (ex.: direto do CifraClub) e clique em Salvar cifra…',
            oninput: function (e) {
              rasc.cifra = e.target.value;
              if (!rasc.tom) {
                const det = C.detectarTom(rasc.cifra);
                if (det) { rasc.tom = det; selTom.value = det; }
              }
            } });
          ta.value = rasc.cifra;
          const salvarInline = async function (usarDepois) {
            const limpaC = String(rasc.cifra || '').replace(/\s+$/, '');
            if (!limpaC && !temCifra) { aviso('Cole a cifra antes de salvar.', 'erro'); ta.focus(); return; }
            const tomFinal = limpaC ? (C.canonizarTom(rasc.tom) || C.detectarTom(limpaC) || '') : '';
            const base = Dados.itens.get(it.id) || it;
            try {
              await Dados.salvarItem(Object.assign({}, base, { cifra: limpaC, tom: tomFinal }));
              aviso(limpaC ? 'Cifra salva no banco.' : 'Cifra removida.');
              if (usarDepois) { usar(it.id); return; }
              est.editandoCifra = false;
              est.aba = limpaC ? 'cifra' : 'slides';
              desenha(); mostrarPrevia();
            } catch (e) { aviso(mensagemErro(e), 'erro'); }
          };
          previa.appendChild(h('div', { class: 'esc-cifra-ed' },
            h('div', { class: 'esc-cifra-bar' },
              h('span', { class: 'apagado', style: 'font-size:.82rem;font-weight:700' }, 'Tom:'),
              selTom,
              h('button', { class: 'bt mini', type: 'button', onclick: function () {
                const det = C.detectarTom(rasc.cifra);
                if (!det) { aviso('Não consegui detectar o tom ainda.', 'erro'); return; }
                rasc.tom = det; selTom.value = det; aviso('Tom detectado: ' + det);
              } }, 'Detectar')),
            ta,
            h('div', { class: 'linha-botoes fim' },
              temCifra ? h('button', { class: 'bt quieto mini', type: 'button', onclick: function () { est.editandoCifra = false; mostrarPrevia(); } }, 'Cancelar') : null,
              h('button', { class: 'bt mini', type: 'button', onclick: function () { salvarInline(false); } }, 'Salvar cifra'),
              h('button', { class: 'bt primario mini', type: 'button', onclick: function () { salvarInline(true); } }, 'Salvar cifra e usar'))));
          setTimeout(function () { ta.focus(); }, 20);
        }
      } else {
        previa.appendChild(elPrevia(it.texto));
      }
    };
    const desenha = function () {
      const sc = lista.scrollTop;
      const frag = document.createDocumentFragment();
      const termo = C.normalizar(est.busca);
      let itens = [];
      Dados.itens.forEach(function (it) { if (est.todos || termo || it.parte === p.k) itens.push(it); });
      if (est.tempo === '__sem__') itens = itens.filter(function (it) { return !normalizarTempos(it.tempos).length; });
      else if (est.tempo) itens = itens.filter(function (it) { return normalizarTempos(it.tempos).indexOf(est.tempo) >= 0; });
      if (termo) itens = itens.filter(function (it) { return C.normalizar(it.titulo).indexOf(termo) >= 0 || C.normalizar(C.textoPuro(it.texto)).indexOf(termo) >= 0 || C.normalizar(it.cifra || '').indexOf(termo) >= 0 || C.normalizar(textoTemposNorm(it)).indexOf(termo) >= 0; });
      itens.sort(function (a, b) { return (a.parte === p.k ? 0 : 1) - (b.parte === p.k ? 0 : 1) || compara(a.titulo || '', b.titulo || ''); });
      if (!itens.length) {
        const nomeTempo = est.tempo === '__sem__' ? 'Sem tempo definido' : (TEMPOS_MAP[est.tempo] ? TEMPOS_MAP[est.tempo].nome : '');
        frag.appendChild(h('div', { class: 'vazio' },
          termo ? ('Nada encontrado para "' + est.busca + '"' + (nomeTempo ? ' em ' + nomeTempo : '') + '.')
            : (nomeTempo ? h('span', null, 'Nenhuma música de ' + p.nome + ' marcada como ' + nomeTempo + '. ', h('button', { class: 'link', type: 'button', onclick: function () { est.tempo = ''; desenharTemposEsc(); desenha(); } }, 'Mostrar todos os tempos'))
              : 'Ainda não há itens de ' + p.nome + ' no banco. Importe seus slides ou crie um item novo.')));
      }
      itens.forEach(function (it) {
        const u = uso.get(it.id);
        const temCif = !!(it.cifra && it.cifra.trim());
        const tom = temCif ? tomOriginalDoItem(it) : '';
        frag.appendChild(h('div', { class: 'esc-item' + (it.id === est.sel ? ' sel' : ''), 'data-id': it.id, role: 'option', 'aria-selected': it.id === est.sel ? 'true' : 'false', tabindex: '0',
          onclick: function () { est.sel = it.id; est.editandoCifra = false; if (!temCif && est.aba === 'cifra') est.aba = 'slides'; atualizarSelecaoLista(); mostrarPrevia(); },
          ondblclick: function () { usar(it.id); },
          onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); usar(it.id); } } },
          h('div', { class: 'esc-item-txt' }, h('strong', null, it.titulo || 'Sem nome'),
            h('span', null, (it.parte !== p.k ? nomeDaParte(it.parte) + ' · ' : '') + plural(C.apararBrancos(C.parseTexto(it.texto)).length, 'slide', 'slides') + (temCif ? ' · cifra' + (tom ? ' (' + tom + ')' : '') : ' · sem cifra') + (u ? ' · usada em ' + dataCurta(u) : '')),
            elTagsTempos(it.tempos, true)),
          h('button', { class: 'bt mini', type: 'button', onclick: function (e) { e.stopPropagation(); usar(it.id); } }, 'Usar')));
      });
      if (lista.replaceChildren) lista.replaceChildren(frag);
      else { limpa(lista); lista.appendChild(frag); }
      lista.scrollTop = sc;
    };
    const barraTempos = h('div', { class: 'esc-tempos', role: 'group', 'aria-label': 'Filtrar por tempo litúrgico' });
    const desenharTemposEsc = function () {
      limpa(barraTempos);
      barraTempos.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (!est.tempo ? ' sel' : ''), 'aria-pressed': !est.tempo ? 'true' : 'false',
        onclick: function () { est.tempo = ''; desenharTemposEsc(); desenha(); } }, 'Todos os tempos'));
      TEMPOS_LIT.forEach(function (t) {
        const ativo = est.tempo === t.k;
        barraTempos.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (ativo ? ' sel' : ''), 'aria-pressed': ativo ? 'true' : 'false',
          onclick: function () { est.tempo = ativo ? '' : t.k; desenharTemposEsc(); desenha(); } },
          h('i', { class: 'tempo-dot', style: 'background:' + t.cor, 'aria-hidden': 'true' }), t.curto));
      });
      barraTempos.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (est.tempo === '__sem__' ? ' sel' : ''), 'aria-pressed': est.tempo === '__sem__' ? 'true' : 'false',
        onclick: function () { est.tempo = est.tempo === '__sem__' ? '' : '__sem__'; desenharTemposEsc(); desenha(); } }, 'Sem tempo'));
    };
    desenharTemposEsc();
    const corpo = h('div', { class: 'escolha' },
      h('div', { class: 'esc-filtros' },
        h('input', { type: 'search', id: 'esc-busca', placeholder: 'Buscar por título, trecho da letra ou tempo litúrgico', 'aria-label': 'Buscar no banco', 'data-foco': true, oninput: function (e) { est.busca = e.target.value; desenha(); } }),
        h('label', { class: 'marca', for: 'esc-todos' }, h('input', { type: 'checkbox', id: 'esc-todos', onchange: function (e) { est.todos = e.target.checked; desenha(); } }), 'Mostrar o banco todo')),
      barraTempos,
      h('div', { class: 'esc-colunas' }, lista, previa),
      h('div', { class: 'linha-botoes' },
        h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); S.banco.sel = ''; S.banco.rascunho = { id: '', titulo: '', parte: p.k, texto: '', cifra: '', tom: '', obs: '', tempos: (est.tempo && est.tempo !== '__sem__') ? [est.tempo] : [] }; S.banco.sujo = false; S.banco.modo = 'slides'; S.banco.tomTeste = ''; irPara('banco'); } }, 'Criar item novo'),
        h('button', { class: 'bt', type: 'button', onclick: function () {
          const r = resolver(p, m, uso);
          m.escolhas[p.k] = { m: 'texto', t: r.tipo === 'texto' ? r.texto : '' }; if (m.tons) delete m.tons[p.k]; missaMudou(); fecharJanela(); desenharRoteiro(); desenharTelao();
          const ta = $('#txt-' + p.k); if (ta) ta.focus();
        } }, 'Digitar só para esta missa'),
        (m.escolhas[p.k] || atual.auto) ? h('button', { class: 'bt quieto', type: 'button', onclick: function () {
          if (p.fixo && atual.auto) m.escolhas[p.k] = { m: 'nada' }; else delete m.escolhas[p.k];
          if (m.tons) delete m.tons[p.k];
          missaMudou(); fecharJanela(); desenharRoteiro(); desenharTelao();
        } }, 'Deixar sem nada') : null));
    abrirJanela(p.nome, corpo, { larga: true });
    desenha(); mostrarPrevia();
  }

  /* ───────────── baixar o .pptx e copiar o roteiro ───────────── */
  function b64ParaBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function bytesParaB64(u8) { let s = ''; const passo = 0x8000; for (let i = 0; i < u8.length; i += passo) s += String.fromCharCode.apply(null, u8.subarray(i, i + passo)); return btoa(s); }
  function nomeSeguro(t) { return String(t || '').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90); }

  /** o aparelho/visualização não liberou o download: explica a causa provável e o caminho que funciona */
  function explicarDownload(detalhe) {
    const semConta = Dados.modo === 'local';
    const itens = [];
    if (semConta) itens.push(h('li', null, h('strong', null, 'Você abriu a página sem entrar na sua conta do Claude. '), 'Entre na conta neste aparelho (no navegador, em claude.ai, ou no app do Claude) e abra o link de novo.'));
    else itens.push(h('li', null, h('strong', null, 'Neste aparelho o Claude não liberou o download para a página. '), 'Costuma resolver: atualizar o app do Claude, ou abrir o link pelo navegador com a sua conta aberta em claude.ai.'));
    if (!semConta && !Dados.somenteLeitura) itens.push(h('li', null, h('strong', null, 'Sua missa já está guardada. '), 'No computador, abra o app, clique em Missas anteriores, abra esta missa e baixe por lá.'));
    else if (!semConta) itens.push(h('li', null, 'No computador o download funciona: abra o mesmo link por lá.'));
    abrirJanela('Não deu para baixar neste aparelho', h('div', { class: 'confirma' },
      h('ul', { class: 'bom-saber' }, itens),
      h('p', { class: 'apagado detalhe' }, 'Detalhe para suporte: ' + detalhe + ' · banco ' + Dados.modo + (Dados.somenteLeitura ? ' · leitura' : '')),
      h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt primario', type: 'button', 'data-foco': true, onclick: fecharJanela }, 'Entendi'))));
  }
  async function entregarArquivo(nome, dados) {
    if (!Dados.downloads && Dados.dentroDoClaude) {              // pode não ter vindo na abertura: pede de novo
      try { Dados.downloads = await Promise.race([Promise.resolve(window.claude.use('downloads')), espera(5000).then(function () { return null; })]); } catch (e) { /* segue */ }
    }
    if (Dados.downloads) {
      try { await Dados.downloads.save({ filename: nome, data: dados }); return true; }
      catch (e) {
        const c = (e && e.code) || 'desconhecido';
        if (c === 'declined') return false;                                   // a pessoa disse não: nada a avisar
        if (c === 'rate_limited') aviso('Já há um pedido de download aberto. Responda a ele e tente de novo.', 'erro');
        else if (c === 'too_large') aviso('O arquivo ficou grande demais para baixar por aqui.', 'erro');
        else explicarDownload('salvar recusado (' + c + ')');
        return false;
      }
    }
    if (Dados.dentroDoClaude) { explicarDownload('função de salvar indisponível'); return false; }
    try {                                                    // arquivo aberto direto no navegador, fora do Claude
      const blob = dados instanceof Blob ? dados : new Blob([dados]);
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: nome }); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
      return true;
    } catch (e) { aviso('Não foi possível baixar o arquivo.', 'erro'); return false; }
  }

  async function baixarPptx() {
    const m = S.missa;
    const montada = C.montarMissa(m.titulo, partesDaMissa(m), estiloDaMissa());
    if (!montada.length) { aviso('Ainda não há slides. Escreva a celebração ou escolha alguma música.', 'erro'); return; }
    if (!window.JSZip) { aviso('Uma parte da página não carregou. Confira a internet e recarregue.', 'erro'); return; }
    const bts = Array.from(document.querySelectorAll('#bt-baixar, #bt-baixar-fixo')); const rotulo = bts.length ? bts[0].textContent : '';
    bts.forEach(function (b) { b.disabled = true; b.textContent = 'Preparando o arquivo…'; });
    try {
      const ids = {}; montada.forEach(function (x) { x.desenho.formas.forEach(function (f) { if (f.tipo === 'img') ids[f.id] = true; }); });
      const imagens = {};
      for (const id of Object.keys(ids)) { const im = await Dados.imagem(id); if (im && im.b64) imagens[id] = { bytes: b64ParaBytes(im.b64), ext: im.ext }; }
      const blob = await C.gerarPptx(montada.map(function (x) { return x.desenho; }), { JSZip: window.JSZip, modelo: MODELO, imagens: imagens, titulo: m.titulo || 'Missa', tipo: 'blob', corDestaque: corDestaque() });
      const nome = nomeSeguro((m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.pptx';
      if (S.missaSuja) salvarMissaDepois.agora();
      if (await entregarArquivo(nome, blob)) aviso('Arquivo pronto: ' + nome);
    } catch (e) { console.error(e); aviso('Não foi possível montar o arquivo. Tente de novo.', 'erro'); }
    finally { bts.forEach(function (b) { b.disabled = false; b.textContent = rotulo; }); }
  }

  function textoDoRoteiro() {
    const m = S.missa, uso = usoDosItens(), linhas = [];
    linhas.push((m.titulo || 'Missa').trim() + (m.data ? ' — ' + dataBR(m.data) : ''));
    roteiro().forEach(function (p) {
      const r = resolver(p, m, uso);
      if (!r.ativo || !r.texto.trim()) return;
      if (r.tipo === 'item') { if (!p.fixo) { const tm = r.item.cifra && r.item.cifra.trim() ? tomDaParte(p, m, r.item) : ''; linhas.push(p.nome + ': ' + (r.item.titulo || '') + (tm ? ' (Tom: ' + tm + ')' : '')); } else if (p.k === 'oracao_eucaristica') linhas.push(r.item.titulo || p.nome); }
      else { const tm = r.cifra && r.cifra.trim() ? tomDaParte(p, m, { tom: r.tom, cifra: r.cifra }) : ''; linhas.push(p.nome + ': ' + C.textoPuro(r.texto).split('\n').filter(Boolean)[0] + (tm ? ' (Tom: ' + tm + ')' : '')); }
    });
    return linhas.join('\n');
  }
  async function copiarRoteiro() {
    const txt = textoDoRoteiro();
    try { await navigator.clipboard.writeText(txt); aviso('Roteiro copiado. É só colar no grupo.'); }
    catch (e) {
      const ta = h('textarea', { class: 'copia', rows: '14', readonly: true, 'data-foco': true }); ta.value = txt;
      abrirJanela('Roteiro da missa', h('div', null, h('p', null, 'Selecione o texto e copie:'), ta));
      setTimeout(function () { ta.select(); }, 60);
    }
  }

  /* ───────────── aba: Banco ───────────── */
  function telaBanco() {
    const b = S.banco;
    const raiz = h('section', { class: 'banco' + ((b.sel || b.rascunho) ? ' editando' : '') });
    const partes = roteiro();
    const filtro = h('select', { id: 'b-parte', 'aria-label': 'Filtrar por parte da missa', onchange: function (e) { b.parte = e.target.value; desenharListaBanco(); } },
      h('option', { value: '' }, 'Todas as partes'),
      partes.map(function (p) { return h('option', { value: p.k, selected: b.parte === p.k }, p.nome); }),
      h('option', { value: 'outro', selected: b.parte === 'outro' }, 'Outros'));
    const filtroTempo = h('select', { id: 'b-tempo', 'aria-label': 'Filtrar por tempo litúrgico', onchange: function (e) { b.tempo = e.target.value; desenharListaBanco(); } },
      h('option', { value: '', selected: !b.tempo }, 'Todos os tempos litúrgicos'),
      TEMPOS_LIT.map(function (t) { return h('option', { value: t.k, selected: b.tempo === t.k }, t.nome); }),
      h('option', { value: '__sem__', selected: b.tempo === '__sem__' }, 'Sem tempo definido'));
    raiz.appendChild(h('div', { class: 'banco-lista' },
      h('div', { class: 'banco-filtros' },
        h('input', { type: 'search', id: 'b-busca', value: b.busca, placeholder: 'Buscar título, letra ou tempo litúrgico', 'aria-label': 'Buscar no banco', oninput: function (e) { b.busca = e.target.value; desenharListaBanco(); } }),
        filtro,
        h('button', { class: 'bt primario', type: 'button', onclick: function () { editarItem(null, b.parte && b.parte !== 'outro' ? b.parte : 'entrada'); } }, 'Novo item'),
        filtroTempo),
      h('div', { class: 'lista', id: 'b-lista' })));
    raiz.appendChild(h('div', { class: 'banco-editor', id: 'b-editor' }));
    setTimeout(function () { desenharListaBanco(); desenharEditor(); }, 0);
    return raiz;
  }
  function desenharListaBanco() {
    const caixa = $('#b-lista'); if (!caixa) return;
    const sc = caixa.scrollTop;
    const frag = document.createDocumentFragment();
    const b = S.banco, termo = C.normalizar(b.busca), uso = usoDosItens();
    let itens = Array.from(Dados.itens.values());
    if (b.parte) itens = itens.filter(function (it) { return b.parte === 'outro' ? !parteDoRoteiro(it.parte) : it.parte === b.parte; });
    if (b.tempo === '__sem__') itens = itens.filter(function (it) { return !normalizarTempos(it.tempos).length; });
    else if (b.tempo) itens = itens.filter(function (it) { return normalizarTempos(it.tempos).indexOf(b.tempo) >= 0; });
    if (termo) itens = itens.filter(function (it) { return C.normalizar(it.titulo).indexOf(termo) >= 0 || C.normalizar(C.textoPuro(it.texto)).indexOf(termo) >= 0 || C.normalizar(it.cifra || '').indexOf(termo) >= 0 || C.normalizar(textoTemposNorm(it)).indexOf(termo) >= 0; });
    if (!itens.length) {
      frag.appendChild(h('div', { class: 'vazio' },
        Dados.itens.size ? 'Nada encontrado com esse filtro.' : h('span', null, 'O banco está vazio. ', h('button', { class: 'link', type: 'button', onclick: function () { irPara('importar'); } }, 'Importe seus slides antigos'), ' ou crie um item novo.')));
      if (caixa.replaceChildren) caixa.replaceChildren(frag);
      else { limpa(caixa); caixa.appendChild(frag); }
      return;
    }
    const ordem = roteiro().map(function (p) { return p.k; });
    const grupos = new Map();
    itens.forEach(function (it) { const k = parteDoRoteiro(it.parte) ? it.parte : 'outro'; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(it); });
    Array.from(grupos.keys()).sort(function (a, c) { return (ordem.indexOf(a) < 0 ? 999 : ordem.indexOf(a)) - (ordem.indexOf(c) < 0 ? 999 : ordem.indexOf(c)); }).forEach(function (k) {
      const lista = grupos.get(k).sort(function (a, c) { return compara(a.titulo || '', c.titulo || ''); });
      frag.appendChild(h('h3', null, nomeDaParte(k), h('span', { class: 'conta' }, String(lista.length))));
      lista.forEach(function (it) {
        const u = uso.get(it.id);
        const temCif = !!(it.cifra && it.cifra.trim());
        const tom = temCif ? tomOriginalDoItem(it) : '';
        frag.appendChild(h('button', { class: 'item' + (it.id === b.sel ? ' sel' : ''), 'data-id': it.id, type: 'button', onclick: function () { editarItem(it.id); } },
          h('div', { class: 'item-cab' }, h('strong', null, it.titulo || 'Sem nome'), it.oficial ? h('span', { class: 'etiqueta oficial', title: 'Item oficial da paróquia' }, '★ oficial') : null),
          h('span', null, plural(C.apararBrancos(C.parseTexto(it.texto)).length, 'slide', 'slides') + (temCif ? ' · cifra' + (tom ? ' (' + tom + ')' : '') : '') + (u ? ' · usada em ' + dataCurta(u) : '')),
          elTagsTempos(it.tempos, true)));
      });
    });
    if (caixa.replaceChildren) caixa.replaceChildren(frag);
    else { limpa(caixa); caixa.appendChild(frag); }
    caixa.scrollTop = sc;
  }
  async function editarItem(id, parteNova, modoInicial) {
    const b = S.banco;
    if (b.sujo && !(await confirmar('Alterações não salvas', 'Você mudou este item e não salvou. Descartar as mudanças?', 'Descartar', true))) return;
    if (id) { const it = Dados.itens.get(id); if (!it) return; b.sel = id; b.rascunho = { id: id, titulo: it.titulo || '', parte: it.parte || 'outro', texto: it.texto || '', cifra: it.cifra || '', tom: it.tom || '', obs: it.obs || '', tempos: normalizarTempos(it.tempos), oficial: !!it.oficial }; }
    else { b.sel = ''; b.rascunho = { id: '', titulo: '', parte: parteNova || 'entrada', texto: '', cifra: '', tom: '', obs: '', tempos: (b.tempo && b.tempo !== '__sem__') ? [b.tempo] : [], oficial: false }; }
    b.sujo = false;
    b.modo = modoInicial || 'slides';
    b.tomTeste = '';
    const sec = $('.banco'); if (sec) sec.classList.add('editando');
    const listaEl = $('#b-lista');
    if (listaEl && listaEl.querySelector('.item')) {
      listaEl.querySelectorAll('.item').forEach(function (el) { el.classList.toggle('sel', el.dataset.id === b.sel); });
    } else {
      desenharListaBanco();
    }
    desenharEditor();
    if (window.scrollY > 40 || window.innerWidth <= 980) window.scrollTo(0, 0);
    const t = $('#ed-titulo'); if (t && !id) { try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); } }
  }
  function fecharEditor() { S.banco.sel = ''; S.banco.rascunho = null; S.banco.sujo = false; const sec = $('.banco'); if (sec) sec.classList.remove('editando'); desenharListaBanco(); desenharEditor(); }

  /* marca/desmarca um prefixo (*, #, >) nas linhas selecionadas da caixa de texto */
  function alternarPrefixo(ta, pref) {
    const v = ta.value; let a = ta.selectionStart, z = ta.selectionEnd;
    a = v.lastIndexOf('\n', a - 1) + 1;
    let fim = v.indexOf('\n', z > a && v[z - 1] === '\n' ? z - 1 : z); if (fim < 0) fim = v.length;
    const linhas = v.slice(a, fim).split('\n');
    const util = function (l) { return l.trim() && l.trim() !== '_' && !/^-{3,}$/.test(l.trim()); };
    const re = /^\s*([*#><])\s?/;
    const todas = linhas.filter(util).every(function (l) { const m = re.exec(l); return m && m[1] === pref.trim(); });
    const novas = linhas.map(function (l) { if (!util(l)) return l; const limpo = l.replace(re, ''); return todas ? limpo : pref + limpo; });
    const novo = novas.join('\n');
    ta.value = v.slice(0, a) + novo + v.slice(fim);
    ta.focus(); ta.setSelectionRange(a, a + novo.length);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function inserirLinha(ta, bloco) {
    const v = ta.value, pos = ta.selectionStart;
    const antes = v.slice(0, pos).replace(/[ \t]+$/, ''), depois = v.slice(ta.selectionEnd).replace(/^[ \t]+/, '');
    const ini = antes && !/\n$/.test(antes) ? '\n' : '';
    const meio = ini + bloco;
    ta.value = antes + meio + depois.replace(/^\n?/, '\n').replace(/^\n$/, '');
    const c = (antes + meio).length + 1;
    ta.focus(); ta.setSelectionRange(Math.min(c, ta.value.length), Math.min(c, ta.value.length));
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function desenharEditor() {
    const caixa = $('#b-editor'); if (!caixa) return;
    limpa(caixa);
    const b = S.banco, r = b.rascunho;
    if (!r) {
      caixa.appendChild(h('div', { class: 'ed-vazio' },
        h('h2', null, 'Banco de músicas e partes fixas'),
        h('p', null, plural(Dados.itens.size, 'item guardado', 'itens guardados') + '. Escolha um item para ver ou corrigir, ou crie um novo.'),
        h('p', { class: 'apagado' }, 'Em cada música você guarda a letra dos slides e também a cifra no tom original — na hora de montar a missa, o app transpõe sozinho para qualquer tom.')));
      return;
    }
    if (r.cifra == null) r.cifra = '';
    if (r.tom == null) r.tom = '';
    const uso = usoDosItens();
    const sujou = function () { b.sujo = true; const s = $('#ed-salvar'); if (s) s.textContent = 'Salvar'; };
    const partes = roteiro();
    const tomAtualOrig = C.canonizarTom(r.tom) || C.detectarTom(r.cifra) || '';

    const travItem = !podeEditarItem(r);
    if (travItem && r.oficial) {
      caixa.appendChild(h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, '★ Item oficial da paróquia.'), ' Somente coordenadores podem alterar ou apagar. Você pode usar normalmente nas missas ou clicar em ', h('strong', null, 'Duplicar'), ' para criar uma variação.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario mini', type: 'button', onclick: function () { abrirModalCoordenador(function () { desenharEditor(); }); } }, 'Entrar como Coordenador'))));
    }
    caixa.appendChild(h('div', { class: 'ed-cab' },
      h('button', { class: 'bt quieto voltar', type: 'button', onclick: async function () { if (b.sujo && !(await confirmar('Alterações não salvas', 'Descartar as mudanças deste item?', 'Descartar', true))) return; fecharEditor(); } }, '‹ Banco'),
      h('label', { class: 'campo cresce', for: 'ed-titulo' }, h('span', null, 'Título'),
        h('input', { id: 'ed-titulo', type: 'text', value: r.titulo, placeholder: 'Nome da música ou da oração', autocomplete: 'off', oninput: function (e) { r.titulo = e.target.value; sujou(); } })),
      h('label', { class: 'campo', for: 'ed-parte' }, h('span', null, 'Parte da missa'),
        h('select', { id: 'ed-parte', onchange: function (e) { r.parte = e.target.value; sujou(); } },
          partes.map(function (p) { return h('option', { value: p.k, selected: r.parte === p.k }, p.nome); }),
          h('option', { value: 'outro', selected: !parteDoRoteiro(r.parte) }, 'Outros')))));

    r.tempos = normalizarTempos(r.tempos);
    caixa.appendChild(h('div', { class: 'ed-tempos' },
      h('span', null, 'Tempo litúrgico (opcional — marque um ou mais, ou deixe sem marcar se serve para qualquer tempo)'),
      elSeletorTempos(r.tempos, travItem, function (novos) { r.tempos = novos; sujou(); })));

    caixa.appendChild(h('div', { class: 'ed-abas', role: 'tablist', 'aria-label': 'Conteúdo do item' },
      h('button', { class: 'ed-aba' + (b.modo !== 'cifra' ? ' sel' : ''), type: 'button', role: 'tab', 'aria-selected': b.modo !== 'cifra' ? 'true' : 'false', onclick: function () { b.modo = 'slides'; desenharEditor(); } },
        'Slides (letra)', r.texto.trim() ? h('span', { class: 'conta' }, String(C.apararBrancos(C.parseTexto(r.texto)).length)) : null),
      h('button', { class: 'ed-aba' + (b.modo === 'cifra' ? ' sel' : ''), type: 'button', role: 'tab', 'aria-selected': b.modo === 'cifra' ? 'true' : 'false', onclick: function () { b.modo = 'cifra'; desenharEditor(); } },
        'Cifra', r.cifra.trim() ? h('span', { class: 'conta' }, tomAtualOrig || '♪') : null)));

    if (b.modo === 'cifra') {
      const previaCifra = h('div', { class: 'cifra-previa-box', id: 'ed-cifra-previa' });
      const desenharPreviaCifra = function () {
        limpa(previaCifra);
        if (!r.cifra.trim()) {
          previaCifra.appendChild(h('p', { class: 'vazio' }, 'Cole a cifra ao lado (pode vir direto do CifraClub). Os acordes reconhecidos aparecem destacados aqui.'));
          return;
        }
        const orig = C.canonizarTom(r.tom) || C.detectarTom(r.cifra) || '';
        const dest = C.canonizarTom(b.tomTeste) || orig;
        const textoExibido = (orig && dest) ? C.transporCifra(r.cifra, orig, dest) : r.cifra;
        previaCifra.appendChild(h('div', { class: 'cifra-previa-cab' },
          h('strong', null, 'Prévia da cifra' + (dest && orig && dest !== orig ? ' (teste de transposição)' : '')),
          dest ? h('span', { class: 'cf-tom-tag' }, 'Tom: ' + dest + (orig && dest !== orig ? ' (orig. ' + orig + ')' : '')) : null));
        previaCifra.appendChild(elCifraPre(textoExibido));
      };
      const refazPreviaCifra = adia(desenharPreviaCifra, 180);

      const boxTeste = h('div', { class: 'campo' });
      const btExtrair = h('button', { class: 'bt mini', type: 'button', disabled: !r.cifra.trim(), title: 'Copia só a letra (sem os acordes) para a aba Slides', onclick: async function () {
        const letra = C.extrairLetraDaCifra(r.cifra);
        if (!letra.trim()) { aviso('Não encontrei versos de letra nesta cifra.', 'erro'); return; }
        if (r.texto.trim() && !(await confirmar('Substituir texto dos slides', 'Já existe uma letra na aba Slides. Substituir pela letra extraída da cifra?', 'Substituir', true))) return;
        r.texto = letra; sujou(); b.modo = 'slides'; aviso('Letra extraída para os slides. Confira as quebras de slide.'); desenharEditor();
      } }, 'Extrair letra para os slides');

      const desenharTesteTom = function () {
        limpa(boxTeste);
        const origEfetivo = C.canonizarTom(r.tom) || C.detectarTom(r.cifra) || '';
        btExtrair.disabled = !r.cifra.trim();
        if (!origEfetivo) return;
        const tomDestAtual = C.canonizarTom(b.tomTeste) || origEfetivo;
        const listaTeste = C.tonsDoMesmoModo(origEfetivo);
        boxTeste.appendChild(h('span', null, 'Testar em outro tom'));
        boxTeste.appendChild(h('div', { class: 'cifra-teste' },
          h('button', { class: 'bt mini', type: 'button', title: 'Descer meio tom', onclick: function () { b.tomTeste = C.deslocarTom(tomDestAtual, -1); desenharTesteTom(); desenharPreviaCifra(); } }, '−½'),
          h('select', { 'aria-label': 'Testar transposição', onchange: function (e) { b.tomTeste = e.target.value === origEfetivo ? '' : e.target.value; desenharTesteTom(); desenharPreviaCifra(); } },
            listaTeste.map(function (t) { return h('option', { value: t, selected: t === tomDestAtual }, t + (t === origEfetivo ? ' ★' : '')); })),
          h('button', { class: 'bt mini', type: 'button', title: 'Subir meio tom', onclick: function () { b.tomTeste = C.deslocarTom(tomDestAtual, 1); desenharTesteTom(); desenharPreviaCifra(); } }, '+½'),
          b.tomTeste && b.tomTeste !== origEfetivo ? h('button', { class: 'bt quieto mini', type: 'button', onclick: function () { b.tomTeste = ''; desenharTesteTom(); desenharPreviaCifra(); } }, 'Original') : null));
      };

      const selOrig = selectTodosTons(r.tom, 'ed-tom', 'Tom original da cifra', function (v) {
        r.tom = v; b.tomTeste = ''; sujou(); desenharTesteTom(); desenharPreviaCifra();
      });

      const btDetectar = h('button', { class: 'bt mini', type: 'button', title: 'Analisa o campo harmônico da cifra para descobrir o tom original', onclick: function () {
        if (!r.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
        const det = C.detectarTom(r.cifra);
        if (!det) { aviso('Não consegui identificar acordes suficientes.', 'erro'); return; }
        r.tom = det; selOrig.value = det; b.tomTeste = ''; sujou(); desenharTesteTom(); desenharPreviaCifra();
        aviso('Tom detectado pelo campo harmônico: ' + det);
      } }, 'Detectar');
      const barra = h('div', { class: 'cifra-barra' },
        h('div', { class: 'campo' }, h('span', null, 'Tom original da cifra'),
          h('div', { class: 'cifra-teste' }, selOrig, btDetectar)),
        boxTeste,
        h('div', { class: 'campo', style: 'margin-left:auto' }, h('span', null, 'Atalho'), btExtrair));
      desenharTesteTom();

      const taCifra = h('textarea', { id: 'ed-cifra', spellcheck: 'false', 'aria-label': 'Cifra da música',
        placeholder: 'Cole a cifra no tom que você tiver (por exemplo, direto do CifraClub):\n\n[Intro] G  D/F#  Em7  C9\n\nG          D/F#        Em7\n  Hoje é tempo de louvar a Deus\nC9          Am7      D7/4  D7\n  Em nós agora habita o seu Espírito',
        oninput: function (e) {
          r.cifra = e.target.value;
          if (!r.tom) {
            const det = C.detectarTom(r.cifra);
            if (det) { r.tom = det; selOrig.value = det; }
          }
          sujou(); desenharTesteTom(); refazPreviaCifra();
        } });
      taCifra.value = r.cifra;

      caixa.appendChild(barra);
      caixa.appendChild(h('div', { class: 'ed-corpo' },
        h('div', { class: 'ed-texto' },
          taCifra,
          h('details', { class: 'ajuda' }, h('summary', null, 'Como colar e transpor cifras'),
            h('dl', null,
              h('dt', null, 'Acordes acima'), h('dd', null, 'formato padrão (tipo CifraClub): o app mantém os espaços alinhados sobre a letra ao transpor'),
              h('dt', null, 'Intro / Solo'), h('dd', null, 'linhas como Intro: G D/F# Em C ou [Intro] G D Em C também são transpostas'),
              h('dt', null, '[G]no meio'), h('dd', null, 'acordes entre colchetes dentro da frase também funcionam'),
              h('dt', null, 'Tom original'), h('dd', null, 'se ficar em branco, o app tenta detectar o tom sozinho; você pode corrigir quando quiser'))),
          h('label', { class: 'campo', for: 'ed-obs' }, h('span', null, 'Observações'),
            h('input', { id: 'ed-obs', type: 'text', value: r.obs, placeholder: 'Capotraste, ritmo, autor, quando costuma usar', autocomplete: 'off', oninput: function (e) { r.obs = e.target.value; sujou(); } }))),
        previaCifra));
      desenharPreviaCifra();
    } else {
      const previa = h('div', { class: 'ed-previa', id: 'ed-previa' });
      const refazPrevia = adia(function () { limpa(previa).appendChild(elPrevia(r.texto)); }, 220);
      const ta = h('textarea', { id: 'ed-texto', spellcheck: 'true', lang: 'pt-BR', 'aria-label': 'Texto do item', placeholder: 'Cole ou digite a letra.\n\nUma linha em branco começa um novo slide.',
        oninput: function (e) { r.texto = e.target.value; sujou(); refazPrevia(); },
        onkeydown: function (e) { if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); alternarPrefixo(ta, '*'); } } });
      ta.value = r.texto;
      caixa.appendChild(h('div', { class: 'ed-corpo' },
        h('div', { class: 'ed-texto' },
          h('div', { class: 'ferramentas', role: 'toolbar', 'aria-label': 'Marcar o texto' },
            h('button', { class: 'bt mini', type: 'button', title: 'Negrito nas linhas selecionadas (Ctrl+B)', onclick: function () { alternarPrefixo(ta, '*'); } }, h('b', null, 'Refrão')),
            h('button', { class: 'bt mini azul', type: 'button', title: 'Título em azul', onclick: function () { alternarPrefixo(ta, '# '); } }, 'Título'),
            h('button', { class: 'bt mini azul', type: 'button', title: 'Fala do padre ou orientação, em azul itálico', onclick: function () { alternarPrefixo(ta, '> '); } }, h('i', null, 'Padre')),
            h('button', { class: 'bt mini', type: 'button', title: 'Começa um novo slide neste ponto', onclick: function () { inserirLinha(ta, ''); } }, 'Novo slide'),
            h('button', { class: 'bt mini', type: 'button', title: 'Linha vazia dentro do mesmo slide', onclick: function () { inserirLinha(ta, '_'); } }, 'Linha vazia'),
            h('button', { class: 'bt mini', type: 'button', title: 'Slide todo preto (pausa)', onclick: function () { inserirLinha(ta, '\n---\n'); } }, 'Slide preto')),
          ta,
          h('details', { class: 'ajuda' }, h('summary', null, 'Como marcar o texto'),
            h('dl', null,
              h('dt', null, 'linha em branco'), h('dd', null, 'começa um novo slide'),
              h('dt', null, '*linha'), h('dd', null, 'negrito: refrão e respostas do povo'),
              h('dt', null, '# linha'), h('dd', null, 'título em azul'),
              h('dt', null, '> linha'), h('dd', null, 'fala do padre ou orientação, em azul itálico'),
              h('dt', null, '{trecho}'), h('dd', null, 'trecho em azul no meio da linha, como {TODOS:}'),
              h('dt', null, '_'), h('dd', null, 'linha vazia dentro do slide'),
              h('dt', null, '---'), h('dd', null, 'slide preto'),
              h('dt', null, '< linha'), h('dd', null, 'crédito pequeno no rodapé'))),
          h('label', { class: 'campo', for: 'ed-obs' }, h('span', null, 'Observações'),
            h('input', { id: 'ed-obs', type: 'text', value: r.obs, placeholder: 'Capotraste, ritmo, autor, quando costuma usar', autocomplete: 'off', oninput: function (e) { r.obs = e.target.value; sujou(); } }))),
        previa));
      limpa(previa).appendChild(elPrevia(r.texto));
    }

    const u = r.id ? uso.get(r.id) : null;
    caixa.appendChild(h('div', { class: 'ed-acoes' },
      h('button', { class: 'bt primario', type: 'button', id: 'ed-salvar', disabled: travItem, onclick: salvarRascunho }, r.id ? 'Salvar' : 'Guardar no banco'),
      r.id ? h('button', { class: 'bt', type: 'button', onclick: function () { b.sel = ''; b.rascunho = { id: '', titulo: (r.titulo || '') + ' (cópia)', parte: r.parte, texto: r.texto, cifra: r.cifra || '', tom: r.tom || '', obs: r.obs, tempos: normalizarTempos(r.tempos), oficial: false }; b.sujo = true; desenharListaBanco(); desenharEditor(); } }, 'Duplicar') : null,
      (ehCoordenador() && Dados.modo === 'firebase') ? h('label', { class: 'marca', title: 'Protege este item contra edição ou exclusão de outros músicos' },
        h('input', { type: 'checkbox', checked: !!r.oficial, onchange: function (e) { r.oficial = e.target.checked; sujou(); } }), '★ Oficial') : null,
      r.id ? h('button', { class: 'bt quieto perigo', type: 'button', disabled: travItem, onclick: async function () {
        if (!(await confirmar('Apagar do banco', 'Apagar "' + (r.titulo || 'Sem nome') + '"? As missas já baixadas não mudam.' + (Dados.modo === 'firebase' ? ' O Coordenador pode restaurar depois pela Lixeira.' : ''), 'Apagar', true))) return;
        try { await Dados.apagarItem(r.id); aviso('Item apagado.'); b.sujo = false; fecharEditor(); } catch (e) { aviso(mensagemErro(e), 'erro'); }
      } }, 'Apagar') : null,
      h('span', { class: 'apagado' }, (function () {
        const base = u ? 'Usada pela última vez em ' + dataBR(u) : (r.id ? 'Ainda não entrou em nenhuma missa guardada' : '');
        const orig = r.id ? Dados.itens.get(r.id) : null;
        const aud = orig && orig.editadoPorNome ? (' · editado por ' + orig.editadoPorNome + (orig.atualizado ? ' em ' + dataHoraCurta(orig.atualizado) : '')) : '';
        return base + aud;
      })())));
  }
  async function salvarRascunho() {
    const b = S.banco, r = b.rascunho; if (!r) return;
    const titulo = r.titulo.trim() || C.nomeBonito(C.textoPuro(r.texto).split('\n')[0] || C.extrairLetraDaCifra(r.cifra || '').split('\n')[0] || '');
    if (!r.texto.trim() && !(r.cifra || '').trim()) { aviso('Escreva ou cole a letra ou a cifra antes de guardar.', 'erro'); return; }
    if (!titulo) { aviso('Dê um título ao item.', 'erro'); return; }
    const antigo = r.id ? Dados.itens.get(r.id) : null;
    const cifraLimpa = String(r.cifra || '').replace(/\s+$/, '');
    const tomFinal = C.canonizarTom(r.tom) || (cifraLimpa ? C.detectarTom(cifraLimpa) : '');
    if (!podeEditarItem(r)) { abrirModalCoordenador(); return; }
    const item = { id: r.id || novoId('i'), titulo: titulo, parte: r.parte, texto: r.texto.replace(/\s+$/, ''), cifra: cifraLimpa, tom: tomFinal, obs: r.obs.trim(), tempos: normalizarTempos(r.tempos), oficial: !!r.oficial, criado: antigo ? antigo.criado : Date.now() };
    try {
      await Dados.salvarItem(item);
      b.sel = item.id; r.id = item.id; r.titulo = titulo; r.tom = tomFinal; b.sujo = false;
      aviso('Guardado no banco.');
      desenharListaBanco(); desenharEditor(); const s = $('#ed-salvar'); if (s) s.textContent = 'Salvo';
    } catch (e) { aviso(mensagemErro(e), 'erro'); }
  }

  /* ───────────── aba: Importar ───────────── */
  function telaImportar() {
    const raiz = h('section', { class: 'importar' });
    const entrada = h('input', { type: 'file', id: 'imp-arq', accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation', multiple: true, class: 'oculto', onchange: function (e) { receberArquivos(e.target.files); e.target.value = ''; } });
    const zona = h('div', { class: 'zona', id: 'imp-zona',
      ondragover: function (e) { e.preventDefault(); zona.classList.add('sobre'); },
      ondragleave: function () { zona.classList.remove('sobre'); },
      ondrop: function (e) { e.preventDefault(); zona.classList.remove('sobre'); receberArquivos(e.dataTransfer.files); } },
      h('h2', null, 'Traga os slides que você já fez'),
      h('p', null, 'Solte aqui um ou vários arquivos .pptx de missas anteriores. O app separa cada música e cada parte fixa, reconhece refrão (negrito) e falas do padre (azul), e você escolhe o que guardar no banco.'),
      h('label', { class: 'bt primario grande', for: 'imp-arq', tabindex: '0', role: 'button', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); entrada.click(); } } }, 'Escolher arquivos .pptx'),
      entrada,
      h('p', { class: 'apagado' }, 'Os arquivos são lidos aqui mesmo, no seu navegador. Slides feitos no Google Slides: Arquivo › Baixar › Microsoft PowerPoint (.pptx).'));
    raiz.appendChild(zona);
    raiz.appendChild(h('div', { id: 'imp-lista' }));
    setTimeout(desenharImportados, 0);
    return raiz;
  }
  async function receberArquivos(lista) {
    const arqs = Array.from(lista || []).filter(function (f) { return /\.pptx$/i.test(f.name); });
    if (!arqs.length) { aviso('Escolha arquivos .pptx (apresentações do PowerPoint).', 'erro'); return; }
    if (!window.JSZip) { aviso('Uma parte da página não carregou. Confira a internet e recarregue.', 'erro'); return; }
    for (const f of arqs) {
      const reg = { id: novoId('a'), nome: f.name, estado: 'lendo', titulo: '', linhas: [], imagens: {}, abrir: false };
      S.importar.arquivos.unshift(reg); desenharImportados();
      try {
        const lido = await C.lerPptx(await f.arrayBuffer(), { JSZip: window.JSZip, DOMParser: window.DOMParser });
        const cl = C.classificar(lido.slides);
        reg.titulo = cl.titulo; reg.imagens = lido.imagens; reg.nSlides = lido.slides.length;
        reg.linhas = cl.blocos.map(function (b) {
          const p = parteDoRoteiro(b.parte);
          return { parte: p ? b.parte : 'outro', nome: b.nome, texto: b.texto, nSlides: b.nSlides, guardar: !(p && p.modo === 'texto'), aberto: false };
        });
        reg.estado = reg.linhas.length ? 'pronto' : 'vazio';
      } catch (e) { console.error(e); reg.estado = 'erro'; reg.erro = (e && e.message) || 'Não foi possível ler este arquivo.'; }
      desenharImportados();
    }
  }
  /** índice do banco por conteúdo, para não guardar duas vezes a mesma coisa */
  function indicePorConteudo() {
    const m = new Map();
    Dados.itens.forEach(function (it) { const k = C.chaveTexto(it.texto); if (k && !m.has(k)) m.set(k, it); });
    return m;
  }
  function desenharImportados() {
    const caixa = $('#imp-lista'); if (!caixa) return;
    limpa(caixa);
    const indice = indicePorConteudo();
    const partes = roteiro();
    S.importar.arquivos.forEach(function (reg) {
      const cartao = h('article', { class: 'arquivo' });
      cartao.appendChild(h('header', null, h('h3', null, reg.nome),
        h('button', { class: 'bt quieto', type: 'button', 'aria-label': 'Tirar da lista', onclick: function () { S.importar.arquivos = S.importar.arquivos.filter(function (x) { return x !== reg; }); desenharImportados(); } }, '×')));
      if (reg.estado === 'lendo') { cartao.appendChild(h('p', { class: 'apagado' }, 'Lendo o arquivo…')); caixa.appendChild(cartao); return; }
      if (reg.estado === 'erro') { cartao.appendChild(h('p', { class: 'erro' }, reg.erro)); caixa.appendChild(cartao); return; }
      if (reg.estado === 'vazio') { cartao.appendChild(h('p', { class: 'apagado' }, 'Não encontrei texto nos slides deste arquivo.')); caixa.appendChild(cartao); return; }
      if (reg.estado === 'guardado') {
        cartao.appendChild(h('p', { class: 'ok' }, reg.resumo));
        cartao.appendChild(h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt', type: 'button', onclick: function () { S.banco.sel = ''; S.banco.rascunho = null; irPara('banco'); } }, 'Ver no banco'),
          h('button', { class: 'bt', type: 'button', onclick: function () { irPara('montar'); } }, 'Montar missa')));
        caixa.appendChild(cartao); return;
      }
      cartao.appendChild(h('p', { class: 'apagado' }, plural(reg.nSlides, 'slide', 'slides') + ' → ' + plural(reg.linhas.length, 'parte encontrada', 'partes encontradas') + '. Confira a parte e o nome de cada uma; desmarque o que não quer guardar.'));
      if (reg.linhas.length <= 2 && reg.nSlides > 20) cartao.appendChild(h('p', { class: 'nota' }, 'Este arquivo não tem slides pretos entre as partes, então veio quase tudo num bloco só. Você pode guardar assim e dividir no Banco, ou pôr um slide preto entre as partes no arquivo e importar de novo.'));
      const tabela = h('div', { class: 'imp-tabela', role: 'table', 'aria-label': 'Partes encontradas em ' + reg.nome });
      reg.linhas.forEach(function (l, i) {
        const existente = indice.get(C.chaveTexto(l.texto));
        l.existente = existente ? existente.id : '';
        const pr = parteDoRoteiro(l.parte);
        const doDia = pr && pr.modo === 'texto';
        const situacao = existente ? 'já está no banco' : (doDia ? 'texto do dia' : 'novo');
        const linha = h('div', { class: 'imp-linha' + (existente ? ' existe' : ''), role: 'row' },
          h('input', { type: 'checkbox', id: reg.id + '-g' + i, checked: !existente && l.guardar, disabled: !!existente, 'aria-label': 'Guardar ' + l.nome, onchange: function (e) { l.guardar = e.target.checked; atualizaBotao(); } }),
          h('select', { 'aria-label': 'Parte da missa', onchange: function (e) { l.parte = e.target.value; const p2 = parteDoRoteiro(l.parte); if (!existente) l.guardar = !(p2 && p2.modo === 'texto'); desenharImportados(); } },
            partes.map(function (p) { return h('option', { value: p.k, selected: l.parte === p.k }, p.nome); }),
            h('option', { value: 'outro', selected: l.parte === 'outro' }, 'Outros')),
          h('input', { type: 'text', value: l.nome, 'aria-label': 'Nome no banco', disabled: !!existente, oninput: function (e) { l.nome = e.target.value; } }),
          h('button', { class: 'bt quieto mini', type: 'button', 'aria-expanded': l.aberto ? 'true' : 'false', onclick: function () { l.aberto = !l.aberto; desenharImportados(); } }, plural(l.nSlides, 'slide', 'slides') + (l.aberto ? ' ▴' : ' ▾')),
          h('span', { class: 'situacao ' + (existente ? 'existe' : (doDia ? 'dia' : 'novo')) }, situacao));
        tabela.appendChild(linha);
        if (l.aberto) tabela.appendChild(h('div', { class: 'imp-previa' }, elPreviaComImagens(l.texto, reg.imagens)));
      });
      cartao.appendChild(tabela);
      const botao = h('button', { class: 'bt primario', type: 'button', onclick: function () { guardarImportado(reg); } });
      reg.botao = botao;
      const atualizaBotao = function () {
        const n = reg.linhas.filter(function (l) { return l.guardar && !l.existente; }).length;
        botao.textContent = n ? 'Guardar ' + plural(n, 'item', 'itens') + ' no banco' : (reg.abrir ? 'Abrir a missa' : 'Nada para guardar');
        botao.disabled = !n && !reg.abrir;
      };
      atualizaBotao();
      cartao.appendChild(h('div', { class: 'imp-rodape' },
        h('label', { class: 'marca', for: reg.id + '-abrir' }, h('input', { type: 'checkbox', id: reg.id + '-abrir', checked: reg.abrir, onchange: function (e) { reg.abrir = e.target.checked; atualizaBotao(); } }),
          'Também abrir esta missa em Montar missa' + (reg.titulo ? ' (' + reg.titulo + ')' : '')),
        botao));
      caixa.appendChild(cartao);
    });
  }
  /** prévia durante a importação: as imagens ainda não estão no banco, então são mostradas direto do arquivo */
  function elPreviaComImagens(texto, imagens) {
    Object.keys(imagens || {}).forEach(function (id) {
      if (!Dados._img.has(id)) Dados._img.set(id, Promise.resolve({ ext: imagens[id].ext, b64: bytesParaB64(imagens[id].bytes), provisoria: true }));
    });
    return elPrevia(texto);
  }
  async function guardarImportado(reg) {
    if (reg.gravando) return;
    reg.gravando = true;
    const aGuardar = reg.linhas.filter(function (l) { return l.guardar && !l.existente; });
    let feitos = 0, falhou = null;
    const progresso = function () { if (reg.botao) { reg.botao.disabled = true; reg.botao.textContent = 'Guardando ' + feitos + ' de ' + aGuardar.length + '…'; } };
    progresso();
    try {
      // imagens usadas pelos itens que vão para o banco
      const usadas = {};
      aGuardar.forEach(function (l) { C.parseTexto(l.texto).forEach(function (s) { s.imagens.forEach(function (im) { usadas[im.id] = true; }); }); });
      for (const id of Object.keys(usadas)) {
        const im = reg.imagens[id]; if (!im) continue;
        const b64 = bytesParaB64(im.bytes);
        if (b64.length > 230000) { aviso('Uma imagem é grande demais e não foi guardada. O texto foi.', 'erro'); continue; }
        Dados._img.delete(id);
        await Dados.salvarImagem(id, { ext: im.ext, b64: b64 });
      }
      for (const l of aGuardar) {
        const item = { id: novoId('i'), titulo: (l.nome || '').trim() || 'Sem nome', parte: l.parte, texto: l.texto, obs: '', criado: Date.now(), origem: reg.nome };
        await Dados.salvarItem(item);
        l.existente = item.id; feitos++; progresso();
        if (Dados.modo === 'nuvem') await espera(120);
      }
    } catch (e) { console.error(e); falhou = e; }
    reg.gravando = false;
    if (falhou) { aviso(mensagemErro(falhou) + ' ' + feitos + ' de ' + aGuardar.length + ' foram guardados.', 'erro'); desenharImportados(); return; }
    if (reg.abrir) {
      const m = novaMissa(); m.titulo = reg.titulo || '';
      const presentes = {};
      reg.linhas.forEach(function (l) {
        if (l.parte === 'outro' || presentes[l.parte]) return;
        presentes[l.parte] = true;
        if (l.existente) m.escolhas[l.parte] = { m: 'item', id: l.existente };
        else {
          const pr = parteDoRoteiro(l.parte);
          const ls = l.texto.split('\n');
          const tudoNegrito = pr && pr.negrito && ls.every(function (x) { return !x.trim() || /^\*/.test(x.trim()); });
          m.escolhas[l.parte] = { m: 'texto', t: tudoNegrito ? ls.map(function (x) { return x.replace(/^\s*\*\s?/, ''); }).join('\n') : l.texto };
        }
      });
      roteiro().forEach(function (p) { m.ativos[p.k] = !!presentes[p.k]; });
      S.missa = m; S.slideSel = 0; missaMudou();
    }
    reg.estado = 'guardado';
    reg.resumo = (feitos ? plural(feitos, 'item guardado', 'itens guardados') + ' no banco.' : 'Nada novo para guardar: tudo já estava no banco.') + (reg.abrir ? ' A missa está aberta em Montar missa.' : '');
    aviso(reg.resumo);
    if (reg.abrir) { aplicarCor(); irPara('montar'); } else desenharImportados();
  }

  /* ───────────── aba: Ajustes (organizada em abas internas, restrita a Coordenadores/Admins) ───────────── */
  function configAtual() { return { roteiro: JSON.parse(JSON.stringify(roteiro())), estilo: estilo(), salas: JSON.parse(JSON.stringify(salasTelao())) }; }
  async function salvarAjustes(cfg) {
    try { await Dados.salvarConfig(cfg); } catch (e) { aviso(mensagemErro(e), 'erro'); }
  }
  function irParaAjustes(subAba) {
    S.ajustesAba = subAba || 'slides';
    S.aba = 'ajustes';
    try {
      const hAlvo = '#ajustes/' + S.ajustesAba;
      if (location.hash !== hAlvo) history.replaceState(null, '', hAlvo);
    } catch (e) { /* ok */ }
    mostrarAba();
  }
  function telaAjustes() {
    const raiz = h('section', { class: 'ajustes' });
    if (Dados.modo === 'firebase' && !ehCoordenador()) {
      raiz.appendChild(h('div', { class: 'ed-vazio' },
        h('h2', null, 'Área restrita'),
        h('p', null, 'Os Ajustes da paróquia (padrão dos slides, roteiro, salas de telão, usuários e backups) são acessíveis apenas para Coordenadores e Administradores.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario', type: 'button', onclick: abrirModalConta }, Dados.usuario ? 'Ver minha conta' : 'Entrar'),
          h('button', { class: 'bt', type: 'button', onclick: function () { irPara('montar'); } }, 'Voltar para Montar missa'))));
      return raiz;
    }

    const cfg = configAtual();
    const est = cfg.estilo;
    const grava = adia(function () { salvarAjustes(cfg); }, 500);
    const pendCount = ehAdmin() ? Array.from(Dados.usuarios.values()).filter(function (u) { return !u.ativo || u.papel === 'pendente'; }).length : 0;
    const semDonoLista = missasSemDono();

    const SUB_ABAS = [
      { k: 'slides', nome: '🎨 Slides' },
      { k: 'roteiro', nome: '📋 Roteiro' }
    ];
    if (Dados.modo === 'firebase') {
      SUB_ABAS.push({ k: 'salas', nome: '📺 Telão e Salas' });
      if (ehAdmin()) SUB_ABAS.push({ k: 'usuarios', nome: '👥 Usuários', badge: pendCount });
    }
    SUB_ABAS.push({ k: 'sistema', nome: '💾 Backup e Sistema' });

    if (!SUB_ABAS.some(function (t) { return t.k === S.ajustesAba; })) S.ajustesAba = SUB_ABAS[0].k;

    const barra = h('div', { class: 'aj-tabs', role: 'tablist', 'aria-label': 'Seções de Ajustes' });
    const painel = h('div', { class: 'aj-painel' });

    const desenharSubAba = function () {
      limpa(barra);
      SUB_ABAS.forEach(function (t) {
        barra.appendChild(h('button', {
          type: 'button', role: 'tab',
          class: 'aj-tab' + (S.ajustesAba === t.k ? ' sel' : ''),
          'aria-selected': S.ajustesAba === t.k ? 'true' : 'false',
          onclick: function () {
            S.ajustesAba = t.k;
            try { history.replaceState(null, '', '#ajustes/' + t.k); } catch (e) { /* ok */ }
            desenharSubAba();
          }
        }, t.nome, t.badge ? h('span', { class: 'conta' }, String(t.badge)) : null));
      });

      limpa(painel);
      if (S.ajustesAba === 'slides') {
        painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Como os slides saem'),
          h('div', { class: 'grade-opcoes' },
            h('label', { class: 'campo', for: 'aj-max' }, h('span', null, 'Tamanho máximo da letra'),
              h('select', { id: 'aj-max', onchange: function (e) { est.max = +e.target.value; grava(); } }, [48, 44, 40, 36].map(function (t) { return h('option', { value: String(t), selected: est.max === t }, t + ' pt'); }))),
            h('label', { class: 'marca', for: 'aj-mai' }, h('input', { type: 'checkbox', id: 'aj-mai', checked: est.maiusc, onchange: function (e) { est.maiusc = e.target.checked; grava(); } }), 'Texto sempre em MAIÚSCULAS'),
            h('label', { class: 'marca', for: 'aj-queb' }, h('input', { type: 'checkbox', id: 'aj-queb', checked: est.evitarQuebra > 0, onchange: function (e) { est.evitarQuebra = e.target.checked ? 2 : 0; grava(); } }), 'Preferir o verso inteiro numa linha (a letra pode ficar um pouco menor)'),
            h('label', { class: 'marca', for: 'aj-entre' }, h('input', { type: 'checkbox', id: 'aj-entre', checked: est.pretoEntre, onchange: function (e) { est.pretoEntre = e.target.checked; grava(); } }), 'Slide preto entre as partes'),
            h('label', { class: 'marca', for: 'aj-fim' }, h('input', { type: 'checkbox', id: 'aj-fim', checked: est.pretoNoFim, onchange: function (e) { est.pretoNoFim = e.target.checked; grava(); } }), 'Slide preto no fim'),
            h('label', { class: 'marca', for: 'aj-cor' }, h('input', { type: 'checkbox', id: 'aj-cor', checked: est.corNosSlides !== false, onchange: function (e) { est.corNosSlides = e.target.checked; grava(); setTimeout(aplicarCor, 700); } }), 'Títulos e falas do padre na cor litúrgica da missa (desmarcado: azul)')),
          h('p', { class: 'apagado' }, 'A letra começa no tamanho máximo e diminui sozinha quando o slide tem texto demais. Padrão: fundo preto, Arial branca, 16:9.')));
      } else if (S.ajustesAba === 'roteiro') {
        const lista = h('div', { class: 'aj-roteiro' });
        const desenha = function () {
          limpa(lista);
          cfg.roteiro.forEach(function (p, i) {
            const itens = itensDaParte(p.k);
            lista.appendChild(h('div', { class: 'aj-parte' },
              h('div', { class: 'aj-ordem' },
                h('button', { class: 'bt quieto mini', type: 'button', disabled: i === 0, 'aria-label': 'Subir ' + p.nome, onclick: function () { cfg.roteiro.splice(i - 1, 0, cfg.roteiro.splice(i, 1)[0]); desenha(); grava(); } }, '↑'),
                h('button', { class: 'bt quieto mini', type: 'button', disabled: i === cfg.roteiro.length - 1, 'aria-label': 'Descer ' + p.nome, onclick: function () { cfg.roteiro.splice(i + 1, 0, cfg.roteiro.splice(i, 1)[0]); desenha(); grava(); } }, '↓')),
              h('input', { type: 'text', value: p.nome, 'aria-label': 'Nome da parte', oninput: function (e) { p.nome = e.target.value; if (/^x/.test(p.k)) p.curto = e.target.value; grava(); } }),
              h('label', { class: 'marca', for: 'aj-at-' + p.k }, h('input', { type: 'checkbox', id: 'aj-at-' + p.k, checked: p.ativo !== false, onchange: function (e) {
                p.ativo = e.target.checked; grava();
                if (S.missa && S.missa.ativos && p.k in S.missa.ativos) { delete S.missa.ativos[p.k]; missaMudou(); }
              } }), 'entra em toda missa'),
              h('select', { 'aria-label': 'Como preencher ' + p.nome, onchange: function (e) {
                const v = e.target.value; p.modo = v === 'texto' ? 'texto' : 'banco'; p.fixo = v === 'fixo'; if (v !== 'fixo') p.padrao = ''; desenha(); grava();
              } },
                h('option', { value: 'banco', selected: p.modo !== 'texto' && !p.fixo }, 'escolho a cada missa'),
                h('option', { value: 'fixo', selected: p.modo !== 'texto' && !!p.fixo }, 'sempre o mesmo'),
                h('option', { value: 'texto', selected: p.modo === 'texto' }, 'digito a cada missa')),
              (p.modo !== 'texto' && p.fixo) ? h('select', { 'aria-label': 'Item usado sempre em ' + p.nome, onchange: function (e) { p.padrao = e.target.value; grava(); } },
                h('option', { value: '' }, itens.length > 1 ? 'o último usado' : (itens.length ? itens[0].titulo : 'nenhum item no banco')),
                itens.length > 1 ? itens.map(function (it) { return h('option', { value: it.id, selected: p.padrao === it.id }, it.titulo); }) : null) : h('span', { class: 'aj-vago' }),
              /^x/.test(p.k) ? h('button', { class: 'bt quieto mini perigo', type: 'button', 'aria-label': 'Tirar ' + p.nome + ' do roteiro', onclick: function () { cfg.roteiro.splice(i, 1); desenha(); grava(); } }, '×') : h('span', { class: 'aj-vago' })));
          });
        };
        desenha();
        painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Roteiro padrão da missa'),
          h('p', { class: 'apagado' }, 'Ordem das partes, quais entram automaticamente e como cada uma é preenchida.'),
          lista,
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt', type: 'button', onclick: function () { cfg.roteiro.push({ k: novoId('x'), nome: 'Nova parte', curto: 'Nova parte', secao: '', modo: 'banco', fixo: false, negrito: false, ativo: true, padrao: '' }); desenha(); grava(); } }, '+ Acrescentar parte'),
            h('button', { class: 'bt quieto', type: 'button', onclick: async function () { if (await confirmar('Voltar ao roteiro original', 'Volta a ordem e os nomes das partes ao padrão. O banco não muda.', 'Voltar ao original')) { cfg.roteiro = C.roteiroPadrao(); desenha(); grava(); } } }, 'Voltar ao roteiro original'))));
      } else if (S.ajustesAba === 'salas') {
        const salasBox = h('div', { class: 'aj-roteiro' });
        const desenharSalas = function () {
          limpa(salasBox);
          cfg.salas.forEach(function (sl, idx) {
            salasBox.appendChild(h('div', { class: 'aj-sala-row' },
              h('input', { type: 'text', value: sl.id, 'aria-label': 'Identificador da sala', placeholder: 'matriz', oninput: function (e) { sl.id = normalizarSalaId(e.target.value) || sl.id; grava(); } }),
              h('input', { type: 'text', value: sl.nome, 'aria-label': 'Nome da sala', placeholder: 'Igreja Matriz', oninput: function (e) { sl.nome = e.target.value; grava(); } }),
              h('button', { class: 'bt mini', type: 'button', onclick: async function () {
                const url = linkTelaoRemoto(sl.id);
                try { await navigator.clipboard.writeText(url); aviso('Link de ' + sl.nome + ' copiado.'); }
                catch (err) { aviso('Link: ' + url); }
              } }, 'Copiar link'),
              h('button', { class: 'bt mini', type: 'button', onclick: function () { abrirTelaoRemoto(sl.id); } }, 'Abrir Telão'),
              cfg.salas.length > 1
                ? h('button', { class: 'bt quieto mini perigo', type: 'button', 'aria-label': 'Remover ' + sl.nome, onclick: function () { cfg.salas.splice(idx, 1); desenharSalas(); grava(); } }, '×')
                : h('span')));
          });
        };
        desenharSalas();
        painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Salas de Telão (Projetores / TV Box)'),
          h('p', { class: 'apagado' }, 'Cada sala possui seu próprio link independente. Enquanto uma pessoa projeta, apenas Administradores podem assumir a sala; os demais músicos acompanham pelo Modo Seguidor.'),
          salasBox,
          h('div', { class: 'grade-opcoes' },
            h('label', { class: 'marca', for: 'aj-par' }, h('input', { type: 'checkbox', id: 'aj-par', checked: est.exigirPareamento !== false, onchange: function (e) { est.exigirPareamento = e.target.checked; grava(); } }), 'Exigir código de 4 dígitos exibido no projetor para iniciar transmissão'),
            h('label', { class: 'campo', style: 'width:100%;max-width:520px', for: 'aj-esp' }, h('span', null, 'Texto da Tela de Espera (exibida com o brasão)'),
              h('input', { id: 'aj-esp', type: 'text', value: est.msgEspera || 'Paróquia Sagrados Corações de Jesus e Maria', oninput: function (e) { est.msgEspera = e.target.value; grava(); } }))),
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt', type: 'button', onclick: function () {
              const n = cfg.salas.length + 1;
              cfg.salas.push({ id: 'sala-' + n, nome: 'Comunidade ' + n });
              desenharSalas(); grava();
            } }, '+ Nova sala de telão'))));
      } else if (S.ajustesAba === 'usuarios') {
        const uLista = Array.from(Dados.usuarios.values()).sort(function (a, b) {
          return (a.ativo === b.ativo ? 0 : (a.ativo ? 1 : -1)) || compara(a.nome || a.email || '', b.nome || b.email || '');
        });
        const blocoU = h('div', { class: 'bloco' },
          h('h2', null, 'Usuários e permissões'),
          h('p', { class: 'apagado' }, 'Aprove novos músicos e defina o papel de cada conta: Músico (edita suas missas e transmite), Coordenador (edita músicas oficiais e Ajustes) ou Administrador (aprova contas e pode assumir telões em uso).'));
        if (semDonoLista.length > 0) {
          blocoU.appendChild(h('div', { class: 'faixa-migracao' },
            h('div', null, h('strong', null, plural(semDonoLista.length, 'missa antiga', 'missas antigas') + ' sem usuário vinculado: '), semDonoLista.map(function (x) { return x.titulo || 'Sem título'; }).join(', '), '.'),
            h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
              await vincularMissasAntigasAoUsuarioAtual();
              mostrarAba();
            } }, 'Vincular à minha conta')));
        }
        if (!uLista.length) {
          blocoU.appendChild(h('p', { class: 'vazio' }, 'Nenhum usuário listado ainda.'));
        } else {
          const boxU = h('div', { class: 'user-lista' });
          uLista.forEach(function (u) {
            const pend = !u.ativo || u.papel === 'pendente';
            const ehVoce = Dados.usuario && Dados.usuario.uid === u.uid;
            const selPapel = h('select', { disabled: ehVoce, 'aria-label': 'Papel de ' + (u.nome || u.email), onchange: async function (e) {
              try {
                await Dados.atualizarUsuario(u.uid, { papel: e.target.value, ativo: true });
                aviso('Permissão atualizada.');
              } catch (err) { aviso(mensagemErro(err), 'erro'); }
            } },
              h('option', { value: 'musico', selected: u.papel === 'musico' || pend }, 'Músico'),
              h('option', { value: 'coordenador', selected: u.papel === 'coordenador' }, 'Coordenador'),
              h('option', { value: 'admin', selected: u.papel === 'admin' }, 'Administrador'));
            boxU.appendChild(h('div', { class: 'user-row' + (pend ? ' pendente' : '') },
              h('div', { class: 'user-row-info' },
                h('div', { class: 'linha-botoes' },
                  h('strong', null, (u.nome || 'Sem nome') + (ehVoce ? ' (você)' : '')),
                  h('span', { class: 'badge-papel ' + (pend ? 'pendente' : (u.papel || 'musico')) }, pend ? 'Pendente' : (u.papel || 'musico'))),
                h('small', null, u.email || u.uid)),
              h('div', { class: 'user-row-ctrl' },
                pend ? h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
                  try { await Dados.atualizarUsuario(u.uid, { papel: 'musico', ativo: true }); aviso('Usuário aprovado como Músico!'); }
                  catch (err) { aviso(mensagemErro(err), 'erro'); }
                } }, 'Aprovar') : selPapel,
                !ehVoce ? h('button', { class: 'bt mini quieto ' + (u.ativo ? 'perigo' : ''), type: 'button', onclick: async function () {
                  try { await Dados.atualizarUsuario(u.uid, { ativo: !u.ativo, papel: u.ativo ? 'pendente' : (u.papel === 'pendente' ? 'musico' : (u.papel || 'musico')) }); aviso(u.ativo ? 'Acesso suspenso.' : 'Acesso reativado.'); }
                  catch (err) { aviso(mensagemErro(err), 'erro'); }
                } }, u.ativo ? 'Desativar' : 'Reativar') : null)));
          });
          blocoU.appendChild(boxU);
        }
        painel.appendChild(blocoU);
      } else if (S.ajustesAba === 'sistema') {
        const credAtual = obterCredenciaisFirebase();
        const nLixo = Dados.lixeiraItens.size + Dados.lixeiraMissas.size;
        const itensLocais = lerLocal('itens', {});
        const nLocais = Object.keys(itensLocais || {}).length;
        const entrada = h('input', { type: 'file', id: 'aj-arq', accept: '.json,application/json', class: 'oculto', onchange: function (e) { const f = e.target.files[0]; e.target.value = ''; if (f) restaurarCopia(f); } });

        painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Cópia de segurança e manutenção'),
          h('p', { class: 'apagado' }, plural(Dados.itens.size, 'item', 'itens') + ' no banco · ' + plural(Dados.missas.size, 'missa guardada', 'missas guardadas') + (credAtual ? (' · Firebase: ' + credAtual.projectId) : '')),
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt primario', type: 'button', onclick: baixarCopia }, 'Baixar cópia do banco (.json)'),
            h('label', { class: 'bt', for: 'aj-arq', tabindex: '0', role: 'button', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); entrada.click(); } } }, 'Restaurar cópia'), entrada,
            Dados.modo === 'firebase' ? h('button', { class: 'bt', type: 'button', onclick: abrirLixeira }, 'Lixeira' + (nLixo ? ' (' + nLixo + ')' : '')) : null,
            Dados.modo === 'firebase' ? h('button', { class: 'bt', type: 'button', onclick: abrirTrocarPinCoord }, 'Trocar PIN do Coordenador') : null,
            (Dados.modo === 'firebase' && nLocais > 0) ? h('button', { class: 'bt', type: 'button', onclick: enviarLocalParaNuvem }, 'Enviar banco local p/ nuvem (' + nLocais + ')') : null,
            Array.from(Dados.itens.values()).some(function (it) { return it.cifra && it.cifra.trim(); })
              ? h('button', { class: 'bt', type: 'button', title: 'Reanalisa o campo harmônico de todas as cifras guardadas no banco', onclick: recalcularTonsBanco }, 'Recalcular tons das cifras')
              : null)));

        if (!(credAtual && credAtual.origem === 'html')) {
          const textoCredAtual = credAtual ? JSON.stringify({
            apiKey: credAtual.apiKey || '', authDomain: credAtual.authDomain || '', projectId: credAtual.projectId || '',
            storageBucket: credAtual.storageBucket || '', messagingSenderId: credAtual.messagingSenderId || '', appId: credAtual.appId || ''
          }, null, 2) : '';
          const taFb = h('textarea', { class: 'fb-paste', spellcheck: 'false', placeholder: 'Cole aqui o bloco firebaseConfig…' });
          taFb.value = textoCredAtual;
          painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Conexão Firebase'),
            h('label', { class: 'campo' }, h('span', null, 'firebaseConfig'), taFb),
            h('div', { class: 'linha-botoes' },
              h('button', { class: 'bt primario', type: 'button', onclick: function () {
                const parsed = parseFirebaseConfigTexto(taFb.value);
                if (!parsed) { aviso('Não encontrei apiKey e projectId no texto colado.', 'erro'); return; }
                gravarLocal('firebase', parsed); aviso('Conectando ao Firebase…'); location.reload();
              } }, Dados.modo === 'firebase' ? 'Atualizar conexão' : 'Conectar ao Firebase'),
              (credAtual && credAtual.origem === 'local') ? h('button', { class: 'bt quieto perigo', type: 'button', onclick: function () {
                localStorage.removeItem(CHAVE + 'firebase'); location.reload();
              } }, 'Desconectar') : null)));
        }
      }
    };

    desenharSubAba();
    raiz.appendChild(barra);
    raiz.appendChild(painel);
    return raiz;
  }

  function abrirLixeira() {
    const itens = Array.from(Dados.lixeiraItens.values());
    const missas = Array.from(Dados.lixeiraMissas.values());
    const cont = h('div', { class: 'pin-form' });
    if (!itens.length && !missas.length) {
      cont.appendChild(h('p', { class: 'vazio' }, 'A lixeira está vazia.'));
    } else {
      const lista = h('div', { class: 'lixeira-lista' });
      itens.forEach(function (it) {
        lista.appendChild(h('div', { class: 'lixeira-item' },
          h('div', null, h('strong', null, it.titulo || 'Sem nome'), h('small', null, 'Banco · ' + nomeDaParte(it.parte))),
          h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
            try { await Dados.restaurarItem(it.id); aviso('Item restaurado para o banco.'); abrirLixeira(); } catch (e) { aviso(mensagemErro(e), 'erro'); }
          } }, 'Restaurar')));
      });
      missas.forEach(function (m) {
        lista.appendChild(h('div', { class: 'lixeira-item' },
          h('div', null, h('strong', null, m.titulo || 'Sem título'), h('small', null, 'Missa · ' + dataBR(m.data) + (m.ministerio ? ' · ' + m.ministerio : ''))),
          h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
            try { await Dados.restaurarMissa(m.id); aviso('Missa restaurada.'); abrirLixeira(); } catch (e) { aviso(mensagemErro(e), 'erro'); }
          } }, 'Restaurar')));
      });
      cont.appendChild(lista);
    }
    abrirJanela('Lixeira (Coordenador)', cont, { larga: true });
  }

  async function enviarLocalParaNuvem() {
    if (Dados.modo !== 'firebase') return;
    const itObj = lerLocal('itens', {}), msObj = lerLocal('missas', {}), cfgLoc = lerLocal('config', null);
    const novosItens = Object.keys(itObj).map(function (k) { return itObj[k]; }).filter(function (it) { return it && it.id && !Dados.itens.has(it.id); });
    const novasMissas = Object.keys(msObj).map(function (k) { return msObj[k]; }).filter(function (m) { return m && m.id && !Dados.missas.has(m.id); });
    if (!novosItens.length && !novasMissas.length && !(cfgLoc && !Dados.config)) {
      aviso('Tudo o que estava salvo localmente já existe na nuvem.');
      return;
    }
    const marcarOf = ehCoordenador();
    if (!(await confirmar('Enviar banco local para a nuvem', 'Vou enviar ' + plural(novosItens.length, 'item novo', 'itens novos') + ' e ' + plural(novasMissas.length, 'missa nova', 'missas novas') + ' deste navegador para o Firebase.' + (marcarOf ? ' Os itens serão marcados como ★ oficiais.' : ''), 'Enviar agora'))) return;
    let n = 0;
    try {
      const idsImg = {};
      novosItens.forEach(function (it) { C.parseTexto(it.texto).forEach(function (s) { s.imagens.forEach(function (im) { idsImg[im.id] = true; }); }); });
      for (const id of Object.keys(idsImg)) {
        const im = lerLocal('img:' + id, null);
        if (im && im.b64) await Dados.salvarImagem(id, im);
      }
      for (const it of novosItens) {
        await Dados.salvarItem(Object.assign({}, it, { oficial: marcarOf ? true : !!it.oficial }));
        n++;
      }
      for (const m of novasMissas) {
        await Dados.salvarMissa(m);
      }
      if (cfgLoc && !Dados.config && ehCoordenador()) await Dados.salvarConfig(cfgLoc);
      aviso('Envio concluído! ' + plural(n, 'item enviado', 'itens enviados') + ' para a nuvem.');
    } catch (e) { aviso(mensagemErro(e) + ' (' + n + ' enviados)', 'erro'); }
    mostrarAba();
  }
  async function recalcularTonsBanco() {
    const mudancas = [];
    Dados.itens.forEach(function (it) {
      if (!it.cifra || !it.cifra.trim()) return;
      const novo = C.detectarTom(it.cifra);
      const atual = C.canonizarTom(it.tom);
      if (novo && novo !== atual) mudancas.push({ it: it, de: atual || 'sem tom', para: novo });
    });
    if (!mudancas.length) { aviso('Todas as cifras do banco já estão com o tom certinho.'); return; }
    const resumo = mudancas.slice(0, 6).map(function (x) { return (x.it.titulo || 'Sem nome') + ': ' + x.de + ' → ' + x.para; }).join(' · ') + (mudancas.length > 6 ? '…' : '');
    if (!(await confirmar('Recalcular tons das cifras', 'Encontrei ' + plural(mudancas.length, 'cifra com tom diferente', 'cifras com tom diferente') + ' pelo campo harmônico: ' + resumo + '. Atualizar agora?', 'Atualizar tons'))) return;
    let n = 0;
    try {
      for (const x of mudancas) {
        await Dados.salvarItem(Object.assign({}, x.it, { tom: x.para }));
        n++; if (Dados.modo === 'nuvem') await espera(120);
      }
      aviso(plural(n, 'tom atualizado', 'tons atualizados') + '.');
    } catch (e) { aviso(mensagemErro(e) + ' ' + n + ' atualizados.', 'erro'); }
    mostrarAba();
  }
  async function baixarCopia() {
    const imagens = {};
    const ids = {};
    Dados.itens.forEach(function (it) { C.parseTexto(it.texto).forEach(function (s) { s.imagens.forEach(function (im) { ids[im.id] = true; }); }); });
    for (const id of Object.keys(ids)) { const im = await Dados.imagem(id); if (im && im.b64) imagens[id] = { ext: im.ext, b64: im.b64 }; }
    const copia = { app: 'slides-da-missa', versao: 1, feitaEm: new Date().toISOString(), itens: Array.from(Dados.itens.values()), missas: Array.from(Dados.missas.values()), config: Dados.config, imagens: imagens };
    if (await entregarArquivo('banco-slides-da-missa-' + hojeISO() + '.json', JSON.stringify(copia))) aviso('Cópia baixada.');
  }
  async function restaurarCopia(arq) {
    let c;
    try { c = JSON.parse(await arq.text()); } catch (e) { aviso('Este arquivo não é uma cópia do banco.', 'erro'); return; }
    if (!c || c.app !== 'slides-da-missa' || !Array.isArray(c.itens)) { aviso('Este arquivo não é uma cópia do banco.', 'erro'); return; }
    const novos = c.itens.filter(function (it) { return it && it.id && (typeof it.texto === 'string' || typeof it.cifra === 'string') && !Dados.itens.has(it.id); });
    if (!(await confirmar('Restaurar cópia', 'A cópia tem ' + plural(c.itens.length, 'item', 'itens') + '; ' + plural(novos.length, 'ainda não está', 'ainda não estão') + ' no banco e ' + (novos.length === 1 ? 'será acrescentado' : 'serão acrescentados') + '. Nada do que já existe é apagado.', 'Restaurar'))) return;
    let n = 0;
    try {
      const imgs = c.imagens || {};
      for (const id of Object.keys(imgs)) { if (imgs[id] && imgs[id].b64 && /^[A-Za-z0-9_-]+$/.test(id)) { const ja = await Dados.imagem(id); if (!ja) { Dados._img.delete(id); await Dados.salvarImagem(id, { ext: imgs[id].ext === 'png' ? 'png' : 'jpeg', b64: String(imgs[id].b64) }); } } }
      for (const it of novos) {
        if (!/^[A-Za-z0-9_-]+$/.test(it.id)) continue;
        await Dados.salvarItem({ id: it.id, titulo: String(it.titulo || 'Sem nome'), parte: String(it.parte || 'outro'), texto: String(it.texto || ''), cifra: String(it.cifra || ''), tom: String(it.tom || ''), obs: String(it.obs || ''), tempos: normalizarTempos(it.tempos), criado: it.criado || Date.now() });
        n++; if (Dados.modo === 'nuvem') await espera(120);
      }
      for (const m of (c.missas || [])) {
        if (!m || !m.id || !/^[A-Za-z0-9_-]+$/.test(m.id) || Dados.missas.has(m.id)) continue;
        await Dados.salvarMissa(m); if (Dados.modo === 'nuvem') await espera(120);
      }
      if (c.config && !Dados.config) await Dados.salvarConfig(c.config);
      aviso(plural(n, 'item restaurado', 'itens restaurados') + '.');
    } catch (e) { aviso(mensagemErro(e) + ' ' + n + ' itens foram restaurados.', 'erro'); }
    mostrarAba();
  }

  /* ───────────── aba: Como usar (Guia ilustrado passo a passo + Tour na tela) ───────────── */
  function criarSvgGuia(w, hBox, corpo) {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + hBox + '" role="img" aria-hidden="true">' +
      '<defs><style>.t{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}.s{font-family:Georgia,"Times New Roman",serif}.m{font-family:Consolas,"Courier New",monospace}</style></defs>' +
      corpo + '</svg>';
    return wrap.firstChild;
  }
  function svgPin(x, y, n) {
    return '<g><circle cx="' + x + '" cy="' + y + '" r="13" fill="#D93829" stroke="#FFFFFF" stroke-width="2.5"/>' +
      '<text x="' + x + '" y="' + (y + 4.5) + '" text-anchor="middle" fill="#FFFFFF" class="t" font-size="13" font-weight="700">' + n + '</text></g>';
  }
  function svgRing(x, y, w, hBox, r) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hBox + '" rx="' + (r || 7) + '" fill="rgba(217,56,41,0.08)" stroke="#D93829" stroke-width="2.2" stroke-dasharray="6 4"/>';
  }
  function svgBtn(x, y, w, hBox, txt, pri) {
    const bg = pri ? '#1E6B4E' : '#FFFFFF';
    const bd = pri ? '#1E6B4E' : '#C3B98F';
    const tc = pri ? '#FFFFFF' : '#14120E';
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hBox + '" rx="6" fill="' + bg + '" stroke="' + bd + '" stroke-width="1.2"/>' +
      '<text x="' + (x + w / 2) + '" y="' + (y + hBox / 2 + 4.2) + '" text-anchor="middle" fill="' + tc + '" class="t" font-size="11.5" font-weight="' + (pri ? '700' : '600') + '">' + txt + '</text>';
  }

  function svgMapaApp() {
    const c =
      '<rect width="680" height="270" fill="#FBF9E9"/>' +
      // Barra do topo
      '<rect x="0" y="0" width="680" height="6" fill="#1E6B4E"/>' +
      '<rect x="0" y="6" width="680" height="72" fill="#DAEBE1"/>' +
      '<line x1="0" y1="78" x2="680" y2="78" stroke="#14120E" stroke-width="2.5"/>' +
      // Brasao + nome
      '<circle cx="34" cy="42" r="19" fill="#FDFCE0" stroke="#14120E" stroke-width="1.8"/>' +
      '<text x="34" y="46" text-anchor="middle" fill="#1E6B4E" class="s" font-size="14" font-weight="700">✝</text>' +
      '<text x="62" y="38" fill="#14120E" class="s" font-size="16" font-weight="700">Slides da Missa</text>' +
      '<text x="62" y="53" fill="#645F4C" class="t" font-size="8.5" font-weight="700">PARÓQUIA SAGRADOS CORAÇÕES</text>' +
      // Abas
      '<rect x="198" y="25" width="84" height="32" rx="6" fill="#FFFFFF" stroke="#C3B98F" stroke-width="1.4"/>' +
      '<text x="240" y="45" text-anchor="middle" fill="#14120E" class="t" font-size="11" font-weight="700">Montar missa</text>' +
      '<text x="307" y="45" text-anchor="middle" fill="#645F4C" class="t" font-size="11" font-weight="600">Banco</text>' +
      '<rect x="328" y="33" width="22" height="16" rx="4" fill="#FBF9E9" stroke="#C3B98F"/>' +
      '<text x="339" y="44.5" text-anchor="middle" fill="#14120E" class="t" font-size="9.5" font-weight="700">48</text>' +
      '<text x="383" y="45" text-anchor="middle" fill="#645F4C" class="t" font-size="11" font-weight="600">Importar</text>' +
      '<text x="437" y="45" text-anchor="middle" fill="#645F4C" class="t" font-size="11" font-weight="600">Ajustes</text>' +
      // Botoes direita
      svgBtn(474, 27, 94, 28, '📺 Telão', false) +
      svgBtn(573, 27, 28, 28, '↻', false) +
      svgBtn(606, 27, 64, 28, '🔒 PIN', false) +
      // Destaques + cartoes explicativos embaixo
      svgRing(194, 21, 92, 40, 7) +
      svgRing(288, 21, 66, 40, 7) +
      svgRing(356, 21, 56, 40, 7) +
      svgRing(470, 23, 102, 36, 7) +
      svgRing(602, 23, 72, 36, 7) +
      // Linhas conectoras
      '<line x1="240" y1="62" x2="105" y2="122" stroke="#D93829" stroke-width="1.6" stroke-dasharray="4 3"/>' +
      '<line x1="320" y1="62" x2="265" y2="122" stroke="#D93829" stroke-width="1.6" stroke-dasharray="4 3"/>' +
      '<line x1="384" y1="62" x2="415" y2="122" stroke="#D93829" stroke-width="1.6" stroke-dasharray="4 3"/>' +
      '<line x1="520" y1="60" x2="575" y2="122" stroke="#D93829" stroke-width="1.6" stroke-dasharray="4 3"/>' +
      // 4 cards de resumo
      '<rect x="20" y="122" width="150" height="126" rx="9" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      '<text x="34" y="154" fill="#14120E" class="t" font-size="12.5" font-weight="700">Montar missa</text>' +
      '<text x="34" y="174" fill="#645F4C" class="t" font-size="10.5">Você passa 90% do</text>' +
      '<text x="34" y="189" fill="#645F4C" class="t" font-size="10.5">tempo aqui: escolhe</text>' +
      '<text x="34" y="204" fill="#645F4C" class="t" font-size="10.5">músicas, muda tom</text>' +
      '<text x="34" y="219" fill="#645F4C" class="t" font-size="10.5">e baixa ou projeta.</text>' +

      '<rect x="184" y="122" width="150" height="126" rx="9" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      '<text x="198" y="154" fill="#14120E" class="t" font-size="12.5" font-weight="700">Banco</text>' +
      '<text x="198" y="174" fill="#645F4C" class="t" font-size="10.5">Onde ficam salvas</text>' +
      '<text x="198" y="189" fill="#645F4C" class="t" font-size="10.5">todas as músicas,</text>' +
      '<text x="198" y="204" fill="#645F4C" class="t" font-size="10.5">orações fixas e</text>' +
      '<text x="198" y="219" fill="#645F4C" class="t" font-size="10.5">cifras da paróquia.</text>' +

      '<rect x="348" y="122" width="150" height="126" rx="9" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      '<text x="362" y="154" fill="#14120E" class="t" font-size="12.5" font-weight="700">Importar</text>' +
      '<text x="362" y="174" fill="#645F4C" class="t" font-size="10.5">Solte arquivos .pptx</text>' +
      '<text x="362" y="189" fill="#645F4C" class="t" font-size="10.5">antigos aqui para</text>' +
      '<text x="362" y="204" fill="#645F4C" class="t" font-size="10.5">trazer as músicas</text>' +
      '<text x="362" y="219" fill="#645F4C" class="t" font-size="10.5">sem redigitar nada.</text>' +

      '<rect x="512" y="122" width="148" height="126" rx="9" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      '<text x="526" y="154" fill="#14120E" class="t" font-size="12.5" font-weight="700">Telão &amp; PIN</text>' +
      '<text x="526" y="174" fill="#645F4C" class="t" font-size="10.5">Telão Remoto abre</text>' +
      '<text x="526" y="189" fill="#645F4C" class="t" font-size="10.5">no PC do projetor.</text>' +
      '<text x="526" y="204" fill="#645F4C" class="t" font-size="10.5">🔒 Coordenador é só</text>' +
      '<text x="526" y="219" fill="#645F4C" class="t" font-size="10.5">para quem gerencia.</text>' +
      svgPin(240, 88, 1) + svgPin(320, 88, 2) + svgPin(384, 88, 3) + svgPin(520, 88, 4) + svgPin(642, 88, 5);
    return criarSvgGuia(680, 270, c);
  }

  function svgCabecalhoMissa() {
    const c =
      '<rect width="680" height="275" fill="#FBF9E9"/>' +
      '<rect x="18" y="16" width="644" height="243" rx="12" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      // Labels e campos
      '<text x="38" y="45" fill="#645F4C" class="t" font-size="10" font-weight="700">CELEBRAÇÃO</text>' +
      '<rect x="38" y="52" width="290" height="40" rx="7" fill="#FFFFFF" stroke="#C3B98F" stroke-width="1.4"/>' +
      '<text x="50" y="77" fill="#14120E" class="s" font-size="15.5" font-weight="700">2º Domingo do Advento</text>' +

      '<text x="344" y="45" fill="#645F4C" class="t" font-size="10" font-weight="700">HORÁRIO / MINISTÉRIO</text>' +
      '<rect x="344" y="52" width="170" height="40" rx="7" fill="#FFFFFF" stroke="#C3B98F" stroke-width="1.4"/>' +
      '<text x="355" y="76" fill="#645F4C" class="t" font-size="12">Dom 19h · Min. Música</text>' +

      '<text x="528" y="45" fill="#645F4C" class="t" font-size="10" font-weight="700">DATA</text>' +
      '<rect x="528" y="52" width="114" height="40" rx="7" fill="#FFFFFF" stroke="#C3B98F" stroke-width="1.4"/>' +
      '<text x="540" y="76" fill="#14120E" class="t" font-size="12">06/12/2026</text>' +

      // Cores liturgicas
      '<text x="38" y="122" fill="#645F4C" class="t" font-size="10" font-weight="700">COR LITÚRGICA (PINTA O APP E OS TÍTULOS NO PROJETOR)</text>' +
      '<circle cx="54" cy="144" r="12" fill="#1E6B4E" stroke="#FFFFFF" stroke-width="2"/>' +
      '<circle cx="88" cy="144" r="12" fill="#5A3A8E" stroke="#14120E" stroke-width="3"/>' +
      '<circle cx="122" cy="144" r="12" fill="#FDC10B" stroke="#FFFFFF" stroke-width="2"/>' +
      '<circle cx="156" cy="144" r="12" fill="#B3141A" stroke="#FFFFFF" stroke-width="2"/>' +
      '<circle cx="190" cy="144" r="12" fill="#D987AC" stroke="#FFFFFF" stroke-width="2"/>' +
      '<text x="214" y="149" fill="#5A3A8E" class="t" font-size="13" font-weight="700">Roxo · Advento e Quaresma</text>' +

      // Linha de botoes
      svgBtn(38, 192, 102, 34, 'Nova missa', false) +
      svgBtn(150, 192, 134, 34, 'Missas anteriores', false) +
      svgBtn(294, 192, 142, 34, '🔒 Proteger com PIN', false) +
      '<text x="642" y="213" text-anchor="end" fill="#1F6B4A" class="t" font-size="11.5" font-weight="600">Salva às 19:04 ✓</text>' +

      // Destaques
      svgRing(33, 47, 300, 50, 8) +
      svgRing(35, 126, 376, 36, 8) +
      svgRing(33, 187, 256, 44, 8) +
      svgRing(289, 187, 152, 44, 8) +
      svgPin(33, 47, 1) + svgPin(35, 126, 2) + svgPin(148, 240, 3) + svgPin(365, 240, 4);
    return criarSvgGuia(680, 275, c);
  }

  function svgEscolherMusica() {
    const c =
      '<rect width="680" height="335" fill="#FBF9E9"/>' +
      // Faixa superior simulando a linha do roteiro
      '<rect x="16" y="12" width="648" height="46" rx="8" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.4"/>' +
      '<rect x="30" y="26" width="16" height="16" rx="3" fill="#1E6B4E"/>' +
      '<text x="38" y="38.5" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12" font-weight="700">✓</text>' +
      '<text x="58" y="39" fill="#14120E" class="t" font-size="13" font-weight="700">Canto de entrada</text>' +
      '<rect x="200" y="19" width="230" height="32" rx="7" fill="#FBF9E9" stroke="#C3B98F" stroke-width="1.3" stroke-dasharray="5 3"/>' +
      '<text x="214" y="39" fill="#645F4C" class="t" font-size="12.5">Escolher…</text>' +
      svgRing(196, 15, 238, 40, 8) +
      '<text x="454" y="39" fill="#D93829" class="t" font-size="11.5" font-weight="700">← Clique aqui para abrir a janela</text>' +

      // Modal aberto embaixo
      '<rect x="16" y="72" width="648" height="248" rx="12" fill="#FFFFFF" stroke="#14120E" stroke-width="1.5"/>' +
      '<rect x="16" y="72" width="648" height="34" rx="12" fill="#DAEBE1"/>' +
      '<text x="32" y="94" fill="#14120E" class="s" font-size="14" font-weight="700">Canto de entrada</text>' +
      '<text x="646" y="95" text-anchor="end" fill="#645F4C" class="t" font-size="16">×</text>' +
      // Barra de busca
      '<rect x="30" y="114" width="360" height="30" rx="6" fill="#FFFFFF" stroke="#C3B98F"/>' +
      '<text x="42" y="133" fill="#645F4C" class="t" font-size="11.5">🔍 Buscar por título ou trecho da letra...</text>' +
      svgRing(26, 110, 368, 38, 7) +
      '<rect x="404" y="121" width="15" height="15" rx="3" fill="#FFFFFF" stroke="#C3B98F"/>' +
      '<text x="426" y="133" fill="#14120E" class="t" font-size="11">Mostrar o banco todo</text>' +

      // Coluna esquerda: lista
      '<rect x="30" y="154" width="295" height="152" rx="7" fill="#FFFFFF" stroke="#E7E1C5"/>' +
      '<rect x="31" y="155" width="293" height="48" fill="#DAEBE1"/>' +
      '<text x="42" y="174" fill="#14120E" class="t" font-size="12" font-weight="700">Eis-me aqui, Senhor</text>' +
      '<text x="42" y="191" fill="#645F4C" class="t" font-size="10">5 slides · sem cifra</text>' +
      svgBtn(262, 165, 52, 26, 'Usar', false) +
      '<line x1="31" y1="204" x2="324" y2="204" stroke="#E7E1C5"/>' +
      '<text x="42" y="224" fill="#14120E" class="t" font-size="12" font-weight="600">Hoje é tempo de louvar</text>' +
      '<text x="42" y="240" fill="#645F4C" class="t" font-size="10">4 slides · cifra (G) · usada em 22/11</text>' +
      svgBtn(262, 214, 52, 26, 'Usar', false) +
      '<line x1="31" y1="252" x2="324" y2="252" stroke="#E7E1C5"/>' +
      '<text x="42" y="272" fill="#14120E" class="t" font-size="12" font-weight="600">Vem, ó Senhor</text>' +
      '<text x="42" y="288" fill="#645F4C" class="t" font-size="10">6 slides · cifra (D)</text>' +

      // Coluna direita: previa + colocar cifra na hora
      '<text x="342" y="170" fill="#14120E" class="t" font-size="12.5" font-weight="700">Eis-me aqui, Senhor</text>' +
      svgBtn(562, 152, 86, 28, 'Usar esta', true) +
      svgRing(558, 148, 94, 36, 7) +
      // Abas Slides / + Cifra
      svgBtn(342, 184, 58, 24, 'Slides', false) +
      svgBtn(406, 184, 72, 24, '+ Cifra', true) +
      svgRing(402, 180, 80, 32, 7) +
      // Caixa de colar cifra na hora
      '<rect x="342" y="216" width="306" height="58" rx="6" fill="#FBF9E9" stroke="#C3B98F"/>' +
      '<text x="352" y="234" fill="#1E6B4E" class="m" font-size="10.5" font-weight="700">G        D/F#      Em7</text>' +
      '<text x="352" y="249" fill="#14120E" class="m" font-size="10.5">Eis-me aqui, Senhor...</text>' +
      '<text x="352" y="264" fill="#645F4C" class="t" font-size="9.5">(Cole a cifra aqui se a música não tiver!)</text>' +
      svgBtn(436, 280, 88, 26, 'Salvar cifra', false) +
      svgBtn(530, 280, 118, 26, 'Salvar cifra e usar', true) +

      svgPin(202, 22, 1) + svgPin(32, 116, 2) + svgPin(442, 178, 3) + svgPin(605, 146, 4);
    return criarSvgGuia(680, 335, c);
  }

  function svgSalmoETom() {
    const c =
      '<rect width="680" height="275" fill="#FBF9E9"/>' +
      '<rect x="16" y="16" width="648" height="243" rx="12" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      // Secao 1: Desligar parte
      '<text x="34" y="42" fill="#1E6B4E" class="t" font-size="10" font-weight="700">RITOS INICIAIS</text>' +
      '<rect x="34" y="54" width="18" height="18" rx="3" fill="#FFFFFF" stroke="#C3B98F" stroke-width="1.6"/>' +
      svgRing(29, 49, 28, 28, 6) +
      '<text x="64" y="68" fill="#645F4C" class="t" font-size="13" text-decoration="line-through">Glória</text>' +
      '<text x="122" y="68" fill="#D93829" class="t" font-size="11" font-weight="700">← Desmarque a caixinha para pular (ex.: Quaresma)</text>' +

      // Linha divisoria
      '<line x1="34" y1="88" x2="646" y2="88" stroke="#E7E1C5"/>' +

      // Secao 2: Salmo (texto + cifra)
      '<text x="34" y="108" fill="#1E6B4E" class="t" font-size="10" font-weight="700">LITURGIA DA PALAVRA</text>' +
      '<rect x="34" y="122" width="18" height="18" rx="3" fill="#1E6B4E"/>' +
      '<text x="43" y="135.5" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12" font-weight="700">✓</text>' +
      '<text x="62" y="136" fill="#14120E" class="t" font-size="13" font-weight="600">Salmo (refrão)</text>' +
      '<rect x="172" y="114" width="248" height="36" rx="7" fill="#FFFFFF" stroke="#C3B98F" stroke-width="1.3"/>' +
      '<text x="183" y="136" fill="#14120E" class="t" font-size="12">O Senhor é meu pastor, nada me faltará.</text>' +
      svgBtn(428, 117, 74, 30, '+ Cifra', false) +
      svgRing(424, 113, 82, 38, 7) +
      '<text x="514" y="136" fill="#645F4C" class="t" font-size="11">ou do banco</text>' +

      '<line x1="34" y1="166" x2="646" y2="166" stroke="#E7E1C5"/>' +

      // Secao 3: Canto com seletor de tom + editar cifra
      '<text x="34" y="186" fill="#1E6B4E" class="t" font-size="10" font-weight="700">LITURGIA EUCARÍSTICA</text>' +
      '<rect x="34" y="200" width="18" height="18" rx="3" fill="#1E6B4E"/>' +
      '<text x="43" y="213.5" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12" font-weight="700">✓</text>' +
      '<text x="62" y="214" fill="#14120E" class="t" font-size="13" font-weight="600">Canto de ofertório</text>' +
      '<rect x="192" y="192" width="218" height="36" rx="7" fill="#FFFFFF" stroke="#C3B98F" stroke-width="1.3"/>' +
      '<text x="204" y="214" fill="#14120E" class="t" font-size="12.5" font-weight="600">Sabes, Senhor</text>' +
      // Seletor de tom [- A +]
      '<rect x="418" y="192" width="114" height="36" rx="7" fill="#DAEBE1" stroke="#1E6B4E" stroke-width="1.5"/>' +
      '<text x="434" y="215" text-anchor="middle" fill="#14120E" class="t" font-size="16" font-weight="700">−</text>' +
      '<text x="475" y="215" text-anchor="middle" fill="#1E6B4E" class="t" font-size="13" font-weight="700">A ▾</text>' +
      '<text x="516" y="215" text-anchor="middle" fill="#14120E" class="t" font-size="16" font-weight="700">+</text>' +
      svgRing(414, 188, 122, 44, 8) +
      // Botao ♪
      '<rect x="540" y="195" width="34" height="30" rx="6" fill="#DAEBE1" stroke="#1E6B4E" stroke-width="1.3"/>' +
      '<text x="557" y="215" text-anchor="middle" fill="#1E6B4E" class="t" font-size="14" font-weight="700">♪</text>' +
      svgRing(536, 191, 42, 38, 7) +
      '<text x="628" y="215" text-anchor="end" fill="#645F4C" class="t" font-size="12">4</text>' +

      svgPin(43, 45, 1) + svgPin(465, 108, 2) + svgPin(475, 240, 3) + svgPin(557, 240, 4);
    return criarSvgGuia(680, 275, c);
  }

  function svgTelaoBaixar() {
    const c =
      '<rect width="680" height="305" fill="#FBF9E9"/>' +
      '<rect x="16" y="14" width="380" height="276" rx="12" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      // Slide preto
      '<rect x="30" y="28" width="352" height="190" rx="6" fill="#000000"/>' +
      '<text x="206" y="88" text-anchor="middle" fill="#7CF5A8" class="t" font-size="15" font-weight="700">CANTO DE ENTRADA</text>' +
      '<text x="206" y="130" text-anchor="middle" fill="#FFFFFF" class="t" font-size="18" font-weight="700">HOJE É TEMPO DE LOUVAR A DEUS</text>' +
      '<text x="206" y="158" text-anchor="middle" fill="#FFFFFF" class="t" font-size="16">EM NÓS AGORA HABITA</text>' +
      '<text x="206" y="182" text-anchor="middle" fill="#FFFFFF" class="t" font-size="16">O SEU ESPÍRITO</text>' +
      // Navegacao
      svgBtn(30, 228, 36, 30, '‹', false) +
      '<text x="206" y="248" text-anchor="middle" fill="#645F4C" class="t" font-size="12" font-weight="600">2 de 42 · Canto de entrada</text>' +
      svgBtn(346, 228, 36, 30, '›', false) +
      svgRing(26, 24, 360, 238, 8) +

      // Coluna direita: os 4 botoes finais
      '<rect x="412" y="14" width="252" height="276" rx="12" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      '<text x="428" y="42" fill="#645F4C" class="t" font-size="10.5" font-weight="700">DEPOIS DE MONTAR, ESCOLHA:</text>' +
      svgBtn(428, 56, 220, 42, 'Modo Palco (Projetar + Cifra)', true) +
      svgRing(424, 52, 228, 50, 8) +
      svgBtn(428, 114, 220, 38, 'Baixar .pptx · 42 slides', false) +
      svgRing(424, 110, 228, 46, 8) +
      svgBtn(428, 168, 220, 38, 'Baixar cifras · 8', false) +
      svgRing(424, 164, 228, 46, 8) +
      svgBtn(428, 222, 220, 34, 'Copiar roteiro (p/ WhatsApp)', false) +
      '<text x="538" y="276" text-anchor="middle" fill="#645F4C" class="t" font-size="10.5">Baixar cifras gera Word, PDF, HTML ou TXT</text>' +

      svgPin(34, 28, 1) + svgPin(422, 77, 2) + svgPin(422, 133, 3) + svgPin(422, 187, 4);
    return criarSvgGuia(680, 305, c);
  }

  function svgBanco() {
    const c =
      '<rect width="680" height="315" fill="#FBF9E9"/>' +
      // Coluna esquerda: lista independente
      '<rect x="16" y="16" width="214" height="283" rx="10" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.4"/>' +
      '<rect x="26" y="26" width="194" height="28" rx="6" fill="#FFFFFF" stroke="#C3B98F"/>' +
      '<text x="36" y="44" fill="#645F4C" class="t" font-size="11">🔍 Buscar no banco...</text>' +
      '<rect x="26" y="60" width="106" height="28" rx="6" fill="#FFFFFF" stroke="#C3B98F"/>' +
      '<text x="36" y="78" fill="#14120E" class="t" font-size="10.5">Todas as partes ▾</text>' +
      svgBtn(138, 60, 82, 28, 'Novo item', true) +
      svgRing(134, 56, 90, 36, 7) +
      // Lista rolando
      '<text x="28" y="108" fill="#1E6B4E" class="t" font-size="9.5" font-weight="700">ENTRADA · 14</text>' +
      '<rect x="24" y="116" width="198" height="44" fill="#FBF9E9"/>' +
      '<rect x="24" y="116" width="3.5" height="44" fill="#1E6B4E"/>' +
      '<text x="35" y="135" fill="#14120E" class="t" font-size="11.5" font-weight="700">Hoje é tempo de louvar</text>' +
      '<text x="35" y="150" fill="#645F4C" class="t" font-size="9.5">4 slides · cifra (G)</text>' +
      '<line x1="26" y1="162" x2="220" y2="162" stroke="#E7E1C5"/>' +
      '<text x="35" y="180" fill="#14120E" class="t" font-size="11.5">Vem, ó Senhor</text>' +
      '<text x="35" y="195" fill="#645F4C" class="t" font-size="9.5">5 slides · cifra (D)</text>' +
      '<line x1="26" y1="206" x2="220" y2="206" stroke="#E7E1C5"/>' +
      '<text x="35" y="224" fill="#14120E" class="t" font-size="11.5">Reunidos aqui</text>' +
      '<text x="35" y="239" fill="#645F4C" class="t" font-size="9.5">3 slides</text>' +
      '<rect x="218" y="116" width="6" height="80" rx="3" fill="#C3B98F"/>' +
      '<text x="122" y="286" text-anchor="middle" fill="#645F4C" class="t" font-size="9.5">↕ Só esta lista rola</text>' +

      // Coluna direita: Editor fixo
      '<rect x="244" y="16" width="420" height="283" rx="10" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.4"/>' +
      '<text x="260" y="36" fill="#645F4C" class="t" font-size="9.5" font-weight="700">TÍTULO</text>' +
      '<rect x="260" y="42" width="248" height="32" rx="6" fill="#FFFFFF" stroke="#C3B98F"/>' +
      '<text x="270" y="62" fill="#14120E" class="s" font-size="13.5" font-weight="700">Hoje é tempo de louvar</text>' +
      '<text x="518" y="36" fill="#645F4C" class="t" font-size="9.5" font-weight="700">PARTE</text>' +
      '<rect x="518" y="42" width="132" height="32" rx="6" fill="#FFFFFF" stroke="#C3B98F"/>' +
      '<text x="528" y="62" fill="#14120E" class="t" font-size="11">Canto de entrada ▾</text>' +

      // Abas Slides / Cifra
      '<rect x="260" y="84" width="196" height="32" rx="7" fill="#FBF9E9" stroke="#C3B98F"/>' +
      '<rect x="264" y="88" width="102" height="24" rx="5" fill="#FFFFFF" stroke="#14120E"/>' +
      '<text x="315" y="104" text-anchor="middle" fill="#14120E" class="t" font-size="11" font-weight="700">Slides (letra)</text>' +
      '<text x="410" y="104" text-anchor="middle" fill="#1E6B4E" class="t" font-size="11" font-weight="700">Cifra (G)</text>' +
      svgRing(256, 80, 204, 40, 8) +

      // Botoes de marcacao + texto + previa
      svgBtn(260, 126, 54, 22, 'Refrão', false) +
      svgBtn(318, 126, 48, 22, 'Título', false) +
      svgBtn(370, 126, 48, 22, 'Padre', false) +
      svgBtn(422, 126, 68, 22, 'Novo slide', false) +
      '<rect x="260" y="154" width="230" height="92" rx="6" fill="#FFFFFF" stroke="#C3B98F"/>' +
      '<text x="270" y="172" fill="#14120E" class="t" font-size="11" font-weight="700">*Hoje é tempo de louvar</text>' +
      '<text x="270" y="188" fill="#14120E" class="t" font-size="11" font-weight="700">*Em nós agora habita</text>' +
      '<text x="270" y="206" fill="#645F4C" class="t" font-size="9.5">(linha em branco = novo slide)</text>' +
      '<text x="270" y="224" fill="#14120E" class="t" font-size="11">E então se verá</text>' +
      // Mini previas
      '<rect x="502" y="126" width="148" height="82" rx="5" fill="#000000"/>' +
      '<text x="576" y="162" text-anchor="middle" fill="#FFFFFF" class="t" font-size="10.5" font-weight="700">HOJE É TEMPO</text>' +
      '<text x="576" y="177" text-anchor="middle" fill="#FFFFFF" class="t" font-size="10.5" font-weight="700">DE LOUVAR</text>' +
      '<text x="576" y="221" text-anchor="middle" fill="#645F4C" class="t" font-size="9.5">Slide 1 · 48 pt</text>' +

      // Botao Salvar
      svgBtn(260, 256, 132, 32, 'Guardar no banco', true) +
      svgRing(256, 252, 140, 40, 8) +

      svgPin(179, 52, 1) + svgPin(360, 78, 2) + svgPin(396, 272, 3);
    return criarSvgGuia(680, 315, c);
  }

  function svgModoPalco() {
    const c =
      '<rect width="680" height="330" fill="#0E0D0A"/>' +
      // Topo escuro
      '<rect x="0" y="0" width="680" height="48" fill="#14120C"/>' +
      '<line x1="0" y1="48" x2="680" y2="48" stroke="#6FCBA4" stroke-width="2.5"/>' +
      '<text x="16" y="29" fill="#F5F1DD" class="s" font-size="14" font-weight="700">2º Domingo</text>' +
      '<rect x="108" y="14" width="44" height="20" rx="10" fill="#211E15" stroke="#322D1D"/>' +
      '<text x="130" y="28" text-anchor="middle" fill="#ABA48B" class="t" font-size="10" font-weight="700">19:00</text>' +
      // Botoes do topo do palco
      '<rect x="166" y="10" width="110" height="28" rx="6" fill="#17362B" stroke="#6FCBA4" stroke-width="1.3"/>' +
      '<text x="221" y="28" text-anchor="middle" fill="#6FCBA4" class="t" font-size="10.5" font-weight="700">● Transmitir Telão</text>' +
      '<rect x="282" y="10" width="90" height="28" rx="6" fill="#211E15" stroke="#514A31"/>' +
      '<text x="327" y="28" text-anchor="middle" fill="#F5F1DD" class="t" font-size="10.5">Seguir ao vivo</text>' +
      '<rect x="378" y="10" width="84" height="28" rx="6" fill="#211E15" stroke="#514A31"/>' +
      '<text x="420" y="28" text-anchor="middle" fill="#F5F1DD" class="t" font-size="10.5">Tela preta (B)</text>' +
      '<rect x="468" y="10" width="94" height="28" rx="6" fill="#211E15" stroke="#514A31"/>' +
      '<text x="515" y="28" text-anchor="middle" fill="#F5F1DD" class="t" font-size="10.5">Tela 2 (HDMI)</text>' +
      '<rect x="568" y="10" width="98" height="28" rx="6" fill="#211E15" stroke="#514A31"/>' +
      '<text x="617" y="28" text-anchor="middle" fill="#F5F1DD" class="t" font-size="10.5">Modo Pedal (M)</text>' +

      svgRing(162, 6, 118, 36, 7) +
      svgRing(464, 6, 102, 36, 7) +
      svgRing(564, 6, 106, 36, 7) +

      // Esquerda: Cifra
      '<rect x="14" y="60" width="386" height="256" rx="10" fill="#191710" stroke="#322D1D"/>' +
      '<rect x="14" y="60" width="386" height="44" rx="10" fill="#14120C"/>' +
      '<text x="26" y="76" fill="#6FCBA4" class="t" font-size="9" font-weight="700">CANTO DE ENTRADA</text>' +
      '<text x="26" y="94" fill="#F5F1DD" class="s" font-size="13.5" font-weight="700">Hoje é tempo de louvar</text>' +
      '<rect x="206" y="70" width="68" height="24" rx="5" fill="#211E15" stroke="#514A31"/>' +
      '<text x="240" y="86" text-anchor="middle" fill="#6FCBA4" class="t" font-size="10.5" font-weight="700">−  G ★  +</text>' +
      '<rect x="280" y="70" width="52" height="24" rx="5" fill="#211E15" stroke="#514A31"/>' +
      '<text x="306" y="86" text-anchor="middle" fill="#F5F1DD" class="t" font-size="10">A−  A+</text>' +
      '<rect x="338" y="70" width="52" height="24" rx="5" fill="#211E15" stroke="#514A31"/>' +
      '<text x="364" y="86" text-anchor="middle" fill="#F5F1DD" class="t" font-size="10">▶ Rolar</text>' +
      // Estrofe ativa
      '<rect x="24" y="114" width="366" height="68" rx="6" fill="rgba(255,255,255,0.06)"/>' +
      '<rect x="24" y="114" width="4" height="68" rx="2" fill="#6FCBA4"/>' +
      '<text x="38" y="134" fill="#6FCBA4" class="m" font-size="11.5" font-weight="700">G          D/F#        Em7</text>' +
      '<text x="38" y="150" fill="#F5F1DD" class="m" font-size="11.5">  Hoje é tempo de louvar a Deus</text>' +
      '<text x="38" y="168" fill="#6FCBA4" class="m" font-size="11.5" font-weight="700">C9          Am7       D7</text>' +
      '<text x="38" y="198" fill="#ABA48B" class="m" font-size="11">  Em nós agora habita o seu Espírito...</text>' +
      '<text x="38" y="232" fill="#6FCBA4" class="m" font-size="11" font-weight="700">G        C9      D7</text>' +
      '<text x="38" y="248" fill="#ABA48B" class="m" font-size="11">  E então se verá que o Senhor...</text>' +
      '<text x="206" y="298" text-anchor="middle" fill="#ABA48B" class="t" font-size="10">A estrofe atual fica acesa sozinha conforme você passa o slide</text>' +

      // Direita: Slide NO AR + Botoes grandes
      '<rect x="412" y="60" width="254" height="256" rx="10" fill="#191710" stroke="#322D1D"/>' +
      '<rect x="424" y="70" width="54" height="18" rx="9" fill="#3B1815"/>' +
      '<text x="451" y="82.5" text-anchor="middle" fill="#FF8E85" class="t" font-size="9.5" font-weight="700">NO AR</text>' +
      '<text x="654" y="83" text-anchor="end" fill="#ABA48B" class="t" font-size="10">2 / 42 · Telão ✓</text>' +
      '<rect x="424" y="96" width="230" height="114" rx="6" fill="#000000" stroke="#6FCBA4" stroke-width="2"/>' +
      '<text x="539" y="144" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12" font-weight="700">HOJE É TEMPO DE</text>' +
      '<text x="539" y="164" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12" font-weight="700">LOUVAR A DEUS</text>' +
      // Botoes Anterior / Proximo
      '<rect x="424" y="220" width="98" height="36" rx="6" fill="#211E15" stroke="#514A31"/>' +
      '<text x="473" y="242" text-anchor="middle" fill="#F5F1DD" class="t" font-size="12" font-weight="700">‹ Anterior</text>' +
      '<rect x="530" y="220" width="124" height="36" rx="6" fill="#6FCBA4"/>' +
      '<text x="592" y="242" text-anchor="middle" fill="#0F1410" class="t" font-size="12.5" font-weight="700">Próximo ›</text>' +
      svgRing(420, 216, 238, 44, 8) +
      '<text x="539" y="280" text-anchor="middle" fill="#ABA48B" class="t" font-size="10">Teclado: → ou Espaço passa · ← volta</text>' +
      '<text x="539" y="296" text-anchor="middle" fill="#ABA48B" class="t" font-size="10">Tablet/Celular: deslize o dedo no slide</text>' +

      svgPin(221, 52, 1) + svgPin(515, 52, 2) + svgPin(617, 52, 3) + svgPin(539, 268, 4);
    return criarSvgGuia(680, 330, c);
  }

  function svgImportarEPin() {
    const c =
      '<rect width="680" height="270" fill="#FBF9E9"/>' +
      // Esquerda: Importar PPTX
      '<rect x="16" y="16" width="318" height="238" rx="12" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      '<text x="32" y="40" fill="#1E6B4E" class="t" font-size="10.5" font-weight="700">IMPORTAR SLIDES ANTIGOS (.PPTX)</text>' +
      '<rect x="32" y="50" width="286" height="68" rx="9" fill="#FBF9E9" stroke="#C3B98F" stroke-width="1.8" stroke-dasharray="6 4"/>' +
      '<text x="175" y="78" text-anchor="middle" fill="#14120E" class="t" font-size="12" font-weight="700">Arraste seu .pptx aqui</text>' +
      svgBtn(104, 86, 142, 24, 'Escolher arquivos .pptx', true) +
      // Linhas detectadas
      '<text x="32" y="140" fill="#14120E" class="t" font-size="11" font-weight="700">☑ Entrada · Hoje é tempo...</text>' +
      '<text x="314" y="140" text-anchor="end" fill="#1F6B4A" class="t" font-size="9.5" font-weight="700">NOVO</text>' +
      '<line x1="32" y1="149" x2="314" y2="149" stroke="#E7E1C5"/>' +
      '<text x="32" y="167" fill="#14120E" class="t" font-size="11">☑ Creio · Creio em Deus Pai</text>' +
      '<text x="314" y="167" text-anchor="end" fill="#645F4C" class="t" font-size="9.5" font-weight="700">JÁ EXISTE</text>' +
      '<line x1="32" y1="176" x2="314" y2="176" stroke="#E7E1C5"/>' +
      '<text x="32" y="194" fill="#14120E" class="t" font-size="11" font-weight="700">☑ Ofertório · Sabes, Senhor</text>' +
      '<text x="314" y="194" text-anchor="end" fill="#1F6B4A" class="t" font-size="9.5" font-weight="700">NOVO</text>' +
      svgBtn(180, 210, 138, 30, 'Guardar no banco', true) +
      svgRing(176, 206, 146, 38, 7) +

      // Direita: Grupo & PIN
      '<rect x="348" y="16" width="316" height="238" rx="12" fill="#FFFFFF" stroke="#E7E1C5" stroke-width="1.5"/>' +
      '<text x="364" y="40" fill="#1E6B4E" class="t" font-size="10.5" font-weight="700">USO EM GRUPO NA PARÓQUIA (PIN)</text>' +
      '<rect x="364" y="52" width="284" height="92" rx="9" fill="#DAEBE1" stroke="#1E6B4E" stroke-width="1.3"/>' +
      '<text x="378" y="74" fill="#14120E" class="t" font-size="12" font-weight="700">🔒 Missa protegida por PIN</text>' +
      '<text x="378" y="92" fill="#14120E" class="t" font-size="10.5">Você pode ver, baixar e usar no Palco.</text>' +
      '<text x="378" y="106" fill="#14120E" class="t" font-size="10.5">Para editar, use o PIN ou duplique:</text>' +
      svgBtn(378, 114, 124, 24, 'Destravar com PIN', true) +
      svgBtn(510, 114, 124, 24, 'Duplicar para mim', false) +
      svgRing(506, 110, 132, 32, 7) +

      '<rect x="364" y="160" width="284" height="78" rx="9" fill="#FBF9E9" stroke="#E7E1C5"/>' +
      '<text x="378" y="182" fill="#14120E" class="t" font-size="11.5" font-weight="700">★ Itens oficiais &amp; Coordenador</text>' +
      '<text x="378" y="200" fill="#645F4C" class="t" font-size="10.5">Músicas com selo ★ só o Coordenador</text>' +
      '<text x="378" y="215" fill="#645F4C" class="t" font-size="10.5">altera — evitando alguém apagar sem</text>' +
      '<text x="378" y="230" fill="#645F4C" class="t" font-size="10.5">querer o banco da paróquia.</text>' +

      svgPin(32, 54, 1) + svgPin(178, 224, 2) + svgPin(572, 108, 3);
    return criarSvgGuia(680, 270, c);
  }

  function abrirZoomImagem(titulo, svgEl) {
    abrirJanela(titulo, h('div', { class: 'guia-zoom-box' }, svgEl.cloneNode(true)), { extra: true });
  }

  /* ── Tour guiado interativo (destaca os botões reais na tela passo a passo) ── */
  let tourAtivo = null;
  function iniciarTourGuiado() {
    if (tourAtivo) tourAtivo.fechar();
    if (palcoAtivo) palcoAtivo.fechar();
    if (remotoAtivo) remotoAtivo.fechar();
    fecharJanela();

    const selNav = document.body.classList.contains('modo-mobile') ? '#nav-mobile' : '#abas';
    const passosTour = [
      {
        aba: 'montar', sel: null,
        titulo: 'Bem-vindo ao Slides da Missa!',
        texto: 'Em 1 minuto você vai conhecer todo o sistema atualizado: contas por usuário, montagem de missas, cifras transpostas, Modo Palco e Telão Remoto multi-salas.',
        dica: 'Use os botões Próximo / Voltar abaixo (ou as setas ← → do teclado).'
      },
      {
        aba: 'montar', sel: '#topo-dir',
        titulo: '1. Sua Conta, Permissões e Telão Remoto',
        texto: 'No canto superior direito você entra com Google ou e-mail/senha. Contas novas nascem pendentes até um Administrador aprovar. Ao lado fica o botão "📺 Telão" para abrir o receptor do projetor na sala desejada.',
        dica: 'Mesmo sem fazer login, o banco de músicas e as missas carregam para consulta e projeção local.'
      },
      {
        aba: 'montar', sel: selNav,
        titulo: '2. Navegação (PC e Celular)',
        texto: 'Alterne entre "Montar missa", "Banco" (músicas e cifras), "Importar" (.pptx antigos) e "Como usar". No celular, este menu fica fixo na barra inferior para facilitar o uso com o polegar.',
        dica: 'A aba "Ajustes" aparece apenas para Coordenadores e Administradores.'
      },
      {
        aba: 'montar', sel: '.cab-missa',
        titulo: '3. Nome da missa, horário e cor litúrgica',
        texto: 'Preencha Celebração (vira o 1º slide), Horário/Ministério, Data e a bolinha da Cor litúrgica. A cor escolhida muda automaticamente os títulos e rubricas no telão.',
        dica: 'Cada missa nova criada fica vinculada à sua conta automaticamente.'
      },
      {
        aba: 'montar', sel: '.col-roteiro > .linha-botoes',
        titulo: '4. Minhas missas, Todas e proteção',
        texto: 'Em "Missas anteriores" você pode alternar entre "Minhas missas" e "Todas da paróquia". Ninguém consegue alterar a missa de outro usuário — mas qualquer músico pode ver, baixar ou clicar em "Duplicar para mim".',
        dica: 'Tudo o que você edita é salvo na nuvem automaticamente após 1 segundo.'
      },
      {
        aba: 'montar', sel: '#roteiro',
        titulo: '5. Escolher músicas, tempos litúrgicos e tons',
        texto: 'Desmarque a caixinha à esquerda para pular uma parte (ex.: Glória na Quaresma). Clique em "Escolher…" para filtrar por Tempo litúrgico ou buscar por letra, e ajuste o tom em − [Tom] +.',
        dica: 'Em Salmo e Aclamação você pode colar a cifra só daquela missa em "+ Cifra".'
      },
      {
        aba: 'montar', sel: '#telao',
        titulo: '6. Prévia fiel ao projetor',
        texto: 'Veja exatamente como cada slide vai sair no telão 16:9. No celular, use o botão "📺 Prévia" no topo de Montar missa para alternar entre o roteiro e os slides.',
        dica: 'A letra começa em 48 pt e ajusta sozinha caso a estrofe seja longa.'
      },
      {
        aba: 'montar', sel: '.telao-acoes',
        titulo: '7. Modo Palco, Telão Multi-Salas e Downloads',
        texto: 'O "Modo Palco" sempre abre em Local/Ensaio. Para projetar, clique em "Transmitir Telão", escolha a sala (Matriz, Capela, Salão…) e digite o código de 4 dígitos exibido no projetor — evitando que alguém em casa derrube a missa!',
        dica: 'No Modo Palco você também tem "Espera (W)" com o brasão da paróquia, "Aviso" no rodapé, "Tela preta (B)", "Modo Pedal (M)" e "Seguir ao vivo" para a banda. Se uma sala já estiver em uso, apenas Administradores podem assumir.'
      },
      {
        aba: 'banco', sel: '.banco-filtros',
        titulo: '8. Banco de músicas e cifras',
        texto: 'Filtre por parte da missa ou Tempo litúrgico (Advento, Natal, Quaresma, Páscoa…). Clique em "Novo item" para cadastrar letra e cifra no mesmo lugar — e use "Extrair letra para os slides" para não digitar duas vezes.',
        dica: 'Músicas marcadas como ★ Oficial só Coordenadores/Admins alteram.'
      },
      {
        aba: 'importar', sel: '.zona',
        titulo: '9. Importar apresentações antigas (.pptx)',
        texto: 'Arraste arquivos .pptx antigos aqui: o sistema separa cada canto e oração automaticamente e sinaliza o que já está cadastrado no banco.',
        dica: 'Também funciona no modo offline (PWA): se o Wi-Fi cair durante a missa, os dados em cache continuam abrindo.'
      }
    ];
    if (ehCoordenador()) {
      passosTour.push({
        aba: 'ajustes', sel: '.aj-tabs',
        titulo: '10. Ajustes organizados em abas (Coord. / Admin)',
        texto: 'Os Ajustes agora são divididos em abas limpas: Slides, Roteiro, Telão e Salas (para criar salas e links de projetor), Usuários (para aprovar contas e vincular missas) e Backup e Sistema (Lixeira e cópia .json).',
        dica: 'Pelo menu da sua conta, "Gerenciar usuários" já abre direto na aba Usuários!'
      });
    }

    let idx = 0;
    const bloq = h('div', { class: 'tour-bloqueio', onclick: function (e) { e.stopPropagation(); } });
    const foco = h('div', { class: 'tour-foco oculto' });
    const card = h('div', { class: 'tour-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tour guiado' });
    document.body.appendChild(bloq);
    document.body.appendChild(foco);
    document.body.appendChild(card);

    const posicionar = function () {
      const p = passosTour[idx];
      const alvo = p.sel ? document.querySelector(p.sel) : null;
      const vw = window.innerWidth, vh = window.innerHeight;
      const cw = Math.min(410, vw - 24);
      card.style.width = cw + 'px';
      const ch = card.offsetHeight || 220;

      if (!alvo || alvo.offsetWidth === 0 || alvo.offsetHeight === 0) {
        foco.classList.add('oculto');
        bloq.classList.add('centro');
        card.style.left = Math.max(12, Math.round((vw - cw) / 2)) + 'px';
        card.style.top = Math.max(16, Math.round((vh - ch) / 2)) + 'px';
        return;
      }

      bloq.classList.remove('centro');
      foco.classList.remove('oculto');
      const r = alvo.getBoundingClientRect();
      const pad = 6;
      const fx = Math.max(4, r.left - pad);
      const fy = Math.max(4, r.top - pad);
      const fw = Math.min(vw - fx - 4, r.width + pad * 2);
      const fh = Math.min(vh - fy - 4, Math.min(r.height + pad * 2, vh * 0.62));
      foco.style.left = Math.round(fx) + 'px';
      foco.style.top = Math.round(fy) + 'px';
      foco.style.width = Math.round(Math.max(24, fw)) + 'px';
      foco.style.height = Math.round(Math.max(24, fh)) + 'px';

      let top = fy + fh + 14;
      if (top + ch > vh - 12) top = fy - ch - 14;
      if (top < 12) top = Math.max(12, vh - ch - 14);
      let left = fx;
      if (left + cw > vw - 12) left = vw - cw - 12;
      if (left < 12) left = 12;
      card.style.left = Math.round(left) + 'px';
      card.style.top = Math.round(top) + 'px';
    };

    const desenharCard = function () {
      const p = passosTour[idx];
      limpa(card);
      card.appendChild(h('div', { class: 'tour-card-top' },
        h('span', { class: 'tour-prog' }, 'Tour guiado · Passo ' + (idx + 1) + ' de ' + passosTour.length),
        h('button', { class: 'bt quieto mini', type: 'button', onclick: fechar }, 'Sair (Esc)')));
      card.appendChild(h('div', { class: 'tour-barra' }, h('i', { style: 'width:' + Math.round(((idx + 1) / passosTour.length) * 100) + '%' })));
      card.appendChild(h('h3', null, p.titulo));
      card.appendChild(h('p', null, p.texto));
      if (p.dica) card.appendChild(h('div', { class: 'tour-dica' }, '💡 ', p.dica));
      card.appendChild(h('div', { class: 'tour-acoes' },
        h('button', { class: 'bt mini', type: 'button', disabled: idx === 0, onclick: function () { irPasso(idx - 1); } }, '‹ Voltar'),
        h('div', { class: 'tour-acoes-dir' },
          h('button', { class: 'bt primario mini', type: 'button', onclick: function () { if (idx >= passosTour.length - 1) fechar(); else irPasso(idx + 1); } },
            idx >= passosTour.length - 1 ? 'Concluir ✓' : 'Próximo ›'))));
    };

    const irPasso = function (novo) {
      idx = Math.max(0, Math.min(passosTour.length - 1, novo));
      const p = passosTour[idx];
      if (p.aba && S.aba !== p.aba) {
        S.aba = p.aba;
        try { if (location.hash !== '#' + p.aba) history.replaceState(null, '', '#' + p.aba); } catch (e) { /* ok */ }
        mostrarAba();
      }
      desenharCard();
      setTimeout(function () {
        if (!tourAtivo) return;
        const alvo = p.sel ? document.querySelector(p.sel) : null;
        if (alvo && alvo.scrollIntoView) {
          try { alvo.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { alvo.scrollIntoView(); }
        }
        setTimeout(function () { if (tourAtivo) posicionar(); }, 180);
      }, 60);
    };

    const aoTecla = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); fechar(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (idx >= passosTour.length - 1) fechar(); else irPasso(idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (idx > 0) irPasso(idx - 1); }
    };
    const aoMover = adia(function () { if (tourAtivo) posicionar(); }, 60);
    window.addEventListener('resize', aoMover);
    window.addEventListener('scroll', aoMover, true);
    document.addEventListener('keydown', aoTecla, true);

    const fechar = function () {
      window.removeEventListener('resize', aoMover);
      window.removeEventListener('scroll', aoMover, true);
      document.removeEventListener('keydown', aoTecla, true);
      bloq.remove(); foco.remove(); card.remove();
      tourAtivo = null;
    };

    tourAtivo = { fechar: fechar };
    irPasso(0);
  }

  /* ── Biblioteca de Manuais (Manual Completo, Manual Visual, Guia de Bolso + PDFs originais e WhatsApp) ── */
  const SITE_OFICIAL = 'https://musicospscjm.github.io/slides-missa/';
  const LINK_TELAO_OFICIAL = 'https://musicospscjm.github.io/slides-missa/#telao';

  function imprimirManualAtualizado(tituloDoc, classeWrap, conteudoEl) {
    const area = $('#area-impressao'); if (!area) return;
    limpa(area);
    const corK = (S.missa && S.missa.cor) || 'verde';
    area.style.setProperty('--imp-cor', '#' + (C.COR_PRINT[corK] || C.COR_PRINT.verde));
    area.appendChild(h('div', { class: classeWrap }, conteudoEl));
    const titOrig = document.title;
    document.title = tituloDoc;
    const restaurar = function () {
      document.title = titOrig;
      window.removeEventListener('afterprint', restaurar);
    };
    window.addEventListener('afterprint', restaurar);
    window.print();
  }

  function elTabelaManual(cab, linhas, wrapCol1) {
    return h('div', { class: 'man-tab-wrap' },
      h('table', { class: 'man-tabela' + (wrapCol1 ? ' wrap-col1' : '') },
        h('thead', null, h('tr', null, cab.map(function (c) { return h('th', null, c); }))),
        h('tbody', null, linhas.map(function (row) {
          return h('tr', null, row.map(function (cel) { return h('td', null, cel); }));
        }))));
  }

  /* Figuras vetoriais fiéis ao Manual Visual de Operação */
  function svgManualFig1() {
    const c =
      '<rect width="700" height="225" fill="#FBF9E9"/>' +
      // Caixa 1: Musico no altar
      '<rect x="14" y="18" width="198" height="188" rx="12" fill="#FFFFFF" stroke="#8F1D21" stroke-width="2"/>' +
      '<path d="M14 30 a12 12 0 0 1 12 -12 h174 a12 12 0 0 1 12 12 v26 h-198 z" fill="#8F1D21"/>' +
      '<text x="113" y="42" text-anchor="middle" fill="#FFFFFF" class="s" font-size="13.5" font-weight="700">1. MÚSICO NO ALTAR</text>' +
      '<text x="113" y="84" text-anchor="middle" fill="#14120E" class="t" font-size="13" font-weight="700">Tablet, celular ou PC</text>' +
      '<text x="113" y="106" text-anchor="middle" fill="#645F4C" class="t" font-size="12.5">Abre o Modo Palco</text>' +
      '<text x="113" y="126" text-anchor="middle" fill="#645F4C" class="t" font-size="12.5">Vê a cifra no tom certo</text>' +
      '<rect x="30" y="150" width="166" height="36" rx="18" fill="#1E6B4E"/>' +
      '<text x="113" y="173" text-anchor="middle" fill="#FFFFFF" class="t" font-size="13" font-weight="700">● Transmitir Telão</text>' +

      // Seta 1 -> 2
      '<line x1="214" y1="112" x2="246" y2="112" stroke="#14120E" stroke-width="2"/>' +
      '<polygon points="244,106 254,112 244,118" fill="#14120E"/>' +

      // Caixa Central: Banco da Paroquia
      '<rect x="256" y="40" width="188" height="148" rx="12" fill="#FBF5DF" stroke="#B68000" stroke-width="2"/>' +
      '<path d="M256 52 a12 12 0 0 1 12 -12 h164 a12 12 0 0 1 12 12 v24 h-188 z" fill="#B68000"/>' +
      '<text x="350" y="63" text-anchor="middle" fill="#14120E" class="s" font-size="13" font-weight="700">BANCO DA PARÓQUIA</text>' +
      '<text x="350" y="102" text-anchor="middle" fill="#14120E" class="t" font-size="12.5" font-weight="700">Sincronia em tempo real</text>' +
      '<text x="350" y="122" text-anchor="middle" fill="#645F4C" class="t" font-size="12">Sem cabo HDMI ao altar</text>' +
      '<rect x="278" y="138" width="144" height="32" rx="16" fill="#FFFFFF" stroke="#1E6B4E" stroke-width="1.6"/>' +
      '<text x="350" y="159" text-anchor="middle" fill="#1E6B4E" class="t" font-size="12.5" font-weight="700">Online · Paróquia</text>' +

      // Setas bifurcadas
      '<path d="M446 112 H464 V58 H482" fill="none" stroke="#14120E" stroke-width="2"/>' +
      '<polygon points="480,52 490,58 480,64" fill="#14120E"/>' +
      '<path d="M464 112 V164 H482" fill="none" stroke="#14120E" stroke-width="2"/>' +
      '<polygon points="480,158 490,164 480,170" fill="#14120E"/>' +

      // Caixa 2: Projetor
      '<rect x="492" y="14" width="194" height="88" rx="12" fill="#14120E" stroke="#C59200" stroke-width="2"/>' +
      '<text x="589" y="42" text-anchor="middle" fill="#FFE066" class="s" font-size="13" font-weight="700">2. PROJETOR (TELA CHEIA)</text>' +
      '<text x="589" y="64" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12.5" font-weight="700">Aberto no link #telao</text>' +
      '<text x="589" y="84" text-anchor="middle" fill="#C9C4B2" class="t" font-size="12">Mostra só o slide limpo</text>' +

      // Caixa 3: Outros Musicos
      '<rect x="492" y="118" width="194" height="90" rx="12" fill="#FFFFFF" stroke="#8F1D21" stroke-width="2"/>' +
      '<text x="589" y="146" text-anchor="middle" fill="#8F1D21" class="s" font-size="13" font-weight="700">3. OUTROS MÚSICOS</text>' +
      '<text x="589" y="169" text-anchor="middle" fill="#14120E" class="t" font-size="12.5" font-weight="700">Ligam "Seguir ao vivo"</text>' +
      '<text x="589" y="189" text-anchor="middle" fill="#645F4C" class="t" font-size="12">Cifra acompanha sozinha</text>';
    return criarSvgGuia(700, 225, c);
  }

  function svgManualFig2() {
    const c =
      '<rect width="700" height="200" fill="#FBF9E9"/>' +
      '<text x="20" y="24" fill="#8F1D21" class="s" font-size="12.5" font-weight="700">O QUE VOCÊ DIGITA NO BANCO</text>' +
      '<rect x="18" y="34" width="298" height="148" rx="10" fill="#FFFFFF" stroke="#B68000" stroke-width="1.8"/>' +
      '<text x="34" y="64" fill="#8F1D21" class="m" font-size="13" font-weight="700"># ORAÇÃO EUCARÍSTICA II</text>' +
      '<text x="34" y="90" fill="#2B66A6" class="m" font-size="12.5" font-style="italic">&gt; O Senhor esteja convosco.</text>' +
      '<text x="34" y="116" fill="#14120E" class="m" font-size="13" font-weight="700">*Ele está no meio de nós.</text>' +
      '<text x="34" y="142" fill="#645F4C" class="m" font-size="12">--- (cria um slide preto)</text>' +
      '<text x="34" y="166" fill="#645F4C" class="t" font-size="11.5" font-style="italic">Linha em branco = próximo slide</text>' +

      '<line x1="326" y1="108" x2="366" y2="108" stroke="#8F1D21" stroke-width="2.4"/>' +
      '<polygon points="363,100 376,108 363,116" fill="#8F1D21"/>' +

      '<text x="386" y="24" fill="#14120E" class="s" font-size="12.5" font-weight="700">COMO APARECE NO PROJETOR (16:9)</text>' +
      '<rect x="384" y="34" width="298" height="148" rx="10" fill="#000000" stroke="#333333" stroke-width="1.5"/>' +
      '<text x="533" y="65" text-anchor="middle" fill="#7CF5A8" class="t" font-size="14" font-weight="700">ORAÇÃO EUCARÍSTICA II</text>' +
      '<text x="404" y="90" fill="#7CF5A8" class="t" font-size="13" font-style="italic">O Senhor esteja convosco.</text>' +
      '<text x="533" y="134" text-anchor="middle" fill="#FFFFFF" class="t" font-size="17" font-weight="700">ELE ESTÁ NO MEIO</text>' +
      '<text x="533" y="158" text-anchor="middle" fill="#FFFFFF" class="t" font-size="17" font-weight="700">DE NÓS.</text>';
    return criarSvgGuia(700, 200, c);
  }

  function svgManualFig3() {
    const c =
      '<rect width="700" height="260" fill="#FBF9E9"/>' +
      '<rect x="10" y="12" width="680" height="238" rx="14" fill="#12110C" stroke="#B68000" stroke-width="2.2"/>' +
      // Topo
      '<text x="26" y="42" fill="#F5F1DD" class="s" font-size="15" font-weight="700">16º Dom. Tempo Comum</text>' +
      '<rect x="214" y="22" width="84" height="28" rx="7" fill="#211E15" stroke="#514A31"/>' +
      '<text x="256" y="40" text-anchor="middle" fill="#F5F1DD" class="t" font-size="12">Roteiro</text>' +
      '<rect x="308" y="22" width="118" height="28" rx="7" fill="#17362B" stroke="#6FCBA4" stroke-width="1.6"/>' +
      '<text x="367" y="40" text-anchor="middle" fill="#6FCBA4" class="t" font-size="12" font-weight="700">● Transmitir</text>' +
      '<rect x="436" y="22" width="96" height="28" rx="7" fill="#211E15" stroke="#514A31"/>' +
      '<text x="484" y="40" text-anchor="middle" fill="#F5F1DD" class="t" font-size="12">Seguir vivo</text>' +
      '<rect x="542" y="22" width="82" height="28" rx="7" fill="#211E15" stroke="#514A31"/>' +
      '<text x="583" y="40" text-anchor="middle" fill="#F5F1DD" class="t" font-size="12">Preta (B)</text>' +
      '<text x="656" y="40" text-anchor="middle" fill="#ABA48B" class="t" font-size="12">Sair</text>' +

      // Esquerda: Cifra
      '<rect x="24" y="64" width="400" height="170" rx="10" fill="#191710" stroke="#322D1D"/>' +
      '<text x="38" y="88" fill="#F5F1DD" class="s" font-size="13" font-weight="700">ENTRADA · Hoje é tempo</text>' +
      '<rect x="248" y="72" width="84" height="24" rx="6" fill="#17362B" stroke="#6FCBA4"/>' +
      '<text x="290" y="88" text-anchor="middle" fill="#6FCBA4" class="t" font-size="11.5" font-weight="700">−  G ★  +</text>' +
      '<rect x="340" y="72" width="72" height="24" rx="6" fill="#211E15" stroke="#514A31"/>' +
      '<text x="376" y="88" text-anchor="middle" fill="#F5F1DD" class="t" font-size="11">▶ Rolar</text>' +
      // Estrofe ativa
      '<rect x="36" y="106" width="376" height="72" rx="6" fill="rgba(255,255,255,0.06)"/>' +
      '<rect x="36" y="106" width="4" height="72" rx="2" fill="#6FCBA4"/>' +
      '<text x="48" y="124" fill="#6FCBA4" class="m" font-size="12" font-weight="700">G  D/F#  Em7</text>' +
      '<text x="48" y="140" fill="#F5F1DD" class="m" font-size="12">Hoje é tempo de louvar a Deus</text>' +
      '<text x="48" y="156" fill="#6FCBA4" class="m" font-size="12" font-weight="700">C9  Am7  D7</text>' +
      '<text x="48" y="172" fill="#F5F1DD" class="m" font-size="12">Em nós agora habita o Espírito</text>' +
      '<text x="48" y="198" fill="#ABA48B" class="m" font-size="11.5">G  D/F#  Em7</text>' +
      '<text x="48" y="216" fill="#ABA48B" class="m" font-size="11.5">Então é só cantar e a Cristo...</text>' +

      // Direita: NO AR
      '<rect x="438" y="64" width="238" height="170" rx="10" fill="#191710" stroke="#322D1D"/>' +
      '<rect x="452" y="74" width="54" height="20" rx="10" fill="#5A1F1B"/>' +
      '<text x="479" y="88" text-anchor="middle" fill="#FF9E96" class="t" font-size="10.5" font-weight="700">NO AR</text>' +
      '<text x="662" y="88" text-anchor="end" fill="#6FCBA4" class="t" font-size="11.5" font-weight="700">4/38 · Telão ✓</text>' +
      '<rect x="452" y="102" width="210" height="82" rx="6" fill="#000000" stroke="#6FCBA4" stroke-width="1.8"/>' +
      '<text x="557" y="138" text-anchor="middle" fill="#FFFFFF" class="t" font-size="13" font-weight="700">HOJE É TEMPO</text>' +
      '<text x="557" y="158" text-anchor="middle" fill="#FFFFFF" class="t" font-size="13" font-weight="700">DE LOUVAR A DEUS</text>' +
      '<rect x="452" y="194" width="96" height="30" rx="6" fill="#211E15" stroke="#514A31"/>' +
      '<text x="500" y="213" text-anchor="middle" fill="#F5F1DD" class="t" font-size="12">‹ Anterior</text>' +
      '<rect x="556" y="194" width="106" height="30" rx="6" fill="#6FCBA4"/>' +
      '<text x="609" y="213" text-anchor="middle" fill="#0F1410" class="t" font-size="12" font-weight="700">Próximo ›</text>' +

      // Bolinhas numeradas 1 a 5 (como no PDF)
      svgPin(214, 18, 1) + svgPin(367, 18, 2) + svgPin(290, 62, 3) + svgPin(412, 142, 4) + svgPin(668, 62, 5);
    return criarSvgGuia(700, 260, c);
  }

  function criarManualCompletoEl() {
    const brasao = $('#brasao');
    const cd = function (t) { return h('span', { class: 'man-code' }, t); };
    return h('div', { class: 'man-doc' },
      h('header', { class: 'man-doc-cab' },
        brasao ? h('img', { src: brasao.src, alt: '' }) : null,
        h('div', null,
          h('small', null, 'Paróquia Sagrados Corações de Jesus e Maria · Arquidiocese de Curitiba/PR · Bairro Hugo Lange'),
          h('h3', null, 'Manual de Uso — Slides da Missa'),
          h('p', null, 'Guia completo dos Ministérios de Música para montar celebrações, transpor cifras, gerar slides e projetar ao vivo pelo computador, tablet ou celular.'),
          h('div', { class: 'man-links' },
            h('span', null, 'Site oficial: ', h('a', { href: SITE_OFICIAL, target: '_blank', rel: 'noopener' }, SITE_OFICIAL)),
            h('span', null, 'Telão Remoto (projetor): ', h('a', { href: LINK_TELAO_OFICIAL, target: '_blank', rel: 'noopener' }, LINK_TELAO_OFICIAL))))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '1. Primeiro acesso e instalação no celular ou tablet'),
        h('p', null, 'O sistema Slides da Missa funciona direto no navegador, sem precisar criar conta nem pagar mensalidade. Todo o repertório da paróquia — letras, cifras, imagens e missas salvas — fica sincronizado online em tempo real entre todos os ministérios.'),
        h('p', null, 'Ao abrir o endereço oficial, confira no canto superior direito o aviso ', h('strong', null, 'Online · Paróquia'), '. Ao lado dele ficam os botões ', h('strong', null, 'Telão Remoto'), ' (para transformar aquela tela no receptor do projetor), ', h('strong', null, '↻'), ' (para atualizar na hora) e ', h('strong', null, 'Coordenador'), ' (acesso administrativo).'),
        h('h5', null, 'Como adicionar à tela inicial como aplicativo'),
        h('ol', null,
          h('li', null, 'Abra ', cd(SITE_OFICIAL), ' no navegador do aparelho. No celular, as cinco abas ficam em uma linha deslizável para facilitar a navegação.'),
          h('li', null, h('strong', null, 'Android (Google Chrome): '), 'toque no menu dos três pontinhos no canto superior direito e escolha ', h('strong', null, 'Adicionar à tela inicial'), ' ou ', h('strong', null, 'Instalar aplicativo'), '.'),
          h('li', null, h('strong', null, 'iPhone ou iPad (atenção especial): '), 'abra o endereço direto no ', h('strong', null, 'Safari'), ' (não use o navegador que abre dentro do WhatsApp). Aguarde o selo ', h('strong', null, 'Online · Paróquia'), ' ficar verde no topo e só então toque em ', h('strong', null, 'Compartilhar (quadrado com seta para cima) → Adicionar à Tela de Início'), '.')),
        h('p', null, 'Se o sinal da internet oscilar ou se você sair para ver uma mensagem no WhatsApp e voltar, o sistema reconecta sozinho. Caso apareça ', h('strong', null, 'Offline · Reconectar'), ' no topo, basta tocar nesse aviso para reconectar imediatamente.'),
        h('h5', null, 'As cinco áreas do sistema'),
        elTabelaManual(['Aba', 'Para que serve'], [
          ['Montar missa', 'Tela principal. Seleciona os cantos, escolhe os tons, preenche Salmo e Aclamação, abre o Modo Palco e baixa os arquivos de slides e cifras.'],
          ['Banco', 'Repertório compartilhado da paróquia com as letras dos slides, cifras no tom original e todas as partes fixas (Creio, orações e respostas).'],
          ['Importar', 'Lê apresentações antigas em .pptx e separa automaticamente cada canto e oração para cadastrar no Banco sem redigitar tudo.'],
          ['Ajustes', 'Padrão dos slides, ordem das partes do roteiro, cópia de segurança (backup) e Lixeira para restauração pelos coordenadores.'],
          ['Como usar', 'Guia passo a passo ilustrado com imagens, Tour guiado na tela, Manual Completo, Manual Visual, Guia de Bolso e mensagem pronta para WhatsApp.']
        ])),

      h('section', { class: 'man-bloco' },
        h('h4', null, '2. Regras de convivência: protegendo a missa de cada ministério'),
        h('p', null, 'Como todos os ministérios usam o mesmo banco online, o sistema oferece proteções simples para evitar que alguém altere ou apague o trabalho de outro horário por distração.'),
        h('div', { class: 'man-destaque' },
          h('strong', { class: 'tit' }, 'Regra de ouro ao abrir o site'),
          'Ao entrar no sistema, a última missa aberta naquele aparelho pode aparecer na tela. ', h('strong', null, 'Nunca troque as músicas por cima da missa de outro ministério ou horário.'), ' Clique sempre em ', h('strong', null, 'Nova missa'), ' — ou abra ', h('strong', null, 'Missas anteriores'), ' e clique em ', h('strong', null, 'Usar de base'), ' para criar uma celebração própria.'),
        h('h5', null, 'Proteger sua missa com PIN'),
        h('ul', null,
          h('li', null, h('strong', null, 'Identifique horário e ministério: '), 'preencha sempre o campo ', h('strong', null, 'Horário / Ministério'), ' (ex.: Dom 19h · Min. Sagrados Corações) para facilitar a localização na lista de Missas anteriores.'),
          h('li', null, h('strong', null, 'Trave com um PIN de 4 dígitos: '), 'ao montar sua celebração, clique em ', h('strong', null, 'Proteger com PIN'), ' e escolha 4 números. Ninguém conseguirá alterar nem apagar essa missa sem o PIN.'),
          h('li', null, h('strong', null, 'Acesso livre para tocar e projetar: '), 'mesmo protegida com PIN, qualquer músico pode abrir a missa, usar no Modo Palco, transmitir para o Telão e baixar o .pptx ou as cifras — ideal caso alguém precise substituir um colega.'),
          h('li', null, h('strong', null, 'Aproveitar sem alterar a original: '), 'ao abrir uma missa protegida por outro ministério, clique em ', h('strong', null, 'Duplicar para mim'), ' para gerar uma cópia livre para editar.'),
          h('li', null, h('strong', null, 'Proteção contra edição simultânea: '), 'se duas pessoas do mesmo ministério mexerem na mesma missa ao mesmo tempo, o sistema detecta a versão mais recente e pergunta qual manter, sem sobrescrever em silêncio.')),
        h('h5', null, 'Músicas oficiais no Banco'),
        h('p', null, 'Qualquer músico pode cadastrar músicas e cifras novas no Banco. Os cantos já revisados pela coordenação recebem o selo ', h('strong', null, '★ oficial'), ' e só coordenadores podem editá-los ou apagá-los. Se precisar de um arranjo diferente ou de uma letra adaptada, abra o item no Banco e clique em ', h('strong', null, 'Duplicar'), ' para criar a sua versão.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '3. Como montar uma missa passo a passo'),
        h('ol', null,
          h('li', null, h('strong', null, 'Inicie uma missa nova: '), 'em Montar missa, clique em ', h('strong', null, 'Nova missa'), ' (ou use ', h('strong', null, 'Missas anteriores → Usar de base'), ' para aproveitar o repertório de outra celebração).'),
          h('li', null, h('strong', null, 'Preencha o cabeçalho: '), 'informe a ', h('strong', null, 'Celebração'), ' (que aparece no primeiro slide, ex.: 16º Domingo do Tempo Comum), o ', h('strong', null, 'Horário / Ministério'), ', a ', h('strong', null, 'Data'), ' e a ', h('strong', null, 'Cor litúrgica'), ' (Verde, Roxo, Branco, Vermelho ou Rosa). A cor litúrgica identifica o painel e colore os títulos e falas do padre nos slides.'),
          h('li', null, h('strong', null, 'Ative ou desative as partes: '), 'partes fixas (Creio, Prefácio, Oração Eucarística, Pai-Nosso e orações da paróquia) já entram com a etiqueta ', h('strong', null, 'automático'), '. Use a caixinha à esquerda para ligar ou desligar partes naquela missa — por exemplo, desmarcar o Glória na Quaresma ou ligar o Pós-comunhão.'),
          h('li', null, h('strong', null, 'Escolha os cantos (com filtro por tempo litúrgico): '), 'clique em ', h('strong', null, 'Escolher…'), ' na linha desejada, filtre pelo ', h('strong', null, 'Tempo litúrgico'), ' (Advento, Natal, Quaresma, Páscoa, Tempo Comum, Mariano etc.) ou busque pelo título/trecho da letra. A prévia à direita mostra os slides e a cifra — e se a música ainda não tiver cifra, clique na aba ', h('strong', null, '+ Cifra'), ' ali mesmo para colar e salvar no banco antes de usar.'),
          h('li', null, h('strong', null, 'Ajuste o tom de cada canto: '), 'toda música com cifra exibe o seletor de tom com botões ', h('strong', null, '−'), ' e ', h('strong', null, '+'), ' (meio tom por clique). A estrela ', h('strong', null, '★'), ' indica o tom original. O ajuste vale apenas para aquela missa.'),
          h('li', null, h('strong', null, 'Salmo, Aclamação e Preces: '), 'digite o refrão do dia na caixa de texto (uma linha em branco cria outro slide). Em Salmo e Aclamação, use o botão ', h('strong', null, '+ Cifra'), ' ao lado da caixa para colar a cifra completa só daquela missa — o atalho ', h('strong', null, 'Salvar e usar 1ª estrofe no slide'), ' já copia o refrão para o slide.'),
          h('li', null, h('strong', null, 'Revise na prévia e proteja: '), 'confira todos os slides na coluna da direita. Se alguma parte ativa estiver vazia, o sistema avisa logo abaixo dos botões. Ao concluir, clique em ', h('strong', null, 'Proteger com PIN'), '. O salvamento na nuvem é automático.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '4. Baixar slides, caderno de cifras e roteiro do grupo'),
        h('h5', null, 'Apresentação para o projetor (Baixar .pptx)'),
        h('p', null, 'Clique em ', h('strong', null, 'Baixar .pptx'), ' para gerar o arquivo no padrão da paróquia: fundo preto, fonte Arial branca em tela 16:9, slide preto entre as partes e tamanho da letra ajustado automaticamente (começa em 48 pt e diminui apenas quando a estrofe é longa). Abre direto no PowerPoint ou no Google Slides (enviando para o Google Drive).'),
        h('h5', null, 'Caderno de cifras transpostas (Baixar cifras)'),
        h('p', null, 'O botão ', h('strong', null, 'Baixar cifras'), ' reúne todos os cantos da celebração já transpostos para os tons escolhidos. É possível alternar a leitura entre ', h('strong', null, 'Por música'), ' e ', h('strong', null, 'Todas juntas'), ', ajustar tons na hora e configurar tamanho da letra (Pequena, Normal ou Grande), layout em 1 ou 2 colunas, Nova página por música e inclusão de músicas sem cifra.'),
        elTabelaManual(['Formato de saída', 'Quando usar'], [
          ['Baixar .docx (Word)', 'Abre no Word ou Google Docs com acordes destacados na cor litúrgica, pronto para anotações ou impressão.'],
          ['Imprimir / Salvar PDF', 'Abre a impressão formatada em A4 para imprimir direto ou salvar em PDF e enviar no grupo dos músicos.'],
          ['Baixar .html (tablet/celular)', 'Gera um caderno interativo que funciona sem internet no tablet ou celular, com tema escuro, zoom e troca de tom na hora.'],
          ['Baixar .txt / Copiar texto', 'Texto puro com alinhamento preservado para colar em mensagens ou aplicativos de notas.']
        ]),
        h('h5', null, 'Lista pronta para o WhatsApp (Copiar roteiro)'),
        h('p', null, 'Clique em ', h('strong', null, 'Copiar roteiro'), ' para copiar automaticamente o nome da missa, data, lista de cantos e o tom escolhido de cada música, pronto para colar no grupo do ministério.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '5. Cadastrar músicas, letras e cifras no Banco'),
        h('p', null, 'Na aba ', h('strong', null, 'Banco'), ', a lista da esquerda rola separada do editor à direita (e pode ser filtrada por parte ou por ', h('strong', null, 'Tempo litúrgico'), '). Clique em ', h('strong', null, 'Novo item'), ', informe o Título, escolha a Parte da missa e marque o(s) ', h('strong', null, 'Tempo(s) litúrgico(s)'), ' se a música for própria de alguma época (ex.: Advento, Natal, Quaresma, Páscoa, Mariano) — ou deixe sem marcar para músicas gerais. O editor tem duas abas internas: ', h('strong', null, 'Slides (letra)'), ' e ', h('strong', null, 'Cifra'), '.'),
        h('h5', null, 'Marcas de formatação na aba Slides (letra)'),
        h('p', null, 'Os botões acima da caixa de texto aplicam as marcações automaticamente (o atalho ', cd('Ctrl+B'), ' marca ou desmarca o refrão nas linhas selecionadas). As marcas não aparecem no telão:'),
        elTabelaManual(['Marca no texto', 'Resultado no slide'], [
          ['Linha em branco', 'Começa um novo slide.'],
          [cd('*linha'), 'Negrito — usado para refrãos e respostas do povo.'],
          [cd('# linha'), 'Título em destaque (na cor litúrgica da missa ou azul).'],
          [cd('> linha'), 'Fala do padre ou orientação, em destaque itálico no topo do slide.'],
          [cd('{trecho}'), 'Destaca uma palavra no meio da linha, como {TODOS:} ou {R.:}.'],
          [cd('_'), 'Insere uma linha vazia dentro do mesmo slide.'],
          [cd('---'), 'Insere um slide totalmente preto (pausa no meio de um bloco).'],
          [cd('< linha'), 'Crédito pequeno no rodapé do slide.']
        ]),
        h('h5', null, 'Colar cifras e importar slides antigos (.pptx)'),
        h('ul', null,
          h('li', null, h('strong', null, 'Cifra alinhada e detecção de tom: '), 'na aba Cifra, cole a cifra no tom que você tiver (inclusive do CifraClub). O sistema reconhece acordes acima da letra, linhas de introdução (Intro: G D/F# Em C) e acordes entre colchetes ([G]), mantendo os espaços alinhados ao transpor. Se o tom original ficar em branco, o botão ', h('strong', null, 'Detectar'), ' analisa o campo harmônico automaticamente.'),
          h('li', null, h('strong', null, 'Extrair letra para os slides: '), 'colou primeiro a cifra? Clique em ', h('strong', null, 'Extrair letra para os slides'), ' para gerar a letra limpa na aba de slides sem os acordes.'),
          h('li', null, h('strong', null, 'Importar slides antigos (.pptx): '), 'na aba Importar, solte arquivos .pptx antigos. O sistema separa cada canto pelos slides pretos, sinaliza o que já está no Banco para evitar duplicação e permite salvar vários itens de uma só vez.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '6. Modo Palco, Telão Remoto e Seguir ao vivo'),
        h('p', null, 'O Modo Palco permite tocar acompanhando a cifra enquanto controla os slides da celebração. A tela abre em tema escuro de alto contraste: à esquerda fica a cifra da música atual (com a estrofe correspondente ao slide destacada automaticamente); à direita ficam o quadro ', h('strong', null, 'NO AR'), ', o ', h('strong', null, 'Próximo slide'), ' e o ', h('strong', null, 'Roteiro clicável'), '.'),
        h('p', null, 'No topo da cifra há botões para ajustar o tamanho da letra (A− / A+), trocar o tom de última hora, exibir em 2 col ou ligar a rolagem automática (▶ Rolar, velocidades 1x a 5x). No celular ou tablet em pé, o layout se adapta automaticamente: botões exclusivos de computador ficam ocultos, o botão 📋 Roteiro no topo permite pular direto para qualquer música ou parte da missa, e você avança ou volta tocando nos botões grandes ou deslizando o dedo sobre a miniatura do slide.'),
        h('h5', null, 'Opção A — Telão Remoto sem fio (ideal para tablet, celular ou 2º computador)'),
        h('ol', null,
          h('li', null, 'No aparelho ligado ao projetor (PC da mesa de som, notebook, TV Box ou celular com cabo HDMI): abra o site e clique em ', h('strong', null, 'Telão Remoto'), ' no canto superior direito — ou salve nos favoritos o endereço direto ', cd(LINK_TELAO_OFICIAL), '.'),
          h('li', null, 'Toque em ', h('strong', null, 'Tela cheia'), ' (ou dê um duplo clique na tela; tecla F). A barra superior some sozinha após 4 segundos e a tela não apaga durante a missa.'),
          h('li', null, 'No tablet ou PC do músico: abra a missa, entre no ', h('strong', null, 'Modo Palco'), ' e clique em ', h('strong', null, 'Transmitir Telão'), ' no topo. Enquanto transmite, aparece o botão ', h('strong', null, 'Link Telão'), ' para copiar o endereço do projetor e o contador ao lado de NO AR mostra ', h('strong', null, '· Telão ✓'), ' confirmando a sincronia de cada slide.'),
          h('li', null, 'Ao desligar Transmitir Telão ou fechar o Modo Palco, o projetor volta automaticamente para a tela preta limpa.')),
        h('h5', null, 'Opção B — Seguir ao vivo (vários músicos tocando juntos)'),
        h('p', null, 'Quando há mais de um músico tocando com tablet ou celular, os demais abrem o Modo Palco e ativam ', h('strong', null, 'Seguir ao vivo'), ' no topo. A cifra deles troca de música e destaca a estrofe automaticamente junto com quem está transmitindo os slides — mesmo que cada músico toque em um tom diferente. Se estiverem em outra missa, surge um aviso no topo com o botão ', h('strong', null, 'Abrir e acompanhar'), '.'),
        h('h5', null, 'Opção C — Tela 2 por cabo HDMI direto no computador'),
        h('p', null, 'Se o mesmo computador estiver ligado ao projetor por cabo HDMI, pressione ', cd('Win + P'), ' (no Windows) e escolha ', h('strong', null, 'Estender'), '. Dentro do Modo Palco, clique em ', h('strong', null, 'Tela 2 (HDMI)'), ', arraste a janela preta para o projetor e dê um duplo clique para tela cheia.'),
        h('h5', null, 'Atalhos do Modo Palco e Mouse no pé'),
        h('p', null, 'Quem toca violão ou teclado sozinho sem pedal Bluetooth pode colocar um mouse comum no chão e ligar ', h('strong', null, 'Mouse no pé (M)'), ': clique esquerdo avança, clique direito volta e botão do meio deixa o telão preto.'),
        elTabelaManual(['Tecla, gesto ou pedal', 'Ação no Modo Palco'], [
          ['→ · Espaço · PageDown · Enter', 'Avança para o próximo slide (no tablet: deslize o dedo para a esquerda no slide).'],
          ['← · PageUp · Backspace', 'Volta para o slide anterior (no tablet: deslize o dedo para a direita no slide).'],
          ['Home / End', 'Pula para o primeiro ou para o último slide da celebração.'],
          ['B ou . (ponto)', 'Liga ou desliga a Tela preta (pausa o telão sem sair do slide atual).'],
          ['R', 'Inicia ou pausa a rolagem automática da cifra.'],
          ['M', 'Ativa ou desativa o modo Mouse no pé.'],
          ['Esc', 'Desativa o Mouse no pé (se estiver ligado) ou fecha o Modo Palco.']
        ], true)),

      h('section', { class: 'man-bloco' },
        h('h4', null, '7. Guia rápido para Coordenadores'),
        h('p', null, 'Clique em ', h('strong', null, 'Coordenador'), ' no canto superior direito e digite o PIN da coordenação. O acesso fica ativo somente naquela aba; em computadores compartilhados, encerre clicando em ', h('strong', null, 'Coordenador → Sair do modo Coordenador'), '.'),
        h('ul', null,
          h('li', null, h('strong', null, 'Trocar o PIN inicial: '), 'o PIN padrão inicial é ', cd('1234'), '. Em ', h('strong', null, 'Ajustes → Trocar PIN do Coordenador'), ', defina o PIN definitivo da equipe.'),
          h('li', null, h('strong', null, 'Oficializar músicas: '), 'no Banco, marque ', h('strong', null, '★ Oficial'), ' nas letras e cifras revisadas para impedir edições acidentais.'),
          h('li', null, h('strong', null, 'Ajustar o roteiro padrão: '), 'em Ajustes, defina o tamanho máximo da letra, a ordem das partes e os itens fixos que entram automaticamente em todas as missas.'),
          h('li', null, h('strong', null, 'Restaurar itens apagados (Lixeira): '), 'nada é destruído de vez ao clicar em Apagar. Em ', h('strong', null, 'Ajustes → Lixeira'), ', qualquer música ou missa pode ser restaurada em 1 clique.'),
          h('li', null, h('strong', null, 'Cópia de segurança: '), 'periodicamente, use ', h('strong', null, 'Ajustes → Baixar cópia do banco'), ' para guardar um backup completo em .json.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '8. Solução rápida de problemas'),
        elTabelaManual(['O que aconteceu', 'Como resolver'], [
          ['O Telão Remoto não muda de slide', 'Confira se ambos os aparelhos estão com internet, se o projetor está aberto em #telao e se o botão Transmitir Telão está aceso em verde (com · Telão ✓ no contador). Se necessário, recarregue o projetor com Ctrl + Shift + R.'],
          ['A transmissão pausou sozinha com aviso', 'Outro aparelho ou aba abriu o Modo Palco e clicou em Transmitir Telão. Apenas um aparelho transmite por vez; clique novamente em Transmitir Telão para reassumir o controle.'],
          ['A janela Tela 2 (HDMI) não abriu', 'O navegador bloqueou o pop-up. Clique no ícone de bloqueio na barra de endereço, libere pop-ups para o site e clique de novo em Tela 2 (HDMI).'],
          ['Apareceu "Offline · Reconectar" no topo', 'O aparelho perdeu o sinal momentaneamente. Toque diretamente no aviso Offline · Reconectar (ou no botão ↻) para sincronizar de novo. Ao voltar do WhatsApp ou desbloquear a tela, a reconexão também acontece sozinha.'],
          ['Atalho na Tela de Início do iPhone abre offline', 'Apague o ícone antigo da Tela de Início, abra o endereço pelo Safari (fora do WhatsApp), aguarde aparecer Online · Paróquia em verde e faça Compartilhar → Adicionar à Tela de Início novamente.'],
          ['Esqueci o PIN da minha missa', 'Qualquer coordenador destrava ou remove o PIN usando o PIN de Coordenador. Para usar na hora, a missa continua liberada para baixar e abrir no Modo Palco, ou clique em Duplicar para mim.'],
          ['O slide ficou com letra pequena demais', 'Há versos demais no mesmo slide. No Banco, insira uma linha em branco para dividir a estrofe em dois slides.']
        ], true)));
  }

  function criarManualVisualEl() {
    const brasao = $('#brasao');
    const figBox = function (tituloZoom, svgEl, legenda) {
      return h('figure', { class: 'man-fig', title: 'Clique para ampliar', onclick: function () { abrirZoomImagem(tituloZoom, svgEl); } },
        svgEl,
        h('figcaption', null, h('span', null, legenda), h('span', { class: 'guia-zoom-dica' }, '🔍 Ampliar')));
    };
    return h('div', { class: 'man-doc' },
      h('header', { class: 'man-doc-cab' },
        brasao ? h('img', { src: brasao.src, alt: '' }) : null,
        h('div', null,
          h('small', null, 'Guia Ilustrado de Operação · Ministérios de Música e Projeção'),
          h('h3', null, 'Como Operar o Slides da Missa'),
          h('p', null, 'Passo a passo visual para preparar a celebração, instalar no celular ou tablet, conectar o Telão Remoto sem fio e conduzir a missa ao vivo sem imprevistos.'),
          h('div', { class: 'man-links' },
            h('span', null, 'Sistema dos músicos: ', h('a', { href: SITE_OFICIAL, target: '_blank', rel: 'noopener' }, SITE_OFICIAL)),
            h('span', null, 'Tela do projetor (Telão Remoto): ', h('a', { href: LINK_TELAO_OFICIAL, target: '_blank', rel: 'noopener' }, LINK_TELAO_OFICIAL))))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '1. Visão geral: como tudo se conecta na igreja'),
        h('p', null, 'O sistema reúne em um só lugar o repertório de letras, cifras e roteiros de todas as missas da paróquia. Quem prepara a celebração em casa deixa tudo salvo na nuvem; na hora da missa, o músico no altar controla os slides pelo tablet ou computador enquanto o projetor exibe apenas a tela limpa para a assembleia.'),
        figBox('Figura 1 — Fluxo completo de operação sem fio', svgManualFig1(), 'Figura 1 — Fluxo completo de operação sem fio: um aparelho controla os slides e o projetor recebe automaticamente em menos de 1 segundo.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '2. Instalação rápida no celular ou tablet'),
        h('p', null, 'O sistema não precisa de loja de aplicativos nem cadastro de senha. Para abrir com um toque direto da tela do aparelho, siga a linha do seu sistema:'),
        elTabelaManual(['Aparelho', 'Passo a passo para instalar como ícone'], [
          ['iPhone ou iPad (iOS)', h('ol', null,
            h('li', null, 'Abra o endereço direto no ', h('strong', null, 'Safari'), ' (nunca pelo navegador interno do WhatsApp).'),
            h('li', null, 'Confirme o selo verde ', h('strong', null, 'Online · Paróquia'), ' no topo.'),
            h('li', null, 'Toque em ', h('strong', null, 'Compartilhar (quadrado com seta para cima) → Adicionar à Tela de Início'), '.'))],
          ['Android (celular/tablet)', h('ol', null,
            h('li', null, 'Abra o link no ', h('strong', null, 'Google Chrome'), '.'),
            h('li', null, 'Toque nos três pontinhos (⋮) no canto superior direito.'),
            h('li', null, 'Escolha ', h('strong', null, 'Adicionar à tela inicial'), ' (ou ', h('strong', null, 'Instalar aplicativo'), ').'))],
          ['Computador ou projetor', 'Salve nos favoritos do navegador o endereço principal para montar missas e o link #telao no computador da mesa de som ligado ao projetor.']
        ], true),
        h('div', { class: 'man-destaque info' },
          h('strong', { class: 'tit' }, 'Dica de conexão no celular'),
          'Se você alternar para o WhatsApp durante o ensaio ou bloquear a tela do iPhone, o sistema reconecta sozinho ao voltar. Caso o Wi-Fi oscile e apareça ', h('strong', null, 'Offline · Reconectar'), ' no topo, basta tocar nesse próprio texto para atualizar na hora.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '3. Montando a celebração em 4 passos'),
        h('p', null, 'As partes fixas da missa (Creio, Prefácio, Oração Eucarística, Pai-Nosso e orações paroquiais) já entram preenchidas no automático. Para preparar sua missa sem sobrescrever o horário de outro ministério, siga esta ordem:'),
        elTabelaManual(['Etapa', 'Ação na tela', 'O que conferir'], [
          ['Passo 1', 'Criar sua celebração', 'Clique em Nova missa (ou em Missas anteriores → Usar de base). Preencha Celebração, Horário / Ministério, Data e escolha a bolinha da Cor litúrgica.'],
          ['Passo 2', 'Escolher cantos, tempo e tons', 'Desmarque à esquerda partes que não entram (ex.: Glória na Quaresma). Clique em Escolher…, filtre pelo Tempo litúrgico (Advento, Quaresma, Páscoa…) se precisar, cole cifra na aba + Cifra se faltar e ajuste o tom em − e + (★ = tom original).'],
          ['Passo 3', 'Salmo, Aclamação e Preces', 'Digite o refrão do dia na caixa de texto. Em Salmo e Aclamação, clique em + Cifra para colar a cifra completa só daquela celebração — o botão Salvar e usar 1ª estrofe no slide já preenche o refrão.'],
          ['Passo 4', 'Proteger e exportar', 'Clique em 🔒 Proteger com PIN (4 dígitos) para travar contra alterações acidentais. Depois use Modo Palco, Baixar .pptx, Baixar cifras (Word/PDF/HTML) ou Copiar roteiro para o WhatsApp.']
        ])),

      h('section', { class: 'man-bloco' },
        h('h4', null, '4. Cadastrando músicas no Banco: do texto ao slide'),
        h('p', null, 'Se um canto ainda não estiver no repertório, abra a aba ', h('strong', null, 'Banco'), ' e toque em ', h('strong', null, 'Novo item'), '. Escolha a Parte, marque o ', h('strong', null, 'Tempo litúrgico'), ' (se for própria de Advento, Natal, Quaresma, Páscoa etc.) e, na aba ', h('strong', null, 'Cifra'), ', cole a cifra (pode vir direto do CifraClub), use ', h('strong', null, 'Detectar'), ' e clique em ', h('strong', null, 'Extrair letra para os slides'), ' para gerar a letra limpa automaticamente. Na aba ', h('strong', null, 'Slides (letra)'), ', use os botões da barra ou as marcas simples abaixo:'),
        figBox('Figura 2 — Do texto no Banco ao slide no projetor (16:9)', svgManualFig2(), 'Figura 2 — O sistema formata fundo preto, fonte Arial branca em maiúsculas, tamanho automático da letra e cor litúrgica nos destaques sem precisar diagramar manualmente.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '5. Conhecendo a tela do Modo Palco'),
        h('p', null, 'Na hora da celebração, abra sua missa e clique em ', h('strong', null, 'Modo Palco'), '. A tela muda para tema escuro (que não ofusca os olhos no altar) e reúne a cifra transposta junto com o controle de projeção:'),
        figBox('Figura 3 — Layout do Modo Palco', svgManualFig3(), 'Figura 3 — Layout do Modo Palco com destaque automático da estrofe e confirmação em tempo real da projeção.'),
        h('ol', null,
          h('li', null, h('strong', null, 'Roteiro rápido (no celular/tablet): '), 'abre a lista de todas as músicas e partes da missa para pular instantaneamente (no computador, o roteiro já fica aberto no canto inferior direito).'),
          h('li', null, h('strong', null, 'Transmitir Telão / Seguir ao vivo / Tela preta (B): '), 'quem controla o projetor liga Transmitir Telão; os outros músicos do grupo ligam Seguir ao vivo; Tela preta apaga o projetor nos momentos de silêncio ou homilia sem sair do slide atual.'),
          h('li', null, h('strong', null, 'Controles da cifra: '), 'mude o tom na hora (− / +), ajuste o tamanho da letra (A− / A+), use 2 col em tablets largos ou ative ▶ Rolar (velocidades 1x a 5x).'),
          h('li', null, h('strong', null, 'Destaque automático da estrofe: '), 'conforme os slides passam, o sistema acende a barra lateral na estrofe que está no telão e centraliza a leitura sozinho.'),
          h('li', null, h('strong', null, 'Confirmação de sincronia e navegação: '), 'o aviso · Telão ✓ confirma que o projetor recebeu exatamente aquele slide. Avance com Próximo ›, deslizando o dedo no slide, pelas setas do teclado, por pedal Bluetooth ou pelo modo Mouse no pé (M) no computador.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '6. Qual modo de projeção escolher em cada missa?'),
        elTabelaManual(['Situação na igreja', 'Como operar', 'Principais vantagens'], [
          ['Músico no altar com tablet/celular + PC no projetor', 'No projetor: abrir #telao em Tela Cheia. No altar: Modo Palco → Transmitir Telão.', 'Sem fio até o altar; projetor exibe só o slide limpo; demais músicos podem ligar Seguir ao vivo.'],
          ['Notebook ligado direto no projetor (cabo HDMI)', 'Win + P → Estender. No Modo Palco, clicar em Tela 2 (HDMI) e arrastar a janela preta para o projetor.', 'Funciona mesmo se o Wi-Fi da igreja cair; permite usar Mouse no pé (M) no chão como pedal.'],
          ['Operador exclusivo no PowerPoint', 'Na aba Montar missa, clicar em Baixar .pptx e abrir o arquivo no PowerPoint ou Google Slides.', '100% offline, pronto no padrão oficial da paróquia (fundo preto, Arial branca, slides pretos entre partes).']
        ], true)),

      h('section', { class: 'man-bloco' },
        h('h4', null, '7. Checklist rápido — 10 minutos antes da Missa'),
        h('ul', { class: 'man-check' },
          [
            ['No projetor: ', 'abrir musicospscjm.github.io/slides-missa/#telao e clicar em Tela cheia (tecla F ou duplo clique).'],
            ['No tablet ou computador do músico: ', 'conferir o selo verde Online · Paróquia e abrir a missa certa em Missas anteriores.'],
            ['Conferir avisos em laranja: ', 'verificar abaixo dos botões se nenhuma parte ativa ficou vazia (ou desmarcar partes que não entram na celebração).'],
            ['Testar o Telão Remoto: ', 'entrar no Modo Palco, ativar Transmitir Telão, avançar 2 slides e confirmar · Telão ✓ e o texto aparecendo no projetor.'],
            ['Deixar pronto para iniciar: ', 'voltar para o 1º slide (título da celebração) ou ativar Tela preta (B) até o início da procissão de entrada.'],
            ['Músicos acompanhando: ', 'quem tocar junto em outro tablet/celular abre o Modo Palco e liga Seguir ao vivo.']
          ].map(function (it) {
            return h('li', null, h('label', null, h('input', { type: 'checkbox' }), h('span', null, h('strong', null, it[0]), it[1])));
          }))));
  }

  function criarGuiaBolsoEl() {
    const faceFrente = h('section', { class: 'bolso-face' },
      h('div', { class: 'bolso-tag' },
        h('div', null,
          h('strong', null, 'Slides da Missa · Guia de Bolso'),
          h('div', { style: 'font-size:.82rem;color:var(--apagado)' }, 'App: musicospscjm.github.io/slides-missa  ·  Telão: #telao')),
        h('span', null, 'PÁG. 1 · FRENTE')),
      h('div', { class: 'man-destaque', style: 'font-size:.88rem;padding:8px 11px' },
        h('strong', null, 'Regra de ouro: '),
        'Nunca edite em cima da missa de outro horário. Clique em ', h('strong', null, 'Nova missa'), ' (ou Missas anteriores → Usar de base), preencha ', h('strong', null, 'Horário / Ministério'), ' e clique em ', h('strong', null, 'Proteger com PIN'), ' ao finalizar. Para aproveitar uma missa protegida, use ', h('strong', null, 'Duplicar para mim'), '.'),
      h('div', { class: 'bolso-bloco' },
        h('h5', null, 'Montar uma missa em 5 passos'),
        h('ol', null,
          h('li', null, 'Clique em ', h('strong', null, 'Nova missa'), ' e preencha Celebração, Horário / Ministério, Data e Cor litúrgica.'),
          h('li', null, 'Desmarque à esquerda as partes que não entram (ex.: Glória na Quaresma). Partes fixas entram no automático.'),
          h('li', null, 'Clique em ', h('strong', null, 'Escolher…'), ', filtre por ', h('strong', null, 'Tempo litúrgico'), ' (Advento, Natal, Quaresma, Páscoa…) se quiser, cole cifra na hora em ', h('strong', null, '+ Cifra'), ' se faltar e use ', h('strong', null, '− / +'), ' para ajustar o tom.'),
          h('li', null, 'Digite Salmo, Aclamação e Preces na caixa (use ', h('strong', null, '+ Cifra'), ' para colar a cifra completa só daquela celebração).'),
          h('li', null, 'Confira os slides à direita e use ', h('strong', null, 'Modo Palco'), ', ', h('strong', null, 'Baixar .pptx'), ', ', h('strong', null, 'Baixar cifras'), ' (Word/PDF/HTML) ou ', h('strong', null, 'Copiar roteiro'), '.'))),
      h('div', { class: 'bolso-bloco' },
        h('h5', null, 'Telão Remoto (tablet/sem fio) e Modo Palco'),
        h('ul', null,
          h('li', null, h('strong', null, 'No projetor (PC, TV Box ou celular HDMI): '), 'clique em Telão Remoto no topo (ou abra #telao) e clique em Tela cheia (tecla F ou duplo clique). A barra some em 4s e a tela não apaga.'),
          h('li', null, h('strong', null, 'No tablet ou PC do músico: '), 'entre no Modo Palco e clique em Transmitir Telão. O selo · Telão ✓ confirma cada slide no ar. No cabo HDMI direto do PC, use Win + P → Estender e clique em Tela 2 (HDMI).'),
          h('li', null, h('strong', null, 'Outros músicos tocando juntos: '), 'abram o Modo Palco e ativem Seguir ao vivo — a cifra muda de música e destaca a estrofe sozinha junto com o telão.'),
          h('li', null, h('strong', null, 'No celular / iPhone: '), 'abra pelo Safari (fora do WhatsApp), confirme Online · Paróquia e salve na Tela de Início. No Modo Palco, toque em 📋 Roteiro para pular de música; se aparecer Offline · Reconectar, toque nele.'))),
      h('div', { class: 'bolso-bloco' },
        h('h5', null, 'Atalhos do Modo Palco (teclado, pedal e tablet)'),
        elTabelaManual(['Comando', 'Ação na celebração'], [
          ['→ · Espaço · PageDown · Enter', 'Próximo slide (no tablet: deslizar o dedo para a esquerda no slide)'],
          ['← · PageUp · Backspace', 'Slide anterior (deslizar para a direita · Home = início · End = fim)'],
          ['B ou . (ponto)', 'Tela preta (pausa o projetor sem perder o slide atual)'],
          ['R | M (Mouse no pé)', 'Rolar cifra (1x–5x) | Mouse no chão: esq. avança · dir. volta · meio tela preta'],
          ['Esc', 'Sai do Mouse no pé ou fecha o Modo Palco (volta o Telão Remoto ao preto)']
        ], true)));

    const faceVerso = h('section', { class: 'bolso-face' },
      h('div', { class: 'bolso-tag' },
        h('strong', null, 'Marcas rápidas de letras (aba Banco)'),
        h('span', null, 'PÁG. 2 · VERSO')),
      elTabelaManual(['Digite no texto', 'Como sai no telão'], [
        ['Linha em branco | _', 'Novo slide | Linha vazia dentro do mesmo slide'],
        ['*linha (ou Ctrl+B)', 'Negrito (refrão e respostas do povo)'],
        ['# linha | > linha', 'Título em destaque | Fala do padre em destaque itálico'],
        ['{trecho} | ---', 'Palavra destacada no meio da linha | Slide preto (pausa)']
      ], true),
      h('p', { class: 'apagado', style: 'font-size:.84rem;margin-top:6px' }, 'Paróquia Sagrados Corações de Jesus e Maria · Bairro Hugo Lange — Curitiba/PR'));

    return h('div', { class: 'bolso-grid' }, faceFrente, faceVerso);
  }

  function textoMensagemWhatsApp(tipo) {
    if (tipo === 'curta') {
      return [
        '🎶 *Lembrete rápido — Slides da Missa*',
        '',
        '🔗 Sistema: ' + SITE_OFICIAL,
        '📺 Telão Remoto (projetor): ' + LINK_TELAO_OFICIAL,
        '',
        '✅ *10 minutos antes da missa:*',
        '1. Abra sua missa em *Montar missa* (ou *Missas anteriores*). Nunca edite em cima da missa de outro horário!',
        '2. Confira cor litúrgica, Salmo, Aclamação e os tons das cifras.',
        '3. No projetor, abra o link *#telao* e clique em *Tela cheia* (tecla F).',
        '4. No tablet/PC do músico, entre no *Modo Palco* → *Transmitir Telão* e teste 2 slides (*· Telão ✓*).',
        '5. Demais músicos: abram o *Modo Palco* e liguem *Seguir ao vivo* para a cifra acompanhar sozinha!',
        '',
        '💡 Dúvidas? Abra a aba *Como usar* (tem passo a passo com imagens, Manuais em PDF e *🎓 Tour guiado*).'
      ].join('\n');
    }
    return [
      '⛪ *Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria*',
      '',
      'Pessoal, já está no ar o nosso sistema atualizado de slides e cifras compartilhado entre todos os ministérios:',
      '🔗 Site oficial: ' + SITE_OFICIAL,
      '📺 Link do projetor (Telão Remoto): ' + LINK_TELAO_OFICIAL,
      '',
      '📱 *1. Coloque na tela inicial do celular (fica igual app):*',
      '• *Android (Chrome):* menu (⋮) → *Adicionar à tela inicial* / *Instalar aplicativo*',
      '• *iPhone / iPad (atenção):* abra direto no *Safari* (fora do WhatsApp), aguarde o selo verde *Online · Paróquia* e toque em Compartilhar (□↑) → *Adicionar à Tela de Início*',
      '',
      '⚠️ *2. Regra de ouro:*',
      '• Nunca edite em cima da missa de outro horário. Clique sempre em *Nova missa* (ou *Missas anteriores → Usar de base*), preencha *Horário / Ministério* e clique em *🔒 Proteger com PIN* ao finalizar.',
      '',
      '📺 *3. Na hora da missa (Modo Palco + Telão sem fio):*',
      '• No PC/TV do projetor: abra o link *#telao* e clique em *Tela cheia* (F).',
      '• No tablet/PC do músico: entre no *Modo Palco* → *Transmitir Telão*.',
      '• Outros músicos tocando juntos: liguem *Seguir ao vivo* no próprio aparelho para a cifra virar sozinha!',
      '',
      '📚 *Primeira vez usando?* Na aba *Como usar* do próprio site tem passo a passo com imagens, *Tour guiado* na tela, *Manual Completo*, *Manual Visual* e *Guia de Bolso* prontos para ler ou baixar em PDF!'
    ].join('\n');
  }

  function abrirBibliotecaManuais(abaInicial) {
    let aba = abaInicial || 'completo';
    let modeloWpp = 'completa';
    const cont = h('div', { class: 'man-wrap' });

    const desenhar = function () {
      limpa(cont);
      const acoes = h('div', { class: 'man-acoes' });
      let corpoEl = null;

      if (aba === 'completo' || aba === 'visual' || aba === 'bolso') {
        const cfgImp = aba === 'completo'
          ? { tit: 'Manual Completo - Slides da Missa', cls: 'imp-man', fn: criarManualCompletoEl, lbl: '🖨️ Salvar PDF / Imprimir' }
          : (aba === 'visual'
            ? { tit: 'Manual Visual de Operacao - Slides da Missa', cls: 'imp-man', fn: criarManualVisualEl, lbl: '🖨️ Salvar PDF / Imprimir' }
            : { tit: 'Guia de Bolso (Frente e Verso) - Slides da Missa', cls: 'imp-bolso', fn: criarGuiaBolsoEl, lbl: '🖨️ Imprimir Frente e Verso (PDF)' });
        acoes.appendChild(h('button', { class: 'bt primario mini', type: 'button', onclick: function () { imprimirManualAtualizado(cfgImp.tit, cfgImp.cls, cfgImp.fn()); } }, cfgImp.lbl));
        const el = cfgImp.fn();
        corpoEl = h('div', { class: 'man-corpo' },
          aba === 'bolso' ? h('p', { class: 'apagado', style: 'font-size:.88rem' }, 'Atualizado com todas as novidades do sistema. Ao salvar em PDF / imprimir, a Página 1 (Frente) e a Página 2 (Verso) já saem separadas para impressão frente e verso.') : null,
          el);
      } else {
        const ta = h('textarea', { class: 'wpp-box', spellcheck: 'true', 'aria-label': 'Texto da mensagem para WhatsApp' });
        ta.value = textoMensagemWhatsApp(modeloWpp);
        const copiar = async function () {
          try { await navigator.clipboard.writeText(ta.value); aviso('Mensagem copiada! Agora é só colar no grupo do WhatsApp.'); }
          catch (e) { ta.select(); aviso('Selecione o texto (Ctrl+A) e copie (Ctrl+C).', 'erro'); }
        };
        acoes.appendChild(h('button', { class: 'bt primario mini', type: 'button', onclick: copiar }, '📋 Copiar mensagem'));
        corpoEl = h('div', { class: 'man-corpo' },
          h('div', { class: 'wpp-wrap' },
            h('div', { class: 'wpp-modelos' },
              h('button', { class: 'bt mini' + (modeloWpp === 'completa' ? ' primario' : ''), type: 'button', onclick: function () { modeloWpp = 'completa'; desenhar(); } }, 'Apresentação completa'),
              h('button', { class: 'bt mini' + (modeloWpp === 'curta' ? ' primario' : ''), type: 'button', onclick: function () { modeloWpp = 'curta'; desenhar(); } }, 'Lembrete rápido antes da missa')),
            h('p', { class: 'apagado', style: 'font-size:.9rem' }, 'Você pode editar qualquer trecho abaixo antes de copiar e colar no grupo do WhatsApp:'),
            ta));
      }

      cont.appendChild(h('div', { class: 'man-tabs', role: 'tablist', 'aria-label': 'Manuais da paróquia' },
        h('button', { type: 'button', role: 'tab', class: 'man-tab' + (aba === 'completo' ? ' sel' : ''), 'aria-selected': aba === 'completo' ? 'true' : 'false', onclick: function () { aba = 'completo'; desenhar(); } }, '📘 Manual Completo'),
        h('button', { type: 'button', role: 'tab', class: 'man-tab' + (aba === 'visual' ? ' sel' : ''), 'aria-selected': aba === 'visual' ? 'true' : 'false', onclick: function () { aba = 'visual'; desenhar(); } }, '🎨 Manual Visual'),
        h('button', { type: 'button', role: 'tab', class: 'man-tab' + (aba === 'bolso' ? ' sel' : ''), 'aria-selected': aba === 'bolso' ? 'true' : 'false', onclick: function () { aba = 'bolso'; desenhar(); } }, '🗂️ Guia de Bolso'),
        h('button', { type: 'button', role: 'tab', class: 'man-tab' + (aba === 'whatsapp' ? ' sel' : ''), 'aria-selected': aba === 'whatsapp' ? 'true' : 'false', onclick: function () { aba = 'whatsapp'; desenhar(); } }, '💬 WhatsApp'),
        acoes));
      cont.appendChild(corpoEl);
    };

    desenhar();
    abrirJanela('Manuais oficiais & Guia de Bolso', cont, { extra: true });
  }

  function imprimirGuiaPassoAPasso() {
    document.body.classList.add('imprimindo-guia');
    const titOrig = document.title;
    document.title = 'Guia Passo a Passo - Slides da Missa';
    const limpar = function () {
      document.body.classList.remove('imprimindo-guia');
      document.title = titOrig;
      window.removeEventListener('afterprint', limpar);
    };
    window.addEventListener('afterprint', limpar);
    window.print();
  }

  function telaAjuda() {
    const tecla = function (t) { return h('span', { class: 'tecla' }, t); };
    const bol = function (n) { return h('span', { class: 'guia-bol', 'aria-hidden': 'true' }, String(n)); };
    const brasao = $('#brasao');

    const TRILHAS = [
      { k: 'tudo', nome: 'Guia completo (do zero)' },
      { k: 'missa', nome: '1. Montar missa' },
      { k: 'cifras', nome: '2. Cifras e tons' },
      { k: 'banco', nome: '3. Banco de músicas' },
      { k: 'palco', nome: '4. Projetar (Modo Palco)' },
      { k: 'grupo', nome: '5. Importar & Grupo (PIN)' }
    ];
    let trilhaSel = 'tudo';

    const PASSOS_GUIA = [
      {
        n: 1, trilha: ['missa'], secao: 'Visão geral',
        titulo: 'Entendendo a tela em 10 segundos',
        resumo: 'O app tem só 4 botões principais lá em cima. Você não precisa mexer em tudo de uma vez.',
        img: svgMapaApp, legenda: 'Mapa da barra superior do aplicativo',
        etapas: [
          [bol(1), h('span', null, tecla('Montar missa'), ' — É a tela principal. É aqui que você escolhe os cantos da missa de hoje, muda os tons e baixa ou projeta.')],
          [bol(2), h('span', null, tecla('Banco'), ' — É a "biblioteca" de músicas, orações fixas e cifras. Uma música cadastrada aqui serve para sempre.')],
          [bol(3), h('span', null, tecla('Importar'), ' — Serve para puxar músicas de arquivos ', tecla('.pptx'), ' antigos sem precisar digitar tudo de novo.')],
          [bol(4), h('span', null, tecla('📺 Telão Remoto'), ' — Abre a tela preta limpa no computador/TV do projetor para receber slides ao vivo do seu tablet ou celular.')],
          [bol(5), h('span', null, tecla('🔒 Coordenador'), ' — Só para coordenadores alterarem músicas oficiais (★) ou o roteiro padrão da paróquia.')]
        ],
        dica: 'Se você só vai montar a missa de domingo, fique tranquilo: quase tudo acontece só na primeira aba (Montar missa).',
        acao: { txt: 'Abrir Montar missa', fn: function () { irPara('montar'); } }
      },
      {
        n: 2, trilha: ['missa'], secao: 'Montar missa',
        titulo: 'Começar a missa e escolher a cor litúrgica',
        resumo: 'Dê um nome para a celebração, escolha a cor do tempo litúrgico e, se quiser, reutilize uma missa passada.',
        img: svgCabecalhoMissa, legenda: 'Cabeçalho da tela Montar missa',
        etapas: [
          [bol(1), h('span', null, 'Digite o nome em ', tecla('Celebração'), ' (ex.: "2º Domingo do Advento") — esse texto vira automaticamente o primeiro slide da missa! Preencha o horário/ministério e a data.')],
          [bol(2), h('span', null, 'Clique na bolinha da ', tecla('Cor litúrgica'), ' (Verde, Roxo, Branco/Ouro, Vermelho ou Rosa). Além de pintar o app, ela muda a cor dos títulos nos slides já otimizada para projetor.')],
          [bol(3), h('span', null, 'Clique em ', tecla('Nova missa'), ' para limpar tudo e começar do zero, ou em ', tecla('Missas anteriores'), ' → ', tecla('Usar de base'), ' para copiar uma missa parecida e trocar só o que mudou.')],
          [bol(4), h('span', null, 'Quer evitar que alguém mexa na sua missa por engano? Clique em ', tecla('🔒 Proteger com PIN'), ' e escolha 4 números.')]
        ],
        dica: 'Você não precisa procurar botão "Salvar" na missa: o app salva sozinho a cada mudança e avisa "Salva às ..." no canto direito.'
      },
      {
        n: 3, trilha: ['missa', 'cifras'], secao: 'Escolher cantos',
        titulo: 'Escolher uma música (e colocar cifra na hora se não tiver)',
        resumo: 'Busque pelo nome ou por qualquer pedaço da letra — e se a música ainda estiver sem cifra, você cola e salva ali mesmo.',
        img: svgEscolherMusica, legenda: 'Janela de escolha de músicas com aba + Cifra integrada',
        etapas: [
          [bol(1), h('span', null, 'Na linha da parte desejada (ex.: Canto de entrada), clique em ', tecla('Escolher…'), '.')],
          [bol(2), h('span', null, 'Use os botões de ', tecla('Tempo litúrgico'), ' (Advento, Natal, Quaresma, Páscoa, Comum…) para filtrar só os cantos daquela época, ou digite o título/trecho da letra na busca. Não achou naquela parte? Marque ', tecla('Mostrar o banco todo'), '.')],
          [bol(3), h('span', null, 'Clique na música para ver a prévia à direita. Se ela estiver sem cifra, clique na aba ', tecla('+ Cifra'), ', cole a cifra (pode vir direto do CifraClub) e clique em ', tecla('Salvar cifra e usar'), ' — ela já fica salva no banco para sempre!')],
          [bol(4), h('span', null, 'Se a música já está certinha, clique em ', tecla('Usar esta'), ' (ou dê dois cliques no nome dela).')]
        ],
        alerta: 'A música não existe no banco ainda? Clique em "Criar item novo" lá embaixo na janela, ou em "Digitar só para esta missa" se for algo único do dia.'
      },
      {
        n: 4, trilha: ['missa', 'cifras'], secao: 'Salmo, partes fixas e tom',
        titulo: 'Pular partes, preencher o Salmo e mudar o tom das cifras',
        resumo: 'Desligue o que não vai ter na missa, digite o refrão do Salmo e suba ou desça o tom de qualquer canto com um clique.',
        img: svgSalmoETom, legenda: 'Controles de cada linha do roteiro: caixinha, Salmo + Cifra e seletor de tom',
        etapas: [
          [bol(1), h('span', null, 'Não vai ter Glória (Quaresma/Advento) ou Pós-comunhão? É só ', tecla('desmarcar a caixinha'), ' do lado esquerdo. A parte fica riscada e não entra nos slides.')],
          [bol(2), h('span', null, 'Em ', tecla('Salmo (refrão)'), ', ', tecla('Aclamação'), ' e ', tecla('Preces'), ', digite a resposta do povo direto na caixinha. Para os músicos terem a cifra completa do Salmo só nesta missa, clique em ', tecla('+ Cifra'), ' ao lado.')],
          [bol(3), h('span', null, 'Toda música com cifra ganha um seletor de tom ', tecla('−  G ★  +'), '. Clique em ', tecla('−'), ' ou ', tecla('+'), ' para descer/subir meio tom (a estrelinha ★ mostra qual é o tom original).')],
          [bol(4), h('span', null, 'Quer ajustar algum acorde da música ou adicionar cifra depois de já ter escolhido? Clique no botão ', tecla('♪'), ' (ou ', tecla('+ Cifra'), ') do lado do tom.')]
        ],
        dica: 'As partes fixas (Oração vocacional, Creio, Prefácio, Oração Eucarística, Pai-Nosso, Consagração) já vêm preenchidas automaticamente para poupar seu tempo!'
      },
      {
        n: 5, trilha: ['missa', 'cifras'], secao: 'Conferir e baixar',
        titulo: 'Conferir os slides e baixar PowerPoint ou Caderno de Cifras',
        resumo: 'Revise cada slide no telão da direita antes da missa e baixe o arquivo pronto no formato que preferir.',
        img: svgTelaoBaixar, legenda: 'Painel direito com prévia do slide e botões de saída',
        etapas: [
          [bol(1), h('span', null, 'Veja o slide grande à direita e clique nas setas ', tecla('‹'), ' ', tecla('›'), ' (ou nas miniaturas logo abaixo) para checar se todas as letras estão certas. O app já coloca um slide preto automático entre cada parte.')],
          [bol(2), h('span', null, 'Vai projetar direto pelo app (com cifra na sua tela)? Clique no botão principal ', tecla('Modo Palco'), '.')],
          [bol(3), h('span', null, 'Prefere levar num pendrive ou abrir no PowerPoint / Google Slides? Clique em ', tecla('Baixar .pptx'), '.')],
          [bol(4), h('span', null, 'Clique em ', tecla('Baixar cifras'), ' para ver todas as cifras da missa já transpostas no tom que você escolheu e baixar em ', tecla('.docx (Word)'), ', ', tecla('PDF'), ', ', tecla('.html'), ' (interativo no tablet/celular) ou ', tecla('.txt'), '.')]
        ],
        dica: 'O botão "Copiar roteiro" gera uma listinha arrumada com todas as músicas da missa pronta para colar no grupo do WhatsApp do ministério.'
      },
      {
        n: 6, trilha: ['banco', 'cifras'], secao: 'Banco de músicas',
        titulo: 'Cadastrar música nova e colar cifra no Banco',
        resumo: 'Na aba Banco a lista rola independente à esquerda e o editor fica fixo à direita — ótimo para ir cadastrando várias músicas seguidas.',
        img: svgBanco, legenda: 'Aba Banco com lista à esquerda e editor de Slides + Cifra à direita',
        etapas: [
          [bol(1), h('span', null, 'Clique em ', tecla('Novo item'), ' (ou clique em qualquer música da lista à esquerda para editar).')],
          [bol(2), h('span', null, 'Preencha o ', tecla('Título'), ', escolha a ', tecla('Parte da missa'), ', marque o(s) ', tecla('Tempo(s) litúrgico(s)'), ' (se for canto próprio de Advento, Natal, Quaresma, Páscoa etc.) e alterne entre ', tecla('Slides (letra)'), ' e ', tecla('Cifra'), '.')],
          [bol(3), h('span', null, 'Na aba ', tecla('Slides (letra)'), ', pule uma linha em branco toda vez que quiser começar um novo slide. Use os botõezinhos ', tecla('Refrão'), ' (negrito), ', tecla('Título'), ' e ', tecla('Padre'), ' para formatar sem decorar símbolos.')],
          [bol(4), h('span', null, 'Na aba ', tecla('Cifra'), ', cole a cifra (ex.: do CifraClub). O app detecta o tom sozinho! Se você ainda não colou a letra nos slides, clique em ', tecla('Extrair letra para os slides'), ' que ele limpa os acordes para você. No fim, clique em ', tecla('Guardar no banco'), '.')]
        ],
        dica: 'Dica de ouro: colou a cifra primeiro? Clique em "Extrair letra para os slides" e depois só revise onde quebrar os slides. Economiza metade do trabalho!',
        acao: { txt: 'Ir para o Banco', fn: function () { irPara('banco'); } }
      },
      {
        n: 7, trilha: ['palco'], secao: 'Na hora da missa',
        titulo: 'Projetar na igreja (Modo Palco, Telão Remoto e Modo Pedal)',
        resumo: 'Um único músico consegue ver a cifra (já no tom certo) e passar os slides da assembleia ao mesmo tempo — com cabo HDMI ou sem fio pelo tablet.',
        img: svgModoPalco, legenda: 'Tela escura do Modo Palco: cifra à esquerda e controle do telão à direita',
        etapas: [
          [bol(1), h('span', null, 'SEM FIO (tablet/celular → projetor): No computador ou TV Box ligado ao projetor, abra o site e clique em ', tecla('📺 Telão Remoto'), ' (lá no topo) e depois em ', tecla('Tela cheia'), '. No seu tablet/celular, entre no ', tecla('Modo Palco'), ' e ligue ', tecla('Transmitir Telão'), '. Pronto — tudo sincroniza ao vivo!')],
          [bol(2), h('span', null, 'COM CABO HDMI (no notebook): Dentro do Modo Palco, clique em ', tecla('Tela 2 (HDMI)'), ', arraste a janela preta que abrir para a tela do projetor e dê dois cliques nela para ficar em tela cheia.')],
          [bol(3), h('span', null, 'TOCAR COM AS MÃOS OCUPADAS: Ligue o ', tecla('Modo Pedal (M)'), ' para usar um mouse no chão ou pedal: clique esquerdo avança o slide, direito volta e o botão do meio deixa a tela preta. Outros músicos podem abrir o Modo Palco no celular deles e clicar em ', tecla('Seguir ao vivo'), ' para a cifra deles mudar sozinha!')],
          [bol(4), h('span', null, 'Passar os slides: use os botões ', tecla('‹ Anterior'), ' / ', tecla('Próximo ›'), ', as setas ', tecla('←'), ' ', tecla('→'), ' / ', tecla('Espaço'), ' do teclado ou deslize o dedo sobre o slide no tablet. A tecla ', tecla('B'), ' deixa o telão preto na hora (bom para homilia e avisos).')]
        ],
        alerta: 'Antes da missa começar, teste passar 2 slides no Modo Palco para confirmar que apareceu "Telão ✓" lá em cima. Se o celular bloquear a tela, o app tenta mantê-la acesa sozinho.',
        acao: { txt: 'Abrir Modo Palco desta missa', fn: function () { irPara('montar'); setTimeout(function () { abrirModoPalco(); }, 80); } }
      },
      {
        n: 8, trilha: ['grupo'], secao: 'Importar & Equipe',
        titulo: 'Importar slides antigos (.pptx) e trabalhar em grupo sem bagunça',
        resumo: 'Traga todo o acervo antigo de PowerPoint em segundos e use o PIN para ninguém sobrescrever a missa do outro ministério.',
        img: svgImportarEPin, legenda: 'Importação automática de .pptx (esquerda) e proteção por PIN em grupo (direita)',
        etapas: [
          [bol(1), h('span', null, 'Na aba ', tecla('Importar'), ', arraste os arquivos ', tecla('.pptx'), ' de missas antigas para a caixa tracejada (ou clique para escolher). O app separa cada música e oração sozinho.')],
          [bol(2), h('span', null, 'O que já existe no banco aparece como "JÁ EXISTE" (desmarcado) para não duplicar. Confira os nomes novos e clique em ', tecla('Guardar no banco'), '.')],
          [bol(3), h('span', null, 'Se outro ministério travou a missa deles com PIN, você ainda consegue ver os slides, baixar e usar no Palco. Se quiser montar a sua missa a partir daquela, clique em ', tecla('Duplicar para mim'), ' que o app cria uma cópia livre para você!')],
          [bol(4), h('span', null, 'Coordenadores: cliquem em ', tecla('🔒 Coordenador'), ' no topo para marcar músicas como ', tecla('★ Oficial'), ', editar a ordem das partes em Ajustes ou recuperar algo apagado na ', tecla('Lixeira'), '.')]
        ],
        dica: 'Em Ajustes você também pode baixar uma cópia de segurança do banco inteiro (.json) de vez em quando.',
        acao: { txt: 'Ir para Importar', fn: function () { irPara('importar'); } }
      }
    ];

    const listaEl = h('div', { class: 'guia-lista' });
    const filtrosEl = h('div', { class: 'guia-filtros', role: 'tablist', 'aria-label': 'Filtrar assuntos do guia' });

    const desenharGuia = function () {
      limpa(filtrosEl);
      TRILHAS.forEach(function (tr) {
        filtrosEl.appendChild(h('button', {
          type: 'button', role: 'tab',
          class: 'guia-filtro' + (trilhaSel === tr.k ? ' sel' : ''),
          'aria-selected': trilhaSel === tr.k ? 'true' : 'false',
          onclick: function () { trilhaSel = tr.k; desenharGuia(); }
        }, tr.nome));
      });

      limpa(listaEl);
      const visiveis = PASSOS_GUIA.filter(function (p) { return trilhaSel === 'tudo' || p.trilha.indexOf(trilhaSel) >= 0; });
      visiveis.forEach(function (p) {
        const svgEl = p.img();
        const fig = h('figure', { class: 'guia-fig', title: 'Clique para ampliar a imagem', onclick: function () { abrirZoomImagem('Passo ' + p.n + ' · ' + p.titulo, svgEl); } },
          svgEl,
          h('figcaption', null,
            h('span', null, p.legenda),
            h('span', { class: 'guia-zoom-dica' }, '🔍 Clique para ampliar')));

        const ul = h('ul', { class: 'guia-etapas' },
          p.etapas.map(function (itens) { return h('li', null, itens); }));

        const card = h('article', { class: 'guia-passo' },
          h('div', { class: 'guia-passo-cab' },
            h('span', { class: 'passo-n', 'aria-hidden': 'true' }, String(p.n)),
            h('div', { class: 'guia-passo-tit' },
              h('small', null, p.secao),
              h('h3', null, p.titulo),
              h('p', { class: 'guia-passo-resumo' }, p.resumo))),
          fig,
          ul,
          p.dica ? h('div', { class: 'guia-dica' }, h('strong', null, '💡 Dica: '), p.dica) : null,
          p.alerta ? h('div', { class: 'guia-dica alerta' }, h('strong', null, '⚠️ Importante: '), p.alerta) : null,
          p.acao ? h('div', { class: 'guia-card-acoes' },
            h('button', { class: 'bt mini', type: 'button', onclick: p.acao.fn }, p.acao.txt + ' →')) : null);
        listaEl.appendChild(card);
      });
    };

    desenharGuia();

    return h('section', { class: 'ajuda-tela' },
      h('div', { class: 'ajuda-cab' },
        brasao ? h('img', { class: 'brasao', src: brasao.src, alt: '', width: '82', height: '82' }) : null,
        h('div', null,
          h('h2', null, 'Guia passo a passo (sem mistério)'),
          h('p', { class: 'apagado' }, 'Nunca usou o app? Siga as imagens numeradas abaixo ou clique no Tour Guiado para o app mostrar na própria tela exatamente onde clicar.'),
          h('div', { class: 'guia-topo-acoes' },
            h('button', { class: 'bt primario', type: 'button', onclick: iniciarTourGuiado }, '▶ Iniciar Tour Guiado na tela'),
            h('button', { class: 'bt', type: 'button', onclick: function () { abrirBibliotecaManuais('completo'); } }, '📘 Manual Completo'),
            h('button', { class: 'bt', type: 'button', onclick: function () { abrirBibliotecaManuais('visual'); } }, '🎨 Manual Visual'),
            h('button', { class: 'bt', type: 'button', onclick: function () { abrirBibliotecaManuais('bolso'); } }, '🗂️ Guia de Bolso'),
            h('button', { class: 'bt', type: 'button', onclick: function () { abrirBibliotecaManuais('whatsapp'); } }, '💬 Mensagem WhatsApp'),
            h('button', { class: 'bt', type: 'button', onclick: function () {
              if (trilhaSel !== 'tudo') { trilhaSel = 'tudo'; desenharGuia(); }
              setTimeout(imprimirGuiaPassoAPasso, 60);
            } }, '🖨️ Salvar passo a passo em PDF')))),
      filtrosEl,
      listaEl,
      h('div', { class: 'bloco guia-colinha' }, h('h2', null, 'Colinha de marcações no texto dos slides'),
        h('p', { class: 'apagado' }, 'Os botões do editor colocam essas marcas sozinhos — mas se quiser digitar no teclado, funciona assim (elas não aparecem no telão):'),
        h('dl', { class: 'marcas' },
          h('dt', null, 'linha em branco'), h('dd', null, 'começa um novo slide'),
          h('dt', null, '*linha'), h('dd', null, 'negrito (refrão e respostas do povo)'),
          h('dt', null, '# linha'), h('dd', null, 'título colorido no topo do slide'),
          h('dt', null, '> linha'), h('dd', null, 'fala do padre ou orientação, em itálico colorido'),
          h('dt', null, '{trecho}'), h('dd', null, 'trecho colorido no meio da frase, como {TODOS:}'),
          h('dt', null, '_'), h('dd', null, 'linha vazia dentro do mesmo slide'),
          h('dt', null, '---'), h('dd', null, 'slide todo preto (pausa)'))));
  }

  /* ───────────── casca: abas, cor litúrgica, estado ───────────── */
  const ABAS = [
    { k: 'montar', nome: 'Montar missa', curto: 'Missa', ico: '🎼', tela: telaMontar },
    { k: 'banco', nome: 'Banco', curto: 'Banco', ico: '📚', tela: telaBanco },
    { k: 'importar', nome: 'Importar', curto: 'Importar', ico: '📥', tela: telaImportar },
    { k: 'ajustes', nome: 'Ajustes', curto: 'Ajustes', ico: '⚙️', tela: telaAjustes, soCoord: true },
    { k: 'ajuda', nome: 'Como usar', curto: 'Ajuda', ico: '❓', tela: telaAjuda }
  ];
  function abasVisiveis() {
    return ABAS.filter(function (a) {
      if (a.soCoord && Dados.modo === 'firebase' && !ehCoordenador()) return false;
      return true;
    });
  }
  function medirTopo() { const t = $('.topo'); if (t) document.documentElement.style.setProperty('--topo-h', t.offsetHeight + 'px'); }
  const COR_TEMA_BAR = { verde: '#1E6B4E', roxo: '#5A3A8E', branco: '#FDC10B', vermelho: '#B3141A', rosa: '#B94D7C' };
  function aplicarCor() {
    const k = (S.missa && S.missa.cor) || 'verde';
    document.documentElement.setAttribute('data-cor', k);
    const mt = $('#meta-theme');
    if (mt) mt.setAttribute('content', COR_TEMA_BAR[k] || '#1E6B4E');
    const c = corDestaque();
    if (c) document.documentElement.style.setProperty('--sl-az', '#' + c); else document.documentElement.style.removeProperty('--sl-az');
  }
  function desenharAbas() {
    const visiveis = abasVisiveis();
    const pendCount = ehAdmin() ? Array.from(Dados.usuarios.values()).filter(function (u) { return !u.ativo || u.papel === 'pendente'; }).length : 0;

    // 1) Abas desktop
    const nav = limpa($('#abas'));
    visiveis.forEach(function (a) {
      const badge = a.k === 'banco' && Dados.itens.size ? String(Dados.itens.size) : (a.k === 'ajustes' && pendCount ? String(pendCount) : '');
      nav.appendChild(h('button', { type: 'button', class: 'aba' + (S.aba === a.k ? ' sel' : ''), role: 'tab', 'aria-selected': S.aba === a.k ? 'true' : 'false', onclick: function () { irPara(a.k); } },
        a.nome, badge ? h('span', { class: 'conta' }, badge) : null));
    });

    // 2) Barra inferior mobile
    const navMob = $('#nav-mobile');
    if (navMob) {
      limpa(navMob);
      visiveis.forEach(function (a) {
        const badge = a.k === 'banco' && Dados.itens.size ? String(Dados.itens.size) : (a.k === 'ajustes' && pendCount ? String(pendCount) : '');
        navMob.appendChild(h('button', { type: 'button', class: 'nav-mob-bt' + (S.aba === a.k ? ' sel' : ''), 'aria-current': S.aba === a.k ? 'page' : null, onclick: function () { irPara(a.k); } },
          h('span', { class: 'ico', 'aria-hidden': 'true' }, a.ico),
          h('span', null, a.curto),
          badge ? h('span', { class: 'mob-badge' }, badge) : null));
      });
    }

    // 3) Controles da direita no topo
    const dir = $('#topo-dir');
    if (dir) {
      limpa(dir);
      const est = h('div', { id: 'estado', 'aria-live': 'polite', class: 'estado ' + Dados.modo + (Dados.somenteLeitura ? ' leitura' : '') + (Dados.modo === 'firebase' && !Dados.desatualizado ? ' online' : '') });
      if (Dados.modo === 'firebase') {
        if (Dados.desatualizado) {
          est.textContent = 'Offline · Reconectar';
          est.classList.add('clicavel');
          est.title = 'Toque para reconectar ao banco online';
          est.onclick = async function () {
            est.textContent = 'Reconectando…';
            const ok = await Dados.sincronizar(true);
            if (ok) aviso('Conectado ao banco da paróquia!');
            else { est.textContent = 'Offline · Reconectar'; aviso('Ainda sem conexão com o Firebase. Confira sua internet.', 'erro'); }
          };
        } else {
          est.textContent = '● Online';
          est.title = 'Conectado em tempo real ao banco da paróquia';
        }
      } else {
        est.textContent = Dados.somenteLeitura ? 'Somente leitura' : (Dados.modo === 'local' ? (Dados.dentroDoClaude ? 'Sem acesso ao banco' : 'Modo local') : (Dados.desatualizado ? 'Offline' : ''));
        if (Dados.doSite && !Dados.somenteLeitura) est.textContent = 'Banco do site';
      }
      if (Dados.modo === 'local') est.title = 'Conecte ao Firebase em Ajustes para compartilhar o banco com os músicos.';
      dir.appendChild(est);
      if (Dados.modo === 'firebase') {
        const ehMob = document.body.classList.contains('modo-mobile');
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-coord', title: 'Abre esta tela como receptor do projetor (por sala)', onclick: abrirSeletorTelaoRemoto }, ehMob ? '📺' : '📺 Telão'));
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-sync', title: 'Atualizar músicas e missas agora', 'aria-label': 'Atualizar agora', onclick: async function () { const ok = await Dados.sincronizar(true); aviso(ok ? 'Banco atualizado.' : 'Sem conexão agora. Tente novamente.', ok ? '' : 'erro'); } }, '↻'));
        const primNome = Dados.usuario ? String((Dados.perfil && Dados.perfil.nome) || Dados.usuario.displayName || Dados.usuario.email || 'Conta').split(' ')[0] : '';
        const rotConta = Dados.usuario
          ? ((ehAdmin() ? '★ ' : (ehCoordenador() ? '🔓 ' : '👤 ')) + (ehMob ? primNome.slice(0, 9) : primNome))
          : (S.coordPin ? '🔓 Coord.' : (ehMob ? '👤 Entrar' : '👤 Entrar'));
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-coord' + ((ehCoordenador() || Dados.usuario) ? ' ativo' : ''), title: 'Conta do usuário, login e modo Coordenador', onclick: abrirModalConta },
          rotConta,
          pendCount ? h('span', { class: 'conta', title: pendCount + ' aguardando aprovação' }, String(pendCount)) : null));
      }
    }
    medirTopo();
  }
  async function irPara(k) {
    if (k === 'ajustes' && Dados.modo === 'firebase' && !ehCoordenador()) {
      aviso('Ajustes é restrito a Coordenadores e Administradores.', 'erro');
      k = 'montar';
    }
    if (S.aba === 'banco' && k !== 'banco' && S.banco.sujo) {
      if (!(await confirmar('Alterações não salvas', 'Você mudou um item do banco e não salvou. Descartar as mudanças?', 'Descartar', true))) return;
      S.banco.sujo = false; S.banco.rascunho = null; S.banco.sel = '';
    }
    S.aba = k;
    const hNovo = k === 'ajustes' ? ('#ajustes/' + (S.ajustesAba || 'slides')) : ('#' + k);
    try { if (location.hash !== hNovo) history.replaceState(null, '', hNovo); } catch (e) { location.hash = k; }
    mostrarAba();
  }
  function mostrarAba() {
    if (S.aba === 'ajustes' && Dados.modo === 'firebase' && !ehCoordenador()) S.aba = 'montar';
    desenharAbas(); medirTopo();
    const tela = limpa($('#tela'));
    const aba = ABAS.filter(function (a) { return a.k === S.aba; })[0] || ABAS[0];
    if (Dados.somenteLeitura) tela.appendChild(h('div', { class: 'faixa-aviso', role: 'note' }, h('strong', null, 'Você está usando o banco de outra pessoa. '), 'Dá para montar a missa e baixar os slides. O que você escolher não fica guardado, e o banco só muda com acesso de edição.'));
    else if (Dados.modo === 'local' && Dados.dentroDoClaude) tela.appendChild(h('div', { class: 'faixa-aviso', role: 'note' }, h('strong', null, 'Entre na sua conta do Claude para ver o banco desta página. '), 'Sem entrar, o que você fizer aqui fica só neste navegador.'));
    tela.appendChild(aba.tela());
    tela.setAttribute('data-aba', aba.k);
    document.body.classList.toggle('aba-banco', aba.k === 'banco');
    if (aba.k === 'banco') window.scrollTo(0, 0);
    medirTopo();
  }
  function escolherMissaInicial(abertaId) {
    if (abertaId && Dados.missas.has(abertaId)) return Dados.missas.get(abertaId);
    const todas = Array.from(Dados.missas.values()).sort(function (a, b) {
      return (b.data || '').localeCompare(a.data || '') || (b.atualizado || 0) - (a.atualizado || 0);
    });
    if (!todas.length) return null;
    if (Dados.usuario) {
      const minha = todas.filter(missaEhMinha)[0];
      if (minha) return minha;
    }
    return todas[0];
  }
  /** chegou mudança do banco (deste ou de outro aparelho): refaz só o que depende do que mudou */
  const pendentes = {};
  const aplicarMudancas = adia(function () {
    const t = Object.assign({}, pendentes); Object.keys(pendentes).forEach(function (k) { delete pendentes[k]; });
    desenharAbas();
    const ativo = document.activeElement;
    const digitando = ativo && /^(INPUT|TEXTAREA)$/.test(ativo.tagName) && ativo.type !== 'checkbox' && $('#tela').contains(ativo);
    if (S.aba === 'montar') {
      // Se ainda está na missa em branco e chegaram missas do banco (ex.: guia anônima), carrega a última salva
      if ((t.missas || t.auth) && S.missa && missaVazia(S.missa) && !S.missaSuja && !digitando && Dados.missas.size > 0) {
        const ini = escolherMissaInicial(localStorage.getItem(CHAVE + 'aberta') || '');
        if (ini) {
          S.missa = JSON.parse(JSON.stringify(ini)); S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {};
          aplicarCor(); mostrarAba(); return;
        }
      }
      // outro aparelho mudou a missa aberta, e aqui não há edição pendente: acompanha
      const remota = S.missa && Dados.missas.get(S.missa.id);
      if (t.missas && remota && !S.missaSuja && !digitando && (remota.atualizado || 0) > (S.missa.atualizado || 0) + 1500) {
        S.missa = JSON.parse(JSON.stringify(remota)); S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {};
        aplicarCor(); mostrarAba(); return;
      }
      if (t.config) aplicarCor();
      if (t.auth && !digitando) { mostrarAba(); return; }
      if (!(t.itens || t.config)) return;
      if ((Dados.itens.size === 0) !== !!$('.chamada')) { if (!digitando) mostrarAba(); return; }
      desenharRoteiro(); desenharTelao();
    } else if (S.aba === 'banco') {
      if (t.auth && !digitando) { mostrarAba(); return; }
      if (t.itens || t.config) { desenharListaBanco(); if (!S.banco.rascunho) desenharEditor(); }
    } else if (S.aba === 'importar') {
      if (t.itens && !digitando && !S.importar.arquivos.some(function (r) { return r.gravando; })) desenharImportados();
    } else if (S.aba === 'ajustes') {
      if ((t.auth || t.usuarios) && !digitando) mostrarAba();
    }
  }, 120);
  function aoMudar(tipo) { pendentes[tipo] = true; aplicarMudancas(); }

  function aplicarHashRota(hStr) {
    const raw = String(hStr || '').replace(/^#/, '');
    const mAj = /^ajustes(?:\/([a-z]+))?$/i.exec(raw);
    if (mAj) {
      if (mAj[1]) S.ajustesAba = mAj[1].toLowerCase();
      return 'ajustes';
    }
    return ABAS.some(function (a) { return a.k === raw; }) ? raw : '';
  }

  async function iniciar(quente) {
    quente = quente || {};
    atualizarModoMobile();
    const rotaHash = aplicarHashRota(location.hash);
    if (rotaHash) S.aba = rotaHash;
    S.missa = novaMissa(); aplicarCor();
    desenharAbas();
    $('#tela').appendChild(h('div', { class: 'carregando' }, 'Abrindo o seu banco…'));
    await iniciarDados();
    let aberta = ''; try { aberta = localStorage.getItem(CHAVE + 'aberta') || ''; } catch (e) { /* ok */ }
    if (quente.aberta) aberta = quente.aberta;
    const inicial = escolherMissaInicial(aberta);
    if (inicial) {
      S.missa = JSON.parse(JSON.stringify(inicial));
      S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {};
    }
    if (quente.aba && ABAS.some(function (a) { return a.k === quente.aba; })) S.aba = quente.aba;
    aplicarCor();
    Dados.ouvir(aoMudar);
    if (Dados.desatualizado) Dados.ouvir(function (tipo) {
      if (tipo !== 'estado') return;
      const ini = escolherMissaInicial(aberta);
      if (ini && S.missa && missaVazia(S.missa) && !S.missaSuja) {
        S.missa = JSON.parse(JSON.stringify(ini)); S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {};
        aplicarCor(); if (S.aba === 'montar') mostrarAba();
      }
      aberta = '';
    });
    mostrarAba();
    const abrirHashTelao = function () {
      const mTel = /^#telao(?:\/([A-Za-z0-9_-]+))?$/i.exec(location.hash || '');
      if (mTel) { abrirTelaoRemoto(mTel[1] || salaPadraoId()); return true; }
      try {
        const qp = new URLSearchParams(location.search || '');
        if (qp.has('telao')) { abrirTelaoRemoto(qp.get('telao') || salaPadraoId()); return true; }
      } catch (e) { /* ok */ }
      return false;
    };
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
    abrirHashTelao();
    window.addEventListener('hashchange', function () {
      if (abrirHashTelao()) return;
      if (remotoAtivo) remotoAtivo.fechar();
      const k = aplicarHashRota(location.hash);
      if (k && (k !== S.aba || k === 'ajustes')) irPara(k);
    });
    window.addEventListener('beforeunload', function () { if (S.missaSuja) salvarMissaDepois.agora(); });
    window.addEventListener('resize', adia(function () { atualizarModoMobile(); medirTopo(); document.querySelectorAll('#roteiro textarea').forEach(autoAltura); }, 150));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { medirTopo(); document.querySelectorAll('#roteiro textarea').forEach(autoAltura); });
    try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(function () { return { aba: S.aba, aberta: S.missa ? S.missa.id : '' }; }); } catch (e) { /* ok */ }
  }
  window.SlidesDaMissa = { S: S, Dados: Dados };       // para inspeção e testes
  function arrancar() {
    const hot = window.claude && window.claude.hot;
    if (hot && typeof hot.ready === 'function') hot.ready(iniciar); else iniciar((hot && hot.data) || {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();

