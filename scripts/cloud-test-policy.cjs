const { validateRelease } = require('./release-policy.cjs');
const manifest = require('../content/nationwide/manifest.json');
function assertCloudTest(env) {
  const failures = validateRelease({ ...env, SIGN_RELEASE: '1' }, manifest);
  if (env.SIGN_CLOUD_TEST !== '1') failures.push('SIGN_CLOUD_TEST must be 1');
  for (const name of ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_BUSINESS_WEB_URL']) {
    if (env[name] !== 'https://sign.acog.kr') failures.push(name + ' must use the Sign Korean cloud server');
  }
  if (failures.length) throw new Error('Cloud test build blocked: ' + failures.join('; '));
}
module.exports = { assertCloudTest };
if (require.main === module) { assertCloudTest(process.env); console.log('Cloud test policy passed: HTTPS server, QA off. Internal test signing only.'); }
