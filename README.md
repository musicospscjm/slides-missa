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
