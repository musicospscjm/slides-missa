# ⛪ Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria

Sistema web completo (PWA) para **montagem de slides litúrgicos (`.pptx`)**, **gestão de repertório e cifras com transposição automática**, **Modo Palco** (com suporte a pedal/mouse, Capotraste e sincronização para a banda) e **Telão Remoto multi-salas** em tempo real via **Firebase Auth + Firestore**.

- 🌐 **App oficial:** `https://musicospscjm.github.io/slides-missa/`
- 📺 **Telão Remoto (Matriz):** `https://musicospscjm.github.io/slides-missa/#telao/matriz`
- 📺 **Outras salas:** `#telao/capela`, `#telao/salao` (configuráveis em *Ajustes → Telão e Salas*)

---

## ✨ Principais Recursos

### 🎼 Montar Missa
- **Roteiro litúrgico completo** com cor litúrgica (Verde, Roxo, Branco/Ouro, Vermelho e Rosa) que adapta a interface e colore títulos/rubricas nos slides.
- **Partes fixas automáticas** (Creio, Prefácio, Oração Eucarística, Pai-Nosso, orações da paróquia) com botão **Ocultar fixas** salvo no perfil de cada usuário.
- **Salmo e Aclamação ao Evangelho inteligentes:**
  - Botão **✨ Formatar** para limpar textos colados da Liturgia Diária (marca refrão em negrito e separa slides).
  - **Melodias base reutilizáveis:** vincule uma cifra base do banco e combine automaticamente com o refrão/versículo do dia.
  - **Estrofes do Salmo (só para o músico):** aparecem no *Modo Palco* e no *Caderno de Cifras*, mantendo o telão e o `.pptx` limpos só com o refrão.
- **Avisos paroquiais** (bloco opcional logo antes do Canto final).
- **Transposição individual por missa** (`− [Tom] +`) sem alterar o tom original no banco.
- **Prévia 16:9 fiel ao PowerPoint**, alerta de uso recente (`⏱ há Xd` nos últimos 14 dias), **Duplicar missa**, **Resumo p/ ensaio (WhatsApp)** com tons/observações/links e **📊 Meu repertório** (mais tocadas e esquecidas por usuário).
- **Exportação:** `.pptx` (16:9, fundo preto, Arial branca com ajuste automático de fonte) e **Caderno de Cifras** em 4 formatos (`.docx`, PDF/impressão, `.html` offline interativo e `.txt`).

### 📚 Banco em 3 Abas
- **🎵 Músicas:** cantos da missa com letra, cifra, detecção de tom por campo harmônico, botão **✨ Limpar** (remove cabeçalhos, tablaturas e diagramas do CifraClub), **Extrair letra para os slides**, tags de tempo litúrgico, filtro *Com/Sem cifra* e **Link de referência (YouTube/áudio)** com botão `▶ Ouvir`.
- **🎶 Melodias:** banco dedicado para cifras reutilizáveis de **Salmo** e **Aclamação ao Evangelho** (suporta marcadores opcionais `{{REFRAO}}`, `{{ESTROFES}}` e `{{ESTROFE}}`).
- **📜 Fixas:** orações e respostas fixas da celebração sem poluição de aba de cifra.

### 🎸 Modo Palco & 📺 Telão Remoto Multi-Salas
- **Abre sempre em `Local · Ensaio`** (evita derrubar o projetor ao testar em casa).
- **Telão Remoto sem fio (PC, TV Box ou 2º aparelho):**
  - Salas independentes (`#telao/matriz`, `#telao/capela`, `#telao/salao`).
  - **Código de pareamento de 4 dígitos** exibido no projetor + **trava de operador** (apenas Administradores podem assumir uma sala em uso; libera automaticamente após 60s sem sinal).
  - **Ajuste de margem (overscan):** controle de `86%` a `100%` salvo localmente no aparelho do projetor/TV Box.
  - **Tela de Espera (`W`)** com brasão da paróquia, **Tela preta (`B`)** e **Aviso no rodapé** sem sair do slide atual.
- **Recursos para músicos e banda:**
  - **Seguir ao vivo:** outros músicos acompanham os slides com a própria cifra sincronizada.
  - **Modo Só cifra (`C`):** oculta o painel de slides e expande a cifra para 100% da tela.
  - **Capotraste (`Capo 1` a `7`):** exibe os acordes no formato fácil de tocar apenas no aparelho do músico, sem mudar o tom da missa.
  - **Filtro `♪ Só músicas`** no roteiro do Modo Palco para ensaios rápidos.
  - **Rolagem automática (`R`)** em 5 velocidades, **Modo Pedal (`M`)** (mouse/pedal USB) e **Tela 2 (HDMI)** offline.

