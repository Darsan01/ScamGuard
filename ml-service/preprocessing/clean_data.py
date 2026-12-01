"""Create redacted, source-labelled records and a preprocessing decision report."""

from __future__ import annotations

import json

if __package__:
    from .data_utils import (
        PROCESSED_DIR,
        build_cleaned_records,
        load_datasets,
        write_json,
    )
else:
    from data_utils import (
        PROCESSED_DIR,
        build_cleaned_records,
        load_datasets,
        write_json,
    )


def main() -> None:
    raw = load_datasets()
    cleaned, report = build_cleaned_records(raw)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    output_path = PROCESSED_DIR / "cleaned_records.csv"
    cleaned.to_csv(output_path, index=False)
    report_path = PROCESSED_DIR / "preprocessing_decisions.json"
    write_json(report_path, report)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    print(f"Redacted processed records: {output_path}")
    print(f"Preprocessing report: {report_path}")


if __name__ == "__main__":
    main()
