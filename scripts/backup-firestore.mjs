import fs from 'node:fs';
import path from 'node:path';
import admin from 'firebase-admin';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) {
  console.log('::error::Falta a chave. Crie o Secret FIREBASE_SERVICE_ACCOUNT em Settings > Secrets and variables > Actions (passo a passo no README).');
  process.exit(1);
}

let cred;
try {
  cred = JSON.parse(raw);
} catch {
  console.log('::error::O Secret FIREBASE_SERVICE_ACCOUNT não é um JSON válido. Cole o conteúdo inteiro do arquivo baixado do Firebase.');
  process.exit(1);
}
admin.initializeApp({ credential: admin.credential.cert(cred) });
const db = admin.firestore();

// Mesmo formato do botão "Baixar cópia do banco": dá para restaurar em Ajustes > Backup e Sistema.
// Nunca exporta contas (e-mails), config/seguranca, nem grupos e escala (têm telefones):
// o repositório é público e qualquer pessoa com conta no GitHub pode baixar este arquivo.
async function lista(col) {
  const snap = await db.collection(col).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

const itens = await lista('itens');
const missas = (await lista('missas')).map(({ pinHash, temPin, ...m }) => m);
const imagens = {};
for (const { id, ext, b64 } of await lista('imagens')) if (b64) imagens[id] = { ext, b64 };
const geral = await db.doc('config/geral').get();

if (!itens.length) {
  console.log('::error::O banco voltou vazio. Confira se a chave é do projeto certo.');
  process.exit(1);
}

const saida = {
  app: 'slides-da-missa',
  versao: 1,
  feitaEm: new Date().toISOString(),
  itens,
  missas,
  config: geral.exists ? geral.data() : null,
  imagens
};

const pasta = path.resolve('backups');
fs.mkdirSync(pasta, { recursive: true });
const arquivo = path.join(pasta, `backup-${saida.feitaEm.slice(0, 10)}.json`);
fs.writeFileSync(arquivo, JSON.stringify(saida, null, 2), 'utf8');
console.log(`Cópia salva: ${itens.length} itens, ${missas.length} missas, ${Object.keys(imagens).length} imagens.`);
