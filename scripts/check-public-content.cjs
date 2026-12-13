const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
function checkPublicContent() {
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'content/nationwide/manifest.json'),'utf8'));
 const failures=[];
 for(const source of manifest.sources) {
  for(const relative of ['content/nationwide/'+source.original,'apps/mobile/assets/nationwide/'+source.key+'.jpg','apps/business-web/public/signs/'+source.key+'.jpg']) {
   const file=path.join(root,relative);
   if(!fs.existsSync(file)||crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==source.sha256)failures.push('Photo changed without provenance update: '+relative);
  }
  if(source.commercialUseApproved!==true||!source.license||!source.sourcePage||!source.author)failures.push('Missing photo permission/attribution: '+source.key);
 }
 const photos=fs.readFileSync(path.join(root,'apps/mobile/assets/photos.ts'),'utf8');
 const domain=fs.readFileSync(path.join(root,'packages/domain/index.ts'),'utf8');
 if(photos.includes('./pyeongtaek')||domain.includes('id: "pt-sign-'))failures.push('Retired unlicensed photos are in the active app catalog.');
 const allowed=new Set(manifest.sources.map(s=>s.key+'.jpg'));
 for(const file of fs.readdirSync(path.join(root,'apps/business-web/public/signs')))if(!allowed.has(file))failures.push('Untracked public photo: '+file);
 return failures;
}
module.exports={checkPublicContent};
if(require.main===module){const failures=checkPublicContent();if(failures.length){console.error(failures.join('\n'));process.exit(1);}console.log('Public photo permissions and active catalog passed.');}
