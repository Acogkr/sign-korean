import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../releases/presentation/',import.meta.url));
const productionConfig=JSON.parse(readFileSync(new URL('../infra/cloudflare/wrangler.json',import.meta.url),'utf8'));
const productionLoginConfigured=Boolean(productionConfig.vars?.SIGN_GOOGLE_CLIENT_IDS?.trim());
function walk(dir){return readdirSync(path.join(root,dir)).flatMap(name=>{const file=path.join(dir,name);return statSync(path.join(root,file)).isDirectory()?walk(file):[file];});}
const files=['sign-korean-preview-arm64.apk',...walk('web')].sort().map(file=>{const bytes=readFileSync(path.join(root,file));return {file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};});
writeFileSync(path.join(root,'manifest.json'),JSON.stringify({version:'0.4.0-preview',backendVersion:'0.5.0',runtime:'cloudflare-workers',buildDate:new Date().toISOString(),androidApplicationId:'dev.signkorean.mobile.preview',architecture:'arm64-v8a',api:'http://127.0.0.1:8812/api/v1',productionApi:'https://sign.acog.kr/api/v1',productionLoginConfigured,productionLoginStatusSource:'infra/cloudflare/wrangler.json (build-time configuration)',files},null,2)+'\n');
