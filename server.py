#!/usr/bin/env python3
"""Café Comptoir local LAN API foundation. SQLite-backed, Internet-independent."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
import argparse, json, sqlite3, time, uuid

DB = Path(__file__).with_name('cafe_comptoir.sqlite3')
SCHEMA = '''CREATE TABLE IF NOT EXISTS records (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL,
 updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_records_kind_updated ON records(kind, updated_at);
CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, record_id TEXT, kind TEXT, updated_at INTEGER);'''
def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row; c.executescript(SCHEMA); return c
class Handler(BaseHTTPRequestHandler):
    def send_json(self, code, data):
        raw=json.dumps(data, ensure_ascii=False).encode(); self.send_response(code); self.send_header('Content-Type','application/json; charset=utf-8'); self.send_header('Content-Length',str(len(raw))); self.send_header('Access-Control-Allow-Origin','*'); self.send_header('Access-Control-Allow-Headers','Content-Type'); self.send_header('Access-Control-Allow-Methods','GET,POST,OPTIONS'); self.end_headers(); self.wfile.write(raw)
    def do_OPTIONS(self): self.send_json(200, {'ok':True})
    def do_GET(self):
        if self.path == '/health': return self.send_json(200, {'ok':True,'app':'Cafe Comptoir','version':'3.0.5','database':'sqlite','internet_required':False})
        if self.path.startswith('/api/v1/records'):
            from urllib.parse import urlparse,parse_qs
            q=parse_qs(urlparse(self.path).query); kind=q.get('kind',[None])[0]; since=int(q.get('since',[0])[0]); c=connect()
            sql='SELECT * FROM records WHERE updated_at>? AND deleted=0'; args=[since]
            if kind: sql+=' AND kind=?'; args.append(kind)
            rows=[dict(id=r['id'],kind=r['kind'],payload=json.loads(r['payload']),updated_at=r['updated_at']) for r in c.execute(sql+' ORDER BY updated_at',args)]; c.close(); return self.send_json(200, {'records':rows,'server_time':int(time.time()*1000)})
        if self.path.startswith('/api/v1/events'):
            from urllib.parse import urlparse,parse_qs
            since=int(parse_qs(urlparse(self.path).query).get('since',[0])[0]); c=connect(); rows=[dict(seq=r['seq'],id=r['record_id'],kind=r['kind'],updated_at=r['updated_at']) for r in c.execute('SELECT * FROM events WHERE seq>? ORDER BY seq LIMIT 500',(since,))]; c.close(); return self.send_json(200, {'events':rows})
        return self.send_json(404, {'error':'not_found'})
    def do_POST(self):
        if self.path != '/api/v1/records': return self.send_json(404, {'error':'not_found'})
        try:
            body=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))))
            kind=str(body['kind']); payload=body['payload']; rid=str(body.get('id') or uuid.uuid4()); deleted=1 if body.get('deleted') else 0; now=int(time.time()*1000)
            if len(kind)>80: raise ValueError('kind too long')
            c=connect(); c.execute('INSERT INTO records(id,kind,payload,updated_at,deleted) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,payload=excluded.payload,updated_at=excluded.updated_at,deleted=excluded.deleted',(rid,kind,json.dumps(payload,ensure_ascii=False),now,deleted)); c.execute('INSERT INTO events(record_id,kind,updated_at) VALUES(?,?,?)',(rid,kind,now)); c.commit(); c.close(); return self.send_json(200, {'ok':True,'id':rid,'updated_at':now})
        except (KeyError,ValueError,TypeError,json.JSONDecodeError) as e: return self.send_json(400, {'error':str(e)})
    def log_message(self,*a): pass
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--host',default='0.0.0.0'); p.add_argument('--port',type=int,default=8765); p.add_argument('--db',type=Path,default=DB); a=p.parse_args()
    DB = a.db
    DB.parent.mkdir(parents=True, exist_ok=True)
    print(f'Café Comptoir API listening on {a.host}:{a.port}',flush=True); ThreadingHTTPServer((a.host,a.port),Handler).serve_forever()
