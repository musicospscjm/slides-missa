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
- **Guia de Liturgia:** abre pelo cartão da celebração (rota `#liturgia`).
- **Pronto para a missa?:** lista o que resolver antes e o que vale olhar, com botão de correção.
- **Partes fixas automáticas** (Creio, Prefácio, Oração Eucarística, Pai-Nosso, orações da paróquia).
- **Melodias base** para o Salmo e a Aclamação: a cifra do banco combina com o refrão e o versículo do dia.
- **Tom por missa**, sem mexer no tom original do banco, e prévia 16:9 igual ao PowerPoint.
- **À vista:** Montar automático, Pronto para a missa?, Nova missa, Missas anteriores, Modo Palco e Baixar .pptx. **Em "Mais":** Adicionar parte, Duplicar missa, Ocultar partes fixas, Compartilhar, Baixar cifras e Copiar resumo da missa.
- **Nova missa** já vem na próxima data do seu grupo na escala (ou no próximo domingo) e só é guardada quando a pessoa muda algo.
- **Missas anteriores** abre com as dos últimos 7 meses. *Ver as mais antigas* busca o resto.
- **Saídas:** `.pptx` (16:9, fundo preto) e Caderno de Cifras em PDF, `.docx` e `.html` que funciona sem internet.

### Escala e Grupos (contas aprovadas)
- **Grupos:** ministérios com nome, telefone, etiqueta e as pessoas associadas. *Colar lista* cria vários de uma vez. As pessoas entram pela tela do grupo ou por *Ajustes → Usuários*.
- **Escala fixa:** quem toca em cada missa de costume, sempre ou no 1º, 2º, 3º, 4º e 5º daquele dia no mês (ex.: 1º domingo, 19h). Conta pela data do calendário.
- **Montar o mês:** preenche do dia 1º ao último com a escala fixa, põe o nome das solenidades de dia de semana (e o destaque nas maiores) e avisa o que falta: missa sem grupo, horário repetido, grupo duas vezes no dia. Ao trocar um grupo, mostra o fixo do dia, quem não toca há mais tempo e quantas vezes cada um toca no mês. *Completar o que falta* acrescenta dias e grupos sem mexer no que já está; *Começar de novo* apaga antes.
- **Missa avulsa:** qualquer dia e horário, com grupo ou só um nome, com a escala publicada ou não. Pode ser marcada como *Dia de festa* (destaque no cartaz). *Não haverá missa neste dia* deixa o aviso no lugar das missas daquele dia.
- **Rascunho e Publicada:** o rascunho só aparece para a coordenação.
- **Cartaz:** *Imprimir / PDF* em uma folha A4 ou A3, no modelo da paróquia, com telefones no fim de semana, nas festas e quando não é o grupo de sempre (opcional). *Copiar texto* serve para o WhatsApp, sem telefones.
- **Da escala para a missa:** *Montar missa* cria a missa com data, horário, grupo e celebração. Em Montar missa, o app sugere os horários da escala para a data escolhida.
- **Missas do grupo:** a coordenação pode ligar, por grupo, *Todos do grupo podem mudar as missas do grupo* (vem desligado).
- **Semanas:** de segunda a domingo, cortadas no dia 1º e no último dia do mês. A segunda-feira só aparece se tiver missa.
- **Pôr na agenda:** baixa as próximas missas do grupo para o calendário do celular (`.ics`).
- **Não posso:** quem é do grupo pede troca na própria escala. A coordenação vê o pedido, e ele sai sozinho quando o grupo muda.
- **Link para quem não tem conta** (*Mais*, vem desligado): mostra os meses publicados em `#escala`, só leitura e sem telefones.
- **Dois telefones:** o grupo aceita dois, separados por barra, para duplas de cantores.

