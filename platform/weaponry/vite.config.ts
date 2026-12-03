// 武器库构建配置：同时产出 ESM、CJS 与 UMD，入口与前端应用完全隔离
export default {
  build: {
    target: 'es2020',
    minify: false,
    sourcemap: true,
    outDir: 'dist',
    emptyOutDir: true,
    lib: {
      entry: 'src/index.ts',
      name: 'CTFWeaponry',
      formats: ['es', 'cjs', 'umd'],
      fileName: (format: string) =>
        format === 'es' ? 'index.mjs' : format === 'cjs' ? 'index.cjs' : 'ctf-weaponry.umd.js',
    },
    rollupOptions: {
      output: {
        exports: 'named',
      },
    },
  },
}
