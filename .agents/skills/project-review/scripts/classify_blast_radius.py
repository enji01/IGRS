#!/usr/bin/env python3
"""
classify_blast_radius.py
Deterministik Blast-Radius & Tri-Track Routing Classifier (Stdlib Only)
Bagian dari FORGE Constitution Engine - Standard Library murni (sys, os, subprocess, json).

Kegunaan:
Menganalisis file yang dimodifikasi (via git diff + git status --porcelain -uall atau argumen CLI)
dan mengklasifikasikan:
1. Dimensi terdampak: Backend, Frontend/Mobile UI, Database Schema/Seeder, Config/Deps.
2. Stack UI terdeteksi: web, mobile_flutter, mixed, atau none.
3. Jalur Four-Tier Audit (Jalur 1: Pure BE, Jalur 2: FE Logic-Only, Jalur 3: Active Visual UI / Mobile,
   serta Jalur Campuran / Fullstack).
"""

import sys
import os
import subprocess
import json

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

# Pola ekstensi & direktori untuk klasifikasi deterministik
WEB_UI_EXTENSIONS = {'.jsx', '.tsx', '.vue', '.svelte', '.astro', '.html', '.css', '.scss', '.sass', '.less'}
UI_EXTENSIONS = WEB_UI_EXTENSIONS
UI_DIRS = {'components', 'views', 'pages', 'screens', 'widgets', 'ui', 'styles', 'layouts', 'theme', 'themes'}

FLUTTER_VISUAL_DIRS = {'pages', 'screens', 'views', 'widgets', 'components', 'theme', 'themes', 'ui', 'layouts'}
FLUTTER_VISUAL_SUFFIXES = (
    '_page.dart', '_screen.dart', '_view.dart', '_widget.dart',
    '_dialog.dart', '_sheet.dart', '_card.dart', '_tile.dart',
    '_theme.dart', '_colors.dart', '_typography.dart', '_spacing.dart',
)
FLUTTER_VISUAL_FILES = {'app.dart', 'main.dart'}

BE_EXTENSIONS = {'.py', '.php', '.java', '.go', '.rs', '.rb', '.cs'}
BE_DIRS = {'api', 'controllers', 'services', 'repositories', 'models', 'routes', 'middlewares', 'handlers', 'filters', 'traits', 'exceptions'}

DB_PATTERNS = {'migration', 'migrations', 'seeder', 'seeders', 'seeds', 'schema.prisma', 'schema.sql', 'schema.ts', 'drizzle', 'typeorm', 'entity', 'entities'}
CONFIG_PATTERNS = {
    'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'tsconfig.json',
    'composer.json', 'composer.lock', 'pubspec.yaml', 'pubspec.lock', 'analysis_options.yaml',
    'androidmanifest.xml', 'info.plist', 'requirements.txt', 'pyproject.toml',
    'cargo.toml', 'go.mod', 'phpunit.xml', 'phpunit.xml.dist', 'phpunit.dist.xml',
    '.gitignore', '.env.example',
}


def _parse_porcelain_line(line):
    """Ekstrak path file dari 1 baris `git status --porcelain -uall` secara aman."""
    if len(line) < 4:
        return None
    raw_path = line[3:]
    if ' -> ' in raw_path:
        raw_path = raw_path.split(' -> ', 1)[1]
    raw_path = raw_path.strip()
    if raw_path.startswith('"') and raw_path.endswith('"') and len(raw_path) >= 2:
        raw_path = raw_path[1:-1]
    return raw_path or None


