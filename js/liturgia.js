/* Calendário litúrgico (Brasil) e leitura do texto colado da Liturgia Diária.
   Sem dependências: funciona offline e pode ser testado fora do navegador. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.LiturgiaBR = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MS = 86400000;

  /* Datas em UTC para não escorregar um dia por causa de fuso ou horário de verão */
  function d(a, m, dia) { return new Date(Date.UTC(a, m - 1, dia)); }
  function mais(x, n) { return new Date(x.getTime() + n * MS); }
  function dif(a, b) { return Math.round((a.getTime() - b.getTime()) / MS); }
  function iso(x) { return x.toISOString().slice(0, 10); }
  function deIso(s) {
    const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!r) return null;
    const x = d(+r[1], +r[2], +r[3]);
    return iso(x) === s ? x : null;
  }
  function domingoDesde(x) { return mais(x, (7 - x.getUTCDay()) % 7); }

  function pascoa(a) {
    const g = a % 19, c = Math.floor(a / 100), e = a % 100;
    const f = Math.floor((c + 8) / 25), k = Math.floor((c - f + 1) / 3);
    const h = (19 * g + c - Math.floor(c / 4) - k + 15) % 30;
    const l = (32 + 2 * (c % 4) + 2 * Math.floor(e / 4) - h - (e % 4)) % 7;
    const m = Math.floor((g + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return d(a, Math.floor(n / 31), (n % 31) + 1);
  }

  const cacheAno = {};
  /** Datas-chave e celebrações próprias do ano civil */
  function dadosDoAno(a) {
    if (cacheAno[a]) return cacheAno[a];
    const P = pascoa(a);
    const adv = domingoDesde(d(a, 11, 27));
    const epi = domingoDesde(d(a, 1, 2));
    const bat = epi.getUTCDate() >= 7 ? mais(epi, 1) : mais(epi, 7);
    const natalDom = d(a, 12, 25).getUTCDay() === 0;
    const k = { P: P, cinzas: mais(P, -46), ramos: mais(P, -7), pent: mais(P, 49), adv: adv, rei: mais(adv, -7), epi: epi, bat: bat };
    const mapa = {};
    // quanto menor o grau, mais forte a celebração (tabela dos dias litúrgicos)
    const poe = function (x, grau, chave, titulo, tempo, cor, o) {
      const i = iso(x);
      const c = Object.assign({ grau: grau, chave: chave, titulo: titulo, tempo: tempo, cor: cor, gloria: true, creio: grau <= 6 }, o || {});
      if (!mapa[i] || c.grau < mapa[i].grau) mapa[i] = c;
    };

    poe(d(a, 1, 1), 3, 'mae-de-deus', 'Santa Maria, Mãe de Deus', 'natal', 'branco', { preceito: true });
    poe(epi, 2, 'epifania', 'Epifania do Senhor', 'natal', 'branco');
    poe(bat, 5, 'batismo', 'Batismo do Senhor', 'natal', 'branco');
    poe(k.cinzas, 2, 'cinzas', 'Quarta-feira de Cinzas', 'quaresma', 'roxo', { gloria: false, creio: false, aleluia: false });
    poe(k.ramos, 2, 'ramos', 'Domingo de Ramos e da Paixão do Senhor', 'quaresma', 'vermelho', { gloria: false, aleluia: false });
    ['Segunda', 'Terça', 'Quarta'].forEach(function (n, i) {
      poe(mais(P, -6 + i), 2, 'semana-santa-' + (i + 2), n + '-feira da Semana Santa', 'quaresma', 'roxo', { gloria: false, creio: false, aleluia: false });
    });
    poe(mais(P, -3), 1, 'ceia', 'Missa da Ceia do Senhor', 'quaresma', 'branco', { gloria: true, creio: false, aleluia: false });
    poe(mais(P, -2), 1, 'paixao', 'Celebração da Paixão do Senhor', 'quaresma', 'vermelho', { gloria: false, creio: false, aleluia: false });
    poe(mais(P, -1), 1, 'vigilia-pascal', 'Vigília Pascal', 'pascoa', 'branco', { gloria: true, creio: false, variosSalmos: true });
    poe(P, 1, 'pascoa', 'Domingo de Páscoa da Ressurreição do Senhor', 'pascoa', 'branco');
    for (let i = 1; i <= 6; i++) poe(mais(P, i), 2, 'oitava-pascoa-' + i, DIAS[i] + ' na Oitava da Páscoa', 'pascoa', 'branco', { creio: false });
    poe(mais(P, 42), 2, 'ascensao', 'Ascensão do Senhor', 'pascoa', 'branco');
    poe(k.pent, 2, 'pentecostes', 'Domingo de Pentecostes', 'pentecostes', 'vermelho', { vigiliaPropria: true });
    poe(mais(P, 56), 3, 'trindade', 'Santíssima Trindade', 'solenidades', 'branco');
    poe(mais(P, 60), 3, 'corpus', 'Santíssimo Corpo e Sangue de Cristo', 'solenidades', 'branco', { preceito: true });
    poe(mais(P, 68), 3, 'sagrado-coracao', 'Sagrado Coração de Jesus', 'solenidades', 'branco');
    poe(k.rei, 3, 'cristo-rei', 'Nosso Senhor Jesus Cristo, Rei do Universo', 'solenidades', 'branco');

    // São José e Anunciação mudam de dia quando batem com domingo da Quaresma, Semana Santa ou Oitava
    let jose = d(a, 3, 19);
    if (jose >= k.ramos && jose < mais(P, 8)) jose = mais(k.ramos, -1);
    else if (jose.getUTCDay() === 0 && jose > k.cinzas) jose = mais(jose, 1);
    poe(jose, 3, 'sao-jose', 'São José, esposo da Virgem Maria', 'solenidades', 'branco', { aleluia: false });
    let anun = d(a, 3, 25);
    if (anun >= k.ramos && anun < mais(P, 8)) anun = mais(P, 8);
    else if (anun.getUTCDay() === 0) anun = mais(anun, 1);
    poe(anun, 3, 'anunciacao', 'Anunciação do Senhor', 'solenidades', 'branco', { aleluia: anun > P });
    let joao = d(a, 6, 24);
    if (iso(joao) === iso(mais(P, 68))) joao = mais(joao, -1);
    else if (iso(joao) === iso(mais(P, 60))) joao = mais(joao, 1);
    poe(joao, 3, 'sao-joao', 'Nascimento de São João Batista', 'solenidades', 'branco', { vigiliaPropria: true });

    // No Brasil estas três passam para o domingo
    poe(domingoDesde(d(a, 6, 28)), 3, 'pedro-paulo', 'São Pedro e São Paulo, Apóstolos', 'solenidades', 'vermelho', { vigiliaPropria: true });
    poe(domingoDesde(d(a, 8, 15)), 3, 'assuncao', 'Assunção de Nossa Senhora', 'mariano', 'branco', { vigiliaPropria: true });
    poe(d(a, 11, 2).getUTCDay() === 0 ? d(a, 11, 1) : domingoDesde(d(a, 11, 1)), 3, 'todos-santos', 'Todos os Santos', 'solenidades', 'branco');
    poe(d(a, 11, 2), 3, 'finados', 'Comemoração de Todos os Fiéis Defuntos', 'comum', 'roxo', { gloria: false, creio: false, variosSalmos: true });
    poe(d(a, 10, 12), 3, 'aparecida', 'Nossa Senhora da Conceição Aparecida', 'mariano', 'branco', { preceito: true });
    const imac = d(a, 12, 8);
    poe(imac, imac.getUTCDay() === 0 ? 1.9 : 3, 'imaculada', 'Imaculada Conceição de Nossa Senhora', 'mariano', 'branco', { preceito: true });
    poe(d(a, 12, 25), 2, 'natal', 'Natal do Senhor', 'natal', 'branco', { preceito: true, vigiliaPropria: true, variosSalmos: true });
    poe(natalDom ? d(a, 12, 30) : domingoDesde(d(a, 12, 26)), 5, 'sagrada-familia', 'Sagrada Família de Jesus, Maria e José', 'natal', 'branco', { creio: !natalDom });

    // Festas do Senhor vencem o domingo comum; as demais só valem em dia de semana
    [[2, 2, 'apresentacao', 'Apresentação do Senhor', 'branco'], [8, 6, 'transfiguracao', 'Transfiguração do Senhor', 'branco'],
     [9, 14, 'santa-cruz', 'Exaltação da Santa Cruz', 'vermelho'], [11, 9, 'latrao', 'Dedicação da Basílica do Latrão', 'branco']].forEach(function (f) {
      const x = d(a, f[0], f[1]);
      poe(x, 5, f[2], f[3], 'solenidades', f[4], { creio: x.getUTCDay() === 0 });
    });
    [[1, 25, 'Conversão de São Paulo, Apóstolo', 'branco'], [2, 22, 'Cátedra de São Pedro, Apóstolo', 'branco'], [4, 25, 'São Marcos, Evangelista', 'vermelho'],
     [5, 3, 'São Filipe e São Tiago, Apóstolos', 'vermelho'], [5, 14, 'São Matias, Apóstolo', 'vermelho'], [5, 31, 'Visitação de Nossa Senhora', 'branco', 'mariano'],
     [7, 3, 'São Tomé, Apóstolo', 'vermelho'], [7, 16, 'Nossa Senhora do Carmo', 'branco', 'mariano'], [7, 22, 'Santa Maria Madalena', 'branco'],
     [7, 25, 'São Tiago, Apóstolo', 'vermelho'], [8, 10, 'São Lourenço, Diácono e Mártir', 'vermelho'], [8, 23, 'Santa Rosa de Lima', 'branco'],
     [8, 24, 'São Bartolomeu, Apóstolo', 'vermelho'], [9, 8, 'Natividade de Nossa Senhora', 'branco', 'mariano'], [9, 21, 'São Mateus, Apóstolo e Evangelista', 'vermelho'],
     [9, 29, 'São Miguel, São Gabriel e São Rafael, Arcanjos', 'branco'], [10, 18, 'São Lucas, Evangelista', 'vermelho'], [10, 28, 'São Simão e São Judas Tadeu, Apóstolos', 'vermelho'],
     [11, 30, 'Santo André, Apóstolo', 'vermelho'], [12, 12, 'Nossa Senhora de Guadalupe', 'branco', 'mariano'], [12, 26, 'Santo Estêvão, Primeiro Mártir', 'vermelho', 'natal'],
     [12, 27, 'São João, Apóstolo e Evangelista', 'branco', 'natal'], [12, 28, 'Santos Inocentes, Mártires', 'vermelho', 'natal']].forEach(function (f) {
      const x = d(a, f[0], f[1]);
      poe(x, 7, 'festa-' + f[0] + '-' + f[1], f[2], f[4] || 'solenidades', f[3], { creio: false, aleluia: !(x >= k.cinzas && x < P) });
    });
    k.mapa = mapa;
    return (cacheAno[a] = k);
  }

  /** Domingo ou dia de semana comum, sem olhar as solenidades e festas */
  function diaDoTempo(x) {
    const a = x.getUTCFullYear(), k = dadosDoAno(a), ds = x.getUTCDay(), dom = ds === 0;
    const mk = function (n, seq, tempo, cor, o) {
      return Object.assign({ grau: dom ? (tempo === 'comum' || tempo === 'natal' ? 6 : 2) : 12, chave: tempo + '-' + n + '-' + ds,
        titulo: dom ? n + 'º Domingo ' + seq : DIAS[ds] + ' da ' + n + 'ª semana ' + seq, tempo: tempo, cor: cor, gloria: dom, creio: dom }, o || {});
    };
    if (x >= d(a, 12, 25) || x <= k.bat) {
      const nome = dom ? '2º Domingo depois do Natal' : (x >= d(a, 12, 25) ? DIAS[ds] + ' na Oitava do Natal' : DIAS[ds] + ' do Tempo do Natal');
      return { grau: dom ? 6 : (x >= d(a, 12, 25) ? 9 : 12), chave: 'tempo-natal-' + iso(x).slice(5), titulo: nome, tempo: 'natal', cor: 'branco', gloria: dom || x >= d(a, 12, 25), creio: dom };
    }
    if (x >= k.adv) {
      const n = Math.floor(dif(x, k.adv) / 7) + 1;
      return mk(n, 'do Advento', 'advento', dom && n === 3 ? 'rosa' : 'roxo', { gloria: false });
    }
    if (x >= k.cinzas && x < k.P) {
      const n = Math.floor(dif(x, mais(k.cinzas, 4)) / 7) + 1;
      if (n < 1) return { grau: 9, chave: 'cinzas-' + ds, titulo: DIAS[ds] + ' depois das Cinzas', tempo: 'quaresma', cor: 'roxo', gloria: false, creio: false, aleluia: false };
      return mk(n, 'da Quaresma', 'quaresma', dom && n === 4 ? 'rosa' : 'roxo', { gloria: false, aleluia: false });
    }
    if (x >= k.P && x <= k.pent) return mk(Math.floor(dif(x, k.P) / 7) + 1, 'da Páscoa', 'pascoa', 'branco');
    if (x < k.cinzas) {
      const base = mais(k.bat, -k.bat.getUTCDay());
      return mk(Math.floor(dif(x, base) / 7) + 1, 'do Tempo Comum', 'comum', 'verde');
    }
    const ini = mais(x, -ds);
    return mk(34 - Math.round(dif(k.rei, ini) / 7), 'do Tempo Comum', 'comum', 'verde');
  }

  /** Celebração de um dia do calendário (sem considerar missa de véspera) */
  function celebracao(isoDia) {
    const x = deIso(isoDia); if (!x) return null;
    const a = x.getUTCFullYear(), k = dadosDoAno(a);
    const base = diaDoTempo(x), propria = k.mapa[isoDia];
    const c = Object.assign({}, propria && propria.grau <= base.grau ? propria : base);
    if (c.aleluia !== false) c.aleluia = true;
    const al = x >= k.adv ? a + 1 : a;
    c.iso = isoDia;
    c.ano = ['C', 'A', 'B'][al % 3];
    c.domingo = x.getUTCDay() === 0;
    c.solene = c.grau <= 4;
    c.id = c.chave + '|' + (c.domingo || c.grau <= 6 ? c.ano : (al % 2 ? 'I' : 'II'));
    return c;
  }

  /** Último horário escrito no campo livre "Horário / Ministério" ("Sáb 19h30 · Min. Luz") */
  function horaDoTexto(txt) {
    const re = /(?:^|[^\d])([01]?\d|2[0-3])\s*(?:h(?:oras?|rs?)?\s*([0-5]\d)?(?![a-zà-ÿ])|:([0-5]\d))/gi;
    let r, maior = null;
    while ((r = re.exec(String(txt || ''))) !== null) {
      const v = +r[1] + (+(r[2] || r[3] || 0)) / 60;
      if (maior === null || v > maior) maior = v;
    }
    return maior;
  }

  /**
   * Liturgia que vale para uma missa. Sábado à noite já é domingo.
   * modo: '' (automático), 'dia' (liturgia do próprio dia) ou 'seguinte' (véspera: liturgia do dia seguinte).
   */
  function liturgiaDaMissa(isoDia, horario, modo) {
    const x = deIso(isoDia); if (!x) return null;
    const hoje = celebracao(isoDia), amanha = celebracao(iso(mais(x, 1)));
    const hora = horaDoTexto(horario), ds = x.getUTCDay();
    const podeVespera = hoje.chave !== 'vigilia-pascal' && (amanha.domingo || !!amanha.preceito);
    const maisForte = amanha.grau < hoje.grau || (amanha.chave === 'natal');
    const noite = hora !== null ? hora >= 16 : (ds === 6 && !!amanha.domingo);
    let vespera = podeVespera && noite && maisForte;
    if (modo === 'dia') vespera = false;
    if (modo === 'seguinte' && podeVespera) vespera = true;
    const c = Object.assign({}, vespera ? amanha : hoje);
    c.vespera = vespera;
    c.dataMissa = isoDia;
    c.podeVespera = podeVespera;
    c.outra = podeVespera ? (vespera ? hoje : amanha) : null;
    c.hora = hora;
    c.semHora = hora === null;
    c.sabado = ds === 6;
    // duas celebrações fortes na mesma noite: o app sugere, mas quem decide é o padre
    c.confirmar = podeVespera && noite && hoje.grau <= 5;
    c.vigiliaPropria = !!(c.vigiliaPropria && vespera);
    return c;
  }

  function porExtenso(isoDia) {
    const x = deIso(isoDia); if (!x) return '';
    return DIAS[x.getUTCDay()].toLowerCase().replace('-feira', '') + ', ' + x.getUTCDate() + ' de ' + MESES[x.getUTCMonth()];
  }

  /* ───────── Texto colado da Liturgia Diária ───────── */
  const semAcento = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };

  /** Data escrita no texto colado; '' quando não houver */
  function dataNoTexto(txt) {
    const s = semAcento(txt);
    let r = /(\d{1,2})[ºo°]?\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+(\d{4}))/.exec(s);
    if (r) return iso(d(+r[3], MESES.map(semAcento).indexOf(r[2]) + 1, +r[1]));
    r = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(s);
    return r && +r[2] >= 1 && +r[2] <= 12 ? iso(d(+r[3], +r[2], +r[1])) : '';
  }

  /** Dia da semana citado no cabeçalho (0 a 6), antes das leituras; -1 quando não houver */
  function diaSemanaNoTexto(txt) {
    const s = semAcento(txt);
    const corte = s.search(/primeira leitura|1a leitura|1ª leitura|salmo responsorial|responsorio/);
    const cab = corte >= 0 ? s.slice(0, corte) : s.slice(0, 160);
    const r = /\b(domingo|segunda|terca|quarta|quinta|sexta)(?:-feira)?\b(?!\s*leitura)|\bsabado\b/.exec(cab);
    if (!r) return -1;
    return { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 }[r[0].replace('-feira', '')];
  }

  /** O texto colado é da celebração certa? 'certo', 'errado' ou 'sem-data' */
  function conferirDia(txt, isoEsperado) {
    const dt = dataNoTexto(txt);
    if (dt) return { r: dt === isoEsperado ? 'certo' : 'errado', data: dt };
    const ds = diaSemanaNoTexto(txt), x = deIso(isoEsperado);
    if (ds >= 0 && x && ds !== x.getUTCDay()) return { r: 'errado', data: '', dia: DIAS[ds] };
    return { r: 'sem-data', data: '' };
  }

  const RE_NUM = /^\d{1,3}(?:[a-z]{1,3}\b)?(?:\s*[.\-)]\s*|\s+|$)/;
  const RE_REF = /^\(?\s*(?:s[li]|cf\.?|jo|mt|mc|lc|at|rm|[12]?\s*cor|gl|ef|fl|cl|[12]\s*ts|[12]\s*tm|hb|tg|[12]\s*pd|[123]\s*jo|ap|is|ex|dt|dn|lm|jr|br|ez)\.?\s*\d/i;
  const RE_FIM_SALMO = /^(?:segunda leitura|2[ªa] leitura|primeira leitura|1[ªa] leitura|leitura d[aeo]|aclama[çc][ãa]o ao evangelho|evangelho|proclama[çc][ãa]o do|confer[êe]ncia nacional|©|ou,?:?$)/i;
  const RE_REFRAO_ACL = /^(?:aleluia|louvor e gl[óo]ria|gl[óo]ria e louvor|honra,? gl[óo]ria|gl[óo]ria a v[óo]s|louvor a v[óo]s|salve,? [óo] cristo|jesus cristo,? sois bendito)/i;

  function limpaLinha(l) {
    return l.replace(/[\u00a0\t]/g, ' ').replace(/\s+/g, ' ').replace(/\s*[*†+]\s*$/, '').trim();
  }

  /** Lê UM salmo a partir das linhas: refrão (telão) e estrofes (só músico) */
  function lerSalmo(linhas) {
    let ref = '';
    const refrao = [], estrofes = []; let atual = [], noRefrao = false, achouR = false;
    const fecha = function () { if (atual.length) estrofes.push(atual.join('\n')); atual = []; };
    const temNumero = linhas.some(function (l) { return RE_NUM.test(l.trim()); });
    const temFimR = linhas.some(function (l) { return !/^\s*R\s*[.:]/.test(l) && /(^|\s)R\.?\s*$/.test(l); });
    const travessoes = linhas.filter(function (l) { return /^\s*[—–-]\s*\S/.test(l); }).length >= 2;
    for (let i = 0; i < linhas.length; i++) {
      const bruta = linhas[i].replace(/[\u00a0\t]/g, ' ').trim();
      if (!bruta) { if (noRefrao && refrao.length) noRefrao = false; else if (!temFimR && !temNumero) fecha(); continue; }
      if (!ref && RE_REF.test(bruta) && bruta.length < 60) { ref = bruta.replace(/^\(|\)$/g, ''); continue; }
      if (travessoes && /^[—–-]\s*/.test(bruta)) {
        const t = limpaLinha(bruta.replace(/^[—–-]\s*/, ''));
        if (!refrao.length) { refrao.push(t); continue; }
        if (semAcento(t) === semAcento(refrao.join(' '))) continue;
        fecha(); atual.push(t); fecha(); continue;
      }
      const mr = /^R\s*[.:]\s*(.*)$/.exec(bruta) || /^refr[ãa]o\s*:\s*(.*)$/i.exec(bruta);
      if (mr) {
        const t = limpaLinha(mr[1]);
        if (!t) { fecha(); continue; }
        if (!achouR) { achouR = true; refrao.length = 0; refrao.push(t); noRefrao = true; }
        else fecha();
        continue;
      }
      if (noRefrao && refrao.length < 4 && !RE_NUM.test(bruta) && !/\*\s*$/.test(bruta)) { refrao.push(limpaLinha(bruta)); continue; }
      noRefrao = false;
      if (/^R\.?$/.test(bruta)) { fecha(); continue; }
      const fim = /\sR\.?\s*$/.test(bruta);
      const t = limpaLinha(bruta.replace(/\sR\.?\s*$/, '').replace(RE_NUM, ''));
      if (t) {
        if (!achouR && !refrao.length && !temNumero) refrao.push(t);
        else atual.push(t);
      }
      if (fim) fecha();
    }
    fecha();
    return { ref: ref, refrao: refrao.join('\n'), estrofes: estrofes.join('\n\n'), nEstrofes: estrofes.length };
  }

  function lerAclamacao(linhas) {
    const out = []; let emV = false, temV = linhas.some(function (l) { return /^\s*V\s*[.:]/.test(l); });
    linhas.forEach(function (l) {
      const b = l.replace(/[\u00a0\t]/g, ' ').trim();
      if (!b) return;
      if (/^R\s*[.:]/.test(b)) { emV = false; return; }
      const v = /^V\s*[.:]\s*(.*)$/.exec(b);
      if (v) { emV = true; if (v[1]) out.push(limpaLinha(v[1])); return; }
      if (temV && !emV) return;
      if (RE_REF.test(b) && b.length < 44) return;
      const t = limpaLinha(b.replace(/^[—–-]\s*/, ''));
      if (!t || RE_REFRAO_ACL.test(t)) return;
      out.push(t);
    });
    return out.join('\n');
  }

  /** Separa salmo(s) e aclamação de um texto colado (página inteira ou só um pedaço) */
  function lerLiturgia(txt) {
    const linhas = String(txt || '').replace(/\r\n?/g, '\n').split('\n');
    const salmos = [], aclamacoes = [];
    const coletar = function (i, fimRe) {
      const r = [];
      for (let j = i; j < linhas.length; j++) {
        if (fimRe.test(linhas[j].trim())) break;
        r.push(linhas[j]);
      }
      return r;
    };
    linhas.forEach(function (l, i) {
      const t = l.trim();
      const ms = /^(?:salmo responsorial|respons[óo]rio)\b[\s:–-]*(.*)$/i.exec(t);
      if (ms) {
        const resto = ms[1].replace(/^\(|\)$/g, '');
        const s = lerSalmo((resto ? [resto] : []).concat(coletar(i + 1, RE_FIM_SALMO)));
        if (s.refrao) salmos.push(s);
      }
      if (/^aclama[çc][ãa]o ao evangelho\b/i.test(t)) {
        const a = lerAclamacao(coletar(i + 1, /^(?:evangelho|proclama[çc][ãa]o d|primeira leitura|1[ªa] leitura|salmo responsorial|respons[óo]rio|confer[êe]ncia nacional|©)/i));
        if (a) aclamacoes.push(a);
      }
    });
    if (!salmos.length && !aclamacoes.length && linhas.some(function (l) { return l.trim(); }) && !linhas.some(function (l) { return /^(?:primeira|segunda) leitura/i.test(l.trim()); })) {
      const s = lerSalmo(linhas);
      if (s.refrao) salmos.push(s);
    }
    return { salmos: salmos, aclamacoes: aclamacoes };
  }

  /* ───────── Resposta da API Liturgia Diária (v3) ───────── */
  const RE_NOITE = /\b(?:noite|vespertina|vig[ií]lia)/i;

  /** Estrofes com um verso por linha e linha em branco entre elas */
  function arrumarEstrofes(t) {
    return String(t || '').replace(/\r/g, '').split(/\n+/).map(function (l) {
      const s = l.replace(/^\s*[—–-]\s*/, '').replace(/\s+/g, ' ').trim();
      if (!s) return '';
      if (s.indexOf('*') >= 0) return s.split(/\s*\*\s*/).join('\n').replace(/([.!?])\s+(?=[A-ZÀ-Ý“"])/g, '$1\n').trim();
      return s.replace(/([.!?;])\s+(?=[A-ZÀ-Ý“"])/g, '$1\n');
    }).filter(Boolean).join('\n\n');
  }

  /** Só o que o app usa: data, celebrações, salmos e aclamações. null se o formato não for o esperado. */
  function lerApi(json) {
    if (!json || !Array.isArray(json.celebracoes) || !json.celebracoes.length) return null;
    const cel = json.celebracoes.map(function (c) {
      const salmos = [], acl = []; let grupos = 0;
      (Array.isArray(c.leituras) ? c.leituras : []).forEach(function (l) {
        const ops = Array.isArray(l.opcoes) ? l.opcoes : [];
        if (l.tipo === 'salmo') {
          grupos++;
          ops.forEach(function (o) {
            const r = String(o.refrao || '').replace(/\s+/g, ' ').trim(), e = arrumarEstrofes(o.texto);
            if (r) salmos.push({ ref: String(o.referencia || '').trim(), refrao: r, estrofes: e, nEstrofes: e ? e.split('\n\n').length : 0 });
          });
        } else if (l.tipo === 'aclamacao') ops.forEach(function (o) { const t = String(o.texto || '').replace(/\s+/g, ' ').trim(); if (t) acl.push(t); });
      });
      return { nome: String(c.liturgia || '').trim(), principal: !!c.principal, salmos: salmos, grupos: grupos, aclamacoes: acl };
    }).filter(function (c) { return c.salmos.length; });
    const dt = dataNoTexto(json.data);
    return dt && cel.length ? { data: dt, celebracoes: cel } : null;
  }

  /** Posição da celebração que combina com o horário (24/12 tem a da manhã e a da noite) */
  function celebracaoDoHorario(lista, noite) {
    const cand = lista.map(function (c, i) { return i; }).filter(function (i) { return RE_NOITE.test(lista[i].nome) === !!noite; });
    const base = cand.length ? cand : lista.map(function (c, i) { return i; });
    const p = base.find(function (i) { return lista[i].principal; });
    return p === undefined ? base[0] : p;
  }

  return { lerApi: lerApi, celebracaoDoHorario: celebracaoDoHorario, arrumarEstrofes: arrumarEstrofes, RE_NOITE: RE_NOITE,
    pascoa: function (a) { return iso(pascoa(a)); }, celebracao: celebracao, liturgiaDaMissa: liturgiaDaMissa, horaDoTexto: horaDoTexto,
    porExtenso: porExtenso, dataNoTexto: dataNoTexto, conferirDia: conferirDia, lerLiturgia: lerLiturgia, DIAS: DIAS };
});
