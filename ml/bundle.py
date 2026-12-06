"""Assemble la page hors ligne après régénération du catalogue."""
from pathlib import Path
root = Path(__file__).resolve().parents[1]
web = root / "web"
page = (web / "index.html").read_text()
page = page.replace('<link rel="stylesheet" href="style.css">', '<style>' + (web / "style.css").read_text() + '</style>')
for name in ["catalog", "router", "app"]:
    page = page.replace(f'<script src="{name}.js"></script>', '<script>' + (web / f"{name}.js").read_text() + '</script>')
(root / "ClairRoute.html").write_text(page)
