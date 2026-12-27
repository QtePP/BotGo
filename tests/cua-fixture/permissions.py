"""Use the pinned upstream's distribution preflight. Never request permissions."""
import importlib.util
import json
import sys
from pathlib import Path
from datetime import datetime, timezone

upstream = Path(sys.argv[1]).resolve(strict=True)
helper = Path(sys.argv[2]).resolve(strict=True)
spec = importlib.util.spec_from_file_location("smoke", upstream / "scripts/cua-helper/smoke.py")
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)
checks = []
validate = smoke.check_permissions

def record(result):
    validate(result)
    checks.append({k: result[k] for k in ["accessibility", "screenRecording"]})

if __name__ == "__main__":
    assert helper.parents[2].name == "DSH Computer Use Dev.app"
    smoke.check_permissions = record
    sys.argv = [str(spec.origin), str(helper)]
    smoke.main()
    assert len(checks) == 2 and checks[0] == checks[1]
    print(json.dumps(dict(at=datetime.now(timezone.utc).isoformat(), permissions=checks[0],
                          preflight="PASS", changedPermissions=False, nativeInput="NOT_RUN")))
