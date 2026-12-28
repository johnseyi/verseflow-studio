import {defineConfig} from 'vite'
export default defineConfig({publicDir:false,resolve:{conditions:['onnxruntime-web-use-extern-wasm','import','module','browser','default']},
 build:{outDir:'web',emptyOutDir:false,target:'chrome120',modulePreload:false,rollupOptions:{input:'ui/meaning.js',preserveEntrySignatures:'strict',output:{format:'es',entryFileNames:'meaning.js',codeSplitting:false}}}})
