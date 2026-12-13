import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const directory = new URL('../releases/cloud-test/', import.meta.url);
const bytes = readFileSync(new URL('sign-korean-cloud-arm64.apk', directory));
const config = JSON.parse(readFileSync(new URL('../config/cloud-test.json', import.meta.url), 'utf8'));
const manifest = {
  version: config.version + '-cloud', versionCode: config.versionCode, builtAt: new Date().toISOString(),
  androidApplicationId: config.androidApplicationId, architecture: 'arm64-v8a',
  api: 'https://sign.acog.kr/api/v1', businessWeb: 'https://sign.acog.kr',
  qaEnabled: false, localPreview: false, requiresMac: false,
  signing: 'Existing internal-test key; not a Play Store release',
  file: 'sign-korean-cloud-arm64.apk', bytes: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
};
writeFileSync(new URL('manifest.json', directory), JSON.stringify(manifest, null, 2) + '\n');
