# Borsoi Veículos: catálogo de seminovos

Site estático e rápido (HTML pronto para o Google) gerado a partir de `data/veiculos.json`, com painel do lojista em `/admin/`.

## Como funciona
- **Estoque:** `data/veiculos.json` (um objeto por carro). **Loja:** `data/config.json` (WhatsApp, endereço, taxa do simulador).
- **Fotos:** `fotos/<id>/<nome>.webp` (1600 px) e `<nome>-t.webp` (640 px), geradas pelo painel.
- **Build:** `node build.mjs` gera `dist/` com home, página por carro (`/carros/<marca-modelo-versao-ano-id>/`), página por marca, financiamento, `sitemap.xml`, `robots.txt` e `feed-meta.csv` (catálogo de veículos do Meta).
- **Publicação:** cada commit na `main` roda o GitHub Actions e publica no GitHub Pages em ~1 minuto.

## Painel do lojista (`/admin/`)
Entra com um token fine-grained do GitHub (só este repositório, permissão *Contents: Read and write*). Cada salvamento vira um commit: cadastrar, editar ficha, opcionais, preço, status, fotos e excluir.

## Rodar local
```
node build.mjs && npx serve dist
```
