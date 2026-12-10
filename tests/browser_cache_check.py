#!/usr/bin/env python3
"""Exercise a release upgrade while the browser still caches older JS modules."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import argparse, json, os, subprocess, threading, time
ROOT = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--expect-stale',action='store_true')
args=parser.parse_args()
# This is the deployed release before the independent spacing controls.
old_commit='7bd0f80'
old_paths=subprocess.check_output(['git','ls-tree','-r','--name-only',old_commit,'js'],cwd=ROOT,text=True).splitlines()
old_files={p:subprocess.check_output(['git','show',f'{old_commit}:{p}'],cwd=ROOT) for p in ['index.html','styles.css']+old_paths}
phase=0;ready=threading.Event();report={};requests=[]
warm=r'''<script>
(async()=>{for(let i=0;i<500&&!document.getElementById('copy-btn').onclick;i++)await new Promise(r=>setTimeout(r,20));await fetch('/upgrade',{method:'POST'});location.assign('/updated');})();
</script>'''
check=r'''<script>
(async()=>{try{
 const $=id=>document.getElementById(id);for(let i=0;i<500&&!$('copy-btn').onclick;i++)await new Promise(r=>setTimeout(r,20));await document.fonts.ready;
 const state=()=>JSON.parse(localStorage.getItem('syntaxgloss_autosave_v1'));
 const word=state().columns.find(c=>c.gloss.text&&!c.skipGloss);
 const baseline=id=>Number(document.querySelector(`[data-token-id="${id}"] .svg-text-line`).getAttribute('transform').match(/translate\([^ ]+ ([^)]+)\)/)[1]);
 const distance=()=>baseline(word.gloss.id)-baseline(word.word.id);
 const before=distance(),code=$('latex-output').textContent;
 const control=$('word-gloss-gap');control.value='12';control.dispatchEvent(new Event('input',{bubbles:true}));control.dispatchEvent(new Event('change',{bubbles:true}));
 const after=distance(),newCode=$('latex-output').textContent;
 const ok=state().wordGlossGap===12&&Math.abs(after-before-12*15.5/10.95)<.002&&newCode!==code;
 await fetch('/results',{method:'POST',body:JSON.stringify({ok,saved:state().wordGlossGap,delta:after-before,codeChanged:newCode!==code})});
}catch(e){await fetch('/results',{method:'POST',body:JSON.stringify({ok:false,error:String(e)})});}document.title='checks-complete';})();
</script>'''
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=ROOT,**kw)
 def do_GET(self):
  relative=urlsplit(self.path).path.lstrip('/');requests.append((phase,self.path))
  if relative in ['', 'updated']:
   body=(old_files['index.html'].decode() if phase==0 else (ROOT/'index.html').read_text())
   if phase==0:body=body.replace('<head>','<head><script>localStorage.removeItem("syntaxgloss_autosave_v1");</script>')
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write((body+(warm if phase==0 else check)).encode());return
  if relative.startswith('js/') or relative=='styles.css':
   body=old_files[relative] if phase==0 else (ROOT/relative).read_bytes()
   self.send_response(200);self.send_header('Content-Type','text/css' if relative.endswith('.css') else 'application/javascript');self.send_header('Cache-Control','public,max-age=3600');self.end_headers();self.wfile.write(body);return
  super().do_GET()
 def do_POST(self):
  global phase
  if self.path=='/upgrade':phase=1
  elif self.path=='/results':report.update(json.loads(self.rfile.read(int(self.headers['Content-Length']))));ready.set()
  self.send_response(200);self.end_headers()
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
env=os.environ.copy();env.update(GDK_BACKEND='broadway',BROADWAY_DISPLAY=':28',WEBKIT_DISABLE_COMPOSITING_MODE='1')
broadway=subprocess.Popen(['broadwayd',':28'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(.3)
browser=subprocess.Popen(['gjs',str(ROOT/'tests/webkit-run.js'),f'http://127.0.0.1:{server.server_port}/','/tmp/syntaxgloss-cache-preview.png'],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
 assert ready.wait(55),('Upgrade test timed out',requests)
 out,err=browser.communicate(timeout=10)
 report['requests']=requests;(Path('/tmp/gloss-cache-results.json')).write_text(json.dumps(report,indent=2))
 if args.expect_stale:assert not report.get('ok') and report.get('saved')==12 and report.get('delta')==0,report
 else:assert report.get('ok'),report
 print('Cached release upgrade:',json.dumps({k:v for k,v in report.items() if k!='requests'}))
finally:
 if browser.poll() is None:browser.terminate();browser.wait(timeout=10)
 server.shutdown();broadway.terminate();broadway.wait(timeout=5)
