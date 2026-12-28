/* MissaCore — lógica pura (sem tela): texto marcado → slides → .pptx, e .pptx antigo → texto marcado.
   Roda igual no navegador e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MissaCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ───────────── medidas dos modelos (EMU: 914400 por polegada, 12700 por ponto) ───────────── */
  const EMU_POL = 914400, EMU_PT = 12700;
  const SLD = { cx: 12192000, cy: 6858000 };                          // 16:9 (13,33 × 7,5 pol)
  const CAIXA = { x: 161108, y: 119743, cx: 11869783, cy: 6618514 };  // caixa de texto principal
  const INS = { l: 91425, t: 45700, r: 91425, b: 45700 };             // margens internas da caixa principal
  const INS_TOPO = { l: 91425, t: 91425, r: 91425, b: 91425 };
  const FUNDO = CAIXA.y + CAIXA.cy;                                   // base da caixa principal
  const FUNDO_COM_CREDITO = 6161227;                                  // 6,738 pol
  const Y_TOPO = 153619;                                              // 0,168 pol
  const FOLGA_TOPO = 91440;                                           // 0,1 pol entre a rubrica e o texto
  const FATOR_LINHA = 1.15;                                           // altura natural da linha em Arial
  const ENTRELINHA = 1.5;                                             // 150 %, como nos modelos
  const TAMANHOS = [48, 44, 40, 36, 32, 28, 24, 20];
  const TAMANHOS_TITULO = [88, 80, 72, 66, 60, 54, 48, 44, 40];
  const TAMANHOS_CREDITO = [35, 32, 28, 24, 20];
  const AZUL = '7CC7FF';

  /* ───────────── roteiro padrão da missa (ordem dos modelos) ───────────── */
  const SECOES = [
    { k: 'abertura', nome: 'Abertura' },
    { k: 'iniciais', nome: 'Ritos iniciais' },
    { k: 'palavra', nome: 'Liturgia da Palavra' },
    { k: 'eucaristica', nome: 'Liturgia Eucarística' },
    { k: 'comunhao', nome: 'Rito da Comunhão' },
    { k: 'finais', nome: 'Ritos finais' }
  ];
  // modo: 'banco' (escolhe do banco) | 'texto' (digita a cada missa). fixo: usa sempre o mesmo item, salvo troca.
  const PARTES = [
    { k: 'oracao_inicial', nome: 'Oração vocacional', curto: 'Or. vocacional', secao: 'abertura', modo: 'banco', fixo: true },
    { k: 'entrada', nome: 'Canto de entrada', curto: 'Entrada', secao: 'iniciais', modo: 'banco' },
    { k: 'ato_penitencial', nome: 'Ato penitencial', curto: 'Ato penitencial', secao: 'iniciais', modo: 'banco' },
    { k: 'gloria', nome: 'Glória', curto: 'Glória', secao: 'iniciais', modo: 'banco' },
    { k: 'palavra', nome: 'Aclamação à Palavra', curto: 'Palavra', secao: 'palavra', modo: 'banco', fixo: true },
    { k: 'salmo', nome: 'Salmo (refrão)', curto: 'Salmo', secao: 'palavra', modo: 'texto', negrito: true },
    { k: 'aclamacao', nome: 'Aclamação ao Evangelho', curto: 'Aclamação', secao: 'palavra', modo: 'texto', negrito: true },
    { k: 'creio', nome: 'Creio', curto: 'Creio', secao: 'palavra', modo: 'banco', fixo: true },
    { k: 'preces', nome: 'Preces (resposta)', curto: 'Preces', secao: 'palavra', modo: 'texto', negrito: true },
    { k: 'dizimista', nome: 'Oração do dizimista', curto: 'Dizimista', secao: 'eucaristica', modo: 'banco', fixo: true },
    { k: 'ofertorio', nome: 'Canto de ofertório', curto: 'Ofertório', secao: 'eucaristica', modo: 'banco' },
    { k: 'prefacio', nome: 'Oferendas e Prefácio (respostas)', curto: 'Prefácio', secao: 'eucaristica', modo: 'banco', fixo: true },
    { k: 'santo', nome: 'Santo', curto: 'Santo', secao: 'eucaristica', modo: 'banco' },
    { k: 'oracao_eucaristica', nome: 'Oração Eucarística', curto: 'Or. Eucarística', secao: 'eucaristica', modo: 'banco', fixo: true },
    { k: 'rito_comunhao', nome: 'Amém, Pai-Nosso e Paz (respostas)', curto: 'Pai-Nosso', secao: 'comunhao', modo: 'banco', fixo: true },
    { k: 'cordeiro', nome: 'Cordeiro de Deus', curto: 'Cordeiro', secao: 'comunhao', modo: 'banco' },
    { k: 'nao_sou_digno', nome: 'Senhor, eu não sou digno', curto: 'Não sou digno', secao: 'comunhao', modo: 'banco', fixo: true },
    { k: 'comunhao_espiritual', nome: 'Comunhão espiritual', curto: 'Com. espiritual', secao: 'comunhao', modo: 'banco', fixo: true },
    { k: 'comunhao', nome: 'Canto de comunhão', curto: 'Comunhão', secao: 'comunhao', modo: 'banco' },
    { k: 'pos_comunhao', nome: 'Pós-comunhão', curto: 'Pós-comunhão', secao: 'comunhao', modo: 'banco', ativo: false },
    { k: 'consagracao', nome: 'Consagração a Nossa Senhora', curto: 'Consagração', secao: 'finais', modo: 'banco', fixo: true },
    { k: 'avisos', nome: 'Avisos paroquiais', curto: 'Avisos', secao: 'finais', modo: 'texto', ativo: false },
    { k: 'final', nome: 'Canto final', curto: 'Final', secao: 'finais', modo: 'banco' }
  ];

  function roteiroPadrao() {
    return PARTES.map(function (p) {
      return { k: p.k, nome: p.nome, curto: p.curto, secao: p.secao, modo: p.modo, fixo: !!p.fixo, negrito: !!p.negrito, ativo: p.ativo !== false, padrao: '' };
    });
  }

  /* ───────────── larguras da Arial (avanço por 1000 em) — preenchidas por definirLarguras ───────────── */
  let LARG = null;
  function definirLarguras(t) { LARG = t; }

  function larguraChar(ch, negrito) {
    const tab = negrito ? LARG.b : LARG.r;
    const c = ch.charCodeAt(0);
    if (c >= 32 && c < 127) return tab.a[c - 32];
    if (c >= 160 && c < 256) { const v = tab.l[c - 160]; if (v != null) return v; }
    if (tab.x[ch] != null) return tab.x[ch];
    const base = ch.normalize('NFD').charCodeAt(0);       // letra acentuada fora da tabela → letra-base
    if (base >= 32 && base < 127) return tab.a[base - 32];
    return 600;
  }
  /** largura em pontos de um texto num tamanho */
  function larguraTexto(texto, negrito, pt) {
    let w = 0;
    for (const ch of texto) w += larguraChar(ch, negrito);
    return w * pt / 1000;
  }
  /** nº de linhas que o texto ocupa numa caixa (quebra por palavras, como o PowerPoint) */
  function contarLinhas(texto, negrito, pt, larguraPt) {
    const palavras = texto.split(/\s+/).filter(Boolean);
    if (!palavras.length) return 1;
    const esp = larguraChar(' ', negrito) * pt / 1000;
    let linhas = 1, atual = 0;
    for (const p of palavras) {
      const w = larguraTexto(p, negrito, pt);
      if (atual === 0) atual = w;
      else if (atual + esp + w <= larguraPt) atual += esp + w;
      else { linhas++; atual = w; }
      if (w > larguraPt) linhas += Math.ceil(w / larguraPt) - 1;     // palavra maior que a caixa
    }
    return linhas;
  }

  /* ───────────── texto marcado ─────────────
     linha em branco → novo slide          ---  → slide preto
     *linha → negrito (refrão / povo)      # linha → título azul
     > linha → fala do padre / rubrica     < linha → crédito no rodapé
     _ → linha vazia no mesmo slide        {trecho} → trecho azul dentro da linha            */
  function novoSlide() { return { branco: false, linhas: [], credito: [], imagens: [] }; }

  function partirRuns(txt) {
    const runs = []; let buf = '', azul = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (c === '\\' && (txt[i + 1] === '{' || txt[i + 1] === '}')) { buf += txt[++i]; continue; }
      if (c === '{' && !azul) { if (buf) runs.push({ t: buf, a: false }); buf = ''; azul = true; continue; }
      if (c === '}' && azul) { if (buf) runs.push({ t: buf, a: true }); buf = ''; azul = false; continue; }
      buf += c;
    }
    if (buf) runs.push({ t: buf, a: azul });
    return runs;
  }
  const RE_IMG = /^\[img:([A-Za-z0-9_-]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\]$/;

  function parseTexto(texto) {
    const slides = []; let atual = null;
    const fecha = function () {
      if (!atual) return;
      while (atual.linhas.length && atual.linhas[0].k === 'v') atual.linhas.shift();
      while (atual.linhas.length && atual.linhas[atual.linhas.length - 1].k === 'v') atual.linhas.pop();
      if (atual.linhas.length || atual.credito.length || atual.imagens.length) slides.push(atual);
      atual = null;
    };
    const linhas = String(texto == null ? '' : texto).replace(/\r\n?/g, '\n').split('\n');
    for (const bruta of linhas) {
      const t = bruta.replace(/[   ]/g, ' ').trim();
      if (t === '') { fecha(); continue; }
      if (/^-{3,}$/.test(t)) { fecha(); slides.push({ branco: true, linhas: [], credito: [], imagens: [] }); continue; }
      if (!atual) atual = novoSlide();
      if (t === '_') { atual.linhas.push({ k: 'v', b: false, runs: [] }); continue; }
      const mi = RE_IMG.exec(t);
      if (mi) { atual.imagens.push({ id: mi[1], x: +mi[2], y: +mi[3], w: +mi[4], h: +mi[5] }); continue; }
      let k = 'n', b = false, resto = t;
      const c0 = resto[0];
      if (c0 === '\\' && resto.length > 1) resto = resto.slice(1);
      else if (c0 === '#') { k = 't'; b = true; resto = resto.slice(1).trim(); }
      else if (c0 === '>') { k = 'f'; b = true; resto = resto.slice(1).trim(); }
      else if (c0 === '<') { resto = resto.slice(1).trim(); if (resto) atual.credito.push(resto); continue; }
      else if (c0 === '*') { b = true; resto = resto.slice(1).trim(); }
      resto = resto.replace(/\s+/g, ' ');
      if (!resto) continue;
      atual.linhas.push({ k: k, b: b, runs: partirRuns(resto) });
    }
    fecha();
    return slides;
  }

  function escaparInline(t) { return t.replace(/([{}])/g, '\\$1'); }
  function linhaParaTexto(l) {
    if (l.k === 'v') return '_';
    let corpo = l.runs.map(function (r) { return r.a && l.k === 'n' ? '{' + escaparInline(r.t) + '}' : escaparInline(r.t); }).join('');
    if (l.k === 't') return '# ' + corpo;
    if (l.k === 'f') return '> ' + corpo;
    if (l.b) return '*' + corpo;
    if (/^[*#><\\_]/.test(corpo) || /^-{3,}$/.test(corpo) || /^\[img:/.test(corpo)) corpo = '\\' + corpo;
    return corpo;
  }
  /** slides (modelo) → texto marcado */
  function serializar(slides) {
    const blocos = [];
    for (const s of slides) {
      if (s.branco) { blocos.push('---'); continue; }
      const ls = s.linhas.map(linhaParaTexto);
      for (const c of s.credito || []) ls.push('< ' + c);
      for (const im of s.imagens || []) ls.push('[img:' + im.id + ' ' + [im.x, im.y, im.w, im.h].map(function (n) { return (+n).toFixed(3).replace(/\.?0+$/, ''); }).join(' ') + ']');
      if (ls.length) blocos.push(ls.join('\n'));
    }
    return blocos.join('\n\n');
  }
  function textoDaLinha(l) { return l.runs.map(function (r) { return r.t; }).join(''); }
  /** só as palavras (sem marcas), para busca e comparação */
  function textoPuro(texto) {
    return parseTexto(texto).map(function (s) { return s.linhas.map(textoDaLinha).join('\n'); }).filter(Boolean).join('\n\n');
  }
  /* ───────────── texto completo (só para o músico; nunca vai para o telão) ───────────── */
  // marcas usadas em folhetos e no Missal para a parte do povo: "T:", "R.", "Todos:", "A assembleia aclama:"
  const RE_POVO_SIGLA = /^(?:T|R|AS|Ass|℟)\s*[.:)\/]\s*/;
  const RE_POVO_NOME = /^(?:todos|povo|assembl[eé]ia|resposta|(?:a\s+assembl[eé]ia|o\s+povo)(?:\s+[^\s:]+){0,2})\s*:\s*/i;
  function marcaDoPovo(l) { const m = RE_POVO_SIGLA.exec(l) || RE_POVO_NOME.exec(l); return m ? m[0] : ''; }
  const ENCLITICOS = /^(?:me|te|se|nos|vos|lhes?|[oa]s?|l[oa]s?|n[oa]s?)\b/i;
  /** texto colado de PDF ou site: junta as linhas quebradas no meio da frase e tira número de página */
  function arrumarCompleto(t) {
    const saida = [];
    String(t || '').replace(/\r\n?/g, '\n').replace(/[\u00A0\u2002-\u200A]/g, ' ').replace(/\u00AD/g, '')
      .replace(/ +(?=(?:T|R|AS|Ass|℟|P|Pr|S|Sac|CP|CC)\s?[.:]\s+[“"«]?[A-ZÀ-Ý])/g, '\n')   // folheto corrido: "P. … T. …" na mesma linha
      .split('\n').forEach(function (bruta) {
      const l = bruta.trim().replace(/\s+/g, ' ');
      if (/^\d{1,4}$/.test(l)) return;
      const ant = saida.length ? saida[saida.length - 1] : '';
      if (l && ant && !marcaDoPovo(l) && !/^(?:P|Pr|S|Sac|CP|CC)\s?[.:]\s/.test(l) && !/[.!?:;…”"»)\]]$/.test(ant)) {
        if (/[A-Za-zÀ-ÿ]-$/.test(ant)) saida[saida.length - 1] = (ENCLITICOS.test(l) ? ant : ant.slice(0, -1)) + l;
        else saida[saida.length - 1] = ant + ' ' + l;
      } else if (l || ant) saida.push(l);
    });
    while (saida.length && !saida[saida.length - 1]) saida.pop();
    return saida.join('\n');
  }
  /** Encaixa as respostas dos slides dentro do texto completo.
      blocos: [{ tipo: 'padre' | 'povo', slide: nº do slide com texto (0…) ou -1, paras: [{ t, p }] }] */
  function fatiarCompleto(completo, textoSlides) {
    const linhas = String(completo || '').replace(/\r\n?/g, '\n').split('\n').map(function (l) { return l.trim(); });
    const pal = [], porLinha = [];
    linhas.forEach(function (l, p) {
      const pula = marcaDoPovo(l).length, re = /[\p{L}\p{N}]+/gu; let m; const ini = pal.length;
      while ((m = re.exec(l))) { if (m.index < pula) continue; pal.push({ p: p, a: m.index, b: m.index + m[0].length, w: normalizar(m[0]) }); }
      porLinha.push([ini, pal.length]);
    });
    const slides = parseTexto(textoSlides).filter(function (s) { return !s.branco; });
    const acha = function (ws, de) {
      const n = ws.length, bate = function (i) { for (let k = 0; k < n; k++) if (!pal[i + k] || pal[i + k].w !== ws[k]) return false; return true; };
      for (let l = 0; l < porLinha.length; l++) { const i = porLinha[l][0]; if (i >= de && porLinha[l][1] > i && bate(i) && (i + n === pal.length || pal[i + n].p !== pal[i + n - 1].p)) return [i, i + n, true]; }
      for (let i = de; i + n <= pal.length; i++) if (bate(i)) return [i, i + n, true];
      if (n < 3) return null;
      // quase igual: a resposta do slide e a do texto diferem em uma ou outra palavra (serve para conferir com o Missal)
      let melhor = null;
      porLinha.forEach(function (par) {
        const i = par[0], tam = par[1] - par[0]; if (i < de || !tam || tam > n + 4 || tam < n - 4) return;
        const resto = ws.slice(); let ig = 0;
        for (let k = i; k < par[1]; k++) { const x = resto.indexOf(pal[k].w); if (x >= 0) { resto.splice(x, 1); ig++; } }
        const nota = ig / Math.max(n, tam);
        if (nota >= 0.6 && (!melhor || nota > melhor[3])) melhor = [i, par[1], false, nota];
      });
      return melhor;
    };
    let cursor = 0; const marcas = [], faltando = [], diferentes = [], mudos = []; let total = 0;   // mudos: slides só com título, rubrica ou imagem
    slides.forEach(function (s, i) {
      const txt = s.linhas.filter(function (l) { return l.k === 'n'; }).map(textoDaLinha).join(' ').replace(/\s+/g, ' ').trim();
      const ws = normalizar(txt).split(' ').filter(Boolean); if (!ws.length) { mudos.push(i); return; }
      total++;
      const r = acha(ws, cursor);
      if (!r) { faltando.push({ slide: i, texto: txt }); return; }
      marcas.push({ i: r[0], f: r[1], slide: i }); cursor = r[1];
      if (!r[2]) diferentes.push({ slide: i, noSlide: txt, noTexto: pal.slice(r[0], r[1]).length ? linhas[pal[r[0]].p].slice(pal[r[0]].a) : '' });
    });
    const cortes = linhas.map(function () { return []; });
    marcas.forEach(function (mk) {
      for (let k = mk.i; k < mk.f; k++) {
        const c = cortes[pal[k].p], u = c[c.length - 1];
        if (u && u.slide === mk.slide) u.b = pal[k].b; else c.push({ a: pal[k].a, b: pal[k].b, slide: mk.slide });
      }
    });
    const blocos = [], semSlide = [];
    const poe = function (tipo, slide, t, p) {
      t = t.trim(); if (!t || !/[\p{L}\p{N}]/u.test(t)) return;
      const u = blocos[blocos.length - 1];
      if (u && u.tipo === tipo && u.slide === slide && (tipo === 'padre' || slide >= 0)) u.paras.push({ t: t, p: p });
      else blocos.push({ tipo: tipo, slide: slide, paras: [{ t: t, p: p }] });
    };
    let vemPovo = false;
    linhas.forEach(function (l, p) {
      if (!l) return;
      const mk = marcaDoPovo(l), c = cortes[p]; let x = mk.length;
      if (!c.length) {
        const corpo = l.slice(x);
        if (mk && corpo) { poe('povo', -1, corpo, p); semSlide.push(corpo); }
        else if (vemPovo && !mk) { poe('povo', -1, l, p); semSlide.push(l); }
        else poe('padre', -1, l, p);
        vemPovo = !!mk && !corpo; return;
      }
      vemPovo = false;
      c.forEach(function (k) {
        let b = k.b; while (b < l.length && /[!?.,;:…”"»)]/.test(l[b])) b++;
        poe('padre', -1, l.slice(x, k.a).replace(/[“"«(]\s*$/, ''), p); poe('povo', k.slide, l.slice(k.a, b), p); x = b;
      });
      poe('padre', -1, l.slice(x), p);
    });
    return { blocos: blocos, total: total, achados: marcas.length, faltando: faltando, diferentes: diferentes, semSlide: semSlide, mudos: mudos };
  }
  function quebrarResposta(t) {
    if (t.length <= 44) return [t];
    const out = []; let at = '';
    (t.match(/[^,.;:!?]+[,.;:!?]*\s*/g) || [t]).forEach(function (pd) { if (at && (at + pd).trim().length > 46) { out.push(at.trim()); at = ''; } at += pd; });
    if (at.trim()) out.push(at.trim());
    return out;
  }
  /** Cria o texto dos slides só com as respostas do povo marcadas no texto completo (T:, R., Todos:, A assembleia aclama:) */
  function slidesDasRespostas(completo, titulo) {
    const L = String(completo || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean), resp = [];
    let padre = '';
    for (let i = 0; i < L.length; i++) {
      const mk = marcaDoPovo(L[i]);
      if (!mk) { padre = L[i]; continue; }
      let corpo = L[i].slice(mk.length).trim();
      if (!corpo && L[i + 1]) { corpo = L[i + 1].slice(marcaDoPovo(L[i + 1]).length).trim(); i++; }
      const mf = /(mist[ée]rio da f[ée][^.!]*[.!]?)\s*$/i.exec(padre);
      if (corpo) resp.push({ t: corpo, mf: mf ? mf[1].trim() : '' });
      padre = '';
    }
    if (!resp.length) return { texto: '', n: 0, longas: 0 };
    let txt = titulo ? '# ' + titulo.trim() + '\n' : '';
    resp.forEach(function (r, i) {
      if (i) txt += (r.mf && resp[i - 1].mf) ? '\n\n' : '\n\n---\n\n';
      if (r.mf) txt += '> Padre: ' + r.mf + '\n';
      txt += quebrarResposta(r.t).map(function (x) { return '*' + x; }).join('\n');
    });
    return { texto: txt, n: resp.length, longas: resp.filter(function (r) { return r.t.split(' ').length > 30; }).length };
  }
  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  }
  /** chave para reconhecer o mesmo conteúdo já guardado (ignora acentos, pontuação e quebras) */
  function chaveTexto(texto) { return normalizar(textoPuro(texto)); }

  /* ───────────── texto → desenho do slide (formas, tamanhos) ───────────── */
  const maius = function (t) { return t.toLocaleUpperCase('pt-BR'); };

  /** Maior tamanho que cabe na caixa. evitarQuebra = quantos degraus (48→44→40…) aceita descer
      se isso fizer cada verso caber inteiro na sua linha — como nos modelos. 0 = sempre o maior. */
  function escolherTamanho(linhas, larguraPt, alturaPt, lista, entrelinha, evitarQuebra) {
    let ult = null, cabe = null;
    for (let i = 0; i < lista.length; i++) {
      const pt = lista[i];
      let n = 0;
      for (const l of linhas) n += l.vazia ? 1 : contarLinhas(l.texto, l.b, pt, larguraPt);
      ult = { pt: pt, n: n, i: i };
      if (n * pt * FATOR_LINHA * entrelinha > alturaPt) continue;
      if (!cabe) cabe = ult;
      if (!evitarQuebra || n === linhas.length) return ult;          // cabe e nenhum verso quebra
      if (i - cabe.i >= evitarQuebra) break;                          // já desceu o permitido: fica com o maior
    }
    if (cabe) return cabe;
    ult.estourou = true;
    return ult;
  }

  /** modelo de slide → desenho { branco, pt, estourou, formas:[…] } */
  function desenharSlide(s, o) {
    o = Object.assign({ max: 48, maiusc: true, tudoNegrito: false, evitarQuebra: 0 }, o || {});
    if (s.branco) return { branco: true, pt: 0, formas: [] };
    const formas = [];
    const up = function (t) { return o.maiusc ? maius(t) : t; };
    const linhas = s.linhas.map(function (l) {
      if (l.k === 'v') return { k: 'v', b: false, runs: [] };
      const fala = l.k === 'f';
      return {
        k: l.k,
        b: l.k === 'n' ? (l.b || o.tudoNegrito) : true,
        runs: l.runs.map(function (r) { return { t: fala ? r.t : up(r.t), a: l.k !== 'n' ? true : r.a }; })
      };
    });
    const temCorpo = linhas.some(function (l) { return l.k === 'n'; });
    if (!temCorpo) linhas.forEach(function (l) { if (l.k === 'f') l.b = false; });      // slide só de rubrica: itálico sem negrito
    const larguraPt = (CAIXA.cx - INS.l - INS.r) / EMU_PT;

    // faixa do alto: falas do padre (e títulos acima delas) antes do primeiro verso
    let topo = [], corpo = linhas;
    if (temCorpo) {
      const iCorpo = linhas.findIndex(function (l) { return l.k === 'n'; });
      let ultFala = -1;
      for (let i = 0; i < iCorpo; i++) if (linhas[i].k === 'f') ultFala = i;
      if (ultFala >= 0) {
        topo = linhas.slice(0, ultFala + 1).filter(function (l) { return l.k !== 'v'; });
        corpo = linhas.slice(ultFala + 1);
        while (corpo.length && corpo[0].k === 'v') corpo.shift();
      }
    }

    let yCorpo = CAIXA.y;
    let fundo = (s.credito && s.credito.length) ? FUNDO_COM_CREDITO : FUNDO;
    if (topo.length) {
      const largTopo = (CAIXA.cx - INS_TOPO.l - INS_TOPO.r) / EMU_PT;
      const conta = function (pt) { return topo.reduce(function (n, l) { return n + contarLinhas(l.runs.map(function (r) { return r.t; }).join(''), true, pt, largTopo); }, 0); };
      let ptTopo = (topo.length === 1) ? 40 : 32;
      let n = conta(ptTopo);
      if (ptTopo === 40 && n > 2) { ptTopo = 32; n = conta(32); }
      if (n > 3) { ptTopo = 28; n = conta(28); }
      const cyTopo = Math.round((n * ptTopo * 1.2 + (INS_TOPO.t + INS_TOPO.b) / EMU_PT) * EMU_PT);
      formas.push({
        tipo: 'texto', papel: 'topo', ph: false, x: CAIXA.x, y: Y_TOPO, cx: CAIXA.cx, cy: cyTopo, ancora: 't', ins: INS_TOPO,
        paras: topo.map(function (l) {
          return { algn: l.k === 'f' ? 'l' : 'ctr', esp: 100, pt: ptTopo, runs: l.runs.map(function (r) { return { t: r.t, b: true, i: l.k === 'f', a: true }; }) };
        })
      });
      yCorpo = Y_TOPO + cyTopo + FOLGA_TOPO;
    }

    const cyCorpo = fundo - yCorpo;
    const alturaPt = (cyCorpo - INS.t - INS.b) / EMU_PT;
    const medir = corpo.map(function (l) { return l.k === 'v' ? { vazia: true } : { texto: l.runs.map(function (r) { return r.t; }).join(''), b: l.b }; });
    let lista = TAMANHOS.filter(function (t) { return t <= o.max; });
    if (!lista.length) lista = [TAMANHOS[TAMANHOS.length - 1]];
    if (!temCorpo && corpo.every(function (l) { return l.k === 'f' || l.k === 'v'; })) lista = lista.filter(function (t) { return t <= 40; });   // slide só de rubrica
    const aj = corpo.length ? escolherTamanho(medir, larguraPt, alturaPt, lista, ENTRELINHA, o.evitarQuebra) : { pt: lista[0], n: 0 };
    if (corpo.length) {
      formas.push({
        tipo: 'texto', papel: 'corpo', ph: true, x: CAIXA.x, y: yCorpo, cx: CAIXA.cx, cy: cyCorpo, ancora: 'ctr', ins: INS,
        paras: corpo.map(function (l) {
          return { algn: 'ctr', esp: 150, pt: aj.pt, vazia: l.k === 'v', runs: l.runs.map(function (r) { return { t: r.t, b: l.b, i: l.k === 'f', a: r.a }; }) };
        })
      });
    }
    if (s.credito && s.credito.length) {
      const txt = s.credito.join(' ');
      const largC = (CAIXA.cx - INS.l - INS.r) / EMU_PT;
      let ptC = TAMANHOS_CREDITO[TAMANHOS_CREDITO.length - 1];
      for (const pt of TAMANHOS_CREDITO) if (larguraTexto(txt, false, pt) <= largC) { ptC = pt; break; }
      formas.push({
        tipo: 'texto', papel: 'credito', ph: false, x: CAIXA.x, y: 5925312, cx: CAIXA.cx, cy: 812901, ancora: 'ctr', ins: INS,
        paras: [{ algn: 'r', esp: 100, pt: ptC, runs: [{ t: txt, b: false, i: false, a: true }] }]
      });
    }
    for (const im of s.imagens || []) {
      formas.push({ tipo: 'img', id: im.id, x: Math.round(im.x * EMU_POL), y: Math.round(im.y * EMU_POL), cx: Math.round(im.w * EMU_POL), cy: Math.round(im.h * EMU_POL) });
    }
    return { branco: false, pt: aj.pt, estourou: !!aj.estourou, linhasVisuais: aj.n, formas: formas };
  }

  /** slide de abertura com o nome da celebração (88 pt, negrito) */
  function desenharTitulo(texto, o) {
    o = Object.assign({ maiusc: true }, o || {});
    const linhas = String(texto || '').split('\n').map(function (l) { return l.trim().replace(/\s+/g, ' '); }).filter(Boolean)
      .map(function (l) { return o.maiusc ? maius(l) : l; });
    if (!linhas.length) return null;
    const larguraPt = (CAIXA.cx - INS.l - INS.r) / EMU_PT, alturaPt = (CAIXA.cy - INS.t - INS.b) / EMU_PT;
    const aj = escolherTamanho(linhas.map(function (t) { return { texto: t, b: true }; }), larguraPt, alturaPt, TAMANHOS_TITULO, ENTRELINHA, 0);
    return {
      branco: false, pt: aj.pt, estourou: !!aj.estourou, titulo: true,
      formas: [{
        tipo: 'texto', papel: 'corpo', ph: true, x: CAIXA.x, y: CAIXA.y, cx: CAIXA.cx, cy: CAIXA.cy, ancora: 'ctr', ins: INS,
        paras: linhas.map(function (t) { return { algn: 'ctr', esp: 150, pt: aj.pt, runs: [{ t: t, b: true, i: false, a: !!o.tituloDestaque }] }; })
      }]
    };
  }

  const SLIDE_PRETO = { branco: true, pt: 0, formas: [] };

  /** tira slides pretos do começo e do fim de um item (os de dentro ficam) */
  function apararBrancos(slides) {
    let a = 0, b = slides.length;
    while (a < b && slides[a].branco) a++;
    while (b > a && slides[b - 1].branco) b--;
    return slides.slice(a, b);
  }

  /** Monta a missa inteira.
      partes: [{ k, nome, texto, tudoNegrito }] já na ordem e só as ativas com conteúdo.
      Devolve [{ parte, nome, desenho }] com um slide preto entre as partes (como nos modelos). */
  function montarMissa(titulo, partes, o) {
    o = Object.assign({ max: 48, maiusc: true, evitarQuebra: 0, pretoNoFim: false, pretoEntre: true }, o || {});
    const saida = [];
    const dt = desenharTitulo(titulo, o);
    if (dt) saida.push({ parte: 'titulo', nome: 'Título', desenho: dt });
    let primeira = true;
    for (const p of partes) {
      const slides = apararBrancos(parseTexto(p.texto));
      if (!slides.length) continue;
      // nos modelos o título emenda direto na primeira parte; entre as demais há um slide preto
      if (o.pretoEntre && saida.length && !(primeira && dt)) saida.push({ parte: p.k, nome: p.nome, desenho: SLIDE_PRETO, separador: true });
      primeira = false;
      for (const s of slides) saida.push({ parte: p.k, nome: p.nome, desenho: desenharSlide(s, { max: o.max, maiusc: o.maiusc, evitarQuebra: o.evitarQuebra, tudoNegrito: !!p.tudoNegrito }) });
    }
    if (o.pretoNoFim && saida.length) saida.push({ parte: 'fim', nome: 'Fim', desenho: SLIDE_PRETO, separador: true });
    return saida;
  }

  /* ───────────── desenho → XML do .pptx ───────────── */
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  function esc(s) {
    return String(s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escAttr(s) { return esc(s).replace(/"/g, '&quot;'); }

  let COR_DESTAQUE = null;
  function xmlRPr(tag, r, pt, ph) {
    let attrs = 'lang="pt-BR" sz="' + Math.round(pt * 100) + '" b="' + (r.b ? 1 : 0) + '" i="' + (r.i ? 1 : 0) + '"';
    let filhos = '';
    if (r.a) filhos += COR_DESTAQUE ? '<a:solidFill><a:srgbClr val="' + COR_DESTAQUE + '"/></a:solidFill>' : '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill>';
    else if (!ph) filhos += '<a:solidFill><a:schemeClr val="lt1"/></a:solidFill>';
    if (!ph) {
      attrs += ' u="none" strike="noStrike" cap="none"';
      filhos += '<a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/><a:sym typeface="Arial"/>';
    }
    return filhos ? '<a:' + tag + ' ' + attrs + '>' + filhos + '</a:' + tag + '>' : '<a:' + tag + ' ' + attrs + '/>';
  }
  function xmlPara(p, ph) {
    const ppr = '<a:pPr marL="0" lvl="0" indent="0" algn="' + p.algn + '" rtl="0"><a:lnSpc><a:spcPct val="' + (p.esp * 1000) + '"/></a:lnSpc>' +
      '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft><a:buNone/></a:pPr>';
    const runs = p.runs.map(function (r) { return '<a:r>' + xmlRPr('rPr', r, p.pt, ph) + '<a:t>' + esc(r.t) + '</a:t></a:r>'; }).join('');
    const ult = p.runs.length ? p.runs[p.runs.length - 1] : { b: false, i: false, a: false };
    return '<a:p>' + ppr + runs + xmlRPr('endParaRPr', ult, p.pt, ph) + '</a:p>';
  }
  function xmlForma(f, id, rIdImg) {
    const xfrm = '<a:xfrm><a:off x="' + f.x + '" y="' + f.y + '"/><a:ext cx="' + f.cx + '" cy="' + f.cy + '"/></a:xfrm>';
    if (f.tipo === 'img') {
      return '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="Imagem ' + id + '"/><p:cNvPicPr preferRelativeResize="0"/><p:nvPr/></p:nvPicPr>' +
        '<p:blipFill><a:blip r:embed="' + rIdImg + '"><a:alphaModFix/></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill>' +
        '<p:spPr>' + xfrm + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr></p:pic>';
    }
    const nome = f.papel === 'corpo' ? 'Texto' : (f.papel === 'topo' ? 'Rubrica' : 'Crédito');
    const nv = f.ph
      ? '<p:nvSpPr><p:cNvPr id="' + id + '" name="' + nome + ' ' + id + '"/><p:cNvSpPr txBox="1"><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>'
      : '<p:nvSpPr><p:cNvPr id="' + id + '" name="' + nome + ' ' + id + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>';
    const body = '<a:bodyPr spcFirstLastPara="1" wrap="square" lIns="' + f.ins.l + '" tIns="' + f.ins.t + '" rIns="' + f.ins.r + '" bIns="' + f.ins.b +
      '" anchor="' + f.ancora + '" anchorCtr="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>';
    return '<p:sp>' + nv + '<p:spPr>' + xfrm + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>' +
      '<p:txBody>' + body + f.paras.map(function (p) { return xmlPara(p, f.ph); }).join('') + '</p:txBody></p:sp>';
  }
  /** XML de um slide. mapaImg: id da imagem → rId dentro do slide */
  function xmlSlide(d, mapaImg) {
    let id = 1; let formas = '';
    for (const f of d.formas) {
      if (f.tipo === 'img' && !(mapaImg && mapaImg[f.id])) continue;
      id++;
      formas += xmlForma(f, id, mapaImg && mapaImg[f.id]);
    }
    return XML + '<p:sld ' + NS + '><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
      '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
      formas + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }

  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const CT = 'application/vnd.openxmlformats-officedocument.presentationml.';
  const MIME_PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

  /** Gera o arquivo .pptx.
      desenhos: lista de desenhos de slide; opt: { JSZip, modelo, imagens: {id:{bytes:Uint8Array, ext:'png'|'jpeg'}}, titulo, tipo:'blob'|'nodebuffer'|'uint8array' } */
  function gerarPptx(desenhos, opt) {
    COR_DESTAQUE = /^[0-9A-Fa-f]{6}$/.test(opt.corDestaque || '') ? opt.corDestaque.toUpperCase() : null;   // cor dos títulos e falas (padrão: azul do modelo)
    const zip = new opt.JSZip();
    const por = function (nome, dados) { zip.file(nome, dados, { createFolders: false }); };   // sem entradas de pasta no zip
    const m = opt.modelo;
    const imgs = opt.imagens || {};
    const usadas = []; const arquivoImg = {};
    desenhos.forEach(function (d) {
      d.formas.forEach(function (f) {
        if (f.tipo === 'img' && imgs[f.id] && !arquivoImg[f.id]) { usadas.push(f.id); arquivoImg[f.id] = 'image' + usadas.length + '.' + (imgs[f.id].ext === 'png' ? 'png' : 'jpeg'); }
      });
    });
    const exts = {};
    usadas.forEach(function (id) { exts[imgs[id].ext === 'png' ? 'png' : 'jpeg'] = true; });

    let ct = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">';
    if (exts.png) ct += '<Default Extension="png" ContentType="image/png"/>';
    if (exts.jpeg) ct += '<Default Extension="jpeg" ContentType="image/jpeg"/>';
    ct += '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/ppt/presentation.xml" ContentType="' + CT + 'presentation.main+xml"/>' +
      '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="' + CT + 'slideMaster+xml"/>';
    for (let i = 1; i <= 3; i++) ct += '<Override PartName="/ppt/slideLayouts/slideLayout' + i + '.xml" ContentType="' + CT + 'slideLayout+xml"/>';
    for (let i = 1; i <= desenhos.length; i++) ct += '<Override PartName="/ppt/slides/slide' + i + '.xml" ContentType="' + CT + 'slide+xml"/>';
    ct += '<Override PartName="/ppt/presProps.xml" ContentType="' + CT + 'presProps+xml"/>' +
      '<Override PartName="/ppt/viewProps.xml" ContentType="' + CT + 'viewProps+xml"/>' +
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      '<Override PartName="/ppt/tableStyles.xml" ContentType="' + CT + 'tableStyles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
    por('[Content_Types].xml', ct);

    por('_rels/.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="ppt/presentation.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="' + REL + '/extended-properties" Target="docProps/app.xml"/></Relationships>');

    const agora = (opt.agora || new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
    por('docProps/core.xml', XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(opt.titulo || 'Missa') + '</dc:title><dc:creator>Slides da Missa</dc:creator>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + agora + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + agora + '</dcterms:modified></cp:coreProperties>');
    por('docProps/app.xml', XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<TotalTime>0</TotalTime><Application>Slides da Missa</Application><PresentationFormat>Widescreen</PresentationFormat><Slides>' + desenhos.length +
      '</Slides><Notes>0</Notes><HiddenSlides>0</HiddenSlides><ScaleCrop>false</ScaleCrop></Properties>');

    let ids = '', rels = '<Relationship Id="rId1" Type="' + REL + '/slideMaster" Target="slideMasters/slideMaster1.xml"/>';
    for (let i = 1; i <= desenhos.length; i++) {
      ids += '<p:sldId id="' + (255 + i) + '" r:id="rId' + (i + 1) + '"/>';
      rels += '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '/slide" Target="slides/slide' + i + '.xml"/>';
    }
    const n = desenhos.length + 1;
    rels += '<Relationship Id="rId' + (n + 1) + '" Type="' + REL + '/presProps" Target="presProps.xml"/>' +
      '<Relationship Id="rId' + (n + 2) + '" Type="' + REL + '/viewProps" Target="viewProps.xml"/>' +
      '<Relationship Id="rId' + (n + 3) + '" Type="' + REL + '/theme" Target="theme/theme1.xml"/>' +
      '<Relationship Id="rId' + (n + 4) + '" Type="' + REL + '/tableStyles" Target="tableStyles.xml"/>';
    por('ppt/presentation.xml', XML + '<p:presentation ' + NS + ' strictFirstAndLastChars="0" saveSubsetFonts="1" autoCompressPictures="0">' +
      '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
      (ids ? '<p:sldIdLst>' + ids + '</p:sldIdLst>' : '') +
      '<p:sldSz cx="' + SLD.cx + '" cy="' + SLD.cy + '"/><p:notesSz cx="6858000" cy="9144000"/>' + m.defaultTextStyle + '</p:presentation>');
    por('ppt/_rels/presentation.xml.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>');
    por('ppt/presProps.xml', m.presProps);
    por('ppt/viewProps.xml', m.viewProps);
    por('ppt/tableStyles.xml', m.tableStyles);
    por('ppt/theme/theme1.xml', m.tema);
    por('ppt/slideMasters/slideMaster1.xml', m.master);
    por('ppt/slideMasters/_rels/slideMaster1.xml.rels', m.masterRels);
    m.layouts.forEach(function (x, i) {
      por('ppt/slideLayouts/slideLayout' + (i + 1) + '.xml', x);
      por('ppt/slideLayouts/_rels/slideLayout' + (i + 1) + '.xml.rels', m.layoutRels);
    });
    desenhos.forEach(function (d, i) {
      const mapa = {}; let r = 1;
      let srels = '<Relationship Id="rId1" Type="' + REL + '/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>';
      d.formas.forEach(function (f) {
        if (f.tipo === 'img' && arquivoImg[f.id] && !mapa[f.id]) {
          r++; mapa[f.id] = 'rId' + r;
          srels += '<Relationship Id="rId' + r + '" Type="' + REL + '/image" Target="../media/' + arquivoImg[f.id] + '"/>';
        }
      });
      por('ppt/slides/slide' + (i + 1) + '.xml', xmlSlide(d, mapa));
      por('ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + srels + '</Relationships>');
    });
    usadas.forEach(function (id) { por('ppt/media/' + arquivoImg[id], imgs[id].bytes); });
    const tipo = opt.tipo || 'blob';
    const go = { type: tipo, compression: 'DEFLATE', compressionOptions: { level: 6 } };
    if (tipo === 'blob') go.mimeType = MIME_PPTX;
    return zip.generateAsync(go);
  }

  /* ───────────── leitura de um .pptx antigo ───────────── */
  function filhos(n, local) {
    const r = [];
    for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && (!local || c.localName === local)) r.push(c);
    return r;
  }
  function filho(n, local) {
    for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && c.localName === local) return c;
    return null;
  }
  function descendentes(n, local, acc) {
    acc = acc || [];
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1) continue;
      if (c.localName === local) acc.push(c);
      descendentes(c, local, acc);
    }
    return acc;
  }
  function attr(n, nome) { const v = n && n.getAttribute ? n.getAttribute(nome) : null; return v == null ? '' : v; }
  function attrR(n, nome) {                                   // atributo r:embed / r:id (com ou sem suporte a namespace)
    if (!n) return '';
    let v = n.getAttribute('r:' + nome);
    if (!v && n.getAttributeNS) v = n.getAttributeNS(REL, nome);
    return v || '';
  }
  function parseXml(txt, Parser) { return new Parser().parseFromString(txt, 'application/xml'); }
  function lerRels(txt, Parser) {
    const m = {};
    if (!txt) return m;
    const d = parseXml(txt, Parser);
    descendentes(d, 'Relationship').forEach(function (r) { m[attr(r, 'Id')] = { tipo: attr(r, 'Type').split('/').pop(), alvo: attr(r, 'Target') }; });
    return m;
  }
  function resolverCaminho(base, alvo) {
    if (alvo[0] === '/') return alvo.slice(1);
    const partes = base.split('/'); partes.pop();
    alvo.split('/').forEach(function (p) { if (p === '..') partes.pop(); else if (p !== '.') partes.push(p); });
    return partes.join('/');
  }
  function ehAzul(hex) {
    if (!/^[0-9A-Fa-f]{6}$/.test(hex || '')) return false;
    const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    return b >= 120 && b - r >= 40 && b >= g;
  }
  function corDoRPr(rpr, tema) {
    if (!rpr) return '';
    const sf = filho(rpr, 'solidFill');
    if (!sf) return '';
    const s = filho(sf, 'srgbClr'); if (s) return attr(s, 'val').toUpperCase();
    const sc = filho(sf, 'schemeClr');
    if (sc) { const v = attr(sc, 'val'); const mapa = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }; return (tema[mapa[v] || v] || '').toUpperCase(); }
    return '';
  }
  function hashBytes(u8) {                                   // FNV-1a 32 bits → identifica imagens repetidas
    let h = 0x811c9dc5;
    for (let i = 0; i < u8.length; i++) { h ^= u8[i]; h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36) + u8.length.toString(36);
  }

  /** extrai as linhas de uma forma de texto */
  function linhasDaForma(sp, tema) {
    const tx = filho(sp, 'txBody');
    const out = [];
    if (!tx) return out;
    filhos(tx, 'p').forEach(function (p) {
      const ppr = filho(p, 'pPr');
      const algn = ppr ? attr(ppr, 'algn') : '';
      let atual = { algn: algn, runs: [] };
      for (let c = p.firstChild; c; c = c.nextSibling) {
        if (c.nodeType !== 1) continue;
        if (c.localName === 'r' || c.localName === 'fld') {
          const rpr = filho(c, 'rPr');
          const t = filho(c, 't');
          const txt = t ? (t.textContent || '') : '';
          const sz = rpr && attr(rpr, 'sz') ? parseInt(attr(rpr, 'sz'), 10) / 100 : 0;
          atual.runs.push({ t: txt, b: rpr ? attr(rpr, 'b') === '1' : false, i: rpr ? attr(rpr, 'i') === '1' : false, a: ehAzul(corDoRPr(rpr, tema)), sz: sz });
        } else if (c.localName === 'br') {
          out.push(atual); atual = { algn: algn, runs: [] };
        }
      }
      out.push(atual);
    });
    return out;
  }
  function limparRuns(runs) {
    // junta runs vizinhos de mesmo estilo, normaliza espaços
    const j = [];
    runs.forEach(function (r) {
      const t = r.t.replace(/[   \t\u000B]/g, ' ');
      if (!t) return;
      const u = j[j.length - 1];
      if (u && u.a === r.a) { u.t += t; u.b = u.b && (r.b || !t.trim()); u.i = u.i && (r.i || !t.trim()); u.temTexto = u.temTexto || !!t.trim(); }
      else j.push({ t: t, a: r.a, b: r.b, i: r.i, temTexto: !!t.trim() });
    });
    return j;
  }
  /** linha crua (runs com estilo) → linha do modelo. noTopo: veio de uma caixa separada no alto do slide */
  function converterLinha(l, noTopo) {
    const comTexto = l.runs.filter(function (r) { return r.t.trim(); });
    if (!comTexto.length) return { k: 'v', b: false, runs: [] };
    const todoAzul = comTexto.every(function (r) { return r.a; });
    const todoNegrito = comTexto.every(function (r) { return r.b; });
    const todoItalico = comTexto.every(function (r) { return r.i; });
    let runs = limparRuns(l.runs).map(function (r) { return { t: r.t.replace(/\s+/g, ' '), a: r.a }; });
    // apara espaços nas pontas da linha
    if (runs.length) { runs[0].t = runs[0].t.replace(/^\s+/, ''); runs[runs.length - 1].t = runs[runs.length - 1].t.replace(/\s+$/, ''); }
    runs = runs.filter(function (r) { return r.t; });
    if (!runs.length) return { k: 'v', b: false, runs: [] };
    const texto = runs.map(function (r) { return r.t; }).join('');
    if (noTopo) {
      const fala = l.algn === 'l' || todoItalico;
      return { k: fala ? 'f' : 't', b: true, runs: [{ t: texto, a: false }] };
    }
    if (todoAzul && todoItalico) return { k: 'f', b: true, runs: [{ t: texto, a: false }] };
    if (todoAzul) return { k: 't', b: true, runs: [{ t: texto, a: false }] };
    // o espaço entre um trecho azul e o resto fica fora das chaves
    runs.forEach(function (r, i) {
      if (r.a && /\s$/.test(r.t) && runs[i + 1]) { runs[i + 1].t = ' ' + runs[i + 1].t; r.t = r.t.replace(/\s+$/, ''); }
    });
    return { k: 'n', b: todoNegrito, runs: runs.filter(function (r) { return r.t; }) };
  }

  /** Lê um .pptx (ArrayBuffer/Uint8Array). Devolve { slides:[modelo + szMax], imagens:{id:{bytes,ext}} } */
  async function lerPptx(dados, dep) {
    const zip = await dep.JSZip.loadAsync(dados);
    const P = dep.DOMParser;
    const txt = async function (c) { const f = zip.file(c); return f ? f.async('string') : ''; };
    const presXml = await txt('ppt/presentation.xml');
    if (!presXml) throw new Error('Este arquivo não parece ser uma apresentação .pptx.');
    const pres = parseXml(presXml, P);
    const prels = lerRels(await txt('ppt/_rels/presentation.xml.rels'), P);
    const tema = {};
    const arqTema = Object.keys(prels).map(function (k) { return prels[k]; }).filter(function (r) { return r.tipo === 'theme'; })[0];
    const temaXml = await txt(arqTema ? resolverCaminho('ppt/presentation.xml', arqTema.alvo) : 'ppt/theme/theme1.xml');
    if (temaXml) {
      const esquema = descendentes(parseXml(temaXml, P), 'clrScheme')[0];
      if (esquema) filhos(esquema).forEach(function (c) {
        const s = filho(c, 'srgbClr') || filho(c, 'sysClr');
        if (s) tema[c.localName] = attr(s, 'val') || attr(s, 'lastClr');
      });
    }
    const sz = descendentes(pres, 'sldSz')[0];
    const W = sz ? +attr(sz, 'cx') : SLD.cx, H = sz ? +attr(sz, 'cy') : SLD.cy;
    const ordem = descendentes(pres, 'sldId').map(function (s) { return prels[attrR(s, 'id')]; }).filter(Boolean)
      .map(function (r) { return resolverCaminho('ppt/presentation.xml', r.alvo); });

    const slides = []; const imagens = {};
    for (const caminho of ordem) {
      const xml = await txt(caminho);
      if (!xml) continue;
      const doc = parseXml(xml, P);
      const arvore = descendentes(doc, 'spTree')[0];
      const nomeArq = caminho.split('/').pop();
      const srels = lerRels(await txt(caminho.replace(nomeArq, '_rels/' + nomeArq + '.rels')), P);
      const formas = []; const fotos = [];
      const visita = function (no) {
        filhos(no).forEach(function (el) {
          if (el.localName === 'grpSp') { visita(el); return; }
          const xfrm = descendentes(el, 'xfrm')[0];
          let geo = null;
          if (xfrm) { const off = filho(xfrm, 'off'), ext = filho(xfrm, 'ext'); if (off && ext) geo = { x: +attr(off, 'x'), y: +attr(off, 'y'), cx: +attr(ext, 'cx'), cy: +attr(ext, 'cy') }; }
          if (el.localName === 'sp') {
            const ph = descendentes(el, 'ph')[0];
            const linhas = linhasDaForma(el, tema);
            const temTexto = linhas.some(function (l) { return l.runs.some(function (r) { return r.t.trim(); }); });
            if (temTexto) formas.push({ geo: geo, ph: ph ? (attr(ph, 'type') || 'body') : '', linhas: linhas });
          } else if (el.localName === 'pic') {
            const blip = descendentes(el, 'blip')[0];
            const rid = attrR(blip, 'embed');
            if (rid && srels[rid] && geo) fotos.push({ alvo: resolverCaminho(caminho, srels[rid].alvo), geo: geo });
          }
        });
      };
      if (arvore) visita(arvore);

      const modelo = novoSlide(); let szMax = 0;
      formas.forEach(function (f) { f.linhas.forEach(function (l) { l.runs.forEach(function (r) { if (r.t.trim() && r.sz > szMax) szMax = r.sz; }); }); });
      if (formas.length) {
        const nChars = function (f) { return f.linhas.reduce(function (n, l) { return n + l.runs.reduce(function (m, r) { return m + r.t.trim().length; }, 0); }, 0); };
        const ehPh = function (f) { return /^(title|ctrTitle|body|subTitle)$/.test(f.ph); };
        const cand = formas.filter(ehPh);
        const principal = (cand.length ? cand : formas).slice().sort(function (a, b) { return nChars(b) - nChars(a); })[0];
        const centroY = function (f) { return f.geo ? f.geo.y + f.geo.cy / 2 : H / 2; };
        const cPrincipal = centroY(principal);
        const topo = [], antes = [], depois = [], credito = [];
        formas.forEach(function (f) {
          if (f === principal) return;
          const c = centroY(f);
          if (f.geo && f.geo.y >= H * 0.75 && c > cPrincipal) credito.push(f);
          else if (c < H * 0.34 && c < cPrincipal) topo.push(f);
          else if (c < cPrincipal) antes.push(f);
          else depois.push(f);
        });
        const porY = function (a, b) { return (a.geo ? a.geo.y : 0) - (b.geo ? b.geo.y : 0); };
        topo.sort(porY); antes.sort(porY); depois.sort(porY); credito.sort(porY);
        topo.forEach(function (f) { f.linhas.forEach(function (l) { const c = converterLinha(l, true); if (c.k !== 'v') modelo.linhas.push(c); }); });
        antes.concat([principal], depois).forEach(function (f) { f.linhas.forEach(function (l) { modelo.linhas.push(converterLinha(l, false)); }); });
        credito.forEach(function (f) { f.linhas.forEach(function (l) { const t = l.runs.map(function (r) { return r.t; }).join('').replace(/\s+/g, ' ').trim(); if (t) modelo.credito.push(t); }); });
        // limpa vazias: pontas e repetidas
        const ls = [];
        modelo.linhas.forEach(function (l) { if (l.k === 'v' && (!ls.length || ls[ls.length - 1].k === 'v')) return; ls.push(l); });
        while (ls.length && ls[ls.length - 1].k === 'v') ls.pop();
        modelo.linhas = ls;
      }
      for (const ft of fotos) {
        const arq = zip.file(ft.alvo);
        if (!arq) continue;
        const ext = (ft.alvo.split('.').pop() || '').toLowerCase();
        if (!/^(png|jpe?g)$/.test(ext)) continue;
        const bytes = await arq.async('uint8array');
        const id = 'i' + hashBytes(bytes);
        imagens[id] = { bytes: bytes, ext: ext === 'png' ? 'png' : 'jpeg' };
        const pol = function (v) { return Math.round(v / EMU_POL * 1000) / 1000; };
        modelo.imagens.push({ id: id, x: pol(ft.geo.x * SLD.cx / W), y: pol(ft.geo.y * SLD.cy / H), w: pol(ft.geo.cx * SLD.cx / W), h: pol(ft.geo.cy * SLD.cy / H) });
      }
      modelo.branco = !modelo.linhas.length && !modelo.credito.length && !modelo.imagens.length;
      modelo.szMax = szMax;
      slides.push(modelo);
    }
    return { slides: slides, imagens: imagens };
  }

  /* ───────────── separar um arquivo antigo em partes da missa ───────────── */
  function textoGrupo(g) { return g.map(function (s) { return s.linhas.map(textoDaLinha).join(' '); }).join(' '); }

  // partes reconhecidas pelo próprio texto (na ordem da missa)
  const ANCORAS = [
    { k: 'oracao_inicial', t: function (g) { return g.tem('ORACAO VOCACIONAL'); } },
    { k: 'ato_penitencial', t: function (g) { return g.tem('KYRIE') || g.tem('ELEISON') || g.comeca('CONFESSO A DEUS'); } },
    { k: 'gloria', t: function (g) { return g.comeca('GLORIA'); } },
    { k: 'creio', t: function (g) { return g.comeca('CREIO'); } },
    { k: 'dizimista', t: function (g) { return g.tem('DIZIMISTA'); } },
    { k: 'prefacio', t: function (g) { return g.comeca('RECEBA O SENHOR'); }, estende: 1 },
    { k: 'santo', t: function (g) { return g.comeca('SANTO') && g.tem('HOSANA'); } },
    { k: 'oracao_eucaristica', t: function (g) { return g.tem('ORACAO EUCARISTICA'); }, estende: 3 },
    { k: 'rito_comunhao', t: function (g, prox) { return g.comeca('PAI NOSSO') || (g.n === 'AMEM' && prox && prox.comeca('PAI NOSSO')); }, estende: 1 },
    { k: 'cordeiro', t: function (g) { return g.comeca('CORDEIRO DE DEUS') || g.comeca('AGNUS DEI'); } },
    { k: 'nao_sou_digno', t: function (g) { return g.tem('NAO SOU DIGNO'); } },
    { k: 'comunhao_espiritual', t: function (g) { return g.tem('COMUNHAO ESPIRITUAL') || g.tem('MOMENTO DA COMUNHAO'); } },
    { k: 'consagracao', t: function (g) { return g.tem('CONSAGRA') && (g.tem('MARIA') || g.tem('NOSSA SENHORA')); } }
  ];
  // partes reconhecidas pela posição entre as âncoras (cantos e textos do dia)
  const POSICIONAIS = [
    { k: 'entrada', longo: true },
    { k: 'ato_penitencial', chaves: ['PIEDADE', 'PERDAO', 'MISERICORDIA'], peso: -1 },
    { k: 'gloria', chaves: ['GLORIA'], longo: true, peso: -1 },
    { k: 'palavra', curto: true, peso: -0.5 },
    { k: 'salmo', curto: true },
    { k: 'aclamacao', curto: true, chaves: ['ALELUIA'], peso: 0.1 },
    { k: 'preces', curto: true },
    { k: 'ofertorio', longo: true },
    { k: 'santo', chaves: ['SANTO'], peso: -1 },
    { k: 'cordeiro', chaves: ['CORDEIRO'], peso: -1 },
    { k: 'comunhao', longo: true, peso: 0.1 },
    { k: 'pos_comunhao', peso: -2 },
    { k: 'final' }
  ];
  const ORDEM = PARTES.map(function (p) { return p.k; });
  const idx = function (k) { return ORDEM.indexOf(k); };

  function nomeBonito(t) {
    // "HOJE É TEMPO DE LOUVAR A DEUS," → "Hoje é tempo de louvar a Deus"
    let s = String(t || '').replace(/\s+/g, ' ').trim().replace(/[\s,;:.!…]+$/g, '');
    if (!s) return '';
    if (s === s.toLocaleUpperCase('pt-BR')) {
      s = s.toLocaleLowerCase('pt-BR');
      s = s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
      const proprios = [
        'Sagrados Corações', 'Espírito Santo', 'Nossa Senhora', 'Judas Tadeu', 'João Batista',
        'Deus', 'Senhor', 'Jesus', 'Cristo', 'Maria', 'Pai', 'Filho', 'Espírito', 'Igreja',
        'Virgem', 'José', 'Trindade', 'Cordeiro', 'Salvador', 'Redentor', 'Messias', 'Emanuel',
        'Javé', 'Yahweh', 'Jerusalém', 'Galileia', 'Belém', 'Nazaré', 'Israel', 'Sião', 'Jordão',
        'Sinai', 'Calvário', 'Gólgota', 'Tabor', 'Emaús', 'Betânia', 'Cafarnaum', 'Judeia',
        'Samaria', 'Egito', 'Babilônia', 'Roma', 'Páscoa', 'Natal', 'Pentecostes', 'Advento',
        'Quaresma', 'Eucaristia', 'Evangelho', 'Bíblia', 'Aleluia', 'Hosana', 'Amém',
        'Pedro', 'Paulo', 'João', 'Tiago', 'Mateus', 'Marcos', 'Lucas', 'Davi', 'Abraão',
        'Moisés', 'Elias', 'Isaías', 'Gabriel', 'Miguel', 'Rafael', 'Imaculada Conceição', 'Senhora Aparecida',
        'Fátima', 'Guadalupe', 'Lourdes', 'Francisco', 'Antônio', 'Teresinha', 'Rita',
        'São Bento', 'Santa Clara',
        'Agostinho', 'Expedito', 'Sebastião', 'Jorge', 'Lúcia', 'Mônica', 'Helena',
        'Ana', 'Joaquim'
      ];
      proprios.forEach(function (p) {
        s = s.replace(new RegExp('(^|[^\\p{L}])' + p.toLocaleLowerCase('pt-BR') + '(?![\\p{L}])', 'giu'), function (m, a) { return a + p; });
      });
    }
    return s.length > 70 ? s.slice(0, 67).replace(/\s+\S*$/, '') + '…' : s;
  }

  /** slides lidos → blocos por parte da missa: [{ parte, texto, nSlides, nome, titulo? }] */
  function classificar(slides) {
    // 1) grupos = sequências de slides com conteúdo, separadas por slides pretos
    const grupos = []; let g = null;
    slides.forEach(function (s) {
      if (s.branco) { g = null; return; }
      if (!g) { g = []; grupos.push(g); }
      g.push(s);
    });
    let titulo = '';
    if (grupos.length) {
      const s0 = grupos[0][0];
      const linhas0 = s0.linhas.filter(function (l) { return l.k !== 'v'; });
      const txt0 = linhas0.map(textoDaLinha).join(' ');
      const prox = grupos[0][1];
      const proxTitulo = prox && prox.linhas.length && prox.linhas[0].k === 't';
      if (linhas0.length <= 2 && txt0.length <= 80 && linhas0.every(function (l) { return l.k === 'n'; }) && (s0.szMax >= 60 || proxTitulo)) {
        titulo = linhas0.map(textoDaLinha).join('\n');
        grupos[0] = grupos[0].slice(1);
        if (!grupos[0].length) grupos.shift();
      }
    }
    const G = grupos.map(function (slidesG) {
      const n = normalizar(textoGrupo(slidesG));
      const n1 = normalizar(slidesG[0].linhas.map(textoDaLinha).join(' '));
      return {
        slides: slidesG, n: n, parte: '', ancora: false,
        tem: function (x) { return (' ' + n + ' ').indexOf(x) >= 0; },
        comeca: function (x) { return n.indexOf(x) === 0 || n1.indexOf(x) === 0; }
      };
    });
    // 2) âncoras, respeitando a ordem da missa
    let ult = -1;
    G.forEach(function (gr, i) {
      for (const a of ANCORAS) {
        const ia = idx(a.k);
        if (ia <= ult) continue;
        if (a.t(gr, G[i + 1])) { gr.parte = a.k; gr.ancora = true; gr.estende = a.estende || 0; ult = ia; break; }
      }
    });
    // sem rótulo "Oração Eucarística": o primeiro grupo curto depois do Santo abre o bloco
    const iSanto = G.findIndex(function (x) { return x.parte === 'santo'; });
    const iRito = G.findIndex(function (x) { return x.parte === 'rito_comunhao'; });
    if (iSanto >= 0 && iRito > iSanto + 1 && !G.some(function (x) { return x.parte === 'oracao_eucaristica'; })) {
      const c = G[iSanto + 1];
      if (!c.ancora && c.slides.length <= 3) { c.parte = 'oracao_eucaristica'; c.ancora = true; c.estende = 3; }
    }
    // 3) blocos de várias respostas (prefácio, oração eucarística, rito da comunhão) engolem os grupos curtos seguintes
    for (let i = 0; i < G.length; i++) {
      if (!G[i].ancora || !G[i].estende) continue;
      for (let j = i + 1; j < G.length && !G[j].ancora && G[j].slides.length <= G[i].estende; j++) { G[j].parte = G[i].parte; G[j].junta = true; }
    }
    // 4) o que sobrou: decide pela posição entre as âncoras
    let i = 0;
    while (i < G.length) {
      if (G[i].parte) { i++; continue; }
      let j = i;
      while (j < G.length && !G[j].parte) j++;
      let antes = -1, depois = ORDEM.length;
      for (let a = i - 1; a >= 0; a--) if (G[a].parte) { antes = idx(G[a].parte); break; }
      for (let b = j; b < G.length; b++) if (G[b].parte) { depois = idx(G[b].parte); break; }
      const cand = POSICIONAIS.filter(function (p) { const ip = idx(p.k); return ip > antes && ip < depois; });
      const run = G.slice(i, j);
      const nota = function (gr, p) {
        let v = 1 + (p.peso || 0);
        if (p.curto) v += gr.slides.length === 1 ? 2 : -1;
        if (p.longo) v += gr.slides.length >= 2 ? 2 : -1;
        if (p.chaves && p.chaves.some(function (c) { return gr.tem(c); })) v += 4;
        return v;
      };
      // alinhamento que preserva a ordem (programação dinâmica)
      const n = run.length, m = cand.length;
      const f = []; for (let a = 0; a <= n; a++) { f.push(new Array(m + 1).fill(0)); }
      for (let a = 1; a <= n; a++) for (let b = 1; b <= m; b++) {
        f[a][b] = Math.max(f[a - 1][b], f[a][b - 1], f[a - 1][b - 1] + nota(run[a - 1], cand[b - 1]));
      }
      let a = n, b = m;
      while (a > 0 && b > 0) {
        if (f[a][b] === f[a - 1][b - 1] + nota(run[a - 1], cand[b - 1]) && f[a][b] > f[a - 1][b] && f[a][b] >= f[a][b - 1]) { run[a - 1].parte = cand[b - 1].k; a--; b--; }
        else if (f[a][b] === f[a][b - 1]) b--;
        else a--;
      }
      run.forEach(function (gr) { if (!gr.parte) gr.parte = 'outro'; });
      i = j;
    }
    // 5) monta os blocos (juntando os grupos das partes de várias respostas)
    const blocos = [];
    G.forEach(function (gr) {
      const u = blocos[blocos.length - 1];
      if (gr.junta && u && u.parte === gr.parte) { u.slides.push({ branco: true, linhas: [], credito: [], imagens: [] }); gr.slides.forEach(function (s) { u.slides.push(s); }); }
      else blocos.push({ parte: gr.parte, slides: gr.slides.slice() });
    });
    blocos.forEach(function (b) {
      b.texto = serializar(b.slides);
      b.nSlides = b.slides.length;
      b.nome = nomeDoBloco(b);
    });
    return { titulo: titulo, blocos: blocos };
  }

  function nomeDoBloco(b) {
    const s0 = b.slides[0];
    const tit = s0.linhas.filter(function (l) { return l.k === 't'; })[0];
    const primeira = s0.linhas.filter(function (l) { return l.k === 'n'; })[0] || s0.linhas.filter(function (l) { return l.k !== 'v'; })[0];
    const fixos = {
      creio: 'Creio', prefacio: 'Oferendas e Prefácio', rito_comunhao: 'Amém, Pai-Nosso e Paz', nao_sou_digno: 'Senhor, eu não sou digno',
      comunhao_espiritual: 'Comunhão espiritual', dizimista: 'Oração do dizimista', oracao_inicial: 'Oração vocacional'
    };
    if (b.parte === 'oracao_eucaristica' || b.parte === 'consagracao') {
      if (tit) {
        const t = textoDaLinha(tit).replace(/\s+/g, ' ').trim();
        const m = /^(.*?)\s+([IVX]+)$/.exec(t);                                  // preserva o numeral romano
        return m ? tituloCapitalizado(m[1]) + ' ' + m[2] : tituloCapitalizado(t);
      }
      return b.parte === 'oracao_eucaristica' ? 'Oração Eucarística' : 'Consagração a Nossa Senhora';
    }
    if (fixos[b.parte]) return fixos[b.parte];
    return nomeBonito(primeira ? textoDaLinha(primeira) : '') || 'Sem nome';
  }
  function tituloCapitalizado(t) {
    const menores = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, a: 1, o: 1, ao: 1, à: 1, em: 1, no: 1, na: 1 };
    return t.toLocaleLowerCase('pt-BR').split(' ').map(function (w, i) {
      if (i > 0 && menores[w]) return w;
      return w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1);
    }).join(' ');
  }


  /* ───────────── cifras, transposição automática e exportação (.docx, .txt, .html) ───────────── */
  const NOTAS_IDX = {
    C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
    F: 5, 'E#': 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11
  };
  const TOMS_MAIORES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const TOMS_MENORES = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
  const ESCALA_SUST = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const ESCALA_BEMOL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const ESCALA_NEUTRA = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
  const TONS_BEMOL = { F: 1, Bb: 1, Eb: 1, Ab: 1, Db: 1, Gb: 1, Cb: 1, Dm: 1, Gm: 1, Cm: 1, Fm: 1, Bbm: 1, Ebm: 1 };
  const TONS_SUST = { G: 1, D: 1, A: 1, E: 1, B: 1, 'F#': 1, 'C#': 1, Em: 1, Bm: 1, 'F#m': 1, 'C#m': 1, 'G#m': 1, 'D#m': 1 };

  const RE_ACORDE = /^([A-G][#b]?)((?:\((?:maj|min|dim|aug|sus|add|M|m|[#b+\-°ºø]|\d|\/)+\)|(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\+|-|Δ)|[#b+\-]\d{1,2}|\d{1,2}[#b+\-M]?|\/[#b+\-]?\d{1,2}[#b+\-M]?)*)(?:\/([A-G][#b]?))?$/;
  const RE_SIMB_CIFRA = /^(?:\|+|\-+|–|—|~|\.{2,}|,|\/|\*|↓|↑|%|N\.?C\.?|\(?[1-9]x\)?|\(?x[1-9]\)?|\(?bis\)?|\(|\)|\[|\]|:)$/i;
  const RE_TOM_LINHA = /^(\s*tom(?:\s+original)?\s*:\s*)([A-G][#b]?m?)(.*)$/i;
  const RE_PREF_CIFRA = /^(\s*(?:\[[^\]]{1,26}\]|[A-Za-zÀ-ÿ0-9ªº\s-]{1,22}:|(?:intro(?:du[çc][ãa]o)?|solo|ponte|refr[ãa]o|coro|final|coda|interl[úu]dio|estrofe|verso|bis|base|volta)\b\.?)\s+)(.+)$/i;
  const RE_SECAO_CIFRA = /^\s*(?:\[[^\]]{1,36}\]|[A-Za-zÀ-ÿ0-9ªº\s-]{1,24}:)\s*$/;
  const RE_INLINE_AC = /\[([A-G][#b]?(?:\((?:maj|min|dim|aug|sus|add|M|m|[#b+\-°ºø]|\d|\/)+\)|(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\+|-|Δ)|[#b+\-]\d{1,2}|\d{1,2}[#b+\-M]?|\/[#b+\-]?\d{1,2}[#b+\-M]?)*(?:\/[A-G][#b]?)?)\]/g;

  function limparTextoCifra(s) {
    return String(s == null ? '' : s)
      .replace(/\r\n?/g, '\n')
      .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/♯/g, '#')
      .replace(/♭/g, 'b')
      // restos de código de página colada (<b>G</b>, ou só "b>"): sem isto a linha de acordes vira letra e não muda de tom
      .replace(/<\/?(?:b|i|u|em|strong|span|pre|font|div|p|br)\b[^<>\n]*>/gi, '')
      .replace(/^(\s*)\/?(?:b|i|u|em|strong|span|pre)>/gim, '$1');
  }

  function parseTom(tom) {
    const m = /^([A-G][#b]?)(m?)$/.exec(String(tom || '').trim());
    if (!m || !(m[1] in NOTAS_IDX)) return null;
    return { nota: m[1], idx: NOTAS_IDX[m[1]], menor: m[2] === 'm', texto: m[1] + m[2] };
  }
  function canonizarTom(tom) {
    const t = parseTom(tom);
    if (!t) return '';
    return (t.menor ? TOMS_MENORES : TOMS_MAIORES)[t.idx];
  }
  function escalaParaTom(tom) {
    const t = parseTom(tom);
    if (!t) return ESCALA_NEUTRA;
    if (TONS_BEMOL[t.texto]) return ESCALA_BEMOL;
    if (TONS_SUST[t.texto]) return ESCALA_SUST;
    return ESCALA_NEUTRA;
  }
  function semitonsEntre(orig, dest) {
    const o = parseTom(orig), d = parseTom(dest);
    if (!o || !d) return 0;
    return ((d.idx - o.idx) % 12 + 12) % 12;
  }
  function deslocarTom(tom, delta) {
    const t = parseTom(tom);
    if (!t) return '';
    const idx = ((t.idx + delta) % 12 + 12) % 12;
    return (t.menor ? TOMS_MENORES : TOMS_MAIORES)[idx];
  }
  function tonsDoMesmoModo(tom) {
    const t = parseTom(tom);
    return t && t.menor ? TOMS_MENORES.slice() : TOMS_MAIORES.slice();
  }
  function limparBordasAcorde(tok) {
    let a = '', b = '', t = tok;
    while (t && '(|['.indexOf(t[0]) >= 0) { a += t[0]; t = t.slice(1); }
    while (t && '|]*,.;:'.indexOf(t[t.length - 1]) >= 0) { b = t[t.length - 1] + b; t = t.slice(0, -1); }
    while (t && t[t.length - 1] === ')') {
      const abre = (t.match(/\(/g) || []).length, fecha = (t.match(/\)/g) || []).length;
      if (fecha > abre) { b = ')' + b; t = t.slice(0, -1); } else break;
    }
    return { a: a, meio: t, b: b };
  }
  function ehTokenAcorde(tok) {
    const p = limparBordasAcorde(tok);
    if (!p.meio) return false;
    if (RE_ACORDE.test(p.meio)) return true;
    if (/[-–—]/.test(p.meio)) {
      const partes = p.meio.split(/[-–—]+/);
      if (partes.length > 1 && partes.every(function (x) { const q = limparBordasAcorde(x); return q.meio && RE_ACORDE.test(q.meio); })) return true;
    }
    return false;
  }
  function ehTrechoDeCifra(txt) {
    const tokens = limparTextoCifra(txt).trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    let n = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (RE_SIMB_CIFRA.test(tok)) continue;
      if (ehTokenAcorde(tok)) n++;
      else return false;
    }
    return n > 0;
  }
  function analisarLinhaCifra(linha) {
    const s = limparTextoCifra(linha);
    if (!s.trim()) return { tipo: 'vazia' };
    const mt = RE_TOM_LINHA.exec(s);
    if (mt) return { tipo: 'tom', prefixo: mt[1], nota: mt[2], sufixo: mt[3] };
    const mp = RE_PREF_CIFRA.exec(s);
    if (mp && ehTrechoDeCifra(mp[2])) return { tipo: 'cifra_pref', prefixo: mp[1], corpo: mp[2] };
    if (ehTrechoDeCifra(s)) return { tipo: 'cifra', corpo: s };
    if (RE_SECAO_CIFRA.test(s)) return { tipo: 'secao', corpo: s };
    RE_INLINE_AC.lastIndex = 0;
    if (RE_INLINE_AC.test(s)) { RE_INLINE_AC.lastIndex = 0; return { tipo: 'inline', corpo: s }; }
    return { tipo: 'letra', corpo: s };
  }
  function transporAcorde(ac, delta, escala) {
    const m = RE_ACORDE.exec(ac);
    if (!m) return ac;
    const raiz = escala[(NOTAS_IDX[m[1]] + delta) % 12];
    const baixo = m[3] ? '/' + escala[(NOTAS_IDX[m[3]] + delta) % 12] : '';
    return raiz + m[2] + baixo;
  }
  function transporTokenAcorde(tok, delta, escala) {
    const p = limparBordasAcorde(tok);
    if (!p.meio) return tok;
    if (RE_ACORDE.test(p.meio)) return p.a + transporAcorde(p.meio, delta, escala) + p.b;
    if (/[-–—]/.test(p.meio)) {
      const segs = p.meio.split(/([-–—]+)/);
      const todosOk = segs.every(function (seg, idx) {
        if (idx % 2 === 1) return true;
        const q = limparBordasAcorde(seg);
        return q.meio && RE_ACORDE.test(q.meio);
      });
      if (todosOk) {
        return p.a + segs.map(function (seg, idx) {
          if (idx % 2 === 1) return seg;
          const q = limparBordasAcorde(seg);
          return q.a + transporAcorde(q.meio, delta, escala) + q.b;
        }).join('') + p.b;
      }
    }
    return tok;
  }
  function transporTrechoCifra(texto, delta, escala) {
    const s = limparTextoCifra(texto);
    let out = '', pos = 0, n = s.length, carry = 0;
    while (pos < n) {
      if (/\s/.test(s[pos])) {
        const ini = pos;
        while (pos < n && /\s/.test(s[pos])) pos++;
        let ws = s.slice(ini, pos);
        if (ws.indexOf('\t') < 0 && carry !== 0) {
          if (carry > 0) {
            const come = Math.min(carry, Math.max(0, ws.length - 1));
            ws = ws.slice(come);
            carry -= come;
          } else {
            ws += ' '.repeat(-carry);
            carry = 0;
          }
        }
        out += ws;
      } else {
        const ini = pos;
        while (pos < n && !/\s/.test(s[pos])) pos++;
        const tok = s.slice(ini, pos);
        const novo = transporTokenAcorde(tok, delta, escala);
        carry += novo.length - tok.length;
        out += novo;
      }
    }
    return out;
  }
  /* ───────────── qual trecho da cifra está no slide ─────────────
     Compara letra por letra (sem espaços, acentos, hífens nem pontuação), porque a cifra parte palavras ("LIBERTA-DOS",
     "HO---SANA") e nem sempre tem a mesma divisão dos slides. Depois escolhe, para a música inteira, a sequência mais natural:
     refrão repetido acende na ordem certa, e refrão escrito uma vez só volta para o mesmo lugar. */
  function soLetras(s) {
    return String(s || '').replace(/\(\s*(?:bis|\d+\s*x|x\s*\d+|refr[aã]o|repete)[^)]*\)/gi, ' ').replace(/\b(?:bis|\d+x)\b/gi, ' ')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]+/g, '');
  }
  /** divide a cifra em estrofes e cada estrofe em unidades: acordes de cima + a linha da letra */
  function unidadesDaCifra(cifra) {
    const est = limparTextoCifra(cifra).replace(/\s+$/, '').split(/\n\s*\n/).filter(function (b) { return b.trim(); }), un = [];
    est.forEach(function (b, e) {
      let ac = [];
      b.split('\n').forEach(function (l) {
        const t = analisarLinhaCifra(l).tipo; ac.push(l);
        if (t !== 'letra' && t !== 'inline') return;
        const let_ = soLetras(l.replace(/\[[^\]]+\]/g, ''));
        un.push({ est: e, linhas: ac, letras: let_ }); ac = [];
      });
      // sobra só de acordes no fim da estrofe: fica com a última linha dela, ou sozinha (introdução)
      if (ac.length) { const u = un[un.length - 1]; if (u && u.est === e) u.linhas = u.linhas.concat(ac); else un.push({ est: e, linhas: ac, letras: '' }); }
    });
    return un;
  }
  /** onde o texto s aparece em t (aceitando pequenas diferenças): lista de { de, ate, erro }, sem sobrepor */
  function ondeAparece(s, t) {
    const n = s.length, m = t.length; if (!n || !m) return [];
    let ant = new Uint16Array(m + 1), cur = new Uint16Array(m + 1), iniA = new Uint32Array(m + 1), iniC = new Uint32Array(m + 1);
    for (let j = 0; j <= m; j++) iniA[j] = j;
    for (let i = 1; i <= n; i++) {
      cur[0] = i; iniC[0] = 0; const c = s.charCodeAt(i - 1);
      for (let j = 1; j <= m; j++) {
        const d = ant[j - 1] + (t.charCodeAt(j - 1) === c ? 0 : 1), a = ant[j] + 1, b = cur[j - 1] + 1;
        if (d <= a && d <= b) { cur[j] = d; iniC[j] = iniA[j - 1]; } else if (a <= b) { cur[j] = a; iniC[j] = iniA[j]; } else { cur[j] = b; iniC[j] = iniC[j - 1]; }
      }
      let x = ant; ant = cur; cur = x; x = iniA; iniA = iniC; iniC = x;
    }
    const lim = n * (n < 9 ? 0.2 : 0.36), pos = [];
    for (let j = 1; j <= m; j++) if (ant[j] <= lim) pos.push({ de: iniA[j], ate: j, erro: ant[j] / n });
    pos.sort(function (a, b) { return a.erro - b.erro || a.de - b.de; });
    const out = [];
    pos.forEach(function (p) {
      if (out.length >= 14 || out.some(function (o) { return Math.min(o.ate, p.ate) - Math.max(o.de, p.de) > 0.35 * Math.min(o.ate - o.de, p.ate - p.de); })) return;
      out.push(p);
    });
    return out;
  }
  /** Para cada slide, a lista de unidades da cifra que ele mostra ([] = o slide não está na cifra). */
  function alinharSlidesCifra(cifra, slides) {
    const un = unidadesDaCifra(cifra), dono = []; let t = '';
    un.forEach(function (u, k) { u.de = t.length; t += u.letras; u.ate = t.length; for (let i = u.de; i < u.ate; i++) dono.push(k); });
    const total = Math.max(1, t.length), memo = {};
    const acha = function (l) { return l.length < 3 ? [] : memo[l] || (memo[l] = ondeAparece(l, t)); };
    // Aclamação: o versículo do dia muda e a cifra traz outro. Slide que não aparece inteiro é procurado linha por linha.
    const cand = [], de = [];
    slides.forEach(function (s, i) {
      const c = acha(soLetras(s)), lin = String(s || '').split('\n').map(soLetras).filter(Boolean);
      if (!c.length && lin.length > 1) {
        const pc = lin.map(function (l) { return l.length < 8 ? [] : acha(l).filter(function (p) { return p.erro <= 0.2; }); });
        if (pc.some(function (p) { return p.length; })) { pc.forEach(function (p) { cand.push(p); de.push(i); }); return; }
      }
      cand.push(c); de.push(i);
    });
    // caminho de menor custo pela música: seguir em frente é de graça, pular custa pouco, voltar custa mais
    let est = [{ custo: 0, fim: 0, ini: 0, cam: [] }];
    cand.forEach(function (cs, i) {
      const prox = [];
      const vazio = est.reduce(function (a, b) { return b.custo < a.custo ? b : a; });
      if (!cs.length) { est = est.map(function (e) { return { custo: e.custo, fim: e.fim, ini: e.ini, cam: e.cam.concat([null]) }; }); return; }
      cs.forEach(function (c) {
        let melhor = null;
        est.forEach(function (e) {
          const salto = c.de - e.fim;
          let k = salto >= -4 ? (salto <= 4 ? 0 : 0.03 + 0.1 * salto / total) : 0.13 + 0.05 * (-salto) / total;
          if (!i) k = 0.06 * c.de / total;
          const v = e.custo + k + c.erro;
          if (!melhor || v < melhor.v) melhor = { v: v, e: e };
        });
        prox.push({ custo: melhor.v, fim: c.ate, ini: c.de, cam: melhor.e.cam.concat([c]) });
      });
      prox.push({ custo: vazio.custo + 0.5, fim: vazio.fim, ini: vazio.ini, cam: vazio.cam.concat([null]) });
      est = prox;
    });
    const cam = est.reduce(function (a, b) { return b.custo < a.custo ? b : a; }).cam, usada = {};
    const res = slides.map(function () { return []; }), aos = {};
    cam.forEach(function (c, q) {
      const u = []; if (!c) return;
      un.forEach(function (x, k) {
        const tam = x.ate - x.de; if (!tam) return;
        const cob = Math.min(x.ate, c.ate) - Math.max(x.de, c.de);
        if (cob >= Math.max(3, tam * 0.35) || cob === tam) u.push(k);
      });
      if (!u.length && dono.length) u.push(dono[Math.min(dono.length - 1, (c.de + c.ate) >> 1)]);
      u.forEach(function (k) { usada[k] = true; if (res[de[q]].indexOf(k) < 0) res[de[q]].push(k); });
    });
    de.forEach(function (i) { aos[i] = (aos[i] || 0) + 1; });
    // achado em pedaços: o que ficou no meio (o versículo) acende junto, se nenhum outro slide o usa
    res.forEach(function (u, i) {
      u.sort(function (a, b) { return a - b; });
      if (aos[i] < 2 || u.length < 2) return;
      for (let k = u[0] + 1, f = u[u.length - 1]; k < f; k++) if (!usada[k]) { usada[k] = true; u.push(k); }
      u.sort(function (a, b) { return a - b; });
    });
    // linha repetida na cifra que o slide mostra uma vez só ("Aleluia" duas vezes): acende junto, se nenhum outro slide a usa
    res.forEach(function (u, i) {
      if (!u.length) return;
      const s = soLetras(slides[i]);
      [[1, u[u.length - 1] + 1], [-1, u[0] - 1]].forEach(function (d) {
        for (let k = d[1]; k >= 0 && k < un.length; k += d[0]) {
          if (!un[k].letras) { if (d[0] > 0 && un[k + 1] && un[k + 1].est === un[k].est) continue; break; }
          if (usada[k] || !ondeAparece(un[k].letras, s).some(function (p) { return p.erro <= 0.15; })) break;
          usada[k] = true; if (d[0] > 0) u.push(k); else u.unshift(k);
        }
      });
    });
    return { unidades: un, slides: res };
  }

  function transporCifra(cifra, tomOrigem, tomDestino) {
    const texto = limparTextoCifra(cifra);
    if (!texto.trim()) return texto;
    const o = parseTom(tomOrigem), d = parseTom(tomDestino);
    if (!o || !d) return texto;
    if (o.texto === d.texto) return texto;
    const delta = ((d.idx - o.idx) % 12 + 12) % 12;
    const escala = escalaParaTom(d.texto);
    return texto.split('\n').map(function (linha) {
      const a = analisarLinhaCifra(linha);
      if (a.tipo === 'tom') {
        const pt = parseTom(a.nota);
        if (!pt) return linha;
        const novo = escala[(pt.idx + delta) % 12] + (pt.menor ? 'm' : '');
        return a.prefixo + novo + a.sufixo;
      }
      if (a.tipo === 'cifra') return transporTrechoCifra(linha, delta, escala);
      if (a.tipo === 'cifra_pref') return a.prefixo + transporTrechoCifra(a.corpo, delta, escala);
      if (a.tipo === 'inline') {
        return linha.replace(RE_INLINE_AC, function (m, ac) { return '[' + transporAcorde(ac, delta, escala) + ']'; });
      }
      return linha;
    }).join('\n');
  }
  function qualidadeAcorde(suf) {
    const s = String(suf || '');
    if (/(?:°|º|ø|dim|b5|5-|5b)/i.test(s)) return 'dim';
    if (/^m(?!aj)/.test(s) || /^min/i.test(s)) return 'm';
    if (/(?:7M|maj7|7\+|Δ)/.test(s)) return 'maj7';
    if (/7/.test(s)) return 'dom7';
    return 'maj';
  }
  function detectarTom(cifra) {
    const linhas = limparTextoCifra(cifra).split('\n');
    const acordes = [];
    for (let i = 0; i < linhas.length; i++) {
      const a = analisarLinhaCifra(linhas[i]);
      if (a.tipo === 'tom') { const c = canonizarTom(a.nota); if (c) return c; }
      if (a.tipo === 'cifra' || a.tipo === 'cifra_pref') {
        const trecho = a.tipo === 'cifra' ? linhas[i] : a.corpo;
        const emIntro = a.tipo === 'cifra_pref' && /intro/i.test(a.prefixo);
        trecho.trim().split(/\s+/).forEach(function (tok) {
          const p = limparBordasAcorde(tok);
          if (!p.meio) return;
          const m = RE_ACORDE.exec(p.meio);
          if (m && m[1] in NOTAS_IDX) {
            acordes.push({ root: NOTAS_IDX[m[1]], qual: qualidadeAcorde(m[2]), intro: emIntro });
          } else if (/[-–—]/.test(p.meio)) {
            p.meio.split(/[-–—]+/).forEach(function (seg) {
              const q = limparBordasAcorde(seg), ms = q.meio ? RE_ACORDE.exec(q.meio) : null;
              if (ms && ms[1] in NOTAS_IDX) acordes.push({ root: NOTAS_IDX[ms[1]], qual: qualidadeAcorde(ms[2]), intro: emIntro });
            });
          }
        });
      } else if (a.tipo === 'inline') {
        RE_INLINE_AC.lastIndex = 0;
        linhas[i].replace(RE_INLINE_AC, function (mm, ac) {
          const m = RE_ACORDE.exec(ac);
          if (m && m[1] in NOTAS_IDX) {
            acordes.push({ root: NOTAS_IDX[m[1]], qual: qualidadeAcorde(m[2]), intro: false });
          }
          return mm;
        });
      }
    }
    if (!acordes.length) return '';
    // Avalia os 24 campos harmônicos (12 maiores + 12 menores com menor harmônica) + cadências
    let melhorTom = '', melhorScore = -1e9;
    const n = acordes.length;
    const naoIntro = acordes.filter(function (x) { return !x.intro; });
    for (let modo = 0; modo < 2; modo++) {
      const menor = modo === 1;
      for (let T = 0; T < 12; T++) {
        let score = 0, nTonica = 0;
        for (let i = 0; i < n; i++) {
          const ac = acordes[i];
          const deg = ((ac.root - T) % 12 + 12) % 12;
          const q = ac.qual;
          const isMaj = q === 'maj' || q === 'maj7';
          const isDom = q === 'dom7';
          const isMin = q === 'm';
          const isDim = q === 'dim';
          if (!menor) {
            if (deg === 0) { if (isMaj) { score += 3.8; nTonica++; } else if (isDom) score += 1.2; else score -= 2.5; }
            else if (deg === 2) { if (isMin) score += 2.6; else if (isDom || isMaj) score += 0.6; else score -= 1.5; }
            else if (deg === 4) { if (isMin) score += 2.4; else if (isDom || isMaj) score += 0.4; else score -= 1.5; }
            else if (deg === 5) { if (isMaj) score += 3.0; else if (isMin) score += 0.6; else if (isDom) score += 0.8; else score -= 1.5; }
            else if (deg === 7) { if (isDom) score += 3.4; else if (isMaj) score += 3.0; else score -= 2.0; }
            else if (deg === 9) { if (isMin) score += 2.5; else if (isDom || isMaj) score += 0.4; else score -= 1.5; }
            else if (deg === 11) { if (isDim) score += 2.2; else score -= 1.8; }
            else if (deg === 10 && isMaj) score += 0.4;
            else score -= 2.2;
          } else {
            if (deg === 0) { if (isMin) { score += 3.8; nTonica++; } else score -= 2.5; }
            else if (deg === 2) { if (isDim) score += 2.6; else if (isMin) score += 0.6; else score -= 2.0; }
            else if (deg === 3) { if (isMaj) score += 2.6; else score -= 1.8; }
            else if (deg === 5) { if (isMin) score += 3.0; else if (isMaj) score += 0.5; else score -= 1.8; }
            else if (deg === 7) { if (isDom) score += 4.2; else if (isMaj) score += 3.6; else if (isMin) score += 2.0; else score -= 2.0; }
            else if (deg === 8) { if (isMaj) score += 2.7; else score -= 1.8; }
            else if (deg === 10) { if (isMaj) score += 2.4; else if (isDom) score += 2.2; else score -= 1.8; }
            else score -= 2.2;
          }
        }
        const ehTon = function (ac) { return ((ac.root - T) % 12 + 12) % 12 === 0 && (menor ? ac.qual === 'm' : (ac.qual === 'maj' || ac.qual === 'maj7')); };
        if (ehTon(acordes[0])) score += 2.5;
        if (naoIntro.length && ehTon(naoIntro[0])) score += 2.5;
        const ult = acordes[n - 1], uDeg = ((ult.root - T) % 12 + 12) % 12;
        if (ehTon(ult)) score += 3.2;
        else if (uDeg === 7 && (ult.qual === 'maj' || ult.qual === 'dom7')) score += 1.4;
        for (let k = 0; k < n - 1; k++) {
          const c1 = acordes[k], c2 = acordes[k + 1];
          if (ehTon(c2)) {
            const d1 = ((c1.root - T) % 12 + 12) % 12;
            if (d1 === 7 && (c1.qual === 'maj' || c1.qual === 'dom7')) score += menor ? 2.8 : 2.2;
            else if (d1 === 5 && (menor ? c1.qual === 'm' : (c1.qual === 'maj' || c1.qual === 'maj7'))) score += 1.2;
            else if (menor && d1 === 10 && (c1.qual === 'maj' || c1.qual === 'dom7')) score += 1.0;
          }
        }
        if (nTonica === 0) score -= 10;
        if (score > melhorScore) {
          melhorScore = score;
          melhorTom = (menor ? TOMS_MENORES : TOMS_MAIORES)[T];
        }
      }
    }
    return melhorTom;
  }
  function limparCifraCifraClub(cifra) {
    const raw = limparTextoCifra(cifra);
    if (!raw.trim()) return { texto: '', tom: '' };
    const linhas = raw.split('\n');
    let tomDetectado = '';
    const out = [];
    const reLixoCab = /^\s*(?:afina[çc][ãa]o|capotraste|composi[çc][ãa]o|visualiza[çc][õo]es|exibi[çc][õo]es|cifra\s*club|copiado\s+de|datacifra|https?:\/\/|enviad[oa]\s+por|revis[ãa]o\s+por|impress[ãa]o|vers[ãa]o\s+principal)\b/i;
    const reSepAcordes = /^\s*-{3,}\s*acordes\s*-{3,}\s*$/i;
    const reDiagAcorde = /^\s*[A-G][#b]?[A-Za-z0-9()#+\-°ºø\/]*\s*=\s*[0-9xX\s]{3,}$/;
    const reTabLinha = /^\s*[eEBGDAa]?\|[-0-9hHpPbBrRsS\/\\~xX()^\s|]{4,}\|?\s*$/;
    const reTabCab = /^\s*\[\s*tab\b[^\]]*\]\s*$/i;
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i];
      const trim = l.trim();
      if (reSepAcordes.test(trim)) break;
      if (reDiagAcorde.test(trim)) continue;
      if (reTabLinha.test(trim) || reTabCab.test(trim)) continue;
      const mt = RE_TOM_LINHA.exec(l);
      if (mt) {
        const c = canonizarTom(mt[2]);
        if (c && !tomDetectado) tomDetectado = c;
        continue;
      }
      if (reLixoCab.test(trim) || /^parte \d+ de \d+$/i.test(trim) || /^p[áa]gina inicial$/i.test(trim)) continue;
      out.push(l.replace(/\s+$/, ''));
    }
    // Remove linhas em branco duplicadas (>1 seguida) e das pontas
    const limpas = [];
    out.forEach(function (l) {
      if (!l.trim()) {
        if (limpas.length && limpas[limpas.length - 1] !== '') limpas.push('');
      } else {
        limpas.push(l);
      }
    });
    while (limpas.length && limpas[0] === '') limpas.shift();
    while (limpas.length && limpas[limpas.length - 1] === '') limpas.pop();
    const textoFinal = limpas.join('\n');
    return { texto: textoFinal, tom: tomDetectado || detectarTom(textoFinal) || '' };
  }
  /** palavras que podem ser juntadas sem perguntar quando a cifra as separou com hífen */
  const VOCAB_SILABAS = {};
  ('aleluia hosana gloria santo santa senhor senhora jesus cristo maria jose deus cordeiro piedade amem amor amado amados eterno eterna ' +
   'espirito igreja evangelho palavra salvador salvacao redentor messias emanuel jerusalem belem nazare israel virgem trindade ' +
   'misericordia perdao pecado pecados mundo vida caminho verdade luz alegria esperanca caridade coracao coracoes louvor louvar louvemos ' +
   'cantar cantai cantemos canta adorar adoremos adorai bendito bendita bendizemos agradecer agradecemos obrigado oferta ofertar oferecer ' +
   'oferecemos altar mesa ceia comunhao corpo sangue vinho calice trigo povo irmao irmaos familia noite natal pascoa ressurreicao ressuscitou ' +
   'reino reinado eternamente sempre universo altura alturas celeste terra coroa estrela pastores anjos nascer nasceu menino mae filho ' +
   'filhos eucaristia sacrificio liberdade justica fraternidade unidade caminhar caminhando seguir servir servo vinde venha venham')
    .split(' ').forEach(function (p) { VOCAB_SILABAS[p] = 1; });
  function semAcentoMin(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  /** "Alelu- ia" → "Aleluia", "PIEDA-A-DE" → "PIEDADE"; devolve '' quando não é palavra conhecida */
  function juntarSilabasConhecidas(trecho) {
    const junto = trecho.replace(/[\s-]+/g, '');
    if (VOCAB_SILABAS[semAcentoMin(junto)]) return junto;
    const semRepetida = trecho.replace(/([A-Za-zÀ-ÿ])\s*-\s*\1(?=\s*-)/gi, '$1').replace(/[\s-]+/g, '');   // vogal cantada: "da-a-de"
    return VOCAB_SILABAS[semAcentoMin(semRepetida)] ? semRepetida : '';
  }
  // letras ligadas por hífen; o hífen pode ter espaço de UM lado só ("Alelu- ia"). " - " com espaço dos dois lados é pontuação e fica de fora
  const RE_SILABAS = /[A-Za-zÀ-ÿ]+(?:(?:-\s*|\s+-(?=\S))[A-Za-zÀ-ÿ]+)+/g;
  /** junta sílabas separadas pela cifra somente quando o resultado é palavra conhecida; o resto fica como está */
  function limparHifensLetra(txt) {
    return String(txt == null ? '' : txt).replace(RE_SILABAS, function (trecho) { return juntarSilabasConhecidas(trecho) || trecho; });
  }

  /** I11: detecta hífens duvidosos sem espaço (ex.: "ALELU-IA", "PIEDA-A-DE") e devolve sugestões sem alterar palavras válidas do português */
  function detectarHifensDuvidosos(txt) {
    const s = String(txt == null ? '' : txt);
    const reEnclise = /-(?:me|te|se|nos|vos|o|a|os|as|lo|la|los|las|no|na|nos|nas|lhe|lhes)$/i;
    const reCompostoValido = /^(?:pai-nosso|ave-maria|salve-rainha|bem-vindo|bem-vinda|bem-vindos|bem-vindas|bem-aventurad[oa]s?|bem-estar|todo-poderoso|toda-poderosa|guarda-|porta-|contra-|sobre-|super-|sub-|pr[eé]-|p[oó]s-|ex-|vice-|auto-|semi-|rec[eé]m-|gr[aã]o-|s[aã]o-|santo-|santa-|segunda-feira|ter[çc]a-feira|quarta-feira|quinta-feira|sexta-feira|arco-[ií]ris|beija-flor|dia-a-dia|meio-dia|meia-noite|obra-prima|deus-conosco|p[aã]o-nosso|al[eé]m-|aqu[eé]m-|boas?-novas?$)/i;
    const vistos = {};
    const lista = [];
    const rePal = /\b([A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)+)\b/g;
    let m;
    while ((m = rePal.exec(s)) !== null) {
      const orig = m[1];
      const chave = orig.toLowerCase();
      if (vistos[chave]) continue;
      if (reEnclise.test(orig) || reCompostoValido.test(orig)) continue;
      if (/^[A-ZÀ-Ý][a-zà-ÿ]+(?:-[A-ZÀ-Ý][a-zà-ÿ]+)+$/.test(orig)) continue;   // nomes compostos: Cristo-Senhor
      if (orig.split('-').every(function (x) { return x.length <= 2; })) continue;   // vocalizes: iê-i, ô-ô
      let sug = orig.replace(/([A-Za-zÀ-ÿ])-(?:\1)-?/gi, '$1');
      sug = sug.replace(/-/g, '');
      if (sug && sug.toLowerCase() !== chave) {
        vistos[chave] = true;
        lista.push({ original: orig, sugestao: sug });
      }
    }
    // sílabas com espaço ("can- tarei") que não estão na lista conhecida: pergunta, exceto se um dos lados já é palavra completa
    const COMUNS = /^(?:a|o|e|é|as|os|um|uma|de|do|da|dos|das|em|no|na|nos|nas|ao|à|que|se|me|te|meu|teu|seu|nós|vós|ele|ela|eu|tu|por|para|com|sem|mais|não|sim|já|vem|vai|paz|luz|deus|senhor|amor|pai|mãe|céu|fé|voz|bem|hoje|aqui|ali)$/i;
    (s.match(RE_SILABAS) || []).forEach(function (orig) {
      if (!/\s/.test(orig)) return;
      const chave = orig.toLowerCase();
      const partes = orig.split(/[\s-]+/);
      if (vistos[chave] || partes.some(function (p) { return COMUNS.test(p) || VOCAB_SILABAS[semAcentoMin(p)]; })) return;
      vistos[chave] = true;
      lista.push({ original: orig, sugestao: partes.join('') });
    });
    return lista;
  }

  function extrairLetraDaCifra(cifra) {
    const limpa = limparCifraCifraClub(cifra).texto || String(cifra || '').replace(/\r\n?/g, '\n');
    const linhas = limpa.split('\n');
    const reInstr = /^\s*(?:\[?\s*(?:intro(?:du[çc][ãa]o)?|solo|instrumental|interl[úu]dio|tab|parte\s+\d+\s+de\s+\d+|dedilhado|batida|ritmo|ponte\s+instrumental|final\s+instrumental)\b[^\]]*\]?\s*:?\s*)$/i;

    // 1) Coleta blocos de letra, ignorando linhas vazias falsas entre cifra/intro e letra
    const blocos = [];
    let atual = null;
    let emRefrao = false;
    let ultimoTipo = '';
    const fecharBloco = function (porSecao) {
      if (atual && atual.linhas.length) {
        atual.aposSecao = !!porSecao;
        blocos.push(atual);
      }
      atual = null;
    };

    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i];
      const trim = l.trim();
      if (!trim) {
        // Só quebra bloco se a última linha significativa foi letra (não cifra/seção/intro)
        if (ultimoTipo === 'letra') {
          fecharBloco(false);
          emRefrao = false;
        }
        ultimoTipo = 'vazia';
        continue;
      }
      if (reInstr.test(trim)) {
        ultimoTipo = 'cifra';
        continue;
      }
      const a = analisarLinhaCifra(l);
      if (a.tipo === 'tom' || a.tipo === 'cifra' || a.tipo === 'cifra_pref') {
        ultimoTipo = 'cifra';
        continue;
      }
      if (a.tipo === 'secao') {
        fecharBloco(true);
        const norm = normalizar(l);
        if (norm.indexOf('INTRO') >= 0 || norm.indexOf('SOLO') >= 0 || norm.indexOf('INSTRUMENTAL') >= 0) {
          ultimoTipo = 'cifra';
          continue;
        }
        emRefrao = norm.indexOf('REFRAO') >= 0 || norm.indexOf('CORO') >= 0;
        ultimoTipo = 'secao';
        continue;
      }
      let txt = a.tipo === 'inline' ? l.replace(RE_INLINE_AC, '') : l;
      txt = limparHifensLetra(txt).replace(/\s+/g, ' ').trim();
      if (!txt) continue;
      if (!atual) atual = { refrao: emRefrao, linhas: [], porSecao: ultimoTipo === 'secao' };
      atual.linhas.push(txt);
      ultimoTipo = 'letra';
    }
    fecharBloco(false);

    if (!blocos.length) return '';

    // 2) Se a cifra veio com linha em branco entre quase todo verso (espaçamento duplo do CifraClub),
    //    reagrupa blocos de 1 linha em estrofes de até 4 linhas
    const qtdUm = blocos.filter(function (b) { return b.linhas.length === 1; }).length;
    let finais = [];
    if (blocos.length >= 4 && (qtdUm / blocos.length) >= 0.6) {
      let acc = null;
      blocos.forEach(function (b) {
        if (b.linhas.length === 1 && acc && acc.refrao === b.refrao && !b.porSecao && acc.linhas.length < 4) {
          acc.linhas.push(b.linhas[0]);
        } else {
          if (acc) finais.push(acc);
          acc = { refrao: b.refrao, linhas: b.linhas.slice(), porSecao: b.porSecao };
        }
      });
      if (acc) finais.push(acc);
    } else {
      // 3) Caso normal: junta eventuais linhas órfãs (1 linha solta sem marcador de seção) no bloco anterior se couber (<=4 linhas)
      blocos.forEach(function (b) {
        const ant = finais.length ? finais[finais.length - 1] : null;
        if (b.linhas.length === 1 && !b.porSecao && ant && ant.refrao === b.refrao && ant.linhas.length <= 3) {
          ant.linhas.push(b.linhas[0]);
        } else {
          finais.push({ refrao: b.refrao, linhas: b.linhas.slice(), porSecao: b.porSecao });
        }
      });
    }

    return finais.map(function (b) {
      return b.linhas.map(function (t) { return b.refrao ? '*' + t : t; }).join('\n');
    }).join('\n\n');
  }

  /** Quebra linhas longas de cifra + letra preservando o alinhamento exato dos acordes (ideal p/ celular no Modo Palco) */
  function quebrarLinhaTextoSimples(linha, maxCols) {
    const s = String(linha || '').replace(/\s+$/, '');
    if (!maxCols || s.length <= maxCols) return [s];
    const out = [];
    let rest = s;
    const minCut = Math.max(10, Math.floor(maxCols * 0.42));
    while (rest.length > maxCols) {
      let cut = -1;
      for (let k = maxCols; k >= minCut; k--) {
        if (rest[k] === ' ') {
          const antes = rest.slice(0, k);
          const ab = (antes.match(/\[/g) || []).length;
          const fc = (antes.match(/\]/g) || []).length;
          if (ab === fc) { cut = k; break; }
        }
      }
      if (cut < 0) {
        for (let k = maxCols; k >= 8; k--) {
          if (rest[k] === ' ') { cut = k; break; }
        }
      }
      if (cut < 0) cut = maxCols;
      out.push(rest.slice(0, cut).replace(/\s+$/, ''));
      rest = rest.slice(cut).replace(/^\s+/, '');
    }
    if (rest.length || !out.length) out.push(rest);
    return out;
  }

  /** acordes de uma linha que começa na coluna "base": cada um volta para cima da sua sílaba, sem colar no anterior */
  function realinharAcordes(resto, ini, base) {
    const re = /\S+/g; let m, s = '';
    while ((m = re.exec(resto))) {
      const col = Math.max(ini + m.index - base, s ? s.length + 1 : 0);
      s += ' '.repeat(col - s.length) + m[0];
    }
    return s;
  }
  /** Quebra o par acorde + letra na última palavra que cabe até a borda. Nunca parte palavra nem acorde. */
  function quebrarParCifraLetra(linhaCifra, linhaLetra, maxCols) {
    let c = String(linhaCifra || '').replace(/\s+$/, '');
    let l = String(linhaLetra || '').replace(/\s+$/, '');
    if (!maxCols || Math.max(c.length, l.length) <= maxCols) return [c, l];
    // só o último acorde passa um pouquinho da borda: puxa ele para a esquerda em vez de quebrar a linha
    if (l.length <= maxCols) {
      const m = /^(.*\S)(\s+)(\S+)$/.exec(c), sobra = c.length - maxCols;
      if (m && sobra <= 4 && m[2].length > sobra) return [m[1] + m[2].slice(sobra) + m[3], l];
    }
    const out = [];
    for (let guarda = 0; guarda < 60 && (c || l); guarda++) {
      if (Math.max(c.length, l.length) <= maxCols) { if (c) out.push(c); if (l) out.push(l); break; }
      let corte = maxCols;
      if (l.length > maxCols) {
        let k = maxCols;
        while (k > 0 && l[k] !== ' ') k--;
        if (k > 0 && l.slice(0, k).trim()) corte = k;
      }
      // acorde bem em cima do corte vai inteiro para um dos lados: fica nesta linha se couber, senão desce
      let fimC = corte;
      if (corte < c.length && c[corte] !== ' ' && c[corte - 1] !== ' ') {
        let a = corte, b = corte;
        while (a > 0 && c[a - 1] !== ' ') a--;
        while (b < c.length && c[b] !== ' ') b++;
        fimC = b <= maxCols || a === 0 ? b : a;
      }
      const c1 = c.slice(0, fimC).replace(/\s+$/, ''), l1 = l.slice(0, corte).replace(/\s+$/, '');
      if (c1) out.push(c1);
      if (l1) out.push(l1);
      const lRem = l.slice(corte), pula = lRem.length - lRem.replace(/^\s+/, '').length, cRem = c.slice(fimC);
      l = lRem.slice(pula);
      c = realinharAcordes(cRem, fimC, l ? corte + pula : fimC + Math.max(0, cRem.search(/\S/)));
    }
    return out;
  }

  function quebrarCifraPorLargura(texto, maxCols) {
    const raw = limparTextoCifra(texto);
    if (!maxCols || maxCols < 10) return raw;
    const linhas = raw.split('\n');
    const saida = [];
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i];
      const a = analisarLinhaCifra(l);
      if (a.tipo === 'vazia') {
        saida.push('');
        continue;
      }
      if (a.tipo === 'cifra' && i + 1 < linhas.length) {
        const prox = linhas[i + 1];
        const aProx = analisarLinhaCifra(prox);
        if (aProx.tipo === 'letra') {
          const par = quebrarParCifraLetra(l, prox, maxCols);
          par.forEach(function (x) { saida.push(x); });
          i++;
          continue;
        }
      }
      if (l.replace(/\s+$/, '').length <= maxCols) {
        saida.push(l.replace(/\s+$/, ''));
      } else {
        quebrarLinhaTextoSimples(l, maxCols).forEach(function (x) { saida.push(x); });
      }
    }
    return saida.join('\n');
  }

  /* ───────────── exportação do Caderno de Cifras (.txt, .docx, .html) ───────────── */
  const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const COR_PRINT = { verde: '1B6548', roxo: '5A3A8E', branco: '8A6700', vermelho: 'B3141A', rosa: 'A23E6A' };
  const COR_PRINT_SUAVE = { verde: 'EEF6F1', roxo: 'F3EEFA', branco: 'FDF8E6', vermelho: 'FDEEEC', rosa: 'FBEFF4' };
  const COR_PRINT_DARK = { verde: '6FCBA4', roxo: 'B9A0E8', branco: 'FDC10B', vermelho: 'FF7468', rosa: 'EE9CC0' };

  /** Remove acordes mantendo estrutura de seções e estrofes (modo Só letra para cantores) */
  function cifraParaSoLetra(texto) {
    const linhas = limparTextoCifra(texto).split('\n');
    const out = [];
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i];
      const a = analisarLinhaCifra(l);
      if (a.tipo === 'tom' || a.tipo === 'cifra' || a.tipo === 'cifra_pref') continue;
      if (a.tipo === 'vazia') {
        if (out.length && out[out.length - 1] !== '') out.push('');
        continue;
      }
      if (a.tipo === 'secao') {
        const norm = normalizar(l);
        if (norm.indexOf('INTRO') >= 0 || norm.indexOf('SOLO') >= 0 || norm.indexOf('INSTRUMENTAL') >= 0) continue;
        if (out.length && out[out.length - 1] !== '') out.push('');
        out.push(l.trim());
        continue;
      }
      let txt = a.tipo === 'inline' ? l.replace(RE_INLINE_AC, '') : l;
      txt = limparHifensLetra(txt).replace(/\s+/g, ' ').trim();
      if (!txt) continue;
      out.push(txt);
    }
    while (out.length && out[0] === '') out.shift();
    while (out.length && out[out.length - 1] === '') out.pop();
    return out.join('\n');
  }

  function rotuloTomMusica(m, soLetra) {
    if (soLetra || m.semCifra || !m.tomAtual) return '';
    if (m.capo && m.tomForma) {
      return 'Tom: ' + m.tomAtual + ' · Capo ' + m.capo + ' (formato ' + m.tomForma + ')';
    }
    return 'Tom: ' + m.tomAtual + (m.tomOrig && m.tomOrig !== m.tomAtual ? ' (orig. ' + m.tomOrig + ')' : '');
  }

  function gerarTxtCifras(caderno, opt) {
    opt = opt || {};
    const soLetra = !!opt.soLetra;
    const comIndice = opt.indice !== false;
    const comObs = opt.mostrarObs !== false;
    const parNome = caderno.paroquiaNome || 'Paróquia';
    const meta = [caderno.dataBR, caderno.ministerio, caderno.tempoNome].filter(Boolean).join(' · ');
    const linhas = [];
    linhas.push((caderno.titulo || 'Missa').toUpperCase() + (caderno.dataBR ? ' — ' + caderno.dataBR : ''));
    linhas.push(parNome + ' · ' + (soLetra ? 'Caderno de Letras' : 'Caderno de Cifras'));
    if (meta) linhas.push(meta);
    linhas.push('='.repeat(62));
    if (comIndice && caderno.musicas.length > 1) {
      linhas.push('ORDEM DOS CANTOS:');
      caderno.musicas.forEach(function (m, i) {
        const num = String(i + 1).padStart(2, '0');
        const tm = rotuloTomMusica(m, soLetra);
        linhas.push('  ' + num + '. ' + m.parteNome + ': ' + (m.titulo || 'Sem nome') + (tm ? ' [' + tm + ']' : ''));
      });
      linhas.push('='.repeat(62));
    }
    caderno.musicas.forEach(function (m, i) {
      const num = String(i + 1).padStart(2, '0');
      if (i > 0) linhas.push('\n' + '-'.repeat(62));
      else linhas.push('');
      const tm = rotuloTomMusica(m, soLetra);
      linhas.push(num + '. [' + m.parteNome.toUpperCase() + '] ' + (m.titulo || 'Sem nome') + (tm ? '  [' + tm + ']' : ''));
      if (comObs && m.obs && m.obs.trim()) linhas.push('Obs.: ' + m.obs.trim());
      linhas.push('');
      const corpo = soLetra && !m.semCifra ? cifraParaSoLetra(m.textoFinal || '') : (m.textoFinal || '');
      linhas.push(corpo.replace(/\s+$/, ''));
    });
    return linhas.join('\n') + '\n';
  }

  function gerarDocxCifras(caderno, opt) {
    opt = opt || {};
    const zip = new opt.JSZip();
    const por = function (nome, dados) { zip.file(nome, dados, { createFolders: false }); };
    const corHex = COR_PRINT[caderno.cor] || COR_PRINT.verde;
    const corSuave = COR_PRINT_SUAVE[caderno.cor] || COR_PRINT_SUAVE.verde;
    const szHalf = opt.tam === 'pequena' ? 18 : (opt.tam === 'grande' ? 24 : 21);
    const lineTwip = opt.tam === 'pequena' ? 225 : (opt.tam === 'grande' ? 290 : 255);
    const cols = opt.colunas === 2 ? 2 : 1;
    const quebra = !!opt.quebra;
    const soLetra = !!opt.soLetra;
    const comIndice = opt.indice !== false;
    const comObs = opt.mostrarObs !== false;
    const parNome = caderno.paroquiaNome || 'Paróquia';
    const parSub = caderno.paroquiaSub || '';
    const appNome = caderno.appNome || 'Slides da Missa';
    const WNS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

    const wRun = function (txt, o) {
      o = o || {};
      const fonte = o.fonte || (soLetra ? 'Calibri' : 'Consolas');
      let rpr = '<w:rPr><w:rFonts w:ascii="' + fonte + '" w:hAnsi="' + fonte + '" w:cs="' + fonte + '"/>';
      if (o.b) rpr += '<w:b/>';
      if (o.i) rpr += '<w:i/>';
      if (o.cor) rpr += '<w:color w:val="' + o.cor + '"/>';
      if (o.sz) rpr += '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>';
      if (o.shd) rpr += '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shd + '"/>';
      rpr += '</w:rPr>';
      return '<w:r>' + rpr + '<w:t xml:space="preserve">' + esc(txt) + '</w:t></w:r>';
    };
    const wPara = function (runs, pOpt) {
      pOpt = pOpt || {};
      let ppr = '<w:pPr>';
      if (pOpt.quebraAntes) ppr += '<w:pageBreakBefore/>';
      if (pOpt.keepNext) ppr += '<w:keepNext/>';
      if (pOpt.keepLines) ppr += '<w:keepLines/>';
      if (pOpt.algn) ppr += '<w:jc w:val="' + pOpt.algn + '"/>';
      if (pOpt.shd) ppr += '<w:shd w:val="clear" w:color="auto" w:fill="' + pOpt.shd + '"/>';
      if (pOpt.borda || pOpt.bordaEsq) {
        ppr += '<w:pBdr>';
        if (pOpt.borda) ppr += '<w:bottom w:val="single" w:sz="' + (pOpt.bordaSz || 6) + '" w:space="4" w:color="' + pOpt.borda + '"/>';
        if (pOpt.bordaEsq) ppr += '<w:left w:val="single" w:sz="18" w:space="8" w:color="' + pOpt.bordaEsq + '"/>';
        ppr += '</w:pBdr>';
      }
      if (pOpt.indEsq) ppr += '<w:ind w:left="' + pOpt.indEsq + '"/>';
      ppr += '<w:spacing w:before="' + (pOpt.bef || 0) + '" w:after="' + (pOpt.aft || 0) + '" w:line="' + (pOpt.line || lineTwip) + '" w:lineRule="exact"/>';
      if (pOpt.sectPr) ppr += pOpt.sectPr;
      ppr += '</w:pPr>';
      return '<w:p>' + ppr + runs + '</w:p>';
    };

    const pgSzMar = '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="780" w:right="780" w:bottom="820" w:left="780" w:header="400" w:footer="420" w:gutter="0"/>';
    const footRef = '<w:footerReference w:type="default" r:id="rId2"/>';

    let body = '';
    body += wPara(wRun(parNome.toUpperCase() + (parSub ? ('  ·  ' + parSub) : ''), { fonte: 'Calibri', b: true, sz: 16, cor: '645F4C' }), { keepNext: true, aft: 20, line: 210 });
    body += wPara(wRun(caderno.titulo || 'Missa', { fonte: 'Georgia', b: true, sz: 36, cor: '14120E' }), { keepNext: true, aft: 30, line: 420 });
    const subPartes = [];
    if (caderno.dataBR) subPartes.push(caderno.dataBR);
    if (caderno.ministerio) subPartes.push(caderno.ministerio);
    if (caderno.tempoNome) subPartes.push(caderno.tempoNome);
    subPartes.push(soLetra ? 'Caderno de Letras (Cantores)' : 'Caderno de Cifras');
    body += wPara(wRun(subPartes.join('  ·  '), { fonte: 'Calibri', sz: 19, cor: corHex, b: true }), { aft: 140, borda: corHex, bordaSz: 14, line: 250 });

    if (comIndice && caderno.musicas.length > 1) {
      let rows = '';
      caderno.musicas.forEach(function (m, idx) {
        const num = String(idx + 1).padStart(2, '0');
        const tm = rotuloTomMusica(m, soLetra);
        const bgCell = idx % 2 === 0 ? corSuave : 'FFFFFF';
        rows += '<w:tr>' +
          '<w:tc><w:tcPr><w:tcW w:w="540" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="' + bgCell + '"/></w:tcPr>' +
            wPara(wRun(num, { fonte: 'Calibri', b: true, sz: 17, cor: corHex }), { line: 210, bef: 25, aft: 25, algn: 'center' }) + '</w:tc>' +
          '<w:tc><w:tcPr><w:tcW w:w="2400" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="' + bgCell + '"/></w:tcPr>' +
            wPara(wRun(m.parteNome, { fonte: 'Calibri', b: true, sz: 17, cor: '645F4C' }), { line: 210, bef: 25, aft: 25 }) + '</w:tc>' +
          '<w:tc><w:tcPr><w:tcW w:w="5100" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="' + bgCell + '"/></w:tcPr>' +
            wPara(wRun(m.titulo || 'Sem nome', { fonte: 'Calibri', b: true, sz: 18, cor: '14120E' }), { line: 210, bef: 25, aft: 25 }) + '</w:tc>' +
          '<w:tc><w:tcPr><w:tcW w:w="2306" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="' + bgCell + '"/></w:tcPr>' +
            wPara(wRun(tm ? tm.replace(/^Tom:\s*/, '') : (m.semCifra ? 'só letra' : '—'), { fonte: 'Calibri', b: !!tm, sz: 17, cor: tm ? corHex : '7A7462' }), { line: 210, bef: 25, aft: 25, algn: 'right' }) + '</w:tc>' +
          '</w:tr>';
      });
      body += '<w:tbl><w:tblPr><w:tblW w:w="10346" w:type="dxa"/><w:tblBorders>' +
        '<w:top w:val="single" w:sz="4" w:space="0" w:color="DDD6BE"/>' +
        '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="' + corHex + '"/>' +
        '<w:insideH w:val="single" w:sz="2" w:space="0" w:color="EAE4D2"/>' +
        '<w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/>' +
        '</w:tblBorders><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
        rows + '</w:tbl>';
      body += wPara('', { line: 120, aft: 60 });
    }

    if (cols === 2) {
      body += wPara('', {
        line: 40,
        sectPr: '<w:sectPr>' + footRef + pgSzMar + '<w:cols w:space="708"/></w:sectPr>'
      });
    }

    caderno.musicas.forEach(function (m, idx) {
      const num = String(idx + 1).padStart(2, '0');
      const tm = rotuloTomMusica(m, soLetra);
      body += wPara(
        wRun(num + ' · ' + m.parteNome.toUpperCase(), { fonte: 'Calibri', b: true, sz: 16, cor: corHex }) +
        (tm ? wRun('   |   ' + tm, { fonte: 'Calibri', b: true, sz: 17, cor: corHex, shd: corSuave }) : ''),
        { quebraAntes: quebra && idx > 0, keepNext: true, bef: idx > 0 && !quebra ? 220 : 60, aft: 15, line: 220 }
      );
      body += wPara(
        wRun(m.titulo || 'Sem nome', { fonte: 'Georgia', b: true, sz: 25, cor: '14120E' }),
        { keepNext: true, aft: (comObs && m.obs && m.obs.trim()) ? 40 : 80, borda: 'D4CFC0', bordaSz: 4, line: 300 }
      );
      if (comObs && m.obs && m.obs.trim()) {
        body += wPara(
          wRun('↳ ' + m.obs.trim(), { fonte: 'Calibri', i: true, sz: 17, cor: '5C5644' }),
          { keepNext: true, aft: 80, shd: corSuave, bordaEsq: corHex, indEsq: 120, line: 220 }
        );
      }
      const corpoTxt = (soLetra && !m.semCifra) ? cifraParaSoLetra(m.textoFinal || '') : (m.textoFinal || '');
      const linhas = String(corpoTxt).replace(/\r\n?/g, '\n').replace(/\s+$/, '').split('\n');
      let comecou = false;                     // até a primeira linha de letra ou acorde, tudo fica preso ao título (não separa na virada da página)
      linhas.forEach(function (l) {
        const a = analisarLinhaCifra(l), preso = !comecou;
        if (a.tipo !== 'vazia' && a.tipo !== 'tom') comecou = true;
        if (a.tipo === 'vazia') {
          body += wPara('', { aft: 0, keepNext: preso, line: Math.round(lineTwip * 0.65) });
        } else if (!soLetra && (a.tipo === 'cifra' || a.tipo === 'tom')) {
          body += wPara(wRun(l, { b: true, sz: szHalf, cor: corHex }), { keepNext: true, keepLines: true });
        } else if (!soLetra && a.tipo === 'cifra_pref') {
          body += wPara(wRun(a.prefixo, { b: true, i: true, sz: szHalf, cor: '645F4C' }) + wRun(a.corpo, { b: true, sz: szHalf, cor: corHex }), { keepNext: true, keepLines: true });
        } else if (a.tipo === 'secao') {
          body += wPara(wRun(l, { fonte: 'Calibri', b: true, i: true, sz: szHalf, cor: '645F4C' }), { keepNext: true, bef: 60 });
        } else if (!soLetra && a.tipo === 'inline') {
          let runs = '', ult = 0;
          RE_INLINE_AC.lastIndex = 0;
          l.replace(RE_INLINE_AC, function (match, ac, off) {
            if (off > ult) runs += wRun(l.slice(ult, off), { sz: szHalf, cor: '14120E' });
            runs += wRun('[' + ac + ']', { b: true, sz: szHalf, cor: corHex });
            ult = off + match.length;
            return match;
          });
          if (ult < l.length) runs += wRun(l.slice(ult), { sz: szHalf, cor: '14120E' });
          body += wPara(runs, { keepLines: true });
        } else {
          body += wPara(wRun(l, { sz: szHalf, cor: '14120E' }), { keepLines: true });
        }
      });
    });

    const sectPrFinal = '<w:sectPr>' + footRef + (cols === 2 ? '<w:type w:val="continuous"/>' : '') + pgSzMar +
      (cols === 2 ? '<w:cols w:num="2" w:space="420" w:sep="1"/>' : '<w:cols w:space="708"/>') + '</w:sectPr>';

    const footerXml = XML + '<w:ftr ' + WNS + '><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="DDD6BE"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="10346"/></w:tabs></w:pPr>' +
      wRun(parNome + '  ·  ' + (caderno.titulo || 'Missa'), { fonte: 'Calibri', sz: 15, cor: '7A7462' }) +
      '<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="15"/><w:color w:val="7A7462"/></w:rPr><w:tab/></w:r>' +
      wRun('Página ', { fonte: 'Calibri', sz: 15, cor: '7A7462' }) +
      '<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:sz w:val="15"/><w:color w:val="' + corHex + '"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>' +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:sz w:val="15"/><w:color w:val="' + corHex + '"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>' +
      wRun(' de ', { fonte: 'Calibri', sz: 15, cor: '7A7462' }) +
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>' +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="15"/><w:color w:val="7A7462"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>' +
      '</w:p></w:ftr>';

    const WNS_R = WNS + ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    por('[Content_Types].xml', XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>');
    por('_rels/.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="' + REL + '/extended-properties" Target="docProps/app.xml"/></Relationships>');
    por('word/_rels/document.xml.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="' + REL + '/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="' + REL + '/footer" Target="footer1.xml"/></Relationships>');
    por('word/styles.xml', XML + '<w:styles ' + WNS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="' + szHalf + '"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>');
    por('word/footer1.xml', footerXml);
    por('word/document.xml', XML + '<w:document ' + WNS_R + '><w:body>' + body + sectPrFinal + '</w:body></w:document>');

    const agora = (opt.agora || new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
    por('docProps/core.xml', XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc((soLetra ? 'Letras - ' : 'Cifras - ') + (caderno.titulo || 'Missa')) + '</dc:title><dc:creator>' + esc(appNome) + '</dc:creator>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + agora + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + agora + '</dcterms:modified></cp:coreProperties>');
    por('docProps/app.xml', XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>' + esc(appNome) + '</Application></Properties>');

    const tipo = opt.tipo || 'blob';
    const go = { type: tipo, compression: 'DEFLATE', compressionOptions: { level: 6 } };
    if (tipo === 'blob') go.mimeType = MIME_DOCX;
    return zip.generateAsync(go);
  }

  function gerarHtmlCifras(caderno, opt) {
    opt = opt || {};
    const corHex = '#' + (COR_PRINT[caderno.cor] || COR_PRINT.verde);
    const corSuaveHex = '#' + (COR_PRINT_SUAVE[caderno.cor] || COR_PRINT_SUAVE.verde);
    const corDarkHex = '#' + (COR_PRINT_DARK[caderno.cor] || COR_PRINT_DARK.verde);
    const parNome = caderno.paroquiaNome || 'Paróquia';
    const parSub = caderno.paroquiaSub || '';
    const brasaoSrc = (caderno.brasao && caderno.brasao.indexOf('data:image/') === 0) ? caderno.brasao : '';
    const tituloArq = String((opt.soLetra ? 'Letras - ' : 'Cifras - ') + (caderno.titulo || 'Missa') + (caderno.data ? ' - ' + caderno.data : '')).replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
    const dadosJson = JSON.stringify({
      paroquiaNome: parNome,
      paroquiaSub: parSub,
      ministerio: caderno.ministerio || '',
      tempoNome: caderno.tempoNome || '',
      titulo: caderno.titulo || 'Missa',
      dataBR: caderno.dataBR || '',
      cor: corHex,
      tam: opt.tam || 'normal',
      colunas: opt.colunas === 2 ? 2 : 1,
      quebra: !!opt.quebra,
      indice: opt.indice !== false,
      mostrarObs: opt.mostrarObs !== false,
      soLetra: !!opt.soLetra,
      musicas: caderno.musicas.map(function (m) {
        return {
          parteNome: m.parteNome,
          titulo: m.titulo || 'Sem nome',
          tomOrig: m.tomOrig || '',
          tomAtual: m.tomAtual || '',
          capo: Number(m.capo || 0),
          obs: m.obs || '',
          link: m.link || '',
          cifraBase: m.cifraBase || m.textoFinal || '',
          semCifra: !!m.semCifra
        };
      })
    }).replace(/<\//g, '<\\/');

    return '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
      '<title>' + esc(tituloArq) + '</title>\n<style>\n' +
      ':root{--cor:' + corHex + ';--cor-s:' + corSuaveHex + ';--bg:#F7F6F2;--folha:#FFFFFF;--campo:#FAF9F6;--tinta:#1A1916;--apag:#706C60;--lin:#E2DFD5;--lin-f:#CFCAB9;--sh:0 6px 24px rgba(26,25,22,.07);--ft:Georgia,"Times New Roman",serif;--fs-ui:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;--fm:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}\n' +
      'body.escuro{--cor:' + corDarkHex + ';--cor-s:#182C23;--bg:#141412;--folha:#1D1C19;--campo:#24231E;--tinta:#F2EFE9;--apag:#989386;--lin:#2E2C26;--lin-f:#434036;--sh:0 10px 30px rgba(0,0,0,.45)}\n' +
      '*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--tinta);font:400 14.5px/1.5 var(--fs-ui);-webkit-font-smoothing:antialiased}\n' +
      '.bar{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;padding:10px 20px;background:var(--folha);border-bottom:1px solid var(--lin)}\n' +
      '.bar-tit{display:flex;align-items:center;gap:10px;min-width:0}\n' +
      '.bar-tit strong{font:700 17px/1.2 var(--ft);color:var(--tinta);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n' +
      '.bar-ctrl{display:flex;flex-wrap:wrap;align-items:center;gap:6px}\n' +
      '.bt{height:32px;padding:0 11px;border:1px solid var(--lin-f);border-radius:6px;background:var(--folha);color:var(--tinta);font:500 13px/1 var(--fs-ui);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap}\n' +
      '.bt:hover{background:var(--campo);border-color:var(--apag)}.bt.pri{background:var(--cor);border-color:var(--cor);color:#fff;font-weight:600}.bt.on{background:var(--cor-s);border-color:var(--cor);color:var(--cor);font-weight:600}body.escuro .bt.pri{color:#0D1712}\n' +
      '.wrap{max-width:980px;margin:0 auto;padding:24px 18px 64px}\n' +
      '.sheet{background:var(--folha);border:1px solid var(--lin);border-radius:10px;box-shadow:var(--sh);padding:34px 40px}\n' +
      '.cab{text-align:center;padding-bottom:18px;margin-bottom:22px;border-bottom:2px solid var(--cor)}\n' +
      '.cab img{width:52px;height:52px;border-radius:50%;object-fit:cover;background:#FBF9E9;border:1px solid var(--lin);margin-bottom:8px}\n' +
      '.cab small{display:block;font-size:10.5px;font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:var(--apag)}\n' +
      '.cab h1{margin:4px 0 3px;font:700 26px/1.15 var(--ft);color:var(--tinta)}.cab p{margin:0;font-size:13px;color:var(--apag)}\n' +
      '.idx{margin-bottom:24px;padding:13px 16px;border:1px solid var(--lin);border-left:3px solid var(--cor);border-radius:6px;background:var(--cor-s)}\n' +
      '.idx-t{font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--cor);margin:0 0 8px}\n' +
      '.idx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 18px}\n' +
      '.idx-a{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 6px;border-radius:4px;text-decoration:none;color:var(--tinta);font-size:12.5px}\n' +
      '.idx-a:hover{background:var(--folha)}.idx-a span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n' +
      '.idx-n{font-weight:700;color:var(--cor);margin-right:5px}.idx-p{font-size:11px;font-style:normal;color:var(--apag);margin-right:4px}\n' +
      '.idx-tm{flex:none;font:600 11.5px/1 var(--fm);color:var(--cor);background:var(--folha);border:1px solid var(--lin);padding:2px 6px;border-radius:4px}\n' +
      '.lista.col2{column-count:2;column-gap:32px}\n' +
      '.mus{break-inside:avoid;margin-bottom:24px;padding-bottom:18px;border-bottom:1px solid var(--lin);scroll-margin-top:68px}\n' +
      '.mus:last-child{border-bottom:0;margin-bottom:4px;padding-bottom:4px}\n' +
      '.mus-cab{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}\n' +
      '.mus-cab small{display:block;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--cor)}\n' +
      '.mus-cab strong{font:700 17px/1.25 var(--fs-ui);color:var(--tinta)}\n' +
      '.obs{margin:0 0 10px;padding:6px 10px;border-left:2.5px solid var(--cor);border-radius:0 4px 4px 0;background:var(--campo);color:var(--apag);font-size:12.5px;font-style:italic}\n' +
      '.tom{display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px}\n' +
      '.tom select{height:28px;padding:0 6px;border:1px solid var(--lin-f);border-radius:6px;background:var(--campo);color:var(--cor);font:600 12.5px var(--fm)}\n' +
      '.tom .bt{height:28px;padding:0 8px;font-size:12px}\n' +
      '.capo-tag{font:600 11.5px/1 var(--fm);color:var(--cor);background:var(--cor-s);border:1px solid var(--lin);padding:4px 7px;border-radius:4px}\n' +
      'pre{margin:0;font-family:var(--fm);font-size:var(--fs,13.5px);line-height:1.48;white-space:pre-wrap;word-break:break-word;overflow-x:auto}\n' +
      'body.so-letra pre{font-family:var(--fs-ui);font-size:calc(var(--fs,13.5px) + 1.5px);line-height:1.6}\n' +
      '.ac{color:var(--cor);font-weight:700}.sec{color:var(--apag);font-weight:600;font-style:italic}\n' +
      '.rod{margin-top:20px;padding-top:12px;border-top:1px solid var(--lin);display:flex;justify-content:space-between;gap:10px;font-size:11.5px;color:var(--apag)}\n' +
      '@media(max-width:740px){.wrap{padding:12px 10px 48px}.sheet{padding:20px 16px}.idx-grid,.lista.col2{grid-template-columns:1fr;column-count:1}.bar{padding:8px 12px}.bar-tit{width:100%}}\n' +
      '@media print{@page{size:A4;margin:12mm}.bar,.tom button,.tom select,.bt-ouvir{display:none!important}.tom-print{display:inline!important}body,body.escuro{--cor:' + corHex + ';--cor-s:' + corSuaveHex + ';background:#fff!important;color:#1A1916!important;--folha:#fff;--campo:#FAF9F6;--apag:#555;--lin:#DCD7C8}.wrap{max-width:none;padding:0}.sheet{border:0;box-shadow:none;padding:0}.idx{padding:10px 12px;margin-bottom:14px}.idx-grid{grid-template-columns:repeat(2,1fr);gap:3px 12px}.mus{break-inside:auto;margin-bottom:14px;padding-bottom:10px}.mus-cab{break-after:avoid}.mus.q{break-before:page;page-break-before:always}}\n' +
      '.tom-print{display:none;font:600 12.5px var(--fm);color:var(--cor)}\n' +
      '</style>\n</head>\n<body>\n' +
      '<header class="bar"><div class="bar-tit"><strong id="btit"></strong></div><div class="bar-ctrl">' +
      '<button class="bt pri" onclick="window.print()">Imprimir / PDF</button>' +
      '<button class="bt" onclick="mudarFs(-1)">A−</button><button class="bt" onclick="mudarFs(1)">A+</button>' +
      '<button class="bt" id="bcol" onclick="alternarCol()">2 colunas</button>' +
      '<button class="bt" id="blet" onclick="alternarLetra()">Só letra</button>' +
      '<button class="bt" id="brol" onclick="alternarRolar()">Rolar</button>' +
      '<button class="bt" id="btem" onclick="document.body.classList.toggle(\'escuro\')">Escuro</button>' +
      '</div></header>\n<main class="wrap"><article class="sheet"><div class="cab">' +
      (brasaoSrc ? '<img src="' + brasaoSrc + '" alt="">' : '') +
      '<small id="p"></small><h1 id="t"></h1><p id="s"></p></div><div id="idx"></div><div class="lista" id="l"></div><footer class="rod"><span id="rod"></span><span id="rodc"></span></footer></article></main>\n' +
      '<script>\nconst D=' + dadosJson + ';\n' +
      'const NI={C:0,"B#":0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,Fb:4,F:5,"E#":5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11,Cb:11};\n' +
      'const TM=["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"],Tm=["Cm","C#m","Dm","Ebm","Em","Fm","F#m","Gm","G#m","Am","Bbm","Bm"];\n' +
      'const ES=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"],EB=["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"],EN=["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"];\n' +
      'const TB={F:1,Bb:1,Eb:1,Ab:1,Db:1,Gb:1,Cb:1,Dm:1,Gm:1,Cm:1,Fm:1,Bbm:1,Ebm:1},TS={G:1,D:1,A:1,E:1,B:1,"F#":1,"C#":1,Em:1,Bm:1,"F#m":1,"C#m":1,"G#m":1,"D#m":1};\n' +
      'const RA=/^([A-G][#b]?)((?:\\((?:maj|min|dim|aug|sus|add|M|m|[#b+\\-°ºø]|\\d|\\/)+\\)|(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\\+|-|Δ)|[#b+\\-]\\d{1,2}|\\d{1,2}[#b+\\-M]?|\\/[#b+\\-]?\\d{1,2}[#b+\\-M]?)*)(?:\\/([A-G][#b]?))?$/;\n' +
      'const RS=/^(?:\\|+|\\-+|–|—|~|\\.{2,}|,|\\/|\\*|↓|↑|%|N\\.?C\\.?|\\(?[1-9]x\\)?|\\(?x[1-9]\\)?|\\(?bis\\)?|\\(|\\)|\\[|\\]|:)$/i;\n' +
      'const RT=/^(\\s*tom(?:\\s+original)?\\s*:\\s*)([A-G][#b]?m?)(.*)$/i,RP=/^(\\s*(?:\\[[^\\]]{1,26}\\]|[A-Za-zÀ-ÿ0-9ªº\\s-]{1,22}:|(?:intro(?:du[çc][ãa]o)?|solo|ponte|refr[ãa]o|coro|final|coda|interl[úu]dio|estrofe|verso|bis|base|volta)\\b\\.?)\\s+)(.+)$/i,RSEC=/^\\s*(?:\\[[^\\]]{1,36}\\]|[A-Za-zÀ-ÿ0-9ªº\\s-]{1,24}:)\\s*$/;\n' +
      'const RIN=/\\[([A-G][#b]?(?:\\((?:maj|min|dim|aug|sus|add|M|m|[#b+\\-°ºø]|\\d|\\/)+\\)|(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\\+|-|Δ)|[#b+\\-]\\d{1,2}|\\d{1,2}[#b+\\-M]?|\\/[#b+\\-]?\\d{1,2}[#b+\\-M]?)*(?:\\/[A-G][#b]?)?)\\]/g;\n' +
      'function normC(s){return String(s==null?"":s).replace(/\\r\\n?/g,"\\n").replace(/[\\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000]/g," ").replace(/[\\u200B-\\u200D\\uFEFF]/g,"").replace(/♯/g,"#").replace(/♭/g,"b")}\n' +
      'function pT(t){const m=/^([A-G][#b]?)(m?)$/.exec(String(t||"").trim());return m&&m[1]in NI?{i:NI[m[1]],m:m[2]==="m",t:m[1]+m[2]}:null}\n' +
      'function desl(t,st){const p=pT(t);if(!p)return"";return(p.m?Tm:TM)[((p.i+st)%12+12)%12]}\n' +
      'function lb(tok){let a="",b="",t=tok;while(t&&"(|[".indexOf(t[0])>=0){a+=t[0];t=t.slice(1)}while(t&&"|]*,.;:".indexOf(t[t.length-1])>=0){b=t[t.length-1]+b;t=t.slice(0,-1)}while(t&&t[t.length-1]===")"){if((t.match(/\\)/g)||[]).length>(t.match(/\\(/g)||[]).length){b=")"+b;t=t.slice(0,-1)}else break}return{a,meio:t,b}}\n' +
      'function ehTok(tok){const p=lb(tok);if(!p.meio)return false;if(RA.test(p.meio))return true;if(/[-–—]/.test(p.meio)){const ps=p.meio.split(/[-–—]+/);if(ps.length>1&&ps.every(x=>{const q=lb(x);return q.meio&&RA.test(q.meio)}))return true}return false}\n' +
      'function ehC(s){const tk=normC(s).trim().split(/\\s+/).filter(Boolean);if(!tk.length)return false;let n=0;for(const x of tk){if(RS.test(x))continue;if(ehTok(x))n++;else return false}return n>0}\n' +
      'function tAc(ac,d,e){const m=RA.exec(ac);return m?e[(NI[m[1]]+d)%12]+m[2]+(m[3]?"/"+e[(NI[m[3]]+d)%12]:""):ac}\n' +
      'function tTok(tk,d,e){const b=lb(tk);if(!b.meio)return tk;if(RA.test(b.meio))return b.a+tAc(b.meio,d,e)+b.b;if(/[-–—]/.test(b.meio)){const sg=b.meio.split(/([-–—]+)/);if(sg.every((x,k)=>k%2===1||(lb(x).meio&&RA.test(lb(x).meio))))return b.a+sg.map((x,k)=>{if(k%2===1)return x;const q=lb(x);return q.a+tAc(q.meio,d,e)+q.b}).join("")+b.b}return tk}\n' +
      'function tTr(txt,d,e){const s=normC(txt);let o="",p=0,n=s.length,c=0;while(p<n){if(/\\s/.test(s[p])){const i=p;while(p<n&&/\\s/.test(s[p]))p++;let w=s.slice(i,p);if(w.indexOf("\\t")<0&&c!==0){if(c>0){const k=Math.min(c,Math.max(0,w.length-1));w=w.slice(k);c-=k}else{w+=" ".repeat(-c);c=0}}o+=w}else{const i=p;while(p<n&&!/\\s/.test(s[p]))p++;const tk=s.slice(i,p),nv=tTok(tk,d,e);c+=nv.length-tk.length;o+=nv}}return o}\n' +
      'function transpor(txt,o,d){const s=normC(txt),po=pT(o),pd=pT(d);if(!po||!pd||po.t===pd.t)return s;const dl=((pd.i-po.i)%12+12)%12,e=TB[pd.t]?EB:(TS[pd.t]?ES:EN);return s.split("\\n").map(l=>{const mt=RT.exec(l);if(mt){const p=pT(mt[2]);return p?mt[1]+e[(p.i+dl)%12]+(p.m?"m":"")+mt[3]:l}const mp=RP.exec(l);if(mp&&ehC(mp[2]))return mp[1]+tTr(mp[2],dl,e);if(ehC(l))return tTr(l,dl,e);if(RIN.test(l)){RIN.lastIndex=0;return l.replace(RIN,(m,ac)=>"["+tAc(ac,dl,e)+"]")}return l}).join("\\n")}\n' +
      'function escH(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}\n' +
      'function soLet(txt){const out=[];normC(txt).split("\\n").forEach(l=>{if(!l.trim()){if(out.length&&out[out.length-1]!=="")out.push("");return}if(RT.test(l)||ehC(l))return;const mp=RP.exec(l);if(mp&&ehC(mp[2]))return;if(RSEC.test(l)){if(/intro|solo|instrumental/i.test(l))return;if(out.length&&out[out.length-1]!=="")out.push("");out.push(l.trim());return}const t=l.replace(RIN,"").replace(/\\s+/g," ").trim();if(t)out.push(t)});while(out.length&&!out[0])out.shift();while(out.length&&!out[out.length-1])out.pop();return out.join("\\n")}\n' +
      'function fmt(txt){return normC(txt).split("\\n").map(l=>{if(!l.trim())return"";if(soLetra){if(RSEC.test(l))return"<span class=sec>"+escH(l)+"</span>";return escH(l)}const mt=RT.exec(l);if(mt)return"<span class=ac>"+escH(l)+"</span>";const mp=RP.exec(l);if(mp&&ehC(mp[2]))return"<span class=sec>"+escH(mp[1])+"</span><span class=ac>"+escH(mp[2])+"</span>";if(ehC(l))return"<span class=ac>"+escH(l)+"</span>";if(RSEC.test(l))return"<span class=sec>"+escH(l)+"</span>";RIN.lastIndex=0;if(RIN.test(l)){RIN.lastIndex=0;return escH(l).replace(RIN,"<span class=ac>[$1]</span>")}return escH(l)}).join("\\n")}\n' +
      'let fs=D.tam==="pequena"?11.5:(D.tam==="grande"?15.5:13.5),col=D.colunas,soLetra=!!D.soLetra,rolando=false,rafId=0,lastTs=0,acc=0;\n' +
      'function mudarFs(d){fs=Math.max(9.5,Math.min(22,fs+d));document.documentElement.style.setProperty("--fs",fs+"px")}\n' +
      'function alternarCol(){col=col===2?1:2;document.getElementById("l").classList.toggle("col2",col===2);document.getElementById("bcol").textContent=col===2?"1 coluna":"2 colunas"}\n' +
      'function alternarLetra(){soLetra=!soLetra;render()}\n' +
      'function passoR(ts){if(!rolando)return;if(!lastTs)lastTs=ts;const dt=Math.min(0.1,(ts-lastTs)/1000);lastTs=ts;acc+=24*dt;if(acc>=1){const inc=Math.floor(acc);acc-=inc;const a=window.scrollY;window.scrollTo(0,a+inc);if(window.scrollY===a&&a>0){alternarRolar();return}}rafId=requestAnimationFrame(passoR)}\n' +
      'function alternarRolar(){rolando=!rolando;const b=document.getElementById("brol");b.classList.toggle("on",rolando);b.textContent=rolando?"Parar":"Rolar";if(rolando){lastTs=0;acc=0;rafId=requestAnimationFrame(passoR)}else if(rafId){cancelAnimationFrame(rafId);rafId=0}}\n' +
      'function render(){document.body.classList.toggle("so-letra",soLetra);document.getElementById("blet").classList.toggle("on",soLetra);document.getElementById("blet").textContent=soLetra?"Só letra ✓":"Só letra";document.getElementById("btit").textContent=(soLetra?"Caderno de Letras":"Caderno de Cifras")+" · "+D.titulo;document.getElementById("p").textContent=D.paroquiaNome+(D.paroquiaSub?" · "+D.paroquiaSub:"");document.getElementById("t").textContent=D.titulo;const sub=[D.dataBR,D.ministerio,D.tempoNome,soLetra?"Caderno de Letras":"Caderno de Cifras"].filter(Boolean).join(" · ");document.getElementById("s").textContent=sub;document.getElementById("rod").textContent=D.paroquiaNome+" · "+D.titulo;document.getElementById("rodc").textContent=D.musicas.length+(D.musicas.length===1?" canto":" cantos");const idxBox=document.getElementById("idx");if(D.indice&&D.musicas.length>1){idxBox.innerHTML="<div class=idx><div class=idx-t>Índice dos Cantos ("+D.musicas.length+") — toque para ir direto</div><div class=idx-grid>"+D.musicas.map((m,i)=>{const num=String(i+1).padStart(2,"0");const tm=!soLetra&&!m.semCifra&&m.tomAtual?(m.capo?m.tomAtual+" · C"+m.capo:m.tomAtual):(m.semCifra?"letra":"");return"<a class=idx-a href=#m-"+i+"><span><b class=idx-n>"+num+"</b><em class=idx-p>"+escH(m.parteNome)+" — </em>"+escH(m.titulo)+"</span>"+(tm?"<b class=idx-tm>"+escH(tm)+"</b>":"")+"</a>"}).join("")+"</div></div>"}else{idxBox.innerHTML=""}const l=document.getElementById("l");l.classList.toggle("col2",col===2);document.getElementById("bcol").textContent=col===2?"1 coluna":"2 colunas";document.documentElement.style.setProperty("--fs",fs+"px");l.innerHTML="";D.musicas.forEach((m,i)=>{const art=document.createElement("article");art.id="m-"+i;art.className="mus"+(D.quebra&&i>0?" q":"");const num=String(i+1).padStart(2,"0");const tomExib=(!m.semCifra&&m.tomAtual&&m.capo)?desl(m.tomAtual,-m.capo):m.tomAtual;const txtBase=m.semCifra?m.cifraBase:transpor(m.cifraBase,m.tomOrig,tomExib);const txt=soLetra&&!m.semCifra?soLet(txtBase):txtBase;const po=pT(m.tomOrig),lista=po&&po.m?Tm:TM;let tomHtml="";if(!soLetra&&!m.semCifra&&m.tomOrig){const printRot="Tom: "+m.tomAtual+(m.capo&&tomExib?" · Capo "+m.capo+" ("+tomExib+")":"");tomHtml="<div class=tom><span class=tom-print>"+escH(printRot)+"</span>"+(m.capo&&tomExib?"<span class=capo-tag>Capo "+m.capo+" → "+escH(tomExib)+"</span>":"")+"<button class=bt data-i="+i+" data-d=-1>−½</button><select class=sel-t data-i="+i+">"+lista.map(k=>"<option value=\\""+k+"\\""+(k===m.tomAtual?" selected":"")+">"+k+(k===m.tomOrig?" ★":"")+"</option>").join("")+"</select><button class=bt data-i="+i+" data-d=1>+½</button><select class=sel-c data-i="+i+">"+[0,1,2,3,4,5,6,7].map(c=>"<option value="+c+(c===m.capo?" selected":"")+">"+(c===0?"Sem capo":"Capo "+c)+"</option>").join("")+"</select>"+(m.link?"<a class=\\"bt bt-ouvir\\" href=\\""+escH(m.link)+"\\" target=_blank rel=noopener>Ouvir</a>":"")+"</div>"}else if(m.link){tomHtml="<div class=tom><a class=\\"bt bt-ouvir\\" href=\\""+escH(m.link)+"\\" target=_blank rel=noopener>Ouvir</a></div>"}const obsHtml=(D.mostrarObs&&m.obs&&m.obs.trim())?"<div class=obs>↳ "+escH(m.obs.trim())+"</div>":"";art.innerHTML="<div class=mus-cab><div><small>"+num+" · "+escH(m.parteNome)+"</small><strong>"+escH(m.titulo)+"</strong></div>"+tomHtml+"</div>"+obsHtml+"<pre>"+fmt(txt)+"</pre>";l.appendChild(art)});l.querySelectorAll(".tom button").forEach(b=>b.onclick=()=>{const m=D.musicas[+b.dataset.i],p=pT(m.tomAtual||m.tomOrig);if(!p)return;const idx=((p.i+(+b.dataset.d))%12+12)%12;m.tomAtual=(p.m?Tm:TM)[idx];render()});l.querySelectorAll(".sel-t").forEach(s=>s.onchange=()=>{D.musicas[+s.dataset.i].tomAtual=s.value;render()});l.querySelectorAll(".sel-c").forEach(s=>s.onchange=()=>{D.musicas[+s.dataset.i].capo=+s.value||0;render()})}\n' +
      'render();\n<\/script>\n</body>\n</html>';
  }

  return {
    EMU_POL: EMU_POL, EMU_PT: EMU_PT, SLD: SLD, CAIXA: CAIXA, AZUL: AZUL, FATOR_LINHA: FATOR_LINHA, MIME_PPTX: MIME_PPTX, MIME_DOCX: MIME_DOCX,
    SECOES: SECOES, PARTES: PARTES, roteiroPadrao: roteiroPadrao,
    definirLarguras: definirLarguras, larguraTexto: larguraTexto, contarLinhas: contarLinhas,
    parseTexto: parseTexto, serializar: serializar, textoPuro: textoPuro, textoDaLinha: textoDaLinha, normalizar: normalizar, chaveTexto: chaveTexto,
    alinharSlidesCifra: alinharSlidesCifra, marcaDoPovo: marcaDoPovo, arrumarCompleto: arrumarCompleto, fatiarCompleto: fatiarCompleto, slidesDasRespostas: slidesDasRespostas,
    desenharSlide: desenharSlide, desenharTitulo: desenharTitulo, montarMissa: montarMissa, apararBrancos: apararBrancos,
    xmlSlide: xmlSlide, gerarPptx: gerarPptx, lerPptx: lerPptx, classificar: classificar, nomeBonito: nomeBonito,
    TOMS_MAIORES: TOMS_MAIORES, TOMS_MENORES: TOMS_MENORES, COR_PRINT: COR_PRINT,
    parseTom: parseTom, canonizarTom: canonizarTom, escalaParaTom: escalaParaTom, semitonsEntre: semitonsEntre,
    deslocarTom: deslocarTom, tonsDoMesmoModo: tonsDoMesmoModo, analisarLinhaCifra: analisarLinhaCifra,
    limparTextoCifra: limparTextoCifra, limparCifraCifraClub: limparCifraCifraClub, transporCifra: transporCifra, detectarTom: detectarTom, limparHifensLetra: limparHifensLetra, detectarHifensDuvidosos: detectarHifensDuvidosos, extrairLetraDaCifra: extrairLetraDaCifra,
    quebrarCifraPorLargura: quebrarCifraPorLargura, cifraParaSoLetra: cifraParaSoLetra, gerarTxtCifras: gerarTxtCifras, gerarDocxCifras: gerarDocxCifras, gerarHtmlCifras: gerarHtmlCifras
  };
});
