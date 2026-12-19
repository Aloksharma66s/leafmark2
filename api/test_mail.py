"""Simulated delivery. Only run against a test database with an isolated Redis."""
import os,uuid
from unittest.mock import patch
from fastapi.testclient import TestClient
from main import app
from accounts import configured

def client():
 return TestClient(app,headers={'x-folio':'1'})
def post(c,route,status=200,**data):
 r=c.post('/api/'+route,json=data)
 assert r.status_code==status,(route,r.status_code)
 return r.json()
received={}
def sink(address,code,kind):received[kind]=code
def test():
 uid='book'+uuid.uuid4().hex[:8]
 a,b=client(),client()
 with patch.dict(os.environ,{'SMTP_HOST':'smtp.invalid','SMTP_FROM':'demo@example.org'}),patch('accounts.send_code',sink):
  email=uid+'@example.org'
  data=dict(name=uid,password='password1',email=email)
  result=post(a,'auth/register',**data)
  assert a.get('/api/home').status_code==401
  code=received['register']
  d={'challenge':result['challenge'],'code':code}
  post(a,'auth/verify',422,**dict(d,code='11111111' if code!='11111111' else '22222222'))
  post(a,'auth/verify',**d)
  assert a.get('/api/home').json()['email']==email
  post(b,'auth/verify',422,**d)
  result=post(b,'auth/forgot',email=email)
  d=dict(challenge=result['challenge'],code=received['reset'],password='newsecret1')
  post(b,'auth/reset',**d)
  post(b,'auth/reset',422,**d)
  assert a.get('/api/home').status_code==401
  post(a,'auth/login',401,**data)
  post(b,'auth/login',name=uid,password='newsecret1',remember=True)
  assert b.cookies.get('folio')
  post(b,'auth/logout')
  assert b.get('/api/home').status_code==401
  post(a,'auth/login',name='older',password='oldaccount1')
  assert a.get('/api/home').json()['own'][0]['title']=='Old book'
  challenge=post(a,'account/link',email='old@example.org',password='oldaccount1')['challenge']
  post(a,'account/verify',challenge=challenge,code=received['link'])
  assert a.get('/api/home').json()['email']=='old@example.org'
  print('Email and legacy migration tests passed')
if __name__=='__main__':test()
