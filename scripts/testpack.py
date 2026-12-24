"""Package only approved build inputs for the isolated Windows candidate."""
from pathlib import Path
import hashlib, json, sys, zipfile
sys.dont_write_bytecode = True
from assemble import SOURCE_FILES
from verify import REQUIRED, inspect_text, require

root = Path(__file__).resolve().parents[1]
def create(path):
    files = sorted(SOURCE_FILES | {'runtime/' + n for n in REQUIRED})
    require(files == json.loads((root / 'scripts' / 'review-inputs.json').read_text(encoding='utf8')),
            'the direct Windows review and source overlay must use the same inputs')
    payload = {}
    for name in files:
        source = root / name
        require(source.is_file() and source.resolve() == source and source.stat().st_nlink == 1,
                'missing or aliased input: '+name)
        data = source.read_bytes()
        if not name.endswith('.ico'):
            inspect_text(name, data)
        payload[name] = data
    with zipfile.ZipFile(path,'x',zipfile.ZIP_DEFLATED) as z:
        for name, data in payload.items():
            part = zipfile.ZipInfo(name,(2000,1,1,0,0,0))
            part.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(part,data)
    print(hashlib.sha256(path.read_bytes()).hexdigest())

if __name__ == '__main__':
    create(Path(sys.argv[1]))
