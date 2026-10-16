"""Rewrites the Size column of README.md from the compiled files in out/, so the table never drifts from the build."""
import re
from pathlib import Path

HERE = Path(__file__).parent
readme = HERE / "README.md"
sizes = {p.stem: p.stat().st_size / 1024 for p in (HERE / "out").rglob("*.riv")}
lines = []
for line in readme.read_text().splitlines():
    m = re.match(r"\| [^|]+ \| ([a-z-]+) \|", line)
    if m and m.group(1) in sizes:
        line = re.sub(r"\| [0-9.]+ KB \|$", f"| {sizes[m.group(1)]:.1f} KB |", line)
    lines.append(line)
readme.write_text("\n".join(lines) + "\n")
missing = [p for p in sizes if f"| {p} |" not in readme.read_text()]
print("synced", len(sizes), "missing", missing)
