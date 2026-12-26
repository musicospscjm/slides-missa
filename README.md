# Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria

App (PWA) para montar os slides da missa, guardar cifras com transposição, tocar com o **Modo Palco** e controlar o **telão** da igreja em tempo real, com Firebase Auth e Firestore.

- **App:** `https://musicospscjm.github.io/slides-missa/`
- **Telão da Matriz:** `https://musicospscjm.github.io/slides-missa/#telao/matriz`
- **Outras salas:** `#telao/capela`, `#telao/salao` (em *Ajustes → Telão e Salas*)

---

## O que o app faz

### Montar missa
- **Calendário litúrgico do Brasil, sem internet:** pela data, preenche título, tempo, cor, Glória e Creio e mostra o Ano (A, B ou C). Título digitado à mão é respeitado.
- **Sábado à noite = domingo:** a partir das 16h (ou sem horário escrito), a missa de sábado usa a liturgia de domingo, inclusive o Salmo. Vale também para vésperas de Natal, Santa Maria Mãe de Deus, Imaculada, Aparecida e Corpus Christi, com horário escrito.
- **Salmo do dia automático:** refrão no telão, estrofes só para o músico e Aclamação preenchida. Confere a data da fonte, não troca texto editado à mão e permite colar quando não houver internet.
- **Montar automático:** sugere músicas do banco só para as partes vazias (tempo litúrgico, cifra e uso recente).
- **Pronto para a missa?:** lista o que resolver antes e o que vale olhar, com botão de correção.
- **Partes fixas automáticas** (Creio, Prefácio, Oração Eucarística, Pai-Nosso, orações da paróquia).
- **Melodias base** para o Salmo e a Aclamação: a cifra do banco combina com o refrão e o versículo do dia.
- **Tom por missa**, sem mexer no tom original do banco, e prévia 16:9 igual ao PowerPoint.
- **À vista:** Montar automático, Pronto para a missa?, Nova missa, Missas anteriores, Modo Palco e Baixar .pptx. **Em "Mais":** Adicionar parte, Duplicar missa, Ocultar partes fixas, Compartilhar, Baixar cifras, Copiar resumo da missa e Meu repertório.
- **Saídas:** `.pptx` (16:9, fundo preto) e Caderno de Cifras em PDF, `.docx` e `.html` que funciona sem internet.

### Banco
- **Músicas:** letra, cifra, tom detectado, **Limpar** (tira cabeçalhos e tablaturas do CifraClub), **Extrair letra para os slides**, tempos litúrgicos e link de referência.
- **Melodias:** cifras reutilizáveis de Salmo e Aclamação (marcadores opcionais `{{REFRAO}}`, `{{ESTROFES}}` e `{{ESTROFE}}`).
- **Fixas:** orações e respostas. A aba **Texto completo** guarda a oração inteira, com as falas do padre, só para o músico (campo `completo` do item). O telão e o `.pptx` usam apenas os slides.
- **Importar .pptx:** botão no topo do Banco. Lê apresentações antigas, separa cada parte e evita repetidas.

### Modo Palco
- Abre sempre em `Local · Ensaio`: nada vai ao projetor até transmitir.
- **Início (`I`), Refrão (`F`) e Próx. preto (`P`):** recomeça a música, repete o refrão ou pula o que sobrou do canto até o próximo slide preto.
- **Trocar a Oração Eucarística na hora:** botões com as orações do banco acima do texto, ou em "Mais". Muda slides e texto sem encerrar a transmissão. A missa montada não é alterada.
- **Voltar de onde parou:** se a página fechar no meio da missa, o app oferece voltar ao mesmo slide (até 3 horas), com a oração trocada, os cantos extras e a transmissão.
- **Seguir ao vivo:** a banda acompanha com a própria cifra, sem cadastro. Recebe também a oração trocada e o canto extra.
- **Só cifra (`C`)**, **Capotraste** só no próprio aparelho e **rolagem automática (`R`)**.
- **Textos fixos acompanham os slides:** o trecho no ar acende. Com o texto completo, no slide preto acende a fala do padre. O Salmo continua só com o refrão no telão.
- **Em "Mais":** Trocar a Oração Eucarística, Canto extra, Aviso no telão, HDMI, Pedal ou mouse no pé (`M`), Copiar o link do telão e Tela clara / escura.

### Telão
- **Sem fio** (outro computador, TV Box ou celular): salas independentes, código de 4 dígitos no projetor e trava de operador. Só Administradores assumem uma sala em uso; ela se libera após 60 segundos sem sinal.
- **No cabo (HDMI):** janela limpa para arrastar ao projetor, sem internet.
- Espera (`W`) com o brasão, Tela preta (`B`), aviso no rodapé e ajuste de margem salvo no aparelho.

