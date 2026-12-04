"""Build preview screening data from the PAN December 2024 workbook and EU active-substance export."""
import argparse
import hashlib
import json
import re
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree

PAN_SHA256 = "7180e2fb417c9e462488b6e1f3695b9ec59649d0647464029cc95c55593a8df1"
PAN_SOURCE = "https://pan-international.org/pan-international-consolidated-list-of-%20banned-pesticides/"
NAMESPACE = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
# F through EW in the pinned workbook. "-" omits nonapproval and voluntary withdrawal columns.
PAN_COLUMNS = """
AL AO AG AR AM AU BH BD BB BY BZ BJ BT BO BA BW BR BF BI CV KH CM CA CF TD CL CN CO CG CD CK CR CI CU DM DO EC EG SV GQ ER SZ ET EU - FR
FJ GA GM GE GH GD GT GN GW GY HN IN ID IR IQ IL JM JP JO KZ KE KP KR KW KG LA LB LS LR LY LI LU MG MW MY MV ML MR MU MX MD MN ME MA MZ MM
NA NP NZ NI NE NG MK NO OM PK PS PA PG PY PE PH QA RU RW KN LC WS ST SA SN RS SL SG ZA LK SD SR SE CH SY TW TZ TH TG TO TT TN TR UG AE GB -
UY US - VU VE VN YE ZM ZW
""".split()
COUNTRIES = """
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL
CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW
GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME
MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY
QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US
UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
""".split()


def column_number(label):
    result = 0
    for letter in re.match(r"[A-Z]+", label).group():
        result = result * 26 + ord(letter) - 64
    return result


def norm(name):
    return unicodedata.normalize("NFKC", name).strip().casefold()


def cas_numbers(text):
    return re.findall(r"(?<!\d)\d{2,7}-\d{2}-\d(?!\d)", text or "")


def read_pan(workbook):
    if hashlib.sha256(workbook.read_bytes()).hexdigest() != PAN_SHA256:
        raise ValueError("Workbook differs from the reviewed December 2024 edition; review column mappings first.")
    with zipfile.ZipFile(workbook) as archive:
        strings = ["".join(cell.itertext()) for cell in ElementTree.fromstring(archive.read("xl/sharedStrings.xml"))]
        sheet = ElementTree.fromstring(archive.read("xl/worksheets/sheet1.xml"))
    rows = []
    for row in sheet.findall(".//s:row", NAMESPACE):
        values = {}
        for cell in row:
            value = cell.find("s:v", NAMESPACE)
            if value is not None and value.text:
                values[column_number(cell.attrib["r"])] = strings[int(value.text)] if cell.attrib.get("t") == "s" else value.text
        rows.append(values)
    assert len(PAN_COLUMNS) == column_number("EW") - 5
    assert rows[0][6].strip() == "ALBANIA" and rows[0][column_number("EW")] == "ZIMBABWE"
    return rows[2:]


def build(workbook, active_export):
    by_cas = defaultdict(set)
    by_name = defaultdict(set)
    for line in active_export.open(encoding="utf-8-sig"):
        if not line.strip():
            continue
        row = json.loads(line)
        identifier = "eu-" + str(row["substance_id"])
        by_name[norm(row["substance_name"])].add(identifier)
        for number in cas_numbers(row["as_cas_number"]):
            by_cas[number].add(identifier)
    added = {}
    countries = {code: set() for code in PAN_COLUMNS if code != "-"}
    for row in read_pan(workbook):
        name = row.get(2, "").strip()
        if not name or not any(row.get(i) in {"1", "27"} and code != "-" for i, code in enumerate(PAN_COLUMNS, 6)):
            continue
        cas = cas_numbers(row.get(1))
        names = by_name[norm(name)]
        candidates = set.union(*(by_cas[number] for number in cas)) if cas else set()
        if len(cas) == 1 and len(candidates) == 1:
            identifier = next(iter(candidates))
        elif len(names) == 1 and (not cas or bool(names & candidates)):
            identifier = next(iter(names))
        else:
            # Preserve an unresolved group or separate active ingredient without guessing an alias.
            identifier = "pan-" + hashlib.sha256((norm(name) + "|" + ",".join(sorted(cas))).encode()).hexdigest()[:16]
            added[identifier] = {"id": identifier, "name": name, "cas": ", ".join(cas)}
        for i, code in enumerate(PAN_COLUMNS, 6):
            if code != "-" and row.get(i) == ("27" if code == "EU" else "1"):
                countries[code].add(identifier)
    return {
        "source": PAN_SOURCE,
        "edition": "2024-12",
        "destinations": COUNTRIES,
        "substances": sorted(added.values(), key=lambda item: item["name"].casefold()),
        "reportedRestrictions": {code: sorted(ids) for code, ids in sorted(countries.items())},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pan_workbook", type=Path)
    parser.add_argument("eu_active_export", type=Path)
    args = parser.parse_args()
    data = build(args.pan_workbook, args.eu_active_export)
    output = Path(__file__).resolve().parents[1] / "src/lib/operations/geofencing-restrictions.json"
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(data['reportedRestrictions'])} jurisdictions, {sum(map(len, data['reportedRestrictions'].values()))} reported matches, {len(data['substances'])} extra substance records.")
