"""Zip a Python component with the exact packages it needs, so devices install
it offline. Usage: bundle-python.py <component folder> <output zip>"""

import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

# Must match the devices: x86_64 Linux with Python 3.9.
PLATFORM = "manylinux2014_x86_64"
PYTHON = "3.9"

source, output = Path(sys.argv[1]), Path(sys.argv[2])


def run(*command):
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL)


with tempfile.TemporaryDirectory() as tmp:
    requirements, wheels = Path(tmp, "requirements.txt"), Path(tmp, "wheels")

    # --locked fails if uv.lock is out of date.
    run("uv", "export", "-q", "--locked", "--no-dev", "--no-emit-project",
        "--no-header", "--project", source, "-o", requirements)
    run("uvx", "-q", "pip", "download", "-q", "--require-hashes", "--no-deps",
        "--only-binary=:all:", "--platform", PLATFORM, "--python-version", PYTHON,
        "-r", requirements, "-d", wheels)

    files = {path.relative_to(source): path for path in source.rglob("*.py")
             if ".venv" not in path.parts}
    files[Path("requirements.txt")] = requirements
    files.update({Path("wheels", p.name): p for p in wheels.glob("*")})

    # Fixed order and dates, so the same input always gives the same zip.
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w") as archive:
        for name in sorted(files):
            info = zipfile.ZipInfo(name.as_posix(), (1980, 1, 1, 0, 0, 0))
            info.external_attr = 0o644 << 16
            archive.writestr(info, files[name].read_bytes())
