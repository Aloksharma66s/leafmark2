"""Local test harness only. Run from api with a disposable stack. Not copied into images."""

import os, asyncio, io, base64, httpx, uvicorn, json
from PIL import Image
from unittest.mock import patch

os.environ.update(
    WRITER="groq",
    GROQ_API_KEY="dummy",
    CLOUDFLARE_ACCOUNT_ID="demo",
    CLOUDFLARE_API_TOKEN="dummy",
    ART_PROVIDER="cloudflare",
)
import main


class SSE(httpx.AsyncByteStream):
    async def __aiter__(self):
        for delta in [
            "## A clearer opening\n\n",
            "Move the **setting** into the opening line.\n\n",
            "1. Begin with the ferry.\n2. Let the silence linger.",
        ]:
            yield (
                "data: "
                + json.dumps({"choices": [{"delta": {"content": delta}}]})
                + "\n\n"
            ).encode()
            await asyncio.sleep(0.6)
        yield b"data: [DONE]\n\n"


async def reply(req):
    assert req.url.host == "api.groq.com"
    return httpx.Response(200, stream=SSE())


def art(url, **kwargs):
    assert "api.cloudflare.com" in url
    data = io.BytesIO()
    Image.new("RGB", (24, 24), "forestgreen").save(data, "PNG")
    return httpx.Response(
        200, json={"result": {"image": base64.b64encode(data.getvalue()).decode()}}
    )


real = httpx.AsyncClient
with patch(
    "ai.httpx.AsyncClient",
    lambda **kw: real(transport=httpx.MockTransport(reply), **kw),
), patch("ai.httpx.post", art):
    uvicorn.run(main.app, host="127.0.0.1", port=8000)
