from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

SCRIPT_ORDER = (
    'src/js/core/scope-start.js',
    'src/js/security/workspace-crypto.js',
    'src/js/security/startup.js',
    'src/js/core/state-and-habit-metrics.js',
    'src/js/modules/telemetry.js',
    'src/js/modules/habit-matrix.js',
    'src/js/storage/sync.js',
    'src/js/modules/daily-objectives.js',
    'src/js/modules/analytics.js',
    'src/js/modules/focus.js',
    'src/js/modules/journal.js',
    'src/js/ui/navigation.js',
    'src/js/modules/missions.js',
    'src/js/storage/snapshots.js',
    'src/js/security/inactivity.js',
    'src/js/modules/productivity.js',
    'src/js/ui/calendar-and-commands.js',
    'src/js/core/initialize.js',
    'src/js/storage/conflict-and-mission-controls.js',
    'src/js/ui/dashboard-and-backups.js',
    'src/js/ui/archive-and-calendar.js',
    'src/js/modules/tasks.js',
    'src/js/ui/daily-checkin.js',
    'src/js/security/workspace-controls.js',
    'src/js/core/scope-end.js',
)

def read_source(path):
    return (ROOT / path).read_bytes().replace(b"\r\n", b"\n")


def assemble_script():
    return b"".join(read_source(path) for path in SCRIPT_ORDER)

def build():
    html = read_source("src/index.html")
    for token, source in [(b"@@STYLE@@", "src/styles/core.css"), (b"@@SCRIPT@@", "src/js/app.js")]:
        if html.count(token) != 1:
            raise ValueError(f"Expected exactly one {token!r} placeholder")
        html = html.replace(
            token,
            assemble_script() if token == b"@@SCRIPT@@" else read_source(source),
            1,
        )
    output = ROOT / "dist/habit-grid.html"
    output.parent.mkdir(exist_ok=True)
    output.write_bytes(html)
    return output

if __name__ == "__main__":
    print(f"Built {build()}")
