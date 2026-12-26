# ⛪ Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria

Sistema web completo (PWA) para **montagem de slides litúrgicos (`.pptx`)**, **gestão de repertório e cifras com transposição automática**, **Modo Palco** (com suporte a pedal/mouse, Capotraste e sincronização para a banda) e **Telão Remoto multi-salas** em tempo real via **Firebase Auth + Firestore**.

- 🌐 **App oficial:** `https://musicospscjm.github.io/slides-missa/`
- 📺 **Telão Remoto (Matriz):** `https://musicospscjm.github.io/slides-missa/#telao/matriz`
- 📺 **Outras salas:** `#telao/capela`, `#telao/salao` (configuráveis em *Ajustes → Telão e Salas*)

---

## ✨ Principais Recursos

### 🎼 Montar Missa
- **Calendário litúrgico do Brasil (offline):** pela data, preenche título, tempo, cor, Glória e Creio e mostra o Ano (A/B/C). Título digitado à mão é respeitado.
- **Sábado à noite = domingo:** a partir das 16h (ou sem horário escrito), a missa de sábado usa a liturgia de domingo, inclusive o Salmo. Vale também para vésperas de Natal, Santa Maria Mãe de Deus, Imaculada, Aparecida e Corpus Christi, com horário escrito.
- **📖 Salmo do dia automático:** refrão no telão, estrofes só para o músico e Aclamação preenchida. Confere a data da fonte, não troca texto editado à mão e permite colar quando não houver internet.
- **✨ Montar automático:** sugere músicas do banco só para as partes vazias (tempo litúrgico, cifra e uso recente).
- **✅ Pronto para a missa?:** lista o que resolver antes e o que vale olhar, com botão de correção.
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
- **📜 Fixas:** orações e respostas fixas da celebração. A aba **Texto completo** guarda a oração inteira, com as falas do padre, só para o músico (campo `completo` do item). O telão e o `.pptx` usam apenas os slides.

### 🎸 Modo Palco & 📺 Telão Remoto Multi-Salas
- **Abre sempre em `Local · Ensaio`** (evita derrubar o projetor ao testar em casa).
- **Telão Remoto sem fio (PC, TV Box ou 2º aparelho):**
  - Salas independentes (`#telao/matriz`, `#telao/capela`, `#telao/salao`).
  - **Código de pareamento de 4 dígitos** exibido no projetor + **trava de operador** (apenas Administradores podem assumir uma sala em uso; libera automaticamente após 60s sem sinal).
  - **Ajuste de margem (overscan):** controle de `86%` a `100%` salvo localmente no aparelho do projetor/TV Box.
  - **Tela de Espera (`W`)** com brasão da paróquia, **Tela preta (`B`)** e **Aviso no rodapé** sem sair do slide atual.
- **Recursos para músicos e banda:**
  - **Início (`I`), Refrão (`F`) e Estrofe (`E`):** recomeça a música, repete o refrão ou vai para a próxima estrofe não cantada.
  - **Seguir ao vivo:** outros músicos acompanham os slides com a própria cifra sincronizada.
  - **Modo Só cifra (`C`):** oculta o painel de slides e expande a cifra para 100% da tela.
  - **Capotraste (`Capo 1` a `7`):** exibe os acordes no formato fácil de tocar apenas no aparelho do músico, sem mudar o tom da missa.
  - **Textos fixos acompanham os slides:** Creio, Prefácio, Oração Eucarística e música sem cifra acendem trecho por trecho. Com **Texto completo**, no slide preto acende a fala do padre e a próxima resposta fica contornada. O Salmo continua só com o refrão no telão.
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
| `I` / `F` / `E` | Modo Palco | Início da música / Refrão / Próxima estrofe |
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
│   ├── liturgia.js              # Calendário litúrgico do Brasil, regra de véspera e leitura do Salmo (API ou texto colado)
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

