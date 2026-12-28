import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
// The studio is bundled. The speech, matching and slide modules in web/ stay separate files,
// because the OBS output page and the tests load the very same ones.
const shared=/[\\/]web[\\/](\w+)\.js$/
export default defineConfig({
 plugins:[react(),tailwindcss()],
 publicDir:false,
 build:{
   outDir:'web',emptyOutDir:false,target:'chrome120',cssCodeSplit:false,modulePreload:false,
   rollupOptions:{
     input:'ui/main.jsx',preserveEntrySignatures:'strict',
     external:id=>shared.test(id),
     output:{format:'es',entryFileNames:'studio.js',assetFileNames:'studio[extname]',codeSplitting:false,paths:id=>{const m=id.match(shared);return m?'./'+m[1]+'.js':id}}
   }
 }
})
