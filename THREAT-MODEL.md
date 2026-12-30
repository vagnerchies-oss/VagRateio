# Threat Model — RateioDeDespesas (Rascunho)

> **Status:** Rascunho gerado automaticamente para revisão do responsável pelo projeto. Declarações marcadas como *(assumido)* precisam ser confirmadas.

## 1. Visão geral do sistema

O **RateioDeDespesas** é uma aplicação web PWA (React 19 + Vite + TypeScript) **100% client-side**, sem backend próprio, publicada como site estático (GitHub Pages via `.github/workflows/deploy.yml`).

- **Persistência local:** IndexedDB (`idb`) para eventos, participantes (incluindo chaves Pix), despesas e adiantamentos; `localStorage` para o ID do evento ativo e, opcionalmente, a chave da API Google Gemini (BYOK — *Bring Your Own Key*).
- **Integração externa opcional:** leitura de cupons fiscais via API REST do Google Gemini (`https://generativelanguage.googleapis.com/v1beta/...`), acionada diretamente do navegador quando o usuário fornece sua própria chave.
- **Recursos externos estáticos:** Google Fonts carregado em `index.html`.
- **Importação/Exportação:** JSON (pacote de evento e backup completo), CSV, XLSX e PDF (gerados localmente no navegador).

## 2. Ativos a proteger

| Ativo                                                  | Onde reside                                                                           | Sensibilidade                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Chave da API Google Gemini (BYOK)                      | `localStorage` (`rateio_gemini_api_key`), estado React, requisições HTTPS             | Alta (uso financeiro/cota da conta Google do usuário)                           |
| Dados financeiros e chaves Pix (CPF, telefone, e-mail) | IndexedDB, arquivos JSON/CSV/XLSX/PDF exportados, área de transferência (*clipboard*) | Média–Alta (PII / privacidade)                                                  |
| Integridade dos cálculos de rateio e saldos            | Memória / IndexedDB / relatórios PDF e planilhas                                      | Alta (precisão financeira e invariante soma-zero)                               |
| Integridade do artefato publicado (`./dist`)           | Pipeline GitHub Actions → GitHub Pages                                                | Alta (qualquer comprometimento expõe todas as chaves BYOK e dados dos usuários) |

## 3. Fronteiras de confiança (*Trust Boundaries*)

1. **Arquivos JSON importados → Aplicação / IndexedDB:** pacotes de eventos compartilhados ou backups restaurados são entradas não confiáveis que atravessam `exporters.ts` e `storage.ts`.
2. **Imagens de cupom e respostas da API Gemini → Estado financeiro:** imagens podem conter *prompt injection*; respostas do modelo são dados não confiáveis até validação estrita.
3. **Exportações CSV/XLSX/PDF → Softwares de terceiros:** textos inseridos pelo usuário ou vindos de OCR/JSON são abertos em Excel, LibreOffice ou leitores de PDF.
4. **Navegador local → Rede externa (`generativelanguage.googleapis.com`):** transmissão da chave BYOK e da imagem do cupom.
5. **Execução de build/testes de dependências npm → Credenciais de deploy (OIDC / GitHub Pages):** fronteira dentro de `.github/workflows/deploy.yml`.
6. **Origem da aplicação ↔ Dispositivo/perfil do navegador compartilhado ou extensões maliciosas:** dados ficam em texto claro no armazenamento do navegador *(assumido: perfil de uso individual e confiável)*.

## 4. Atores de ameaça e escopo

- **Em escopo:**
  - Terceiro que envia um arquivo JSON de evento/backup malformado ou malicioso para importação.
  - Texto malicioso em cupom fiscal (*prompt injection*) ou resposta anômala da API Gemini.
  - Injeção de fórmula em planilhas exportadas (CSV/XLSX) a partir de nomes/descrições/estabelecimentos.
  - Comprometimento de action/dependência no pipeline de CI/CD ou vazamento de chave BYOK em logs/proxies.
  - Uso em rede Wi-Fi compartilhada durante desenvolvimento local (`vite --host`) ou dispositivo compartilhado (persistência em *clipboard* / `localStorage`).
- **Fora de escopo / limitações aceitas *(assumido)*:**
  - Criptografia em repouso no navegador (IndexedDB/`localStorage`) contra acesso físico ao dispositivo desbloqueado ou extensões maliciosas.
  - Cabeçalhos HTTP de segurança (`frame-ancestors`, `X-Frame-Options`, `HSTS`, `X-Content-Type-Options`) enquanto a hospedagem for GitHub Pages puro *(assumido: sem proxy/CDN na frente)*.
  - Controle de versão, proteção da branch `main` e regras do environment `github-pages` *(assumido: não verificáveis localmente por ausência de `.git`)*.

## 5. Controles de segurança existentes

- `script-src 'self'`, `object-src 'none'`, `base-uri 'self'` via `<meta http-equiv="Content-Security-Policy">` em `index.html`.
- Ausência de `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, `eval` ou `window.open` na camada de UI.
- Service Worker (`vite-plugin-pwa`) faz precache apenas de ativos estáticos, sem `runtimeCaching` para respostas da API Gemini.
- Lista fixa (*allowlist*) de host e modelos em `src/lib/gemini-ocr.ts`, `responseSchema` estruturado e sanitização de texto.
- Chave da API Gemini nunca é incluída nos backups/exportações JSON.
- Geração de PDF via `jsPDF`/`jspdf-autotable` sem `doc.html()`.
- Sanitização básica contra injeção de fórmulas (`sanitizarCelula`) e escape XML em `xlsx-generator.ts`.
- Cálculos monetários em centavos inteiros com distribuição de resto (Hamilton).
- Trigger de CI restrito a `push` em `main` e `workflow_dispatch`, sem interpolação de dados de eventos não confiáveis.

## 6. Riscos conhecidos e prioridades de mitigação

1. **Validação e isolamento na importação JSON** (`exporters.ts`, `storage.ts`, `AjustesView.tsx`, `EventsModal.tsx`) — risco de sobrescrita entre eventos, dados corrompidos, DoS por arquivo grande e restauração sem confirmação.
2. **Permissões excessivas e actions não fixadas por SHA no CI/CD** (`.github/workflows/deploy.yml`).
3. **Armazenamento e envio da chave Gemini** (`storage.ts`, `AjustesView.tsx`, `gemini-ocr.ts` usando `?key=` em vez de header `x-goog-api-key`).
4. **Inconsistências de integridade financeira** em valores extremos, `pesos` não finitos, adiantamentos negativos em relatórios e bug de parsing US em `parseNumeroPositivo`.
5. **Cabeçalhos/privacidade no frontend** (`Referrer-Policy`, `form-action`, dependência externa Google Fonts, `host: true` no `vite.config.ts`).
