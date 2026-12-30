# RateioDeDespesas

Aplicação web **PWA** *mobile-first*, **100% client-side** (sem backend próprio), para organizar eventos, viagens, festas e jantares com divisão inteligente de gastos e leitura opcional de cupons fiscais via Google Gemini.

## Funcionalidades

- **Múltiplos eventos independentes** (ativos ou encerrados).
- **Participantes e chaves Pix** com registro de adiantamentos (confirmados e previstos) e pagamentos parciais vinculados a despesas pendentes.
- **Divisão exata em centavos inteiros** (método do maior resto / Hamilton) com suporte a rateio igualitário, por item ou por peso/matriz de refeições.
- **Leitura opcional de cupons fiscais via IA (BYOK)** usando a própria chave da API Google Gemini.
- **Relatórios e exportações locais:** resumo para WhatsApp, JSON (pacote de evento e backup completo), CSV, XLSX e PDF.
- **Privacidade local:** todos os dados ficam no IndexedDB do navegador; fotos/comprovantes anexados são compactados e arquivados apenas localmente (e incluídos ao exportar eventos em JSON, salvo se removidos antes de salvar); a chave da API Gemini nunca é incluída em exportações JSON.

## Desenvolvimento local

```bash
npm install
npm run dev
```

### Chave Gemini em desenvolvimento (opcional)

Copie `.env.example` para `.env.local` e preencha sua chave:

```env
VITE_GEMINI_API_KEY=sua_chave_aqui
```

> **Segurança:** `.env.local` é ignorado pelo Git e lido **somente em modo `npm run dev` (`import.meta.env.DEV`)**. No `npm run build` de produção, esse fallback é removido automaticamente para evitar vazamento de chaves no bundle estático. Em produção, cada usuário informa sua própria chave na aba **Ajustes** (com opção de salvar apenas na sessão).

## Scripts

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Inicia servidor local Vite na porta `3005` (`localhost`) |
| `npm test` | Executa a suíte de testes com Vitest |
| `npm run lint` | Verifica tipagem com `tsc --noEmit` |
| `npm run build` | Compila TypeScript e gera o build PWA em `dist/` |
| `npm run preview` | Pré-visualiza o build local na porta `3005` |

## Segurança

Consulte [THREAT-MODEL.md](./THREAT-MODEL.md) para o modelo de ameaças, fronteiras de confiança e limitações conhecidas.

## Publicação no GitHub Pages

O repositório inclui o workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml), que executa `npm ci`, `npm test`, `npm run build` e publica `dist/` no GitHub Pages a cada push na branch `main`.

Para ativar após subir o repositório:
1. Acesse **Settings → Pages** no GitHub.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**.
