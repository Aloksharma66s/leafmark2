"""Offline deployment checks. Run python tests/check_layout.py."""
from pathlib import Path
import ast
import json

root = Path(__file__).resolve().parents[1]


def routes(file):
    tree = ast.parse((root / file).read_text(encoding="utf-8"))
    return {(d.func.attr, d.args[0].value) for d in ast.walk(tree)
            if isinstance(d, ast.Call) and isinstance(d.func, ast.Attribute)
            and isinstance(d.func.value, ast.Name) and d.func.value.id == 'app'
            and d.func.attr in ('get', 'post') and d.args and isinstance(d.args[0], ast.Constant)}


original = routes('api/main.py') | routes('api/accounts.py')
assert original
for folder in ('runtime', 'remote'):
    target = routes('deploy/' + folder + '/main.py') | routes('deploy/runtime/accounts.py')
    assert original == target, original.symmetric_difference(target)
    print(folder, len(target), 'original API routes present')
for name in ('Dockerfile', 'deploy/remote/Dockerfile'):
    data = (root / name).read_text()
    for line in data.splitlines():
        if line.startswith('COPY ') and '--from=' not in line:
            for src in line.split()[1:-1]:
                assert list(root.glob(src)), src
        if line.startswith('CMD '):
            assert '$PORT' in json.loads(line[4:])[-1]
for file in root.glob('deploy/**/*.py'):
    compile(file.read_bytes(),str(file),'exec')
for path in ('web/app/Account.tsx','web/app/Assistant.tsx','api/ai.py','compose.yaml',
             'compose.production.yaml','minio/Dockerfile','render.yaml'):
    assert (root / path).is_file(), path
print('Layout OK')
