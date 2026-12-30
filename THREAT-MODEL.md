# Threat Model — RateioDeDespesas

> **Status:** Atualizado após a segunda auditoria de segurança. Declarações marcadas como *(assumido)* devem ser revisadas periodicamente pelo responsável pelo projeto.

## 1. Visão geral do sistema

O **RateioDeDespesas** é uma aplicação web PWA (React 19 + Vite + TypeScript) **100% client-side**, sem backend próprio, publicada como site estático no GitHub Pages via `.github/workflows/deploy.yml`.

- **Persistência local:** IndexedDB (`idb`) para eventos, participantes (incluindo chaves Pix), despesas e adiantamentos; `localStorage` / `sessionStorage` para o ID do evento ativo e, opcionalmente, a chave da API Google Gemini (BYOK — *Bring Your Own Key*).
- **Integração externa opcional:** leitura de cupons fiscais via API REST do Google Gemini (`https://generativelanguage.googleapis.com/v1beta/...`), acionada diretamente do navegador quando o usuário fornece sua própria chave (ou via `.env.local` **somente** em `npm run dev`).
- **Fontes auto-hospedadas:** `Plus Jakarta Sans` e `JetBrains Mono` empacotadas localmente via `@fontsource/*` (nenhuma requisição externa para fontes).
- **Importação/Exportação:** JSON (pacote de evento e backup completo), CSV, XLSX e PDF (gerados localmente no navegador).

## 2. Ativos a proteger

| Ativo | Onde reside | Sensibilidade |
|-------|-------------|---------------|
| Chave da API Google Gemini (BYOK) | `sessionStorage` / `localStorage` (`rateio_gemini_api_key`), estado React, header HTTPS `x-goog-api-key` | Alta (uso financeiro/cota da conta Google do usuário) |
| Dados financeiros, comprovantes e chaves Pix (CPF, telefone, e-mail) | IndexedDB, arquivos JSON/CSV/XLSX/PDF exportados, área de transferência (*clipboard*) | Média–Alta (PII / privacidade) |
| Integridade dos cálculos de rateio e saldos | Memória / IndexedDB / relatórios PDF e planilhas | Alta (precisão financeira e invariante soma-zero) |
| Integridade do artefato publicado (`./dist`) | Pipeline GitHub Actions → GitHub Pages | Alta (qualquer comprometimento expõe todas as chaves BYOK e dados dos usuários) |

## 3. Fronteiras de confiança (*Trust Boundaries*)

1. **Arquivos JSON importados → Aplicação / IndexedDB:** pacotes de eventos compartilhados ou backups restaurados passam por validação estrita de schema, limites, `evento_id`, datas/enums e URLs de anexos (`exporters.ts`) e gravação atômica sem colisão cross-event (`storage.ts`).
2. **Imagens de cupom e respostas da API Gemini → Estado financeiro:** imagens podem conter *prompt injection*; respostas são validadas com `responseSchema`, `sanitizarTexto` e limites numéricos/de quantidade.
3. **Exportações CSV/XLSX/PDF → Softwares de terceiros:** textos passam por `sanitizarCelula` (contra injeção de fórmulas) e `escapeXml`.
4. **Navegador local → Rede externa (`generativelanguage.googleapis.com`):** transmissão da chave BYOK via header `x-goog-api-key` e imagem compactada do cupom.
5. **Execução de build/testes de dependências npm → Credenciais de deploy (OIDC / GitHub Pages):** isolada em `.github/workflows/deploy.yml` com permissões mínimas (`contents: read` no workflow; `pages: write` / `id-token: write` apenas no job `deploy`).
6. **Origem da aplicação ↔ Dispositivo/perfil compartilhado ou extensões maliciosas:** dados ficam em texto claro no armazenamento do navegador *(assumido: perfil de uso individual e confiável)*.

## 4. Limitações conhecidas e riscos aceitos *(assumido)*

- Sem criptografia em repouso no navegador (IndexedDB/`localStorage`) contra acesso físico ao dispositivo desbloqueado ou extensões maliciosas.
- Cabeçalhos HTTP (`frame-ancestors`, `X-Frame-Options`, `HSTS`, `X-Content-Type-Options`) não são suportados nativamente pelo GitHub Pages puro *(assumido: sem proxy/CDN na frente)*.
- Proteção da branch `main` e regras do environment `github-pages` devem ser mantidas nas configurações do repositório no GitHub.
- `style-src 'self' 'unsafe-inline'` permanece no CSP para compatibilidade com estilos inline do React/Tailwind/PDF.

## 5. Controles de segurança implementados

- `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'` e `Referrer-Policy: no-referrer` em `index.html`.
- Fontes 100% auto-hospedadas (`@fontsource/*`); zero dependências externas em runtime além da API Gemini opcional.
- Ausência de `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, `eval` ou `window.open` na UI.
- Validação estrita de anexos (`data:image/...;base64,` e `data:application/pdf;base64,`) na importação, renderização (`ComprovanteViewerModal.tsx`) e download (`image.ts`).
- Importação de evento em modo `'substituir'` **atômica** (única transação `readwrite`) e verificação de colisão cross-event em `restaurarBackupCompleto`.
- Chave Gemini enviada via header `x-goog-api-key`, nunca incluída em backups JSON; fallback de `.env.local` estritamente protegido por `import.meta.env.DEV`; opção `sessionStorage` e ação de limpeza total local.
- Service Worker precacheia apenas ativos estáticos (sem `runtimeCaching`).
- `vite.config.ts` sem `host: true` (escuta apenas em `localhost` por padrão).
- `deploy.yml` com permissões mínimas, `persist-credentials: false`, `timeout-minutes: 10` e `dependabot.yml` semanal para `npm` e `github-actions`.

## 6. Pendências opcionais de hardening

- Fixar as 4 actions de `.github/workflows/deploy.yml` pelo SHA completo de 40 caracteres e avaliar `npm ci --ignore-scripts`.
- Opcionalmente oferecer compartilhamento de relatório no WhatsApp **sem** chaves Pix.
- Adicionar testes unitários de regressão específicos para as validações de importação/anexos/transações.
