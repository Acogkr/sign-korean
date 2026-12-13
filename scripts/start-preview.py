#!/usr/bin/env python3
"""Run the local Workers/D1/R2 preview. Old H2 data is left untouched."""
from pathlib import Path
import json, os, re, secrets, socket, subprocess
ROOT=Path(__file__).resolve().parents[1]
CF=ROOT/'infra/cloudflare'
DATA=ROOT/'work/workers-preview'
def main():
    if not (ROOT/'apps/business-web/dist/index.html').is_file():
        raise SystemExit('Build first: npm run build:web:preview')
    with socket.socket() as probe:
        if probe.connect_ex(('127.0.0.1',8812))==0: raise SystemExit('Port 8812 is in use. Reuse the existing Workers preview.')
    DATA.mkdir(parents=True,exist_ok=True)
    key=DATA/'qa-key'
    if not key.exists(): key.write_text(secrets.token_urlsafe(36))
    key.chmod(0o600)
    local_vars=CF/'.dev.vars'
    existing=local_vars.read_text() if local_vars.exists() else ''
    existing=re.sub(r'^SIGN_QA_KEY=.*\n?', '', existing, flags=re.M)
    local_vars.write_text(existing.rstrip()+'\nSIGN_QA_KEY='+json.dumps(key.read_text().strip())+'\n')
    local_vars.chmod(0o600)
    env=dict(os.environ)
    subprocess.run(['npm','run','db:local'],cwd=CF,env=env,check=True)
    print('Workers preview: http://localhost:8812',flush=True)
    print('Private local QA key file: '+str(key),flush=True)
    print('Android USB: adb reverse tcp:8812 tcp:8812',flush=True)
    child=subprocess.Popen(['npm','run','dev'],cwd=CF,env=env)
    try: child.wait()
    except KeyboardInterrupt:
        child.terminate()
        try:child.wait(timeout=10)
        except subprocess.TimeoutExpired:child.kill()
if __name__=='__main__':main()
