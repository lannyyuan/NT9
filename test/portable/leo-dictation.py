import os, subprocess as sp, sys, tempfile, json, pathlib, shutil, time
from pathlib import Path
import yaml
stage=Path(__file__).resolve().parents[2]
tool=stage/'bin/nt9-dictation'
with tempfile.TemporaryDirectory() as tmp:
    base=Path(tmp)
    fake=base/'fake-voice'
    shutil.copy('/usr/bin/sleep',fake)
    env={**os.environ,'XDG_CONFIG_HOME':tmp,'DISPLAY':':nt9-test','XAUTHORITY':str(base/'testauth')}
    (base/'ana').mkdir()
    file=base/'ana/host.yaml'
    def conf(**overrides):
        cfg={'name':'fixture','executable':str(fake),'args':['0.9'],'audio_binary':'alternate','autostart':True,'restart_on_exit':True,**overrides}
        file.write_text(yaml.safe_dump({'dictation_app':cfg}))
    def run(*args,rc=0):
        r=sp.run([tool,*args],env=env,capture_output=True,text=True,timeout=3)
        assert r.returncode==rc,(args,r.returncode,r.stdout,r.stderr)
        return r.stdout
    conf()
    assert run('config').strip()=='alternate'
    assert json.loads(run('status',rc=1))['state']=='absent'
    watch=sp.Popen([tool,'watch',str(os.getpid())],env=env,stdout=sp.PIPE,text=True)
    assert 'launched' in watch.stdout.readline()
    pid=json.loads(run('status'))['pid']
    assert pid and pid!=os.getpid()
    assert 'adopted' in run('watch',str(os.getpid()),rc=1)
    assert watch.wait(timeout=2)==1
    assert json.loads(run('status',rc=1))['state']=='absent'
    print('PASS launch, status, adopt, process exit and restart request')
    conf(autostart=False)
    assert 'disabled' in run('watch',str(os.getpid()))
    conf(audio_binary='bad value')
    run('config',rc=2)
    conf(args='not a list')
    run('config',rc=2)
    print('PASS autostart opt-out, invalid configuration and inert arguments')
    conf()
    alone=sp.Popen([fake,'0.45'],env={**env,'DISPLAY':':other'})
    assert json.loads(run('status',rc=1))['state']=='stale'
    assert 'previous session' in run('watch',str(os.getpid()),rc=1)
    assert alone.wait(timeout=2)==0
    print('PASS stale session refused without starting another copy')
    text=(stage/'bin/leo-mic').read_text()
    env2={'os':os,'json':json,'pa':lambda *args:json.dumps([{'properties':{'application.process.binary':b},'corked':c} for b,c in [('alternate',False),('typeless',False),('alternate',True)]])}
    exec(text[text.index('capture_binary='):text.index('def route():')],env2)
    env2['capture_binary']='alternate'
    result=env2['capture']()
    assert len(result)==1 and result[0]['properties']['application.process.binary']=='alternate'
    print('PASS only configured non-corked stream selected')
