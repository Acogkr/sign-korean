import sharp from 'sharp';
const [source,target]=process.argv.slice(2);
if(!source||!target)throw new Error('Usage: prepare-fixture.mjs SOURCE TARGET');
await sharp(source).rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:80}).toFile(target);
