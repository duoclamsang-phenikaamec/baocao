import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({root:fileURLToPath(new URL('.',import.meta.url)),server:{host:'127.0.0.1',port:5173,proxy:{'/api':'http://127.0.0.1:8080','/ws':{target:'ws://127.0.0.1:8080',ws:true}}},build:{outDir:'dist',emptyOutDir:true}});
