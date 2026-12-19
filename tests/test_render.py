"""Run only against disposable test databases, in the backend working directory."""
import os, uuid, base64, io
from unittest.mock import patch
from PIL import Image
from fastapi.testclient import TestClient
from main import app
from accounts import send_code

with patch.dict(os.environ, dict(GOOGLE_CLIENT_ID="example.apps.googleusercontent.com",
        SECURE_COOKIE="true", PRODUCTION="true", ALLOW_SIGNUP="true")):
    with TestClient(app, base_url="https://testserver", headers={"x-folio":"1"}) as client:
        assert client.get("/api/health").json()["ready"]
        assert "Leafmark" in client.get("/").text
        assert client.get("/api/account-options").json()["googleClientId"]
        key = uuid.uuid4().hex
        identity = dict(sub=key,email=key+"@gmail.com",email_verified=True)
        def sign():
            return client.post("/api/auth/google",json={"credential":"dummy"})
        with patch("google.oauth2.id_token.verify_oauth2_token",return_value=identity):
            response = sign()
            assert response.status_code == 200, response.text
            assert "secure" in response.headers["set-cookie"].lower()
            who = client.get("/api/home").json()["name"]
            client.post("/api/auth/logout", json={})
            assert sign().status_code == 200
            assert client.get("/api/home").json()["name"] == who
            identity['sub'] = uuid.uuid4().hex
            assert sign().status_code == 409
        with patch("google.oauth2.id_token.verify_oauth2_token",side_effect=ValueError):
            assert sign().status_code == 401
        with patch.dict(os.environ,dict(RESEND_API_KEY="test",SMTP_FROM="test@example.org")),patch("accounts.httpx.post") as request:
            send_code("someone@example.org","12345678","reset")
            assert "12345678" in request.call_args.kwargs["json"]["text"]
        buf=io.BytesIO()
        Image.new('RGB',(8,8)).save(buf,'PNG')
        asset=client.post('/api/import/image',json={'file':base64.b64encode(buf.getvalue()).decode()}).json()['key']
        assert client.get('/api/image/'+asset).content.startswith(b'\x89PNG')
        assert client.post("/api/auth/logout", json={}).status_code==200
        assert client.get('/api/image/'+asset).status_code==401
print("HTTPS, repeated startup, mocked Google and mail, encrypted image passed")
