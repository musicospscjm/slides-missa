# Slides da Missa — Paróquia Sagrados Corações de Jesus e Maria (v5)

Sistema web para montagem de slides litúrgicos (`.pptx`), caderno de cifras com transposição automática, **Modo Palco** (com suporte a pedal/mouse), **Telão Remoto multi-salas**, layout mobile dedicado e controle de usuários via **Firebase Auth + Firestore**.

## Novidades da v5

- **Manual definitivo e Guia ilustrado completo:** 10 capítulos no Manual Completo (contas, mobile/PWA/offline, troca de equipes entre missas, caderno de cifras em 4 formatos, importação de `.pptx`/Google Slides, Telão multi-salas/TV Box, legenda de selos, Ajustes em 5 abas e 12 soluções rápidas de problemas), novos SVGs (chips litúrgicos, grade 2×2, layout mobile e Ajustes em abas) e 3 modelos de mensagem para WhatsApp (incluindo instruções para projetor/TV Box).
- **Correção da promoção a Administrador via PIN do Coordenador:** validação server-side do `coordPinHash` no `firestore.rules` (com limpeza automática do hash após promoção), eliminando o erro `permission-denied`.
- **Correção do campo de data no celular:** evita corte na borda direita em smartphones iOS e Android.
