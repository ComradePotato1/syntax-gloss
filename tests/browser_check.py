from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import json,subprocess,threading,os,time
root=Path(__file__).resolve().parents[1];ready=threading.Event();report={};errors=[]
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=root,**kw)
 def do_GET(self):
  if self.path!='/':return super().do_GET()
  body=(root/'index.html').read_text().replace('<head>','<head><script>localStorage.removeItem("syntaxgloss_autosave_v1");window.addEventListener("error",e=>fetch("/error",{method:"POST",body:String(e.message)}));window.addEventListener("unhandledrejection",e=>fetch("/error",{method:"POST",body:String(e.reason)}));</script>')+Path(__file__).with_name('browser-check.html').read_text();self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.end_headers();self.wfile.write(body.encode())
 def do_POST(self):
  body=self.rfile.read(int(self.headers['Content-Length'])).decode()
  if self.path=='/error':errors.append(body)
  else:report.update(json.loads(body));ready.set()
  self.send_response(200);self.end_headers()
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();env=os.environ.copy();env.update(GDK_BACKEND='broadway',BROADWAY_DISPLAY=':27',WEBKIT_DISABLE_COMPOSITING_MODE='1');broadway=subprocess.Popen(['broadwayd',':27'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(.3)
p=subprocess.Popen(['gjs',str(Path(__file__).with_name('webkit-run.js')),f'http://127.0.0.1:{server.server_port}'],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
 assert ready.wait(55),('Browser timeout',errors)
 out,err=p.communicate(timeout=15);report['errors']=errors;Path('/tmp/gloss-browser-results.json').write_text(json.dumps(report,indent=2));assert report.get('ok'),report;assert not errors,errors;print('WebKit:',len(report['checks']),'checks passed',err[-300:])
finally:
 if p.poll() is None:p.terminate();p.wait(timeout=10)
 server.shutdown()
 broadway.terminate();broadway.wait(timeout=5)
