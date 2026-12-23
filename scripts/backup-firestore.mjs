import fs from 'node:fs';
import path from 'node:path';
import admin from 'firebase-admin';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) {
  console.log('Secret FIREBASE_SERVICE_ACCOUNT não configurado. Pulando backup.');
  process.exit(0);
}

const cred = JSON.parse(raw);
admin.initializeApp({ credential: admin.credential.cert(cred) });
const db = admin.firestore();

// Exporta coleções de conteúdo (nunca expõe e-mails de usuarios, config/seguranca nem pinHash das missas)
const colecoes = ['itens', 'missas', 'imagens'];
const saida = {
  app: 'slides-da-missa',
  exportadoEm: new Date().toISOString(),
  dados: {}
};

for (const col of colecoes) {
  const snap = await db.collection(col).get();
  saida.dados[col] = snap.docs.map((d) => {
    const obj = { id: d.id, ...d.data() };
    if (col === 'missas' && 'pinHash' in obj) delete obj.pinHash;
    return obj;
  });
}

const cfgGeral = await db.doc('config/geral').get();
saida.dados.config = cfgGeral.exists ? [{ id: 'geral', ...cfgGeral.data() }] : [];

const pasta = path.resolve('backups');
fs.mkdirSync(pasta, { recursive: true });
const data = new Date().toISOString().slice(0, 10);
const arquivo = path.join(pasta, `backup-${data}.json`);
fs.writeFileSync(arquivo, JSON.stringify(saida, null, 2), 'utf8');
console.log('Backup salvo em:', arquivo);
