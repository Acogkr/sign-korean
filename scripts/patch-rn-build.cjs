// RN 0.83 ships a Foojay 0.5 resolver incompatible with its Gradle 9 wrapper.
// Upstream fix: https://github.com/reactwg/react-native-releases/issues/1349
const fs=require('node:fs');const path=require('node:path');
const file=path.resolve(__dirname,'../node_modules/@react-native/gradle-plugin/settings.gradle.kts');
if(fs.existsSync(file)){const before=fs.readFileSync(file,'utf8');const after=before.replace('version("0.5.0")','version("1.0.0")');if(before!==after)fs.writeFileSync(file,after)}
