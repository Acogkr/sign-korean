import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('..',import.meta.url));process.chdir(here);
const config=JSON.parse(readFileSync('wrangler.production.local.json','utf8')),errors=[];
if(config.containers||config.durable_objects)errors.push('Paid container bindings must not be present.');
if(config.main!=='src/index.ts'||config.vars.SIGN_MODE!=='production')errors.push('Use the production entry point.');
if(!/^[0-9a-f-]{36}$/.test(config.d1_databases?.[0]?.database_id??''))errors.push('Create the D1 database and configure its ID.');
if(!config.r2_buckets?.[0]?.bucket_name)errors.push('Configure the private media bucket.');
if(Object.keys(config.vars).some(k=>/QA/.test(k)))errors.push('QA settings must not be deployed.');
if(!existsSync('build-manifest.json')||JSON.parse(readFileSync('build-manifest.json','utf8')).runtime!=='workers')errors.push('Run npm run build first.');
try{execFileSync('node',['../../scripts/check-public-content.cjs'],{stdio:'pipe'});}catch{errors.push('Public photo provenance check failed.');}
if(errors.length){console.error('Deployment blocked:\n'+errors.map(s=>'- '+s).join('\n'));process.exit(1);}
if(!config.vars.SIGN_GOOGLE_CLIENT_IDS)console.warn('Google OAuth is not configured. Sign-in will remain disabled; this is NOT a public launch.');
console.log('Workers configuration passed. Verify D1 migrations, private R2 and real OAuth after deployment.');
