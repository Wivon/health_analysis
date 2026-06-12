#!/usr/bin/env python3
"""Extract daily dietary totals from Apple Health export.xml into app/nutrition_data.js."""
import json
import re
import xml.sax
from collections import defaultdict
from pathlib import Path

EXPORT = Path(__file__).parent / "data" / "export.xml"
OUT = Path(__file__).parent / "app" / "nutrition_data.js"

PREFIX = "HKQuantityTypeIdentifierDietary"


class DietaryHandler(xml.sax.ContentHandler):
    def __init__(self):
        super().__init__()
        # days[date][nutrient] = summed value
        self.days = defaultdict(lambda: defaultdict(float))
        self.units = {}

    def startElement(self, name, attrs):
        if name != "Record":
            return
        rtype = attrs.get("type", "")
        if not rtype.startswith(PREFIX):
            return
        try:
            value = float(attrs["value"])
        except (KeyError, ValueError):
            return
        nutrient = rtype[len(PREFIX):]
        date = attrs["startDate"][:10]  # local date from "YYYY-MM-DD HH:MM:SS +ZZZZ"
        self.days[date][nutrient] += value
        unit = attrs.get("unit")
        if unit:
            self.units[nutrient] = unit


def main():
    handler = DietaryHandler()
    parser = xml.sax.make_parser()
    parser.setFeature(xml.sax.handler.feature_external_ges, False)
    parser.setContentHandler(handler)
    parser.parse(str(EXPORT))

    days = {d: {n: round(v, 4) for n, v in nuts.items()}
            for d, nuts in sorted(handler.days.items())}
    payload = {"units": handler.units, "days": days}

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("const NUTRITION_DATA = " + json.dumps(payload) + ";\n")
    print(f"Wrote {OUT} — {len(days)} days, {len(handler.units)} nutrients "
          f"({min(days)} to {max(days)})")


if __name__ == "__main__":
    main()
