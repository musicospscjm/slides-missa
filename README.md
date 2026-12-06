# Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria

Sistema web para montagem de slides litúrgicos (`.pptx`), caderno de cifras com transposição automática, **Modo Palco** (com suporte a pedal/mouse), **Telão Remoto multi-salas**, layout mobile dedicado e controle de usuários via **Firebase Auth + Firestore**.

## Principais recursos (v3)

- **Missas vinculadas por usuário:** cada missa pertence a quem criou (`Minhas missas` / `Todas da paróquia`) + botão em **Ajustes → Usuários** para vincular missas antigas sem dono à conta do Administrador.
- **Leitura em guia anônima / modo visualização:** o banco de músicas e as missas carregam normalmente sem login (somente leitura); criar, editar e transmitir exige conta aprovada.
- **Layout mobile dedicado:** detecta celular automaticamente, exibe cabeçalho compacto, barra de navegação fixa na parte inferior e alternador **Roteiro / Prévia** com gestos de deslizar.
- **Ajustes restritos e organizados em abas:** visível apenas para Coordenadores e Administradores, dividido em **Slides**, **Roteiro**, **Telão e Salas**, **Usuários** e **Backup e Sistema**.
- **Telão Remoto seguro:** multi-salas, código de pareamento de 4 dígitos, trava de operador (apenas Administradores podem assumir uma projeção ativa de outra pessoa, validado também nas regras do Firestore), Tela de Espera (`W`) e Aviso no rodapé.
- **Tour guiado revisado:** cobre todo o fluxo atualizado.
