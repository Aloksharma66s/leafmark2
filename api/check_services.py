"""Local operator checks. Provider calls require an explicit --live flag."""
import asyncio
import io
import json
import sys
import httpx
from PIL import Image
from ai import Chat, writer, artist, ready, stream, generate

async def check():
    health = httpx.get("http://127.0.0.1:8000/api/health", timeout=8)
    health.raise_for_status()
    if not health.json().get("ready"):
        raise SystemExit("Wait for the API to start.")
    print("Leafmark API is responding.")
    failed = False
    for kind, provider in [("Text",writer()),("Image",artist())]:
        if not ready(provider):
            print(kind, provider, "missing credentials")
            failed = True
            continue
        if "--live" not in sys.argv:
            print(kind, provider, "configured, live test skipped")
            continue
        try:
            if kind == "Text":
                req=Chat(mode="writer",text="A lamp in a railway station.",question="Write one sentence about the lamp.")
                complete = False
                async for pkt in stream(req):
                    event=json.loads(pkt)
                    if event.get("error"):
                        print(event["error"])
                        break
                    if event.get("done"):
                        complete = True
                if not complete:
                    failed = True
                    continue
                print(provider, "returned a complete text stream.")
            else:
                img=Image.open(io.BytesIO(generate("cover","A small boat on a mountain lake at sunrise.")))
                img.verify()
                print(provider, "returned a valid image",img.size)
        except Exception as exc:
            print(kind, "check failed", getattr(exc, "detail", type(exc).__name__))
            failed = True
    return int(failed)

if __name__ == "__main__":
    sys.exit(asyncio.run(check()))
