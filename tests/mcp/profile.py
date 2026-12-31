"""mcp --user-data-dir: a login outlives the process, the other limits stay. Run with a timeout."""
import http.server, json, os, select, stat, subprocess, sys, tempfile, threading
from pathlib import Path
BIN=str(Path(sys.argv[1]).resolve())
SECRET='Fixture-pass-71'
SPLIT='Fixture=pass-72'

class Site(http.server.BaseHTTPRequestHandler):
    def log_message(self,*_): pass
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type','text/html')
        if self.path=='/login':
            self.send_header('Set-Cookie','kept=1; Max-Age=86400; Path=/; HttpOnly')
            self.send_header('Set-Cookie','brief=1; Path=/')
        self.end_headers()
        body='<p>cookies: '+' '.join(sorted((self.headers.get('Cookie') or 'none').split('; ')))+'</p><p id=s></p>'
        if self.path=='/login': body+='<script>localStorage.token="t1"</script>'
        if self.path=='/form': body+='<input type=password oninput="localStorage.typed=value;for(const c of [`typed=${value}`,`${value}=1`,value,`inpath=1; Path=/${value}`])document.cookie=c+`; Max-Age=86400`">'
        body+='<script>s.textContent="storage: "+Object.keys(localStorage).sort().join()+"."</script>'
        self.wfile.write(body.encode())
site=http.server.ThreadingHTTPServer(('127.0.0.1',0),Site)
threading.Thread(target=site.serve_forever,daemon=True).start()
ROOT=f'http://127.0.0.1:{site.server_port}'

class Mcp:
    def __init__(self,*args,local=True):
        flags=['--allow-private-networks'] if local else []
        self.p=subprocess.Popen([BIN,'mcp',*flags,*args],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,bufsize=0,env=dict(os.environ,FIXTURE_PASS=SECRET,FIXTURE_SPLIT=SPLIT))
        self.id=0
    def __enter__(self):
        self.rpc('initialize',protocolVersion='2025-11-25',capabilities={},clientInfo={'name':'profile','version':'1'})
        return self
    def __exit__(self,kind,*_):
        self.p.stdin.close()
        try: code=self.p.wait(timeout=6)
        finally:
            if self.p.poll() is None: self.p.kill(); self.p.wait()
        if not kind: assert code==0 and not self.p.stderr.read()
    def rpc(self,method,**params):
        self.id+=1
        self.p.stdin.write(json.dumps(dict(jsonrpc='2.0',id=self.id,method=method,params=params)).encode()+b'\n')
        assert select.select([self.p.stdout],[],[],8)[0],'No response'
        r=json.loads(self.p.stdout.readline())
        assert r['id']==self.id,r
        return r['result']
    def call(self,name,fails=False,**args):
        r=self.rpc('tools/call',name=name,arguments=args)
        assert r['isError']==fails,r
        return r['content'][0]['text']
    def visit(self,path):
        self.call('goto',url=ROOT+path)
        return self.call('markdown')

with tempfile.TemporaryDirectory() as tmp:
    home=Path(tmp,'profile')
    keep=f'--user-data-dir={home}'
    store=home/'blood-storage.json'
    with Mcp(keep) as m:
        assert 'cookies: none' in m.visit('/login')
        assert 'brief=1 kept=1' in m.visit('/')
    assert stat.S_IMODE(store.stat().st_mode)==0o600
    # As in Chrome, a cookie without an expiry ends with the browser.
    with Mcp(keep) as m:
        text=m.visit('/')
        assert 'cookies: kept=1\n' in text+'\n' and 'storage: token.' in text,text
        # One process at a time.
        other=subprocess.run([BIN,'mcp',keep],stdin=subprocess.DEVNULL,capture_output=True,timeout=6)
        assert other.returncode==1 and b'profile is busy' in other.stderr and not other.stdout
    with Mcp() as m:
        text=m.visit('/')
        assert 'cookies: none' in text and 'storage: .' in text,text
    # A profile opens neither the private network nor local files.
    with Mcp(keep,local=False) as m:
        assert 'BLOCKED' in m.call('goto',fails=True,url=ROOT+'/')
        m.call('goto',fails=True,url=store.as_uri())
    # What a site keeps of a granted password isn't saved.
    # A cookie can hold it in its name or path, or split at an "=" between name and value.
    for name,secret in (('FIXTURE_PASS',SECRET),('FIXTURE_SPLIT',SPLIT)):
        with Mcp(keep,'--secret',f'{name}={ROOT}') as m:
            m.visit('/form')
            m.call('fill',selector='input',secret=name)
            text=m.visit('/')
            assert 'typed' in text and secret not in text,text
        saved=[(c['name'],c['path']) for c in json.loads(store.read_text())['cookies']]
        assert saved==[('kept','/')],saved
        assert secret not in store.read_text()
    with Mcp(keep) as m: m.call('cookies',action='clear')
    with Mcp(keep) as m: assert 'cookies: none' in m.visit('/')
    http_mode=subprocess.run([BIN,'serve','--mcp','--port=0',keep],capture_output=True,timeout=6)
    assert http_mode.returncode and b'requires local standard I/O' in http_mode.stderr,http_mode
print('stdio profile: login kept, session cookie and password not, one process, network and files still closed')
