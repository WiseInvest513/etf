#!/usr/bin/env python3
"""Read-only preflight. Never contacts providers, executes cron, or prints secrets."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess

ROOT=Path(__file__).resolve().parents[1]


def audit(root=ROOT, env=None, now=None, check_git=True):
    env=dict(os.environ if env is None else env)
    now=now or datetime.now(timezone.utc)
    blockers=[]; warnings=[]; sources=[]
    def problem(code,message):blockers.append({'code':code,'message':message})
    required=['CRON_SECRET','WISE_AUTH_CLIENT_SECRET']
    required += ['KV_REST_API_URL'] if not env.get('KV3_KV_REST_API_URL') else []
    required += ['KV_REST_API_TOKEN'] if not env.get('KV3_KV_REST_API_TOKEN') else []
    missing=[key for key in required if not env.get(key)]
    if missing:problem('missing_environment','Missing: '+', '.join(missing))
    if env.get('APP_ENV')!='production':problem('production_mode','APP_ENV must be production')
    if env.get('ALLOW_INSECURE_LOCAL_JOBS','0').lower() not in {'0','false',''}:
        problem('insecure_jobs','Disable ALLOW_INSECURE_LOCAL_JOBS in production')
    if env.get('VITE_LOCAL_AUTH_BYPASS','false').lower() not in {'0','false',''}:
        problem('local_auth_flag','VITE_LOCAL_AUTH_BYPASS should be false for release')
    if env.get('WISEETF_LOCAL_QDII_SNAPSHOT'):
        problem('local_snapshot','Remove the local-only QDII file path from production configuration')
    if not (env.get('WISEETF_DEPLOY_HOOK_URL') or env.get('VERCEL_DEPLOY_HOOK_URL')):
        warnings.append('Static SEO refresh hook is absent; the existing rebuild job will report degraded')
    for kind in ['quotes','news','calendar']:
        file=root/'stocks-preview/data'/f'{kind}.json'
        try:
            value=json.loads(file.read_text());stamp=value['fetchedAt']
            fetched=datetime.fromisoformat(stamp.replace('Z','+00:00'))
            if not fetched.tzinfo:raise ValueError('missing timezone')
            age=(now-fetched).total_seconds()
            sources.append({'id':'stock_'+kind,'mode':'manual_snapshot','fetched_at':stamp,'age_hours':round(age/3600,1)})
            if age<0:problem('future_snapshot','Stock '+kind+' snapshot has a future fetch time')
            elif age>86400:problem('stale_stock_'+kind,'Stock '+kind+' is a manual snapshot older than 24 hours; verify or connect its update worker')
        except (OSError,ValueError,KeyError,TypeError):
            problem('missing_stock_'+kind,'Stock '+kind+' snapshot is missing or invalid')
    runtime=[]
    for directory in ['src','api','stocks-preview','catalog','scripts','public/wiseticks','public/crypto','assets']:
        runtime += [file for file in (root/directory).rglob('*') if file.is_file()
                    and '__pycache__' not in file.parts and not file.name.startswith('.') and file.suffix!='.pyc']
    runtime += [root/name for name in ['package.json','package-lock.json','requirements.txt','requirements.constraints.txt','vercel.json','.python-version','.vercelignore']]
    if check_git:
        result=subprocess.run(['git','ls-files','-z'],cwd=root,capture_output=True)
        tracked=set(result.stdout.decode().split('\0'))
        untracked=[str(file.relative_to(root)) for file in runtime if str(file.relative_to(root)) not in tracked]
        if untracked:problem('untracked_runtime',f'{len(untracked)} runtime files are absent from Git; examples: '+', '.join(untracked[:6]))
    warnings += ['Verify the cloud Redis connection, SSO callbacks and actual job outcomes in Preview; local preflight cannot certify cloud configuration',
                 'The local SQLite history and filesystem archive pilot are not durable production storage',
                 'Legacy WeChat favorites clients must send the session_token returned by /api/wx/login as a Bearer token']
    return {'ready':not blockers,'blockers':blockers,'warnings':warnings,'sources':sources,
            'checked_at':now.isoformat(),'cloud_verified':False}


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file',type=Path,help='Explicit configuration file; values never appear in output')
    args=parser.parse_args(argv)
    env=dict(os.environ)
    if args.env_file:
        for line in args.env_file.read_text().splitlines():
            line=line.strip()
            if line and not line.startswith('#') and '=' in line:
                key,value=line.split('=',1);env[key.strip()]=value.strip().strip('"\'')
    report=audit(env=env)
    print(json.dumps(report,ensure_ascii=False,indent=2))
    return 0 if report['ready'] else 1


if __name__=='__main__':
    raise SystemExit(main())
