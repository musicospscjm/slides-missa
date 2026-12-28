/* Slides da Missa · escala dos ministérios de música: semanas do mês, escala fixa, contas e textos.
   Aqui só há contas com datas e listas: nada de tela e nada de banco. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.EscalaMissa = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MS = 86400000;
  const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const FRASE = '“Cantai ao Senhor um cântico novo; cantai ao Senhor, terra inteira.” • Salmo 96';
  const SEM_MISSA = 'Não haverá missa';
  /** missas de costume da paróquia: terça a sexta 18h, sábado 18h, domingo 10h e 19h.
      grupo: sempre o mesmo. por: um grupo para o 1º, 2º, 3º, 4º e 5º daquele dia no mês. */
  const PADRAO = [[2, '18:00'], [3, '18:00'], [4, '18:00'], [5, '18:00'], [6, '18:00'], [0, '10:00'], [0, '19:00']]
    .map(function (x) { return x[0] === 0 || x[0] === 6 ? { dia: x[0], hora: x[1], grupo: '', por: ['', '', '', '', ''] } : { dia: x[0], hora: x[1], grupo: '' }; });

  function deIso(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function mais(isoDia, n) { return iso(new Date(deIso(isoDia).getTime() + n * MS)); }
  function diaDaSemana(isoDia) { return deIso(isoDia).getUTCDay(); }
  function fimDeSemana(isoDia) { const d = diaDaSemana(isoDia); return d === 0 || d === 6; }
  function novaLinha(data, hora, grupo, etiqueta) { return { id: 'l' + Math.random().toString(36).slice(2, 9), data: data, hora: hora, grupo: grupo || '', nome: '', etiqueta: etiqueta || '' }; }

  function mesMais(mes, n) { const p = mes.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return iso(d).slice(0, 7); }
  function nomeMes(mes) { return MESES[+mes.slice(5, 7) - 1]; }
  function tituloMes(mes) { const n = nomeMes(mes); return n.charAt(0).toUpperCase() + n.slice(1) + ' de ' + mes.slice(0, 4); }

  function mesDoDia(isoDia) { return isoDia.slice(0, 7); }
  /** As semanas do mês, de segunda a domingo, cortadas no dia 1º e no último dia. Só entram na tela as que têm missa:
      por isso um mês que termina na segunda-feira não ganha uma semana vazia. */
  function semanas(mes) {
    const out = [], prox = mesMais(mes, 1) + '-01', fimMes = mais(prox, -1);
    for (let de = mes + '-01'; de <= fimMes;) {
      const dom = mais(de, (7 - diaDaSemana(de)) % 7), ate = dom < fimMes ? dom : fimMes;
      out.push({ n: out.length + 1, de: de, ate: ate, soSegunda: de === ate && diaDaSemana(de) === 1 });
      de = mais(ate, 1);
    }
    return out;
  }
  function ordem(a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora); }
  function linhasDaSemana(linhas, s) { return linhas.filter(function (l) { return l.data >= s.de && l.data <= s.ate; }).sort(ordem); }
  /** "3 a 8 de novembro", "1º a 3 de janeiro". A segunda-feira só conta se tiver missa. */
  function periodo(s, linhas, comZero) {
    const n = function (d) { return comZero ? d.slice(8) : (d.slice(8) === '01' ? '1º' : String(+d.slice(8))); };
    const temSeg = (linhas || []).some(function (l) { return l.data === s.de; });
    const ini = diaDaSemana(s.de) === 1 && s.de < s.ate && !temSeg ? mais(s.de, 1) : s.de;
    return n(ini) + (ini === s.ate ? '' : ' a ' + n(s.ate)) + ' de ' + nomeMes(s.ate);
  }

  function horaBR(h) { const m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? (+m[1]) + 'h' + (m[2] === '00' ? '' : m[2]) : ''; }
  function horaNum(h) { const m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? +m[1] + (+m[2]) / 60 : null; }
  function diaCurto(isoDia) { return CURTOS[diaDaSemana(isoDia)]; }
  function dataMiuda(isoDia) { return isoDia.slice(8) + '/' + isoDia.slice(5, 7); }

  /** 1 para o primeiro domingo do mês, 2 para o segundo… (conta pela data, não pela semana da escala) */
  function ordinal(isoDia) { return Math.ceil(+isoDia.slice(8) / 7); }
  /** "2º domingo" */
  function diaOrdinal(isoDia) { return ordinal(isoDia) + 'º ' + DIAS[diaDaSemana(isoDia)].toLowerCase(); }
  function feminino(dia) { return dia > 0 && dia < 6; }
  function grupoFixo(fixa, isoDia, hora) {
    const p = (fixa || []).find(function (x) { return x.dia === diaDaSemana(isoDia) && x.hora === hora; });
    return p ? (p.por ? p.por[ordinal(isoDia) - 1] : p.grupo) || '' : '';
  }
  /** escala fixa → todas as missas do mês */
  function montarPelaFixa(mes, fixa) {
    const out = [];
    for (let d = mes + '-01'; d.slice(0, 7) === mes; d = mais(d, 1)) {
      const dia = diaDaSemana(d);
      fixa.forEach(function (p) { if (p.dia === dia) out.push(novaLinha(d, p.hora, grupoFixo([p], d, p.hora))); });
    }
    return out.sort(ordem);
  }
  /** Junta o que falta sem mexer no que já está: acrescenta os horários que não existem e preenche as missas ainda sem grupo.
      Dia de festa e dia sem missa ficam como a coordenação deixou. */
  function completar(linhas, novas) {
    const out = linhas.map(function (l) { return Object.assign({}, l); }), fechado = {}, em = {};
    out.forEach(function (l) { if (l.festa || l.sem) fechado[l.data] = 1; em[l.data + l.hora] = l; });
    let postas = 0, preenchidas = 0;
    novas.forEach(function (l) {
      const ja = em[l.data + l.hora];
      if (ja) { if (!ja.sem && !ja.grupo && !ja.nome && (l.grupo || l.nome)) { ja.grupo = l.grupo; ja.nome = l.nome; if (!ja.etiqueta) ja.etiqueta = l.etiqueta; preenchidas++; } return; }
      if (fechado[l.data]) return;
      out.push(l); postas++;
    });
    return { linhas: out.sort(ordem), postas: postas, preenchidas: preenchidas };
  }
  /** o que um grupo tem de fixo, por extenso: "1º domingo do mês, 19h", "toda quarta-feira, 18h" */
  function fixosDoGrupo(fixa, gid) {
    const out = [];
    (fixa || []).forEach(function (p) {
      const nome = DIAS[p.dia].toLowerCase();
      if (!p.por) { if (p.grupo === gid) out.push((feminino(p.dia) ? 'toda ' : 'todo ') + nome + ', ' + horaBR(p.hora)); return; }
      const os = p.por.map(function (g, i) { return g === gid ? (i + 1) + (feminino(p.dia) ? 'ª' : 'º') : ''; }).filter(Boolean);
      if (os.length) out.push(os.join(' e ') + ' ' + nome + ' do mês, ' + horaBR(p.hora));
    });
    return out;
  }

  /** quantas vezes cada grupo toca nestas linhas */
  function contar(linhas) { const c = {}; linhas.forEach(function (l) { if (l.grupo) c[l.grupo] = (c[l.grupo] || 0) + 1; }); return c; }
  /** última data de cada grupo antes de um dia, olhando todas as linhas dadas */
  function ultimas(linhas, antesDe) {
    const u = {};
    linhas.forEach(function (l) { if (l.grupo && l.data < antesDe && (!u[l.grupo] || l.data > u[l.grupo])) u[l.grupo] = l.data; });
    return u;
  }
  /** o que merece atenção antes de publicar */
  function pendencias(linhas, nomeDe) {
    linhas = linhas.filter(function (l) { return !l.sem; });
    const out = [], sem = linhas.filter(function (l) { return !nomeDe(l); }).length;
    if (sem) out.push(sem === 1 ? '1 missa sem grupo' : sem + ' missas sem grupo');
    const horas = {}, dias = {};
    linhas.forEach(function (l) {
      const h = l.data + l.hora, g = l.grupo && l.data + l.grupo;
      if (horas[h] === 1) out.push('duas missas em ' + dataMiuda(l.data) + ' às ' + horaBR(l.hora));
      horas[h] = (horas[h] || 0) + 1;
      if (g) { if (dias[g] === 1) out.push(nomeDe(l) + ' duas vezes em ' + dataMiuda(l.data)); dias[g] = (dias[g] || 0) + 1; }
    });
    return out;
  }

  /** texto para colar no grupo de mensagens */
  function texto(mes, linhas, nomeDe) {
    const out = ['*Escala dos Ministérios de Música*', '*' + tituloMes(mes) + '*'];
    semanas(mes).forEach(function (s) {
      const ls = linhasDaSemana(linhas, s); if (!ls.length) return;
      out.push('', '*' + s.n + 'ª semana (' + periodo(s, ls) + ')*');
      ls.forEach(function (l) { if (l.sem) { out.push(diaCurto(l.data) + ' ' + dataMiuda(l.data) + ': ' + (l.nome || SEM_MISSA).toLowerCase() + (l.etiqueta ? ' (' + l.etiqueta + ')' : '')); return; }
        out.push(diaCurto(l.data) + ' ' + dataMiuda(l.data) + ', ' + horaBR(l.hora) + ': ' + (nomeDe(l) || 'a definir') + (l.etiqueta ? ' (' + l.etiqueta + ')' : '')); });
    });
    return out.join('\n');
  }

  /** "Ministério Luz; (41) 9 9999-0000; Jovens", um grupo por linha. Também aceita vírgula, tabulação ou só o nome. */
  function lerGrupos(txt) {
    const out = [], vistos = {};
    String(txt || '').split(/\r?\n/).forEach(function (l) {
      const bruto = l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim(); if (!bruto) return;
      let p = bruto.split(/\s*[;|\t]\s*/);
      if (p.length === 1) {
        const um = '(?:\\+?55\\s*)?\\(?\\d{2}\\)?[\\s.-]*9?[\\s.-]*\\d{4}[\\s.-]*\\d{4}';
        const m = new RegExp('^(.*?)[\\s,:–-]*(' + um + '(?:\\s*(?:/|e|,)\\s*' + um + ')?)\\s*$').exec(bruto);
        if (m) p = [m[1], m[2]];
      }
      const inteiro = p[0].trim(), nome = inteiro.slice(0, 60).trim(); if (!nome) return;
      const g = { nome: nome, fone: '', etiqueta: '' }; if (inteiro.length > 60) g.cortado = true;
      p.slice(1).forEach(function (x) { if (!x) return; if (!g.fone && x.replace(/\D/g, '').length >= 8) g.fone = arrumarFone(x); else if (!g.etiqueta) g.etiqueta = x.trim().slice(0, 24); });
      const k = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (!vistos[k]) { vistos[k] = 1; out.push(g); }
    });
    return out;
  }
  /** um telefone, ou dois separados por barra, vírgula ou "e" (dupla de cantores) */
  function arrumarFone(t) {
    const ps = String(t || '').split(/\s*(?:\/|,|;|\be\b)\s*/).filter(Boolean).slice(0, 2).map(function (x) {
      let d = x.replace(/\D/g, '');
      if (d.length > 11 && d.slice(0, 2) === '55') d = d.slice(2);
      if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d[2] + ' ' + d.slice(3, 7) + '-' + d.slice(7);
      if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
      return x.trim().slice(0, 24);
    });
    return ps.join(' / ');
  }

  return {
    DIAS: DIAS, CURTOS: CURTOS, PADRAO: PADRAO, FRASE: FRASE, SEM_MISSA: SEM_MISSA, mais: mais, diaDaSemana: diaDaSemana, fimDeSemana: fimDeSemana, novaLinha: novaLinha,
    mesMais: mesMais, nomeMes: nomeMes, tituloMes: tituloMes, mesDoDia: mesDoDia, semanas: semanas, linhasDaSemana: linhasDaSemana, periodo: periodo,
    horaBR: horaBR, horaNum: horaNum, diaCurto: diaCurto, dataMiuda: dataMiuda, ordinal: ordinal, diaOrdinal: diaOrdinal, grupoFixo: grupoFixo, montarPelaFixa: montarPelaFixa, completar: completar, fixosDoGrupo: fixosDoGrupo,
    contar: contar, ultimas: ultimas, pendencias: pendencias, texto: texto, lerGrupos: lerGrupos, arrumarFone: arrumarFone
  };
});
