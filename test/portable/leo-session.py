import subprocess as sp,sys,signal,time,os
from pathlib import Path
w=Path(__file__).resolve().parents[2]/'bin'
for evt in ('logout','stop'):
    desk=sp.Popen(['/usr/bin/sleep','8'])
    main=sp.Popen([sys.executable,'-I',w/'leo-session',str(desk.pid),'/usr/bin/sleep','8'])
    try:
        for _ in range(100):
            if Path('/proc/%d/comm'%main.pid).read_text().strip()=='sleep':break
            time.sleep(.01)
        ids=Path('/proc/%d/task/%d/children'%(main.pid,main.pid)).read_text().split()
        assert len(ids)==1 and main.poll() is None and desk.poll() is None
        if evt=='logout':
            desk.terminate()
            desk.wait(timeout=1)
            assert main.wait(timeout=1)==-signal.SIGTERM
        else:
            main.terminate()
            assert main.wait(timeout=1)==-signal.SIGTERM
            assert desk.poll() is None
        for _ in range(50):
            if not Path('/proc/'+ids[0]).exists():break
            time.sleep(.01)
        assert not Path('/proc/'+ids[0]).exists()
        print('PASS',evt,'watcher exits')
    finally:
        for p in (desk,main):
            if p.poll() is None:p.terminate()
            p.wait(timeout=1)
