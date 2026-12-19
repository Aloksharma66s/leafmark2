from imports import *
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, NameObject

z = io.BytesIO()
with zipfile.ZipFile(z, "w") as f:
    f.writestr(
        "META-INF/container.xml",
        '<container><rootfile full-path="OPS/book.opf"/></container>',
    )
    f.writestr(
        "OPS/book.opf",
        '<package><manifest><item id="one" href="1.xhtml"/><item id="two" href="2.xhtml"/></manifest><spine><itemref idref="two"/><itemref idref="one"/></spine></package>',
    )
    for n in (1, 2):
        f.writestr(
            f"OPS/{n}.xhtml",
            f'<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Part {n}</p></body></html>',
        )
assert extract(z.getvalue(), "epub") == "Part 2\n\nPart 1"
assert extract(b"test", "txt") == "test"
pdf = PdfWriter()
p = pdf.add_blank_page(600, 600)
from pypdf.generic import DictionaryObject

p[NameObject("/Resources")] = DictionaryObject(
    {
        NameObject("/Font"): DictionaryObject(
            {
                NameObject("/F1"): DictionaryObject(
                    {
                        NameObject("/Type"): NameObject("/Font"),
                        NameObject("/Subtype"): NameObject("/Type1"),
                        NameObject("/BaseFont"): NameObject("/Helvetica"),
                    }
                )
            }
        )
    }
)
stream = DecodedStreamObject()
stream.set_data(b"BT /F1 12 Tf 30 450 Td (A fine day) Tj ET")
p[NameObject("/Contents")] = stream
out = io.BytesIO()
pdf.write(out)
assert "fine day" in extract(out.getvalue(), "pdf")
img = io.BytesIO()
Image.new("RGB", (32, 32)).save(img, "JPEG")
assert photo(img.getvalue()).startswith(b"\x89PNG")
print("File imports passed")
