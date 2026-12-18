#!/usr/bin/env python3
"""build_data.py — Régénère assets/js/data.js depuis data/*.json.

Garde une source unique de vérité : le site n'embarque jamais de données
saisies à la main. Valide le corpus contre le schéma Pydantic avant d'écrire.

Usage : python3 scripts/build_data.py
"""
from __future__ import annotations
import hashlib
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "schema"))

from schema_heritage import RichardAdjahoHeritage  # noqa: E402


def main() -> None:
    heritage = json.loads((ROOT / "data" / "richard_adjaho_heritage.json").read_text(encoding="utf-8"))
    photos = json.loads((ROOT / "data" / "photos_catalog.json").read_text(encoding="utf-8"))

    # Validation stricte avant embarquement
    RichardAdjahoHeritage.model_validate(heritage)
    print("Schéma Pydantic : VALIDE ✓")

    # Intégrité : chaque photo publiée doit correspondre octet pour octet à
    # l'empreinte SHA-256 relevée lors de sa collecte. Sinon, pas de publication.
    erreurs = []
    for p in photos["photos"]:
        if not p.get("fichier_local"):
            continue
        fichier = ROOT / p["fichier_local"]
        if not fichier.is_file():
            erreurs.append(f"rang {p['rang']} : fichier absent ({p['fichier_local']})")
        elif hashlib.sha256(fichier.read_bytes()).hexdigest() != p.get("sha256"):
            erreurs.append(f"rang {p['rang']} : empreinte SHA-256 différente ({p['fichier_local']})")
    if erreurs:
        sys.exit("Intégrité des photos : ÉCHEC\n  " + "\n  ".join(erreurs))
    n = sum(1 for p in photos["photos"] if p.get("fichier_local"))
    print(f"Intégrité des photos : {n} empreintes SHA-256 conformes ✓")

    out = (
        "// GÉNÉRÉ PAR scripts/build_data.py — NE PAS ÉDITER À LA MAIN.\n"
        f"// Source : data/richard_adjaho_heritage.json + data/photos_catalog.json (build du {date.today().isoformat()})\n"
        f"window.HERITAGE = {json.dumps(heritage, ensure_ascii=False, indent=1)};\n"
        f"window.PHOTOS = {json.dumps(photos, ensure_ascii=False, indent=1)};\n"
    )
    dest = ROOT / "assets" / "js" / "data.js"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(out, encoding="utf-8")
    print(f"Écrit : {dest.relative_to(ROOT)} ({len(out)//1024} Ko)")


if __name__ == "__main__":
    main()