def get_git_diff_files(base_ref=None):
    """Mengambil daftar file yang berubah via git diff + git status --porcelain -uall."""
    try:
        files = []
        seen = set()

        def _add(path):
            norm = path.replace('\\', '/').strip()
            if norm and norm not in seen:
                seen.add(norm)
                files.append(norm)

        diff_cmd = ['git', '-c', 'core.quotepath=false', 'diff', '--name-only', base_ref or 'HEAD']
        res = subprocess.run(diff_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace', check=False)
        for line in res.stdout.splitlines():
            _add(line.strip())

        # -uall WAJIB agar folder untracked (mis. proyek greenfield mobile/, backend/app/) diekspansi hingga tiap berkas!
        status_cmd = ['git', '-c', 'core.quotepath=false', 'status', '--porcelain', '-uall']
        status_res = subprocess.run(status_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace', check=False)
        for line in status_res.stdout.splitlines():
            parsed = _parse_porcelain_line(line)
            if parsed:
                _add(parsed)

        return files
    except Exception as e:
        sys.stderr.write(f"Warning: gagal menjalankan git ({e}). Menggunakan argumen CLI jika ada.\n")
        return []


def _is_flutter_visual_dart(parts, filename):
    """Deteksi apakah berkas .dart menyentuh layer visual/presentasi UI Flutter."""
    # File test Flutter bukan delta visual produksi
    if 'test' in parts or filename.endswith('_test.dart'):
        return False
    if filename in FLUTTER_VISUAL_FILES:
        return True
    if any(filename.endswith(sfx) for sfx in FLUTTER_VISUAL_SUFFIXES):
        return True
    if any(d in parts for d in FLUTTER_VISUAL_DIRS):
        return True
    return False


def classify_files(file_list):
    ui_files = []
    visual_ui_files = []
    web_ui_hits = 0
    flutter_ui_hits = 0
    be_files = []
    db_files = []
    config_files = []
    other_files = []

    has_dart_in_batch = any(x.replace('\\', '/').lower().endswith('.dart') for x in file_list)

    for f in file_list:
        normalized = f.replace('\\', '/').lower()
        parts = [p for p in normalized.split('/') if p]
        filename = parts[-1] if parts else normalized
        _, ext = os.path.splitext(filename)

        is_categorized = False

        # Boilerplate web/index.html milik `flutter create` jangan dikira proyek Web HTML/JS terpisah
        if has_dart_in_batch and (normalized == 'web/index.html' or normalized.endswith('/web/index.html')):
            config_files.append(f)
            continue

        # Cek Database (migrasi, seeder, skema)
        if any(db_kw in normalized for db_kw in DB_PATTERNS):
            db_files.append(f)
            is_categorized = True

        # Cek Config
        if filename in CONFIG_PATTERNS or any(normalized.endswith('/' + cfg) for cfg in CONFIG_PATTERNS):
            config_files.append(f)
            is_categorized = True

        # Cek Mobile/Flutter (.dart) terlebih dahulu agar folder models/repositories di mobile/ tidak salah masuk BE
        if ext == '.dart':
            ui_files.append(f)
            flutter_ui_hits += 1
            if _is_flutter_visual_dart(parts, filename):
                visual_ui_files.append(f)
            is_categorized = True
        else:
            # Cek Web UI
            if ext in WEB_UI_EXTENSIONS or any(ui_dir in parts for ui_dir in UI_DIRS):
                ui_files.append(f)
                web_ui_hits += 1
                if ext in WEB_UI_EXTENSIONS:
                    visual_ui_files.append(f)
                is_categorized = True

            # Cek Backend
            if ext in BE_EXTENSIONS or any(be_dir in parts for be_dir in BE_DIRS):
                be_files.append(f)
                is_categorized = True

        if not is_categorized:
            # Fallback untuk ts/js
            if ext in {'.ts', '.js'}:
                if any(kw in normalized for kw in ['hook', 'context', 'store', 'view', 'component']):
                    ui_files.append(f)
                    web_ui_hits += 1
                else:
                    be_files.append(f)
            else:
                other_files.append(f)

    # Identifikasi UI stack
    if web_ui_hits > 0 and flutter_ui_hits > 0:
        ui_stack = "mixed"
    elif flutter_ui_hits > 0:
        ui_stack = "mobile_flutter"
    elif web_ui_hits > 0:
        ui_stack = "web"
    else:
        ui_stack = "none"

    has_be = (len(be_files) > 0) or (len(db_files) > 0)
    is_fullstack = has_be and (len(ui_files) > 0)

    # Tentukan Jalur Audit Tri-Track (+ Campuran Fullstack & Mobile Flutter)
    if len(ui_files) == 0:
        recommended_track = 1
        track_name = "Jalur 1 (Pure Backend - Zero UI Footprint)"
        track_description = "Bypass Tier 4 Visual/Playwright. Fokus Tier 1 (Lint), Tier 2 (Test), Tier 3 (Build), dan Gerbang OpenAPI bila menyentuh API."
    elif len(visual_ui_files) > 0:
        recommended_track = 3
        if ui_stack == "mobile_flutter":
            core_name = "Jalur 3 Mobile/Flutter (Active Visual UI)"
            track_description = (
                "Gunakan Tier 4 Jalur Mobile/Flutter: `flutter analyze`, `flutter test` (Widget/Golden Test 5 state wajib), "
                "dan Static Visual Inspection. Lewati `finish_lint.py` (Web-only) & JANGAN wajibkan Playwright npm."
            )
        else:
            core_name = "Jalur 3 (Active Visual & Interactive UI)"
            track_description = (
                "Wajib `finish_lint.py`, bukti tangkapan layar Playwright (1280x680 & 375x667), uji tabrakan Navbar, "
                "dan cek Light/Dark mode (atau Fallback Static Inspection bila Playwright belum terpasang)."
            )
        track_name = f"Jalur Campuran / Fullstack (Jalur 1 Backend + {core_name})" if is_fullstack else core_name
    else:
        recommended_track = 2
        core_name = "Jalur 2 (Frontend Refactor / Logic-Only - Zero Visual Delta)"
        track_name = f"Jalur Campuran / Fullstack (Jalur 1 Backend + {core_name})" if is_fullstack else core_name
        track_description = "Static code verification + Human-in-the-Loop Checklist tanpa wajib Playwright visual screenshot."

    return {
        "total_files": len(file_list),
        "recommended_track": recommended_track,
        "is_fullstack": is_fullstack,
        "ui_stack": ui_stack,
        "track_name": track_name,
        "track_description": track_description,
        "blast_radius": {
            "ui_count": len(ui_files),
            "visual_ui_count": len(visual_ui_files),
            "be_count": len(be_files),
            "db_count": len(db_files),
            "config_count": len(config_files),
            "other_count": len(other_files),
        },
        "breakdown": {
            "ui_files": ui_files,
            "be_files": be_files,
            "db_files": db_files,
            "config_files": config_files,
            "other_files": other_files,
        },
    }


def main():
    args = sys.argv[1:]
    as_json = False
    base_ref = None
    cli_files = []

    i = 0
    while i < len(args):
        arg = args[i]
        if arg == '--json':
            as_json = True
        elif arg == '--base' and i + 1 < len(args):
            base_ref = args[i + 1]
            i += 1
        elif not arg.startswith('--'):
            cli_files.append(arg)
        i += 1

    files = cli_files if cli_files else get_git_diff_files(base_ref=base_ref)
    analysis = classify_files(files)

    if as_json:
        print(json.dumps(analysis, indent=2, ensure_ascii=False))
        return

    # Output Markdown Ramah Mentor (Bottom Line First!)
    print(f"**Vonis Jalur Audit: {analysis['track_name']}**")
    print(f"👉 *{analysis['track_description']}*\n")
    print("### 📊 Ringkasan Radius Ledakan (Blast Radius)")
    print(f"- Total Berkas Terdampak: **{analysis['total_files']}** | UI Stack: `{analysis['ui_stack']}`")
    print(f"- Berkas UI: {analysis['blast_radius']['ui_count']} (Visual langsung: {analysis['blast_radius']['visual_ui_count']})")
    print(f"- Berkas Backend/Logic: {analysis['blast_radius']['be_count']}")
    print(f"- Berkas DB/Migrasi: {analysis['blast_radius']['db_count']}")
    print(f"- Berkas Konfigurasi: {analysis['blast_radius']['config_count']}")
    print()

    if analysis['total_files'] > 0:
        print("### 📁 Rincian Berkas")
        for category, file_items in analysis['breakdown'].items():
            if file_items:
                print(f"**{category.replace('_', ' ').title()}:**")
                for f in file_items:
                    print(f"  - `{f}`")


if __name__ == '__main__':
    main()