### 📱 Mobile, PWA e Produtividade
- **Layout mobile dedicado** com barra inferior fixa, alternador *Roteiro / Prévia* e suporte a gestos (*swipe*).
- **PWA + Cache offline:** instalável na tela inicial (Android/iOS) e resistente a quedas de Wi-Fi.
- **Busca rápida global (`Ctrl + K` / botão `🔍`):** encontra músicas, melodias, partes fixas e missas de qualquer aba.
- **Importador de `.pptx`:** lê apresentações antigas (PowerPoint / Google Slides), separa partes automaticamente e evita duplicatas.
- **Documentação integrada:** aba *Como usar* com Guia passo a passo ilustrado, *Tour Guiado* interativo, *Manual Completo*, *Manual Visual*, *Guia de Bolso (PDF frente e verso)* e mensagens prontas para WhatsApp.

---

## 👥 Níveis de Acesso e Permissões

| Nível | Permissões |
| :--- | :--- |
| **Visitante (sem login)** | Consulta todo o banco e todas as missas, baixa `.pptx`, baixa cifras, copia roteiro e testa o Modo Palco localmente. |
| **Músico aprovado** | Cria e edita suas próprias missas, duplica missas de outros, cadastra/edita músicas e melodias não-oficiais, salva preferências pessoais (`Ocultar fixas`), acessa *Meu repertório* e transmite em salas livres. |
| **Coordenador** | Tudo do Músico + edita itens `★ Oficiais`, edita qualquer missa e acessa *Ajustes* (Slides, Roteiro, Telão/Salas, Lixeira, Detector de Duplicadas e Backup). |
| **Administrador** | Acesso total: aprova/gerencia contas em *Ajustes → Usuários*, vincula missas antigas e pode assumir um Telão já em uso. |

---

## ⌨️ Atalhos de Teclado

| Atalho | Contexto | Ação |
| :--- | :--- | :--- |
| `Ctrl + K` / `Cmd + K` | App inteiro | Abre a Busca rápida global (músicas e missas) |
| `Ctrl + B` | Editor de Slides | Marca/desmarca refrão em negrito (`*`) |
| `→` · `Espaço` · `PgDn` · `Enter` | Modo Palco | Próximo slide |
| `←` · `PgUp` · `Backspace` | Modo Palco | Slide anterior |
| `Home` / `End` | Modo Palco | Primeiro / último slide |
| `C` | Modo Palco | Alterna modo **Só cifra** (tela cheia) |
| `W` | Modo Palco | Liga/desliga **Tela de Espera** (brasão) |
| `B` ou `.` | Modo Palco | Liga/desliga **Tela preta** (blackout) |
| `R` | Modo Palco | Inicia/pausa rolagem automática da cifra |
| `M` | Modo Palco | Ativa/desativa **Modo Pedal** (mouse/pedal) |
| `F` | Telão Remoto | Entra/sai de Tela cheia |
| `Esc` | Geral / Palco | Fecha janelas, sai do Modo Pedal ou encerra Modo Palco |

---

## ✍️ Marcações de Texto (Slides e Melodias)

| Marcação | Resultado |
| :--- | :--- |
| *(linha em branco)* | Inicia um novo slide |
| `*linha` | Negrito (refrão e respostas do povo) |
| `# linha` | Título em destaque (cor litúrgica ou azul) |
| `> linha` | Fala do padre / rubrica (itálico colorido no topo) |
| `{trecho}` | Trecho colorido no meio da linha (ex.: `{TODOS:}`) |
| `_` | Linha vazia dentro do mesmo slide |
| `---` | Slide totalmente preto (pausa) |
| `< linha` | Crédito pequeno no rodapé |
| `{{REFRAO}}` / `{{ESTROFES}}` / `{{ESTROFE}}` | Marcadores opcionais nas Melodias de Salmo e Aclamação |

---

## 📁 Estrutura do Projeto

