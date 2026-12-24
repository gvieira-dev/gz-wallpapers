# GZ Wallpapers

Biblioteca gratuita de wallpapers para desktop com visual dark, minimalista e premium. O site é 100% estático (HTML, CSS e JavaScript puro), com efeito de neve em Canvas 2D, galeria responsiva com filtros e pesquisa, visualização individual em modal e downloads na resolução original.

O catálogo de imagens é gerado automaticamente a partir das pastas do projeto e atualizado pelo GitHub Actions a cada novo wallpaper enviado ao repositório.

---

<a id="about"></a>
## Sobre o projeto

- **Identidade visual:** tema padrão **GZ Original** com fundo escuro (`#171522`), cartões em roxo profundo (`#252236`), detalhes em lilás (`#9B87F5`) e tipografia moderna (Sora + Manrope). O seletor **Themes** aplica seis paletas completas via CSS Variables: GZ Original, Rose Pine, Nord, Dracula, Midnight e AMOLED.
- **Neve contínua:** partículas desenhadas em Canvas 2D atrás da interface, com tamanhos, velocidades, opacidades e oscilação horizontal variados. A quantidade se adapta ao tamanho da tela, pausa quando a aba fica em segundo plano e respeita `prefers-reduced-motion`. A neve permanece sempre ativa em todos os temas.
- **Sem backend e sem frameworks:** apenas HTML5, CSS3 e JavaScript. O Node.js é usado somente para gerar o catálogo `wallpapers.json`.
- **Caminhos relativos:** funciona tanto localmente quanto publicado em um subdiretório do GitHub Pages (ex.: `https://usuario.github.io/gz-wallpapers/`).

### Funcionalidades

- Header com logo, link para o repositório GitHub e botão **Themes**, que abre um dropdown flutuante com seis temas, cada um identificado pela cor principal, indicador de seleção e preferência salva no `localStorage` (aplicada antes da renderização para evitar mudanças bruscas de aparência).
- Hero com título, subtítulo, barra de pesquisa e resumo dinâmico da coleção.
- Exatamente três categorias: **Anime**, **Minimalist** e **Nature**, com filtros horizontais (All, Anime, Minimalist, Nature).
- Galeria responsiva com cards exibindo nome, categoria, resolução, formato e botão de download.
- Lazy loading nativo nas imagens da galeria (`loading="lazy"` + `decoding="async"`).
- Pesquisa dinâmica por nome (ignora maiúsculas/minúsculas e acentos), compatível com os filtros, com botão de limpar e mensagem amigável quando nada é encontrado.
- Modal de visualização individual com imagem ampliada, metadados, download e fechamento por botão, clique fora ou tecla `Esc`.
- Download do arquivo original com o nome preservado e feedback visual no botão.
- Estados de carregamento (skeleton), catálogo vazio, nenhum resultado e erro de carregamento.
- Acessibilidade: HTML semântico, foco visível, rótulos ARIA, navegação por teclado (`/` foca a busca; setas, Home, End e `Esc` no seletor de temas; `Tab`/`Esc` no modal) e suporte a movimento reduzido.

---

## Estrutura do projeto

```text
gz-wallpapers/
├── .github/
│   └── workflows/
│       └── deploy.yml          # Gera o catálogo e publica no GitHub Pages
├── assets/
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── app.js
├── scripts/
│   ├── generate-catalog.js     # Gera wallpapers.json sem dependências externas
│   └── serve.js                # Servidor local para testar o site (npm start)
├── wallpapers/
│   ├── anime/                  # anime-01.png, anime-02.png, ...
│   ├── minimalist/             # min-01.png, ..., min-08.jpg
│   └── nature/                 # nat-01.jpg, nat-02.png, ...
├── .gitignore
├── .nojekyll
├── index.html
├── package.json
├── wallpapers.json             # Catálogo gerado automaticamente
└── README.md
```

---

## Como adicionar novos wallpapers

1. Coloque o arquivo em uma das três pastas — a pasta define a categoria:

   | Pasta                  | Categoria  | Prefixo recomendado |
   | ---------------------- | ---------- | ------------------- |
   | `wallpapers/anime/`      | Anime      | `anime-01`          |
   | `wallpapers/minimalist/` | Minimalist | `min-01`            |
   | `wallpapers/nature/`     | Nature     | `nat-01`            |

2. Formatos aceitos: **JPG, JPEG, PNG e WEBP**. Qualquer outro arquivo é ignorado pelo gerador.
3. Use letras minúsculas, sem espaços e com numeração sequencial. Exemplos:
   - `wallpapers/anime/anime-33.webp`
   - `wallpapers/minimalist/min-09.png`
   - `wallpapers/nature/nat-13.jpg`
