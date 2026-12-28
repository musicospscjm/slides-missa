// Testes automáticos: rodam sozinhos no GitHub a cada mudança (aba Actions). Usam um banco falso, nunca o da paróquia.
// No computador: npm install --no-save playwright ws && npx playwright install chromium && node testes/testes.cjs
const assert = require('assert'), { spawn } = require('child_process'), C = require('../js/core.js');
const srv = spawn(process.execPath, [__dirname + '/servidor.cjs', '8090'], { stdio: ['ignore', 'pipe', 'inherit'] });
const { abrir, api, erros } = require('./apoio.cjs');
let falhas = 0;
const teste = async (nome, fn) => { try { await fn(); console.log('ok     ' + nome); } catch (e) { falhas++; console.log('FALHOU ' + nome + '\n       ' + String(e.message).slice(0, 400)); } };
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const ate = async (fn, ms = 8000) => { const fim = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > fim) throw new Error('não aconteceu a tempo: ' + fn); await pausa(150); } };
const banco = () => api('dump');
const botao = (p, t) => p.locator('button', { hasText: t }).first();
const N = Date.now(), dia = (n) => new Date(N + n * 864e5 - 3 * 36e5).toISOString().slice(0, 10);
const d1 = dia(3), mes = d1.slice(0, 7), base = require('./dados.cjs');

async function preparar() {
  const linha = (id, grupo, nome, hora) => ({ id, data: d1, hora, grupo, nome, etiqueta: '' });
  const grupo = (nome, uid) => ({ nome, membros: { [uid]: true }, fone: '41 98888-7777', etiqueta: '', editaJunto: false, atualizado: N });
  await api('seed', { db: Object.assign({}, base, {
    'grupos/g1': grupo('Luz', 'u-musico'), 'grupos/g2': grupo('Coral', 'u-musico2'),
    ['escala/' + mes]: { publicada: true, atualizado: N, linhas: [linha('a1', 'g1', 'Luz', '19:00'), linha('a2', 'g2', 'Coral', '10:00')] },
    'missas/velha': Object.assign({}, base['missas/h1'], { titulo: 'Missa bem antiga', data: dia(-400) }) }) });
}

(async () => {
  await new Promise((r) => srv.stdout.once('data', r));

  await teste('cifra: transpor, achar o tom e limpar o que foi colado', () => {
    assert.match(C.transporCifra('G  D\nvem Senhor', 'G', 'A'), /^A\s+E/);
    assert.strictEqual(C.detectarTom('G D Em C\nla\nG C D G'), 'G');
    const r = C.limparCifraCifraClub('Tom: D\n\nParte 1 de 2\nE|---0---|\n\nD   A\nvem cantar');
    assert.strictEqual(r.tom, 'D'); assert.strictEqual(r.texto, 'D   A\nvem cantar');
  });

  await preparar();
  const m = await abrir('musico');
  await teste('ao abrir, carrega só as missas recentes; as antigas vêm quando pedidas', async () => {
    const tem = () => m.evaluate(() => window.SlidesDaMissa.Dados.missas.has('velha'));
    assert.strictEqual(await tem(), false);
    await botao(m, 'Missas anteriores').click(); await m.click('#missas-antigas'); await ate(tem); await m.keyboard.press('Escape');
  });
  await teste('nova missa já vem na próxima data do grupo e só é guardada ao mexer', async () => {
    await botao(m, 'Nova missa').click(); await pausa(600);
    assert.strictEqual(await m.inputValue('#m-data'), d1);
    assert.ok(!Object.values(await banco()).some((x) => x.linha === 'a1'));
    await m.fill('#m-titulo', 'Missa do teste');
    const x = await ate(async () => Object.values(await banco()).find((y) => y.titulo === 'Missa do teste'));
    assert.strictEqual(x.grupo, 'g1'); assert.strictEqual(x.linha, 'a1');
  });
  await teste('Modo Palco passa os slides com espaço', async () => {
    await m.click('#bt-palco'); const n = () => m.locator('.palco-card-ar .palco-card-cab').innerText(), a = await n();
    await m.keyboard.press('Space'); await pausa(300); assert.notStrictEqual(await n(), a);
    await m.keyboard.press('Escape');
  });

  const c = await abrir('coord', { hash: '#escala' }), m2 = await abrir('musico', { hash: '#escala' });
  const irAoMes = async (p) => { if (dia(0).slice(0, 7) !== mes) { await p.click('#esc-prox-mes'); await pausa(300); } };
  await irAoMes(c); if (!(await m2.locator('.esc-nao-posso').count())) await irAoMes(m2);
  await teste('pedido de troca chega à coordenação e sai quando o grupo muda', async () => {
    await m2.locator('.esc-nao-posso').first().click(); await m2.fill('#tr-motivo', 'Viagem'); await m2.click('#tr-ok');
    await c.waitForSelector('#esc-pedem');
    if (!(await c.locator('#esc-g-a1').count())) await botao(c, /^Editar/).click();
    await c.click('#esc-g-a1'); await c.locator('[role=menuitem], [role=menu] button', { hasText: 'Coral' }).first().click();
    await ate(async () => !Object.keys(await banco()).some((k) => k.startsWith('trocas/')));
  });
  await teste('link público da escala: abre sem conta e nunca leva telefone', async () => {
    await c.locator('#tela button', { hasText: /^Mais/ }).first().click(); await c.click('#esc-link'); await c.click('#esc-link-ligar');
    const pub = await ate(async () => (await banco())['escala_publica/' + mes]);
    assert.ok(!JSON.stringify(pub).includes('8888')); assert.deepStrictEqual(Object.keys(pub.linhas[0]).sort(), ['data', 'etiqueta', 'hora', 'id', 'nome']);
    const v = await abrir('visitante', { hash: '#escala' }); await v.waitForSelector('#esc-publica .esc-semana');
    assert.ok(!(await v.innerText('#tela')).includes('8888')); await v.close();
  });
  await teste('músico não muda música protegida', async () => {
    const r = await api('write', { uid: 'u-musico', ws: [{ op: 'update', p: 'itens/f-creio', d: { texto: 'x' } }] });
    assert.strictEqual(r.erro, 'permission-denied');
  });
  await teste('nenhum erro de programa nas telas', () => assert.deepStrictEqual(erros.filter((e) => e.tipo === 'pageerror').map((e) => e.m), []));

  console.log(falhas ? falhas + ' teste(s) falharam' : 'Tudo certo');
  srv.kill(); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
