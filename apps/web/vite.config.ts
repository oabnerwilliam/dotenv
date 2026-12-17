import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// As bibliotecas pesadas vão em arquivos próprios: nenhum passa do limite do `check-bundle`, e o
// navegador continua com elas guardadas quando só o código do app muda. O `@env/shared` fica de
// fora: os schemas dele têm de nascer depois do `lib/csp` (ver lá).
const LIBRARIES = {
  react: /[\\/]node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
  supabase: /[\\/]node_modules[\\/]@supabase[\\/]/,
  movimento: /[\\/]node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/,
  validacao: /[\\/]node_modules[\\/](zod|re2js)[\\/]/,
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Fonte nunca vira `data:` (há subconjunto de 2 KB): a CSP só aceitará arquivos do app.
    // `undefined` mantém a regra padrão do Vite para os outros arquivos.
    assetsInlineLimit: (filePath) => (filePath.endsWith('.woff2') ? false : undefined),
    rollupOptions: {
      output: {
        manualChunks: (id) =>
          Object.entries(LIBRARIES).find(([, pattern]) => pattern.test(id))?.[0],
      },
    },
  },
});