4. A extensão original é preservada. O nome exibido no site é o nome do arquivo sem a extensão (ex.: `anime-33` → **Anime 33**).
5. Gere o catálogo localmente (opcional) ou apenas envie a imagem para o GitHub.

### Padrão de nomenclatura

- Anime: `anime-01`, `anime-02`, `anime-03`, ...
- Minimalist: `min-01`, `min-02`, `min-03`, ...
- Nature: `nat-01`, `nat-02`, `nat-03`, ...

> O prefixo é apenas uma convenção de organização — o script identifica a categoria pela **pasta**, não pelo nome do arquivo. Não crie outras pastas/categorias.

---

## Como gerar o catálogo

Requisito: **Node.js 18 ou superior** (o script usa apenas módulos nativos; não é necessário `npm install`).

```bash
npm run catalog
# ou
node scripts/generate-catalog.js
```

O script `scripts/generate-catalog.js`:

- Percorre somente `wallpapers/anime`, `wallpapers/minimalist` e `wallpapers/nature`.
- Lê a resolução real de cada imagem diretamente dos cabeçalhos PNG, JPEG e WEBP.
- Ignora arquivos que não sejam imagens suportadas e evita entradas duplicadas.
- Gera `wallpapers.json` com: nome, caminho, categoria, formato, largura, altura e resolução.
- Ordena o catálogo de forma determinística e só grava o arquivo quando o conteúdo muda — evitando commits desnecessários.

Exemplo de item do `wallpapers.json`:

```json
{
  "name": "anime-01",
  "path": "wallpapers/anime/anime-01.png",
  "category": "anime",
  "format": "PNG",
  "width": 1920,
  "height": 1080,
  "resolution": "1920 × 1080"
}
```

O `assets/js/app.js` consome esse JSON para montar a galeria automaticamente. Nenhuma imagem precisa ser cadastrada manualmente no JavaScript.

### Testar localmente

Por causa do `fetch` do `wallpapers.json`, sirva o projeto por HTTP (não abra via `file://`):

```bash
npm start
# servidor local em http://localhost:3000 (sem dependências)
```

Para usar outra porta: `node scripts/serve.js 8080` (ou defina a variável de ambiente `PORT`).
Alternativas: `python -m http.server 8080` ou `npx serve .`.

---

## Publicação no GitHub Pages e automação

O workflow `.github/workflows/deploy.yml` é executado em pushes para a branch `main` que alterem imagens, scripts, assets, `index.html`, `package.json` ou o próprio workflow (também pode ser disparado manualmente em **Actions → Run workflow**).

Fluxo automático:

1. Você adiciona uma imagem em `wallpapers/anime`, `wallpapers/minimalist` ou `wallpapers/nature`.
2. Envia as alterações para o GitHub na branch `main`.
3. O GitHub Actions executa `node scripts/generate-catalog.js`.
4. Se o `wallpapers.json` mudou, o workflow faz commit do catálogo atualizado com `[skip ci]` (sem loop de execuções).
5. O site (incluindo o catálogo atualizado) é publicado no GitHub Pages.

Passos para configurar o repositório pela primeira vez:

```bash
git init -b main
git add .
git commit -m "feat: GZ Wallpapers"
git remote add origin https://github.com/SEU-USUARIO/gz-wallpapers.git
git push -u origin main
```

Depois, no GitHub:

1. Abra **Settings → Pages**.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**.
3. Faça um novo push (ou rode o workflow manualmente) e aguarde a conclusão do job **Update catalog & Deploy Pages**.
4. O site ficará disponível em `https://SEU-USUARIO.github.io/gz-wallpapers/`.

> **Repositório diferente?** O link do GitHub é definido em `CONFIG.repoUrl` no início de `assets/js/app.js` (e também nos links de fallback do `index.html`). Ajuste também `CONFIG.repoBranch` se a branch principal não for `main`.

### Permissões do workflow

O workflow já declara as permissões necessárias:

- `contents: write` — para commitar o `wallpapers.json` atualizado.
- `pages: write` e `id-token: write` — para publicar no GitHub Pages.

Se a branch `main` estiver protegida contra pushes diretos, habilite a exceção para o GitHub Actions ou remova a etapa de commit automático e gere o catálogo localmente antes do push.

---

<a id="contributing"></a>
## Contribuindo

1. Faça um fork do repositório.
2. Crie uma branch: `git checkout -b feat/novo-wallpaper`.
3. Adicione suas imagens em uma das três pastas seguindo o padrão de nomenclatura.
4. Rode `npm run catalog` para atualizar o `wallpapers.json`.
5. Faça commit das imagens e do catálogo e abra um Pull Request.

Contribuições são bem-vindas — mantenha o estilo visual, o foco em desempenho e apenas as três categorias existentes.

---

GZ Wallpapers — *Free wallpapers for everyone.*
