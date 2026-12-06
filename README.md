# Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria

Sistema web para montagem de slides litúrgicos (`.pptx`), caderno de cifras com transposição automática, **Modo Palco** (com suporte a pedal/mouse), **Telão Remoto multi-salas** e controle de usuários via **Firebase Auth + Firestore**.

## Estrutura dos arquivos

- `index.html` — Página principal (PWA + Firebase Auth/Firestore)
- `css/app.css` — Estilos (cabeçalho 1 linha no desktop, grade 2×2, Modo Palco, Telão Remoto, Espera e Alertas)
- `js/assets.js` — Configuração do Firebase, métricas de fonte e modelo PPTX
- `js/core.js` — Motor de slides `.pptx` e transposição de cifras (`MissaCore`)
- `js/app.js` — Interface, salas de telão, pareamento, heartbeat, contas/permissões e auditoria
- `manifest.json` e `sw.js` — Suporte a app instalável (PWA) e cache offline
- `firestore.rules` — Regras de segurança para colar no Firebase Console
- `.github/workflows/backup.yml` + `scripts/backup-firestore.mjs` — Backup semanal automático (opcional)

## Como publicar no GitHub Pages

1. Suba todos os arquivos e pastas mantendo exatamente esta estrutura na raiz do repositório (`main`).
2. Vá em **Settings → Pages** → **Deploy from a branch** → branch `main` / pasta `/ (root)`.

## Como ativar a segurança no Firebase

1. No Firebase Console (`sistema-musicos-pscjm`), abra **Authentication → Sign-in method** e ative **Google** e **E-mail/Senha**.
2. Em **Authentication → Settings → Authorized domains**, adicione o domínio do seu GitHub Pages (`SEU_USUARIO.github.io`).
3. Abra o site publicado, clique em **Entrar**, crie sua conta, destrave com o PIN do Coordenador e clique em **Promover minha conta a Administrador**.
4. Somente **depois** de promover sua conta a Administrador, copie o conteúdo de `firestore.rules` e cole em **Firestore Database → Rules → Publish**.
5. *(Opcional)* No Google Cloud Console → **Credenciais**, restrinja a API Key do navegador ao seu domínio `https://SEU_USUARIO.github.io/*`.
6. *(Opcional — Backup semanal)* No Firebase Console → **Configurações do projeto → Contas de serviço → Gerar nova chave privada**, copie o JSON e salve no GitHub em **Settings → Secrets and variables → Actions → New repository secret** com o nome `FIREBASE_SERVICE_ACCOUNT` (recomendado usar em repositório privado se ativar backups).
