"""Download the two source datasets from their official repositories."""

from __future__ import annotations

import argparse
import hashlib
import json
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

if __package__:
    from .data_utils import RAW_DIR, REPORTS_DIR, MENDELEY_ARCHIVE, UCI_ARCHIVE
else:
    from data_utils import RAW_DIR, REPORTS_DIR, MENDELEY_ARCHIVE, UCI_ARCHIVE


MENDELEY_API = "https://data.mendeley.com/api/datasets/f45bkkt8pr/files"
UCI_DOWNLOAD = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"
MENDELEY_SOURCE = "https://data.mendeley.com/datasets/f45bkkt8pr/1"
UCI_SOURCE = "https://archive.ics.uci.edu/dataset/228/sms+spam+collection"


def _download(url: str, destination: Path, force: bool) -> str:
    if destination.exists() and not force:
        with zipfile.ZipFile(destination) as archive:
            corrupt_entry = archive.testzip()
        if corrupt_entry:
            raise ValueError(
                f"Archive {destination.name} contains a corrupt member: {corrupt_entry}"
            )
        return hashlib.sha256(destination.read_bytes()).hexdigest()

    temporary = destination.with_suffix(destination.suffix + ".part")
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "ScamGuard-AI-Research-Pipeline/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        payload = response.read()
    temporary.write_bytes(payload)
    try:
        with zipfile.ZipFile(temporary) as archive:
            if not archive.namelist():
                raise ValueError(f"Downloaded archive is empty: {destination.name}")
    except (zipfile.BadZipFile, OSError):
        temporary.unlink(missing_ok=True)
        raise
    temporary.replace(destination)
    return hashlib.sha256(payload).hexdigest()


def acquire(force: bool = False) -> dict[str, Any]:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    api_request = urllib.request.Request(
        MENDELEY_API,
        headers={
            "User-Agent": "ScamGuard-AI-Research-Pipeline/1.0",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(api_request, timeout=30) as response:
        mendeley_files = json.load(response)
    dataset_file = next(
        (item for item in mendeley_files if item.get("filename") == "Dataset_5971.zip"),
        None,
    )
    if dataset_file is None:
        raise RuntimeError(
            "The public Mendeley file listing no longer contains Dataset_5971.zip; "
            "download the dataset manually from the source page."
        )

    mendeley_file_url = dataset_file["content_details"]["download_url"]
    if not mendeley_file_url.startswith("https://data.mendeley.com/public-files/"):
        raise RuntimeError("Mendeley returned an unexpected download host")
    mendeley_sha256 = _download(
        mendeley_file_url, RAW_DIR / MENDELEY_ARCHIVE, force
    )
    expected_sha256 = dataset_file["content_details"].get("sha256_hash")
    if expected_sha256 and mendeley_sha256.casefold() != expected_sha256.casefold():
        raise RuntimeError("Mendeley archive SHA-256 does not match publisher metadata")

    uci_sha256 = _download(UCI_DOWNLOAD, RAW_DIR / UCI_ARCHIVE, force)
    manifest = {
        "manifest_generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "license": "CC BY 4.0",
        "datasets": [
            {
                "dataset": "SMS PHISHING DATASET FOR MACHINE LEARNING AND PATTERN RECOGNITION",
                "authors": ["Sandhya Mishra", "Devpriya Soni"],
                "source": MENDELEY_SOURCE,
                "doi": "10.17632/f45bkkt8pr.1",
                "publication_date": "2022-06-20",
                "downloaded_at_utc": datetime.fromtimestamp(
                    (RAW_DIR / MENDELEY_ARCHIVE).stat().st_mtime,
                    timezone.utc,
                ).isoformat(),
                "publisher_reported_records": 5971,
                "publisher_reported_labels": {
                    "ham": 4844,
                    "spam": 489,
                    "smishing": 638,
                },
                "archive": MENDELEY_ARCHIVE,
                "sha256": mendeley_sha256,
                "publisher_sha256": expected_sha256,
            },
            {
                "dataset": "SMS Spam Collection",
                "authors": ["Tiago Almeida", "Jos Hidalgo"],
                "source": UCI_SOURCE,
                "doi": "10.24432/C5CC84",
                "publication_date": "2011",
                "donated_to_uci": "2012-06-21",
                "downloaded_at_utc": datetime.fromtimestamp(
                    (RAW_DIR / UCI_ARCHIVE).stat().st_mtime,
                    timezone.utc,
                ).isoformat(),
                "publisher_reported_records": 5574,
                "archive": UCI_ARCHIVE,
                "sha256": uci_sha256,
            },
        ],
        "data_handling": (
            "Archives are stored locally under datasets/raw and must not be committed. "
            "Messages are treated as untrusted text; embedded URLs are not visited."
        ),
    }
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path = REPORTS_DIR / "dataset_acquisition_manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--force",
        action="store_true",
        help="redownload archives even when local copies already exist",
    )
    arguments = parser.parse_args()
    manifest = acquire(force=arguments.force)
    print(f"Acquired {len(manifest['datasets'])} dataset archives.")
    for dataset in manifest["datasets"]:
        print(f"- {dataset['dataset']}: {dataset['archive']} ({dataset['sha256']})")
    print(f"Manifest: {REPORTS_DIR / 'dataset_acquisition_manifest.json'}")


if __name__ == "__main__":
    main()
