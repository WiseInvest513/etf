#!/usr/bin/env python3
"""Export a clean source candidate and SHA-256 manifest. No Git/cloud mutations."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIRECTORIES = ('src','api','catalog','scripts','public','stocks-preview','assets','docs','tests','.github','skills','prototypes','data/hold')
FILES = ('package.json','package-lock.json','requirements.txt','requirements.constraints.txt',
         'vercel.json','vite.config.js','eslint.config.js','index.html','.env.example','.env.production',
         '.gitignore','.vercelignore','.nvmrc','.python-version','README.md','AGENTS.md')
SKIP = {'__pycache__','node_modules','.DS_Store','.spa-template.html'}
# Match .vercelignore in both the portable candidate and the Git preflight.
IMAGE_SOURCE_DIRS = ('assets/source-images/', 'assets/fed-july-2026-illustrations/',
                     'skills/wiseticks-ui/references/')


def prepare(destination, root=ROOT):
    destination = Path(destination).resolve()
    if destination == root or root in destination.parents:
        raise ValueError('Export outside the shared checkout')
    if destination.exists() and any(destination.iterdir()):
        raise ValueError('Destination must be empty; previous candidates are never overwritten')
    candidates = [root/name for name in FILES if (root/name).is_file()]
    for directory in DIRECTORIES:
        candidates += sorted(file for file in (root/directory).rglob('*') if file.is_file())
    selected = []
    private_values=[]
    private_env=root/'.env.local'
    if private_env.is_file():
        for line in private_env.read_text().splitlines():
            if not line.strip() or line.lstrip().startswith('#') or '=' not in line:continue
            key,value=line.split('=',1);value=value.strip().strip('"\'')
            if len(value)>=12 and any(word in key.upper() for word in ('SECRET','TOKEN','PASSWORD','PRIVATE_KEY')):
                private_values.append(value.encode())
    for file in candidates:
        relative = file.relative_to(root)
        if relative.as_posix().startswith(IMAGE_SOURCE_DIRS):
            continue
        if file.is_symlink() or any(part in SKIP for part in relative.parts):
            continue
        if file.suffix in {'.pyc','.log','.db','.sqlite','.xlsx'} or file.name.endswith(('.local','.json.lock')):
            continue
        if file.name.startswith('.env') and str(relative) not in {'.env.example','.env.production'}:
            continue
        if private_values and any(value in file.read_bytes() for value in private_values):
            raise ValueError('A selected file contains a local secret: '+str(relative))
        selected.append((file,relative))
    public_env = root/'.env.production'
    if public_env.exists():
        for line in public_env.read_text().splitlines():
            if not line.strip() or line.lstrip().startswith('#') or '=' not in line:
                continue
            key = line.split('=',1)[0].strip()
            if not key.startswith('VITE_') or any(word in key.upper() for word in ('SECRET','TOKEN','PASSWORD','PRIVATE','KEY')):
                raise ValueError('Production env file contains a non-public setting; move it to cloud secrets')
    destination.mkdir(parents=True,exist_ok=True)
    source = destination/'source';manifest=[]
    for file,relative in selected:
        target=source/relative;target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(file,target)
        data=target.read_bytes()
        manifest.append({'path':str(relative),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
    report={'created_at':datetime.now(timezone.utc).isoformat(),'files':manifest,
            'excludes':['credentials','Git metadata','local SQLite/Excel history','node_modules','research video/slides/output',*IMAGE_SOURCE_DIRS],
            'deployment_performed':False}
    (destination/'source-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    archive=destination/'wiseticks-source.zip'
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as output:
        for row in manifest:output.write(source/row['path'],'wiseticks/'+row['path'])
    (destination/'SHA256SUMS').write_text(hashlib.sha256(archive.read_bytes()).hexdigest()+'  '+archive.name+'\n')
    return {'destination':str(destination),'files':len(manifest),'archive_bytes':archive.stat().st_size,'deployment_performed':False}


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',required=True,type=Path)
    args=parser.parse_args(argv)
    # Keep stdout machine-readable and do not create a partial export on failure.
    try:
        check = subprocess.run(['node', 'scripts/check-images.mjs'], cwd=ROOT, stdout=sys.stderr)
    except FileNotFoundError:
        parser.error('Node.js is required to check images before export')
    if check.returncode:
        return check.returncode
    print(json.dumps(prepare(args.output),ensure_ascii=False,indent=2))
    return 0


if __name__=='__main__':raise SystemExit(main())
