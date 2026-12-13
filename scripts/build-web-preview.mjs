import { execFileSync } from 'node:child_process';
execFileSync('npm', ['exec', '--workspace', '@sign-korean/business-web', '--', 'vite', 'build', '--mode', 'preview'], {
  env: { ...process.env, VITE_QA_ENABLED: 'true' },
  stdio: 'inherit',
});
