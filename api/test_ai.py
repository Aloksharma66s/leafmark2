"""Offline contracts. No credentials or provider connections required."""

import io, base64, os, asyncio, json, httpx
from unittest.mock import patch
from PIL import Image
from fastapi import HTTPException
from ai import generate, stream, Chat

client = httpx.AsyncClient


async def check(provider, status=200):
    async def incoming(req):
        body = json.loads(req.content)
        assert body["stream"] and body["messages"][-2]["content"] == "Context"
        if provider == "ollama":
            assert req.url.path == "/api/chat" and "authorization" not in req.headers
            raw = '{"message":{"content":"Hi"},"done":true}\n'
        else:
            assert req.headers["authorization"] == "Bearer test"
            if provider == "groq":
                assert req.url.host == "api.groq.com" and not body["include_reasoning"]
            raw = 'data: {"choices":[{"delta":{"reasoning":"private","content":"Hi"}}]}\n\ndata: [DONE]\n'
        return httpx.Response(status, headers={"Retry-After": "17"}, text=raw)

    with patch.dict(
        os.environ,
        {"WRITER": provider, "GROQ_API_KEY": "test", "OPENAI_API_KEY": "test"},
    ), patch(
        "ai.httpx.AsyncClient",
        lambda **kw: client(transport=httpx.MockTransport(incoming), **kw),
    ):
        chat = Chat(
            question="Follow up",
            text="sample",
            mode="reader",
            history=[dict(role="assistant", content="Context")],
        )
        events = [json.loads(p) async for p in stream(chat)]
        if status == 200:
            assert events == [{"delta": "Hi"}, {"done": True}]
        elif status == 429:
            assert "17 seconds" in events[0]["error"]
        else:
            assert "permissions" in events[0]["error"]


for p in ("groq", "ollama", "openai"):
    asyncio.run(check(p))
for status in [401, 429]:
    asyncio.run(check("groq", status))
buf = io.BytesIO()
Image.new("RGB", (2, 2)).save(buf, "PNG")
data = base64.b64encode(buf.getvalue()).decode()
for p in ("cloudflare", "openai"):
    with patch.dict(
        os.environ,
        {
            "ART_PROVIDER": p,
            "CLOUDFLARE_ACCOUNT_ID": "abc",
            "CLOUDFLARE_API_TOKEN": "test",
            "OPENAI_API_KEY": "test",
        },
    ), patch("ai.httpx.post") as post:
        post.return_value = httpx.Response(
            200,
            json=(
                {"result": {"image": data}}
                if p == "cloudflare"
                else {"data": [{"b64_json": data}]}
            ),
        )
        assert generate("cover", "sample").startswith(b"\x89PNG")
        post.return_value = httpx.Response(429)
        try:
            generate("art", "sample")
            raise AssertionError()
        except HTTPException as e:
            assert e.status_code == 429
print("Provider contracts passed")
