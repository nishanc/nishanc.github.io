import { defineConfig, type Plugin } from 'vite';
import { render } from './src/render.ts';

/** Puts the content, colours and head tags into index.html, and writes the web manifest. */
function content(): Plugin {
  return {
    name: 'site-content',
    configureServer(server) {
      server.watcher.on('change', file => { if (/src[\\/]content/.test(file)) server.ws.send({ type: 'full-reload' }); });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) { const page = render(); return html.replace('<!--head-->', () => page.head).replace('<!--body-->', () => page.body); },
    },
    generateBundle: { order: 'post', handler(_, bundle) {
      const page = render();
      this.emitFile({ type: 'asset', fileName: 'site.webmanifest', source: JSON.stringify({ name: page.name, short_name: 'Nishan', start_url: '/', display: 'browser', theme_color: page.ground, background_color: page.ground, icons: [192, 512].map(s => ({ src: `/android-chrome-${s}x${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })) }) });
      // small stylesheet: put it in the page so the first paint needs one request, not two
      const css = Object.values(bundle).find(f => f.type === 'asset' && f.fileName.endsWith('.css')), page0 = bundle['index.html'];
      if (css?.type === 'asset' && page0?.type === 'asset') {
        page0.source = String(page0.source).replace(new RegExp(`<link rel="stylesheet"[^>]*${css.fileName}[^>]*>`), () => `<style>${css.source}</style>`);
        delete bundle[css.fileName];
      }
    } },
  };
}

export default defineConfig({
  plugins: [content()],
  build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
});