### Banco
- **Músicas:** letra, cifra, tom detectado, **Limpar** (tira cabeçalhos e tablaturas do CifraClub), **Extrair letra para os slides**, tempo litúrgico (ou **Qualquer tempo**, para as que servem o ano todo) e link de referência.
- **Melodias:** cifras reutilizáveis de Salmo e Aclamação (marcadores opcionais `{{REFRAO}}`, `{{ESTROFES}}` e `{{ESTROFE}}`).
- **Fixas:** orações e respostas. A aba **Texto completo** guarda a oração inteira, com as falas do padre, só para o músico (campo `completo` do item). O telão e o `.pptx` usam apenas os slides.
- **Organizar (coordenação):** trabalha em várias músicas de uma vez, com **Desfazer**:
  - *Sem tempo litúrgico:* marca o tempo em lote e sugere pelo título e pela letra. A pessoa sempre confirma.
  - *Sem cifra:* lista o que falta, com as já tocadas primeiro, a página da cifra já encontrada (campo `linkCifra`) ou atalho de busca, e **Colar cifra** ali mesmo, com limpeza automática.
  - *Todos podem mudar* e *Banco inteiro:* define quem altera cada item.
- **Mais tocadas e Esquecidas:** filtro na lista de músicas (antes era *Meu repertório*).
- **Importar .pptx:** botão no topo do Banco. Lê apresentações antigas, separa cada parte e evita repetidas.

### Modo Palco
- Abre sempre em `Local · Ensaio`: nada vai ao projetor até transmitir.
- **Início (`I`), Refrão (`F`) e Próx. preto (`P`):** recomeça a música, repete o refrão ou pula o que sobrou do canto até o próximo slide preto.
- **Trocar a Oração Eucarística na hora:** botões com as orações do banco acima do texto, ou em "Mais". Muda slides e texto sem encerrar a transmissão. A missa montada não é alterada.
- **Voltar de onde parou:** se a página fechar no meio da missa, o app oferece voltar ao mesmo slide (até 3 horas), com a oração trocada, os cantos extras e a transmissão.
- **Sair com o telão ligado pede confirmação** (botão, `Esc` e Voltar do celular), na transmissão sem fio e no HDMI. O foco fica em "Continuar na missa".
- **Seguir ao vivo:** a banda acompanha com a própria cifra, sem cadastro. Recebe também a oração trocada e o canto extra.
- **Só cifra (`C`)**, **Capotraste** só no próprio aparelho e **rolagem automática (`R`)**.
- **Letra da cifra de 11 a 44 px:** a linha só quebra ao chegar na borda, entre palavras, com cada acorde em cima da sua sílaba. O trecho aceso continua na tela ao mudar letra, tom ou colunas.
- **Trecho aceso:** o app compara a letra do slide com a da cifra, sem ligar para acentos, hífens, "(bis)" e divisão de estrofes, e acende exatamente aquele pedaço, mesmo que sejam duas estrofes ou meia. Refrão escrito uma vez só também acende nas repetições.
- **2 colunas em páginas:** aparece quando a cifra tem pelo menos 620 px de largura. Cada página cabe na tela.
- **No celular e no tablet**, os botões têm cerca de 40 px; 2 colunas (com a tela larga ou deitada), ouvir, estrofes, editar e voltar ao topo ficam no "•••" da cifra.
- **Textos fixos acompanham os slides:** o trecho no ar acende. Com o texto completo, no slide preto acende a fala do padre. O Salmo continua só com o refrão no telão.
- **Em "Mais":** Trocar a Oração Eucarística, Canto extra, Aviso no telão, HDMI, Pedal ou mouse no pé (`M`), Copiar o link do telão e Tela clara / escura.

### Telão
- **Sem fio** (outro computador, TV Box ou celular): salas independentes, código de 4 dígitos no projetor e trava de operador. Só Administradores assumem uma sala em uso; ela se libera após 60 segundos sem sinal.
- **No cabo (HDMI):** janela limpa para arrastar ao projetor, sem internet.
- Espera (`W`) com o brasão, Tela preta (`B`), aviso no rodapé e ajuste de margem salvo no aparelho.

### Ajuda dentro do app
- Aba *Como usar*: tour de 10 passos na própria tela (11 com a conta aprovada, por causa da Escala), dúvidas com busca e filtro por assunto, e Guia de Bolso (uma folha A4, frente e verso).

---

## Quem pode mudar o quê

