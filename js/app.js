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

  /* histórico de navegação interno (C6): evita que o botão Voltar feche o app */
  let _histSeq = 0;
  let _ignorarPopstate = 0;
  let _tratadoNoPopstate = 0;
  let _voltaPendente = 0;
  function empurrarHistorico(hashAlvo, tipo, extra) {
    try {
      const hStr = hashAlvo != null ? hashAlvo : (location.hash || ('#' + (S.aba || 'montar')));
      const stObj = Object.assign({
        app: 'slides-missa',
        tipo: tipo || 'aba',
        aba: (typeof S !== 'undefined' && S && S.aba) ? S.aba : 'montar',
        missaId: (typeof S !== 'undefined' && S && S.missa && S.missa.id) ? S.missa.id : '',
        seq: ++_histSeq
      }, extra || {});
      if (_voltaPendente) {
        // uma janela acabou de fechar e outra tela está abrindo: reaproveita a entrada em vez de voltar e avançar
        clearTimeout(_voltaPendente); _voltaPendente = 0;
        history.replaceState(stObj, '', hStr);
      } else {
        history.pushState(stObj, '', hStr);
      }
    } catch (e) { /* ok */ }
  }
  function voltarHistoricoSilencioso(tipoEsperado) {
    try {
      if (history.state && history.state.app === 'slides-missa' && (!tipoEsperado || history.state.tipo === tipoEsperado)) {
        if (_voltaPendente) return;
        _voltaPendente = setTimeout(function () {
          _voltaPendente = 0;
          _ignorarPopstate = 1;
          history.back();
          setTimeout(function () { _ignorarPopstate = 0; }, 350);
        }, 0);
      }
    } catch (e) { /* ok */ }
  }

  /* janela (modal) simples: o conteúdo é um elemento; fecha com Esc, clique fora, Voltar ou o botão */
  let janelaAtual = null;
  function abrirJanela(titulo, conteudo, opcoes) {
    const jaTinha = !!janelaAtual;
    fecharJanela(true);
    opcoes = opcoes || {};
    const quemTinhaFoco = document.activeElement;
    const fechar = function (semPop) { fecharJanela(semPop); if (opcoes.aoFechar) opcoes.aoFechar(); };
    const caixa = h('div', { class: 'janela' + (opcoes.extra ? ' extra' : (opcoes.larga ? ' larga' : '')), role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      h('div', { class: 'janela-cab' }, h('h2', null, titulo), h('button', { class: 'bt quieto fechar', type: 'button', 'aria-label': 'Fechar', onclick: function () { fechar(false); } }, '×')),
      h('div', { class: 'janela-corpo' }, conteudo));
    const fundo = h('div', { class: 'janela-fundo', onmousedown: function (e) { if (e.target === fundo) fechar(false); } }, caixa);
    const tecla = function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(false); return; }
      if (e.key === 'Tab') {
        const focaveis = Array.from(caixa.querySelectorAll('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter(function (el) { return el.offsetParent !== null; });
        if (!focaveis.length) { e.preventDefault(); return; }
        const prim = focaveis[0], ult = focaveis[focaveis.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === prim || !caixa.contains(document.activeElement)) { e.preventDefault(); ult.focus(); }
        } else {
          if (document.activeElement === ult || !caixa.contains(document.activeElement)) { e.preventDefault(); prim.focus(); }
        }
      }
    };
    document.addEventListener('keydown', tecla, true);
    $('#janelas').appendChild(fundo);
    janelaAtual = { fundo: fundo, tecla: tecla, foco: quemTinhaFoco, onCleanup: opcoes.onCleanup || null, aoFechar: opcoes.aoFechar || null };
    if (!jaTinha) empurrarHistorico(location.hash || ('#' + (S.aba || 'montar')), 'janela');
    const alvo = caixa.querySelector('[data-foco]') || caixa.querySelector('input,textarea,select,button.primario') || caixa.querySelector('button');
    if (alvo) setTimeout(function () { alvo.focus(); }, 30);
    return caixa;
  }
  function fecharJanela(semPop) {
    if (!janelaAtual) return;
    const j = janelaAtual;
    janelaAtual = null;
    document.removeEventListener('keydown', j.tecla, true);
    j.fundo.remove();
    if (typeof j.onCleanup === 'function') { try { j.onCleanup(); } catch (e) {} }
    if (!semPop) voltarHistoricoSilencioso('janela');
    const f = j.foco;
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
    if (c === 'PIN_COORD_NECESSARIO') return 'Ação restrita a Coordenadores e Administradores. Entre com uma conta autorizada.';
    if (c === 'CONFLITO_VERSAO') return 'Outro aparelho alterou este conteúdo há pouco.';
    if (c === 'permission-denied') return 'Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.';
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
      const r = await Promise.all([
        Dados.fb.collection('itens').get(),
        Dados.fb.collection('missas').get(),
        Dados.fb.doc('config/geral').get()
      ]);
      aplicarSnapItensFb(r[0]);
      aplicarSnapMissasFb(r[1]);
      if (r[2].exists) { Dados.config = JSON.parse(JSON.stringify(r[2].data())); gravarLocal('cache_config', Dados.config); Dados._avisa('config'); }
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



  Dados.salvarItem = async function (item, opt) {
    opt = opt || {};
    const agora = Date.now();
    const it = Object.assign({}, item, { apagado: false, atualizado: agora });
    if (!it.criado) it.criado = agora;
    const autorUid = Dados.usuario ? Dados.usuario.uid : '';
    const autorNome = nomeUsuarioAtual();
    if (Dados.modo === 'firebase') {
      const ref = Dados.fb.doc('itens/' + it.id);
      const coord = ehCoordenador();
      const esperado = opt.forcar ? null : (opt.esperadoEm != null ? opt.esperadoEm : (item.atualizado || null));
      let salvoFinal = null;
      await Dados.fb.runTransaction(async function (tx) {
        const snap = await tx.get(ref);
        const ant = snap.exists ? snap.data() : null;
        if (ant && esperado && (ant.atualizado || 0) > esperado) {
          const err = new Error('CONFLITO_VERSAO'); err.code = 'CONFLITO_VERSAO'; throw err;
        }
        if (ant && ant.oficial && !coord) {
          const err = new Error('PIN_COORD_NECESSARIO'); err.code = 'PIN_COORD_NECESSARIO'; throw err;
        }
        const payload = Object.assign({}, semId(it));
        payload.oficial = coord ? !!it.oficial : (ant ? !!ant.oficial : false);
        if (ant && ant.criado) payload.criado = ant.criado;
        if (ant && ant.criadoPor) { payload.criadoPor = ant.criadoPor; payload.criadoPorNome = ant.criadoPorNome || ''; }
        else if (autorUid) { payload.criadoPor = autorUid; payload.criadoPorNome = autorNome; }
        if (autorUid) payload.editadoPor = autorUid;
        if (autorNome) payload.editadoPorNome = autorNome;
        tx.set(ref, payload);
        salvoFinal = Object.assign({ id: it.id }, payload);
      });
      Dados.itens.set(it.id, salvoFinal);
      Dados.lixeiraItens.delete(it.id);
      Dados._avisa('itens');
      return salvoFinal;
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
  /** compara duas versões da missa ignorando datas e autoria (evita falso conflito quando a gravação anterior já tinha chegado) */
  function mesmoConteudoMissa(a, b) {
    const FORA = { id: 1, atualizado: 1, criado: 1, criadoPor: 1, criadoPorNome: 1, editadoPor: 1, editadoPorNome: 1, temPin: 1, pinHash: 1, apagado: 1 };
    const ordenar = function (v) {
      if (Array.isArray(v)) return v.map(ordenar);
      if (!v || typeof v !== 'object') return v;
      const o = {}; Object.keys(v).sort().forEach(function (k) { if (v[k] !== undefined) o[k] = ordenar(v[k]); }); return o;
    };
    const limpar = function (x) { const o = {}; Object.keys(x || {}).forEach(function (k) { if (!FORA[k]) o[k] = x[k]; }); return JSON.stringify(ordenar(o)); };
    return !!a && !!b && !a.apagado && limpar(a) === limpar(b);
  }
  Dados.salvarMissa = async function (m, opt) {
    opt = opt || {};
    const agora = Date.now();
    const c = Object.assign({}, m, { apagado: false, atualizado: agora });
    if (Dados.modo === 'firebase') {
      const ref = Dados.fb.doc('missas/' + c.id);
      const autorUid = Dados.usuario ? Dados.usuario.uid : '';
      const autorNome = nomeUsuarioAtual();
      const esperado = opt.forcar ? null : (opt.esperadoEm != null ? opt.esperadoEm : (m.atualizado || null));
      let salvoFinal = null;
      await Dados.fb.runTransaction(async function (tx) {
        const snap = await tx.get(ref);
        const ant = snap.exists ? snap.data() : null;
        if (ant && esperado && (ant.atualizado || 0) > esperado && !mesmoConteudoMissa(ant, c)) {
          const err = new Error('CONFLITO_VERSAO'); err.code = 'CONFLITO_VERSAO'; throw err;
        }
        const payload = semId(c);
        if (ant && ant.temPin && ant.pinHash) {
          payload.temPin = ant.temPin;
          payload.pinHash = ant.pinHash;
        }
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
  Dados.apagarMissa = async function (id) {
    if (Dados.modo === 'firebase') {
      const ant = Dados.missas.get(id);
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

  function fsRestDecodeVal(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return !!v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('nullValue' in v) return null;
    if ('timestampValue' in v) return Date.parse(v.timestampValue) || v.timestampValue;
    if ('arrayValue' in v) {
      const arr = (v.arrayValue && Array.isArray(v.arrayValue.values)) ? v.arrayValue.values : [];
      return arr.map(fsRestDecodeVal);
    }
    if ('mapValue' in v) {
      return fsRestDecodeFields((v.mapValue && v.mapValue.fields) || {});
    }
    return null;
  }
  function fsRestDecodeFields(fields) {
    const out = {};
    if (!fields || typeof fields !== 'object') return out;
    Object.keys(fields).forEach(function (k) { out[k] = fsRestDecodeVal(fields[k]); });
    return out;
  }
  function fsRestTelaoUrl(sala) {
    const cfg = obterCredenciaisFirebase();
    if (!cfg || !cfg.projectId || !cfg.apiKey) return '';
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) +
      '/databases/(default)/documents/telao/' + encodeURIComponent(s) +
      '?key=' + encodeURIComponent(cfg.apiKey);
  }
  async function fetchComTimeout(url, opts, ms) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const tid = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms || 6000) : 0;
    try {
      const o = Object.assign({ cache: 'no-store' }, opts || {});
      if (ctrl) o.signal = ctrl.signal;
      return await fetch(url, o);
    } finally {
      if (tid) clearTimeout(tid);
    }
  }
  Dados.lerTelaoRest = async function (sala) {
    const url = fsRestTelaoUrl(sala);
    if (!url || typeof fetch !== 'function') return { ok: false, dado: null, erro: 'no-rest' };
    try {
      const resp = await fetchComTimeout(url, { method: 'GET' }, 6000);
      if (resp.status === 404) return { ok: true, dado: null };
      if (!resp.ok) {
        let msg = 'HTTP ' + resp.status;
        try { const j = await resp.json(); if (j && j.error && j.error.message) msg = j.error.message; } catch (e) {}
        return { ok: false, dado: null, status: resp.status, erro: msg };
      }
      const doc = await resp.json();
      return { ok: true, dado: doc && doc.fields ? fsRestDecodeFields(doc.fields) : null };
    } catch (e) {
      return { ok: false, dado: null, erro: (e && e.message) || 'rede' };
    }
  };
  function fsServerTimestamp() {
    return (window.firebase && window.firebase.firestore && window.firebase.firestore.FieldValue && typeof window.firebase.firestore.FieldValue.serverTimestamp === 'function')
      ? window.firebase.firestore.FieldValue.serverTimestamp()
      : Date.now();
  }
  function tsParaMs(v) {
    if (!v) return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v.seconds === 'number') return v.seconds * 1000 + Math.round((v.nanoseconds || 0) / 1e6);
    if (typeof v === 'string') { const p = Date.parse(v); return isFinite(p) ? p : 0; }
    return 0;
  }
  function agoraMonotonico() {
    return (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now()
      : Date.now();
  }

  Dados.publicarPresencaTelaoRest = async function (sala, codigoLocal) {
    const cfg = obterCredenciaisFirebase();
    if (!cfg || !cfg.projectId || !cfg.apiKey || typeof fetch !== 'function') return { ok: false, erro: 'no-rest' };
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    const commitUrl = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) +
      '/databases/(default)/documents:commit?key=' + encodeURIComponent(cfg.apiKey);
    const docName = 'projects/' + cfg.projectId + '/databases/(default)/documents/telao/' + s;
    const headers = { 'Content-Type': 'application/json' };
    if (Dados.usuario && typeof Dados.usuario.getIdToken === 'function') {
      try {
        const tok = await Promise.race([Dados.usuario.getIdToken(), espera(2000).then(function () { return ''; })]);
        if (tok) headers.Authorization = 'Bearer ' + tok;
      } catch (eTok) {}
    }
    const body = JSON.stringify({
      writes: [{
        update: {
          name: docName,
          fields: {
            ativo: { booleanValue: false },
            codigoPareamento: { stringValue: String(codigoLocal || '') }
          }
        },
        updateTransforms: [{
          fieldPath: 'telaOnlineEm',
          setToServerValue: 'REQUEST_TIME'
        }]
      }]
    });
    try {
      const resp = await fetchComTimeout(commitUrl, { method: 'POST', headers: headers, body: body }, 6000);
      if (resp.ok) return { ok: true };
      let msg = 'HTTP ' + resp.status;
      let code = resp.status === 403 ? 'permission-denied' : ('http-' + resp.status);
      try { const j = await resp.json(); if (j && j.error && j.error.message) msg = j.error.message; } catch (e) {}
      return { ok: false, status: resp.status, code: code, erro: msg };
    } catch (e) {
      return { ok: false, code: 'network', erro: (e && e.message) || 'rede' };
    }
  };

  Dados.enviarTelao = async function (sala, estado, merge) {
    if (Dados.modo !== 'firebase' || !Dados.fb) return;
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    const base = Object.assign({}, estado || {});
    const usarHbSrv = base.heartbeat === '__SERVER_TS__' || base.ativo === true;
    if (base.heartbeat === '__SERVER_TS__') delete base.heartbeat;
    const limpo = JSON.parse(JSON.stringify(base));
    limpo.atualizado = fsServerTimestamp();
    if (usarHbSrv) limpo.heartbeat = fsServerTimestamp();
    if (merge) await Dados.fb.doc('telao/' + s).set(limpo, { merge: true });
    else await Dados.fb.doc('telao/' + s).set(limpo);
  };
  Dados.lerTelao = async function (sala) {
    if (Dados.modo !== 'firebase' || !Dados.fb) return null;
    // Prioriza leitura direta do servidor via HTTPS REST (imune a cache/WebChannel travado no celular)
    const rRest = await Dados.lerTelaoRest(sala);
    if (rRest && rRest.ok) return rRest.dado;
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    const ref = Dados.fb.doc('telao/' + s);
    try {
      const snap = await ref.get({ source: 'server' });
      return snap.exists ? snap.data() : null;
    } catch (e) {
      try {
        const snapCache = await ref.get();
        return snapCache.exists ? snapCache.data() : null;
      } catch (e2) { return null; }
    }
  };
  Dados.ouvirTelao = function (sala, cb, onErr) {
    if (Dados.modo !== 'firebase' || !Dados.fb) return function () {};
    const s = String(sala || salaPadraoId()).replace(/[^A-Za-z0-9_-]/g, '') || salaPadraoId();
    return Dados.fb.doc('telao/' + s).onSnapshot(
      function (snap) {
        const meta = {
          fromCache: !!(snap.metadata && snap.metadata.fromCache),
          hasPendingWrites: !!(snap.metadata && snap.metadata.hasPendingWrites)
        };
        cb(snap.exists ? snap.data() : null, meta);
      },
      function (e) { if (onErr) onErr(e); else console.error('telao', e); }
    );
  };
  Dados.atualizarUsuario = async function (uid, patch) {
    if (Dados.modo !== 'firebase' || !Dados.fb || !uid) return;
    const dados = Object.assign({}, patch, { atualizado: Date.now() });
    await Dados.fb.doc('usuarios/' + uid).set(dados, { merge: true });
  };
  Dados.lerMissa = async function (id) {
    const mid = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!mid) return null;
    if (Dados.missas.has(mid)) return Dados.missas.get(mid);
    if (Dados.modo !== 'firebase' || !Dados.fb) return null;
    try {
      const snap = await Dados.fb.doc('missas/' + mid).get();
      if (!snap.exists) return null;
      const obj = Object.assign({ id: snap.id }, snap.data());
      obj.temPin = !!(obj.temPin && obj.pinHash);
      if (obj.apagado) return null;
      Dados.missas.set(obj.id, obj);
      return obj;
    } catch (e) { return null; }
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
        // Configuração limpa do Firestore (o cache offline já é mantido em localStorage + Service Worker PWA,
        // evitando travamentos de IndexedDB / synchronizeTabs no Safari do iPhone e em celulares)
        const ehIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const ehStandalone = !!(window.navigator && window.navigator.standalone) || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
        try {
          if (ehIOS || ehStandalone) Dados.fb.settings({ experimentalForceLongPolling: true, ignoreUndefinedProperties: true });
          else Dados.fb.settings({ experimentalAutoDetectLongPolling: true, ignoreUndefinedProperties: true });
        } catch (eSet) {
          try { Dados.fb.settings({ experimentalAutoDetectLongPolling: true }); } catch (eSet2) { /* já configurado */ }
        }
        Dados.modo = 'firebase';
        let conectou = false;
        const primeira = function () { let ok; const p = new Promise(function (r) { ok = r; }); return { p: p, ok: ok }; };
        const a = primeira(), b = primeira(), c = primeira();
        const marcarOnline = function () {
          conectou = true;
          if (Dados.desatualizado) { Dados.desatualizado = false; Dados._avisa('estado'); }
        };
        let unsubItens = null, unsubMissas = null, unsubGeral = null;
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
              Dados.authPronto = true;
              if (Dados._unsubPerfil) { try { Dados._unsubPerfil(); } catch (e) {} Dados._unsubPerfil = null; }
              if (Dados._unsubUsuarios) { try { Dados._unsubUsuarios(); } catch (e) {} Dados._unsubUsuarios = null; }
              Dados.perfil = null;
              Dados.usuarios = new Map();
              if (userFb) {
                const refP = Dados.fb.doc('usuarios/' + userFb.uid);
                Dados._unsubPerfil = refP.onSnapshot(function (snap) {
                  if (snap.exists) {
                    Dados.perfil = Object.assign({ uid: userFb.uid }, snap.data());
                    if (Dados.perfil.prefs && typeof Dados.perfil.prefs.ocultarFixas === 'boolean') {
                      if (S.ocultarFixas !== Dados.perfil.prefs.ocultarFixas) {
                        S.ocultarFixas = Dados.perfil.prefs.ocultarFixas;
                        gravarLocal('ocultarFixas', S.ocultarFixas);
                        if (S.aba === 'montar') setTimeout(desenharRoteiro, 0);
                      }
                    }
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
            c.itens.forEach(function (it) { if (it && /^[A-Za-z0-9_-]+$/.test(it.id || '') && (typeof it.texto === 'string' || typeof it.cifra === 'string')) Dados.itens.set(it.id, { id: it.id, titulo: String(it.titulo || 'Sem nome'), parte: String(it.parte || 'outro'), texto: String(it.texto || ''), cifra: String(it.cifra || ''), completo: String(it.completo || ''), tom: String(it.tom || ''), obs: String(it.obs || ''), link: String(it.link || ''), tempos: normalizarTempos(it.tempos), oficial: !!it.oficial, criado: it.criado || 0, atualizado: it.atualizado || 0 }); });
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
  const GUIA_LIT = {
    comum: {
      cor: 'verde', corTxt: 'Verde', gloria: true, aleluia: true,
      dica: 'Domingos têm Glória e Creio (dias de semana/memórias omitem ambos). Escolha cantos em sintonia com o Evangelho e de fácil participação da assembleia.'
    },
    advento: {
      cor: 'roxo', corTxt: 'Roxo (Rosa no 3º Dom — Gaudete)', gloria: false, aleluia: true,
      dica: 'Espera vigilante: omite o Glória (exceto Solenidades como Imaculada Conceição e Festas), mantém o Aleluia e modera os instrumentos (IGMR 313). Não antecipar cantos de Natal.'
    },
    natal: {
      cor: 'branco', corTxt: 'Branco / Dourado', gloria: true, aleluia: true,
      dica: 'Repertório festivo e luminoso celebrando a Encarnação do Senhor (Natal, Sagrada Família, Santa Maria Mãe de Deus e Epifania).'
    },
    quaresma: {
      cor: 'roxo', corTxt: 'Roxo (Rosa no 4º Dom — Laetare)', gloria: false, aleluia: false,
      dica: 'Nunca cantar Aleluia (use aclamação quaresmal do Lecionário). IGMR 313: instrumentos apenas para sustentar o canto, exceto 4º Domingo (Laetare), Solenidades e Festas.'
    },
    pascoa: {
      cor: 'branco', corTxt: 'Branco / Dourado', gloria: true, aleluia: true,
      dica: 'Júbilo pascal com destaque para o Aleluia. Pode-se usar Aspersão no lugar do Ato Penitencial (omitindo o Kyrie). Sequência obrigatória no Domingo de Páscoa, antes do Aleluia.'
    },
    pentecostes: {
      cor: 'vermelho', corTxt: 'Vermelho', gloria: true, aleluia: true,
      dica: 'Inclua a Sequência de Pentecostes (obrigatória — IGMR 64) antes da Aclamação ao Evangelho. Cantos ao Espírito Santo, Igreja e missão.'
    },
    mariano: {
      cor: 'branco', corTxt: 'Branco', gloria: true, aleluia: true,
      dica: 'Cantos marianos alinhados ao mistério celebrado (Glória em Solenidades/Festas; em Memórias simples omite-se). Na Comunhão, manter o foco principal em Cristo Eucaristia.'
    },
    solenidades: {
      cor: 'branco', corTxt: 'Branco (ou Vermelho p/ Mártires)', gloria: true, aleluia: true,
      dica: 'Sempre inclui Glória e Creio (mesmo caindo no Advento ou Quaresma; na Quaresma ainda omite o Aleluia). Repertório festivo e próprio da solenidade ou padroeiro.'
    }
  };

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
    ocultarFixas: !!lerLocal('ocultarFixas', false),
    banco: { categoria: 'musicas', busca: '', parte: '', tempo: '', cifraFiltro: '', sel: '', rascunho: null, sujo: false, modo: 'slides', tomTeste: '' },
    cifrasOp: Object.assign({ tam: 'normal', colunas: 1, quebra: false, incluirSemCifra: false, indice: true, mostrarObs: true, soLetra: false }, lerLocal('cifrasOp', null) || {}),
    palcoOp: Object.assign({ fs: 16, colunas: 1, vel: 2, seguir: true }, lerLocal('palcoOp', null) || {}),
    importar: { arquivos: [] }
  };

  function ehCelular() {
    const uaMob = /Android|iPhone|iPod|Windows Phone|Mobile/i.test(navigator.userAgent || '');
    return window.innerWidth <= 768 || (uaMob && Math.min(window.innerWidth, window.innerHeight) <= 768);
  }
  function salvarPrefUsuario(chave, valor) {
    gravarLocal(chave, valor);
    if (Dados.modo === 'firebase' && Dados.usuario) {
      const prefsAtual = Object.assign({}, (Dados.perfil && Dados.perfil.prefs) || {});
      prefsAtual[chave] = valor;
      if (Dados.perfil) Dados.perfil.prefs = prefsAtual;
      Dados.atualizarUsuario(Dados.usuario.uid, { prefs: prefsAtual }).catch(function () {});
    }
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
  function encontrarSalaCadastrada(s) {
    const salas = salasTelao();
    if (!salas.length) return null;
    const bruto = String(s || '').trim().replace(/^\/+|\/+$/g, '');
    if (!bruto || bruto.toLowerCase() === 'principal') return salas[0];
    if (!/^[A-Za-z0-9_-]+$/.test(bruto)) return null;
    const low = bruto.toLowerCase();
    return salas.find(function (x) { return x.id.toLowerCase() === low; }) || null;
  }
  function nomeDaSala(id) {
    const ach = encontrarSalaCadastrada(id);
    return ach ? ach.nome : (salasTelao()[0] ? salasTelao()[0].nome : 'Igreja Matriz');
  }
  function resolverSalaId(s) {
    const ach = encontrarSalaCadastrada(s);
    return ach ? ach.id : salaPadraoId();
  }
  function nomeUsuarioAtual() {
    if (Dados.perfil && Dados.perfil.nome) return Dados.perfil.nome;
    if (Dados.usuario) return Dados.usuario.displayName || Dados.usuario.email || 'Músico';
    return '';
  }
  function papelUsuarioAtual() {
    if (Dados.perfil && Dados.perfil.ativo) return Dados.perfil.papel || 'musico';
    if (Dados.usuario) return 'pendente';
    return 'visitante';
  }
  function ehAdmin() {
    if (Dados.modo !== 'firebase') return true;
    return !!(Dados.perfil && Dados.perfil.ativo && Dados.perfil.papel === 'admin');
  }
  function ehCoordenador() {
    if (Dados.modo !== 'firebase') return true;
    return !!(Dados.perfil && Dados.perfil.ativo && (Dados.perfil.papel === 'coordenador' || Dados.perfil.papel === 'admin'));
  }
  function ehUsuarioAprovado() {
    if (Dados.modo !== 'firebase') return true;
    return !!(Dados.perfil && Dados.perfil.ativo && Dados.perfil.papel && Dados.perfil.papel !== 'pendente');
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
    return !Dados.missas.has(m.id);
  }
  function rotuloSemPermissao(acao) {
    if (Dados.usuario) return '⏳ Aguardando aprovação';
    return acao ? ('👤 Entre para ' + acao) : '👤 Entre para usar';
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
      const wrap = h('div', { class: 'auth-box' },
        h('div', { class: 'auth-card' },
          h('div', { class: 'linha-botoes' },
            h('strong', null, p.nome || u.displayName || 'Usuário'),
            h('span', { class: 'badge-papel ' + papel }, nomesPapel[papel] || papel)),
          h('span', { class: 'apagado' }, u.email || p.email || ''),
          papel === 'pendente'
            ? h('p', { class: 'nota' }, 'Sua conta foi criada! Peça a um Administrador para aprovar o seu acesso em Ajustes → Usuários.')
            : null),
        h('div', { class: 'linha-botoes fim' },
          ehAdmin() ? h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); irParaAjustes('usuarios'); } }, 'Gerenciar usuários') : null,
          h('button', { class: 'bt perigo', type: 'button', onclick: async function () {
            try { if (auth) await auth.signOut(); } catch (e) {}
            fecharJanela(); aviso('Você saiu da conta.'); mostrarAba();
          } }, 'Sair')));
      abrirJanela('Minha conta', wrap);
      return;
    }

    // Não logado: oferece Login com Google, E-mail/Senha ou Criar Conta
    let modoCadastro = false;
    const cont = h('div', { class: 'auth-box' });
    const desenharAuth = function () {
      limpa(cont);
      if (!auth) {
        cont.appendChild(h('p', null, 'O módulo de login ainda não carregou. Confira sua conexão com a internet e recarregue a página.'));
        cont.appendChild(h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt primario', type: 'button', onclick: function () { location.reload(); } }, 'Recarregar página')));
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
            erroEl.textContent = 'O navegador bloqueou a janela do Google. Libere pop-ups para este site ou entre usando E-mail e senha abaixo.';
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
            aviso('Conta criada! Aguarde a aprovação de um Administrador em Ajustes → Usuários.');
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

    };
    desenharAuth();
    abrirJanela('Entrar · Controle de Usuários', cont);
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

  function roteiro() {
    const base = (Dados.config && Array.isArray(Dados.config.roteiro) && Dados.config.roteiro.length) ? Dados.config.roteiro : C.roteiroPadrao();
    if (!base.some(function (p) { return p && p.k === 'avisos'; })) {
      const copia = base.slice();
      const itemAvisos = { k: 'avisos', nome: 'Avisos paroquiais', curto: 'Avisos', secao: 'finais', modo: 'texto', fixo: false, negrito: false, ativo: false, padrao: '' };
      const idxFinal = copia.findIndex(function (p) { return p && p.k === 'final'; });
      if (idxFinal >= 0) copia.splice(idxFinal, 0, itemAvisos);
      else copia.push(itemAvisos);
      return copia;
    }
    return base;
  }
  function estilo() { return Object.assign({ max: 48, maiusc: true, evitarQuebra: 0, pretoEntre: true, pretoNoFim: false, corNosSlides: true, exigirPareamento: true, transicaoSuave: true, msgEspera: paroquia().nome || 'Paróquia Sagrados Corações de Jesus e Maria' }, Dados.config && Dados.config.estilo); }
  const APP_VERSAO = 'v1.3.0';
  const PAROQUIA_PADRAO = {
    appNome: 'Slides da Missa',
    nome: 'Paróquia Sagrados Corações de Jesus e Maria',
    subtitulo: 'Arquidiocese de Curitiba/PR · Bairro Hugo Lange',
    site: 'https://musicospscjm.github.io/slides-missa/',
    temaPadrao: 'light',
    brasao: ''
  };
  let BRASAO_PADRAO_SRC = '';
  function paroquia() {
    return Object.assign({}, PAROQUIA_PADRAO, (Dados.config && Dados.config.paroquia) || {});
  }
  function siteOficialUrl() {
    const bruto = String(paroquia().site || PAROQUIA_PADRAO.site || '').trim();
    if (!bruto) return PAROQUIA_PADRAO.site;
    const comProto = /^https?:\/\//i.test(bruto) ? bruto : ('https://' + bruto);
    return comProto.replace(/\/+$/, '') + '/';
  }
  function siteOficialCurto() {
    return siteOficialUrl().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }
  function linkTelaoPrincipal() {
    return siteOficialUrl() + '#telao/' + salaPadraoId();
  }
  function linkDaMissa(id, seguir) {
    const mid = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
    const base = (location.origin && location.origin !== 'null' ? location.origin + location.pathname : location.href.split('#')[0]).split('?')[0];
    return base + '#missa/' + encodeURIComponent(mid) + (seguir ? '/seguir' : '');
  }
  function brasaoAtualSrc() {
    const pq = paroquia();
    if (pq.brasao && pq.brasao.indexOf('data:image/') === 0) return pq.brasao;
    const img = $('#brasao');
    return img ? (img.src || '') : '';
  }
  function temaEfetivo() {
    const loc = lerLocal('tema', '');
    if (loc === 'light' || loc === 'dark') return loc;
    const pad = paroquia().temaPadrao || 'light';
    if (pad === 'auto') {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }
    return pad === 'dark' ? 'dark' : 'light';
  }
  function aplicarTema() {
    const t = temaEfetivo();
    document.documentElement.setAttribute('data-theme', t);
  }
  function alternarTema() {
    const atual = temaEfetivo();
    const novo = atual === 'dark' ? 'light' : 'dark';
    gravarLocal('tema', novo);
    aplicarTema();
    desenharAbas();
  }
  function aplicarIdentidade() {
    const pq = paroquia();
    const imgBr = $('#brasao');
    let srcBrasao = '';
    if (imgBr) {
      if (!BRASAO_PADRAO_SRC) BRASAO_PADRAO_SRC = imgBr.src;
      srcBrasao = (pq.brasao && pq.brasao.indexOf('data:image/') === 0) ? pq.brasao : BRASAO_PADRAO_SRC;
      if (srcBrasao && imgBr.src !== srcBrasao) imgBr.src = srcBrasao;
      imgBr.alt = 'Brasão — ' + (pq.nome || PAROQUIA_PADRAO.nome);
    }
    if (srcBrasao) {
      document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(function (lk) {
        if (lk.getAttribute('href') !== srcBrasao) lk.setAttribute('href', srcBrasao);
      });
    }
    const elTit = $('.marca-txt strong');
    if (elTit) elTit.textContent = pq.appNome || PAROQUIA_PADRAO.appNome;
    const elVer = $('#app-ver');
    if (elVer) { elVer.textContent = APP_VERSAO; elVer.title = (pq.appNome || PAROQUIA_PADRAO.appNome) + ' · ' + APP_VERSAO; }
    const elPar = $('.marca-txt .paroquia');
    if (elPar) {
      limpa(elPar);
      elPar.appendChild(h('i', { class: 'cruz', 'aria-hidden': 'true' }));
      elPar.appendChild(document.createTextNode(pq.nome || PAROQUIA_PADRAO.nome));
      elPar.appendChild(h('i', { class: 'cruz', 'aria-hidden': 'true' }));
    }
    document.title = pq.appNome || PAROQUIA_PADRAO.appNome;
    aplicarTema();
  }
  function redimensionarBrasao(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Não foi possível ler a imagem.')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('Arquivo de imagem inválido.')); };
        img.onload = function () {
          const max = 256;
          const esc = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(32, Math.round((img.width || max) * esc));
          const hPx = Math.max(32, Math.round((img.height || max) * esc));
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = hPx;
          const ctx = cv.getContext('2d');
          ctx.clearRect(0, 0, w, hPx);
          ctx.drawImage(img, 0, 0, w, hPx);
          let out = '';
          try { out = cv.toDataURL('image/webp', 0.86); } catch (e) {}
          if (!out || out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/png');
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  // cores litúrgicas de alto contraste otimizadas para projeção em fundo preto
  const COR_SLIDE = { verde: '7CF5A8', roxo: 'DFB8FF', branco: 'FFE066', vermelho: 'FF948A', rosa: 'FFB6D9' };
  function estiloDaMissa() { return Object.assign({}, estilo(), { tituloDestaque: !!corDestaque() }); }   // o título da missa também vai na cor litúrgica
  function corDestaque() { return estilo().corNosSlides ? (COR_SLIDE[(S.missa && S.missa.cor) || 'verde'] || '') : ''; }
  function roteiroDaMissa(m) {
    const base = roteiro().map(function (p) { return p; });
    const extras = (m && Array.isArray(m.extras)) ? m.extras : [];
    if (!extras.length) return base;
    const out = base.slice();
    const ultimoApos = {};
    extras.forEach(function (ex) {
      if (!ex || !ex.k) return;
      const tipo = ex.tipoExtra === 'fixa' ? 'fixa' : 'musica';
      const item = {
        k: String(ex.k),
        nome: String(ex.nome || (tipo === 'fixa' ? 'Parte fixa adicional' : 'Música adicional')),
        curto: String(ex.curto || ex.nome || (tipo === 'fixa' ? 'Fixa' : 'Extra')).slice(0, 22),
        secao: String(ex.secao || ''),
        modo: ex.modo === 'texto' ? 'texto' : 'item',
        fixo: tipo === 'fixa',
        negrito: false,
        ativo: true,
        padrao: '',
        extra: true,
        tipoExtra: tipo,
        apos: String(ex.apos || '')
      };
      const anc = item.apos;
      if (anc === '__inicio__') {
        const refUlt = ultimoApos['__inicio__'];
        const idxUlt = refUlt ? out.findIndex(function (x) { return x.k === refUlt; }) : -1;
        const pos = idxUlt >= 0 ? (idxUlt + 1) : 0;
        if (!item.secao && out[pos]) item.secao = out[pos].secao;
        out.splice(pos, 0, item);
        ultimoApos['__inicio__'] = item.k;
        return;
      }
      const refK = ultimoApos[anc] || anc;
      const idx = refK ? out.findIndex(function (x) { return x.k === refK; }) : -1;
      if (idx >= 0) {
        if (!item.secao) item.secao = out[idx].secao || '';
        out.splice(idx + 1, 0, item);
        if (anc) ultimoApos[anc] = item.k;
      } else {
        if (!item.secao && out.length) item.secao = out[out.length - 1].secao || 'finais';
        out.push(item);
      }
    });
    return out;
  }
  function parteDoRoteiro(k, m) {
    const lista = m ? roteiroDaMissa(m) : (S.missa ? roteiroDaMissa(S.missa) : roteiro());
    return lista.filter(function (p) { return p.k === k; })[0] || roteiro().filter(function (p) { return p.k === k; })[0] || null;
  }
  function nomeDaParte(k) { const p = parteDoRoteiro(k); return p ? p.nome : (k === 'outro' ? 'Outros' : k); }
  function itensDaParte(k) {
    const r = []; Dados.itens.forEach(function (it) { if (it.parte === k) r.push(it); });
    return r.sort(function (a, b) { return compara(a.titulo || '', b.titulo || ''); });
  }
  const PARTES_FIXAS_SEM_CIFRA = {
    oracao_inicial: 1, creio: 1, dizimista: 1, prefacio: 1,
    oracao_eucaristica: 1, rito_comunhao: 1, nao_sou_digno: 1,
    comunhao_espiritual: 1, consagracao: 1
  };
  function normalizarLinkMidia(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^(?:www\.|youtu\.be\/|youtube\.com\/|open\.spotify\.com\/)/i.test(s)) return 'https://' + s;
    return '';
  }
  function ehParteMelodia(k) { return k === 'salmo' || k === 'aclamacao'; }
  function ehParteFixaSemCifra(k, m) {
    if (PARTES_FIXAS_SEM_CIFRA[k]) return true;
    const p = parteDoRoteiro(k, m);
    if (!p) return false;
    if (p.extra) return p.tipoExtra === 'fixa';
    if (!p.fixo || k === 'palavra' || ehParteMelodia(k)) return false;
    return !itensDaParte(k).some(function (it) { return it.cifra && it.cifra.trim(); });
  }
  function categoriaDaParte(k) {
    if (ehParteMelodia(k)) return 'melodias';
    if (ehParteFixaSemCifra(k)) return 'fixas';
    return 'musicas';
  }
  function diasDesdeUso(isoUso, isoRef) {
    if (!isoUso) return 9999;
    const d1 = new Date(isoUso + 'T12:00:00');
    const d2 = new Date((isoRef || hojeISO()) + 'T12:00:00');
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 9999;
    return Math.round((d2.getTime() - d1.getTime()) / 86400000);
  }
  function textoRecenteBadge(infoUso, isoRef) {
    const isoUltimo = (infoUso && typeof infoUso === 'object') ? infoUso.ultimo : infoUso;
    const isoProx = (infoUso && typeof infoUso === 'object') ? infoUso.proximo : '';
    const badges = [];
    if (isoUltimo) {
      const d = diasDesdeUso(isoUltimo, isoRef);
      if (d >= 0 && d <= 14) {
        const rot = d === 0 ? 'usada hoje' : (d === 1 ? 'usada ontem' : ('há ' + d + 'd'));
        badges.push(h('span', { class: 'etiqueta recente', title: 'Usada recentemente em ' + dataBR(isoUltimo) }, '⏱ ' + rot));
      }
    }
    if (isoProx) {
      badges.push(h('span', { class: 'etiqueta prog', title: 'Programada para a missa de ' + dataBR(isoProx) }, '📅 ' + dataCurta(isoProx)));
    }
    if (!badges.length) return null;
    return badges.length === 1 ? badges[0] : h('span', { class: 'uso-badges' }, badges);
  }
  function textoUsoResumo(infoUso) {
    if (!infoUso) return '';
    if (typeof infoUso === 'string') return infoUso ? (' · usada em ' + dataCurta(infoUso)) : '';
    const partes = [];
    if (infoUso.ultimo) partes.push('usada em ' + dataCurta(infoUso.ultimo));
    if (infoUso.proximo) partes.push('programada para ' + dataCurta(infoUso.proximo));
    return partes.length ? (' · ' + partes.join(' · ')) : '';
  }
  function formatarTextoLiturgia(txt, parteK) {
    const limpo = String(txt || '').replace(/\r\n?/g, '\n').trim();
    if (!limpo) return '';
    const linhasBrutas = limpo.split('\n');
    const saida = [];
    let bloco = [];
    const descarregar = function () {
      if (!bloco.length) return;
      saida.push(bloco.join('\n'));
      bloco = [];
    };
    linhasBrutas.forEach(function (raw, idx) {
      let l = raw.replace(/\s+/g, ' ').trim();
      if (!l) { descarregar(); return; }
      if (/^(?:salmo responsorial|aclama[çc][ãa]o ao evangelho|evangelho)\b/i.test(l) && l.length < 48) return;
      if (/^\(?\s*(?:sl|cf\.|jo|mt|mc|lc|at|rm|1?cor|2?cor|gl|ef|fl|cl|1?ts|2?ts|1?tm|2?tm|hb|tg|1?pd|2?pd|1?jo|ap)\s*\d/i.test(l) && l.length < 44) return;
      const ehRefrao = /^(?:R\.|Refr[ãa]o:|—|-)\s*/i.test(l) || (idx === 0 && parteK === 'salmo' && !/^\d+[\.\-\)]/.test(l));
      l = l.replace(/^(?:R\.|Refr[ãa]o:|V\.|Vers[íi]culo:|—|-)\s*/i, '').trim();
      l = l.replace(/^\d+[\.\-\)]\s*/, '').trim();
      if (!l) return;
      if (ehRefrao) {
        descarregar();
        saida.push(l[0] === '*' ? l : ('*' + l));
      } else {
        bloco.push(l);
      }
    });
    descarregar();
    if (parteK === 'aclamacao' && saida.length > 1) {
      const semAleluiaDup = saida.filter(function (bl) {
        const norm = C.normalizar(C.textoPuro(bl));
        return !(norm && /^(?:ALELUIA|LOUVOR E GLORIA|GLORIA E LOUVOR|HONRA GLORIA)/.test(norm) && norm.length < 72);
      });
      if (semAleluiaDup.length) return semAleluiaDup.join('\n\n');
    }
    return saida.join('\n\n');
  }
  function novaMissa() {
    return {
      id: novoId('m'), titulo: '', ministerio: '', data: hojeISO(), cor: 'verde', tempo: '',
      ativos: {}, escolhas: {}, tons: {}, extras: [], temPin: false, criado: Date.now(),
      criadoPor: Dados.usuario ? Dados.usuario.uid : '',
      criadoPorNome: nomeUsuarioAtual() || ''
    };
  }
  /** última data em que cada item foi usado (fora a missa aberta) */
  function parteEstaAtivaNaMissa(m, k) {
    if (m && m.ativos && (k in m.ativos)) return !!m.ativos[k];
    const pPadrao = parteDoRoteiro(k);
    return pPadrao ? pPadrao.ativo !== false : true;
  }
  function usoDetalhadoDosItens(isoRef) {
    const ref = isoRef || hojeISO();
    const mapa = new Map();
    const registrar = function (id, dt) {
      if (!id || !dt) return;
      let reg = mapa.get(id);
      if (!reg) { reg = { ultimo: '', proximo: '' }; mapa.set(id, reg); }
      if (dt <= ref) {
        if (!reg.ultimo || dt > reg.ultimo) reg.ultimo = dt;
      } else {
        if (!reg.proximo || dt < reg.proximo) reg.proximo = dt;
      }
    };
    Dados.missas.forEach(function (m) {
      if (S.missa && m.id === S.missa.id) return;
      const dt = m.data || '';
      if (!dt) return;
      const e = m.escolhas || {};
      Object.keys(e).forEach(function (k) {
        if (!parteEstaAtivaNaMissa(m, k)) return;
        const esc = e[k];
        if (!esc) return;
        if (esc.m === 'item' && esc.id) registrar(esc.id, dt);
        else if (esc.m === 'texto' && esc.melodiaId) registrar(esc.melodiaId, dt);
      });
    });
    return mapa;
  }
  function usoDosItens(isoRef) {
    const det = usoDetalhadoDosItens(isoRef);
    const uso = new Map();
    det.forEach(function (v, k) {
      const dt = v.ultimo || v.proximo;
      if (dt) uso.set(k, dt);
    });
    return uso;
  }
  /** o que entra em cada parte desta missa */
  function resolver(p, m, uso) {
    const ativo = (m.ativos && p.k in m.ativos) ? !!m.ativos[p.k] : p.ativo !== false;
    const e = m.escolhas && m.escolhas[p.k];
    if (e && e.m === 'texto') return { ativo: ativo, tipo: 'texto', texto: e.t || '', cifra: e.c || '', tom: e.tom || '', melodiaId: e.melodiaId || '', estrofes: e.estrofes || '' };
    if (e && e.m === 'item') {
      const it = Dados.itens.get(e.id);
      return it ? { ativo: ativo, tipo: 'item', item: it, texto: it.texto || '' } : { ativo: ativo, tipo: 'vazio', texto: '', sumiu: true };
    }
    if (e && e.m === 'nada') return { ativo: ativo, tipo: 'vazio', texto: '' };
    if (p.modo === 'texto') return { ativo: ativo, tipo: 'texto', texto: '', cifra: '', tom: '', melodiaId: '', estrofes: '' };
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
  function ehBlocoRefraoAclamacao(bloco) {
    const norm = C.normalizar(C.textoPuro(bloco || ''));
    if (!norm) return false;
    return norm.indexOf('ALELUIA') >= 0 || norm.indexOf('LOUVOR E GLORIA') >= 0 || norm.indexOf('GLORIA E LOUVOR') >= 0 || norm.indexOf('HONRA GLORIA') >= 0;
  }
  function formatarRefraoNegrito(txt) {
    return String(txt || '').replace(/\r\n?/g, '\n').trim().split('\n').map(function (l) {
      const t = l.trim();
      if (!t) return '';
      if (/^[\*#><_]/.test(t) || t === '---') return t;
      return '*' + t;
    }).join('\n');
  }
  function itemMelodiaAclamacaoEfetivo(p, m, r) {
    if (r && r.melodiaId) {
      const escolhido = Dados.itens.get(r.melodiaId);
      if (escolhido) return escolhido;
    }
    if (p && p.padrao) {
      const pad = Dados.itens.get(p.padrao);
      if (pad) {
        const ehQuar = missaSemAleluia(m);
        const normPad = C.normalizar((pad.titulo || '') + ' ' + C.textoPuro(pad.texto || '') + ' ' + (pad.cifra || ''));
        if (!(ehQuar && normPad.indexOf('ALELUIA') >= 0)) return pad;
      }
    }
    return null;
  }
  function extrairRefraoAclamacao(p, m, r) {
    const mel = itemMelodiaAclamacaoEfetivo(p, m, r);
    const reTagEst = /\{\{(?:ESTROFES|ESTROFE|VERSICULO|VERSÍCULO|LETRA)\}\}/i;
    if (mel) {
      const txtMel = String(mel.texto || '').replace(/\r\n?/g, '\n').trim();
      if (txtMel) {
        if (reTagEst.test(txtMel)) return { template: txtMel, refrao: '', mel: mel, origem: 'melodia' };
        const blocos = txtMel.split(/\n\s*\n/).map(function (b) { return b.trim(); }).filter(Boolean);
        const blRef = blocos.find(ehBlocoRefraoAclamacao) || blocos[0] || '';
        if (blRef) return { template: '', refrao: formatarRefraoNegrito(C.limparHifensLetra(blRef)), mel: mel, origem: 'melodia' };
      }
      if (mel.cifra && mel.cifra.trim()) {
        const letraCif = C.limparHifensLetra(C.extrairLetraDaCifra(mel.cifra)).trim();
        if (letraCif) {
          const blocosC = letraCif.split(/\n\s*\n/).map(function (b) { return b.trim(); }).filter(Boolean);
          const blRefC = blocosC.find(ehBlocoRefraoAclamacao) || blocosC[0] || '';
          if (blRefC) return { template: '', refrao: formatarRefraoNegrito(blRefC), mel: mel, origem: 'melodia' };
        }
      }
    }
    const padraoTxt = missaSemAleluia(m)
      ? '*Louvor e glória a ti, Senhor, Cristo, Palavra de Deus!'
      : '*Aleluia, aleluia, aleluia!';
    return { template: '', refrao: padraoTxt, mel: mel, origem: 'padrao' };
  }
  /** Texto efetivo que vai para os slides (na Aclamação puxa o Aleluia antes e depois da estrofe do dia!) */
  function textoSlidesDaParte(p, m, r) {
    if (!r || !r.ativo) return '';
    const bruto = String(r.texto || '').replace(/\r\n?/g, '\n').trim();
    if (!p || p.k !== 'aclamacao' || r.tipo !== 'texto') return r.texto || '';
    const infoRef = extrairRefraoAclamacao(p, m, r);
    const reTagEst = /\{\{(?:ESTROFES|ESTROFE|VERSICULO|VERSÍCULO|LETRA)\}\}/gi;
    if (!bruto) {
      if (r.melodiaId && infoRef.mel) {
        if (infoRef.template) return infoRef.template.replace(reTagEst, '').replace(/\n{3,}/g, '\n\n').trim();
        return infoRef.refrao || '';
      }
      return '';
    }
    if (infoRef.template) {
      return infoRef.template.replace(reTagEst, bruto);
    }
    if (!infoRef.refrao) return bruto;
    const blocosBruto = bruto.split(/\n\s*\n/).map(function (b) { return b.trim(); }).filter(Boolean);
    const primBloco = blocosBruto[0] || '';
    const normPrim = C.normalizar(C.textoPuro(primBloco));
    const normRefPrim = C.normalizar(C.textoPuro(infoRef.refrao).split('\n')[0] || '');
    const primEhRefrao = !!(normPrim && normPrim.length < 85 && (
      /^(?:ALELUIA|LOUVOR E GLORIA|GLORIA E LOUVOR|HONRA GLORIA)/.test(normPrim)
      || (normRefPrim.length >= 6 && normPrim.indexOf(normRefPrim) >= 0)
    ));
    if (primEhRefrao) return bruto;
    return infoRef.refrao + '\n\n' + bruto + '\n\n' + infoRef.refrao;
  }

  function partesDaMissa(m) {
    const uso = usoDosItens(), out = [];
    roteiroDaMissa(m).forEach(function (p) {
      const r = resolver(p, m, uso);
      const txtSlide = textoSlidesDaParte(p, m, r);
      if (!r.ativo || !String(txtSlide).trim()) return;
      const marcado = /(^|\n)\s*\*/.test(txtSlide);          // em textos do dia, sem nenhum * tudo sai em negrito
      out.push({ k: p.k, nome: p.nome, curto: p.curto || p.nome, texto: txtSlide, tudoNegrito: r.tipo === 'texto' && !!p.negrito && !marcado });
    });
    return out;
  }
  function missaVazia(m) { return !String(m.titulo || '').trim() && !Object.keys(m.escolhas || {}).length && !Object.keys(m.ativos || {}).length && !(m.extras && m.extras.length); }

  const estadoSalvo = { texto: '' };
  function marcaSalvo(t) { estadoSalvo.texto = t; const el = $('#m-salvo'); if (el) el.textContent = t; }
  // Um rascunho por missa, com o dono (uid): { idDaMissa: { id, uid, missa, salvoLocalEm } }
  function uidRascunho() { return Dados.usuario ? Dados.usuario.uid : ''; }
  function lerRascunhosMissa() {
    const todos = lerLocal('rascunhos_missa', null) || {};
    const antigo = lerLocal('rascunho_missa', null);            // formato da versão anterior: converte uma vez
    if (antigo && antigo.id && antigo.missa) {
      if (!todos[antigo.id]) {
        todos[antigo.id] = { id: antigo.id, uid: antigo.missa.criadoPor || '', missa: antigo.missa, salvoLocalEm: antigo.salvoLocalEm || Date.now() };
      }
      if (gravarLocal('rascunhos_missa', todos)) { try { localStorage.removeItem(CHAVE + 'rascunho_missa'); } catch (e) { /* ok */ } }
    }
    return todos;
  }
  function guardarRascunhoLocalMissa(m) {
    if (!m || !m.id) return;
    const todos = lerRascunhosMissa();
    todos[m.id] = { id: m.id, uid: uidRascunho(), missa: JSON.parse(JSON.stringify(m)), salvoLocalEm: Date.now() };
    gravarLocal('rascunhos_missa', todos);
  }
  /** rascunho desta missa, só se for da pessoa que está logada agora */
  function lerRascunhoLocalMissa(id) {
    const r = lerRascunhosMissa()[id];
    return (r && r.missa && r.uid === uidRascunho()) ? r : null;
  }
  function limparRascunhoLocalMissa(id) {
    if (!id) return;
    const todos = lerRascunhosMissa();
    if (!todos[id]) return;
    delete todos[id];
    gravarLocal('rascunhos_missa', todos);
  }
  let _enviandoRascunhos = false;
  /** envia os rascunhos das missas que NÃO estão abertas na tela (a aberta é salva por salvarMissaDepois) */
  async function enviarRascunhosPendentes() {
    if (_enviandoRascunhos || !ehUsuarioAprovado()) return;
    _enviandoRascunhos = true;
    try {
      const todos = lerRascunhosMissa();
      for (const id of Object.keys(todos)) {
        const r = todos[id];
        if (!r || !r.missa || r.uid !== uidRascunho()) continue;
        if (S.missa && S.missa.id === id) continue;
        if (!podeEditarMissa(r.missa)) continue;
        try {
          await Dados.salvarMissa(r.missa);
          const agora = lerRascunhosMissa()[id];
          if (agora && agora.salvoLocalEm === r.salvoLocalEm) limparRascunhoLocalMissa(id);
          aviso('Edição pendente enviada: ' + (r.missa.titulo || 'missa sem título') + '.');
        } catch (e) {
          if (e && e.code === 'CONFLITO_VERSAO') {
            aviso('"' + (r.missa.titulo || 'Uma missa') + '" foi alterada em outro aparelho. Abra essa missa para escolher qual versão manter.', 'erro');
          } else { break; }                                     // sem conexão: tenta de novo depois
        }
      }
    } finally { _enviandoRascunhos = false; }
  }
  let _avisouRascunhoSemLogin = false;
  /** chamada quando o login é conhecido: recupera o rascunho da missa aberta e envia os demais */
  function recuperarRascunhos() {
    if (Dados.modo !== 'firebase' || !Dados.authPronto) return;
    if (!Dados.usuario) {
      if (!_avisouRascunhoSemLogin && Object.keys(lerRascunhosMissa()).length) {
        _avisouRascunhoSemLogin = true;
        aviso('Há uma edição de missa ainda não enviada neste aparelho. Entre na sua conta para enviar.');
      }
      return;
    }
    if (!ehUsuarioAprovado()) return;
    const r = (S.missa && !S.missaSuja) ? lerRascunhoLocalMissa(S.missa.id) : null;
    if (r && podeEditarMissa(r.missa)) {
      S.missa = JSON.parse(JSON.stringify(r.missa));
      S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {}; S.missa.extras = Array.isArray(S.missa.extras) ? S.missa.extras : [];
      S.missaSuja = true; S.mudancas++;
      aplicarCor();
      if (S.aba === 'montar') mostrarAba();
      marcaSalvo('Edição recuperada · salvando…');
      salvarMissaDepois();
    }
    enviarRascunhosPendentes();
  }
  const salvarMissaDepois = adia(async function () {
    if (!S.missa || !S.missaSuja || !podeEditarMissa(S.missa)) return;
    if (missaVazia(S.missa) && !Dados.missas.has(S.missa.id)) {
      S.missaSuja = false;
      limparRascunhoLocalMissa(S.missa.id);
      return;
    }
    const copia = JSON.parse(JSON.stringify(S.missa));
    const versao = S.mudancas;
    guardarRascunhoLocalMissa(copia);
    try {
      const salva = await Dados.salvarMissa(copia);
      if (!S.missa || S.missa.id !== copia.id) {               // a pessoa já abriu outra missa: não mexe nela
        limparRascunhoLocalMissa(copia.id);
        return;
      }
      S.missa.atualizado = (salva && salva.atualizado) || Date.now();
      if (S.mudancas === versao) {
        S.missaSuja = false;
        limparRascunhoLocalMissa(copia.id);
      } else {
        guardarRascunhoLocalMissa(S.missa);
        salvarMissaDepois();
      }
      try { localStorage.setItem(CHAVE + 'aberta', S.missa.id); } catch (e) { /* sem lembrança neste navegador */ }
      marcaSalvo('Salva às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch (e) {
      if (e && e.code === 'CONFLITO_VERSAO') {
        marcaSalvo('Conflito de versão');
        await Dados.sincronizar(true);
        const rem = Dados.missas.get(copia.id);
        abrirJanela('Esta missa foi alterada em outro aparelho', h('div', { class: 'confirma' },
          h('p', null, 'Enquanto você editava, alguém salvou uma versão mais recente desta mesma missa. O que você prefere fazer?'),
          h('div', { class: 'linha-botoes fim' },
            h('button', { class: 'bt', type: 'button', onclick: function () {
              fecharJanela();
              limparRascunhoLocalMissa(copia.id);
              if (S.missa && S.missa.id === copia.id) S.missaSuja = false;
              if (rem) abrirMissa(rem);
            } }, 'Carregar versão mais nova'),
            h('button', { class: 'bt primario', type: 'button', onclick: async function () {
              fecharJanela();
              try {
                const s2 = await Dados.salvarMissa(copia, { forcar: true });
                const aindaAberta = !!(S.missa && S.missa.id === copia.id);
                if (aindaAberta) S.missa.atualizado = (s2 && s2.atualizado) || Date.now();
                if (!aindaAberta) {
                  limparRascunhoLocalMissa(copia.id);
                } else if (S.mudancas === versao) {
                  S.missaSuja = false;
                  limparRascunhoLocalMissa(copia.id);
                } else {
                  guardarRascunhoLocalMissa(S.missa);
                  salvarMissaDepois();
                }
                marcaSalvo('Salva às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
                aviso('Sua versão foi salva.');
              } catch (e2) { aviso(mensagemErro(e2), 'erro'); }
            } }, 'Manter a minha versão'))));
        return;
      }
      marcaSalvo((typeof navigator !== 'undefined' && navigator.onLine === false) ? 'Salva neste aparelho (sem internet)' : 'Rascunho local · tentando novamente');
      aviso(mensagemErro(e) + ' Suas alterações continuam guardadas neste aparelho e serão enviadas quando a conexão voltar.', 'erro');
    }
  }, 1400);
  function missaMudou() {
    if (!podeEditarMissa(S.missa)) { marcaSalvo('Visualização (não altera a original)'); return; }
    S.missaSuja = true; S.mudancas++;
    guardarRascunhoLocalMissa(S.missa);
    marcaSalvo('Salvando…'); salvarMissaDepois();
  }

  /* ───────────── Imagem 16:9 nos slides (Avisos e Banco) ───────────── */
  function comprimirImagemSlide(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Não foi possível ler a imagem.')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('Arquivo de imagem inválido.')); };
        img.onload = function () {
          const maxW = 1280, maxH = 720;
          const nw = img.width || 1280, nh = img.height || 720;
          const esc = Math.min(1, maxW / nw, maxH / nh);
          const cw = Math.max(64, Math.round(nw * esc));
          const ch = Math.max(64, Math.round(nh * esc));
          const cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          let dataUrl = '';
          let q = 0.84;
          while (q >= 0.42) {
            dataUrl = cv.toDataURL('image/jpeg', q);
            if (dataUrl.length < 220000) break;
            q -= 0.12;
          }
          const b64 = dataUrl.split(',')[1] || '';
          if (!b64) { reject(new Error('Falha ao comprimir imagem.')); return; }
          const sldW = 13.333, sldH = 7.5;
          const ratio = cw / ch;
          let w = sldW, hPol = sldW / ratio;
          if (hPol > sldH) { hPol = sldH; w = sldH * ratio; }
          const x = (sldW - w) / 2, y = (sldH - hPol) / 2;
          resolve({ ext: 'jpeg', b64: b64, x: x, y: y, w: w, h: hPol });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function escolherESalvarImagemSlide(aoInserir) {
    const inp = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'oculto', onchange: async function (e) {
      const f = e.target.files && e.target.files[0];
      inp.remove();
      if (!f) return;
      try {
        aviso('Otimizando imagem para o telão…');
        const res = await comprimirImagemSlide(f);
        const id = novoId('img');
        await Dados.salvarImagem(id, { ext: res.ext, b64: res.b64 });
        const fmt = function (n) { return (+n).toFixed(3).replace(/\.?0+$/, ''); };
        const tag = '[img:' + id + ' ' + [res.x, res.y, res.w, res.h].map(fmt).join(' ') + ']';
        aoInserir(tag);
        aviso('Imagem inserida no slide (funciona no Telão e no .pptx)!');
      } catch (err) {
        aviso((err && err.message) || 'Não foi possível inserir a imagem.', 'erro');
      }
    } });
    document.body.appendChild(inp);
    inp.click();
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
          d.branco ? 'slide preto' : (d.pt + ' pt' + (d.estourou ? ' · ⚠️ Este slide tem texto demais: divida em dois slides' : (d.pt < 36 ? ' · texto longo: vale dividir' : ''))))));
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
      const mel = (p.k === 'aclamacao') ? itemMelodiaAclamacaoEfetivo(p, m, r) : (r.melodiaId ? Dados.itens.get(r.melodiaId) : null);
      const prim = C.textoPuro(r.texto).split('\n').filter(Boolean)[0] || '';
      const tit = prim ? (prim.length > 64 ? prim.slice(0, 61).replace(/\s+\S*$/, '') + '…' : prim) : p.nome;
      const textoDia = C.textoPuro(r.texto).trim();
      const estrofesDia = String(r.estrofes || '').replace(/\r\n?/g, '\n').trim();
      if (mel && mel.cifra && mel.cifra.trim()) {
        let cifCombinada = mel.cifra;
        const reRefrao = /\{\{(?:REFRAO|REFRÃO)\}\}/gi;
        const reEstrofes = /\{\{(?:ESTROFES|ESTROFE|VERSICULO|VERSÍCULO|LETRA)\}\}/gi;
        const temTagRefrao = reRefrao.test(cifCombinada);
        const temTagEstrofes = reEstrofes.test(cifCombinada);
        if (temTagRefrao || temTagEstrofes) {
          if (temTagRefrao && textoDia) cifCombinada = cifCombinada.replace(reRefrao, textoDia);
          if (temTagEstrofes && (estrofesDia || textoDia)) cifCombinada = cifCombinada.replace(reEstrofes, estrofesDia || textoDia);
          if (!temTagRefrao && textoDia && estrofesDia) {
            cifCombinada = '[' + (p.k === 'salmo' ? 'Refrão do dia' : 'Texto do dia') + ']\n' + textoDia + '\n\n' + cifCombinada;
          }
          if (!temTagEstrofes && estrofesDia) {
            cifCombinada = cifCombinada + '\n\n[Estrofes do dia]\n' + estrofesDia;
          }
        } else if (p.k === 'aclamacao' && textoDia) {
          const blocosCif = C.limparTextoCifra(mel.cifra).split(/\n\s*\n/).map(function (bl) { return bl.trim(); }).filter(Boolean);
          const idxRef = blocosCif.findIndex(function (bl) { return ehBlocoRefraoAclamacao(bl); });
          const blocoRefrao = blocosCif[idxRef >= 0 ? idxRef : 0] || C.limparTextoCifra(mel.cifra).trim();
          const blocoEstBase = blocosCif.find(function (bl, i) { return i !== (idxRef >= 0 ? idxRef : 0); }) || '';
          const acordesEst = [];
          if (blocoEstBase) {
            blocoEstBase.split('\n').forEach(function (l) {
              const a = C.analisarLinhaCifra(l);
              if (a.tipo === 'cifra') acordesEst.push(l);
              else if (a.tipo === 'cifra_pref') acordesEst.push(a.corpo);
            });
          }
          const primEstNorm = C.normalizar((textoDia.split(/\n\s*\n/)[0] || '').trim());
          const jaTemRef = !!(primEstNorm && primEstNorm.length < 85 && /^(?:ALELUIA|LOUVOR E GLORIA|GLORIA E LOUVOR|HONRA GLORIA)/.test(primEstNorm));
          const estLinhas = textoDia.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
          let estCifrada = '';
          if (acordesEst.length && estLinhas.length) {
            const outE = ['[Estrofe do dia]'];
            for (let i = 0; i < estLinhas.length; i++) {
              outE.push(acordesEst[i % acordesEst.length]);
              outE.push(estLinhas[i]);
            }
            estCifrada = outE.join('\n');
          } else {
            estCifrada = '[Estrofe do dia]\n' + textoDia;
          }
          cifCombinada = jaTemRef
            ? (blocoRefrao + '\n\n' + estCifrada)
            : (blocoRefrao + '\n\n' + estCifrada + '\n\n' + blocoRefrao);
        } else if (textoDia || estrofesDia) {
          const blocosBase = C.limparTextoCifra(mel.cifra).split(/\n\s*\n/).map(function (bl) {
            const acs = [];
            bl.split('\n').forEach(function (l) {
              const a = C.analisarLinhaCifra(l);
              if (a.tipo === 'cifra') acs.push(l);
              else if (a.tipo === 'cifra_pref') acs.push(a.corpo);
            });
            return acs;
          }).filter(function (acs) { return acs.length > 0; });

          if (blocosBase.length) {
            const acordesRefrao = blocosBase[0];
            const acordesEstrofe = blocosBase.length > 1 ? blocosBase[1] : blocosBase[0];
            const aplicarPadrao = function (linhasLetra, padrao) {
              const res = [];
              const n = linhasLetra.length;
              for (let i = 0; i < n; i++) {
                res.push(padrao[i % padrao.length]);
                res.push(linhasLetra[i]);
              }
              return res.join('\n');
            };
            const partesOut = [];
            let blocoRefCifrado = '';
            let refNormPrim = '';
            if (textoDia) {
              const blocosRef = textoDia.split(/\n\s*\n/).map(function (b) {
                return b.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
              }).filter(function (ls) { return ls.length > 0; });
              if (blocosRef.length && blocosRef[0].length) {
                refNormPrim = C.normalizar(blocosRef[0][0]);
              }
              const refCifPartes = [];
              blocosRef.forEach(function (ls, idx) {
                const cab = idx === 0 ? ('[' + (p.k === 'salmo' ? 'Refrão' : 'Aclamação') + ']\n') : '';
                const bl = cab + aplicarPadrao(ls, acordesRefrao);
                partesOut.push(bl);
                refCifPartes.push(bl);
              });
              blocoRefCifrado = refCifPartes.join('\n\n');
            }
            if (estrofesDia) {
              const estNorm = C.normalizar(estrofesDia);
              const jaRepeteRefrao = !!(refNormPrim && refNormPrim.length >= 6 && estNorm.indexOf(refNormPrim) >= 0);
              const deveIntercalar = p.k === 'salmo' && !!blocoRefCifrado && !jaRepeteRefrao;
              const blocosEst = estrofesDia.split(/\n\s*\n/).map(function (b) {
                return b.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
              }).filter(function (ls) { return ls.length > 0; });
              blocosEst.forEach(function (ls) {
                partesOut.push(aplicarPadrao(ls, acordesEstrofe));
                if (deveIntercalar) partesOut.push(blocoRefCifrado);
              });
            }
            cifCombinada = partesOut.join('\n\n');
          } else {
            if (textoDia) cifCombinada = '[' + (p.k === 'salmo' ? 'Refrão do dia' : 'Estrofe do dia') + ']\n' + textoDia + '\n\n' + cifCombinada;
            if (estrofesDia) cifCombinada = cifCombinada + '\n\n[Estrofes do dia]\n' + estrofesDia;
          }
        }
        return {
          cifra: cifCombinada,
          tomOrig: tomOriginalDoItem(mel),
          titulo: mel.titulo ? (tit !== p.nome ? (mel.titulo + ' · ' + tit) : mel.titulo) : tit,
          origem: 'melodia',
          item: mel
        };
      }
      let cif = r.cifra || '';
      if (cif.trim() && estrofesDia) {
        cif = cif + '\n\n[Estrofes do dia]\n' + estrofesDia;
      }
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
      else if (eAtual && eAtual.melodiaId) { novo.melodiaId = eAtual.melodiaId; }
      if (eAtual && eAtual.estrofes) { novo.estrofes = eAtual.estrofes; }
      m.escolhas[p.k] = novo;
      m.ativos = m.ativos || {}; m.ativos[p.k] = true;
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
      h('div', { class: 'campo' }, h('span', null, 'Tom original'), h('div', { class: 'cifra-teste' }, selOrig, btDetectar,
        h('button', { class: 'bt mini', type: 'button', title: 'Remove cabeçalhos, tablaturas e diagramas do CifraClub', onclick: function () {
          if (!st.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
          const res = C.limparCifraCifraClub(st.cifra);
          st.cifra = res.texto; ta.value = res.texto;
          if (res.tom && !st.tom) { st.tom = res.tom; selOrig.value = res.tom; }
          desenharTeste(); desenharPrevia();
          aviso('Cifra limpa!' + (res.tom ? (' Tom: ' + res.tom) : ''));
        } }, '✨ Limpar'))),
      boxTeste,
      h('div', { class: 'campo', style: 'margin-left:auto' }, h('span', null, 'Atalho'), btPuxarSlide)));
    cont.appendChild(h('div', { class: 'cifra-parte-grid' }, ta, previaBox));
    cont.appendChild(h('div', { class: 'linha-botoes fim' },
      st.cifra.trim() ? h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: function () { st.cifra = ''; st.tom = ''; st.tomTeste = ''; salvar(false); } }, 'Limpar cifra') : null,
      h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
      h('button', { class: 'bt primario', type: 'button', onclick: function () { salvar(false); } }, 'Salvar cifra')));

    abrirJanela('Cifra · ' + p.nome + ' (desta missa)', cont, { larga: true });
  }
  /** janela para colar/editar as estrofes do Salmo só para o músico (não vai para o telão/.pptx) */
  function abrirEstrofesDaParte(p, aoSalvar) {
    const m = S.missa; if (!m) return;
    const eAtual = m.escolhas && m.escolhas[p.k] && m.escolhas[p.k].m === 'texto' ? m.escolhas[p.k] : null;
    const ta = h('textarea', { id: 'ep-estrofes', rows: '11', spellcheck: 'true', lang: 'pt-BR', 'data-foco': true,
      'aria-label': 'Estrofes de ' + p.nome + ' (só para o músico)',
      placeholder: 'Cole aqui as estrofes do Salmo de hoje (elas NÃO vão para o telão, só aparecem para o músico no Modo Palco e no Caderno de Cifras):\n\n1. Pelos prados e campinas verdejantes ele me leva a descansar...\n\n2. Ainda que eu passe pelo vale tenebroso, nenhum mal eu temerei...' });
    ta.value = eAtual ? (eAtual.estrofes || '') : '';

    const salvar = function (limpar) {
      const limpo = limpar ? '' : String(ta.value || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
      const novo = { m: 'texto', t: eAtual ? (eAtual.t || '') : '' };
      if (eAtual && eAtual.c) { novo.c = eAtual.c; if (eAtual.tom) novo.tom = eAtual.tom; }
      if (eAtual && eAtual.melodiaId) { novo.melodiaId = eAtual.melodiaId; }
      if (limpo) { novo.estrofes = limpo; }
      m.escolhas[p.k] = novo;
      m.ativos = m.ativos || {}; m.ativos[p.k] = true;
      missaMudou();
      fecharJanela();
      desenharRoteiro();
      desenharTelao();
      aviso(limpo ? 'Estrofes salvas só para o músico (telão continua só com o refrão).' : 'Estrofes removidas.');
      if (aoSalvar) aoSalvar();
    };

    const cont = h('div', { class: 'cifra-parte-modal' },
      h('p', { class: 'apagado', style: 'font-size:.92rem' }, 'Estas estrofes aparecem apenas no ', h('strong', null, 'Modo Palco'), ' e no ', h('strong', null, 'Caderno de Cifras'), '. O telão e o arquivo .pptx continuam exibindo somente o refrão.'),
      ta,
      h('div', { class: 'linha-botoes fim' },
        (eAtual && eAtual.estrofes && eAtual.estrofes.trim()) ? h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: function () { salvar(true); } }, 'Limpar estrofes') : null,
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
        h('button', { class: 'bt primario', type: 'button', onclick: function () { salvar(false); } }, 'Salvar estrofes')));

    abrirJanela('Estrofes · ' + p.nome + ' (só para o músico)', cont);
  }


  /** janela para adicionar ou editar a cifra de uma música do banco ali mesmo (sem sair da tela atual) */
  function abrirCifraDoItem(item, aoSalvar) {
    if (!item || !item.id) return;
    const itAtual = Dados.itens.get(item.id) || item;
    if (!podeEditarItem(itAtual)) {
      abrirJanela('Cifra · ' + (itAtual.titulo || 'Sem nome'), h('div', { class: 'confirma' },
        h('p', null, '★ Este item é oficial da paróquia. Somente Coordenadores e Administradores podem adicionar ou alterar a cifra dele.'),
        h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Fechar'),
          !Dados.usuario ? h('button', { class: 'bt primario', type: 'button', onclick: function () { fecharJanela(); abrirModalConta(); } }, 'Entrar na minha conta') : null)));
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
        const salvo = await Dados.salvarItem(novo, { esperadoEm: itAtual.atualizado || null });
        fecharJanela();
        if (S.aba === 'montar') { desenharRoteiro(); desenharTelao(); }
        aviso(limpaC ? ('Cifra de "' + (salvo.titulo || 'item') + '" salva no banco.') : ('Cifra de "' + (salvo.titulo || 'item') + '" removida.'));
        if (aoSalvar) aoSalvar(salvo);
      } catch (e) { aviso(mensagemErro(e), 'erro'); }
    };

    desenharTeste();
    desenharPrevia();

    cont.appendChild(h('div', { class: 'cifra-barra' },
      h('div', { class: 'campo' }, h('span', null, 'Tom original'), h('div', { class: 'cifra-teste' }, selOrig, btDetectar,
        h('button', { class: 'bt mini', type: 'button', title: 'Remove cabeçalhos, tablaturas e diagramas do CifraClub', onclick: function () {
          if (!st.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
          const res = C.limparCifraCifraClub(st.cifra);
          st.cifra = res.texto; ta.value = res.texto;
          if (res.tom && !st.tom) { st.tom = res.tom; selOrig.value = res.tom; }
          desenharTeste(); desenharPrevia();
          aviso('Cifra limpa!' + (res.tom ? (' Tom: ' + res.tom) : ''));
        } }, '✨ Limpar'))),
      boxTeste));
    cont.appendChild(h('div', { class: 'cifra-parte-grid' }, ta, previaBox));
    cont.appendChild(h('div', { class: 'linha-botoes fim' },
      st.cifra.trim() ? h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: function () { st.cifra = ''; st.tom = ''; st.tomTeste = ''; salvar(); } }, 'Limpar cifra') : null,
      h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
      h('button', { class: 'bt primario', type: 'button', onclick: salvar }, 'Salvar cifra no banco')));

    abrirJanela('Cifra · ' + (itAtual.titulo || 'Sem nome'), cont, { larga: true });
  }

  /** músicas ativas da missa para o caderno de cifras (usa apenas dados existentes — sem alterar a base) */
  function musicasParaCifras(m, incluirSemCifra, caposMapa) {
    const uso = usoDosItens(), comCifra = [], semCifra = [];
    const capos = caposMapa || {};
    const rotM = roteiroDaMissa(m);
    rotM.forEach(function (p) {
      const r = resolver(p, m, uso);
      if (!r.ativo) return;
      const cf = cifraDaParte(p, m, r);
      if (!cf) return;
      const obsItem = (cf.item && cf.item.obs) ? String(cf.item.obs).trim() : '';
      const linkItem = (cf.item && cf.item.link) ? normalizarLinkMidia(cf.item.link) : '';
      if (cf.cifra && cf.cifra.trim()) {
        const tomOrig = cf.tomOrig;
        const tomAtual = tomDaParte(p, m, { tom: tomOrig, cifra: cf.cifra });
        const capo = Number(capos[p.k] || 0);
        const tomForma = (capo && tomAtual) ? C.deslocarTom(tomAtual, -capo) : '';
        const tomAlvo = (capo && tomForma) ? tomForma : tomAtual;
        const textoFinal = (tomOrig && tomAlvo) ? C.transporCifra(cf.cifra, tomOrig, tomAlvo) : cf.cifra;
        comCifra.push({
          parte: p, parteNome: p.nome, item: cf.item, origem: cf.origem,
          titulo: cf.titulo, tomOrig: tomOrig, tomAtual: tomAtual,
          capo: capo, tomForma: tomForma, obs: obsItem, link: linkItem,
          cifraBase: cf.cifra, textoFinal: textoFinal, semCifra: false
        });
      } else if (cf.origem === 'item' && !p.fixo) {
        semCifra.push({
          parte: p, parteNome: p.nome, item: cf.item, origem: 'item',
          titulo: cf.titulo, tomOrig: '', tomAtual: '', capo: 0, tomForma: '',
          obs: obsItem, link: linkItem,
          cifraBase: C.textoPuro(cf.item.texto), textoFinal: C.textoPuro(cf.item.texto), semCifra: true
        });
      } else if (cf.origem === 'texto' && (p.k === 'salmo' || p.k === 'aclamacao') && textoSlidesDaParte(p, m, r).trim()) {
        const txtSemC = C.textoPuro(textoSlidesDaParte(p, m, r));
        semCifra.push({
          parte: p, parteNome: p.nome, item: null, origem: 'texto',
          titulo: cf.titulo, tomOrig: '', tomAtual: '', capo: 0, tomForma: '',
          obs: '', link: '',
          cifraBase: txtSemC, textoFinal: txtSemC, semCifra: true
        });
      }
    });
    if (!incluirSemCifra) return { musicas: comCifra, faltando: semCifra };
    const todas = [];
    const mapa = new Map();
    comCifra.forEach(function (x) { mapa.set(x.parte.k, x); });
    semCifra.forEach(function (x) { mapa.set(x.parte.k, x); });
    rotM.forEach(function (p) { if (mapa.has(p.k)) todas.push(mapa.get(p.k)); });
    return { musicas: todas, faltando: semCifra };
  }

  function prepararImpressaoCifras(caderno, op) {
    const area = $('#area-impressao'); if (!area) return;
    limpa(area);
    const corHex = '#' + (C.COR_PRINT[caderno.cor] || C.COR_PRINT.verde);
    area.style.setProperty('--imp-cor', corHex);
    const soLetra = !!op.soLetra;
    const comIndice = op.indice !== false;
    const comObs = op.mostrarObs !== false;
    const subPartes = [caderno.dataBR, caderno.ministerio, caderno.tempoNome, soLetra ? 'Caderno de Letras (Cantores)' : 'Caderno de Cifras'].filter(Boolean);

    area.appendChild(h('header', { class: 'imp-cab imp-cab-flex' },
      caderno.brasao ? h('img', { class: 'imp-brasao', src: caderno.brasao, alt: '' }) : null,
      h('div', { class: 'imp-cab-txt' },
        h('div', { class: 'imp-par' }, (caderno.paroquiaNome || paroquia().nome) + (caderno.paroquiaSub ? (' · ' + caderno.paroquiaSub) : '')),
        h('h1', null, caderno.titulo || 'Missa'),
        h('div', { class: 'imp-sub' }, subPartes.join(' · ')))));

    if (comIndice && caderno.musicas.length > 1) {
      area.appendChild(h('section', { class: 'imp-indice' },
        h('div', { class: 'imp-indice-tit' }, 'Ordem dos cantos (' + caderno.musicas.length + ')'),
        h('div', { class: 'imp-indice-grid' },
          caderno.musicas.map(function (m, i) {
            const num = String(i + 1).padStart(2, '0');
            const tm = (!soLetra && !m.semCifra && m.tomAtual)
              ? (m.capo && m.tomForma ? (m.tomAtual + ' · Capo ' + m.capo) : m.tomAtual)
              : (m.semCifra ? 'letra' : '');
            return h('div', { class: 'imp-indice-item' },
              h('span', { class: 'imp-indice-n' }, num),
              h('span', { class: 'imp-indice-p' }, m.parteNome),
              h('strong', { class: 'imp-indice-m' }, m.titulo || 'Sem nome'),
              tm ? h('span', { class: 'imp-indice-t' }, tm) : null);
          }))));
    }

    const corpo = h('div', { class: 'imp-corpo tam-' + (op.tam || 'normal') + (op.colunas === 2 ? ' duas-col' : '') + (soLetra ? ' so-letra' : '') });
    caderno.musicas.forEach(function (m, idx) {
      const num = String(idx + 1).padStart(2, '0');
      const tomBadge = (!soLetra && !m.semCifra && m.tomAtual)
        ? (m.capo && m.tomForma
          ? ('Tom: ' + m.tomAtual + ' · Capo ' + m.capo + ' (formato ' + m.tomForma + ')')
          : ('Tom: ' + m.tomAtual + (m.tomOrig && m.tomOrig !== m.tomAtual ? ' (orig. ' + m.tomOrig + ')' : '')))
        : '';
      const sec = h('section', { class: 'imp-musica' + (op.quebra && idx > 0 ? ' quebra' : '') },
        h('div', { class: 'imp-musica-cab' },
          h('div', null,
            h('div', { class: 'imp-musica-parte' }, num + ' · ' + m.parteNome),
            h('div', { class: 'imp-musica-tit' }, m.titulo || 'Sem nome')),
          tomBadge ? h('div', { class: 'imp-musica-tom' }, tomBadge) : null),
        (comObs && m.obs && m.obs.trim()) ? h('div', { class: 'imp-musica-obs' }, '↳ ' + m.obs.trim()) : null);
      const corpoTxt = (soLetra && !m.semCifra) ? C.cifraParaSoLetra(m.textoFinal || '') : (m.textoFinal || '');
      String(corpoTxt).replace(/\r\n?/g, '\n').replace(/\s+$/, '').split(/\n\s*\n/).forEach(function (est) {
        if (!est.trim()) return;
        sec.appendChild(h('div', { class: 'imp-bloco' }, elCifraPre(est, 'imp-pre')));
      });
      corpo.appendChild(sec);
    });
    area.appendChild(corpo);
    area.appendChild(h('footer', { class: 'imp-rod' }, (caderno.paroquiaNome || paroquia().nome) + ' · ' + (caderno.titulo || 'Missa') + ' · ' + (caderno.appNome || paroquia().appNome)));
  }

  let cadernoAtivo = null;
  function abrirCadernoCifras() {
    const m = S.missa; if (!m) return;
    if (cadernoAtivo) cadernoAtivo.fechar(true);
    fecharJanela(true);
    const op = S.cifrasOp;
    if (!op.vista || (op.vista !== 'a4' && op.vista !== 'split')) op.vista = 'a4';
    if (typeof op.indice !== 'boolean') op.indice = true;
    if (typeof op.mostrarObs !== 'boolean') op.mostrarObs = true;
    if (typeof op.soLetra !== 'boolean') op.soLetra = false;
    const salvarOp = function () { gravarLocal('cifrasOp', op); };
    const capos = Object.assign({}, lerLocal('palcoCapos_' + m.id, {}) || {});
    const salvarCapos = function () { gravarLocal('palcoCapos_' + m.id, capos); };
    const quemTinhaFoco = document.activeElement;
    const raiz = h('div', { class: 'caderno-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Caderno de Cifras' });
    let selParte = '';

    const montarCaderno = function () {
      const pq = paroquia();
      const dados = musicasParaCifras(m, op.incluirSemCifra, capos);
      const tInfo = m.tempo && TEMPOS_MAP[m.tempo];
      return {
        paroquiaNome: pq.nome || PAROQUIA_PADRAO.nome,
        paroquiaSub: pq.subtitulo || '',
        appNome: pq.appNome || PAROQUIA_PADRAO.appNome,
        brasao: brasaoAtualSrc(),
        titulo: m.titulo || 'Missa',
        ministerio: m.ministerio || '',
        tempoNome: tInfo ? tInfo.nome : '',
        data: m.data || '',
        dataBR: dataBR(m.data),
        cor: m.cor || 'verde',
        musicas: dados.musicas,
        faltando: dados.faltando
      };
    };

    const criarControlesMusica = function (x, compacto) {
      const ctrl = h('div', { class: 'caderno-musica-ctrl' });
      if (!x.semCifra && !op.soLetra) {
        const fonte = x.item || { titulo: x.titulo, tom: x.tomOrig, cifra: x.cifraBase };
        const ct = controleTomParte(x.parte, m, fonte, false, function () { desenhar(); desenharRoteiro(); });
        if (ct) ctrl.appendChild(ct);
        if (!compacto && x.tomAtual) {
          const capoAt = Number(capos[x.parte.k] || 0);
          ctrl.appendChild(h('select', {
            class: 'sel-capo' + (capoAt ? ' ativo' : ''),
            'aria-label': 'Capotraste (salvo só neste aparelho)',
            title: 'Mostra e exporta os acordes com capotraste sem alterar o tom salvo na missa',
            onchange: function (e) {
              const v = Number(e.target.value) || 0;
              if (v) capos[x.parte.k] = v; else delete capos[x.parte.k];
              salvarCapos();
              desenhar();
            }
          }, [0, 1, 2, 3, 4, 5, 6, 7].map(function (n) {
            return h('option', { value: String(n), selected: n === capoAt }, n === 0 ? 'Sem capo' : ('Capo ' + n));
          })));
        }
        if (x.tomOrig && x.tomAtual && x.tomAtual !== x.tomOrig) {
          ctrl.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Voltar para o tom original (' + x.tomOrig + ')', onclick: function () {
            if (m.tons) delete m.tons[x.parte.k]; missaMudou(); desenhar(); desenharRoteiro();
          } }, 'Orig. ' + x.tomOrig));
        }
      } else if (x.semCifra) {
        ctrl.appendChild(h('span', { class: 'etiqueta' }, 'sem cifra · só letra'));
      }
      if (x.link) {
        ctrl.appendChild(h('a', { class: 'bt quieto mini', href: x.link, target: '_blank', rel: 'noopener noreferrer', title: 'Ouvir referência em nova aba' }, '▶ Ouvir'));
      }
      ctrl.appendChild(h('button', { class: 'bt quieto mini', type: 'button', onclick: function () {
        const aoSalvar = function () { desenhar(); desenharRoteiro(); };
        if (x.item) abrirCifraDoItem(x.item, aoSalvar);
        else abrirCifraDaParte(x.parte, aoSalvar);
      } }, x.semCifra ? '+ Cifra' : 'Editar'));
      return ctrl;
    };

    const medirMaxColsCaderno = function () {
      const vw = window.innerWidth || 1024;
      const fsPx = op.tam === 'pequena' ? 11.5 : (op.tam === 'grande' ? 15.5 : 13.5);
      const wDisp = Math.max(180, vw - 64);
      return Math.max(22, Math.floor(wDisp / (fsPx * 0.61)));
    };

    const textoExibicaoMusica = function (x) {
      if (op.soLetra && !x.semCifra) return C.cifraParaSoLetra(x.textoFinal || '');
      const base = x.textoFinal || '';
      if (window.innerWidth <= 900 && !x.semCifra) {
        return C.quebrarCifraPorLargura(base, medirMaxColsCaderno());
      }
      return base;
    };

    const fechar = function (semPop) {
      window.removeEventListener('resize', aoResizeCaderno);
      document.removeEventListener('keydown', aoTeclaCaderno, true);
      raiz.remove();
      document.documentElement.classList.remove('palco-aberto');
      document.body.classList.remove('palco-aberto');
      cadernoAtivo = null;
      if (!semPop) voltarHistoricoSilencioso('caderno');
      if (quemTinhaFoco && quemTinhaFoco.focus && document.contains(quemTinhaFoco)) {
        try { quemTinhaFoco.focus({ preventScroll: true }); } catch (e) { quemTinhaFoco.focus(); }
      }
    };

    const desenhar = function () {
      const bodyAnt = $('.caderno-body', raiz);
      const sideAnt = $('.caderno-sidebar', raiz);
      const mainAnt = $('.caderno-main', raiz);
      const scBody = bodyAnt ? bodyAnt.scrollTop : 0;
      const scSide = sideAnt ? sideAnt.scrollTop : 0;
      const scMain = mainAnt ? mainAnt.scrollTop : 0;

      limpa(raiz);
      const cad = montarCaderno();
      const temAlgo = cad.musicas.length > 0;
      if (temAlgo && !cad.musicas.some(function (x) { return x.parte.k === selParte; })) selParte = cad.musicas[0].parte.k;
      const expOpt = { tam: op.tam, colunas: op.colunas, quebra: op.quebra, indice: op.indice, mostrarObs: op.mostrarObs, soLetra: op.soLetra };
      const prefArq = op.soLetra ? 'Letras - ' : 'Cifras - ';

      const baixarDocx = async function (ev) {
        if (!temAlgo) { aviso('Nenhuma cifra para baixar ainda.', 'erro'); return; }
        if (!window.JSZip) { aviso('Uma parte da página não carregou. Confira a internet e recarregue.', 'erro'); return; }
        const bt = ev.currentTarget, txtOrig = bt.textContent;
        bt.disabled = true; bt.textContent = 'Gerando .docx…';
        try {
          const blob = await C.gerarDocxCifras(cad, Object.assign({ JSZip: window.JSZip, tipo: 'blob' }, expOpt));
          const nome = nomeSeguro(prefArq + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.docx';
          if (S.missaSuja) salvarMissaDepois.agora();
          if (await entregarArquivo(nome, blob)) aviso('Caderno Word pronto: ' + nome);
        } catch (e) { console.error(e); aviso('Não foi possível gerar o arquivo .docx.', 'erro'); }
        finally { bt.disabled = false; bt.textContent = txtOrig; }
      };
      const baixarHtml = async function () {
        if (!temAlgo) { aviso('Nenhuma cifra para baixar ainda.', 'erro'); return; }
        const html = C.gerarHtmlCifras(cad, expOpt);
        const nome = nomeSeguro(prefArq + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.html';
        if (await entregarArquivo(nome, new Blob([html], { type: 'text/html;charset=utf-8' }))) aviso('Caderno interativo offline pronto: ' + nome);
      };
      const baixarTxt = async function () {
        if (!temAlgo) { aviso('Nenhuma cifra para baixar ainda.', 'erro'); return; }
        const txt = C.gerarTxtCifras(cad, expOpt);
        const nome = nomeSeguro(prefArq + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.txt';
        if (await entregarArquivo(nome, new Blob([txt], { type: 'text/plain;charset=utf-8' }))) aviso('Arquivo .txt pronto: ' + nome);
      };
      const imprimirPdf = function () {
        if (!temAlgo) { aviso('Nenhuma cifra para imprimir.', 'erro'); return; }
        prepararImpressaoCifras(cad, op);
        const titOrig = document.title;
        document.title = nomeSeguro(prefArq + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : ''));
        document.documentElement.classList.remove('palco-aberto');
        document.body.classList.remove('palco-aberto');
        const restaurar = function () {
          document.title = titOrig;
          if (cadernoAtivo || palcoAtivo) {
            document.documentElement.classList.add('palco-aberto');
            document.body.classList.add('palco-aberto');
          }
          window.removeEventListener('afterprint', restaurar);
        };
        window.addEventListener('afterprint', restaurar);
        window.print();
      };
      const copiarTudo = async function () {
        if (!temAlgo) { aviso('Nenhuma cifra para copiar.', 'erro'); return; }
        const txt = C.gerarTxtCifras(cad, expOpt);
        try { await navigator.clipboard.writeText(txt); aviso((op.soLetra ? 'Letras' : 'Cifras') + ' copiadas para a área de transferência.'); }
        catch (e) { aviso('Não foi possível copiar automaticamente. Use Baixar .txt.', 'erro'); }
      };

      const topBar = h('header', { class: 'caderno-top' },
        h('div', { class: 'caderno-top-l' },
          h('button', { class: 'bt mini', type: 'button', onclick: fechar }, '← Voltar'),
          h('strong', { class: 'caderno-top-tit' }, (op.soLetra ? 'Caderno de Letras' : 'Caderno de Cifras') + ' · ' + cad.titulo)),
        h('div', { class: 'caderno-top-r' },
          temAlgo ? h('div', { class: 'caderno-modo', role: 'tablist', 'aria-label': 'Modo de visualização' },
            h('button', { type: 'button', class: op.vista !== 'split' ? 'sel' : '', onclick: function () { op.vista = 'a4'; salvarOp(); desenhar(); } }, 'Folha A4'),
            h('button', { type: 'button', class: op.vista === 'split' ? 'sel' : '', onclick: function () { op.vista = 'split'; salvarOp(); desenhar(); } }, 'Por música')) : null,
          h('button', { class: 'bt primario mini', type: 'button', disabled: !temAlgo, onclick: imprimirPdf }, '🖨️ Imprimir / PDF'),
          h('button', { class: 'bt mini', type: 'button', disabled: !temAlgo, onclick: baixarDocx }, '📄 .docx'),
          h('button', { class: 'bt mini', type: 'button', disabled: !temAlgo, title: 'Arquivo único offline com transposição, Capo, Só letra e auto-rolagem no tablet/celular', onclick: baixarHtml }, '📱 .html offline'),
          h('button', { class: 'bt mini', type: 'button', disabled: !temAlgo, onclick: baixarTxt }, '.txt'),
          h('button', { class: 'bt quieto mini', type: 'button', disabled: !temAlgo, onclick: copiarTudo }, 'Copiar')));
      raiz.appendChild(topBar);

      const sidebar = h('aside', { class: 'caderno-sidebar' },
        h('div', { class: 'caderno-side-sec' },
          h('span', { class: 'caderno-side-tit' }, 'Configurações do Caderno'),
          h('label', { class: 'caderno-chk', title: 'Inclui uma tabela compacta no início com a ordem dos cantos e tons' },
            h('input', { type: 'checkbox', checked: op.indice !== false, onchange: function (e) { op.indice = e.target.checked; salvarOp(); desenhar(); } }),
            h('span', null, 'Índice no topo')),
          h('label', { class: 'caderno-chk', title: 'Exibe as observações da música cadastradas no Banco logo abaixo do título' },
            h('input', { type: 'checkbox', checked: op.mostrarObs !== false, onchange: function (e) { op.mostrarObs = e.target.checked; salvarOp(); desenhar(); } }),
            h('span', null, 'Mostrar observações')),
          h('label', { class: 'caderno-chk', title: 'Remove os acordes e gera um caderno limpo só com as letras para cantores e salmistas' },
            h('input', { type: 'checkbox', checked: !!op.soLetra, onchange: function (e) { op.soLetra = e.target.checked; salvarOp(); desenhar(); } }),
            h('span', null, '🎤 Modo Só letra (cantores)')),
          h('label', { class: 'caderno-chk' },
            h('input', { type: 'checkbox', checked: !!op.quebra, onchange: function (e) { op.quebra = e.target.checked; salvarOp(); } }),
            h('span', null, '1 música por página (PDF/Word)')),
          cad.faltando.length ? h('label', { class: 'caderno-chk' },
            h('input', { type: 'checkbox', checked: !!op.incluirSemCifra, onchange: function (e) { op.incluirSemCifra = e.target.checked; salvarOp(); desenhar(); } }),
            h('span', null, 'Incluir músicas sem cifra (' + cad.faltando.length + ')')) : null,
          h('div', { class: 'caderno-side-selects' },
            h('label', { class: 'campo' }, h('span', null, 'Tamanho da letra'),
              h('select', { onchange: function (e) { op.tam = e.target.value; salvarOp(); desenhar(); } },
                h('option', { value: 'pequena', selected: op.tam === 'pequena' }, 'Pequena (9 pt)'),
                h('option', { value: 'normal', selected: op.tam === 'normal' }, 'Normal (10,5 pt)'),
                h('option', { value: 'grande', selected: op.tam === 'grande' }, 'Grande (12 pt)'))),
            h('label', { class: 'campo' }, h('span', null, 'Layout'),
              h('select', { onchange: function (e) { op.colunas = +e.target.value; salvarOp(); desenhar(); } },
                h('option', { value: '1', selected: op.colunas !== 2 }, '1 coluna'),
                h('option', { value: '2', selected: op.colunas === 2 }, '2 colunas'))))));

      const comTom = cad.musicas.filter(function (x) { return !x.semCifra && x.tomAtual; });
      if (comTom.length && !op.soLetra) {
        const boxCapo = h('div', { class: 'caderno-side-sec' },
          h('span', { class: 'caderno-side-tit' }, 'Capotraste por música'));
        comTom.forEach(function (x) {
          const capoAt = Number(capos[x.parte.k] || 0);
          boxCapo.appendChild(h('div', { class: 'caderno-capo-row' },
            h('span', { title: x.parteNome + ' — ' + x.titulo }, x.parte.curto || x.parteNome),
            h('select', {
              class: capoAt ? 'ativo' : '',
              'aria-label': 'Capotraste de ' + x.parteNome,
              onchange: function (e) {
                const v = Number(e.target.value) || 0;
                if (v) capos[x.parte.k] = v; else delete capos[x.parte.k];
                salvarCapos();
                desenhar();
              }
            }, [0, 1, 2, 3, 4, 5, 6, 7].map(function (n) {
              const fm = n > 0 ? C.deslocarTom(x.tomAtual, -n) : '';
              return h('option', { value: String(n), selected: n === capoAt }, n === 0 ? 'Sem capo' : ('Capo ' + n + (fm ? ' (' + fm + ')' : '')));
            }))));
        });
        sidebar.appendChild(boxCapo);
      }

      if (temAlgo) {
        const boxOrd = h('div', { class: 'caderno-side-sec' },
          h('span', { class: 'caderno-side-tit' }, 'Ordem dos cantos (' + cad.musicas.length + ')'));
        const navOrd = h('div', { class: 'caderno-ord-lista' });
        cad.musicas.forEach(function (x, idx) {
          const num = String(idx + 1).padStart(2, '0');
          const ativa = op.vista === 'split' && x.parte.k === selParte;
          const tomTag = x.semCifra ? 'letra' : (x.capo && x.tomForma && !op.soLetra ? (x.tomAtual + ' · C' + x.capo) : x.tomAtual);
          navOrd.appendChild(h('button', {
            type: 'button',
            class: 'caderno-ord-item' + (ativa ? ' sel' : ''),
            onclick: function () {
              selParte = x.parte.k;
              if (op.vista === 'split') {
                desenhar();
              } else {
                const alvo = $('#cad-song-' + x.parte.k, raiz);
                if (alvo && alvo.scrollIntoView) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }
          },
            h('span', { class: 'caderno-ord-txt' }, h('b', null, num), ' · ' + (x.parte.curto || x.parteNome) + ' — ' + x.titulo),
            (!op.soLetra && tomTag) ? h('span', { class: 'caderno-ord-tom' }, tomTag) : null));
        });
        boxOrd.appendChild(navOrd);
        sidebar.appendChild(boxOrd);
      }

      const mainCol = h('div', { class: 'caderno-main' });
      const metaSub = [cad.dataBR, cad.ministerio, cad.tempoNome, op.soLetra ? 'Caderno de Letras' : 'Caderno de Cifras'].filter(Boolean).join(' · ');

      if (!temAlgo) {
        mainCol.appendChild(h('div', { class: 'caderno-a4' },
          h('div', { class: 'ed-vazio', style: 'margin:0 auto' },
            h('h2', null, 'Nenhuma cifra cadastrada para as músicas desta missa'),
            h('p', null, 'Abra uma música no Banco, clique na aba Cifra, cole a cifra no tom em que você tiver e salve. Depois você pode trocar o tom de cada música aqui e baixar tudo transposto.'))));
      } else if (op.vista === 'split') {
        const idxAtual = Math.max(0, cad.musicas.findIndex(function (x) { return x.parte.k === selParte; }));
        const atual = cad.musicas[idxAtual] || cad.musicas[0];
        const numAtual = String(idxAtual + 1).padStart(2, '0');
        mainCol.appendChild(h('article', { class: 'caderno-a4 caderno-wrap tam-' + op.tam + (op.soLetra ? ' so-letra' : '') },
          h('div', { class: 'caderno-single-cab' },
            h('div', { class: 'caderno-musica-tit' },
              h('small', null, numAtual + ' · ' + atual.parteNome + (atual.capo && atual.tomForma && !op.soLetra ? (' · Soando em ' + atual.tomAtual + ' · Capo ' + atual.capo + ' (formato ' + atual.tomForma + ')') : '')),
              h('strong', null, atual.titulo)),
            criarControlesMusica(atual, false)),
          (op.mostrarObs && atual.obs) ? h('div', { class: 'caderno-obs' }, '↳ ' + atual.obs) : null,
          h('div', { class: 'caderno-musica-corpo' }, elCifraPre(textoExibicaoMusica(atual))),
          cad.musicas.length > 1 ? h('div', { class: 'caderno-single-nav' },
            h('button', { class: 'bt mini', type: 'button', disabled: idxAtual <= 0, onclick: function () { selParte = cad.musicas[idxAtual - 1].parte.k; desenhar(); } }, '‹ Música anterior'),
            h('span', { class: 'apagado' }, (idxAtual + 1) + ' de ' + cad.musicas.length),
            h('button', { class: 'bt mini', type: 'button', disabled: idxAtual >= cad.musicas.length - 1, onclick: function () { selParte = cad.musicas[idxAtual + 1].parte.k; desenhar(); } }, 'Próxima música ›')) : null));
      } else {
        const sheet = h('article', { class: 'caderno-a4 caderno-wrap tam-' + op.tam + (op.soLetra ? ' so-letra' : '') });
        sheet.appendChild(h('header', { class: 'caderno-a4-head' },
          cad.brasao ? h('img', { class: 'caderno-a4-brasao', src: cad.brasao, alt: '' }) : null,
          h('small', null, cad.paroquiaNome + (cad.paroquiaSub ? (' · ' + cad.paroquiaSub) : '')),
          h('h2', null, cad.titulo),
          h('p', null, metaSub)));

        if (op.indice !== false) {
          sheet.appendChild(h('section', { class: 'caderno-a4-idx' },
            h('div', { class: 'caderno-a4-idx-tit' }, 'Índice dos Cantos'),
            h('div', { class: 'caderno-a4-idx-grid' }, cad.musicas.map(function (x, idx) {
              const num = String(idx + 1).padStart(2, '0');
              const tm = (!op.soLetra && !x.semCifra && x.tomAtual) ? (' (Tom ' + x.tomAtual + (x.capo ? ' · Capo ' + x.capo : '') + ')') : '';
              return h('div', { class: 'caderno-a4-idx-item' },
                h('strong', null, num), ' · ' + (x.parte.curto || x.parteNome) + ' — ' + x.titulo,
                tm ? h('span', null, tm) : null);
            }))));
        }

        const songsWrap = h('div', { class: 'caderno-a4-songs' + (op.colunas === 2 ? ' cols-2' : '') });
        cad.musicas.forEach(function (x, idx) {
          const num = String(idx + 1).padStart(2, '0');
          const tomLabel = (!op.soLetra && !x.semCifra && x.tomAtual)
            ? (' · Tom ' + x.tomAtual + (x.capo && x.tomForma ? (' · Capo ' + x.capo + ' (' + x.tomForma + ')') : ''))
            : '';
          songsWrap.appendChild(h('section', { class: 'caderno-a4-song', id: 'cad-song-' + x.parte.k },
            h('div', { class: 'caderno-a4-song-head' },
              h('h4', null, num + ' · ' + x.parteNome + ' — ' + x.titulo, tomLabel ? h('span', { class: 'caderno-a4-tom' }, tomLabel) : null),
              criarControlesMusica(x, true)),
            (op.mostrarObs && x.obs) ? h('div', { class: 'caderno-a4-obs' }, '↳ ' + x.obs) : null,
            h('div', { class: 'caderno-a4-prewrap' }, elCifraPre(textoExibicaoMusica(x)))));
        });
        sheet.appendChild(songsWrap);
        sheet.appendChild(h('footer', { class: 'caderno-a4-foot' },
          h('span', null, cad.paroquiaNome + ' · ' + cad.titulo),
          h('span', null, plural(cad.musicas.length, 'canto', 'cantos'))));
        mainCol.appendChild(sheet);
      }

      if (cad.faltando.length && !op.incluirSemCifra) {
        mainCol.appendChild(h('div', { class: 'caderno-sem-cifra' },
          h('strong', null, plural(cad.faltando.length, 'música desta missa ainda está sem cifra:', 'músicas desta missa ainda estão sem cifra:')),
          cad.faltando.map(function (f) {
            return h('div', { class: 'caderno-sem-cifra-item' },
              h('span', null, f.parteNome + ' — ', h('strong', null, f.titulo)),
              h('button', { class: 'bt mini', type: 'button', onclick: function () {
                const aoSalvar = function () { desenhar(); desenharRoteiro(); };
                if (f.item) abrirCifraDoItem(f.item, aoSalvar); else abrirCifraDaParte(f.parte, aoSalvar);
              } }, '+ Adicionar cifra'));
          })));
      }

      const body = h('div', { class: 'caderno-body' },
        h('div', { class: 'caderno-layout' }, sidebar, mainCol));
      raiz.appendChild(body);
      if (scBody) body.scrollTop = scBody;
      if (scSide) sidebar.scrollTop = scSide;
      if (scMain) mainCol.scrollTop = scMain;
    };

    const aoTeclaCaderno = function (e) {
      if (janelaAtual || tourAtivo) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (op.vista !== 'split') return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const cad = montarCaderno();
      if (cad.musicas.length < 2) return;
      const iAt = cad.musicas.findIndex(function (x) { return x.parte.k === selParte; });
      if (iAt < 0) return;
      const prox = iAt + (e.key === 'ArrowDown' ? 1 : -1);
      if (prox >= 0 && prox < cad.musicas.length) {
        e.preventDefault();
        selParte = cad.musicas[prox].parte.k;
        desenhar();
      }
    };
    const aoResizeCaderno = adia(function () { if (cadernoAtivo) desenhar(); }, 150);
    window.addEventListener('resize', aoResizeCaderno);
    document.addEventListener('keydown', aoTeclaCaderno, true);

    desenhar();
    document.documentElement.classList.add('palco-aberto');
    document.body.classList.add('palco-aberto');
    document.body.appendChild(raiz);
    cadernoAtivo = { fechar: fechar };
    empurrarHistorico(location.hash || ('#' + (S.aba || 'montar')), 'caderno');
  }

  function editarItemNoBanco(id, modo) {
    S.aba = 'banco';
    if (location.hash !== '#banco') empurrarHistorico('#banco', 'aba', { aba: 'banco' });
    const it = Dados.itens.get(id);
    if (it) {
      S.banco.categoria = categoriaDaParte(it.parte || 'outro');
      S.banco.parte = '';
      S.banco.sel = id;
      S.banco.rascunho = { id: id, titulo: it.titulo || '', parte: it.parte || 'outro', texto: it.texto || '', cifra: it.cifra || '', completo: it.completo || '', tom: it.tom || '', obs: it.obs || '', link: it.link || '', tempos: normalizarTempos(it.tempos), oficial: !!it.oficial, atualizado: it.atualizado || 0 };
      S.banco.sujo = false;
      S.banco.modo = modo || (ehParteFixaSemCifra(it.parte) ? 'slides' : 'slides');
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

  const _telaoVivoTrack = new Map();
  const _telaoOciosoTrack = new Map();
  function atualizarRastroVivo(salaId, d) {
    const k = String(salaId || (d && d.sala) || '__padrao__');
    const agora = agoraMonotonico();
    if (!d || !d.ativo) {
      _telaoVivoTrack.delete(k);
      return null;
    }
    const hb = tsParaMs(d.heartbeat || d.atualizado);
    const em = String(d.emissorId || '');
    const sq = typeof d.seq === 'number' ? d.seq : -1;
    const prev = _telaoVivoTrack.get(k);
    if (!prev) {
      // Primeira leitura com hora distante da deste aparelho: pode ser transmissão antiga (operador fechou sem encerrar)
      // ou relógio errado. Só vale como "ao vivo" quando o heartbeat mudar (a cada 15 s em transmissão real).
      const suspeito = hb > 0 && Math.abs(Date.now() - hb) > 90000;
      const reg = { hb: hb, em: em, sq: sq, mudouEm: suspeito ? -Infinity : agora };
      _telaoVivoTrack.set(k, reg);
      return reg;
    }
    if (hb !== prev.hb || em !== prev.em || sq !== prev.sq) {
      prev.hb = hb;
      prev.em = em;
      prev.sq = sq;
      prev.mudouEm = agora;
    }
    return prev;
  }
  function salaEstaAoVivo(d, salaId) {
    if (!d || !d.ativo) {
      if (salaId) _telaoVivoTrack.delete(String(salaId));
      return false;
    }
    const reg = atualizarRastroVivo(salaId, d);
    if (!reg) return false;
    return (agoraMonotonico() - reg.mudouEm) < 90000;
  }
  function codigoOciosoRecente(d, salaId, limiteMs) {
    if (!d || d.ativo || !d.codigoPareamento) return false;
    const lim = limiteMs || 60000;
    const ts = tsParaMs(d.telaOnlineEm);
    if (!ts) return false;
    const k = String(salaId || '__padrao__');
    const agora = agoraMonotonico();
    const prev = _telaoOciosoTrack.get(k);
    if (!prev) {
      _telaoOciosoTrack.set(k, { ts: ts, cod: String(d.codigoPareamento), vistoEm: agora, mudouEm: 0 });
    } else if (prev.ts !== ts || prev.cod !== String(d.codigoPareamento)) {
      prev.ts = ts;
      prev.cod = String(d.codigoPareamento);
      prev.mudouEm = agora;
    }
    const cur = _telaoOciosoTrack.get(k);
    if (cur && cur.mudouEm > 0 && (agora - cur.mudouEm) < lim) return true;
    const diff = Date.now() - ts;
    return diff > -600000 && diff < lim;
  }
  function telaoEstaOnline(d, salaId) {
    if (!d || salaEstaAoVivo(d, salaId)) return false;
    return codigoOciosoRecente(d, salaId, 210000);
  }

  function elTelaEspera(titulo, subtitulo, salaNome, codigoPin) {
    const brasao = $('#brasao');
    return h('div', { class: 'remoto-espera' },
      brasao ? h('img', { class: 'remoto-espera-brasao', src: brasao.src, alt: '' }) : null,
      h('span', { class: 'remoto-espera-div', 'aria-hidden': 'true' }),
      h('h1', null, titulo || estilo().msgEspera || paroquia().nome || PAROQUIA_PADRAO.nome),
      subtitulo ? h('p', null, subtitulo) : null,
      codigoPin ? h('div', { class: 'remoto-pin-box' },
        h('span', { class: 'remoto-pin-lbl' }, 'Código de pareamento' + (salaNome ? (' · ' + salaNome) : '')),
        h('strong', { class: 'remoto-pin-val' }, codigoPin)) : null);
  }

  function abrirSeletorTelaoRemoto() {
    const salas = salasTelao();
    if (salas.length <= 1) { abrirTelaoRemoto(salaPadraoId()); return; }
    const listaEl = h('div', { class: 'sala-lista' });
    salas.forEach(function (sl) {
      listaEl.appendChild(h('div', { class: 'sala-card' },
        h('div', { class: 'sala-info' },
          h('div', { class: 'sala-tit-row' },
            h('strong', null, sl.nome),
            h('span', { class: 'sala-slug' }, '#telao/' + sl.id)),
          h('small', null, 'Abre o receptor deste projetor ou TV Box')),
        h('div', { class: 'sala-acoes' },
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
  function limparUrlTelao() {
    try {
      const url = new URL(location.href);
      url.searchParams.delete('telao');
      url.hash = '#' + (S.aba || 'montar');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (e) {
      try { history.replaceState(null, '', '#' + (S.aba || 'montar')); } catch (e2) {}
    }
  }

  function abrirTelaoRemoto(sala) {
    if (cadernoAtivo) cadernoAtivo.fechar(true);
    if (palcoAtivo) palcoAtivo.fechar(true);
    if (remotoAtivo) remotoAtivo.fechar(true);
    if (Dados.modo !== 'firebase' || !Dados.fb) {
      limparUrlTelao();
      aviso('O Telão Remoto precisa do banco online (Firebase) conectado.', 'erro');
      return;
    }

    // Validação estrita da sala: impede abrir ou criar salas inexistentes por erro de digitação (ex.: #telao/mateiz)
    const salasDisp = salasTelao();
    const salaBruta = String(sala || '').trim();
    const salaAchada = encontrarSalaCadastrada(salaBruta);
    if (!salaAchada) {
      limparUrlTelao();
      aviso('A sala "' + salaBruta + '" não existe. Escolha uma sala cadastrada abaixo.', 'erro');
      abrirSeletorTelaoRemoto();
      return;
    }
    const salaNorm = salaAchada.id;
    const salaNome = salaAchada.nome;
    let codigoLocal = gerarCodigoPareamento();
    try {
      const alvoHash = '#telao/' + salaNorm;
      const temQueryTelao = /[?&]telao(?:=|&|$)/i.test(location.search || '');
      if (location.hash !== alvoHash || temQueryTelao) {
        const url = new URL(location.href);
        url.searchParams.delete('telao');
        url.hash = alvoHash;
        empurrarHistorico(url.pathname + url.search + url.hash, 'telao', { sala: salaNorm });
      } else if (!(history.state && history.state.tipo === 'telao')) {
        empurrarHistorico(alvoHash, 'telao', { sala: salaNorm });
      }
    } catch (e) {
      empurrarHistorico('#telao/' + salaNorm, 'telao', { sala: salaNorm });
    }

    let overscan = Number(lerLocal('telaoOverscan', 100));
    if (!overscan || overscan < 86 || overscan > 100) overscan = 100;
    const elPalco = h('div', { class: 'remoto-palco' });
    const lblMargem = h('span', { class: 'remoto-margem-lbl', title: 'Ajuste de margem/overscan para projetores ou TV Box que cortam as bordas' }, overscan + '%');
    const aplicarOverscan = function (v) {
      overscan = Math.max(86, Math.min(100, v));
      gravarLocal('telaoOverscan', overscan);
      elPalco.style.transform = overscan < 100 ? ('scale(' + (overscan / 100).toFixed(3) + ')') : '';
      lblMargem.textContent = overscan + '%';
    };
    aplicarOverscan(overscan);
    const elDot = h('span', { class: 'palco-dot' });
    const elTxt = h('span', null, salaNome + ' · conectando…');
    const selSala = salasDisp.length > 1 ? h('select', { 'aria-label': 'Trocar sala do telão', onclick: function (e) { e.stopPropagation(); }, onchange: function (e) { abrirTelaoRemoto(e.target.value); } },
      salasDisp.map(function (sl) { return h('option', { value: sl.id, selected: sl.id === salaNorm }, sl.nome); })) : null;
    const ctrlMargem = h('div', { class: 'remoto-margem', onclick: function (e) { e.stopPropagation(); } },
      h('button', { class: 'bt', type: 'button', title: 'Diminuir área (evita cortar bordas)', onclick: function () { aplicarOverscan(overscan - 2); } }, '−'),
      lblMargem,
      h('button', { class: 'bt', type: 'button', title: 'Aumentar área até 100%', onclick: function () { aplicarOverscan(overscan + 2); } }, '+'));
    const suportaFs = !!(document.documentElement && (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen));
    const btFs = suportaFs ? h('button', { class: 'bt primario', type: 'button', onclick: function (e) { e.stopPropagation(); toggleFs(); } }, 'Tela cheia') : null;
    const btCopiar = h('button', { class: 'bt', type: 'button', title: 'Copia o link direto deste Telão Remoto', onclick: async function (e) {
      e.stopPropagation();
      const url = linkTelaoRemoto(salaNorm);
      try { await navigator.clipboard.writeText(url); aviso('Link de ' + salaNome + ' copiado.'); }
      catch (err) { aviso('Link: ' + url); }
    } }, 'Copiar link');
    const btRecon = h('button', { class: 'bt', type: 'button', title: 'Forçar sincronização imediata com o servidor', onclick: function (e) { e.stopPropagation(); forcarSincronizacaoTelao(); } }, '↻');
    const btSair = h('button', { class: 'bt', type: 'button', onclick: function (e) { e.stopPropagation(); fechar(); } }, 'Sair');
    const elBar = h('div', { class: 'remoto-bar' },
      h('div', { class: 'remoto-bar-l' },
        h('span', { class: 'remoto-st' }, elDot, elTxt),
        h('span', { class: 'remoto-ver', title: 'Versão do app no projetor' }, APP_VERSAO)),
      h('div', { class: 'remoto-bar-r' }, selSala, ctrlMargem, btFs, btRecon, btCopiar, btSair));
    const raiz = h('div', { class: 'remoto', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Telão Remoto — ' + salaNome }, elPalco, elBar);

    let fechou = false;
    let wakeLock = null;
    const pedirWake = async function () {
      try { if (navigator.wakeLock && navigator.wakeLock.request) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ok */ }
    };
    pedirWake();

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
        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
          const fn = raiz.requestFullscreen || raiz.webkitRequestFullscreen;
          if (fn) {
            const p = fn.call(raiz);
            if (p && typeof p.catch === 'function') p.catch(function () {});
          }
        } else {
          const ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (ex) ex.call(document);
        }
      } catch (e) { /* ok */ }
    };
    const aoFs = function () {
      if (btFs) btFs.textContent = (document.fullscreenElement || document.webkitFullscreenElement) ? 'Sair da tela cheia' : 'Tela cheia';
    };
    document.addEventListener('fullscreenchange', aoFs);
    document.addEventListener('webkitfullscreenchange', aoFs);
    raiz.addEventListener('mousemove', mostrarBar);
    raiz.addEventListener('touchstart', mostrarBar, { passive: true });
    if (suportaFs) raiz.addEventListener('dblclick', toggleFs);
    mostrarBar();

    let ultimoDado = null;
    let recebeuPrimeiroSnap = false;
    let publicandoPresenca = false;
    let pubIniPerf = -999999;
    let ultimaPubOkPerf = -999999;
    let presencaOk = false;
    let sdkConectado = false;
    let ultimoPushSdkPerf = -999999;
    let ultimaConsultaRestPerf = -999999;
    let consultandoRest = false;
    let ultimoEmissor = '', ultimoSeq = -1;
    let ultimaChaveRender = '';

    const montarComFade = function (novoEl, usarFade) {
      if (usarFade) novoEl.classList.add('fade-in');
      limpa(elPalco);
      elPalco.appendChild(novoEl);
    };

    const atualizarStatusOcioso = function (msgExtra) {
      elDot.className = 'palco-dot' + (presencaOk ? ' follow' : '');
      const pinTxt = estilo().exigirPareamento !== false ? (' · cód. ' + codigoLocal) : '';
      elTxt.textContent = salaNome + (msgExtra ? (' · ' + msgExtra) : (presencaOk ? (' · pronto p/ transmitir' + pinTxt) : (' · conectando' + pinTxt)));
    };

    const publicarPresencaOciosa = async function (forcar) {
      if (fechou || !recebeuPrimeiroSnap) return;
      if (ultimoDado && salaEstaAoVivo(ultimoDado, salaNorm)) return;
      const agora = agoraMonotonico();
      if (publicandoPresenca && !forcar && (agora - pubIniPerf < 8000)) return;
      if (!forcar && (agora - ultimaPubOkPerf < 20000)) return;
      publicandoPresenca = true;
      pubIniPerf = agora;
      try {
        // 1) Publica direto via HTTPS REST :commit com REQUEST_TIME (imune a WebChannel travado e relógio errado)
        const rRest = await Dados.publicarPresencaTelaoRest(salaNorm, codigoLocal);
        if (fechou || (ultimoDado && salaEstaAoVivo(ultimoDado, salaNorm))) return;
        if (rRest && rRest.ok) {
          presencaOk = true;
          ultimaPubOkPerf = agoraMonotonico();
          atualizarStatusOcioso('');
          return;
        }
        // 2) Se falhou por rede/CORS no REST, tenta fallback pelo SDK do Firestore (com timeout de 5s)
        if (!rRest || rRest.code !== 'permission-denied') {
          try {
            await Promise.race([
              Dados.fb.doc('telao/' + salaNorm).set({
                ativo: false,
                codigoPareamento: codigoLocal,
                telaOnlineEm: fsServerTimestamp()
              }),
              espera(5000).then(function () { throw new Error('timeout-sdk'); })
            ]);
            if (fechou || (ultimoDado && salaEstaAoVivo(ultimoDado, salaNorm))) return;
            presencaOk = true;
            ultimaPubOkPerf = agoraMonotonico();
            atualizarStatusOcioso('');
            return;
          } catch (eSdk) {
            if (eSdk && eSdk.code === 'permission-denied') {
              presencaOk = false;
              atualizarStatusOcioso('aguardando liberação (regra Firestore)');
              return;
            }
          }
        }
        presencaOk = false;
        if (rRest && rRest.code === 'permission-denied') {
          atualizarStatusOcioso('aguardando liberação (aguarde 60s ou revise Regras)');
        } else {
          atualizarStatusOcioso('sem sinal — tentando reconectar…');
        }
      } finally {
        publicandoPresenca = false;
      }
    };

    const desenharEstado = function (d, doServidor, viaSdk) {
      if (fechou) return;
      const agora = agoraMonotonico();
      if (doServidor) recebeuPrimeiroSnap = true;
      if (viaSdk) { sdkConectado = true; ultimoPushSdkPerf = agora; }
      ultimoDado = d;
      const vivo = salaEstaAoVivo(d, salaNorm);
      if (vivo && d.emissorId && typeof d.seq === 'number') {
        if (d.emissorId === ultimoEmissor && d.seq < ultimoSeq) return;
        ultimoEmissor = d.emissorId;
        ultimoSeq = d.seq;
      } else if (!vivo) {
        ultimoEmissor = '';
        ultimoSeq = -1;
      }
      const usarFade = d && typeof d.transicaoSuave === 'boolean' ? d.transicaoSuave : (estilo().transicaoSuave !== false);
      if (!vivo) {
        // C3: se já existe outro telão ativo nesta sala (< 60s), adota o mesmo código em vez de sobrescrever
        const codRecente = codigoOciosoRecente(d, salaNorm, 60000);
        if (doServidor && d && !d.ativo && d.codigoPareamento && codRecente) {
          const codRem = String(d.codigoPareamento);
          if (codRem !== codigoLocal) {
            codigoLocal = codRem;
          }
          presencaOk = true;
          ultimaPubOkPerf = agora;
          atualizarStatusOcioso('');
        }
        const pinExibir = estilo().exigirPareamento !== false ? codigoLocal : '';
        const chOciosa = 'ocioso|' + (estilo().msgEspera || '') + '|' + pinExibir;
        if (chOciosa !== ultimaChaveRender) {
          ultimaChaveRender = chOciosa;
          montarComFade(elTelaEspera(estilo().msgEspera || paroquia().nome || PAROQUIA_PADRAO.nome, salaNome + ' · Telão pronto', salaNome, pinExibir), usarFade);
        }
        if (recebeuPrimeiroSnap) {
          const precisaPublicar = (!d || d.ativo || d.codigoPareamento !== codigoLocal || !codRecente) && (agora - ultimaPubOkPerf >= 20000);
          if (precisaPublicar) publicarPresencaOciosa(false);
          else if (d && !d.ativo && d.codigoPareamento === codigoLocal) { presencaOk = true; atualizarStatusOcioso(''); }
        } else {
          atualizarStatusOcioso('conectando…');
        }
        return;
      }
      if (d.corDestaque) raiz.style.setProperty('--sl-az', '#' + d.corDestaque);
      else raiz.style.removeProperty('--sl-az');
      elDot.className = 'palco-dot live';
      const posTxt = d.total ? (' · Slide ' + ((d.idx || 0) + 1) + '/' + d.total) : '';
      const pNome = d.parteNome ? (' · ' + d.parteNome) : '';
      const opTxt = d.operadorNome ? (' · ' + d.operadorNome) : '';
      const chAtual = d.modoEspera
        ? ('espera|' + (d.esperaTexto || '') + '|' + (d.titulo || ''))
        : ('slide|' + (d.emissorId || '') + '|' + (d.blackout ? 'blk' : (d.missaId + ':' + d.idx + ':' + (d.separador ? 1 : 0) + ':' + (d.textoNorm || '') + ':' + (d.desenho && d.desenho.formas ? d.desenho.formas.length : 0))) + '|' + (d.corDestaque || ''));
      if (d.modoEspera) {
        elTxt.textContent = 'Tela de espera (' + salaNome + '): ' + (d.titulo || 'Missa') + opTxt;
        if (chAtual !== ultimaChaveRender) {
          ultimaChaveRender = chAtual;
          montarComFade(elTelaEspera(d.esperaTexto || estilo().msgEspera || paroquia().nome || PAROQUIA_PADRAO.nome, d.titulo || '', salaNome, ''), usarFade);
        }
      } else {
        elTxt.textContent = (d.blackout ? 'Tela preta' : 'Ao vivo') + ' (' + salaNome + '): ' + (d.titulo || 'Missa') + posTxt + pNome + opTxt;
        if (chAtual !== ultimaChaveRender) {
          ultimaChaveRender = chAtual;
          const des = (d.blackout || !d.desenho) ? { branco: true, pt: 0, formas: [] } : d.desenho;
          montarComFade(elSlide(des), usarFade);
        }
      }
      const alertaAnt = elPalco.querySelector('.remoto-alerta');
      const alertaTxt = String(d.alertaTexto || '').trim();
      if (alertaTxt) {
        if (alertaAnt) alertaAnt.textContent = alertaTxt;
        else elPalco.appendChild(h('div', { class: 'remoto-alerta' }, alertaTxt));
      } else if (alertaAnt) {
        alertaAnt.remove();
      }
    };

    const consultarServidorRest = async function (forcarPub) {
      if (fechou || consultandoRest) return;
      consultandoRest = true;
      ultimaConsultaRestPerf = agoraMonotonico();
      try {
        const res = await Dados.lerTelaoRest(salaNorm);
        if (fechou) return;
        if (res && res.ok) {
          desenharEstado(res.dado, true, false);
          if (forcarPub && !(res.dado && salaEstaAoVivo(res.dado, salaNorm))) {
            publicarPresencaOciosa(true);
          }
        } else if (!recebeuPrimeiroSnap) {
          atualizarStatusOcioso('sem sinal — tentando reconectar…');
        }
      } finally {
        consultandoRest = false;
      }
    };

    const forcarSincronizacaoTelao = function () {
      mostrarBar();
      atualizarStatusOcioso('sincronizando…');
      consultarServidorRest(true);
    };

    const aoVis = function () {
      if (document.visibilityState === 'visible') {
        pedirWake();
        consultarServidorRest(true);
      }
    };
    document.addEventListener('visibilitychange', aoVis);

    const aoOnlineRemoto = function () {
      consultarServidorRest(true);
    };
    const aoOfflineRemoto = function () {
      presencaOk = false;
      elDot.className = 'palco-dot';
      elTxt.textContent = salaNome + ' · sem Wi-Fi, aguardando reconectar…';
    };
    window.addEventListener('online', aoOnlineRemoto);
    window.addEventListener('offline', aoOfflineRemoto);

    // Desenha tela de espera inicial e busca imediatamente o estado real do servidor via HTTPS REST
    desenharEstado(null, false, false);
    consultarServidorRest(false);

    // Listener em tempo real do SDK (transições instantâneas <100ms quando o stream está ativo)
    const unsub = Dados.ouvirTelao(salaNorm, function (d, meta) {
      if (meta && meta.fromCache) return;
      desenharEstado(d, true, true);
    }, function (e) {
      console.warn('ouvirTelao sdk', e);
    });

    // Watchdog inteligente (C3/C4):
    // - Enquanto ocioso: com SDK tempo real ativo, consulta REST a cada 15s (economia de leituras) e renova presença no máx. a cada 20s
    // - Enquanto ao vivo: mede os 90s pelo relógio local (performance.now()) e usa REST só se o stream SDK ficar mudo >15s
    const intPresenca = setInterval(function () {
      if (fechou) return;
      const agora = agoraMonotonico();
      const estavaAtivoDoc = !!(ultimoDado && ultimoDado.ativo);
      const vivo = !!(ultimoDado && salaEstaAoVivo(ultimoDado, salaNorm));
      if (!recebeuPrimeiroSnap) {
        consultarServidorRest(false);
        return;
      }
      if (estavaAtivoDoc && !vivo) {
        desenharEstado(ultimoDado, true, false);
        return;
      }
      if (!vivo) {
        const intervaloRest = sdkConectado ? 15000 : 5000;
        if (agora - ultimaConsultaRestPerf >= intervaloRest) {
          consultarServidorRest(false);
        }
        if (!presencaOk || (agora - ultimaPubOkPerf >= 20000)) {
          publicarPresencaOciosa(false);
        }
      } else {
        if ((agora - ultimoPushSdkPerf > 15000) && (agora - ultimaConsultaRestPerf >= 5000)) {
          consultarServidorRest(false);
        }
      }
    }, 2500);
    const tInitServer = 0;

    const aoTecla = function (e) {
      if ((e.key === 'f' || e.key === 'F') && suportaFs) { e.preventDefault(); toggleFs(); }
      else if (e.key === 'Escape' && !document.fullscreenElement && !document.webkitFullscreenElement) { e.preventDefault(); fechar(); }
    };
    document.addEventListener('keydown', aoTecla, true);

    const fechar = function (semPop) {
      fechou = true;
      clearTimeout(tIdle);
      clearTimeout(tInitServer);
      clearInterval(intPresenca);
      try { unsub(); } catch (e) { /* ok */ }
      document.removeEventListener('keydown', aoTecla, true);
      document.removeEventListener('visibilitychange', aoVis);
      document.removeEventListener('fullscreenchange', aoFs);
      document.removeEventListener('webkitfullscreenchange', aoFs);
      window.removeEventListener('online', aoOnlineRemoto);
      window.removeEventListener('offline', aoOfflineRemoto);
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (e) { /* ok */ }
      try { if (wakeLock) wakeLock.release(); } catch (e) { /* ok */ }
      raiz.remove();
      remotoAtivo = null;
      if (!semPop) voltarHistoricoSilencioso('telao');
      else if (location.hash.indexOf('#telao') === 0 || /[?&]telao(?:=|&|$)/i.test(location.search || '')) limparUrlTelao();
    };

    document.body.appendChild(raiz);
    remotoAtivo = { fechar: fechar, sala: salaNorm };
  }

  let palcoAtivo = null;
  function abrirModoPalco(opcoesPalco) {
    opcoesPalco = (opcoesPalco && typeof opcoesPalco === 'object' && !('target' in opcoesPalco)) ? opcoesPalco : {};
    if (remotoAtivo) { remotoAtivo.fechar(true); }
    if (cadernoAtivo) { cadernoAtivo.fechar(true); }
    if (palcoAtivo) { palcoAtivo.fechar(true); }
    let m = S.missa; if (!m) return;
    if (S.missaSuja && !opcoesPalco.demoTour) salvarMissaDepois.agora();
    let montada = C.montarMissa(m.titulo, partesDaMissa(m), estiloDaMissa());
    let ehDemoTour = false;
    if (!montada.length && opcoesPalco.demoTour) {
      ehDemoTour = true;
      montada = C.montarMissa(
        m.titulo || 'Missa de Demonstração (Tour)',
        [{ k: 'entrada', nome: 'Canto de Entrada', texto: '*Alegres vamos à casa do Pai!*\n*E na alegria cantar seu louvor!*\n\nEm sua casa somos felizes\nParticipamos da ceia do amor.' }],
        estiloDaMissa()
      );
    }
    if (!montada.length) { aviso('Ainda não há slides nesta missa. Escolha as músicas primeiro.', 'erro'); return; }
    if (!ehDemoTour) {
      S.montada = montada;
      if (S.slideSel >= montada.length) S.slideSel = 0;
    }

    const op = S.palcoOp;
    const salvarOp = function () { gravarLocal('palcoOp', op); };
    const st = {
      idx: (typeof opcoesPalco.slideIdx === 'number' && opcoesPalco.slideIdx >= 0 && opcoesPalco.slideIdx < montada.length) ? opcoesPalco.slideIdx : S.slideSel,
      blackout: false,
      modoEspera: false,
      alertaTexto: '',
      mousePe: false,
      rolando: false,
      soCifra: opcoesPalco.demoTour ? false : !!op.soCifra,
      mostrarRoteiro: false,
      soMusicas: !!op.soMusicas,
      capos: Object.assign({}, lerLocal('palcoCapos_' + m.id, {}) || {}),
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
    let listaRoteiro = [];
    let vistos = {};
    let extraSeq = 0;
    roteiroDaMissa(m).forEach(function (p) {
      mapaPartes[p.k] = { parte: p, r: resolver(p, m, uso) };
    });
    const reconstruirListaRoteiro = function () {
      listaRoteiro = [];
      vistos = {};
      montada.forEach(function (x, i) {
        if (!vistos[x.parte]) {
          const info = mapaPartes[x.parte];
          const reg = {
            k: x.parte,
            nome: x.parte === 'titulo' ? 'Título' : x.nome,
            item: info && info.r.tipo === 'item' ? info.r.item : null,
            parteObj: info ? info.parte : null,
            extra: !!(info && info.extra),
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
    };
    reconstruirListaRoteiro();

    const el = h('div', { class: 'palco', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Modo Palco' });
    const elRelogio = h('span', { class: 'palco-relogio' });
    const elDotTelao = h('span', { class: 'palco-dot' });
    const btTelao = h('button', { id: 'p-bt-telao', class: 'bt bt-so-desktop', type: 'button', title: 'Abre uma janela limpa no mesmo computador para arrastar ao projetor (Tela 2 HDMI)', onclick: function (e) { e.currentTarget.blur(); abrirTelao(); } }, elDotTelao, h('span', { id: 'p-telao-txt' }, 'HDMI'));

    const podeRemoto = Dados.modo === 'firebase' && !!Dados.fb;
    const elSalaTag = h('span', { class: 'palco-sala-tag' }, 'Local · Ensaio');
    const elDotTx = h('span', { class: 'palco-dot' });
    const btTx = podeRemoto ? h('button', { id: 'p-bt-tx', class: 'bt', type: 'button', title: ehUsuarioAprovado() ? 'Escolhe a sala do projetor e transmite os slides ao vivo' : 'Entre com uma conta aprovada para transmitir ao projetor', onclick: function (e) { e.currentTarget.blur(); if (!ehUsuarioAprovado()) { aviso('Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.', 'erro'); abrirModalConta(); return; } if (st.transmitindo) alternarTransmitir(false); else abrirModalSalaPalco('transmitir'); } }, elDotTx, h('span', { id: 'p-tx-txt' }, ehUsuarioAprovado() ? 'Transmitir Telão' : rotuloSemPermissao('transmitir'))) : null;
    const btLinkTx = podeRemoto ? h('button', { class: 'bt oculto', type: 'button', title: 'Copiar link do Telão Remoto desta sala', onclick: async function (e) {
      e.currentTarget.blur();
      const url = linkTelaoRemoto(st.salaAtual);
      try { await navigator.clipboard.writeText(url); aviso('Link de ' + nomeDaSala(st.salaAtual) + ' copiado.'); }
      catch (err) { aviso('Abra no projetor: ' + url); }
    } }, '🔗 Link Telão') : null;
    const elDotSeg = h('span', { class: 'palco-dot' });
    const btSeguir = podeRemoto ? h('button', { id: 'p-bt-seguir', class: 'bt', type: 'button', title: 'Acompanha automaticamente o slide que outro músico estiver transmitindo (sua cifra muda junto)', onclick: function (e) { e.currentTarget.blur(); if (st.seguindo) alternarSeguir(false); else abrirModalSalaPalco('seguir'); } }, elDotSeg, h('span', { id: 'p-seg-txt' }, 'Seguir ao vivo')) : null;

    const btEspera = h('button', { id: 'p-bt-espera', class: 'bt', type: 'button', title: 'Exibe o brasão da paróquia no telão antes/depois da missa (atalho: W)', onclick: function (e) { e.currentTarget.blur(); alternarEspera(); } }, 'Espera (W)');
    const btAlerta = h('button', { id: 'p-bt-alerta', class: 'bt', type: 'button', title: 'Envia um aviso discreto no rodapé do telão sem sair do slide atual', onclick: function (e) { e.currentTarget.blur(); abrirModalAlertaPalco(); } }, 'Aviso');
    const btPreto = h('button', { id: 'p-bt-preto', class: 'bt', type: 'button', title: 'Deixa o telão todo preto sem perder o slide atual (atalho: B)', onclick: function (e) { e.currentTarget.blur(); alternarBlackout(); } }, 'Tela preta (B)');
    const btPe = h('button', { id: 'p-bt-pe', class: 'bt bt-so-desktop', type: 'button', title: 'Ativa o controle pelo pé (mouse ou pedal): clique esquerdo avança, direito volta (atalho: M)', onclick: function (e) { e.currentTarget.blur(); alternarMousePe(); } }, 'Pedal (M)');
    const btSoCifra = h('button', { id: 'p-bt-socifra', class: 'bt' + (st.soCifra ? ' ativo' : ''), type: 'button', title: 'Oculta o painel de slides para a banda ver a cifra em tela inteira (atalho: C)', onclick: function (e) { e.currentTarget.blur(); alternarSoCifra(); } }, 'Só cifra');
    const btRotMob = h('button', { id: 'p-bt-rot-mob', class: 'bt bt-palco-rot', type: 'button', title: 'Mostrar ou ocultar o Roteiro da missa e + Canto extra (atalho: L)', onclick: function (e) { e.currentTarget.blur(); if (window.innerWidth >= 1020 && !st.soCifra) alternarRoteiroDesktop(); else abrirRoteiroMobile(); } }, '📋 Roteiro');
    const btTemaPalco = h('button', { class: 'bt', type: 'button', title: 'Alternar entre Modo Claro e Modo Escuro', onclick: function (e) {
      e.currentTarget.blur();
      alternarTema();
      btTemaPalco.textContent = temaEfetivo() === 'dark' ? '☀️' : '🌙';
    } }, temaEfetivo() === 'dark' ? '☀️' : '🌙');
    const btSair = h('button', { class: 'bt mini bt-palco-sair', type: 'button', title: 'Sair do Modo Palco (atalho: Esc)', onclick: function () { fechar(); } }, '← Sair');

    const elAvisoVivo = h('div', { class: 'palco-aviso-vivo oculto' });
    const elCifraCab = h('div', { class: 'palco-cifra-cab' });
    const elCifraCorpo = h('div', { class: 'palco-cifra-corpo' });
    const elSlideAtualBox = h('div', { class: 'palco-slide-atual' });
    const elBadgeAr = h('span', { class: 'palco-badge-ar' }, 'NO AR');
    const elContAr = h('span', null);
    const btAnt = h('button', { class: 'bt', type: 'button', onclick: function (e) { e.currentTarget.blur(); voltarOuRolar(); } }, '‹ Anterior');
    const btProx = h('button', { class: 'bt primario', type: 'button', onclick: function (e) { e.currentTarget.blur(); avancarOuRolar(); } }, 'Próximo ›');
    const btIni = h('button', { class: 'bt', id: 'p-bt-inicio', type: 'button', title: 'Volta ao começo da música atual (atalho: I)', onclick: function (e) { e.currentTarget.blur(); inicioDaMusica(); } }, '⏮ Início');
    const btRef = h('button', { class: 'bt', id: 'p-bt-refrao', type: 'button', title: 'Vai para o refrão (atalho: F)', onclick: function (e) { e.currentTarget.blur(); irRefrao(); } }, 'Refrão');
    const btEst = h('button', { class: 'bt', id: 'p-bt-estrofe', type: 'button', title: 'Vai para a próxima estrofe que ainda não foi cantada (atalho: E)', onclick: function (e) { e.currentTarget.blur(); irEstrofe(); } }, 'Estrofe ›');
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
      h('div', { class: 'palco-tit' }, btSair, h('strong', null, m.titulo || 'Missa'), elSalaTag, elRelogio),
      h('div', { class: 'palco-ctrl' }, btRotMob, btTx, btLinkTx, btSeguir, btTelao, btTemaPalco)));
    el.appendChild(elAvisoVivo);

    el.appendChild(h('div', { class: 'palco-corpo' },
      elRoteiro,
      h('section', { class: 'palco-cifra', 'aria-label': 'Cifra da música atual' }, elCifraCab, elCifraCorpo),
      h('aside', { class: 'palco-dir', 'aria-label': 'Controle dos slides' },
        h('div', { class: 'palco-card palco-card-ar' },
          h('div', { class: 'palco-card-cab' }, elBadgeAr, elContAr),
          elSlideAtualBox,
          h('div', { class: 'palco-nav-bts' }, btAnt, btProx),
          h('div', { class: 'palco-musica-bts' }, btIni, btRef, btEst),
          h('div', { class: 'palco-vivo-bts' }, btEspera, btPreto, btAlerta, btPe)),
        h('div', { class: 'palco-card palco-card-prox' },
          h('div', { class: 'palco-card-cab' }, h('span', null, 'Próximo slide')),
          elProxSlide),
        h('div', { class: 'palco-dica' }, '← / →: Slides · I: Início da música · F: Refrão · E: Estrofe · L: Roteiro · W: Espera · B: Preta · C: Só cifra · R: Rolar'))));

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
      if (e.button === 0) avancarOuRolar();
      else if (e.button === 2) voltarOuRolar();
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
      if (t) t.textContent = aberto ? 'HDMI ativo' : 'HDMI';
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
        heartbeat: '__SERVER_TS__',
        idx: st.idx,
        total: montada.length,
        parte: cur ? cur.parte : '',
        parteNome: cur ? cur.nome : '',
        parteIdx: cur && typeof cur.parteIdx === 'number' ? cur.parteIdx : -1,
        separador: !!(cur && cur.separador),
        textoNorm: cur ? (cur.textoNorm || '') : '',
        blackout: !!st.blackout,
        modoEspera: !!st.modoEspera,
        esperaTexto: estilo().msgEspera || paroquia().nome || PAROQUIA_PADRAO.nome,
        transicaoSuave: estilo().transicaoSuave !== false,
        alertaTexto: st.alertaTexto || '',
        corDestaque: corDestaque() || '',
        desenho: (st.blackout || st.modoEspera || !cur) ? { branco: true, pt: 0, formas: [] } : cur.desenho,
        emissorId: st.emissorId,
        seq: st.seqRemoto
      };
    };

    // Fila serial com reconexão automática caso o Wi-Fi oscile durante a missa
    let tRetryRemoto = 0;
    let falhasRemoto = 0;
    const drenarEnvioRemoto = async function () {
      if (!podeRemoto || st.enviandoRemoto) return;
      st.enviandoRemoto = true;
      try {
        while (st.pendenteRemoto && st.transmitindo) {
          st.pendenteRemoto = false;
          const payload = montarPayloadRemoto(true);
          try {
            await Dados.enviarTelao(st.salaAtual, payload);
            st.txConfirmadoIdx = Number(payload.idx);
            st.txConfirmadoBlk = !!payload.blackout;
            atualizarContadorAr();
            if (falhasRemoto > 0) {
              falhasRemoto = 0;
              elAvisoVivo.className = 'palco-aviso-vivo oculto';
              limpa(elAvisoVivo);
              aviso('Conexão com o Telão restabelecida!');
            }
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
            falhasRemoto++;
            elAvisoVivo.className = 'palco-aviso-vivo erro';
            elAvisoVivo.textContent = '📡 Wi-Fi oscilou — reconectando ao Telão automaticamente…';
            clearTimeout(tRetryRemoto);
            const espera = Math.min(4000, 1000 * falhasRemoto);
            tRetryRemoto = setTimeout(function () {
              if (st.transmitindo) agendarEnvioRemoto();
            }, espera);
            break;
          }
        }
      } finally {
        st.enviandoRemoto = false;
        if (st.pendenteRemoto && st.transmitindo && falhasRemoto === 0) drenarEnvioRemoto();
      }
    };
    const aoOnlinePalco = function () {
      if (st.transmitindo) {
        clearTimeout(tRetryRemoto);
        agendarEnvioRemoto();
      }
    };
    const aoOfflinePalco = function () {
      if (st.transmitindo) {
        elAvisoVivo.className = 'palco-aviso-vivo erro';
        elAvisoVivo.textContent = '📡 Sem internet — assim que o Wi-Fi voltar, o slide atual será reenviado sozinho.';
      }
    };
    window.addEventListener('online', aoOnlinePalco);
    window.addEventListener('offline', aoOfflinePalco);

    const agendarEnvioRemoto = function () {
      if (!st.transmitindo) return;
      gravarSessao('palcoTxAtiva', { sala: st.salaAtual, missaId: m.id, idx: st.idx, titulo: m.titulo || 'Missa', salvoEm: Date.now() });
      st.pendenteRemoto = true;
      atualizarContadorAr();
      drenarEnvioRemoto();
    };

    const atualizarBotoesRemoto = function () {
      if (btTx) {
        btTx.classList.toggle('ativo', st.transmitindo);
        elDotTx.className = 'palco-dot' + (st.transmitindo ? ' live' : '');
        const t = $('#p-tx-txt', btTx);
        if (t) t.textContent = st.transmitindo ? ('Ao vivo · ' + nomeDaSala(st.salaAtual)) : (ehUsuarioAprovado() ? 'Transmitir Telão' : rotuloSemPermissao('transmitir'));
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
      if (!st.seguindo) {
        elAvisoVivo.className = 'palco-aviso-vivo oculto';
        limpa(elAvisoVivo);
      }
      if (st.transmitindo) {
        falhasRemoto = 0;
        clearTimeout(tRetryRemoto);
        st.inicioTxPerf = agoraMonotonico();
        st.txConfirmouProprio = false;
        st.unsubTx = Dados.ouvirTelao(st.salaAtual, function (d, meta) {
          if (!st.transmitindo || !d || (meta && meta.fromCache)) return;
          if (d.ativo && d.emissorId === st.emissorId) {
            st.txConfirmouProprio = true;
            st.txConfirmadoIdx = Number(d.idx);
            st.txConfirmadoBlk = !!d.blackout;
            atualizarContadorAr();
          } else if (!d.ativo && (st.txConfirmouProprio || (agoraMonotonico() - st.inicioTxPerf > 3500))) {
            st.transmitindo = false;
            st.pendenteRemoto = false;
            encerrarOuvinteTx();
            atualizarBotoesRemoto();
            elAvisoVivo.className = 'palco-aviso-vivo erro';
            elAvisoVivo.textContent = '⚠️ A transmissão para ' + nomeDaSala(st.salaAtual) + ' foi desativada no servidor. Clique em "Transmitir Telão" para retomar.';
            aviso('Atenção: a transmissão para ' + nomeDaSala(st.salaAtual) + ' foi interrompida no servidor!', 'erro');
          } else if (d.ativo && d.emissorId && d.emissorId !== st.emissorId && (st.txConfirmouProprio || (agoraMonotonico() - st.inicioTxPerf > 1500))) {
            st.transmitindo = false;
            st.pendenteRemoto = false;
            encerrarOuvinteTx();
            atualizarBotoesRemoto();
            aviso((d.operadorNome || 'Outro aparelho') + ' assumiu o Telão de ' + nomeDaSala(st.salaAtual) + '. Transmissão pausada aqui.', 'erro');
          }
        });
        st.heartbeatInt = setInterval(function () {
          if (!st.transmitindo) return;
          Dados.enviarTelao(st.salaAtual, { heartbeat: '__SERVER_TS__' }, true).catch(function () {});
        }, 15000);
        gravarSessao('palcoTxAtiva', { sala: st.salaAtual, missaId: m.id, idx: st.idx, titulo: m.titulo || 'Missa', salvoEm: Date.now() });
        agendarEnvioRemoto();
        aviso('Transmitindo ao vivo para ' + nomeDaSala(st.salaAtual) + '!');
      } else {
        gravarSessao('palcoTxAtiva', null);
        Dados.enviarTelao(salaAnterior, montarPayloadRemoto(false)).catch(function () {});
        aviso('Transmissão para ' + nomeDaSala(salaAnterior) + ' encerrada.');
      }
    };

    const abrirModalSalaPalco = async function (intencao) {
      if (!podeRemoto) return;
      const salas = salasTelao();
      let modalAberto = true;
      const unsubs = [];
      let intPollSalas = 0;
      const limparOuvintes = function () {
        modalAberto = false;
        if (intPollSalas) { clearInterval(intPollSalas); intPollSalas = 0; }
        while (unsubs.length) {
          const u = unsubs.pop();
          try { u(); } catch (e) {}
        }
      };

      const wrap = h('div', { class: 'pin-form' }, h('p', { class: 'apagado' }, 'Verificando status das salas ao vivo…'));
      abrirJanela(intencao === 'transmitir' ? 'Transmitir para o Telão' : 'Seguir Telão ao vivo', wrap, { onCleanup: limparOuvintes });

      const estados = await Promise.all(salas.map(async function (sl) {
        const d = await Dados.lerTelao(sl.id);
        return { sala: sl, dado: d };
      }));
      if (!modalAberto) return;

      // Se for "seguir" e houver apenas 1 sala ao vivo, conecta direto sem clique extra
      if (intencao === 'seguir') {
        const vivas = estados.filter(function (x) { return salaEstaAoVivo(x.dado, x.sala.id); });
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
        const ocupada = salaEstaAoVivo(d, sl.id) && d.emissorId !== st.emissorId;
        const mesmoOperador = !!(ocupada && d && d.operadorUid && Dados.usuario && d.operadorUid === Dados.usuario.uid);
        const podeAssumir = ehAdmin() || mesmoOperador;
        const pinTela = (!ocupada && telaoEstaOnline(d, sl.id)) ? String(d.codigoPareamento) : '';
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
          if (v !== pinTela) { erroCod.textContent = 'Código incorreto. Confira os 4 dígitos exibidos na tela do projetor.'; inpCod.select(); return; }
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

      const lista = h('div', { class: 'sala-lista' });
      const desenharListaSalas = function () {
        if (!modalAberto) return;
        limpa(lista);
        estados.forEach(function (item) {
          const sl = item.sala, d = item.dado;
          const ocupada = salaEstaAoVivo(d, sl.id) && d.emissorId !== st.emissorId;
          const telaPronta = !ocupada && telaoEstaOnline(d, sl.id);
          const cls = ocupada ? ' ocupada' : (telaPronta ? ' online' : '');
          const badge = ocupada
            ? h('span', { class: 'sala-badge ocupada' }, h('i', { class: 'sala-dot' }), 'Ao vivo · ' + (d.operadorNome || 'Em uso'))
            : (telaPronta
              ? h('span', { class: 'sala-badge pronta' }, h('i', { class: 'sala-dot' }), 'Projetor pronto')
              : h('span', { class: 'sala-badge livre' }, h('i', { class: 'sala-dot' }), 'Livre'));
          const det = ocupada
            ? (d.titulo ? (d.titulo + ' · Slide ' + ((d.idx || 0) + 1) + '/' + (d.total || '?')) : 'Transmissão ativa nesta sala')
            : (telaPronta ? (estilo().exigirPareamento !== false ? 'Aguardando código de pareamento exibido na tela' : 'Telão aberto e pronto para receber slides') : 'Nenhum projetor aberto agora · você pode iniciar antes');
          const acoes = h('div', { class: 'sala-acoes' });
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
            h('div', { class: 'sala-info' },
              h('div', { class: 'sala-tit-row' }, h('strong', null, sl.nome), badge),
              h('small', null, det)),
            acoes));
        });
      };

      limpa(wrap);
      wrap.appendChild(h('p', { class: 'apagado' }, intencao === 'transmitir'
        ? 'Escolha para qual sala você vai enviar os slides. O status atualiza em tempo real assim que o projetor/celular abrir o Telão.'
        : 'Escolha qual sala você quer acompanhar. Suas cifras vão mudar automaticamente conforme os slides passam no telão.'));
      wrap.appendChild(lista);
      desenharListaSalas();

      // Escuta em tempo real + consulta direta ao servidor a cada 3s enquanto o modal estiver aberto
      estados.forEach(function (item) {
        const u = Dados.ouvirTelao(item.sala.id, function (novoD, meta) {
          if (!modalAberto || (meta && meta.fromCache)) return;
          item.dado = novoD;
          desenharListaSalas();
        }, function () {});
        unsubs.push(u);
      });
      intPollSalas = setInterval(function () {
        if (!modalAberto) return;
        Promise.all(estados.map(async function (item) {
          const r = await Dados.lerTelaoRest(item.sala.id);
          if (r && r.ok) item.dado = r.dado;
        })).then(function () {
          if (modalAberto) desenharListaSalas();
        }).catch(function () {});
      }, 3000);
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

    const encerrarSeguir = function () {
      if (st.unsubSeguir) { try { st.unsubSeguir(); } catch (e) { /* ok */ } st.unsubSeguir = null; }
      if (st.pollSeguirInt) { clearInterval(st.pollSeguirInt); st.pollSeguirInt = 0; }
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
      encerrarSeguir();
      st.remotoDesenho = null;
      elAvisoVivo.classList.add('oculto');
      limpa(elAvisoVivo);
      st.seguindo = novo;
      atualizarBotoesRemoto();
      if (!st.seguindo) { atualizarTelaPalco(); aviso('Modo seguir ao vivo desativado.'); return; }
      aviso('Seguindo ' + nomeDaSala(st.salaAtual) + ': sua cifra vai acompanhar o telão (não precisa cadastro).');
      let segEmissor = '', segSeq = -1, ultimoPushSeg = 0, buscandoRestSeg = false;

      const aplicarDadoSeguir = function (d, viaSdk) {
        if (!st.seguindo || !d || !salaEstaAoVivo(d, st.salaAtual) || d.emissorId === st.emissorId) return;
        if (viaSdk) ultimoPushSeg = Date.now();
        if (d.emissorId && typeof d.seq === 'number') {
          if (d.emissorId === segEmissor && d.seq <= segSeq) return;
          segEmissor = d.emissorId;
          segSeq = d.seq;
        }
        if (d.missaId && d.missaId !== m.id) {
          const outra = Dados.missas.get(d.missaId);
          limpa(elAvisoVivo);
          elAvisoVivo.appendChild(h('span', null, 'Ao vivo em ' + nomeDaSala(st.salaAtual) + ': ', h('strong', null, d.titulo || 'outra missa')));
          elAvisoVivo.appendChild(h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
            const alvo = outra || await Dados.lerMissa(d.missaId);
            if (!alvo) { aviso('Não foi possível carregar essa missa agora.', 'erro'); return; }
            fechar();
            abrirMissa(alvo);
            setTimeout(function () { abrirModoPalco({ seguir: true, sala: st.salaAtual }); }, 60);
          } }, 'Abrir e acompanhar'));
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
      };

      const consultarSeguirRest = function () {
        if (!st.seguindo || buscandoRestSeg) return;
        buscandoRestSeg = true;
        Dados.lerTelaoRest(st.salaAtual).then(function (r) {
          if (r && r.ok && r.dado) aplicarDadoSeguir(r.dado, false);
        }).catch(function () {}).finally(function () { buscandoRestSeg = false; });
      };

      consultarSeguirRest();
      st.unsubSeguir = Dados.ouvirTelao(st.salaAtual, function (d, meta) {
        if (meta && meta.fromCache) return;
        aplicarDadoSeguir(d, true);
      }, function (e) {
        if (e && e.code === 'permission-denied') {
          st.seguindo = false;
          encerrarSeguir();
          atualizarBotoesRemoto();
          aviso('Falta liberar a coleção "telao" nas Regras do Firestore.', 'erro');
        }
      });
      st.pollSeguirInt = setInterval(function () {
        if (!st.seguindo) return;
        if (Date.now() - ultimoPushSeg > 10000) consultarSeguirRest();
      }, 2500);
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
        const usarFadeProj = estilo().transicaoSuave !== false;
        if (st.modoEspera) {
          const esp = wdoc.createElement('div');
          esp.className = 'proj-espera' + (usarFadeProj ? ' fade-in' : '');
          const br = $('#brasao');
          if (br) { const im = wdoc.createElement('img'); im.src = br.src; esp.appendChild(im); }
          const h1 = wdoc.createElement('h1'); h1.textContent = estilo().msgEspera || paroquia().nome || PAROQUIA_PADRAO.nome; esp.appendChild(h1);
          if (m.titulo) { const p = wdoc.createElement('p'); p.textContent = m.titulo; esp.appendChild(p); }
          box.appendChild(esp);
        } else {
          const cur = montada[st.idx];
          const des = (st.blackout || !cur) ? { branco: true, pt: 0, formas: [] } : cur.desenho;
          const slEl = elSlideNoDoc(wdoc, des);
          if (usarFadeProj) slEl.classList.add('fade-in');
          box.appendChild(slEl);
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
        '#proj-bar{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:12px;padding:8px 14px;border-radius:10px;background:rgba(20,20,18,.92);border:1px solid rgba(255,255,255,.14);color:#F2EFE9;font:500 13.5px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.6);transition:opacity .3s}' +
        '#proj-bar button{padding:6px 13px;border-radius:6px;border:0;background:#1E6046;color:#FFFFFF;font:600 13px inherit;cursor:pointer}' +
        '#proj-bar.oculto{opacity:0;pointer-events:none}:fullscreen #proj-bar{display:none!important}' +
        '.proj-espera{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;text-align:center;background:radial-gradient(ellipse 72% 66% at 50% 42%,#1E1C17 0%,#10100D 54%,#060605 100%);color:#FFFFFF;padding:5%}' +
        '.proj-espera img{width:172px;height:172px;border-radius:50%;background:#FBF9E9;box-shadow:0 0 0 2px rgba(212,174,84,.5),0 0 60px rgba(212,174,84,.14),0 18px 46px rgba(0,0,0,.75)}' +
        '.proj-espera h1{margin:0;font:700 42px/1.15 Georgia,"Times New Roman",serif;color:#FFFFFF}.proj-espera p{margin:0;font:400 22px/1.3 -apple-system,"Segoe UI",Arial,sans-serif;color:rgba(242,239,233,.68)}' +
        '.proj-alerta{position:absolute;left:3%;right:3%;bottom:3.5%;padding:14px 24px;border-radius:8px;background:rgba(16,16,14,.95);border:1px solid rgba(255,255,255,.16);border-left:5px solid var(--sl-az,#D4AE54);color:#fff;text-align:center;font:600 28px/1.25 -apple-system,"Segoe UI",Arial,sans-serif;box-shadow:0 12px 36px rgba(0,0,0,.75)}' +
        '@keyframes projFade{from{opacity:0}to{opacity:1}}.fade-in{animation:projFade .26s ease-out}' +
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
      if (b) { b.classList.remove('ativo'); b.textContent = '▶'; }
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
      if (b) { b.classList.add('ativo'); b.textContent = '⏸'; }
      st.raf = requestAnimationFrame(passoRolagem);
    };

    // Render da cifra da parte atual (com destaque por estrofe — vale para músicas do banco e para Salmo/Aclamação)
    let estrofesAtuais = [];
    let estrofesNorm = [];
    let blocosTexto = [];   // texto sem cifra: [{ el, slide, tipo }] na ordem da oração
    const contaTexto = function (d) { return !!d && !d.separador && !d.desenho.branco; };
    /** Texto fixo (e música sem cifra) em blocos, um por slide. O Salmo fica de fora: no telão ele é só o refrão. */
    const montarBlocosTexto = function (info, parteK) {
      blocosTexto = [];
      if (!info || !info.r || (info.parte && info.parte.k === 'salmo')) return null;
      const txt = textoSlidesDaParte(info.parte, m, info.r); if (!String(txt || '').trim()) return null;
      const caixaTxt = h('div', { class: 'palco-texto' });
      const poe = function (el, slide, tipo) { caixaTxt.appendChild(el); blocosTexto.push({ el: el, slide: slide, tipo: tipo }); };
      const completo = info.r.tipo === 'item' && info.r.item ? String(info.r.item.completo || '').trim() : '';
      const f = completo ? C.fatiarCompleto(completo, txt) : null;
      if (f && f.achados) {
        const slides = C.parseTexto(txt).filter(function (s) { return !s.branco; });
        const falta = f.faltando.map(function (x) { return x.slide; }).concat(f.mudos).sort(function (a, b) { return a - b; });
        const poeFalta = function (ate) { while (falta.length && falta[0] < ate) { const n = falta.shift(); poe(blocoDoSlide(slides[n]), n, 'povo'); } };
        f.blocos.forEach(function (bl) {
          if (bl.tipo === 'povo' && bl.slide >= 0) poeFalta(bl.slide);
          poe(h('div', { class: 'palco-est palco-tx ' + bl.tipo }, bl.paras.map(function (x) { return h('p', null, x.t); })), bl.slide, bl.tipo);
        });
        poeFalta(1e9);
        return caixaTxt;
      }
      C.apararBrancos(C.parseTexto(txt)).filter(function (s) { return !s.branco; }).forEach(function (s, i) { poe(blocoDoSlide(s), i, 'povo'); });
      return blocosTexto.length ? caixaTxt : null;
    };
    const blocoDoSlide = function (s) {
      return h('div', { class: 'palco-est palco-tx povo' }, s.linhas.map(function (l) {
        return l.k === 'v' ? null : h('p', { class: l.k === 'f' ? 'fala' : (l.k === 't' ? 'tit' : (l.b ? 'forte' : '')) }, C.textoDaLinha(l));
      }), !s.linhas.length && s.imagens.length ? h('p', { class: 'fala' }, '(imagem)') : null);
    };
    const resolverVivo = function (parteK) {
      const info = mapaPartes[parteK];
      if (!info) return null;
      if (info.extra) return info;
      info.r = resolver(info.parte, m, uso);
      return info;
    };
    const medirMaxColsPalco = function () {
      const wCorpo = elCifraCorpo.clientWidth || Math.max(260, window.innerWidth - 22);
      const ehEstreito = window.innerWidth <= 960;
      const duasCol = op.colunas === 2 && !ehEstreito;
      const padH = window.innerWidth <= 640 ? 32 : 64;
      const wCol = duasCol ? ((wCorpo - 28) / 2) : wCorpo;
      let wDisp = Math.max(150, wCol - padH);
      const fsPx = op.fs || (window.innerWidth <= 640 ? 14 : 16);
      let charW = fsPx * 0.61;
      try {
        const probe = document.createElement('span');
        probe.className = 'cf-pre';
        probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;white-space:pre;font-size:' + fsPx + 'px;padding:0;margin:0;border:0;';
        probe.textContent = '0123456789';
        const estr = document.createElement('div');
        estr.className = 'palco-est';
        estr.style.visibility = 'hidden';
        estr.appendChild(probe);
        elCifraCorpo.appendChild(estr);
        const w10 = probe.getBoundingClientRect().width;
        const cs = window.getComputedStyle(estr);
        const wReal = estr.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
        estr.remove();
        if (wReal > 100) wDisp = Math.floor(wReal) - 2;
        if (w10 > 20) charW = w10 / 10;
      } catch (eProbe) { /* fallback */ }
      return Math.max(20, Math.floor(wDisp / Math.max(4, charW)));
    };

    const desenharCifraPalco = function (forcarTopo) {
      const cur = montada[st.idx];
      const parteK = cur ? cur.parte : '';
      const info = resolverVivo(parteK);
      const cf = info ? cifraDaParte(info.parte, m, info.r) : null;
      const temCifra = !!(cf && cf.cifra && cf.cifra.trim());
      const item = cf ? cf.item : null;

      const fsEfetivo = op.fs || (window.innerWidth <= 640 ? 14 : 16);
      elCifraCorpo.style.setProperty('--p-fs', fsEfetivo + 'px');
      elCifraCorpo.classList.toggle('duas-col', op.colunas === 2 && temCifra);

      const mudouParte = st.parteAtualCifra !== parteK;
      const scrollAnt = (!mudouParte && !forcarTopo) ? elCifraCorpo.scrollTop : 0;
      if (mudouParte || forcarTopo) {
        pararRolagem();
        st.parteAtualCifra = parteK;
        st.ultimaEstrofeAtiva = -1;
      }

      limpa(elCifraCab);
      limpa(elCifraCorpo);
      estrofesAtuais = [];
      estrofesNorm = [];
      blocosTexto = [];

      const tituloParte = parteK === 'titulo' ? 'Abertura' : (info ? info.parte.nome : (cur ? cur.nome : ''));
      const tituloMusica = cf ? cf.titulo : (parteK === 'titulo' ? (m.titulo || 'Celebração') : tituloParte);

      const capoAtual = Number(st.capos[parteK] || 0);
      const ferr = h('div', { class: 'palco-cifra-ferr' });
      if (temCifra && info) {
        const fonteTom = item || { titulo: cf.titulo, tom: cf.tomOrig, cifra: cf.cifra };
        const ct = controleTomParte(info.parte, m, fonteTom, false, function () { desenharCifraPalco(false); desenharRoteiroPalco(); });
        if (ct) ferr.appendChild(ct);
        if (cf.tomOrig) {
          const selCapo = h('select', { class: 'sel-capo' + (capoAtual ? ' ativo' : ''), 'aria-label': 'Capotraste (só no seu aparelho)', title: 'Mostra os acordes no formato do capotraste sem mudar o tom da missa',
            onchange: function (e) { const v = Number(e.target.value) || 0; if (v) st.capos[parteK] = v; else delete st.capos[parteK]; gravarLocal('palcoCapos_' + m.id, st.capos); desenharCifraPalco(false); } },
            [0, 1, 2, 3, 4, 5, 6, 7].map(function (n) {
              return h('option', { value: String(n), selected: n === capoAtual }, n === 0 ? 'Capo' : ('C' + n));
            }));
          ferr.appendChild(selCapo);
        }
      }
      ferr.appendChild(h('div', { class: 'palco-seg' },
        h('button', { class: 'bt mini', type: 'button', title: 'Diminuir letra da cifra', onclick: function (e) { e.currentTarget.blur(); op.fs = Math.max(11, fsEfetivo - 1); salvarOp(); desenharCifraPalco(false); } }, 'A−'),
        h('button', { class: 'bt mini', type: 'button', title: 'Aumentar letra da cifra', onclick: function (e) { e.currentTarget.blur(); op.fs = Math.min(26, fsEfetivo + 1); salvarOp(); desenharCifraPalco(false); } }, 'A+')));
      btSoCifra.className = 'bt mini' + (st.soCifra ? ' ativo' : '');
      ferr.appendChild(btSoCifra);
      if (temCifra) {
        ferr.appendChild(h('button', { class: 'bt mini' + (op.colunas === 2 ? ' ativo' : ''), type: 'button', title: 'Alternar entre 1 e 2 colunas', onclick: function (e) { e.currentTarget.blur(); op.colunas = op.colunas === 2 ? 1 : 2; salvarOp(); desenharCifraPalco(false); } }, op.colunas === 2 ? '1 col' : '2 col'));
        const lblVel = h('span', { class: 'palco-vel', title: 'Velocidade da rolagem (1 a 5)' }, (op.vel || 2) + 'x');
        ferr.appendChild(h('div', { class: 'palco-rolar-grp' },
          h('button', { class: 'bt mini' + (st.rolando ? ' ativo' : ''), id: 'p-bt-rolar', type: 'button', title: 'Rolagem automática da cifra (atalho: R)', onclick: function (e) { e.currentTarget.blur(); alternarRolagem(); } }, st.rolando ? '⏸' : '▶'),
          h('button', { class: 'bt mini', type: 'button', title: 'Mais devagar', onclick: function (e) { e.currentTarget.blur(); op.vel = Math.max(1, (op.vel || 2) - 1); salvarOp(); lblVel.textContent = op.vel + 'x'; } }, '−'),
          lblVel,
          h('button', { class: 'bt mini', type: 'button', title: 'Mais rápido', onclick: function (e) { e.currentTarget.blur(); op.vel = Math.min(5, (op.vel || 2) + 1); salvarOp(); lblVel.textContent = op.vel + 'x'; } }, '+')));
      }
      const linkMidia = item && item.link ? normalizarLinkMidia(item.link) : '';
      if (linkMidia) {
        ferr.appendChild(h('a', { class: 'bt mini', href: linkMidia, target: '_blank', rel: 'noopener noreferrer', title: 'Ouvir áudio / vídeo de referência em nova aba' }, '🎧'));
      }
      if (temCifra) {
        if (info && info.parte.k === 'salmo' && info.r && info.r.tipo === 'texto') {
          ferr.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Editar estrofes do Salmo (só p/ músico)', onclick: function (e) { e.currentTarget.blur(); abrirEstrofesDaParte(info.parte, function () { desenharCifraPalco(false); }); } }, 'Estrofes'));
        }
        if (cf.origem === 'texto' && info) {
          ferr.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Editar cifra desta parte', 'aria-label': 'Editar cifra', onclick: function (e) { e.currentTarget.blur(); abrirCifraDaParte(info.parte, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } }, '✎'));
        } else if (item && podeEditarItem(item)) {
          ferr.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Editar cifra desta música no banco', 'aria-label': 'Editar cifra', onclick: function (e) { e.currentTarget.blur(); abrirCifraDoItem(item, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } }, '✎'));
        }
        ferr.appendChild(h('button', { class: 'bt quieto mini', type: 'button', title: 'Voltar cifra ao topo', 'aria-label': 'Voltar ao topo', onclick: function (e) { e.currentTarget.blur(); elCifraCorpo.scrollTop = 0; } }, '↑'));
      }

      const tomOrig = temCifra ? cf.tomOrig : '';
      const tomSoando = (temCifra && info) ? tomDaParte(info.parte, m, { tom: tomOrig, cifra: cf.cifra }) : '';
      const tomExibido = (tomSoando && capoAtual > 0) ? C.deslocarTom(tomSoando, -capoAtual) : tomSoando;

      elCifraCab.appendChild(h('div', { class: 'palco-cifra-tit' },
        h('small', null, tituloParte),
        h('strong', null, tituloMusica),
        (tomSoando && capoAtual > 0) ? h('span', { class: 'palco-capo-tag' }, 'Soando em ' + tomSoando + ' · Capo ' + capoAtual + ' (formato ' + tomExibido + ')') : null,
        cur && cur.separador ? h('span', { class: 'palco-aviso-preto' }, 'Telão preto · próxima música pronta abaixo') : null));
      elCifraCab.appendChild(ferr);

      if (temCifra) {
        const textoFinal = (tomOrig && tomExibido) ? C.transporCifra(cf.cifra, tomOrig, tomExibido) : cf.cifra;
        const maxCols = medirMaxColsPalco();
        const blocos = C.limparTextoCifra(textoFinal).replace(/\s+$/, '').split(/\n\s*\n/).filter(function (b) { return b.trim(); });
        blocos.forEach(function (bloco) {
          const blocoAjustado = C.quebrarCifraPorLargura(bloco, maxCols);
          const dEst = h('div', { class: 'palco-est' }, elCifraPre(blocoAjustado));
          estrofesAtuais.push(dEst);
          estrofesNorm.push(C.normalizar(letrasDaEstrofeCifra(bloco)));
          elCifraCorpo.appendChild(dEst);
        });
        if (mudouParte || forcarTopo) elCifraCorpo.scrollTop = 0;
        else if (scrollAnt > 0) elCifraCorpo.scrollTop = scrollAnt;
      } else {
        const txtEfPalco = (info && info.r) ? textoSlidesDaParte(info.parte, m, info.r) : '';
        const textoBase = txtEfPalco ? C.textoPuro(txtEfPalco) : textoDoDesenho(cur && cur.desenho);
        const estSolo = (info && info.r && info.r.estrofes && info.r.estrofes.trim()) ? ('\n\n── Estrofes (só para o músico) ──\n' + info.r.estrofes.trim()) : '';
        const textoLimpo = (textoBase || '') + estSolo;
        const ehFixa = ehParteFixaSemCifra(parteK);
        const btAdd = (item && !ehFixa)
          ? h('div', null, h('button', { class: 'bt primario mini', type: 'button', onclick: function (e) { e.currentTarget.blur(); abrirCifraDoItem(item, function () { desenharCifraPalco(true); desenharRoteiroPalco(); }); } }, '+ Adicionar cifra agora'))
          : (info && info.r && info.r.tipo === 'texto' && info.parte.k !== 'preces' && info.parte.k !== 'avisos'
              ? h('div', { class: 'linha-botoes' },
                  h('button', { class: 'bt mini', type: 'button', onclick: function (e) { e.currentTarget.blur(); abrirCifraDaParte(info.parte, function () { desenharCifraPalco(true); desenharRoteiroPalco(); }); } }, '+ Adicionar cifra de ' + info.parte.nome),
                  info.parte.k === 'salmo' ? h('button', { class: 'bt mini', type: 'button', onclick: function (e) { e.currentTarget.blur(); abrirEstrofesDaParte(info.parte, function () { desenharCifraPalco(false); }); } }, info.r.estrofes ? 'Editar estrofes' : '+ Estrofes (só p/ músico)') : null)
              : null);
        elCifraCorpo.appendChild(h('div', { class: 'palco-sem-cifra-box' },
          h('span', { class: 'etiqueta' }, ehFixa ? 'Parte fixa / texto litúrgico' : (item ? 'Música sem cifra cadastrada' : 'Texto / parte litúrgica')),
          montarBlocosTexto(info, parteK) || h('pre', { class: 'palco-letra-solo' }, textoLimpo || 'Slide sem texto.'),
          btAdd));
        if (mudouParte || forcarTopo) elCifraCorpo.scrollTop = 0;
        else if (scrollAnt > 0) elCifraCorpo.scrollTop = scrollAnt;
      }
      atualizarDestaqueEstrofe();
    };

    /** Texto fixo: acende o trecho do slide no ar. No slide preto, acende a fala do padre e marca a próxima resposta. */
    const atualizarDestaqueTexto = function () {
      const cur = montada[st.idx]; if (!cur) return;
      let n = -1;
      for (let i = 0; i <= st.idx; i++) if (montada[i].parte === cur.parte && contaTexto(montada[i])) n++;
      const noAr = contaTexto(cur);
      const iAr = blocosTexto.findIndex(function (b) { return b.slide === (noAr ? n : n + 1); });
      let foco = null;
      blocosTexto.forEach(function (b, i) {
        const ativa = noAr ? i === iAr : (b.tipo === 'padre' && (iAr < 0 || i < iAr) && !blocosTexto.slice(i).some(function (x, j) { return x.slide >= 0 && x.slide <= n && (iAr < 0 || i + j < iAr); }));
        b.el.classList.toggle('ativa', ativa);
        b.el.classList.toggle('proxima', !noAr && i === iAr);
        if (ativa && !foco) foco = b.el;
      });
      if (!foco && iAr >= 0) foco = blocosTexto[iAr].el;
      const chave = cur.parte + '|' + n + '|' + noAr;
      if (foco && chave !== st.ultimoTrecho) {
        st.ultimoTrecho = chave;
        try { foco.scrollIntoView({ behavior: 'smooth', block: foco.offsetHeight > elCifraCorpo.clientHeight * 0.6 ? 'start' : 'center' }); } catch (e) { /* ok */ }
      }
    };
    const atualizarDestaqueEstrofe = function () {
      if (blocosTexto.length) { atualizarDestaqueTexto(); return; }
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
        if (st.soMusicas && (reg.k === 'titulo' || reg.k === 'preces' || reg.k === 'avisos' || ehParteFixaSemCifra(reg.k))) return;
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
            h('div', { class: 'linha-botoes' },
              h('button', { class: 'bt mini', type: 'button', onclick: function () { fecharRoteiroMobile(); abrirCantoEmergencia(); } }, '+ Canto extra'),
              h('button', { class: 'bt mini' + (st.soMusicas ? ' ativo' : ''), type: 'button', onclick: function () { st.soMusicas = !st.soMusicas; op.soMusicas = st.soMusicas; salvarOp(); abrirRoteiroMobile(); } }, st.soMusicas ? '♪ Só músicas ✓' : '♪ Só músicas'),
              h('button', { class: 'bt mini quieto', type: 'button', onclick: fecharRoteiroMobile }, 'Fechar'))),
          listaEl));
      el.appendChild(drawerRot);
    };

    const inserirCantoEmergencia = function (item) {
      if (!item || !(item.texto && item.texto.trim())) {
        aviso('Este item não tem slides cadastrados.', 'erro');
        return;
      }
      extraSeq++;
      const pk = 'extra_' + extraSeq;
      const nomeEx = 'Extra · ' + (item.titulo || 'Canto');
      const parteObj = { k: pk, nome: nomeEx, tipo: 'canto' };
      mapaPartes[pk] = { parte: parteObj, r: { tipo: 'item', item: item, ativo: true, texto: item.texto }, extra: true };
      const estM = estiloDaMissa();
      const novos = C.montarMissa('', [{ k: pk, nome: nomeEx, texto: item.texto }], Object.assign({}, estM, { pretoEntre: false, pretoNoFim: false }));
      if (!novos.length) { aviso('Não foi possível montar os slides deste canto.', 'erro'); return; }
      const inserirEm = Math.min(montada.length, st.idx + 1);
      const bloco = [];
      const curAtual = montada[st.idx];
      const proxExist = montada[inserirEm];
      const precisaAntes = estM.pretoEntre && (!curAtual || !curAtual.separador);
      const precisaDepois = estM.pretoEntre && proxExist && !proxExist.separador;
      if (precisaAntes) bloco.push({ parte: pk, nome: nomeEx, desenho: { branco: true, pt: 0, formas: [] }, separador: true });
      novos.forEach(function (s) { bloco.push(s); });
      if (precisaDepois) bloco.push({ parte: proxExist.parte, nome: proxExist.nome, desenho: { branco: true, pt: 0, formas: [] }, separador: true });
      montada.splice.apply(montada, [inserirEm, 0].concat(bloco));
      reconstruirListaRoteiro();
      const destino = precisaAntes ? (inserirEm + 1) : inserirEm;
      st.blackout = false;
      st.modoEspera = false;
      irSlide(destino);
      aviso('Canto extra "' + (item.titulo || 'Canto') + '" inserido no ar!');
    };

    const abrirCantoEmergencia = function () {
      let busca = '';
      const lista = h('div', { class: 'emerg-lista' });
      const desenharLista = function () {
        limpa(lista);
        const q = C.normalizar(busca);
        const todos = Array.from(Dados.itens.values()).filter(function (it) {
          if (!it.texto || !it.texto.trim()) return false;
          if (!q) return true;
          return C.normalizar((it.titulo || '') + ' ' + (it.obs || '') + ' ' + C.textoPuro(it.texto)).indexOf(q) >= 0;
        }).sort(function (a, b) {
          return (a.titulo || '').localeCompare(b.titulo || '', 'pt-BR');
        }).slice(0, 60);
        if (!todos.length) {
          lista.appendChild(h('p', { class: 'vazio' }, 'Nenhum canto encontrado com "' + busca + '".'));
          return;
        }
        todos.forEach(function (it) {
          const tom = tomOriginalDoItem(it);
          const pInfo = roteiro().find(function (x) { return x.k === it.parte; });
          lista.appendChild(h('button', { type: 'button', class: 'emerg-item', onclick: function () {
            fecharJanela();
            inserirCantoEmergencia(it);
          } },
            h('div', { class: 'emerg-txt' },
              h('strong', null, it.titulo || 'Sem nome'),
              h('small', null, (pInfo ? pInfo.nome : (it.parte || 'Banco')) + (it.obs ? (' · ' + it.obs) : ''))),
            h('div', { class: 'emerg-meta' },
              tom ? h('span', { class: 'palco-rot-tom' }, tom) : null,
              h('span', { class: 'emerg-go' }, 'Projetar ›'))));
        });
      };
      const inp = h('input', { type: 'search', placeholder: 'Buscar canto no banco (título ou trecho da letra)…', 'data-foco': true, oninput: function (e) { busca = e.target.value; desenharLista(); } });
      desenharLista();
      abrirJanela('+ Canto extra (sem sair do ar)', h('div', { class: 'pin-form' },
        h('p', { class: 'apagado', style: 'font-size:.88rem' }, 'Insere o canto logo após o slide atual e projeta imediatamente, sem encerrar a transmissão nem perder o roteiro.'),
        inp,
        lista,
        h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Fechar'))));
    };

    const desenharRoteiroPalco = function () {
      limpa(elRoteiro);
      elRoteiro.appendChild(h('div', { class: 'palco-rot-cab' },
        h('span', null, 'Roteiro'),
        h('div', { class: 'palco-rot-acoes' },
          h('button', { class: 'bt mini', type: 'button', title: 'Buscar e projetar um canto de emergência fora do roteiro sem encerrar a transmissão', onclick: function (e) { e.currentTarget.blur(); abrirCantoEmergencia(); } }, '+ Canto extra'),
          h('button', { class: 'bt mini' + (st.soMusicas ? ' ativo' : ''), type: 'button', title: 'Mostra apenas os cantos, Salmo e Aclamação (oculta orações fixas)', onclick: function (e) {
            e.currentTarget.blur();
            st.soMusicas = !st.soMusicas; op.soMusicas = st.soMusicas; salvarOp();
            desenharRoteiroPalco();
          } }, st.soMusicas ? '♪ Só músicas ✓' : '♪ Só músicas'),
          h('button', { class: 'bt quieto mini bt-rot-fechar', type: 'button', title: 'Ocultar Roteiro (atalho: L)', 'aria-label': 'Ocultar Roteiro', onclick: function (e) { e.currentTarget.blur(); alternarRoteiroDesktop(false); } }, '×'))));
      const cur = montada[st.idx];
      const listaEl = h('div', { class: 'palco-rot-lista' });
      listaRoteiro.forEach(function (reg) {
        if (st.soMusicas && (reg.k === 'titulo' || reg.k === 'preces' || reg.k === 'avisos' || ehParteFixaSemCifra(reg.k))) return;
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
        listaEl.appendChild(bt);
        if (ativa && bt.scrollIntoView) {
          setTimeout(function () { try { bt.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ok */ } }, 0);
        }
      });
      elRoteiro.appendChild(listaEl);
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
      atualizarBotoesMusica();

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

    /** Slides da música atual, separados em refrão (tudo em negrito) e estrofe */
    const mapaDaMusica = function () {
      const cur = montada[st.idx], r = { ini: -1, ref: [], est: [] };
      if (!cur) return r;
      montada.forEach(function (x, i) {
        if (x.parte !== cur.parte || x.separador || !x.desenho || x.desenho.branco) return;
        if (r.ini < 0) r.ini = i;
        let tem = false, tudo = true;
        (x.desenho.formas || []).forEach(function (f) {
          if (f.tipo !== 'texto' || f.papel !== 'corpo') return;
          (f.paras || []).forEach(function (p) { (p.runs || []).forEach(function (u) { if (String(u.t).trim()) { tem = true; if (!u.b) tudo = false; } }); });
        });
        if (tem) (tudo ? r.ref : r.est).push(i);
      });
      if (!r.ref.length || !r.est.length) { r.ref = []; r.est = []; }
      return r;
    };
    const atualizarBotoesMusica = function () {
      const mp = mapaDaMusica(), cur = montada[st.idx];
      if (cur && st.musicaDe !== cur.parte) { st.musicaDe = cur.parte; st.ultEstrofe = -1; }
      if (mp.est.indexOf(st.idx) >= 0) st.ultEstrofe = st.idx;
      btIni.disabled = mp.ini < 0;
      btRef.disabled = !mp.ref.length;
      btEst.disabled = !mp.est.some(function (i) { return i > st.ultEstrofe; });
    };
    const inicioDaMusica = function () {
      const mp = mapaDaMusica(); if (mp.ini < 0) return;
      st.ultEstrofe = -1;
      irSlide(mp.ini);
      atualizarBotoesMusica();
      try { elCifraCorpo.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { elCifraCorpo.scrollTop = 0; }
    };
    const irRefrao = function () {
      const mp = mapaDaMusica(); if (!mp.ref.length) return;
      // depois da estrofe, o refrão seguinte; se ele não estiver repetido na letra, volta ao primeiro
      let alvo = mp.ref.find(function (i) { return i > st.idx; });
      if (alvo === undefined) alvo = mp.ref[0];
      irSlide(alvo);
    };
    const irEstrofe = function () {
      const alvo = mapaDaMusica().est.find(function (i) { return i > st.ultEstrofe; });
      if (alvo !== undefined) irSlide(alvo);
    };

    const irSlide = function (novo) {
      const clamped = Math.max(0, Math.min(montada.length - 1, novo));
      if (clamped === st.idx && !st.blackout) return;
      st.remotoDesenho = null;
      st.idx = clamped;
      atualizarTelaPalco();
    };
    const rolarCifraPasso = function (dir) {
      const passo = Math.max(140, Math.round(elCifraCorpo.clientHeight * 0.65));
      try { elCifraCorpo.scrollBy({ top: dir * passo, behavior: 'smooth' }); }
      catch (e) { elCifraCorpo.scrollTop += dir * passo; }
    };
    const avancarOuRolar = function () {
      const cur = montada[st.idx];
      const prox = montada[st.idx + 1] || null;
      const fimDaParte = !cur || cur.separador || !prox || prox.parte !== cur.parte;
      const faltaRolar = elCifraCorpo && (elCifraCorpo.scrollHeight - elCifraCorpo.clientHeight > 24) && (elCifraCorpo.scrollTop + elCifraCorpo.clientHeight < elCifraCorpo.scrollHeight - 20);
      if (cur && !cur.separador && fimDaParte && faltaRolar && op.colunas !== 2) {
        rolarCifraPasso(1);
        return;
      }
      irSlide(st.idx + 1);
    };
    const voltarOuRolar = function () {
      const cur = montada[st.idx];
      const ant = montada[st.idx - 1] || null;
      const inicioDaParte = !cur || cur.separador || !ant || ant.parte !== cur.parte || ant.separador;
      const podeSubir = elCifraCorpo && elCifraCorpo.scrollTop > 20;
      if (cur && !cur.separador && inicioDaParte && podeSubir && op.colunas !== 2) {
        rolarCifraPasso(-1);
        return;
      }
      irSlide(st.idx - 1);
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
    const alternarRoteiroDesktop = function (forcar) {
      st.mostrarRoteiro = typeof forcar === 'boolean' ? forcar : !st.mostrarRoteiro;
      el.classList.toggle('com-roteiro', st.mostrarRoteiro);
      btRotMob.classList.toggle('ativo', st.mostrarRoteiro);
      setTimeout(function () { if (palcoAtivo) desenharCifraPalco(false); }, 40);
    };
    const alternarSoCifra = function (forcar) {
      st.soCifra = typeof forcar === 'boolean' ? forcar : !st.soCifra;
      op.soCifra = st.soCifra; salvarOp();
      el.classList.toggle('so-cifra', st.soCifra);
      btSoCifra.classList.toggle('ativo', st.soCifra);
      btSoCifra.textContent = st.soCifra ? 'Mostrar slides' : 'Só cifra';
      setTimeout(function () { if (palcoAtivo) desenharCifraPalco(false); }, 40);
    };
    el.classList.toggle('so-cifra', st.soCifra);
    if (st.soCifra) btSoCifra.textContent = 'Mostrar slides';
    const alternarMousePe = function (forcar) {
      st.mousePe = typeof forcar === 'boolean' ? forcar : !st.mousePe;
      btPe.classList.toggle('ativo', st.mousePe);
      capaPe.classList.toggle('oculto', !st.mousePe);
      if (st.mousePe) aviso('Modo Pedal ativado. Clique esquerdo avança, direito volta.');
    };

    const aoTecla = function (e) {
      if (tourAtivo || janelaAtual || e.repeat) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key;
      if ((k === 'Enter' || k === ' ') && e.target && (tag === 'BUTTON' || tag === 'A' || (e.target.getAttribute && e.target.getAttribute('role') === 'button'))) {
        let focadoTeclado = true;
        try { if (typeof e.target.matches === 'function') focadoTeclado = e.target.matches(':focus-visible') || e.target.closest('.palco-topo, .palco-cifra-cab, .palco-roteiro') !== null; } catch (errFv) {}
        if (focadoTeclado) return;
      }
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'Enter') { e.preventDefault(); avancarOuRolar(); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') { e.preventDefault(); voltarOuRolar(); }
      else if (k === 'ArrowDown') { e.preventDefault(); rolarCifraPasso(1); }
      else if (k === 'ArrowUp') { e.preventDefault(); rolarCifraPasso(-1); }
      else if (k === 'Home') { e.preventDefault(); irSlide(0); }
      else if (k === 'End') { e.preventDefault(); irSlide(montada.length - 1); }
      else if (k === 'b' || k === 'B' || k === '.') { e.preventDefault(); alternarBlackout(); }
      else if (k === 'w' || k === 'W') { e.preventDefault(); alternarEspera(); }
      else if (k === 'r' || k === 'R') { e.preventDefault(); alternarRolagem(); }
      else if (k === 'm' || k === 'M') { e.preventDefault(); alternarMousePe(); }
      else if (k === 'i' || k === 'I') { e.preventDefault(); inicioDaMusica(); }
      else if (k === 'f' || k === 'F') { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); irRefrao(); }
      else if (k === 'e' || k === 'E') { e.preventDefault(); irEstrofe(); }
      else if (k === 'c' || k === 'C') { e.preventDefault(); alternarSoCifra(); }
      else if (k === 'l' || k === 'L') { e.preventDefault(); if (window.innerWidth >= 1020 && !st.soCifra) alternarRoteiroDesktop(); else abrirRoteiroMobile(); }
      else if (k === 'Escape') {
        e.preventDefault();
        if (st.mousePe) alternarMousePe(false);
        else fechar();
      }
    };

    const fechar = function (semPop) {
      pararRolagem();
      clearInterval(st.relogioInt);
      clearTimeout(tRetryRemoto);
      window.removeEventListener('online', aoOnlinePalco);
      window.removeEventListener('offline', aoOfflinePalco);
      st.pendenteRemoto = false;
      encerrarOuvinteTx();
      if (st.transmitindo) { st.transmitindo = false; gravarSessao('palcoTxAtiva', null); Dados.enviarTelao(st.salaAtual, montarPayloadRemoto(false)).catch(function () {}); }
      encerrarSeguir();
      window.removeEventListener('resize', aoResizePalco);
      document.removeEventListener('keydown', aoTecla, true);
      document.removeEventListener('visibilitychange', aoVis);
      try { if (st.wakeLock) st.wakeLock.release(); } catch (e) { /* ok */ }
      try { if (st.winTelao && !st.winTelao.closed) st.winTelao.close(); } catch (e) { /* ok */ }
      el.remove();
      capaPe.remove();
      document.documentElement.classList.remove('palco-aberto');
      document.body.classList.remove('palco-aberto');
      palcoAtivo = null;
      if (!semPop) voltarHistoricoSilencioso('palco');
      if (S.aba === 'montar') { desenharRoteiro(); selecionarSlide(S.slideSel); }
    };

    const aoResizePalco = adia(function () { if (palcoAtivo) desenharCifraPalco(false); }, 140);
    window.addEventListener('resize', aoResizePalco);
    if (document.fonts && document.fonts.load) document.fonts.load('16px "JetBrains Mono"').then(aoResizePalco).catch(function () {});
    document.addEventListener('keydown', aoTecla, true);
    document.documentElement.classList.add('palco-aberto');
    document.body.classList.add('palco-aberto');
    document.body.appendChild(el);
    document.body.appendChild(capaPe);
    palcoAtivo = { fechar: fechar, irSlide: irSlide, abrirTelao: abrirTelao, estaTransmitindo: function () { return !!st.transmitindo; } };
    empurrarHistorico(location.hash || ('#' + (S.aba || 'montar')), 'palco');
    atualizarTelaPalco();
    atualizarBotoesRemoto();
    if (opcoesPalco.retomarTx && podeRemoto && ehUsuarioAprovado()) alternarTransmitir(true, opcoesPalco.sala || st.salaAtual);
    else if (opcoesPalco.abrirSeletorSeguir && podeRemoto) abrirModalSalaPalco('seguir');
    else if (opcoesPalco.seguir && podeRemoto) alternarSeguir(true, opcoesPalco.sala || st.salaAtual);
  }


  /* ───────────── aba: Montar missa ───────────── */
  /* ───────────── Liturgia do dia, Salmo, montagem automática e conferência final ───────────── */
  const LIT = (typeof LiturgiaBR !== 'undefined') ? LiturgiaBR : null;
  const URL_LITURGIA = 'https://liturgiadiaria.edicoescnbb.com.br/';
  function litDaMissa(m) { return (LIT && m && m.data) ? LIT.liturgiaDaMissa(m.data, m.ministerio, m.celebra) : null; }
  /** Sem Aleluia: Quaresma e também as solenidades que caem dentro dela (São José, por exemplo) */
  function missaSemAleluia(m) {
    if (!m) return false;
    if (m.tempo === 'quaresma') return true;
    const c = litDaMissa(m);
    return !!(c && c.aleluia === false && c.tempo === m.tempo);
  }
  function nomeCorLit(k) { return (CORES.find(function (c) { return c.k === k; }) || { nome: k }).nome.split(' · ')[0].toLowerCase(); }
  function tituloSemCopia(t) { return String(t || '').replace(/(?:\s*\(cópia\))+$/i, '').trim(); }
  /** O título foi posto pelo próprio app? Então pode ser trocado quando a data muda. */
  function tituloEhAutomatico(m) { const t = tituloSemCopia(m.titulo); return !t || (!!m.tituloAuto && t === m.tituloAuto); }
  function diferencasLit(m, c) {
    const r = [];
    if (!c) return r;
    if (tituloEhAutomatico(m) && tituloSemCopia(m.titulo) !== c.titulo) r.push({ k: 'titulo', txt: 'título' });
    if (m.tempo !== c.tempo) r.push({ k: 'tempo', txt: 'tempo litúrgico' });
    if (m.cor !== c.cor && !(c.cor === 'rosa' && m.cor === 'roxo')) r.push({ k: 'cor', txt: 'cor ' + nomeCorLit(c.cor) });
    [['gloria', 'Glória'], ['creio', 'Creio']].forEach(function (x) {
      if (!parteDoRoteiro(x[0])) return;
      if (parteEstaAtivaNaMissa(m, x[0]) !== !!c[x[0]]) r.push({ k: x[0], txt: (c[x[0]] ? 'ligar ' : 'desligar ') + x[1] });
    });
    return r;
  }
  function aplicarLit(m, c, so) {
    const quer = function (k) { return !so || so.indexOf(k) >= 0; };
    if (quer('titulo') && tituloEhAutomatico(m)) { m.titulo = c.titulo; m.tituloAuto = c.titulo; }
    if (quer('tempo')) m.tempo = c.tempo;
    if (quer('cor') && !(c.cor === 'rosa' && m.cor === 'roxo')) m.cor = c.cor;
    m.ativos = m.ativos || {};
    ['gloria', 'creio'].forEach(function (k) { if (quer(k) && parteDoRoteiro(k)) m.ativos[k] = !!c[k]; });
    aplicarCor(); missaMudou();
  }
  /** Atualiza os campos já abertos na tela, sem perder a rolagem nem o foco */
  function refletirCabecalhoMissa(m) {
    const t = $('#m-titulo'); if (t && t.value !== m.titulo) t.value = m.titulo || '';
    const tp = $('#m-tempo'); if (tp) tp.value = m.tempo || '';
    document.querySelectorAll('.cab-missa .cor').forEach(function (b) { b.setAttribute('aria-checked', b.classList.contains('cor-' + m.cor) ? 'true' : 'false'); });
    const n = $('#cor-nome'); if (n) n.textContent = (CORES.find(function (c) { return c.k === (m.cor || 'verde'); }) || CORES[0]).nome;
  }
  function textoDiaLit(c) {
    if (c.vespera) return (c.sabado ? 'Sábado à noite já usa a liturgia de ' : 'Missa de véspera: usa a liturgia de ') + LIT.porExtenso(c.iso);
    return LIT.porExtenso(c.iso).replace(/^./, function (x) { return x.toUpperCase(); });
  }

  const URL_API_LITURGIA = 'https://liturgia.up.railway.app/v3/';
  const memLiturgia = {};
  /** Busca as leituras de um dia. Guarda no aparelho para funcionar depois sem internet. */
  async function buscarDiaLiturgia(isoDia) {
    if (memLiturgia[isoDia]) return memLiturgia[isoDia];
    let guard = {};
    try { guard = JSON.parse(localStorage.getItem(CHAVE + 'liturgia') || '{}') || {}; } catch (e) { guard = {}; }
    if (guard[isoDia] && guard[isoDia].celebracoes) return (memLiturgia[isoDia] = guard[isoDia]);
    const p = isoDia.split('-'), ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const t = setTimeout(function () { if (ctl) ctl.abort(); }, 12000);
    let r;
    try {
      const resp = await fetch(URL_API_LITURGIA + p[2] + '-' + p[1] + '-' + p[0], ctl ? { signal: ctl.signal } : {});
      if (!resp.ok) throw new Error('A fonte da liturgia respondeu ' + resp.status + '.');
      r = LIT.lerApi(await resp.json());
    } finally { clearTimeout(t); }
    if (!r) throw new Error('A fonte da liturgia não trouxe o Salmo deste dia.');
    // trava do dia errado: só aceita se a própria resposta disser que é do dia pedido
    if (r.data !== isoDia) throw new Error('A fonte devolveu a liturgia de outro dia.');
    memLiturgia[isoDia] = r; guard[isoDia] = r;
    Object.keys(guard).sort().slice(0, -20).forEach(function (k) { delete guard[k]; });
    try { localStorage.setItem(CHAVE + 'liturgia', JSON.stringify(guard)); } catch (e) { /* sem espaço: segue só na memória */ }
    return r;
  }
  /** Celebrações possíveis para a missa e qual combina com o horário */
  async function buscarLiturgiaDaMissa(c) {
    const noite = c.chave === 'ceia' || c.chave === 'vigilia-pascal' || (c.hora !== null && c.hora >= 16);
    if (c.vigiliaPropria) {
      // Missa da Noite de Natal e vigílias aparecem na data da véspera
      try {
        const v = await buscarDiaLiturgia(c.dataMissa), so = v.celebracoes.filter(function (x) { return LIT.RE_NOITE.test(x.nome); });
        if (so.length) return { lista: so, i: LIT.celebracaoDoHorario(so, true) };
      } catch (e) { /* segue com a do dia */ }
    }
    const r = await buscarDiaLiturgia(c.iso);
    return { lista: r.celebracoes, i: LIT.celebracaoDoHorario(r.celebracoes, c.vespera ? false : noite) };
  }
  function refraoParaSlide(t) { return String(t || '').split('\n').map(function (l) { return '*' + l.trim(); }).join('\n'); }
  function porSalmoNaMissa(m, c, sal, acl, nome) {
    const antS = m.escolhas.salmo && m.escolhas.salmo.m === 'texto' ? m.escolhas.salmo : {};
    const s = { m: 'texto', t: sal.t };
    if (sal.estrofes) s.estrofes = sal.estrofes;
    ['c', 'tom', 'melodiaId'].forEach(function (k) { const v = antS[k] || sal[k]; if (v) s[k] = v; });
    m.escolhas.salmo = s; m.salmoDe = c.iso; m.salmoId = c.id; m.salmoAuto = sal.t; m.salmoNome = nome || ''; m.salmoVesp = !!c.vigiliaPropria; m.salmoSozinho = false;
    m.ativos = m.ativos || {}; m.ativos.salmo = true;
    if (acl) {
      const antA = m.escolhas.aclamacao && m.escolhas.aclamacao.m === 'texto' ? m.escolhas.aclamacao : {};
      m.escolhas.aclamacao = Object.assign({}, antA, { m: 'texto', t: acl }); m.aclAuto = acl;
      m.ativos.aclamacao = true;
    }
    missaMudou();
  }
  /** O Salmo da missa é desta liturgia? Noite de Natal e dia de Natal têm Salmos diferentes. */
  function salmoEhDesta(m, c) { return m.salmoDe === c.iso && (m.salmoVesp === undefined || !!m.salmoVesp === !!c.vigiliaPropria); }
  /** O app pode mexer no Salmo? Só se estiver vazio ou se foi ele mesmo que colocou e ninguém editou. */
  function salmoPodeSerAutomatico(m, c) {
    if (!c || !podeEditarMissa(m) || !parteEstaAtivaNaMissa(m, 'salmo') || salmoEhDesta(m, c)) return false;
    const e = m.escolhas && m.escolhas.salmo;
    if (!e || e.m === 'nada') return true;
    if (e.m !== 'texto') return false;
    const t = String(e.t || '').trim();
    return !t || t === m.salmoAuto;
  }
  function aclamacaoLivre(m) {
    const e = m.escolhas && m.escolhas.aclamacao;
    if (!parteEstaAtivaNaMissa(m, 'aclamacao')) return false;
    if (!e || e.m === 'nada') return true;
    if (e.m !== 'texto') return false;
    const t = String(e.t || '').trim();
    // melodia escolhida e estrofe vazia: a letra pode já estar na melodia, então não mexe
    return t ? t === m.aclAuto : !e.melodiaId;
  }
  /** A data mudou e não há Salmo novo para pôr: tira o que o app buscou sozinho para o outro dia (o colado, escolhido ou editado à mão fica) */
  function tirarSalmoDeOutroDia(m, c) {
    if (!m.salmoSozinho || !salmoPodeSerAutomatico(m, c)) return;
    const s = m.escolhas && m.escolhas.salmo;
    if (!s || !String(s.t || '').trim()) return;
    if (m.aclAuto && aclamacaoLivre(m) && m.escolhas.aclamacao) m.escolhas.aclamacao = Object.assign({}, m.escolhas.aclamacao, { t: '' });
    const limpo = { m: 'texto', t: '' };
    ['c', 'tom', 'melodiaId'].forEach(function (k) { if (s[k]) limpo[k] = s[k]; });
    m.escolhas.salmo = limpo;
    m.salmoDe = ''; m.salmoId = ''; m.salmoAuto = ''; m.salmoNome = ''; m.salmoVesp = false; m.salmoSozinho = false; m.aclAuto = '';
    missaMudou(); redesenharDepoisDoSalmo(m);
  }
  function redesenharDepoisDoSalmo(m) {
    const foco = document.activeElement, rot = $('#roteiro');
    if (S.aba !== 'montar' || !rot) return;
    if (foco && rot.contains(foco) && /^(?:INPUT|TEXTAREA|SELECT)$/.test(foco.tagName)) foco.addEventListener('blur', function () { setTimeout(function () { if (S.missa === m) desenharRoteiro(); }, 150); }, { once: true });
    else desenharRoteiro();
    desenharTelao();
  }
  let estadoSalmo = { id: '', iso: '', st: '', txt: '' };
  /** Coloca sozinho o Salmo e a Aclamação da liturgia certa (sábado à noite = domingo) */
  async function salmoAutomatico(m, insistir) {
    const c = litDaMissa(m);
    if (!c || !salmoPodeSerAutomatico(m, c)) return;
    if (!insistir && estadoSalmo.id === m.id && estadoSalmo.iso === c.iso && estadoSalmo.st) return;
    const meu = estadoSalmo = { id: m.id, iso: c.iso, st: 'buscando', txt: '' };
    redesenharGuiaLit();
    let r = null;
    try { r = await buscarLiturgiaDaMissa(c); } catch (e) { r = null; }
    const agora = S.missa === m ? litDaMissa(m) : null;
    if (estadoSalmo !== meu || !agora || agora.iso !== c.iso || agora.vespera !== c.vespera) return;   // mudou de missa ou de data no meio do caminho
    if (!r) { meu.st = 'erro'; tirarSalmoDeOutroDia(m, c); redesenharGuiaLit(); return; }
    const cel = r.lista[r.i];
    if (cel.grupos > 1) { meu.st = 'varios'; tirarSalmoDeOutroDia(m, c); redesenharGuiaLit(); return; }
    if (!salmoPodeSerAutomatico(m, c)) { meu.st = ''; return; }
    const s = cel.salmos[0];
    porSalmoNaMissa(m, c, { t: refraoParaSlide(s.refrao), estrofes: s.estrofes }, aclamacaoLivre(m) ? (cel.aclamacoes[0] || '') : '', cel.nome);
    m.salmoSozinho = true;
    meu.st = 'ok'; meu.txt = s.ref;
    redesenharDepoisDoSalmo(m);
    redesenharGuiaLit();
    aviso('Salmo de ' + LIT.porExtenso(c.iso) + ' colocado' + (s.ref ? ' · ' + s.ref : '') + '.');
  }

  function abrirSalmoDoDia() {
    const m = S.missa; if (!m) return;
    if (!podeEditarMissa(m)) { aviso('Esta missa é só para visualização. Duplique para editar.', 'erro'); return; }
    const c = litDaMissa(m);
    if (!c) { aviso('Escolha primeiro a data da missa.', 'erro'); return; }
    const est = { qual: 0, qualA: 0, forcar: false };
    const dia = +c.iso.slice(8);

    const colocar = function (sal, acl, origem, nome) {
      porSalmoNaMissa(m, c, sal, acl, nome);
      fecharJanela(); desenharRoteiro(); desenharTelao(); redesenharGuiaLit();
      aviso(origem || 'Salmo colocado: refrão no telão e estrofes só para o músico.');
    };
    const temTexto = function () { const e = m.escolhas.salmo; return !!(e && ((e.m === 'texto' && String(e.t || '').trim()) || e.m === 'item')); };
    const colocarComCuidado = async function (sal, acl, origem, nome) {
      if (temTexto() && !(await confirmar('Trocar o Salmo?', 'Esta missa já tem um Salmo. Trocar pelo de ' + LIT.porExtenso(c.iso) + '?', 'Trocar'))) return;
      colocar(sal, acl, origem, nome);
    };

    // Outras missas da mesma liturgia (a de domingo cedo aproveita o que foi feito no sábado, e vice-versa)
    const iguais = [];
    Dados.missas.forEach(function (o) {
      if (o.id === m.id || o.apagado) return;
      const e = o.escolhas && o.escolhas.salmo;
      if (!e || e.m !== 'texto' || !String(e.t || '').trim()) return;
      const co = litDaMissa(o);
      if (!co || co.id !== c.id || (o.salmoId && o.salmoId !== c.id)) return;
      if (c.variosSalmos && o.data !== m.data) return;
      iguais.push(o);
    });
    iguais.sort(function (a, b) { return a.data < b.data ? 1 : -1; });

    const ta = h('textarea', { id: 'salmo-colar', rows: '6', 'aria-label': 'Texto da liturgia', placeholder: 'Cole aqui a página inteira da liturgia, ou só o Salmo. O app separa sozinho.' });
    const res = h('div', { id: 'salmo-res', 'aria-live': 'polite' });
    const chkA = h('input', { type: 'checkbox', checked: true, id: 'salmo-acl' });
    const autoBox = h('div', { id: 'salmo-auto', 'aria-live': 'polite' });
    const btUsar = h('button', { class: 'bt primario', id: 'salmo-usar', type: 'button', disabled: true }, 'Usar nesta missa');
    let lido = null;
    const ler = function () {
      lido = LIT.lerLiturgia(ta.value);
      limpa(res); btUsar.disabled = true;
      if (!ta.value.trim()) return;
      if (!lido.salmos.length) { res.appendChild(h('p', { class: 'lit-faixa erro' }, 'Não encontrei o Salmo neste texto. Copie desde “Salmo responsorial” até antes da próxima leitura.')); return; }
      if (est.qual >= lido.salmos.length) est.qual = 0;
      if (est.qualA >= lido.aclamacoes.length) est.qualA = 0;
      const conf = LIT.conferirDia(ta.value, c.iso);
      if (conf.r === 'errado') {
        res.appendChild(h('div', { class: 'lit-faixa erro', role: 'alert', id: 'salmo-dia-errado' },
          h('strong', null, '✋ Este Salmo é de outro dia. '),
          'O texto é de ' + (conf.data ? LIT.porExtenso(conf.data) : String(conf.dia || '').toLowerCase()) + ', mas esta missa usa a liturgia de ' + LIT.porExtenso(c.iso) + '.' + (c.vespera && c.sabado ? ' Missa de sábado à noite usa o Salmo de domingo.' : ''),
          h('label', { class: 'lit-check' }, h('input', { type: 'checkbox', checked: est.forcar, onchange: function (e) { est.forcar = e.target.checked; btUsar.disabled = !est.forcar; } }), ' Usar mesmo assim')));
      } else if (conf.r === 'certo') res.appendChild(h('p', { class: 'lit-faixa certo', id: 'salmo-dia-certo' }, '✓ Dia conferido: ' + LIT.porExtenso(c.iso) + '.'));
      else res.appendChild(h('p', { class: 'lit-faixa', id: 'salmo-sem-data' }, 'O texto colado não traz a data. Confira se é o Salmo de ' + LIT.porExtenso(c.iso) + '.'));
      const s = lido.salmos[est.qual];
      if (lido.salmos.length > 1) res.appendChild(h('label', { class: 'campo' }, h('span', null, 'Este dia tem ' + lido.salmos.length + ' Salmos. Qual será cantado?'),
        h('select', { onchange: function (e) { est.qual = +e.target.value; ler(); } }, lido.salmos.map(function (x, i) { return h('option', { value: String(i), selected: i === est.qual }, (x.ref ? x.ref + ' · ' : '') + x.refrao.split('\n')[0]); }))));
      res.appendChild(h('div', { class: 'salmo-previa' },
        h('div', null, h('small', null, 'No telão (refrão)'), h('p', { class: 'salmo-refrao' }, s.refrao)),
        h('div', null, h('small', null, 'Só para o músico (' + plural(s.nEstrofes, 'estrofe', 'estrofes') + ')'), h('p', { class: 'salmo-estrofes' }, s.estrofes || 'Nenhuma estrofe no texto colado.'))));
      if (lido.aclamacoes.length) {
        if (lido.aclamacoes.length > 1) res.appendChild(h('label', { class: 'campo' }, h('span', null, 'Aclamação ao Evangelho'),
          h('select', { onchange: function (e) { est.qualA = +e.target.value; } }, lido.aclamacoes.map(function (x, i) { return h('option', { value: String(i), selected: i === est.qualA }, x.split('\n')[0]); }))));
        res.appendChild(h('label', { class: 'lit-check' }, chkA, ' Preencher também a Aclamação ao Evangelho' + (lido.aclamacoes.length === 1 ? ': “' + lido.aclamacoes[0].split('\n')[0] + '…”' : '')));
      }
      btUsar.disabled = conf.r === 'errado' && !est.forcar;
    };
    ta.addEventListener('input', function () { est.forcar = false; est.qual = 0; est.qualA = 0; ler(); });
    btUsar.addEventListener('click', function () {
      if (!lido || !lido.salmos.length) return;
      const s = lido.salmos[est.qual];
      colocarComCuidado({ t: refraoParaSlide(s.refrao), estrofes: s.estrofes }, (chkA.checked && lido.aclamacoes.length) ? lido.aclamacoes[est.qualA] : '');
    });

    const cont = h('div', { class: 'salmo-janela' },
      h('div', { class: 'lit-faixa destaque', id: 'salmo-dia', tabindex: '-1', 'data-foco': true }, h('strong', null, c.titulo + (c.domingo || c.solene ? ' · Ano ' + c.ano : '')), h('span', null, textoDiaLit(c) + '.'),
        c.vigiliaPropria ? h('span', { class: 'lit-nota' }, 'Atenção: esta celebração tem Missa da Vigília com leituras próprias. O Salmo pode ser diferente do da missa do dia. Confirme com o padre.') : null,
        c.confirmar ? h('span', { class: 'lit-nota' }, 'Duas celebrações se encontram nesta noite. Confirme com o padre qual será rezada.') : null),
      iguais.length ? h('div', { class: 'salmo-iguais' }, h('strong', null, 'Já preparado em outra missa desta mesma liturgia'),
        iguais.slice(0, 3).map(function (o) {
          const e = o.escolhas.salmo, a = o.escolhas.aclamacao;
          return h('div', { class: 'salmo-igual' }, h('span', null, dataCurta(o.data) + (o.ministerio ? ' · ' + o.ministerio : '') + ': “' + C.textoPuro(e.t).split('\n')[0] + '”'),
            h('button', { class: 'bt mini primario', type: 'button', onclick: function () { colocarComCuidado(e, a && a.m === 'texto' ? a.t : '', 'Salmo aproveitado da missa de ' + dataCurta(o.data) + '.', o.salmoNome); } }, 'Usar este'));
        })) : null,
      autoBox,
      h('details', { class: 'salmo-manual', id: 'salmo-manual' }, h('summary', null, 'Colar de outro lugar'),
      h('ol', { class: 'salmo-passos' },
        h('li', null, h('a', { class: 'bt', href: URL_LITURGIA, target: '_blank', rel: 'noopener noreferrer' }, '📖 Abrir a Liturgia Diária da CNBB'),
          h('p', null, 'O site abre no dia de hoje. No calendário dele, toque no dia ', h('strong', null, String(dia)), ' (' + LIT.porExtenso(c.iso) + ').')),
        h('li', null, 'Copie a página inteira ou só do “Salmo responsorial” para baixo.'),
        h('li', null, h('div', { class: 'salmo-colar-cab' }, h('span', null, 'Cole aqui:'),
          (navigator.clipboard && navigator.clipboard.readText) ? h('button', { class: 'bt mini', type: 'button', onclick: async function () {
            try { const t = await navigator.clipboard.readText(); if (t.trim()) { ta.value = t; ta.dispatchEvent(new Event('input')); } else aviso('Não há texto copiado.', 'erro'); }
            catch (e) { aviso('O navegador não deixou colar sozinho. Toque na caixa e escolha Colar.', 'erro'); ta.focus(); }
          } }, '📋 Colar') : null), ta)),
      res,
      h('div', { class: 'linha-botoes fim' }, btUsar)));
    const carregar = async function () {
      limpa(autoBox).appendChild(h('p', { class: 'lit-faixa' }, 'Buscando o Salmo de ' + LIT.porExtenso(c.iso) + '…'));
      let r;
      try { r = await buscarLiturgiaDaMissa(c); }
      catch (e) {
        limpa(autoBox).appendChild(h('div', { class: 'lit-faixa', id: 'salmo-auto-erro' }, h('span', null, 'Não consegui buscar agora' + (navigator.onLine === false ? ' porque este aparelho está sem internet.' : '. ' + (/liturgia/.test(e.message || '') ? e.message : 'A fonte pode estar fora do ar.'))),
          h('div', { class: 'linha-botoes' }, h('button', { class: 'bt mini', type: 'button', onclick: carregar }, 'Tentar de novo'))));
        const d = cont.querySelector('#salmo-manual'); if (d) d.open = true;
        return;
      }
      let ic = r.i, is = 0, ia = 0;
      const pintar = function () {
        const cel = r.lista[ic], s = cel.salmos[is] || cel.salmos[0], acl = cel.aclamacoes[ia] || '';
        const chk = h('input', { type: 'checkbox', checked: aclamacaoLivre(m) || !(m.escolhas.aclamacao && m.escolhas.aclamacao.melodiaId) });
        limpa(autoBox).appendChild(h('div', null,
          r.lista.length > 1 ? h('label', { class: 'campo' }, h('span', null, 'Qual missa?'), h('select', { id: 'salmo-cel', onchange: function (e) { ic = +e.target.value; is = 0; ia = 0; pintar(); } }, r.lista.map(function (x, i) { return h('option', { value: String(i), selected: i === ic }, x.nome); }))) : null,
          cel.salmos.length > 1 ? h('label', { class: 'campo' }, h('span', null, 'Há ' + cel.salmos.length + ' Salmos. Qual será cantado?'), h('select', { id: 'salmo-qual', onchange: function (e) { is = +e.target.value; pintar(); } }, cel.salmos.map(function (x, i) { return h('option', { value: String(i), selected: i === is }, (x.ref ? x.ref + ' · ' : '') + x.refrao); }))) : null,
          h('div', { class: 'salmo-previa' },
            h('div', null, h('small', null, 'No telão' + (s.ref ? ' · ' + s.ref : '')), h('p', { class: 'salmo-refrao', id: 'salmo-auto-refrao' }, s.refrao)),
            h('div', null, h('small', null, 'Só para o músico (' + plural(s.nEstrofes, 'estrofe', 'estrofes') + ')'), h('p', { class: 'salmo-estrofes' }, s.estrofes || 'Sem estrofes.'))),
          acl ? h('label', { class: 'lit-check' }, chk, h('span', null, 'Preencher também a Aclamação: “' + acl + '”')) : null,
          h('p', { class: 'apagado salmo-fonte' }, 'Textos da CNBB, pela API Liturgia Diária. Confira com o folheto da paróquia.'),
          h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt primario', id: 'salmo-auto-usar', type: 'button', onclick: function () { colocarComCuidado({ t: refraoParaSlide(s.refrao), estrofes: s.estrofes }, acl && chk.checked ? acl : '', '', cel.nome); } }, 'Usar nesta missa'))));
      };
      pintar();
    };
    abrirJanela('Salmo do dia', cont, { larga: true });
    carregar();
  }

  const PARTES_REPETEM = { ato_penitencial: 1, gloria: 1, santo: 1, cordeiro: 1, palavra: 1 };
  /** Músicas da parte em ordem de preferência, com o motivo em palavras simples */
  function sugestoesDaParte(p, m, uso) {
    const semAleluia = missaSemAleluia(m), ref = m.data || hojeISO();
    const dias = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); };
    return itensDaParte(p.k).map(function (it) {
      const tempos = normalizarTempos(it.tempos), mot = []; let n = 0;
      if (semAleluia && /\bALELUIA/.test(C.normalizar(C.textoPuro(it.texto || '')))) return null;
      if (m.tempo && tempos.indexOf(m.tempo) >= 0) { n += 50; mot.push('própria para ' + TEMPOS_MAP[m.tempo].nome); }
      else if (tempos.length && m.tempo) return null;
      else if (!tempos.length) mot.push('serve para qualquer tempo');
      if (!String(it.texto || '').trim()) return null;
      if (it.cifra && it.cifra.trim()) { n += 15; mot.push('com cifra'); } else mot.push('sem cifra');
      if (it.oficial) n += 4;
      const u = uso.get(it.id), peso = PARTES_REPETEM[p.k] ? 0.15 : 1;
      let desde = 9999;
      if (u && u.ultimo) { desde = dias(u.ultimo, ref); n -= (desde < 15 ? 45 : desde < 36 ? 25 : desde < 70 ? 8 : 0) * peso; mot.push('tocada em ' + dataCurta(u.ultimo)); }
      if (u && u.proximo) { const f = dias(ref, u.proximo); n -= (f < 15 ? 30 : 0) * peso; mot.push('já marcada para ' + dataCurta(u.proximo)); }
      if (!u) mot.push('ainda não usada');
      return { it: it, n: n, desde: desde, motivo: mot.join(' · ') };
    }).filter(Boolean).sort(function (a, b) { return b.n - a.n || b.desde - a.desde || compara(a.it.titulo || '', b.it.titulo || ''); });
  }
  function abrirMontagemAutomatica() {
    const m = S.missa; if (!m) return;
    if (!podeEditarMissa(m)) { aviso('Esta missa é só para visualização. Duplique para editar.', 'erro'); return; }
    const c = litDaMissa(m);
    if (c && diferencasLit(m, c).length && tituloEhAutomatico(m)) { aplicarLit(m, c); refletirCabecalhoMissa(m); desenharRoteiro(); desenharTelao(); redesenharGuiaLit(); }
    const uso = usoDetalhadoDosItens(m.data || hojeISO()), simples = usoDosItens(), linhas = [], semOpcao = [], jaUsadas = {};
    roteiroDaMissa(m).forEach(function (p) { const r = resolver(p, m, simples); if (r.tipo === 'item') jaUsadas[r.item.id] = true; });
    roteiroDaMissa(m).forEach(function (p) {
      if (p.fixo || p.extra || p.modo === 'texto') return;
      const r = resolver(p, m, simples);
      if (!r.ativo || r.tipo !== 'vazio') return;
      const ops = sugestoesDaParte(p, m, uso).filter(function (o) { return !jaUsadas[o.it.id]; });
      if (!ops.length) { semOpcao.push(p.nome); return; }
      linhas.push({ p: p, ops: ops, i: 0, usar: true });
    });
    const btUsar = h('button', { class: 'bt primario', type: 'button', id: 'auto-usar' });
    const rotulo = function () { const n = linhas.filter(function (l) { return l.usar; }).length; btUsar.textContent = 'Colocar ' + plural(n, 'música', 'músicas'); btUsar.disabled = !n; };
    const lista = h('div', { class: 'auto-lista' }, linhas.map(function (l) {
      const mot = h('small', { class: 'auto-motivo' });
      const sel = h('select', { 'aria-label': 'Música para ' + l.p.nome, onchange: function (e) { l.i = +e.target.value; mostrar(); } }, l.ops.map(function (o, i) { return h('option', { value: String(i) }, o.it.titulo || 'Sem nome'); }));
      const mostrar = function () { sel.value = String(l.i); mot.textContent = l.ops[l.i].motivo; };
      const lin = h('div', { class: 'auto-linha', 'data-k': l.p.k },
        h('label', { class: 'auto-parte' }, h('input', { type: 'checkbox', checked: true, onchange: function (e) { l.usar = e.target.checked; lin.classList.toggle('fora', !l.usar); rotulo(); } }), h('span', null, l.p.nome)),
        h('div', { class: 'auto-esc' }, sel, mot),
        h('button', { class: 'bt mini', type: 'button', disabled: l.ops.length < 2, title: 'Mostrar outra sugestão', onclick: function () { l.i = (l.i + 1) % l.ops.length; mostrar(); } }, 'Trocar'));
      mostrar(); return lin;
    }));
    btUsar.addEventListener('click', function () {
      m.ativos = m.ativos || {}; let n = 0;
      linhas.forEach(function (l) {
        if (!l.usar) return;
        m.escolhas[l.p.k] = { m: 'item', id: l.ops[l.i].it.id }; m.ativos[l.p.k] = true; n++;
        if (m.tons) delete m.tons[l.p.k];
      });
      missaMudou(); fecharJanela(); desenharRoteiro(); desenharTelao(); salmoAutomatico(m, true);
      aviso(plural(n, 'música colocada', 'músicas colocadas') + '. Troque qualquer uma tocando nela.');
    });
    rotulo();
    abrirJanela('Montar automático', h('div', { class: 'auto-janela' },
      h('p', { class: 'apagado auto-intro', tabindex: '-1', 'data-foco': true }, linhas.length
        ? ('Sugestões' + (c ? ' para ' + c.titulo : '') + '. Só preenche o que está vazio: nada do que você já escolheu será trocado.')
        : (Dados.itens.size ? 'Não há música vazia para preencher com o que existe no banco.' : 'O banco de músicas ainda está vazio.')),
      lista,
      semOpcao.length ? h('p', { class: 'lit-faixa' }, 'Sem música adequada no banco para: ' + semOpcao.join(', ') + '.') : null,
      h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); } }, linhas.length ? 'Cancelar' : 'Fechar'), linhas.length ? btUsar : null)), { larga: true });
  }

  /** Lista de conferência. nivel: 'erro' (resolver antes), 'atencao' (olhar) */
  function conferirMissa(m) {
    const out = [], uso = usoDosItens(), c = litDaMissa(m), rot = roteiroDaMissa(m), edita = podeEditarMissa(m);
    const add = function (nivel, txt, rotulo, fn, soVer) { out.push({ nivel: nivel, txt: txt, rotulo: (edita || soVer) ? rotulo : '', fn: fn }); };
    const irParaParte = function (k) {
      return function () {
        fecharJanela();
        if (S.mobileMontarVista === 'previa') { S.mobileMontarVista = 'roteiro'; mostrarAba(); }
        setTimeout(function () {
          const l = document.querySelector('.parte[data-k="' + k + '"]'); if (!l) return;
          l.scrollIntoView({ block: 'center' }); l.classList.add('parte-foco'); setTimeout(function () { l.classList.remove('parte-foco'); }, 2500);
          const t = l.querySelector('textarea:not([disabled])'); if (t) t.focus();
        }, 120);
      };
    };
    if (!m.data) add('erro', 'A missa está sem data.', 'Escolher data', function () { fecharJanela(); setTimeout(function () { const d = $('#m-data'); if (d) d.focus(); }, 80); });
    if (c) {
      if (c.confirmar) add('atencao', 'Duas celebrações se encontram nesta noite: ' + c.titulo + ' e ' + c.outra.titulo + '. Confirme com o padre qual será rezada.');
      const dMin = /\b(dom|seg|ter|qua|qui|sex|s[áa]b)(?:ingo|unda|ça|rta|nta|ta|ado)?\b/i.exec(m.ministerio || '');
      if (dMin) {
        const ab = C.normalizar(dMin[1]).slice(0, 3), real = C.normalizar(LIT.porExtenso(m.data)).slice(0, 3);
        if (ab !== real) add('erro', 'O horário diz “' + dMin[0] + '”, mas ' + dataCurta(m.data) + ' é ' + LIT.porExtenso(m.data).split(',')[0] + '.', 'Ver data', function () { fecharJanela(); setTimeout(function () { const d = $('#m-data'); if (d) d.focus(); }, 80); });
      }
      const dif = diferencasLit(m, c).filter(function (x) { return x.k !== 'titulo'; });
      if (dif.length) add('erro', 'Diferente do calendário (' + c.titulo + '): ' + dif.map(function (x) { return x.txt; }).join(', ') + '.', 'Corrigir', function () { aplicarLit(m, c); refletirCabecalhoMissa(m); desenharRoteiro(); desenharTelao(); redesenharGuiaLit(); abrirProntoParaMissa(); });
      if (c.vigiliaPropria && !LIT.RE_NOITE.test(m.salmoNome || '')) add('atencao', c.titulo + ' tem Missa da Vigília própria. Confirme com o padre se o Salmo será o da vigília ou o do dia.');
      if (m.salmoDe && m.salmoDe !== c.iso && parteEstaAtivaNaMissa(m, 'salmo')) add('erro', 'O Salmo é de ' + LIT.porExtenso(m.salmoDe) + ', mas esta missa usa a liturgia de ' + LIT.porExtenso(c.iso) + '.', 'Trocar Salmo', abrirSalmoDoDia);
    }
    if (!tituloSemCopia(m.titulo)) add('atencao', 'A missa está sem título.', 'Escrever', function () { fecharJanela(); setTimeout(function () { const t = $('#m-titulo'); if (t) t.focus(); }, 80); });
    else if (/\(cópia\)\s*$/i.test(m.titulo)) add('atencao', 'O título ainda tem “(cópia)” e vai aparecer assim no telão.', 'Tirar', function () { m.titulo = tituloSemCopia(m.titulo); missaMudou(); refletirCabecalhoMissa(m); desenharTelao(); abrirProntoParaMissa(); });

    let vaziasAuto = 0; const semCifra = [], hif = [], aleluia = [];
    rot.forEach(function (p) {
      const r = resolver(p, m, uso);
      if (!r.ativo) return;
      if (r.sumiu) { add('erro', p.nome + ': a música escolhida foi apagada do banco.', 'Escolher outra', function () { abrirEscolha(p); }); return; }
      const txt = String(textoSlidesDaParte(p, m, r) || '');
      if (!txt.trim()) {
        if (!p.fixo && !p.extra && p.modo !== 'texto') vaziasAuto++;
        add('erro', p.nome + ': está vazia.', p.k === 'salmo' && c ? 'Salmo do dia' : 'Preencher', p.k === 'salmo' && c ? abrirSalmoDoDia : (p.modo === 'texto' ? irParaParte(p.k) : function () { abrirEscolha(p); }));
        return;
      }
      if (missaSemAleluia(m) && /\bALELUIA/.test(C.normalizar(C.textoPuro(txt)))) aleluia.push(p);
      if (r.tipo === 'item' && !p.fixo && !(r.item.cifra && r.item.cifra.trim()) && !ehParteFixaSemCifra(p.k, m)) semCifra.push({ p: p, it: r.item });
      const hd = C.detectarHifensDuvidosos(C.textoPuro(txt));
      if (hd.length) hif.push({ p: p, it: r.tipo === 'item' ? r.item : null, ex: hd[0].original });
      if (p.k === 'salmo' && r.tipo === 'texto' && !String(r.estrofes || '').trim()) add('atencao', 'O Salmo está sem as estrofes para o músico.', 'Pôr estrofes', function () { abrirEstrofesDaParte(p); });
    });
    aleluia.forEach(function (p) { add('erro', p.nome + ': tem “Aleluia”, que não se canta na Quaresma.', 'Ver', irParaParte(p.k)); });
    hif.forEach(function (x) { add('atencao', x.p.nome + ': palavra partida na letra (“' + x.ex + '”).', x.it && podeEditarItem(x.it) ? 'Abrir letra' : 'Ver', x.it && podeEditarItem(x.it) ? function () { fecharJanela(); setTimeout(function () { editarItemNoBanco(x.it.id, 'slides'); }, 120); } : irParaParte(x.p.k)); });
    semCifra.forEach(function (x) { add('atencao', x.p.nome + ' (' + (x.it.titulo || 'sem nome') + '): sem cifra para a banda.', podeEditarItem(x.it) ? 'Pôr cifra' : '', function () { abrirCifraDoItem(x.it); }); });

    const slides = C.montarMissa(m.titulo, partesDaMissa(m), estiloDaMissa()), apert = [];
    slides.forEach(function (x, i) { if (x.desenho && !x.desenho.branco && x.desenho.estourou) apert.push({ i: i, k: x.parte, nome: x.nome || 'Título' }); });
    if (apert.length) add('erro', plural(apert.length, 'slide com texto', 'slides com texto') + ' demais, que pode cortar no telão: ' + apert.slice(0, 4).map(function (x) { return (x.i + 1) + ' (' + x.nome + ')'; }).join(', ') + '.', 'Ver', irParaParte(apert[0].k), true);
    if (navigator.onLine === false) add('atencao', 'Este aparelho está sem internet. O telão em outro aparelho não vai receber os slides.');
    if (S.missaSuja) add('atencao', 'As últimas mudanças ainda não foram salvas.', 'Salvar agora', function () { salvarMissaDepois.agora(); setTimeout(abrirProntoParaMissa, 900); });
    return { itens: out, vazias: vaziasAuto, slides: slides.length };
  }
  function abrirProntoParaMissa() {
    const m = S.missa; if (!m) return;
    const r = conferirMissa(m), c = litDaMissa(m);
    const erros = r.itens.filter(function (x) { return x.nivel === 'erro'; }), ats = r.itens.filter(function (x) { return x.nivel === 'atencao'; });
    const bloco = function (tit, lst, cls) {
      return lst.length ? h('section', { class: 'pronto-bloco nv-' + cls }, h('h3', null, tit), lst.map(function (x) {
        return h('div', { class: 'pronto-item' }, h('span', { class: 'pronto-ponto', 'aria-hidden': 'true' }), h('span', { class: 'pronto-txt' }, x.txt), x.rotulo ? h('button', { class: 'bt mini', type: 'button', onclick: x.fn }, x.rotulo) : null);
      })) : null;
    };
    abrirJanela('Pronto para a missa?', h('div', { class: 'pronto' },
      h('div', { class: 'pronto-topo nv-' + (erros.length ? 'erro' : 'certo'), id: 'pronto-topo', tabindex: '-1', 'data-foco': true },
        h('strong', null, erros.length ? (erros.length === 1 ? 'Falta resolver 1 coisa' : 'Falta resolver ' + erros.length + ' coisas') : (ats.length ? 'Pronta para a missa, com ' + plural(ats.length, 'ponto', 'pontos') + ' para olhar' : 'Tudo pronto para a missa')),
        h('span', null, (c ? c.titulo + ' · ' + textoDiaLit(c) + ' · ' : '') + plural(r.slides, 'slide', 'slides'))),
      (r.vazias > 1 && podeEditarMissa(m)) ? h('button', { class: 'bt', type: 'button', onclick: abrirMontagemAutomatica }, '✨ Preencher ' + r.vazias + ' músicas vazias automaticamente') : null,
      bloco('Resolver antes', erros, 'erro'), bloco('Vale olhar', ats, 'atencao'),
      h('p', { class: 'apagado' }, 'Na igreja, falta só abrir o telão e passar dois ou três slides para conferir o projetor.'),
      h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt', type: 'button', onclick: abrirProntoParaMissa }, 'Conferir de novo'), h('button', { class: 'bt primario', type: 'button', onclick: function () { fecharJanela(); } }, 'Fechar'))), { larga: true });
  }
  let redesenharGuiaLit = function () {};
  function telaMontar() {
    const m = S.missa;
    const vistaMob = S.mobileMontarVista === 'previa' ? 'previa' : 'roteiro';
    const raiz = h('section', { class: 'montar mob-v-' + vistaMob });
    const vazioBanco = Dados.itens.size === 0;
    const travada = !podeEditarMissa(m);
    const visitante = Dados.modo === 'firebase' && !Dados.usuario;
    const pendente = Dados.modo === 'firebase' && Dados.usuario && (!Dados.perfil || !Dados.perfil.ativo);
    const deOutroUsuario = !visitante && !pendente && travada && !!m.criadoPor && (!Dados.usuario || m.criadoPor !== Dados.usuario.uid);

    const avisoAcesso = visitante
      ? h('div', { class: 'faixa-trava', role: 'note' },
          h('div', null, h('strong', null, '👁 Modo visualização.'), ' Mesmo sem cadastro você pode consultar missas, baixar slides/cifras e usar ', h('strong', null, 'Modo Palco → Seguir ao vivo'), ' com sua banda. Entre na conta para criar ou editar.'),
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

    /** Mudou a data ou o horário: se o título ainda é o automático, preenche tudo; senão, só oferece */
    const aoMudarDia = function () {
      const c = litDaMissa(m);
      if (c && !travada && tituloEhAutomatico(m) && diferencasLit(m, c).length) {
        aplicarLit(m, c); refletirCabecalhoMissa(m); desenharRoteiro(); desenharTelao();
      }
      desenharGuiaLit();
      salmoAutomatico(m, true);
    };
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
      h('div', { class: 'cab-missa' },
        h('label', { class: 'campo cresce', for: 'm-titulo' }, h('span', null, 'Celebração'),
          h('input', { id: 'm-titulo', type: 'text', value: m.titulo, disabled: travada, placeholder: '16º Domingo do Tempo Comum', autocomplete: 'off', oninput: function (e) { m.titulo = e.target.value; delete m.tituloAuto; missaMudou(); telaoDepois(); } })),
        h('label', { class: 'campo', for: 'm-min', style: 'flex: 1 1 200px' }, h('span', null, 'Horário / Ministério'),
          h('input', { id: 'm-min', type: 'text', value: m.ministerio || '', disabled: travada, placeholder: 'Dom 19h · Min. Música', autocomplete: 'off', oninput: function (e) { m.ministerio = e.target.value; missaMudou(); }, onchange: function () { aoMudarDia(); } })),
        h('label', { class: 'campo campo-data', for: 'm-data' }, h('span', null, 'Data'),
          h('div', { class: 'data-wrap' },
            h('input', { id: 'm-data', type: 'date', value: m.data || '', disabled: travada, onchange: function (e) { m.data = e.target.value; m.celebra = ''; missaMudou(); aoMudarDia(); } }))),
        h('label', { class: 'campo', for: 'm-tempo', style: 'flex: 1 1 180px' }, h('span', null, 'Tempo / Solenidade'),
          h('select', { id: 'm-tempo', disabled: travada, onchange: function (e) { m.tempo = e.target.value || ''; missaMudou(); desenharGuiaLit(); desenharRoteiro(); desenharTelao(); } },
            h('option', { value: '', selected: !m.tempo }, 'Não definido'),
            TEMPOS_LIT.map(function (t) { return h('option', { value: t.k, selected: m.tempo === t.k }, t.nome); }))),
        h('div', { class: 'campo' }, h('span', { id: 'rot-cor' }, 'Cor litúrgica'),
          h('div', { class: 'cores', role: 'radiogroup', 'aria-labelledby': 'rot-cor' }, CORES.map(function (c) {
            return h('button', { type: 'button', class: 'cor cor-' + c.k, role: 'radio', disabled: travada, 'aria-checked': m.cor === c.k ? 'true' : 'false', title: c.nome, 'aria-label': c.nome,
              onclick: function () {
                if (travada) return;
                m.cor = c.k; aplicarCor(); missaMudou();
                raiz.querySelectorAll('.cor').forEach(function (b) { b.setAttribute('aria-checked', b.classList.contains('cor-' + c.k) ? 'true' : 'false'); });
                const n = $('#cor-nome'); if (n) n.textContent = c.nome;
                desenharGuiaLit();
              } });
          }), h('span', { class: 'cor-nome', id: 'cor-nome', 'aria-live': 'polite' }, (CORES.filter(function (c) { return c.k === (m.cor || 'verde'); })[0] || CORES[0]).nome)))),
      h('div', { id: 'guia-lit-box' }),
      h('div', { class: 'linha-botoes montar-destaque' },
        !travada ? h('button', { class: 'bt', id: 'bt-auto', type: 'button', title: 'Sugere músicas do banco para as partes vazias, pelo tempo litúrgico e pelo que faz tempo que não se toca', onclick: abrirMontagemAutomatica }, '✨ Montar automático') : null,
        h('button', { class: 'bt', id: 'bt-pronto', type: 'button', title: 'Confere a missa inteira e mostra o que falta', onclick: abrirProntoParaMissa }, '✅ Pronto para a missa?')),
      h('div', { class: 'linha-botoes montar-acoes' },
        (Dados.modo !== 'firebase' || ehUsuarioAprovado())
          ? h('button', { class: 'bt', type: 'button', onclick: acaoNovaMissa }, 'Nova missa')
          : h('button', { class: 'bt', type: 'button', onclick: abrirModalConta }, rotuloSemPermissao('criar missa')),
        h('button', { class: 'bt', type: 'button', onclick: function () { abrirMissasAnteriores(); } }, 'Missas anteriores'),
        (Dados.modo !== 'firebase' || ehUsuarioAprovado())
          ? h('button', { class: 'bt', type: 'button', title: 'Cria uma cópia desta missa para usar em outro horário', onclick: function () { duplicarMissaParaMim(m); } }, 'Duplicar missa')
          : null,
        (!travada) ? h('button', { class: 'bt', type: 'button', title: 'Adiciona uma música (prevista ou adicional) ou uma parte fixa em qualquer posição desta missa', onclick: function () { abrirModalAdicionarNaMissa(''); } }, '+ Adicionar parte') : null,
        h('button', { class: 'bt' + (S.ocultarFixas ? ' tem-cifra' : ''), id: 'bt-ocultar-fixas', type: 'button', title: 'Esconde as partes fixas já preenchidas (salvo na sua conta)', onclick: function () {
          S.ocultarFixas = !S.ocultarFixas;
          salvarPrefUsuario('ocultarFixas', S.ocultarFixas);
          desenharRoteiro();
        } }, S.ocultarFixas ? 'Mostrar fixas' : 'Ocultar fixas'),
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
      h('p', { class: 'telao-estouro oculto', id: 'telao-estouro', role: 'alert' }),
      h('div', { class: 'telao-acoes' },
        h('button', { class: 'bt primario grande', type: 'button', id: 'bt-palco', title: 'Abre o painel do músico com cifra + controle de slides e telão na 2ª tela', onclick: abrirModoPalco }, 'Modo Palco'),
        h('button', { class: 'bt grande', type: 'button', id: 'bt-baixar', onclick: baixarPptx }, 'Baixar .pptx'),
        h('button', { class: 'bt grande', type: 'button', id: 'bt-cifras', onclick: abrirCadernoCifras }, 'Baixar cifras'),
        h('button', { class: 'bt', type: 'button', onclick: copiarRoteiro }, 'Copiar roteiro'),
        h('button', { class: 'bt', type: 'button', title: 'Copia o roteiro completo com tons, observações e links do YouTube para enviar no WhatsApp antes do ensaio', onclick: copiarResumoEnsaio }, 'Resumo p/ ensaio'),
        h('button', { class: 'bt', type: 'button', title: 'Mostra suas músicas mais tocadas e as esquecidas nas suas missas', onclick: abrirRelatorioRepertorio }, '📊 Meu repertório'),
        Dados.modo === 'firebase'
          ? h('button', { class: 'bt', type: 'button', title: 'Gera link único desta missa para a equipe e para a banda seguir ao vivo sem cadastro', onclick: function () { abrirModalCompartilharMissa(m); } }, '🔗 Compartilhar')
          : h('button', { class: 'bt', type: 'button', title: 'Cria uma cópia desta missa para outro horário', onclick: function () { duplicarMissaParaMim(m); } }, 'Duplicar missa')),
      h('p', { class: 'faltas', id: 'telao-faltas', 'aria-live': 'polite' }),
      h('div', { class: 'fita', id: 'fita' }));
    raiz.appendChild(esquerda); raiz.appendChild(direita);
    raiz.appendChild(h('div', { class: 'barra-fixa' },
      h('button', { class: 'bt primario', type: 'button', id: 'bt-palco-fixo', onclick: abrirModoPalco }, 'Modo Palco'),
      h('button', { class: 'bt', type: 'button', id: 'bt-cifras-fixo', onclick: abrirCadernoCifras }, 'Cifras'),
      h('button', { class: 'bt', type: 'button', id: 'bt-baixar-fixo', onclick: baixarPptx }, 'Baixar .pptx')));
    const desenharGuiaLit = function () {
      const box = $('#guia-lit-box', raiz);
      if (!box) return;
      limpa(box);
      const c = litDaMissa(m);
      if (!c) { box.appendChild(h('p', { class: 'lit-faixa' }, 'Escolha a data da missa para ver a celebração do dia.')); return; }
      const g = GUIA_LIT[c.tempo];
      const dif = travada ? [] : diferencasLit(m, c);
      const trocar = function (modo) {
        m.celebra = modo; missaMudou(); aoMudarDia();
      };
      let linhaSalmo = null;
      if (parteEstaAtivaNaMissa(m, 'salmo')) {
        const es = estadoSalmo.id === m.id && estadoSalmo.iso === c.iso ? estadoSalmo.st : '', ps = m.escolhas && m.escolhas.salmo;
        const tem = !!(ps && (ps.m === 'item' || String(ps.t || '').trim()));
        const p = function (cls, txt, bt, fn) { return h('p', { class: 'guia-lit-salmo ' + cls, id: 'lit-salmo' }, h('span', null, txt), bt && !travada ? h('button', { class: 'bt mini', type: 'button', onclick: fn }, bt) : null); };
        if (tem && m.salmoDe && m.salmoDe !== c.iso) linhaSalmo = p('ruim', '✋ O Salmo é de ' + LIT.porExtenso(m.salmoDe) + ', mas esta missa usa a liturgia de ' + LIT.porExtenso(c.iso) + '.');
        else if (tem && m.salmoDe === c.iso) linhaSalmo = p('certo', '✓ Salmo de ' + LIT.porExtenso(c.iso) + (LIT.RE_NOITE.test(m.salmoNome || '') ? ' (' + m.salmoNome + ')' : ''));
        else if (!tem && es === 'buscando') linhaSalmo = p('', 'Buscando o Salmo de ' + LIT.porExtenso(c.iso) + '…');
        else if (!tem && es === 'varios') linhaSalmo = p('', 'Esta celebração tem vários Salmos. Escolha qual será cantado.', 'Escolher', abrirSalmoDoDia);
        else if (!tem && es === 'erro') linhaSalmo = p('ruim', 'Não consegui buscar o Salmo' + (navigator.onLine === false ? ' (sem internet)' : '') + '.', 'Tentar de novo', function () { salmoAutomatico(m, true); });
      }
      const tag = function (tem, nome) { return h('span', { class: 'guia-tag ' + (tem ? 'ok' : 'alerta') }, (tem ? '✓ Com ' : '✗ Sem ') + nome); };
      box.appendChild(h('div', { class: 'guia-lit' + (dif.length ? ' guia-lit-pendente' : '') },
        h('div', { class: 'guia-lit-topo' },
          h('strong', { id: 'lit-celebracao' }, '📅 ' + c.titulo + (c.domingo || c.solene ? ' · Ano ' + c.ano : '')),
          h('div', { class: 'guia-lit-tags' },
            h('span', { class: 'guia-tag' }, 'Cor: ' + nomeCorLit(c.cor) + (c.cor === 'rosa' ? ' ou roxo' : '')),
            tag(c.gloria, 'Glória'), tag(c.creio, 'Creio'), tag(c.aleluia, 'Aleluia'))),
        h('p', { class: 'guia-lit-dia' + (c.vespera ? ' vespera' : ''), id: 'lit-dia' }, c.vespera ? h('strong', null, '🌙 ' + textoDiaLit(c) + '.') : textoDiaLit(c) + '.',
          (c.podeVespera && !travada) ? h('button', { class: 'bt mini', id: 'lit-trocar', type: 'button', onclick: function () { trocar(c.vespera ? 'dia' : 'seguinte'); } },
            c.vespera ? ('Não: usar a de ' + LIT.porExtenso(c.outra.iso).split(',')[0]) : ('É missa da noite? Usar a de ' + LIT.porExtenso(c.outra.iso).split(',')[0])) : null),
        (c.vespera && c.semHora) ? h('p', { class: 'guia-lit-dica' }, 'Sem horário escrito, o app considera missa da noite. Escreva o horário (ex.: Sáb 19h) para ele decidir certo.') : null,
        c.vigiliaPropria ? h('p', { class: 'guia-lit-dica' }, 'Esta celebração tem Missa da Vigília própria: as leituras e o Salmo podem ser diferentes. Confirme com o padre.') : null,
        c.confirmar ? h('p', { class: 'guia-lit-dica' }, 'Nesta noite se encontram ' + c.titulo + ' e ' + c.outra.titulo + '. Confirme com o padre qual será rezada.') : null,
        g ? h('p', { class: 'guia-lit-dica' }, g.dica) : null,
        linhaSalmo,
        h('div', { class: 'guia-lit-acao' },
          h('button', { class: 'bt mini quieto', type: 'button', onclick: function () { irPara('liturgia'); } }, 'Guia de Liturgia'),
          !travada ? h('button', { class: 'bt mini', id: 'bt-salmo-dia', type: 'button', onclick: abrirSalmoDoDia }, '📖 Salmo do dia') : null,
          dif.length ? h('button', { class: 'bt mini primario guia-bt-aplicar', id: 'lit-aplicar', type: 'button', onclick: function () {
            aplicarLit(m, c); refletirCabecalhoMissa(m); desenharRoteiro(); desenharTelao(); desenharGuiaLit();
            aviso('Missa ajustada para ' + c.titulo + '.');
            salmoAutomatico(m, true);
          } }, 'Ajustar: ' + dif.map(function (x) { return x.txt; }).join(', ')) : null)));
    };
    redesenharGuiaLit = desenharGuiaLit;
    setTimeout(function () {
      desenharGuiaLit(); desenharRoteiro(); desenharTelao();
      // ao abrir uma missa sua, já salva e ainda por acontecer, completa o Salmo se estiver vazio
      if (!travada && Dados.missas.has(m.id) && m.data >= hojeISO() && (Dados.modo !== 'firebase' || (Dados.usuario && m.criadoPor === Dados.usuario.uid))) salmoAutomatico(m);
    }, 0);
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
    let bloco = null, secAtual = null, ocultadas = 0;
    const rotAtual = roteiroDaMissa(m);
    rotAtual.forEach(function (p, idxRot) {
      if (S.ocultarFixas && !p.extra && ehParteFixaSemCifra(p.k, m)) {
        const rFix = resolver(p, m, uso);
        if (!rFix.ativo || rFix.tipo === 'item') { ocultadas++; return; }
      }
      const sec = C.SECOES.filter(function (s) { return s.k === p.secao; })[0];
      if (!bloco || (sec && sec.k !== secAtual)) {            // nome da seção sempre que ela muda, na ordem real do roteiro
        bloco = h('div', { class: 'secao' }, h('h3', null, sec ? sec.nome : 'Outras partes'));
        secAtual = sec ? sec.k : '';
        frag.appendChild(bloco);
      }
      bloco.appendChild(linhaParte(p, m, uso, idxRot, rotAtual.length));
    });
    const btFx = $('#bt-ocultar-fixas');
    if (btFx) { btFx.textContent = S.ocultarFixas ? ('Mostrar fixas (' + ocultadas + ')') : 'Ocultar fixas'; btFx.classList.toggle('tem-cifra', !!S.ocultarFixas); }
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
  function moverParteExtra(m, kExtra, dir) {
    if (!m || !Array.isArray(m.extras)) return;
    const lista = roteiroDaMissa(m);
    const idx = lista.findIndex(function (x) { return x.k === kExtra; });
    if (idx < 0) return;
    const alvoIdx = idx + dir;
    if (alvoIdx < 0 || alvoIdx >= lista.length) return;
    const novaLista = lista.slice();
    const mov = novaLista.splice(idx, 1)[0];
    novaLista.splice(alvoIdx, 0, mov);
    const novosExtras = [];
    for (let i = 0; i < novaLista.length; i++) {
      const it = novaLista[i];
      if (!it.extra) continue;
      const orig = m.extras.find(function (e) { return e && e.k === it.k; });
      if (!orig) continue;
      const ant = i > 0 ? novaLista[i - 1] : null;
      const prox = i + 1 < novaLista.length ? novaLista[i + 1] : null;
      const copia = Object.assign({}, orig);
      copia.apos = ant ? ant.k : '__inicio__';
      copia.secao = (ant && ant.secao) ? ant.secao : ((prox && prox.secao) ? prox.secao : (copia.secao || 'comunhao'));
      novosExtras.push(copia);
    }
    m.extras = novosExtras;
    missaMudou();
    desenharRoteiro();
    desenharTelao();
  }

  function removerParteExtra(m, kExtra) {
    if (!m || !Array.isArray(m.extras)) return;
    const lista = roteiroDaMissa(m);
    const idx = lista.findIndex(function (x) { return x.k === kExtra; });
    const novoAnc = idx > 0 ? lista[idx - 1].k : '__inicio__';
    m.extras = m.extras.filter(function (e) { return e && e.k !== kExtra; }).map(function (e) {
      if (e.apos === kExtra) return Object.assign({}, e, { apos: novoAnc });
      return e;
    });
    if (m.escolhas) delete m.escolhas[kExtra];
    if (m.ativos) delete m.ativos[kExtra];
    if (m.tons) delete m.tons[kExtra];
    missaMudou();
    desenharRoteiro();
    desenharTelao();
  }

  function renomearParteExtra(m, kExtra) {
    if (!m || !Array.isArray(m.extras)) return;
    const ex = m.extras.find(function (e) { return e && e.k === kExtra; });
    if (!ex) return;
    const inp = h('input', { type: 'text', value: ex.nome || '', placeholder: 'Ex.: 2º Canto de Comunhão, Ladainha…', 'data-foco': true });
    const salvarNome = function () {
      const nv = inp.value.trim();
      if (!nv) { aviso('Digite um nome para esta parte.', 'erro'); return; }
      ex.nome = nv;
      ex.curto = nv.slice(0, 22);
      fecharJanela();
      missaMudou();
      desenharRoteiro();
      desenharTelao();
    };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); salvarNome(); } });
    abrirJanela('Renomear parte adicional', h('div', { class: 'pin-form' },
      h('label', { class: 'campo' }, h('span', null, 'Nome exibido na missa'), inp),
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
        h('button', { class: 'bt primario', type: 'button', onclick: salvarNome }, 'Salvar nome'))));
  }

  function abrirModalAdicionarNaMissa(aposInicial) {
    const m = S.missa; if (!m || !podeEditarMissa(m)) return;
    const rotAtual = roteiroDaMissa(m);
    let tipoSel = 'musica';
    let aposSel = aposInicial || (rotAtual.some(function (x) { return x.k === 'comunhao'; }) ? 'comunhao' : (rotAtual.length ? rotAtual[rotAtual.length - 1].k : '__inicio__'));
    const sugsMusica = ['Canto adicional', '2º Canto de Comunhão', 'Adoração / Bênção', 'Canto Mariano', 'Meditação', 'Ação de Graças'];
    const sugsFixa = ['Parte fixa adicional', 'Oração / Consagração', 'Ladainha', 'Oração de São Miguel', 'Bênção do Santíssimo', 'Rito Especial'];

    const inpNome = h('input', { type: 'text', value: 'Canto adicional', placeholder: 'Ex.: 2º Canto de Comunhão, Oração de São Miguel…', 'data-foco': true });
    let nomeEditadoManual = false;
    inpNome.addEventListener('input', function () { nomeEditadoManual = true; });

    const selPos = h('select', { onchange: function (e) { aposSel = e.target.value; } },
      h('option', { value: '__inicio__', selected: aposSel === '__inicio__' }, 'No início (antes de tudo)'),
      rotAtual.map(function (p) {
        return h('option', { value: p.k, selected: aposSel === p.k }, 'Logo após: ' + p.nome);
      }));

    const boxSugs = h('div', { class: 'add-sugs' });
    const btTipoMus = h('button', { type: 'button', class: 'add-tipo-card sel', onclick: function () { mudarTipo('musica'); } },
      h('strong', null, '🎵 Música / Canto'),
      h('span', null, 'Canto já previsto no banco ou adicional (com cifra e transposição)'));
    const btTipoFix = h('button', { type: 'button', class: 'add-tipo-card', onclick: function () { mudarTipo('fixa'); } },
      h('strong', null, '📜 Parte fixa / Oração'),
      h('span', null, 'Oração, ladainha, consagração ou texto fixo (do banco ou digitado)'));

    const desenharSugs = function () {
      limpa(boxSugs);
      const ls = tipoSel === 'fixa' ? sugsFixa : sugsMusica;
      ls.forEach(function (sg) {
        boxSugs.appendChild(h('button', { type: 'button', class: 'tempo-chip', onclick: function () { inpNome.value = sg; nomeEditadoManual = true; } }, sg));
      });
    };
    const mudarTipo = function (novo) {
      tipoSel = novo;
      btTipoMus.classList.toggle('sel', tipoSel === 'musica');
      btTipoFix.classList.toggle('sel', tipoSel === 'fixa');
      if (!nomeEditadoManual) inpNome.value = tipoSel === 'fixa' ? 'Parte fixa adicional' : 'Canto adicional';
      desenharSugs();
    };
    desenharSugs();

    const confirmarAdd = function (modoCria) {
      const nome = inpNome.value.trim() || (tipoSel === 'fixa' ? 'Parte fixa adicional' : 'Canto adicional');
      const anc = selPos.value || '__inicio__';
      const refObj = anc === '__inicio__' ? rotAtual[0] : rotAtual.find(function (x) { return x.k === anc; });
      const secao = (refObj && refObj.secao) ? refObj.secao : 'comunhao';
      const kNova = novoId('ext');
      m.extras = Array.isArray(m.extras) ? m.extras : [];
      m.extras.push({
        k: kNova,
        nome: nome,
        curto: nome.slice(0, 22),
        secao: secao,
        tipoExtra: tipoSel,
        modo: modoCria === 'texto' ? 'texto' : 'item',
        fixo: tipoSel === 'fixa',
        apos: anc
      });
      m.ativos = m.ativos || {};
      m.ativos[kNova] = true;
      if (modoCria === 'texto') {
        m.escolhas = m.escolhas || {};
        m.escolhas[kNova] = { m: 'texto', t: '' };
      }
      missaMudou();
      fecharJanela();
      desenharRoteiro();
      desenharTelao();
      const parteCriada = parteDoRoteiro(kNova, m);
      if (modoCria === 'texto') {
        const ta = $('#txt-' + kNova);
        if (ta) { try { ta.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} ta.focus(); }
      } else if (parteCriada) {
        abrirEscolha(parteCriada);
      }
    };

    abrirJanela('Adicionar música ou parte fixa na missa', h('div', { class: 'pin-form' },
      h('p', { class: 'apagado' }, 'Escolha o tipo de item e em qual ponto do roteiro ele deve entrar (vale só para esta missa; depois você pode subir/descer com ↑ ↓).'),
      h('div', { class: 'add-tipo-grid' }, btTipoMus, btTipoFix),
      h('label', { class: 'campo' }, h('span', null, 'Onde colocar na missa'), selPos),
      h('label', { class: 'campo' }, h('span', null, 'Nome do momento'), inpNome),
      boxSugs,
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Cancelar'),
        h('button', { class: 'bt', type: 'button', onclick: function () { confirmarAdd('texto'); } }, 'Digitar texto agora'),
        h('button', { class: 'bt primario', type: 'button', onclick: function () { confirmarAdd('banco'); } }, 'Escolher do banco →'))));
  }

  async function abrirModalCompartilharMissa(m) {
    if (!m) return;
    if (Dados.modo !== 'firebase') {
      aviso('O link único da missa precisa do banco online (Firebase) conectado.', 'erro');
      return;
    }
    const jaSalva = Dados.missas.has(m.id);
    if (!jaSalva || S.missaSuja) {
      if (podeEditarMissa(m) && !missaVazia(m)) {
        try {
          if (S.missaSuja) await salvarMissaDepois.agora();
          else await Dados.salvarMissa(JSON.parse(JSON.stringify(m)));
        } catch (e) {
          aviso('Salve a missa antes de compartilhar o link.', 'erro');
          return;
        }
      } else if (!jaSalva) {
        aviso('Preencha e salve a missa primeiro para gerar o link de compartilhamento.', 'erro');
        return;
      }
    }
    const urlMissa = linkDaMissa(m.id, false);
    const urlBanda = linkDaMissa(m.id, true);
    const titMissa = (m.titulo || 'Missa') + (m.data ? (' · ' + dataBR(m.data)) : '');
    const msgWpp = [
      '🎼 *' + titMissa + '*' + (m.ministerio ? (' — ' + m.ministerio.trim()) : ''),
      '',
      '🔗 Abrir roteiro, cifras e slides:',
      urlMissa,
      '',
      '🎸 Link direto p/ banda (entrar em Seguir ao vivo — não precisa cadastro):',
      urlBanda
    ].join('\n');

    const inpUrl = h('input', { type: 'text', value: urlMissa, readonly: true, onclick: function (e) { e.target.select(); } });
    const inpBanda = h('input', { type: 'text', value: urlBanda, readonly: true, onclick: function (e) { e.target.select(); } });

    abrirJanela('Compartilhar link desta missa', h('div', { class: 'pin-form' },
      h('p', { class: 'apagado' }, 'Qualquer pessoa com o link abre exatamente esta celebração — ', h('strong', null, 'mesmo sem ter conta cadastrada'), ' (pode ver cifras, baixar e seguir ao vivo no Modo Palco).'),
      h('label', { class: 'campo' },
        h('span', null, '🔗 Link único da missa (roteiro, cifras e prévia)'),
        h('div', { class: 'ed-link-row' }, inpUrl,
          h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
            try { await navigator.clipboard.writeText(urlMissa); aviso('Link da missa copiado!'); }
            catch (e) { inpUrl.select(); aviso('Selecione e copie o link acima.'); }
          } }, 'Copiar'))),
      h('label', { class: 'campo' },
        h('span', null, '🎸 Link direto p/ Banda (já abre em Seguir ao vivo)'),
        h('div', { class: 'ed-link-row' }, inpBanda,
          h('button', { class: 'bt mini', type: 'button', onclick: async function () {
            try { await navigator.clipboard.writeText(urlBanda); aviso('Link p/ Banda copiado!'); }
            catch (e) { inpBanda.select(); aviso('Selecione e copie o link acima.'); }
          } }, 'Copiar'))),
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Fechar'),
        h('a', { class: 'bt primario', href: 'https://wa.me/?text=' + encodeURIComponent(msgWpp), target: '_blank', rel: 'noopener noreferrer' }, '💬 Enviar no WhatsApp'))));
  }

  function linhaParte(p, m, uso, idxRot, totalRot) {
    const r = resolver(p, m, uso);
    const trav = !podeEditarMissa(m);
    const txtEf = textoSlidesDaParte(p, m, r);
    const n = (r.ativo && String(txtEf).trim()) ? C.apararBrancos(C.parseTexto(txtEf)).length : 0;
    const falta = r.ativo && !n && Dados.itens.size > 0;
    const linha = h('div', { class: 'parte' + (r.ativo ? '' : ' desligada') + (falta ? ' falta' : '') + (p.extra ? ' parte-extra' : ''), 'data-k': p.k });
    linha.appendChild(h('input', { type: 'checkbox', id: 'liga-' + p.k, class: 'liga', checked: r.ativo, disabled: trav, title: 'Usar nesta missa', 'aria-label': 'Usar ' + p.nome + ' nesta missa',
      onchange: function (e) { m.ativos = m.ativos || {}; m.ativos[p.k] = e.target.checked; missaMudou(); desenharRoteiro(); desenharTelao(); } }));
    const colNome = h('div', { class: 'parte-nome' }, h('span', null, p.nome));
    if (p.extra) {
      const tagRow = h('div', { class: 'parte-extra-ctrl' },
        h('span', { class: 'etiqueta' }, p.tipoExtra === 'fixa' ? '📜 fixa' : '🎵 extra'));
      if (!trav) {
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico', type: 'button', disabled: idxRot <= 0, title: 'Subir na ordem da missa', onclick: function () { moverParteExtra(m, p.k, -1); } }, '↑'));
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico', type: 'button', disabled: typeof totalRot === 'number' && idxRot >= totalRot - 1, title: 'Descer na ordem da missa', onclick: function () { moverParteExtra(m, p.k, 1); } }, '↓'));
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico', type: 'button', title: 'Renomear esta parte', onclick: function () { renomearParteExtra(m, p.k); } }, '✎'));
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico perigo', type: 'button', title: 'Remover desta missa', onclick: function () { removerParteExtra(m, p.k); } }, '×'));
      }
      colNome.appendChild(tagRow);
    }
    linha.appendChild(colNome);
    const ehMel = ehParteMelodia(p.k);
    const escolha = h('div', { class: 'parte-escolha ' + (r.tipo === 'texto' ? (ehMel ? 'tipo-texto-melodia' : 'tipo-texto') : 'tipo-item') });
    if (r.tipo === 'texto') {
      const ehAclam = p.k === 'aclamacao';
      const placeholderTxt = ehAclam
        ? (missaSemAleluia(m)
          ? 'Digite só a estrofe do dia… ("Louvor e glória a ti, Senhor, Cristo, Palavra de Deus!" entra antes e depois sozinho)'
          : 'Digite só a estrofe / versículo do dia… (o "Aleluia" entra antes e depois automaticamente)')
        : (p.negrito ? (ehMel ? 'Cole ou digite o refrão do Salmo…' : 'Digite a resposta do povo') : 'Digite o texto desta missa (linha em branco = novo slide)');
      const ta = h('textarea', { 'data-k': p.k, id: 'txt-' + p.k, rows: '1', spellcheck: 'true', lang: 'pt-BR', disabled: !r.ativo || trav,
        'aria-label': ehAclam ? 'Estrofe do dia da Aclamação ao Evangelho' : (p.nome + ' desta missa'), placeholder: placeholderTxt,
        oninput: function (e) {
          const ant = m.escolhas[p.k] && m.escolhas[p.k].m === 'texto' ? m.escolhas[p.k] : null;
          const novo = { m: 'texto', t: e.target.value };
          if (ant && ant.c) { novo.c = ant.c; if (ant.tom) novo.tom = ant.tom; }
          if (ant && ant.melodiaId) { novo.melodiaId = ant.melodiaId; }
          if (ant && ant.estrofes) { novo.estrofes = ant.estrofes; }
          m.escolhas[p.k] = novo;
          autoAltura(e.target);
          missaMudou(); telaoDepois(); contagemDepois();
        } });
      ta.value = r.texto;
      const temCifTexto = !!(r.cifra && r.cifra.trim());
      if (ehMel) {
        const linhaTop = h('div', { class: 'parte-texto-top' },
          ta,
          h('button', { class: 'bt quieto mini bt-fmt-lit', type: 'button', disabled: !r.ativo || trav,
            title: ehAclam ? 'Limpa referências (Mt/Lc/V.) e deixa só a estrofe pronta (o Aleluia entra sozinho)' : 'Formata texto colado da Liturgia Diária (marca refrão em negrito e separa slides)',
            onclick: function () {
              const fmt = formatarTextoLiturgia(ta.value, p.k);
              if (!fmt) { aviso('Cole primeiro o texto do ' + p.nome + ' na caixa.', 'erro'); ta.focus(); return; }
              ta.value = fmt;
              ta.dispatchEvent(new Event('input', { bubbles: true }));
              aviso(ehAclam ? 'Estrofe formatada! O refrão entra antes e depois nos slides.' : 'Texto formatado para slides!');
            } }, '✨ Formatar'),
          !ehAclam ? h('button', { class: 'bt quieto mini bt-do-banco', type: 'button', disabled: !r.ativo || trav, title: 'Escolher um item completo do banco em vez de digitar', onclick: function () { abrirEscolha(p); } }, 'do banco') : null);

        const mel = ehAclam ? itemMelodiaAclamacaoEfetivo(p, m, r) : (r.melodiaId ? Dados.itens.get(r.melodiaId) : null);
        const linhaMel = h('div', { class: 'parte-melodia-bar' });
        if (mel) {
          const rotMel = (ehAclam ? '♪ Aleluia: ' : '♪ Melodia: ') + (mel.titulo || 'Sem nome');
          linhaMel.appendChild(h('button', { class: 'escolher melodia-btn', type: 'button', disabled: !r.ativo || trav,
            title: rotMel + ' (clique para trocar o Aleluia / melodia)',
            onclick: function () { abrirEscolhaMelodia(p); } },
            h('span', { class: 'esc-titulo' }, rotMel),
            (!r.melodiaId && ehAclam) ? h('span', { class: 'etiqueta' }, 'padrão') : null));
          const temCifMel = !!(mel.cifra && mel.cifra.trim());
          if (temCifMel) {
            const ctMel = controleTomParte(p, m, mel, !r.ativo || trav, function () { desenharRoteiro(); });
            if (ctMel) linhaMel.appendChild(ctMel);
            linhaMel.appendChild(h('button', { class: 'bt mini tem-cifra bt-cifra-ico', type: 'button', disabled: !r.ativo || Dados.somenteLeitura,
              title: 'Ver ou editar a cifra desta melodia no banco',
              onclick: function () { abrirCifraDoItem(mel); } }, '♪'));
          } else {
            linhaMel.appendChild(h('button', { class: 'bt quieto mini bt-add-cifra', type: 'button', disabled: !r.ativo || Dados.somenteLeitura,
              title: 'Adicionar cifra a este Aleluia no banco',
              onclick: function () { abrirCifraDoItem(mel); } }, '+ Cifra'));
          }
        } else if (temCifTexto) {
          linhaMel.appendChild(h('button', { class: 'escolher melodia-btn', type: 'button', disabled: !r.ativo || trav,
            title: 'Cifra avulsa só desta missa — clique para escolher uma melodia do banco',
            onclick: function () { abrirEscolhaMelodia(p); } },
            h('span', { class: 'esc-titulo' }, '♪ Cifra avulsa (desta missa)')));
          const ctTxt = controleTomParte(p, m, { titulo: p.nome, tom: r.tom, cifra: r.cifra }, !r.ativo || trav, function () { desenharRoteiro(); });
          if (ctTxt) linhaMel.appendChild(ctTxt);
          linhaMel.appendChild(h('button', { class: 'bt mini tem-cifra bt-cifra-ico', type: 'button', disabled: !r.ativo || trav,
            title: 'Ver ou editar a cifra desta parte (desta missa)',
            onclick: function () { abrirCifraDaParte(p); } }, '♪'));
        } else {
          const rotPadrao = ehAclam
            ? (missaSemAleluia(m) ? '♪ Refrão: Louvor e glória (padrão · trocar…)' : '♪ Aleluia padrão (automático · trocar…)')
            : '♪ Escolher melodia base…';
          linhaMel.appendChild(h('button', { class: 'escolher' + (ehAclam ? '' : ' vazio') + ' melodia-btn', type: 'button', disabled: !r.ativo || trav,
            title: ehAclam ? 'Clique para escolher um Aleluia/melodia cadastrado no banco' : 'Escolher uma melodia/cifra reutilizável do banco de Melodias',
            onclick: function () { abrirEscolhaMelodia(p); } },
            h('span', { class: 'esc-titulo' }, rotPadrao)));
          linhaMel.appendChild(h('button', { class: 'bt quieto mini bt-add-cifra', type: 'button', disabled: !r.ativo || trav,
            title: 'Colar uma cifra avulsa só para esta missa',
            onclick: function () { abrirCifraDaParte(p); } }, '+ Cifra avulsa'));
        }
        if (ehAclam) {
          const infoRefVis = extrairRefraoAclamacao(p, m, r);
          const refVisTxt = infoRefVis.template
            ? 'Modelo com {{ESTROFE}} (' + ((infoRefVis.mel && infoRefVis.mel.titulo) || 'melodia') + ')'
            : C.textoPuro(infoRefVis.refrao || '').replace(/\s+/g, ' ').trim();
          escolha.appendChild(linhaMel);
          escolha.appendChild(linhaTop);
          if (refVisTxt) {
            escolha.appendChild(h('div', { class: 'aclam-ref-info' },
              h('span', null, 'Slides automáticos: '),
              h('strong', null, '“' + (refVisTxt.length > 48 ? refVisTxt.slice(0, 46) + '…' : refVisTxt) + '”'),
              h('span', null, ' → sua estrofe → repete')));
          }
        } else {
          escolha.appendChild(linhaTop);
          escolha.appendChild(linhaMel);
        }
        if (p.k === 'salmo') {
          const temEst = !!(r.estrofes && r.estrofes.trim());
          const nLinEst = temEst ? r.estrofes.trim().split(/\n+/).filter(Boolean).length : 0;
          escolha.appendChild(h('div', { class: 'parte-estrofes-bar' },
            h('button', { class: 'bt mini bt-estrofes' + (temEst ? ' tem-cifra' : ' quieto'), type: 'button', disabled: !r.ativo || trav,
              title: 'Estrofes do Salmo só para o músico (aparecem no Modo Palco e no Caderno de Cifras, sem ir para o telão)',
              onclick: function () { abrirEstrofesDaParte(p); } },
              temEst ? ('📄 Estrofes do Salmo (' + nLinEst + ' linhas · só p/ músico) — Editar') : '📄 + Estrofes do Salmo (só p/ músico · não vai ao telão)')));
        }
      } else if (p.k === 'avisos') {
        escolha.className = 'parte-escolha tipo-avisos';
        const inserirBlocoAviso = function (bloco) {
          const atualV = ta.value.replace(/\s+$/, '');
          ta.value = atualV ? (atualV + '\n\n' + bloco) : bloco;
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          desenharTelao();
        };
        const avSem = avisosSemanaAtual();
        const temAvSem = !!(avSem.texto && avSem.texto.trim());
        const barAv = h('div', { class: 'avisos-bar' },
          h('button', { class: 'bt mini', type: 'button', disabled: !r.ativo || trav, title: 'Inserir cartaz ou imagem 16:9 nos avisos (funciona no Telão e .pptx)', onclick: function () { escolherESalvarImagemSlide(inserirBlocoAviso); } }, '🖼️ + Imagem'),
          h('button', { class: 'bt mini' + (temAvSem ? ' tem-cifra' : ' quieto'), type: 'button', disabled: !r.ativo || trav || !temAvSem,
            title: temAvSem ? ('Puxa os Avisos da Semana salvos' + (avSem.por ? (' por ' + avSem.por) : '')) : 'Nenhum Aviso da Semana salvo ainda',
            onclick: async function () {
              if (ta.value.trim() && !(await confirmar('Substituir avisos desta missa', 'Substituir o texto atual pelos Avisos da Semana da paróquia?', 'Puxar avisos'))) return;
              ta.value = avSem.texto;
              ta.dispatchEvent(new Event('input', { bubbles: true }));
              aviso('Avisos da Semana puxados para esta missa!');
            } }, temAvSem ? '📢 Puxar da semana' : '📢 Sem avisos da semana'),
          ehCoordenador() ? h('button', { class: 'bt mini quieto', type: 'button', disabled: !r.ativo || trav,
            title: 'Salva o conteúdo acima como Avisos da Semana para todas as missas do fim de semana',
            onclick: async function () {
              const txtLimpo = ta.value.replace(/\s+$/, '');
              const cfg = configAtual();
              cfg.avisosSemana = { texto: txtLimpo, atualizado: Date.now(), por: nomeUsuarioAtual() || 'Coordenador' };
              await salvarAjustes(cfg);
              desenharRoteiro();
              aviso(txtLimpo ? 'Avisos da Semana salvos para todas as missas!' : 'Avisos da Semana limpos.');
            } }, '💾 Salvar p/ semana') : null);
        escolha.appendChild(ta);
        escolha.appendChild(barAv);
      } else {
        escolha.appendChild(ta);
        if (temCifTexto) {
          const ct = controleTomParte(p, m, { titulo: p.nome, tom: r.tom, cifra: r.cifra }, !r.ativo || trav, function () { desenharRoteiro(); });
          if (ct) escolha.appendChild(ct);
          escolha.appendChild(h('button', { class: 'bt mini tem-cifra bt-cifra-ico', type: 'button', disabled: !r.ativo || trav,
            title: 'Ver ou editar a cifra desta parte (desta missa)',
            onclick: function () { abrirCifraDaParte(p); } }, '♪'));
        } else {
          escolha.appendChild(h('button', { class: 'bt quieto mini bt-do-banco-span', type: 'button', disabled: !r.ativo || trav, title: 'Escolher do banco em vez de digitar', onclick: function () { abrirEscolha(p); } }, 'ou do banco'));
        }
      }
    } else {
      const rotulo = r.tipo === 'item' ? (r.item.titulo || 'Sem nome') : (r.sumiu ? 'O item escolhido foi apagado' : 'Escolher…');
      const fixaSemCifra = ehParteFixaSemCifra(p.k, m);
      escolha.appendChild(h('button', { class: 'escolher' + (r.tipo === 'item' ? '' : ' vazio'), type: 'button', disabled: !r.ativo || trav, title: rotulo, 'aria-label': p.nome + ': ' + rotulo + '. Trocar', onclick: function () { abrirEscolha(p); } },
        h('span', { class: 'esc-titulo' }, rotulo), (r.auto && r.ativo) ? h('span', { class: 'etiqueta', title: 'Preenchido sozinho com o item de sempre desta parte. Clique para trocar só nesta missa.' }, 'auto') : null));
      if (r.tipo === 'item' && r.item) {
        if (p.k === 'aclamacao' && !trav) {
          escolha.appendChild(h('button', { class: 'bt mini primario', type: 'button', disabled: !r.ativo,
            title: 'Mantém este Aleluia como refrão e abre a caixa para digitar a estrofe do dia',
            onclick: function () {
              m.escolhas[p.k] = { m: 'texto', t: '', melodiaId: r.item.id };
              m.ativos = m.ativos || {}; m.ativos[p.k] = true;
              missaMudou(); desenharRoteiro(); desenharTelao();
              setTimeout(function () { const taA = $('#txt-' + p.k); if (taA) taA.focus(); }, 30);
            } }, '+ Estrofe do dia'));
        }
        const temCifItem = !!(r.item.cifra && r.item.cifra.trim());
        if (temCifItem) {
          const ct = controleTomParte(p, m, r.item, !r.ativo || trav, function () { desenharRoteiro(); });
          if (ct) escolha.appendChild(ct);
          escolha.appendChild(h('button', { class: 'bt mini tem-cifra bt-cifra-ico', type: 'button', disabled: !r.ativo || Dados.somenteLeitura,
            title: 'Ver ou editar a cifra desta música no banco',
            onclick: function () { abrirCifraDoItem(r.item); } }, '♪'));
        } else if (!fixaSemCifra) {
          escolha.appendChild(h('button', { class: 'bt quieto mini bt-add-cifra', type: 'button', disabled: !r.ativo || Dados.somenteLeitura,
            title: 'Colar e salvar a cifra desta música agora mesmo (fica salva no banco)',
            onclick: function () { abrirCifraDoItem(r.item); } }, '+ Cifra'));
        }
      }
    }
    linha.appendChild(escolha);
    const colFim = h('div', { class: 'parte-fim' },
      h('span', { class: 'parte-n', title: n ? plural(n, 'slide', 'slides') : (falta ? 'Sem conteúdo' : '') }, n ? String(n) : (falta ? 'falta' : '')),
      !trav ? h('button', { class: 'bt quieto mini bt-add-apos', type: 'button', title: 'Adicionar música ou parte fixa logo abaixo de ' + p.nome, 'aria-label': 'Adicionar após ' + p.nome, onclick: function () { abrirModalAdicionarNaMissa(p.k); } }, '+') : null);
    linha.appendChild(colFim);
    return linha;
  }
  const contagemDepois = adia(function () {
    // atualiza só as contagens (sem recriar as caixas de texto de quem está digitando)
    const m = S.missa, uso = usoDosItens();
    roteiroDaMissa(m).forEach(function (p) {
      const linha = $('#roteiro .parte[data-k="' + p.k + '"]'); if (!linha) return;
      const r = resolver(p, m, uso);
      const txtC = textoSlidesDaParte(p, m, r);
      const n = (r.ativo && String(txtC).trim()) ? C.apararBrancos(C.parseTexto(txtC)).length : 0;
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
    const estourados = [];
    S.montada.forEach(function (x, i) {
      const rot = x.parte !== ultima ? (x.parte === 'titulo' ? 'Título' : (x.curto || nomeCurto(x.parte))) : '';
      ultima = x.parte;
      const estourou = !!(x.desenho && !x.desenho.branco && x.desenho.estourou);
      if (estourou) estourados.push(i + 1);
      fita.appendChild(h('button', { class: 'mini-slide' + (i === S.slideSel ? ' sel' : '') + (estourou ? ' apertado' : ''), type: 'button', 'data-i': String(i), title: estourou ? 'Este slide tem texto demais (pode cortar no telão)' : '', 'aria-label': 'Slide ' + (i + 1) + ' — ' + x.nome + (estourou ? ' (texto demais)' : ''), onclick: function () { selecionarSlide(i); } },
        elSlide(x.desenho), h('span', { class: 'leg' }, h('b', null, String(i + 1)), estourou ? ' ⚠️' : '', rot ? ' ' + rot : '')));
    });
    const rotulo = S.montada.length ? 'Baixar .pptx · ' + plural(S.montada.length, 'slide', 'slides') : 'Baixar .pptx';
    const btBx = $('#bt-baixar'); if (btBx) btBx.textContent = rotulo;
    const btBxF = $('#bt-baixar-fixo');
    if (btBxF) { btBxF.textContent = S.montada.length ? 'Slides (' + S.montada.length + ')' : 'Slides'; btBxF.setAttribute('aria-label', rotulo); }
    const mtp = $('#mob-tab-previa');
    if (mtp) mtp.textContent = S.montada.length ? ('📺 Prévia (' + S.montada.length + ')') : '📺 Prévia';
    const nCif = musicasParaCifras(m, false).musicas.length;
    const btC = $('#bt-cifras'); if (btC) btC.textContent = nCif ? 'Baixar cifras · ' + nCif : 'Baixar cifras';
    const btCF = $('#bt-cifras-fixo'); if (btCF) btCF.textContent = nCif ? 'Cifras (' + nCif + ')' : 'Cifras';
    const faltas = $('#telao-faltas');
    if (faltas) {
      const uso = usoDosItens(), nomes = [];
      if (Dados.itens.size) roteiroDaMissa(m).forEach(function (p) { const r = resolver(p, m, uso); if (r.ativo && !String(textoSlidesDaParte(p, m, r)).trim()) nomes.push(p.nome); });
      const msgs = [];
      if (estourados.length) {
        msgs.push('⚠️ Este slide tem texto demais (' + (estourados.length === 1 ? 'slide ' : 'slides ') + estourados.join(', ') + ') — divida com linha em branco para não cortar.');
      }
      if (nomes.length) {
        msgs.push((nomes.length === 1 ? 'Falta 1 parte: ' : 'Faltam ' + nomes.length + ' partes: ') + nomes.join(', ') + '. Preencha ou desligue a caixinha.');
      }
      faltas.textContent = msgs.join(' · ');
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
      const alEst = $('#telao-estouro'); if (alEst) { alEst.classList.add('oculto'); alEst.textContent = ''; }
      return;
    }
    tel.appendChild(elSlide(x.desenho));
    const est = !!(x.desenho && !x.desenho.branco && x.desenho.estourou);
    $('#telao-pos').textContent = (S.slideSel + 1) + ' de ' + S.montada.length + ' · ' + (x.parte === 'titulo' ? 'Título' : x.nome) + (x.desenho.branco ? ' (slide preto)' : (est ? ' · ⚠️ texto demais' : ''));
    const alEst = $('#telao-estouro');
    if (alEst) {
      alEst.classList.toggle('oculto', !est);
      alEst.textContent = est ? '⚠️ Este slide tem texto demais e pode ser cortado no telão. Divida em dois slides com uma linha em branco.' : '';
    }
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
    if (Dados.modo === 'firebase' && !ehUsuarioAprovado()) { aviso('Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.', 'erro'); abrirModalConta(); return; }
    if (S.missaSuja) salvarMissaDepois.agora();
    S.missa = novaMissa(); S.missaSuja = false; S.slideSel = 0; marcaSalvo('');
    try { localStorage.removeItem(CHAVE + 'aberta'); } catch (e) { /* ok */ }
    aplicarCor(); mostrarAba();
    const t = $('#m-titulo'); if (t) t.focus();
  }
  function abrirMissa(m, semPush) {
    if (S.missaSuja) salvarMissaDepois.agora();
    const mesmaAberta = !!(S.missa && S.missa.id === m.id);
    const rasc = mesmaAberta ? null : lerRascunhoLocalMissa(m.id);
    const usarRasc = !!(rasc && podeEditarMissa(rasc.missa));
    S.missa = JSON.parse(JSON.stringify(usarRasc ? rasc.missa : m)); S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {}; S.missa.extras = Array.isArray(S.missa.extras) ? S.missa.extras : [];
    S.slideSel = 0; S.missaSuja = false; marcaSalvo('');
    if (usarRasc) { S.missaSuja = true; S.mudancas++; marcaSalvo('Edição recuperada · salvando…'); salvarMissaDepois(); }
    try { localStorage.setItem(CHAVE + 'aberta', m.id); } catch (e) { /* ok */ }
    aplicarCor(); S.aba = 'montar';
    if (!semPush) {
      const hM = (Dados.modo === 'firebase' && Dados.missas.has(m.id) && location.hash.indexOf('#missa/') === 0)
        ? ('#missa/' + encodeURIComponent(m.id))
        : '#montar';
      empurrarHistorico(hM, 'missa', { aba: 'montar', missaId: m.id });
    }
    mostrarAba();
  }
  function abrirMissasAnteriores(filtroInicial) {
    const todas = Array.from(Dados.missas.values()).sort(function (a, b) { return (b.data || '').localeCompare(a.data || '') || (b.atualizado || 0) - (a.atualizado || 0); });
    const minhas = Dados.usuario ? todas.filter(missaEhMinha) : [];
    const fIni = (filtroInicial === 'minhas' || filtroInicial === 'todas') ? filtroInicial : '';
    let filtro = fIni || (Dados.usuario && minhas.length > 0 ? 'minhas' : 'todas');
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
              null),
            h('span', null, (m.ministerio ? m.ministerio + ' · ' : '') + dataBR(m.data) + ' · ' + plural(n, 'item do banco', 'itens do banco') + (m.editadoPorNome && m.editadoPorNome !== m.criadoPorNome ? (' · editado por ' + m.editadoPorNome) : ''))),
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); abrirMissa(m); } }, 'Abrir'),
            Dados.modo === 'firebase' ? h('button', { class: 'bt quieto mini', type: 'button', title: 'Compartilhar link único desta missa', onclick: function () { abrirModalCompartilharMissa(m); } }, '🔗') : null,
            ehUsuarioAprovado() ? h('button', { class: 'bt', type: 'button', title: 'Cria uma missa nova sua com as mesmas escolhas', onclick: function () {
              const c = JSON.parse(JSON.stringify(m));
              c.id = novoId('m'); c.data = hojeISO(); c.titulo = ''; c.ministerio = '';
              c.temPin = false; c.pinHash = ''; c.criado = Date.now();
              c.criadoPor = Dados.usuario ? Dados.usuario.uid : '';
              c.criadoPorNome = nomeUsuarioAtual() || '';
              delete c.atualizado;
              ['salmo', 'aclamacao', 'preces', 'avisos'].forEach(function (k) {
                if (c.escolhas && c.escolhas[k] && c.escolhas[k].m === 'texto') {
                  if (k === 'aclamacao' && c.escolhas[k].melodiaId) {
                    c.escolhas[k] = { m: 'texto', t: '', melodiaId: c.escolhas[k].melodiaId };
                  } else {
                    delete c.escolhas[k];
                    if (c.tons) delete c.tons[k];
                  }
                }
              });
              if (c.ativos && 'avisos' in c.ativos) c.ativos.avisos = false;
              fecharJanela(); abrirMissa(c); missaMudou(); aviso('Missa nova criada na sua conta com as mesmas músicas.');
            } }, 'Usar de base') : null,
            podeApagar ? h('button', { class: 'bt quieto perigo', type: 'button', onclick: async function () {
              if (!(await confirmar('Apagar missa', 'Apagar "' + (m.titulo || 'Sem título') + '" de ' + dataBR(m.data) + '? As músicas continuam no banco.', 'Apagar', true))) { abrirMissasAnteriores(filtro); return; }
              try {
                await Dados.apagarMissa(m.id);
                if (S.missa && S.missa.id === m.id) { S.missa = novaMissa(); S.missaSuja = false; mostrarAba(); }
                aviso('Missa apagada.');
              } catch (e) { aviso(mensagemErro(e), 'erro'); }
              abrirMissasAnteriores(filtro);
            } }, 'Apagar') : null)));
      });
      wrap.appendChild(corpo);
    };
    desenhar();
    abrirJanela('Missas anteriores', wrap, { larga: true });
  }

  /* ───────────── escolher um item para uma parte ───────────── */
  function abrirEscolha(p) {
    const m = S.missa, uso = usoDetalhadoDosItens(m.data || hojeISO());
    const tempoSug = (!p.extra && m.tempo && !ehParteFixaSemCifra(p.k, m) && Array.from(Dados.itens.values()).some(function (it) {
      return it.parte === p.k && normalizarTempos(it.tempos).indexOf(m.tempo) >= 0;
    })) ? m.tempo : '';
    const est = { busca: '', tempo: tempoSug, cifraFiltro: '', todos: false, sel: '', aba: 'slides', editandoCifra: false };
    const atual = resolver(p, m, uso);
    if (atual.tipo === 'item') est.sel = atual.item.id;
    const lista = h('div', { class: 'esc-lista', role: 'listbox', 'aria-label': 'Itens do banco' });
    const previa = h('div', { class: 'esc-previa' });
    const usar = function (id) {
      const scrollX = window.scrollX, scrollY = window.scrollY;
      const mudou = !(m.escolhas[p.k] && m.escolhas[p.k].m === 'item' && m.escolhas[p.k].id === id);
      m.escolhas[p.k] = { m: 'item', id: id };
      if (mudou && m.tons) delete m.tons[p.k];
      m.ativos = m.ativos || {}; m.ativos[p.k] = true;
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
      const linkIt = normalizarLinkMidia(it.link);
      if (linkIt) previa.appendChild(h('div', { style: 'margin-bottom:8px' }, h('a', { class: 'bt mini', href: linkIt, target: '_blank', rel: 'noopener noreferrer' }, '▶ Ouvir referência')));
      if (est.aba === 'cifra') {
        if (temCifra && !est.editandoCifra) {
          previa.appendChild(elCifraPre(it.cifra));
        } else if (!podeEditarItem(it)) {
          previa.appendChild(h('div', { class: 'faixa-trava' },
            h('div', null, '★ Item oficial da paróquia. Somente Coordenadores e Administradores podem adicionar ou editar a cifra.'),
            !Dados.usuario ? h('button', { class: 'bt primario mini', type: 'button', onclick: function () { fecharJanela(); abrirModalConta(); } }, 'Entrar') : null));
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
              } }, 'Detectar'),
              h('button', { class: 'bt mini', type: 'button', title: 'Remove cabeçalhos, tablaturas e diagramas do CifraClub', onclick: function () {
                if (!rasc.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
                const res = C.limparCifraCifraClub(rasc.cifra);
                rasc.cifra = res.texto; ta.value = res.texto;
                if (res.tom && !rasc.tom) { rasc.tom = res.tom; selTom.value = res.tom; }
                aviso('Cifra limpa!' + (res.tom ? (' Tom: ' + res.tom) : ''));
              } }, '✨ Limpar')),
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
      Dados.itens.forEach(function (it) {
        if (est.todos || termo) { itens.push(it); return; }
        if (p.extra) {
          const ehFixIt = categoriaDaParte(it.parte) === 'fixas';
          if (p.tipoExtra === 'fixa' ? ehFixIt : !ehFixIt) itens.push(it);
          return;
        }
        if (it.parte === p.k) itens.push(it);
      });
      if (est.tempo === '__sem__') itens = itens.filter(function (it) { return !normalizarTempos(it.tempos).length; });
      else if (est.tempo) itens = itens.filter(function (it) { return normalizarTempos(it.tempos).indexOf(est.tempo) >= 0; });
      if (est.cifraFiltro === 'com') itens = itens.filter(function (it) { return !!(it.cifra && it.cifra.trim()); });
      else if (est.cifraFiltro === 'sem') itens = itens.filter(function (it) { return !(it.cifra && it.cifra.trim()); });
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
          h('div', { class: 'esc-item-txt' },
            h('div', { class: 'esc-item-cab' }, h('strong', null, it.titulo || 'Sem nome'), textoRecenteBadge(u, m.data)),
            h('span', null, (it.parte !== p.k ? nomeDaParte(it.parte) + ' · ' : '') + plural(C.apararBrancos(C.parseTexto(it.texto)).length, 'slide', 'slides') + (temCif ? ' · cifra' + (tom ? ' (' + tom + ')' : '') : ' · sem cifra') + textoUsoResumo(u)),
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
      if (!ehParteFixaSemCifra(p.k, m)) {
        barraTempos.appendChild(h('span', { class: 'chip-sep', 'aria-hidden': 'true' }));
        barraTempos.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (est.cifraFiltro === 'com' ? ' sel' : ''), 'aria-pressed': est.cifraFiltro === 'com' ? 'true' : 'false',
          onclick: function () { est.cifraFiltro = est.cifraFiltro === 'com' ? '' : 'com'; desenharTemposEsc(); desenha(); } }, '♪ Com cifra'));
        barraTempos.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (est.cifraFiltro === 'sem' ? ' sel' : ''), 'aria-pressed': est.cifraFiltro === 'sem' ? 'true' : 'false',
          onclick: function () { est.cifraFiltro = est.cifraFiltro === 'sem' ? '' : 'sem'; desenharTemposEsc(); desenha(); } }, 'Sem cifra'));
      }
    };
    desenharTemposEsc();
    const corpo = h('div', { class: 'escolha' },
      h('div', { class: 'esc-filtros' },
        h('input', { type: 'search', id: 'esc-busca', placeholder: 'Buscar por título, trecho da letra ou tempo litúrgico', 'aria-label': 'Buscar no banco', 'data-foco': true, oninput: function (e) { est.busca = e.target.value; desenha(); } }),
        h('label', { class: 'marca', for: 'esc-todos' }, h('input', { type: 'checkbox', id: 'esc-todos', onchange: function (e) { est.todos = e.target.checked; desenha(); } }), 'Mostrar o banco todo')),
      barraTempos,
      h('div', { class: 'esc-colunas' }, lista, previa),
      h('div', { class: 'linha-botoes' },
        h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); S.banco.sel = ''; S.banco.rascunho = { id: '', titulo: '', parte: p.extra ? (p.tipoExtra === 'fixa' ? 'oracao_eucaristica' : 'outro') : p.k, texto: '', cifra: '', tom: '', obs: '', tempos: (est.tempo && est.tempo !== '__sem__') ? [est.tempo] : [] }; S.banco.sujo = false; S.banco.modo = 'slides'; S.banco.tomTeste = ''; irPara('banco'); } }, 'Criar item novo'),
        h('button', { class: 'bt', type: 'button', onclick: function () {
          const r = resolver(p, m, uso);
          m.escolhas[p.k] = { m: 'texto', t: r.tipo === 'texto' ? r.texto : '' }; m.ativos = m.ativos || {}; m.ativos[p.k] = true; if (m.tons) delete m.tons[p.k]; missaMudou(); fecharJanela(); desenharRoteiro(); desenharTelao();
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
  /** escolhe uma melodia/cifra reutilizável do banco de Melodias (Salmo ou Aclamação ao Evangelho) */
  function abrirEscolhaMelodia(p) {
    const m = S.missa, uso = usoDetalhadoDosItens(m.data || hojeISO());
    const atual = resolver(p, m, usoDosItens(m.data || hojeISO()));
    const est = { busca: '', tempo: '', todos: false, sel: (atual.tipo === 'texto' && atual.melodiaId) ? atual.melodiaId : '' };
    const lista = h('div', { class: 'esc-lista', role: 'listbox', 'aria-label': 'Melodias de ' + p.nome });
    const previa = h('div', { class: 'esc-previa' });

    const aplicarMelodia = function (id) {
      const ant = m.escolhas[p.k] && m.escolhas[p.k].m === 'texto' ? m.escolhas[p.k] : { m: 'texto', t: '' };
      const mudou = ant.melodiaId !== id;
      const novo = { m: 'texto', t: ant.t || '' };
      if (id) novo.melodiaId = id;
      if (ant.estrofes) novo.estrofes = ant.estrofes;
      m.escolhas[p.k] = novo;
      if (mudou && m.tons) delete m.tons[p.k];
      m.ativos = m.ativos || {}; m.ativos[p.k] = true;
      missaMudou(); fecharJanela(); desenharRoteiro(); desenharTelao();
    };

    const mostrarPrevia = function () {
      limpa(previa);
      const it = Dados.itens.get(est.sel);
      if (!it) {
        previa.appendChild(h('p', { class: 'vazio' }, 'Escolha uma melodia à esquerda para ver a cifra base. A letra/refrão digitada na missa será combinada automaticamente com esta cifra no Modo Palco e no Caderno de Cifras.'));
        return;
      }
      const tom = tomOriginalDoItem(it);
      previa.appendChild(h('div', { class: 'esc-previa-cab' },
        h('strong', null, it.titulo || 'Sem nome'),
        h('button', { class: 'bt primario', type: 'button', onclick: function () { aplicarMelodia(it.id); } }, 'Usar esta melodia')));
      if (tom) previa.appendChild(h('div', { style: 'margin-bottom:8px' }, h('span', { class: 'cf-tom-tag' }, 'Tom original: ' + tom)));
      const tags = elTagsTempos(it.tempos, false);
      if (tags) previa.appendChild(h('div', { style: 'margin-bottom:8px' }, tags));
      if (it.obs) previa.appendChild(h('p', { class: 'obs' }, it.obs));
      const linkIt = normalizarLinkMidia(it.link);
      if (linkIt) previa.appendChild(h('div', { style: 'margin-bottom:8px' }, h('a', { class: 'bt mini', href: linkIt, target: '_blank', rel: 'noopener noreferrer' }, '▶ Ouvir referência')));
      if (p.k === 'aclamacao' && it.texto && it.texto.trim()) {
        previa.appendChild(h('div', { style: 'margin-bottom:10px' },
          h('small', { class: 'apagado', style: 'display:block;margin-bottom:4px;font-weight:700;text-transform:uppercase;font-size:.72rem' }, 'Refrão nos slides (entra antes e depois da estrofe)'),
          elPrevia(it.texto)));
      }
      if (it.cifra && it.cifra.trim()) previa.appendChild(elCifraPre(it.cifra));
      else if (!(p.k === 'aclamacao' && it.texto && it.texto.trim())) previa.appendChild(h('p', { class: 'vazio' }, 'Esta melodia ainda não tem cifra cadastrada.'));
    };

    const desenha = function () {
      const frag = document.createDocumentFragment();
      const termo = C.normalizar(est.busca);
      let baseLista = est.todos ? Array.from(Dados.itens.values()) : itensDaParte(p.k);
      let itens = baseLista.filter(function (it) {
        if (p.k === 'aclamacao') return !!(it.cifra && it.cifra.trim()) || !!(it.texto && it.texto.trim());
        return !!(it.cifra && it.cifra.trim());
      });
      if (est.todos) {
        itens.sort(function (a, b) { return (a.parte === p.k ? 0 : 1) - (b.parte === p.k ? 0 : 1) || compara(a.titulo || '', b.titulo || ''); });
      }
      if (est.tempo === '__sem__') itens = itens.filter(function (it) { return !normalizarTempos(it.tempos).length; });
      else if (est.tempo) itens = itens.filter(function (it) { return normalizarTempos(it.tempos).indexOf(est.tempo) >= 0; });
      if (termo) itens = itens.filter(function (it) { return C.normalizar(it.titulo).indexOf(termo) >= 0 || C.normalizar(it.texto || '').indexOf(termo) >= 0 || C.normalizar(it.cifra || '').indexOf(termo) >= 0 || C.normalizar(textoTemposNorm(it)).indexOf(termo) >= 0; });
      if (!itens.length) {
        frag.appendChild(h('div', { class: 'vazio' }, 'Nenhum item cadastrado para ' + p.nome + ' ainda. Clique em "+ Criar nova melodia" abaixo para guardar o primeiro (ou use o Aleluia padrão).'));
      }
      itens.forEach(function (it) {
        const tom = tomOriginalDoItem(it);
        const temCif = !!(it.cifra && it.cifra.trim());
        const u = uso.get(it.id);
        frag.appendChild(h('div', { class: 'esc-item' + (it.id === est.sel ? ' sel' : ''), 'data-id': it.id, role: 'option', 'aria-selected': it.id === est.sel ? 'true' : 'false', tabindex: '0',
          onclick: function () { est.sel = it.id; desenha(); mostrarPrevia(); },
          ondblclick: function () { aplicarMelodia(it.id); },
          onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); aplicarMelodia(it.id); } } },
          h('div', { class: 'esc-item-txt' },
            h('div', { class: 'esc-item-cab' }, h('strong', null, it.titulo || 'Sem nome'), textoRecenteBadge(u, m.data)),
            h('span', null, (temCif ? ('Cifra' + (tom ? ' · Tom ' + tom : '')) : 'Só slides (sem cifra)') + textoUsoResumo(u) + (it.obs ? ' · ' + it.obs : '')),
            elTagsTempos(it.tempos, true)),
          h('button', { class: 'bt mini', type: 'button', onclick: function (e) { e.stopPropagation(); aplicarMelodia(it.id); } }, 'Usar')));
      });
      if (lista.replaceChildren) lista.replaceChildren(frag);
      else { limpa(lista); lista.appendChild(frag); }
    };

    const barraTempos = h('div', { class: 'esc-tempos', role: 'group', 'aria-label': 'Filtrar por tempo litúrgico' });
    const desenharTempos = function () {
      limpa(barraTempos);
      barraTempos.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (!est.tempo ? ' sel' : ''), onclick: function () { est.tempo = ''; desenharTempos(); desenha(); } }, 'Todos os tempos'));
      TEMPOS_LIT.forEach(function (t) {
        const ativo = est.tempo === t.k;
        barraTempos.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (ativo ? ' sel' : ''), onclick: function () { est.tempo = ativo ? '' : t.k; desenharTempos(); desenha(); } },
          h('i', { class: 'tempo-dot', style: 'background:' + t.cor, 'aria-hidden': 'true' }), t.curto));
      });
    };
    desenharTempos();

    const corpo = h('div', { class: 'escolha' },
      h('div', { class: 'esc-filtros' },
        h('input', { type: 'search', placeholder: 'Buscar melodia pelo nome, letra, cifra ou tempo…', 'data-foco': true, oninput: function (e) { est.busca = e.target.value; desenha(); } }),
        h('label', { class: 'marca', for: 'mel-todos' }, h('input', { type: 'checkbox', id: 'mel-todos', onchange: function (e) { est.todos = e.target.checked; desenha(); } }), 'Mostrar o banco todo')),
      barraTempos,
      h('div', { class: 'esc-colunas' }, lista, previa),
      h('div', { class: 'linha-botoes' },
        h('button', { class: 'bt primario', type: 'button', onclick: function () {
          fecharJanela();
          S.banco.categoria = 'melodias';
          S.banco.sel = '';
          S.banco.rascunho = { id: '', titulo: '', parte: p.k, texto: '', cifra: '', tom: '', obs: '', tempos: (est.tempo && est.tempo !== '__sem__') ? [est.tempo] : [] };
          S.banco.sujo = false; S.banco.modo = 'cifra'; S.banco.tomTeste = '';
          irPara('banco');
        } }, '+ Criar nova melodia'),
        h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); abrirCifraDaParte(p); } }, 'Colar cifra avulsa só desta missa'),
        (atual.tipo === 'texto' && atual.melodiaId) ? h('button', { class: 'bt quieto perigo', type: 'button', onclick: function () { aplicarMelodia(''); } }, p.k === 'aclamacao' ? 'Usar Aleluia padrão' : 'Desvincular melodia') : null));

    abrirJanela('Melodia base · ' + p.nome, corpo, { larga: true });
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
    const bts = Array.from(document.querySelectorAll('#bt-baixar, #bt-baixar-fixo')); const rotulos = bts.map(function (b) { return b.textContent; });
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
    finally { bts.forEach(function (b, i) { b.disabled = false; b.textContent = rotulos[i]; }); }
  }

  function textoDoRoteiro(modoEnsaio) {
    const m = S.missa, uso = usoDosItens(), linhas = [];
    const cab = (m.titulo || 'Missa').trim() + (m.data ? ' — ' + dataBR(m.data) : '');
    const tInfo = m.tempo && TEMPOS_MAP[m.tempo];
    if (modoEnsaio) {
      linhas.push('🎶 *ENSAIO — ' + cab + '*');
      if (m.ministerio) linhas.push('👥 ' + m.ministerio.trim());
      if (tInfo) linhas.push('📖 Tempo: ' + tInfo.nome);
      linhas.push('');
    } else {
      // Copiar roteiro: versão limpa e enxuta (ideal para padre, comentarista ou secretaria)
      linhas.push(cab);
      if (m.ministerio) linhas.push(m.ministerio.trim());
      linhas.push('');
    }
    let semCifra = 0;
    roteiroDaMissa(m).forEach(function (p) {
      const r = resolver(p, m, uso);
      const txtEfR = textoSlidesDaParte(p, m, r);
      if (!r.ativo || !String(txtEfR).trim()) return;
      if (p.k === 'avisos') return;
      if (r.tipo === 'item') {
        if (!ehParteFixaSemCifra(p.k, m)) {
          const temC = !!(r.item.cifra && r.item.cifra.trim());
          if (!temC) semCifra++;
          const tm = temC ? tomDaParte(p, m, r.item) : '';
          if (modoEnsaio) {
            linhas.push('• *' + p.nome + ':* ' + (r.item.titulo || '') + (tm ? ' — *Tom: ' + tm + '*' : ' _(sem cifra)_'));
            if (r.item.obs && r.item.obs.trim()) linhas.push('   ↳ _' + r.item.obs.trim() + '_');
            const lk = normalizarLinkMidia(r.item.link);
            if (lk) linhas.push('   ▶ ' + lk);
          } else {
            linhas.push(p.nome + ': ' + (r.item.titulo || ''));
          }
        } else if (!modoEnsaio && p.k === 'oracao_eucaristica') {
          linhas.push(r.item.titulo || p.nome);
        }
      } else {
        const cf = cifraDaParte(p, m, r);
        const tm = (cf && cf.cifra && cf.cifra.trim()) ? tomDaParte(p, m, { tom: cf.tomOrig, cifra: cf.cifra }) : '';
        const prim = C.textoPuro(r.texto || txtEfR).split('\n').filter(Boolean)[0] || '';
        if (modoEnsaio) {
          linhas.push('• *' + p.nome + ':* ' + prim + (tm ? ' — *Tom: ' + tm + '*' : ''));
          if (cf && cf.origem === 'melodia' && cf.item) {
            linhas.push('   ↳ _Melodia: ' + (cf.item.titulo || '') + (cf.item.obs ? ' · ' + cf.item.obs : '') + '_');
            const lk = normalizarLinkMidia(cf.item.link);
            if (lk) linhas.push('   ▶ ' + lk);
          }
        } else {
          linhas.push(p.nome + ': ' + prim);
        }
      }
    });
    if (modoEnsaio && semCifra > 0) {
      linhas.push('');
      linhas.push('⚠️ _' + semCifra + (semCifra === 1 ? ' canto ainda sem cifra no banco.' : ' cantos ainda sem cifra no banco.') + '_');
    }
    if (modoEnsaio && Dados.modo === 'firebase' && Dados.missas.has(m.id)) {
      linhas.push('');
      linhas.push('🔗 Missa no app: ' + linkDaMissa(m.id, false));
      linhas.push('🎸 Seguir ao vivo (banda): ' + linkDaMissa(m.id, true));
    }
    return linhas.join('\n');
  }
  async function copiarRoteiro() {
    const txt = textoDoRoteiro(false);
    try { await navigator.clipboard.writeText(txt); aviso('Roteiro copiado. É só colar no grupo.'); }
    catch (e) {
      const ta = h('textarea', { class: 'copia', rows: '14', readonly: true, 'data-foco': true }); ta.value = txt;
      abrirJanela('Roteiro da missa', h('div', null, h('p', null, 'Selecione o texto e copie:'), ta));
      setTimeout(function () { ta.select(); }, 60);
    }
  }
  async function copiarResumoEnsaio() {
    const txt = textoDoRoteiro(true);
    try { await navigator.clipboard.writeText(txt); aviso('Resumo de ensaio copiado (com tons, obs e links)!'); }
    catch (e) {
      const ta = h('textarea', { class: 'copia', rows: '16', readonly: true, 'data-foco': true }); ta.value = txt;
      abrirJanela('Resumo para ensaio (WhatsApp)', h('div', null, h('p', null, 'Selecione o texto e copie para o grupo:'), ta));
      setTimeout(function () { ta.select(); }, 60);
    }
  }

  /** Relatório rápido de repertório POR USUÁRIO: mais tocadas (90d) e esquecidas (>60d ou nunca tocadas) */
  function abrirRelatorioRepertorio() {
    const temConta = Dados.modo === 'firebase' && !!Dados.usuario;
    const minhasMissas = Array.from(Dados.missas.values()).filter(function (m) {
      return temConta ? missaEhMinha(m) : true;
    });
    const hoje = hojeISO();
    const cont90 = new Map();
    const ultUso = new Map();
    minhasMissas.forEach(function (m) {
      const dt = m.data || '';
      const d = dt ? diasDesdeUso(dt, hoje) : 9999;
      const e = m.escolhas || {};
      Object.keys(e).forEach(function (k) {
        const esc = e[k];
        if (!esc) return;
        const id = esc.m === 'item' ? esc.id : (esc.m === 'texto' && esc.melodiaId ? esc.melodiaId : '');
        if (!id) return;
        if (!ultUso.has(id) || ultUso.get(id) < dt) ultUso.set(id, dt);
        if (d >= 0 && d <= 90) cont90.set(id, (cont90.get(id) || 0) + 1);
      });
    });

    const musicasBanco = Array.from(Dados.itens.values()).filter(function (it) {
      return categoriaDaParte(it.parte) === 'musicas';
    });
    const maisTocadas = [];
    cont90.forEach(function (qtd, id) {
      const it = Dados.itens.get(id);
      if (it && categoriaDaParte(it.parte) === 'musicas') {
        maisTocadas.push({ it: it, qtd: qtd, ult: ultUso.get(id) || '' });
      }
    });
    maisTocadas.sort(function (a, b) { return b.qtd - a.qtd || (b.ult || '').localeCompare(a.ult || ''); });

    let abaRep = 'mais';
    let filtroParte = '';
    const cont = h('div', { class: 'rep-wrap' });
    const partesMus = roteiro().filter(function (p) { return categoriaDaParte(p.k) === 'musicas'; });

    const desenhar = function () {
      limpa(cont);
      cont.appendChild(h('div', { class: 'rep-cab' },
        h('p', { class: 'apagado' }, temConta
          ? ('Baseado nas ' + plural(minhasMissas.length, 'sua missa guardada', 'suas missas guardadas') + ' (' + (nomeUsuarioAtual() || 'sua conta') + ').')
          : ('Mostrando ' + plural(minhasMissas.length, 'missa', 'missas') + ' disponíveis. Entre na sua conta para ver apenas o seu histórico pessoal.')),
        h('div', { class: 'rep-controles' },
          h('div', { class: 'seg-ctrl', role: 'tablist' },
            h('button', { type: 'button', role: 'tab', class: abaRep === 'mais' ? 'sel' : '', onclick: function () { abaRep = 'mais'; desenhar(); } }, '🔥 Mais tocadas (90d) · ' + maisTocadas.length),
            h('button', { type: 'button', role: 'tab', class: abaRep === 'esq' ? 'sel' : '', onclick: function () { abaRep = 'esq'; desenhar(); } }, '💤 Esquecidas (+60d / nunca)')),
          h('select', { 'aria-label': 'Filtrar por parte', onchange: function (e) { filtroParte = e.target.value; desenhar(); } },
            h('option', { value: '', selected: !filtroParte }, 'Todas as partes'),
            partesMus.map(function (p) { return h('option', { value: p.k, selected: filtroParte === p.k }, p.nome); })))));

      const lista = h('div', { class: 'rep-lista' });
      if (abaRep === 'mais') {
        const filtradas = filtroParte ? maisTocadas.filter(function (x) { return x.it.parte === filtroParte; }) : maisTocadas;
        if (!filtradas.length) {
          lista.appendChild(h('p', { class: 'vazio' }, minhasMissas.length
            ? 'Nenhuma música tocada nos últimos 90 dias com esse filtro.'
            : 'Você ainda não tem missas salvas na sua conta para gerar o relatório.'));
        } else {
          filtradas.slice(0, 30).forEach(function (x) {
            const lk = normalizarLinkMidia(x.it.link);
            lista.appendChild(h('div', { class: 'rep-row' },
              h('div', { class: 'rep-info' },
                h('strong', null, x.it.titulo || 'Sem nome'),
                h('small', null, nomeDaParte(x.it.parte) + (x.ult ? ' · última vez em ' + dataBR(x.ult) : ''))),
              h('div', { class: 'linha-botoes' },
                h('span', { class: 'etiqueta sua' }, x.qtd + '×'),
                lk ? h('a', { class: 'bt mini quieto', href: lk, target: '_blank', rel: 'noopener noreferrer' }, '▶') : null,
                h('button', { class: 'bt mini', type: 'button', onclick: function () { fecharJanela(); editarItemNoBanco(x.it.id); } }, 'Abrir'))));
          });
        }
      } else {
        const esquecidas = musicasBanco.filter(function (it) {
          if (filtroParte && it.parte !== filtroParte) return false;
          const u = ultUso.get(it.id);
          if (!u) return true;
          return diasDesdeUso(u, hoje) > 60;
        }).map(function (it) {
          const u = ultUso.get(it.id) || '';
          return { it: it, ult: u, dias: u ? diasDesdeUso(u, hoje) : 99999 };
        }).sort(function (a, b) {
          return (a.ult ? 0 : 1) - (b.ult ? 0 : 1) || b.dias - a.dias || compara(a.it.titulo || '', b.it.titulo || '');
        });
        if (!esquecidas.length) {
          lista.appendChild(h('p', { class: 'vazio' }, 'Nenhuma música esquecida encontrada com esse filtro!'));
        } else {
          esquecidas.slice(0, 60).forEach(function (x) {
            const lk = normalizarLinkMidia(x.it.link);
            lista.appendChild(h('div', { class: 'rep-row' },
              h('div', { class: 'rep-info' },
                h('strong', null, x.it.titulo || 'Sem nome'),
                h('small', null, nomeDaParte(x.it.parte) + (x.ult ? (' · última vez em ' + dataBR(x.ult) + ' (há ' + x.dias + ' dias)') : ' · nunca tocada nas suas missas'))),
              h('div', { class: 'linha-botoes' },
                lk ? h('a', { class: 'bt mini quieto', href: lk, target: '_blank', rel: 'noopener noreferrer' }, '▶') : null,
                h('button', { class: 'bt mini', type: 'button', onclick: function () { fecharJanela(); editarItemNoBanco(x.it.id); } }, 'Abrir'))));
          });
        }
      }
      cont.appendChild(lista);
    };
    desenhar();
    abrirJanela('📊 Meu repertório', cont, { larga: true });
  }

  /* ───────────── aba: Banco ───────────── */
  function telaBanco() {
    const b = S.banco;
    if (!b.categoria) b.categoria = 'musicas';
    const raiz = h('section', { class: 'banco' + ((b.sel || b.rascunho) ? ' editando' : '') });
    const partes = roteiro();
    const partesCat = partes.filter(function (p) { return categoriaDaParte(p.k) === b.categoria; });
    const todas = Array.from(Dados.itens.values());
    const nMus = todas.filter(function (it) { return categoriaDaParte(it.parte) === 'musicas'; }).length;
    const nMel = todas.filter(function (it) { return categoriaDaParte(it.parte) === 'melodias'; }).length;
    const nFix = todas.filter(function (it) { return categoriaDaParte(it.parte) === 'fixas'; }).length;

    const trocarCat = function (cat) {
      if (b.categoria === cat) return;
      b.categoria = cat;
      b.parte = '';
      if (cat === 'fixas') b.cifraFiltro = '';
      mostrarAba();
    };
    const catTabs = h('div', { class: 'banco-cats', role: 'tablist', 'aria-label': 'Tipo de banco' },
      h('button', { type: 'button', role: 'tab', class: 'banco-cat' + (b.categoria === 'musicas' ? ' sel' : ''), 'aria-selected': b.categoria === 'musicas' ? 'true' : 'false', onclick: function () { trocarCat('musicas'); } }, '🎵 Músicas', h('span', { class: 'conta' }, String(nMus))),
      h('button', { type: 'button', role: 'tab', class: 'banco-cat' + (b.categoria === 'melodias' ? ' sel' : ''), 'aria-selected': b.categoria === 'melodias' ? 'true' : 'false', title: 'Cifras e melodias reutilizáveis para Salmo e Aclamação ao Evangelho', onclick: function () { trocarCat('melodias'); } }, '🎶 Melodias', h('span', { class: 'conta' }, String(nMel))),
      h('button', { type: 'button', role: 'tab', class: 'banco-cat' + (b.categoria === 'fixas' ? ' sel' : ''), 'aria-selected': b.categoria === 'fixas' ? 'true' : 'false', title: 'Orações e respostas fixas da missa (sem cifra)', onclick: function () { trocarCat('fixas'); } }, '📜 Fixas', h('span', { class: 'conta' }, String(nFix))));

    const partePadraoNova = b.parte && b.parte !== 'outro' ? b.parte : (b.categoria === 'melodias' ? 'aclamacao' : (b.categoria === 'fixas' ? 'oracao_eucaristica' : 'entrada'));
    const filtro = h('select', { id: 'b-parte', 'aria-label': 'Filtrar por parte da missa', onchange: function (e) { b.parte = e.target.value; desenharListaBanco(); } },
      h('option', { value: '' }, b.categoria === 'melodias' ? 'Salmo e Aclamação' : (b.categoria === 'fixas' ? 'Todas as partes fixas' : 'Todas as músicas')),
      partesCat.map(function (p) { return h('option', { value: p.k, selected: b.parte === p.k }, p.nome); }),
      b.categoria === 'musicas' ? h('option', { value: 'outro', selected: b.parte === 'outro' }, 'Outros') : null);
    const filtroTempo = h('select', { id: 'b-tempo', 'aria-label': 'Filtrar por tempo litúrgico', onchange: function (e) { b.tempo = e.target.value; desenharListaBanco(); } },
      h('option', { value: '', selected: !b.tempo }, 'Todos os tempos'),
      TEMPOS_LIT.map(function (t) { return h('option', { value: t.k, selected: b.tempo === t.k }, t.nome); }),
      h('option', { value: '__sem__', selected: b.tempo === '__sem__' }, 'Sem tempo definido'));
    const filtroCifra = b.categoria !== 'fixas' ? h('select', { id: 'b-cifra', 'aria-label': 'Filtrar por cifra', onchange: function (e) { b.cifraFiltro = e.target.value; desenharListaBanco(); } },
      h('option', { value: '', selected: !b.cifraFiltro }, 'Todas (cifra)'),
      h('option', { value: 'com', selected: b.cifraFiltro === 'com' }, '♪ Com cifra'),
      h('option', { value: 'sem', selected: b.cifraFiltro === 'sem' }, 'Sem cifra')) : null;
    raiz.appendChild(h('div', { class: 'banco-top' },
      catTabs,
      h('div', { class: 'banco-filtros' },
        h('input', { type: 'search', id: 'b-busca', value: b.busca, placeholder: b.categoria === 'fixas' ? 'Buscar oração ou texto fixo…' : 'Buscar título, letra, cifra ou tom…', 'aria-label': 'Buscar no banco', oninput: function (e) { b.busca = e.target.value; desenharListaBanco(); } }),
        filtro,
        filtroTempo,
        filtroCifra),
      (Dados.modo !== 'firebase' || ehUsuarioAprovado())
        ? h('button', { class: 'bt primario banco-bt-novo', type: 'button', onclick: function () { editarItem(null, partePadraoNova, b.categoria === 'melodias' ? 'cifra' : 'slides'); } }, b.categoria === 'melodias' ? '+ Nova melodia' : (b.categoria === 'fixas' ? '+ Parte fixa' : '+ Nova música'))
        : h('button', { class: 'bt primario banco-bt-novo', type: 'button', onclick: abrirModalConta }, rotuloSemPermissao('criar'))));
    raiz.appendChild(h('div', { class: 'banco-lista' },
      h('div', { class: 'banco-lista-head' },
        h('strong', null, b.categoria === 'melodias' ? 'Melodias cadastradas' : (b.categoria === 'fixas' ? 'Partes fixas' : 'Músicas cadastradas')),
        h('span', { class: 'apagado', id: 'b-lista-info' }, 'Por momento')),
      h('div', { class: 'lista', id: 'b-lista' })));
    raiz.appendChild(h('div', { class: 'banco-editor', id: 'b-editor' }));
    setTimeout(function () { desenharListaBanco(); desenharEditor(); }, 0);
    return raiz;
  }
  function desenharListaBanco() {
    const caixa = $('#b-lista'); if (!caixa) return;
    const infoEl = $('#b-lista-info');
    const sc = caixa.scrollTop;
    const frag = document.createDocumentFragment();
    const b = S.banco, termo = C.normalizar(b.busca), uso = usoDetalhadoDosItens(hojeISO());
    let itens = Array.from(Dados.itens.values()).filter(function (it) { return categoriaDaParte(it.parte) === (b.categoria || 'musicas'); });
    if (b.parte) itens = itens.filter(function (it) { return b.parte === 'outro' ? !parteDoRoteiro(it.parte) : it.parte === b.parte; });
    if (b.tempo === '__sem__') itens = itens.filter(function (it) { return !normalizarTempos(it.tempos).length; });
    else if (b.tempo) itens = itens.filter(function (it) { return normalizarTempos(it.tempos).indexOf(b.tempo) >= 0; });
    if (b.cifraFiltro === 'com') itens = itens.filter(function (it) { return !!(it.cifra && it.cifra.trim()); });
    else if (b.cifraFiltro === 'sem') itens = itens.filter(function (it) { return !(it.cifra && it.cifra.trim()); });
    if (termo) itens = itens.filter(function (it) { return C.normalizar(it.titulo).indexOf(termo) >= 0 || C.normalizar(C.textoPuro(it.texto)).indexOf(termo) >= 0 || C.normalizar(it.cifra || '').indexOf(termo) >= 0 || C.normalizar(textoTemposNorm(it)).indexOf(termo) >= 0; });
    if (infoEl) infoEl.textContent = plural(itens.length, 'item', 'itens');
    if (!itens.length) {
      const msgVazio = b.categoria === 'melodias'
        ? 'Nenhuma melodia de Salmo ou Aclamação cadastrada com esse filtro. Clique em "+ Melodia" para guardar uma cifra reutilizável.'
        : (b.categoria === 'fixas' ? 'Nenhuma parte fixa encontrada com esse filtro.' : (Dados.itens.size ? 'Nada encontrado com esse filtro.' : h('span', null, 'O banco está vazio. ', h('button', { class: 'link', type: 'button', onclick: function () { irPara('importar'); } }, 'Importe seus slides antigos'), ' ou crie um item novo.')));
      frag.appendChild(h('div', { class: 'vazio' }, msgVazio));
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
        const nSld = C.apararBrancos(C.parseTexto(it.texto)).length;
        frag.appendChild(h('button', { class: 'item' + (it.id === b.sel ? ' sel' : ''), 'data-id': it.id, type: 'button', onclick: function () { editarItem(it.id); } },
          h('div', { class: 'item-cab' },
            h('strong', null, it.titulo || 'Sem nome'),
            h('span', { class: 'item-badges' },
              textoRecenteBadge(u),
              it.oficial ? h('span', { class: 'etiqueta oficial', title: 'Item oficial da paróquia' }, '★ oficial') : null)),
          h('span', null, (nSld ? plural(nSld, 'slide', 'slides') : (temCif ? 'só melodia/cifra' : '0 slides')) + (temCif ? ' · cifra' + (tom ? ' (' + tom + ')' : '') : '') + (it.completo && it.completo.trim() ? ' · texto completo' : '') + textoUsoResumo(u)),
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
    if (id) {
      const it = Dados.itens.get(id); if (!it) return;
      b.sel = id;
      b.rascunho = { id: id, titulo: it.titulo || '', parte: it.parte || 'outro', texto: it.texto || '', cifra: it.cifra || '', completo: it.completo || '', tom: it.tom || '', obs: it.obs || '', link: it.link || '', tempos: normalizarTempos(it.tempos), oficial: !!it.oficial, atualizado: it.atualizado || 0 };
    } else {
      b.sel = '';
      b.rascunho = { id: '', titulo: '', parte: parteNova || 'entrada', texto: '', cifra: '', tom: '', obs: '', link: '', tempos: (b.tempo && b.tempo !== '__sem__') ? [b.tempo] : [], oficial: false, atualizado: 0 };
    }
    b.sujo = false;
    const fixaSemC = ehParteFixaSemCifra(b.rascunho.parte) && !(b.rascunho.cifra && b.rascunho.cifra.trim());
    b.modo = fixaSemC ? 'slides' : (modoInicial || (ehParteMelodia(b.rascunho.parte) && !b.rascunho.texto.trim() ? 'cifra' : 'slides'));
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
        h('p', null, plural(Dados.itens.size, 'item guardado', 'itens guardados') + '. Escolha um item na lista à esquerda para ver ou corrigir, ou clique em "+ Nova música" no topo.'),
        h('p', { class: 'apagado' }, 'Em cada música você guarda a letra dos slides e também a cifra no tom original — na hora de montar a missa, o app transpõe sozinho para qualquer tom.')));
      return;
    }
    if (r.cifra == null) r.cifra = '';
    if (r.tom == null) r.tom = '';
    const uso = usoDetalhadoDosItens(hojeISO());
    const sujou = function () { b.sujo = true; const s = $('#ed-salvar'); if (s) s.textContent = r.id ? 'Salvar *' : 'Guardar *'; };
    const partes = roteiro();
    const tomAtualOrig = C.canonizarTom(r.tom) || C.detectarTom(r.cifra) || '';
    const semContaAprov = Dados.modo === 'firebase' && !ehUsuarioAprovado();
    const travItem = !podeEditarItem(r);

    if (semContaAprov) {
      caixa.appendChild(h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, Dados.usuario ? '⏳ Conta aguardando aprovação.' : '👁 Modo visualização.'), ' Sua conta ainda não tem permissão para editar ou guardar músicas no banco.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario mini', type: 'button', onclick: abrirModalConta }, rotuloSemPermissao()))));
    } else if (travItem && r.oficial) {
      caixa.appendChild(h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, '★ Item oficial da paróquia.'), ' Somente Coordenadores e Administradores podem alterar ou apagar. Você pode usar nas missas ou clicar em ', h('strong', null, 'Duplicar'), '.')));
    }

    // 1) LINHA ÚNICA NO TOPO: Título + Parte + Ações (Salvar, Oficial, Duplicar, Apagar)
    caixa.appendChild(h('div', { class: 'ed-top-bar' },
      h('button', { class: 'bt quieto mini voltar', type: 'button', onclick: async function () { if (b.sujo && !(await confirmar('Alterações não salvas', 'Descartar as mudanças deste item?', 'Descartar', true))) return; fecharEditor(); } }, '‹ Banco'),
      h('input', { id: 'ed-titulo', class: 'ed-titulo-inp', type: 'text', value: r.titulo, disabled: travItem, placeholder: 'Título da música ou oração…', 'aria-label': 'Título', autocomplete: 'off', oninput: function (e) { r.titulo = e.target.value; sujou(); } }),
      h('select', { id: 'ed-parte', class: 'ed-parte-sel', disabled: travItem, 'aria-label': 'Parte da missa', onchange: function (e) { r.parte = e.target.value; sujou(); desenharEditor(); } },
        partes.map(function (p) { return h('option', { value: p.k, selected: r.parte === p.k }, p.nome); }),
        h('option', { value: 'outro', selected: !parteDoRoteiro(r.parte) }, 'Outros')),
      h('div', { class: 'ed-top-acoes' },
        (ehCoordenador() && Dados.modo === 'firebase') ? h('label', { class: 'ed-of-chk', title: 'Protege este item contra edição ou exclusão de outros músicos' },
          h('input', { type: 'checkbox', checked: !!r.oficial, onchange: function (e) { r.oficial = e.target.checked; sujou(); } }), h('span', null, '★ Oficial')) : null,
        (r.id && !semContaAprov) ? h('button', { class: 'bt mini', type: 'button', title: 'Cria uma cópia editável deste item', onclick: function () { b.sel = ''; b.rascunho = { id: '', titulo: (r.titulo || '') + ' (cópia)', parte: r.parte, texto: r.texto, cifra: r.cifra || '', completo: r.completo || '', tom: r.tom || '', obs: r.obs, link: r.link || '', tempos: normalizarTempos(r.tempos), oficial: false, atualizado: 0 }; b.sujo = true; desenharListaBanco(); desenharEditor(); } }, 'Duplicar') : null,
        (r.id && !semContaAprov) ? h('button', { class: 'bt quieto mini perigo', type: 'button', disabled: travItem, title: 'Apagar item do banco', onclick: async function () {
          const hoje = hojeISO();
          const emUso = Array.from(Dados.missas.values())
            .filter(function (ms) {
              if (!ms || (ms.data || '') < hoje) return false;
              const esc = ms.escolhas || {};
              return Object.keys(esc).some(function (k) {
                const e = esc[k];
                return e && ((e.m === 'item' && e.id === r.id) || (e.m === 'texto' && e.melodiaId === r.id));
              });
            })
            .sort(function (a, c) { return (a.data || '').localeCompare(c.data || ''); });
          const avisoUso = emUso.length
            ? ('⚠️ ATENÇÃO: este item está em ' + plural(emUso.length, 'missa programada', 'missas programadas') + ': ' +
               emUso.slice(0, 5).map(function (ms) { return (ms.titulo || 'Sem título') + ' (' + dataCurta(ms.data) + ')'; }).join(', ') +
               (emUso.length > 5 ? (' e mais ' + (emUso.length - 5)) : '') +
               '. Se apagar, essas missas perderão os slides desta parte. ')
            : '';
          if (!(await confirmar('Apagar do banco', avisoUso + 'Apagar "' + (r.titulo || 'Sem nome') + '"? As missas já baixadas não mudam.' + (Dados.modo === 'firebase' ? ' O Coordenador pode restaurar depois pela Lixeira.' : ''), 'Apagar mesmo assim', true))) return;
          try { await Dados.apagarItem(r.id); aviso('Item apagado.'); b.sujo = false; fecharEditor(); } catch (e) { aviso(mensagemErro(e), 'erro'); }
        } }, 'Apagar') : null,
        semContaAprov
          ? h('button', { class: 'bt primario mini', type: 'button', onclick: abrirModalConta }, rotuloSemPermissao())
          : h('button', { class: 'bt primario mini', type: 'button', id: 'ed-salvar', disabled: travItem, onclick: salvarRascunho }, r.id ? 'Salvar' : 'Guardar'))));

    r.tempos = normalizarTempos(r.tempos);
    const ocultarAbaCifra = ehParteFixaSemCifra(r.parte) && !r.cifra.trim();
    if (ocultarAbaCifra && b.modo === 'cifra') b.modo = 'slides';
    if (!ocultarAbaCifra && b.modo === 'completo') b.modo = 'slides';

    // 2) PAINEL RECOLHÍVEL DE DETALHES (Tempos litúrgicos, Observações, Link e Cola)
    const sumBadges = h('span', { class: 'ed-det-badges' });
    const atualizarResumoDetalhes = function () {
      limpa(sumBadges);
      if (r.tempos.length) {
        r.tempos.forEach(function (k) {
          const t = TEMPOS_MAP[k];
          if (t) sumBadges.appendChild(h('span', { class: 'tempo-tag' }, h('i', { class: 'tempo-dot', style: 'background:' + t.cor }), t.curto));
        });
      } else {
        sumBadges.appendChild(h('span', { class: 'ed-det-hint' }, 'Qualquer tempo'));
      }
      if (r.obs && r.obs.trim()) sumBadges.appendChild(h('span', { class: 'etiqueta' }, '📝 Obs'));
      if (normalizarLinkMidia(r.link)) sumBadges.appendChild(h('span', { class: 'etiqueta' }, '🎧 Link'));
    };
    atualizarResumoDetalhes();

    const linkVal = normalizarLinkMidia(r.link);
    const btOuvir = h('a', { class: 'bt mini' + (linkVal ? '' : ' oculto'), href: linkVal || '#', target: '_blank', rel: 'noopener noreferrer', title: 'Abrir referência em nova aba' }, '▶ Ouvir');
    const detMeta = h('details', { class: 'ed-meta-det', open: !!b.detalhesAbertos, ontoggle: function (e) { b.detalhesAbertos = e.currentTarget.open; } },
      h('summary', null,
        h('span', { class: 'ed-det-lbl' }, '🏷️ Tempos, obs. e link'),
        sumBadges,
        h('span', { class: 'ed-det-seta' }, 'Editar ▾')),
      h('div', { class: 'ed-meta-corpo' },
        h('div', { class: 'ed-tempos' },
          h('span', null, 'Tempo litúrgico (marque um ou mais, ou deixe vazio para qualquer tempo)'),
          elSeletorTempos(r.tempos, travItem, function (novos) { r.tempos = novos; sujou(); atualizarResumoDetalhes(); })),
        h('div', { class: 'ed-obs-grid' },
          h('label', { class: 'campo', for: 'ed-obs' }, h('span', null, 'Observações'),
            h('input', { id: 'ed-obs', type: 'text', value: r.obs, disabled: travItem, placeholder: 'Capotraste, ritmo, autor, quando costuma usar', autocomplete: 'off', oninput: function (e) { r.obs = e.target.value; sujou(); atualizarResumoDetalhes(); } })),
          !ehParteFixaSemCifra(r.parte) ? h('label', { class: 'campo', for: 'ed-link' }, h('span', null, 'Link de referência (YouTube / áudio)'),
            h('div', { class: 'ed-link-row' },
              h('input', { id: 'ed-link', type: 'text', value: r.link || '', disabled: travItem, placeholder: 'https://youtu.be/...', autocomplete: 'off', oninput: function (e) {
                r.link = e.target.value; sujou();
                const ok = normalizarLinkMidia(r.link);
                btOuvir.classList.toggle('oculto', !ok);
                if (ok) btOuvir.href = ok;
                atualizarResumoDetalhes();
              } }),
              btOuvir)) : null),
        ehParteMelodia(r.parte) ? h('div', { class: 'melodia-dica' },
          h('strong', null, '🎶 Melodia reutilizável (' + nomeDaParte(r.parte) + '): '),
          r.parte === 'salmo'
            ? ['salve aqui a cifra base (opcionalmente use ', h('code', null, '{{REFRAO}}'), ' e ', h('code', null, '{{ESTROFES}}'), ').']
            : ['salve aqui o refrão do Aleluia nos Slides e/ou a cifra base (o app puxa antes e depois da estrofe do dia automaticamente; opcionalmente use ', h('code', null, '{{ESTROFE}}'), ').']) : null,
        h('div', { class: 'ed-cola-inline' },
          b.modo === 'cifra'
            ? 'Dica: cole direto do CifraClub e use ✨ Limpar. Acordes acima da letra, [Intro] e [G] no meio da linha transpõem sozinhos.'
            : b.modo === 'completo' ? 'O texto completo aparece só no Modo Palco. Para marcar uma fala do povo, comece a linha com T: (ou toque nela na prévia).'
            : 'Marcas: linha vazia = novo slide · *negrito (Ctrl+B) · # título · > padre · {destaque} · _ linha vazia · --- slide preto')));

    // 3) LINHA UNIFICADA: Abas Slides/Cifra + Ferramentas na mesma barra limpa!
    const abasEl = !ocultarAbaCifra ? h('div', { class: 'ed-abas', role: 'tablist', 'aria-label': 'Conteúdo do item' },
      h('button', { class: 'ed-aba' + (b.modo !== 'cifra' ? ' sel' : ''), type: 'button', role: 'tab', 'aria-selected': b.modo !== 'cifra' ? 'true' : 'false', onclick: function () { b.modo = 'slides'; desenharEditor(); } },
        'Slides', r.texto.trim() ? h('span', { class: 'conta' }, String(C.apararBrancos(C.parseTexto(r.texto)).length)) : null),
      h('button', { class: 'ed-aba' + (b.modo === 'cifra' ? ' sel' : ''), type: 'button', role: 'tab', 'aria-selected': b.modo === 'cifra' ? 'true' : 'false', onclick: function () { b.modo = 'cifra'; desenharEditor(); } },
        ehParteMelodia(r.parte) ? 'Cifra / Melodia' : 'Cifra', r.cifra.trim() ? h('span', { class: 'conta' }, tomAtualOrig || '♪') : null)) : h('div', { class: 'ed-abas', role: 'tablist', 'aria-label': 'Conteúdo do item' },
      h('button', { class: 'ed-aba' + (b.modo !== 'completo' ? ' sel' : ''), type: 'button', role: 'tab', 'aria-selected': b.modo !== 'completo' ? 'true' : 'false', title: 'O que aparece no telão', onclick: function () { b.modo = 'slides'; desenharEditor(); } },
        'Slides', r.texto.trim() ? h('span', { class: 'conta' }, String(C.apararBrancos(C.parseTexto(r.texto)).length)) : null),
      h('button', { class: 'ed-aba' + (b.modo === 'completo' ? ' sel' : ''), type: 'button', role: 'tab', id: 'ed-aba-completo', 'aria-selected': b.modo === 'completo' ? 'true' : 'false', title: 'Só para o músico, no Modo Palco', onclick: function () { b.modo = 'completo'; desenharEditor(); } },
        'Texto completo', String(r.completo || '').trim() ? h('span', { class: 'conta' }, '✓') : null));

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
          h('strong', null, 'Prévia da cifra' + (dest && orig && dest !== orig ? ' (teste)' : '')),
          dest ? h('span', { class: 'cf-tom-tag' }, 'Tom: ' + dest + (orig && dest !== orig ? ' (orig. ' + orig + ')' : '')) : null));
        previaCifra.appendChild(elCifraPre(textoExibido));
      };
      const refazPreviaCifra = adia(desenharPreviaCifra, 180);

      const boxTeste = h('div', { class: 'ed-inline-grp' });
      const btExtrair = h('button', { class: 'bt mini', type: 'button', disabled: travItem || !r.cifra.trim(), title: 'Copia só a letra (sem os acordes) para a aba Slides', onclick: async function () {
        let letra = C.extrairLetraDaCifra(r.cifra);
        if (!letra.trim()) { aviso('Não encontrei versos de letra nesta cifra.', 'erro'); return; }
        if (r.texto.trim() && !(await confirmar('Substituir texto dos slides', 'Já existe uma letra na aba Slides. Substituir pela letra extraída da cifra?', 'Substituir', true))) return;
        const duv = C.detectarHifensDuvidosos(letra);
        if (duv.length) {
          const ex = duv.slice(0, 6).map(function (x) { return x.original + ' → ' + x.sugestao; }).join(', ') + (duv.length > 6 ? '…' : '');
          if (await confirmar('Hífens de cifra encontrados', 'Encontrei palavras com hífen que parecem divisão silábica de cifra: ' + ex + '. Deseja juntar essas palavras nos slides? (Palavras como "dai-nos" e "Pai-Nosso" não são alteradas.)', 'Juntar palavras')) {
            duv.forEach(function (x) {
              const esc = x.original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              letra = letra.replace(new RegExp(esc, 'g'), x.sugestao);
            });
          }
        }
        r.texto = letra; sujou(); b.modo = 'slides'; aviso('Letra extraída para os slides. Confira as quebras de slide.'); desenharEditor();
      } }, '→ Extrair letra');

      const desenharTesteTom = function () {
        limpa(boxTeste);
        const origEfetivo = C.canonizarTom(r.tom) || C.detectarTom(r.cifra) || '';
        btExtrair.disabled = !r.cifra.trim();
        if (!origEfetivo) return;
        const tomDestAtual = C.canonizarTom(b.tomTeste) || origEfetivo;
        const listaTeste = C.tonsDoMesmoModo(origEfetivo);
        boxTeste.appendChild(h('span', { class: 'ed-inline-lbl' }, 'Testar:'));
        boxTeste.appendChild(h('div', { class: 'cifra-teste' },
          h('button', { class: 'bt mini', type: 'button', title: 'Descer meio tom', onclick: function () { b.tomTeste = C.deslocarTom(tomDestAtual, -1); desenharTesteTom(); desenharPreviaCifra(); } }, '−½'),
          h('select', { 'aria-label': 'Testar transposição', onchange: function (e) { b.tomTeste = e.target.value === origEfetivo ? '' : e.target.value; desenharTesteTom(); desenharPreviaCifra(); } },
            listaTeste.map(function (t) { return h('option', { value: t, selected: t === tomDestAtual }, t + (t === origEfetivo ? ' ★' : '')); })),
          h('button', { class: 'bt mini', type: 'button', title: 'Subir meio tom', onclick: function () { b.tomTeste = C.deslocarTom(tomDestAtual, 1); desenharTesteTom(); desenharPreviaCifra(); } }, '+½'),
          b.tomTeste && b.tomTeste !== origEfetivo ? h('button', { class: 'bt quieto mini', type: 'button', onclick: function () { b.tomTeste = ''; desenharTesteTom(); desenharPreviaCifra(); } }, 'Orig.') : null));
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

      const btLimpar = h('button', { class: 'bt mini', type: 'button', title: 'Remove cabeçalhos, tablaturas e diagramas do CifraClub', onclick: function () {
        if (!r.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
        const res = C.limparCifraCifraClub(r.cifra);
        r.cifra = res.texto;
        const elTa = $('#ed-cifra'); if (elTa) elTa.value = res.texto;
        if (res.tom && !r.tom) { r.tom = res.tom; selOrig.value = res.tom; }
        sujou(); desenharTesteTom(); desenharPreviaCifra();
        aviso('Cifra limpa!' + (res.tom ? (' Tom: ' + res.tom) : ''));
      } }, '✨ Limpar');

      desenharTesteTom();

      const taCifra = h('textarea', { id: 'ed-cifra', disabled: travItem, spellcheck: 'false', 'aria-label': 'Cifra da música',
        placeholder: 'Cole a cifra no tom que você tiver (por exemplo, direto do CifraClub):\n\n[Intro] G  D/F#  Em7  C9\n\nG          D/F#        Em7\n  Hoje é tempo de louvar a Deus',
        oninput: function (e) {
          r.cifra = e.target.value;
          if (!r.tom) {
            const det = C.detectarTom(r.cifra);
            if (det) { r.tom = det; selOrig.value = det; }
          }
          sujou(); desenharTesteTom(); refazPreviaCifra();
        } });
      taCifra.value = r.cifra;

      caixa.appendChild(h('div', { class: 'ed-mid-bar' },
        abasEl,
        h('div', { class: 'ed-inline-tools' },
          h('div', { class: 'ed-inline-grp' }, h('span', { class: 'ed-inline-lbl' }, 'Tom:'), selOrig, btDetectar, btLimpar),
          boxTeste,
          btExtrair)));
      caixa.appendChild(detMeta);
      caixa.appendChild(h('div', { class: 'ed-corpo' },
        h('div', { class: 'ed-texto' }, taCifra),
        previaCifra));
      desenharPreviaCifra();
    } else if (b.modo === 'completo') {
      desenharEditorCompleto(caixa, r, abasEl, detMeta, travItem, sujou);
    } else {
      const previa = h('div', { class: 'ed-previa', id: 'ed-previa' });
      const refazPrevia = adia(function () { limpa(previa).appendChild(elPrevia(r.texto)); }, 220);
      const ta = h('textarea', { id: 'ed-texto', disabled: travItem, spellcheck: 'true', lang: 'pt-BR', 'aria-label': 'Texto do item', placeholder: 'Cole ou digite a letra.\n\nUma linha em branco começa um novo slide.',
        oninput: function (e) { r.texto = e.target.value; sujou(); refazPrevia(); },
        onkeydown: function (e) { if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); alternarPrefixo(ta, '*'); } } });
      ta.value = r.texto;

      const ferrSlides = h('div', { class: 'ferramentas', role: 'toolbar', 'aria-label': 'Marcar o texto' },
        h('button', { class: 'bt mini', type: 'button', title: 'Negrito nas linhas selecionadas (Ctrl+B)', onclick: function () { alternarPrefixo(ta, '*'); } }, h('b', null, 'Refrão')),
        h('button', { class: 'bt mini azul', type: 'button', title: 'Título em destaque', onclick: function () { alternarPrefixo(ta, '# '); } }, 'Título'),
        h('button', { class: 'bt mini azul', type: 'button', title: 'Fala do padre ou orientação, em itálico', onclick: function () { alternarPrefixo(ta, '> '); } }, h('i', null, 'Padre')),
        h('button', { class: 'bt mini', type: 'button', title: 'Começa um novo slide neste ponto', onclick: function () { inserirLinha(ta, ''); } }, 'Novo slide'),
        h('button', { class: 'bt mini', type: 'button', title: 'Linha vazia dentro do mesmo slide', onclick: function () { inserirLinha(ta, '_'); } }, 'Linha vazia'),
        h('button', { class: 'bt mini', type: 'button', title: 'Slide todo preto (pausa)', onclick: function () { inserirLinha(ta, '\n---\n'); } }, 'Preto'),
        h('button', { class: 'bt mini', type: 'button', title: 'Inserir imagem 16:9 no slide', onclick: function () { escolherESalvarImagemSlide(function (tag) { inserirLinha(ta, '\n' + tag + '\n'); }); } }, '🖼️ Imagem'));

      caixa.appendChild(h('div', { class: 'ed-mid-bar' }, abasEl, ferrSlides));
      caixa.appendChild(detMeta);
      caixa.appendChild(h('div', { class: 'ed-corpo' },
        h('div', { class: 'ed-texto' }, ta),
        previa));
      limpa(previa).appendChild(elPrevia(r.texto));
    }

    const u = r.id ? uso.get(r.id) : null;
    const origItem = r.id ? Dados.itens.get(r.id) : null;
    const baseAud = (u && (u.ultimo || u.proximo)) ? ([u.ultimo ? ('Usada pela última vez em ' + dataBR(u.ultimo)) : '', u.proximo ? ('Programada para ' + dataBR(u.proximo)) : ''].filter(Boolean).join(' · ')) : (r.id ? 'Ainda não entrou em nenhuma missa guardada' : 'Novo item (ainda não salvo)');
    const editAud = origItem && origItem.editadoPorNome ? (' · editado por ' + origItem.editadoPorNome + (origItem.atualizado ? ' em ' + dataHoraCurta(origItem.atualizado) : '')) : '';
    caixa.appendChild(h('div', { class: 'ed-audit' }, baseAud + editAud));
  }
  /** Aba "Texto completo" das partes fixas: o músico acompanha a oração inteira, o telão mostra só as respostas */
  function desenharEditorCompleto(caixa, r, abasEl, detMeta, trav, sujou) {
    const previa = h('div', { class: 'cifra-previa-box tc-previa', id: 'ed-completo-previa' });
    const ta = h('textarea', { id: 'ed-completo', disabled: trav, spellcheck: 'false', lang: 'pt-BR', 'aria-label': 'Texto completo, só para o músico',
      placeholder: 'Cole aqui a oração inteira, com as falas do padre e do povo.\n\nEla aparece só no Modo Palco. O telão continua mostrando apenas os slides.' });
    ta.value = r.completo || '';
    const muda = function (v) { r.completo = v; if (ta.value !== v) ta.value = v; sujou(); refaz(); };
    const alternarPovo = function (p) {
      const L = ta.value.split('\n'); if (L[p] == null) return;
      const l = L[p].trim(), mk = C.marcaDoPovo(l);
      L[p] = mk ? l.slice(mk.length) : 'T: ' + l; muda(L.join('\n'));
    };
    const desenhar = function () {
      limpa(previa);
      if (!String(r.completo || '').trim()) {
        previa.appendChild(h('div', { class: 'tc-ajuda' },
          h('p', null, h('strong', null, 'Para o músico acompanhar a oração inteira.')),
          h('ol', null,
            h('li', null, 'Cole ao lado o texto do Missal, com as falas do padre e do povo.'),
            h('li', null, r.texto.trim() ? 'O app encontra sozinho as respostas que já estão nos slides.' : 'Marque as respostas do povo com T: e toque em "Criar slides das respostas".'),
            h('li', null, 'No Modo Palco, a resposta do slide acende. No slide preto, acende a fala do padre.'))));
        return;
      }
      const f = C.fatiarCompleto(r.completo, r.texto), nums = [];
      C.apararBrancos(C.parseTexto(r.texto)).forEach(function (s, i) { if (!s.branco) nums.push(i + 1); });   // o mesmo número da prévia, que conta os pretos
      const st = h('div', { class: 'tc-status', role: 'status' });
      if (!f.total) st.appendChild(h('p', { class: 'tc-av' }, 'Este item ainda não tem slides. Marque as respostas do povo e toque em "Criar slides das respostas".'));
      else if (f.achados === f.total && !f.diferentes.length) st.appendChild(h('p', { class: 'tc-ok' }, '✓ ' + (f.total === 1 ? 'A resposta dos slides está' : 'As ' + f.total + ' respostas dos slides estão') + ' no texto.'));
      else st.appendChild(h('p', { class: 'tc-av' }, f.achados + ' de ' + f.total + ' respostas dos slides encontradas no texto.'));
      f.diferentes.forEach(function (d) { st.appendChild(h('p', { class: 'tc-av' }, 'Slide ' + nums[d.slide] + ' diferente do texto. No slide: “' + d.noSlide + '”. No texto: “' + d.noTexto + '”.')); });
      f.faltando.forEach(function (d) { st.appendChild(h('p', { class: 'tc-av' }, 'Slide ' + nums[d.slide] + ' não encontrado no texto: “' + d.texto + '”.')); });
      if (f.total && f.semSlide.length) st.appendChild(h('p', { class: 'tc-av' }, (f.semSlide.length === 1 ? 'Uma resposta marcada não tem slide: “' : f.semSlide.length + ' respostas marcadas não têm slide: “') + f.semSlide.join('” · “') + '”.'));
      previa.appendChild(st);
      f.blocos.forEach(function (bl) {
        previa.appendChild(h('div', { class: 'tc-bl ' + bl.tipo + (bl.tipo === 'povo' && bl.slide < 0 ? ' solta' : '') },
          bl.tipo === 'povo' ? h('small', null, bl.slide >= 0 ? 'Povo · slide ' + nums[bl.slide] : 'Povo · sem slide') : null,
          bl.paras.map(function (x) {
            return (bl.slide >= 0 || trav) ? h('p', null, x.t)
              : h('button', { type: 'button', class: 'tc-par', title: bl.tipo === 'povo' ? 'Tocar para voltar a ser fala do padre' : 'Tocar para marcar como resposta do povo', onclick: function () { alternarPovo(x.p); } }, x.t);
          })));
      });
    };
    const refaz = adia(desenhar, 160);
    ta.addEventListener('input', function () { r.completo = ta.value; sujou(); refaz(); });
    ta.addEventListener('paste', function (e) {
      const t = e.clipboardData ? e.clipboardData.getData('text/plain') : ''; if (!t || t.length < 120) return;
      e.preventDefault();
      const a = ta.selectionStart, z = ta.selectionEnd;
      muda(ta.value.slice(0, a) + C.arrumarCompleto(t) + ta.value.slice(z));
    });
    const btSlides = h('button', { class: 'bt mini', type: 'button', id: 'ed-criar-slides', disabled: trav, title: 'Monta os slides só com as linhas marcadas como resposta do povo', onclick: async function () {
      const g = C.slidesDasRespostas(ta.value, (r.titulo || '').toLocaleUpperCase('pt-BR'));
      if (!g.n) { aviso('Nenhuma resposta marcada. Comece a linha da resposta com T: ou toque nela na prévia.', 'erro'); return; }
      if (r.texto.trim() && !(await confirmar('Trocar os slides', 'Este item já tem slides. Trocar pelos ' + g.n + ' criados a partir das respostas marcadas?', 'Trocar', true))) return;
      r.texto = g.texto; sujou(); S.banco.modo = 'slides'; desenharEditor();
      aviso(g.longas ? 'Slides criados. Confira: há resposta comprida demais, pode ter fala do padre junto.' : plural(g.n, 'resposta virou slide', 'respostas viraram slides') + '. Confira e salve.', g.longas ? 'erro' : undefined);
    } }, 'Criar slides das respostas');
    const btArruma = h('button', { class: 'bt mini', type: 'button', disabled: trav, title: 'Junta frases quebradas em várias linhas (texto colado de PDF)', onclick: function () { muda(C.arrumarCompleto(ta.value)); } }, 'Juntar linhas quebradas');
    caixa.appendChild(h('div', { class: 'ed-mid-bar' }, abasEl, h('div', { class: 'ferramentas' }, btSlides, btArruma)));
    caixa.appendChild(detMeta);
    caixa.appendChild(h('div', { class: 'ed-corpo' }, h('div', { class: 'ed-texto' }, ta), previa));
    desenhar();
  }
  async function salvarRascunho() {
    const b = S.banco, r = b.rascunho; if (!r) return;
    const titulo = r.titulo.trim() || C.nomeBonito(C.textoPuro(r.texto).split('\n')[0] || C.extrairLetraDaCifra(r.cifra || '').split('\n')[0] || '');
    if (!r.texto.trim() && !(r.cifra || '').trim()) { aviso(String(r.completo || '').trim() ? 'Falta o texto dos slides. Na aba Texto completo, toque em "Criar slides das respostas".' : 'Escreva ou cole a letra ou a cifra antes de guardar.', 'erro'); return; }
    if (!titulo) { aviso('Dê um título ao item.', 'erro'); return; }
    const antigo = r.id ? Dados.itens.get(r.id) : null;
    const cifraLimpa = String(r.cifra || '').replace(/\s+$/, '');
    const tomFinal = C.canonizarTom(r.tom) || (cifraLimpa ? C.detectarTom(cifraLimpa) : '');
    if (!podeEditarItem(r)) { aviso('Somente Coordenadores e Administradores podem editar itens oficiais.', 'erro'); if (!Dados.usuario) abrirModalConta(); return; }
    const esperadoEm = r.id ? (r.atualizado || (antigo && antigo.atualizado) || 0) : 0;
    const item = { id: r.id || novoId('i'), titulo: titulo, parte: r.parte, texto: r.texto.replace(/\s+$/, ''), cifra: cifraLimpa, completo: String(r.completo || '').trim(), tom: tomFinal, obs: r.obs.trim(), link: normalizarLinkMidia(r.link) || String(r.link || '').trim(), tempos: normalizarTempos(r.tempos), oficial: !!r.oficial, criado: antigo ? antigo.criado : Date.now(), atualizado: esperadoEm };
    try {
      const salvo = await Dados.salvarItem(item, { esperadoEm: esperadoEm || null });
      b.sel = item.id; r.id = item.id; r.titulo = titulo; r.tom = tomFinal; r.atualizado = (salvo && salvo.atualizado) || Date.now(); b.sujo = false;
      aviso('Guardado no banco.');
      b.categoria = categoriaDaParte(item.parte);
      mostrarAba(); const s = $('#ed-salvar'); if (s) s.textContent = 'Salvo';
    } catch (e) {
      if (e && e.code === 'CONFLITO_VERSAO') {
        await Dados.sincronizar(true);
        const rem = Dados.itens.get(item.id);
        abrirJanela('Esta música foi alterada em outro aparelho', h('div', { class: 'confirma' },
          h('p', null, 'Enquanto você editava "' + (item.titulo || 'este item') + '", outra pessoa salvou uma versão mais recente no banco' + (rem && rem.editadoPorNome ? (' (' + rem.editadoPorNome + ')') : '') + '. Qual versão você quer manter?'),
          h('div', { class: 'linha-botoes fim' },
            h('button', { class: 'bt', type: 'button', onclick: function () {
              fecharJanela();
              b.sujo = false;
              if (rem) editarItem(rem.id);
            } }, 'Carregar versão mais nova'),
            h('button', { class: 'bt primario', type: 'button', onclick: async function () {
              fecharJanela();
              try {
                const s2 = await Dados.salvarItem(item, { forcar: true });
                b.sel = item.id; r.id = item.id; r.titulo = titulo; r.tom = tomFinal; r.atualizado = (s2 && s2.atualizado) || Date.now(); b.sujo = false;
                aviso('Sua versão foi guardada no banco.');
                b.categoria = categoriaDaParte(item.parte);
                mostrarAba(); const s = $('#ed-salvar'); if (s) s.textContent = 'Salvo';
              } catch (e2) { aviso(mensagemErro(e2), 'erro'); }
            } }, 'Manter a minha versão'))));
        return;
      }
      aviso(mensagemErro(e), 'erro');
    }
  }

  /* ───────────── aba: Importar ───────────── */
  function telaImportar() {
    const raiz = h('section', { class: 'importar' });
    const entrada = h('input', { type: 'file', id: 'imp-arq', accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation', multiple: true, class: 'oculto', onchange: function (e) { receberArquivos(e.target.files); e.target.value = ''; } });
    const semPermImp = Dados.modo === 'firebase' && !ehUsuarioAprovado();
    const zona = h('div', { class: 'zona', id: 'imp-zona',
      ondragover: function (e) { e.preventDefault(); if (!semPermImp) zona.classList.add('sobre'); },
      ondragleave: function () { zona.classList.remove('sobre'); },
      ondrop: function (e) {
        e.preventDefault(); zona.classList.remove('sobre');
        if (semPermImp) { aviso('Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.', 'erro'); abrirModalConta(); return; }
        receberArquivos(e.dataTransfer.files);
      } },
      h('h2', null, 'Traga os slides que você já fez'),
      h('p', null, semPermImp
        ? 'Para importar apresentações .pptx e guardar músicas no banco da paróquia, entre com uma conta aprovada.'
        : 'Solte aqui um ou vários arquivos .pptx de missas anteriores. O app separa cada música e cada parte fixa, reconhece refrão (negrito) e falas do padre (azul), e você escolhe o que guardar no banco.'),
      semPermImp
        ? h('button', { class: 'bt primario grande', type: 'button', onclick: abrirModalConta }, rotuloSemPermissao('importar'))
        : h('label', { class: 'bt primario grande', for: 'imp-arq', tabindex: '0', role: 'button', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); entrada.click(); } } }, 'Escolher arquivos .pptx'),
      semPermImp ? null : entrada,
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
    if (Dados.modo === 'firebase' && !ehUsuarioAprovado()) { aviso('Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.', 'erro'); abrirModalConta(); return; }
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
  function avisosSemanaAtual() { return Object.assign({ texto: '', atualizado: 0, por: '' }, (Dados.config && Dados.config.avisosSemana) || {}); }
  function configAtual() { return { roteiro: JSON.parse(JSON.stringify(roteiro())), estilo: estilo(), salas: JSON.parse(JSON.stringify(salasTelao())), paroquia: paroquia(), avisosSemana: avisosSemanaAtual() }; }
  async function salvarAjustes(cfg) {
    try { await Dados.salvarConfig(cfg); } catch (e) { aviso(mensagemErro(e), 'erro'); }
  }
  function irParaAjustes(subAba, semPush) {
    S.ajustesAba = subAba || 'slides';
    S.aba = 'ajustes';
    const hAlvo = '#ajustes/' + S.ajustesAba;
    if (!semPush && location.hash !== hAlvo) empurrarHistorico(hAlvo, 'aba', { aba: 'ajustes', ajustesAba: S.ajustesAba });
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
      { k: 'paroquia', nome: '⛪ Paróquia' },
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
      if (S.ajustesAba === 'paroquia') {
        const pq = cfg.paroquia;
        const imgPrev = h('img', { class: 'aj-brasao-prev', src: (pq.brasao && pq.brasao.indexOf('data:image/') === 0) ? pq.brasao : ($('#brasao') ? $('#brasao').src : ''), alt: 'Prévia do brasão' });
        const inpLogo = h('input', { type: 'file', id: 'aj-brasao-arq', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', class: 'oculto', onchange: async function (e) {
          const f = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!f) return;
          try {
            const dataUrl = await redimensionarBrasao(f);
            pq.brasao = dataUrl;
            imgPrev.src = dataUrl;
            await salvarAjustes(cfg);
            aplicarIdentidade();
            aviso('Brasão da paróquia atualizado!');
          } catch (err) { aviso((err && err.message) || 'Erro ao carregar imagem.', 'erro'); }
        } });
        const atualizarIdent = function () {
          grava();
          setTimeout(aplicarIdentidade, 80);
        };
        painel.appendChild(h('div', { class: 'bloco' },
          h('h2', null, 'Identidade e customização da Paróquia'),
          h('p', { class: 'apagado' }, 'Personalize o nome, subtítulo, link oficial, brasão e tema padrão. As alterações atualizam automaticamente o cabeçalho, o ícone da aba (favicon), o Telão Remoto, o Caderno de Cifras (.docx, PDF, .html e .txt), os Manuais e as mensagens de WhatsApp para todos os músicos — sem precisar mexer na base.'),
          h('div', { class: 'aj-brasao-box' },
            imgPrev,
            h('div', { class: 'aj-brasao-info' },
              h('strong', null, 'Brasão / Logo da Paróquia'),
              h('span', { class: 'apagado' }, 'Recomendado: imagem quadrada (PNG, JPG ou WebP). Redimensionada automaticamente.'),
              h('div', { class: 'linha-botoes' },
                h('label', { class: 'bt mini primario', for: 'aj-brasao-arq', tabindex: '0', role: 'button', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inpLogo.click(); } } }, 'Trocar brasão'),
                inpLogo,
                pq.brasao ? h('button', { class: 'bt mini quieto', type: 'button', onclick: async function () {
                  pq.brasao = '';
                  imgPrev.src = BRASAO_PADRAO_SRC;
                  await salvarAjustes(cfg);
                  aplicarIdentidade();
                  aviso('Brasão padrão restaurado.');
                } }, 'Restaurar padrão') : null))),
          h('div', { class: 'aj-paroquia-grid' },
            h('label', { class: 'campo', for: 'aj-pq-app' }, h('span', null, 'Nome do sistema'),
              h('input', { id: 'aj-pq-app', type: 'text', value: pq.appNome || '', placeholder: 'Slides da Missa', oninput: function (e) { pq.appNome = e.target.value; atualizarIdent(); } })),
            h('label', { class: 'campo', for: 'aj-pq-nome' }, h('span', null, 'Nome da Paróquia'),
              h('input', { id: 'aj-pq-nome', type: 'text', value: pq.nome || '', placeholder: 'Paróquia Sagrados Corações de Jesus e Maria', oninput: function (e) { pq.nome = e.target.value; atualizarIdent(); } })),
            h('label', { class: 'campo', for: 'aj-pq-sub' }, h('span', null, 'Subtítulo / Diocese / Bairro'),
              h('input', { id: 'aj-pq-sub', type: 'text', value: pq.subtitulo || '', placeholder: 'Arquidiocese de Curitiba/PR · Bairro Hugo Lange', oninput: function (e) { pq.subtitulo = e.target.value; grava(); } })),
            h('label', { class: 'campo', for: 'aj-pq-site' }, h('span', null, 'Link oficial do site (usado nos manuais e WhatsApp)'),
              h('input', { id: 'aj-pq-site', type: 'text', value: pq.site || '', placeholder: 'https://...', oninput: function (e) { pq.site = e.target.value; grava(); } })),
            h('label', { class: 'campo', for: 'aj-pq-tema' }, h('span', null, 'Tema visual padrão'),
              h('select', { id: 'aj-pq-tema', onchange: function (e) {
                pq.temaPadrao = e.target.value;
                try { localStorage.removeItem(CHAVE + 'tema'); } catch (errLs) {}
                grava();
                setTimeout(function () { aplicarTema(); desenharAbas(); }, 80);
              } },
                h('option', { value: 'light', selected: (pq.temaPadrao || 'light') === 'light' }, '☀️ Modo Claro (padrão)'),
                h('option', { value: 'dark', selected: pq.temaPadrao === 'dark' }, '🌙 Modo Escuro'),
                h('option', { value: 'auto', selected: pq.temaPadrao === 'auto' }, '⚙️ Automático (seguir dispositivo)'))))));
      } else if (S.ajustesAba === 'slides') {
        painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Como os slides saem'),
          h('div', { class: 'grade-opcoes' },
            h('label', { class: 'campo', for: 'aj-max' }, h('span', null, 'Tamanho máximo da letra'),
              h('select', { id: 'aj-max', onchange: function (e) { est.max = +e.target.value; grava(); } }, [48, 44, 40, 36].map(function (t) { return h('option', { value: String(t), selected: est.max === t }, t + ' pt'); }))),
            h('label', { class: 'marca', for: 'aj-mai' }, h('input', { type: 'checkbox', id: 'aj-mai', checked: est.maiusc, onchange: function (e) { est.maiusc = e.target.checked; grava(); } }), 'Texto sempre em MAIÚSCULAS'),
            h('label', { class: 'marca', for: 'aj-queb' }, h('input', { type: 'checkbox', id: 'aj-queb', checked: est.evitarQuebra > 0, onchange: function (e) { est.evitarQuebra = e.target.checked ? 2 : 0; grava(); } }), 'Preferir o verso inteiro numa linha (a letra pode ficar um pouco menor)'),
            h('label', { class: 'marca', for: 'aj-entre' }, h('input', { type: 'checkbox', id: 'aj-entre', checked: est.pretoEntre, onchange: function (e) { est.pretoEntre = e.target.checked; grava(); } }), 'Slide preto entre as partes'),
            h('label', { class: 'marca', for: 'aj-fim' }, h('input', { type: 'checkbox', id: 'aj-fim', checked: est.pretoNoFim, onchange: function (e) { est.pretoNoFim = e.target.checked; grava(); } }), 'Slide preto no fim'),
            h('label', { class: 'marca', for: 'aj-cor' }, h('input', { type: 'checkbox', id: 'aj-cor', checked: est.corNosSlides !== false, onchange: function (e) { est.corNosSlides = e.target.checked; grava(); setTimeout(aplicarCor, 700); } }), 'Títulos e falas do padre na cor litúrgica da missa (desmarcado: azul)'),
            h('label', { class: 'marca', for: 'aj-fade' }, h('input', { type: 'checkbox', id: 'aj-fade', checked: est.transicaoSuave !== false, onchange: function (e) { est.transicaoSuave = e.target.checked; grava(); } }), 'Transição suave (fade) ao trocar slides no Telão Remoto e Tela 2')),
          h('p', { class: 'apagado' }, 'A letra começa no tamanho máximo e diminui sozinha quando o slide tem texto demais. Padrão: fundo preto, Arial branca, 16:9.')));
      } else if (S.ajustesAba === 'roteiro') {
        const lista = h('div', { class: 'aj-roteiro aj-partes' });
        // o foco acompanha a parte que subiu ou desceu, para poder clicar várias vezes seguidas
        const mover = function (i, para, qual) {
          cfg.roteiro.splice(para, 0, cfg.roteiro.splice(i, 1)[0]); desenha(); grava();
          const bts = lista.querySelectorAll('.aj-ordem')[para].querySelectorAll('button');
          (bts[qual].disabled ? bts[1 - qual] : bts[qual]).focus();
        };
        const desenha = function () {
          limpa(lista);
          lista.appendChild(h('div', { class: 'aj-parte aj-parte-cab', 'aria-hidden': 'true' },
            h('span', null, 'Ordem'), h('span', null, 'Parte da missa'), h('span', { class: 'aj-toda' }, 'Toda missa'), h('span', null, 'Como é preenchida'), h('span', null, 'Qual'), h('span')));
          cfg.roteiro.forEach(function (p, i) {
            const itens = itensDaParte(p.k);
            lista.appendChild(h('div', { class: 'aj-parte' + (p.ativo === false ? ' aj-fora' : '') },
              h('div', { class: 'aj-ordem' },
                h('button', { class: 'bt quieto mini', type: 'button', disabled: i === 0, title: 'Subir', 'aria-label': 'Subir ' + p.nome, onclick: function () { mover(i, i - 1, 0); } }, '↑'),
                h('button', { class: 'bt quieto mini', type: 'button', disabled: i === cfg.roteiro.length - 1, title: 'Descer', 'aria-label': 'Descer ' + p.nome, onclick: function () { mover(i, i + 1, 1); } }, '↓')),
              h('input', { type: 'text', value: p.nome, 'aria-label': 'Nome da parte', oninput: function (e) { p.nome = e.target.value; if (/^x/.test(p.k)) p.curto = e.target.value; grava(); } }),
              h('label', { class: 'aj-toda', for: 'aj-at-' + p.k, title: 'Entra em toda missa' }, h('input', { type: 'checkbox', id: 'aj-at-' + p.k, 'aria-label': p.nome + ': entra em toda missa', checked: p.ativo !== false, onchange: function (e) {
                p.ativo = e.target.checked; grava(); e.target.closest('.aj-parte').classList.toggle('aj-fora', !p.ativo);
                if (S.missa && S.missa.ativos && p.k in S.missa.ativos) { delete S.missa.ativos[p.k]; missaMudou(); }
              } }), h('span', { class: 'aj-toda-txt' }, 'toda missa')),
              h('select', { class: 'aj-modo', 'aria-label': 'Como preencher ' + p.nome, onchange: function (e) {
                const v = e.target.value; p.modo = v === 'texto' ? 'texto' : 'banco'; p.fixo = v === 'fixo'; if (v !== 'fixo') p.padrao = ''; desenha(); grava();
              } },
                h('option', { value: 'banco', selected: p.modo !== 'texto' && !p.fixo }, 'escolho a cada missa'),
                h('option', { value: 'fixo', selected: p.modo !== 'texto' && !!p.fixo }, 'sempre o mesmo'),
                h('option', { value: 'texto', selected: p.modo === 'texto' }, 'digito a cada missa')),
              (p.modo !== 'texto' && p.fixo) ? h('select', { class: 'aj-qual', 'aria-label': 'Item usado sempre em ' + p.nome, onchange: function (e) { p.padrao = e.target.value; grava(); } },
                h('option', { value: '' }, itens.length > 1 ? 'o último usado' : (itens.length ? itens[0].titulo : 'nenhum item no banco')),
                itens.length > 1 ? itens.map(function (it) { return h('option', { value: it.id, selected: p.padrao === it.id }, it.titulo); }) : null) : h('span', { class: 'aj-vago' }),
              /^x/.test(p.k) ? h('button', { class: 'bt quieto mini perigo aj-tirar', type: 'button', title: 'Tirar do roteiro', 'aria-label': 'Tirar ' + p.nome + ' do roteiro', onclick: function () { cfg.roteiro.splice(i, 1); desenha(); grava(); } }, '×') : h('span', { class: 'aj-vago' })));
          });
        };
        desenha();
        painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Roteiro padrão da missa'),
          h('p', { class: 'apagado' }, 'Ordem das partes, quais entram em toda missa e como cada uma é preenchida. As desmarcadas ficam de fora e podem ser ligadas em uma missa específica.'),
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
              h('input', { id: 'aj-esp', type: 'text', value: est.msgEspera || paroquia().nome || PAROQUIA_PADRAO.nome, oninput: function (e) { est.msgEspera = e.target.value; grava(); } }))),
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
            (Dados.modo === 'firebase' && nLocais > 0) ? h('button', { class: 'bt', type: 'button', onclick: enviarLocalParaNuvem }, 'Enviar banco local p/ nuvem (' + nLocais + ')') : null,
            Array.from(Dados.itens.values()).some(function (it) { return it.cifra && it.cifra.trim(); })
              ? h('button', { class: 'bt', type: 'button', title: 'Reanalisa o campo harmônico de todas as cifras guardadas no banco', onclick: recalcularTonsBanco }, 'Recalcular tons das cifras')
              : null,
            h('button', { class: 'bt', type: 'button', title: 'Procura músicas com título ou letra muito parecidos no banco', onclick: abrirDetectorDuplicadas }, 'Verificar duplicadas'))));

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
                try { localStorage.removeItem(CHAVE + 'firebase'); } catch (errLs) {} location.reload();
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

  function abrirDetectorDuplicadas() {
    const ignorados = new Set(lerLocal('dupIgnorados', []) || []);
    const salvarIgnorados = function () { gravarLocal('dupIgnorados', Array.from(ignorados)); };
    const expandidos = new Set();
    let confirmandoId = '';

    // Extrai números arábicos, ordinais (1º, 2ª) e numerais romanos isolados (I, II, III, IV, V, VI...)
    const extrairMarcadoresNum = function (titulo) {
      const s = String(titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const nums = [];
      const re = /(?:^|[^A-Za-z0-9])(\d+[ºª°]?|(?:X{0,2}(?:IX|IV|V?I{1,3})|V|X))(?=$|[^A-Za-z0-9])/g;
      let m;
      while ((m = re.exec(s)) !== null) {
        const tok = m[1];
        if (/^\d/.test(tok)) {
          nums.push('N:' + tok.replace(/[ºª°]/g, ''));
        } else if (tok === tok.toUpperCase() && /^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/.test(tok)) {
          // Evita confundir "A" ou palavras; só aceita romanos em maiúsculas
          nums.push('R:' + tok);
        }
      }
      return nums.join('|');
    };

    const calcularPares = function () {
      const itens = Array.from(Dados.itens.values());
      const pares = [];
      const vistos = new Set();
      const palavras = function (s) {
        return C.normalizar(s).split(' ').filter(function (w) { return w.length >= 3; });
      };
      const jaccard = function (a, b) {
        if (!a.length || !b.length) return 0;
        const sa = new Set(a), sb = new Set(b);
        let inter = 0;
        sa.forEach(function (w) { if (sb.has(w)) inter++; });
        return inter / (sa.size + sb.size - inter);
      };
      const meta = itens.map(function (it) {
        return {
          it: it,
          tNorm: C.normalizar(it.titulo),
          tWords: palavras(it.titulo),
          cTexto: C.chaveTexto(it.texto),
          nums: extrairMarcadoresNum(it.titulo)
        };
      });
      for (let i = 0; i < meta.length; i++) {
        for (let j = i + 1; j < meta.length; j++) {
          const a = meta[i], b = meta[j];
          const key = a.it.id < b.it.id ? (a.it.id + ':' + b.it.id) : (b.it.id + ':' + a.it.id);
          if (vistos.has(key) || ignorados.has(key)) continue;

          const letraIgual = a.cTexto && a.cTexto.length >= 24 && a.cTexto === b.cTexto;
          const tituloIgual = a.tNorm && a.tNorm === b.tNorm;
          // Se os títulos têm numerações diferentes (ex.: Oração Eucarística I vs III, 1º vs 2º Domingo, Cordeiro 1 vs 2)
          // e a letra NÃO é idêntica, não é duplicata
          const numsDiferentes = (a.nums || b.nums) && a.nums !== b.nums;

          let motivo = '';
          if (tituloIgual) motivo = 'Título idêntico';
          else if (letraIgual) motivo = 'Letra idêntica';
          else if (!numsDiferentes && a.it.parte === b.it.parte) {
            if (a.tNorm.length >= 8 && b.tNorm.length >= 8 && (a.tNorm.indexOf(b.tNorm) >= 0 || b.tNorm.indexOf(a.tNorm) >= 0)) {
              motivo = 'Título muito parecido';
            } else if (jaccard(a.tWords, b.tWords) >= 0.72) {
              motivo = 'Título semelhante';
            }
          }
          if (motivo) {
            vistos.add(key);
            pares.push({ key: key, a: a.it, b: b.it, motivo: motivo });
          }
        }
      }
      return pares;
    };

    const cont = h('div', { class: 'pin-form dup-modal' });

    const desenhar = function () {
      const listaAnt = $('.dup-lista', cont);
      const sc = listaAnt ? listaAnt.scrollTop : 0;
      limpa(cont);

      const pares = calcularPares();
      const cab = h('div', { class: 'dup-topo-bar' },
        h('p', { class: pares.length ? 'apagado' : 'ok' }, pares.length
          ? ('Encontrei ' + plural(pares.length, 'possível duplicidade', 'possíveis duplicidades') + '. Clique em "Comparar" para ver o conteúdo lado a lado sem sair desta janela.')
          : '✓ Nenhuma duplicidade encontrada no banco!'),
        ignorados.size > 0 ? h('button', { class: 'bt quieto mini', type: 'button', onclick: function () {
          ignorados.clear(); salvarIgnorados(); desenhar();
          aviso('Pares marcados como "Não é duplicata" foram restaurados.');
        } }, 'Restaurar ignorados (' + ignorados.size + ')') : null);
      cont.appendChild(cab);

      if (!pares.length) return;

      const lista = h('div', { class: 'dup-lista' });

      const cardItem = function (it) {
        const nSld = C.apararBrancos(C.parseTexto(it.texto)).length;
        const temCif = !!(it.cifra && it.cifra.trim());
        const tom = temCif ? tomOriginalDoItem(it) : '';
        const pedindoConf = confirmandoId === it.id;

        const acoes = h('div', { class: 'linha-botoes' });
        if (pedindoConf) {
          acoes.appendChild(h('button', { class: 'bt mini perigo', type: 'button', onclick: async function () {
            try {
              await Dados.apagarItem(it.id);
              confirmandoId = '';
              aviso('"' + (it.titulo || 'Item') + '" apagado do banco.');
              desenhar();
            } catch (e) { aviso(mensagemErro(e), 'erro'); }
          } }, 'Confirmar apagar'));
          acoes.appendChild(h('button', { class: 'bt mini quieto', type: 'button', onclick: function () { confirmandoId = ''; desenhar(); } }, 'Cancelar'));
        } else {
          acoes.appendChild(h('button', { class: 'bt mini quieto', type: 'button', title: 'Abre no Banco para editar (fecha esta janela)', onclick: function () { fecharJanela(); editarItemNoBanco(it.id); } }, 'Editar no banco'));
          if (podeEditarItem(it)) {
            acoes.appendChild(h('button', { class: 'bt mini quieto perigo', type: 'button', onclick: function () { confirmandoId = it.id; desenhar(); } }, 'Apagar'));
          }
        }

        return h('div', { class: 'dup-item' },
          h('div', { class: 'dup-item-info' },
            h('strong', null, it.titulo || 'Sem nome'),
            h('small', null, nomeDaParte(it.parte) + ' · ' + plural(nSld, 'slide', 'slides') + (temCif ? (' · ♪ cifra' + (tom ? ' (' + tom + ')' : '')) : ' · sem cifra') + (it.oficial ? ' · ★ oficial' : ''))),
          acoes);
      };

      const renderColPreview = function (it) {
        const txt = C.textoPuro(it.texto || '').trim();
        const cif = String(it.cifra || '').trim();
        return h('div', { class: 'dup-comp-col' },
          h('strong', null, it.titulo || 'Sem nome'),
          txt ? h('pre', { class: 'dup-comp-pre' }, txt) : h('p', { class: 'vazio' }, 'Sem letra de slides.'),
          cif ? h('details', { class: 'ajuda' }, h('summary', null, 'Ver cifra (' + (tomOriginalDoItem(it) || '♪') + ')'), elCifraPre(cif)) : null);
      };

      pares.forEach(function (par) {
        const aberto = expandidos.has(par.key);
        const box = h('div', { class: 'dup-par' },
          h('div', { class: 'dup-motivo' },
            h('span', null, par.motivo),
            h('div', { class: 'linha-botoes' },
              h('button', { class: 'bt mini' + (aberto ? ' primario' : ''), type: 'button', onclick: function () {
                if (aberto) expandidos.delete(par.key); else expandidos.add(par.key);
                desenhar();
              } }, aberto ? 'Ocultar conteúdo' : '👁 Comparar'),
              h('button', { class: 'bt mini quieto', type: 'button', title: 'Ignorar este par nas próximas verificações', onclick: function () {
                ignorados.add(par.key); salvarIgnorados(); desenhar();
              } }, 'Não é duplicata'))),
          cardItem(par.a),
          cardItem(par.b),
          aberto ? h('div', { class: 'dup-comp' }, renderColPreview(par.a), renderColPreview(par.b)) : null);
        lista.appendChild(box);
      });

      cont.appendChild(lista);
      if (sc) lista.scrollTop = sc;
    };

    desenhar();
    abrirJanela('Detector de duplicadas', cont, { extra: true });
  }

  /** Busca rápida global (Ctrl+K / Cmd+K) em músicas e missas */
  function abrirBuscaRapida() {
    if (palcoAtivo || remotoAtivo) return;
    let termo = '', selIdx = 0, resultados = [];
    const inp = h('input', { type: 'search', class: 'cmdk-input', placeholder: 'Buscar música, cifra, melodia ou missa… (↑↓ e Enter)', 'data-foco': true,
      oninput: function (e) { termo = e.target.value; selIdx = 0; desenhar(); },
      onkeydown: function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); selIdx = Math.min(resultados.length - 1, selIdx + 1); atualizarSel(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); selIdx = Math.max(0, selIdx - 1); atualizarSel(); }
        else if (e.key === 'Enter' && resultados[selIdx]) { e.preventDefault(); resultados[selIdx].acao(); }
      } });
    const lista = h('div', { class: 'cmdk-lista', role: 'listbox' });

    const atualizarSel = function () {
      lista.querySelectorAll('.cmdk-item').forEach(function (el, idx) {
        el.classList.toggle('sel', idx === selIdx);
        if (idx === selIdx && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
      });
    };

    const desenhar = function () {
      limpa(lista);
      resultados = [];
      const q = C.normalizar(termo);
      const missas = Array.from(Dados.missas.values()).sort(function (a, b) { return (b.data || '').localeCompare(a.data || ''); });
      missas.forEach(function (ms) {
        if (q && C.normalizar(ms.titulo).indexOf(q) < 0 && C.normalizar(ms.ministerio || '').indexOf(q) < 0 && C.normalizar(dataBR(ms.data)).indexOf(q) < 0) return;
        if (resultados.length < (q ? 8 : 4)) {
          resultados.push({
            tipo: 'Missa',
            titulo: ms.titulo || 'Sem título',
            sub: (ms.ministerio ? ms.ministerio + ' · ' : '') + dataBR(ms.data),
            acao: function () { fecharJanela(); abrirMissa(ms); }
          });
        }
      });
      const itens = Array.from(Dados.itens.values()).sort(function (a, b) { return compara(a.titulo || '', b.titulo || ''); });
      let nIt = 0;
      itens.forEach(function (it) {
        if (nIt >= (q ? 20 : 10)) return;
        if (q && C.normalizar(it.titulo).indexOf(q) < 0 && C.normalizar(C.textoPuro(it.texto)).indexOf(q) < 0 && C.normalizar(it.cifra || '').indexOf(q) < 0 && C.normalizar(textoTemposNorm(it)).indexOf(q) < 0) return;
        nIt++;
        const tom = (it.cifra && it.cifra.trim()) ? tomOriginalDoItem(it) : '';
        resultados.push({
          tipo: nomeDaParte(it.parte),
          titulo: it.titulo || 'Sem nome',
          sub: (tom ? '♪ ' + tom + ' · ' : '') + (categoriaDaParte(it.parte) === 'melodias' ? 'Melodia' : (categoriaDaParte(it.parte) === 'fixas' ? 'Parte fixa' : 'Banco')),
          acao: function () { fecharJanela(); editarItemNoBanco(it.id); }
        });
      });

      if (!resultados.length) {
        lista.appendChild(h('p', { class: 'vazio' }, 'Nada encontrado para "' + termo + '".'));
        return;
      }
      resultados.forEach(function (res, idx) {
        lista.appendChild(h('button', { type: 'button', class: 'cmdk-item' + (idx === selIdx ? ' sel' : ''), onclick: res.acao },
          h('div', { class: 'cmdk-txt' }, h('strong', null, res.titulo), h('small', null, res.sub)),
          h('span', { class: 'etiqueta' }, res.tipo)));
      });
    };
    desenhar();
    abrirJanela('Busca rápida (Ctrl+K)', h('div', { class: 'cmdk-wrap' }, inp, lista));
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
    const coletarImgs = function (txt) {
      if (!txt || typeof txt !== 'string') return;
      C.parseTexto(txt).forEach(function (s) {
        s.imagens.forEach(function (im) { if (im && im.id) ids[im.id] = true; });
      });
    };
    Dados.itens.forEach(function (it) { coletarImgs(it.texto); });
    Dados.missas.forEach(function (m) {
      const esc = (m && m.escolhas) || {};
      Object.keys(esc).forEach(function (k) {
        if (esc[k] && typeof esc[k].t === 'string') coletarImgs(esc[k].t);
      });
    });
    if (Dados.config && Dados.config.avisosSemana && Dados.config.avisosSemana.texto) {
      coletarImgs(Dados.config.avisosSemana.texto);
    }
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
        await Dados.salvarItem({ id: it.id, titulo: String(it.titulo || 'Sem nome'), parte: String(it.parte || 'outro'), texto: String(it.texto || ''), cifra: String(it.cifra || ''), completo: String(it.completo || ''), tom: String(it.tom || ''), obs: String(it.obs || ''), link: String(it.link || ''), tempos: normalizarTempos(it.tempos), criado: it.criado || Date.now() });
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
      '<defs><style>.t{font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}.s{font-family:Alegreya,Georgia,"Times New Roman",serif}.m{font-family:"JetBrains Mono",Consolas,"Courier New",monospace}</style></defs>' +
      corpo + '</svg>';
    return wrap.firstChild;
  }
  function svgPin(x, y, n) {
    return '<g><circle cx="' + x + '" cy="' + y + '" r="12" fill="#A52A2A" stroke="#FFFFFF" stroke-width="2.2"/>' +
      '<text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12" font-weight="700">' + n + '</text></g>';
  }
  function svgRing(x, y, w, hBox, r) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hBox + '" rx="' + (r || 6) + '" fill="rgba(165,42,42,0.07)" stroke="#A52A2A" stroke-width="1.8" stroke-dasharray="5 3"/>';
  }
  function svgBtn(x, y, w, hBox, txt, pri) {
    const bg = pri ? '#1E6046' : '#FFFFFF';
    const bd = pri ? '#1E6046' : '#CFCAB9';
    const tc = pri ? '#FFFFFF' : '#1A1916';
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hBox + '" rx="6" fill="' + bg + '" stroke="' + bd + '" stroke-width="1.1"/>' +
      '<text x="' + (x + w / 2) + '" y="' + (y + hBox / 2 + 4) + '" text-anchor="middle" fill="' + tc + '" class="t" font-size="11" font-weight="' + (pri ? '600' : '500') + '">' + txt + '</text>';
  }

  function svgMapaApp() {
    const c =
      '<rect width="680" height="270" fill="#F7F6F2"/>' +
      '<rect x="0" y="0" width="680" height="3" fill="#1E6046"/>' +
      '<rect x="0" y="3" width="680" height="52" fill="#FFFFFF"/>' +
      '<line x1="0" y1="55" x2="680" y2="55" stroke="#E2DFD5" stroke-width="1"/>' +
      '<circle cx="24" cy="29" r="13" fill="#FBF9E9" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="24" y="33.5" text-anchor="middle" fill="#9A7218" class="s" font-size="11.5" font-weight="700">✝</text>' +
      '<text x="43" y="28" fill="#1A1916" class="s" font-size="13" font-weight="700">Slides da Missa</text>' +
      '<rect x="131" y="17" width="28" height="14" rx="3" fill="#EEF5F1" stroke="#C4DDD1"/>' +
      '<text x="145" y="27" text-anchor="middle" fill="#1E6046" class="t" font-size="7.5" font-weight="700">' + APP_VERSAO + '</text>' +
      '<text x="43" y="42" fill="#706C60" class="t" font-size="8.5">Paróquia Sagrados Corações</text>' +
      '<text x="206" y="33" text-anchor="middle" fill="#1E6046" class="t" font-size="10.5" font-weight="700">Montar missa</text>' +
      '<rect x="172" y="52" width="68" height="3" fill="#1E6046"/>' +
      '<text x="272" y="33" text-anchor="middle" fill="#706C60" class="t" font-size="10.5">Banco</text>' +
      '<rect x="291" y="22" width="22" height="14" rx="3" fill="#F2F0E8" stroke="#E2DFD5"/>' +
      '<text x="302" y="32" text-anchor="middle" fill="#706C60" class="t" font-size="8.5" font-weight="600">114</text>' +
      '<text x="344" y="33" text-anchor="middle" fill="#706C60" class="t" font-size="10.5">Importar</text>' +
      '<text x="398" y="33" text-anchor="middle" fill="#706C60" class="t" font-size="10.5">Liturgia</text>' +
      '<text x="448" y="33" text-anchor="middle" fill="#706C60" class="t" font-size="10.5">Ajustes*</text>' +
      '<circle cx="486" cy="29" r="4" fill="#1E6046"/>' +
      svgBtn(496, 17, 24, 24, '🔍', false) +
      svgBtn(524, 17, 24, 24, '🌙', false) +
      svgBtn(552, 17, 56, 24, '📺 Telão', false) +
      svgBtn(612, 17, 58, 24, '👤 Conta', true) +
      svgRing(169, 13, 74, 34, 5) + svgRing(248, 13, 68, 34, 5) + svgRing(320, 13, 152, 34, 5) + svgRing(549, 13, 61, 32, 6) + svgRing(610, 13, 62, 32, 6) +
      '<rect x="18" y="106" width="150" height="144" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="32" y="132" fill="#1A1916" class="s" font-size="13.5" font-weight="700">Montar missa</text>' +
      '<text x="32" y="152" fill="#706C60" class="t" font-size="10.5">Celebração e Salmo</text>' +
      '<text x="32" y="167" fill="#706C60" class="t" font-size="10.5">pela data, sugestões,</text>' +
      '<text x="32" y="182" fill="#706C60" class="t" font-size="10.5">conferência, tons,</text>' +
      '<text x="32" y="197" fill="#706C60" class="t" font-size="10.5">prévia 16:9, Modo</text>' +
      '<text x="32" y="212" fill="#706C60" class="t" font-size="10.5">Palco e Caderno A4.</text>' +
      '<rect x="182" y="106" width="150" height="144" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="196" y="132" fill="#1A1916" class="s" font-size="13.5" font-weight="700">Banco</text>' +
      '<text x="196" y="152" fill="#706C60" class="t" font-size="10.5">Barra no topo com</text>' +
      '<text x="196" y="167" fill="#706C60" class="t" font-size="10.5">Músicas, Melodias e</text>' +
      '<text x="196" y="182" fill="#706C60" class="t" font-size="10.5">Fixas + editor amplo</text>' +
      '<text x="196" y="197" fill="#706C60" class="t" font-size="10.5">com botões no topo e</text>' +
      '<text x="196" y="212" fill="#706C60" class="t" font-size="10.5">detalhes recolhíveis.</text>' +
      '<rect x="346" y="106" width="150" height="144" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="360" y="132" fill="#1A1916" class="s" font-size="13.5" font-weight="700">Importar · Liturgia</text>' +
      '<text x="360" y="152" fill="#706C60" class="t" font-size="10.5">Importa .pptx antigos,</text>' +
      '<text x="360" y="167" fill="#706C60" class="t" font-size="10.5">Guia Litúrgico (Missal</text>' +
      '<text x="360" y="182" fill="#706C60" class="t" font-size="10.5">3ª ed. com PDF A4)</text>' +
      '<text x="360" y="197" fill="#706C60" class="t" font-size="10.5">e Ajustes* em 2 col.</text>' +
      '<text x="360" y="212" fill="#706C60" class="t" font-size="10.5">(só Coord. e Admin).</text>' +
      '<rect x="510" y="106" width="152" height="144" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="524" y="132" fill="#1A1916" class="s" font-size="13.5" font-weight="700">Telão &amp; Conta</text>' +
      '<text x="524" y="152" fill="#706C60" class="t" font-size="10.5">📺 Telão abre a sala</text>' +
      '<text x="524" y="167" fill="#706C60" class="t" font-size="10.5">do projetor (cód. 4d</text>' +
      '<text x="524" y="182" fill="#706C60" class="t" font-size="10.5">no centro da tela).</text>' +
      '<text x="524" y="197" fill="#706C60" class="t" font-size="10.5">👤 Conta: visitante já</text>' +
      '<text x="524" y="212" fill="#706C60" class="t" font-size="10.5">segue ao vivo grátis!</text>' +
      svgPin(206, 72, 1) + svgPin(282, 72, 2) + svgPin(396, 72, 3) + svgPin(579, 72, 4) + svgPin(641, 72, 5);
    return criarSvgGuia(680, 270, c);
  }

  function svgCabecalhoMissa() {
    const c =
      '<rect width="680" height="284" fill="#F7F6F2"/>' +
      '<rect x="18" y="14" width="644" height="148" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="34" y="34" fill="#706C60" class="t" font-size="10" font-weight="600">Celebração</text>' +
      '<rect x="34" y="40" width="290" height="32" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="44" y="60" fill="#1A1916" class="s" font-size="14" font-weight="700">Sagrada Família de Jesus…</text>' +
      '<text x="338" y="34" fill="#706C60" class="t" font-size="10" font-weight="600">Horário / Ministério</text>' +
      '<rect x="338" y="40" width="166" height="32" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="348" y="60" fill="#1A1916" class="t" font-size="11.5">Sáb 19h · Min. Música</text>' +
      '<text x="518" y="34" fill="#706C60" class="t" font-size="10" font-weight="600">Data</text>' +
      '<rect x="518" y="40" width="128" height="32" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="528" y="60" fill="#1A1916" class="t" font-size="11.5">26/12/2026</text>' +
      '<line x1="34" y1="86" x2="646" y2="86" stroke="#E2DFD5"/>' +
      '<text x="34" y="104" fill="#706C60" class="t" font-size="10" font-weight="600">Tempo / Solenidade</text>' +
      '<rect x="34" y="110" width="220" height="32" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="44" y="130" fill="#1A1916" class="t" font-size="11.5">Tempo do Natal ▾</text>' +
      '<text x="278" y="104" fill="#706C60" class="t" font-size="10" font-weight="600">Cor litúrgica</text>' +
      '<circle cx="292" cy="126" r="10" fill="#1E6046" stroke="#E2DFD5"/>' +
      '<circle cx="322" cy="126" r="10" fill="#5B3E8C" stroke="#E2DFD5"/>' +
      '<circle cx="350" cy="126" r="11" fill="#D4A82A" stroke="#1A1916" stroke-width="2.2"/>' +
      '<circle cx="378" cy="126" r="10" fill="#A4242A" stroke="#E2DFD5"/>' +
      '<circle cx="406" cy="126" r="10" fill="#B45681" stroke="#E2DFD5"/>' +
      '<text x="426" y="130" fill="#9A7218" class="t" font-size="11.5" font-weight="600">Branco · Natal</text>' +
      '<rect x="18" y="172" width="644" height="44" rx="10" fill="#EEF5F1" stroke="#C4DDD1"/>' +
      '<rect x="18" y="172" width="4" height="44" rx="2" fill="#1E6046"/>' +
      '<text x="34" y="191" fill="#1E6046" class="t" font-size="11.5" font-weight="700">📅 Sagrada Família · Ano B  ·  ✓ Salmo de domingo</text>' +
      '<text x="34" y="206" fill="#4A473F" class="t" font-size="10.5">🌙 Sábado à noite já usa a liturgia de domingo, 27 de dezembro</text>' +
      '<rect x="498" y="182" width="72" height="22" rx="4" fill="#FFFFFF" stroke="#C4DDD1"/>' +
      '<text x="534" y="196.5" text-anchor="middle" fill="#1E6046" class="t" font-size="10" font-weight="600">✓ Com Glória</text>' +
      '<rect x="576" y="182" width="74" height="22" rx="4" fill="#FFFFFF" stroke="#C4DDD1"/>' +
      '<text x="613" y="196.5" text-anchor="middle" fill="#1E6046" class="t" font-size="10" font-weight="600">✓ Com Creio</text>' +
      svgBtn(18, 228, 82, 30, 'Nova missa', false) +
      svgBtn(105, 228, 106, 30, 'Missas anteriores', false) +
      svgBtn(216, 228, 92, 30, 'Duplicar missa', false) +
      svgBtn(313, 228, 102, 30, '+ Adicionar parte', false) +
      svgBtn(420, 228, 86, 30, 'Ocultar fixas', false) +
      svgBtn(560, 228, 102, 30, '🔗 Compartilhar', false) +
      svgPin(504, 40, 1) + svgPin(18, 172, 2) + svgPin(308, 228, 3) + svgPin(560, 228, 4);
    return criarSvgGuia(680, 284, c);
  }

  function svgEscolherMusica() {
    const c =
      '<rect width="680" height="306" fill="#F7F6F2"/>' +
      '<rect x="18" y="14" width="644" height="278" rx="10" fill="#FFFFFF" stroke="#CFCAB9" stroke-width="1.2"/>' +
      '<text x="34" y="40" fill="#1A1916" class="s" font-size="15.5" font-weight="700">Canto de entrada</text>' +
      '<text x="640" y="40" text-anchor="end" fill="#706C60" class="t" font-size="17">×</text>' +
      '<line x1="18" y1="52" x2="662" y2="52" stroke="#E2DFD5"/>' +
      '<rect x="34" y="62" width="440" height="30" rx="6" fill="#FAF9F6" stroke="#CFCAB9"/>' +
      '<text x="46" y="81" fill="#706C60" class="t" font-size="11.5">🔍 Buscar por título, trecho da letra ou tempo litúrgico…</text>' +
      '<rect x="486" y="69" width="15" height="15" rx="3" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="508" y="81" fill="#1A1916" class="t" font-size="11">Mostrar o banco todo</text>' +
      '<rect x="34" y="100" width="84" height="24" rx="6" fill="#EEF5F1" stroke="#1E6046"/>' +
      '<text x="76" y="115.5" text-anchor="middle" fill="#1E6046" class="t" font-size="10.5" font-weight="600">Tempo Comum</text>' +
      '<rect x="124" y="100" width="68" height="24" rx="6" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="158" y="115.5" text-anchor="middle" fill="#4A473F" class="t" font-size="10.5">Quaresma</text>' +
      '<rect x="198" y="100" width="58" height="24" rx="6" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="227" y="115.5" text-anchor="middle" fill="#4A473F" class="t" font-size="10.5">Páscoa</text>' +
      '<rect x="268" y="100" width="76" height="24" rx="6" fill="#EEF5F1" stroke="#1E6046"/>' +
      '<text x="306" y="115.5" text-anchor="middle" fill="#1E6046" class="t" font-size="10.5" font-weight="600">♪ Com cifra</text>' +
      '<rect x="34" y="134" width="296" height="114" rx="8" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<rect x="35" y="135" width="294" height="40" rx="6" fill="#EEF5F1"/>' +
      '<rect x="35" y="135" width="3" height="40" fill="#1E6046"/>' +
      '<text x="46" y="152" fill="#1A1916" class="t" font-size="12" font-weight="600">Alegres Vamos à Casa do Pai</text>' +
      '<text x="46" y="167" fill="#706C60" class="t" font-size="10">6 slides · cifra (G) · ⏱ há 7d</text>' +
      svgBtn(272, 143, 48, 24, 'Usar', false) +
      '<line x1="35" y1="176" x2="329" y2="176" stroke="#E2DFD5"/>' +
      '<text x="46" y="194" fill="#1A1916" class="t" font-size="12" font-weight="600">Eis o Tempo de Conversão</text>' +
      '<text x="46" y="209" fill="#706C60" class="t" font-size="10">5 slides · cifra (Dm)</text>' +
      svgBtn(272, 184, 48, 24, 'Usar', false) +
      '<line x1="35" y1="216" x2="329" y2="216" stroke="#E2DFD5"/>' +
      '<text x="46" y="234" fill="#1A1916" class="t" font-size="12" font-weight="600">Reunidos Aqui</text>' +
      '<text x="46" y="246" fill="#706C60" class="t" font-size="10">4 slides · sem cifra</text>' +
      '<rect x="344" y="134" width="302" height="114" rx="8" fill="#FAF9F6" stroke="#E2DFD5"/>' +
      '<text x="356" y="154" fill="#1A1916" class="t" font-size="12.5" font-weight="700">Alegres Vamos à Casa do Pai</text>' +
      svgBtn(562, 140, 74, 24, 'Usar esta', true) +
      svgBtn(356, 170, 56, 22, 'Slides', true) + svgBtn(418, 170, 72, 22, 'Cifra (G)', false) +
      '<rect x="356" y="198" width="128" height="42" rx="4" fill="#000000"/>' +
      '<text x="420" y="218" text-anchor="middle" fill="#FFFFFF" class="t" font-size="7.5" font-weight="700">ALEGRES VAMOS</text>' +
      '<text x="420" y="229" text-anchor="middle" fill="#FFFFFF" class="t" font-size="7.5" font-weight="700">À CASA DO PAI</text>' +
      '<rect x="494" y="198" width="140" height="42" rx="4" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="502" y="214" fill="#1E6046" class="m" font-size="9" font-weight="700">G    D     Em</text>' +
      '<text x="502" y="228" fill="#1A1916" class="m" font-size="9">Alegres vamos…</text>' +
      svgBtn(34, 258, 110, 24, 'Criar item novo', false) +
      svgBtn(150, 258, 152, 24, 'Digitar só para esta missa', false) +
      svgPin(46, 62, 1) + svgPin(176, 100, 2) + svgPin(454, 170, 3) + svgPin(600, 140, 4);
    return criarSvgGuia(680, 306, c);
  }

  function svgSalmoETom() {
    const c =
      '<rect width="680" height="310" fill="#F7F6F2"/>' +
      '<rect x="18" y="14" width="644" height="282" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="34" y="36" fill="#706C60" class="t" font-size="10.5" font-weight="700">SALMO E ACLAMAÇÃO DO DIA JÁ PREENCHIDOS</text>' +
      '<line x1="34" y1="44" x2="646" y2="44" stroke="#E2DFD5"/>' +
      '<rect x="34" y="54" width="14" height="14" rx="3" fill="#1E6046"/>' +
      '<text x="41" y="64.5" text-anchor="middle" fill="#FFFFFF" class="t" font-size="10" font-weight="700">✓</text>' +
      '<text x="56" y="65" fill="#1A1916" class="t" font-size="10.5" font-weight="700">CANTO DE ENTRADA</text>' +
      '<rect x="582" y="52" width="32" height="18" rx="4" fill="#FAF9F6" stroke="#E2DFD5"/>' +
      '<text x="598" y="64.5" text-anchor="middle" fill="#706C60" class="t" font-size="10" font-weight="600">6 sl</text>' +
      '<circle cx="634" cy="61" r="10" fill="#EEF5F1" stroke="#C4DDD1"/>' +
      '<text x="634" y="65" text-anchor="middle" fill="#1E6046" class="t" font-size="12" font-weight="700">+</text>' +
      '<rect x="56" y="74" width="420" height="32" rx="6" fill="#FAF9F6" stroke="#CFCAB9"/>' +
      '<text x="68" y="94" fill="#1A1916" class="t" font-size="12.5" font-weight="600">Alegres Vamos à Casa do Pai</text>' +
      '<rect x="484" y="74" width="118" height="32" rx="6" fill="#FAF9F6" stroke="#CFCAB9"/>' +
      '<text x="543" y="94" text-anchor="middle" fill="#1E6046" class="m" font-size="12" font-weight="700">−   G ★   +</text>' +
      '<rect x="608" y="74" width="36" height="32" rx="6" fill="#EEF5F1" stroke="#1E6046"/>' +
      '<text x="626" y="94" text-anchor="middle" fill="#1E6046" class="t" font-size="14" font-weight="700">♪</text>' +
      '<line x1="34" y1="116" x2="646" y2="116" stroke="#E2DFD5"/>' +
      '<rect x="34" y="126" width="14" height="14" rx="3" fill="#1E6046"/>' +
      '<text x="41" y="136.5" text-anchor="middle" fill="#FFFFFF" class="t" font-size="10" font-weight="700">✓</text>' +
      '<text x="56" y="137" fill="#1A1916" class="t" font-size="10.5" font-weight="700">SALMO RESPONSORIAL (REFRÃO)</text>' +
      '<rect x="56" y="146" width="450" height="32" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="68" y="166" fill="#1A1916" class="t" font-size="11.5">*O Senhor é o pastor que me conduz; nada me falta!</text>' +
      svgBtn(512, 146, 76, 32, '✨ Formatar', false) +
      svgBtn(594, 146, 50, 32, 'banco', false) +
      '<rect x="56" y="184" width="320" height="26" rx="6" fill="#EEF5F1" stroke="#C4DDD1"/>' +
      '<text x="66" y="201" fill="#1E6046" class="t" font-size="11" font-weight="600">♪ Melodia: Salmo Suave (D) · 📄 Estrofes (só p/ músico)</text>' +
      '<text x="388" y="201" fill="#1E6046" class="t" font-size="11" font-weight="700">✓ Salmo de domingo (automático)</text>' +
      '<line x1="34" y1="220" x2="646" y2="220" stroke="#E2DFD5"/>' +
      '<rect x="34" y="230" width="14" height="14" rx="3" fill="#1E6046"/>' +
      '<text x="41" y="240.5" text-anchor="middle" fill="#FFFFFF" class="t" font-size="10" font-weight="700">✓</text>' +
      '<text x="56" y="241" fill="#1A1916" class="t" font-size="10.5" font-weight="700">ACLAMAÇÃO AO EVANGELHO</text>' +
      '<rect x="56" y="248" width="210" height="24" rx="6" fill="#FAF9F6" stroke="#CFCAB9"/>' +
      '<text x="66" y="264" fill="#1A1916" class="t" font-size="11" font-weight="600">♪ Aleluia padrão (automático)</text>' +
      '<text x="278" y="264" fill="#1E6046" class="t" font-size="10.5" font-weight="600">“Aleluia!” → versículo do dia → repete</text>' +
      svgPin(41, 56, 1) + svgPin(56, 197, 2) + svgPin(484, 74, 3) + svgPin(634, 61, 4);
    return criarSvgGuia(680, 310, c);
  }

  function svgTelaoBaixar() {
    const c =
      '<rect width="680" height="288" fill="#F7F6F2"/>' +
      '<rect x="120" y="12" width="440" height="264" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<rect x="138" y="24" width="404" height="122" rx="6" fill="#000000"/>' +
      '<text x="340" y="68" text-anchor="middle" fill="#FFFFFF" class="t" font-size="16" font-weight="700">ALEGRES VAMOS À CASA DO PAI</text>' +
      '<text x="340" y="92" text-anchor="middle" fill="#FFFFFF" class="t" font-size="16" font-weight="700">E NA ALEGRIA CANTAR SEU LOUVOR!</text>' +
      '<text x="340" y="132" text-anchor="middle" fill="#9CA3AF" class="t" font-size="9.5">Fundo preto puro · letra branca (16:9)</text>' +
      svgBtn(138, 154, 32, 24, '‹', false) +
      '<text x="340" y="170" text-anchor="middle" fill="#706C60" class="t" font-size="11.5">4 de 32 · Entrada</text>' +
      svgBtn(510, 154, 32, 24, '›', false) +
      svgBtn(138, 184, 404, 30, '▶ Modo Palco (Ao vivo + Cifra)', true) +
      svgBtn(138, 220, 198, 24, 'Baixar .pptx · 32 slides', false) +
      svgBtn(344, 220, 198, 24, 'Baixar cifras · Caderno A4', false) +
      svgBtn(138, 248, 198, 22, 'Copiar roteiro / Ensaio', false) +
      svgBtn(344, 248, 198, 22, '🔗 Compartilhar missa', false) +
      svgPin(154, 154, 1) + svgPin(340, 184, 2) + svgPin(237, 220, 3) + svgPin(443, 220, 4);
    return criarSvgGuia(680, 288, c);
  }

  function svgMobileLayout() {
    const c =
      '<rect width="680" height="310" fill="#F7F6F2"/>' +
      '<rect x="74" y="12" width="224" height="286" rx="22" fill="#1A1916"/>' +
      '<rect x="82" y="22" width="208" height="266" rx="15" fill="#F7F6F2"/>' +
      '<rect x="82" y="22" width="208" height="34" rx="15" fill="#FFFFFF"/>' +
      '<rect x="82" y="42" width="208" height="14" fill="#FFFFFF"/>' +
      '<line x1="82" y1="56" x2="290" y2="56" stroke="#E2DFD5"/>' +
      '<circle cx="99" cy="39" r="9" fill="#FBF9E9" stroke="#E2DFD5"/>' +
      '<text x="114" y="42" fill="#1A1916" class="s" font-size="11" font-weight="700">Slides da Missa</text>' +
      '<rect x="192" y="32" width="24" height="13" rx="3" fill="#EEF5F1"/>' +
      '<text x="204" y="41.5" text-anchor="middle" fill="#1E6046" class="t" font-size="7" font-weight="700">' + APP_VERSAO + '</text>' +
      '<text x="278" y="43" text-anchor="end" fill="#1A1916" class="t" font-size="10">🌙 📺 👤</text>' +
      '<rect x="92" y="64" width="188" height="26" rx="6" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<rect x="95" y="67" width="91" height="20" rx="4" fill="#1E6046"/>' +
      '<text x="140" y="80" text-anchor="middle" fill="#FFFFFF" class="t" font-size="9.5" font-weight="700">📋 Roteiro</text>' +
      '<text x="234" y="80" text-anchor="middle" fill="#706C60" class="t" font-size="9.5" font-weight="600">📺 Prévia (32)</text>' +
      '<rect x="92" y="98" width="188" height="44" rx="8" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="102" y="114" fill="#706C60" class="t" font-size="8.5" font-weight="700">1. ENTRADA</text>' +
      '<text x="102" y="131" fill="#1A1916" class="t" font-size="10" font-weight="600">Alegres Vamos · − G +</text>' +
      '<rect x="92" y="148" width="188" height="44" rx="8" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="102" y="164" fill="#706C60" class="t" font-size="8.5" font-weight="700">2. ACLAMAÇÃO</text>' +
      '<text x="102" y="181" fill="#1E6046" class="t" font-size="9.5" font-weight="600">Aleluia auto → estrofe</text>' +
      '<rect x="82" y="216" width="208" height="32" fill="#FFFFFF"/>' +
      '<line x1="82" y1="216" x2="290" y2="216" stroke="#E2DFD5"/>' +
      svgBtn(90, 221, 108, 22, '▶ Modo Palco', true) +
      svgBtn(204, 221, 78, 22, '🎸 Cifras', false) +
      '<rect x="82" y="248" width="208" height="40" rx="0" fill="#FFFFFF"/>' +
      '<line x1="82" y1="248" x2="290" y2="248" stroke="#E2DFD5"/>' +
      '<text x="106" y="274" text-anchor="middle" fill="#1E6046" class="t" font-size="8.5" font-weight="700">Missa</text>' +
      '<text x="148" y="274" text-anchor="middle" fill="#706C60" class="t" font-size="8.5">Banco</text>' +
      '<text x="190" y="274" text-anchor="middle" fill="#706C60" class="t" font-size="8.5">Liturgia</text>' +
      '<text x="232" y="274" text-anchor="middle" fill="#706C60" class="t" font-size="8.5">Ajustes</text>' +
      '<text x="272" y="274" text-anchor="middle" fill="#706C60" class="t" font-size="8.5">Ajuda</text>' +
      '<rect x="380" y="12" width="224" height="286" rx="22" fill="#1A1916"/>' +
      '<rect x="388" y="22" width="208" height="266" rx="15" fill="#141412"/>' +
      '<rect x="398" y="34" width="112" height="20" rx="4" fill="#182C23" stroke="#285240"/>' +
      '<text x="454" y="47.5" text-anchor="middle" fill="#47A880" class="t" font-size="8.5" font-weight="700">● SEGUINDO · MATRIZ</text>' +
      '<rect x="520" y="34" width="66" height="20" rx="4" fill="#24231E" stroke="#434036"/>' +
      '<text x="553" y="47.5" text-anchor="middle" fill="#F2EFE9" class="t" font-size="8.5">Só cifra ✓</text>' +
      '<text x="400" y="76" fill="#47A880" class="t" font-size="8.5" font-weight="700">ENTRADA · CAPO 2 (F)</text>' +
      '<text x="400" y="93" fill="#F2EFE9" class="s" font-size="12.5" font-weight="700">Alegres Vamos à Casa…</text>' +
      '<rect x="398" y="106" width="188" height="122" rx="8" fill="#1D1C19" stroke="#2E2C26"/>' +
      '<text x="410" y="126" fill="#47A880" class="m" font-size="10.5" font-weight="700">G          C       D</text>' +
      '<text x="410" y="142" fill="#F2EFE9" class="m" font-size="10.5">Alegres vamos à casa</text>' +
      '<text x="410" y="158" fill="#47A880" class="m" font-size="10.5" font-weight="700">Em         C       G</text>' +
      '<text x="410" y="174" fill="#F2EFE9" class="m" font-size="10.5">E na alegria cantar!</text>' +
      '<text x="410" y="206" fill="#989386" class="t" font-size="9">Quebra inteligente sem corte</text>' +
      '<text x="410" y="218" fill="#989386" class="t" font-size="9">lateral mesmo em A+</text>' +
      '<rect x="398" y="240" width="188" height="36" rx="6" fill="#000000" stroke="#2E2C26"/>' +
      '<text x="492" y="262" text-anchor="middle" fill="#FFFFFF" class="t" font-size="9" font-weight="700">Slide 4/32 · Telão ✓</text>' +
      svgPin(186, 64, 1) + svgPin(186, 268, 2) + svgPin(492, 106, 3);
    return criarSvgGuia(680, 310, c);
  }

  function svgAjustesAbas() {
    const c =
      '<rect width="680" height="270" fill="#F7F6F2"/>' +
      '<rect x="18" y="16" width="182" height="236" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<rect x="26" y="26" width="166" height="32" rx="6" fill="#EEF5F1"/>' +
      '<text x="38" y="46" fill="#1E6046" class="t" font-size="11.5" font-weight="700">⛪ Paróquia</text>' +
      '<text x="38" y="80" fill="#4A473F" class="t" font-size="11.5">🎨 Slides</text>' +
      '<text x="38" y="114" fill="#4A473F" class="t" font-size="11.5">📋 Roteiro</text>' +
      '<text x="38" y="148" fill="#4A473F" class="t" font-size="11.5">📺 Telão e Salas</text>' +
      '<text x="38" y="182" fill="#4A473F" class="t" font-size="11.5">👥 Usuários</text>' +
      '<rect x="164" y="169" width="20" height="17" rx="4" fill="#1E6046"/>' +
      '<text x="174" y="181" text-anchor="middle" fill="#FFFFFF" class="t" font-size="9.5" font-weight="700">2</text>' +
      '<text x="38" y="216" fill="#4A473F" class="t" font-size="11.5">💾 Backup &amp; Lixeira</text>' +
      '<rect x="216" y="16" width="446" height="236" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="234" y="44" fill="#1A1916" class="s" font-size="15.5" font-weight="700">Identidade da Paróquia &amp; Salas</text>' +
      '<text x="234" y="62" fill="#706C60" class="t" font-size="11">Troque nome, brasão, salas de telão e aprove novos músicos em 1 clique.</text>' +
      '<line x1="234" y1="74" x2="644" y2="74" stroke="#E2DFD5"/>' +
      '<circle cx="262" cy="108" r="22" fill="#FBF9E9" stroke="#E2DFD5"/>' +
      '<text x="262" y="114" text-anchor="middle" fill="#9A7218" class="s" font-size="16" font-weight="700">✝</text>' +
      '<text x="296" y="102" fill="#1A1916" class="t" font-size="12" font-weight="600">Paróquia Sagrados Corações de Jesus e Maria</text>' +
      svgBtn(296, 110, 96, 24, 'Trocar brasão', false) +
      '<rect x="234" y="150" width="410" height="36" rx="6" fill="#FAF9F6" stroke="#E2DFD5"/>' +
      '<text x="246" y="172" fill="#1A1916" class="t" font-size="11.5" font-weight="600">Igreja Matriz · #telao/matriz</text>' +
      '<rect x="448" y="158" width="110" height="20" rx="4" fill="#EEF5F1"/>' +
      '<text x="503" y="171.5" text-anchor="middle" fill="#1E6046" class="t" font-size="9.5" font-weight="700">● Pronto · Cód. 4821</text>' +
      svgBtn(566, 156, 70, 24, 'Copiar', false) +
      svgBtn(530, 206, 114, 30, 'Salvar alterações', true) +
      svgPin(174, 178, 1) + svgPin(200, 144, 2) + svgPin(174, 212, 3);
    return criarSvgGuia(680, 270, c);
  }

  function svgBanco() {
    const c =
      '<rect width="680" height="296" fill="#F7F6F2"/>' +
      '<rect x="18" y="12" width="644" height="42" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<rect x="26" y="18" width="76" height="30" rx="6" fill="#EEF5F1"/>' +
      '<text x="64" y="37" text-anchor="middle" fill="#1E6046" class="t" font-size="11" font-weight="700">🎵 Músicas</text>' +
      '<text x="136" y="37" text-anchor="middle" fill="#706C60" class="t" font-size="11">🎶 Melodias</text>' +
      '<text x="202" y="37" text-anchor="middle" fill="#706C60" class="t" font-size="11">📜 Fixas</text>' +
      '<rect x="236" y="19" width="184" height="28" rx="6" fill="#FAF9F6" stroke="#CFCAB9"/>' +
      '<text x="246" y="37" fill="#706C60" class="t" font-size="10.5">🔍 Buscar título, letra, tom…</text>' +
      '<rect x="426" y="19" width="112" height="28" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="436" y="37" fill="#4A473F" class="t" font-size="10.5">Tempo Comum ▾</text>' +
      svgBtn(546, 19, 108, 28, '+ Nova música', true) +
      '<rect x="18" y="64" width="218" height="220" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="30" y="86" fill="#1A1916" class="t" font-size="11" font-weight="700">Músicas cadastradas</text>' +
      '<line x1="18" y1="95" x2="236" y2="95" stroke="#E2DFD5"/>' +
      '<rect x="19" y="96" width="216" height="44" fill="#EEF5F1"/>' +
      '<rect x="19" y="96" width="3" height="44" fill="#1E6046"/>' +
      '<text x="29" y="114" fill="#1A1916" class="t" font-size="11" font-weight="600">Alegres Vamos à Casa</text>' +
      '<text x="29" y="129" fill="#706C60" class="t" font-size="9.5">Entrada · Tom G · ★ Oficial</text>' +
      '<line x1="19" y1="140" x2="235" y2="140" stroke="#E2DFD5"/>' +
      '<text x="29" y="159" fill="#1A1916" class="t" font-size="11" font-weight="600">Senhor, Tende Piedade</text>' +
      '<text x="29" y="174" fill="#706C60" class="t" font-size="9.5">Ato Penitencial · Tom Am</text>' +
      '<rect x="248" y="64" width="414" height="220" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<rect x="258" y="73" width="182" height="26" rx="6" fill="#FAF9F6" stroke="#CFCAB9"/>' +
      '<text x="266" y="90" fill="#1A1916" class="s" font-size="12.5" font-weight="700">Alegres Vamos à Casa</text>' +
      '<rect x="446" y="73" width="84" height="26" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="454" y="90" fill="#4A473F" class="t" font-size="10">Entrada ▾</text>' +
      svgBtn(536, 73, 52, 26, '★ Of.', false) +
      svgBtn(594, 73, 58, 26, 'Salvar', true) +
      '<rect x="258" y="106" width="118" height="24" rx="6" fill="#FAF9F6" stroke="#E2DFD5"/>' +
      '<rect x="261" y="109" width="54" height="18" rx="4" fill="#FFFFFF"/>' +
      '<text x="288" y="121" text-anchor="middle" fill="#1E6046" class="t" font-size="9.5" font-weight="700">Slides</text>' +
      '<text x="345" y="121" text-anchor="middle" fill="#706C60" class="t" font-size="9.5">Cifra G</text>' +
      svgBtn(382, 106, 66, 24, '✨ Limpar', false) +
      svgBtn(454, 106, 86, 24, '→ Extrair letra', false) +
      '<rect x="258" y="135" width="394" height="22" rx="5" fill="#FAF9F6" stroke="#E2DFD5"/>' +
      '<text x="266" y="149.5" fill="#706C60" class="t" font-size="9.5" font-weight="600">🏷️ Tempos, obs. e link · Tempo Comum · Editar ▾</text>' +
      '<rect x="258" y="163" width="194" height="110" rx="6" fill="#FFFFFF" stroke="#CFCAB9"/>' +
      '<text x="268" y="182" fill="#1E6046" class="m" font-size="9.5" font-weight="700">G      D     Em</text>' +
      '<text x="268" y="196" fill="#1A1916" class="m" font-size="9.5">Alegres vamos à casa</text>' +
      '<text x="268" y="212" fill="#1E6046" class="m" font-size="9.5" font-weight="700">C      D     G</text>' +
      '<text x="268" y="226" fill="#1A1916" class="m" font-size="9.5">Cantar seu louvor!</text>' +
      '<rect x="462" y="163" width="190" height="110" rx="6" fill="#000000"/>' +
      '<text x="557" y="212" text-anchor="middle" fill="#FFFFFF" class="t" font-size="9.5" font-weight="700">ALEGRES VAMOS</text>' +
      '<text x="557" y="227" text-anchor="middle" fill="#FFFFFF" class="t" font-size="9.5" font-weight="700">À CASA DO PAI!</text>' +
      svgPin(600, 19, 1) + svgPin(623, 73, 2) + svgPin(317, 106, 3) + svgPin(455, 135, 4);
    return criarSvgGuia(680, 296, c);
  }

  function svgModoPalco() {
    const c =
      '<rect width="680" height="296" fill="#F7F6F2"/>' +
      '<rect x="0" y="0" width="680" height="3" fill="#1E6046"/>' +
      '<rect x="0" y="3" width="680" height="44" fill="#FFFFFF"/>' +
      '<line x1="0" y1="47" x2="680" y2="47" stroke="#E2DFD5"/>' +
      svgBtn(12, 12, 54, 24, '← Sair', false) +
      '<text x="74" y="28" fill="#1A1916" class="s" font-size="13" font-weight="700">16º Dom. Comum</text>' +
      '<rect x="184" y="14" width="76" height="20" rx="4" fill="#EEF5F1" stroke="#C4DDD1"/>' +
      '<text x="222" y="27.5" text-anchor="middle" fill="#1E6046" class="t" font-size="9" font-weight="700">● Matriz</text>' +
      svgBtn(272, 12, 76, 24, '📋 Roteiro', false) +
      svgBtn(354, 12, 92, 24, 'Transmitir', true) +
      svgBtn(452, 12, 82, 24, 'Seguir vivo', false) +
      svgBtn(540, 12, 52, 24, 'HDMI', false) +
      svgBtn(598, 12, 28, 24, '🌙', false) +
      '<rect x="14" y="58" width="406" height="226" rx="10" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="26" y="76" fill="#1E6046" class="t" font-size="8.5" font-weight="700">ENTRADA · Alegres Vamos à Casa</text>' +
      svgBtn(26, 82, 66, 20, '− G +', false) +
      svgBtn(96, 82, 42, 20, 'C2', false) +
      svgBtn(142, 82, 48, 20, 'A− A+', false) +
      svgBtn(194, 82, 54, 20, 'Só cifra', false) +
      svgBtn(252, 82, 40, 20, '2 col', false) +
      svgBtn(296, 82, 62, 20, '▶ 2x', false) +
      svgBtn(362, 82, 24, 20, '✎', false) +
      svgBtn(390, 82, 22, 20, '↑', false) +
      '<line x1="14" y1="108" x2="420" y2="108" stroke="#E2DFD5"/>' +
      '<rect x="26" y="118" width="382" height="76" rx="6" fill="#EEF5F1"/>' +
      '<rect x="26" y="118" width="3.5" height="76" fill="#1E6046"/>' +
      '<text x="38" y="138" fill="#1E6046" class="m" font-size="11.5" font-weight="700">G         D         Em</text>' +
      '<text x="38" y="154" fill="#1A1916" class="m" font-size="11.5">Alegres vamos à casa do Pai</text>' +
      '<text x="38" y="171" fill="#1E6046" class="m" font-size="11.5" font-weight="700">C         D         G</text>' +
      '<text x="38" y="186" fill="#1A1916" class="m" font-size="11.5">E na alegria cantar seu louvor!</text>' +
      '<text x="38" y="218" fill="#706C60" class="m" font-size="11">Em        Bm        C</text>' +
      '<text x="38" y="234" fill="#4A473F" class="m" font-size="11">Em sua casa somos felizes…</text>' +
      '<rect x="432" y="58" width="234" height="176" rx="10" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="444" y="75" fill="#A52A2A" class="t" font-size="9.5" font-weight="700">● NO AR</text>' +
      '<text x="654" y="75" text-anchor="end" fill="#1E6046" class="t" font-size="9.5" font-weight="700">4/32 · Telão ✓</text>' +
      '<rect x="444" y="80" width="210" height="56" rx="6" fill="#000000"/>' +
      '<text x="549" y="105" text-anchor="middle" fill="#FFFFFF" class="t" font-size="10.5" font-weight="700">ALEGRES VAMOS À CASA DO PAI</text>' +
      '<text x="549" y="120" text-anchor="middle" fill="#FFFFFF" class="t" font-size="10.5" font-weight="700">CANTAR SEU LOUVOR!</text>' +
      svgBtn(444, 140, 96, 21, '‹ Anterior', false) +
      svgBtn(546, 140, 108, 21, 'Próximo ›', true) +
      svgBtn(444, 165, 66, 19, '⏮ Início', false) +
      svgBtn(516, 165, 66, 19, 'Refrão', false) +
      svgBtn(588, 165, 66, 19, 'Estrofe ›', false) +
      svgBtn(444, 187, 102, 19, 'Espera (W)', false) +
      svgBtn(552, 187, 102, 19, 'Tela preta (B)', false) +
      svgBtn(444, 210, 102, 19, 'Aviso', false) +
      svgBtn(552, 210, 102, 19, 'Pedal (M)', false) +
      '<rect x="432" y="242" width="234" height="42" rx="10" fill="#FFFFFF" stroke="#E2DFD5"/>' +
      '<text x="444" y="259" fill="#706C60" class="t" font-size="9" font-weight="700">PRÓXIMO SLIDE</text>' +
      '<text x="444" y="274" fill="#1A1916" class="t" font-size="10">Em sua casa somos felizes…</text>' +
      svgPin(446, 12, 1) + svgPin(444, 187, 2) + svgPin(534, 12, 3) + svgPin(588, 165, 4);
    return criarSvgGuia(680, 296, c);
  }

  function svgImportarEPin() {
    const c =
      '<rect width="680" height="270" fill="#F7F6F2"/>' +
      '<rect x="18" y="16" width="316" height="238" rx="10" fill="#FFFFFF" stroke="#CFCAB9" stroke-width="1.4" stroke-dasharray="6 4"/>' +
      '<text x="176" y="64" text-anchor="middle" fill="#1E6046" class="t" font-size="24">📥</text>' +
      '<text x="176" y="96" text-anchor="middle" fill="#1A1916" class="s" font-size="15.5" font-weight="700">Importar .pptx antigos</text>' +
      '<text x="176" y="118" text-anchor="middle" fill="#706C60" class="t" font-size="11">Arraste arquivos do PowerPoint</text>' +
      '<text x="176" y="134" text-anchor="middle" fill="#706C60" class="t" font-size="11">ou Google Slides — sem duplicatas.</text>' +
      svgBtn(90, 156, 172, 32, 'Escolher arquivos .pptx', true) +
      '<text x="176" y="218" text-anchor="middle" fill="#1E6046" class="t" font-size="10.5" font-weight="600">✓ Reconhece refrão e falas do padre</text>' +
      '<rect x="352" y="16" width="310" height="238" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.2"/>' +
      '<text x="370" y="44" fill="#1A1916" class="s" font-size="15" font-weight="700">🔗 Compartilhar &amp; Contas</text>' +
      '<line x1="370" y1="54" x2="644" y2="54" stroke="#E2DFD5"/>' +
      '<rect x="370" y="68" width="274" height="58" rx="8" fill="#EEF5F1" stroke="#C4DDD1"/>' +
      '<text x="382" y="88" fill="#1E6046" class="t" font-size="11.5" font-weight="700">Link único por missa (#missa/…)</text>' +
      '<text x="382" y="106" fill="#4A473F" class="t" font-size="10.5">Qualquer músico segue ao vivo sem cadastro!</text>' +
      '<rect x="370" y="140" width="274" height="92" rx="8" fill="#FAF9F6" stroke="#E2DFD5"/>' +
      '<text x="382" y="162" fill="#1A1916" class="t" font-size="11.5" font-weight="700">Gestão de Usuários (Admin)</text>' +
      '<text x="382" y="182" fill="#706C60" class="t" font-size="10.5">• Visitante: vê, baixa e segue ao vivo</text>' +
      '<text x="382" y="198" fill="#706C60" class="t" font-size="10.5">• Músico: cria missas e projeta em sala livre</text>' +
      '<text x="382" y="214" fill="#706C60" class="t" font-size="10.5">• Coord./Admin: ★ Oficiais e Ajustes</text>' +
      svgPin(176, 156, 1) + svgPin(506, 68, 2) + svgPin(506, 140, 3);
    return criarSvgGuia(680, 270, c);
  }

  function abrirZoomImagem(titulo, svgEl) {
    abrirJanela(titulo, h('div', { class: 'guia-zoom-box' }, svgEl.cloneNode(true)), { extra: true });
  }

  /* ── Tour guiado interativo (destaca os botões reais na tela passo a passo) ── */
  let tourAtivo = null;
  function marcarBoasVindasVisto() {
    gravarLocal('boasVindasVisto', 1);
  }

  function abrirBoasVindasPrimeiroAcesso(forcar) {
    if (!forcar && lerLocal('boasVindasVisto', 0)) return false;
    if (remotoAtivo || palcoAtivo || tourAtivo || janelaAtual) return false;
    const pq = paroquia();
    const appNm = pq.appNome || PAROQUIA_PADRAO.appNome;
    const parNm = pq.nome || PAROQUIA_PADRAO.nome;
    const parSub = pq.subtitulo || '';
    const brasaoSrc = brasaoAtualSrc();
    const ehMob = document.body.classList.contains('modo-mobile');

    const fecharESalvar = function () {
      marcarBoasVindasVisto();
      fecharJanela();
    };

    const box = h('div', { class: 'bv-box' },
      h('div', { class: 'bv-topo' },
        brasaoSrc ? h('img', { class: 'bv-brasao', src: brasaoSrc, alt: 'Brasão — ' + parNm }) : null,
        h('div', { class: 'bv-tit' },
          h('span', { class: 'bv-pill' }, 'Primeiro acesso · ' + APP_VERSAO),
          h('h3', null, 'Bem-vindo(a) ao ' + appNm + '!'),
          h('p', { class: 'bv-par' }, parNm + (parSub ? (' · ' + parSub) : '')))),
      h('p', { class: 'bv-intro' }, 'Aqui os ministérios de música montam as celebrações, acessam o banco de cifras transpostas e projetam os slides ao vivo — direto do computador, tablet ou celular.'),
      h('div', { class: 'bv-destaques' },
        h('div', { class: 'bv-item' },
          h('strong', null, '🎼 Escolha a data e pronto'),
          h('span', null, 'Celebração, cor, Glória, Creio e Salmo do dia entram sozinhos. Sábado à noite já usa o domingo.')),
        h('div', { class: 'bv-item' },
          h('strong', null, '🎸 Cifras & Capotraste'),
          h('span', null, 'Transposição instantânea, Capo individual, PDF, Word e versão Só letra.')),
        h('div', { class: 'bv-item' },
          h('strong', null, '📺 Modo Palco & Telão'),
          h('span', null, 'Projeção sem fio (multi-salas), cabo HDMI sem internet e + Canto extra no ar.'))),
      h('div', { class: 'bv-acoes' },
        h('button', { class: 'bt primario bv-bt-main', type: 'button', 'data-foco': true, onclick: function () {
          marcarBoasVindasVisto();
          fecharJanela();
          setTimeout(function () { iniciarTourGuiado('completo'); }, 60);
        } }, '▶ Fazer Tour Guiado agora (2 min)'),
        h('div', { class: 'bv-acoes-sec' },
          h('button', { class: 'bt', type: 'button', onclick: function () {
            marcarBoasVindasVisto();
            fecharJanela();
            setTimeout(function () { iniciarTourGuiado('palco'); }, 60);
          } }, '🎬 Só Modo Palco & Telão'),
          h('button', { class: 'bt quieto', type: 'button', onclick: fecharESalvar }, 'Já sei usar · Ir ao app'))),
      h('p', { class: 'bv-rodape' }, ehMob
        ? '💡 Dica: você pode repetir o tour ou buscar qualquer dúvida depois na aba ❓ Ajuda no rodapé.'
        : '💡 Dica: você pode repetir o tour ou buscar qualquer dúvida depois na aba Como usar.'));

    abrirJanela('Bem-vindo(a)!', box, {
      aoFechar: marcarBoasVindasVisto
    });
    return true;
  }

  function iniciarTourGuiado(modoTour) {
    marcarBoasVindasVisto();
    const soPalco = modoTour === 'palco';
    if (cadernoAtivo) cadernoAtivo.fechar(true);
    if (tourAtivo) tourAtivo.fechar();
    if (palcoAtivo) palcoAtivo.fechar(true);
    if (remotoAtivo) remotoAtivo.fechar(true);
    fecharJanela(true);

    const ehMob = document.body.classList.contains('modo-mobile');
    const selNav = ehMob ? '#nav-mobile' : '#abas';
    const appNm = paroquia().appNome || PAROQUIA_PADRAO.appNome;
    let abriuPalcoNoTour = false;

    const passosMontar = [
      {
        aba: 'montar', sel: null, secao: 'Início',
        titulo: 'Bem-vindo ao ' + appNm + ' (' + APP_VERSAO + ')!',
        texto: 'Este tour interativo mostra na prática tudo o que você precisa para montar missas, gerar o Caderno de Cifras e operar o Modo Palco + Telão (por cabo HDMI ou sem fio) sem depender de ninguém.',
        itens: [
          'Funciona no computador, tablet, celular e TV Box.',
          'Mesmo sem login (guia anônima), todo o banco abre para consulta e download.'
        ],
        dica: 'Avance com Próximo / Voltar ou com as setas ← → do teclado. Esc sai a qualquer hora.'
      },
      {
        aba: 'montar', sel: '#topo-dir', secao: 'Cabeçalho',
        titulo: '1. Busca (Ctrl+K), Tema, 📺 Telão e Conta',
        texto: 'No canto superior direito ficam os comandos rápidos do dia a dia:',
        itens: [
          '🔍 (Ctrl+K): busca qualquer música, melodia ou missa de qualquer aba.',
          '☀️ / 🌙: alterna entre Modo Claro e Modo Escuro.',
          '📺 Telão: transforma o PC, TV Box ou 2º celular na tela do projetor (por sala).',
          '👤 Conta: login Google ou e-mail/senha. Contas novas precisam ser aprovadas 1 vez por um Admin.'
        ],
        dica: 'A pílula "' + APP_VERSAO + '" ao lado do título mostra a versão carregada — útil para saber se o navegador atualizou.'
      },
      {
        aba: 'montar', sel: selNav, secao: 'Navegação',
        titulo: '2. As áreas do aplicativo',
        texto: 'Cada aba tem um papel claro (no celular este menu fica fixo no rodapé):',
        itens: [
          '🎼 Montar missa: monta o roteiro, ajusta tons, baixa .pptx/cifras e abre o Modo Palco.',
          '📚 Banco: Músicas, Melodias (Salmo/Aclamação) e Partes Fixas.',
          '📥 Importar: lê .pptx antigos sem redigitar.',
          '📖 Liturgia: guia rápido de textos imutáveis (Santo, Cordeiro, Glória) e regras por tempo.'
        ],
        dica: 'A aba ⚙️ Ajustes aparece apenas para Coordenadores e Administradores.'
      },
      {
        aba: 'montar', sel: '.cab-missa', secao: 'Montar Missa',
        titulo: '3. Horário e Data: o app preenche o resto',
        texto: 'Escreva o Horário / Ministério (ex.: Sáb 19h · Min. Luz) e escolha a Data. O app descobre a celebração sozinho.',
        itens: [
          'Com o título vazio, ele preenche o título (vira o 1º slide), o tempo, a cor, o Glória e o Creio.',
          'Se você digitou um título, ele não mexe em nada: só oferece o botão "Ajustar".',
          'O Banco também já abre filtrado para o tempo da missa.'
        ],
        dica: 'A missa salva sozinha na nuvem após 1 segundo e fica vinculada à sua conta.'
      },
      {
        aba: 'montar', sel: '#guia-lit-box', secao: 'Montar Missa',
        titulo: '4. A liturgia certa e o Salmo do dia automático',
        texto: 'Este cartão mostra a celebração, o Ano (A, B ou C), a cor e se tem Glória, Creio e Aleluia.',
        itens: [
          '🌙 Sábado à noite já usa a liturgia de DOMINGO, inclusive o Salmo. Vale a partir das 16h ou sem horário escrito. O botão ao lado troca para a de sábado.',
          'O Salmo entra sozinho: o refrão vai ao telão, as estrofes ficam só para o músico, e a Aclamação do dia também é preenchida.',
          'Se você editar o Salmo, ele não é mais trocado. Se a data mudar, o app avisa que o Salmo é de outro dia.',
          'Sem internet? Toque em 📖 Salmo do dia para tentar de novo ou colar o texto.'
        ],
        dica: 'Em vigílias e quando duas festas se encontram, o app avisa para confirmar com o padre.'
      },
      {
        aba: 'montar', sel: '.montar-destaque', secao: 'Montar Missa',
        titulo: '5. Montar automático e Pronto para a missa?',
        texto: 'Dois botões que poupam trabalho e evitam surpresa no altar:',
        itens: [
          '✨ Montar automático: sugere músicas do banco só para as partes vazias, pelo tempo litúrgico, por terem cifra e por não terem sido tocadas há pouco. Você troca ou aceita antes de aplicar.',
          '✅ Pronto para a missa?: mostra o que falta resolver (parte vazia, Salmo de outro dia, slide com texto demais, Aleluia na Quaresma, música sem cifra) com um botão para corrigir cada item.'
        ],
        dica: 'Use o "Pronto para a missa?" no fim da montagem e de novo quando chegar à igreja.'
      },
      {
        aba: 'montar', sel: '.montar-acoes', secao: 'Montar Missa',
        titulo: '6. Ações rápidas, Duplicar e + Adicionar parte',
        texto: 'Cada missa pertence a quem criou — mas você pode compartilhar o link único dela com toda a equipe:',
        itens: [
          'Use 🔗 Compartilhar (abaixo da prévia à direita) para gerar o link único desta missa (#missa/...) e o link direto p/ a banda seguir ao vivo sem cadastro!',
          '+ Adicionar parte: insere músicas adicionais ou partes fixas em qualquer posição do roteiro (com ↑ ↓ ✎ × só nesta missa).',
          'Missas anteriores, Duplicar missa e Ocultar fixas (salvo na sua conta).'
        ]
      },
      {
        aba: 'montar', sel: '#roteiro', secao: 'Montar Missa',
        titulo: '7. Escolher cantos, Salmo e Avisos com Imagem',
        texto: 'Desmarque a caixinha à esquerda de qualquer parte para pulá-la na celebração.',
        itens: [
          'Nas músicas: clique em Escolher… (vê selo ⏱ de uso recente), ajuste o tom (− / +) ou clique em ♪ para editar a cifra.',
          'O Salmo e a Aclamação do dia já vêm preenchidos. Escolha só a ♪ Melodia base; as estrofes aparecem no palco e não vão ao telão.',
          'Precisa de mais uma música ou oração no meio da missa? Clique no "+" à direita de qualquer linha para escolher Música ou Parte fixa naquela posição.',
          'Em Avisos paroquiais: insira 🖼️ Imagens 16:9 (vão pro Telão e .pptx) ou clique em 📢 Puxar da semana.'
        ]
      },
      {
        aba: 'montar', sel: '.telao-acoes', secao: 'Exportar & Palco',
        titulo: '8. Modo Palco, .pptx, Caderno de Cifras e WhatsApp',
        texto: 'Depois de conferir a prévia 16:9, escolha como levar a missa para o altar:',
        itens: [
          'Modo Palco: painel ao vivo (vamos abrir ele agora no próximo passo!).',
          'Baixar .pptx: apresentação pronta para PowerPoint ou Google Slides.',
          'Baixar cifras: novo Caderno com Índice, Capotraste, Observações, modo 🎤 Só letra (cantores), PDF, Word (.docx) e .html offline.',
          'Copiar roteiro (enxuto p/ padre/liturgia) vs Resumo p/ ensaio (tons, obs, YouTube e já vai com o link único da missa no WhatsApp!).'
        ]
      }
    ];

    const passosPalco = [
      {
        modo: 'palco', sel: '.palco-topo', secao: 'Modo Palco & Telão',
        titulo: (soPalco ? '1. ' : '9. ') + 'Bem-vindo ao Modo Palco (aberto ao vivo!)',
        texto: 'Abrimos o Modo Palco para você ver cada controle na prática. Ele SEMPRE inicia em "Local · Ensaio" — nada vai para o projetor até você conectar.',
        itens: [
          'À esquerda (ampla): cifra transposta da música atual com barra compacta de 1 linha. A estrofe do slide no ar acende sozinha.',
          'Creio, Oração Eucarística e outras partes fixas também acendem trecho por trecho. No slide preto, aparece marcado o que vem a seguir.',
          'À direita: prévia 16:9 fiel ao projetor, controles ao vivo (Espera, Preta, Aviso, Pedal) e Próximo slide.',
          'No topo: clique em "📋 Roteiro" (atalho L) sempre que quiser abrir/ocultar a lista de músicas ou "+ Canto extra".'
        ],
        dica: 'No modo ensaio você pode testar todos os botões à vontade sem afetar nenhum projetor.'
      },
      {
        modo: 'palco', sel: '#p-bt-tx', secao: 'Projeção Sem Fio',
        titulo: (soPalco ? '2. ' : '10. ') + 'Transmitir Telão (sem fio — PC, TV Box ou 2º celular)',
        texto: 'Ideal quando o projetor está ligado em outro computador, TV Box ou 2º celular na igreja:',
        itens: [
          'No aparelho do projetor: abra o link da sala (ex.: #telao/matriz) ou clique em 📺 Telão no topo e ative Tela cheia (F). Links digitados errado abrem o seletor automaticamente.',
          'Aqui no Modo Palco: clique em "Transmitir Telão" — o painel detecta em tempo real (🟢 Projetor ligado) e pede o código de 4 dígitos exibido na tela do projetor.',
          'Cada slide enviado confirma com "· Telão ✓". Se o Wi-Fi oscilar, o app reconecta sozinho!'
        ],
        dica: 'Se outra pessoa já estiver no ar, só um Administrador pode assumir (evita derrubar a missa por engano).'
      },
      {
        modo: 'palco', sel: ehMob ? '.palco-topo' : '#p-bt-telao', secao: 'Projeção por Cabo',
        titulo: (soPalco ? '3. ' : '11. ') + 'HDMI (Tela 2 — cabo direto no notebook, sem internet)',
        texto: ehMob
          ? 'No computador/notebook ligado por cabo HDMI ao projetor aparece o botão "HDMI" no topo — funciona 100% sem internet!'
          : 'Se o projetor está ligado por cabo HDMI direto neste notebook, você nem precisa de internet:',
        itens: [
          '1) No Windows aperte Win + P e escolha "Estender" (não Duplicar).',
          '2) Clique em "HDMI": abre uma janela limpa só com o slide.',
          '3) Arraste essa janela para a tela do projetor e clique em "Tela cheia" (ou dê 2 cliques).'
        ],
        dica: 'Na tela do notebook você continua vendo sua cifra e o próximo slide; na parede só aparece o slide 16:9 limpo!'
      },
      {
        modo: 'palco', sel: '#p-bt-seguir', secao: 'Para a Banda',
        titulo: (soPalco ? '4. ' : '12. ') + 'Seguir ao vivo + Só cifra (C) para o resto da banda',
        texto: 'Os outros músicos (violão, teclado, baixo, cantores) não precisam passar slide nenhum:',
        itens: [
          'Funciona MESMO SEM CADASTRO: basta abrir o link compartilhado da missa (#missa/.../seguir) ou clicar em "Seguir ao vivo".',
          'Ativem "Só cifra" (atalho C) para tela cheia — no celular as linhas longas quebram automaticamente sem cortar a letra nem desalinhar acordes!',
          'Cada músico escolhe seu próprio Capotraste (Capo 1–7) sem mudar o tom da missa dos outros.'
        ],
        dica: 'Conforme o operador avança os slides, a cifra e a estrofe destacada mudam juntas no aparelho de toda a banda.'
      },
      {
        modo: 'palco', sel: '.palco-musica-bts', secao: 'Controles ao Vivo',
        titulo: (soPalco ? '5. ' : '13. ') + 'Início da música (I), Refrão (F) e Estrofe (E)',
        texto: 'Para quando o canto não segue a ordem dos slides:',
        itens: [
          '⏮ Início (I): volta ao começo da música atual, no telão e na cifra.',
          'Refrão (F): vai para o refrão, mesmo que ele apareça só uma vez na letra.',
          'Estrofe › (E): vai para a próxima estrofe que ainda não foi cantada, sem repetir a anterior.'
        ],
        dica: 'Refrão e Estrofe só acendem quando a música tem o refrão marcado em negrito (com * no Banco).'
      },
      {
        modo: 'palco', sel: '#p-bt-espera', secao: 'Controles ao Vivo',
        titulo: (soPalco ? '6. ' : '14. ') + 'Espera (W), Aviso, Tela preta (B) e Modo Pedal (M)',
        texto: 'Quatro botões essenciais para uma projeção limpa e profissional:',
        itens: [
          'Espera (W): mostra o brasão da paróquia antes e depois da missa.',
          'Aviso: exibe uma faixa discreta no rodapé do telão (ex.: placa de carro) sem sair do slide.',
          'Tela preta (B ou .): apaga o telão nas leituras/homilia sem perder onde você está.',
          'Modo Pedal (M, no PC): permite usar pedal USB ou mouse no pé (clique esq. avança, dir. volta, meio tela preta).'
        ]
      },
      {
        modo: 'palco', sel: '.palco-cifra-cab', secao: 'Cifra no Palco',
        titulo: (soPalco ? '7. ' : '15. ') + 'Barra Compacta da Cifra: Tom, Capo, Só cifra e Rolar',
        texto: 'Tudo numa barra enxuta para deixar o máximo de espaço para os acordes:',
        itens: [
          'Tom (− / +), Capo (C1–C7, só no seu aparelho), A−/A+, Só cifra (C) e 2 col.',
          '▶ (atalho R): auto-rolagem suave (1x a 5x), 🎧 áudio de referência, ✎ editar cifra e ↑ topo.'
        ],
        dica: 'Se a cifra for longa e você usar seta → ou pedal no último slide do canto, o app rola o resto da cifra antes de pular de música!'
      },
      {
        modo: 'palco', sel: '#p-bt-rot-mob', secao: 'Roteiro & Emergência',
        titulo: (soPalco ? '8. ' : '16. ') + '📋 Roteiro (ocultável), ♪ Só músicas e + Canto extra!',
        texto: 'O Roteiro fica oculto por padrão para dar largura total à cifra. Clique em "📋 Roteiro" (ou aperte L) sempre que precisar:',
        itens: [
          'Pular para qualquer canto ou parte da missa em 1 clique e filtrar com "♪ Só músicas".',
          '+ Canto extra: o padre puxou uma música fora do roteiro? Busque no Banco e projete na hora SEM encerrar a transmissão!'
        ],
        dica: 'Ao terminar a missa, clique em "← Sair" (ou Esc) no canto superior esquerdo para encerrar a transmissão e liberar o projetor.'
      }
    ];

    const passosResto = [
      {
        aba: 'liturgia', sel: '.lit-tela .guia-filtros', secao: 'Liturgia',
        titulo: '17. Aba 📖 Liturgia (3ª ed. Missal Romano + PDF A4)',
        texto: 'Guia litúrgico completo baseado no Missal Romano (3ª ed. CNBB), IGMR, Musicam Sacram e Doc. 79:',
        itens: [
          'Ordinário e textos imutáveis (3 fórmulas do Ato Penitencial, Glória, Santo, 3 Aclamações Memoriais, Pai-Nosso, Cordeiro, Sequências e 4 aclamações quaresmais).',
          'Hierarquia dos cantos (1º–3º Graus), 3 critérios da CNBB, 9 momentos da Missa e tabela completa do Ano Litúrgico (com Creio e Tríduo Pascal).',
          'Botão "🖨️ Imprimir / Salvar PDF" gera um documento editorial A4 pronto para o ministério.'
        ]
      },
      {
        aba: 'banco', sel: '.banco-top', secao: 'Banco de Músicas',
        titulo: '18. Banco em 3 abas + Novo Editor Amplo',
        texto: 'Barra no topo com 🎵 Músicas, 🎶 Melodias e 📜 Fixas, e editor redesenhado com espaço amplo para letra e cifra:',
        itens: [
          'Título, Parte da missa, ★ Oficial, Duplicar, Apagar e Salvar ficam direto no topo do editor.',
          'Slides | Cifra + ferramentas (✨ Limpar CifraClub e → Extrair letra) na mesma barra compacta.',
          'Nas 📜 Fixas, a aba "Texto completo" guarda a oração inteira, com as falas do padre. Ela aparece só no Modo Palco; o telão mostra só os slides.',
          'Clique em "🏷️ Tempos, obs. e link" para marcar tempos litúrgicos, observações e link do YouTube.'
        ]
      },
      {
        aba: 'importar', sel: '.zona', secao: 'Importar',
        titulo: '19. Importar .pptx antigos sem redigitar',
        texto: 'Arraste arquivos do PowerPoint (ou baixados do Google Slides como .pptx): o sistema separa cada música e oração e avisa o que já existe no banco.',
        dica: 'Em "Como usar" você encontra também o busca-rápido de Dúvidas Frequentes, Manuais em PDF e Mensagens prontas para WhatsApp!'
      }
    ];
    if (ehCoordenador()) {
      passosResto.push({
        aba: 'ajustes', sel: '.aj-tabs', secao: 'Coordenação',
        titulo: '20. Ajustes em 6 abas (Coord. / Admin)',
        texto: 'Gerencie tudo sem mexer em código: ⛪ Paróquia (nome, brasão, link e tema — atualiza até favicon, manuais e Caderno de Cifras!), 🎨 Slides (com Fade), 📋 Roteiro, 📺 Telão e Salas, 👥 Usuários (aprovação em 1 clique) e 💾 Backup/Lixeira/Duplicadas.',
        dica: 'Para alterar o ícone da tela inicial (PWA) no celular, troque icon-192.png e icon-512.png no repositório.'
      });
    }

    const passosTour = soPalco ? passosPalco : passosMontar.concat(passosPalco, passosResto);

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
      const cw = Math.min(440, vw - 24);
      card.style.width = cw + 'px';
      const ch = card.offsetHeight || 260;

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
      let left = fx;
      if (top + ch > vh - 12) top = fy - ch - 14;
      if (top < 12) {
        // Tenta posicionar ao lado se o alvo for alto (ex.: roteiro lateral do palco)
        if (fx > cw + 24) {
          left = fx - cw - 16;
          top = Math.max(12, Math.min(vh - ch - 12, fy));
        } else if (fx + fw + cw + 24 < vw) {
          left = fx + fw + 16;
          top = Math.max(12, Math.min(vh - ch - 12, fy));
        } else {
          top = Math.max(12, vh - ch - 14);
        }
      }
      if (left + cw > vw - 12) left = vw - cw - 12;
      if (left < 12) left = 12;
      card.style.left = Math.round(left) + 'px';
      card.style.top = Math.round(top) + 'px';
    };

    const desenharCard = function () {
      const p = passosTour[idx];
      limpa(card);
      card.appendChild(h('div', { class: 'tour-card-top' },
        h('span', { class: 'tour-prog' }, (p.secao ? (p.secao + ' · ') : '') + 'Passo ' + (idx + 1) + ' de ' + passosTour.length),
        h('button', { class: 'bt quieto mini', type: 'button', onclick: fechar }, 'Sair (Esc)')));
      card.appendChild(h('div', { class: 'tour-barra' }, h('i', { style: 'width:' + Math.round(((idx + 1) / passosTour.length) * 100) + '%' })));
      card.appendChild(h('h3', null, p.titulo));
      card.appendChild(h('p', null, p.texto));
      if (p.itens && p.itens.length) {
        card.appendChild(h('ul', { class: 'tour-itens' }, p.itens.map(function (it) { return h('li', null, it); })));
      }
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
      if (p.modo === 'palco') {
        if (!palcoAtivo) {
          abrirModoPalco({ demoTour: true });
          abriuPalcoNoTour = true;
        }
      } else {
        if (abriuPalcoNoTour && palcoAtivo) {
          palcoAtivo.fechar();
          abriuPalcoNoTour = false;
        }
        if (p.aba && S.aba !== p.aba) {
          S.aba = p.aba;
          try { if (location.hash !== '#' + p.aba) history.replaceState(null, '', '#' + p.aba); } catch (e) { /* ok */ }
          mostrarAba();
        }
      }
      desenharCard();
      setTimeout(function () {
        if (!tourAtivo) return;
        const alvo = p.sel ? document.querySelector(p.sel) : null;
        if (alvo && alvo.scrollIntoView && p.modo !== 'palco') {
          try { alvo.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { alvo.scrollIntoView(); }
        }
        setTimeout(function () { if (tourAtivo) posicionar(); }, 180);
      }, 80);
    };

    const aoTecla = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fechar(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); if (idx >= passosTour.length - 1) fechar(); else irPasso(idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); if (idx > 0) irPasso(idx - 1); }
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
      if (abriuPalcoNoTour && palcoAtivo) {
        palcoAtivo.fechar();
        abriuPalcoNoTour = false;
      }
    };

    tourAtivo = { fechar: fechar };
    irPasso(0);
  }

  /* ── Biblioteca de Manuais (Manual Completo, Manual Visual, Guia de Bolso + PDFs originais e WhatsApp) ── */
  function resumoSalasTexto() { return salasTelao().slice(0, 3).map(function (s) { return '#telao/' + s.id; }).join(' · '); }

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

  /* Figuras vetoriais v1.0 do Manual Visual de Operação */
  function svgManualFig1() {
    const c =
      '<rect width="700" height="232" fill="#F7F6F2"/>' +
      '<rect x="14" y="16" width="198" height="198" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.4"/>' +
      '<rect x="14" y="16" width="198" height="4" rx="2" fill="#1E6046"/>' +
      '<text x="113" y="42" text-anchor="middle" fill="#1E6046" class="s" font-size="13" font-weight="700">1. MÚSICO NO ALTAR</text>' +
      '<text x="113" y="76" text-anchor="middle" fill="#1A1916" class="t" font-size="12" font-weight="700">Conta aprovada · Palco</text>' +
      '<text x="113" y="98" text-anchor="middle" fill="#706C60" class="t" font-size="11.5">Escolhe a sala (Matriz,</text>' +
      '<text x="113" y="115" text-anchor="middle" fill="#706C60" class="t" font-size="11.5">Capela…) e digita o cód.</text>' +
      '<text x="113" y="132" text-anchor="middle" fill="#706C60" class="t" font-size="11.5">de 4 dígitos do projetor</text>' +
      '<rect x="30" y="158" width="166" height="34" rx="6" fill="#1E6046"/>' +
      '<text x="113" y="179" text-anchor="middle" fill="#FFFFFF" class="t" font-size="12" font-weight="600">● Transmitir Telão</text>' +
      '<line x1="214" y1="115" x2="246" y2="115" stroke="#1A1916" stroke-width="1.8"/>' +
      '<polygon points="244,110 254,115 244,120" fill="#1A1916"/>' +
      '<rect x="256" y="34" width="188" height="162" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.4"/>' +
      '<rect x="256" y="34" width="188" height="4" rx="2" fill="#9A7218"/>' +
      '<text x="350" y="60" text-anchor="middle" fill="#9A7218" class="s" font-size="12.5" font-weight="700">SALAS &amp; SEGURANÇA</text>' +
      '<text x="350" y="94" text-anchor="middle" fill="#1A1916" class="t" font-size="12" font-weight="700">Trava de operador ativa</text>' +
      '<text x="350" y="114" text-anchor="middle" fill="#706C60" class="t" font-size="11">Ninguém derruba quem</text>' +
      '<text x="350" y="130" text-anchor="middle" fill="#706C60" class="t" font-size="11">está no ar (só Admin)</text>' +
      '<rect x="278" y="148" width="144" height="30" rx="6" fill="#EEF5F1" stroke="#C4DDD1"/>' +
      '<text x="350" y="167" text-anchor="middle" fill="#1E6046" class="t" font-size="11.5" font-weight="600">● Online · Multi-salas</text>' +
      '<path d="M446 115 H464 V58 H482" fill="none" stroke="#1A1916" stroke-width="1.8"/>' +
      '<polygon points="480,53 490,58 480,63" fill="#1A1916"/>' +
      '<path d="M464 115 V168 H482" fill="none" stroke="#1A1916" stroke-width="1.8"/>' +
      '<polygon points="480,163 490,168 480,173" fill="#1A1916"/>' +
      '<rect x="492" y="14" width="194" height="92" rx="10" fill="#000000" stroke="#2E2C26" stroke-width="1.5"/>' +
      '<text x="589" y="40" text-anchor="middle" fill="#7CC7FF" class="s" font-size="12.5" font-weight="700">2. PROJETOR / TV BOX</text>' +
      '<text x="589" y="62" text-anchor="middle" fill="#FFFFFF" class="m" font-size="11" font-weight="700">#telao/matriz · #telao/capela</text>' +
      '<text x="589" y="82" text-anchor="middle" fill="#D4D4D4" class="t" font-size="11">Slide preto 16:9 · Cód. 4d</text>' +
      '<rect x="492" y="120" width="194" height="94" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.4"/>' +
      '<rect x="492" y="120" width="194" height="4" rx="2" fill="#1E6046"/>' +
      '<text x="589" y="146" text-anchor="middle" fill="#1E6046" class="s" font-size="12.5" font-weight="700">3. BANDA (SEM LOGIN!)</text>' +
      '<text x="589" y="170" text-anchor="middle" fill="#1A1916" class="t" font-size="11.5" font-weight="700">Link #missa/…/seguir</text>' +
      '<text x="589" y="189" text-anchor="middle" fill="#706C60" class="t" font-size="11">Cifra + Capo no celular</text>';
    return criarSvgGuia(700, 232, c);
  }

  function svgManualFig2() {
    const c =
      '<rect width="700" height="200" fill="#F7F6F2"/>' +
      '<text x="20" y="24" fill="#1E6046" class="s" font-size="12.5" font-weight="700">O QUE VOCÊ DIGITA NO BANCO</text>' +
      '<rect x="18" y="34" width="298" height="148" rx="10" fill="#FFFFFF" stroke="#E2DFD5" stroke-width="1.4"/>' +
      '<text x="34" y="64" fill="#1E6046" class="m" font-size="12.5" font-weight="700"># ORAÇÃO EUCARÍSTICA II</text>' +
      '<text x="34" y="90" fill="#2B66A6" class="m" font-size="12" font-style="italic">&gt; O Senhor esteja convosco.</text>' +
      '<text x="34" y="116" fill="#1A1916" class="m" font-size="12.5" font-weight="700">*Ele está no meio de nós.</text>' +
      '<text x="34" y="142" fill="#706C60" class="m" font-size="11.5">--- (cria um slide preto)</text>' +
      '<text x="34" y="166" fill="#706C60" class="t" font-size="11" font-style="italic">Linha em branco = próximo slide</text>' +
      '<line x1="326" y1="108" x2="366" y2="108" stroke="#1E6046" stroke-width="2.2"/>' +
      '<polygon points="363,101 376,108 363,115" fill="#1E6046"/>' +
      '<text x="386" y="24" fill="#1A1916" class="s" font-size="12.5" font-weight="700">COMO APARECE NO PROJETOR (16:9)</text>' +
      '<rect x="384" y="34" width="298" height="148" rx="8" fill="#000000" stroke="#222222" stroke-width="1.2"/>' +
      '<text x="533" y="65" text-anchor="middle" fill="#7CC7FF" class="t" font-size="13.5" font-weight="700">ORAÇÃO EUCARÍSTICA II</text>' +
      '<text x="404" y="90" fill="#7CC7FF" class="t" font-size="12.5" font-style="italic">O Senhor esteja convosco.</text>' +
      '<text x="533" y="134" text-anchor="middle" fill="#FFFFFF" class="t" font-size="17" font-weight="700">ELE ESTÁ NO MEIO</text>' +
      '<text x="533" y="158" text-anchor="middle" fill="#FFFFFF" class="t" font-size="17" font-weight="700">DE NÓS.</text>';
    return criarSvgGuia(700, 200, c);
  }

  function svgManualFig3() {
    return svgModoPalco();
  }

  function criarManualCompletoEl() {
    const pq = paroquia();
    const siteUrl = siteOficialUrl();
    const linkTelao = linkTelaoPrincipal();
    const salaPri = nomeDaSala(salaPadraoId());
    const brasao = $('#brasao');
    const cd = function (t) { return h('span', { class: 'man-code' }, t); };
    return h('div', { class: 'man-doc' },
      h('header', { class: 'man-doc-cab' },
        brasao ? h('img', { src: brasao.src, alt: '' }) : null,
        h('div', null,
          h('small', null, (pq.nome || PAROQUIA_PADRAO.nome) + (pq.subtitulo ? (' · ' + pq.subtitulo) : '')),
          h('h3', null, 'Manual Completo de Operação — ' + (pq.appNome || PAROQUIA_PADRAO.appNome) + ' (' + APP_VERSAO + ')'),
          h('p', null, 'Guia definitivo para músicos, equipes de projeção, coordenadores e administradores: primeiro acesso guiado, contas, calendário litúrgico com Salmo do dia automático, montagem automática, conferência da missa, partes adicionais em qualquer posição, link único por missa, Banco em 3 abas, Caderno de Cifras profissional, Modo Palco (+ Canto extra, quebra inteligente no celular), Telão multi-salas (sem fio e HDMI) e solução de problemas.'),
          h('div', { class: 'man-links' },
            h('span', null, 'Site oficial: ', h('a', { href: siteUrl, target: '_blank', rel: 'noopener' }, siteUrl)),
            h('span', null, 'Telão (' + salaPri + '): ', h('a', { href: linkTelao, target: '_blank', rel: 'noopener' }, linkTelao))))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '1. Primeiro acesso, Contas de Usuário e Níveis de Permissão'),
        h('p', null, 'O sistema funciona direto no navegador e sincroniza o repertório inteiro da paróquia em tempo real. No ', h('strong', null, 'primeiro acesso'), ', uma tela de boas-vindas convida você para o Tour Guiado (e nunca aparece em links de projetor). Mesmo sem cadastro/login (ou em guia anônima), qualquer músico pode abrir links compartilhados de missas, conferir slides, baixar ', cd('.pptx'), '/cifras e usar ', h('strong', null, 'Modo Palco → Seguir ao vivo'), ' com sua banda! No PC, pressione ', cd('Ctrl + K'), ' (ou clique em ', h('strong', null, '🔍'), ') para abrir a ', h('strong', null, 'Busca rápida'), '.'),
        h('h5', null, 'Como criar sua conta e entrar'),
        h('ol', null,
          h('li', null, 'Clique em ', h('strong', null, '👤 Entrar'), ' no canto superior direito.'),
          h('li', null, 'Escolha ', h('strong', null, 'Entrar com Google'), ' (mais rápido) ou clique em ', h('strong', null, 'Criar conta'), ' para cadastrar nome/ministério, e-mail e senha (mínimo 6 caracteres).'),
          h('li', null, 'Por segurança, toda conta nova nasce com o selo ', h('strong', null, 'Aguardando aprovação'), '. Avise um Administrador no grupo para aprovar o seu acesso em ', h('strong', null, 'Ajustes → 👥 Usuários'), ' (feito uma única vez).'),
          h('li', null, h('strong', null, 'Preferências salvas na sua conta: '), 'opções pessoais como ', h('strong', null, 'Ocultar fixas'), ' em Montar missa ficam gravadas no seu perfil e acompanham você no PC e no celular.'),
          h('li', null, h('strong', null, 'Em computadores compartilhados da igreja: '), 'ao terminar de usar, clique no seu nome no topo e clique em ', h('strong', null, 'Sair'), ' para ninguém editar usando a sua conta.')),
        h('h5', null, 'O que cada nível de acesso pode fazer'),
        elTabelaManual(['Nível', 'O que pode fazer', 'Restrições'], [
          ['Visitante (sem cadastro)', 'Abrir links únicos de missas, ver todo o banco, baixar .pptx/cifras, copiar roteiro e usar Modo Palco (inclusive Seguir ao vivo com Capotraste!).', 'Não cria, não edita, não apaga e não transmite ao vivo para o projetor.'],
          ['Músico aprovado', 'Cria e edita as próprias missas, duplica missas de outros, cadastra/edita músicas/melodias não-oficiais, salva preferências pessoais e transmite em salas livres.', 'Não altera missas de outros usuários, não altera músicas ★ Oficiais, não vê a aba Ajustes e não assume sala já em uso.'],
          ['Coordenador', 'Tudo do Músico + edita músicas ★ Oficiais, edita qualquer missa, acessa Ajustes (Slides, Roteiro, Telão/Salas, Lixeira, Duplicadas e Backup).', 'Não aprova/desativa usuários e não assume Telão ocupado por outro operador.'],
          ['Administrador', 'Acesso total: aprova/muda papel/desativa contas em Ajustes → Usuários, vincula missas antigas e pode assumir um Telão já em uso.', 'Nenhuma (única conta que gerencia a equipe).']
        ], true),
        h('h5', null, 'As áreas do aplicativo'),
        elTabelaManual(['Aba', 'Para que serve'], [
          ['Montar missa', 'Tela principal: preenche a celebração e o Salmo pela data, sugere e escolhe cantos, confere se está tudo pronto, insere músicas ou partes fixas extras em qualquer posição (+), compartilha link único da missa (🔗), configura Salmo/Avisos, baixa arquivos e abre o Modo Palco.'],
          ['Banco', 'Separado em 3 abas: 🎵 Músicas (com letra, cifra e link YouTube), 🎶 Melodias (cifras reutilizáveis de Salmo/Aclamação) e 📜 Fixas (orações/respostas sem cifra).'],
          ['Importar', 'Lê arquivos .pptx antigos (PowerPoint ou Google Slides) e separa cada canto automaticamente sem redigitar nada.'],
          ['📖 Liturgia', 'Guia rápido baseado no Missal Romano (3ª ed.) e IGMR: textos imutáveis, momentos da missa, tabela de tempos/cores e boas práticas (com PDF).'],
          ['Ajustes (Coord. / Admin)', 'Aparece apenas para Coordenadores e Administradores, organizada em 6 abas: ⛪ Paróquia (identidade/brasão/tema), Slides, Roteiro, Telão e Salas, Usuários e Backup/Sistema (com Detector de Duplicadas).'],
          ['Como usar', 'Manual Completo, Manual Visual, Guia de Bolso (frente e verso), Guia passo a passo ilustrado, Tour Guiado na tela e mensagens para WhatsApp.']
        ])),

      h('section', { class: 'man-bloco' },
        h('h4', null, '2. Uso no Celular (Layout Mobile), Instalação como App e Modo Offline'),
        h('p', null, 'Quando aberto em smartphone, o site ativa o ', h('strong', null, 'Layout Mobile'), ': cabeçalho enxuto, ', h('strong', null, 'barra inferior fixa'), ' (Missa, Banco, Importar, Liturgia, Ajustes* e Ajuda), alternador ', h('strong', null, '📋 Roteiro | 📺 Prévia'), ' e ', h('strong', null, 'quebra inteligente de cifras'), ' no Modo Palco e no Caderno (mesmo aumentando a letra em A+, as linhas quebram preservando cada acorde sobre a sílaba sem cortar o final das frases).'),
        h('h5', null, 'Como instalar na tela inicial (fica igual aplicativo)'),
        h('ul', null,
          h('li', null, h('strong', null, 'Android (Google Chrome): '), 'abra ', cd(siteUrl), ', toque no menu ', h('strong', null, '⋮'), ' no canto superior direito e escolha ', h('strong', null, 'Adicionar à tela inicial'), ' ou ', h('strong', null, 'Instalar aplicativo'), '.'),
          h('li', null, h('strong', null, 'iPhone / iPad (atenção especial): '), 'abra o endereço direto no ', h('strong', null, 'Safari'), ' — nunca pelo navegador interno do WhatsApp. Aguarde a bolinha verde online aparecer no topo e toque em ', h('strong', null, 'Compartilhar (□↑) → Adicionar à Tela de Início'), '.')),
        h('div', { class: 'man-destaque info' },
          h('strong', { class: 'tit' }, 'Modo Offline (PWA) — se o Wi-Fi da igreja cair'),
          'O aplicativo guarda automaticamente as músicas, missas e telas em cache (PWA + persistência do Firestore). Se o Wi-Fi oscilar no meio da missa, o app continua abrindo e exibindo suas cifras e slides já carregados. Ao voltar o sinal, ele reconecta sozinho — ou toque em ', h('strong', null, 'Offline · Reconectar'), ' no topo.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '3. Missas por Usuário e Troca de Equipe entre Missas Seguidas'),
        h('div', { class: 'man-destaque' },
          h('strong', { class: 'tit' }, 'Regra de ouro: cada missa pertence a quem criou'),
          'Toda missa nova, duplicada ou criada via ', h('strong', null, 'Usar de base'), ' fica vinculada automaticamente à sua conta (etiqueta ', h('strong', null, 'Sua'), '). Outros músicos podem abrir, baixar e usar no Modo Palco, mas ', h('strong', null, 'não conseguem alterar nem apagar sua missa'), '.'),
        h('ul', null,
          h('li', null, h('strong', null, 'Minhas missas / Todas da paróquia: '), 'clique em ', h('strong', null, 'Missas anteriores'), ' para alternar entre apenas as suas celebrações e todas as missas da paróquia.'),
          h('li', null, h('strong', null, 'Duplicar missa em 1 clique: '), 'use o botão ', h('strong', null, 'Duplicar missa'), ' direto na barra de Montar missa (ideal quando você toca sábado e domingo e quer trocar só 1 ou 2 cantos) ou ', h('strong', null, 'Duplicar para mim'), ' em missas de outros ministérios.'),
          h('li', null, h('strong', null, 'Troca de equipe entre missas seguidas (ex.: 18h → 19h30): '), 'no final da 1ª missa, quem estava projetando fecha o ', h('strong', null, 'Modo Palco'), ' (ou clica no botão verde ', h('strong', null, 'Ao vivo'), ' para encerrar). O projetor volta sozinho para a Tela de Espera com o brasão e o código de 4 dígitos, já liberado para a equipe seguinte.'),
          h('li', null, h('strong', null, 'Link único compartilhável por missa (🔗 Compartilhar): '), 'gera o endereço exato da celebração (', cd('#missa/...'), ') e o link direto para a banda abrir já em ', h('strong', null, 'Seguir ao vivo'), ' (', cd('#missa/.../seguir'), '), funcionando inclusive para quem não tem cadastro.'),
          h('li', null, h('strong', null, 'Proteção real por conta: '), 'as regras do banco já bloqueiam alterações de terceiros — só quem criou a missa, Coordenadores ou Administradores conseguem editá-la ou apagá-la.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '4. Montando uma Missa Passo a Passo (com Melodias e Estrofes do Salmo)'),
        h('ol', null,
          h('li', null, h('strong', null, 'Comece sua missa: '), 'clique em ', h('strong', null, 'Nova missa'), ' (ou ', h('strong', null, 'Duplicar missa'), ' / ', h('strong', null, 'Missas anteriores → Usar de base'), ').'),
          h('li', null, h('strong', null, 'Escreva o horário e escolha a data: '), 'em ', h('strong', null, 'Horário / Ministério'), ' escreva, por exemplo, ', cd('Sáb 19h · Min. Luz'), ' e escolha a ', h('strong', null, 'Data'), '. Com o título vazio, o app preenche a celebração (vira o 1º slide), o tempo litúrgico, a cor, o Glória e o Creio. Se você digitou um título, ele só oferece o botão ', h('strong', null, 'Ajustar'), '.'),
          h('li', null, h('strong', null, 'Confira o cartão da celebração: '), h('strong', null, 'sábado à noite já usa a liturgia de domingo'), ' (a partir das 16h ou sem horário escrito). O mesmo vale para a noite de 24/12, 31/12, 7/12, 11/10 e da véspera de Corpus Christi, com horário escrito. O botão ao lado da data troca para a liturgia do próprio dia.'),
          h('li', null, h('strong', null, 'Salmo do dia automático: '), 'o refrão entra no telão, as estrofes ficam só para o músico e a Aclamação do dia é preenchida. O app confere a data da fonte e recusa Salmo de outro dia. Se você editar o texto, ele não troca mais. Para escolher outro Salmo, tentar de novo ou colar um texto, toque em ', h('strong', null, '📖 Salmo do dia'), '.'),
          h('li', null, h('strong', null, 'Montar automático: '), h('strong', null, '✨ Montar automático'), ' sugere músicas do banco só para as partes vazias. Desmarque, toque em ', h('strong', null, 'Trocar'), ' ou escolha outra na lista antes de aplicar. Nada que você já escolheu é alterado.'),
          h('li', null, h('strong', null, 'Ocultar fixas (preferência da sua conta): '), 'clique em ', h('strong', null, 'Ocultar fixas'), ' na barra superior do roteiro para esconder as partes fixas já preenchidas e focar apenas nos cantos do dia. Sua escolha fica salva no seu perfil!'),
          h('li', null, h('strong', null, 'Escolha os cantos com filtros inteligentes: '), 'clique em ', h('strong', null, 'Escolher…'), '. Filtre por ', h('strong', null, 'Tempo litúrgico'), ' ou por ', h('strong', null, '♪ Com cifra / Sem cifra'), '. Músicas usadas nos últimos 14 dias mostram o selo ', h('strong', null, '⏱ há Xd'), ' para ajudar a variar o repertório, e músicas com link cadastrado mostram ', h('strong', null, '▶ Ouvir referência'), '.'),
          h('li', null, h('strong', null, 'Colar cifra na hora + ✨ Limpar: '), 'se a música escolhida não tiver cifra, clique em ', h('strong', null, '+ Cifra'), ' na prévia, cole a cifra (ex.: do CifraClub), clique em ', h('strong', null, '✨ Limpar'), ' para remover cabeçalhos/tablaturas e clique em ', h('strong', null, 'Salvar cifra e usar'), '.'),
          h('li', null, h('strong', null, 'Ajuste o tom: '), 'toda música com cifra mostra o seletor alinhado ', h('strong', null, '− [Tom] +'), ' (★ indica o tom original) e o botão ', h('strong', null, '♪'), ' para abrir ou editar a cifra.'),
          h('li', null, h('strong', null, 'Salmo e Aclamação ao Evangelho (Aleluia automático + Melodias): '), 'na ', h('strong', null, 'Aclamação ao Evangelho'), ', o app já puxa o ', h('strong', null, 'Aleluia'), ' (padrão, ou a melodia escolhida no banco — e "Louvor e glória a ti, Senhor, Cristo, Palavra de Deus!" na Quaresma) automaticamente ', h('strong', null, 'antes e depois'), ' da estrofe do dia que você digitar, tanto nos slides quanto na cifra! No ', h('strong', null, 'Salmo'), ', com o refrão já preenchido, escolha uma ', h('strong', null, '♪ Melodia base'), ' e use ', h('strong', null, '📄 + Estrofes (só p/ músico)'), ' para revisar as estrofes que não vão ao telão.'),
          h('li', null, h('strong', null, 'Festa do padroeiro ou celebração especial: '), 'mude à mão o título, o ', h('strong', null, 'Tempo / Solenidade'), ' e a cor. O app respeita a sua escolha e só mostra a diferença para o calendário.'),
          h('li', null, h('strong', null, 'Músicas e partes fixas adicionais em qualquer posição (+): '), 'precisa de um 2º canto de comunhão, ladainha, consagração ou rito especial? Clique em ', h('strong', null, '+ Adicionar parte'), ' (no topo) ou no botão ', h('strong', null, '+'), ' à direita de qualquer linha, escolha ', h('strong', null, '🎵 Música/Canto'), ' ou ', h('strong', null, '📜 Parte fixa/Oração'), ', selecione a posição e escolha do banco ou digite o texto. Depois use ', h('strong', null, '↑ ↓ ✎ ×'), ' para mover, renomear ou remover só naquela missa.'),
          h('li', null, h('strong', null, 'Avisos paroquiais com Imagens e Avisos da Semana: '), 'marque ', h('strong', null, 'Avisos paroquiais'), ' para incluir texto, ', h('strong', null, '🖼️ + Imagem'), ' (cartazes 16:9 no Telão e .pptx) ou ', h('strong', null, '📢 Puxar da semana'), ' (Coordenadores salvam 1 vez para todas as missas).'),
          h('li', null, h('strong', null, 'Pronto para a missa? '), 'toque em ', h('strong', null, '✅ Pronto para a missa?'), ' no fim. O app separa o que é preciso ', h('strong', null, 'resolver antes'), ' do que ', h('strong', null, 'vale olhar'), ', com um botão para corrigir cada item.')),
        h('div', { class: 'man-destaque info' },
          h('strong', { class: 'tit' }, 'De onde vem o Salmo'),
          'Os textos são da CNBB e chegam pela API Liturgia Diária, um serviço público independente da paróquia. Ele pode sair do ar: nesse caso o app avisa e você cola o texto. Os Salmos já buscados ficam guardados no aparelho. Em vigílias com leituras próprias, confirme com o padre.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '5. Downloads, Resumo de Ensaio e Relatório Meu Repertório'),
        h('h5', null, 'Apresentação (.pptx) e Caderno de Cifras (4 formatos)'),
        h('p', null, h('strong', null, 'Baixar .pptx'), ' gera os slides 16:9 no padrão oficial da paróquia. ', h('strong', null, 'Baixar cifras'), ' reúne todas as músicas (incluindo melodias de Salmo/Aclamação combinadas com o texto e estrofes do dia) já transpostas, com exportação em:'),
        elTabelaManual(['Formato de saída', 'Quando escolher cada um (todos incluem Índice, Capo, Observações e modo 🎤 Só letra)'], [
          ['🖨️ Imprimir / Salvar PDF', 'Layout editorial A4 com brasão da paróquia, índice em 2 colunas, 1 ou 2 colunas de cifras, modo 🎤 Só letra para cantores e estrofes protegidas contra quebra.'],
          ['📄 Baixar .docx (Word)', 'Editável no Word/Google Docs com tabela-índice estilizada, seção contínua para 2 colunas com divisória e rodapé nativo Página X de Y.'],
          ['📱 Caderno .html (offline)', 'Arquivo único 100% offline para tablet/celular com índice clicável, transposição ±½, Capo 1–7, modo Só letra, auto-rolagem e Tema Escuro.'],
          ['Baixar .txt / Copiar texto', 'Texto puro numerado com índice, tons e observações para colar rapidamente em mensagens.']
        ], true),
        h('h5', null, 'WhatsApp e histórico pessoal de repertório'),
        h('ul', null,
          h('li', null, h('strong', null, 'Copiar roteiro: '), 'lista limpa com celebração, data, cantos e tons.'),
          h('li', null, h('strong', null, 'Resumo p/ ensaio: '), 'gera mensagem completa para o WhatsApp da equipe com tons, observações, links do YouTube e já inclui no final o ', h('strong', null, 'link único da missa'), ' e o ', h('strong', null, 'link de Seguir ao vivo'), '.'),
          h('li', null, h('strong', null, '📊 Meu repertório (por usuário): '), 'analisa exclusivamente as missas vinculadas à sua conta e mostra as ', h('strong', null, '🔥 Mais tocadas (últimos 90 dias)'), ' e as ', h('strong', null, '💤 Esquecidas (+60 dias ou nunca tocadas por você)'), ', com filtro por parte da missa.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '6. Banco em 3 Abas (Músicas, Melodias e Fixas) e Importação (.pptx)'),
        h('p', null, 'Na aba ', h('strong', null, 'Banco'), ', a barra superior organiza os itens em três sub-bancos com busca e filtros, e o editor traz Título, Parte e botões (', h('strong', null, 'Salvar / ★ Oficial / Duplicar / Apagar'), ') no topo, barra unificada de ', h('strong', null, 'Slides | Cifra'), ' e painel recolhível ', h('strong', null, '🏷️ Tempos, obs. e link'), ' para deixar toda a altura livre para editar letra e cifra lado a lado:'),
        h('ul', null,
          h('li', null, h('strong', null, '🎵 Músicas: '), 'todos os cantos da missa (Entrada, Ato penitencial, Glória, Aclamação à Palavra, Ofertório, Santo, Cordeiro, Comunhão, Pós-comunhão e Final). Suporta filtro ', h('strong', null, 'Com cifra / Sem cifra'), ', ', h('strong', null, 'Link de referência (YouTube/áudio)'), ' e botão ', h('strong', null, '✨ Limpar'), ' (limpa cabeçalhos, tablaturas e diagramas colados do CifraClub).'),
          h('li', null, h('strong', null, '🎶 Melodias (Salmo e Aclamação): '), 'banco dedicado para cifras/melodias reutilizáveis. Você salva só a harmonia uma vez (os slides podem ficar vazios) e opcionalmente usa os marcadores ', cd('{{REFRAO}}'), ', ', cd('{{ESTROFES}}'), ' ou ', cd('{{ESTROFE}}'), ' para definir exatamente onde entram os textos de cada missa.'),
          h('li', null, h('strong', null, '📜 Fixas: '), 'orações e respostas fixas sem cifra (Oração vocacional, Creio, Dizimista, Prefácio, Oração Eucarística, Pai-Nosso, Não sou digno, Comunhão espiritual e Consagração). No lugar da aba Cifra há a aba ', h('strong', null, 'Texto completo'), ': cole a oração inteira do Missal, com as falas do padre. O app encontra as respostas do povo que já estão nos slides e avisa se alguma está diferente. Para criar uma oração nova, marque as respostas com ', cd('T:'), ' e clique em ', h('strong', null, 'Criar slides das respostas'), '. As falas do padre nunca vão para o telão.')),
        elTabelaManual(['Marca na aba Slides', 'Como aparece no telão (as marcas somem na projeção)'], [
          ['Linha em branco', 'Começa um novo slide.'],
          [cd('*linha'), 'Negrito — refrãos e respostas do povo (atalho Ctrl+B).'],
          [cd('# linha'), 'Título destacado na cor litúrgica da missa (ou azul).'],
          [cd('> linha'), 'Fala do padre ou orientação, em itálico colorido no topo.'],
          [cd('{trecho}'), 'Destaca palavra no meio da frase, como {TODOS:} ou {R.:}.'],
          [cd('_'), 'Linha vazia dentro do mesmo slide (sem quebrar para outro slide).'],
          [cd('---'), 'Insere um slide totalmente preto (pausa no meio da música/oração).'],
          [cd('< linha'), 'Crédito pequeno no rodapé do slide.']
        ]),
        h('h5', null, 'Importar apresentações antigas (.pptx)'),
        h('ol', null,
          h('li', null, 'Se os slides estiverem no ', h('strong', null, 'Google Slides'), ', baixe primeiro em ', h('strong', null, 'Arquivo → Fazer download → Microsoft PowerPoint (.pptx)'), '.'),
          h('li', null, 'Abra a aba ', h('strong', null, 'Importar'), ', arraste os arquivos ', cd('.pptx'), ', confira os blocos encontrados (o app ignora o que já está no banco) e clique em ', h('strong', null, 'Guardar itens no banco'), '.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '7. Modo Palco, Capotraste, Só Cifra e Telão Multi-Salas'),
        h('p', null, 'Ao clicar em ', h('strong', null, 'Modo Palco'), ', ele abre sempre em modo ', h('strong', null, 'Local · Ensaio'), ' seguindo o tema ativo (Claro ou Escuro via ☀️/🌙), com cifra transposta ampla à esquerda (barra compacta em 1 linha) e prévia 16:9 + controles ao vivo + próximo slide à direita. O ', h('strong', null, '📋 Roteiro'), ' fica oculto por padrão e abre/fecha pelo botão no topo (atalho ', cd('L'), ').'),
        h('h5', null, 'Telão Remoto sem fio (PC, TV Box ou 2º aparelho) + Ajuste de Margem'),
        h('ol', null,
          h('li', null, h('strong', null, 'No projetor, TV Box ou 2º celular: '), 'abra o link exato de uma sala cadastrada (ex.: ', cd('#telao/matriz'), ', ', cd('#telao/capela'), ' ou ', cd('#telao/salao'), ') ou clique em ', h('strong', null, '📺 Telão'), ' no topo para escolher. Links com nome de sala digitado errado são bloqueados automaticamente e abrem o seletor de salas válidas. Ative ', h('strong', null, 'Tela cheia (F)'), ' e ajuste ', h('strong', null, 'Margem − / +'), ' (86% a 100%) se a TV/projetor cortar bordas.'),
          h('li', null, h('strong', null, 'Detecção em tempo real + código de 4 dígitos: '), 'assim que o projetor/celular abre o Telão (mesmo sem login), ele publica sua presença e o painel ', h('strong', null, 'Transmitir Telão'), ' muda ao vivo para ', h('strong', null, '🟢 Projetor ligado · aguardando'), '. Escolha a sala, digite os 4 dígitos (ou ', h('strong', null, 'Transmitir sem código'), ' para Coordenadores) e acompanhe ', h('strong', null, '· Telão ✓'), ' confirmando cada slide.'),
          h('li', null, h('strong', null, 'Trava de operador, queda de sinal e troca segura: '), 'apenas um ', h('strong', null, 'Administrador'), ' pode assumir uma sala em uso. Abrir o Telão no meio de uma missa já entra direto no slide atual sem derrubar quem está transmitindo; e se o operador ficar sem sinal por mais de ', h('strong', null, '60 segundos'), ', o projetor volta sozinho para a Tela de Espera com novo código.')),
        h('h5', null, 'Ferramentas exclusivas para músicos e banda no Modo Palco'),
        h('ul', null,
          h('li', null, h('strong', null, 'Seletor de Capotraste (Capo 1 a 7): '), 'ao lado do tom na cifra, mostra os acordes no formato fácil de tocar (ex.: ', cd('Soando em A · Capo 2 (formato G)'), ') apenas no seu aparelho, sem alterar o tom salvo da missa para o restante da banda.'),
          h('li', null, h('strong', null, 'Seguir ao vivo sem cadastro + Só cifra (C) + Quebra inteligente no celular: '), 'qualquer músico (mesmo sem conta!) pode entrar em ', h('strong', null, 'Seguir ao vivo'), ' (com motor híbrido REST + tempo real) e ativar ', h('strong', null, 'Só cifra'), '. No celular, as linhas longas quebram sozinhas ao ajustar A−/A+ ou girar a tela, mantendo cada acorde sobre sua sílaba.'),
          h('li', null, h('strong', null, 'Início (I), Refrão (F) e Estrofe (E): '), 'três botões abaixo de Anterior / Próximo. Voltam ao começo da música, repetem o refrão ou vão para a próxima estrofe que falta, sem procurar slide por slide.'),
          h('li', null, h('strong', null, 'Textos fixos acompanham os slides: '), 'Creio, Prefácio, Oração Eucarística, Pai-Nosso e música sem cifra acendem trecho por trecho. Se a parte tem Texto completo, no slide preto acende a fala do padre e a próxima resposta fica contornada. O Salmo continua mostrando só o refrão no telão.'),
          h('li', null, h('strong', null, 'Filtro ♪ Só músicas no roteiro: '), 'oculta partes fixas/orações na lista lateral do Modo Palco para pular direto de canto em canto durante o ensaio.'),
          h('li', null, h('strong', null, '+ Canto extra (emergência), Fade e Reconexão automática: '), 'no painel do Roteiro do Modo Palco, clique em ', h('strong', null, '+ Canto extra'), ' para buscar e projetar um canto fora do roteiro sem encerrar a transmissão. O Telão conta com fade suave e reconexão automática se o Wi-Fi oscilar.'),
          h('li', null, h('strong', null, 'Espera (W), Aviso, Tela preta (B), ▶ Ouvir e Modo Pedal (M): '), 'exibe o brasão antes da missa, envia aviso no rodapé sem sair do slide, abre o link de áudio do canto e permite trocar slides com pedal/mouse.')),
        elTabelaManual(['Tecla, gesto ou pedal', 'Ação no Modo Palco'], [
          ['→ · Espaço · PageDown · Enter', 'Próximo slide (no celular/tablet: deslize o dedo para a esquerda na prévia).'],
          ['← · PageUp · Backspace', 'Slide anterior (no celular/tablet: deslize o dedo para a direita).'],
          ['Home / End', 'Vai para o 1º ou para o último slide da missa.'],
          ['I  |  F  |  E', 'Início da música atual  |  Refrão  |  Próxima estrofe ainda não cantada.'],
          ['L  |  C', 'Abre ou oculta o painel 📋 Roteiro  |  Alterna Só cifra (cifra em tela cheia).'],
          ['W', 'Liga ou desliga a Tela de Espera com o brasão da paróquia.'],
          ['B ou . (ponto)', 'Liga ou desliga a Tela preta (blackout).'],
          ['R', 'Liga ou pausa a rolagem automática da cifra (velocidades 1x a 5x).'],
          ['M', 'Ativa ou desativa o Modo Pedal (clique esq. avança · dir. volta · meio tela preta).'],
          ['Esc', 'Sai do Modo Pedal ou fecha o Modo Palco (encerra a transmissão e libera a sala).']
        ], true)),

      h('section', { class: 'man-bloco' },
        h('h4', null, '8. Legenda de Selos, Ícones e Indicadores na Tela'),
        elTabelaManual(['Selo / Indicador', 'O que significa'], [
          ['🔍 (Ctrl+K)', 'Abre a Busca rápida global em músicas, melodias, partes fixas e missas anteriores.'],
          ['● Online / Offline · Reconectar', 'Indica conexão em tempo real ao banco da paróquia (ou modo cache offline).'],
          ['Sua / 👤 Nome', 'Indica quem criou aquela missa (só o criador ou Coord./Admin edita).'],
          ['★ oficial', 'Música revisada pela coordenação — protegida contra edição/exclusão por músicos comuns.'],
          ['⏱ há Xd', 'Alerta discreto de música usada nos últimos 14 dias (ajuda a evitar repetições).'],
          ['Soando em X · Capo N', 'Indica que a cifra está sendo exibida com capotraste apenas no seu aparelho.'],
          ['🌙 Sábado à noite já usa…', 'A missa está usando a liturgia do dia seguinte (domingo ou solenidade).'],
          ['✓ Salmo de domingo, 27…', 'O Salmo da missa é o da liturgia certa.'],
          ['✋ O Salmo é de…', 'O Salmo é de outro dia. Toque em 📖 Salmo do dia para trocar.'],
          ['📄 Estrofes (só p/ músico)', 'Indica que o Salmo tem estrofes extras cadastradas só para o Modo Palco/Caderno (não vão ao telão).'],
          ['· Telão ✓', 'Confirmação real de que o projetor recebeu exatamente o slide atual.'],
          ['● NO AR · [Sala] / 👁 SEGUINDO', 'Indica se o seu Modo Palco está transmitindo ao vivo, seguindo outro operador ou em Local · Ensaio.']
        ], true)),

      h('section', { class: 'man-bloco' },
        h('h4', null, '9. Guia para Coordenadores e Administradores (Ajustes em 6 Abas)'),
        h('p', null, 'A aba ', h('strong', null, 'Ajustes'), ' aparece exclusivamente para Coordenadores e Administradores e é organizada em seis abas internas:'),
        elTabelaManual(['Aba de Ajustes', 'O que você configura e gerencia'], [
          ['⛪ Paróquia', 'Customização completa: nome do sistema, nome da paróquia, subtítulo/bairro, link oficial, tema padrão (Claro/Escuro/Auto) e upload do brasão.'],
          ['🎨 Slides', 'Tamanho máximo da fonte (36 a 48 pt), MAIÚSCULAS, evitar quebra de verso, slide preto entre partes/fim e cor litúrgica nos títulos.'],
          ['📋 Roteiro', 'Ordem padrão das partes da missa, quais entram por padrão e escolha dos textos/orações fixas.'],
          ['📺 Telão e Salas', 'Criação/edição de salas (Matriz, Capela, Salão…), botão Copiar link de cada projetor, texto da Tela de Espera e ativação do código de 4 dígitos.'],
          ['👥 Usuários (só Admin)', 'Aprovação em 1 clique de contas pendentes, troca de papel (Músico / Coordenador / Admin), desativação de contas e vínculo em lote de missas antigas.'],
          ['💾 Backup e Sistema', 'Download/restauração de cópia .json, Lixeira, Recalcular tons e o Detector de Duplicadas ("Verificar duplicadas").']
        ], true),
        h('div', { class: 'man-destaque info' },
          h('strong', { class: 'tit' }, 'Como promover outra conta a Coordenador ou Administrador'),
          'Por segurança, somente um Administrador já ativo pode aprovar contas ou alterar papéis em ', h('strong', null, 'Ajustes → 👥 Usuários'), '.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '10. Solução Rápida de Problemas (antes de chamar o suporte)'),
        elTabelaManual(['Problema', 'Como resolver na hora'], [
          ['As bordas do texto estão cortando no projetor ou TV Box', 'Mova o mouse na tela do Telão Remoto e ajuste o controle "Margem − / +" (de 100% para 94% ou 92%). O valor fica salvo automaticamente naquele aparelho.'],
          ['Colei uma cifra do CifraClub e veio cheia de tablatura e acordes no final', 'Clique no botão "✨ Limpar" ao lado do seletor de tom: ele remove cabeçalhos, tablaturas e diagramas de acordes automaticamente.'],
          ['A missa de sábado à noite está com o Salmo de sábado', 'Escreva o horário (ex.: Sáb 19h) e confira se o cartão diz "Sábado à noite já usa a liturgia de domingo". Se o Salmo foi digitado à mão, toque em "📖 Salmo do dia" → "Usar nesta missa".'],
          ['O Salmo não veio sozinho', 'Sem internet ou com a fonte fora do ar, o cartão mostra "Tentar de novo". Você também pode abrir "📖 Salmo do dia" → "Colar de outro lugar" e colar a página da Liturgia Diária: o app separa refrão, estrofes e aclamação.'],
          ['Quero ler as estrofes do Salmo no Modo Palco sem jogar elas no telão', 'Já é assim: com o Salmo automático, só o refrão vai ao telão. Se digitar à mão, use "📄 + Estrofes do Salmo (só p/ músico)".'],
          ['Abri em guia anônima / sem login e os botões de editar estão travados', 'É o comportamento normal (Modo visualização). Mesmo sem cadastro você consegue abrir links compartilhados de missas, baixar .pptx/cifras e usar Modo Palco → Seguir ao vivo com a banda! Só precisa de conta aprovada para editar ou transmitir ao projetor.'],
          ['Preciso colocar uma música extra ou oração adicional no meio da missa', 'Clique em "+ Adicionar parte" no topo de Montar missa ou no botão "+" à direita de qualquer linha. Escolha 🎵 Música ou 📜 Parte fixa, defina a posição e use ↑ ↓ ✎ × para ajustar.'],
          ['Quero mandar o link exato da missa de domingo no grupo do WhatsApp', 'Clique em "🔗 Compartilhar" em Montar missa (ou no ícone 🔗 em Missas anteriores): o app gera o link único da celebração e o link direto para a banda já entrar em Seguir ao vivo.'],
          ['No celular a cifra ficava cortada na direita quando aumentava a letra', 'O Modo Palco e o Caderno de Cifras quebram linhas longas automaticamente conforme a largura da tela, mantendo cada acorde sobre sua sílaba — recarregue o app se ainda estiver em cache antigo.'],
          ['Minha conta ficou "Aguardando aprovação"', 'Todo cadastro novo precisa ser liberado 1 vez por um Administrador em Ajustes → 👥 Usuários. Avise um Admin no grupo.'],
          ['Não aparece botão "Assumir" quando tento transmitir no Telão', 'Outro operador está transmitindo nessa sala agora. Só Administradores podem assumir uma sala em uso; clique em "Acompanhar" (e ative "Só cifra" [C]) para sua cifra seguir os slides.'],
          ['Quem estava projetando ficou sem bateria ou sem internet', 'Aguarde 60 segundos sem sinal daquele aparelho — a sala libera automaticamente e qualquer músico aprovado consegue assumir a projeção.'],
          ['O Wi-Fi da igreja caiu no meio da missa', 'Não feche a aba! O cache offline (PWA) mantém a missa aberta para suas cifras e para HDMI (Tela 2). Quando a internet voltar, toque em "Offline · Reconectar" (ou ↻).'],
          ['Pediu código de 4 dígitos ao clicar em Transmitir Telão', 'Olhe o cartão central abaixo do brasão na tela do projetor/TV Box/celular daquela sala e digite os 4 números. Coordenadores/Admins também veem a opção "Transmitir sem código".'],
          ['Digitei o link do Telão errado (ex.: #telao/mateiz)', 'O sistema bloqueia salas inexistentes para evitar telas fantasmas e abre automaticamente o seletor com as salas cadastradas.'],
          ['Abri o Telão no celular/TV Box mas apareceu "Livre" ao transmitir', 'Confira se os dois aparelhos estão na mesma sala (ex.: Matriz), se o Wi-Fi está ativo e se a barra do Telão mostra "pronto p/ transmitir". Em atualizações de segurança, publique também o arquivo firestore.rules no Console do Firebase.'],
          ['Saiu atualização nova mas meu navegador ainda mostra a tela antiga', 'No computador, pressione Ctrl + Shift + R. No celular, feche o app/aba totalmente e abra de novo.'],
          ['Um slide ficou com a letra pequena demais no projetor', 'Há versos demais no mesmo slide. Abra a música na aba Banco e dê um Enter (linha em branco) no meio da estrofe para dividir em dois slides.']
        ], true)));
  }

  function criarManualVisualEl() {
    const pq = paroquia();
    const siteUrl = siteOficialUrl();
    const linkTelao = linkTelaoPrincipal();
    const salaPri = nomeDaSala(salaPadraoId());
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
          h('small', null, (pq.nome || PAROQUIA_PADRAO.nome) + ' · Guia Ilustrado (' + APP_VERSAO + ')'),
          h('h3', null, 'Como Operar o ' + (pq.appNome || PAROQUIA_PADRAO.appNome)),
          h('p', null, 'Passo a passo visual com boas-vindas guiada, contas, calendário litúrgico, Salmo do dia automático, partes adicionais em qualquer posição, link único por missa, Banco em 3 abas, Caderno de Cifras, Modo Palco (com quebra de cifras no celular) e Telão multi-salas.'),
          h('div', { class: 'man-links' },
            h('span', null, 'Sistema dos músicos: ', h('a', { href: siteUrl, target: '_blank', rel: 'noopener' }, siteUrl)),
            h('span', null, 'Telão (' + salaPri + '): ', h('a', { href: linkTelao, target: '_blank', rel: 'noopener' }, linkTelao))))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '1. Visão geral: salas independentes e trava de operador'),
        h('p', null, 'Cada igreja ou capela tem sua própria sala cadastrada (#telao/matriz, #telao/capela, #telao/salao — links digitados errados são bloqueados e abrem o seletor). Assim que o projetor, TV Box ou celular abre a sala, a janela Transmitir Telão detecta em tempo real (🟢 Projetor ligado), exibe o código de 4 dígitos e protege a transmissão contra quedas e atropelos.'),
        figBox('Figura 1 — Fluxo multi-salas com pareamento e trava de operador', svgManualFig1(), 'Figura 1 — Fluxo multi-salas: código de 4 dígitos para parear, trava contra atropelo (só Admin assume) e Modo Seguidor para a banda.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '2. Uso no Celular (Layout Mobile) e Acesso por Conta'),
        figBox('Figura 2 — Layout Mobile dedicado com barra inferior fixa', svgMobileLayout(), 'Figura 2 — No celular, o sistema ativa automaticamente a barra inferior fixa e o alternador Roteiro / Prévia.'),
        elTabelaManual(['Situação', 'Como acessar e usar'], [
          ['Primeiro acesso / Visitante', 'Na 1ª visita aparece uma tela de boas-vindas com Tour Guiado. Mesmo sem cadastro é possível abrir links compartilhados (#missa/...) e usar Seguir ao vivo no Modo Palco! Para editar ou transmitir, clique em 👤 Entrar.'],
          ['Busca rápida no PC', 'Pressione Ctrl+K (ou clique em 🔍 no topo) para abrir qualquer música, melodia ou missa em segundos.'],
          ['PC, TV Box ou celular do projetor', 'Salve nos favoritos o link exato da sala (ex.: #telao/matriz — salas inválidas são bloqueadas). Confira "pronto p/ transmitir" e ajuste Margem − / + se cortar bordas.']
        ], true)),

      h('section', { class: 'man-bloco' },
        h('h4', null, '3. Montando a celebração em 4 passos'),
        elTabelaManual(['Etapa', 'Ação na tela', 'O que conferir'], [
          ['Passo 1', 'Criar ou duplicar missa', 'Clique em Nova missa ou Duplicar missa. Escreva o horário (ex.: Sáb 19h) e escolha a data: celebração, cor, Glória, Creio e Salmo entram sozinhos. Confira no cartão se o dia da liturgia está certo (sábado à noite = domingo).'],
          ['Passo 2', 'Escolher cantos e tons', 'Toque em ✨ Montar automático para receber sugestões, ou clique em Escolher…, filtre por Tempo litúrgico ou Com/Sem cifra, confira o selo ⏱ de uso recente, clique em ▶ Ouvir se precisar, cole cifra (+ ✨ Limpar) e ajuste o tom em − / +.'],
          ['Passo 3', 'Salmo, Partes extras e Avisos', 'O Salmo já vem com refrão e estrofes; escolha só a ♪ Melodia. Precisa de mais uma música ou oração em qualquer lugar? Clique em "+ Adicionar parte" ou no "+" da linha (↑ ↓ ✎ ×). Ative Avisos com 🖼️ Imagens 16:9 se houver.'],
          ['Passo 4', 'Conferir, compartilhar e palco', 'Toque em ✅ Pronto para a missa? e resolva o que aparecer. Use 🔗 Compartilhar para mandar o link único da missa (ou link direto p/ banda seguir ao vivo sem cadastro), baixe .pptx / Caderno de Cifras (com 🎤 Só letra) ou abra o Modo Palco.']
        ])),

      h('section', { class: 'man-bloco' },
        h('h4', null, '4. Banco em 3 Abas (Músicas, Melodias e Fixas): do texto ao slide'),
        h('p', null, 'O Banco é dividido em ', h('strong', null, '🎵 Músicas'), ' (com link do YouTube e ✨ Limpar para CifraClub), ', h('strong', null, '🎶 Melodias'), ' (cifras-base de Salmo e Aclamação com ', h('span', { class: 'man-code' }, '{{REFRAO}}'), ' e ', h('span', { class: 'man-code' }, '{{ESTROFES}}'), ') e ', h('strong', null, '📜 Fixas'), ' (orações sem cifra, com Texto completo só para o músico):'),
        figBox('Figura 3 — Do texto no Banco ao slide no projetor (16:9)', svgManualFig2(), 'Figura 3 — Formatação automática 16:9: fundo preto, Arial branca em maiúsculas e destaques na cor litúrgica.')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '5. Conhecendo a tela do Modo Palco'),
        h('p', null, 'O Modo Palco abre sempre em ', h('strong', null, 'Local · Ensaio'), ' e reúne cifra transposta, Capotraste individual, modo Só cifra (C), filtro ♪ Só músicas e projeção profissional:'),
        figBox('Figura 4 — Layout atualizado do Modo Palco', svgManualFig3(), 'Figura 4 — Modo Palco com seletor de sala, Capotraste, Só cifra (C), Espera (W), Aviso no rodapé, Tela preta (B) e Modo Pedal (M).'),
        h('ol', null,
          h('li', null, h('strong', null, 'Transmitir Telão (por sala): '), 'escolha a sala, digite o código de 4 dígitos exibido no projetor e acompanhe a confirmação · Telão ✓.'),
          h('li', null, h('strong', null, 'Espera (W), Aviso e Só cifra (C): '), 'exiba o brasão antes da missa, dispare aviso no rodapé ou esconda os slides com C (ideal para a banda em Seguir ao vivo).'),
          h('li', null, h('strong', null, 'Controles da cifra e Capotraste: '), 'mude o tom da missa (− / +) ou ative Capo 1–7 só no seu aparelho, ajuste letra (A− / A+), 2 colunas, ▶ Ouvir ou rolagem automática (▶ Rolar).'),
          h('li', null, h('strong', null, 'Destaque automático + ♪ Só músicas: '), 'a estrofe atual acende sozinha, também nas partes fixas (Creio, Oração Eucarística), e o filtro ♪ Só músicas no roteiro permite pular direto entre os cantos no ensaio.'),
          h('li', null, h('strong', null, 'Início (I), Refrão (F) e Estrofe (E): '), 'volte ao começo da música, repita o refrão ou vá para a próxima estrofe que falta.'),
          h('li', null, h('strong', null, 'Navegação e Modo Pedal (M): '), 'avance com botões, swipe no celular, setas/Espaço do teclado ou mouse/pedal no pé.'))),

      h('section', { class: 'man-bloco' },
        h('h4', null, '6. Ajustes em 6 Abas e Detector de Duplicadas (Coord. e Admin)'),
        figBox('Figura 5 — Tela de Ajustes organizada em abas', svgAjustesAbas(), 'Figura 5 — Coordenadores/Admins gerenciam Slides, Roteiro, Telão/Salas, Usuários e Backup (com Lixeira e Verificar duplicadas).')),

      h('section', { class: 'man-bloco' },
        h('h4', null, '7. Checklist rápido — 10 minutos antes da Missa'),
        h('ul', { class: 'man-check' },
          [
            ['No projetor/TV Box: ', 'abrir o link da sala certa (#telao/matriz), ativar Tela cheia (F), conferir Margem (overscan) se necessário e anotar o código de 4 dígitos.'],
            ['No aparelho do músico: ', 'conferir login na conta aprovada e abrir sua missa em Missas anteriores → Minhas missas.'],
            ['Pronto para a missa? ', 'tocar no botão ✅ em Montar missa e resolver o que aparecer em "Resolver antes" (parte vazia, Salmo de outro dia, slide cortando).'],
            ['Conferir avisos e tons: ', 'olhar os avisos paroquiais e se os tons e melodias são os do ensaio.'],
            ['Conectar ao Telão: ', 'abrir Modo Palco → Transmitir Telão → escolher a sala → digitar os 4 dígitos e testar 2 slides (confirmar · Telão ✓).'],
            ['Deixar pronto para iniciar: ', 'ativar Espera (W) com o brasão da paróquia ou Tela preta (B) até começar a celebração.'],
            ['Demais músicos da banda: ', 'abrir o link compartilhado (#missa/.../seguir — funciona mesmo sem cadastro!), ativar Só cifra (C) e ajustar seu Capotraste (quebra automática de linhas no celular!).'],
            ['Ao encerrar a missa: ', 'fechar o Modo Palco para liberar a sala automaticamente para a equipe da missa seguinte.']
          ].map(function (it) {
            return h('li', null, h('label', null, h('input', { type: 'checkbox' }), h('span', null, h('strong', null, it[0]), it[1])));
          }))));
  }

  function criarGuiaBolsoEl() {
    const pq = paroquia();
    const brasao = $('#brasao');
    const appNm = pq.appNome || PAROQUIA_PADRAO.appNome;
    const parNm = pq.nome || PAROQUIA_PADRAO.nome;
    const parSub = pq.subtitulo || '';
    const kb = function (t) { return h('kbd', { class: 'bolso-kbd' }, t); };

    const faceFrente = h('section', { class: 'bolso-face' },
      h('header', { class: 'bolso-head' },
        brasao ? h('img', { class: 'bolso-brasao', src: brasao.src, alt: '' }) : null,
        h('div', { class: 'bolso-head-txt' },
          h('small', null, parNm + (parSub ? (' · ' + parSub) : '')),
          h('strong', null, appNm + ' · Guia de Bolso (' + APP_VERSAO + ')'),
          h('span', null, 'Site: ' + siteOficialCurto() + '   |   Salas: ' + resumoSalasTexto())),
        h('span', { class: 'bolso-pag' }, 'PÁG. 1 · FRENTE')),

      h('div', { class: 'bolso-bloco bolso-destaque' },
        h('h5', null, '✓ Checklist rápido — 5 minutos antes da Missa'),
        h('div', { class: 'bolso-check-grid' },
          h('span', null, '☐ Projetor no link da sala (#telao/matriz) + Tela cheia (F)'),
          h('span', null, '☐ Confirmar "pronto p/ transmitir" e anotar código 4 dígitos'),
          h('span', null, '☐ Abrir sua missa e tocar em ✅ Pronto para a missa?'),
          h('span', null, '☐ Modo Palco → Transmitir Telão → testar 2 slides (· Telão ✓)'),
          h('span', null, '☐ Deixar em Espera (W) ou Tela preta (B) até começar'),
          h('span', null, '☐ Ao terminar: fechar Modo Palco para liberar a sala'))),

      h('div', { class: 'bolso-cols' },
        h('div', { class: 'bolso-bloco' },
          h('h5', null, '📡 Projeção Sem Fio (TV Box / 2º PC / Celular)'),
          h('ol', null,
            h('li', null, 'No projetor: abra ', h('strong', null, '#telao/matriz'), ' e aperte ', kb('F'), ' (Tela cheia).'),
            h('li', null, 'Cortou bordas? Mexa o mouse e ajuste ', h('strong', null, 'Margem − / +'), '.'),
            h('li', null, 'No seu aparelho: ', h('strong', null, 'Modo Palco → Transmitir Telão'), '.'),
            h('li', null, 'Escolha a sala (🟢 Projetor ligado) e digite os ', h('strong', null, '4 dígitos'), '.'))),
        h('div', { class: 'bolso-bloco' },
          h('h5', null, '🔌 Projeção por Cabo HDMI (Sem Internet)'),
          h('ol', null,
            h('li', null, 'Conecte o cabo HDMI no notebook e aperte ', kb('Win + P'), '.'),
            h('li', null, 'Escolha ', h('strong', null, 'Estender'), ' (nunca Duplicar).'),
            h('li', null, 'No Modo Palco, clique em ', h('strong', null, 'HDMI'), ' no topo.'),
            h('li', null, 'Arraste a janela preta para o projetor e clique em ', h('strong', null, 'Tela cheia'), '.')))),

      h('div', { class: 'bolso-bloco' },
        h('h5', null, '🎼 Montar a Missa sem Retrabalho (Destaques da ' + APP_VERSAO + ')'),
        h('div', { class: 'bolso-cols-txt' },
          h('ul', null,
            h('li', null, h('strong', null, 'Horário + Data: '), 'celebração, cor, Glória, Creio e Salmo entram sozinhos. ', h('strong', null, 'Sábado à noite = domingo.')),
            h('li', null, h('strong', null, '✨ Montar automático: '), 'sugere cantos só para as partes vazias. Troque ou aceite.'),
            h('li', null, h('strong', null, 'Salmo e Aclamação: '), 'já vêm do dia; escolha só a ♪ Melodia e o Aleluia. Estrofes não vão ao telão.')),
          h('ul', null,
            h('li', null, h('strong', null, '+ Adicionar parte: '), 'clique no ', h('strong', null, '+'), ' de qualquer linha para inserir música extra ou parte fixa em qualquer posição (↑ ↓ ✎ ×).'),
            h('li', null, h('strong', null, '🔗 Compartilhar: '), 'gera o link único da missa (', h('strong', null, '#missa/…'), ') e o link direto da banda (', h('strong', null, '/seguir'), ').'),
            h('li', null, h('strong', null, 'Avisos & Repertório: '), 'insira 🖼️ Imagens 16:9, puxe 📢 Avisos da Semana e veja ', h('strong', null, '📊 Meu repertório'), '.')))),

      h('div', { class: 'bolso-bloco' },
        h('h5', null, '⌨️ Atalhos Essenciais (Modo Palco, Pedal & App)'),
        elTabelaManual(['Atalho / Gesto', 'Ação imediata'], [
          ['→  ·  Espaço  ·  Enter  ·  PageDown', 'Próximo slide (no celular/tablet: deslize o dedo para a esquerda na prévia)'],
          ['←  ·  Backspace  ·  PageUp  ·  Home/End', 'Slide anterior (Home = capa da missa · End = último slide)'],
          ['I  |  F  |  E', 'Início da música  |  Refrão  |  Próxima estrofe'],
          ['L  |  C  |  W  |  B (ou .)', 'Abre/oculta 📋 Roteiro  |  Só cifra  |  Espera (brasão)  |  Tela preta'],
          ['R  |  M (Modo Pedal USB / mouse no pé)', 'Auto-rolar cifra (1x–5x)  |  Pedal: esq. avança · dir. volta · meio tela preta'],
          ['Ctrl + K (no app)  |  Esc', 'Busca rápida em músicas e missas  |  Sai do Pedal ou fecha o Modo Palco']
        ], true)));

    const faceVerso = h('section', { class: 'bolso-face' },
      h('header', { class: 'bolso-head bolso-head-slim' },
        h('div', { class: 'bolso-head-txt' },
          h('strong', null, 'Banda, Emergências (SOS), Liturgia & Banco'),
          h('span', null, 'Guarde plastificado junto à mesa de som, notebook ou pedestal dos músicos')),
        h('span', { class: 'bolso-pag' }, 'PÁG. 2 · VERSO')),

      h('div', { class: 'bolso-bloco bolso-sos' },
        h('h5', null, '🚨 SOS no Meio da Missa — Resolva em 5 Segundos'),
        elTabelaManual(['Situação inesperada', 'O que fazer na hora'], [
          ['Padre puxou um canto fora do roteiro', 'No Modo Palco, clique em "📋 Roteiro" (L) → "+ Canto extra", busque o canto e projete sem sair do ar.'],
          ['Repetir o refrão ou recomeçar o canto', 'Modo Palco: botões "Refrão" (F) e "⏮ Início" (I).'],
          ['Wi-Fi da igreja caiu ou oscilou', 'NÃO feche a aba! O cache PWA segura a missa e reconecta sozinho (ou conecte o cabo clicando em HDMI).'],
          ['Sala aparece ocupada por outra equipe', 'Feche o Modo Palco no aparelho anterior, aguarde 60s sem sinal (libera sozinho) ou peça a um Admin assumir.'],
          ['Texto cortando nas bordas da TV/projetor', 'Mova o mouse na tela do Telão Remoto e reduza "Margem − / +" para 94% ou 92% (fica salvo no aparelho).'],
          ['iPhone não deixa instalar na tela inicial', 'Abra o endereço direto no Safari (nunca dentro do WhatsApp) → Compartilhar (□↑) → Tela de Início.']
        ], true)),

      h('div', { class: 'bolso-cols' },
        h('div', { class: 'bolso-bloco' },
          h('h5', null, '🎸 Banda sem Cadastro & Caderno A4'),
          h('ul', null,
            h('li', null, h('strong', null, 'Seguir ao vivo grátis: '), 'músicos sem login abrem ', h('strong', null, '#missa/…/seguir'), ' e a cifra muda junto com o telão.'),
            h('li', null, h('strong', null, 'Capo individual: '), 'ative ', kb('C'), ' (Só cifra) e escolha ', h('strong', null, 'Capo 1–7'), ' só no seu celular (quebra inteligente sem cortar linhas!).'),
            h('li', null, h('strong', null, 'Caderno de Cifras: '), 'exporta PDF A4 com brasão e índice, Word (.docx), .html offline e ', h('strong', null, '🎤 Só letra'), ' para cantores.'))),
        h('div', { class: 'bolso-bloco' },
          h('h5', null, '📖 Liturgia Relâmpago (Missal 3ª ed.)'),
          elTabelaManual(['Tempo', 'Cor', 'Glória', 'Aleluia'], [
            ['Comum', 'Verde', 'Sim', 'Sim'],
            ['Advento', 'Roxo', 'Não', 'Sim'],
            ['Quaresma', 'Roxo', 'Não', 'Não*'],
            ['Natal / Páscoa', 'Branco', 'Sim', 'Sim']
          ]),
          h('p', { class: 'bolso-nota' }, h('strong', null, 'Textos imutáveis: '), 'Santo, Cordeiro, Glória e Salmo seguem o Missal oficial. *Na Quaresma: "Louvor e glória a ti, Senhor, Cristo, Palavra de Deus!".'))),

      h('div', { class: 'bolso-cols' },
        h('div', { class: 'bolso-bloco' },
          h('h5', null, '✏️ Marcas Rápidas no Banco'),
          elTabelaManual(['Digite', 'Resultado no slide / cifra'], [
            ['Linha vazia  |  _', 'Novo slide  |  Linha em branco no mesmo slide'],
            ['*linha  |  {trecho}', 'Negrito (refrão/povo)  |  Destaque colorido'],
            ['# título  |  > padre', 'Título no topo  |  Fala do padre (itálico)'],
            ['---  |  ✨ Limpar', 'Slide preto (pausa)  |  Limpa cifra do CifraClub']
          ], true)),
        h('div', { class: 'bolso-bloco' },
          h('h5', null, '👥 Banco em 3 Abas & Permissões'),
          h('ul', null,
            h('li', null, h('strong', null, '3 Abas: '), '🎵 Músicas · 🎶 Melodias (Salmo/Aclamação) · 📜 Fixas (com Texto completo só p/ músico).'),
            h('li', null, h('strong', null, 'Visitante (sem login): '), 'vê tudo, baixa .pptx/cifras e usa Seguir ao vivo.'),
            h('li', null, h('strong', null, 'Músico aprovado: '), 'cria suas missas, duplica roteiros e projeta em salas livres.'),
            h('li', null, h('strong', null, 'Coord. / Admin: '), 'edita ★ Oficiais e Ajustes; Admin aprova contas e assume telão.')))),

      h('footer', { class: 'bolso-foot' },
        h('span', null, parNm + (parSub ? (' · ' + parSub) : '')),
        h('span', null, 'Dúvidas? Abra Como usar → Dúvidas rápidas ou Tour Guiado')));

    return h('div', { class: 'bolso-grid' }, faceFrente, faceVerso);
  }

  function textoMensagemWhatsApp(tipo) {
    const pq = paroquia();
    const appNm = pq.appNome || PAROQUIA_PADRAO.appNome;
    const parNm = pq.nome || PAROQUIA_PADRAO.nome;
    const siteUrl = siteOficialUrl();
    const linkTelao = linkTelaoPrincipal();
    const salaPri = nomeDaSala(salaPadraoId());
    const outrasSalas = salasTelao().slice(1).map(function (s) { return '#telao/' + s.id; }).join(' ou ');
    if (tipo === 'projetor') {
      return [
        '📺 *Instruções rápidas — PC / TV Box do Projetor*',
        '',
        '🔗 Link (' + salaPri + '): ' + linkTelao,
        outrasSalas ? ('🔗 Outras salas: troque o final por ' + outrasSalas) : '',
        '',
        '1️⃣ Abra o link exato da sala acima no navegador do projetor, TV Box ou 2º celular (salve nos favoritos — se digitar errado, o app abre o seletor de salas válidas).',
        '2️⃣ Clique em *Tela cheia* (ou aperte *F* / dê dois cliques). A barra some sozinha em 4 segundos e a tela não entra em descanso.',
        '3️⃣ Se a imagem cortar nas bordas da TV/parede, mova o mouse e ajuste *Margem − / +* (86% a 100%) na barra superior — fica salvo no aparelho.',
        '4️⃣ Aguarde aparecer *pronto p/ transmitir* e passe o *código de 4 dígitos* exibido abaixo do brasão para o músico conectar em *Modo Palco → Transmitir Telão* (já detecta automaticamente em tempo real!).',
        '5️⃣ Na troca entre missas seguidas não precisa mexer no projetor: assim que a 1ª equipe fecha o Modo Palco, o brasão e o código voltam sozinhos!'
      ].join('\n');
    }
    if (tipo === 'curta') {
      return [
        '🎶 *Lembrete rápido — ' + appNm + '*',
        '',
        '🔗 Sistema: ' + siteUrl,
        '📺 Telão (' + salaPri + '): ' + linkTelao,
        '',
        '✅ *10 minutos antes da missa:*',
        '1. Confira que está logado (*👤 Entrar*) e abra sua missa em *Missas anteriores → Minhas missas*.',
        '2. Toque em *✅ Pronto para a missa?* e resolva o que aparecer. Confira também os tons das cifras.',
        '3. No projetor, confira se o link *#telao/matriz* está em *Tela cheia (F)* e veja o *código de 4 dígitos* abaixo do brasão.',
        '4. No seu aparelho, abra *Modo Palco → Transmitir Telão*, escolha a sala, digite os 4 dígitos e teste 2 slides (*· Telão ✓*).',
        '5. Demais músicos da banda (mesmo sem cadastro!): abram o link da missa (*🔗 Compartilhar*), liguem *Seguir ao vivo*, ativem *Só cifra (C)* e ajustem seu *Capo*!',
        '6. Ao terminar a missa, feche o *Modo Palco* para liberar o projetor para a equipe seguinte.',
        '',
        '💡 Dúvidas? Abra a aba *Como usar* (Manual Completo, Guia de Bolso e *Tour guiado*!).'
      ].join('\n');
    }
    return [
      '⛪ *' + appNm + ' — ' + parNm + ' (' + APP_VERSAO + ')*',
      '',
      'Pessoal, o nosso sistema de slides e cifras foi atualizado com várias melhorias para montagem, ensaio e projeção:',
      '🔗 Site oficial: ' + siteUrl,
      '📺 Telão (' + salaPri + '): ' + linkTelao,
      '',
      '✨ *Novidades desta versão:*',
      '• Escolha a *data* e o app preenche celebração, cor, Glória, Creio e *Salmo do dia* sozinho.',
      '• Missa de *sábado à noite já usa a liturgia de domingo*, inclusive o Salmo.',
      '• *✨ Montar automático* sugere cantos do banco, e *✅ Pronto para a missa?* mostra o que falta.',
      '• No Modo Palco: botões *Início da música (I)*, *Refrão (F)* e *Estrofe (E)*.',
      '• Creio, Oração Eucarística e outras partes fixas agora *acendem trecho por trecho* no Modo Palco. A fala do padre aparece só para os músicos.',
      '',
      '👤 *1. Acesso fácil, Link único e Montagem flexível:*',
      '• Na 1ª visita o site já abre boas-vindas com *Tour Guiado*! Mesmo sem cadastro, qualquer músico abre o link único da missa (*🔗 Compartilhar*), baixa cifras e acompanha em *Seguir ao vivo*.',
      '• Para editar missas e projetar, entre em *👤 Entrar* (Google ou e-mail — aprovação única pelo Admin).',
      '• Novo *+ Adicionar parte* (e botão *+* em cada linha): insira músicas adicionais ou partes fixas em qualquer posição da missa!',
      '',
      '🎵 *2. Guia Litúrgico, Banco em 3 abas e Novo Caderno de Cifras:*',
      '• Aba *📖 Liturgia* com os textos imutáveis e as regras de cada tempo.',
      '• Banco em *🎵 Músicas*, *🎶 Melodias* (Salmo/Aclamação) e *📜 Fixas*, com *✨ Limpar* CifraClub e *Estrofes só p/ músico*.',
      '• Novo *Caderno de Cifras*: Índice no topo, Capotraste individual, Observações e modo *🎤 Só letra* para cantores (PDF, Word .docx e .html offline).',
      '',
      '📺 *3. Modo Palco mobile e Telão multi-salas (Sem Fio ou HDMI):*',
      '• Cifras com *quebra inteligente no celular* (não corta frases ao aumentar a letra em A+!).',
      '• No projetor/TV Box/celular: motor híbrido REST + Tempo Real detecta na hora e reconecta sozinho se o Wi-Fi oscilar.',
      '• No *Modo Palco*: *📋 Roteiro* recolhível (L) com *+ Canto extra*, *Transmitir Telão* (4 dígitos), *HDMI* sem internet, *Capo*, *Só cifra (C)* e *Pedal (M)*.',
      '',
      '📚 *Dúvidas?* Abra a aba *Como usar* do próprio site — tem passo a passo com imagens, *Tour guiado* na tela, *Manual Completo* e *Guia de Bolso* em PDF!'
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
          aba === 'bolso' ? h('p', { class: 'apagado', style: 'font-size:.88rem' }, 'Atualizado (' + APP_VERSAO + ') com Guia Litúrgico, Aclamação com Aleluia automático, partes adicionais, link único por missa, Caderno Editorial (Índice/Capo/Só letra), Canto extra, Avisos com Imagem, aba ⛪ Paróquia, Banco em 3 abas e Telão multi-salas. Ao imprimir/salvar PDF, Frente e Verso saem em 2 páginas.') : null,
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
              h('button', { class: 'bt mini' + (modeloWpp === 'curta' ? ' primario' : ''), type: 'button', onclick: function () { modeloWpp = 'curta'; desenhar(); } }, 'Lembrete antes da missa'),
              h('button', { class: 'bt mini' + (modeloWpp === 'projetor' ? ' primario' : ''), type: 'button', onclick: function () { modeloWpp = 'projetor'; desenhar(); } }, 'Instruções Projetor / TV Box')),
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


  const DADOS_LITURGIA = {
    secoes: [
      { k: 'tudo', nome: 'Tudo' },
      { k: 'fixos', nome: 'Ordinário e Textos Imutáveis' },
      { k: 'hierarquia', nome: 'Hierarquia e Critérios' },
      { k: 'momentos', nome: 'Momentos da Missa' },
      { k: 'tempos', nome: 'Ano Litúrgico e Cores' },
      { k: 'praticas', nome: 'Postura e Projeção' }
    ],
    textosImutaveis: [
      {
        titulo: 'Ato Penitencial e Kyrie',
        ref: 'IGMR 51–52 · 3ª ed. Missal Romano',
        regra: '3 fórmulas oficiais',
        texto: 'O Missal prevê 3 fórmulas: (1ª) "Confesso a Deus..." seguida do Kyrie ("Senhor, tende piedade"); (2ª) diálogo breve + Kyrie; (3ª) três invocações tropadas que JÁ incluem "Senhor, tende piedade" — neste caso não se repete o Kyrie depois. Havendo Aspersão da água (especialmente no Tempo Pascal), ela substitui o Ato Penitencial e também omite o Kyrie.'
      },
      {
        titulo: 'Glória (Hino de Louvor)',
        ref: 'IGMR 53 · 3ª ed. Missal Romano',
        regra: 'Texto integral imutável',
        texto: 'Hino antiquíssimo da Igreja: nunca parafrasear nem substituir por canto de louvor genérico. Atenção à tradução da 3ª edição (CNBB): "e paz na terra aos homens por ele amados" e "Vós que tirais o pecado do mundo, tende piedade de nós... acolhei a nossa súplica". Canta-se nos domingos (fora Advento/Quaresma), Solenidades e Festas; omite-se em dias de semana e Memórias.'
      },
      {
        titulo: 'Salmo Responsorial',
        ref: 'IGMR 61 · Lecionário',
        regra: 'Palavra de Deus proclamada',
        texto: 'Parte integrante da Liturgia da Palavra em diálogo direto com a 1ª Leitura. Nunca substituir por música religiosa comum. Somente em real necessidade pastoral pode-se recorrer aos Salmos comuns previstos no Lecionário para cada tempo. Deve ser proclamado/cantado do ambão (ou lugar digno) com voz clara acima dos instrumentos.'
      },
      {
        titulo: 'Aclamação ao Evangelho e Sequências',
        ref: 'IGMR 62–64 · Lecionário',
        regra: 'Versículo próprio obrigatório',
        texto: 'Acolhe Cristo presente no Evangelho, sempre com o versículo do dia entre os refrãos. Se não for cantada, pode ser omitida (IGMR 63c). Na Quaresma nunca se canta "Aleluia" — use uma das 4 fórmulas oficiais do Lecionário ("Glória e louvor a vós, ó Cristo", "Glória a vós, ó Cristo, Verbo de Deus", "Louvor e glória a ti, Senhor, Cristo, Palavra de Deus" ou "Louvor a vós, ó Cristo, Rei da eterna glória"). Sequências vêm ANTES do Aleluia: obrigatórias na Páscoa e Pentecostes; facultativas em Corpus Christi e N. Sra. das Dores.'
      },
      {
        titulo: 'Santo (Sanctus)',
        ref: 'IGMR 79b · 3ª ed. Missal Romano',
        regra: 'Letra 100% imutável',
        texto: 'Faz parte da Oração Eucarística — é a aclamação da assembleia unida aos anjos e santos. Jamais alterar palavras ou inserir refrões livres. Texto oficial: "Santo, Santo, Santo, Senhor, Deus do universo. O céu e a terra proclamam a vossa glória. Hosana nas alturas! Bendito o que vem em nome do Senhor. Hosana nas alturas!".'
      },
      {
        titulo: 'Aclamação Memorial e Grande Amém',
        ref: 'IGMR 79d, 79h · 3ª ed. Missal Romano',
        regra: 'Fórmulas da 3ª edição',
        texto: 'Após o convite do celebrante ("Mistério da fé!" / "...e do amor!" / "...para a salvação do mundo!"), usar estritamente uma das 3 respostas oficiais: (1) "Anunciamos, Senhor, a vossa morte e proclamamos a vossa ressurreição. Vinde, Senhor Jesus!"; (2) "Todas as vezes que comemos deste pão e bebemos deste cálice, anunciamos, Senhor, a vossa morte, enquanto esperamos a vossa vinda!"; (3) "Salvador do mundo, salvai-nos, vós que nos libertastes pela cruz e ressurreição.". A Doxologia ("Por Cristo, com Cristo...") é só dos sacerdotes; a assembleia responde o Grande Amém com vigor.'
      },
      {
        titulo: 'Pai-Nosso e Cordeiro de Deus (Agnus Dei)',
        ref: 'IGMR 81–83 · 3ª ed. Missal Romano',
        regra: 'Fidelidade no Rito da Comunhão',
        texto: 'O Pai-Nosso é oração dominical intocável — evite melodias que mudem ou acrescentem palavras ao texto oficial. O gesto da paz é breve e não exige canto (IGMR 82). O Cordeiro de Deus acompanha a fração do pão ("Cordeiro de Deus, que tirais o pecado do mundo, tende piedade de nós / dai-nos a paz"): nunca troque por outro canto; pode ser repetido enquanto durar a fração, sempre encerrando com "dai-nos a paz".'
      }
    ],
    hierarquia: [
      {
        grau: '1º Grau · Prioridade máxima',
        classe: 'prio',
        ref: 'Musicam Sacram 29 · Doc. 79 CNBB',
        itens: 'Diálogos litúrgicos, Aclamações (Amém final, Aclamação ao Evangelho, Santo, Aclamação Memorial), Salmo Responsorial e Pai-Nosso.',
        nota: 'Se a equipe for reduzida ou a celebração mais simples, priorize cantar primeiro estes momentos — são o coração dialogal da Missa.'
      },
      {
        grau: '2º Grau · Muito recomendável',
        classe: 'medio',
        ref: 'Musicam Sacram 30 · IGMR 47, 86',
        itens: 'Ordinário da Missa (Kyrie, Glória, Cordeiro de Deus) e os dois grandes cantos processionais (Canto de Entrada e Canto de Comunhão).',
        nota: 'Acompanham ritos comunitários de abertura, louvor, fração do pão e procissão eucarística.'
      },
      {
        grau: '3º Grau · Complementar / Opcional',
        classe: 'opc',
        ref: 'Musicam Sacram 31 · IGMR 74, 88',
        itens: 'Preparação das Oferendas (pode ser instrumental ou silêncio), Ação de Graças (o silêncio sagrado já cumpre o rito) e Canto Final / Envio.',
        nota: 'O Missal não exige canto de envio nem pós-comunhão; nunca sacrifique o Salmo ou o Santo para sobrar tempo para estes.'
      }
    ],
    criterios: [
      {
        titulo: 'Critério Litúrgico',
        ref: 'SC 112 · Doc. 79 CNBB',
        texto: 'A letra deve ser teologicamente fiel às Escrituras e à função do rito naquele momento (ex.: Ofertório fala de oferta/partilha, não de consagração já feita; Comunhão é eucarístico e ligado ao Evangelho).'
      },
      {
        titulo: 'Critério Musical',
        ref: 'IGMR 40–41 · Musicam Sacram 4',
        texto: 'Melodia digna, bela e em tonalidade acessível à voz média da assembleia — nem grave demais, nem aguda demais. Evite arranjos teatrais ou andamentos que impeçam o povo de cantar junto.'
      },
      {
        titulo: 'Critério Pastoral',
        ref: 'SC 14, 30 · Doc. 79 CNBB',
        texto: 'Valoriza o caráter comunitário ("nós", Igreja reunida) em vez de letras excessivamente individualistas, promovendo a participação plena, consciente e ativa de toda a assembleia.'
      }
    ],
    momentos: [
      {
        parte: '1. Canto de Entrada',
        ref: 'IGMR 47–48',
        papel: 'Abre a celebração, promove a união da assembleia, introduz no mistério do tempo ou festa e acompanha a procissão de entrada.',
        evitar: 'Evite cantos intimistas ("só eu e Jesus") ou fora do tempo litúrgico. Encerre logo que o celebrante chegar ao altar e o beijar/incensar.'
      },
      {
        parte: '2. Ato Penitencial / Aspersão',
        ref: 'IGMR 51–52',
        papel: 'Prepara o coração para os sagrados mistérios reconhecendo a misericórdia de Deus (ou recorda o Batismo na Aspersão pascal).',
        evitar: 'Na 3ª fórmula (com tropos cantados), não repita o Kyrie depois. Evite canções genéricas que não seguem o rito do Missal.'
      },
      {
        parte: '3. Aclamação à Palavra (Refrão Meditativo)',
        ref: 'Pastoral no Brasil · Doc. 79',
        papel: 'Não é um canto obrigatório do Missal. Quando utilizado antes da 1ª Leitura, cria clima breve de escuta e recolhimento.',
        evitar: 'Deve ser brevíssimo (apenas 1 refrão curto e meditativo), nunca longo ou agitado concorrendo com a Aclamação ao Evangelho.'
      },
      {
        parte: '4. Salmo Responsorial',
        ref: 'IGMR 61',
        papel: 'Resposta orante à 1ª Leitura. Melodia simples e clara para que a assembleia cante o refrão com facilidade e entenda cada estrofe.',
        evitar: 'Nunca substitua o Salmo do dia por outro canto comum; não deixe instrumentos altos abafando a voz do salmista.'
      },
      {
        parte: '5. Aclamação ao Evangelho (+ Sequência)',
        ref: 'IGMR 62–64',
        papel: 'Aclama o Cristo vivo que vai falar no Evangelho. Inclua sempre o versículo próprio do dia; Sequências obrigatórias vêm ANTES do Aleluia.',
        evitar: 'Na Quaresma, JAMAIS cante "Aleluia". Se a Aclamação não for cantada, a rubrica permite omiti-la (IGMR 63c).'
      },
      {
        parte: '6. Preparação das Oferendas (Ofertório)',
        ref: 'IGMR 73–74',
        papel: 'Acompanha a procissão do pão, do vinho e das ofertas para os pobres e a Igreja, expressando trabalho humano, partilha e entrega.',
        evitar: 'O pão e o vinho ainda não foram consagrados: evite cantos que falam da Eucaristia já consagrada. Termine assim que o altar estiver pronto.'
      },
      {
        parte: '7. Rito da Paz e Fração do Pão (Cordeiro)',
        ref: 'IGMR 82–83',
        papel: 'O gesto da paz é sóbrio e breve. O Cordeiro de Deus acompanha a fração do pão consagrado e a imixtão no cálice.',
        evitar: 'Não substitua o Cordeiro por "canto da paz" e não prolongue abraços interrompendo o rito. Encerre o Cordeiro sempre com "dai-nos a paz".'
      },
      {
        parte: '8. Canto de Comunhão',
        ref: 'IGMR 86–87',
        papel: 'Começa quando o sacerdote comunga e acompanha a procissão dos fiéis, expressando união em Cristo e ecoando o Evangelho do dia.',
        evitar: 'Evite cantos agitados ou substituir o canto eucarístico por canto mariano (deixe cantos a Nossa Senhora para o Envio ou Ação de Graças).'
      },
      {
        parte: '9. Silêncio Sagrado, Ação de Graças e Envio',
        ref: 'IGMR 45, 88, 90',
        papel: 'O silêncio após a comunhão é momento precioso de intimidade com Deus. O canto final envia a comunidade em missão com alegria.',
        evitar: 'O canto pós-comunhão é opcional e deve ser breve/orante. Nunca toque o canto final antes da bênção e da despedida ("Ide em paz...").'
      }
    ],
    tabelaTempos: [
      { tempo: 'Tempo Comum (Domingos)', cor: 'Verde', hex: '#1E6046', gloria: 'Sim', aleluia: 'Sim', creio: 'Sim', obs: 'Canto comunitário equilibrado, em sintonia com o Evangelho do domingo.' },
      { tempo: 'Tempo Comum (Semana / Memórias)', cor: 'Verde / próprio', hex: '#1E6046', gloria: 'Não', aleluia: 'Sim', creio: 'Não', obs: 'Celebração mais simples; priorizar aclamações, Salmo e Comunhão.' },
      { tempo: 'Advento', cor: 'Roxo (Rosa 3º Dom)', hex: '#5B3E8C', gloria: 'Não*', aleluia: 'Sim', creio: 'Sim (Dom)', obs: 'Espera vigilante; moderação instrumental (IGMR 313). Não antecipar cantos de Natal. *Glória só em Solenidades/Festas.' },
      { tempo: 'Tempo do Natal', cor: 'Branco / Ouro', hex: '#C99716', gloria: 'Sim', aleluia: 'Sim', creio: 'Sim (Dom/Sol)', obs: 'Repertório festivo e luminoso celebrando a Encarnação do Senhor.' },
      { tempo: 'Quaresma', cor: 'Roxo (Rosa 4º Dom)', hex: '#5B3E8C', gloria: 'Não*', aleluia: 'Não (nunca)', creio: 'Sim (Dom)', obs: 'Conversão e sobriedade. IGMR 313: instrumentos só para sustentar o canto (exceto 4º Dom Laetare, Solenidades e Festas).' },
      { tempo: 'Tríduo Pascal (Qui / Sex / Vigília)', cor: 'Branco / Vermelho', hex: '#A4242A', gloria: 'Qui e Vigília', aleluia: 'Só na Vigília', creio: '—', obs: 'Quinta-feira Santa: instrumentos silenciam após o Glória até o Glória da Vigília Pascal. Sexta-feira Santa: sem Missa e sem instrumentos.' },
      { tempo: 'Tempo Pascal', cor: 'Branco / Ouro', hex: '#C99716', gloria: 'Sim', aleluia: 'Sim (forte)', creio: 'Sim (Dom)', obs: 'Júbilo da Ressurreição; pode usar Aspersão no Ato Penitencial. Sequência obrigatória no Domingo de Páscoa antes do Aleluia.' },
      { tempo: 'Pentecostes / Mártires', cor: 'Vermelho', hex: '#A4242A', gloria: 'Sim', aleluia: 'Sim', creio: 'Sim (Sol)', obs: 'Em Pentecostes, incluir a Sequência obrigatória (Veni Sancte Spiritus) antes da Aclamação ao Evangelho.' },
      { tempo: 'Solenidades e Festas', cor: 'Branco / Vermelho', hex: '#C99716', gloria: 'Sim (sempre)', aleluia: 'Sim*', creio: 'Sim (Sol)', obs: 'Têm Glória mesmo no Advento/Quaresma (ex.: São José, Anunciação, Imaculada). *Na Quaresma ainda omite o Aleluia.' },
      { tempo: 'Finados e Exéquias', cor: 'Roxo (ou Preto)', hex: '#5B3E8C', gloria: 'Não', aleluia: 'Sim*', creio: 'Não', obs: 'Sobriedade e esperança cristã na Ressurreição; evitar músicas profanas ou meramente sentimentais. *Fora da Quaresma.' }
    ],
    boasPraticas: [
      { ico: '👥', titulo: 'A assembleia é o coro principal', texto: 'O ministério existe para servir o canto da Igreja reunida, não para fazer apresentação. Escolha tons confortáveis para a assembleia inteira e mantenha andamento estável, sem paradinhas que confundem o povo.' },
      { ico: '🤫', titulo: 'Respeite o silêncio e a voz do padre', texto: 'O silêncio sagrado (IGMR 45) faz parte da celebração. Não faça fundo musical dedilhado nas leituras, na homilia ou durante a Oração Eucarística, salvo pedido expresso do celebrante.' },
      { ico: '🎚️', titulo: 'Voz sempre acima dos instrumentos', texto: 'Na liturgia, o texto cantado é oração. Na passagem de som, garanta vozes claras e compreensíveis acima de violão, teclado ou bateria — se o povo não entende a letra, o instrumento está alto demais.' },
      { ico: '⏰', titulo: 'Chegue cedo e teste antes do povo entrar', texto: 'Afine instrumentos, passe o som, revise os tons e conecte o Telão Remoto / Tela 2 antes do início do recolhimento. Evite testar microfone ou afinar com som aberto com a igreja já em oração.' },
      { ico: '📺', titulo: 'Projeção limpa, fiel e sem atraso', texto: 'Mantenha os slides em fundo preto com letra branca e avance 1 a 2 segundos antes da frase seguinte. Use Tela Preta (B) durante leituras, homilia e silêncios, e Tela de Espera (W) antes/depois da Missa.' },
      { ico: '🙏', titulo: 'Participação ativa e reverente no altar', texto: 'Músico também é assembleia: escute as leituras e a homilia com atenção, evite conversas paralelas ou mexer no celular durante a Consagração e aproxime-se da Comunhão com recolhimento.' }
    ]
  };

  function criarGuiaLiturgiaPrintEl() {
    const pq = paroquia();
    const brasao = $('#brasao');
    const D = DADOS_LITURGIA;
    const secTit = function (num, titulo, sub) {
      return h('div', { class: 'plit-sec-head' },
        h('span', { class: 'plit-num' }, num),
        h('div', null,
          h('h3', null, titulo),
          sub ? h('p', null, sub) : null));
    };

    return h('div', { class: 'plit-doc' },
      h('header', { class: 'plit-cab' },
        brasao ? h('img', { class: 'plit-brasao', src: brasao.src, alt: '' }) : null,
        h('div', { class: 'plit-cab-txt' },
          h('small', null, (pq.nome || PAROQUIA_PADRAO.nome) + (pq.subtitulo ? (' · ' + pq.subtitulo) : '')),
          h('h1', null, 'Guia Litúrgico para Músicos e Equipe de Projeção'),
          h('p', null, 'Referência prática fiel à 3ª Edição Típica do Missal Romano (CNBB), à Instrução Geral do Missal Romano (IGMR), à Sacrosanctum Concilium, à Musicam Sacram e ao Doc. 79 da CNBB.'))),

      h('section', { class: 'plit-sec' },
        secTit('01', 'Ordinário da Missa e Textos Imutáveis (3ª Ed. do Missal)', 'A melodia pode variar conforme a tradição e a pastoral, mas o texto oficial da Igreja deve permanecer íntegro.'),
        h('div', { class: 'plit-grid-2' },
          D.textosImutaveis.map(function (it) {
            return h('article', { class: 'plit-card plit-card-red' },
              h('div', { class: 'plit-card-top' },
                h('strong', null, it.titulo),
                h('span', { class: 'plit-badge red' }, it.regra)),
              h('div', { class: 'plit-ref' }, it.ref),
              h('p', null, it.texto));
          }))),

      h('section', { class: 'plit-sec' },
        secTit('02', 'Hierarquia dos Cantos e Critérios de Escolha', 'O que priorizar na celebração (Musicam Sacram 29–31) e os 3 critérios da CNBB (Doc. 79) para aprovar o repertório.'),
        h('div', { class: 'plit-grid-3' },
          D.hierarquia.map(function (g) {
            return h('article', { class: 'plit-card plit-card-' + g.classe },
              h('strong', null, g.grau),
              h('div', { class: 'plit-ref' }, g.ref),
              h('p', null, h('b', null, 'Cantos: '), g.itens),
              h('p', { class: 'plit-nota' }, g.nota));
          })),
        h('div', { class: 'plit-grid-3', style: 'margin-top:6pt' },
          D.criterios.map(function (c) {
            return h('article', { class: 'plit-card plit-card-gold' },
              h('strong', null, c.titulo),
              h('div', { class: 'plit-ref' }, c.ref),
              h('p', null, c.texto));
          }))),

      h('section', { class: 'plit-sec' },
        secTit('03', 'Cada Momento da Missa: Função Litúrgica e Atenções', 'Orientações rituais do Canto de Entrada ao Envio para uma celebração coerente e orante.'),
        h('div', { class: 'plit-grid-2' },
          D.momentos.map(function (mm) {
            return h('article', { class: 'plit-card plit-card-green' },
              h('div', { class: 'plit-card-top' },
                h('strong', null, mm.parte),
                h('span', { class: 'plit-ref-inline' }, mm.ref)),
              h('p', null, h('span', { class: 'plit-ok' }, 'Função: '), mm.papel),
              h('p', null, h('span', { class: 'plit-warn' }, 'Atenção: '), mm.evitar));
          }))),

      h('section', { class: 'plit-sec' },
        secTit('04', 'Ano Litúrgico, Cores, Glória, Aleluia, Creio e Instrumentos', 'Referência rápida para montar o roteiro e aplicar as regras de cada tempo (IGMR 313 e 346).'),
        h('table', { class: 'plit-table' },
          h('thead', null, h('tr', null,
            h('th', null, 'Tempo / Celebração'),
            h('th', null, 'Cor'),
            h('th', null, 'Glória'),
            h('th', null, 'Aleluia'),
            h('th', null, 'Creio'),
            h('th', null, 'Orientações musicais e instrumentais'))),
          h('tbody', null, D.tabelaTempos.map(function (r) {
            return h('tr', null,
              h('td', null, h('strong', null, r.tempo)),
              h('td', { style: 'white-space:nowrap' }, h('i', { class: 'plit-dot', style: 'background:' + r.hex }), r.cor),
              h('td', { class: r.gloria.indexOf('Não') === 0 ? 'plit-nao' : 'plit-sim' }, r.gloria),
              h('td', { class: r.aleluia.indexOf('Não') === 0 ? 'plit-nao' : 'plit-sim' }, r.aleluia),
              h('td', { class: r.creio === 'Não' ? 'plit-nao' : (r.creio.indexOf('Sim') === 0 ? 'plit-sim' : '') }, r.creio),
              h('td', null, r.obs));
          })))),

      h('section', { class: 'plit-sec' },
        secTit('05', 'Postura, Som e Projeção no Altar', 'Boas práticas essenciais para o ministério de música e para quem opera os slides.'),
        h('div', { class: 'plit-grid-2' },
          D.boasPraticas.map(function (bp) {
            return h('article', { class: 'plit-card' },
              h('strong', null, bp.titulo),
              h('p', null, bp.texto));
          }))),

      h('footer', { class: 'plit-foot' },
        h('span', null, (pq.appNome || PAROQUIA_PADRAO.appNome) + ' (' + APP_VERSAO + ') · ' + (pq.nome || PAROQUIA_PADRAO.nome)),
        h('span', null, 'Fontes: Missal Romano (3ª ed. CNBB), IGMR, SC, Musicam Sacram e Doc. 79 CNBB')));
  }

  function imprimirGuiaLiturgia() {
    imprimirManualAtualizado('Guia Liturgico para Musicos - Slides da Missa', 'imp-lit', criarGuiaLiturgiaPrintEl());
  }

  function telaLiturgia() {
    const D = DADOS_LITURGIA;
    let secSel = 'tudo';
    const filtrosEl = h('div', { class: 'guia-filtros', role: 'tablist', 'aria-label': 'Seções do guia litúrgico' });
    const corpoEl = h('div', { class: 'lit-corpo' });

    const desenhar = function () {
      limpa(filtrosEl);
      D.secoes.forEach(function (s) {
        filtrosEl.appendChild(h('button', {
          type: 'button', role: 'tab',
          class: 'guia-filtro' + (secSel === s.k ? ' sel' : ''),
          'aria-selected': secSel === s.k ? 'true' : 'false',
          onclick: function () { secSel = s.k; desenhar(); }
        }, s.nome));
      });

      limpa(corpoEl);

      if (secSel === 'tudo' || secSel === 'fixos') {
        corpoEl.appendChild(h('div', { class: 'lit-secao' },
          h('div', { class: 'lit-sec-cab' },
            h('h3', null, '01 · Ordinário da Missa e Textos Imutáveis (3ª Ed. do Missal Romano)'),
            h('p', { class: 'apagado' }, 'A melodia pode variar, mas o texto oficial da Igreja (3ª edição CNBB) não deve ser alterado, cortado nem parafraseado.')),
          h('div', { class: 'lit-grid' },
            D.textosImutaveis.map(function (it) {
              return h('article', { class: 'lit-card alerta' },
                h('div', { class: 'lit-card-topo' },
                  h('strong', null, it.titulo),
                  h('span', { class: 'lit-badge perigo' }, it.regra)),
                h('small', { class: 'lit-ref' }, it.ref),
                h('p', null, it.texto));
            }))));
      }

      if (secSel === 'tudo' || secSel === 'hierarquia') {
        corpoEl.appendChild(h('div', { class: 'lit-secao' },
          h('div', { class: 'lit-sec-cab' },
            h('h3', null, '02 · Hierarquia dos Cantos e Critérios de Escolha'),
            h('p', { class: 'apagado' }, 'Prioridade ritual segundo a Musicam Sacram (n. 29–31) e os 3 critérios da CNBB (Doc. 79) para montar um repertório digno.')),
          h('div', { class: 'lit-grid' },
            D.hierarquia.map(function (g) {
              return h('article', { class: 'lit-card lit-grau-' + g.classe },
                h('div', { class: 'lit-card-topo' }, h('strong', null, g.grau)),
                h('small', { class: 'lit-ref' }, g.ref),
                h('p', null, h('strong', { style: 'color:var(--tinta)' }, 'Cantos: '), g.itens),
                h('p', { style: 'font-style:italic' }, g.nota));
            })),
          h('div', { class: 'lit-grid' },
            D.criterios.map(function (c) {
              return h('article', { class: 'lit-card' },
                h('div', { class: 'lit-card-topo' },
                  h('strong', null, c.titulo),
                  h('small', { class: 'lit-ref' }, c.ref)),
                h('p', null, c.texto));
            }))));
      }

      if (secSel === 'tudo' || secSel === 'momentos') {
        corpoEl.appendChild(h('div', { class: 'lit-secao' },
          h('div', { class: 'lit-sec-cab' },
            h('h3', null, '03 · Cada Momento da Missa: Função Litúrgica e o que Evitar'),
            h('p', { class: 'apagado' }, 'Da procissão de entrada ao envio final — o sentido de cada canto dentro do rito romano.')),
          h('div', { class: 'lit-lista-momentos' },
            D.momentos.map(function (mm) {
              return h('article', { class: 'lit-momento' },
                h('div', { class: 'lit-card-topo' },
                  h('strong', null, mm.parte),
                  h('small', { class: 'lit-ref' }, mm.ref)),
                h('p', null, h('span', { class: 'lit-lbl ok' }, 'Função: '), mm.papel),
                h('p', null, h('span', { class: 'lit-lbl alerta' }, 'Atenção: '), mm.evitar));
            }))));
      }

      if (secSel === 'tudo' || secSel === 'tempos') {
        corpoEl.appendChild(h('div', { class: 'lit-secao' },
          h('div', { class: 'lit-sec-cab' },
            h('h3', null, '04 · Ano Litúrgico, Cores, Glória, Aleluia, Creio e Instrumentos'),
            h('p', { class: 'apagado' }, 'Em Montar missa, escolha a data: o app preenche celebração, cor, Glória, Creio e Salmo pelo calendário do Brasil. Missa de sábado à noite usa a liturgia de domingo. Na Quaresma, o refrão da Aclamação muda sozinho.')),
          h('div', { class: 'lit-tabela-wrap' },
            h('table', { class: 'lit-tabela' },
              h('thead', null, h('tr', null,
                h('th', null, 'Tempo / Celebração'),
                h('th', null, 'Cor'),
                h('th', null, 'Glória'),
                h('th', null, 'Aleluia'),
                h('th', null, 'Creio'),
                h('th', null, 'Orientações musicais e instrumentais'))),
              h('tbody', null, D.tabelaTempos.map(function (r) {
                return h('tr', null,
                  h('td', null, h('strong', null, r.tempo)),
                  h('td', { style: 'white-space:nowrap' }, h('i', { class: 'tempo-dot', style: 'background:' + r.hex + ';display:inline-block;margin-right:6px;vertical-align:middle' }), r.cor),
                  h('td', { class: r.gloria.indexOf('Não') === 0 ? 'lit-nao' : 'lit-sim' }, r.gloria),
                  h('td', { class: r.aleluia.indexOf('Não') === 0 ? 'lit-nao' : 'lit-sim' }, r.aleluia),
                  h('td', { class: r.creio === 'Não' ? 'lit-nao' : (r.creio.indexOf('Sim') === 0 ? 'lit-sim' : '') }, r.creio),
                  h('td', null, r.obs));
              }))))));
      }

      if (secSel === 'tudo' || secSel === 'praticas') {
        corpoEl.appendChild(h('div', { class: 'lit-secao' },
          h('div', { class: 'lit-sec-cab' },
            h('h3', null, '05 · Postura, Som e Projeção no Altar'),
            h('p', { class: 'apagado' }, 'Boas práticas para uma celebração participada, limpa e orante.')),
          h('div', { class: 'lit-grid' },
            D.boasPraticas.map(function (bp) {
              return h('article', { class: 'lit-card' },
                h('div', { class: 'lit-card-topo' },
                  h('strong', null, bp.ico + ' ' + bp.titulo)),
                h('p', null, bp.texto));
            }))));
      }
    };

    desenhar();

    return h('section', { class: 'lit-tela' },
      h('header', { class: 'lit-head' },
        h('div', { class: 'lit-head-txt' },
          h('h2', null, 'Guia Litúrgico para Músicos'),
          h('p', { class: 'apagado' }, 'Referência completa baseada na 3ª Edição Típica do Missal Romano (CNBB), IGMR, Sacrosanctum Concilium, Musicam Sacram e Doc. 79.')),
        h('div', { class: 'lit-head-acoes' },
          h('button', { class: 'bt', type: 'button', onclick: function () { irPara('montar'); } }, '← Montar missa'),
          h('button', { class: 'bt primario', type: 'button', onclick: imprimirGuiaLiturgia }, '🖨️ Imprimir / Salvar PDF'))),
      filtrosEl,
      corpoEl);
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
      { k: 'mobile', nome: '2. Celular (Mobile)' },
      { k: 'cifras', nome: '3. Cifras e tons' },
      { k: 'banco', nome: '4. Banco de músicas' },
      { k: 'palco', nome: '5. Projetar (Multi-salas)' },
      { k: 'grupo', nome: '6. Contas, Ajustes & Importar' }
    ];
    let trilhaSel = 'tudo';

    const PASSOS_GUIA = [
      {
        n: 1, trilha: ['missa'], secao: 'Visão geral',
        titulo: 'Entendendo a barra superior em 10 segundos',
        resumo: 'No computador as abas ficam na mesma linha do título para aproveitar toda a altura da tela; no celular o menu vai automaticamente para a barra inferior fixa.',
        img: svgMapaApp, legenda: 'Mapa da barra superior (' + APP_VERSAO + ')',
        etapas: [
          [bol(1), h('span', null, tecla('Montar missa'), ' — Tela principal. Escolhe cantos, muda tons, revisa a prévia e baixa ou projeta.')],
          [bol(2), h('span', null, tecla('Banco'), ' — Dividido em 3 abas: ', tecla('🎵 Músicas'), ', ', tecla('🎶 Melodias'), ' (Salmo/Aclamação) e ', tecla('📜 Fixas'), ' (orações sem cifra; a aba ', tecla('Texto completo'), ' guarda a oração inteira só para o músico).')],
          [bol(3), h('span', null, tecla('Importar'), ', ', tecla('📖 Liturgia'), ' e ', tecla('Ajustes*'), ' — Importa ', tecla('.pptx'), ', consulta o Guia Litúrgico para músicos e (para Coordenadores/Admins) configura os Ajustes.')],
          [bol(4), h('span', null, tecla('📺 Telão'), ' — Abre o seletor de sala (Matriz, Capela, Salão…) no PC/TV Box do projetor com código de 4 dígitos.')],
          [bol(5), h('span', null, tecla('👤 Conta'), ' — Login Google ou e-mail/senha. Sem login o app abre em ', tecla('Modo visualização'), ' com todo o banco disponível para consulta e download.')]
        ],
        dica: 'Use 🔍 ou Ctrl+K no PC para buscar qualquer música ou missa de qualquer aba. Em PCs compartilhados, sempre clique no seu nome → Sair ao terminar.',
        acao: { txt: 'Abrir Montar missa', fn: function () { irPara('montar'); } }
      },
      {
        n: 2, trilha: ['mobile'], secao: 'Celular & App (PWA)',
        titulo: 'Usando no celular e instalando na tela inicial',
        resumo: 'Layout dedicado para smartphone com barra inferior fixa, alternador Roteiro/Prévia e cache offline.',
        img: svgMobileLayout, legenda: 'Interface mobile automática com barra inferior fixa e alternador Roteiro / Prévia',
        etapas: [
          [bol(1), h('span', null, 'Em ', tecla('Montar missa'), ', use o alternador ', tecla('📋 Roteiro | 📺 Prévia'), ' (deslize o dedo para passar slides). No ', tecla('Modo Palco'), ' e no ', tecla('Caderno'), ', cifras longas quebram automaticamente sem cortar a linha na lateral do celular!')],
          [bol(2), h('span', null, 'Use a ', tecla('barra inferior fixa'), ' para alternar entre Missa, Banco, Importar, Ajustes* e Ajuda com o polegar.')],
          [bol(3), h('span', null, 'Instale como aplicativo: no ', tecla('Android (Chrome)'), ' toque em ⋮ → Adicionar à tela inicial; no ', tecla('iPhone (Safari, fora do WhatsApp)'), ' toque em Compartilhar (□↑) → Adicionar à Tela de Início.')]
        ],
        dica: 'Se o Wi-Fi da igreja cair durante a missa, não feche a aba — o cache PWA mantém a missa carregada para você continuar tocando.'
      },
      {
        n: 3, trilha: ['missa'], secao: 'Montar missa',
        titulo: 'Criar sua missa: horário, data e o app preenche o resto',
        resumo: 'Cada missa pertence a quem criou — ninguém altera a missa de outro ministério por engano.',
        img: svgCabecalhoMissa, legenda: 'Cabeçalho, cartão da celebração e ações rápidas',
        etapas: [
          [bol(1), h('span', null, 'Escreva o ', tecla('Horário'), ' (ex.: Sáb 19h) e escolha a ', tecla('Data'), '. A ', tecla('Celebração'), ' (1º slide), o tempo, a cor, o Glória e o Creio são preenchidos sozinhos.')],
          [bol(2), h('span', null, 'Confira o cartão da celebração: ', tecla('🌙 Sábado à noite'), ' já usa a liturgia de domingo, e o botão ao lado troca se precisar. Se algo estiver diferente do calendário, toque em ', tecla('Ajustar'), '.')],
          [bol(3), h('span', null, 'Use ', tecla('Duplicar missa'), ' para repetir um roteiro em outro horário, ', tecla('Ocultar fixas'), ' (salvo na sua conta!) para focar só nos cantos, e ', tecla('Missas anteriores'), ' para ver ', tecla('Minhas missas'), ' ou ', tecla('Todas'), '.')],
          [bol(4), h('span', null, 'Clique em ', tecla('🔗 Compartilhar'), ' (abaixo da prévia à direita) para gerar o link único da missa (', tecla('#missa/...'), ') ou o link direto p/ a banda seguir ao vivo — funciona mesmo sem cadastro!')]
        ],
        dica: 'O salvamento na nuvem é automático após 1 segundo — não precisa procurar botão Salvar na missa.'
      },
      {
        n: 4, trilha: ['missa', 'cifras'], secao: 'Escolher cantos',
        titulo: 'Escolher uma música (com filtro litúrgico e + Cifra na hora)',
        resumo: 'Filtre por Tempo litúrgico ou busque por letra — e cole a cifra ali mesmo se a música ainda não tiver.',
        img: svgEscolherMusica, legenda: 'Janela de escolha com chips de Tempo litúrgico e aba + Cifra integrada',
        etapas: [
          [bol(1), h('span', null, 'Na linha da parte desejada (ex.: Canto de entrada), clique em ', tecla('Escolher…'), '.')],
          [bol(2), h('span', null, 'Filtre por ', tecla('Tempo litúrgico'), ' ou ', tecla('♪ Com cifra / Sem cifra'), '. O selo ', tecla('⏱ há Xd'), ' avisa se a música foi tocada nos últimos 14 dias, e ', tecla('▶ Ouvir referência'), ' abre o link do YouTube cadastrado.')],
          [bol(3), h('span', null, 'Na prévia à direita, se a música estiver sem cifra, clique em ', tecla('+ Cifra'), ', cole do CifraClub, clique em ', tecla('✨ Limpar'), ' (tira cabeçalhos/tablaturas) e clique em ', tecla('Salvar cifra e usar'), '.')],
          [bol(4), h('span', null, 'Clique em ', tecla('Usar esta'), ' (ou dê dois cliques no nome da música).')]
        ],
        dica: 'Com pressa? Toque em ✨ Montar automático: ele sugere cantos do banco só para as partes vazias e você troca o que quiser antes de aplicar.',
        alerta: 'A música não existe no banco? Clique em "Criar item novo" lá embaixo, ou em "Digitar só para esta missa" para algo exclusivo do dia.'
      },
      {
        n: 5, trilha: ['missa', 'cifras'], secao: 'Salmo, partes fixas e tom',
        titulo: 'Pular partes, preencher o Salmo e transpor o tom das cifras',
        resumo: 'Desligue o que não entra na celebração, confira o Salmo do dia e mude o tom com um clique.',
        img: svgSalmoETom, legenda: 'Caixinha liga/desliga, + Cifra do Salmo e seletor de tom − [Tom] +',
        etapas: [
          [bol(1), h('span', null, 'Não vai ter Glória (Quaresma/Advento) ou Pós-comunhão? ', tecla('Desmarque a caixinha'), ' à esquerda e a parte não entra nos slides.')],
          [bol(2), h('span', null, 'Na ', tecla('Aclamação'), ': escolha o ', tecla('♪ Aleluia'), ' (ou use o padrão automático); a estrofe do dia já vem preenchida e o Aleluia entra antes e depois nos slides e na cifra! No ', tecla('Salmo'), ': o refrão e as estrofes do dia já vêm preenchidos; escolha uma ', tecla('♪ Melodia base'), ' e revise em ', tecla('📄 Estrofes (só p/ músico)'), '.')],
          [bol(3), h('span', null, 'Toda música com cifra ganha o seletor ', tecla('−  G ★  +'), ' (★ indica o tom original). Todos os acordes são transpostos mantendo o alinhamento.')],
          [bol(4), h('span', null, 'Precisa de uma música extra ou parte fixa no meio da missa? Clique em ', tecla('+ Adicionar parte'), ' (ou no ', tecla('+'), ' à direita de qualquer linha), escolha Música ou Parte fixa e mova com ', tecla('↑ ↓ ✎ ×'), '.')]
        ],
        dica: 'As partes fixas entram no automático (esconda com Ocultar fixas) e acendem trecho por trecho no Modo Palco. Em Avisos paroquiais (antes do Canto final), você pode inserir 🖼️ + Imagem 16:9 e puxar/salvar 📢 Avisos da Semana.'
      },
      {
        n: 6, trilha: ['missa', 'cifras'], secao: 'Conferir e baixar',
        titulo: 'Conferir os slides e baixar PowerPoint ou Caderno de Cifras',
        resumo: 'Revise tudo na prévia 16:9 e escolha entre Modo Palco, .pptx, Caderno de Cifras (4 formatos) ou Roteiro no WhatsApp.',
        img: svgTelaoBaixar, legenda: 'Prévia 16:9 (com rolagem independente) e botões de ação finais',
        etapas: [
          [bol(1), h('span', null, 'Use as setas ', tecla('‹'), ' ', tecla('›'), ' (ou deslize o dedo no celular) e as miniaturas para revisar. Slides pretos entre partes são inseridos automaticamente.')],
          [bol(2), h('span', null, 'Vai projetar ao vivo com cifra na tela? Clique em ', tecla('Modo Palco'), '.')],
          [bol(3), h('span', null, 'Prefere PowerPoint ou Google Slides? Clique em ', tecla('Baixar .pptx'), '.')],
          [bol(4), h('span', null, 'Use ', tecla('Baixar cifras'), ' (com Índice, Capo, Observações e ', tecla('🎤 Só letra'), ' em PDF, Word .docx, .html offline ou .txt), ', tecla('Copiar roteiro'), ' (p/ padre) ou ', tecla('Resumo p/ ensaio'), ' (WhatsApp da banda).')]
        ],
        dica: 'Antes de baixar ou projetar, toque em ✅ Pronto para a missa?: ele mostra parte vazia, Salmo de outro dia, slide com texto demais e música sem cifra, com botão para corrigir.'
      },
      {
        n: 7, trilha: ['banco', 'cifras'], secao: 'Banco de músicas',
        titulo: 'Banco em 3 abas (Músicas, Melodias e Fixas) + Limpar CifraClub',
        resumo: 'Músicas separadas de Melodias (Salmo/Aclamação) e Partes Fixas (sem cifra), com link do YouTube e limpeza automática de cifras.',
        img: svgBanco, legenda: 'Aba Banco com filtros, lista independente e editor Slides + Cifra',
        etapas: [
          [bol(1), h('span', null, 'Clique em ', tecla('+ Nova música'), ' na barra superior (ou clique em qualquer item da lista à esquerda para editar).')],
          [bol(2), h('span', null, 'Preencha ', tecla('Título'), ', ', tecla('Parte'), ' e use ', tecla('Salvar'), ' direto no topo do editor; clique em ', tecla('🏷️ Tempos, obs. e link'), ' para marcar tempos litúrgicos, observações ou YouTube.')],
          [bol(3), h('span', null, 'Na aba ', tecla('Slides (letra)'), ', pule uma linha em branco para criar novo slide e use os botões ', tecla('Refrão'), ', ', tecla('Título'), ', ', tecla('Padre'), ' e ', tecla('🖼️ Imagem'), '.')],
          [bol(4), h('span', null, 'Dica rápida: cole do CifraClub na aba ', tecla('Cifra'), ', clique em ', tecla('✨ Limpar'), ' e em ', tecla('Extrair letra para os slides'), ' (já remove quebras extras e marcações de Intro/Solo). Em ', tecla('🎶 Melodias'), ', salve a cifra base com ', tecla('{{REFRAO}}'), ' / ', tecla('{{ESTROFES}}'), '.')]
        ],
        dica: 'Cada edição salva registra automaticamente quem alterou e quando (rodapé do editor).',
        acao: { txt: 'Ir para o Banco', fn: function () { irPara('banco'); } }
      },
      {
        n: 8, trilha: ['palco'], secao: 'Na hora da missa',
        titulo: 'Projetar ao vivo (Multi-salas, Pareamento, Espera, Aviso e Pedal)',
        resumo: 'O Modo Palco abre sempre em Local/Ensaio e só projeta após escolher a sala e confirmar o código de 4 dígitos do projetor.',
        img: svgModoPalco, legenda: 'Modo Palco: salas independentes, Espera (W), Aviso, Tela preta (B) e Pedal (M)',
        etapas: [
          [bol(1), h('span', null, 'SEM FIO POR SALA (PC, TV BOX OU CELULAR): abra uma sala cadastrada (ex.: ', tecla('#telao/matriz'), ' — links errados abrem o seletor). Assim que aparecer ', tecla('pronto p/ transmitir'), ', o painel ', tecla('Transmitir Telão'), ' detecta em tempo real (🟢) para digitar o ', tecla('código de 4 dígitos'), '.')],
          [bol(2), h('span', null, 'ESPERA E AVISO NO RODAPÉ: aperte ', tecla('W'), ' (', tecla('Espera'), ') para exibir o brasão antes da missa; clique em ', tecla('Aviso'), ' para disparar um comunicado no rodapé sem sair do slide atual.')],
          [bol(3), h('span', null, 'BANDA SEM CADASTRO, CAPOTRASTE & SÓ CIFRA: qualquer músico (mesmo sem login!) abre o link ', tecla('#missa/.../seguir'), ' ou clica em ', tecla('Seguir ao vivo'), ', ativa ', tecla('Só cifra (C)'), ' (quebra automática no celular!) e escolhe seu ', tecla('Capo 1–7'), ' individual.')],
          [bol(4), h('span', null, 'INÍCIO (I), REFRÃO (F), ESTROFE (E): recomece a música, repita o refrão ou vá para a próxima estrofe. ROTEIRO (L) & + CANTO EXTRA: clique em ', tecla('📋 Roteiro'), ' no topo para abrir a lista de cantos ou ', tecla('+ Canto extra'), ' (projeta música fora do roteiro sem sair do ar!). O Telão usa fade suave e reconecta sozinho.')]
        ],
        alerta: 'CABO HDMI (SEM INTERNET): conecte o cabo no notebook, aperte Win + P → Estender, clique em HDMI no topo do Modo Palco, arraste a janela limpa para o projetor e clique em Tela cheia.',
        acao: { txt: 'Abrir Modo Palco desta missa', fn: function () { irPara('montar'); setTimeout(function () { abrirModoPalco(); }, 80); } }
      },
      {
        n: 9, trilha: ['grupo'], secao: 'Contas, Importar & Ajustes',
        titulo: 'Importar .pptx, aprovar usuários e usar os Ajustes em 6 abas',
        resumo: 'Importação sem duplicatas, contas aprovadas por Admin e Ajustes limpos em abas (só para Coordenadores/Admins).',
        img: svgAjustesAbas, legenda: 'Ajustes organizados em 6 abas internas (Paróquia, Slides, Roteiro, Telão e Salas, Usuários, Backup e Sistema)',
        etapas: [
          [bol(1), h('span', null, 'APROVAR MÚSICOS (Admin): clique no seu nome no topo → ', tecla('Gerenciar usuários'), ' (abre direto em ', tecla('Ajustes → 👥 Usuários'), ') e clique em ', tecla('Aprovar'), ' ou troque o papel para Músico, Coordenador ou Administrador.')],
          [bol(2), h('span', null, 'PARÓQUIA, SALAS E DUPLICADAS: em ', tecla('⛪ Paróquia'), ' troque nome, brasão e tema padrão; em ', tecla('📺 Telão e Salas'), ' crie links de projetor; em ', tecla('💾 Backup e Sistema'), ' acesse a ', tecla('Lixeira'), ' ou ', tecla('Verificar duplicadas'), ' (com comparação lado a lado).')],
          [bol(3), h('span', null, 'IMPORTAR .PPTX: na aba ', tecla('Importar'), ', solte arquivos do PowerPoint (ou baixados do Google Slides como .pptx) — o sistema separa cada música e ignora o que já existe no banco.')]
        ],
        dica: 'Por segurança, somente um Administrador já ativo pode aprovar novos músicos ou promover contas em Ajustes → 👥 Usuários.',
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

    const FAQ_ITENS = [
      {
        tags: 'salmo automatico dia sabado noite domingo vespera errado trocar liturgia cnbb',
        p: 'O Salmo do dia vem sozinho? E na missa de sábado à noite?',
        r: 'Sim. Ao escolher a data, o app busca o Salmo e a Aclamação da liturgia certa: o refrão vai ao telão e as estrofes ficam só para o músico.\n• Sábado à noite (a partir das 16h, ou sem horário escrito) usa o Salmo de DOMINGO. Se for missa de sábado de manhã, escreva o horário (ex.: Sáb 8h).\n• Se você editar o Salmo, o app não troca mais. Se a data mudar, ele avisa que o Salmo é de outro dia.\n• Se a data mudar e o app não tiver um Salmo novo para pôr (sem internet, ou dia com vários Salmos), ele tira o que tinha buscado sozinho e pede para você escolher. O Salmo colado ou editado por você continua, com o aviso.\n• Os textos são da CNBB e vêm da API Liturgia Diária, um serviço externo. Em vigílias, confirme com o padre.'
      },
      {
        tags: 'salmo nao veio buscar internet fora do ar colar tentar de novo',
        p: 'O Salmo não veio ou apareceu "Não consegui buscar"',
        r: 'Pode ser falta de internet ou a fonte fora do ar. Toque em "Tentar de novo" no cartão da celebração. Se continuar, abra "📖 Salmo do dia" → "Colar de outro lugar": copie a página da Liturgia Diária e cole. O app separa refrão, estrofes e aclamação, e bloqueia se o texto for de outro dia.'
      },
      {
        tags: 'calendario liturgico cor gloria creio automatico titulo padroeiro ajustar data',
        p: 'Como o app sabe a celebração, a cor, o Glória e o Creio?',
        r: 'Pelo calendário litúrgico do Brasil, que funciona até sem internet. Com o título vazio, ele preenche tudo ao escolher a data. Se você digitou um título, só oferece o botão "Ajustar". Para festa do padroeiro, mude à mão o título, o Tempo / Solenidade e a cor.'
      },
      {
        tags: 'montar automatico sugestao musicas repertorio vazias',
        p: 'O que faz o "✨ Montar automático"? Ele troca o que eu já escolhi?',
        r: 'Não troca nada. Ele sugere músicas do banco só para as partes vazias, dando preferência às marcadas para o tempo litúrgico, com cifra e que não foram tocadas há pouco. Você pode desmarcar, trocar ou escolher outra antes de aplicar. Quanto mais músicas tiverem o tempo marcado em "🏷️ Tempos, obs. e link", melhor a sugestão.'
      },
      {
        tags: 'pronto para a missa conferir falta checklist vazia estouro',
        p: 'Como saber se a missa está pronta?',
        r: 'Em Montar missa, toque em "✅ Pronto para a missa?". O que está em "Resolver antes" pode dar problema no altar (parte vazia, Salmo de outro dia, slide com texto demais, Aleluia na Quaresma). O que está em "Vale olhar" é só atenção (música sem cifra, palavra partida). Cada item tem um botão para corrigir.'
      },
      {
        tags: 'voltar inicio musica refrao estrofe repetir atalho i f e',
        p: 'Como voltar ao início da música ou repetir o refrão no Modo Palco?',
        r: 'Use os botões abaixo de Anterior / Próximo: "⏮ Início" (tecla I), "Refrão" (F) e "Estrofe ›" (E). O Estrofe vai para a próxima que ainda não foi cantada. Refrão e Estrofe só acendem quando a música tem o refrão marcado em negrito (com * no Banco).'
      },
      {
        tags: 'oracao eucaristica texto completo missal padre resposta povo fixa creio acende destaque acompanhar',
        p: 'Como acompanhar a Oração Eucarística inteira, com a fala do padre?',
        r: 'No Banco, abra a oração em 📜 Fixas, toque em "Texto completo" e cole a oração inteira do Missal. O app acha sozinho as respostas que já estão nos slides e avisa se alguma está diferente. No Modo Palco, a resposta do slide acende; no slide preto, acende a fala do padre. O telão mostra só as respostas do povo.'
      },
      {
        tags: 'criar oracao eucaristica nova reconciliacao criancas slides respostas marcar',
        p: 'Como cadastrar uma Oração Eucarística que ainda não está no banco?',
        r: 'No Banco, em 📜 Fixas, crie um item na parte Oração Eucarística. Em "Texto completo", cole a oração e marque as respostas do povo: comece a linha com T: ou toque nela na prévia. Depois toque em "Criar slides das respostas", confira e salve.'
      },
      {
        tags: 'hdmi sem fio diferenca projetor cabo internet tela 2 transmitir',
        p: 'Qual a diferença entre "Transmitir Telão (sem fio)" e "HDMI" (Tela 2)?',
        r: '• HDMI (Tela 2): para quando o projetor está ligado por CABO direto no seu notebook (não precisa de internet!). Aperte Win + P → Estender, clique em HDMI no topo do Modo Palco, arraste a janela limpa para o projetor e clique em Tela cheia.\n• Transmitir Telão (sem fio): para quando o projetor está em outro PC, TV Box ou 2º celular. O projetor abre o link da sala (#telao/matriz) e você controla tudo do altar pelo seu celular, tablet ou notebook.'
      },
      {
        tags: 'abrir telao tv box celular link errado mateiz sala seletor',
        p: 'Como abrir o Telão no PC, TV Box ou 2º celular? (e se eu digitar o link errado?)',
        r: 'Abra o link da sala cadastrada (ex.: #telao/matriz, #telao/capela ou #telao/salao) ou clique no botão "📺 Telão" no topo do app e escolha a sala. Deixe em Tela cheia (F) — a barra some sozinha em 4 segundos e a tela não entra em descanso. Se alguém digitar o nome da sala errado na URL, o app bloqueia automaticamente e abre o seletor com as salas válidas.'
      },
      {
        tags: 'livre pin codigo 4 digitos nao conecta celular detectar transmitir',
        p: 'Abri o Telão mas no Modo Palco aparece "⚪ Livre" ou pede código de 4 dígitos',
        r: 'Confira na barra do Telão se está escrito "pronto p/ transmitir · cód. XXXX" (se estiver "sem sinal", verifique o Wi-Fi daquele aparelho) e se os dois estão na mesma sala (ex.: Matriz). A janela "Transmitir Telão" atualiza em tempo real para "Projetor pronto". Quando pedir os 4 dígitos, digite o código exibido abaixo do brasão na tela do projetor (Coordenadores e Admins também veem "Transmitir sem código").'
      },
      {
        tags: 'ocupada outra pessoa assumir trava admin operador ao vivo',
        p: 'Aparece "Outro operador já está transmitindo" e não consigo assumir',
        r: 'Essa trava evita que alguém derrube a missa de quem está no altar. Se você está na mesma equipe, clique em "Acompanhar ao vivo" (sua cifra acompanha os slides sozinha!). Só um Administrador pode assumir uma sala em uso. Se o operador anterior ficou sem bateria ou fechou o navegador sem sair, aguarde 60 segundos — a sala libera automaticamente.'
      },
      {
        tags: 'cortando borda margem overscan tv box projetor texto cortado',
        p: 'O projetor ou TV está cortando as bordas do texto do slide',
        r: 'No aparelho do Telão Remoto, mova o mouse (ou toque na tela) para aparecer a barra superior e clique em "Margem −" (de 100% para 94% ou 92%). O ajuste fica salvo automaticamente naquele aparelho.'
      },
      {
        tags: 'wifi internet caiu offline sem sinal reconectar missa',
        p: 'O Wi-Fi da igreja caiu no meio da missa — o que eu faço?',
        r: 'NÃO feche a aba! O app funciona com cache offline (PWA): suas cifras, o Modo Palco e a janela HDMI (Tela 2) continuam funcionando normalmente. No Telão sem fio, assim que o Wi-Fi voltar, o Modo Palco reenvia o slide atual automaticamente sem precisar reiniciar a transmissão.'
      },
      {
        tags: 'emergencia canto extra fora do roteiro padre puxou musica',
        p: 'O padre puxou um canto fora do roteiro na hora da missa!',
        r: 'Sem precisar sair do ar: no Modo Palco, clique em "📋 Roteiro" no topo (ou aperte L) → "+ Canto extra", digite o nome da música do Banco e clique em Projetar. Os slides e a cifra entram na hora com slide preto antes e depois, sem perder a sequência da missa.'
      },
      {
        tags: 'link unico compartilhar missa whatsapp sem cadastro visitante seguir ao vivo',
        p: 'Como compartilhar o link único de uma missa? Quem não tem cadastro consegue seguir ao vivo?',
        r: '• Em Montar missa, clique em "🔗 Compartilhar" (ou no ícone 🔗 em Missas anteriores): o app gera o link único daquela celebração (#missa/...) e também o link direto para a banda (#missa/.../seguir).\n• Quem não tem cadastro CONSEGUE abrir a missa, ver e baixar cifras/.pptx e usar "Modo Palco → Seguir ao vivo" normalmente (com seu próprio Capotraste!). Só precisa de conta aprovada quem vai editar missas ou transmitir para o projetor.'
      },
      {
        tags: 'adicionar musica extra parte fixa posicao qualquer lugar ordem subir descer',
        p: 'Como colocar uma música adicional ou parte fixa em qualquer lugar da missa?',
        r: 'Em Montar missa, clique no botão "+ Adicionar parte" no topo ou no botão "+" à direita de qualquer parte do roteiro. Escolha se deseja adicionar uma 🎵 Música/Canto ou uma 📜 Parte fixa/Oração, selecione a posição e clique em "Escolher do banco" ou "Digitar texto agora". Depois você pode mover para cima/baixo (↑ ↓), renomear (✎) ou remover (×) só naquela missa.'
      },
      {
        tags: 'banda seguir ao vivo so cifra capo capotraste tom individual',
        p: 'Como o resto da banda vê só a cifra com Capotraste sem mudar o tom da missa?',
        r: 'Cada músico abre a missa no próprio celular/tablet → Modo Palco → "Seguir ao vivo" → clica em "Só cifra" (atalho C) para tela cheia e escolhe seu "Capo 1–7" no topo da cifra. O Capo só muda os acordes no aparelho daquele músico e não altera o tom de mais ninguém.'
      },
      {
        tags: 'pedal mouse pe passar slide tocando violao',
        p: 'Como passar slides com o pé (Modo Pedal / mouse USB)?',
        r: 'No computador, dentro do Modo Palco, clique em "Pedal (M)" abaixo da prévia (ou aperte M). A tela fica travada para cliques do mouse/pedal: clique esquerdo avança (e rola a cifra longa antes de mudar de música), clique direito volta e botão do meio ativa Tela Preta. Aperte Esc para sair.'
      },
      {
        tags: 'caderno cifras pdf word docx html offline so letra cantores',
        p: 'Como baixar o Caderno de Cifras em PDF/Word ou versão "Só letra" para cantores?',
        r: 'Em Montar missa, clique em "Baixar cifras": abre o Caderno de Cifras Editorial em tela cheia com barra lateral independente (Índice, Observações, Capotraste por música, 1/2 colunas e modo 🎤 Só letra) e prévia viva em Folha A4 (ou Por música). Exporte em PDF A4 multi-página, Word (.docx), .html offline ou .txt.'
      },
      {
        tags: 'aclamacao evangelho aleluia estrofe versiculo quaresma melodia',
        p: 'Como funciona a Aclamação ao Evangelho? Preciso digitar "Aleluia" toda vez?',
        r: 'Não! Na Aclamação ao Evangelho o app já puxa automaticamente o "Aleluia" (da melodia escolhida no banco ou o padrão "Aleluia, aleluia, aleluia!" — e "Louvor e glória a ti, Senhor, Cristo, Palavra de Deus!" na Quaresma) ANTES e DEPOIS da estrofe do dia que você escrever, tanto nos slides (.pptx/Telão) quanto na cifra (Modo Palco/Caderno). O versículo do dia já vem preenchido ao escolher a data; basta escolher seu Aleluia. Se a melodia escolhida já traz a letra do versículo, o app deixa a caixa vazia para não repetir.'
      },
      {
        tags: 'salmo melodia estrofes so musico nao ir pro telao',
        p: 'Como colocar o Salmo com Melodia base e ler as estrofes sem jogar no telão?',
        r: 'O refrão e as estrofes do dia já vêm preenchidos ao escolher a data. Na linha do Salmo em Montar missa, a caixa principal é o que vai pro telão; clique em "♪ Melodia base" para aplicar uma cifra reutilizável e revise as estrofes em "📄 Estrofes do Salmo (só p/ músico)". Assim o telão fica limpo no refrão e você lê tudo no Modo Palco e no Caderno de Cifras.'
      },
      {
        tags: 'conta aprovacao pendente editar travado oficial missa outro',
        p: 'Minha conta está "Aguardando aprovação" ou não consigo editar uma missa/música',
        r: '• Conta pendente: todo cadastro novo precisa ser aprovado 1 vez por um Administrador em Ajustes → 👥 Usuários.\n• Missa de outro músico: clique em \"Duplicar para mim\" para criar sua versão editável.\n• Música ★ Oficial: protegida pela coordenação para não alterar por engano (só Coordenadores/Admins editam).'
      },
      {
        tags: 'cifraclub baguncada tablatura quebras de linha extrair slides',
        p: 'Colei uma cifra do CifraClub e veio cheia de lixo / quebras de linha erradas',
        r: 'Na aba Cifra do Banco, clique em "✨ Limpar" — remove cabeçalhos, tablaturas e diagramas automaticamente e detecta o tom. Depois clique em "Extrair letra para os slides" para gerar os slides já agrupados e sem linhas vazias sobrando.'
      },
      {
        tags: 'atualizacao versao antiga cache ctrl shift r celular nao atualizou',
        p: 'Saiu atualização nova mas meu aparelho mostra a versão antiga no topo',
        r: 'Confira a pílula de versão ao lado do título ("' + APP_VERSAO + '"). No computador, aperte Ctrl + Shift + R. No celular, feche o aplicativo/aba por completo e abra de novo (em último caso, recarregue duas vezes).'
      }
    ];

    let faqBusca = '';
    const faqLista = h('div', { class: 'faq-lista' });
    const desenharFaq = function () {
      limpa(faqLista);
      const q = C.normalizar(faqBusca);
      const filtrados = FAQ_ITENS.filter(function (it) {
        if (!q) return true;
        return C.normalizar(it.p + ' ' + it.r + ' ' + it.tags).indexOf(q) >= 0;
      });
      if (!filtrados.length) {
        faqLista.appendChild(h('p', { class: 'vazio' }, 'Nenhuma dúvida encontrada para "' + faqBusca + '". Tente outra palavra (ex.: HDMI, telão, PIN, capo, salmo, Wi-Fi).'));
        return;
      }
      filtrados.forEach(function (it) {
        const det = h('details', { class: 'faq-item' },
          h('summary', null, it.p),
          h('div', { class: 'faq-resp' }, it.r.split('\n').map(function (lin) { return h('p', null, lin); })));
        if (q) det.open = true;
        faqLista.appendChild(det);
      });
    };
    desenharFaq();

    const faqSearchBar = h('div', { class: 'help-search-strip' },
      h('span', { class: 'help-search-ico', 'aria-hidden': 'true' }, '🔍'),
      h('input', { type: 'search', class: 'faq-busca', 'aria-label': 'Buscar dúvida rápida', placeholder: 'Buscar dúvida rápida (ex.: salmo, sábado, refrão, HDMI, telão, capo, Wi-Fi)…', oninput: function (e) { faqBusca = e.target.value; desenharFaq(); } }));

    const faqCol = h('section', { class: 'help-col-faq' },
      h('h3', { class: 'help-sec-tit' }, 'Dúvidas rápidas'),
      faqLista);

    const manCol = h('aside', { class: 'help-col-man' },
      h('h3', { class: 'help-sec-tit' }, 'Manuais e Materiais'),
      h('div', { class: 'help-man-card' },
        h('div', null, h('strong', null, 'Manual Completo (PDF)'), h('span', null, 'Guia detalhado de todas as funções e permissões')),
        h('button', { class: 'bt mini', type: 'button', onclick: function () { abrirBibliotecaManuais('completo'); } }, 'Abrir PDF')),
      h('div', { class: 'help-man-card' },
        h('div', null, h('strong', null, 'Guia de Bolso (Frente/Verso)'), h('span', null, 'Resumo impresso para o pedestal ou mesa de som')),
        h('button', { class: 'bt mini', type: 'button', onclick: function () { abrirBibliotecaManuais('bolso'); } }, 'Abrir PDF')),
      h('div', { class: 'help-man-card' },
        h('div', null, h('strong', null, 'Manual Visual Ilustrado'), h('span', null, 'Fluxos de conexão, projeção e checklist de 10 min')),
        h('button', { class: 'bt mini', type: 'button', onclick: function () { abrirBibliotecaManuais('visual'); } }, 'Abrir PDF')),
      h('div', { class: 'help-man-card' },
        h('div', null, h('strong', null, 'Mensagem pronta p/ WhatsApp'), h('span', null, 'Avisos prontos para enviar no grupo dos músicos')),
        h('button', { class: 'bt mini', type: 'button', onclick: function () { abrirBibliotecaManuais('whatsapp'); } }, 'Abrir')),
      h('div', { class: 'help-man-card' },
        h('div', null, h('strong', null, 'Guia Passo a Passo (PDF)'), h('span', null, 'Todas as telas ilustradas em um único arquivo')),
        h('button', { class: 'bt mini', type: 'button', onclick: function () {
          if (trilhaSel !== 'tudo') { trilhaSel = 'tudo'; desenharGuia(); }
          setTimeout(imprimirGuiaPassoAPasso, 60);
        } }, 'Salvar PDF')));

    return h('section', { class: 'ajuda-tela' },
      h('div', { class: 'help-hero' },
        h('div', { class: 'help-hero-txt' },
          h('span', { class: 'etiqueta help-pill' }, 'Tour Interativo · ' + APP_VERSAO),
          h('h2', null, 'Aprenda o sistema em 2 minutos'),
          h('p', { class: 'apagado' }, 'Faça o tour interativo direto na tela ou consulte respostas rápidas e manuais antes da missa.')),
        h('div', { class: 'help-hero-acoes' },
          h('button', { class: 'bt primario', type: 'button', onclick: function () { iniciarTourGuiado('completo'); } }, '▶ Iniciar Tour Completo'),
          h('button', { class: 'bt', type: 'button', title: 'Abre o Modo Palco ao vivo e explica Telão sem fio, HDMI, Banda, Pedal e Canto extra', onclick: function () { iniciarTourGuiado('palco'); } }, '🎬 Tour Modo Palco & Telão'))),
      faqSearchBar,
      h('div', { class: 'help-split' }, faqCol, manCol),
      h('div', { class: 'help-guia-head' },
        h('h3', { class: 'help-sec-tit' }, 'Guia Passo a Passo Ilustrado'),
        h('p', { class: 'apagado' }, 'Filtre por assunto ou clique em qualquer figura para ampliar:')),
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
          h('dt', null, '---'), h('dd', null, 'slide todo preto (pausa)'),
          h('dt', null, '< linha'), h('dd', null, 'crédito pequeno no rodapé'),
          h('dt', null, '{{REFRAO}} / {{ESTROFES}}'), h('dd', null, 'marcadores opcionais em Melodias de Salmo e Aclamação'))));
  }

  /* ───────────── casca: abas, cor litúrgica, estado ───────────── */
  const ABAS = [
    { k: 'montar', nome: 'Montar missa', curto: 'Missa', ico: '🎼', tela: telaMontar },
    { k: 'banco', nome: 'Banco', curto: 'Banco', ico: '📚', tela: telaBanco },
    { k: 'importar', nome: 'Importar', curto: 'Importar', ico: '📥', tela: telaImportar },
    { k: 'liturgia', nome: 'Liturgia', curto: 'Liturgia', ico: '📖', tela: telaLiturgia },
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
      const ehMobTopo = document.body.classList.contains('modo-mobile');
      dir.appendChild(h('button', { type: 'button', class: 'bt bt-sync bt-busca', title: 'Busca rápida em músicas e missas (Ctrl+K)', 'aria-label': 'Busca rápida', onclick: abrirBuscaRapida }, '🔍'));
      const escuroAtual = temaEfetivo() === 'dark';
      dir.appendChild(h('button', { type: 'button', class: 'bt bt-sync bt-tema', title: escuroAtual ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro', 'aria-label': escuroAtual ? 'Ativar modo claro' : 'Ativar modo escuro', onclick: alternarTema }, escuroAtual ? '☀️' : '🌙'));
      if (Dados.modo === 'firebase') {
        const ehMob = ehMobTopo;
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-coord', title: 'Abre esta tela como receptor do projetor (por sala)', onclick: abrirSeletorTelaoRemoto }, ehMob ? '📺' : '📺 Telão'));
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-sync', title: 'Atualizar músicas e missas agora', 'aria-label': 'Atualizar agora', onclick: async function () { const ok = await Dados.sincronizar(true); aviso(ok ? 'Banco atualizado.' : 'Sem conexão agora. Tente novamente.', ok ? '' : 'erro'); } }, '↻'));
        const primNome = Dados.usuario ? String((Dados.perfil && Dados.perfil.nome) || Dados.usuario.displayName || Dados.usuario.email || 'Conta').split(' ')[0] : '';
        const rotConta = Dados.usuario
          ? ((ehAdmin() ? '★ ' : (ehCoordenador() ? '🔓 ' : '👤 ')) + (ehMob ? primNome.slice(0, 9) : primNome))
          : '👤 Entrar';
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-coord' + (Dados.usuario ? ' ativo' : ''), title: 'Conta do usuário e login', onclick: abrirModalConta },
          rotConta,
          pendCount ? h('span', { class: 'conta', title: pendCount + ' aguardando aprovação' }, String(pendCount)) : null));
      }
    }
    medirTopo();
  }
  async function irPara(k, semPush) {
    if (cadernoAtivo) cadernoAtivo.fechar(true);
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
    if (!semPush && location.hash !== hNovo) {
      empurrarHistorico(hNovo, 'aba', { aba: k, ajustesAba: S.ajustesAba });
    }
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
    const todas = Array.from(Dados.missas.values());
    if (!todas.length) return null;
    const hoje = hojeISO();
    const selecionarMelhor = function (lista) {
      if (!lista.length) return null;
      const futuras = lista.filter(function (m) { return (m.data || '') >= hoje; })
        .sort(function (a, b) { return (a.data || '').localeCompare(b.data || '') || (b.atualizado || 0) - (a.atualizado || 0); });
      if (futuras.length) return futuras[0];
      const passadas = lista.slice()
        .sort(function (a, b) { return (b.data || '').localeCompare(a.data || '') || (b.atualizado || 0) - (a.atualizado || 0); });
      return passadas[0];
    };
    if (Dados.usuario) {
      const minhas = todas.filter(missaEhMinha);
      const minhaMelhor = selecionarMelhor(minhas);
      if (minhaMelhor) return minhaMelhor;
    }
    return selecionarMelhor(todas);
  }
  /** chegou mudança do banco (deste ou de outro aparelho): refaz só o que depende do que mudou */
  const pendentes = {};
  const aplicarMudancas = adia(function () {
    const t = Object.assign({}, pendentes); Object.keys(pendentes).forEach(function (k) { delete pendentes[k]; });
    desenharAbas();
    if (t.auth) recuperarRascunhos();
    const ativo = document.activeElement;
    const digitando = ativo && /^(INPUT|TEXTAREA)$/.test(ativo.tagName) && ativo.type !== 'checkbox' && $('#tela').contains(ativo);
    if (S.aba === 'montar') {
      // Se ainda está na missa em branco e chegaram missas do banco (ex.: guia anônima), carrega a última salva
      if ((t.missas || t.auth) && S.missa && missaVazia(S.missa) && !S.missaSuja && !digitando && Dados.missas.size > 0) {
        let ultAb = ''; try { ultAb = localStorage.getItem(CHAVE + 'aberta') || ''; } catch (errLs) {}
        const ini = escolherMissaInicial(ultAb);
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
      if (t.config) { aplicarIdentidade(); aplicarCor(); }
      if (t.auth && S.missaSuja && S.missa && podeEditarMissa(S.missa)) { salvarMissaDepois(); }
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

  function lerParametroMissaUrl() {
    let rawHash = location.hash || '';
    try { rawHash = decodeURIComponent(rawHash); } catch (e) {}
    const mH = /^#missa\/([A-Za-z0-9_-]+)(?:\/(seguir))?\/?$/i.exec(rawHash.trim());
    if (mH) return { id: mH[1], seguir: !!mH[2] };
    try {
      const qp = new URLSearchParams(location.search || '');
      const mid = String(qp.get('missa') || '').replace(/[^A-Za-z0-9_-]/g, '');
      if (mid) return { id: mid, seguir: qp.get('seguir') === '1' || qp.get('seguir') === 'true' };
    } catch (e) {}
    return null;
  }

  function aplicarHashRota(hStr) {
    const raw = String(hStr || '').replace(/^#/, '');
    if (/^missa\/[A-Za-z0-9_-]+/i.test(raw)) return 'montar';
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
    S.missa = novaMissa(); aplicarIdentidade(); aplicarCor();
    desenharAbas();
    $('#tela').appendChild(h('div', { class: 'carregando' }, 'Abrindo o seu banco…'));
    await iniciarDados();
    const linkMissaIni = lerParametroMissaUrl();
    let aberta = ''; try { aberta = localStorage.getItem(CHAVE + 'aberta') || ''; } catch (e) { /* ok */ }
    if (quente.aberta) aberta = quente.aberta;
    let inicial = null;
    if (linkMissaIni && linkMissaIni.id) {
      inicial = Dados.missas.get(linkMissaIni.id) || await Dados.lerMissa(linkMissaIni.id);
      if (!inicial) aviso('Essa missa compartilhada não foi encontrada (pode ter sido apagada).', 'erro');
    }
    if (!inicial) inicial = escolherMissaInicial(aberta);
    if (inicial) {
      S.missa = JSON.parse(JSON.stringify(inicial));
      S.missa.escolhas = S.missa.escolhas || {}; S.missa.ativos = S.missa.ativos || {}; S.missa.tons = S.missa.tons || {}; S.missa.extras = Array.isArray(S.missa.extras) ? S.missa.extras : [];
    }
    // Rascunhos pendentes são recuperados por recuperarRascunhos(), depois que o login é conhecido
    if (quente.aba && ABAS.some(function (a) { return a.k === quente.aba; })) S.aba = quente.aba;
    try {
      const hIni = location.hash || ('#' + (S.aba || 'montar'));
      history.replaceState({ app: 'slides-missa', tipo: 'aba', aba: S.aba || 'montar', missaId: S.missa ? S.missa.id : '', seq: 0 }, '', location.pathname + location.search + hIni);
    } catch (e) { /* ok */ }
    aplicarIdentidade();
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
    recuperarRascunhos();
    const abrirHashTelao = function () {
      let rawHash = location.hash || '';
      try { rawHash = decodeURIComponent(rawHash); } catch (e) {}
      const mTel = /^#telao(?:\/(.*))?$/i.exec(rawHash);
      if (mTel) {
        const salaParam = (mTel[1] || '').trim();
        if (!salaParam) {
          if (salasTelao().length > 1) { limparUrlTelao(); abrirSeletorTelaoRemoto(); }
          else abrirTelaoRemoto(salaPadraoId());
        } else {
          abrirTelaoRemoto(salaParam);
        }
        return true;
      }
      try {
        const qp = new URLSearchParams(location.search || '');
        if (qp.has('telao')) {
          const salaQ = String(qp.get('telao') || '').trim();
          if (!salaQ) {
            if (salasTelao().length > 1) { limparUrlTelao(); abrirSeletorTelaoRemoto(); }
            else abrirTelaoRemoto(salaPadraoId());
          } else {
            abrirTelaoRemoto(salaQ);
          }
          return true;
        }
      } catch (e) { /* ok */ }
      return false;
    };
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
    const abriuTelaoInicial = abrirHashTelao();
    const abriuSeguirLink = !abriuTelaoInicial && !!(linkMissaIni && linkMissaIni.seguir && inicial);
    if (abriuSeguirLink) {
      setTimeout(function () { abrirModoPalco({ abrirSeletorSeguir: true }); }, 160);
    }
    // M1: se o operador recarregou a página durante uma transmissão ao vivo, oferece retomar no mesmo slide e sala
    const txSalva = lerSessao('palcoTxAtiva', null);
    let ofereceuRetomar = false;
    if (!abriuTelaoInicial && !abriuSeguirLink && txSalva && txSalva.sala && txSalva.salvoEm && (Date.now() - txSalva.salvoEm < 4 * 3600 * 1000)) {
      ofereceuRetomar = true;
      setTimeout(function () {
        if (remotoAtivo || palcoAtivo || tourAtivo) return;
        const alvoM = (txSalva.missaId && Dados.missas.get(txSalva.missaId)) || S.missa;
        const slideNum = (typeof txSalva.idx === 'number' ? txSalva.idx : 0) + 1;
        abrirJanela('Retomar transmissão ao vivo?', h('div', { class: 'confirma' },
          h('p', null, 'A página foi recarregada enquanto você transmitia ', h('strong', null, txSalva.titulo || (alvoM && alvoM.titulo) || 'a missa'), ' para ', h('strong', null, nomeDaSala(txSalva.sala)), ' (slide ' + slideNum + '). Deseja retomar o Modo Palco no mesmo ponto?'),
          h('div', { class: 'linha-botoes fim' },
            h('button', { class: 'bt', type: 'button', onclick: function () { gravarSessao('palcoTxAtiva', null); fecharJanela(); } }, 'Não, encerrar'),
            h('button', { class: 'bt primario', type: 'button', 'data-foco': true, onclick: function () {
              fecharJanela(true);
              if (alvoM && (!S.missa || S.missa.id !== alvoM.id)) abrirMissa(alvoM, true);
              setTimeout(function () {
                abrirModoPalco({ sala: txSalva.sala, slideIdx: Number(txSalva.idx) || 0, retomarTx: true });
              }, 60);
            } }, 'Retomar transmissão'))));
      }, 260);
    }
    if (!abriuTelaoInicial && !abriuSeguirLink && !ofereceuRetomar && !lerLocal('boasVindasVisto', 0)) {
      setTimeout(function () {
        if (!remotoAtivo && !palcoAtivo && !tourAtivo && !janelaAtual) {
          abrirBoasVindasPrimeiroAcesso(false);
        }
      }, 380);
    }
    let confirmandoSaidaPalco = false;
    window.addEventListener('popstate', async function (e) {
      if (_ignorarPopstate > 0) { _ignorarPopstate = 0; _tratadoNoPopstate = Date.now(); return; }
      _tratadoNoPopstate = Date.now();
      // 1) Fecha primeiro o que estiver aberto por cima
      if (tourAtivo) { tourAtivo.fechar(); return; }
      if (janelaAtual) {
        const aoF = janelaAtual.aoFechar;
        fecharJanela(true);
        if (typeof aoF === 'function') { try { aoF(); } catch (errF) {} }
        return;
      }
      if (remotoAtivo) { remotoAtivo.fechar(true); return; }
      if (cadernoAtivo) { cadernoAtivo.fechar(true); return; }
      if (palcoAtivo) {
        if (typeof palcoAtivo.estaTransmitindo === 'function' && palcoAtivo.estaTransmitindo()) {
          empurrarHistorico(location.hash || ('#' + (S.aba || 'montar')), 'palco');
          if (confirmandoSaidaPalco) return;
          confirmandoSaidaPalco = true;
          try {
            const sair = await confirmar(
              'Encerrar transmissão ao vivo?',
              'Você está transmitindo para o Telão agora. Voltar vai fechar o Modo Palco e encerrar a projeção na igreja.',
              'Sair e encerrar',
              true
            );
            if (sair && palcoAtivo) palcoAtivo.fechar(false);
          } finally {
            confirmandoSaidaPalco = false;
          }
          return;
        }
        palcoAtivo.fechar(true);
        return;
      }
      // 2) Navegação normal entre abas e missas
      if (abrirHashTelao()) return;
      const stH = e && e.state && e.state.app === 'slides-missa' ? e.state : null;
      const lm = lerParametroMissaUrl();
      if (lm && lm.id) {
        const alvoM = Dados.missas.get(lm.id) || await Dados.lerMissa(lm.id);
        if (alvoM) {
          abrirMissa(alvoM, true);
          if (lm.seguir) setTimeout(function () { abrirModoPalco({ abrirSeletorSeguir: true }); }, 80);
        }
        return;
      }
      if (stH && stH.tipo === 'missa' && stH.missaId && (!S.missa || S.missa.id !== stH.missaId)) {
        const alvoM2 = Dados.missas.get(stH.missaId);
        if (alvoM2) { abrirMissa(alvoM2, true); return; }
      }
      const k = (stH && stH.aba) || aplicarHashRota(location.hash) || 'montar';
      if (stH && stH.ajustesAba) S.ajustesAba = stH.ajustesAba;
      if (k !== S.aba || k === 'ajustes') irPara(k, true);
    });
    window.addEventListener('hashchange', async function () {
      if (_ignorarPopstate > 0 || (Date.now() - _tratadoNoPopstate < 150)) return;
      if (abrirHashTelao()) return;
      if (remotoAtivo) remotoAtivo.fechar(true);
      const lm = lerParametroMissaUrl();
      if (lm && lm.id) {
        const alvoM = Dados.missas.get(lm.id) || await Dados.lerMissa(lm.id);
        if (alvoM) {
          abrirMissa(alvoM, true);
          if (lm.seguir) setTimeout(function () { abrirModoPalco({ abrirSeletorSeguir: true }); }, 80);
        } else {
          aviso('Essa missa compartilhada não foi encontrada.', 'erro');
        }
        return;
      }
      const k = aplicarHashRota(location.hash);
      if (k && (k !== S.aba || k === 'ajustes')) irPara(k, true);
    });
    window.addEventListener('online', function () {
      if (S.missaSuja && S.missa && podeEditarMissa(S.missa)) {
        marcaSalvo('Reconectou · salvando…');
        salvarMissaDepois.agora();
      }
      enviarRascunhosPendentes();
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        abrirBuscaRapida();
      }
    });
    window.addEventListener('beforeunload', function (e) {
      if (S.missaSuja && podeEditarMissa(S.missa)) {
        guardarRascunhoLocalMissa(S.missa);
        salvarMissaDepois.agora();
        e.preventDefault();
        e.returnValue = '';
      }
    });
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

