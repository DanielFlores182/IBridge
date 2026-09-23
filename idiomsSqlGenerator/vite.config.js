import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    sourcemap: false, //Evita la extracción de tu código JavaScript
    outDir: 'dist',   //Carpeta de salida del frontend
  },
})
