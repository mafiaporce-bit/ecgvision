"""CPST on GitHub: shares the tests of ci/cpst.json over many computers.  run <part> <parts>  |  report <folder>"""
import json, os, pathlib, shutil, subprocess, sys, threading, time
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'cpst-out'; CFG = json.loads((ROOT / 'ci/cpst.json').read_text()); TESTS = CFG['tests']; SUDO = ['sudo'] if os.geteuid() else []
NET = 'ip link set lo up; ip link add tst0 type dummy; ip addr add 10.9.9.2/24 dev tst0; ip link set tst0 up; ip route add default via 10.9.9.1; '

def shares(n):
    bins = [[0, []] for _ in range(n)]
    for t in sorted(TESTS, key=lambda t: (-t.get('sec', 60), t['name'])): b = min(bins, key=lambda b: b[0]); b[0] += t.get('sec', 60) + 5; b[1].append(t)
    return [b[1] for b in bins]

def one(t, folder, log):
    cmd = ['bash', '-c', f'cd {folder}; {t["cmd"]}']
    if CFG.get('closed'):   # no internet at all, and each test has its own ports
        keep = [f'{k}={os.environ[k]}' for k in ('PATH', 'HOME', 'TZ', 'PLAYWRIGHT_BROWSERS_PATH') if k in os.environ]; cmd = SUDO + ['env', *keep, 'unshare', '-n', 'bash', '-c', NET + cmd[2]]
    at = time.time()
    with open(log, 'w') as f:
        try: r = subprocess.run(cmd, stdout=f, stderr=subprocess.STDOUT, timeout=1200).returncode
        except subprocess.TimeoutExpired: r = 124
    return r, round(time.time() - at)

def run(part, parts):
    OUT.mkdir(exist_ok=True); todo = shares(parts)[part - 1]; lock = threading.Lock(); done = []
    def work(n):
        while True:
            with lock:
                if not todo: return
                t = todo.pop(0)
            for go in (1, 2):   # a test that fails is tried once more, and the report says so
                d = pathlib.Path(f'/tmp/cp{n}'); subprocess.run(SUDO + ['rm', '-rf', str(d)]); shutil.copytree(ROOT, d, ignore=shutil.ignore_patterns('.git', 'cpst-out'), symlinks=True)
                log = OUT / f'{t["name"]}-{go}.txt'; r, s = one(t, d, log); x = log.read_text(errors='replace').strip().splitlines(); print(f'{"FAIL" if r else "ok  "} {t["name"]} try {go} {s}s | {(x or [""])[-1][:200]}', flush=True)
                if not r: break
                print('\n'.join('     | ' + l[:300] for l in x[-25:]), flush=True)
            with lock: done.append(dict(t=t['name'], ok=not r, tries=go, s=s, last=(x or [''])[-1][:300]))
    ts = [threading.Thread(target=work, args=(i,)) for i in range(CFG.get('workers', 2))]; [t.start() for t in ts]; [t.join() for t in ts]
    (OUT / f'part-{part}.json').write_text(json.dumps(done))

def report(folder):
    rows = [r for f in pathlib.Path(folder).rglob('part-*.json') for r in json.loads(f.read_text())]; miss = sorted({t['name'] for t in TESTS} - {r['t'] for r in rows}); bad = [r for r in rows if not r['ok']]; good = not bad and not miss
    out = [f'# {"CPST passed" if good else "CPST: not passed yet"}', f'{len(rows) - len(bad)} of {len(TESTS)} tests passed.'] + [f'- FAILED **{r["t"]}**: {r["last"][:240]}' for r in bad] + [f'- DID NOT RUN **{t}**' for t in miss] + [f'- second try: {r["t"]}' for r in rows if r['ok'] and r['tries'] > 1] + ['', 'Slowest:'] + [f'- {r["t"]}: {r["s"]} s' for r in sorted(rows, key=lambda r: -r['s'])[:8]]
    x = '\n'.join(out); print(x)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(x + '\n')
    sys.exit(0 if good else 1)

run(int(sys.argv[2]), int(sys.argv[3])) if sys.argv[1] == 'run' else report(sys.argv[2])