```text
├── index.html                   # Entrada principal da aplicação
├── manifest.json                # Manifesto PWA (ícone, tema, modo standalone)
├── sw.js                        # Service Worker (cache offline e atualização)
├── firestore.rules              # Regras de segurança do Firebase Firestore
├── css/
│   └── app.css                  # Estilos (desktop, mobile, Modo Palco, Telão, impressão)
├── js/
│   ├── assets.js                # Configuração Firebase, métricas de fonte e modelo .pptx
│   ├── core.js                  # Motor puro: parser de slides, gerador .pptx/.docx/.html, transposição e limpeza de cifras
│   └── app.js                   # Interface, estado, Firebase Auth/Firestore, Modo Palco, Telão e Manuais
├── scripts/
│   └── backup-firestore.mjs     # Script Node.js para backup automático do Firestore
└── .github/workflows/
    └── backup.yml               # GitHub Action semanal de backup do banco
```

---

## 🚀 Instalação, Deploy e Configuração

### 1. Publicação no GitHub Pages
1. Suba todos os arquivos deste repositório na branch principal (`main`).
2. Em **Settings → Pages**, selecione a branch `main` e a pasta `/ (root)`.
3. Após cada atualização, o `sw.js` renova o cache automaticamente (no PC, `Ctrl + Shift + R` força o recarregamento imediato).

### 2. Firebase (Auth + Firestore)
1. Configure as credenciais do projeto em `js/assets.js` (`window.MISSA_FIREBASE`).
2. Em **Firebase Console → Authentication → Sign-in method**, ative **Google** e **E-mail/Senha**, e adicione o domínio do GitHub Pages em *Authorized domains*.
3. Em **Firebase Console → Firestore Database → Regras**, cole o conteúdo de `firestore.rules` e clique em **Publicar**.

### 3. Backup Automático (opcional)
- Adicione a secret `FIREBASE_SERVICE_ACCOUNT` (JSON da conta de serviço do Firebase) em **Settings → Secrets and variables → Actions**. O workflow `.github/workflows/backup.yml` salva automaticamente um snapshot JSON das coleções `itens`, `missas`, `config` e `usuarios`.

---

## 📝 Histórico de Versões

