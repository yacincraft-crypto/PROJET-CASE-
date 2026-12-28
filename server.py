#!/usr/bin/env python3
"""Café Comptoir local API and account authentication."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
import argparse, json, sqlite3, time, uuid, secrets, hashlib, hmac
from urllib.parse import urlparse
DB=Path(__file__).with_name('cafe_comptoir.sqlite3')
SESSIONS={}
SCHEMA='''CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,kind TEXT NOT NULL,payload TEXT NOT NULL,updated_at INTEGER NOT NULL,deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT,record_id TEXT,kind TEXT,updated_at INTEGER);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL);'''
def connect():
 c=sqlite3.connect(DB);c.row_factory=sqlite3.Row;c.executescript(SCHEMA);return c
def pw_hash(password,salt):return hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),240000).hex()
def safe_user(u):return {'id':u['id'],'username':u['username'],'role':u['role'],'active':bool(u['active'])}
class Handler(BaseHTTPRequestHandler):
 def send_json(self,code,data):
  raw=json.dumps(data,ensure_ascii=False).encode();self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Access-Control-Allow-Origin','*');self.send_header('Access-Control-Allow-Headers','Content-Type,Authorization');self.send_header('Access-Control-Allow-Methods','GET,POST,PATCH,OPTIONS');self.end_headers();self.wfile.write(raw)
 def body(self):
  try:return json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))) or b'{}')
  except Exception:return {}
 def auth(self):
  token=self.headers.get('Authorization','').removeprefix('Bearer ').strip();sid=SESSIONS.get(token)
  if not sid or sid[1]<time.time():return None
  c=connect();u=c.execute('SELECT * FROM users WHERE id=? AND active=1',(sid[0],)).fetchone();c.close();return u
 def do_OPTIONS(self):self.send_json(200,{'ok':True})
 def do_GET(self):
  p=urlparse(self.path)
  if p.path=='/health':return self.send_json(200,{'ok':True,'app':'Cafe Comptoir','version':'3.0.4'})
  if p.path=='/api/auth/status':
   c=connect();n=c.execute('SELECT COUNT(*) n FROM users WHERE role="owner"').fetchone()['n'];c.close();return self.send_json(200,{'initialized':n>0})
  if p.path=='/api/auth/me':
   u=self.auth();return self.send_json(200,safe_user(u)) if u else self.send_json(401,{'error':'Session expirée'})
  if p.path=='/api/auth/users':
   u=self.auth()
   if not u or u['role']!='owner':return self.send_json(403,{'error':'Accès propriétaire requis'})
   c=connect();rows=[safe_user(x) for x in c.execute('SELECT * FROM users ORDER BY created_at')];c.close();return self.send_json(200,{'users':rows})
  return self.send_json(404,{'error':'not_found'})
 def do_POST(self):
  p=urlparse(self.path);b=self.body()
  if p.path in ['/api/auth/setup','/api/auth/login']:
   username=str(b.get('username','')).strip().lower();password=str(b.get('password',''))
   if p.path.endswith('setup'):
    if len(username)<3 or len(password)<12:return self.send_json(400,{'error':'Nom utilisateur ≥ 3 caractères et mot de passe ≥ 12 caractères requis'})
    c=connect()
    if c.execute('SELECT 1 FROM users WHERE role="owner"').fetchone():c.close();return self.send_json(409,{'error':'Compte propriétaire déjà créé'})
    salt=secrets.token_hex(16);uid=str(uuid.uuid4());c.execute('INSERT INTO users VALUES(?,?,?,?,?,?,?)',(uid,username,salt,pw_hash(password,salt),'owner',1,int(time.time())));c.commit();u=c.execute('SELECT * FROM users WHERE id=?',(uid,)).fetchone();c.close()
   else:
    c=connect();u=c.execute('SELECT * FROM users WHERE username=? AND active=1',(username,)).fetchone()
    if not u or not hmac.compare_digest(pw_hash(password,u['salt']),u['password_hash']):c.close();return self.send_json(401,{'error':'Identifiants incorrects'})
    c.close()
   token=secrets.token_urlsafe(32);SESSIONS[token]=(u['id'],time.time()+43200);return self.send_json(200,{'token':token,'user':safe_user(u)})
  if p.path=='/api/auth/users':
   u=self.auth()
   if not u or u['role']!='owner':return self.send_json(403,{'error':'Accès propriétaire requis'})
   username=str(b.get('username','')).strip().lower();password=str(b.get('password',''));role=b.get('role')
   if len(username)<3 or len(password)<10 or role not in ['manager','cashier','waiter','kitchen']:return self.send_json(400,{'error':'Nom ≥ 3 caractères, mot de passe ≥ 10 caractères et rôle valide requis'})
   salt=secrets.token_hex(16);uid=str(uuid.uuid4());c=connect()
   try:c.execute('INSERT INTO users VALUES(?,?,?,?,?,?,?)',(uid,username,salt,pw_hash(password,salt),role,1,int(time.time())));c.commit()
   except sqlite3.IntegrityError:c.close();return self.send_json(409,{'error':'Ce nom utilisateur existe déjà'})
   c.close();return self.send_json(201,{'ok':True,'id':uid})
  if p.path=='/api/auth/logout':
   token=self.headers.get('Authorization','').removeprefix('Bearer ').strip();SESSIONS.pop(token,None);return self.send_json(200,{'ok':True})
  return self.send_json(404,{'error':'not_found'})
 def do_PATCH(self):
  p=urlparse(self.path);u=self.auth()
  if not u or u['role']!='owner' or not p.path.startswith('/api/auth/users/'):return self.send_json(403,{'error':'Accès propriétaire requis'})
  uid=p.path.rsplit('/',1)[-1];active=1 if self.body().get('active') else 0;c=connect();c.execute('UPDATE users SET active=? WHERE id=? AND role!="owner"',(active,uid));c.commit();c.close();return self.send_json(200,{'ok':True})
 def log_message(self,*a):pass
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--host',default='127.0.0.1');p.add_argument('--port',type=int,default=8765);p.add_argument('--db');a=p.parse_args()
 if a.db:DB=Path(a.db);DB.parent.mkdir(parents=True,exist_ok=True)
 print(f'Café Comptoir API listening on {a.host}:{a.port}',flush=True);ThreadingHTTPServer((a.host,a.port),Handler).serve_forever()
