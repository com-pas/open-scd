import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

export default defineConfig({
  base: process.env.PUBLIC_URL ? `/${process.env.PUBLIC_URL}/` : '/',
  plugins: [
    viteStaticCopy({
      targets: [
        // `/*` copies each plugin directory. A `**` glob would flatten the files.
        { src: '../external-plugins/*', dest: 'external-plugins' },
        // Copy the markdown files for the help menu
        { src: '../openscd/md/*', dest: 'md' },
        { src: 'sw.js', dest: '.' },
      ],
    }),
  ],
  server: {
    port: 8080,
  },
  preview: {
    port: 8080,
  },
});