| Nível | Pode |
| :--- | :--- |
| **Visitante (sem login)** | Ver o banco e as missas, baixar `.pptx` e cifras, testar o Modo Palco e seguir ao vivo. |
| **Músico aprovado** | Ver a escala publicada e os grupos, criar e editar as próprias missas, duplicar as dos outros, cadastrar músicas, mudar as que estão abertas a todos, importar `.pptx` e transmitir em sala livre. |
| **Coordenador** | Tudo do Músico, mais montar a escala e os grupos, mudar qualquer música ou missa, os *Ajustes* e **quem pode mudar cada item do banco**. |
| **Administrador** | Tudo: aprova contas, associa pessoas aos grupos, vincula missas antigas e pode assumir um telão em uso. |

Cada item do banco tem a escolha **Só a coordenação** ou **Todos os músicos aprovados** (no editor do item ou em *Banco → Organizar*). O que a coordenação cria nasce só para ela; o que um músico cria nasce aberto. O resumo fica em *Ajustes → Usuários*.

> Para quem mexe no código: a escolha é o campo `oficial` do documento em `itens` (`true` = só a coordenação). O selo "oficial" saiu da tela, mas o campo continua porque é ele que o `firestore.rules` confere. Não renomear.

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
│   ├── escala.js                # Contas da escala: semanas do mês, escala fixa, pendências e texto
│   └── app.js                   # Interface, estado, Firebase Auth/Firestore, Modo Palco, Telão e ajuda
├── scripts/
│   └── backup-firestore.mjs     # Script Node.js para backup automático do Firestore
├── testes/                      # Testes automáticos com banco falso (rodam a cada envio)
└── .github/workflows/
    ├── backup.yml               # GitHub Action semanal de backup do banco
    └── testes.yml               # GitHub Action que roda os testes
