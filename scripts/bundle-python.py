"""Zip a Python component with the exact packages it needs, so devices install
it offline.

Usage: bundle-python.py <app folder> <output zip> <python version> <platform>..."""

import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

source, output = Path(sys.argv[1]), Path(sys.argv[2])
python, platforms = sys.argv[3], sys.argv[4:]

# Only needed to build the zip.
SKIP = {"pyproject.toml", "uv.lock", "__pycache__"}


def run(*command):
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL)


with tempfile.TemporaryDirectory() as tmp:
    requirements, wheels = Path(tmp, "requirements.txt"), Path(tmp, "wheels")

    # --locked fails if uv.lock is out of date.
    run("uv", "export", "-q", "--locked", "--no-dev", "--no-emit-project",
        "--no-header", "--project", source, "-o", requirements)
    # One zip for every platform: pip on the device picks the packages that fit.
    for platform in platforms:
        run("uvx", "-q", "pip", "download", "-q", "--require-hashes", "--no-deps",
            "--only-binary=:all:", "--platform", platform, "--python-version", python,
            "-r", requirements, "-d", wheels)

    # Hidden files are skipped too, so a .env or .venv never ships.
    files = {}
    for path in source.rglob("*"):
        name = path.relative_to(source)
        hidden = any(part.startswith(".") for part in name.parts)
        if path.is_file() and not hidden and not SKIP & set(name.parts):
            files[name] = path
    files[Path("requirements.txt")] = requirements
    files.update({Path("wheels", p.name): p for p in wheels.glob("*")})

    # Fixed order and dates, so the same input always gives the same zip.
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w") as archive:
        for name in sorted(files):
            info = zipfile.ZipInfo(name.as_posix(), (1980, 1, 1, 0, 0, 0))
            info.external_attr = 0o644 << 16
            archive.writestr(info, files[name].read_bytes())
