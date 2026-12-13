// Local backport for GHSA-gcqx-w48m-w2h4 until upstream publishes a fixed release.
// Keep the package version intact: npm audit still reports upstream exposure.
const fs=require('node:fs');const path=require('node:path');
const base=path.dirname(require.resolve('deepmerge/package.json'));
for(const name of ['index.js','dist/cjs.js','dist/umd.js']) {
 const file=path.join(base,name);if(!fs.existsSync(file))continue;
 let source=fs.readFileSync(file,'utf8');if(source.includes('SIGN_KOREAN_PROTOTYPE_GUARD'))continue;
 const signature='function propertyIsUnsafe(target, key) {';
 if(!source.includes(signature))throw Error('Review deepmerge security patch after dependency changes: '+name);
 source=source.replace(signature,signature+'\n\t// SIGN_KOREAN_PROTOTYPE_GUARD\n\tif (key === "__proto__" || key === "constructor" || key === "prototype") return true;');
 const target='getKeys(target).forEach(function(key) {';
 if(!source.includes(target))throw Error('deepmerge target copy signature changed');
 source=source.replace(target,target+'\n\t\t\tif (propertyIsUnsafe(target, key)) return;');
 fs.writeFileSync(file,source);
}