```

---

## Instalação, Deploy e Configuração

### 1. Publicação no GitHub Pages
1. Suba todos os arquivos deste repositório na branch principal (`main`).
2. Em **Settings → Pages**, selecione a branch `main` e a pasta `/ (root)`.
3. Após cada atualização, o `sw.js` renova o cache automaticamente (no PC, `Ctrl + Shift + R` força o recarregamento imediato). Quem muda o código precisa trocar também o nome em `CACHE`, na primeira linha do `sw.js`.

### 2. Firebase (Auth + Firestore)
1. Configure as credenciais do projeto em `js/assets.js` (`window.MISSA_FIREBASE`).
2. Em **Firebase Console → Authentication → Sign-in method**, ative **Google** e **E-mail/Senha**, e adicione o domínio do GitHub Pages em *Authorized domains*.
3. Em **Firebase Console → Firestore Database → Regras**, apague o que está lá, cole o conteúdo inteiro de `firestore.rules` e clique em **Publicar**.

> **Quem publicou as regras antes de 28/12/2026 precisa publicar de novo** (passo 3). Sem isso, o app funciona normalmente, mas o pedido de troca não aparece e o link da escala não liga. `grupos` e `escala` só podem ser lidos por contas aprovadas, porque têm telefones. `escala_publica` é aberta, sem telefones.

**Dados novos no Firestore:**
- `grupos/{id}`: `nome`, `contato`, `fone`, `etiqueta`, `membros` (mapa `uid: nome`), `editaJunto`.
- `escala/{AAAA-MM}`: `linhas` (`id`, `data`, `hora`, `grupo`, `nome`, `etiqueta`; opcionais `festa` e `sem`), `publicada`, `atualizado`, `por`. Só valem as linhas com data do próprio mês.
- `escala/padrao`: a escala fixa em `linhas` (`dia` de 0 a 6, `hora`, `grupo` ou `por` com 5 posições) e a `frase` do cartaz.
- `escala_publica/{AAAA-MM}`: cópia só com dia, hora e nome dos meses publicados. Existe apenas com o link ligado.
- `trocas/{linha_uid}`: pedidos de troca (`linha`, `data`, `hora`, `grupo`, `uid`, `nome`, `texto`, `criado`).
- `itens`: campos opcionais `linkCifra` (página da cifra) e `linkCifraConferir` (mesma letra, melodia a conferir).
- `missas`: campos opcionais `grupo` e `linha`, que ligam a missa à escala.

O rascunho da escala é escondido pela tela, não pelas regras: quem tem conta aprovada e sabe programar conseguiria ler.

### 3. Salmo do dia (serviço externo)
- Os textos (CNBB) vêm da [API Liturgia Diária](https://github.com/Dancrf/liturgia-diaria), um serviço público independente. O endereço está em `URL_API_LITURGIA`, em `js/app.js`. Se ele sair do ar, o app avisa e aceita texto colado. Os últimos 20 dias consultados ficam guardados no aparelho.

### 4. Cópia de segurança
**Manual:** *Ajustes → Backup e Sistema → Baixar cópia do banco (.json)*. Leva também os grupos e a escala, com telefones: guarde em lugar reservado. A tela mostra quando foi a última cópia naquele aparelho. *Restaurar cópia* só acrescenta o que falta. Também aceita um arquivo só com grupos e escala: grupo com o mesmo nome é o mesmo grupo, e nada do que já está no app é trocado.

**Automática (toda segunda, 6h, pelo GitHub Actions):**
1. Confira se o arquivo `.github/workflows/backup.yml` está no repositório. Pastas que começam com ponto costumam ficar de fora quando se arrasta tudo para o GitHub; nesse caso, crie em **Add file → Create new file** com esse caminho.
2. No **Firebase Console → Configurações do projeto → Contas de serviço**, clique em **Gerar nova chave privada**. Baixa um arquivo `.json`.
3. No GitHub, em **Settings → Secrets and variables → Actions → New repository secret**, crie `FIREBASE_SERVICE_ACCOUNT` e cole o conteúdo inteiro do arquivo.
4. Apague o arquivo do computador. **Essa chave abre o banco inteiro: nunca vai para o repositório, chat, e-mail ou IA.**
5. Em **Actions → Backup semanal do banco → Run workflow**, rode uma vez e confira o sinal verde.

Se o repositório ficar 60 dias sem nenhuma mudança, o GitHub pausa a execução automática. Para voltar, abra a aba **Actions** e reative.

O arquivo fica guardado 90 dias em *Actions → (execução) → Artifacts* e pode ser usado direto em *Restaurar cópia*. Contém `itens`, `missas`, `imagens` e `config/geral`. Não contém contas, e-mails, **grupos nem escala** (têm telefones): para guardar esses, use a cópia manual, que é feita dentro do app. Como o repositório é público, quem tem conta no GitHub consegue baixar o arquivo; o conteúdo é o mesmo que o app já mostra a qualquer visitante.

---

## Histórico de versões

- **v1 (versão oficial):** as versões abaixo foram de teste. A v1 reúne tudo o que elas tinham, com as correções da auditoria de dezembro de 2026.
  - *Modo Palco:* `Espaço` e `Enter` (e o pedal que envia essas teclas) passam o slide logo ao abrir. O selo sobre o slide muda na hora para **No ar**, **No ar · HDMI** ou **Seguindo**.
  - *Escolher música:* as do tempo litúrgico vêm primeiro e, abaixo, as de *Qualquer tempo* e as sem tempo marcado. A busca pelo nome procura no banco inteiro.
  - *Banco:* a edição não salva fica guardada no aparelho e pode ser retomada se a página fechar.
  - *Escala:* *Não haverá missa neste dia* mostra quais missas saem antes de confirmar. Nome comprido de grupo sai em duas linhas no cartaz, e a lista colada avisa quando corta um nome.
  - *Pronto para a missa?:* avisa quando a letra de um slide fica menor que 32.
  - *Meu repertório:* conta só as missas que já aconteceram.
  - *Internet:* ao voltar para o app, busca só o que mudou, e entrar na conta não relê o banco. Com Wi-Fi ruim, abre com a cópia do aparelho depois de 3 segundos.
  - *Segurança:* botão em *Ajustes → Backup e Sistema* para apagar o código do PIN antigo das missas.
  - *Word:* o título da música não se separa mais da cifra na virada da página.
  - *Também:* contraste do dourado, tela de boas-vindas, botão "Reativar" que sobrava em conta nova, texto das salas para quem só acompanha e alarme falso em "Boa-nova".
  - *GitHub:* o arquivo `.github/workflows/backup.yml` voltou ao projeto. Falta cadastrar a chave (passo a passo em *Cópia de segurança*).
  - *Melhorias de 28/12/2026:* Nova missa na data certa, link público da escala, agenda, pedido de troca, página da cifra, missas antigas só quando pedidas, tela limpa para quem segue ao vivo, Montar missa mais curta, ajuda com 18 dúvidas e testes automáticos (`testes/`).
  - *Saíram:* Recalcular tons, Meu repertório (virou filtro do Banco), botão Atualizar com a conexão boa e a linha "Tom" repetida no caderno.
  - *Firebase:* **publique de novo o `firestore.rules`** (passo 3 da instalação). Sem isso o app funciona, mas o pedido de troca não aparece e o link da escala não liga.

- **v1.6.1 (Mês completo, missas avulsas e letra certa na cifra):**
  - *Escala, mudou:* o mês agora vai do dia 1º ao último dia. Antes seguia semanas de terça a domingo, e janeiro de 2027 começaria no dia 5. Quem já montou um mês usa *Mais → Completar ou montar de novo → Completar o que falta*.
  - *Escala, novo:* *+ Missa avulsa* em qualquer dia, com a escala publicada ou não; *Dia de festa*; *Não haverá missa*; nome das solenidades automático; dois telefones por grupo; telefone também nas festas e quando não é o grupo de sempre; quinta semana do cartaz na largura toda.
  - *Restaurar cópia:* aceita arquivo só com grupos e escala e completa sem trocar o que existe.
  - *Modo Palco, corrigido:* o trecho aceso na cifra agora é exatamente o do slide (antes errava quando o slide juntava duas estrofes, como no Santo e no Cordeiro, ou quando a cifra partia palavras); as orações e textos fixos usam a largura toda; linhas de acordes com resto de código (`b>`) voltam a mudar de tom; o aviso "telão preto" não aumenta mais o cabeçalho.
  - *Firebase:* as regras são as mesmas da v1.6.0. Quem já publicou não precisa publicar de novo.

- **v1.6.0 (Grupos, escala do mês e cifra sem cortes):**
  - *Escala:* aba nova com a escala do mês, escala fixa por dia do mês (1º domingo, 2º sábado…), rascunho e publicação, cartaz A4/A3 no modelo da paróquia e texto para o WhatsApp.
  - *Grupos:* criação um a um ou por lista, associação de contas (também em Ajustes → Usuários) e opção de abrir as missas do grupo a todos os seus músicos.
  - *Montar missa:* criação a partir da escala e sugestão dos horários do dia.
  - *Modo Palco, corrigido:* em 2 colunas, aumentar a letra escondia o resto da música; em 1 coluna, a linha quebrava antes da borda e às vezes no meio da palavra; o cabeçalho mudava de altura a cada slide preto; ao mudar a letra, a estrofe acesa podia sair da tela; "Próx. preto" no slide de título apagava o telão em vez de avançar.
  - *Modo Palco, mudou de lugar:* em telas estreitas, 2 colunas, ouvir, editar e voltar ao topo foram para o "•••" da cifra também no computador. O aviso "telão preto" agora fica ao lado do nome da parte.
  - *Firebase:* **é preciso republicar `firestore.rules`** (coleções `grupos` e `escala`; edição em grupo das missas).
  - *Código:* arquivo novo `js/escala.js`.

- **v1.5.0 (Banco organizado e controle de quem altera):**
  - *Banco:* o selo "oficial" saiu de todas as telas. No lugar, cada item tem **Quem pode mudar** (só a coordenação ou todos os músicos aprovados). Regras do Firestore iguais: não precisa republicar.
  - *Banco → Organizar:* tempo litúrgico em lote com sugestões, lista das músicas sem cifra e permissão em lote, com Desfazer. Novo campo `qualquerTempo` no item.
  - *Modo Palco:* confirmação antes de encerrar a projeção; botões da cifra maiores no celular e no tablet, com os de pouco uso em "•••".
  - *Menu:* a aba Liturgia saiu; o guia abre pelo cartão da celebração e por Como usar.
  - *Cópia de segurança:* data da última cópia em Ajustes; o arquivo da cópia automática agora pode ser restaurado pelo app; passo a passo para ligar.
  - *Código:* saíram o modo local/`banco.json`, o modo de dentro do Claude, o PIN antigo e a tela de conexão do Firebase.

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
