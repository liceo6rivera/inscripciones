import {cpSync} from 'node:fs';
cpSync('public/assets','dist/assets',{recursive:true});