### Ajuda dentro do app
- Aba *Como usar*: tour de 10 passos na própria tela, dúvidas com busca e filtro por assunto, e Guia de Bolso (uma folha A4, frente e verso).

---

## Níveis de acesso

| Nível | Pode |
| :--- | :--- |
| **Visitante (sem login)** | Ver o banco e as missas, baixar `.pptx` e cifras, testar o Modo Palco e seguir ao vivo. |
| **Músico aprovado** | Criar e editar as próprias missas, duplicar as dos outros, cadastrar músicas não oficiais, importar `.pptx` e transmitir em sala livre. |
| **Coordenador** | Tudo do Músico, mais editar itens `★ Oficiais`, qualquer missa e os *Ajustes*. |
| **Administrador** | Tudo: aprova contas, vincula missas antigas e pode assumir um telão em uso. |

---

## Atalhos de teclado

| Atalho | Onde | Ação |
| :--- | :--- | :--- |
| `Ctrl + K` / `Cmd + K` | App inteiro | Busca rápida |
| `Ctrl + B` | Editor de slides | Marca ou desmarca o refrão em negrito (`*`) |
| `→` · `Espaço` · `PgDn` · `Enter` | Modo Palco | Próximo slide |
| `←` · `PgUp` · `Backspace` | Modo Palco | Slide anterior |
| `Home` / `End` | Modo Palco | Primeiro / último slide |
| `I` / `F` / `P` | Modo Palco | Início da música / Refrão / Próximo slide preto |
| `L` | Modo Palco | Roteiro |
| `C` | Modo Palco | Só cifra |
| `W` | Modo Palco | Tela de Espera |
| `B` ou `.` | Modo Palco | Tela preta |
| `R` | Modo Palco | Rolagem automática da cifra |
| `M` | Modo Palco | Pedal ou mouse no pé |
| `F` | Telão | Tela cheia |
| `Esc` | Geral | Fecha janelas e menus, sai do Pedal ou do Modo Palco |

---

## Marcas no texto dos slides

| Marca | Resultado |
| :--- | :--- |
| *(linha em branco)* | Novo slide |
| `*linha` | Negrito (refrão e respostas do povo) |
| `# linha` | Título colorido |
| `> linha` | Fala do padre (itálico colorido) |
| `{trecho}` | Trecho colorido no meio da linha |
| `_` | Linha vazia dentro do mesmo slide |
| `---` | Slide preto (pausa) |
| `< linha` | Crédito pequeno no rodapé |
| `{{REFRAO}}` / `{{ESTROFES}}` / `{{ESTROFE}}` | Marcadores das Melodias |

---

## Estrutura do Projeto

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
│   └── app.js                   # Interface, estado, Firebase Auth/Firestore, Modo Palco, Telão e ajuda
├── scripts/
│   └── backup-firestore.mjs     # Script Node.js para backup automático do Firestore
└── .github/workflows/
    └── backup.yml               # GitHub Action semanal de backup do banco
```

---

## Instalação, Deploy e Configuração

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

## Histórico de versões

- **v1.4.0 (App mais simples):**
  - *Modo Palco:* o botão Estrofe deu lugar ao **Próx. preto** (`P`). **Trocar a Oração Eucarística na hora** e **Voltar de onde parou**. HDMI, Pedal, Aviso, link do telão e tema foram para "Mais".
  - *Banda:* quem segue ao vivo recebe a oração trocada e vê a cifra do canto extra (campo `ajustes` no documento do telão).
  - *Montar missa:* 6 botões à vista e o resto em "Mais". "Copiar roteiro" e "Resumo p/ ensaio" viraram um só: **Copiar resumo da missa**.
  - *Importar* saiu do menu e virou botão no Banco (`#importar` continua funcionando). O caderno de cifras não gera mais `.txt`.
  - *Ajuda:* ficaram o tour (10 passos), as Dúvidas e o Guia de Bolso. Saíram Manual Completo, Manual Visual, passo a passo ilustrado e mensagens de WhatsApp.
  - *Visual:* sem emojis; ícones de linha de um estilo só.
  - *Tamanho:* `app.js` 17% menor e `app.css` 20% menor.
- **v1.3.0 (Textos fixos acompanham os slides):** partes fixas em blocos que acendem com o slide; campo **Texto completo** só para o músico; *Criar slides das respostas*.
- **v1.2.2:** tela *Ajustes → Roteiro* refeita.
- **v1.2.1:** contraste dos botões ao passar o mouse; Salmo de outro dia retirado ao mudar a data.
- **v1.2.0:** Salmo e Aclamação do dia automáticos.
- **v1.1.0:** calendário litúrgico, regra de sábado à noite, Montar automático e Pronto para a missa?.
- **v1.0:** primeira versão pública, com auditoria de segurança (contas aprovadas pelo Administrador, trava de operador do telão, backup). O detalhe das versões antigas está no histórico do GitHub.
