# AtendeJá — Atendimento, Agenda e Vendas no WhatsApp

Projeto completo (Front-end React + Vite + TailwindCSS baseado no layout **AtendeJá** e Back-end FastAPI + PostgreSQL + Alembic + Pix BRCode + Webhook WhatsApp).

## Como rodar com Docker

Na pasta do projeto extraído:

```bash
docker compose down -v
docker compose up --build
```

Acesse:
- **Front-end (AtendeJá)**: http://localhost:5173
- **API Docs (Swagger)**: http://localhost:8000/docs

## O que foi corrigido em relação à versão anterior
1. **Layout exato do AtendeJá**: Página inicial, Galeria de Exemplos, Admin SaaS e Área de Demo (`1. Vitrine`, `2. WhatsApp IA`, `3. Painel` e modal `Personalizar`) com as fotos reais e identidade visual em `#fafaf9` e `emerald-700`.
2. **Erro `KeyError: 'qualname'` no Alembic**: `alembic.ini` agora inclui as seções completas de logging (`[loggers]`, `[handlers]`, `[formatters]`) e `env.py` trata com segurança.
3. **Erro `ERESOLVE` no `npm install`**: Versões compatíveis de `postcss@^8.4.49`, `autoprefixer@^10.4.20` e `tailwindcss@^3.4.17`.
4. **Erro `Failed to fetch`**: Proxy `/api` configurado no `vite.config.ts` apontando para `http://backend:8000` no Docker + CORS liberado no FastAPI.
