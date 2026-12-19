"""Convert text PDFs, UTF-8 and EPUB spine documents to editable text."""

import io, posixpath, zipfile
from urllib.parse import unquote
from defusedxml import ElementTree as xml
from pypdf import PdfReader
from PIL import Image


def extract(data, kind):
    if kind == "pdf":
        doc = PdfReader(io.BytesIO(data))
        if doc.is_encrypted or len(doc.pages) > 500:
            raise ValueError()
        parts = [p.extract_text() for p in doc.pages]
    elif kind == "epub":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if (
                sum(i.file_size for i in z.infolist()) > 30000000
                or len(z.infolist()) > 2000
            ):
                raise ValueError()
            container = xml.fromstring(z.read("META-INF/container.xml"))
            opf = container.find(".//{*}rootfile").get("full-path")
            root = xml.fromstring(z.read(opf))
            manifest = {i.get("id"): i.get("href") for i in root.findall(".//{*}item")}
            parts = []
            for ref in root.findall(".//{*}itemref"):
                href = unquote(manifest[ref.get("idref")].split("#")[0])
                path = posixpath.normpath(posixpath.join(posixpath.dirname(opf), href))
                body = xml.fromstring(z.read(path)).find(".//{*}body")
                if body is not None:
                    for node in body.iter():
                        if node.tag.split("}")[-1] in [
                            "p",
                            "div",
                            "h1",
                            "h2",
                            "h3",
                            "br",
                            "li",
                        ]:
                            node.tail = "\n" + (node.tail or "")
                    parts.append("".join(body.itertext()).strip())
    elif kind == "txt":
        parts = [data.decode("utf-8-sig")]
    else:
        raise ValueError()
    text = "\n\n".join(parts).replace("\x00", "").strip()
    if not text or len(text) > 300000:
        raise ValueError()
    return text


def photo(data):
    im = Image.open(io.BytesIO(data))
    if im.format not in ["PNG", "JPEG", "WEBP"] or im.width * im.height > 16000000:
        raise ValueError()
    im.thumbnail((1200, 1800))
    out = io.BytesIO()
    im.convert("RGB").save(out, "PNG")
    return out.getvalue()
