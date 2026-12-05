"""Optional bundler: inlines styles.css, app.js, and assets/* into a single standalone HTML file."""
import base64
import mimetypes
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT_HTML = ROOT / "undangan-dina-yofi-standalone.html"


def to_data_uri(path: Path) -> str:
    mime, _ = mimetypes.guess_type(path.name)
    if not mime:
        mime = "application/octet-stream"
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def main() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "styles.css").read_text(encoding="utf-8")
    js = (ROOT / "app.js").read_text(encoding="utf-8")

    # Inline assets referenced in HTML & JS
    assets_dir = ROOT / "assets"
    for asset in sorted(assets_dir.iterdir()):
        if asset.is_file():
            rel = f"assets/{asset.name}"
            uri = to_data_uri(asset)
            html = html.replace(f'"{rel}"', f'"{uri}"').replace(f"'{rel}'", f"'{uri}'")
            js = js.replace(f"'{rel}'", f"'{uri}'").replace(f'"{rel}"', f'"{uri}"')

    html = html.replace('<link rel="stylesheet" href="styles.css" />', f"<style>\n{css}\n</style>")
    html = html.replace('<script src="app.js"></script>', f"<script>\n{js}\n</script>")
    OUT_HTML.write_text(html, encoding="utf-8")
    print(f"Bundled standalone HTML -> {OUT_HTML} ({OUT_HTML.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
