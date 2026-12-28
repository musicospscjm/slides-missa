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
  /* Ícones de linha, todos do mesmo estilo e na cor do texto */
  const ICONES = {
    missa: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    banco: '<path d="M4 4h5v16H4zM9 4h5v16H9zM15.6 5.2l3.5-.8 3 14.8-3.5.8z"/>',
    escala: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3M13 14h3M8 17h3"/>',
    liturgia: '<path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14"/>',
    ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.6a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.9v.1"/>',
    busca: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/>',
    lua: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    telao: '<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M8.5 20h7M12 16.5V20"/>',
    atualizar: '<path d="M4 9a8.3 8.3 0 0 1 15-1.5M20 15a8.3 8.3 0 0 1-15 1.5M19.5 3.5v4.3h-4.3M4.5 20.5v-4.3h4.3"/>'
  };
  function icone(nome) {
    const e = h('span', { class: 'icone', 'aria-hidden': 'true' });
    e.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONES[nome] + '</svg>';
    return e;
  }

  /* Menu "Mais": guarda o que se usa pouco. Os itens são montados na hora de abrir, já com o estado certo. */
  let maisAberto = null;
  function fecharMais(devolverFoco) {
    if (!maisAberto) return;
    const a = maisAberto; maisAberto = null;
    document.removeEventListener('mousedown', a.fora, true);
    document.removeEventListener('keydown', a.tecla, true);
    window.removeEventListener('resize', a.sair);
    window.removeEventListener('scroll', a.rolou, true);
    a.fundo.remove();
    a.bt.setAttribute('aria-expanded', 'false');
    if (devolverFoco) { try { a.bt.focus({ preventScroll: true }); } catch (e) { /* ok */ } }
  }
  /** itens(): lista de { grupo } ou { id, nome, desc, fn, ativo } */
  function abrirMais(bt, itens) {
    if (maisAberto) { const mesmo = maisAberto.bt === bt; fecharMais(); if (mesmo) return; }
    const painel = h('div', { class: 'mais-painel', role: 'menu', 'aria-label': 'Mais opções' }, itens().filter(Boolean).map(function (x) {
      if (x.grupo) return h('div', { class: 'mais-grupo', role: 'presentation' }, x.grupo);
      return h('button', { id: x.id || null, class: 'mais-item' + (x.ativo ? ' ativo' : ''), type: 'button', role: 'menuitem', onclick: function () { fecharMais(); x.fn(); } },
        h('span', { class: 'mais-txt' }, h('b', null, x.nome), x.desc ? h('small', null, x.desc) : null));
    }));
    const fundo = h('div', { class: 'mais-fundo' }, painel);
    const a = {
      bt: bt, fundo: fundo,
      sair: function () { fecharMais(); },
      rolou: function (e) { if (!painel.contains(e.target) && window.innerWidth > 759) fecharMais(); },
      fora: function (e) { if (painel.contains(e.target) || bt.contains(e.target)) return; fecharMais(); },
      tecla: function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharMais(true); return; }
        if (e.key === 'Tab') { fecharMais(); return; }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(e.key) < 0) return;
        e.preventDefault(); e.stopPropagation();
        const l = Array.from(painel.querySelectorAll('.mais-item')), i = l.indexOf(document.activeElement);
        const alvo = e.key === 'Home' ? 0 : (e.key === 'End' ? l.length - 1 : (e.key === 'ArrowDown' ? (i + 1) % l.length : (i <= 0 ? l.length - 1 : i - 1)));
        if (l[alvo]) l[alvo].focus();
      }
    };
    document.body.appendChild(fundo);
    if (window.innerWidth > 759) {
      const r = bt.getBoundingClientRect(), w = painel.offsetWidth, alt = painel.offsetHeight;
      painel.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
      const abaixo = window.innerHeight - r.bottom - 14, acima = r.top - 14;
      if (alt <= abaixo) painel.style.top = (r.bottom + 6) + 'px';
      else if (alt <= acima) painel.style.bottom = (window.innerHeight - r.top + 6) + 'px';
      else { painel.style.top = Math.max(8, window.innerHeight - alt - 8) + 'px'; painel.style.maxHeight = (window.innerHeight - 16) + 'px'; painel.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right + 6)) + 'px'; }
    }
    maisAberto = a;
    bt.setAttribute('aria-expanded', 'true');
    document.addEventListener('mousedown', a.fora, true);
    document.addEventListener('keydown', a.tecla, true);
    window.addEventListener('resize', a.sair);
    window.addEventListener('scroll', a.rolou, true);
  }
  function botaoMais(id, itens, titulo) {
    return h('button', { id: id, class: 'bt bt-mais', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: titulo || 'Mais opções',
      onclick: function (e) {
        const bt = e.currentTarget;
        abrirMais(bt, itens);
        // aberto pelo teclado: já entra na lista. Pelo toque, não rouba o foco (o pedal continua valendo)
        if (maisAberto && e.detail === 0) { const p = maisAberto.fundo.querySelector('.mais-item'); if (p) p.focus(); }
      } }, h('span', { class: 'mais-rot' }, 'Mais'), h('span', { 'aria-hidden': 'true' }, ' ▾'));
  }

  /** pergunta de confirmação (o navegador não mostra confirm() aqui dentro) */
  /** rotuloNao: muda o botão de desistir e deixa o foco nele (um toque no pedal não confirma sem querer) */
  function confirmar(titulo, texto, rotuloSim, perigo, rotuloNao) {
    return new Promise(function (resolve) {
      let respondeu = false;
      const fim = function (v) { if (respondeu) return; respondeu = true; fecharJanela(); resolve(v); };
      abrirJanela(titulo, h('div', { class: 'confirma' },
        h('p', null, texto),
        h('div', { class: 'linha-botoes fim' },
          h('button', { class: 'bt' + (rotuloNao ? ' primario' : ''), type: 'button', 'data-foco': rotuloNao ? true : null, onclick: function () { fim(false); } }, rotuloNao || 'Cancelar'),
          h('button', { class: 'bt ' + (perigo ? 'perigo' : 'primario'), type: 'button', 'data-foco': rotuloNao ? null : true, onclick: function () { fim(true); } }, rotuloSim || 'Confirmar'))),
        { aoFechar: function () { if (!respondeu) { respondeu = true; resolve(false); } } });
    });
  }

  /* ───────────── dados: Firebase Firestore (banco único da paróquia) ───────────── */
  const CHAVE = 'slidesmissa1:';



  const Dados = {
    pronto: false, desatualizado: false,       // pronto = a abertura do banco terminou (com ou sem internet)
    itens: new Map(), missas: new Map(), lixeiraItens: new Map(), lixeiraMissas: new Map(),
    usuarios: new Map(), config: null,
    grupos: new Map(), escala: new Map(), escalaPronta: false, escalaSemRegras: false,     // só para contas aprovadas
    fb: null, auth: null, usuario: null, perfil: null,
    _unsubPerfil: null, _unsubUsuarios: null,
    _img: new Map(), _ouvintes: [],
    ouvir: function (fn) { this._ouvintes.push(fn); },
    _avisa: function (tipo) { this._ouvintes.forEach(function (fn) { try { fn(tipo); } catch (e) { console.error(e); } }); }
  };
  function lerLocal(nome, padrao) { try { const v = localStorage.getItem(CHAVE + nome); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } }
  function gravarLocal(nome, v) { try { localStorage.setItem(CHAVE + nome, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function lerSessao(nome, padrao) { try { const v = sessionStorage.getItem(CHAVE + nome); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } }
  function gravarSessao(nome, v) { try { if (v == null) sessionStorage.removeItem(CHAVE + nome); else sessionStorage.setItem(CHAVE + nome, JSON.stringify(v)); } catch (e) { /* ok */ } }
  function mapaParaObj(m) { const o = {}; m.forEach(function (v, k) { o[k] = v; }); return o; }

  /** a ligação com o banco vem pronta no index.html (window.MISSA_FIREBASE) */
  function obterCredenciaisFirebase() {
    const emb = window.MISSA_FIREBASE || {};
    return String(emb.apiKey || '').trim() && String(emb.projectId || '').trim() ? emb : null;
  }

  function mensagemErro(e) {
    const c = e && (e.code || e.message);
    if (c === 'SO_COORDENACAO') return 'Só a coordenação pode mudar isto. Entre com a conta de um Coordenador ou Administrador.';
    if (c === 'CONFLITO_VERSAO') return 'Outro aparelho alterou este conteúdo há pouco.';
    if (c === 'permission-denied') return 'Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.';
    if (c === 'resource-exhausted') return 'Muitas gravações seguidas. Espere alguns segundos e tente de novo.';
    return 'Não foi possível salvar agora. Confira a conexão e tente de novo.';
  }

  function erroCod(cod) { const e = new Error(cod); e.code = cod; return e; }
  function semId(o) { const c = Object.assign({}, o); delete c.id; return c; }

  /* Só as missas dos últimos meses são carregadas ao abrir; as mais antigas vêm quando alguém pede. Assim o app não fica mais pesado a cada ano. */
  const MESES_MISSAS = 7;
  function corteMissas() { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - MESES_MISSAS); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01'; }
  function missasRecentes() { return Dados.fb.collection('missas').where('data', '>=', corteMissas()); }
  Dados._antigas = new Map(); Dados.todasMissas = false;
  /** traz as missas antigas (e as sem data) uma vez só */
  Dados.carregarAntigas = async function (deNovo) {
    if (!Dados.fb) return false;
    if (Dados.todasMissas && !deNovo) return true;
    try {
      const s = await Dados.fb.collection('missas').get(), corte = corteMissas();        // tudo mesmo: a cópia de segurança depende disto
      Dados._antigas.clear();
      s.docs.forEach(function (d) { const o = Object.assign({ id: d.id }, d.data()); if (!(String(o.data || '') >= corte)) Dados._antigas.set(d.id, o); });
      Dados.todasMissas = true; juntarAntigas(); Dados._avisa('missas');
      return true;
    } catch (e) { console.error('missas antigas', e); return false; }
  };
  /** missas guardadas sem data também aparecem ao abrir (são poucas) */
  async function buscarSemData() {
    try { const s = await Dados.fb.collection('missas').where('data', '==', '').get(); if (!s.docs.length) return; s.docs.forEach(function (d) { Dados._antigas.set(d.id, Object.assign({ id: d.id }, d.data())); }); juntarAntigas(); Dados._avisa('missas'); } catch (e) { /* vêm em "Ver as mais antigas" */ }
  }
  function juntarAntigas() { Dados._antigas.forEach(function (o, id) { (o.apagado ? Dados.lixeiraMissas : Dados.missas).set(id, o); }); }
  /** a missa mudou aqui: se ela é das antigas, a cópia guardada acompanha */
  function lembrarAntiga(o) { if (o && o.id && (Dados._antigas.has(o.id) || String(o.data || '') < corteMissas())) Dados._antigas.set(o.id, o); else if (o) Dados._antigas.delete(o.id); }

  Dados.sincronizar = async function (interativo) {
    if (!Dados.fb) {
      if (interativo) location.reload();
      return false;
    }
    try {
      const r = await Promise.all([
        Dados.fb.collection('itens').get(),
        missasRecentes().get(),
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

  /** Ao voltar para o app: busca só o que mudou desde a última atualização (com 2 horas de folga, por causa de relógios errados).
      As mudanças já chegam ao vivo; isto cobre o celular que acordou com a conexão parada. Antes, baixava o banco inteiro. */
  Dados.buscarNovidades = async function () {
    if (!Dados.fb) return false;
    if (Dados.desatualizado || !Dados._itensEm || !Dados._missasEm) return Dados.sincronizar(false);
    const agora = Date.now(), folga = 2 * 3600000;
    try {
      const r = await Promise.all([
        Dados.fb.collection('itens').where('atualizado', '>', Dados._itensEm - folga).get(),
        Dados.fb.collection('missas').where('atualizado', '>', Dados._missasEm - folga).get(),
        Dados.fb.doc('config/geral').get()
      ]);
      const juntar = function (snap, vivos, lixo) {
        let mudou = false;
        snap.docs.forEach(function (d) {
          const obj = Object.assign({ id: d.id }, d.data()), aqui = vivos.get(d.id) || lixo.get(d.id);
          if (aqui && (aqui.atualizado || 0) >= (obj.atualizado || 0)) return;
          mudou = true; vivos.delete(d.id); lixo.delete(d.id); (obj.apagado ? lixo : vivos).set(d.id, obj); if (vivos === Dados.missas) lembrarAntiga(obj);
        });
        return mudou;
      };
      Dados._itensEm = Dados._missasEm = agora;
      if (juntar(r[0], Dados.itens, Dados.lixeiraItens)) { Dados.itens.forEach(function (x) { x.oficial = !!x.oficial; }); gravarLocal('cache_itens', mapaParaObj(Dados.itens)); Dados._avisa('itens'); }
      if (juntar(r[1], Dados.missas, Dados.lixeiraMissas)) { gravarLocal('cache_missas', mapaParaObj(Dados.missas)); Dados._avisa('missas'); }
      if (r[2].exists) {
        const cfg = JSON.parse(JSON.stringify(r[2].data()));
        if (!Dados.config || (cfg.atualizado || 0) > (Dados.config.atualizado || 0)) { Dados.config = cfg; gravarLocal('cache_config', cfg); Dados._avisa('config'); }
      }
      return true;
    } catch (e) { console.error('novidades firebase', e); return false; }
  };

  function aplicarSnapItensFb(snap) {
    const ativos = new Map(), lixo = new Map();
    snap.docs.forEach(function (d) {
      const obj = Object.assign({ id: d.id }, d.data());
      obj.oficial = !!obj.oficial;
      if (obj.apagado) lixo.set(d.id, obj); else ativos.set(d.id, obj);
    });
    Dados.itens = ativos; Dados.lixeiraItens = lixo; Dados._itensEm = Date.now();
    gravarLocal('cache_itens', mapaParaObj(ativos));
    Dados._avisa('itens');
  }
  function aplicarSnapMissasFb(snap) {
    const ativas = new Map(), lixo = new Map();
    snap.docs.forEach(function (d) {
      const obj = Object.assign({ id: d.id }, d.data());
      if (obj.apagado) lixo.set(d.id, obj); else ativas.set(d.id, obj);
    });
    Dados.missas = ativas; Dados.lixeiraMissas = lixo; Dados._missasEm = Date.now();
    snap.docs.forEach(function (d) { Dados._antigas.delete(d.id); }); juntarAntigas();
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
    const ref = Dados.fb.doc('itens/' + it.id);
    const coord = ehCoordenador();
    const esperado = opt.forcar ? null : (opt.esperadoEm != null ? opt.esperadoEm : (item.atualizado || null));
    let salvoFinal = null;
    await Dados.fb.runTransaction(async function (tx) {
      const snap = await tx.get(ref);
      const ant = snap.exists ? snap.data() : null;
      if (ant && esperado && (ant.atualizado || 0) > esperado) {
        throw erroCod('CONFLITO_VERSAO');
      }
      if (ant && ant.oficial && !coord) {
        throw erroCod('SO_COORDENACAO');
      }
      const payload = Object.assign({}, semId(it));
      // "oficial" = só a coordenação muda. O que a coordenação cria já nasce assim; o que um músico cria nasce aberto
      payload.oficial = coord ? (it.oficial == null ? (ant ? !!ant.oficial : true) : !!it.oficial) : (ant ? !!ant.oficial : false);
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
  };
  Dados.apagarItem = async function (id) {
    const ant = Dados.itens.get(id);
    if (ant && ant.oficial && !ehCoordenador()) throw erroCod('SO_COORDENACAO');
    const ts = Date.now();
    await Dados.fb.doc('itens/' + id).set({ apagado: true, atualizado: ts, editadoPorNome: nomeUsuarioAtual() || '' }, { merge: true });
    if (ant) { ant.apagado = true; ant.atualizado = ts; Dados.lixeiraItens.set(id, ant); }
    Dados.itens.delete(id);
    Dados._avisa('itens');
  };
  Dados.restaurarItem = async function (id) {
    if (!ehCoordenador()) throw erroCod('SO_COORDENACAO');
    const ts = Date.now();
    await Dados.fb.doc('itens/' + id).set({ apagado: false, atualizado: ts }, { merge: true });
    const ant = Dados.lixeiraItens.get(id);
    if (ant) { ant.apagado = false; ant.atualizado = ts; Dados.itens.set(id, ant); }
    Dados.lixeiraItens.delete(id);
    Dados._avisa('itens');
  };
  /** compara duas versões da missa ignorando datas e autoria (evita falso conflito quando a gravação anterior já tinha chegado) */
  function mesmoConteudoMissa(a, b) {
    const FORA = { id: 1, atualizado: 1, criado: 1, criadoPor: 1, criadoPorNome: 1, editadoPor: 1, editadoPorNome: 1, apagado: 1 };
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
    const ref = Dados.fb.doc('missas/' + c.id);
    const autorUid = Dados.usuario ? Dados.usuario.uid : '';
    const autorNome = nomeUsuarioAtual();
    const esperado = opt.forcar ? null : (opt.esperadoEm != null ? opt.esperadoEm : (m.atualizado || null));
    let salvoFinal = null;
    await Dados.fb.runTransaction(async function (tx) {
      const snap = await tx.get(ref);
      const ant = snap.exists ? snap.data() : null;
      if (ant && esperado && (ant.atualizado || 0) > esperado && !mesmoConteudoMissa(ant, c)) {
        throw erroCod('CONFLITO_VERSAO');
      }
      const payload = semId(c);
      delete payload.pinHash; delete payload.temPin;            // sobra do PIN das primeiras versões: não volta para o banco
      payload.apagado = false;
      payload.atualizado = agora;
      if (ant && ant.criadoPor) { payload.criadoPor = ant.criadoPor; payload.criadoPorNome = ant.criadoPorNome || ''; }
      else if (autorUid) { payload.criadoPor = autorUid; payload.criadoPorNome = autorNome; }
      if (autorUid) payload.editadoPor = autorUid;
      if (autorNome) payload.editadoPorNome = autorNome;
      tx.set(ref, payload);
      salvoFinal = Object.assign({ id: c.id }, payload);
    });
    Dados.missas.set(c.id, salvoFinal); lembrarAntiga(salvoFinal);
    Dados.lixeiraMissas.delete(c.id);
    Dados._avisa('missas');
    return salvoFinal;
  };
  Dados.apagarMissa = async function (id) {
    const ant = Dados.missas.get(id);
    const ts = Date.now();
    await Dados.fb.doc('missas/' + id).set({ apagado: true, atualizado: ts }, { merge: true });
    if (ant) { ant.apagado = true; ant.atualizado = ts; Dados.lixeiraMissas.set(id, ant); lembrarAntiga(ant); }
    Dados.missas.delete(id);
    Dados._avisa('missas');
  };
  Dados.restaurarMissa = async function (id) {
    if (!ehCoordenador()) throw erroCod('SO_COORDENACAO');
    const ts = Date.now();
    await Dados.fb.doc('missas/' + id).set({ apagado: false, atualizado: ts }, { merge: true });
    const ant = Dados.lixeiraMissas.get(id);
    if (ant) { ant.apagado = false; ant.atualizado = ts; Dados.missas.set(id, ant); lembrarAntiga(ant); }
    Dados.lixeiraMissas.delete(id);
    Dados._avisa('missas');
  };
  Dados.salvarConfig = async function (cfg) {
    if (!ehCoordenador()) throw erroCod('SO_COORDENACAO');
    const payload = Object.assign({}, cfg, { atualizado: Date.now() });
    await Dados.fb.doc('config/geral').set(payload);
    Dados.config = cfg;
    Dados._avisa('config');
  };
  Dados.salvarImagem = async function (id, im) {       // im: { ext, b64 }
    Dados._img.set(id, Promise.resolve(im));
    await Dados.fb.doc('imagens/' + id).set({ ext: im.ext === 'png' ? 'png' : 'jpeg', b64: String(im.b64 || '') });
    gravarLocal('img:' + id, im);
  };
  Dados.imagem = function (id) {                        // → Promise<{ext,b64}|null>
    if (Dados._img.has(id)) return Dados._img.get(id);
    const loc = lerLocal('img:' + id, null);
    if (!Dados.fb && !(loc && loc.b64)) return Promise.resolve(null);
    const p = loc && loc.b64 ? Promise.resolve(loc) : Dados.fb.doc('imagens/' + id).get().then(function (s) {
      if (!s.exists || !s.data().b64) return null;
      const im = { ext: s.data().ext, b64: s.data().b64 };
      gravarLocal('img:' + id, im);
      return im;
    }).catch(function () { return null; });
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
    if (!Dados.fb) return;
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
    if (!Dados.fb) return null;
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
    if (!Dados.fb) return function () {};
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
    if (!Dados.fb || !uid) return;
    const dados = Object.assign({}, patch, { atualizado: Date.now() });
    await Dados.fb.doc('usuarios/' + uid).set(dados, { merge: true });
  };
  Dados.lerMissa = async function (id) {
    const mid = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!mid) return null;
    if (Dados.missas.has(mid)) return Dados.missas.get(mid);
    if (!Dados.fb) return null;
    try {
      const snap = await Dados.fb.doc('missas/' + mid).get();
      if (!snap.exists) return null;
      const obj = Object.assign({ id: snap.id }, snap.data());
      if (obj.apagado) return null;
      Dados.missas.set(obj.id, obj); lembrarAntiga(obj);
      return obj;
    } catch (e) { return null; }
  };

  /* Grupos de música e escala: só contas aprovadas leem; só a coordenação grava.
     Têm telefones, por isso nunca vão para lugar público nem para a cópia automática do GitHub. */
  const colecaoParaMapa = function (snap) { const m = new Map(); snap.docs.forEach(function (d) { m.set(d.id, Object.assign({ id: d.id }, d.data())); }); return m; };
  Dados.ligarEscala = function () {
    if (Dados._unsubEscala || !Dados.fb) return;
    const falha = function (e) { if (e && e.code === 'permission-denied') { Dados.escalaSemRegras = true; Dados._avisa('escala'); } };
    const a = Dados.fb.collection('grupos').onSnapshot(function (s) {
      Dados.grupos = colecaoParaMapa(s); Dados.escalaSemRegras = false; Dados.escalaPronta = true;
      gravarLocal('cache_grupos', mapaParaObj(Dados.grupos)); Dados._avisa('grupos');
    }, falha);
    const b = Dados.fb.collection('escala').onSnapshot(function (s) {
      const novo = colecaoParaMapa(s);
      Object.keys(escalaPendente).forEach(function (k) { if (Dados.escala.has(k)) novo.set(k, Dados.escala.get(k)); });     // o que ainda não foi gravado aqui vale mais
      Dados.escala = novo; Dados.escalaPronta = true;
      gravarLocal('cache_escala', mapaParaObj(novo)); Dados._avisa('escala');
    }, falha);
    const t = Dados.fb.collection('trocas').onSnapshot(function (s) { Dados.trocas = colecaoParaMapa(s); Dados.trocasOk = true; Dados._avisa('escala'); }, function () { Dados.trocasOk = false; Dados._avisa('escala'); });
    Dados._unsubEscala = function () { a(); b(); t(); };
    const cg = lerLocal('cache_grupos', null), ce = lerLocal('cache_escala', null);
    if (cg && !Dados.grupos.size) Object.keys(cg).forEach(function (k) { Dados.grupos.set(k, cg[k]); });
    if (ce && !Dados.escala.size) Object.keys(ce).forEach(function (k) { Dados.escala.set(k, ce[k]); });
  };
  Dados.desligarEscala = function (saiu) {
    if (Dados._unsubEscala) { try { Dados._unsubEscala(); } catch (e) {} Dados._unsubEscala = null; }
    Dados.trocas = new Map(); Dados.trocasOk = false;
    Dados.grupos = new Map(); Dados.escala = new Map(); Dados.escalaSemRegras = false; Dados.escalaPronta = false;
    if (saiu) { try { localStorage.removeItem(CHAVE + 'cache_grupos'); localStorage.removeItem(CHAVE + 'cache_escala'); } catch (e) { /* ok */ } }
  };
  Dados.salvarGrupo = async function (g) {
    if (!ehCoordenador()) throw erroCod('SO_COORDENACAO');
    const c = Object.assign({ criado: Date.now() }, semId(g), { atualizado: Date.now() });
    await Dados.fb.doc('grupos/' + g.id).set(c);
    const nomeVelho = (Dados.grupos.get(g.id) || {}).nome;
    Dados.grupos.set(g.id, Object.assign({ id: g.id }, c)); Dados._avisa('grupos');
    if (nomeVelho && nomeVelho !== c.nome) Dados.escala.forEach(function (d, k) { if (k >= ESC.mesDoDia(hojeISO()) && k !== 'padrao') Dados.espelharEscala(k).catch(function () { /* sem link */ }); });
  };
  Dados.apagarGrupo = async function (id) {
    if (!ehCoordenador()) throw erroCod('SO_COORDENACAO');
    await Dados.fb.doc('grupos/' + id).delete();
    Dados.grupos.delete(id); Dados._avisa('grupos');
  };
  /** grava um mês inteiro (ou o padrão da semana). Se outro aparelho gravou antes, avisa em vez de passar por cima. */
  Dados.salvarEscala = async function (id, d) {
    if (!ehCoordenador()) throw erroCod('SO_COORDENACAO');
    const ref = Dados.fb.doc('escala/' + id), c = Object.assign(semId(d), { atualizado: Date.now(), por: nomeUsuarioAtual() || '' });
    await Dados.fb.runTransaction(async function (tx) {
      const s = await tx.get(ref), ant = s.exists ? s.data() : null;
      if (ant && (ant.atualizado || 0) > (d.atualizado || 0)) throw erroCod('CONFLITO_VERSAO');
      tx.set(ref, c);
    });
    const aqui = Dados.escala.get(id);
    if (aqui) aqui.atualizado = c.atualizado; else Dados.escala.set(id, Object.assign({ id: id }, c));
    if (id !== 'padrao') Dados.espelharEscala(id).catch(function (e) { console.warn('link da escala', e); });
  };
  /** Link para quem não tem conta: uma cópia só com dia, hora e nome, sem telefones nem códigos. Existe só com o link ligado e o mês publicado. */
  Dados.espelharEscala = async function (mes) {
    const p = Dados.escala.get('padrao'), d = Dados.escala.get(mes), ref = Dados.fb.doc('escala_publica/' + mes);
    if (!p || !p.linkPublico) return;
    if (!d || !d.publicada) { await ref.delete(); return; }
    await ref.set({ atualizado: Date.now(), linhas: linhasDoMes(mes).map(function (l) { const x = { id: l.id, data: l.data, hora: l.hora, nome: nomeNaEscala(l), etiqueta: l.etiqueta || '' }; if (l.festa) x.festa = true; if (l.sem) x.sem = true; return x; }) });
  };
  Dados.trocas = new Map(); Dados.trocasOk = false;
  Dados.apagarEscala = async function (id) {
    if (!ehCoordenador()) throw erroCod('SO_COORDENACAO');
    delete escalaPendente[id];
    await Dados.fb.doc('escala/' + id).delete();
    Dados.escala.delete(id); Dados.espelharEscala(id).catch(function () { /* sem link */ }); Dados._avisa('escala');
  };

  async function iniciarDados() {
    const fbCfg = obterCredenciaisFirebase();
    const carregarCacheLocal = function () {
      const ci = lerLocal('cache_itens', null), cm = lerLocal('cache_missas', null), cc = lerLocal('cache_config', null);
      if (ci) Object.keys(ci).forEach(function (k) { if (!Dados.itens.has(k)) Dados.itens.set(k, ci[k]); });
      if (cm) Object.keys(cm).forEach(function (k) { if (!Dados.missas.has(k)) Dados.missas.set(k, cm[k]); });
      if (cc && !Dados.config) Dados.config = cc;
    };
    carregarCacheLocal();
    if (!window.firebase || typeof window.firebase.firestore !== 'function') {
      Dados.pronto = true;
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
      Dados.pronto = true;
      let conectou = false;
      const primeira = function () { let ok; const p = new Promise(function (r) { ok = r; }); return { p: p, ok: ok }; };
      const a = primeira(), b = primeira(), c = primeira();
      const marcarOnline = function () {
        conectou = true;
        if (Dados.desatualizado) { Dados.desatualizado = false; Dados._avisa('estado'); }
      };
      let unsubItens = null, unsubMissas = null, unsubGeral = null, ouvinteCaiu = false;
      const anexarOuvintesPrincipais = function (silencioso) {
        ouvinteCaiu = false;
        if (unsubItens) { try { unsubItens(); } catch (e) {} }
        if (unsubMissas) { try { unsubMissas(); } catch (e) {} }
        if (unsubGeral) { try { unsubGeral(); } catch (e) {} }
        const falha = function (quem) {
          return function (e) {
            console.error('firestore', e);
            ouvinteCaiu = true;      // o Firestore encerra o ouvinte que deu erro: precisa ligar de novo
            quem.ok();
            if (!silencioso && e && e.code === 'permission-denied' && Dados.usuario) aviso(mensagemErro(e), 'erro');
          };
        };
        unsubItens = Dados.fb.collection('itens').onSnapshot(function (s) { aplicarSnapItensFb(s); a.ok(); marcarOnline(); }, falha(a));
        unsubMissas = missasRecentes().onSnapshot(function (s) { aplicarSnapMissasFb(s); b.ok(); marcarOnline(); }, falha(b));
        buscarSemData();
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
            if (mudou || !userFb) Dados.desligarEscala(!userFb);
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
                  if (Dados.perfil.ativo && ouvinteCaiu) {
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
                if (ehUsuarioAprovado()) Dados.ligarEscala(); else Dados.desligarEscala(true);
                Dados._avisa('auth');
              }, function () { Dados._avisa('auth'); });
            }
            // itens, missas e ajustes são de leitura pública: entrar na conta só religa se algum ouvinte caiu (antes relia o banco todo)
            if (mudou && ouvinteCaiu) anexarOuvintesPrincipais(true);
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
          Dados.buscarNovidades();
        }
      };
      window.addEventListener('online', reconectarSePreciso);
      window.addEventListener('pageshow', function (ev) { if (ev.persisted || Dados.desatualizado) reconectarSePreciso(); });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reconectarSePreciso(); });
      return;
    } catch (e) {
      console.error('Erro ao iniciar Firebase:', e);
      Dados.pronto = true;
      Dados.desatualizado = true;
      aviso('Não consegui conectar ao Firebase. Confira a conexão ou toque em Offline para tentar de novo.', 'erro');
      return;
    }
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
  function temposDoFiltro(k) { return TEMPOS_MAP[k] ? [k] : []; }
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
  /** aoMudar(tempos, qualquerTempo): escolher um tempo desliga "Qualquer tempo", e vice-versa */
  function elSeletorTempos(temposAtuais, desabilitado, aoMudar, livreAtual) {
    let sel = normalizarTempos(temposAtuais), livre = !!livreAtual && !sel.length;
    const wrap = h('div', { class: 'ed-tempos-chips', role: 'group', 'aria-label': 'Tempos litúrgicos' });
    const chip = function (nome, titulo, cor, ativo, muda) {
      wrap.appendChild(h('button', { type: 'button', class: 'tempo-chip' + (ativo ? ' sel' : ''), title: titulo, 'aria-pressed': ativo ? 'true' : 'false', disabled: !!desabilitado,
        onclick: function () { muda(); desenhar(); aoMudar(sel.slice(), livre); } }, cor ? h('i', { class: 'tempo-dot', style: 'background:' + cor, 'aria-hidden': 'true' }) : null, nome));
    };
    const desenhar = function () {
      limpa(wrap);
      TEMPOS_LIT.forEach(function (t) {
        const ativo = sel.indexOf(t.k) >= 0;
        chip(t.curto, t.nome, t.cor, ativo, function () { livre = false; sel = ativo ? sel.filter(function (x) { return x !== t.k; }) : normalizarTempos(sel.concat([t.k])); });
      });
      chip('Qualquer tempo', 'Serve para o ano todo', '', livre, function () { livre = !livre; if (livre) sel = []; });
    };
    desenhar();
    return wrap;
  }

  const S = {
    aba: 'montar', ajustesAba: 'slides', mobileMontarVista: 'roteiro',
    missa: null, missaSuja: false, mudancas: 0, slideSel: 0, montada: [],
    ocultarFixas: !!lerLocal('ocultarFixas', window.innerWidth <= 760),       // no celular as fixas já prontas começam recolhidas
    banco: { categoria: 'musicas', busca: '', parte: '', tempo: '', cifraFiltro: '', sel: '', rascunho: null, sujo: false, modo: 'slides', tomTeste: '' },
    cifrasOp: Object.assign({ tam: 'normal', colunas: 1, quebra: false, incluirSemCifra: false, indice: true, mostrarObs: true, soLetra: false }, lerLocal('cifrasOp', null) || {}),
    palcoOp: Object.assign({ fs: 16, colunas: 1, vel: 2, seguir: true }, lerLocal('palcoOp', null) || {}),
    importar: { arquivos: [] },
    escala: { mes: EscalaMissa.mesDoDia(hojeISO()), vista: 'mes', so: false, editar: false }
  };

  function ehCelular() {
    const uaMob = /Android|iPhone|iPod|Windows Phone|Mobile/i.test(navigator.userAgent || '');
    return window.innerWidth <= 768 || (uaMob && Math.min(window.innerWidth, window.innerHeight) <= 768);
  }
  function salvarPrefUsuario(chave, valor) {
    gravarLocal(chave, valor);
    if (Dados.usuario) {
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
  function ehAdmin() {
    return !!(Dados.perfil && Dados.perfil.ativo && Dados.perfil.papel === 'admin');
  }
  function ehCoordenador() {
    return !!(Dados.perfil && Dados.perfil.ativo && (Dados.perfil.papel === 'coordenador' || Dados.perfil.papel === 'admin'));
  }
  function ehUsuarioAprovado() {
    return !!(Dados.perfil && Dados.perfil.ativo && Dados.perfil.papel && Dados.perfil.papel !== 'pendente');
  }
  function missaEhMinha(m) {
    if (!m || !Dados.usuario) return false;
    return !!m.criadoPor && m.criadoPor === Dados.usuario.uid;
  }
  function podeEditarMissa(m) {
    if (!m) return false;
    if (!ehUsuarioAprovado()) return false;
    if (ehCoordenador()) return true;
    if (m.criadoPor) return missaEhMinha(m) || missaAbertaAoMeuGrupo(m);
    return !Dados.missas.has(m.id);
  }
  /** o grupo da missa deixou todos os seus músicos mudarem as missas dele */
  function missaAbertaAoMeuGrupo(m) { const g = m && m.grupo && Dados.grupos.get(m.grupo); return !!(g && g.editaJunto && souDoGrupo(g.id)); }
  function podeApagarMissa(m) { return podeEditarMissa(m) && (ehCoordenador() || !m.criadoPor || missaEhMinha(m)); }
  function rotuloSemPermissao(acao) {
    if (Dados.usuario) return 'Aguardando aprovação';
    return acao ? ('Entre para ' + acao) : 'Entre para usar';
  }
  function podeEditarItem(it) {
    if (!ehUsuarioAprovado()) return false;
    if (!it || !it.id) return true;
    return !it.oficial || ehCoordenador();
  }
  function missasSemDono() {
    return Array.from(Dados.missas.values()).filter(function (m) { return m && !m.criadoPor; });
  }
  function missasComPin() { return Array.from(Dados.missas.values()).concat(Array.from(Dados.lixeiraMissas.values())).filter(function (m) { return m && ('pinHash' in m || 'temPin' in m); }); }
  /** Tira de todas as missas o código do PIN das primeiras versões, que o app não usa mais e qualquer visitante consegue ler */
  async function limparPinsAntigos() {
    if (!ehCoordenador()) { aviso(mensagemErro(erroCod('SO_COORDENACAO')), 'erro'); return; }
    const tira = window.firebase.firestore.FieldValue.delete(); let ok = 0, erro = null;
    for (const m of missasComPin()) {
      try {
        await Dados.fb.doc('missas/' + m.id).update({ pinHash: tira, temPin: tira });
        [Dados.missas.get(m.id), Dados.lixeiraMissas.get(m.id), S.missa && S.missa.id === m.id ? S.missa : null].forEach(function (x) { if (x) { delete x.pinHash; delete x.temPin; } });
        ok++;
      } catch (e) { erro = e; }
    }
    gravarLocal('cache_missas', mapaParaObj(Dados.missas));
    if (ok) aviso('PIN antigo apagado de ' + plural(ok, 'missa', 'missas') + '.');
    if (erro) aviso(mensagemErro(erro), 'erro');
    mostrarAba();
  }
  async function vincularMissasAntigasAoUsuarioAtual() {
    if (!Dados.usuario || !ehAdmin()) {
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
    if (!ehUsuarioAprovado()) {
      aviso('Entre na sua conta aprovada para duplicar e salvar sua própria missa.', 'erro');
      abrirModalConta();
      return;
    }
    const c = JSON.parse(JSON.stringify(m));
    c.id = novoId('m');
    c.criado = Date.now();
    c.criadoPor = Dados.usuario ? Dados.usuario.uid : '';
    c.criadoPorNome = nomeUsuarioAtual() || '';
    delete c.temPin; delete c.pinHash;
    delete c.atualizado; delete c.grupo; delete c.linha;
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
  const APP_VERSAO = 'v1', APP_DATA = '28/12/2026';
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
    if (elVer) { elVer.textContent = APP_VERSAO; elVer.title = (pq.appNome || PAROQUIA_PADRAO.appNome) + ' · ' + APP_VERSAO + ' · atualizado em ' + APP_DATA; }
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
        badges.push(h('span', { class: 'etiqueta recente', title: 'Usada recentemente em ' + dataBR(isoUltimo) }, rot));
      }
    }
    if (isoProx) {
      badges.push(h('span', { class: 'etiqueta prog', title: 'Programada para a missa de ' + dataBR(isoProx) }, 'em ' + dataCurta(isoProx)));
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
      ativos: {}, escolhas: {}, tons: {}, extras: [], criado: Date.now(),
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
    if (!Dados.authPronto) return;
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
      // missa aberta antes de o login ser conhecido: sem o dono, ela viraria "só visualização" depois de salva
      if (!S.missa.criadoPor && salva && salva.criadoPor) { S.missa.criadoPor = salva.criadoPor; S.missa.criadoPorNome = salva.criadoPorNome || ''; }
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
    if (S.salmoNaPrimeiraMudanca) { const id = S.salmoNaPrimeiraMudanca; S.salmoNaPrimeiraMudanca = ''; if (id === S.missa.id) setTimeout(function () { if (S.missa && S.missa.id === id) salmoAutomatico(S.missa, true); }, 0); }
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
          d.branco ? 'slide preto' : (d.pt + ' pt' + (d.estourou ? ' · Este slide tem texto demais: divida em dois slides' : (d.pt < 36 ? ' · texto longo: vale dividir' : ''))))));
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
    ta.value = st.cifra; limparAoColar(ta);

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
        } }, 'Limpar'))),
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
  /** página onde a cifra desta música foi encontrada (só endereços do Cifra Club) */
  function linkCifraSeguro(it) { const u = String((it && it.linkCifra) || '').trim(); return /^https:\/\/(www\.)?cifraclub\.com\.br\/[\w\-\/.]+$/i.test(u) ? u : ''; }
  function elPaginaDaCifra(it) {
    const u = linkCifraSeguro(it);
    return h('div', { class: 'cifra-pagina', id: 'cifra-pagina' }, h('span', null, u
      ? (it.linkCifraConferir ? 'Esta página tem a mesma letra, mas a melodia pode ser outra: confira antes. ' : 'Já achamos a página desta música. ') + 'Abra, copie a cifra e cole aqui: a limpeza é automática.'
      : 'Copie a cifra de um site e cole aqui: a limpeza é automática.'),
      h('a', { class: 'bt mini' + (u ? ' primario' : ''), target: '_blank', rel: 'noopener noreferrer', href: u || 'https://www.cifraclub.com.br/?q=' + encodeURIComponent(it.titulo || '') }, u ? 'Abrir a página da cifra' : 'Procurar no Cifra Club'));
  }
  /** ao colar numa caixa vazia, já tira cabeçalho, tablatura e diagramas */
  function limparAoColar(ta) {
    ta.addEventListener('paste', function () {
      if (ta.value.trim()) return;
      setTimeout(function () { const r = C.limparCifraCifraClub(ta.value); if (r.texto && r.texto !== ta.value) { ta.value = (r.tom && !/^\s*tom\s*:/im.test(r.texto) ? 'Tom: ' + r.tom + '\n\n' : '') + r.texto; ta.dispatchEvent(new Event('input', { bubbles: true })); aviso('Cifra colada e limpa.' + (r.tom ? ' Tom: ' + r.tom + '.' : '')); } }, 0);
    });
    return ta;
  }
  function abrirCifraDoItem(item, aoSalvar, aoCancelar) {
    if (!item || !item.id) return;
    const itAtual = Dados.itens.get(item.id) || item;
    if (!podeEditarItem(itAtual)) {
      abrirJanela('Cifra · ' + (itAtual.titulo || 'Sem nome'), h('div', { class: 'confirma' },
        h('p', null, 'Só a coordenação muda esta música. Peça a um Coordenador para pôr a cifra, ou duplique a música no Banco e cole a cifra na sua cópia.'),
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
    ta.value = st.cifra; limparAoColar(ta);

    const salvar = async function () {
      const limpaC = String(st.cifra || '').replace(/\s+$/, '');
      const tomFinal = limpaC ? (C.canonizarTom(st.tom) || C.detectarTom(limpaC) || '') : '';
      const base = Dados.itens.get(itAtual.id) || itAtual;
      const novo = Object.assign({}, base, { cifra: limpaC, tom: tomFinal }); if (limpaC) delete novo.linkCifraConferir;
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

    if (!st.cifra.trim()) cont.appendChild(elPaginaDaCifra(itAtual));
    cont.appendChild(h('div', { class: 'cifra-barra' },
      h('div', { class: 'campo' }, h('span', null, 'Tom original'), h('div', { class: 'cifra-teste' }, selOrig, btDetectar,
        h('button', { class: 'bt mini', type: 'button', title: 'Remove cabeçalhos, tablaturas e diagramas do CifraClub', onclick: function () {
          if (!st.cifra.trim()) { aviso('Cole a cifra primeiro.', 'erro'); return; }
          const res = C.limparCifraCifraClub(st.cifra);
          st.cifra = res.texto; ta.value = res.texto;
          if (res.tom && !st.tom) { st.tom = res.tom; selOrig.value = res.tom; }
          desenharTeste(); desenharPrevia();
          aviso('Cifra limpa!' + (res.tom ? (' Tom: ' + res.tom) : ''));
        } }, 'Limpar'))),
      boxTeste));
    cont.appendChild(h('div', { class: 'cifra-parte-grid' }, ta, previaBox));
    cont.appendChild(h('div', { class: 'linha-botoes fim' },
      st.cifra.trim() ? h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: function () { st.cifra = ''; st.tom = ''; st.tomTeste = ''; salvar(); } }, 'Limpar cifra') : null,
      h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); if (aoCancelar) aoCancelar(); } }, 'Cancelar'),
      h('button', { class: 'bt primario', type: 'button', onclick: salvar }, 'Salvar cifra no banco')));

    abrirJanela('Cifra · ' + (itAtual.titulo || 'Sem nome'), cont, { larga: true });
  }

  /** músicas ativas da missa para o caderno de cifras (usa apenas dados existentes — sem alterar a base) */
  /** o tom já vai no título de cada música: tira a linha "Tom: G" da cifra impressa */
  function semLinhaDeTom(txt) { return String(txt || '').split('\n').filter(function (l) { return C.analisarLinhaCifra(l).tipo !== 'tom'; }).join('\n').replace(/^\s*\n/, ''); }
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
          cifraBase: tomAtual ? semLinhaDeTom(cf.cifra) : cf.cifra, textoFinal: tomAtual ? semLinhaDeTom(textoFinal) : textoFinal, semCifra: false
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
        ctrl.appendChild(h('a', { class: 'bt quieto mini', href: x.link, target: '_blank', rel: 'noopener noreferrer', title: 'Ouvir referência em nova aba' }, 'Ouvir'));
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
          if (entregarArquivo(nome, blob)) aviso('Caderno Word pronto: ' + nome);
        } catch (e) { console.error(e); aviso('Não foi possível gerar o arquivo .docx.', 'erro'); }
        finally { bt.disabled = false; bt.textContent = txtOrig; }
      };
      const baixarHtml = async function () {
        if (!temAlgo) { aviso('Nenhuma cifra para baixar ainda.', 'erro'); return; }
        const html = C.gerarHtmlCifras(cad, expOpt);
        const nome = nomeSeguro(prefArq + (m.titulo || 'Missa') + (m.data ? ' - ' + m.data : '')) + '.html';
        if (entregarArquivo(nome, new Blob([html], { type: 'text/html;charset=utf-8' }))) aviso('Caderno interativo offline pronto: ' + nome);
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
        catch (e) { aviso('Não foi possível copiar automaticamente. Use Baixar .docx.', 'erro'); }
      };

      const topBar = h('header', { class: 'caderno-top' },
        h('div', { class: 'caderno-top-l' },
          h('button', { class: 'bt mini', type: 'button', onclick: fechar }, '← Voltar'),
          h('strong', { class: 'caderno-top-tit' }, (op.soLetra ? 'Caderno de Letras' : 'Caderno de Cifras') + ' · ' + cad.titulo)),
        h('div', { class: 'caderno-top-r' },
          temAlgo ? h('div', { class: 'caderno-modo', role: 'tablist', 'aria-label': 'Modo de visualização' },
            h('button', { type: 'button', class: op.vista !== 'split' ? 'sel' : '', onclick: function () { op.vista = 'a4'; salvarOp(); desenhar(); } }, 'Folha A4'),
            h('button', { type: 'button', class: op.vista === 'split' ? 'sel' : '', onclick: function () { op.vista = 'split'; salvarOp(); desenhar(); } }, 'Por música')) : null,
          h('button', { class: 'bt primario mini', type: 'button', disabled: !temAlgo, onclick: imprimirPdf }, 'Imprimir / PDF'),
          h('button', { class: 'bt mini', type: 'button', disabled: !temAlgo, onclick: baixarDocx }, '.docx'),
          h('button', { class: 'bt mini', type: 'button', disabled: !temAlgo, title: 'Arquivo único offline com transposição, Capo, Só letra e auto-rolagem no tablet/celular', onclick: baixarHtml }, '.html offline'),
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
            h('span', null, 'Modo Só letra (cantores)')),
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
      S.banco.rascunho = rascunhoDoItem(it);
      bancoLimpo();
      S.banco.modo = modo || (ehParteFixaSemCifra(it.parte) ? 'slides' : 'slides');
      S.banco.tomTeste = '';
    }
    mostrarAba();
  }

  /* ───────────── Modo Palco (músico solo: cifra + controle de slides + telão 2ª tela) ───────────── */
  function textoDoDesenho(d, junta) {
    if (!d || d.branco || !d.formas) return '';
    const out = [];
    d.formas.forEach(function (f) {
      if (f.tipo !== 'texto' || f.papel === 'credito') return;
      (f.paras || []).forEach(function (p) {
        const s = (p.runs || []).map(function (r) { return r.t; }).join('');
        if (s.trim()) out.push(s);
      });
    });
    return out.join(junta || ' ');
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
    if (!Dados.fb) {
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
    const montarBase = function () { return C.montarMissa(m.titulo, partesDaMissa(m), estiloDaMissa()); };
    let montada = montarBase();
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
    if (!ehDemoTour && S.slideSel >= montada.length) S.slideSel = 0;

    const op = S.palcoOp;
    const salvarOp = function () { gravarLocal('palcoOp', op); };
    const st = {
      idx: S.slideSel,
      chaveAjustes: '',
      ajustes: [],              // o que mudou na hora: { t: 'extra', id, em } ou { t: 'oracao', id }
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
    const PARTE_ORACAO = 'oracao_eucaristica';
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

    const el = h('div', { class: 'palco', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Modo Palco', tabindex: '-1' });
    const elRelogio = h('span', { class: 'palco-relogio' });
    const podeRemoto = !!Dados.fb;
    const elSalaTag = h('span', { class: 'palco-sala-tag' }, 'Local · Ensaio');
    const elDotTx = h('span', { class: 'palco-dot' });
    const btTx = podeRemoto ? h('button', { id: 'p-bt-tx', class: 'bt', type: 'button', title: ehUsuarioAprovado() ? 'Escolhe a sala do projetor e transmite os slides ao vivo' : 'Entre com uma conta aprovada para transmitir ao projetor', onclick: function (e) { e.currentTarget.blur(); if (!ehUsuarioAprovado()) { aviso('Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.', 'erro'); abrirModalConta(); return; } if (st.transmitindo) alternarTransmitir(false); else abrirModalSalaPalco('transmitir'); } }, elDotTx, h('span', { id: 'p-tx-txt' }, ehUsuarioAprovado() ? 'Transmitir Telão' : rotuloSemPermissao('transmitir'))) : null;
    const copiarLinkTelao = async function () {
      const url = linkTelaoRemoto(st.salaAtual);
      try { await navigator.clipboard.writeText(url); aviso('Link de ' + nomeDaSala(st.salaAtual) + ' copiado.'); }
      catch (err) { aviso('Abra no projetor: ' + url); }
    };
    const elDotSeg = h('span', { class: 'palco-dot' });
    const btSeguir = podeRemoto ? h('button', { id: 'p-bt-seguir', class: 'bt', type: 'button', title: 'Acompanha automaticamente o slide que outro músico estiver transmitindo (sua cifra muda junto)', onclick: function (e) { e.currentTarget.blur(); if (st.seguindo) alternarSeguir(false); else abrirModalSalaPalco('seguir'); } }, elDotSeg, h('span', { id: 'p-seg-txt' }, 'Seguir ao vivo')) : null;

    const btEspera = h('button', { id: 'p-bt-espera', class: 'bt', type: 'button', title: 'Exibe o brasão da paróquia no telão antes/depois da missa (atalho: W)', onclick: function (e) { e.currentTarget.blur(); alternarEspera(); } }, 'Espera (W)');
    const btPreto = h('button', { id: 'p-bt-preto', class: 'bt', type: 'button', title: 'Deixa o telão todo preto sem perder o slide atual (atalho: B)', onclick: function (e) { e.currentTarget.blur(); alternarBlackout(); } }, 'Tela preta (B)');
    const rotuloSoCifra = function () { return !st.soCifra ? 'Só cifra' : (window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 'Slides' : 'Mostrar slides'); };
    const btSoCifra = h('button', { id: 'p-bt-socifra', class: 'bt' + (st.soCifra ? ' ativo' : ''), type: 'button', title: 'Oculta o painel de slides para a banda ver a cifra em tela inteira (atalho: C)', onclick: function (e) { e.currentTarget.blur(); alternarSoCifra(); } }, 'Só cifra');
    const btRotMob = h('button', { id: 'p-bt-rot-mob', class: 'bt bt-palco-rot', type: 'button', title: 'Mostrar ou ocultar o Roteiro da missa e + Canto extra (atalho: L)', onclick: function (e) { e.currentTarget.blur(); if (window.innerWidth >= 1020 && !st.soCifra) alternarRoteiroDesktop(); else abrirRoteiroMobile(); } }, 'Roteiro');
    // "Mais": o que se usa uma vez por missa, ou nem isso
    const btMais = botaoMais('p-bt-mais', function () {
      const pc = window.innerWidth >= 760, hdmi = !!(st.winTelao && !st.winTelao.closed);
      return [
        oracoesDoBanco().length > 1 && temOracaoNaMissa() ? { id: 'p-bt-oracao', nome: 'Trocar a Oração Eucarística', desc: 'O padre vai rezar outra? Troque sem sair do ar', fn: abrirTrocaOracao } : null,
        { id: 'p-bt-extra', nome: 'Canto extra', desc: 'Projeta uma música que não estava no roteiro', fn: function () { abrirCantoEmergencia(); } },
        { id: 'p-bt-alerta', nome: st.alertaTexto ? 'Aviso no telão: ligado' : 'Aviso no telão', desc: st.alertaTexto ? '"' + st.alertaTexto.slice(0, 60) + '" · toque para mudar ou tirar' : 'Faixa no rodapé, sem sair do slide', ativo: !!st.alertaTexto, fn: function () { abrirModalAlertaPalco(); } },
        pc ? { id: 'p-bt-telao', nome: hdmi ? 'HDMI: tela do projetor aberta' : 'HDMI (projetor no cabo)', desc: hdmi ? 'Toque para trazer a janela para a frente' : 'Abre a janela limpa para arrastar ao projetor. Não usa internet', ativo: hdmi, fn: function () { abrirTelao(); } } : null,
        pc ? { id: 'p-bt-pe', nome: 'Pedal ou mouse no pé (M)', desc: 'Clique esquerdo avança, direito volta', ativo: st.mousePe, fn: function () { alternarMousePe(); } } : null,
        st.transmitindo ? { id: 'p-bt-link', nome: 'Copiar o link do telão', desc: 'Para abrir em outra tela de ' + nomeDaSala(st.salaAtual), fn: copiarLinkTelao } : null,
        { id: 'p-bt-tema', nome: temaEfetivo() === 'dark' ? 'Tela clara' : 'Tela escura', desc: 'Só muda a sua tela, não o telão', fn: function () { alternarTema(); } }
      ];
    }, 'Trocar a oração, canto extra, aviso, HDMI, pedal e tema');
    const atualizarBtMais = function () {
      const r = $('.mais-rot', btMais); if (!r) return;
      const on = [];
      if (st.winTelao && !st.winTelao.closed) on.push('HDMI ✓');
      if (st.alertaTexto) on.push('Aviso ✓');
      r.textContent = on.length ? 'Mais · ' + on.join(' · ') : 'Mais';
      btMais.classList.toggle('ativo', on.length > 0);
    };
    const btSair = h('button', { class: 'bt mini bt-palco-sair', type: 'button', title: 'Sair do Modo Palco (atalho: Esc)', onclick: function (e) { e.currentTarget.blur(); pedirParaSair(); } }, '← Sair');

    const elAvisoVivo = h('div', { class: 'palco-aviso-vivo oculto' });
    const elCifraCab = h('div', { class: 'palco-cifra-cab' });
    const elCifraCorpo = h('div', { class: 'palco-cifra-corpo' });
    const elSlideAtualBox = h('div', { class: 'palco-slide-atual' });
    const elBadgeAr = h('span', { class: 'palco-badge-ar' }, 'NO AR');
    const elContAr = h('span', null);
    const btAnt = h('button', { class: 'bt', type: 'button', onclick: function (e) { e.currentTarget.blur(); voltarOuRolar(); } }, '‹ Anterior');
    const btProx = h('button', { class: 'bt primario', type: 'button', onclick: function (e) { e.currentTarget.blur(); avancarOuRolar(); } }, 'Próximo ›');
    const btIni = h('button', { class: 'bt', id: 'p-bt-inicio', type: 'button', title: 'Volta ao começo da música atual (atalho: I)', onclick: function (e) { e.currentTarget.blur(); inicioDaMusica(); } }, 'Início');
    const btRef = h('button', { class: 'bt', id: 'p-bt-refrao', type: 'button', title: 'Vai para o refrão (atalho: F)', onclick: function (e) { e.currentTarget.blur(); irRefrao(); } }, 'Refrão');
    const btPulaPreto = h('button', { class: 'bt', id: 'p-bt-pula-preto', type: 'button', title: 'O canto acabou antes? Pula direto para o próximo slide preto (atalho: P)', onclick: function (e) { e.currentTarget.blur(); irProximoPreto(); } }, 'Próx. preto ›');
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
      h('div', { class: 'palco-ctrl' }, btRotMob, btTx, btSeguir, btMais)));
    el.appendChild(elAvisoVivo);

    el.appendChild(h('div', { class: 'palco-corpo' },
      elRoteiro,
      h('section', { class: 'palco-cifra', 'aria-label': 'Cifra da música atual' }, elCifraCab, elCifraCorpo),
      h('aside', { class: 'palco-dir', 'aria-label': 'Controle dos slides' },
        h('div', { class: 'palco-card palco-card-ar' },
          h('div', { class: 'palco-card-cab' }, elBadgeAr, elContAr),
          elSlideAtualBox,
          h('div', { class: 'palco-nav-bts' }, btAnt, btProx),
          h('div', { class: 'palco-musica-bts' }, btIni, btRef, btPulaPreto),
          h('div', { class: 'palco-vivo-bts' }, btEspera, btPreto)),
        h('div', { class: 'palco-card palco-card-prox' },
          h('div', { class: 'palco-card-cab' }, h('span', null, 'Próximo slide')),
          elProxSlide),
        h('div', { class: 'palco-dica' }, '← / →: Slides · I: Início da música · F: Refrão · P: Próximo preto · L: Roteiro · W: Espera · B: Preta · C: Só cifra · R: Rolar'))));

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
    st.relogioInt = setInterval(function () { atualizaRelogio(); atualizarStatusTelao(); }, 15000);      // também percebe se a janela do HDMI foi fechada

    // Wake Lock para não apagar a tela durante a missa
    const pedirWake = async function () {
      try { if (navigator.wakeLock && navigator.wakeLock.request) st.wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ok */ }
    };
    pedirWake();
    const aoVis = function () { if (document.visibilityState === 'visible') pedirWake(); };
    document.addEventListener('visibilitychange', aoVis);

    /** Selo sobre o slide: diz para onde ele está indo agora. Muda na hora de transmitir, seguir ou abrir e fechar o HDMI */
    const atualizarSelo = function () {
      if (st.fechado) return;
      const d = desenhoNaTela(), preto = !!(d && d.branco), hdmi = !!(st.winTelao && !st.winTelao.closed), fora = st.transmitindo || hdmi;
      elBadgeAr.textContent = st.modoEspera ? 'TELA DE ESPERA (W)' : (st.blackout ? 'TELA PRETA (B)' : (preto ? 'SLIDE PRETO'
        : (st.transmitindo ? 'NO AR' : (st.seguindo ? 'SEGUINDO' : (hdmi ? 'NO AR · HDMI' : 'PRÉVIA LOCAL')))));
      elBadgeAr.classList.toggle('preto', st.blackout || st.modoEspera || preto);
      elBadgeAr.classList.toggle('previa', !fora && !st.blackout && !st.modoEspera && !preto);
    };

    const atualizarStatusTelao = function () {
      atualizarBtMais();
      atualizarSelo();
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
        ajustes: st.ajustes.slice(),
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
            elAvisoVivo.textContent = 'Wi-Fi oscilou — reconectando ao Telão automaticamente…';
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
        elAvisoVivo.textContent = 'Sem internet — assim que o Wi-Fi voltar, o slide atual será reenviado sozinho.';
      }
    };
    window.addEventListener('online', aoOnlinePalco);
    window.addEventListener('offline', aoOfflinePalco);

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
        if (t) t.textContent = st.transmitindo ? ('Ao vivo · ' + nomeDaSala(st.salaAtual)) : (ehUsuarioAprovado() ? 'Transmitir Telão' : rotuloSemPermissao('transmitir'));
      }
      if (btSeguir) {
        btSeguir.classList.toggle('ativo', st.seguindo);
        elDotSeg.className = 'palco-dot' + (st.seguindo ? ' follow' : '');
        const t = $('#p-seg-txt', btSeguir);
        if (t) t.textContent = st.seguindo ? ('Seguindo · ' + nomeDaSala(st.salaAtual)) : 'Seguir ao vivo';
      }
      if (elSalaTag) {
        elSalaTag.className = 'palco-sala-tag' + (st.transmitindo ? ' live' : (st.seguindo ? ' follow' : ''));
        elSalaTag.textContent = st.transmitindo ? ('● NO AR · ' + nomeDaSala(st.salaAtual)) : (st.seguindo ? ('SEGUINDO · ' + nomeDaSala(st.salaAtual)) : 'Local · Ensaio');
      }
      el.classList.toggle('seguindo', st.seguindo);
      atualizarSelo();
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
            elAvisoVivo.textContent = 'A transmissão para ' + nomeDaSala(st.salaAtual) + ' foi desativada no servidor. Clique em "Transmitir Telão" para retomar.';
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
        guardarPonto();
        agendarEnvioRemoto();
        aviso('Transmitindo ao vivo para ' + nomeDaSala(st.salaAtual) + '!');
      } else {
        guardarPonto();
        Dados.enviarTelao(salaAnterior, montarPayloadRemoto(false)).catch(function () {});
        aviso('Transmissão para ' + nomeDaSala(salaAnterior) + ' encerrada.');
      }
    };

    /** Volta a transmitir para a mesma sala, desde que ninguém tenha assumido o telão nesse meio-tempo */
    const retomarTransmissao = async function (ponto) {
      let d = null;
      for (let n = 0; n < 40 && !ehUsuarioAprovado() && !st.fechado; n++) await new Promise(function (ok) { setTimeout(ok, 250); });    // o login demora um pouco para voltar
      if (!ehUsuarioAprovado()) { if (!st.fechado) aviso('Entre na sua conta para voltar a transmitir. O slide já está no mesmo ponto.', 'erro'); return; }
      try { const r = await Dados.lerTelaoRest(ponto.sala); if (r && r.ok) d = r.dado; } catch (e) { /* sem internet: tenta assim mesmo, o app reenvia quando voltar */ }
      if (st.fechado || st.transmitindo) return;
      if (d && d.emissorId && d.emissorId !== ponto.emissorId && salaEstaAoVivo(d, ponto.sala)) {
        aviso((d.operadorNome || 'Outro aparelho') + ' está transmitindo em ' + nomeDaSala(ponto.sala) + ' agora. Você voltou ao mesmo slide, sem transmitir.', 'erro');
        return;
      }
      alternarTransmitir(true, ponto.sala);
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
            : (telaPronta ? (estilo().exigirPareamento !== false ? 'Aguardando código de pareamento exibido na tela' : 'Telão aberto e pronto para receber slides') : (intencao === 'transmitir' ? 'Nenhum projetor aberto agora · você pode iniciar antes' : 'Ninguém está transmitindo agora · se você aguardar aqui, a cifra acompanha assim que começar'));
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
        atualizarBtMais();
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
      guardarPonto();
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
        // o operador trocou a oração ou pôs um canto extra: a cifra e o texto daqui mudam junto
        refazerComAjustes(d.ajustes);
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
      ['beforeunload', 'pagehide'].forEach(function (ev) { w.addEventListener(ev, function () { setTimeout(atualizarStatusTelao, 60); setTimeout(atualizarStatusTelao, 600); }); });
      empurrarTelao();
    };

    // Rolagem automática da cifra (suave com requestAnimationFrame)
    const VELOCIDADES = [10, 18, 28, 42, 60]; // px/seg
    const pararRolagem = function () {
      st.rolando = false;
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
      const b = $('#p-bt-rolar', elCifraCab);
      if (b) { b.classList.remove('ativo'); b.textContent = 'Rolar'; b.parentNode.classList.remove('rolando'); }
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
      if (b) { b.classList.add('ativo'); b.textContent = 'Parar'; b.parentNode.classList.add('rolando'); }
      st.raf = requestAnimationFrame(passoRolagem);
    };

    // Render da cifra da parte atual (com destaque por estrofe — vale para músicas do banco e para Salmo/Aclamação)
    let estrofesAtuais = [];
    let trechosDoSlide = {}, memoAlinha = { chave: '', r: null };     // slide → blocos da cifra que ele mostra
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
      if (info.trocada) { const it = Dados.itens.get(info.trocada); if (it) info.r = { tipo: 'item', item: it, ativo: true, texto: it.texto || '' }; return info; }
      info.r = resolver(info.parte, m, uso);
      return info;
    };
    /** duas colunas só quando cada uma fica com largura de leitura */
    const cabemDuasColunas = function () { return (elCifraCorpo.clientWidth || window.innerWidth) >= 620; };
    const duasColunas = function () { return op.colunas === 2 && cabemDuasColunas(); };
    /** Distribui as estrofes em "páginas" da altura da tela, com duas colunas cada: lê-se uma tela inteira, depois a próxima.
        (Coluna de CSS com altura fixa escondia o resto da música à direita, sem como rolar até lá.) */
    const paginarDuasColunas = function (els) {
      const util = Math.max(160, elCifraCorpo.clientHeight - 32), wCol = Math.floor((elCifraCorpo.clientWidth - 68) / 2);
      const molde = h('div', { class: 'palco-col', style: 'width:' + wCol + 'px;visibility:hidden' }, els);
      elCifraCorpo.appendChild(molde);
      const alt = els.map(function (e) { return e.offsetHeight + 8; });
      molde.remove();
      const total = alt.reduce(function (a, b) { return a + b; }, 0);
      const poe = function (a, b, topo) { elCifraCorpo.appendChild(h('div', { class: 'palco-pag' + (topo ? '' : ' seguinte'), style: 'min-height:' + (topo && b.fim ? 0 : util) + 'px' }, h('div', { class: 'palco-col' }, a), h('div', { class: 'palco-col' }, b))); };
      // cabe tudo em uma tela: divide ao meio, sem passar da altura
      let corte = -1, melhor = Infinity, soma = 0;
      for (let i = 0; i <= els.length; i++) {
        const maior = Math.max(soma, total - soma);
        if (maior < melhor) { melhor = maior; corte = i; }
        soma += alt[i] || 0;
      }
      if (melhor <= util) { const dir = els.slice(corte); dir.fim = true; poe(els.slice(0, corte), dir, true); return; }
      let i = 0, primeira = true;
      const enche = function () {
        const col = []; let usado = 0;
        while (i < els.length && (!col.length || usado + alt[i] <= util)) { usado += alt[i]; col.push(els[i]); i++; }
        return col;
      };
      while (i < els.length) { const a = enche(), b = enche(); b.fim = i >= els.length; poe(a, b, primeira); primeira = false; }
    };
    const medirMaxColsPalco = function () {
      const wCorpo = elCifraCorpo.clientWidth || Math.max(260, window.innerWidth - 22);
      const padH = window.innerWidth <= 640 ? 32 : 64;
      const wCol = duasColunas() ? ((wCorpo - 68) / 2) : wCorpo;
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
        if (duasColunas()) estr.style.width = Math.floor(wCol) + 'px';
        elCifraCorpo.appendChild(estr);
        const w10 = probe.getBoundingClientRect().width;
        const cs = window.getComputedStyle(estr);
        const wReal = estr.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
        estr.remove();
        if (wReal > 100) wDisp = wReal - 0.5;
        if (w10 > 20) charW = w10 / 10;
      } catch (eProbe) { /* fallback */ }
      return Math.max(12, Math.floor(wDisp / Math.max(4, charW)));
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

      const mudouParte = st.parteAtualCifra !== parteK;
      // mesma música, só mudou letra, tom ou colunas: guarda a estrofe que a pessoa estava lendo e em que altura da tela
      let ancora = null;
      if (!mudouParte && !forcarTopo) {
        const r0 = elCifraCorpo.getBoundingClientRect(), ests = Array.from(elCifraCorpo.querySelectorAll('.palco-est'));
        const naTela = function (e) { const r = e.getBoundingClientRect(); return r.bottom > r0.top + 8 && r.top < r0.bottom - 8; };
        let i = ests.findIndex(function (e) { return e.classList.contains('ativa'); });
        const acesa = i >= 0 && !st.rolando && naTela(ests[i]);
        if (!acesa) i = ests.findIndex(naTela);
        if (i >= 0) ancora = { i: i, acesa: acesa, y: ests[i].getBoundingClientRect().top - r0.top };
      }
      if (mudouParte || forcarTopo) {
        pararRolagem();
        st.parteAtualCifra = parteK;
        st.ultimaEstrofeAtiva = -1;
      }

      limpa(elCifraCab);
      elCifraCab.classList.toggle('compacta', elCifraCorpo.clientWidth < 820);   // coluna estreita: os botões de pouco uso vão para o menu
      limpa(elCifraCorpo);
      estrofesAtuais = [];
      trechosDoSlide = {};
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
      ferr.appendChild(h('div', { class: 'palco-seg palco-seg-letra' },
        h('button', { class: 'bt mini', type: 'button', title: 'Diminuir letra da cifra', onclick: function (e) { e.currentTarget.blur(); op.fs = Math.max(11, fsEfetivo - (fsEfetivo > 26 ? 2 : 1)); salvarOp(); desenharCifraPalco(false); } }, 'A−'),
        h('button', { class: 'bt mini', type: 'button', title: 'Aumentar letra da cifra', onclick: function (e) { e.currentTarget.blur(); op.fs = Math.min(44, fsEfetivo + (fsEfetivo >= 26 ? 2 : 1)); salvarOp(); desenharCifraPalco(false); } }, 'A+')));
      btSoCifra.className = 'bt mini bt-socifra' + (st.soCifra ? ' ativo' : '');
      ferr.appendChild(btSoCifra);
      if (temCifra) {
        if (cabemDuasColunas()) ferr.appendChild(h('button', { class: 'bt mini so-mouse' + (op.colunas === 2 ? ' ativo' : ''), type: 'button', title: 'Alternar entre 1 e 2 colunas', onclick: function (e) { e.currentTarget.blur(); op.colunas = op.colunas === 2 ? 1 : 2; salvarOp(); desenharCifraPalco(false); } }, op.colunas === 2 ? '1 col' : '2 col'));
        const lblVel = h('span', { class: 'palco-vel', title: 'Velocidade da rolagem (1 a 5)' }, (op.vel || 2) + 'x');
        ferr.appendChild(h('div', { class: 'palco-rolar-grp' + (st.rolando ? ' rolando' : '') },
          h('button', { class: 'bt mini' + (st.rolando ? ' ativo' : ''), id: 'p-bt-rolar', type: 'button', title: 'Rolagem automática da cifra (atalho: R)', onclick: function (e) { e.currentTarget.blur(); alternarRolagem(); } }, st.rolando ? 'Parar' : 'Rolar'),
          h('button', { class: 'bt mini', type: 'button', title: 'Mais devagar', onclick: function (e) { e.currentTarget.blur(); op.vel = Math.max(1, (op.vel || 2) - 1); salvarOp(); lblVel.textContent = op.vel + 'x'; } }, '−'),
          lblVel,
          h('button', { class: 'bt mini', type: 'button', title: 'Mais rápido', onclick: function (e) { e.currentTarget.blur(); op.vel = Math.min(5, (op.vel || 2) + 1); salvarOp(); lblVel.textContent = op.vel + 'x'; } }, '+')));
      }
      const linkMidia = item && item.link ? normalizarLinkMidia(item.link) : '';
      if (linkMidia) {
        ferr.appendChild(h('a', { class: 'bt mini so-mouse', href: linkMidia, target: '_blank', rel: 'noopener noreferrer', title: 'Ouvir áudio / vídeo de referência em nova aba' }, 'Ouvir'));
      }
      if (temCifra) {
        if (info && info.parte.k === 'salmo' && info.r && info.r.tipo === 'texto') {
          ferr.appendChild(h('button', { class: 'bt quieto mini so-mouse', type: 'button', title: 'Editar estrofes do Salmo (só p/ músico)', onclick: function (e) { e.currentTarget.blur(); abrirEstrofesDaParte(info.parte, function () { desenharCifraPalco(false); }); } }, 'Estrofes'));
        }
        if (cf.origem === 'texto' && info) {
          ferr.appendChild(h('button', { class: 'bt quieto mini so-mouse', type: 'button', title: 'Editar cifra desta parte', 'aria-label': 'Editar cifra', onclick: function (e) { e.currentTarget.blur(); abrirCifraDaParte(info.parte, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } }, '✎'));
        } else if (item && podeEditarItem(item)) {
          ferr.appendChild(h('button', { class: 'bt quieto mini so-mouse', type: 'button', title: 'Editar cifra desta música no banco', 'aria-label': 'Editar cifra', onclick: function (e) { e.currentTarget.blur(); abrirCifraDoItem(item, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } }, '✎'));
        }
        ferr.appendChild(h('button', { class: 'bt quieto mini so-mouse', type: 'button', title: 'Voltar cifra ao topo', 'aria-label': 'Voltar ao topo', onclick: function (e) { e.currentTarget.blur(); elCifraCorpo.scrollTop = 0; } }, '↑'));
        // no celular e no tablet, os de pouco uso ficam aqui, para os outros terem o tamanho do dedo
        const btMaisCifra = botaoMais('p-bt-mais-cifra', function () {
          return [
            !cabemDuasColunas() ? null : { id: 'p-mc-col', nome: op.colunas === 2 ? 'Cifra em 1 coluna' : 'Cifra em 2 colunas', desc: 'Só neste aparelho', fn: function () { op.colunas = op.colunas === 2 ? 1 : 2; salvarOp(); desenharCifraPalco(false); } },
            { id: 'p-mc-topo', nome: 'Voltar a cifra ao topo', fn: function () { elCifraCorpo.scrollTop = 0; } },
            linkMidia ? { id: 'p-mc-ouvir', nome: 'Ouvir a referência', desc: 'Abre em outra aba', fn: function () { window.open(linkMidia, '_blank', 'noopener'); } } : null,
            info && info.parte.k === 'salmo' && info.r && info.r.tipo === 'texto' ? { id: 'p-mc-estrofes', nome: 'Estrofes do Salmo', desc: 'Só para o músico', fn: function () { abrirEstrofesDaParte(info.parte, function () { desenharCifraPalco(false); }); } } : null,
            cf.origem === 'texto' && info ? { id: 'p-mc-editar', nome: 'Editar a cifra desta missa', fn: function () { abrirCifraDaParte(info.parte, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } }
              : (item && podeEditarItem(item) ? { id: 'p-mc-editar', nome: 'Editar a cifra no Banco', fn: function () { abrirCifraDoItem(item, function () { desenharCifraPalco(false); desenharRoteiroPalco(); }); } } : null)
          ];
        }, 'Mais opções da cifra');
        btMaisCifra.classList.add('so-toque', 'mini');
        limpa(btMaisCifra).appendChild(h('span', { 'aria-hidden': 'true' }, '•••'));
        btMaisCifra.setAttribute('aria-label', 'Mais opções da cifra');
        ferr.appendChild(btMaisCifra);
      }

      const tomOrig = temCifra ? cf.tomOrig : '';
      const tomSoando = (temCifra && info) ? tomDaParte(info.parte, m, { tom: tomOrig, cifra: cf.cifra }) : '';
      const tomExibido = (tomSoando && capoAtual > 0) ? C.deslocarTom(tomSoando, -capoAtual) : tomSoando;

      elCifraCab.appendChild(h('div', { class: 'palco-cifra-tit' },
        h('small', null, tituloParte, cur && cur.separador ? h('span', { class: 'palco-aviso-preto', title: 'O telão está preto. Esta é a próxima.' }, 'telão preto') : null),
        h('strong', { title: tituloMusica }, tituloMusica),
        (tomSoando && capoAtual > 0) ? h('span', { class: 'palco-capo-tag' }, 'Soando em ' + tomSoando + ' · Capo ' + capoAtual + ' (formato ' + tomExibido + ')') : null));
      elCifraCab.appendChild(ferr);
      if (parteK === PARTE_ORACAO && temOracaoNaMissa() && oracoesDoBanco().length > 1) {
        elCifraCab.appendChild(h('div', { class: 'oracao-faixa', id: 'p-oracao-faixa', role: 'group', 'aria-label': 'Trocar a Oração Eucarística' }, h('span', null, 'O padre vai rezar:'), botoesOracao()));
      }

      if (temCifra) {
        const textoFinal = (tomOrig && tomExibido) ? C.transporCifra(cf.cifra, tomOrig, tomExibido) : cf.cifra;
        const maxCols = medirMaxColsPalco();
        const meus = [];
        montada.forEach(function (x, k) { if (x.parte === parteK && !x.separador && !x.desenho.branco) meus.push(k); });
        const textos = meus.map(function (k) { return textoDoDesenho(montada[k].desenho, '\n'); }), chave = textoFinal + '|' + textos.join('|');
        if (memoAlinha.chave !== chave) memoAlinha = { chave: chave, r: C.alinharSlidesCifra(textoFinal, textos) };
        const al = memoAlinha.r, dono = al.unidades.map(function () { return []; });
        al.slides.forEach(function (us, k) { us.forEach(function (u) { dono[u].push(k); }); });
        const emDuas = duasColunas();
        // um bloco por estrofe; se um slide pega só um pedaço dela, a estrofe é dividida ali, sem espaço no meio
        let ult = null;
        al.unidades.forEach(function (u, k) {
          const marca = u.est + ':' + dono[k].join();
          if (ult && ult.marca === marca) { ult.linhas = ult.linhas.concat(u.linhas); return; }
          ult = { marca: marca, est: u.est, linhas: u.linhas.slice(), slides: dono[k] }; estrofesAtuais.push(ult);
        });
        estrofesAtuais = estrofesAtuais.map(function (b, k, todos) {
          const seg = todos[k + 1], el = h('div', { class: 'palco-est' + (seg && seg.est === b.est ? ' junto' : '') }, elCifraPre(C.quebrarCifraPorLargura(b.linhas.join('\n'), maxCols)));
          b.slides.forEach(function (q) { const n = meus[q]; (trechosDoSlide[n] = trechosDoSlide[n] || []).push(k); });
          return el;
        });
        if (!emDuas) estrofesAtuais.forEach(function (el) { elCifraCorpo.appendChild(el); });
        if (emDuas) paginarDuasColunas(estrofesAtuais);
        if (mudouParte || forcarTopo) elCifraCorpo.scrollTop = 0;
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
      }
      atualizarDestaqueEstrofe();
      const elAnc = ancora && elCifraCorpo.querySelectorAll('.palco-est')[ancora.i];
      if (elAnc) {
        const acesos = ancora.acesa ? Array.from(elCifraCorpo.querySelectorAll('.palco-est.ativa')) : [], grupo = acesos.length ? acesos : [elAnc];
        if (duasColunas() && elAnc.closest('.palco-pag')) mostrarEstrofe(grupo, true);
        else {
          const alt = elCifraCorpo.clientHeight, he = grupo[grupo.length - 1].getBoundingClientRect().bottom - grupo[0].getBoundingClientRect().top;
          const y = !ancora.acesa ? ancora.y : (he > alt - 16 ? 8 : Math.max(8, Math.min(ancora.y, alt - he - 8)));
          elCifraCorpo.scrollTop += elAnc.getBoundingClientRect().top - elCifraCorpo.getBoundingClientRect().top - y;
        }
      }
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
    /** uma coluna: estrofe no meio (ou desde o começo, se for maior que a tela); duas colunas: a página dela inteira */
    const mostrarEstrofe = function (els, jaJa) {
      const el = els[0], fim = els[els.length - 1], alt = elCifraCorpo.clientHeight, pag = el.closest('.palco-pag');
      const pagina = pag && pag.offsetHeight <= alt + 4 && pag.contains(fim), r = (pagina ? pag : el).getBoundingClientRect(), he = fim.getBoundingClientRect().bottom - el.getBoundingClientRect().top;
      const y = r.top - elCifraCorpo.getBoundingClientRect().top + elCifraCorpo.scrollTop;
      const folga = pagina ? Math.max(0, Math.min(16, alt - pag.offsetHeight)) : (he > alt * 0.8 ? 8 : (alt - he) / 2);
      try { elCifraCorpo.scrollTo({ top: Math.max(0, y - folga), behavior: jaJa ? 'auto' : 'smooth' }); } catch (e) { elCifraCorpo.scrollTop = Math.max(0, y - folga); }
    };
    const atualizarDestaqueEstrofe = function () {
      if (blocosTexto.length) { atualizarDestaqueTexto(); return; }
      if (!estrofesAtuais.length) return;
      const cur = montada[st.idx], alvos = (cur && !cur.separador && !cur.desenho.branco && trechosDoSlide[st.idx]) || [], chave = alvos.join();
      estrofesAtuais.forEach(function (d, i) { d.classList.toggle('ativa', alvos.indexOf(i) >= 0); });
      if (alvos.length && chave !== st.ultimaEstrofeAtiva && !st.rolando) {
        st.ultimaEstrofeAtiva = chave;
        mostrarEstrofe(alvos.map(function (i) { return estrofesAtuais[i]; }));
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

    const slidesDoItem = function (pk, nome, item) {
      return C.montarMissa('', [{ k: pk, nome: nome, texto: item.texto || '' }], Object.assign({}, estiloDaMissa(), { pretoEntre: false, pretoNoFim: false }));
    };
    const slidePreto = function (pk, nome) { return { parte: pk, nome: nome, desenho: { branco: true, pt: 0, formas: [] }, separador: true }; };
    /** Põe o canto logo depois do slide "em". Devolve onde ele começa, ou -1. */
    const porCantoExtra = function (item, em) {
      const pk = 'extra_' + (extraSeq + 1), nomeEx = 'Extra · ' + (item.titulo || 'Canto');
      const novos = slidesDoItem(pk, nomeEx, item);
      if (!novos.length) return -1;
      extraSeq++;
      mapaPartes[pk] = { parte: { k: pk, nome: nomeEx, tipo: 'canto' }, r: { tipo: 'item', item: item, ativo: true, texto: item.texto }, extra: true };
      const preto = estiloDaMissa().pretoEntre, inserirEm = Math.min(montada.length, em + 1);
      const antes = montada[em], depois = montada[inserirEm], bloco = [];
      const precisaAntes = preto && (!antes || !antes.separador);
      if (precisaAntes) bloco.push(slidePreto(pk, nomeEx));
      novos.forEach(function (x) { bloco.push(x); });
      if (preto && depois && !depois.separador) bloco.push(slidePreto(depois.parte, depois.nome));
      montada.splice.apply(montada, [inserirEm, 0].concat(bloco));
      return precisaAntes ? (inserirEm + 1) : inserirEm;
    };
    /** Troca os slides da Oração Eucarística; "preto" garante um slide preto antes dela. Devolve { ini, fim, novos } ou null. */
    const porOracao = function (item, preto) {
      const pos = [];
      montada.forEach(function (x, i) { if (x.parte === PARTE_ORACAO && !x.separador) pos.push(i); });
      const info = mapaPartes[PARTE_ORACAO];
      if (!pos.length || !info) return null;
      const novos = slidesDoItem(PARTE_ORACAO, info.parte.nome, item);
      if (!novos.length) return null;
      let ini = pos[0]; const fim = pos[pos.length - 1];
      montada.splice.apply(montada, [ini, fim - ini + 1].concat(novos));
      if (preto && !(montada[ini - 1] && montada[ini - 1].separador)) { montada.splice(ini, 0, slidePreto(PARTE_ORACAO, info.parte.nome)); ini++; }
      info.trocada = item.id;
      return { ini: ini, fim: fim, novos: novos.length };
    };
    /** Refaz os slides a partir da missa montada, repetindo o que foi mudado na hora */
    const refazerComAjustes = function (lista) {
      lista = (Array.isArray(lista) ? lista : []).filter(function (a) { return a && a.id; });
      const chave = lista.map(function (a) { return [a.t, a.id, Number(a.em) || 0, a.preto ? 1 : 0].join(':'); }).join('|');
      if (st.chaveAjustes === chave || st.chaveAjustes === chave + '?' + Dados.itens.size) return;
      montada = montarBase();
      extraSeq = 0;
      let falta = false;
      Object.keys(mapaPartes).forEach(function (k) { if (mapaPartes[k].extra) delete mapaPartes[k]; else delete mapaPartes[k].trocada; });
      lista.forEach(function (a) {
        const it = Dados.itens.get(a.id);
        if (!it) { falta = true; return; }
        if (a.t === 'extra') porCantoExtra(it, Number(a.em) || 0);
        else if (a.t === 'oracao') porOracao(it, !!a.preto);
      });
      st.ajustes = lista.slice();
      st.chaveAjustes = chave + (falta ? '?' + Dados.itens.size : '');
      st.parteAtualCifra = '';
      st.ultimoTrecho = '';
      reconstruirListaRoteiro();
    };
    const anotarAjuste = function (a) {
      const ult = st.ajustes[st.ajustes.length - 1];
      if (a.t === 'oracao' && ult && ult.t === 'oracao') { st.ajustes.pop(); if (ult.preto) a.preto = true; }
      st.ajustes.push(a);
      st.chaveAjustes = '*';
    };

    const inserirCantoEmergencia = function (item) {
      if (!item || !(item.texto && item.texto.trim())) {
        aviso('Este item não tem slides cadastrados.', 'erro');
        return;
      }
      const em = st.idx, destino = porCantoExtra(item, em);
      if (destino < 0) { aviso('Não foi possível montar os slides deste canto.', 'erro'); return; }
      anotarAjuste({ t: 'extra', id: item.id, em: em });
      reconstruirListaRoteiro();
      st.blackout = false;
      st.modoEspera = false;
      irSlide(destino);
      aviso('Canto extra "' + (item.titulo || 'Canto') + '" inserido no ar!');
    };

    /* Trocar a Oração Eucarística na hora */
    const nomeOracao = function (it) {
      const t = String((it && it.titulo) || '').trim();
      const mm = /^ora[cç][aã]o\s+eucar[ií]stica\s*[-–—:·]?\s*(.+)$/i.exec(t);
      return (mm ? mm[1].replace(/^(?:sobre|para)\s+(?:a\s+|as\s+|missas?\s+com\s+)?/i, '') : t).trim().replace(/^./, function (x) { return x.toUpperCase(); }) || 'Sem nome';
    };
    /** I, II, III, IV e V primeiro, na ordem; depois as outras por nome */
    const ordemOracao = function (it) { const n = ['I', 'II', 'III', 'IV', 'V', 'VI'].indexOf(nomeOracao(it).toUpperCase()); return n < 0 ? 99 : n; };
    const oracoesDoBanco = function () {
      return Array.from(Dados.itens.values()).filter(function (it) { return it.parte === PARTE_ORACAO && String(it.texto || '').trim(); })
        .sort(function (a, b) { return ordemOracao(a) - ordemOracao(b) || nomeOracao(a).localeCompare(nomeOracao(b), 'pt-BR'); });
    };
    const temOracaoNaMissa = function () { return montada.some(function (x) { return x.parte === PARTE_ORACAO && !x.separador; }); };
    const oracaoAtual = function () { const i = resolverVivo(PARTE_ORACAO); return i && i.r && i.r.item ? i.r.item.id : ''; };
    const trocarOracao = function (item) {
      const antes = oracaoAtual();
      if (!item || item.id === antes) return;
      const cur = montada[st.idx], dentro = !!cur && cur.parte === PARTE_ORACAO && !cur.separador;
      const ondeEstava = dentro ? cur.parteIdx : -1, total = montada.length;
      const t = porOracao(item, dentro);
      if (!t) { aviso('Esta oração não tem slides para o telão.', 'erro'); return; }
      anotarAjuste(dentro ? { t: 'oracao', id: item.id, preto: true } : { t: 'oracao', id: item.id });
      if (dentro) {
        const v = st.voltaOracao;
        if (v && v.id === item.id && v.pos < t.novos && Date.now() - v.quando < 60000) st.idx = t.ini + v.pos;      // tocou errado e desfez: volta ao mesmo slide
        else st.idx = t.ini - 1;                                       // a oração nova começa no preto: nada aparece no telão até a primeira resposta
        st.voltaOracao = { id: antes, pos: ondeEstava, quando: Date.now() };
      } else if (st.idx > t.fim) st.idx += montada.length - total;
      st.idx = Math.max(0, Math.min(montada.length - 1, st.idx));
      st.remotoDesenho = null;
      st.parteAtualCifra = '';
      st.ultimoTrecho = '';
      reconstruirListaRoteiro();
      atualizarTelaPalco();
      aviso('Oração Eucarística ' + nomeOracao(item) + (dentro ? '. O telão ficou preto até a próxima resposta.' : ' pronta para a hora dela.'));
    };
    const botoesOracao = function (aoEscolher) {
      const atual = oracaoAtual();
      return oracoesDoBanco().map(function (it) {
        return h('button', { class: 'bt mini' + (it.id === atual ? ' ativo' : ''), type: 'button', 'aria-pressed': it.id === atual ? 'true' : 'false', title: it.titulo || '', onclick: function (e) { e.currentTarget.blur(); if (aoEscolher) aoEscolher(); trocarOracao(it); } }, nomeOracao(it));
      });
    };
    const abrirTrocaOracao = function () {
      abrirJanela('Trocar a Oração Eucarística', h('div', { class: 'pin-form' },
        h('p', { class: 'apagado' }, 'Muda os slides e o texto agora, sem encerrar a transmissão. Quem está seguindo ao vivo recebe a troca. A missa que você montou não é alterada.'),
        h('div', { class: 'oracao-ops' }, botoesOracao(function () { fecharJanela(); })),
        h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); } }, 'Fechar'))));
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

    const desenhoNaTela = function () {
      const cur = montada[st.idx];
      return (st.seguindo && st.remotoDesenho) ? st.remotoDesenho : (cur ? cur.desenho : { branco: true, pt: 0, formas: [] });
    };
    const atualizarTelaPalco = function () {
      const cur = montada[st.idx];
      const prox = montada[st.idx + 1] || null;
      S.slideSel = st.idx;

      const desAtual = desenhoNaTela();
      atualizarSelo();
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
          const tit = $('.palco-cifra-tit small', elCifraCab);
          if (tit) tit.appendChild(h('span', { class: 'palco-aviso-preto', title: 'O telão está preto. Esta é a próxima.' }, 'telão preto'));
        }
        atualizarDestaqueEstrofe();
      }
      desenharRoteiroPalco();
      empurrarTelao();
      guardarPonto();
    };

    /** Se a página fechar no meio da missa, é daqui que o app volta ao mesmo ponto */
    const guardarPonto = function () {
      if (opcoesPalco.demoTour || ehDemoTour || st.fechado) return;
      const cur = montada[st.idx];
      gravarLocal('palcoPonto', {
        missaId: m.id, titulo: m.titulo || 'Missa', idx: st.idx, total: montada.length,
        parte: cur ? cur.parte : '', parteIdx: cur ? cur.parteIdx : -1, separador: !!(cur && cur.separador), nome: cur ? (cur.parte === 'titulo' ? 'Título' : cur.nome) : '',
        ajustes: st.ajustes.slice(), sala: st.salaAtual, tx: st.transmitindo, seguindo: st.seguindo, hdmi: !!(st.winTelao && !st.winTelao.closed),
        blackout: st.blackout, espera: st.modoEspera, alerta: st.alertaTexto || '', emissorId: st.emissorId, uid: Dados.usuario ? Dados.usuario.uid : '', em: Date.now()
      });
    };

    /** Slides da música atual: onde começa e quais são refrão (tudo em negrito) */
    const mapaDaMusica = function () {
      const cur = montada[st.idx], r = { ini: -1, ref: [] };
      if (!cur) return r;
      let temEstrofe = false;
      montada.forEach(function (x, i) {
        if (x.parte !== cur.parte || x.separador || !x.desenho || x.desenho.branco) return;
        if (r.ini < 0) r.ini = i;
        let tem = false, tudo = true;
        (x.desenho.formas || []).forEach(function (f) {
          if (f.tipo !== 'texto' || f.papel !== 'corpo') return;
          (f.paras || []).forEach(function (p) { (p.runs || []).forEach(function (u) { if (String(u.t).trim()) { tem = true; if (!u.b) tudo = false; } }); });
        });
        if (tem && tudo) r.ref.push(i); else if (tem) temEstrofe = true;
      });
      if (!temEstrofe) r.ref = [];
      return r;
    };
    const ehPreto = function (x) { return !!x && (!!x.separador || !!(x.desenho && x.desenho.branco)); };
    const atualizarBotoesMusica = function () {
      const mp = mapaDaMusica();
      btIni.disabled = mp.ini < 0;
      btRef.disabled = !mp.ref.length;
      btPulaPreto.disabled = st.idx >= montada.length - 1 && ehPreto(montada[st.idx]);
    };
    const inicioDaMusica = function () {
      const mp = mapaDaMusica(); if (mp.ini < 0) return;
      irSlide(mp.ini);
      try { elCifraCorpo.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { elCifraCorpo.scrollTop = 0; }
    };
    const irRefrao = function () {
      const mp = mapaDaMusica(); if (!mp.ref.length) return;
      // depois da estrofe, o refrão seguinte; se ele não estiver repetido na letra, volta ao primeiro
      let alvo = mp.ref.find(function (i) { return i > st.idx; });
      if (alvo === undefined) alvo = mp.ref[0];
      irSlide(alvo);
    };
    /** O canto acabou antes do fim da letra: pula para o próximo slide preto */
    const irProximoPreto = function () {
      const agora = Date.now();
      if (agora - (st.ultPulo || 0) < 700) return;                    // toque duplo não pode pular a música seguinte
      st.ultPulo = agora;
      const cur = montada[st.idx], seg = montada[st.idx + 1];
      const parte = cur && cur.separador && seg ? seg.parte : (cur ? cur.parte : '');
      let i = st.idx + 1, fimDaParte = st.idx;
      while (i < montada.length && !ehPreto(montada[i])) { if (montada[i].parte === parte) fimDaParte = i; i++; }
      // não há mais slide preto (ajuste desligado ou fim da missa): vai ao fim desta parte e apaga o telão
      if (i >= montada.length) {
        if (ehPreto(cur)) return;
        st.idx = fimDaParte; st.remotoDesenho = null; st.modoEspera = false; st.blackout = true;
        atualizarTelaPalco();
        aviso('Não há mais slide preto nesta missa, então apaguei o telão. Toque em "Voltar telão" para seguir.');
        return;
      }
      st.blackout = false; st.modoEspera = false; st.remotoDesenho = null;
      st.idx = i;
      atualizarTelaPalco();
    };

    const irSlide = function (novo) {
      const clamped = Math.max(0, Math.min(montada.length - 1, novo));
      if (clamped === st.idx && !st.blackout) return;
      st.remotoDesenho = null;
      st.idx = clamped;
      atualizarTelaPalco();
    };
    const rolarCifraPasso = function (dir) {
      const pags = Array.from(elCifraCorpo.querySelectorAll('.palco-pag'));
      let topo = elCifraCorpo.scrollTop + dir * Math.max(140, Math.round(elCifraCorpo.clientHeight * 0.65));
      if (pags.length > 1) {
        const base = elCifraCorpo.getBoundingClientRect().top - elCifraCorpo.scrollTop, y = pags.map(function (p) { return Math.max(0, p.getBoundingClientRect().top - base - 16); });
        const alvo = dir > 0 ? y.find(function (v) { return v > elCifraCorpo.scrollTop + 8; }) : y.filter(function (v) { return v < elCifraCorpo.scrollTop - 8; }).pop();
        if (alvo != null) topo = alvo;
      }
      try { elCifraCorpo.scrollTo({ top: topo, behavior: 'smooth' }); } catch (e) { elCifraCorpo.scrollTop = topo; }
    };
    /** falta ler algo antes de passar? Com estrofe acesa, só conta o que falta dela; sem estrofe acesa, a página toda */
    const faltaLer = function (dir) {
      const cx = elCifraCorpo.getBoundingClientRect(), acesas = elCifraCorpo.querySelectorAll('.palco-est.ativa');
      if (acesas.length) return dir > 0 ? acesas[acesas.length - 1].getBoundingClientRect().bottom > cx.bottom + 12 : acesas[0].getBoundingClientRect().top < cx.top - 12;
      return dir > 0 ? elCifraCorpo.scrollTop + elCifraCorpo.clientHeight < elCifraCorpo.scrollHeight - 76 : elCifraCorpo.scrollTop > 20;
    };
    const avancarOuRolar = function () {
      const cur = montada[st.idx], prox = montada[st.idx + 1] || null;
      const fimDaParte = !cur || cur.separador || !prox || prox.parte !== cur.parte;
      if (cur && !cur.separador && fimDaParte && faltaLer(1)) { rolarCifraPasso(1); return; }
      irSlide(st.idx + 1);
    };
    const voltarOuRolar = function () {
      const cur = montada[st.idx], ant = montada[st.idx - 1] || null;
      const inicioDaParte = !cur || cur.separador || !ant || ant.parte !== cur.parte || ant.separador;
      if (cur && !cur.separador && inicioDaParte && faltaLer(-1)) { rolarCifraPasso(-1); return; }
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
      btSoCifra.textContent = rotuloSoCifra();
      setTimeout(function () { if (palcoAtivo) desenharCifraPalco(false); }, 40);
    };
    el.classList.toggle('so-cifra', st.soCifra);
    btSoCifra.textContent = rotuloSoCifra();
    const alternarMousePe = function (forcar) {
      st.mousePe = typeof forcar === 'boolean' ? forcar : !st.mousePe;
      capaPe.classList.toggle('oculto', !st.mousePe);
      if (st.mousePe) aviso('Modo Pedal ativado. Clique esquerdo avança, direito volta.');
    };

    const aoTecla = function (e) {
      if (tourAtivo || janelaAtual || e.repeat) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key;
      if (maisAberto) {
        if (['Escape', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Tab'].indexOf(k) >= 0) return;       // quem responde é o menu
        if (!((k === 'Enter' || k === ' ') && maisAberto.fundo.contains(e.target))) fecharMais();
      }
      if ((k === 'Enter' || k === ' ') && e.target && document.querySelector('.palco') && document.querySelector('.palco').contains(e.target) && (tag === 'BUTTON' || tag === 'A' || (e.target.getAttribute && e.target.getAttribute('role') === 'button'))) {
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
      else if (k === 'p' || k === 'P') { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); irProximoPreto(); }
      else if (k === 'c' || k === 'C') { e.preventDefault(); alternarSoCifra(); }
      else if (k === 'l' || k === 'L') { e.preventDefault(); if (window.innerWidth >= 1020 && !st.soCifra) alternarRoteiroDesktop(); else abrirRoteiroMobile(); }
      else if (k === 'Escape') {
        e.preventDefault();
        if (st.mousePe) alternarMousePe(false);
        else pedirParaSair();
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
      st.fechado = true;
      fecharMais();
      if (!opcoesPalco.demoTour && !ehDemoTour) gravarLocal('palcoPonto', null);                    // saiu porque quis: não oferece voltar
      if (st.transmitindo) { st.transmitindo = false; Dados.enviarTelao(st.salaAtual, montarPayloadRemoto(false)).catch(function () {}); }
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
      if (S.aba === 'montar') { desenharRoteiro(); desenharTelao(); selecionarSlide(S.slideSel); }
    };

    /** no ar (sem fio ou HDMI), sair apaga o telão da igreja: pergunta antes */
    const projetando = function () { return !!st.transmitindo || !!(st.winTelao && !st.winTelao.closed); };
    let perguntandoSaida = false;
    const pedirParaSair = async function () {
      if (!projetando()) { fechar(); return; }
      if (perguntandoSaida) return;
      perguntandoSaida = true;
      try {
        const sair = await confirmar('Encerrar a projeção?', 'O telão está mostrando os slides agora. Se você sair do Modo Palco, a projeção na igreja termina.', 'Sair e encerrar', true, 'Continuar na missa');
        if (sair && !st.fechado) fechar();
      } finally { perguntandoSaida = false; }
    };

    const aoResizePalco = adia(function () { if (palcoAtivo) desenharCifraPalco(false); }, 140);
    window.addEventListener('resize', aoResizePalco);
    if (document.fonts && document.fonts.load) document.fonts.load('16px "JetBrains Mono"').then(aoResizePalco).catch(function () {});
    document.addEventListener('keydown', aoTecla, true);
    document.documentElement.classList.add('palco-aberto');
    document.body.classList.add('palco-aberto');
    document.body.appendChild(el);
    document.body.appendChild(capaPe);
    // o foco sai do botão que abriu o Palco: sem isto, Espaço e Enter (pedal) clicam nele de novo em vez de passar o slide
    if (!tourAtivo) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
    palcoAtivo = { fechar: fechar, irSlide: irSlide, abrirTelao: abrirTelao, projetando: projetando, pedirParaSair: pedirParaSair };
    empurrarHistorico(location.hash || ('#' + (S.aba || 'montar')), 'palco');
    const ponto = opcoesPalco.ponto;
    if (ponto) {
      refazerComAjustes(ponto.ajustes);
      st.idx = encontrarSlideLocalParaRemoto(ponto);
      st.blackout = !!ponto.blackout; st.modoEspera = !!ponto.espera; st.alertaTexto = String(ponto.alerta || '');
    }
    atualizarTelaPalco();
    atualizarBotoesRemoto();
    if (ponto && ponto.hdmi) abrirTelao();
    if (ponto && ponto.tx && podeRemoto) retomarTransmissao(ponto);
    else if (ponto && ponto.seguindo && podeRemoto) alternarSeguir(true, ponto.sala);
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
  function aplicarLit(m, c, so, semSalvar) {
    const quer = function (k) { return !so || so.indexOf(k) >= 0; };
    if (quer('titulo') && tituloEhAutomatico(m)) { m.titulo = c.titulo; m.tituloAuto = c.titulo; }
    if (quer('tempo')) m.tempo = c.tempo;
    if (quer('cor') && !(c.cor === 'rosa' && m.cor === 'roxo')) m.cor = c.cor;
    m.ativos = m.ativos || {};
    ['gloria', 'creio'].forEach(function (k) { if (quer(k) && parteDoRoteiro(k)) m.ativos[k] = !!c[k]; });
    aplicarCor(); if (!semSalvar) missaMudou();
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
          h('strong', null, 'Este Salmo é de outro dia. '),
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
        h('li', null, h('a', { class: 'bt', href: URL_LITURGIA, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir a Liturgia Diária da CNBB'),
          h('p', null, 'O site abre no dia de hoje. No calendário dele, toque no dia ', h('strong', null, String(dia)), ' (' + LIT.porExtenso(c.iso) + ').')),
        h('li', null, 'Copie a página inteira ou só do “Salmo responsorial” para baixo.'),
        h('li', null, h('div', { class: 'salmo-colar-cab' }, h('span', null, 'Cole aqui:'),
          (navigator.clipboard && navigator.clipboard.readText) ? h('button', { class: 'bt mini', type: 'button', onclick: async function () {
            try { const t = await navigator.clipboard.readText(); if (t.trim()) { ta.value = t; ta.dispatchEvent(new Event('input')); } else aviso('Não há texto copiado.', 'erro'); }
            catch (e) { aviso('O navegador não deixou colar sozinho. Toque na caixa e escolha Colar.', 'erro'); ta.focus(); }
          } }, 'Colar') : null), ta)),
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
      else if (it.qualquerTempo) { n += 6; mot.push('serve para qualquer tempo'); }
      else if (!tempos.length) mot.push('tempo não marcado');
      if (!String(it.texto || '').trim()) return null;
      if (it.cifra && it.cifra.trim()) { n += 15; mot.push('com cifra'); } else mot.push('sem cifra');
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
    const miudos = [];
    slides.forEach(function (x, i) { const d = x.desenho; if (d && !d.branco && !d.estourou && d.pt > 0 && d.pt < 32) miudos.push({ i: i, k: x.parte, nome: x.nome || 'Título', pt: d.pt }); });
    if (miudos.length) add('atencao', plural(miudos.length, 'slide ficou', 'slides ficaram') + ' com letra pequena, difícil de ler do fundo da igreja: ' + miudos.slice(0, 4).map(function (x) { return (x.i + 1) + ' (' + x.nome + ', letra ' + x.pt + ')'; }).join(', ') + (miudos.length > 4 ? '…' : '') + '. Divida o texto com uma linha em branco.', 'Ver', irParaParte(miudos[0].k), true);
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
      (r.vazias > 1 && podeEditarMissa(m)) ? h('button', { class: 'bt', type: 'button', onclick: abrirMontagemAutomatica }, 'Preencher ' + r.vazias + ' músicas vazias automaticamente') : null,
      bloco('Resolver antes', erros, 'erro'), bloco('Vale olhar', ats, 'atencao'),
      h('p', { class: 'apagado' }, 'Na igreja, falta só abrir o telão e passar dois ou três slides para conferir o projetor.'),
      h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt', type: 'button', onclick: abrirProntoParaMissa }, 'Conferir de novo'), h('button', { class: 'bt primario', type: 'button', onclick: function () { fecharJanela(); } }, 'Fechar'))), { larga: true });
  }
  let redesenharGuiaLit = function () {};
  let travadaNaTela = false;
  function telaMontar() {
    const m = S.missa;
    const vistaMob = S.mobileMontarVista === 'previa' ? 'previa' : 'roteiro';
    const raiz = h('section', { class: 'montar mob-v-' + vistaMob });
    const vazioBanco = Dados.itens.size === 0;
    const travada = !podeEditarMissa(m);
    travadaNaTela = travada;
    const visitante = !Dados.usuario;
    const pendente = Dados.usuario && (!Dados.perfil || !Dados.perfil.ativo);
    const deOutroUsuario = !visitante && !pendente && travada && !!m.criadoPor && (!Dados.usuario || m.criadoPor !== Dados.usuario.uid);

    const avisoAcesso = visitante
      ? h('div', { class: 'faixa-trava', role: 'note' },
          h('div', null, h('strong', null, 'Modo visualização.'), ' Mesmo sem cadastro você pode consultar missas, baixar slides/cifras e usar ', h('strong', null, 'Modo Palco → Seguir ao vivo'), ' com sua banda. Entre na conta para criar ou editar.'),
          h('button', { class: 'bt primario mini', type: 'button', onclick: abrirModalConta }, 'Entrar'))
      : (pendente
          ? h('div', { class: 'faixa-trava', role: 'note' },
              h('div', null, h('strong', null, 'Conta aguardando aprovação.'), ' Peça a um Administrador para ativar seu acesso em Ajustes → Usuários.'),
              h('button', { class: 'bt primario mini', type: 'button', onclick: abrirModalConta }, 'Minha conta'))
          : null);

    const mobTabs = h('div', { class: 'mob-montar-tabs', role: 'tablist', 'aria-label': 'Alternar visualização' },
      h('button', { type: 'button', role: 'tab', class: vistaMob === 'roteiro' ? 'sel' : '', 'aria-selected': vistaMob === 'roteiro' ? 'true' : 'false', onclick: function () {
        S.mobileMontarVista = 'roteiro';
        raiz.classList.add('mob-v-roteiro'); raiz.classList.remove('mob-v-previa');
        mobTabs.children[0].classList.add('sel'); mobTabs.children[1].classList.remove('sel');
      } }, 'Roteiro'),
      h('button', { type: 'button', role: 'tab', id: 'mob-tab-previa', class: vistaMob === 'previa' ? 'sel' : '', 'aria-selected': vistaMob === 'previa' ? 'true' : 'false', onclick: function () {
        S.mobileMontarVista = 'previa';
        raiz.classList.add('mob-v-previa'); raiz.classList.remove('mob-v-roteiro');
        mobTabs.children[1].classList.add('sel'); mobTabs.children[0].classList.remove('sel');
        desenharTelao();
      } }, 'Prévia'));
    raiz.appendChild(mobTabs);

    /** Mudou a data ou o horário: se o título ainda é o automático, preenche tudo; senão, só oferece */
    const aoMudarDia = function () {
      const c = litDaMissa(m);
      if (c && !travada && tituloEhAutomatico(m) && diferencasLit(m, c).length) {
        aplicarLit(m, c); refletirCabecalhoMissa(m); desenharRoteiro(); desenharTelao();
      }
      desenharGuiaLit(); desenharEscalaDaMissa();
      salmoAutomatico(m, true);
    };
    const itensMaisMontar = function () {
      const pode = ehUsuarioAprovado(), nCif = musicasParaCifras(m, false).musicas.length;
      return [
        { grupo: 'Esta missa' },
        !travada ? { id: 'bt-adicionar', nome: 'Adicionar parte', desc: 'Música a mais ou parte fixa, em qualquer posição', fn: function () { abrirModalAdicionarNaMissa(''); } } : null,
        pode ? { id: 'bt-duplicar', nome: 'Duplicar missa', desc: 'Uma cópia sua, para outro horário', fn: function () { duplicarMissaParaMim(m); } } : null,
        { id: 'bt-ocultar-fixas', nome: S.ocultarFixas ? 'Mostrar partes fixas' : 'Ocultar partes fixas', desc: 'As já preenchidas, só na sua tela', fn: function () {
          S.ocultarFixas = !S.ocultarFixas;
          salvarPrefUsuario('ocultarFixas', S.ocultarFixas);
          desenharRoteiro();
        } },
        { grupo: 'Para a equipe' },
        { id: 'bt-compartilhar', nome: 'Compartilhar', desc: 'Link da missa e link para a banda seguir ao vivo', fn: function () { abrirModalCompartilharMissa(m); } },
        { id: 'bt-cifras', nome: 'Baixar cifras' + (nCif ? ' (' + nCif + ')' : ''), desc: 'Caderno em PDF, Word ou página para celular', fn: abrirCadernoCifras },
        { id: 'bt-resumo', nome: 'Copiar resumo da missa', desc: 'Cantos, tons, observações e links, para colar no grupo', fn: copiarResumoMissa }
      ];
    };
    const esquerda = h('div', { class: 'col-roteiro' },
      avisoAcesso,
      vazioBanco ? h('div', { class: 'chamada' },
        h('div', null, h('strong', null, 'Seu banco ainda está vazio.'), ' Importe os slides que você já fez: cada música e cada parte fixa vira um item, pronto para escolher aqui.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario', type: 'button', onclick: function () { irPara('importar'); } }, 'Importar slides antigos'),
          h('button', { class: 'bt', type: 'button', onclick: function () { irPara('ajuda'); } }, 'Como usar'))) : null,
      deOutroUsuario ? h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, 'Missa de ' + (m.criadoPorNome || 'outro músico')), m.ministerio ? (' (' + m.ministerio + ')') : '', '. Você pode visualizar, usar no Modo Palco e baixar tudo. Para criar a sua versão editável, duplique para você.'),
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
      h('div', { id: 'esc-missa' }),
      h('div', { id: 'guia-lit-box' }),
      h('div', { class: 'linha-botoes montar-destaque' },
        !travada ? h('button', { class: 'bt', id: 'bt-auto', type: 'button', title: 'Sugere músicas do banco para as partes vazias, pelo tempo litúrgico e pelo que faz tempo que não se toca', onclick: abrirMontagemAutomatica }, 'Montar automático') : null,
        h('button', { class: 'bt', id: 'bt-pronto', type: 'button', title: 'Confere a missa inteira e mostra o que falta', onclick: abrirProntoParaMissa }, 'Pronto para a missa?')),
      h('div', { class: 'linha-botoes montar-acoes' },
        ehUsuarioAprovado()
          ? h('button', { class: 'bt', type: 'button', onclick: acaoNovaMissa }, 'Nova missa')
          : h('button', { class: 'bt', type: 'button', onclick: abrirModalConta }, rotuloSemPermissao('criar missa')),
        h('button', { class: 'bt', id: 'bt-missas', type: 'button', onclick: function () { abrirMissasAnteriores(); } }, 'Missas anteriores'),
        botaoMais('bt-mais-montar', itensMaisMontar, 'Adicionar parte, duplicar, compartilhar, cifras e resumo'),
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
        h('button', { class: 'bt grande', type: 'button', id: 'bt-baixar', onclick: baixarPptx }, 'Baixar .pptx')),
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
        if (tem && m.salmoDe && m.salmoDe !== c.iso) linhaSalmo = p('ruim', 'O Salmo é de ' + LIT.porExtenso(m.salmoDe) + ', mas esta missa usa a liturgia de ' + LIT.porExtenso(c.iso) + '.');
        else if (tem && m.salmoDe === c.iso) linhaSalmo = p('certo', '✓ Salmo de ' + LIT.porExtenso(c.iso) + (LIT.RE_NOITE.test(m.salmoNome || '') ? ' (' + m.salmoNome + ')' : ''));
        else if (!tem && es === 'buscando') linhaSalmo = p('', 'Buscando o Salmo de ' + LIT.porExtenso(c.iso) + '…');
        else if (!tem && es === 'varios') linhaSalmo = p('', 'Esta celebração tem vários Salmos. Escolha qual será cantado.', 'Escolher', abrirSalmoDoDia);
        else if (!tem && es === 'erro') linhaSalmo = p('ruim', 'Não consegui buscar o Salmo' + (navigator.onLine === false ? ' (sem internet)' : '') + '.', 'Tentar de novo', function () { salmoAutomatico(m, true); });
      }
      const tag = function (tem, nome) { return h('span', { class: 'guia-tag ' + (tem ? 'ok' : 'alerta') }, (tem ? '✓ Com ' : '✗ Sem ') + nome); };
      box.appendChild(h('div', { class: 'guia-lit' + (dif.length ? ' guia-lit-pendente' : '') },
        h('div', { class: 'guia-lit-topo' },
          h('strong', { id: 'lit-celebracao' }, c.titulo + (c.domingo || c.solene ? ' · Ano ' + c.ano : '')),
          h('div', { class: 'guia-lit-tags' },
            h('span', { class: 'guia-tag' }, 'Cor: ' + nomeCorLit(c.cor) + (c.cor === 'rosa' ? ' ou roxo' : '')),
            tag(c.gloria, 'Glória'), tag(c.creio, 'Creio'), tag(c.aleluia, 'Aleluia'))),
        h('p', { class: 'guia-lit-dia' + (c.vespera ? ' vespera' : ''), id: 'lit-dia' }, c.vespera ? h('strong', null, textoDiaLit(c) + '.') : textoDiaLit(c) + '.',
          (c.podeVespera && !travada) ? h('button', { class: 'bt mini', id: 'lit-trocar', type: 'button', onclick: function () { trocar(c.vespera ? 'dia' : 'seguinte'); } },
            c.vespera ? ('Não: usar a de ' + LIT.porExtenso(c.outra.iso).split(',')[0]) : ('É missa da noite? Usar a de ' + LIT.porExtenso(c.outra.iso).split(',')[0])) : null),
        (c.vespera && c.semHora) ? h('p', { class: 'guia-lit-dica' }, 'Sem horário escrito, o app considera missa da noite. Escreva o horário (ex.: Sáb 19h) para ele decidir certo.') : null,
        c.vigiliaPropria ? h('p', { class: 'guia-lit-dica' }, 'Esta celebração tem Missa da Vigília própria: as leituras e o Salmo podem ser diferentes. Confirme com o padre.') : null,
        c.confirmar ? h('p', { class: 'guia-lit-dica' }, 'Nesta noite se encontram ' + c.titulo + ' e ' + c.outra.titulo + '. Confirme com o padre qual será rezada.') : null,
        g ? h('p', { class: 'guia-lit-dica' }, g.dica) : null,
        linhaSalmo,
        h('div', { class: 'guia-lit-acao' },
          h('button', { class: 'bt mini quieto', type: 'button', onclick: abrirGuiaLiturgia }, 'Guia de Liturgia'),
          !travada ? h('button', { class: 'bt mini', id: 'bt-salmo-dia', type: 'button', onclick: abrirSalmoDoDia }, 'Salmo do dia') : null,
          dif.length ? h('button', { class: 'bt mini primario guia-bt-aplicar', id: 'lit-aplicar', type: 'button', onclick: function () {
            aplicarLit(m, c); refletirCabecalhoMissa(m); desenharRoteiro(); desenharTelao(); desenharGuiaLit();
            aviso('Missa ajustada para ' + c.titulo + '.');
            salmoAutomatico(m, true);
          } }, 'Ajustar: ' + dif.map(function (x) { return x.txt; }).join(', ')) : null)));
    };
    redesenharGuiaLit = desenharGuiaLit;
    setTimeout(function () {
      desenharGuiaLit(); desenharEscalaDaMissa(); desenharRoteiro(); desenharTelao();
      // ao abrir uma missa sua, já salva e ainda por acontecer, completa o Salmo se estiver vazio
      if (!travada && Dados.missas.has(m.id) && m.data >= hojeISO() && Dados.usuario && m.criadoPor === Dados.usuario.uid) salmoAutomatico(m);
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
    if (ocultadas) frag.insertBefore(h('div', { class: 'fixas-recolhidas', id: 'fixas-recolhidas' }, h('span', null, plural(ocultadas, 'parte fixa pronta', 'partes fixas prontas') + ' ou fora desta missa'), h('button', { class: 'bt mini', type: 'button', onclick: function () { S.ocultarFixas = false; salvarPrefUsuario('ocultarFixas', false); desenharRoteiro(); } }, 'Mostrar')), frag.firstChild);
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
      h('strong', null, 'Música / Canto'),
      h('span', null, 'Canto já previsto no banco ou adicional (com cifra e transposição)'));
    const btTipoFix = h('button', { type: 'button', class: 'add-tipo-card', onclick: function () { mudarTipo('fixa'); } },
      h('strong', null, 'Parte fixa / Oração'),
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
      '*' + titMissa + '*' + (m.ministerio ? (' — ' + m.ministerio.trim()) : ''),
      '',
      'Abrir roteiro, cifras e slides:',
      urlMissa,
      '',
      'Link direto p/ banda (entrar em Seguir ao vivo — não precisa cadastro):',
      urlBanda
    ].join('\n');

    const inpUrl = h('input', { type: 'text', value: urlMissa, readonly: true, onclick: function (e) { e.target.select(); } });
    const inpBanda = h('input', { type: 'text', value: urlBanda, readonly: true, onclick: function (e) { e.target.select(); } });

    abrirJanela('Compartilhar link desta missa', h('div', { class: 'pin-form' },
      h('p', { class: 'apagado' }, 'Qualquer pessoa com o link abre exatamente esta celebração — ', h('strong', null, 'mesmo sem ter conta cadastrada'), ' (pode ver cifras, baixar e seguir ao vivo no Modo Palco).'),
      h('label', { class: 'campo' },
        h('span', null, 'Link único da missa (roteiro, cifras e prévia)'),
        h('div', { class: 'ed-link-row' }, inpUrl,
          h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
            try { await navigator.clipboard.writeText(urlMissa); aviso('Link da missa copiado!'); }
            catch (e) { inpUrl.select(); aviso('Selecione e copie o link acima.'); }
          } }, 'Copiar'))),
      h('label', { class: 'campo' },
        h('span', null, 'Link direto p/ Banda (já abre em Seguir ao vivo)'),
        h('div', { class: 'ed-link-row' }, inpBanda,
          h('button', { class: 'bt mini', type: 'button', onclick: async function () {
            try { await navigator.clipboard.writeText(urlBanda); aviso('Link p/ Banda copiado!'); }
            catch (e) { inpBanda.select(); aviso('Selecione e copie o link acima.'); }
          } }, 'Copiar'))),
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', onclick: fecharJanela }, 'Fechar'),
        h('a', { class: 'bt primario', href: 'https://wa.me/?text=' + encodeURIComponent(msgWpp), target: '_blank', rel: 'noopener noreferrer' }, 'Enviar no WhatsApp'))));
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
        h('span', { class: 'etiqueta' }, p.tipoExtra === 'fixa' ? 'fixa' : 'extra'));
      if (!trav) {
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico', type: 'button', disabled: idxRot <= 0, title: 'Subir na ordem da missa', onclick: function () { moverParteExtra(m, p.k, -1); } }, '↑'));
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico', type: 'button', disabled: typeof totalRot === 'number' && idxRot >= totalRot - 1, title: 'Descer na ordem da missa', onclick: function () { moverParteExtra(m, p.k, 1); } }, '↓'));
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico', type: 'button', title: 'Renomear esta parte', onclick: function () { renomearParteExtra(m, p.k); } }, '✎'));
        tagRow.appendChild(h('button', { class: 'bt quieto mini bt-ext-ico perigo', type: 'button', title: 'Remover desta missa', onclick: function () { removerParteExtra(m, p.k); } }, '×'));
      }
      colNome.appendChild(tagRow);
    }
    linha.appendChild(colNome);
    if (!r.ativo) {                      // fora desta missa: uma linha só, sem as caixas
      linha.classList.add('curta');
      const guardado = r.tipo === 'item' ? (r.item.titulo || '') : '';
      linha.appendChild(h('div', { class: 'parte-fora' }, 'Fora desta missa' + (guardado ? ' · ' + guardado : '')));
      return linha;
    }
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
            } }, 'Formatar'),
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
            linhaMel.appendChild(h('button', { class: 'bt mini tem-cifra bt-cifra-ico', type: 'button', disabled: !r.ativo,
              title: 'Ver ou editar a cifra desta melodia no banco',
              onclick: function () { abrirCifraDoItem(mel); } }, '♪'));
          } else {
            linhaMel.appendChild(h('button', { class: 'bt quieto mini bt-add-cifra', type: 'button', disabled: !r.ativo,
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
              temEst ? ('Estrofes do Salmo (' + nLinEst + ' linhas · só p/ músico) — Editar') : '+ Estrofes do Salmo (só p/ músico · não vai ao telão)')));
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
          h('button', { class: 'bt mini', type: 'button', disabled: !r.ativo || trav, title: 'Inserir cartaz ou imagem 16:9 nos avisos (funciona no Telão e .pptx)', onclick: function () { escolherESalvarImagemSlide(inserirBlocoAviso); } }, '+ Imagem'),
          h('button', { class: 'bt mini' + (temAvSem ? ' tem-cifra' : ' quieto'), type: 'button', disabled: !r.ativo || trav || !temAvSem,
            title: temAvSem ? ('Puxa os Avisos da Semana salvos' + (avSem.por ? (' por ' + avSem.por) : '')) : 'Nenhum Aviso da Semana salvo ainda',
            onclick: async function () {
              if (ta.value.trim() && !(await confirmar('Substituir avisos desta missa', 'Substituir o texto atual pelos Avisos da Semana da paróquia?', 'Puxar avisos'))) return;
              ta.value = avSem.texto;
              ta.dispatchEvent(new Event('input', { bubbles: true }));
              aviso('Avisos da Semana puxados para esta missa!');
            } }, temAvSem ? 'Puxar da semana' : 'Sem avisos da semana'),
          ehCoordenador() ? h('button', { class: 'bt mini quieto', type: 'button', disabled: !r.ativo || trav,
            title: 'Salva o conteúdo acima como Avisos da Semana para todas as missas do fim de semana',
            onclick: async function () {
              const txtLimpo = ta.value.replace(/\s+$/, '');
              const cfg = configAtual();
              cfg.avisosSemana = { texto: txtLimpo, atualizado: Date.now(), por: nomeUsuarioAtual() || 'Coordenador' };
              await salvarAjustes(cfg);
              desenharRoteiro();
              aviso(txtLimpo ? 'Avisos da Semana salvos para todas as missas!' : 'Avisos da Semana limpos.');
            } }, 'Salvar p/ semana') : null);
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
          escolha.appendChild(h('button', { class: 'bt mini tem-cifra bt-cifra-ico', type: 'button', disabled: !r.ativo,
            title: 'Ver ou editar a cifra desta música no banco',
            onclick: function () { abrirCifraDoItem(r.item); } }, '♪'));
        } else if (!fixaSemCifra) {
          escolha.appendChild(h('button', { class: 'bt quieto mini bt-add-cifra', type: 'button', disabled: !r.ativo,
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
        elSlide(x.desenho), h('span', { class: 'leg' }, h('b', null, String(i + 1)), estourou ? ' · cortado' : '', rot ? ' ' + rot : '')));
    });
    const rotulo = S.montada.length ? 'Baixar .pptx · ' + plural(S.montada.length, 'slide', 'slides') : 'Baixar .pptx';
    const btBx = $('#bt-baixar'); if (btBx) btBx.textContent = rotulo;
    const btBxF = $('#bt-baixar-fixo');
    if (btBxF) { btBxF.textContent = S.montada.length ? 'Slides (' + S.montada.length + ')' : 'Slides'; btBxF.setAttribute('aria-label', rotulo); }
    const mtp = $('#mob-tab-previa');
    if (mtp) mtp.textContent = S.montada.length ? ('Prévia (' + S.montada.length + ')') : 'Prévia';
    const nCif = musicasParaCifras(m, false).musicas.length;
    const btCF = $('#bt-cifras-fixo'); if (btCF) btCF.textContent = nCif ? 'Cifras (' + nCif + ')' : 'Cifras';
    const faltas = $('#telao-faltas');
    if (faltas) {
      const uso = usoDosItens(), nomes = [];
      if (Dados.itens.size) roteiroDaMissa(m).forEach(function (p) { const r = resolver(p, m, uso); if (r.ativo && !String(textoSlidesDaParte(p, m, r)).trim()) nomes.push(p.nome); });
      const msgs = [];
      if (estourados.length) {
        msgs.push('Este slide tem texto demais (' + (estourados.length === 1 ? 'slide ' : 'slides ') + estourados.join(', ') + ') — divida com linha em branco para não cortar.');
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
    $('#telao-pos').textContent = (S.slideSel + 1) + ' de ' + S.montada.length + ' · ' + (x.parte === 'titulo' ? 'Título' : x.nome) + (x.desenho.branco ? ' (slide preto)' : (est ? ' · texto demais' : ''));
    const alEst = $('#telao-estouro');
    if (alEst) {
      alEst.classList.toggle('oculto', !est);
      alEst.textContent = est ? 'Este slide tem texto demais e pode ser cortado no telão. Divida em dois slides com uma linha em branco.' : '';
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
    if (!ehUsuarioAprovado()) { aviso('Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.', 'erro'); abrirModalConta(); return; }
    if (S.missaSuja) salvarMissaDepois.agora();
    const m = novaMissa(), l = proximaSemMissa();
    if (l) { m.data = l.data; m.ministerio = rotuloHorario(l); m.linha = l.id; m.grupo = l.grupo; } else m.data = proximoDomingo();
    S.missa = m; S.missaSuja = false; S.slideSel = 0; marcaSalvo('');
    const c = litDaMissa(m); if (c) aplicarLit(m, c, null, true);
    S.salmoNaPrimeiraMudanca = m.id;            // só guarda (e busca o Salmo) quando a pessoa mexer em algo
    try { localStorage.removeItem(CHAVE + 'aberta'); } catch (e) { /* ok */ }
    aplicarCor(); mostrarAba();
    aviso(l ? 'Próxima missa do seu grupo: ' + ESC.diaCurto(l.data) + ' ' + ESC.dataMiuda(l.data) + ', ' + ESC.horaBR(l.hora) + '. Se for outra, mude a data.' : 'Preparei para domingo, ' + dataCurta(m.data) + '. Se for outro dia, mude a data.');
    const t = $('#m-min'); if (t && !l) t.focus();
  }
  function proximoDomingo() { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  /** a primeira missa do grupo da pessoa, na escala publicada, que ainda ninguém montou */
  function proximaSemMissa() {
    if (!ESC) return null; const hoje = hojeISO();
    return linhasPublicadas().filter(function (l) { return !l.sem && l.data >= hoje && minhaLinha(l) && (Dados.escala.get(ESC.mesDoDia(l.data)) || {}).publicada && !missaDaLinha(l); }).sort(function (x, y) { return (x.data + x.hora).localeCompare(y.data + y.hora); })[0] || null;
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
      const hM = (Dados.missas.has(m.id) && location.hash.indexOf('#missa/') === 0)
        ? ('#missa/' + encodeURIComponent(m.id))
        : '#montar';
      empurrarHistorico(hM, 'missa', { aba: 'montar', missaId: m.id });
    }
    mostrarAba();
  }
  function abrirMissasAnteriores(filtroInicial) {
    const todas = Array.from(Dados.missas.values()).sort(function (a, b) { return (b.data || '').localeCompare(a.data || '') || (b.atualizado || 0) - (a.atualizado || 0); });
    const minhas = Dados.usuario ? todas.filter(function (m) { return missaEhMinha(m) || souDoGrupo(m.grupo); }) : [];
    const fIni = (filtroInicial === 'minhas' || filtroInicial === 'todas') ? filtroInicial : '';
    let filtro = fIni || (Dados.usuario && minhas.length > 0 ? 'minhas' : 'todas');
    const wrap = h('div', null);

    const desenhar = function () {
      limpa(wrap);
      const semDono = missasSemDono();
      if (ehAdmin() && semDono.length > 0) {
        wrap.appendChild(h('div', { class: 'faixa-migracao' },
          h('span', null, h('strong', null, plural(semDono.length, 'missa antiga', 'missas antigas') + ' sem usuário vinculado.'), ' Clique ao lado para vincular à sua conta.'),
          h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
            await vincularMissasAntigasAoUsuarioAtual();
            abrirMissasAnteriores('minhas');
          } }, 'Vincular à minha conta')));
      }
      if (Dados.usuario) {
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
        const podeApagar = podeApagarMissa(m);
        corpo.appendChild(h('div', { class: 'missa-item' + (S.missa && S.missa.id === m.id ? ' atual' : '') },
          h('div', { class: 'missa-info' },
            h('div', { class: 'linha-botoes' },
              h('strong', null, m.titulo || 'Sem título'),
              !sua && souDoGrupo(m.grupo) ? h('span', { class: 'etiqueta sua' }, 'Do seu grupo') : null,
              sua ? h('span', { class: 'etiqueta sua' }, 'Sua') : (m.criadoPorNome ? h('span', { class: 'etiqueta dono' }, m.criadoPorNome) : null),
              null),
            h('span', null, (m.ministerio ? m.ministerio + ' · ' : '') + dataBR(m.data) + ' · ' + plural(n, 'item do banco', 'itens do banco') + (m.editadoPorNome && m.editadoPorNome !== m.criadoPorNome ? (' · editado por ' + m.editadoPorNome) : ''))),
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); abrirMissa(m); } }, 'Abrir'),
            h('button', { class: 'bt quieto mini', type: 'button', title: 'Compartilhar link único desta missa', onclick: function () { abrirModalCompartilharMissa(m); } }, 'Link'),
            ehUsuarioAprovado() ? h('button', { class: 'bt', type: 'button', title: 'Cria uma missa nova sua com as mesmas escolhas', onclick: function () {
              const c = JSON.parse(JSON.stringify(m));
              c.id = novoId('m'); c.data = hojeISO(); c.titulo = ''; c.ministerio = '';
              delete c.temPin; delete c.pinHash; c.criado = Date.now();
              c.criadoPor = Dados.usuario ? Dados.usuario.uid : '';
              c.criadoPorNome = nomeUsuarioAtual() || '';
              delete c.atualizado; delete c.grupo; delete c.linha;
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
      if (!Dados.todasMissas) wrap.appendChild(h('div', { class: 'linha-botoes' }, h('button', { class: 'bt', type: 'button', id: 'missas-antigas', onclick: async function (e) {
        const bt = e.currentTarget; bt.disabled = true; bt.textContent = 'Buscando…';
        if (await Dados.carregarAntigas()) abrirMissasAnteriores(filtro); else { bt.disabled = false; bt.textContent = 'Ver as mais antigas'; aviso('Sem conexão agora. Tente novamente.', 'erro'); }
      } }, 'Ver as mais antigas'), h('span', { class: 'apagado' }, 'A lista começa em ' + dataBR(corteMissas()) + '.')));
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
      if (linkIt) previa.appendChild(h('div', { style: 'margin-bottom:8px' }, h('a', { class: 'bt mini', href: linkIt, target: '_blank', rel: 'noopener noreferrer' }, 'Ouvir referência')));
      if (est.aba === 'cifra') {
        if (temCifra && !est.editandoCifra) {
          previa.appendChild(elCifraPre(it.cifra));
        } else if (!podeEditarItem(it)) {
          previa.appendChild(h('div', { class: 'faixa-trava' },
            h('div', null, 'Só a coordenação muda esta música. Peça a um Coordenador para pôr a cifra.'),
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
              } }, 'Limpar')),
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
      // O tempo escolhido vem primeiro; abaixo, as que também servem ("Qualquer tempo" e sem tempo marcado). Só saem as próprias de outro tempo.
      // Quem busca pelo nome quer a música: aí o tempo não esconde nada.
      const doTempo = est.tempo && est.tempo !== '__sem__' ? est.tempo : '';
      const faixa = function (it) {
        if (!doTempo) return 0;
        const ts = normalizarTempos(it.tempos);
        return ts.indexOf(doTempo) >= 0 ? 0 : (it.qualquerTempo && !ts.length ? 1 : (ts.length ? 3 : 2));
      };
      if (!termo) {
        if (est.tempo === '__sem__') itens = itens.filter(semTempoMarcado);
        else if (doTempo) itens = itens.filter(function (it) { return faixa(it) < 3; });
      }
      if (est.cifraFiltro === 'com') itens = itens.filter(function (it) { return !!(it.cifra && it.cifra.trim()); });
      else if (est.cifraFiltro === 'sem') itens = itens.filter(function (it) { return !(it.cifra && it.cifra.trim()); });
      if (termo) itens = itens.filter(function (it) { return C.normalizar(it.titulo).indexOf(termo) >= 0 || C.normalizar(C.textoPuro(it.texto)).indexOf(termo) >= 0 || C.normalizar(it.cifra || '').indexOf(termo) >= 0 || C.normalizar(textoTemposNorm(it)).indexOf(termo) >= 0; });
      itens.sort(function (a, b) { return (a.parte === p.k ? 0 : 1) - (b.parte === p.k ? 0 : 1) || faixa(a) - faixa(b) || compara(a.titulo || '', b.titulo || ''); });
      if (!itens.length) {
        const nomeTempo = est.tempo === '__sem__' ? 'Sem tempo definido' : (TEMPOS_MAP[est.tempo] ? TEMPOS_MAP[est.tempo].nome : '');
        frag.appendChild(h('div', { class: 'vazio' },
          termo ? ('Nada encontrado para "' + est.busca + '"' + (est.cifraFiltro ? (est.cifraFiltro === 'com' ? ' entre as que têm cifra' : ' entre as sem cifra') : '') + '.')
            : (nomeTempo ? h('span', null, 'Nenhuma música de ' + p.nome + ' marcada como ' + nomeTempo + '. ', h('button', { class: 'link', type: 'button', onclick: function () { est.tempo = ''; desenharTemposEsc(); desenha(); } }, 'Mostrar todos os tempos'))
              : 'Ainda não há itens de ' + p.nome + ' no banco. Importe seus slides ou crie um item novo.')));
      }
      let faixaAnt = -1; const variasFaixas = doTempo && !termo && itens.some(function (it) { return faixa(it) !== faixa(itens[0]); });
      itens.forEach(function (it) {
        const u = uso.get(it.id);
        const temCif = !!(it.cifra && it.cifra.trim());
        const tom = temCif ? tomOriginalDoItem(it) : '';
        if (variasFaixas && it.parte === p.k && faixa(it) !== faixaAnt) {
          faixaAnt = faixa(it);
          frag.appendChild(h('div', { class: 'esc-faixa', role: 'presentation' }, [TEMPOS_MAP[doTempo].nome, 'Qualquer tempo', 'Sem tempo marcado'][faixaAnt]));
        }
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
        h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); S.banco.sel = ''; S.banco.rascunho = rascunhoNovo({ parte: p.extra ? (p.tipoExtra === 'fixa' ? 'oracao_eucaristica' : 'outro') : p.k, tempos: temposDoFiltro(est.tempo) }); bancoLimpo(); S.banco.modo = 'slides'; S.banco.tomTeste = ''; irPara('banco'); } }, 'Criar item novo'),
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
      if (linkIt) previa.appendChild(h('div', { style: 'margin-bottom:8px' }, h('a', { class: 'bt mini', href: linkIt, target: '_blank', rel: 'noopener noreferrer' }, 'Ouvir referência')));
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
      if (est.tempo === '__sem__') itens = itens.filter(semTempoMarcado);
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
          S.banco.rascunho = rascunhoNovo({ parte: p.k, tempos: temposDoFiltro(est.tempo) });
          bancoLimpo(); S.banco.modo = 'cifra'; S.banco.tomTeste = '';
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

  function entregarArquivo(nome, dados) {
    try {
      const url = URL.createObjectURL(dados instanceof Blob ? dados : new Blob([dados]));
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
      if (entregarArquivo(nome, blob)) aviso('Arquivo pronto: ' + nome);
    } catch (e) { console.error(e); aviso('Não foi possível montar o arquivo. Tente de novo.', 'erro'); }
    finally { bts.forEach(function (b, i) { b.disabled = false; b.textContent = rotulos[i]; }); }
  }

  /** Um resumo só, que serve para o padre, para a equipe e para o ensaio */
  function textoResumoMissa() {
    const m = S.missa, uso = usoDosItens(), linhas = [];
    const tInfo = m.tempo && TEMPOS_MAP[m.tempo];
    linhas.push('*' + (m.titulo || 'Missa').trim() + (m.data ? ' — ' + dataBR(m.data) : '') + '*');
    if (m.ministerio) linhas.push(m.ministerio.trim());
    if (tInfo) linhas.push('Tempo: ' + tInfo.nome);
    linhas.push('');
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
          linhas.push('• *' + p.nome + ':* ' + (r.item.titulo || '') + (tm ? ' — *Tom: ' + tm + '*' : ' _(sem cifra)_'));
          if (r.item.obs && r.item.obs.trim()) linhas.push('   ↳ _' + r.item.obs.trim() + '_');
          const lk = normalizarLinkMidia(r.item.link);
          if (lk) linhas.push('   Ouvir: ' + lk);
        } else if (p.k === 'oracao_eucaristica') {
          linhas.push('• *' + (r.item.titulo || p.nome) + '*');
        }
      } else {
        const cf = cifraDaParte(p, m, r);
        const tm = (cf && cf.cifra && cf.cifra.trim()) ? tomDaParte(p, m, { tom: cf.tomOrig, cifra: cf.cifra }) : '';
        const prim = C.textoPuro(r.texto || txtEfR).split('\n').filter(Boolean)[0] || '';
        linhas.push('• *' + p.nome + ':* ' + prim + (tm ? ' — *Tom: ' + tm + '*' : ''));
        if (cf && cf.origem === 'melodia' && cf.item) {
          linhas.push('   ↳ _Melodia: ' + (cf.item.titulo || '') + (cf.item.obs ? ' · ' + cf.item.obs : '') + '_');
          const lk = normalizarLinkMidia(cf.item.link);
          if (lk) linhas.push('   Ouvir: ' + lk);
        }
      }
    });
    if (semCifra > 0) {
      linhas.push('');
      linhas.push('_' + semCifra + (semCifra === 1 ? ' canto ainda sem cifra no banco.' : ' cantos ainda sem cifra no banco.') + '_');
    }
    if (Dados.missas.has(m.id)) {
      linhas.push('');
      linhas.push('Missa no app: ' + linkDaMissa(m.id, false));
      linhas.push('Seguir ao vivo (banda): ' + linkDaMissa(m.id, true));
    }
    return linhas.join('\n');
  }
  async function copiarResumoMissa() {
    const txt = textoResumoMissa();
    try { await navigator.clipboard.writeText(txt); aviso('Resumo da missa copiado. É só colar no grupo.'); }
    catch (e) {
      const ta = h('textarea', { class: 'copia', rows: '16', readonly: true, 'data-foco': true }); ta.value = txt;
      abrirJanela('Resumo da missa', h('div', null, h('p', null, 'Selecione o texto e copie para o grupo:'), ta));
      setTimeout(function () { ta.select(); }, 60);
    }
  }

  /** Relatório rápido de repertório POR USUÁRIO: mais tocadas (90d) e esquecidas (>60d ou nunca tocadas) */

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
      h('button', { type: 'button', role: 'tab', class: 'banco-cat' + (b.categoria === 'musicas' ? ' sel' : ''), 'aria-selected': b.categoria === 'musicas' ? 'true' : 'false', onclick: function () { trocarCat('musicas'); } }, 'Músicas', h('span', { class: 'conta' }, String(nMus))),
      h('button', { type: 'button', role: 'tab', class: 'banco-cat' + (b.categoria === 'melodias' ? ' sel' : ''), 'aria-selected': b.categoria === 'melodias' ? 'true' : 'false', title: 'Cifras e melodias reutilizáveis para Salmo e Aclamação ao Evangelho', onclick: function () { trocarCat('melodias'); } }, 'Melodias', h('span', { class: 'conta' }, String(nMel))),
      h('button', { type: 'button', role: 'tab', class: 'banco-cat' + (b.categoria === 'fixas' ? ' sel' : ''), 'aria-selected': b.categoria === 'fixas' ? 'true' : 'false', title: 'Orações e respostas fixas da missa (sem cifra)', onclick: function () { trocarCat('fixas'); } }, 'Fixas', h('span', { class: 'conta' }, String(nFix))));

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
    const filtroUso = b.categoria === 'musicas' ? h('select', { id: 'b-uso', 'aria-label': 'Ordenar pelo uso nas missas', onchange: async function (e) { b.uso = e.target.value; if (b.uso === 'esq' && !Dados.todasMissas) { const i = $('#b-lista-info'); if (i) i.textContent = 'Olhando as missas antigas…'; await Dados.carregarAntigas(); } desenharListaBanco(); } },
      h('option', { value: '', selected: !b.uso }, 'Por parte da missa'),
      h('option', { value: 'mais', selected: b.uso === 'mais' }, 'Mais tocadas (90 dias)'),
      h('option', { value: 'esq', selected: b.uso === 'esq' }, 'Esquecidas (60 dias ou mais)')) : null;
    raiz.appendChild(h('div', { class: 'banco-top' },
      catTabs,
      h('div', { class: 'banco-filtros' },
        h('input', { type: 'search', id: 'b-busca', value: b.busca, placeholder: b.categoria === 'fixas' ? 'Buscar oração ou texto fixo…' : 'Buscar título, letra, cifra ou tom…', 'aria-label': 'Buscar no banco', oninput: function (e) { b.busca = e.target.value; desenharListaBanco(); } }),
        filtro,
        filtroTempo,
        filtroCifra,
        filtroUso),
      ehCoordenador() ? h('button', { class: 'bt', id: 'bt-organizar', type: 'button', title: 'Marca o tempo litúrgico, completa cifras e define quem pode mudar, várias músicas de uma vez', onclick: function () { abrirOrganizar(); } }, 'Organizar') : null,
      ehUsuarioAprovado()
        ? h('button', { class: 'bt', id: 'bt-importar', type: 'button', title: 'Lê slides antigos do PowerPoint e guarda cada música no banco', onclick: function () { irPara('importar'); } }, 'Importar .pptx') : null,
      ehUsuarioAprovado()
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
  /** quantas vezes cada música foi tocada em 90 dias e quando foi a última, em todas as missas que já aconteceram */
  function usoNasMissas() {
    const hoje = hojeISO(), r = new Map();
    Dados.missas.forEach(function (m) {
      if (!m.data || m.data > hoje) return;
      const perto = diasDesdeUso(m.data, hoje) <= 90, e = m.escolhas || {};
      Object.keys(e).forEach(function (k) {
        if (!e[k] || e[k].m !== 'item' || !parteEstaAtivaNaMissa(m, k)) return;
        const u = r.get(e[k].id) || { n90: 0, ultimo: '' }; if (perto) u.n90++; if (m.data > u.ultimo) u.ultimo = m.data; r.set(e[k].id, u);
      });
    });
    return r;
  }
  function desenharListaBanco() {
    const caixa = $('#b-lista'); if (!caixa) return;
    const infoEl = $('#b-lista-info');
    const sc = caixa.scrollTop;
    const frag = document.createDocumentFragment();
    const b = S.banco, termo = C.normalizar(b.busca), uso = usoDetalhadoDosItens(hojeISO());
    let itens = Array.from(Dados.itens.values()).filter(function (it) { return categoriaDaParte(it.parte) === (b.categoria || 'musicas'); });
    if (b.parte) itens = itens.filter(function (it) { return b.parte === 'outro' ? !parteDoRoteiro(it.parte) : it.parte === b.parte; });
    if (b.tempo === '__sem__') itens = itens.filter(semTempoMarcado);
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
    const conta = b.uso && b.categoria === 'musicas' ? usoNasMissas() : null;
    const ordem = roteiro().map(function (p) { return p.k; });
    const grupos = new Map();
    if (conta) {
      const de = function (it) { return conta.get(it.id) || { n90: 0, ultimo: '' }; }, hj = hojeISO();
      itens = b.uso === 'mais' ? itens.filter(function (it) { return de(it).n90; }).sort(function (x, y) { return de(y).n90 - de(x).n90 || compara(x.titulo || '', y.titulo || ''); })
        : itens.filter(function (it) { return !de(it).ultimo || diasDesdeUso(de(it).ultimo, hj) >= 60; }).sort(function (x, y) { return (de(x).ultimo ? 0 : 1) - (de(y).ultimo ? 0 : 1) || de(x).ultimo.localeCompare(de(y).ultimo) || compara(x.titulo || '', y.titulo || ''); });
      if (infoEl) infoEl.textContent = plural(itens.length, 'item', 'itens');
      itens.forEach(function (it) { const u = de(it);
        frag.appendChild(h('button', { class: 'item' + (it.id === b.sel ? ' sel' : ''), 'data-id': it.id, type: 'button', onclick: function () { editarItem(it.id); } },
          h('div', { class: 'item-cab' }, h('strong', null, it.titulo || 'Sem nome'), b.uso === 'mais' ? h('span', { class: 'etiqueta sua' }, u.n90 + '×') : null),
          h('span', null, nomeDaParte(it.parte) + (u.ultimo ? ' · última vez em ' + dataBR(u.ultimo) : ' · nunca tocada')), elTagsTempos(it.tempos, true)));
      });
      if (!itens.length) frag.appendChild(h('div', { class: 'vazio' }, b.uso === 'mais' ? 'Nenhuma música tocada nos últimos 90 dias com esse filtro.' : 'Nenhuma música esquecida com esse filtro.'));
      if (caixa.replaceChildren) caixa.replaceChildren(frag); else { limpa(caixa); caixa.appendChild(frag); }
      return;
    }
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
            h('span', { class: 'item-badges' }, textoRecenteBadge(u))),
          h('span', null, (nSld ? plural(nSld, 'slide', 'slides') : (temCif ? 'só melodia/cifra' : '0 slides')) + (temCif ? ' · cifra' + (tom ? ' (' + tom + ')' : '') : '') + (it.completo && it.completo.trim() ? ' · texto completo' : '') + textoUsoResumo(u) + (!it.oficial && ehCoordenador() ? ' · todos podem mudar' : '')),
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
      b.rascunho = rascunhoDoItem(it);
    } else {
      b.sel = '';
      b.rascunho = rascunhoNovo({ parte: parteNova || 'entrada', tempos: temposDoFiltro(b.tempo) });
    }
    bancoLimpo();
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
  function fecharEditor() { S.banco.sel = ''; S.banco.rascunho = null; bancoLimpo(); const sec = $('.banco'); if (sec) sec.classList.remove('editando'); desenharListaBanco(); desenharEditor(); }

  /* Edição do Banco ainda não salva: fica neste aparelho até a pessoa salvar ou descartar. Assim, recarregar a página não perde nada. */
  const CH_RASC_BANCO = 'rascunho_banco';
  function guardarRascunhoBanco() {
    const b = S.banco; if (!b.sujo || !b.rascunho || !Dados.usuario) return;
    const r = b.rascunho;
    if (!r.id && !String(r.titulo || '').trim() && !String(r.texto || '').trim() && !String(r.cifra || '').trim() && !String(r.completo || '').trim()) return;
    gravarLocal(CH_RASC_BANCO, { uid: Dados.usuario.uid, em: Date.now(), modo: b.modo, item: r });
  }
  const guardarRascunhoBancoDepois = adia(guardarRascunhoBanco, 600);
  function limparRascunhoBanco() { try { localStorage.removeItem(CHAVE + CH_RASC_BANCO); } catch (e) { /* ok */ } }
  /** o editor ficou sem mudanças pendentes (salvou ou descartou) */
  function bancoLimpo() { if (S.banco.sujo) limparRascunhoBanco(); S.banco.sujo = false; }
  function lerRascunhoBanco() { const x = lerLocal(CH_RASC_BANCO, null); return x && x.item && Dados.usuario && x.uid === Dados.usuario.uid ? x : null; }
  function retomarRascunhoBanco(x) {
    const b = S.banco, r = Object.assign(rascunhoNovo({}), x.item);
    b.categoria = categoriaDaParte(r.parte); b.sel = r.id || ''; b.rascunho = r; b.modo = x.modo || 'slides'; b.tomTeste = ''; b.sujo = true;
    mostrarAba();
    setTimeout(function () { const s = $('#ed-salvar'); if (s) s.textContent = r.id ? 'Salvar *' : 'Guardar *'; }, 30);
  }
  function rascunhoDoItem(it) {
    return { id: it.id, titulo: it.titulo || '', parte: it.parte || 'outro', texto: it.texto || '', cifra: it.cifra || '', completo: it.completo || '', tom: it.tom || '', obs: it.obs || '', link: it.link || '', linkCifra: it.linkCifra || '', linkCifraConferir: !!it.linkCifraConferir, tempos: normalizarTempos(it.tempos), qualquerTempo: !!it.qualquerTempo, oficial: !!it.oficial, atualizado: it.atualizado || 0 };
  }
  /** item novo: o da coordenação já nasce fechado (só ela muda); o do músico nasce aberto */
  function rascunhoNovo(x) {
    return Object.assign({ id: '', titulo: '', parte: 'entrada', texto: '', cifra: '', completo: '', tom: '', obs: '', link: '', linkCifra: '', linkCifraConferir: false, tempos: [], qualquerTempo: false, oficial: ehCoordenador(), atualizado: 0 }, x || {});
  }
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
      const guardado = ehUsuarioAprovado() ? lerRascunhoBanco() : null;
      if (guardado) {
        caixa.appendChild(h('div', { class: 'faixa-trava', role: 'note', id: 'b-rascunho' },
          h('div', null, h('strong', null, 'Edição não salva. '), 'Você estava mexendo em "' + (String(guardado.item.titulo || '').trim() || 'uma música nova') + '" (' + dataHoraCurta(guardado.em) + ') e a página fechou antes de salvar.'),
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt primario mini', type: 'button', onclick: function () { retomarRascunhoBanco(guardado); } }, 'Continuar'),
            h('button', { class: 'bt mini', type: 'button', onclick: function () { limparRascunhoBanco(); desenharEditor(); } }, 'Descartar'))));
      }
      caixa.appendChild(h('div', { class: 'ed-vazio' },
        h('h2', null, 'Banco de músicas e partes fixas'),
        h('p', null, plural(Dados.itens.size, 'item guardado', 'itens guardados') + '. Escolha um item na lista à esquerda para ver ou corrigir, ou clique em "+ Nova música" no topo.'),
        h('p', { class: 'apagado' }, 'Em cada música você guarda a letra dos slides e também a cifra no tom original — na hora de montar a missa, o app transpõe sozinho para qualquer tom.')));
      return;
    }
    if (r.cifra == null) r.cifra = '';
    if (r.tom == null) r.tom = '';
    const uso = usoDetalhadoDosItens(hojeISO());
    const sujou = function () { b.sujo = true; guardarRascunhoBancoDepois(); const s = $('#ed-salvar'); if (s) s.textContent = r.id ? 'Salvar *' : 'Guardar *'; };
    const partes = roteiro();
    const tomAtualOrig = C.canonizarTom(r.tom) || C.detectarTom(r.cifra) || '';
    const semContaAprov = !ehUsuarioAprovado();
    const travItem = !podeEditarItem(r);

    if (semContaAprov) {
      caixa.appendChild(h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, Dados.usuario ? 'Conta aguardando aprovação.' : 'Modo visualização.'), ' Sua conta ainda não tem permissão para editar ou guardar músicas no banco.'),
        h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario mini', type: 'button', onclick: abrirModalConta }, rotuloSemPermissao()))));
    } else if (travItem && r.oficial) {
      caixa.appendChild(h('div', { class: 'faixa-trava', role: 'note' },
        h('div', null, h('strong', null, 'Só a coordenação muda este item.'), ' Você pode usar nas missas ou tocar em ', h('strong', null, 'Duplicar'), ' para ter a sua versão.')));
    }

    // 1) LINHA ÚNICA NO TOPO: Título + Parte + Ações (Duplicar, Apagar, Salvar)
    caixa.appendChild(h('div', { class: 'ed-top-bar' },
      h('button', { class: 'bt quieto mini voltar', type: 'button', onclick: async function () { if (b.sujo && !(await confirmar('Alterações não salvas', 'Descartar as mudanças deste item?', 'Descartar', true))) return; fecharEditor(); } }, '‹ Banco'),
      h('input', { id: 'ed-titulo', class: 'ed-titulo-inp', type: 'text', value: r.titulo, disabled: travItem, placeholder: 'Título da música ou oração…', 'aria-label': 'Título', autocomplete: 'off', oninput: function (e) { r.titulo = e.target.value; sujou(); } }),
      h('select', { id: 'ed-parte', class: 'ed-parte-sel', disabled: travItem, 'aria-label': 'Parte da missa', onchange: function (e) { r.parte = e.target.value; sujou(); desenharEditor(); } },
        partes.map(function (p) { return h('option', { value: p.k, selected: r.parte === p.k }, p.nome); }),
        h('option', { value: 'outro', selected: !parteDoRoteiro(r.parte) }, 'Outros')),
      h('div', { class: 'ed-top-acoes' },
        (r.id && !semContaAprov) ? h('button', { class: 'bt mini', type: 'button', title: 'Cria uma cópia editável deste item', onclick: function () { b.sel = ''; b.rascunho = Object.assign({}, r, { id: '', titulo: (r.titulo || '') + ' (cópia)', oficial: ehCoordenador(), atualizado: 0 }); b.sujo = true; desenharListaBanco(); desenharEditor(); } }, 'Duplicar') : null,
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
            ? ('ATENÇÃO: este item está em ' + plural(emUso.length, 'missa programada', 'missas programadas') + ': ' +
               emUso.slice(0, 5).map(function (ms) { return (ms.titulo || 'Sem título') + ' (' + dataCurta(ms.data) + ')'; }).join(', ') +
               (emUso.length > 5 ? (' e mais ' + (emUso.length - 5)) : '') +
               '. Se apagar, essas missas perderão os slides desta parte. ')
            : '';
          if (!(await confirmar('Apagar do banco', avisoUso + 'Apagar "' + (r.titulo || 'Sem nome') + '"? As missas já baixadas não mudam.' + ' O Coordenador pode restaurar depois pela Lixeira.', 'Apagar mesmo assim', true))) return;
          try { await Dados.apagarItem(r.id); aviso('Item apagado.'); bancoLimpo(); fecharEditor(); } catch (e) { aviso(mensagemErro(e), 'erro'); }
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
        sumBadges.appendChild(h('span', { class: 'ed-det-hint' }, r.qualquerTempo ? 'Qualquer tempo' : 'Tempo não marcado'));
      }
      if (r.obs && r.obs.trim()) sumBadges.appendChild(h('span', { class: 'etiqueta' }, 'Obs'));
      if (normalizarLinkMidia(r.link)) sumBadges.appendChild(h('span', { class: 'etiqueta' }, 'Link'));
      if (ehCoordenador()) sumBadges.appendChild(h('span', { class: 'etiqueta' }, r.oficial ? 'Só a coordenação muda' : 'Todos podem mudar'));
    };
    atualizarResumoDetalhes();

    const linkVal = normalizarLinkMidia(r.link);
    const btOuvir = h('a', { class: 'bt mini' + (linkVal ? '' : ' oculto'), href: linkVal || '#', target: '_blank', rel: 'noopener noreferrer', title: 'Abrir referência em nova aba' }, 'Ouvir');
    const detMeta = h('details', { class: 'ed-meta-det', open: !!b.detalhesAbertos, ontoggle: function (e) { b.detalhesAbertos = e.currentTarget.open; } },
      h('summary', null,
        h('span', { class: 'ed-det-lbl' }, ehCoordenador() ? 'Tempos, obs., link e quem muda' : 'Tempos, obs. e link'),
        sumBadges,
        h('span', { class: 'ed-det-seta' }, 'Editar ▾')),
      h('div', { class: 'ed-meta-corpo' },
        h('div', { class: 'ed-tempos' },
          h('span', null, 'Tempo litúrgico (marque um ou mais, ou "Qualquer tempo")'),
          elSeletorTempos(r.tempos, travItem, function (novos, livre) { r.tempos = novos; r.qualquerTempo = livre; sujou(); atualizarResumoDetalhes(); }, r.qualquerTempo)),
        ehCoordenador() ? h('div', { class: 'ed-quem', role: 'group', 'aria-label': 'Quem pode mudar' },
          h('span', null, 'Quem pode mudar ou apagar'),
          h('div', { class: 'ed-tempos-chips' }, [[true, 'Só a coordenação'], [false, 'Todos os músicos aprovados']].map(function (x) {
            return h('button', { type: 'button', class: 'tempo-chip' + (r.oficial === x[0] ? ' sel' : ''), 'data-quem': x[0] ? 'coord' : 'todos', 'aria-pressed': r.oficial === x[0] ? 'true' : 'false', onclick: function (e) {
              r.oficial = x[0]; sujou(); atualizarResumoDetalhes();
              e.currentTarget.parentNode.querySelectorAll('button').forEach(function (bq) { const on = bq === e.currentTarget; bq.classList.toggle('sel', on); bq.setAttribute('aria-pressed', on ? 'true' : 'false'); });
            } }, x[1]);
          }))) : null,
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
          h('strong', null, 'Melodia reutilizável (' + nomeDaParte(r.parte) + '): '),
          r.parte === 'salmo'
            ? ['salve aqui a cifra base (opcionalmente use ', h('code', null, '{{REFRAO}}'), ' e ', h('code', null, '{{ESTROFES}}'), ').']
            : ['salve aqui o refrão do Aleluia nos Slides e/ou a cifra base (o app puxa antes e depois da estrofe do dia automaticamente; opcionalmente use ', h('code', null, '{{ESTROFE}}'), ').']) : null,
        h('div', { class: 'ed-cola-inline' },
          b.modo === 'cifra'
            ? 'Dica: cole direto do CifraClub e use Limpar. Acordes acima da letra, [Intro] e [G] no meio da linha transpõem sozinhos.'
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
      } }, 'Limpar');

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
        h('button', { class: 'bt mini', type: 'button', title: 'Inserir imagem 16:9 no slide', onclick: function () { escolherESalvarImagemSlide(function (tag) { inserirLinha(ta, '\n' + tag + '\n'); }); } }, 'Imagem'));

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
    if (!podeEditarItem(r)) { aviso('Só a coordenação muda este item. Toque em Duplicar para ter a sua versão.', 'erro'); if (!Dados.usuario) abrirModalConta(); return; }
    const esperadoEm = r.id ? (r.atualizado || (antigo && antigo.atualizado) || 0) : 0;
    const item = { id: r.id || novoId('i'), titulo: titulo, parte: r.parte, texto: r.texto.replace(/\s+$/, ''), cifra: cifraLimpa, completo: String(r.completo || '').trim(), tom: tomFinal, obs: r.obs.trim(), link: normalizarLinkMidia(r.link) || String(r.link || '').trim(), linkCifra: linkCifraSeguro(r), linkCifraConferir: !!r.linkCifraConferir && !cifraLimpa, tempos: normalizarTempos(r.tempos), qualquerTempo: !!r.qualquerTempo && !normalizarTempos(r.tempos).length, oficial: !!r.oficial, criado: antigo ? antigo.criado : Date.now(), atualizado: esperadoEm };
    try {
      const salvo = await Dados.salvarItem(item, { esperadoEm: esperadoEm || null });
      b.sel = item.id; r.id = item.id; r.titulo = titulo; r.tom = tomFinal; r.atualizado = (salvo && salvo.atualizado) || Date.now(); bancoLimpo();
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
              bancoLimpo();
              if (rem) editarItem(rem.id);
            } }, 'Carregar versão mais nova'),
            h('button', { class: 'bt primario', type: 'button', onclick: async function () {
              fecharJanela();
              try {
                const s2 = await Dados.salvarItem(item, { forcar: true });
                b.sel = item.id; r.id = item.id; r.titulo = titulo; r.tom = tomFinal; r.atualizado = (s2 && s2.atualizado) || Date.now(); bancoLimpo();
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

  /* ───────────── Organizar o Banco: tempo litúrgico, cifras que faltam e quem pode mudar, várias músicas de uma vez ───────────── */
  // C.normalizar tira acentos e pontuação e põe em maiúsculas. Título vale mais do que a letra.
  const PISTAS_TEMPO = [
    { k: 'natal', tit: /\bNATAL\b|\bBELEM\b|PRESEPI|MANJEDOURA|NOITE FELIZ|MENINO JESUS|SAGRADA FAMILIA|EPIFANIA|REIS MAGOS/, letra: /\bBELEM\b|MANJEDOURA|PRESEPI|MENINO DEUS|NOITE FELIZ/ },
    { k: 'advento', tit: /ADVENTO|MARANATA|\bVEM SENHOR\b|SENHOR VEM|COLINAS|VOZ (LA )?NO DESERTO|PREPARAI/, letra: /ADVENTO|MARANATA|PREPARAI (OS |O )?CAMINHO|APLAINAI|COLINAS (VAO SER|SERAO)/ },
    { k: 'quaresma', tit: /QUARESMA|PENITENCIA|CINZAS|CONVERTEI|CAMPANHA DA FRATERNIDADE|VIA SACRA|JEJUM/, letra: /QUARESMA|CONVERTEI VOS|JEJUM/ },
    { k: 'pascoa', tit: /RESSUSCIT|RESSURREICAO|PASCOA|PASCAL|SEPULCRO/, letra: /SEPULCRO VAZIO|RESSUSCITOU.*RESSUSCITOU/ },
    { k: 'pentecostes', tit: /ESPIRITO SANTO|SANTO ESPIRITO|PENTECOSTES|VEM ESPIRITO/, letra: /PENTECOSTES|VEM (SANTO )?ESPIRITO|VINDE ESPIRITO/ },
    { k: 'mariano', tit: /\bMARIA\b|\bMAE\b|VIRGEM|RAINHA|NOSSA SENHORA|IMACULAD|MAGNIFICAT|VESTIDA DE SOL|COMO AURORA|TUA SERVA|FEZ EM MIM MARAVILHAS/, letra: /AVE MARIA|MAE DE (DEUS|JESUS)|NOSSA SENHORA|VIRGEM MARIA|\bMARIA\b.*\bMARIA\b/ },
    { k: 'solenidades', tit: /CRISTO REI|REI DOS REIS|CORPUS CHRISTI|ASCENSAO|PADROEIR|SAGRADOS? CORAC/, letra: /CRISTO REI|CORPUS CHRISTI/ }
  ];
  const PARTES_ANO_TODO = { ato_penitencial: 1, gloria: 1, palavra: 1, preces: 1, santo: 1, cordeiro: 1 };
  function semTempoMarcado(it) { return !normalizarTempos(it.tempos).length && !it.qualquerTempo; }
  /** Palpite de tempo litúrgico pelo título e pela letra: { tempos, livre } ou null. Quem decide é a pessoa. */
  function palpiteDeTempo(it) {
    const tit = C.normalizar(it.titulo), letra = C.normalizar(C.textoPuro(it.texto || ''));
    const peloTitulo = PISTAS_TEMPO.filter(function (x) { return x.tit.test(tit); });
    if (PARTES_ANO_TODO[it.parte]) return peloTitulo.length ? null : { tempos: [], livre: true };
    if (peloTitulo.length) return { tempos: [peloTitulo[0].k], livre: false };
    const pelaLetra = PISTAS_TEMPO.filter(function (x) { return x.letra.test(letra); });
    return pelaLetra.length === 1 ? { tempos: [pelaLetra[0].k], livre: false } : null;
  }
  function nomePalpite(p) { return p.livre ? 'Qualquer tempo' : p.tempos.map(function (k) { return TEMPOS_MAP[k].curto; }).join(', '); }
  const ORG = { aba: 'tempo', busca: '', parte: '', sel: new Set(), tempos: [], livre: false, desfazer: null };

  async function abrirOrganizar(aba) {
    const b = S.banco;
    if (!ehCoordenador()) { aviso('Só a coordenação organiza o banco.', 'erro'); return; }
    if (b.sujo) {
      if (!(await confirmar('Alterações não salvas', 'Você mudou um item do banco e não salvou. Descartar as mudanças?', 'Descartar', true))) return;
      bancoLimpo(); b.rascunho = null; b.sel = '';
    }
    if (aba) { ORG.aba = aba; ORG.busca = ''; ORG.parte = ''; }
    ORG.sel = new Set(); ORG.tempos = []; ORG.livre = false; ORG.desfazer = null;
    let gravando = '';
    const uso = usoDetalhadoDosItens(hojeISO());
    const todos = function () { return Array.from(Dados.itens.values()); };
    const ehMusica = function (it) { return categoriaDaParte(it.parte) === 'musicas'; };
    const ABAS_ORG = [
      { k: 'tempo', nome: 'Sem tempo litúrgico', fil: function (it) { return ehMusica(it) && semTempoMarcado(it); },
        ajuda: 'Marque as músicas, escolha o tempo embaixo e grave. Use um tempo só quando a música é própria dele; as que servem para o ano todo vão em "Qualquer tempo". Com isso o Montar automático acerta mais.' },
      { k: 'cifra', nome: 'Sem cifra', fil: function (it) { return ehMusica(it) && !(it.cifra && it.cifra.trim()); },
        ajuda: 'As já tocadas vêm primeiro. "Abrir página" leva à cifra já encontrada; copie e volte em "Colar cifra", que o app limpa sozinho.' },
      { k: 'abertas', nome: 'Todos podem mudar', fil: function (it) { return !it.oficial; },
        ajuda: 'Qualquer músico aprovado pode mudar ou apagar as músicas desta lista. As outras, só a coordenação.' },
      { k: 'todas', nome: 'Banco inteiro', fil: function () { return true; },
        ajuda: 'Para corrigir o tempo ou trocar quem pode mudar em qualquer música, melodia ou parte fixa.' }
    ];
    const elAbas = h('div', { class: 'org-abas', role: 'tablist', 'aria-label': 'O que falta organizar' });
    const elAjuda = h('p', { class: 'apagado org-ajuda', tabindex: '-1', 'data-foco': true });
    const elBusca = h('input', { type: 'search', id: 'org-busca', placeholder: 'Buscar título ou letra…', 'aria-label': 'Buscar', value: ORG.busca, oninput: function (e) { ORG.busca = e.target.value; desenharLista(); } });
    const elParte = h('select', { id: 'org-parte', 'aria-label': 'Parte da missa', onchange: function (e) { ORG.parte = e.target.value; desenharLista(); } });
    const elTopo = h('div', { class: 'org-topo' });
    const elLista = h('div', { class: 'org-lista' });
    const elRodape = h('div', { class: 'org-rodape' });
    const abaAtual = function () { return ABAS_ORG.find(function (x) { return x.k === ORG.aba; }) || ABAS_ORG[0]; };
    const daLista = function () {
      const q = C.normalizar(ORG.busca), pri = function (it) { const u = uso.get(it.id); return u ? (u.proximo ? 2 : 1) : 0; };
      return todos().filter(abaAtual().fil).filter(function (it) {
        return (!ORG.parte || (parteDoRoteiro(it.parte) ? it.parte : 'outro') === ORG.parte) && (!q || C.normalizar(it.titulo + ' ' + C.textoPuro(it.texto || '')).indexOf(q) >= 0);
      }).sort(function (x, y) { return (ORG.aba === 'cifra' ? pri(y) - pri(x) : 0) || compara(nomeDaParte(x.parte), nomeDaParte(y.parte)) || compara(x.titulo || '', y.titulo || ''); });
    };

    /** grava a mudança em várias músicas; muda(it) devolve só os campos novos */
    const gravar = async function (ids, muda, feito) {
      if (gravando || !ids.length) return;
      const antes = [], fila = ids.slice(); let ok = 0, falhas = 0, erro = null;
      const mostra = function () { gravando = 'Gravando ' + (ok + falhas) + ' de ' + ids.length + '…'; desenharRodape(); };
      mostra();
      const operario = async function () {
        while (fila.length) {
          const it = Dados.itens.get(fila.shift());
          if (!it) { falhas++; continue; }
          const velho = { id: it.id, tempos: normalizarTempos(it.tempos), qualquerTempo: !!it.qualquerTempo, oficial: !!it.oficial };
          try { await Dados.salvarItem(Object.assign({}, it, muda(it))); antes.push(velho); ok++; }
          catch (e) { falhas++; erro = e; }
          mostra();
        }
      };
      await Promise.all([operario(), operario(), operario(), operario()]);
      gravando = '';
      ORG.sel = new Set(); ORG.tempos = []; ORG.livre = false;
      ORG.desfazer = ok ? { texto: feito(ok), antes: antes } : null;
      if (falhas) aviso(plural(falhas, 'música não foi gravada', 'músicas não foram gravadas') + '. ' + mensagemErro(erro), 'erro');
      desenhar();
    };
    const desfazer = async function () {
      const d = ORG.desfazer; if (!d) return;
      const mapa = {}; d.antes.forEach(function (x) { mapa[x.id] = x; });
      await gravar(Object.keys(mapa), function (it) { const x = mapa[it.id]; return { tempos: x.tempos, qualquerTempo: x.qualquerTempo, oficial: x.oficial }; },
        function (n) { return plural(n, 'música voltou', 'músicas voltaram') + ' ao que era.'; });
      if (ORG.desfazer) ORG.desfazer.antes = [];
      desenhar();
    };
    const gravarTempo = function () {
      const t = ORG.tempos.slice(), livre = ORG.livre;
      if (!t.length && !livre) { aviso('Escolha o tempo litúrgico (ou "Qualquer tempo") antes de gravar.', 'erro'); return; }
      const nome = nomePalpite({ tempos: t, livre: livre });
      gravar(Array.from(ORG.sel), function () { return { tempos: t, qualquerTempo: livre }; }, function (n) { return plural(n, 'música marcada', 'músicas marcadas') + ' como ' + nome + '.'; });
    };
    const gravarQuem = function (soCoord) {
      gravar(Array.from(ORG.sel), function () { return { oficial: soCoord }; }, function (n) {
        return soCoord ? 'Agora só a coordenação muda ' + plural(n, 'música', 'músicas') + '.' : 'Agora todos os músicos aprovados podem mudar ' + plural(n, 'música', 'músicas') + '.';
      });
    };

    const desenharAbasOrg = function () {
      limpa(elAbas);
      const l = todos();
      ABAS_ORG.forEach(function (x) {
        elAbas.appendChild(h('button', { type: 'button', role: 'tab', class: 'banco-cat' + (x.k === ORG.aba ? ' sel' : ''), 'aria-selected': x.k === ORG.aba ? 'true' : 'false', disabled: !!gravando,
          onclick: function () { ORG.aba = x.k; ORG.sel = new Set(); ORG.parte = ''; ORG.desfazer = null; desenhar(); } }, x.nome, h('span', { class: 'conta' }, String(l.filter(x.fil).length))));
      });
      elAjuda.textContent = abaAtual().ajuda;
      const partes = []; l.filter(abaAtual().fil).forEach(function (it) { const k = parteDoRoteiro(it.parte) ? it.parte : 'outro'; if (partes.indexOf(k) < 0) partes.push(k); });
      limpa(elParte);
      elParte.appendChild(h('option', { value: '' }, 'Todas as partes'));
      partes.sort(function (x, y) { return compara(nomeDaParte(x), nomeDaParte(y)); }).forEach(function (k) { elParte.appendChild(h('option', { value: k, selected: ORG.parte === k }, k === 'outro' ? 'Outros' : nomeDaParte(k))); });
    };
    const linhaDe = function (it) {
      const ab = ORG.aba, marcavel = ab !== 'cifra', on = ORG.sel.has(it.id), palpite = ab === 'tempo' ? palpiteDeTempo(it) : null;
      const letra = C.textoPuro(it.texto || '').split('\n').map(function (x) { return x.trim(); }).filter(function (x, i) { return x && !(i === 0 && C.normalizar(x) === C.normalizar(it.titulo)); }).slice(0, 3).join(' / ');
      const quem = ab === 'todas' && !it.oficial ? ' · todos podem mudar' : '';
      const info = h('span', { class: 'org-txt' },
        h('strong', null, it.titulo || 'Sem nome'),
        h('small', null, nomeDaParte(it.parte) + textoUsoResumo(uso.get(it.id)) + quem),
        letra ? h('small', { class: 'org-letra' }, letra) : null,
        ab !== 'tempo' ? elTagsTempos(it.tempos, true) : null);
      const linha = h('div', { class: 'org-linha' + (on ? ' sel' : ''), 'data-id': it.id });
      linha.appendChild(marcavel ? h('label', { class: 'org-marca' }, h('input', { type: 'checkbox', checked: on, onchange: function (e) {
        if (e.target.checked) ORG.sel.add(it.id); else ORG.sel.delete(it.id);
        linha.classList.toggle('sel', e.target.checked); ORG.desfazer = null; desenharTopo(); desenharRodape();
      } }), info) : h('div', { class: 'org-marca' }, info));
      if (palpite) linha.appendChild(h('button', { class: 'bt mini org-palpite', type: 'button', title: 'Grava este tempo só nesta música', onclick: function () {
        gravar([it.id], function () { return { tempos: palpite.tempos, qualquerTempo: palpite.livre }; }, function () { return '"' + (it.titulo || 'Sem nome') + '" marcada como ' + nomePalpite(palpite) + '.'; });
      } }, h('small', null, 'Sugestão'), nomePalpite(palpite)));
      if (ab === 'cifra') linha.appendChild(h('div', { class: 'org-acoes' },
        h('a', { class: 'bt mini quieto', href: linkCifraSeguro(it) || 'https://www.cifraclub.com.br/?q=' + encodeURIComponent(it.titulo || ''), target: '_blank', rel: 'noopener noreferrer', title: it.linkCifraConferir ? 'Mesma letra; confira se é a mesma melodia' : '' }, linkCifraSeguro(it) ? (it.linkCifraConferir ? 'Abrir página (conferir)' : 'Abrir página') : 'Procurar'),
        h('button', { class: 'bt mini', type: 'button', onclick: function () { abrirCifraDoItem(it, voltarAqui, voltarAqui); } }, 'Colar cifra')));
      return linha;
    };
    const voltarAqui = function () { ORG.desfazer = null; abrirJanela('Organizar o Banco', cont, opJanela); desenhar(); };
    const desenharTopo = function () {
      limpa(elTopo);
      const l = daLista();
      if (ORG.aba === 'cifra' || !l.length) return;
      const todas = l.every(function (it) { return ORG.sel.has(it.id); });
      elTopo.appendChild(h('button', { class: 'bt mini', type: 'button', id: 'org-todas', onclick: function () { l.forEach(function (it) { if (todas) ORG.sel.delete(it.id); else ORG.sel.add(it.id); }); ORG.desfazer = null; desenharLista(); } },
        todas ? 'Desmarcar todas' : 'Marcar as ' + l.length + ' da lista'));
      const comPalpite = ORG.aba === 'tempo' ? l.filter(palpiteDeTempo) : [];
      if (comPalpite.length > 1) elTopo.appendChild(h('button', { class: 'bt mini', type: 'button', id: 'org-palpites', title: 'Confira as sugestões na lista antes. Dá para desfazer.', onclick: function () {
        gravar(comPalpite.map(function (it) { return it.id; }), function (it) { const x = palpiteDeTempo(it) || { tempos: [], livre: false }; return { tempos: x.tempos, qualquerTempo: x.livre }; },
          function (n) { return plural(n, 'música marcada', 'músicas marcadas') + ' com a sugestão.'; });
      } }, 'Usar as ' + comPalpite.length + ' sugestões'));
    };
    const desenharLista = function () {
      const l = daLista();
      ORG.sel.forEach(function (id) { if (!l.some(function (it) { return it.id === id; })) ORG.sel.delete(id); });
      limpa(elLista);
      if (!l.length) elLista.appendChild(h('p', { class: 'vazio' }, ORG.busca || ORG.parte ? 'Nada com esse filtro.' : (ORG.aba === 'abertas' ? 'Nenhuma: hoje só a coordenação muda o Banco.' : 'Tudo certo por aqui. Não falta nenhuma.')));
      l.forEach(function (it) { elLista.appendChild(linhaDe(it)); });
      desenharTopo(); desenharRodape();
    };
    const desenharRodape = function () {
      limpa(elRodape);
      const n = ORG.sel.size;
      elRodape.classList.toggle('oculto', !n && !gravando && !ORG.desfazer);
      if (gravando) { elRodape.appendChild(h('p', { class: 'org-feito', role: 'status' }, gravando)); return; }
      if (!n) {
        if (ORG.desfazer) elRodape.appendChild(h('p', { class: 'org-feito', role: 'status' }, ORG.desfazer.texto + ' ', ORG.desfazer.antes.length ? h('button', { class: 'bt mini', type: 'button', id: 'org-desfazer', onclick: desfazer }, 'Desfazer') : null));
        return;
      }
      const cab = h('strong', { class: 'org-n' }, plural(n, 'marcada', 'marcadas'));
      if (ORG.aba === 'tempo' || ORG.aba === 'todas') {
        elRodape.appendChild(h('div', { class: 'org-faz' }, cab,
          elSeletorTempos(ORG.tempos, false, function (t, livre) { ORG.tempos = t; ORG.livre = livre; }, ORG.livre),
          h('button', { class: 'bt primario mini', type: 'button', id: 'org-gravar-tempo', onclick: gravarTempo }, 'Gravar tempo')));
      }
      if (ORG.aba === 'abertas' || ORG.aba === 'todas') {
        elRodape.appendChild(h('div', { class: 'org-faz' }, ORG.aba === 'abertas' ? cab : h('span', { class: 'org-n' }, 'Quem pode mudar'),
          h('button', { class: 'bt mini' + (ORG.aba === 'abertas' ? ' primario' : ''), type: 'button', id: 'org-fechar', onclick: function () { gravarQuem(true); } }, 'Só a coordenação'),
          ORG.aba === 'todas' ? h('button', { class: 'bt mini', type: 'button', id: 'org-abrir', onclick: function () { gravarQuem(false); } }, 'Todos os músicos aprovados') : null));
      }
    };
    const desenhar = function () { desenharAbasOrg(); elBusca.value = ORG.busca; desenharLista(); };
    const cont = h('div', { class: 'org' }, elAbas, elAjuda, h('div', { class: 'org-filtros' }, elBusca, elParte, elTopo), elLista, elRodape);
    // ao fechar, o editor aberto atrás recarrega o item que pode ter mudado aqui
    const opJanela = { larga: true, onCleanup: function () { if (S.aba === 'banco') setTimeout(function () { if (S.aba !== 'banco' || b.sujo) return; if (b.sel && Dados.itens.has(b.sel)) b.rascunho = rascunhoDoItem(Dados.itens.get(b.sel)); desenharListaBanco(); desenharEditor(); }, 0); } };
    abrirJanela('Organizar o Banco', cont, opJanela);
    desenhar();
  }

  /* ───────────── aba: Importar ───────────── */
  function telaImportar() {
    const raiz = h('section', { class: 'importar' });
    raiz.appendChild(h('button', { class: 'bt mini imp-voltar', type: 'button', onclick: function () { irPara('banco'); } }, '‹ Voltar ao Banco'));
    const entrada = h('input', { type: 'file', id: 'imp-arq', accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation', multiple: true, class: 'oculto', onchange: function (e) { receberArquivos(e.target.files); e.target.value = ''; } });
    const semPermImp = !ehUsuarioAprovado();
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
    if (!ehUsuarioAprovado()) { aviso('Sua conta não tem permissão para isso. Entre ou peça aprovação ao coordenador.', 'erro'); abrirModalConta(); return; }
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
    if (!ehCoordenador()) {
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
      { k: 'paroquia', nome: 'Paróquia' },
      { k: 'slides', nome: 'Slides' },
      { k: 'roteiro', nome: 'Roteiro' }
    ];
    SUB_ABAS.push({ k: 'salas', nome: 'Telão e Salas' });
    if (ehAdmin()) SUB_ABAS.push({ k: 'usuarios', nome: 'Usuários', badge: pendCount });
    SUB_ABAS.push({ k: 'sistema', nome: 'Backup e Sistema' });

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
            h('label', { class: 'campo', for: 'aj-pq-site' }, h('span', null, 'Link oficial do site (usado no Guia de Bolso e nos links)'),
              h('input', { id: 'aj-pq-site', type: 'text', value: pq.site || '', placeholder: 'https://...', oninput: function (e) { pq.site = e.target.value; grava(); } })),
            h('label', { class: 'campo', for: 'aj-pq-tema' }, h('span', null, 'Tema visual padrão'),
              h('select', { id: 'aj-pq-tema', onchange: function (e) {
                pq.temaPadrao = e.target.value;
                try { localStorage.removeItem(CHAVE + 'tema'); } catch (errLs) {}
                grava();
                setTimeout(function () { aplicarTema(); desenharAbas(); }, 80);
              } },
                h('option', { value: 'light', selected: (pq.temaPadrao || 'light') === 'light' }, 'Modo Claro (padrão)'),
                h('option', { value: 'dark', selected: pq.temaPadrao === 'dark' }, 'Modo Escuro'),
                h('option', { value: 'auto', selected: pq.temaPadrao === 'auto' }, 'Automático (seguir dispositivo)'))))));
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
          h('p', { class: 'apagado' }, 'Aprove novos músicos e defina o papel de cada conta: Músico (monta as próprias missas e transmite), Coordenador (também muda o Banco e os Ajustes) ou Administrador (também aprova contas e pode assumir telões em uso).'));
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
                  h('span', { class: 'badge-papel ' + (pend ? 'pendente' : (u.papel || 'musico')) }, pend ? 'Pendente' : ({ admin: 'Administrador', coordenador: 'Coordenador' }[u.papel] || 'Músico'))),
                h('small', null, u.email || u.uid),
                pend ? null : elGruposDoUsuario(u)),
              h('div', { class: 'user-row-ctrl' },
                pend ? h('button', { class: 'bt mini primario', type: 'button', onclick: async function () {
                  try { await Dados.atualizarUsuario(u.uid, { papel: 'musico', ativo: true }); aviso('Usuário aprovado como Músico!'); }
                  catch (err) { aviso(mensagemErro(err), 'erro'); }
                } }, 'Aprovar') : selPapel,
                !ehVoce && !pend ? h('button', { class: 'bt mini quieto ' + (u.ativo ? 'perigo' : ''), type: 'button', onclick: async function () {
                  try { await Dados.atualizarUsuario(u.uid, { ativo: !u.ativo, papel: u.ativo ? 'pendente' : (u.papel === 'pendente' ? 'musico' : (u.papel || 'musico')) }); aviso(u.ativo ? 'Acesso suspenso.' : 'Acesso reativado.'); }
                  catch (err) { aviso(mensagemErro(err), 'erro'); }
                } }, u.ativo ? 'Desativar' : 'Reativar') : null)));
          });
          blocoU.appendChild(boxU);
        }
        painel.appendChild(blocoU);
        const abertas = Array.from(Dados.itens.values()).filter(function (it) { return !it.oficial; }).length, fechadas = Dados.itens.size - abertas;
        painel.appendChild(h('div', { class: 'bloco', id: 'aj-quem' }, h('h2', null, 'Quem pode mudar o quê'),
          h('dl', { class: 'quem-lista' },
            h('dt', null, 'Banco de músicas'), h('dd', null,
              abertas ? 'Só a coordenação muda ' + plural(fechadas, 'item', 'itens') + '. ' + (abertas === 1 ? 'Um está aberto' : abertas + ' estão abertos') + ' a todos os músicos aprovados. ' : 'Hoje, tudo o que está no Banco só a coordenação muda. ',
              'O que a coordenação guarda já nasce fechado; o que um músico guarda nasce aberto. ',
              h('button', { class: 'bt mini', type: 'button', id: 'aj-quem-escolher', onclick: async function () { await irPara('banco'); abrirOrganizar(abertas ? 'abertas' : 'todas'); } }, 'Escolher música por música')),
            h('dt', null, 'Missas'), h('dd', null, 'Só quem montou e a coordenação. Os outros podem ver, usar no Modo Palco e duplicar. Um grupo pode abrir as suas missas a todos os seus músicos: Escala → Grupos → Editar.'),
            h('dt', null, 'Escala e Grupos'), h('dd', null, 'Músicos aprovados veem a escala publicada e os grupos. Só a coordenação muda. Quem não tem conta não vê.'),
            h('dt', null, 'Ajustes e Lixeira'), h('dd', null, 'Só Coordenadores e Administradores.'),
            h('dt', null, 'Contas e papéis'), h('dd', null, 'Só Administradores.'),
            h('dt', null, 'Transmitir para o telão'), h('dd', null, 'Qualquer músico aprovado, uma pessoa por vez em cada sala.'))));
      } else if (S.ajustesAba === 'sistema') {
        const nLixo = Dados.lixeiraItens.size + Dados.lixeiraMissas.size;
        const entrada = h('input', { type: 'file', id: 'aj-arq', accept: '.json,application/json', class: 'oculto', onchange: function (e) { const f = e.target.files[0]; e.target.value = ''; if (f) restaurarCopia(f); } });

        const copiaEm = Number(lerLocal('copiaEm', 0)) || 0, diasCopia = copiaEm ? Math.floor((Date.now() - copiaEm) / 86400000) : -1;
        painel.appendChild(h('div', { class: 'bloco' }, h('h2', null, 'Cópia de segurança e manutenção'),
          h('p', { class: 'apagado' }, plural(Dados.itens.size, 'item', 'itens') + ' no banco · ' + plural(Dados.missas.size, 'missa', 'missas') + (Dados.todasMissas ? ' no total' : ' desde ' + dataBR(corteMissas())) + ' · Firebase: ' + ((obterCredenciaisFirebase() || {}).projectId || '')),
          h('p', { id: 'aj-copia-em', class: diasCopia < 0 || diasCopia > 30 ? 'copia-velha' : 'apagado' }, copiaEm
            ? 'Última cópia baixada neste aparelho: ' + new Date(copiaEm).toLocaleDateString('pt-BR') + (diasCopia ? ' (há ' + plural(diasCopia, 'dia', 'dias') + ')' : ' (hoje)') + (diasCopia > 30 ? '. Vale baixar outra.' : '.')
            : 'Nenhuma cópia foi baixada neste aparelho ainda.'),
          h('div', { class: 'linha-botoes' },
            h('button', { class: 'bt primario', type: 'button', onclick: baixarCopia }, 'Baixar cópia do banco (.json)'),
            h('label', { class: 'bt', for: 'aj-arq', tabindex: '0', role: 'button', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); entrada.click(); } } }, 'Restaurar cópia'), entrada,
            h('button', { class: 'bt', type: 'button', onclick: abrirLixeira }, 'Lixeira' + (nLixo ? ' (' + nLixo + ')' : '')),
            h('button', { class: 'bt', type: 'button', title: 'Procura músicas com título ou letra muito parecidos no banco', onclick: abrirDetectorDuplicadas }, 'Verificar duplicadas')),
          missasComPin().length ? h('div', { class: 'faixa-migracao', id: 'aj-pin' },
            h('div', null, h('strong', null, 'Sobra de versão antiga: '), plural(missasComPin().length, 'missa ainda guarda', 'missas ainda guardam') + ' o código do PIN que o app não usa mais. Visitantes conseguem ler esse código.'),
            h('button', { class: 'bt mini primario', type: 'button', id: 'aj-pin-limpar', onclick: async function (e) { e.currentTarget.disabled = true; await limparPinsAntigos(); } }, 'Apagar agora')) : null));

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
            h('small', null, nomeDaParte(it.parte) + ' · ' + plural(nSld, 'slide', 'slides') + (temCif ? (' · ♪ cifra' + (tom ? ' (' + tom + ')' : '')) : ' · sem cifra'))),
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
              } }, aberto ? 'Ocultar conteúdo' : 'Comparar'),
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


  async function baixarCopia() {
    if (!(await Dados.carregarAntigas(true))) { aviso('Sem conexão para juntar as missas antigas. A cópia sairia incompleta: tente de novo com internet.', 'erro'); return; }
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
    const copia = { app: 'slides-da-missa', versao: 1, feitaEm: new Date().toISOString(), itens: Array.from(Dados.itens.values()), missas: Array.from(Dados.missas.values()), config: Dados.config, imagens: imagens, grupos: Array.from(Dados.grupos.values()), escala: Array.from(Dados.escala.values()) };
    if (entregarArquivo('banco-slides-da-missa-' + hojeISO() + '.json', JSON.stringify(copia))) { gravarLocal('copiaEm', Date.now()); aviso('Cópia baixada. Guarde o arquivo fora deste aparelho.'); if (S.aba === 'ajustes') mostrarAba(); }
  }
  /** Grupos e escala de um arquivo: acrescenta o que falta e nunca troca o que já está no app. Grupo com o mesmo nome é o mesmo grupo. */
  async function restaurarEscala(c) {
    const r = { grupos: 0, missas: 0 }, de = {}, ok = /^[A-Za-z0-9_-]+$/, porNome = {};
    Dados.grupos.forEach(function (g) { porNome[C.normalizar(g.nome)] = g; });
    for (const g of (c.grupos || [])) {
      if (!g || !g.nome || !ok.test(g.id || '')) continue;
      const ja = Dados.grupos.get(g.id) || porNome[C.normalizar(g.nome)];
      if (ja) {
        de[g.id] = ja.id;
        if (!ja.fone && g.fone) await Dados.salvarGrupo(Object.assign({}, ja, { fone: ESC.arrumarFone(g.fone) }));
      } else { await Dados.salvarGrupo(g); r.grupos++; }
    }
    const troca = function (id) { return de[id] || id || ''; };
    for (const x of (c.escala || [])) {
      if (!x || !Array.isArray(x.linhas) || !/^(padrao|\d{4}-\d{2})$/.test(x.id || '')) continue;
      const novas = x.linhas.map(function (l) { const n = Object.assign({}, l, { grupo: troca(l.grupo) }); if (l.por) n.por = l.por.map(troca); return n; }), ja = Dados.escala.get(x.id);
      if (!ja) { await Dados.salvarEscala(x.id, Object.assign({}, x, { linhas: novas, atualizado: 0 })); if (x.id !== 'padrao') r.missas += novas.length; continue; }
      if (x.id === 'padrao') {
        const l = JSON.parse(JSON.stringify(LIN(ja)));
        novas.forEach(function (n) {
          const a = l.find(function (y) { return y.dia === n.dia && y.hora === n.hora; });
          if (!a) l.push(n);
          else if (n.por && !a.grupo) a.por = n.por.map(function (g, i) { return (a.por && a.por[i]) || g; });
          else if (n.grupo && !a.grupo && !(a.por || []).some(Boolean)) { delete a.por; a.grupo = n.grupo; }
        });
        if (JSON.stringify(l) !== JSON.stringify(LIN(ja))) await Dados.salvarEscala('padrao', Object.assign({}, ja, { linhas: l, frase: ja.frase || x.frase || '' }));
      } else {
        const f = ESC.completar(linhasDoMes(x.id), novas);
        if (f.postas || f.preenchidas) { await Dados.salvarEscala(x.id, Object.assign({}, ja, { linhas: f.linhas })); r.missas += f.postas + f.preenchidas; }
      }
      const g = await Dados.fb.doc('escala/' + x.id).get(); if (g.exists) Dados.escala.set(x.id, Object.assign({ id: x.id }, g.data()));
    }
    return r;
  }
  async function restaurarCopia(arq) {
    let c;
    try { c = JSON.parse(await arq.text()); } catch (e) { aviso('Este arquivo não é uma cópia do banco.', 'erro'); return; }
    // a cópia automática feita até a v1.4 guardava tudo dentro de "dados"
    if (c && c.dados && Array.isArray(c.dados.itens)) {
      const d = c.dados, im = {}; (d.imagens || []).forEach(function (x) { if (x && x.id) im[x.id] = x; });
      c = { app: c.app, itens: d.itens, missas: d.missas || [], imagens: im, config: (d.config || [])[0] || null };
    }
    if (!c || c.app !== 'slides-da-missa' || !Array.isArray(c.itens)) { aviso('Este arquivo não é uma cópia do banco.', 'erro'); return; }
    if (!c.itens.length && !(c.missas || []).length && ((c.grupos || []).length || (c.escala || []).length)) {     // arquivo só da escala
      const meses = (c.escala || []).filter(function (x) { return x && /^\d{4}-\d{2}$/.test(x.id || ''); }).map(function (x) { return ESC.tituloMes(x.id); });
      if (!(await confirmar('Trazer grupos e escala', 'O arquivo tem ' + plural((c.grupos || []).length, 'grupo', 'grupos') + ((c.escala || []).some(function (x) { return x && x.id === 'padrao'; }) ? ', a escala fixa' : '') + (meses.length ? ' e a escala de ' + meses.join(', ') : '') + '. O que já existe no app não muda: só entra o que falta.', 'Trazer'))) return;
      try { const r = await restaurarEscala(c); aviso(r.grupos || r.missas ? plural(r.grupos, 'grupo criado', 'grupos criados') + ' e ' + plural(r.missas, 'missa na escala', 'missas na escala') + '. Confira na aba Escala.' : 'Nada faltava: o app já tinha tudo deste arquivo.'); }
      catch (e) { aviso(e && e.code === 'permission-denied' ? TXT_SEM_REGRAS : mensagemErro(e), 'erro'); }
      mostrarAba(); return;
    }
    const novos = c.itens.filter(function (it) { return it && it.id && !it.apagado && (typeof it.texto === 'string' || typeof it.cifra === 'string') && !Dados.itens.has(it.id); });
    if (!(await confirmar('Restaurar cópia', 'A cópia tem ' + plural(c.itens.length, 'item', 'itens') + '; ' + plural(novos.length, 'ainda não está', 'ainda não estão') + ' no banco e ' + (novos.length === 1 ? 'será acrescentado' : 'serão acrescentados') + '. Nada do que já existe é apagado.', 'Restaurar'))) return;
    let n = 0;
    try {
      if (!(await Dados.carregarAntigas(true))) throw erroCod('rede');       // sem isto, uma missa antiga pareceria nova
      const imgs = c.imagens || {};
      for (const id of Object.keys(imgs)) { if (imgs[id] && imgs[id].b64 && /^[A-Za-z0-9_-]+$/.test(id)) { const ja = await Dados.imagem(id); if (!ja) { Dados._img.delete(id); await Dados.salvarImagem(id, { ext: imgs[id].ext === 'png' ? 'png' : 'jpeg', b64: String(imgs[id].b64) }); } } }
      for (const it of novos) {
        if (!/^[A-Za-z0-9_-]+$/.test(it.id)) continue;
        await Dados.salvarItem({ id: it.id, titulo: String(it.titulo || 'Sem nome'), parte: String(it.parte || 'outro'), texto: String(it.texto || ''), cifra: String(it.cifra || ''), completo: String(it.completo || ''), tom: String(it.tom || ''), obs: String(it.obs || ''), link: String(it.link || ''), tempos: normalizarTempos(it.tempos), qualquerTempo: !!it.qualquerTempo, oficial: it.oficial == null ? undefined : !!it.oficial, criado: it.criado || Date.now() });
        n++;
      }
      for (const m of (c.missas || [])) {
        if (!m || !m.id || m.apagado || !/^[A-Za-z0-9_-]+$/.test(m.id) || Dados.missas.has(m.id)) continue;
        await Dados.salvarMissa(m);
      }
      if (c.config && !Dados.config) await Dados.salvarConfig(c.config);
      await restaurarEscala(c);
      aviso(plural(n, 'item restaurado', 'itens restaurados') + '.');
    } catch (e) { aviso(mensagemErro(e) + ' ' + n + ' itens foram restaurados.', 'erro'); }
    mostrarAba();
  }

  /* ───────────── aba: Como usar (tour, dúvidas e Guia de Bolso) ───────────── */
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
      h('p', { class: 'bv-intro' }, 'Aqui o ministério de música monta a missa, toca com a cifra na tela e controla o telão. No computador, no tablet ou no celular.'),
      h('div', { class: 'bv-destaques' },
        h('div', { class: 'bv-item' },
          h('strong', null, 'Escolha a data e pronto'),
          h('span', null, 'Celebração, cor, Glória, Creio e Salmo do dia entram sozinhos. Sábado à noite já usa o domingo.')),
        h('div', { class: 'bv-item' },
          h('strong', null, 'Cifra no seu tom'),
          h('span', null, 'Muda o tom com um toque, e cada músico põe o próprio capotraste.')),
        h('div', { class: 'bv-item' },
          h('strong', null, 'Modo Palco'),
          h('span', null, 'Você passa os slides e a cifra de toda a banda acompanha.')),
        h('div', { class: 'bv-item' },
          h('strong', null, 'Escala do mês'),
          h('span', null, 'Com a conta aprovada, você vê quando o seu grupo toca e monta a missa a partir dali.'))),
      h('div', { class: 'bv-acoes' },
        h('button', { class: 'bt primario bv-bt-main', type: 'button', 'data-foco': true, onclick: function () {
          marcarBoasVindasVisto();
          fecharJanela();
          setTimeout(iniciarTourGuiado, 60);
        } }, 'Fazer o tour (2 min)'),
        h('div', { class: 'bv-acoes-sec' },
          h('button', { class: 'bt quieto', type: 'button', onclick: fecharESalvar }, 'Ir direto ao app'))),
      h('p', { class: 'bv-rodape' }, 'O tour e as dúvidas ficam sempre na aba ' + (ehMob ? 'Ajuda, no rodapé.' : 'Como usar.')));

    abrirJanela('Bem-vindo(a)!', box, {
      aoFechar: marcarBoasVindasVisto
    });
    return true;
  }

  function iniciarTourGuiado() {
    marcarBoasVindasVisto();
    if (cadernoAtivo) cadernoAtivo.fechar(true);
    if (tourAtivo) tourAtivo.fechar();
    if (palcoAtivo) palcoAtivo.fechar(true);
    if (remotoAtivo) remotoAtivo.fechar(true);
    fecharJanela(true);

    const ehMob = document.body.classList.contains('modo-mobile');
    let abriuPalcoNoTour = false;

    const passosTour = [
      {
        aba: 'montar', sel: '.cab-missa', secao: 'Montar missa',
        titulo: '1. Escreva o horário e escolha a data',
        texto: 'O app descobre a celebração e preenche o título, o tempo, a cor, o Glória, o Creio e o Salmo do dia.',
        itens: ['Se você digitou um título, ele não mexe: só oferece o botão "Ajustar".', 'A missa se salva sozinha.']
      },
      {
        aba: 'montar', sel: '#guia-lit-box', secao: 'Montar missa',
        titulo: '2. Confira a celebração',
        texto: 'Aqui aparecem o dia, a cor e se tem Glória, Creio e Aleluia. O Guia de Liturgia abre daqui.',
        itens: ['Sábado à noite já usa a liturgia de domingo, inclusive o Salmo. O botão ao lado troca.', 'O refrão do Salmo vai ao telão. As estrofes ficam só para o músico.']
      },
      {
        aba: 'montar', sel: '#roteiro', secao: 'Montar missa',
        titulo: '3. Escolha os cantos',
        texto: 'Toque em "Escolher…" em cada parte. Use − e + para mudar o tom e ♪ para ver a cifra.',
        itens: ['A caixinha à esquerda desliga a parte nesta missa.', 'O + à direita põe uma música ou oração a mais naquele lugar.']
      },
      {
        aba: 'montar', sel: '.montar-destaque', secao: 'Montar missa',
        titulo: '4. Peça ajuda ao app',
        texto: '"Montar automático" sugere cantos para as partes vazias. "Pronto para a missa?" mostra o que falta, com um botão para corrigir.',
        dica: 'Toque em "Pronto para a missa?" ao terminar e de novo quando chegar à igreja.'
      },
      {
        aba: 'montar', sel: '#bt-mais-montar', secao: 'Montar missa',
        titulo: '5. O resto está em "Mais"',
        texto: 'Compartilhar com a banda, baixar as cifras, copiar o resumo para o grupo, duplicar a missa e ver o seu repertório.'
      },
      {
        modo: 'palco', sel: '.palco-card-ar', secao: 'Modo Palco',
        titulo: '6. Passe os slides',
        texto: 'Este é o Modo Palco, a tela de tocar. Nada vai ao projetor até você transmitir, então pode testar à vontade.',
        itens: [
          '"Início" e "Refrão" voltam na música.',
          '"Próx. preto": o canto acabou antes? Pula o que sobrou e deixa o telão preto.',
          '"Espera" mostra o brasão. "Tela preta" apaga o telão sem perder o lugar.'
        ],
        dica: 'No teclado e no pedal: ← → passam os slides.'
      },
      {
        modo: 'palco', sel: '.palco-cifra', secao: 'Modo Palco',
        titulo: '7. A cifra acompanha o slide',
        texto: 'O trecho que está no telão fica aceso aqui. Nas orações também: a resposta do povo e a fala do padre acendem na hora.',
        itens: ['"A−" e "A+" mudam a letra e "Só cifra" usa a tela inteira.', 'O Capo muda só no seu aparelho.', 'O padre rezou outra Oração Eucarística? Toque no número dela, acima do texto.']
      },
      {
        modo: 'palco', sel: '.palco-ctrl', secao: 'Modo Palco',
        titulo: '8. Telão e banda',
        texto: 'Quem opera toca em "Transmitir Telão" e digita o código que aparece no projetor. O resto da banda toca em "Seguir ao vivo", mesmo sem cadastro.',
        itens: ['"Roteiro" pula para qualquer parte da missa.', 'Se a página fechar no meio da missa, abra de novo: o app oferece voltar ao mesmo slide.']
      },
      {
        modo: 'palco', sel: '#p-bt-mais', secao: 'Modo Palco',
        titulo: '9. "Mais" para o que se usa pouco',
        texto: 'Trocar a Oração Eucarística, canto extra, aviso no telão' + (ehMob ? ' e tela escura.' : ', HDMI, pedal e tela escura.'),
        dica: 'Ao terminar a missa, toque em "← Sair" para liberar o projetor. Com o telão ligado, o app confirma antes.'
      },
      ehUsuarioAprovado() ? {
        aba: 'escala', sel: '.esc-cab', secao: 'Escala',
        titulo: '10. Veja quando o seu grupo toca',
        texto: 'A aba Escala mostra o mês de todos os ministérios. As próximas missas do seu grupo aparecem no alto, com o botão "Montar missa", que já cria a missa com a data, o horário e a celebração.',
        itens: ehCoordenador() ? ['Em "Grupos", crie os ministérios e associe as pessoas.', 'Em "Escala fixa", diga quem é do 1º domingo, do 2º sábado… "Montar o mês" preenche o resto. "+ Missa avulsa" põe uma missa em qualquer dia.', 'Os músicos só veem depois que você toca em "Publicar".'] : ['"Imprimir / PDF" gera o cartaz do mês.', 'Não aparece nada no alto? Peça à coordenação para associar você ao seu grupo.']
      } : null,
      {
        aba: 'banco', sel: '.banco-top', secao: 'Banco',
        titulo: (ehUsuarioAprovado() ? '11' : '10') + '. As músicas ficam no Banco',
        texto: 'Letra dos slides, cifra e partes fixas. "Importar .pptx" traz os slides que você já tem.',
        itens: ehCoordenador() ? ['"Organizar" marca o tempo litúrgico de várias músicas, mostra as que estão sem cifra e define quem pode mudar cada uma.'] : ['Algumas músicas só a coordenação muda. Use nas missas, ou toque em "Duplicar" para ter a sua versão.'],
        dica: 'Ficou com dúvida? Abra a aba ' + (ehMob ? 'Ajuda' : 'Como usar') + ' e procure por uma palavra.'
      }
    ].filter(Boolean);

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
      if (p.dica) card.appendChild(h('div', { class: 'tour-dica' }, h('strong', null, 'Dica: '), p.dica));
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

  /* ── Guia de Bolso (frente e verso, para imprimir) ── */
  function resumoSalasTexto() { return salasTelao().slice(0, 3).map(function (s) { return '#telao/' + s.id; }).join(' · '); }

  function imprimirManualAtualizado(tituloDoc, classeWrap, conteudoEl, folha) {
    const area = $('#area-impressao'); if (!area) return;
    limpa(area);
    const corK = (S.missa && S.missa.cor) || 'verde';
    area.style.setProperty('--imp-cor', '#' + (C.COR_PRINT[corK] || C.COR_PRINT.verde));
    area.appendChild(h('div', { class: classeWrap }, conteudoEl));
    const titOrig = document.title;
    document.title = tituloDoc;
    const pag = folha ? h('style', { id: 'folha-impressao' }, '@media print { @page { size: ' + folha + ' portrait; margin: 0; } html, body { margin: 0 !important; padding: 0 !important; } }') : null;
    if (pag) document.head.appendChild(pag);
    const restaurar = function () {
      document.title = titOrig; if (pag) { pag.remove(); limpa(area); }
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

  function criarGuiaBolsoEl() {
    const pq = paroquia();
    const brasao = $('#brasao');
    const appNm = pq.appNome || PAROQUIA_PADRAO.appNome;
    const parNm = pq.nome || PAROQUIA_PADRAO.nome;
    const parSub = pq.subtitulo || '';
    const kb = function (t) { return h('kbd', { class: 'bolso-kbd' }, t); };
    const b = function (t) { return h('strong', null, t); };

    const faceFrente = h('section', { class: 'bolso-face' },
      h('header', { class: 'bolso-head' },
        brasao ? h('img', { class: 'bolso-brasao', src: brasao.src, alt: '' }) : null,
        h('div', { class: 'bolso-head-txt' },
          h('small', null, parNm + (parSub ? (' · ' + parSub) : '')),
          h('strong', null, appNm + ' · Guia de Bolso (' + APP_VERSAO + ')'),
          h('span', null, 'Site: ' + siteOficialCurto() + '   |   Salas: ' + resumoSalasTexto())),
        h('span', { class: 'bolso-pag' }, 'FRENTE')),

      h('div', { class: 'bolso-bloco bolso-destaque' },
        h('h5', null, '5 minutos antes da missa'),
        h('div', { class: 'bolso-check-grid' },
          h('span', null, '☐ Projetor no link da sala (#telao/matriz), em Tela cheia (F)'),
          h('span', null, '☐ Telão mostra "pronto p/ transmitir": anote o código de 4 dígitos'),
          h('span', null, '☐ Abra a sua missa e toque em "Pronto para a missa?"'),
          h('span', null, '☐ Modo Palco → Transmitir Telão → passe 2 slides ("Telão ✓")'),
          h('span', null, '☐ Deixe em Espera (W) até começar'),
          h('span', null, '☐ Ao terminar, toque em "← Sair" para liberar a sala'))),

      h('div', { class: 'bolso-cols' },
        h('div', { class: 'bolso-bloco' },
          h('h5', null, 'Telão sem fio (TV Box, outro PC, celular)'),
          h('ol', null,
            h('li', null, 'No projetor: abra ', b('#telao/matriz'), ' e aperte ', kb('F'), '.'),
            h('li', null, 'Cortou a borda? Mexa o mouse e ajuste ', b('Margem − / +'), '.'),
            h('li', null, 'No seu aparelho: ', b('Modo Palco → Transmitir Telão'), '.'),
            h('li', null, 'Escolha a sala e digite os ', b('4 dígitos'), '.'))),
        h('div', { class: 'bolso-bloco' },
          h('h5', null, 'Telão no cabo HDMI (sem internet)'),
          h('ol', null,
            h('li', null, 'Ligue o cabo no notebook e aperte ', kb('Win + P'), ' → ', b('Estender'), '.'),
            h('li', null, 'No Modo Palco: ', b('Mais → HDMI'), '.'),
            h('li', null, 'Arraste a janela preta para o projetor.'),
            h('li', null, 'Clique em ', b('Tela cheia'), '.')))),

      h('div', { class: 'bolso-bloco' },
        h('h5', null, 'Montar a missa'),
        h('div', { class: 'bolso-cols-txt' },
          h('ul', null,
            h('li', null, b('Horário e data: '), 'celebração, cor, Glória, Creio e Salmo entram sozinhos. ', b('Sábado à noite = domingo.')),
            h('li', null, b('Montar automático: '), 'sugere cantos só para as partes vazias.'),
            h('li', null, b('Salmo e Aclamação: '), 'já vêm do dia; escolha a melodia. As estrofes não vão ao telão.')),
          h('ul', null,
            h('li', null, b('+ em cada linha: '), 'põe uma música ou oração a mais naquele lugar.'),
            h('li', null, b('Mais: '), 'compartilhar com a banda, baixar cifras, copiar o resumo para o grupo, duplicar e ver o repertório.'),
            h('li', null, b('Escala: '), 'mostra quando o seu grupo toca. "Montar missa" já cria com data, horário e celebração. A coordenação põe missas de qualquer dia em "+ Missa avulsa".')))),

      h('div', { class: 'bolso-bloco' },
        h('h5', null, 'Teclas do Modo Palco'),
        elTabelaManual(['Tecla', 'O que faz'], [
          ['→  ·  Espaço  ·  Enter  ·  PageDown', 'Próximo slide (no celular, deslize o dedo na prévia)'],
          ['←  ·  Backspace  ·  PageUp', 'Slide anterior'],
          ['I  |  F  |  P', 'Início da música  |  Refrão  |  Pula para o próximo slide preto'],
          ['L  |  C  |  W  |  B', 'Roteiro  |  Só cifra  |  Espera (brasão)  |  Tela preta'],
          ['R  |  M', 'Rolagem automática da cifra  |  Pedal ou mouse no pé'],
          ['Ctrl + K  |  Esc', 'Busca rápida (fora do Modo Palco)  |  Sai do pedal ou do Modo Palco']
        ], true)));

    const faceVerso = h('section', { class: 'bolso-face' },
      h('header', { class: 'bolso-head bolso-head-slim' },
        h('div', { class: 'bolso-head-txt' },
          h('strong', null, 'Imprevistos, banda, liturgia e Banco'),
          h('span', null, 'Deixe plastificado na mesa de som, no notebook ou no pedestal')),
        h('span', { class: 'bolso-pag' }, 'VERSO')),

      h('div', { class: 'bolso-bloco bolso-sos' },
        h('h5', null, 'Aconteceu na missa'),
        elTabelaManual(['Situação', 'O que fazer'], [
          ['O padre rezou outra Oração Eucarística', 'Toque no número da oração, acima do texto. O telão fica preto até a próxima resposta.'],
          ['Tocou em Sair (ou Esc) sem querer', 'O app pergunta antes de apagar o telão: "Continuar na missa".'],
          ['O padre puxou um canto fora do roteiro', '"Mais" → "Canto extra", busque a música e projete sem sair do ar.'],
          ['O canto acabou antes do fim da letra', '"Próx. preto" (P).'],
          ['A letra da cifra está pequena', '"A+" aumenta sem cortar. "Só cifra" (C) dá a tela inteira.'],
          ['Repetir o refrão ou recomeçar o canto', '"Refrão" (F) ou "Início" (I).'],
          ['A página fechou ou o celular desligou', 'Abra o app de novo e toque em "Voltar para o slide".'],
          ['O Wi-Fi caiu ou oscilou', 'NÃO feche a página: o slide é reenviado quando voltar. Se demorar, use o cabo ("Mais" → "HDMI").'],
          ['A sala aparece ocupada', 'Feche o Modo Palco no outro aparelho, espere 60 segundos ou peça a um Administrador.'],
          ['O iPhone não deixa instalar', 'Abra o endereço no Safari (não dentro do WhatsApp) → Compartilhar → Tela de Início.']
        ], true)),

      h('div', { class: 'bolso-cols' },
        h('div', { class: 'bolso-bloco' },
          h('h5', null, 'Banda'),
          h('ul', null,
            h('li', null, b('Seguir ao vivo: '), 'sem cadastro, pelo link ', b('#missa/…/seguir'), '. A cifra muda junto com o telão.'),
            h('li', null, b('Só cifra: '), 'tecla ', kb('C'), ' usa a tela inteira. O ', b('Capo'), ' muda só no seu aparelho. No celular, ', b('•••'), ' tem ouvir e editar.'),
            h('li', null, b('Caderno: '), 'PDF, Word ou .html para o celular, com opção só letra.'))),
        h('div', { class: 'bolso-bloco' },
          h('h5', null, 'Liturgia'),
          elTabelaManual(['Tempo', 'Cor', 'Glória', 'Aleluia'], [
            ['Comum', 'Verde', 'Sim', 'Sim'],
            ['Advento', 'Roxo', 'Não', 'Sim'],
            ['Quaresma', 'Roxo', 'Não', 'Não*'],
            ['Natal / Páscoa', 'Branco', 'Sim', 'Sim']
          ]),
          h('p', { class: 'bolso-nota' }, '*Na Quaresma: "Louvor e glória a ti, Senhor, Cristo, Palavra de Deus!". Santo, Cordeiro, Glória e Salmo não mudam de letra.'))),

      h('div', { class: 'bolso-cols' },
        h('div', { class: 'bolso-bloco' },
          h('h5', null, 'Marcas no texto dos slides'),
          elTabelaManual(['Digite', 'Resultado'], [
            ['Linha vazia  |  _', 'Novo slide  |  Linha em branco no mesmo slide'],
            ['*linha  |  {trecho}', 'Negrito (refrão, povo)  |  Trecho colorido'],
            ['# título  |  > padre', 'Título no topo  |  Fala do padre (itálico)'],
            ['---', 'Slide preto (pausa)']
          ], true)),
        h('div', { class: 'bolso-bloco' },
          h('h5', null, 'Quem pode o quê'),
          h('ul', null,
            h('li', null, b('Visitante: '), 'vê tudo, baixa slides e cifras e segue ao vivo.'),
            h('li', null, b('Músico aprovado: '), 'vê a escala, monta missas, importa slides e transmite em sala livre.'),
            h('li', null, b('Coordenador: '), 'monta a escala e os grupos, muda qualquer música ou missa e os Ajustes.'),
            h('li', null, b('Administrador: '), 'aprova contas, associa pessoas aos grupos e pode assumir o telão.')))),

      h('footer', { class: 'bolso-foot' },
        h('span', null, parNm + (parSub ? (' · ' + parSub) : '')),
        h('span', null, 'Dúvidas? Abra a aba Como usar')));

    return h('div', { class: 'bolso-grid' }, faceFrente, faceVerso);
  }

  function abrirGuiaBolso() {
    abrirJanela('Guia de Bolso', h('div', { class: 'man-wrap' },
      h('div', { class: 'man-acoes' },
        h('button', { class: 'bt primario', type: 'button', 'data-foco': true, onclick: function () { imprimirManualAtualizado('Guia de Bolso - Slides da Missa', 'imp-bolso', criarGuiaBolsoEl()); } }, 'Imprimir ou salvar em PDF'),
        h('span', { class: 'apagado' }, 'Uma folha A4, frente e verso, para deixar na mesa de som ou no pedestal.')),
      h('div', { class: 'man-corpo' }, criarGuiaBolsoEl())), { extra: true });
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
      { titulo: 'A assembleia é o coro principal', texto: 'O ministério existe para servir o canto da Igreja reunida, não para fazer apresentação. Escolha tons confortáveis para a assembleia inteira e mantenha andamento estável, sem paradinhas que confundem o povo.' },
      { titulo: 'Respeite o silêncio e a voz do padre', texto: 'O silêncio sagrado (IGMR 45) faz parte da celebração. Não faça fundo musical dedilhado nas leituras, na homilia ou durante a Oração Eucarística, salvo pedido expresso do celebrante.' },
      { titulo: 'Voz sempre acima dos instrumentos', texto: 'Na liturgia, o texto cantado é oração. Na passagem de som, garanta vozes claras e compreensíveis acima de violão, teclado ou bateria — se o povo não entende a letra, o instrumento está alto demais.' },
      { titulo: 'Chegue cedo e teste antes do povo entrar', texto: 'Afine instrumentos, passe o som, revise os tons e conecte o Telão Remoto / Tela 2 antes do início do recolhimento. Evite testar microfone ou afinar com som aberto com a igreja já em oração.' },
      { titulo: 'Projeção limpa, fiel e sem atraso', texto: 'Mantenha os slides em fundo preto com letra branca e avance 1 a 2 segundos antes da frase seguinte. Use Tela Preta (B) durante leituras, homilia e silêncios, e Tela de Espera (W) antes/depois da Missa.' },
      { titulo: 'Participação ativa e reverente no altar', texto: 'Músico também é assembleia: escute as leituras e a homilia com atenção, evite conversas paralelas ou mexer no celular durante a Consagração e aproxime-se da Comunhão com recolhimento.' }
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

  function abrirGuiaLiturgia() { S.voltaDaLiturgia = S.aba === 'ajuda' ? 'ajuda' : 'montar'; irPara('liturgia').then(function () { window.scrollTo(0, 0); }); }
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
                  h('strong', null, bp.titulo)),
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
          h('button', { class: 'bt', type: 'button', onclick: function () { irPara(S.voltaDaLiturgia || 'montar'); } }, '‹ Voltar'),
          h('button', { class: 'bt primario', type: 'button', onclick: imprimirGuiaLiturgia }, 'Imprimir / Salvar PDF'))),
      filtrosEl,
      corpoEl);
  }

  function telaAjuda() {
    const FAQ_ITENS = [
      {
        a: 'montar', tags: 'salmo nao veio buscar internet fora do ar colar tentar de novo',
        p: 'O Salmo não veio ou apareceu "Não consegui buscar"',
        r: 'Pode ser falta de internet ou a fonte fora do ar. Toque em "Tentar de novo" no cartão da celebração. Se continuar, abra "Salmo do dia" → "Colar de outro lugar": copie a página da Liturgia Diária e cole. O app separa refrão, estrofes e aclamação, e bloqueia se o texto for de outro dia.'
      },
      {
        a: 'montar', tags: 'mais menu botao sumiu onde compartilhar duplicar baixar cifras ocultar fixas repertorio resumo roteiro copiar',
        p: 'Onde ficam Compartilhar, Duplicar, Baixar cifras e o resumo para o grupo?',
        r: 'Em Montar missa, no botão "Mais". Lá estão: Adicionar parte, Duplicar missa, Ocultar partes fixas, Compartilhar, Baixar cifras e Copiar resumo da missa. As mais tocadas e as esquecidas ficam no Banco.\n• "Copiar resumo da missa" serve para o padre, para a equipe e para o ensaio: traz os cantos, os tons, as observações e os links.\n• O Guia de Liturgia não tem mais aba própria: abra pelo cartão da celebração, em Montar missa, ou pelo botão no alto de Como usar.'
      },
      {
        a: 'palco', tags: 'trocar oracao eucaristica na hora padre outra ii iii iv v missa',
        p: 'O padre começou outra Oração Eucarística. E agora?',
        r: 'No Modo Palco, toque no número da oração que aparece acima do texto (ou em "Mais" → "Trocar a Oração Eucarística"). Os slides e o texto mudam na hora, sem encerrar a transmissão, e quem está seguindo ao vivo recebe a troca.\n• Se a oração já tinha começado, o telão fica preto até você passar para a próxima resposta. Tocou errado? Toque na anterior e o slide volta.\n• A missa que você montou não é alterada.'
      },
      {
        a: 'palco', tags: 'fechou pagina bateria celular reiniciou voltar de onde parou retomar slide',
        p: 'A página fechou (ou o celular desligou) no meio da missa',
        r: 'Abra o app de novo. Ele pergunta "Voltar de onde você parou?" e volta ao mesmo slide, com a oração trocada e os cantos extras. Se você estava transmitindo, o telão volta a receber os slides; se estava seguindo, volta a seguir. A pergunta vale por 3 horas e não aparece se você saiu por "Sair".'
      },
      {
        a: 'palco', tags: 'emergencia canto extra fora do roteiro padre puxou musica',
        p: 'O padre puxou um canto fora do roteiro',
        r: 'No Modo Palco, toque em "Mais" → "Canto extra" (ou em "Roteiro" → "+ Canto extra"), digite o nome da música e toque em Projetar. Os slides e a cifra entram na hora, com slide preto antes e depois, e a sequência da missa continua.'
      },
      {
        a: 'palco', tags: 'banda seguir ao vivo so cifra capo capotraste tom individual',
        p: 'Como o resto da banda acompanha, cada um com o seu capotraste?',
        r: 'Cada músico abre a missa no próprio aparelho → Modo Palco → "Seguir ao vivo" e, se quiser, "Só cifra" (tecla C) para usar a tela inteira. O Capo, no topo da cifra, muda os acordes só naquele aparelho.\n• No celular e no tablet, 2 colunas (com a tela larga ou deitada), ouvir, editar e voltar ao topo ficam no botão "•••", ao lado de Rolar. A velocidade da rolagem aparece quando ela está ligada.'
      },
      {
        a: 'palco', tags: 'pedal mouse pe passar slide tocando violao sozinho',
        p: 'Toco sozinho. Como passar os slides com o pé?',
        r: 'Pedal Bluetooth ou USB que envia setas funciona direto, sem ligar nada. Para usar um mouse no pé, no computador, abra o Modo Palco → "Mais" → "Pedal ou mouse no pé" (tecla M): clique esquerdo avança, direito volta e o do meio apaga o telão. Esc sai.\n• Em cifra longa, ele rola a cifra antes de mudar de música.'
      },
      {
        a: 'escala', tags: 'escala mes quando toco meu grupo proxima missa ministerio ver so as minhas montar missa',
        p: 'Onde vejo quando o meu grupo toca?',
        r: 'Na aba Escala. As próximas missas do seu grupo ficam no alto, junto com o dia que é sempre seu (ex.: 1º domingo do mês, 19h).\n• "Montar missa" já cria a missa com a data, o horário, o grupo e a celebração do dia. Se alguém do grupo já montou, o botão vira "Abrir missa".\n• "Só as minhas" esconde as dos outros grupos.\n• Não aparece nada no alto? Peça a um Administrador para associar a sua conta ao grupo.\nA escala e os telefones só aparecem para contas aprovadas.'
      },
      {
        a: 'escala', tags: 'troca trocar nao posso faltar agenda calendario celular link escala sem conta padre secretaria',
        p: 'Não posso tocar no dia. E como ponho a escala na agenda?',
        r: 'Na aba Escala, na missa do seu grupo, toque em "Não posso" e escreva o motivo. A coordenação vê o pedido na própria escala e escolhe outro grupo.\n• "Pôr na agenda" baixa as próximas missas do seu grupo para o calendário do celular.\n• Para quem não tem conta, a coordenação liga um link só de leitura em Escala → "Mais" → "Link para quem não tem conta". Os telefones não aparecem.'
      },
      {
        a: 'telao', tags: 'hdmi sem fio diferenca projetor cabo internet tela 2 transmitir',
        p: 'Projetor no cabo (HDMI) ou sem fio: qual usar?',
        r: '• No cabo, ligado neste notebook: aperte Win + P → Estender. No Modo Palco, "Mais" → "HDMI". Arraste a janela limpa para o projetor e clique em Tela cheia. Não usa internet.\n• Sem fio, com o projetor em outro computador, TV Box ou celular: naquele aparelho, abra o link da sala (#telao/matriz). No seu, toque em "Transmitir Telão".'
      },
      {
        a: 'telao', tags: 'abrir telao tv box celular link errado mateiz sala seletor',
        p: 'Como abrir o telão na TV Box, em outro computador ou celular?',
        r: 'Abra o link da sala (ex.: #telao/matriz) ou toque em "Telão" no topo do app e escolha a sala. Deixe em Tela cheia (F): a barra some sozinha e a tela não descansa. Se o nome da sala estiver errado, o app mostra a lista das salas certas.'
      },
      {
        a: 'telao', tags: 'livre pin codigo 4 digitos nao conecta celular detectar transmitir',
        p: 'O telão está aberto, mas aparece "Livre" ou pede um código',
        r: 'Confira se o telão mostra "pronto p/ transmitir" (se mostrar "sem sinal", é o Wi-Fi daquele aparelho) e se os dois estão na mesma sala. O código de 4 dígitos fica abaixo do brasão, na tela do projetor. Coordenadores e Admins também veem "Transmitir sem código".'
      },
      {
        a: 'telao', tags: 'cortando borda margem overscan tv box projetor texto cortado',
        p: 'A TV ou o projetor está cortando as bordas do slide',
        r: 'No aparelho do telão, mova o mouse (ou toque na tela) para aparecer a barra e clique em "Margem −" até caber. O ajuste fica salvo naquele aparelho.'
      },
      {
        a: 'telao', tags: 'wifi internet caiu offline sem sinal reconectar missa',
        p: 'O Wi-Fi caiu no meio da missa',
        r: 'Não feche a página. As cifras, o Modo Palco e a janela HDMI continuam funcionando. No telão sem fio, assim que o Wi-Fi voltar, o slide atual é enviado sozinho.'
      },
      {
        a: 'banco', tags: 'cifra colar cifraclub sem cifra limpar pagina',
        p: 'Como completar a cifra de uma música?',
        r: 'No Banco, "Organizar" → "Sem cifra". "Abrir página" leva à cifra já encontrada: copie, volte e toque em "Colar cifra". O app tira cabeçalho e tablatura e descobre o tom sozinho.'
      },
      {
        a: 'conta', tags: 'conta aprovacao pendente editar travado missa outro',
        p: 'Minha conta está "Aguardando aprovação" ou não consigo editar',
        r: '• Conta nova: um Administrador aprova uma vez, em Ajustes → Usuários.\n• Missa de outro músico: toque em "Duplicar para mim" para ter a sua versão. Se for do seu grupo, a coordenação pode liberar para todos dele em Escala → Grupos.\n• Música que "só a coordenação muda": use nas missas à vontade, ou toque em "Duplicar" para ter a sua versão.'
      },
      {
        a: 'conta', tags: 'copia seguranca backup restaurar apagou lixeira perdeu baixar json',
        p: 'Apagaram uma música ou uma missa. E a cópia de segurança?',
        r: 'O que foi apagado fica na Lixeira: a coordenação restaura em Ajustes → Backup e Sistema.\nNo mesmo lugar, "Baixar cópia do banco" guarda tudo em um arquivo, com os grupos e a escala. Como ele leva telefones, não publique. Baixe uma por mês e deixe fora do celular ou do computador da missa. "Restaurar cópia" só acrescenta o que falta, sem apagar nada, e aceita também o arquivo da cópia automática do GitHub.'
      },
      {
        a: 'conta', tags: 'atualizacao versao antiga cache ctrl shift r celular nao atualizou',
        p: 'Saiu versão nova e o meu aparelho mostra a antiga',
        r: 'Confira a versão ao lado do título ("' + APP_VERSAO + '"). No computador, aperte Ctrl + Shift + R. No celular, feche o app por completo e abra de novo (se preciso, duas vezes).'
      }
    ];

    let faqBusca = '', faqAss = 'todas';
    const faqLista = h('div', { class: 'faq-lista' });
    const desenharFaq = function () {
      limpa(faqLista);
      const q = C.normalizar(faqBusca);
      const filtrados = FAQ_ITENS.filter(function (it) {
        if (!q) return faqAss === 'todas' || it.a === faqAss;
        return C.normalizar(it.p + ' ' + it.r + ' ' + it.tags).indexOf(q) >= 0;
      });
      if (!filtrados.length) {
        faqLista.appendChild(h('p', { class: 'vazio' }, 'Nenhuma dúvida encontrada para "' + faqBusca + '". Tente outra palavra (ex.: HDMI, telão, capo, salmo, Wi-Fi).'));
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

    const faqFiltros = h('div', { class: 'faq-filtros', role: 'group', 'aria-label': 'Assunto' }, [['todas', 'Todas'], ['montar', 'Montar a missa'], ['palco', 'Modo Palco'], ['telao', 'Telão'], ['escala', 'Escala e grupos'], ['banco', 'Banco'], ['conta', 'Conta e equipe']].map(function (x) {
      return h('button', { class: 'bt mini' + (x[0] === faqAss ? ' ativo' : ''), type: 'button', 'aria-pressed': x[0] === faqAss ? 'true' : 'false', onclick: function (e) {
        faqAss = x[0];
        faqFiltros.querySelectorAll('button').forEach(function (b) { const on = b === e.currentTarget; b.classList.toggle('ativo', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        desenharFaq();
      } }, x[1]);
    }));
    const faqSearchBar = h('div', { class: 'help-search-strip' },
      h('span', { class: 'help-search-ico' }, icone('busca')),
      h('input', { type: 'search', class: 'faq-busca', 'aria-label': 'Buscar dúvida rápida', placeholder: 'Buscar (ex.: salmo, HDMI, capo)', oninput: function (e) { faqBusca = e.target.value; desenharFaq(); } }));

    return h('section', { class: 'ajuda-tela' },
      h('div', { class: 'help-hero' },
        h('div', { class: 'help-hero-txt' },
          h('h2', null, 'Aprenda o app em 2 minutos'),
          h('p', { class: 'apagado' }, 'O tour mostra os botões na própria tela. Para a missa, leve o Guia de Bolso impresso.')),
        h('div', { class: 'help-hero-acoes' },
          h('button', { class: 'bt primario', id: 'bt-tour', type: 'button', onclick: iniciarTourGuiado }, 'Fazer o tour'),
          h('button', { class: 'bt', id: 'bt-bolso', type: 'button', onclick: abrirGuiaBolso }, 'Guia de Bolso'))),
      h('h3', { class: 'help-sec-tit' }, 'Dúvidas'),
      faqSearchBar,
      faqFiltros,
      faqLista,
      h('details', { class: 'faq-item guia-colinha' }, h('summary', null, 'Marcas no texto dos slides'),
        h('div', { class: 'faq-resp' }, h('p', null, 'Os botões do editor colocam essas marcas sozinhos. Se quiser digitar:')),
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

  /* ───────────── aba: Escala (escala do mês e grupos de música) ───────────── */
  const ESC = (typeof EscalaMissa !== 'undefined') ? EscalaMissa : null;
  const LIN = function (d) { return (d && Array.isArray(d.linhas)) ? d.linhas : []; };
  /** as missas de um mês: só as datas dele (a v1.6.0 guardava alguns dias do mês vizinho) */
  function linhasDoMes(mes) { return LIN(Dados.escala.get(mes)).filter(function (l) { return l && String(l.data || '').slice(0, 7) === mes; }); }
  function gruposEmOrdem() { return Array.from(Dados.grupos.values()).sort(function (a, b) { return compara(a.nome || '', b.nome || ''); }); }
  function souDoGrupo(gid) { const g = gid && Dados.grupos.get(gid); return !!(g && Dados.usuario && g.membros && g.membros[Dados.usuario.uid]); }
  function gruposDaPessoa(uid) { return gruposEmOrdem().filter(function (g) { return g.membros && g.membros[uid]; }); }
  function nomeNaEscala(l) { const g = l.grupo && Dados.grupos.get(l.grupo); return g ? g.nome : (l.nome || ''); }
  function minhaLinha(l) { return souDoGrupo(l.grupo); }
  /** solenidade em dia de semana: o nome entra como etiqueta, e as maiores vão em destaque no cartaz */
  function festaDoDia(isoDia) {
    if (/-12-24$/.test(isoDia)) return { nome: 'Véspera de Natal', destaque: false };
    const c = LIT && LIT.celebracao(isoDia); if (!c || !(c.solene || c.preceito) || (ESC.diaDaSemana(isoDia) === 0 && !c.preceito)) return null;
    return { nome: c.titulo.slice(0, 48), destaque: !!c.preceito || /^(ceia|paixao|vigilia-pascal)$/.test(c.chave) };
  }
  function elFones(fone, sep) { const r = []; String(fone || '').split(/\s*\/\s*/).filter(Boolean).forEach(function (f, i) { if (i) r.push(sep || ' / '); r.push(h('a', { class: 'esc-fone', href: 'tel:' + f.replace(/[^\d+]/g, '') }, f)); }); return r; }
  /** telefone no fim de semana, em dia de festa e quando não é quem toca sempre naquele dia */
  function mostraFone(l) { const g = l.grupo && Dados.grupos.get(l.grupo); return !!(g && g.fone) && (ESC.fimDeSemana(l.data) || !!l.festa || !!l.etiqueta || ESC.grupoFixo(escalaFixa(), l.data, l.hora) !== l.grupo); }
  function linhasPublicadas() { const r = []; Dados.escala.forEach(function (d, k) { if (k !== 'padrao' && (d.publicada || ehCoordenador())) linhasDoMes(k).forEach(function (l) { r.push(l); }); }); return r; }
  function rotuloHorario(l) { return ESC.diaCurto(l.data) + ' ' + ESC.horaBR(l.hora) + (nomeNaEscala(l) ? ' · ' + nomeNaEscala(l) : ''); }
  /** a missa já montada para esta linha da escala: a ligada a ela ou outra no mesmo dia e horário */
  function missaDaLinha(l) {
    if (l.sem) return null;
    const dia = Array.from(Dados.missas.values()).filter(function (m) { return m.data === l.data; }), h = ESC.horaNum(l.hora);
    return dia.find(function (m) { return m.linha === l.id; }) || dia.find(function (m) { return !m.linha && LIT && LIT.horaDoTexto(m.ministerio) === h; }) || null;
  }
  function novaMissaDaEscala(l) {
    if (S.missaSuja) salvarMissaDepois.agora();
    const m = novaMissa();
    m.data = l.data; m.ministerio = rotuloHorario(l); m.linha = l.id; if (l.grupo) m.grupo = l.grupo;
    S.missa = m; S.missaSuja = false; S.slideSel = 0;
    const c = litDaMissa(m); if (c) aplicarLit(m, c); else missaMudou();
    S.aba = 'montar'; empurrarHistorico('#montar', 'aba', { aba: 'montar' });
    mostrarAba(); window.scrollTo(0, 0); salmoAutomatico(m, true);
    aviso('Missa de ' + ESC.dataMiuda(l.data) + ' criada, com a celebração do dia. Agora escolha as músicas.');
  }

  /* gravação do mês: guarda sozinho, meio segundo depois da última mudança */
  const escalaPendente = {};
  let txtEscala = '';
  function marcaEscala(t, ruim) { txtEscala = t; const e = $('#esc-salvo'); if (e) { e.textContent = t; e.classList.toggle('erro', !!ruim); } }
  const gravarEscalaDepois = adia(async function () {
    for (const mes of Object.keys(escalaPendente)) {
      if (escalaPendente[mes] === 'indo') continue;
      escalaPendente[mes] = 'indo'; marcaEscala('Salvando…');
      try {
        await Dados.salvarEscala(mes, Dados.escala.get(mes));
        if (escalaPendente[mes] === 'indo') { delete escalaPendente[mes]; marcaEscala('Guardado'); } else gravarEscalaDepois();
      } catch (e) {
        const conflito = e && e.code === 'CONFLITO_VERSAO';
        if (conflito) {
          delete escalaPendente[mes];
          const s = await Dados.fb.doc('escala/' + mes).get(); if (s.exists) Dados.escala.set(mes, Object.assign({ id: mes }, s.data()));
          Dados._avisa('escala'); aviso('Outra pessoa mudou esta escala há pouco. A tela já mostra a versão dela: confira e refaça a sua última mudança.', 'erro');
        } else { escalaPendente[mes] = true; marcaEscala('Ainda não guardado', true); aviso(e && e.code === 'permission-denied' ? TXT_SEM_REGRAS : mensagemErro(e), 'erro'); }
        return;
      }
    }
  }, 500);
  window.addEventListener('online', function () { if (Object.keys(escalaPendente).length) gravarEscalaDepois(); });
  function mudarEscala(mes, fn) {
    const d = Dados.escala.get(mes) || { id: mes, linhas: [], publicada: false, atualizado: 0 };
    d.linhas = LIN(d).filter(function (l) { return String(l.data || '').slice(0, 7) === mes; }); fn(d); d.linhas.sort(function (a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora); });
    Dados.escala.set(mes, d); escalaPendente[mes] = true; marcaEscala('Salvando…'); gravarEscalaDepois(); redesenharEscala();
  }
  const TXT_SEM_REGRAS = 'O Firebase ainda não conhece os Grupos e a Escala. Um Administrador precisa publicar as regras novas (arquivo firestore.rules, passo a passo no README).';

  let redesenharEscala = function () {};
  let desenhouEscala = '';
  function assinaturaEscala() { const d = Dados.escala.get(S.escala.mes); return [S.escala.mes, d ? d.atualizado : 0, LIN(d).length, Dados.escala.size, Dados.escalaSemRegras, Dados.escalaPronta, ehCoordenador(), Dados.trocasOk, Array.from(Dados.trocas.keys()).join()].join('|') + Array.from(Dados.grupos.values()).map(function (g) { return g.id + g.atualizado; }).join(); }

  function telaEscala() {
    const e = S.escala, raiz = h('section', { class: 'escala' });
    if (!ehUsuarioAprovado()) {
      const pub = h('div', { class: 'esc-corpo', id: 'esc-publica' }); raiz.appendChild(pub);
      desenharEscalaPublica(pub);
      raiz.appendChild(h('div', { class: 'ed-vazio', id: 'esc-entrar' }, h('h2', null, 'Toca em um dos ministérios?'),
        h('p', null, Dados.usuario ? 'A escala aparece aqui assim que um Administrador aprovar a sua conta.' : 'Entre na sua conta para ver a escala do mês e o seu grupo.'),
        h('div', { class: 'linha-botoes' }, h('button', { class: 'bt primario', type: 'button', onclick: abrirModalConta }, Dados.usuario ? 'Ver minha conta' : 'Entrar'))));
      return raiz;
    }
    const corpo = h('div', { class: 'esc-corpo' }), abas = h('div', { class: 'seg-ctrl', role: 'tablist', 'aria-label': 'Escala e grupos' });
    [['mes', 'Escala do mês'], ['grupos', 'Grupos']].forEach(function (x) {
      abas.appendChild(h('button', { type: 'button', role: 'tab', id: 'esc-aba-' + x[0], class: e.vista === x[0] ? 'sel' : '', 'aria-selected': e.vista === x[0] ? 'true' : 'false',
        onclick: function () { e.vista = x[0]; mostrarAba(); } }, x[1]));
    });
    raiz.appendChild(h('header', { class: 'esc-cab' }, h('h2', null, 'Escala dos Ministérios de Música'), abas));
    raiz.appendChild(corpo);
    redesenharEscala = function () {
      if (!raiz.isConnected && corpo.firstChild) return;
      desenhouEscala = assinaturaEscala();
      const y = window.scrollY;     // refazer a lista não pode tirar a pessoa do lugar
      corpo.style.minHeight = corpo.offsetHeight + 'px';
      const foco = document.activeElement && corpo.contains(document.activeElement) ? document.activeElement.id : '';
      limpa(corpo);
      if (Dados.escalaSemRegras) {
        corpo.appendChild(h('div', { class: 'faixa-trava', role: 'alert', id: 'esc-sem-regras' }, h('div', null, h('strong', null, 'Falta um passo. '), ehAdmin() ? TXT_SEM_REGRAS : 'A coordenação ainda está ligando a escala. Volte daqui a pouco.'),
          h('button', { class: 'bt mini primario', type: 'button', id: 'esc-de-novo', onclick: function () { Dados.desligarEscala(); Dados.ligarEscala(); setTimeout(function () { redesenharEscala(); }, 900); } }, 'Tentar de novo')));
        return;
      }
      if (e.vista === 'grupos') desenharGrupos(corpo); else desenharMes(corpo);
      corpo.style.minHeight = '';
      if (raiz.isConnected && window.scrollY !== y) window.scrollTo(0, y);
      if (foco) { const n = document.getElementById(foco); if (n) n.focus({ preventScroll: true }); }
    };
    redesenharEscala();
    return raiz;
  }

  /* ── Escala para quem não tem conta: só leitura, sem telefones ── */
  const memPublica = {};
  async function desenharEscalaPublica(cx) {
    const e = S.escala, mes = e.mes, refaz = function (n) { e.mes = ESC.mesMais(e.mes, n); desenharEscalaPublica(cx); };
    limpa(cx).appendChild(h('p', { class: 'apagado' }, 'Abrindo a escala…'));
    let d = memPublica[mes], falhou = false;
    if (d === undefined && Dados.fb) { try { const s = await Dados.fb.doc('escala_publica/' + mes).get(); d = memPublica[mes] = s.exists ? s.data() : null; } catch (er) { falhou = true; } }
    if (!cx.isConnected || e.mes !== mes) return;
    // o mês de hoje ainda não saiu, mas o próximo sim: mostra o próximo
    if (!d && !falhou && !e.jaPulou && mes === ESC.mesDoDia(hojeISO())) { e.jaPulou = true; e.mes = ESC.mesMais(mes, 1); const s = await Dados.fb.doc('escala_publica/' + e.mes).get().catch(function () { return null; }); memPublica[e.mes] = s && s.exists ? s.data() : null; if (!memPublica[e.mes]) e.mes = mes; return desenharEscalaPublica(cx); }
    const ls = LIN(d); limpa(cx);
    cx.appendChild(h('header', { class: 'esc-cab' }, h('h2', null, 'Escala dos Ministérios de Música')));
    cx.appendChild(h('div', { class: 'esc-barra' }, h('div', { class: 'esc-mes' },
      h('button', { class: 'bt quieto', type: 'button', 'aria-label': 'Mês anterior', onclick: function () { refaz(-1); } }, '‹'), h('strong', { 'aria-live': 'polite' }, ESC.tituloMes(mes)),
      h('button', { class: 'bt quieto', type: 'button', id: 'pub-prox', 'aria-label': 'Próximo mês', onclick: function () { refaz(1); } }, '›'))));
    if (!ls.length) { cx.appendChild(h('div', { class: 'esc-vazia' }, h('p', null, falhou ? 'Não consegui abrir a escala agora. Confira a internet e tente de novo.' : 'A escala de ' + ESC.tituloMes(mes) + ' não está disponível neste link.'))); return; }
    const g = h('div', { class: 'esc-grade' });
    ESC.semanas(mes).forEach(function (s) { const w = ESC.linhasDaSemana(ls, s); if (w.length) g.appendChild(h('section', { class: 'esc-semana' }, h('header', null, h('h3', null, s.n + 'ª Semana'), h('span', null, ESC.periodo(s, w))), w.map(function (l) { return elLinhaEscala(l, { publica: true }); }))); });
    cx.appendChild(g);
  }
  function linkDaEscala() { return (location.origin && location.origin !== 'null' ? location.origin + location.pathname : location.href.split('#')[0]).split('?')[0] + '#escala'; }
  function abrirLinkEscala() {
    const p = Dados.escala.get('padrao') || { id: 'padrao', linhas: [], atualizado: 0 }, on = !!p.linkPublico, inp = h('input', { type: 'text', readonly: true, value: linkDaEscala(), 'aria-label': 'Link da escala' });
    const trocar = async function (e) {
      e.currentTarget.disabled = true;
      const meses = Array.from(Dados.escala.keys()).filter(function (k) { return k !== 'padrao'; });
      try {
        if (on) { for (const k of meses) await Dados.fb.doc('escala_publica/' + k).delete(); p.linkPublico = false; await Dados.salvarEscala('padrao', p); Dados.escala.get('padrao').linkPublico = false; }
        else {
          await Dados.fb.doc('escala_publica/teste').get();                                       // confere se as regras novas já foram publicadas
          p.linkPublico = true; await Dados.salvarEscala('padrao', p); Dados.escala.get('padrao').linkPublico = true;
          for (const k of meses) if (k >= ESC.mesDoDia(hojeISO())) await Dados.espelharEscala(k);
        }
        aviso(on ? 'Link desligado: quem não tem conta não vê mais a escala.' : 'Link ligado. Pode mandar no grupo.'); abrirLinkEscala();
      } catch (er) { p.linkPublico = on; aviso(er && er.code === 'permission-denied' ? TXT_REGRAS_V1 : mensagemErro(er), 'erro'); fecharJanela(); }
    };
    abrirJanela('Link para quem não tem conta', h('div', { class: 'esc-form' },
      h('p', null, on ? 'Ligado. Qualquer pessoa com este link vê os meses publicados: dia, horário e quem toca. Telefones não aparecem.' : 'Ligado, qualquer pessoa com o link vê os meses publicados: dia, horário e quem toca, sem telefones. Serve para o padre, a secretaria e as famílias.'),
      on ? h('label', { class: 'campo' }, h('span', null, 'Link'), inp) : null,
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt' + (on ? ' quieto perigo' : ' primario'), type: 'button', id: 'esc-link-ligar', onclick: trocar }, on ? 'Desligar' : 'Ligar o link'),
        on ? h('button', { class: 'bt primario', type: 'button', id: 'esc-link-copiar', onclick: function () { copiarTexto(linkDaEscala(), 'Link da escala'); } }, 'Copiar link') : null)));
  }
  const TXT_REGRAS_V1 = 'O Firebase ainda está com as regras antigas. Um Administrador precisa publicar o arquivo firestore.rules da v1 (passo a passo no README).';

  /* ── Agenda do celular ── */
  function baixarAgenda(linhas, nome) {
    const f = function (d, hr, mais) { const x = new Date(d + 'T' + (hr || '18:00') + ':00'); x.setMinutes(x.getMinutes() + (mais || 0)); const z = function (n) { return String(n).padStart(2, '0'); }; return '' + x.getFullYear() + z(x.getMonth() + 1) + z(x.getDate()) + 'T' + z(x.getHours()) + z(x.getMinutes()) + '00'; };
    const esc = function (s) { return String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'); }, agora = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Slides da Missa//PT-BR', 'CALSCALE:GREGORIAN'];
    linhas.forEach(function (l) { out.push('BEGIN:VEVENT', 'UID:' + l.id + '-' + l.data + '@slides-missa', 'DTSTAMP:' + agora, 'DTSTART:' + f(l.data, l.hora), 'DTEND:' + f(l.data, l.hora, 75), 'SUMMARY:' + esc('Missa · ' + nomeNaEscala(l) + (l.etiqueta ? ' (' + l.etiqueta + ')' : '')), 'LOCATION:' + esc(paroquia().nome || PAROQUIA_PADRAO.nome), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Missa', 'TRIGGER:-PT3H', 'END:VALARM', 'END:VEVENT'); });
    out.push('END:VCALENDAR');
    if (entregarArquivo(nomeSeguro('Escala - ' + nome) + '.ics', new Blob([out.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }))) aviso(plural(linhas.length, 'missa pronta', 'missas prontas') + ' para a agenda. Abra o arquivo baixado e confirme. Se a escala mudar, baixe de novo.');
  }

  /* ── Pedido de troca ── */
  function pedidosDaLinha(l) { return Array.from(Dados.trocas.values()).filter(function (t) { return t.linha === l.id && t.data === l.data && t.grupo === l.grupo; }); }
  async function tirarPedidos(ids) { for (const id of ids) { try { await Dados.fb.doc('trocas/' + id).delete(); Dados.trocas.delete(id); } catch (e) { aviso(mensagemErro(e), 'erro'); } } Dados._avisa('escala'); redesenharEscala(); }
  function abrirPedidoTroca(l) {
    const ta = h('textarea', { rows: '3', maxlength: '200', id: 'tr-motivo', 'data-foco': true, placeholder: 'Ex.: estaremos em viagem; o grupo Luz aceita trocar' });
    abrirJanela('Não posso em ' + ESC.dataMiuda(l.data), h('div', { class: 'esc-form' },
      h('p', null, nomeNaEscala(l) + ', ' + ESC.DIAS[ESC.diaDaSemana(l.data)].toLowerCase() + ', ' + ESC.horaBR(l.hora) + '. A coordenação e os músicos aprovados veem o pedido na escala. O grupo continua marcado até a coordenação trocar.'),
      h('label', { class: 'campo' }, h('span', null, 'Motivo ou sugestão (opcional)'), ta),
      h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); } }, 'Voltar'),
        h('button', { class: 'bt primario', type: 'button', id: 'tr-ok', onclick: async function (e) {
          e.currentTarget.disabled = true; const id = l.id + '_' + Dados.usuario.uid;
          try { await Dados.fb.doc('trocas/' + id).set({ linha: l.id, data: l.data, hora: l.hora, grupo: l.grupo, uid: Dados.usuario.uid, nome: nomeUsuarioAtual() || 'Músico', texto: ta.value.trim().slice(0, 200), criado: Date.now() }); fecharJanela(); aviso('Pedido enviado. A coordenação vê na escala.'); }
          catch (er) { fecharJanela(); aviso(er && er.code === 'permission-denied' ? TXT_REGRAS_V1 : mensagemErro(er), 'erro'); }
        } }, 'Pedir troca'))));
  }
  function elPedidos(l, op) {
    if (op.publica || op.prox || l.sem) return null;
    const ps = pedidosDaLinha(l), meu = ps.some(function (t) { return Dados.usuario && t.uid === Dados.usuario.uid; });
    if (ps.length) return h('div', { class: 'esc-troca' }, h('span', null, h('b', null, 'Pede troca. '), ps.map(function (t) { return t.nome + (t.texto ? ': "' + t.texto + '"' : ''); }).join('; ')),
      ehCoordenador() ? h('button', { class: 'bt mini', type: 'button', onclick: function () { tirarPedidos(ps.map(function (t) { return t.id; })); } }, 'Resolvido') : (meu ? h('button', { class: 'bt mini quieto', type: 'button', onclick: function () { tirarPedidos([l.id + '_' + Dados.usuario.uid]); } }, 'Cancelar pedido') : null));
    const pode = Dados.trocasOk && minhaLinha(l) && l.data >= hojeISO() && !op.edita && (Dados.escala.get(ESC.mesDoDia(l.data)) || {}).publicada;
    return pode ? h('button', { class: 'link esc-nao-posso', type: 'button', onclick: function () { abrirPedidoTroca(l); } }, 'Não posso') : null;
  }

  function elLinhaEscala(l, op) {
    const g = l.grupo && Dados.grupos.get(l.grupo), nome = nomeNaEscala(l), fds = ESC.fimDeSemana(l.data), minha = minhaLinha(l), passou = l.data < hojeISO(), mesVivo = ESC.mesDoDia(l.data) === ESC.mesDoDia(hojeISO());
    const m = missaDaLinha(l), podeMontar = !passou && !op.edita && !l.sem && (minha || ehCoordenador());
    return h('div', { 'data-l': l.id, class: 'esc-linha' + (fds ? ' fds' : '') + (l.festa ? ' festa' : '') + (l.sem ? ' sem' : '') + (minha ? ' minha' : '') + (passou && mesVivo && !op.edita ? ' passou' : '') },
      h('div', { class: 'esc-dia', 'aria-hidden': 'true' }, h('b', null, l.data.slice(8)), h('small', null, ESC.nomeMes(l.data.slice(0, 7)).slice(0, 3))),
      h('div', { class: 'esc-quem' },
        h('small', null, (op.edita && fds ? ESC.diaOrdinal(l.data) : ESC.DIAS[ESC.diaDaSemana(l.data)]) + (l.etiqueta ? ' • ' + l.etiqueta : ''), minha && !op.edita && !op.prox ? h('span', { class: 'esc-seu' }, 'Seu grupo') : null),
        op.edita && !l.sem
          ? h('button', { type: 'button', class: 'esc-trocar' + (nome ? '' : ' vago'), id: 'esc-g-' + l.id, 'aria-haspopup': 'menu', title: 'Escolher o grupo desta missa', onclick: function (ev) { abrirMais(ev.currentTarget, function () { return opcoesDeGrupo(l); }); } }, h('span', null, nome || 'Escolher grupo'), h('span', { 'aria-hidden': 'true' }, '▾'))
          : h('strong', { class: nome ? '' : 'vago' }, l.sem ? nome || ESC.SEM_MISSA : nome || 'A definir'),
        !op.edita && !op.prox && mostraFone(l) ? h('span', { class: 'esc-fones' }, elFones(g.fone)) : null, elPedidos(l, op)),
      m && !op.edita ? h('button', { type: 'button', class: 'bt mini quieto', title: m.titulo || 'Missa sem título', onclick: function () { abrirMissa(m); } }, 'Abrir missa')
        : (podeMontar ? h('button', { type: 'button', class: 'bt mini' + (minha ? ' primario' : ' quieto'), onclick: function () { novaMissaDaEscala(l); } }, 'Montar missa') : null),
      op.edita ? h('button', { type: 'button', class: 'esc-hora', id: 'esc-h-' + l.id, title: 'Mudar dia, horário ou etiqueta, ou apagar', onclick: function () { abrirLinhaEscala(l); } }, l.sem ? 'Mudar' : ESC.horaBR(l.hora))
        : (l.sem ? null : h('span', { class: 'esc-hora' }, ESC.horaBR(l.hora))));
  }

  /** menu para escolher o grupo: primeiro os que não tocam há mais tempo no mesmo tipo de dia */
  function opcoesDeGrupo(l) {
    const mes = S.escala.mes, todas = linhasPublicadas(), fds = ESC.fimDeSemana(l.data), gs = gruposEmOrdem();
    const mesmas = todas.filter(function (x) { return ESC.fimDeSemana(x.data) === fds && x.id !== l.id; });
    const ult = ESC.ultimas(mesmas, l.data), noMes = ESC.contar(linhasDoMes(mes).filter(function (x) { return x.id !== l.id; }));
    const depois = {}; mesmas.forEach(function (x) { if (x.grupo && x.data >= l.data && (!depois[x.grupo] || x.data < depois[x.grupo])) depois[x.grupo] = x.data; });
    const pedidos = pedidosDaLinha(l), grupoAntes = l.grupo;
    const por = function (g) { mudarEscala(mes, function (d) { const a = d.linhas.find(function (x) { return x.id === l.id; }); if (!a) return; const velho = a.grupo && Dados.grupos.get(a.grupo); if (!a.etiqueta || (velho && a.etiqueta === velho.etiqueta)) a.etiqueta = (g && g.etiqueta) || ''; a.grupo = g ? g.id : ''; a.nome = g ? g.nome : ''; }); if (pedidos.length && (!g || g.id !== grupoAntes)) tirarPedidos(pedidos.map(function (t) { return t.id; })); };
    const op = function (g) {
      const p = [noMes[g.id] ? noMes[g.id] + ' neste mês' : 'nenhuma neste mês'];
      if (ult[g.id]) p.push('última em ' + ESC.dataMiuda(ult[g.id])); if (depois[g.id]) p.push('já tem ' + ESC.dataMiuda(depois[g.id]));
      return { nome: g.nome, desc: p.join(' · '), ativo: l.grupo === g.id, fn: function () { por(g); } };
    };
    const conhecidos = gs.filter(function (g) { return ult[g.id] && !depois[g.id] && g.id !== l.grupo; }).sort(function (a, b) { return ult[a.id].localeCompare(ult[b.id]); }).slice(0, 3);
    const fixo = Dados.grupos.get(ESC.grupoFixo(escalaFixa(), l.data, l.hora));
    return [].concat(fixo && fixo.id !== l.grupo ? [{ grupo: 'Fixo do ' + ESC.diaOrdinal(l.data) }, op(fixo)] : [], gs.length > 4 && conhecidos.length ? [{ grupo: 'Há mais tempo sem tocar' }].concat(conhecidos.map(op)) : [], gs.length ? [{ grupo: 'Todos os grupos' }] : [], gs.map(op),
      [{ grupo: 'Outros' }, l.grupo || l.nome ? { nome: 'Deixar sem grupo', fn: function () { por(null); } } : null, { nome: 'Escrever outro nome', desc: 'Para um convidado que não é um grupo', fn: function () { abrirLinhaEscala(l, true); } }, { nome: 'Novo grupo', fn: function () { abrirGrupo(null); } }]);
  }

  /** Uma missa da escala: qualquer dia e horário. O dia escolhido diz em que mês ela fica. */
  function abrirLinhaEscala(l, foco, dia) {
    const nova = !l, mesDe = l ? ESC.mesDoDia(l.data) : S.escala.mes, hoje = hojeISO();
    const est = Object.assign(ESC.novaLinha(dia || (ESC.mesDoDia(hoje) === mesDe ? hoje : mesDe + '-01'), '18:00'), l || {});
    let mexeuEtq = !nova, mexeuFesta = !nova;
    const inData = h('input', { type: 'date', id: 'el-data', value: est.data, 'data-foco': nova && !foco ? true : null, onchange: function () { sugerir(); ver(); } }), inHora = h('input', { type: 'time', id: 'el-hora', value: est.hora });
    const inEtq = h('input', { type: 'text', id: 'el-etq', maxlength: '48', value: est.etiqueta || '', placeholder: 'Ex.: Padroeiro, Jovens, Missa de cura', oninput: function () { mexeuEtq = true; } }), inNome = h('input', { type: 'text', id: 'el-nome', maxlength: '60', value: est.sem ? '' : est.nome || '', placeholder: 'Ex.: Coral convidado', 'data-foco': foco ? true : null });
    const ckFesta = h('input', { type: 'checkbox', id: 'el-festa', checked: !!est.festa, onchange: function () { mexeuFesta = true; } }), ckSem = h('input', { type: 'checkbox', id: 'el-sem', checked: !!est.sem, onchange: function () { ver(); } });
    const sel = h('select', { id: 'el-grupo', onchange: function () { ver(); } }, h('option', { value: '' }, 'Sem grupo (ou outro nome)'), gruposEmOrdem().map(function (g) { return h('option', { value: g.id, selected: !foco && g.id === est.grupo }, g.nome); }));
    const cNome = h('label', { class: 'campo' }, h('span', null, 'Nome que aparece na escala'), inNome), cGrupo = h('label', { class: 'campo' }, h('span', null, 'Grupo'), sel), cHora = h('label', { class: 'campo' }, h('span', null, 'Horário'), inHora), cFesta = h('label', { class: 'cz-check' }, ckFesta, h('span', null, 'Dia de festa: sai em destaque no cartaz'));
    const erro = h('p', { class: 'erro', role: 'alert' }), dica = h('p', { class: 'apagado', id: 'el-dica', 'aria-live': 'polite' });
    const btOk = h('button', { class: 'bt primario', type: 'button', id: 'el-ok' }), avSem = h('p', { class: 'nota', id: 'el-tira', role: 'status', hidden: true });
    /** as missas que saem da escala se o dia ficar "sem missa" (a própria missa aberta conta também) */
    const queSaem = function () {
      if (!ckSem.checked || !inData.value) return [];
      return linhasDoMes(ESC.mesDoDia(inData.value)).filter(function (x) { return x.data === inData.value && !x.sem && x.id !== est.id; }).concat(!nova && !est.sem ? [l] : []).sort(function (a, b) { return String(a.hora).localeCompare(String(b.hora)); });
    };
    const ver = function () { const x = ckSem.checked, saem = queSaem();
      avSem.hidden = !saem.length; avSem.textContent = saem.length ? 'Sai da escala: ' + saem.map(function (y) { return ESC.horaBR(y.hora) + ' · ' + (nomeNaEscala(y) || 'sem grupo'); }).join('; ') + '.' : '';
      btOk.textContent = saem.length ? 'Tirar ' + plural(saem.length, 'missa', 'missas') + ' e marcar' : (nova ? 'Acrescentar' : 'Guardar'); btOk.classList.toggle('perigo', saem.length > 0); cGrupo.hidden = cHora.hidden = cFesta.hidden = x; cNome.hidden = x || !!sel.value; };
    const sugerir = function () {
      if (!inData.value) { dica.textContent = ''; return; }
      const f = festaDoDia(inData.value); dica.textContent = ESC.DIAS[ESC.diaDaSemana(inData.value)] + (ESC.fimDeSemana(inData.value) ? ', ' + ESC.diaOrdinal(inData.value) + ' do mês' : '') + (f ? '. ' + f.nome : '') + '.';
      if (!mexeuEtq) inEtq.value = f ? f.nome : ''; if (!mexeuFesta) ckFesta.checked = !!(f && f.destaque);
    };
    sugerir(); ver();
    abrirJanela(nova ? 'Acrescentar missa' : (est.sem ? 'Dia ' : 'Missa de ') + ESC.dataMiuda(est.data), h('div', { class: 'esc-form' },
      h('div', { class: 'esc-form-2' }, h('label', { class: 'campo' }, h('span', null, 'Dia'), inData), cHora), dica, cGrupo, cNome,
      h('label', { class: 'campo' }, h('span', null, 'Etiqueta (opcional)'), inEtq), cFesta,
      h('label', { class: 'cz-check' }, ckSem, h('span', null, 'Não haverá missa neste dia (aparece assim na escala)')), avSem, erro,
      h('div', { class: 'linha-botoes fim' },
        nova ? null : h('button', { class: 'bt quieto perigo', type: 'button', id: 'el-apagar', style: 'margin-right:auto', onclick: function () { fecharJanela(); mudarEscala(mesDe, function (d) { d.linhas = d.linhas.filter(function (x) { return x.id !== est.id; }); }); aviso('Tirada da escala.'); } }, 'Tirar da escala'),
        h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); } }, 'Cancelar'),
        (btOk.addEventListener('click', function () {
          const sem = ckSem.checked;
          if (!inData.value || (!sem && !inHora.value)) { erro.textContent = sem ? 'Preencha o dia.' : 'Preencha o dia e o horário.'; return; }
          const mes = ESC.mesDoDia(inData.value), g = !sem && sel.value && Dados.grupos.get(sel.value);
          Object.assign(est, { data: inData.value, hora: inHora.value || '18:00', grupo: g ? g.id : '', nome: sem ? ESC.SEM_MISSA : (g ? g.nome : inNome.value.trim()), etiqueta: inEtq.value.trim() || ((g && nova && g.etiqueta) || '') });
          if (sem) est.sem = true; else delete est.sem;
          if (ckFesta.checked && !sem) est.festa = true; else delete est.festa;
          fecharJanela();
          if (!nova && mes !== mesDe) mudarEscala(mesDe, function (d) { d.linhas = d.linhas.filter(function (x) { return x.id !== est.id; }); });
          S.escala.mes = mes;
          mudarEscala(mes, function (d) { d.linhas = d.linhas.filter(function (x) { return x.id !== est.id && !(sem && x.data === est.data); }).concat([est]); });
          const pub = (Dados.escala.get(mes) || {}).publicada;
          if (nova || mes !== mesDe) aviso((sem ? 'Dia ' + ESC.dataMiuda(est.data) + ' marcado sem missa' : 'Missa de ' + ESC.dataMiuda(est.data) + ' na escala de ' + ESC.nomeMes(mes)) + (pub ? '. Os músicos já veem.' : '. A escala ainda é rascunho.'));
          const el = $('[data-l="' + est.id + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
        }), btOk))));
  }

  function desenharMes(corpo) {
    const e = S.escala, d = Dados.escala.get(e.mes), linhas = linhasDoMes(e.mes), coord = ehCoordenador(), visivel = !!d && (d.publicada || coord), hoje = hojeISO();
    const edita = coord && !!d && (!d.publicada || e.editar), tenho = Dados.usuario ? gruposDaPessoa(Dados.usuario.uid) : [];
    const ir = function (n) { if (!Object.keys(escalaPendente).length) txtEscala = ''; e.mes = ESC.mesMais(e.mes, n); e.editar = false; redesenharEscala(); }, atual = ESC.mesDoDia(hoje);

    if (tenho.length) {
      const futuras = linhasPublicadas().filter(function (l) { return l.data >= hoje && !l.sem && minhaLinha(l); }).sort(function (a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora); }), prox = futuras.slice(0, 3);
      corpo.appendChild(h('div', { class: 'esc-prox', id: 'esc-prox' }, h('div', { class: 'esc-prox-cab' }, h('h3', null, 'Próximas do seu grupo'), prox.length ? h('button', { class: 'bt mini', type: 'button', id: 'esc-agenda', title: 'Baixa as próximas missas do seu grupo para o calendário do celular', onclick: function () { baixarAgenda(futuras, tenho.map(function (g) { return g.nome; }).join(' e ')); } }, 'Pôr na agenda') : null),
        tenho.some(function (g) { return ESC.fixosDoGrupo(escalaFixa(), g.id).length; }) ? h('p', { class: 'apagado', id: 'esc-meu-fixo' }, 'Fixo: ' + tenho.map(function (g) { const x = ESC.fixosDoGrupo(escalaFixa(), g.id).join('; '); return x && (tenho.length > 1 ? g.nome + ', ' : '') + x; }).filter(Boolean).join('; ') + '.') : null,
        prox.length ? h('div', { class: 'esc-prox-lista' }, prox.map(function (l) { return elLinhaEscala(l, { prox: true }); })) : h('p', { class: 'apagado' }, 'Nenhuma missa marcada para ' + tenho.map(function (g) { return g.nome; }).join(' e ') + ' por enquanto.')));
    }

    const vazia = !linhas.length;
    corpo.appendChild(h('div', { class: 'esc-barra' },
      h('div', { class: 'esc-mes' },
        h('button', { class: 'bt quieto', type: 'button', id: 'esc-ant', 'aria-label': 'Mês anterior', onclick: function () { ir(-1); } }, '‹'),
        h('strong', { id: 'esc-mes-nome', 'aria-live': 'polite' }, ESC.tituloMes(e.mes)),
        h('button', { class: 'bt quieto', type: 'button', id: 'esc-prox-mes', 'aria-label': 'Próximo mês', onclick: function () { ir(1); } }, '›'),
        e.mes !== atual ? h('button', { class: 'bt mini quieto', type: 'button', onclick: function () { e.mes = atual; e.editar = false; redesenharEscala(); } }, 'Mês atual') : null),
      visivel && !vazia ? h('div', { class: 'linha-botoes' },
        coord ? h('button', { class: 'bt', type: 'button', id: 'esc-avulsa', title: 'Qualquer dia e horário, fora da escala fixa', onclick: function () { abrirLinhaEscala(null); } }, '+ Missa avulsa') : null,
        coord ? h('button', { class: 'bt' + (d.publicada ? '' : ' primario'), type: 'button', id: 'esc-publicar', onclick: function () { publicar(!d.publicada); } }, d.publicada ? 'Voltar para rascunho' : 'Publicar para os músicos') : null,
        coord && d.publicada ? h('button', { class: 'bt' + (edita ? ' primario' : ''), type: 'button', id: 'esc-editar', onclick: function () { e.editar = !e.editar; redesenharEscala(); } }, edita ? 'Concluir' : 'Editar') : null,
        h('button', { class: 'bt', type: 'button', id: 'esc-imprimir', onclick: function () { abrirCartazEscala(e.mes); } }, 'Imprimir / PDF'),
        h('button', { class: 'bt', type: 'button', id: 'esc-copiar', onclick: function () { copiarTexto(ESC.texto(e.mes, linhas, nomeNaEscala), 'Escala do mês'); } }, 'Copiar texto'),
        tenho.length ? h('button', { class: 'bt' + (e.so ? ' primario' : ''), type: 'button', id: 'esc-so', 'aria-pressed': e.so ? 'true' : 'false', onclick: function () { e.so = !e.so; redesenharEscala(); } }, 'Só as minhas') : null,
        coord ? botaoMais('esc-mais', function () { return [
          { nome: 'Escala fixa', desc: 'Quem é do 1º domingo, do 2º sábado…', fn: function () { abrirEscalaFixa(''); } },
          { nome: 'Completar ou montar de novo', desc: 'Pela escala fixa', fn: function () { abrirEscalaFixa(e.mes); } },
          { id: 'esc-link', nome: 'Link para quem não tem conta', desc: (Dados.escala.get('padrao') || {}).linkPublico ? 'Ligado · só leitura, sem telefones' : 'Só leitura, sem telefones', fn: abrirLinkEscala },
          { nome: 'Frase do cartaz', desc: 'A que aparece embaixo do título', fn: abrirFraseCartaz },
          { nome: 'Apagar esta escala', desc: ESC.tituloMes(e.mes), fn: async function () { if (await confirmar('Apagar a escala', 'Apagar toda a escala de ' + ESC.tituloMes(e.mes) + '? As missas já montadas continuam guardadas.', 'Apagar', true)) { try { await Dados.apagarEscala(e.mes); e.editar = false; redesenharEscala(); aviso('Escala apagada.'); } catch (er) { aviso(mensagemErro(er), 'erro'); } } } }
        ]; }, 'Escala fixa, montar de novo, frase do cartaz e apagar') : null) : null));
    const publicar = async function (sim) {
      const pend = ESC.pendencias(linhas, nomeNaEscala);
      if (sim && pend.length && !(await confirmar('Publicar assim mesmo?', 'Confira antes: ' + pend.join('; ') + '.', 'Publicar assim mesmo', false, 'Voltar e corrigir'))) return;
      mudarEscala(e.mes, function (x) { x.publicada = sim; }); e.editar = false; redesenharEscala();
      aviso(sim ? 'Escala publicada: os músicos aprovados já podem ver.' : 'A escala voltou a ser rascunho: só a coordenação vê.');
    };

    if (!visivel || vazia) {
      corpo.appendChild(h('div', { class: 'esc-vazia', id: 'esc-vazia' },
        h('p', null, !Dados.escalaPronta ? 'Abrindo a escala…' : (coord ? 'A escala de ' + ESC.tituloMes(e.mes) + ' ainda não foi montada.' : 'A escala de ' + ESC.tituloMes(e.mes) + ' ainda não foi publicada pela coordenação.')),
        coord && Dados.escalaPronta ? h('div', { class: 'linha-botoes' },
          h('button', { class: 'bt primario', type: 'button', id: 'esc-montar', onclick: function () { abrirEscalaFixa(e.mes); } }, 'Montar o mês'),
          h('button', { class: 'bt', type: 'button', id: 'esc-avulsa', onclick: function () { abrirLinhaEscala(null); } }, '+ Missa avulsa'),
          Dados.grupos.size ? null : h('button', { class: 'bt', type: 'button', onclick: function () { e.vista = 'grupos'; mostrarAba(); } }, 'Criar os grupos primeiro')) : null));
      return;
    }
    if (coord) {
      const pend = ESC.pendencias(linhas, nomeNaEscala);
      corpo.appendChild(h('p', { class: 'esc-estado' }, h('span', { class: 'esc-selo' + (d.publicada ? ' pub' : ''), id: 'esc-selo' }, d.publicada ? 'Publicada' : 'Rascunho'),
        h('span', { id: 'esc-pend' }, pend.length ? 'Falta ver: ' + pend.join('; ') + '.' : (d.publicada ? 'Os músicos já veem esta escala.' + (edita ? ' O que você mudar aparece para eles na hora.' : '') : 'Tudo preenchido. Só a coordenação vê até você publicar.')),
        h('span', { class: 'salvo', id: 'esc-salvo', 'aria-live': 'polite' }, txtEscala)));
    }
    const pedem = coord ? linhas.filter(function (l) { return l.data >= hoje && pedidosDaLinha(l).length; }) : [];
    if (pedem.length) corpo.appendChild(h('div', { class: 'faixa-trava', id: 'esc-pedem', role: 'note' }, h('div', null, h('strong', null, plural(pedem.length, 'pedido', 'pedidos') + ' de troca: '), pedem.map(function (l) { return ESC.dataMiuda(l.data) + ' ' + nomeNaEscala(l); }).join('; ') + '. Escolha outro grupo na missa e o pedido sai sozinho.')));
    const grade = h('div', { class: 'esc-grade' }); let mostrou = 0;
    ESC.semanas(e.mes).forEach(function (s) {
      const todasDela = ESC.linhasDaSemana(linhas, s), ls = e.so && tenho.length && !edita ? todasDela.filter(minhaLinha) : todasDela;
      if (!ls.length && (!edita || s.soSegunda)) return; mostrou += ls.length;
      const festas = [];
      if (edita && LIT) for (let x = s.de; x <= s.ate; x = ESC.mais(x, 1)) { const f = ESC.diaDaSemana(x) ? festaDoDia(x) : null; if (f && !ls.some(function (l) { return l.data === x && l.etiqueta === f.nome; })) festas.push(ESC.dataMiuda(x) + ' ' + f.nome); }
      grade.appendChild(h('section', { class: 'esc-semana' + (hoje >= s.de && hoje <= s.ate ? ' atual' : '') },
        h('header', null, h('h3', null, s.n + 'ª Semana'), h('span', null, ESC.periodo(s, todasDela))),
        festas.length ? h('p', { class: 'esc-festa' }, 'Nesta semana: ' + festas.join('; ') + '.') : null,
        ls.map(function (l) { return elLinhaEscala(l, { edita: edita }); }),
        edita ? h('button', { class: 'esc-add', type: 'button', onclick: function () { abrirLinhaNaSemana(s); } }, '+ Acrescentar missa nesta semana') : null));
    });
    if (!mostrou && e.so) grade.appendChild(h('p', { class: 'vazio' }, 'O seu grupo não está nesta escala.'));
    corpo.appendChild(grade);
  }
  function abrirLinhaNaSemana(s) { abrirLinhaEscala(null, false, ESC.diaDaSemana(s.de) === 1 && s.de < s.ate ? ESC.mais(s.de, 1) : s.de); }

  async function copiarTexto(txt, titulo) {
    try { await navigator.clipboard.writeText(txt); aviso('Copiado. É só colar no grupo.'); }
    catch (e) { const ta = h('textarea', { class: 'copia', rows: '16', readonly: true, 'data-foco': true }); ta.value = txt; abrirJanela(titulo, h('div', null, h('p', null, 'Selecione o texto e copie:'), ta)); setTimeout(function () { ta.select(); }, 60); }
  }

  function escalaFixa() { const p = Dados.escala.get('padrao'); return p && Array.isArray(p.linhas) && p.linhas.length ? p.linhas : ESC.PADRAO; }
  /** A escala fixa: quem toca em cada dia da semana, sempre ou no 1º, 2º, 3º… do mês. Com um mês, também monta. */
  function abrirEscalaFixa(mes) {
    const guard = Dados.escala.get('padrao'), tem = mes ? linhasDoMes(mes).length : 0, DS = [1, 2, 3, 4, 5, 6, 0];
    const pad = JSON.parse(JSON.stringify(escalaFixa())), tab = h('div', { class: 'esc-padrao' });
    const selG = function (rot, valor, vazio, fn, semana) {
      return h('select', { 'aria-label': rot, onchange: function (ev) { fn(ev.target.value); } }, h('option', { value: '' }, vazio), semana ? h('option', { value: '*', selected: valor === '*' }, 'Muda conforme o dia do mês') : null,
        gruposEmOrdem().map(function (g) { return h('option', { value: g.id, selected: valor === g.id }, (semana ? 'Sempre ' : '') + g.nome); }));
    };
    const desenhar = function () {
      limpa(tab); pad.sort(function (a, b) { return ((a.dia + 6) % 7 - (b.dia + 6) % 7) || a.hora.localeCompare(b.hora); });
      pad.forEach(function (p, i) {
        const nome = ESC.DIAS[p.dia], o = p.dia > 0 && p.dia < 6 ? 'ª' : 'º';
        tab.appendChild(h('div', { class: 'esc-padrao-linha' },
          h('select', { 'aria-label': 'Dia da semana', onchange: function (ev) { p.dia = +ev.target.value; desenhar(); } }, DS.map(function (k) { return h('option', { value: String(k), selected: p.dia === k }, ESC.DIAS[k]); })),
          h('input', { type: 'time', 'aria-label': 'Horário', value: p.hora, onchange: function (ev) { if (ev.target.value) p.hora = ev.target.value; } }),
          selG('Grupo de ' + nome + ' ' + ESC.horaBR(p.hora), p.por ? '*' : p.grupo, 'Escolher na hora', function (v) { if (v === '*') { p.por = p.por || ['', '', '', '', '']; p.grupo = ''; } else { delete p.por; p.grupo = v; } desenhar(); }, true),
          h('button', { class: 'bt mini quieto', type: 'button', 'aria-label': 'Tirar ' + nome + ' ' + ESC.horaBR(p.hora), onclick: function () { pad.splice(i, 1); desenhar(); } }, '×'),
          p.por ? h('div', { class: 'esc-ordinais' }, p.por.map(function (g, n) {
            return h('label', null, h('span', null, (n + 1) + o + ' ' + nome.split('-')[0].toLowerCase()), selG((n + 1) + o + ' ' + nome + ' ' + ESC.horaBR(p.hora), g, 'Escolher na hora', function (v) { p.por[n] = v; }));
          })) : null));
      });
    };
    desenhar();
    const novasDoMes = function () {
      return ESC.montarPelaFixa(mes, pad).map(function (l) {
        const g = l.grupo && Dados.grupos.get(l.grupo), f = festaDoDia(l.data);
        if (g) { l.nome = g.nome; l.etiqueta = g.etiqueta || ''; } else l.grupo = '';
        if (f) { l.etiqueta = f.nome; if (f.destaque) l.festa = true; }
        return l;
      });
    };
    const guardar = async function () {
      const novo = Object.assign({ frase: '', atualizado: 0 }, guard || {}, { linhas: pad });
      if (JSON.stringify((guard || {}).linhas) === JSON.stringify(pad)) return true;
      try { await Dados.salvarEscala('padrao', novo); const s = Dados.escala.get('padrao'); if (s) s.linhas = pad; return true; }
      catch (e) { aviso(e && e.code === 'permission-denied' ? TXT_SEM_REGRAS : mensagemErro(e), 'erro'); return false; }
    };
    abrirJanela(mes ? 'Montar ' + ESC.tituloMes(mes) : 'Escala fixa', h('div', { class: 'esc-form' },
      h('p', null, 'Quem toca em cada missa de costume. Onde o grupo muda, diga quem é do 1º, do 2º, do 3º… daquele dia no mês. ', mes ? 'O app guarda e monta o mês com isto, do dia 1º ao último; depois você só acerta as exceções. ' + (tem ? 'Completar não mexe no que já está na escala.' : '') : 'Vale para os próximos meses que você montar. Os que já estão montados não mudam.'),
      Dados.grupos.size ? null : h('p', { class: 'nota' }, 'Ainda não há grupos. Crie-os em Escala → Grupos para poder escolher aqui.'), tab,
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt quieto', type: 'button', style: 'margin-right:auto', onclick: function () { pad.push({ dia: 0, hora: '08:00', grupo: '' }); desenhar(); } }, '+ Outro horário'),
        tem ? h('button', { class: 'bt', type: 'button', id: 'em-zero', onclick: async function () {
          if (!(await guardar())) return;
          if (!(await confirmar('Começar de novo?', ESC.tituloMes(mes) + ' já tem ' + plural(tem, 'missa', 'missas') + ' na escala. Começar de novo apaga o que está lá, inclusive as missas avulsas, e volta para rascunho.', 'Apagar e montar', true))) return;
          fecharJanela(); S.escala.editar = true;
          mudarEscala(mes, function (d) { d.linhas = novasDoMes(); d.publicada = false; });
        } }, 'Começar de novo') : null,
        h('button', { class: 'bt primario', type: 'button', id: 'em-ok', 'data-foco': true, onclick: async function () {
          if (!(await guardar())) return;
          if (!mes) { fecharJanela(); redesenharEscala(); aviso('Escala fixa guardada.'); return; }
          fecharJanela(); S.escala.editar = true; let r = null;
          mudarEscala(mes, function (d) { r = ESC.completar(d.linhas, novasDoMes()); d.linhas = r.linhas; if (!tem) d.publicada = false; });
          if (tem) aviso(r.postas || r.preenchidas ? [r.postas ? plural(r.postas, 'missa acrescentada', 'missas acrescentadas') : '', r.preenchidas ? plural(r.preenchidas, 'grupo preenchido', 'grupos preenchidos') : ''].filter(Boolean).join(' e ') + '. O que já estava não mudou.' : 'Nada faltava: o mês já tem todas as missas da escala fixa.');
        } }, !mes ? 'Guardar' : (tem ? 'Completar o que falta' : 'Guardar e montar o mês')))), { larga: true });
  }
  function fraseDoCartaz() { const p = Dados.escala.get('padrao'); return (p && p.frase) || ESC.FRASE; }
  function abrirFraseCartaz() {
    const ta = h('textarea', { rows: '3', maxlength: '160', id: 'ef-frase', 'data-foco': true }); ta.value = fraseDoCartaz();
    abrirJanela('Frase do cartaz', h('div', { class: 'esc-form' }, h('label', { class: 'campo' }, h('span', null, 'Aparece embaixo do título, em todos os meses'), ta),
      h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt primario', type: 'button', onclick: async function () {
        const p = Dados.escala.get('padrao') || { id: 'padrao', linhas: [], atualizado: 0 };
        try { p.frase = ta.value.trim(); await Dados.salvarEscala('padrao', p); Dados.escala.get('padrao').frase = p.frase; fecharJanela(); aviso('Frase guardada.'); } catch (e) { aviso(mensagemErro(e), 'erro'); }
      } }, 'Guardar'))));
  }

  /* o cartaz: tudo em "em", para sair igual em A4 e A3 (1em = 10pt no A4) */
  function elCartazEscala(mes, op) {
    const linhas = linhasDoMes(mes), pq = paroquia(), ss = ESC.semanas(mes).map(function (s) { return { s: s, ls: ESC.linhasDaSemana(linhas, s) }; }).filter(function (x) { return x.ls.length; });
    const pares = []; for (let i = 0; i < ss.length; i += 2) pares.push(ss[i + 1] ? Math.max(ss[i].ls.length, ss[i + 1].ls.length) : Math.ceil(ss[i].ls.length / 2));
    // altura de cada linha: o que sobra da folha dividido pelas linhas das semanas empilhadas
    const cabS = pares.length > 2 ? 2.9 : 3.7, alt = Math.min(4.2, (66.4 - pares.length * (cabS + 1)) / Math.max(1, pares.reduce(function (a, b) { return a + b; }, 0)));
    return h('div', { class: 'cartaz' + (alt < 3.2 ? ' justo' : '') + (alt < 2.4 ? ' minimo' : ''), style: '--lh:' + alt.toFixed(3) + ';--cs:' + cabS },
      h('div', { class: 'cz-moldura' },
        h('header', { class: 'cz-cab' }, brasaoAtualSrc() ? h('img', { src: brasaoAtualSrc(), alt: '' }) : h('i'),
          h('div', null, h('span', { class: 'cz-par' }, pq.nome || PAROQUIA_PADRAO.nome), h('h1', null, 'Escala dos Ministérios de Música'), h('strong', null, ESC.tituloMes(mes))),
          h('span', { class: 'cz-cruz', 'aria-hidden': 'true' })),
        h('p', { class: 'cz-frase' }, fraseDoCartaz()),
        h('div', { class: 'cz-grade' }, ss.map(function (x, i) {
          return h('section', { class: 'cz-semana' + (ss.length % 2 && i === ss.length - 1 ? ' so' : '') },
            h('header', null, h('b', null, x.s.n + 'ª Semana'), h('span', null, ESC.periodo(x.s, x.ls, true))),
            h('div', { class: 'cz-linhas', style: ss.length % 2 && i === ss.length - 1 ? 'grid-template-rows:repeat(' + Math.ceil(x.ls.length / 2) + ',auto)' : null }, x.ls.map(function (l) {
              const g = l.grupo && Dados.grupos.get(l.grupo), fds = ESC.fimDeSemana(l.data);
              return h('div', { class: 'cz-linha' + (fds ? ' fds' : '') + (l.festa ? ' festa' : '') + (l.sem ? ' sem' : '') },
                h('div', { class: 'cz-dia' }, h('b', null, l.data.slice(8)), h('small', null, ESC.nomeMes(l.data.slice(0, 7)).slice(0, 3))),
                h('div', { class: 'cz-quem' }, h('small', null, ESC.DIAS[ESC.diaDaSemana(l.data)] + (l.etiqueta ? ' • ' + l.etiqueta : '')), h('strong', { class: nomeNaEscala(l).length > 34 ? 'duas' : null, style: nomeNaEscala(l).length > 27 && nomeNaEscala(l).length <= 34 ? 'font-size:' + (27 / nomeNaEscala(l).length * (alt < 3.2 ? .92 : 1)).toFixed(3) + 'em' : null }, nomeNaEscala(l) || 'A definir'),
                  op.fone && mostraFone(l) ? h('span', null, g.fone) : null),
                h('span', { class: 'cz-hora' }, l.sem ? '–' : ESC.horaBR(l.hora)));
            })));
        })),
        h('footer', { class: 'cz-pe' }, (pq.nome || PAROQUIA_PADRAO.nome) + (pq.subtitulo ? ' • ' + pq.subtitulo.split('·')[0].trim().replace(/\/[A-Z]{2}$/, '') : ''))));
  }
  function abrirCartazEscala(mes) {
    const op = Object.assign({ tam: 'A4', fone: true }, lerLocal('cartazOp', null) || {}), prev = h('div', { class: 'cz-previa', id: 'cz-previa' });
    const desenhar = function () { gravarLocal('cartazOp', op); limpa(prev).appendChild(elCartazEscala(mes, op)); const f = function () { prev.style.fontSize = (prev.clientWidth / 59.53) + 'px'; }; f(); setTimeout(f, 60); };
    const opcao = function (tam) { return h('option', { value: tam, selected: op.tam === tam }, tam === 'A4' ? 'Folha A4 (comum)' : 'Folha A3 (cartaz)'); };
    abrirJanela('Imprimir escala de ' + ESC.tituloMes(mes), h('div', { class: 'esc-form' },
      h('div', { class: 'linha-botoes' },
        h('select', { id: 'cz-tam', 'aria-label': 'Tamanho da folha', onchange: function (ev) { op.tam = ev.target.value; desenhar(); } }, opcao('A4'), opcao('A3')),
        h('label', { class: 'cz-check' }, h('input', { type: 'checkbox', id: 'cz-fone', checked: op.fone, onchange: function (ev) { op.fone = ev.target.checked; desenhar(); } }), 'Telefone no fim de semana e nas festas'),
        h('button', { class: 'bt primario', type: 'button', id: 'cz-imprimir', 'data-foco': true, onclick: function () { imprimirManualAtualizado('Escala dos Ministerios de Musica - ' + ESC.tituloMes(mes), 'imp-cartaz ' + op.tam.toLowerCase(), elCartazEscala(mes, op), op.tam); } }, 'Imprimir / Salvar PDF')),
      h('p', { class: 'apagado' }, op.fone ? 'O cartaz leva telefones: pense em onde ele vai ficar exposto.' : ''), prev), { larga: true });
    desenhar();
  }

  /* ── Grupos ── */
  function desenharGrupos(corpo) {
    const coord = ehCoordenador(), gs = gruposEmOrdem(), mes = ESC.mesDoDia(hojeISO()), conta = ESC.contar(linhasDoMes(mes));
    corpo.appendChild(h('div', { class: 'esc-barra' }, h('p', { class: 'apagado' }, coord ? 'Crie os grupos, associe as pessoas e use-os na escala. O telefone só aparece para contas aprovadas e no cartaz impresso.' : 'Os ministérios de música da paróquia.'),
      coord ? h('div', { class: 'linha-botoes' }, h('button', { class: 'bt primario', type: 'button', id: 'gr-novo', onclick: function () { abrirGrupo(null); } }, 'Novo grupo'), h('button', { class: 'bt', type: 'button', id: 'gr-colar', onclick: abrirColarGrupos }, 'Colar lista'), gs.length ? h('button', { class: 'bt', type: 'button', id: 'gr-fixa', onclick: function () { abrirEscalaFixa(''); } }, 'Escala fixa') : null) : null));
    if (!gs.length) { corpo.appendChild(h('div', { class: 'esc-vazia' }, h('p', null, coord ? 'Nenhum grupo ainda. Use "Colar lista" para criar todos de uma vez, um por linha.' : 'Nenhum grupo cadastrado ainda.'))); return; }
    corpo.appendChild(h('div', { class: 'gr-lista' }, gs.map(function (g) {
      const pes = Object.keys(g.membros || {}).map(function (u) { return nomeDoMembro(g, u); }).sort(compara), meu = souDoGrupo(g.id);
      return h('article', { class: 'gr-card' + (meu ? ' minha' : ''), 'data-g': g.id },
        h('div', { class: 'gr-topo' }, h('strong', null, g.nome), g.etiqueta ? h('span', { class: 'etiqueta' }, g.etiqueta) : null, meu ? h('span', { class: 'etiqueta sua' }, 'Seu grupo') : null),
        g.contato || g.fone ? h('p', null, g.contato ? g.contato + (g.fone ? ' · ' : '') : '', elFones(g.fone)) : null,
        ESC.fixosDoGrupo(escalaFixa(), g.id).length ? h('p', { class: 'gr-fixo' }, 'Fixo: ' + ESC.fixosDoGrupo(escalaFixa(), g.id).join('; ')) : null,
        h('p', { class: 'apagado' }, pes.length ? pes.join(', ') : 'Nenhuma conta associada', ' · ' + (conta[g.id] ? plural(conta[g.id], 'missa', 'missas') : 'nenhuma missa') + ' em ' + ESC.nomeMes(mes)),
        coord ? h('button', { class: 'bt mini', type: 'button', onclick: function () { abrirGrupo(g); } }, 'Editar') : null);
    })));
  }
  function nomeDoMembro(g, uid) { const u = Dados.usuarios.get(uid); return (u && u.nome) || (g.membros && typeof g.membros[uid] === 'string' && g.membros[uid]) || 'Conta sem nome'; }
  function idDeGrupo() { return novoId('g'); }

  function abrirGrupo(g) {
    const novo = !g, est = g ? JSON.parse(JSON.stringify(g)) : { id: idDeGrupo(), nome: '', etiqueta: '', contato: '', fone: '', membros: {}, editaJunto: false };
    est.membros = est.membros || {};
    const c = function (id, rot, chave, x) { return h('label', { class: 'campo' }, h('span', null, rot), h('input', Object.assign({ type: 'text', id: id, value: est[chave] || '', oninput: function (e) { est[chave] = e.target.value; } }, x || {}))); };
    const boxM = h('div', { class: 'gr-membros', id: 'gr-membros' }), erro = h('p', { class: 'erro', role: 'alert' });
    const membros = function () {
      limpa(boxM);
      const ids = Object.keys(est.membros).sort(function (a, b) { return compara(nomeDoMembro(est, a), nomeDoMembro(est, b)); });
      boxM.appendChild(h('div', { class: 'gr-chips' }, ids.length ? ids.map(function (u) { return h('span', { class: 'gr-chip' }, nomeDoMembro(est, u), h('button', { type: 'button', 'aria-label': 'Tirar ' + nomeDoMembro(est, u), onclick: function () { delete est.membros[u]; membros(); } }, '×')); }) : h('span', { class: 'apagado' }, 'Ninguém associado ainda.')));
      const livres = Array.from(Dados.usuarios.values()).filter(function (u) { return u.ativo && u.papel !== 'pendente' && !est.membros[u.uid]; }).sort(function (a, b) { return compara(a.nome || a.email || '', b.nome || b.email || ''); });
      if (!ehAdmin()) boxM.appendChild(h('p', { class: 'nota' }, 'Só um Administrador vê a lista de contas. Peça para ele associar as pessoas aqui ou em Ajustes → Usuários.'));
      else if (livres.length) boxM.appendChild(h('select', { id: 'gr-add', 'aria-label': 'Associar uma pessoa', onchange: function (e) { const u = Dados.usuarios.get(e.target.value); if (u) { est.membros[u.uid] = u.nome || u.email || 'Músico'; membros(); } } }, h('option', { value: '' }, 'Associar uma pessoa…'), livres.map(function (u) { return h('option', { value: u.uid }, (u.nome || 'Sem nome') + (u.email ? ' · ' + u.email : '')); })));
      else boxM.appendChild(h('p', { class: 'nota' }, ids.length ? 'Todas as contas aprovadas já estão neste grupo.' : 'Quando alguém criar conta e for aprovado, aparece aqui para associar.'));
    };
    membros();
    abrirJanela(novo ? 'Novo grupo' : g.nome, h('div', { class: 'esc-form' },
      c('gr-nome', 'Nome (como aparece na escala)', 'nome', { maxlength: '60', placeholder: 'Ex.: Coral da Matriz', 'data-foco': novo ? true : null }),
      h('div', { class: 'esc-form-2' }, c('gr-contato', 'Responsável (opcional)', 'contato', { maxlength: '60' }), c('gr-fone', 'Telefone (opcional)', 'fone', { inputmode: 'tel', maxlength: '48', placeholder: '(41) 9 9999-9999' })),
      h('p', { class: 'apagado' }, 'Dupla de cantores? Escreva os dois telefones separados por barra.'),
      c('gr-etq', 'Etiqueta (opcional)', 'etiqueta', { maxlength: '24', placeholder: 'Ex.: Jovens' }),
      h('div', { class: 'campo' }, h('span', null, 'Pessoas do grupo'), boxM),
      h('label', { class: 'cz-check' }, h('input', { type: 'checkbox', id: 'gr-junto', checked: !!est.editaJunto, onchange: function (e) { est.editaJunto = e.target.checked; } }), h('span', null, h('b', null, 'Todos do grupo podem mudar as missas do grupo. '), 'Desligado, só quem montou e a coordenação mudam. Apagar continua só com eles.')),
      erro,
      h('div', { class: 'linha-botoes fim' },
        novo ? null : h('button', { class: 'bt quieto perigo', type: 'button', style: 'margin-right:auto', onclick: async function () {
          if (!(await confirmar('Apagar grupo', 'Apagar "' + g.nome + '"? As escalas já feitas continuam com o nome dele.', 'Apagar', true))) return;
          try { await Dados.apagarGrupo(g.id); redesenharEscala(); aviso('Grupo apagado.'); } catch (e) { aviso(mensagemErro(e), 'erro'); }
        } }, 'Apagar'),
        h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); } }, 'Cancelar'),
        h('button', { class: 'bt primario', type: 'button', id: 'gr-ok', onclick: async function (ev) {
          est.nome = est.nome.trim(); est.fone = ESC.arrumarFone(est.fone); est.etiqueta = (est.etiqueta || '').trim(); est.contato = (est.contato || '').trim();
          if (!est.nome) { erro.textContent = 'Escreva o nome do grupo.'; return; }
          if (gruposEmOrdem().some(function (x) { return x.id !== est.id && C.normalizar(x.nome) === C.normalizar(est.nome); })) { erro.textContent = 'Já existe um grupo com esse nome.'; return; }
          ev.currentTarget.disabled = true; const bt = ev.currentTarget;
          try { await Dados.salvarGrupo(est); fecharJanela(); redesenharEscala(); aviso(novo ? 'Grupo criado.' : 'Grupo guardado.'); }
          catch (e) { bt.disabled = false; erro.textContent = e && e.code === 'permission-denied' ? TXT_SEM_REGRAS : mensagemErro(e); }
        } }, novo ? 'Criar grupo' : 'Guardar'))));
  }
  function abrirColarGrupos() {
    const ta = h('textarea', { rows: '9', id: 'gc-txt', 'data-foco': true, placeholder: 'Coral da Matriz\nMinistério Luz; (41) 9 9999-9999\nGrupo Jovem; (41) 9 9999-9999; Jovens', oninput: function () { ver(); } }), res = h('p', { class: 'apagado', id: 'gc-res', 'aria-live': 'polite' }), bt = h('button', { class: 'bt primario', type: 'button', id: 'gc-ok', disabled: true, onclick: async function () {
      const l = novos(); bt.disabled = true;
      try { for (const g of l) await Dados.salvarGrupo({ id: idDeGrupo(), nome: g.nome, etiqueta: g.etiqueta, contato: '', fone: g.fone, membros: {}, editaJunto: false }); fecharJanela(); redesenharEscala(); aviso(plural(l.length, 'grupo criado', 'grupos criados') + '.'); }
      catch (e) { ver(); aviso(e && e.code === 'permission-denied' ? TXT_SEM_REGRAS : mensagemErro(e), 'erro'); }
    } }, 'Criar grupos');
    const novos = function () { const ja = {}; Dados.grupos.forEach(function (g) { ja[C.normalizar(g.nome)] = 1; }); return ESC.lerGrupos(ta.value).filter(function (g) { return !ja[C.normalizar(g.nome)]; }); };
    const ver = function () {
      const t = ESC.lerGrupos(ta.value), l = novos(), rep = t.length - l.length;
      res.textContent = !t.length ? '' : (l.length ? 'Vou criar ' + l.map(function (g) { return g.nome + (g.cortado ? ' (nome cortado em 60 letras)' : '') + (g.fone ? ' (com telefone)' : '') + (g.etiqueta ? ' [' + g.etiqueta + ']' : ''); }).join(', ') + '.' : '') + (rep ? ' ' + plural(rep, 'já existe e fica', 'já existem e ficam') + ' como está' + (rep > 1 ? 'o' : '') + '.' : '');
      bt.disabled = !l.length; bt.textContent = l.length ? 'Criar ' + plural(l.length, 'grupo', 'grupos') : 'Criar grupos';
    };
    abrirJanela('Colar lista de grupos', h('div', { class: 'esc-form' }, h('p', null, 'Um grupo por linha: nome; telefone; etiqueta. Só o nome é obrigatório.'), ta, res, h('div', { class: 'linha-botoes fim' }, h('button', { class: 'bt', type: 'button', onclick: function () { fecharJanela(); } }, 'Cancelar'), bt)));
  }
  /** Ajustes → Usuários: os grupos de uma pessoa, com o botão de pôr e tirar */
  function elGruposDoUsuario(u) {
    if (Dados.escalaSemRegras) return null;
    const meus = gruposDaPessoa(u.uid);
    const troca = async function (g) {
      const c = JSON.parse(JSON.stringify(g)); c.membros = c.membros || {};
      const entra = !c.membros[u.uid]; if (entra) c.membros[u.uid] = u.nome || u.email || 'Músico'; else delete c.membros[u.uid];
      try { await Dados.salvarGrupo(c); aviso((u.nome || 'A pessoa') + (entra ? ' agora está em ' : ' saiu de ') + g.nome + '.'); } catch (e) { aviso(mensagemErro(e), 'erro'); }
    };
    return h('div', { class: 'user-grupos' }, meus.map(function (g) { return h('span', { class: 'gr-chip' }, g.nome); }),
      h('button', { class: 'bt mini quieto', type: 'button', 'data-u': u.uid, 'aria-haspopup': 'menu', onclick: function (ev) {
        abrirMais(ev.currentTarget, function () { const gs = gruposEmOrdem(); return gs.length ? [{ grupo: 'Grupos de ' + (u.nome || u.email) }].concat(gs.map(function (g) { const dentro = !!(g.membros && g.membros[u.uid]); return { nome: g.nome, desc: dentro ? 'Está neste grupo. Toque para tirar' : 'Toque para associar', ativo: dentro, fn: function () { troca(g); } }; })) : [{ nome: 'Criar os grupos primeiro', desc: 'Escala → Grupos', fn: function () { S.escala.vista = 'grupos'; irPara('escala'); } }]; });
      } }, meus.length ? 'Mudar grupos' : 'Associar a um grupo'));
  }

  /* ── Na tela Montar missa: liga a missa à escala do dia ── */
  function desenharEscalaDaMissa() {
    const box = $('#esc-missa'), m = S.missa; if (!box || !m) return;
    limpa(box); if (!ESC || !ehUsuarioAprovado() || !m.data) return;
    const trava = !podeEditarMissa(m), g = m.grupo && Dados.grupos.get(m.grupo);
    if (g) {
      box.appendChild(h('p', { class: 'esc-missa-linha', id: 'esc-missa-grupo' }, h('span', null, 'Grupo: ', h('strong', null, g.nome), g.editaJunto ? '. Todos do grupo podem mudar esta missa.' : ''),
        trava || (!missaEhMinha(m) && !ehCoordenador()) ? null : h('button', { class: 'bt mini quieto', type: 'button', onclick: function () { delete m.grupo; delete m.linha; missaMudou(); desenharEscalaDaMissa(); } }, 'Desligar do grupo')));
      return;
    }
    if (trava || m.linha || m.data < hojeISO()) return;
    const d = Dados.escala.get(ESC.mesDoDia(m.data)), ls = d && (d.publicada || ehCoordenador()) ? LIN(d).filter(function (l) { return l.data === m.data && !l.sem && nomeNaEscala(l); }) : [];
    if (!ls.length) return;
    box.appendChild(h('p', { class: 'esc-missa-linha', id: 'esc-missa-sug' }, h('span', null, 'Na escala deste dia:'), ls.map(function (l) {
      return h('button', { class: 'bt mini' + (minhaLinha(l) ? ' primario' : ''), type: 'button', title: 'Usar este horário e ligar a missa ao grupo', onclick: function () {
        if (!String(m.ministerio || '').trim()) { m.ministerio = rotuloHorario(l); const i = $('#m-min'); if (i) { i.value = m.ministerio; i.dispatchEvent(new Event('change')); } }
        m.linha = l.id; if (l.grupo) m.grupo = l.grupo; missaMudou(); desenharEscalaDaMissa();
      } }, ESC.horaBR(l.hora) + ' · ' + nomeNaEscala(l));
    })));
  }

  /* ───────────── casca: abas, cor litúrgica, estado ───────────── */
  const ABAS = [
    { k: 'montar', nome: 'Montar missa', curto: 'Missa', ico: 'missa', tela: telaMontar },
    { k: 'escala', nome: 'Escala', curto: 'Escala', ico: 'escala', tela: telaEscala, soAprovado: true },      // sem conta: só pelo link da escala
    { k: 'banco', nome: 'Banco', curto: 'Banco', ico: 'banco', tela: telaBanco },
    { k: 'importar', nome: 'Importar', tela: telaImportar, dentroDe: 'banco' },      // não aparece no menu: abre pelo botão do Banco
    { k: 'liturgia', nome: 'Guia de Liturgia', tela: telaLiturgia, dentroDe: 'montar' },   // idem: abre pelo cartão da celebração e por Como usar
    { k: 'ajustes', nome: 'Ajustes', curto: 'Ajustes', ico: 'ajustes', tela: telaAjustes, soCoord: true },
    { k: 'ajuda', nome: 'Como usar', curto: 'Ajuda', ico: 'ajuda', tela: telaAjuda }
  ];
  function abasVisiveis() {
    return ABAS.filter(function (a) {
      if (a.dentroDe) return false;
      if (a.soCoord && !ehCoordenador()) return false;
      if (a.soAprovado && !ehUsuarioAprovado() && S.aba !== a.k) return false;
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
    const abaAtual = ABAS.find(function (a) { return a.k === S.aba; }) || {}, marcada = abaAtual.dentroDe || S.aba;
    const pendCount = ehAdmin() ? Array.from(Dados.usuarios.values()).filter(function (u) { return !u.ativo || u.papel === 'pendente'; }).length : 0;

    // 1) Abas desktop
    const nav = limpa($('#abas'));
    visiveis.forEach(function (a) {
      const badge = a.k === 'banco' && Dados.itens.size ? String(Dados.itens.size) : (a.k === 'ajustes' && pendCount ? String(pendCount) : '');
      nav.appendChild(h('button', { type: 'button', class: 'aba' + (marcada === a.k ? ' sel' : ''), role: 'tab', 'aria-selected': marcada === a.k ? 'true' : 'false', onclick: function () { irPara(a.k); } },
        a.nome, badge ? h('span', { class: 'conta' }, badge) : null));
    });

    // 2) Barra inferior mobile
    const navMob = $('#nav-mobile');
    if (navMob) {
      limpa(navMob);
      visiveis.forEach(function (a) {
        const badge = a.k === 'banco' && Dados.itens.size ? String(Dados.itens.size) : (a.k === 'ajustes' && pendCount ? String(pendCount) : '');
        navMob.appendChild(h('button', { type: 'button', class: 'nav-mob-bt' + (marcada === a.k ? ' sel' : ''), 'aria-current': marcada === a.k ? 'page' : null, onclick: function () { irPara(a.k); } },
          h('span', { class: 'ico' }, icone(a.ico)),
          h('span', null, a.curto),
          badge ? h('span', { class: 'mob-badge' }, badge) : null));
      });
    }

    // 3) Controles da direita no topo
    const dir = $('#topo-dir');
    if (dir) {
      limpa(dir);
      const est = h('div', { id: 'estado', 'aria-live': 'polite', class: 'estado' + (Dados.pronto && !Dados.desatualizado ? ' online' : '') });
      if (Dados.pronto) {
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
      }
      dir.appendChild(est);
      const ehMobTopo = document.body.classList.contains('modo-mobile');
      dir.appendChild(h('button', { type: 'button', class: 'bt bt-sync bt-busca', title: 'Busca rápida em músicas e missas (Ctrl+K)', 'aria-label': 'Busca rápida', onclick: abrirBuscaRapida }, icone('busca')));
      const escuroAtual = temaEfetivo() === 'dark';
      dir.appendChild(h('button', { type: 'button', class: 'bt bt-sync bt-tema', title: escuroAtual ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro', 'aria-label': escuroAtual ? 'Ativar modo claro' : 'Ativar modo escuro', onclick: alternarTema }, icone(escuroAtual ? 'sol' : 'lua')));
      if (Dados.pronto) {
        const ehMob = ehMobTopo;
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-coord', title: 'Abre esta tela como receptor do projetor (por sala)', 'aria-label': 'Telão', onclick: abrirSeletorTelaoRemoto }, icone('telao'), ehMob ? null : 'Telão'));
        if (Dados.desatualizado || navigator.onLine === false) dir.appendChild(h('button', { type: 'button', class: 'bt bt-sync', title: 'Atualizar músicas e missas agora', 'aria-label': 'Atualizar agora', onclick: async function () { const ok = await Dados.sincronizar(true); aviso(ok ? 'Banco atualizado.' : 'Sem conexão agora. Tente novamente.', ok ? '' : 'erro'); } }, icone('atualizar')));
        const primNome = Dados.usuario ? String((Dados.perfil && Dados.perfil.nome) || Dados.usuario.displayName || Dados.usuario.email || 'Conta').split(' ')[0] : '';
        const rotConta = Dados.usuario
          ? (ehMob ? primNome.slice(0, 9) : primNome)
          : 'Entrar';
        dir.appendChild(h('button', { type: 'button', class: 'bt bt-coord' + (Dados.usuario ? ' ativo' : ''), title: 'Conta do usuário e login', onclick: abrirModalConta },
          rotConta,
          pendCount ? h('span', { class: 'conta', title: pendCount + ' aguardando aprovação' }, String(pendCount)) : null));
      }
    }
    medirTopo();
  }
  async function irPara(k, semPush) {
    if (cadernoAtivo) cadernoAtivo.fechar(true);
    if (k === 'ajustes' && !ehCoordenador()) {
      aviso('Ajustes é restrito a Coordenadores e Administradores.', 'erro');
      k = 'montar';
    }
    if (S.aba === 'banco' && k !== 'banco' && S.banco.sujo) {
      if (!(await confirmar('Alterações não salvas', 'Você mudou um item do banco e não salvou. Descartar as mudanças?', 'Descartar', true))) return;
      bancoLimpo(); S.banco.rascunho = null; S.banco.sel = '';
    }
    S.aba = k;
    const hNovo = k === 'ajustes' ? ('#ajustes/' + (S.ajustesAba || 'slides')) : ('#' + k);
    if (!semPush && location.hash !== hNovo) {
      empurrarHistorico(hNovo, 'aba', { aba: k, ajustesAba: S.ajustesAba });
    }
    mostrarAba();
  }
  function mostrarAba() {
    if (S.aba === 'ajustes' && !ehCoordenador()) S.aba = 'montar';
    if (!palcoAtivo) fecharMais();
    desenharAbas(); medirTopo();
    const tela = limpa($('#tela'));
    const aba = ABAS.filter(function (a) { return a.k === S.aba; })[0] || ABAS[0];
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
    if (S.aba === 'escala') {
      if ((t.auth || !$('.esc-corpo')) && !janelaAtual) { mostrarAba(); return; }
      if (maisAberto || (ativo && ativo.tagName === 'SELECT')) { setTimeout(function () { aoMudar('escala'); }, 1500); return; }     // está escolhendo: espera
      if (t.missas || assinaturaEscala() !== desenhouEscala) redesenharEscala();
      return;
    }
    if (S.aba === 'montar' && (t.grupos || t.escala)) {
      if (S.missa && travadaNaTela !== !podeEditarMissa(S.missa) && !digitando && !janelaAtual) { mostrarAba(); return; }
      desenharEscalaDaMissa();
    }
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
      if ((t.auth || t.usuarios || (t.grupos && S.ajustesAba === 'usuarios')) && !digitando) mostrarAba();
    }
  }, 120);
  function aoMudar(tipo) { pendentes[tipo] = true; aplicarMudancas(); }

  /** "Voltar de onde parou": a página fechou com o Modo Palco aberto */
  async function oferecerVoltarAoPonto(ponto) {
    let alvo = Dados.missas.get(ponto.missaId) || (S.missa && S.missa.id === ponto.missaId ? S.missa : null);
    if (!alvo) { try { alvo = await Dados.lerMissa(ponto.missaId); } catch (e) { /* ok */ } }
    if (!alvo || remotoAtivo || palcoAtivo || tourAtivo || janelaAtual) return;
    const min = Math.max(0, Math.round((Date.now() - ponto.em) / 60000));
    const quando = min < 1 ? 'agora há pouco' : (min < 60 ? 'há ' + plural(min, 'minuto', 'minutos') : 'há mais de uma hora');
    abrirJanela('Voltar de onde você parou?', h('div', { class: 'confirma' },
      h('p', null, 'O Modo Palco de ', h('strong', null, ponto.titulo || 'sua missa'), ' foi fechado ' + quando + ', em ', h('strong', null, (ponto.nome || 'slide') + ' (slide ' + (ponto.idx + 1) + ' de ' + ponto.total + ')'), '.'),
      ponto.tx ? h('p', null, 'O telão de ', h('strong', null, nomeDaSala(ponto.sala)), ' volta a receber os slides.') : null,
      ponto.seguindo ? h('p', null, 'Você volta a seguir ', h('strong', null, nomeDaSala(ponto.sala)), '.') : null,
      h('div', { class: 'linha-botoes fim' },
        h('button', { class: 'bt', type: 'button', onclick: function () { gravarLocal('palcoPonto', null); fecharJanela(); } }, 'Não'),
        h('button', { class: 'bt primario', id: 'bt-voltar-ponto', type: 'button', 'data-foco': true, onclick: function () {
          fecharJanela();
          if (!S.missa || S.missa.id !== alvo.id) abrirMissa(alvo, true);
          abrirModoPalco({ ponto: ponto, sala: ponto.sala });
        } }, 'Voltar para o slide ' + (ponto.idx + 1)))));
  }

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

  async function iniciar() {
    atualizarModoMobile();
    const rotaHash = aplicarHashRota(location.hash);
    if (rotaHash) S.aba = rotaHash;
    S.missa = novaMissa(); aplicarIdentidade(); aplicarCor();
    desenharAbas();
    $('#tela').appendChild(h('div', { class: 'carregando' }, 'Abrindo o seu banco…'));
    await iniciarDados();
    // espera saber quem está na conta (é local e rápido): a missa inicial é a da pessoa, e o link de Ajustes depende do papel dela
    for (let n = 0; n < 40 && Dados.auth && !(Dados.authPronto && (!Dados.usuario || S.aba !== 'ajustes' || Dados.perfil)); n++) await espera(100);
    const linkMissaIni = lerParametroMissaUrl();
    let aberta = ''; try { aberta = localStorage.getItem(CHAVE + 'aberta') || ''; } catch (e) { /* ok */ }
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
    // a página fechou (bateria, recarga, toque errado) com o Modo Palco aberto: oferece voltar ao mesmo ponto
    const ponto = lerLocal('palcoPonto', null);
    const pontoVale = !!(ponto && ponto.missaId && ponto.em && Date.now() - ponto.em < 3 * 3600 * 1000 && Date.now() >= ponto.em - 60000 && (ponto.idx > 0 || ponto.tx || ponto.seguindo || (ponto.ajustes || []).length));
    let ofereceuRetomar = false;
    if (ponto && !pontoVale) gravarLocal('palcoPonto', null);
    if (!abriuTelaoInicial && !abriuSeguirLink && pontoVale) {
      ofereceuRetomar = true;
      setTimeout(function () { oferecerVoltarAoPonto(ponto); }, 260);
    }
    if (!abriuTelaoInicial && !abriuSeguirLink && !ofereceuRetomar && !lerLocal('boasVindasVisto', 0)) {
      setTimeout(function () {
        if (!remotoAtivo && !palcoAtivo && !tourAtivo && !janelaAtual) {
          abrirBoasVindasPrimeiroAcesso(false);
        }
      }, 380);
    }
    window.addEventListener('popstate', async function (e) {
      if (_ignorarPopstate > 0) { _ignorarPopstate = 0; _tratadoNoPopstate = Date.now(); return; }
      _tratadoNoPopstate = Date.now();
      // 1) Fecha primeiro o que estiver aberto por cima
      if (tourAtivo) { tourAtivo.fechar(); return; }
      if (maisAberto) {
        fecharMais();
        if (palcoAtivo) empurrarHistorico(location.hash || ('#' + (S.aba || 'montar')), 'palco');
        else empurrarHistorico('#' + (S.aba || 'montar'), 'aba', { aba: S.aba || 'montar', ajustesAba: S.ajustesAba });
        return;
      }
      if (janelaAtual) {
        const aoF = janelaAtual.aoFechar;
        fecharJanela(true);
        if (typeof aoF === 'function') { try { aoF(); } catch (errF) {} }
        return;
      }
      if (remotoAtivo) { remotoAtivo.fechar(true); return; }
      if (cadernoAtivo) { cadernoAtivo.fechar(true); return; }
      if (palcoAtivo) {
        if (palcoAtivo.projetando()) {
          empurrarHistorico(location.hash || ('#' + (S.aba || 'montar')), 'palco');
          palcoAtivo.pedirParaSair();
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
    // no celular a página pode fechar sem aviso: guarda a edição do Banco assim que ela sai da tela
    window.addEventListener('pagehide', guardarRascunhoBanco);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') guardarRascunhoBanco(); });
    window.addEventListener('beforeunload', function (e) {
      if (S.banco.sujo && S.banco.rascunho) { guardarRascunhoBanco(); e.preventDefault(); e.returnValue = ''; }
      if (S.missaSuja && podeEditarMissa(S.missa)) {
        guardarRascunhoLocalMissa(S.missa);
        salvarMissaDepois.agora();
        e.preventDefault();
        e.returnValue = '';
      }
    });
    window.addEventListener('resize', adia(function () { atualizarModoMobile(); medirTopo(); document.querySelectorAll('#roteiro textarea').forEach(autoAltura); }, 150));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { medirTopo(); document.querySelectorAll('#roteiro textarea').forEach(autoAltura); });
  }
  window.SlidesDaMissa = { S: S, Dados: Dados };       // para inspeção e testes
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

