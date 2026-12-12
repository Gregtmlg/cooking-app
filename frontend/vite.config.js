import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// --- Dev seulement : images de recettes (T4d J4a) ------------------------------------------
// En prod, Nginx sert /media/recipes/ directement depuis le disque (cf. nginx.conf).
// En dev, il n'y a pas de Nginx : ce petit relais lit les fichiers que le backend écrit dans
// backend/data/media/recipes/, avec la MÊME règle d'adresse que Nginx (jeton de 22 caractères,
// .webp ou .thumb.webp) ; tout le reste sous /media/ → 404 (photos de profil comprises).
// Rien de propre au dev n'entre ainsi dans le code de l'API. `apply: 'serve'` : absent du build.
const RECIPE_MEDIA_DIR = fileURLToPath(new URL('../backend/data/media/recipes/', import.meta.url))
const RECIPE_MEDIA_URL = /^\/media\/recipes\/([A-Za-z0-9_-]{22}(?:\.thumb)?\.webp)$/

function devRecipeMedia() {
  return {
    name: 'cooking-dev-recipe-media',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url.split('?')[0]
        if (!url.startsWith('/media/')) return next()
        const match = RECIPE_MEDIA_URL.exec(url)
        const file = match && path.join(RECIPE_MEDIA_DIR, match[1])
        if (!file || !fs.existsSync(file)) {
          res.statusCode = 404
          res.end('Not found')
          return
        }
        res.setHeader('Content-Type', 'image/webp')
        res.setHeader('Cache-Control', 'no-cache')
        fs.createReadStream(file).pipe(res)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devRecipeMedia()],
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
  // --- Tests (Vitest, T6a) -----------------------------------------------------------------
  // Vitest lit CE fichier : les tests passent par les mêmes transformations que le build
  // (JSX, CSS Modules). Le bloc `test` est ignoré par `vite build` et `vite dev`.
  test: {
    environment: 'jsdom', // navigateur simulé : DOM, événements, sessionStorage…
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    // Fuseau fixé : un test de date doit donner le même résultat sur ton PC et en CI (UTC).
    env: { TZ: 'Europe/Paris' },
    // Chaque test repart propre : espions (vi.spyOn) et globales remplacées sont restaurés.
    restoreMocks: true,
    unstubGlobals: true,
    // Couverture MESURÉE, jamais bloquante (décision V4) : `npm run coverage`, rapport dans
    // coverage/ (index.html). Aucun seuil.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/test/**', 'src/main.jsx', 'src/components/KitchenSketch.jsx'],
      reporter: ['text', 'html'],
    },
  },
})