- **v9.6:** Controle de **🔇 Mudo** e **🔊 Som** alterado para controlar o volume (`setVolume(0)` / `setVolume(100)`) sem acionar o bloqueio de `mute/unMute` do Chrome, com trava em `onStateChange` para impedir que o vídeo pause ao alternar o áudio.
- **v9.5:** Correção nos botões **🔇 Mudo** e **🔊 Som** dos vídeos do YouTube (ajustam volume/mute mantendo a reprodução ativa sem pausar o vídeo) e botão **🎤 Só letra** movido para a barra superior do Modo Palco ao lado de *Só cifra* para ficar sempre visível.
- **v9.4:** Troca do controle de YouTube para a **API oficial `YT.Player`** (`youtube.com/iframe_api`) na **Tela 2 (HDMI)** e no **Telão Remoto**, com fallback automático de mudo caso o navegador bloqueie autoplay com som sem clique prévio.
- **v9.3:** Correção do controle remoto de vídeos (**▶ Play / ⏸ Pause / Mudo / Reinício**) na **Tela 2 (HDMI)** — comandos agora são disparados de dentro da própria janela do projetor (`window.parent` do iframe do YouTube), resolvendo o bloqueio silencioso da API do YouTube.
- **v9.2:** **Tela cheia automática após 5 segundos** ao abrir o Telão Remoto (com fallback para ativar no primeiro toque/clique/tecla caso o navegador bloqueie tela cheia sem interação prévia).
- **v9.1:** Correção do controle remoto de vídeos do YouTube (**▶ Play / ⏸ Pause / Mudo / Reinício**) — atributo `allow="autoplay"` aplicado antes do carregamento do iframe e envio do handshake `listening` exigido pela API do YouTube.
- **v9:** Suporte a **🖼️ Imagens** (16:9 no Telão e `.pptx`), **🎬 Vídeos** (YouTube com controle remoto Play/Pause/Mudo no Telão sem fio e `.mp4` local na Tela 2 HDMI) e **📱 Gerador de QR Code** (Pix/dízimo/inscrições) nos *Avisos paroquiais* e no *Banco*; **📢 Avisos da Semana** compartilhados entre todas as missas; **✨ Transição suave (fade)** no Telão Remoto e Tela 2; **⏳ Contagem regressiva** na Tela de Espera; **🎤 Modo Só letra (`L`)** para cantores; **🥁 Metrônomo visual (BPM + Tap Tempo)** no Modo Palco; e documentação completa atualizada para a v9.
- **v8.7:** No **Salmo**, o refrão (já cifrado) é repetido automaticamente após cada estrofe quando não estiver repetido na letra; no **Modo Palco**, avançar/voltar (pedal, teclado ou botões) rola a cifra até o fim antes de sair de partes de 1 slide, além das setas `↑` / `↓` para rolar a cifra a qualquer momento.
- **v8.6:** Cabeçalho do Modo Palco travado em 1 linha no PC mesmo durante transmissão ao vivo, correção de contraste no hover dos botões *Próximo* e *Anterior* no Modo Claro, e persistência automática do **Capotraste** por música/missa.
- **v8.5:** Correção de contraste na barra flutuante do **Modo Pedal / Mouse** (`.palco-pe-aviso`), que ficava com texto escuro sobre fundo escuro no Modo Claro.
- **v8.4:** Modo Palco agora exibe partes fixas sem cifra como **Parte fixa / texto litúrgico** (sem o aviso *Música sem cifra cadastrada* e sem o botão *+ Adicionar cifra agora*, o mesmo para *Preces* e *Avisos paroquiais*).
- **v8.3:** Mapeamento direto nas Melodias de Salmo/Aclamação — usa sempre as primeiras linhas de acordes na ordem exata da melodia base (se a estrofe tiver 4 versos e a melodia tiver 6, usa os 4 primeiros e descarta os 2 extras).
- **v8.2:** Aplicação automática dos acordes da **Melodia base** diretamente sobre as linhas do **Refrão** e das **Estrofes do dia** (substituindo a letra antiga do Salmo/Aclamação), além de limpeza de rodapés do DataCifra em `✨ Limpar`.
- **v8.1:** Correção da prévia 16:9 em *Montar missa* (`.telao` sem encolhimento), redesign completo do **Modo Palco** acompanhando o Modo Claro (padrão) e Escuro com botão `☀️/🌙` interno, e atualização de todos os manuais e do Tour Guiado para a v8.
- **v8:** Redesign visual completo com **Modo Claro como padrão** (mais alternador `☀️/🌙` no topo), cabeçalho com efeito vidro fosco e abas em cápsula, cartões elevados em *Montar missa* e *Banco*, e nova sub-aba **⛪ Paróquia** dentro de *Ajustes* para customizar nome do sistema, nome da paróquia, subtítulo, link oficial, tema padrão e upload de brasão.
- **v7.3:** Detector de duplicadas aprimorado — ignora falsos positivos com numerações diferentes (ex.: *Oração Eucarística I* vs *III*, *1º* vs *2º Domingo*, *1ª* vs *3ª Vela*, *Cordeiro 1* vs *2*), adiciona botão **👁 Comparar** lado a lado dentro do próprio modal, botão **Não é duplicata** e exclusão com confirmação inline sem fechar o popup.
- **v7.2:** Correção de layout no Detector de Duplicadas (`.dup-par`) e reposicionamento de *Avisos paroquiais* antes do *Canto final*.
- **v7.1:** Atualização completa de toda a documentação interna (*Como usar*, *Tour Guiado*, *Manual Completo*, *Manual Visual*, *Guia de Bolso* e *WhatsApp*).
- **v7:** Capotraste individual no Modo Palco, modo *Só cifra (`C`)*, filtro *♪ Só músicas*, ajuste de margem (overscan) no Telão Remoto, limpeza de CifraClub (`✨ Limpar`), link de referência (`▶ Ouvir`), *Resumo p/ ensaio*, relatório *📊 Meu repertório* (por usuário), *Avisos paroquiais*, *Detector de duplicadas* e *Busca rápida (`Ctrl+K`)*.
- **v6.1:** Estrofes do Salmo exclusivas para o músico (sem ir ao telão) e preferência *Ocultar fixas* salva no perfil do usuário no Firestore.
- **v6:** Aproveitamento de tela larga no PC, caixinhas padronizadas e alinhadas, correção de itens opcionais ao escolher música, Banco separado em 3 abas (*Músicas*, *Melodias*, *Fixas*), filtro *Com/Sem cifra*, alerta de uso recente (14d), *Duplicar missa* e *✨ Formatar* para Salmo/Aclamação.
- **v5:** Manual definitivo, correção da promoção a Administrador via PIN do Coordenador nas regras do Firestore e ajuste do campo de data no mobile.