### 3. Salmo do dia (serviço externo)
- Os textos (CNBB) vêm da [API Liturgia Diária](https://github.com/Dancrf/liturgia-diaria), um serviço público independente. O endereço está em `URL_API_LITURGIA`, em `js/app.js`. Se ele sair do ar, o app avisa e aceita texto colado. Os últimos 20 dias consultados ficam guardados no aparelho.

### 4. Backup Automático (opcional)
- Adicione a secret `FIREBASE_SERVICE_ACCOUNT` (JSON da conta de serviço do Firebase) em **Settings → Secrets and variables → Actions**. O workflow `.github/workflows/backup.yml` exporta semanalmente um snapshot JSON das coleções `itens`, `missas` (sem `pinHash`), `imagens` e `config/geral` (nunca expõe `usuarios` nem `config/seguranca`), salvo como artefato do GitHub Actions por 90 dias.

---

## 📝 Histórico de Versões

- **v1.3.0 (Textos fixos acompanham os slides):**
  - *Modo Palco:* as partes fixas e as músicas sem cifra aparecem em blocos, e o trecho do slide no ar acende. O Salmo não mudou.
  - *Texto completo:* campo novo nas partes fixas, só para o músico. O app encaixa as respostas dos slides no texto e avisa quando uma está diferente ou falta.
  - *Criar slides das respostas:* monta os slides de uma oração nova a partir das linhas marcadas com `T:`, `R.`, `Todos:` ou `A assembleia aclama:`.
- **v1.2.2 (Ajustes → Roteiro):**
  - *Tela refeita:* uma linha por parte, com cabeçalho de colunas, nomes sem corte e a marca "Toda missa" no lugar certo. Antes, um estilo do cabeçalho do app empurrava a marca para outra linha. No celular, cada parte virou um bloco compacto.
  - *Ordem:* ao subir ou descer uma parte, o foco acompanha a parte, para clicar várias vezes seguidas.
- **v1.2.1 (Leitura dos botões e Salmo de outro dia):**
  - *Correção:* ao passar o mouse, os botões coloridos (Modo Palco, Nova música, Entrar, Imprimir, Sair e outros) ficavam com a letra e o fundo quase da mesma cor, no modo claro e no escuro. Agora o fundo continua colorido e só escurece um pouco.
  - *Salmo de outro dia:* ao mudar a data para um dia com vários Salmos (Vigília Pascal), ou sem internet, o Salmo que o app tinha buscado sozinho para a data anterior é retirado. O Salmo colado ou editado à mão continua na missa, com o aviso.
- **v1.2.0 (Salmo automático e documentação):**
  - *Salmo e Aclamação do dia automáticos* ao escolher a data, com conferência da data da fonte, Missa da Noite de Natal separada da do dia, escolha quando há vários Salmos e opção de colar.
  - *Pronto para a missa?* não acusa mais nomes compostos (`Cristo-Senhor`) nem vocalizes (`iê-i`) como palavra partida.
  - *Documentação atualizada:* Tour (20 passos), Manual Completo, Manual Visual, Guia de Bolso, Passo a Passo, Dúvidas Rápidas, WhatsApp, ilustrações e README.
- **v1.1.0 (Calendário litúrgico e conferência):** calendário do Brasil, regra de sábado à noite, `Montar automático`, `Pronto para a missa?` e botões Início / Refrão / Estrofe no Modo Palco.
- **v1.0 (Auditoria Completa — C1–C7, I1–I11 e M1–M9):**
  - *Segurança & Estabilidade (C1–C7):* fim do PIN do Coordenador e da auto-promoção a Admin (`firestore.rules` + `js/app.js`), Telão com `serverTimestamp()` e medição monotônica de 90s imune a relógio errado, adoção automática de código entre dois telões na mesma sala + economia de leituras (15s), rascunho local de missas com recuperação e alerta ao fechar, navegação com `pushState`/`popstate` (botão Voltar seguro com confirmação ao vivo) e backup completo de imagens + artefato seguro no GitHub Actions.
  - *Confiabilidade & UX (I1–I11):* resolução de conflitos simultâneos ao editar músicas no Banco (`runTransaction`), remoção do PIN frágil de missa (mantendo leitura de docs antigos), alerta de texto longo estourado em *Montar missa* e *Banco*, correção do filtro de *Missas anteriores*, limpeza de `avisos` em *Usar de base*, separação de último uso vs. missa futura programada (contando só partes ativas), abertura automática na próxima missa agendada, destaque visual do botão *Aplicar* no guia litúrgico, bloqueio antecipado para visitante/pendente, aviso ao apagar música usada em missas futuras e limpeza inteligente de hífens de cifra.
  - *Polimentos (M1–M9):* retomada de transmissão ao recarregar no Modo Palco, busca rápida `🔍` no celular, focus trap nos modais e suporte a `Enter`/`Espaço` em botões focados no Palco, cache offline de JSZip/Firebase/Fontes no `sw.js`, área de toque ≥44 px no celular em *Montar missa*, remoção de `signInWithRedirect`, lista ampliada de nomes próprios em `nomeBonito`, correção do `README.md` e fórmula completa do Lecionário na Aclamação da Quaresma.
- **v1.0 (Modo Palco com Roteiro ocultável, barra compacta da cifra, Editor Amplo no Banco e Documentação/Tour 100% sincronizados):**
  - *Modo Palco:* painel **📋 Roteiro** agora começa oculto no desktop (dando largura máxima à cifra) e abre/fecha pelo botão `📋 Roteiro` na barra superior (ou atalho `L`); barra de controles da cifra compactada em 1 linha (`26px`, `A−/A+` agrupado, `C1–C7`, `▶` auto-rolagem, `🎧`, `✎`, `↑`).
  - *Banco de Músicas (Editor Amplo):* `Título`, `Parte`, `★ Oficial`, `Duplicar`, `Apagar` e `Salvar` sobem para uma única barra no topo; abas `Slides | Cifra` integradas às ferramentas na mesma linha; **Tempos litúrgicos, Observações e Link** recolhidos numa faixa resumo (`🏷️ Tempos, obs. e link`) que expande ao clicar — liberando quase toda a altura da tela para editar letra/cifra e prévia lado a lado sem precisar rolar.
  - *Documentação, Ilustrações e Tour 100% atualizados:* atualizados o Tour Interativo (completo e Modo Palco), Manual Completo, Manual Visual, Guia de Bolso, Dúvidas Rápidas (FAQ), mensagens de WhatsApp e as ilustrações SVG (`svgMapaApp`, `svgBanco`, `svgModoPalco`).
- **v1.0 (Correção crítica — Banco, Scroll do Caderno e PDF multi-página):**
  - *Banco de Músicas (`#banco`):* corrigida a sobreposição da barra `Salvar / Duplicar / Oficial / Apagar` sobre o campo de texto (`#ed-texto` e `#ed-cifra` voltam a fluir em altura normal dentro do editor rolável, com `.ed-acoes` fixada limpa no rodapé).
  - *Caderno de Cifras:* sidebar esquerda (`.caderno-sidebar`) e folha A4 direita (`.caderno-main`) agora têm rolagem 100% independente no desktop, preservando a posição de rolagem ao trocar Capotraste ou opções.
  - *PDF do Caderno de Cifras multi-página:* removida a trava `.palco-aberto` (`max-height: 100dvh; overflow: hidden`) durante a impressão (tanto no JS quanto em `@media print`), garantindo a geração de todas as páginas do caderno.
- **v1.0 (Barra de ações limpa em Montar missa):**
  - Removido o botão duplicado `🔗 Compartilhar` da barra acima do roteiro (mantido em destaque abaixo da prévia à direita) e compactada a classe `.montar-acoes` (`32px`, `12.5px`, `gap: 6px`) para que todos os botões (`Nova missa`, `Missas anteriores`, `Duplicar missa`, `+ Adicionar parte`, `Ocultar fixas`, `🔓 Protegida (PIN)`) fiquem alinhados em uma única linha limpa no desktop.
- **v1.0 (Polimento Final — Cabeçalho 1 linha, Telão Remoto e Modais):**
  - *Cabeçalho compacto em 1 linha no desktop (`>= 1040px`):* abas (`Montar missa`, `Banco`, `Importar`, `Liturgia`, `Ajustes`, `Como usar`) sobem para a mesma linha do título e dos botões da direita, economizando ~45 px verticais e aproveitando melhor a largura da tela (`#tela` até `1580px`).
  - *Telão Remoto & HDMI:* corrigida a sobreposição da tag `v1.0` no seletor de sala (`.remoto-bar` ampliada e `.remoto-st` com truncamento limpo) e aplicada vinheta escura editorial suave com halo dourado discreto na **Tela de Espera** (mantendo os slides de letra 100% em fundo preto puro `#000`).
  - *Modais:* adicionado `overflow: hidden` em `.janela` e `border-radius` no cabeçalho `.janela-cab`, eliminando os cantos quadrados no topo.
- **v1.0 (Redesign do Telão Remoto, Tela 2 HDMI e Modais de Salas):**
  - *Modais de salas (`Transmitir`, `Seguir` e `Abrir Telão`):* cards sóbrios com faixa lateral de status, título e selo alinhados na mesma linha (com indicador CSS real no lugar de emojis) e campo de pareamento 4 dígitos refinado.
  - *Telão Remoto (`#telao/<sala>`) & Tela 2 (HDMI):* barra flutuante redesenhada em 1 linha compacta e retangular (`10px`), Tela de Espera em **preto puro `#000`** com brasão, divisor dourado sutil e **código de pareamento centralizado** (eliminando sobreposição no canto inferior direito), além de aviso lower-third limpo — mantendo os slides projetados 100% em fundo preto com letra branca.
- **v1.0 (Novo Modo Palco em 3 Colunas):**
  - *Layout profissional em 3 colunas no desktop (`>= 1120px`):* **Roteiro** ganha coluna própria de altura total à esquerda (mostrando 10–14 cantos de uma vez com `+ Canto extra` e `♪ Só músicas`), **Cifra** fica livre no centro (com `Só cifra` junto aos controles de leitura) e **Telão ao Vivo + Próximo Slide** ficam à direita.
  - *Cabeçalho enxuto sem corte nem poluição:* `← Sair` fixo à esquerda e apenas os controles de conexão (`Transmitir Telão`, `Seguir ao vivo`, `HDMI`, `🌙`) à direita; os controles de projeção (`Espera W`, `Tela preta B`, `Aviso`, `Pedal M`) passam para uma grade compacta 2×2 logo abaixo da prévia.
  - *Fim da barra de rolagem fantasma:* trava a rolagem da página de fundo (`.palco-aberto`) enquanto o Modo Palco ou o Caderno Editorial estão abertos.
- **v1.0 (Guia Litúrgico Completo + Impressão Editorial A4):**
  - *Aba Liturgia e `GUIA_LIT` aprofundados e 100% fiéis à 3ª Edição Típica do Missal Romano (CNBB), IGMR, Sacrosanctum Concilium, Musicam Sacram e Doc. 79 CNBB:* detalhamento das 3 fórmulas do Ato Penitencial + Aspersão, fórmulas exatas da 3ª edição do Glória, Santo e das 3 Aclamações Memoriais, Doxologia/Grande Amém, Pai-Nosso, Rito da Paz e Fração do Pão (Cordeiro), Sequências obrigatórias/facultativas, 4 aclamações quaresmais do Lecionário, Aclamação à Palavra (refrão meditativo), **Hierarquia dos Cantos (1º, 2º e 3º Graus)**, **3 Critérios da CNBB** e tabela completa do **Ano Litúrgico** (com coluna de *Creio*, dias de semana/memórias, Tríduo Pascal e Finados/Exéquias).
  - *Impressão / PDF Editorial A4:* `imprimirGuiaLiturgia()` agora gera um documento editorial dedicado em `#area-impressao` (com brasão, seções numeradas `01`–`05`, grade compacta, tabela com cabeçalho repetível, `print-color-adjust: exact` e tipografia `Alegreya` + `Inter` — eliminando a impressão crua de tela web e polindo também os PDFs dos Manuais).
- **v1.0 (Ajuste Fino — Como usar, PDFs dos Manuais & Guia de Bolso):**
  - *Como usar:* corrigido o bug de altura gigante na busca de dúvidas (`flex-basis: 260px` em coluna) e movida a busca para uma **faixa estreita limpa** logo acima de *Dúvidas rápidas* e *Manuais e Materiais*.
  - *Impressão / PDF sem páginas em branco:* corrigido o motor `@media print` (removendo `display: flex` e `break-inside: avoid` em blocos grandes de `.man-bloco` que empurravam a Seção 1 para a página 2 e geravam folhas em branco no Manual Completo, Manual Visual, Passo a Passo e Liturgia).
  - *Novo Guia de Bolso (Frente e Verso — 2 páginas A4 exatas):* redesenhado com brasão da paróquia, Checklist de 5 min antes da missa, comparativo Sem Fio vs. Cabo HDMI, destaques da v1.0, tabela de atalhos/pedal, quadro **🚨 SOS de Emergência no Meio da Missa**, Banda sem cadastro + Caderno A4, Liturgia relâmpago (Missal 3ª ed.), Marcas do Banco e Permissões.
- **v1.0 (Polimento de Lançamento):** **Scroll independente da Prévia + Botão Compartilhar na grade + Caderno `.html` offline editorial + Banco/Liturgia/Como usar v1.0 + todas as 13 ilustrações SVG redesenhadas**:
  - *Prévia da Missa (`.col-telao`):* scroll independente na coluna direita para navegar nas miniaturas dos slides sem depender da rolagem da esquerda, botões compactos e inclusão do 6º botão (`🔗 Compartilhar`) completando a grade 2×3 abaixo de *Modo Palco*.
  - *Caderno de Cifras `.html` offline (`js/core.js`):* folha A4 editorial branca sobre fundo `#F7F6F2`, cabeçalho centralizado com brasão, índice em 2 colunas, botões `6px` e modo escuro grafite.
  - *Banco, Liturgia e Como usar:* Banco com barra superior full-width (`.banco-top`) acima das 2 colunas; Liturgia com cabeçalho editorial limpo; Como usar com Hero Card + grade 2 colunas (*Dúvidas rápidas* à esquerda e *Manuais e Materiais* à direita) e **todas as 13 ilustrações vetoriais (SVGs)** redesenhadas para o visual `v1.0`.
- **v1.0 (Checkup de Lançamento):** **Novo Caderno de Cifras Editorial em tela cheia + unificação completa de todas as abas e modais**:
  - *Caderno de Cifras Editorial:* sai o modal pequeno antigo e entra o layout em tela cheia idêntico ao protótipo — barra superior limpa com exportações (`PDF`, `.docx`, `.html offline`, `.txt`, `Copiar`), barra lateral fixa com configurações, **Capotraste por música** e lista clicável da ordem dos cantos, e prévia viva em **Folha A4 Editorial** (com brasão, índice em 2 colunas reativo, 1/2 colunas, modo `🎤 Só letra` e alternador `Folha A4 | Por música`). O `.html` offline exportado também recebeu a paleta v1.0.
  - *Checkup completo do app:* corrigido o seletor de cabeçalho dos modais (`.janela-cab`), `Modo Palco` em largura total no topo de `.telao-acoes`, aba **Ajustes** em layout 2 colunas (menu lateral + conteúdo) no desktop, **Liturgia** e **Importar** em cards brancos limpos, **Banco** e **Como usar** unificados na paleta sóbria v1.0 e limpeza das últimas referências antigas de versão (`v7`/`v9`) nos textos internos.
- **v1.0 (Base do Rebranding):** **Rebranding Editorial Sóbrio (Desktop 2 faixas + Roteiro sem pontilhado + Mobile corrigido)**:
  - Cabeçalho em 2 faixas no desktop (marca + ações no topo; abas centralizadas com sublinhado litúrgico abaixo) e correção do `sticky` que cortava o topo ao rolar.
  - Roteiro de *Montar missa* redesenhado em layout limpo de 2 linhas por parte (sem linhas pontilhadas), dando largura total ao seletor de músicas e às caixas de texto do Salmo e Aclamação, corrigindo o botão *Estrofes do Salmo* e o breakpoint de 1 coluna abaixo de `1060px`.
  - Paleta leve `#F7F6F2` + cards brancos `1px` + botões `6px` + tipografia `Alegreya` / `Inter` / `JetBrains Mono`, preservando a projeção 16:9 em fundo preto puro com letra branca e corrigindo o corte do campo de Data (`#m-data`) no iOS/Android.
- **v9.6.3:** **Refino definitivo da Aclamação ao Evangelho**: corrige regex de remoção de Aleluia duplicado no `✨ Formatar` (maiúsculas), evita falso positivo quando a própria estrofe contém a palavra "Aleluia", atualiza imediatamente o refrão e os slides ao trocar o *Tempo / Solenidade* (ex.: Quaresma), adiciona confirmação visual discreta do refrão automático abaixo da caixa da estrofe e libera a opção **Mostrar o banco todo** no seletor de melodias.
- **v9.6.2:** **Correção completa da Aclamação ao Evangelho (Aleluia automático + Estrofe do dia)**:
  - Agora o sistema puxa automaticamente o refrão do **Aleluia** (da melodia escolhida no banco — lendo `Slides` ou `Cifra` — ou o padrão `*Aleluia, aleluia, aleluia!*` / `*Louvor e glória a ti, Senhor!*` na Quaresma) **antes e depois** da estrofe do dia nos slides, prévia 16:9, `.pptx` e Telão, sem duplicar caso o usuário já tenha digitado o refrão.
  - Em `cifraDaParte`, a cifra da Aclamação preserva intactos os acordes e a letra do Aleluia da melodia e insere **`[Estrofe do dia]`** no meio + repetição do Aleluia no final.
  - O seletor de melodias da Aclamação agora mostra **todos** os itens de Aclamação do banco (inclusive os sem cifra), com prévia de slides + cifra, barra de Aleluia posicionada acima da caixa de estrofe e botão `+ Estrofe do dia` em missas antigas.
- **v9.6.1:** Sincronização completa de toda a documentação interna do app (**Tour Interativo**, **Manual Completo**, **Manual Visual**, **Guia de Bolso**, **Mensagens prontas de WhatsApp** e **Guia Passo a Passo** em *Como usar*) cobrindo todas as novidades até a v9.6: boas-vindas no primeiro acesso, quebra inteligente de cifras no celular, `+ Adicionar parte` / `+` em qualquer posição, `🔗 Compartilhar` link único por missa e **Seguir ao vivo sem cadastro**.
- **v9.6:** **Partes e músicas adicionais em qualquer posição da missa + Link único compartilhável + Seguir ao vivo blindado para visitantes**:
  - *Montar missa flexível:* botões `+ Adicionar parte` e `+` em cada linha permitem inserir **🎵 Música/Canto** (já prevista no banco ou adicional) ou **📜 Parte fixa/Oração** em qualquer ponto da celebração (com sugestões rápidas, escolha no banco ou texto livre, e controles `↑`/`↓`/`✎`/`×` por missa — integrados ao `.pptx`, Caderno de Cifras, Modo Palco e Roteiro/WhatsApp).
  - *Link único por missa:* botão `🔗 Compartilhar` gera `#missa/<id>` (roteiro/cifras/slides) e `#missa/<id>/seguir` (link direto para a banda já abrir seguindo ao vivo), além de envio pronto no WhatsApp e inclusão no *Resumo p/ ensaio*.
  - *Seguir ao vivo sem cadastro (mobile blindado):* músicos sem conta/login podem abrir o link e acompanhar a missa ao vivo no Modo Palco, agora com o mesmo motor híbrido REST + SDK (watchdog 2,5s) para nunca travar no celular.
- **v9.5.4:** **Boas-vindas automática no primeiro acesso + Tour Guiado imediato + Quebra de cifra no Caderno mobile**:
  - *Primeiro acesso:* detecta automaticamente a primeira visita no navegador/celular (`boasVindasVisto` em `localStorage`) e abre um cartão de boas-vindas com brasão e identidade da paróquia oferecendo **▶ Fazer Tour Guiado agora**, **🎬 Só Modo Palco & Telão** ou **Já sei usar · Ir ao app** (nunca aparece em links diretos do Telão Remoto `#telao/...` para não atrapalhar projetores/TV Box).
  - *Caderno de Cifras mobile:* aplica a mesma quebra inteligente de cifra + letra (`quebrarCifraPorLargura`) na visualização do Caderno de Cifras em celulares e tablets, preservando o alinhamento dos acordes sem cortar linhas longas.
- **v9.5.3:** **Quebra inteligente de cifra + letra no Modo Palco mobile**: linhas longas de cifras agora quebram automaticamente conforme a largura real da tela e o tamanho da letra (`A−`/`A+`, rotação do celular e modo `Só cifra`), mantendo cada acorde exatamente alinhado sobre sua sílaba sem cortar o final das frases no celular.
- **v9.5.2:** **Correção definitiva de sincronização do Telão Remoto no celular (iPhone/Android) e TV Box**:
  - Removido `enablePersistence({ synchronizeTabs: true })` (que travava streams `onSnapshot` e filas de escrita no Safari mobile; o cache offline continua garantido via `localStorage` + Service Worker).
  - Adicionada camada híbrida **Firestore REST API + SDK** no Telão Remoto: presença ociosa publicada direto via HTTPS `PATCH` (sem deadlock de cache/WebChannel), botão `↻` de sincronização manual na barra do Telão e watchdog automático (2,5s) que mantém os slides sincronizados mesmo se o navegador mobile derrubar o stream em tempo real.
  - Modal *Transmitir Telão* no Modo Palco agora consulta o servidor via REST a cada 3s em paralelo ao `onSnapshot`, detectando celulares e projetores imediatamente.
- **v9.5.1:** Correção de emergência em 4 quebras de linha literais dentro de strings no `js/app.js` (Tour/FAQ da v9.5) que impediam o carregamento inicial da tela.
- **v9.5:** **Personalização 100% dinâmica da Paróquia, Novo Caderno de Cifras e Central de Ajuda + Tour Interativo Completo**:
  - *Identidade da Paróquia (sem alterar a base):* favicon da aba, Manuais, Guia de Bolso, Mensagens de WhatsApp, Tela de Espera e todos os formatos do Caderno de Cifras agora puxam automaticamente nome, subtítulo, link oficial, salas e brasão de *Ajustes → ⛪ Paróquia*.
  - *Caderno de Cifras aprimorado:* cabeçalho editorial com brasão/ministério/tempo; **Índice / Ordem dos cantos** no início (tabela no `.docx` com seção contínua p/ 2 colunas e rodapé nativo `Página X de Y`, grade no PDF, índice clicável no `.html` offline); **Capotraste individual (Capo 1–7)** sincronizado localmente com o Modo Palco; **Observações**, botão **▶ Ouvir**, modo **🎤 Só letra** (para cantores), auto-rolagem no `.html` e setas `↑`/`↓` no modal.
  - *Tour Interativo + Central de Ajuda autossuficiente:* Tour Completo (16–17 passos) agora **abre o Modo Palco ao vivo** destacando **Transmitir Telão (sem fio)**, **Tela 2 (HDMI)** com `Win + P → Estender`, **Seguir ao vivo + Só cifra (C) + Capo**, **Espera (W) / Aviso / Tela preta (B) / Modo Pedal (M)**, **Cifra** e **`+ Canto extra`**; novo botão **🎬 Tour do Modo Palco & Telão** (atalho focado); e bloco **⚡ Dúvidas rápidas** com busca instantânea e 14 respostas prontas em *Como usar*.
- **v9.4:** **Auditoria geral + Revisão completa do Modo Telão Remoto**:
  - *Modo Telão Remoto:* validação estrita de salas na URL (links errados como `#telao/mateiz` são bloqueados e abrem o seletor de salas válidas; `#telao` sem sala abre o seletor); detecção imediata no celular/TV Box sem login (remoção do `merge: true` para cumprir a regra `hasOnly`, leitura direta do servidor em `Dados.lerTelao` e atualização ao vivo no modal *Transmitir Telão*); proteção contra derrubar transmissão ativa ao abrir o Telão; auto-liberação de sessões travadas (>55s sem heartbeat); e layout mobile aprimorado.
  - *Correções da auditoria:* corrigidos `ReferenceError` em `atualizarDestaqueEstrofe` (`vistos`), `desenharGuiaLit` (escopo em *Montar missa*) e reconexão Wi-Fi (`atualizarAvisoVivo`); substituídas variáveis CSS indefinidas (`--ok`, `--texto`, `--texto-2`) pelas variáveis reais do tema (`--certo`, `--tinta`, `--apagado`); proteção `try/catch` em chamadas diretas ao `localStorage`; `firestore.rules` atualizado (telão expirado e itens legados sem campo `oficial`); `backup-firestore.mjs` sem exposição de e-mails/PINs no repositório público; ícones PWA (`icon-192.png` / `icon-512.png`) no `manifest.json`; e sincronização completa de toda a documentação interna.
- **v9.3:** Exibição discreta da **versão do app (`v9.3`)** em pílula ao lado do título *Slides da Missa* (PC e celular) e na barra ocultável do Telão Remoto, facilitando conferir na hora se o navegador carregou a última atualização.
- **v9.2:** Correção visual das pílulas de tom no modal `+ Canto extra` (Modo Claro/Escuro), inserção automática de **slide preto também após o canto extra**, diferenciação clara entre **Copiar roteiro** (lista enxuta p/ liturgia/padre) e **Resumo p/ ensaio** (WhatsApp completo p/ banda), e correção na sincronização do Telão Remoto ao transmitir sem PIN.
- **v9.1:** Nova aba **📖 Liturgia** (*Guia de Liturgia para Músicos* com textos imutáveis do Ordinário da Missa, orientações por momento, tabela de tempos/cores, boas práticas e botão Imprimir/PDF) + sincronização completa dos passos visuais da aba *Como usar*.
- **v9:** **Guia Litúrgico por Tempo / Solenidade** na montagem da missa (regras de Glória/Aleluia, dicas de escolha, aplicação da cor/Glória em 1 clique e pré-filtro no Banco); **extração de slides da cifra aprimorada** (elimina quebras de linha falsas e limpa marcações instrumentais); **+ Canto extra** no roteiro do Modo Palco para projetar um canto de emergência sem sair do ar (sem poluir o topo); **🖼️ Imagens 16:9** nos avisos e no Banco + **📢 Avisos da Semana** compartilhados; **✨ Fade suave** no Telão e **📡 Reconexão automática** caso o Wi-Fi oscile.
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
