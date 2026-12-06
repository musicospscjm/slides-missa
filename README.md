# Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria (v4)

Sistema web para montagem de slides litúrgicos (`.pptx`), caderno de cifras com transposição automática, **Modo Palco** (com suporte a pedal/mouse), **Telão Remoto multi-salas**, layout mobile dedicado, controle de usuários via **Firebase Auth + Firestore** e guias/manuais 100% atualizados.

## Novidades da v4

- **Aba Como usar totalmente atualizada:** Guia passo a passo ilustrado (com novos diagramas SVG), Manual Completo, Manual Visual, Guia de Bolso (frente e verso) e Mensagens prontas para WhatsApp refletindo todas as funções novas (contas, missas por usuário, layout mobile, multi-salas, pareamento de 4 dígitos, trava de Admin, Tela de Espera e Avisos).
- **Missas vinculadas por usuário:** filtro `Minhas missas` / `Todas da paróquia` + botão para o Administrador vincular missas antigas sem dono com 1 clique.
- **Modo visualização (guia anônima):** carrega músicas e missas salvas normalmente sem login (somente leitura); criar, editar e transmitir exige conta aprovada.
- **Layout Mobile dedicado:** barra de navegação inferior fixa e alternador `Roteiro / Prévia` com gesto de deslizar.
- **Ajustes restritos em 5 abas:** visível apenas para Coordenadores e Administradores (`Slides`, `Roteiro`, `Telão e Salas`, `Usuários` e `Backup e Sistema`), com atalho direto de `Gerenciar usuários` para a aba `Usuários`.
- **Telão Remoto seguro:** multi-salas, pareamento por código de 4 dígitos, trava de operador no front-end e no `firestore.rules` (apenas Admin assume projeção ativa de outra pessoa), Tela de Espera (`W`) e Aviso no rodapé.
