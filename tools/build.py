from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def build():
    html = (ROOT / "src/index.html").read_bytes()
    for token, source in [(b"@@STYLE@@", "src/styles/core.css"), (b"@@SCRIPT@@", "src/js/app.js")]:
        if html.count(token) != 1:
            raise ValueError(f"Expected exactly one {token!r} placeholder")
        html = html.replace(token, (ROOT / source).read_bytes(), 1)
    output = ROOT / "dist/habit-grid.html"
    output.parent.mkdir(exist_ok=True)
    output.write_bytes(html)
    return output

if __name__ == "__main__":
    print(f"Built {build()}")
