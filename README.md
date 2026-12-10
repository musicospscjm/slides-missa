# Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria (v6)

Sistema web para montagem de slides litúrgicos (`.pptx`), caderno de cifras com transposição automática, **Modo Palco** (com suporte a pedal/mouse), **Telão Remoto multi-salas**, layout mobile dedicado e controle de usuários via **Firebase Auth + Firestore**.

## Novidades da v6

- **Melhor aproveitamento da tela no PC:** largura útil ampliada até `1780px` em *Montar missa* e *Banco*, com prévia de slides e miniaturas maiores.
- **Caixinhas padronizadas e alinhadas:** títulos em linha única com reticências (e nome completo ao passar o mouse), seletor de tom com largura fixa (`152px`) e botões alinhados verticalmente em todas as linhas.
- **Correção de itens opcionais:** ligar um item desligado por padrão (ex.: Pós-comunhão) e escolher uma música agora mantém o item ligado.
- **Banco separado em 3 abas:** **🎵 Músicas**, **🎶 Melodias (Salmo / Aclamação)** e **📜 Fixas** (orações/respostas sem aba de cifra).
- **Melodias reutilizáveis para Salmo e Aclamação ao Evangelho:** salve a cifra base uma única vez (com suporte opcional a `{{ESTROFE}}`) e combine com o refrão/versículo de cada missa, com transposição automática no Modo Palco e Caderno de Cifras.
- **Produtividade extra:** filtro *Com cifra / Sem cifra*, alerta discreto de música usada nos últimos 14 dias, botão *Ocultar/Mostrar fixas*, botão *Duplicar missa* direto na barra e botão *✨ Formatar* para texto colado da Liturgia Diária.

## Atualização v6.1

- **Estrofes do Salmo (só para o músico):** botão dedicado na linha do Salmo para colar as estrofes do dia; elas aparecem no **Modo Palco** e no **Caderno de Cifras** (combinando com `{{REFRAO}}` e `{{ESTROFES}}` da melodia base), sem poluir o telão nem o `.pptx`.
- **Preferência "Ocultar fixas" salva por usuário:** sincronizada automaticamente no perfil do usuário no Firestore (`usuarios/{uid}.prefs`), com regra atualizada em `firestore.rules`.

## Atualização v7

- **Modo Palco para a banda e músico solo:** seletor de **Capotraste** (`Capo 1` a `7`) sem alterar o tom da missa, filtro **♪ Só músicas** no roteiro e modo **Só cifra** (atalho `C`) em tela cheia.
- **Limpeza rápida de CifraClub (`✨ Limpar`):** remove cabeçalhos, tablaturas e diagramas de acordes ao colar cifras.
- **Link de referência (YouTube/áudio):** campo no Banco com botão `▶ Ouvir` na seleção de músicas, no Modo Palco e no resumo de ensaio.
- **Resumo para ensaio (WhatsApp):** copia o roteiro completo com tons, observações e links de referência.
- **Relatório `📊 Meu repertório` (por usuário):** lista as músicas mais tocadas nos últimos 90 dias e as esquecidas (+60 dias ou nunca tocadas) considerando apenas as missas da conta logada.
- **Ajuste de margem (overscan) no Telão Remoto:** controle de `86%` a `100%` salvo localmente no aparelho do projetor/TV Box.
- **Avisos paroquiais:** bloco opcional no final do roteiro (desligado por padrão).
- **Detector de duplicadas** em *Ajustes → Backup e Sistema* e **Busca rápida (`Ctrl+K`)** em todo o app.
- **Documentação completa atualizada (v7):** aba *Como usar*, *Tour Guiado*, *Manual Completo*, *Manual Visual*, *Guia de Bolso (PDF frente e verso)* e *Mensagens de WhatsApp* atualizados com todos os recursos da v6, v6.1 e v7.
