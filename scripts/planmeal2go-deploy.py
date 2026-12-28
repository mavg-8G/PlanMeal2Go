#!/usr/bin/python3
"""Privileged entry point installed by the administrator, not from a release."""
import fcntl
import os
from pathlib import Path, PurePosixPath
import subprocess
import sys
import tarfile
import tempfile

BASE = Path('/opt/docker/PlanMeal2Go')
RELEASES = BASE / 'releases'
COMPOSE = '/etc/planmeal2go/compose.yaml'
MAX_BYTES = 100 * 1024 * 1024
MAX_FILES = 10000


def unpack(stream, destination):
    total = 0
    count = 0
    seen = set()
    with tarfile.open(fileobj=stream, mode='r|') as archive:
        for member in archive:
            count += 1
            path = PurePosixPath(member.name)
            if (count > MAX_FILES or path.is_absolute() or not path.parts
                    or any(p in ('.', '..') for p in path.parts)
                    or member.name in seen or not (member.isdir() or member.isfile())):
                raise ValueError('Invalid archive member')
            seen.add(member.name)
            total += member.size
            if member.size < 0 or total > MAX_BYTES:
                raise ValueError('Archive is too large')
            target = destination.joinpath(*path.parts)
            if member.isdir():
                target.mkdir(mode=0o755, parents=True, exist_ok=True)
                continue
            target.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
            source = archive.extractfile(member)
            if source is None:
                raise ValueError('Missing archive content')
            with target.open('xb') as output:
                remaining = member.size
                while remaining:
                    chunk = source.read(min(remaining, 1024 * 1024))
                    if not chunk:
                        raise ValueError('Truncated archive')
                    output.write(chunk)
                    remaining -= len(chunk)


def main():
    if os.geteuid() != 0 or len(sys.argv) != 1:
        raise SystemExit('Run as root without arguments')
    os.umask(0o077)
    RELEASES.mkdir(mode=0o700, exist_ok=True)
    lock_dir = Path('/run/planmeal2go')
    lock_dir.mkdir(mode=0o700, exist_ok=True)
    with open(lock_dir / 'deploy.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        release = Path(tempfile.mkdtemp(prefix='release-', dir=RELEASES))
        unpack(sys.stdin.buffer, release)
        for required in ('Dockerfile', 'package.json', 'package-lock.json'):
            if not (release / required).is_file():
                raise ValueError('Incomplete release')
        env = {'PATH': '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
               'HOME': '/root', 'PLANMEAL_RELEASE': str(release)}
        base = ['/usr/bin/docker', 'compose', '--project-name', 'planmeal2go',
                '--project-directory', str(BASE), '--env-file', str(BASE / '.env'),
                '-f', COMPOSE]
        for args in (['config', '--quiet'], ['build', 'app'],
                     ['up', '-d', '--wait', '--wait-timeout', '240', 'db'],
                     ['run', '--rm', '--no-deps', 'db-init'],
                     ['up', '-d', '--no-deps', '--wait', '--wait-timeout', '120', 'app'],
                     ['ps', 'app', 'db']):
            subprocess.run(base + args, env=env, check=True, stdin=subprocess.DEVNULL)


if __name__ == '__main__':
    main()
