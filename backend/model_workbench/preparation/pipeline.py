"""Immutable connector snapshot -> reviewed, grouped splits -> training-only views."""
from __future__ import annotations
import hashlib
import io
import json
import math
import os
from pathlib import Path
import random
import re
import shutil
import unicodedata
import uuid
from PIL import Image, ImageOps, UnidentifiedImageError
from .images import augment, phash, quality_flags, standardize


class PreparationError(ValueError):
    pass


class ReviewRequired(PreparationError):
    def __init__(self, review_path):
        self.review_path = Path(review_path)
        super().__init__(f"Human review required; see {self.review_path}")


def require(condition, message):
    if not condition:
        raise PreparationError(message)


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def valid_id(value):
    try:
        return isinstance(value, str) and str(uuid.UUID(value)) == value
    except (ValueError, AttributeError):
        return False


def safe(root, *parts):
    root = Path(root).absolute()
    for ancestor in (root, *root.parents):
        require(not ancestor.is_symlink() and not (hasattr(ancestor, "is_junction") and ancestor.is_junction()), "Linked directories are not supported")
    path = root
    for part in parts:
        require(isinstance(part, str) and part not in ("", ".", "..") and "/" not in part and "\\" not in part, "Unsafe dataset path")
        path = path / part
        require(not path.is_symlink() and not (hasattr(path, "is_junction") and path.is_junction()), "Linked dataset path")
    require(path.resolve().is_relative_to(root.resolve()), "Unsafe dataset path")
    return path


def website_manifest_hash(manifest):
    # Reproduce the website parseManifest field order, independent of connector's sorted JSON.
    ordered = {"version": manifest["version"], "draftId": manifest["draftId"], "revision": manifest["revision"], "varieties": []}
    for variety in manifest["varieties"]:
        ordered["varieties"].append({"id": variety["id"], "name": variety["name"], "images": [
            {key: image[key] for key in ("id", "name", "type", "size", "width", "height", "sha256")}
            for image in variety["images"]]})
    return sha(json.dumps(ordered, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))


def read_source(directory):
    metadata_path = safe(directory, "manifest.json")
    require(metadata_path.stat().st_size <= 512 * 1024, "Oversized source manifest")
    metadata = json.loads(metadata_path.read_bytes())
    require(valid_id(metadata.get("jobId")), "Invalid source job ID")
    manifest = metadata.get("manifest", {})
    require(manifest.get("version") == 1 and valid_id(manifest.get("draftId")), "Invalid source manifest")
    require(type(manifest.get("revision")) is int and 0 <= manifest["revision"] <= 9007199254740991, "Invalid revision")
    varieties = manifest.get("varieties")
    require(isinstance(varieties, list) and 1 <= len(varieties) <= 50, "Invalid class list")
    ids, names, count, size = {manifest["draftId"]}, set(), 0, 0
    for variety in varieties:
        require(valid_id(variety.get("id")) and variety["id"] not in ids, "Invalid class ID")
        ids.add(variety["id"])
        name = variety.get("name")
        require(isinstance(name, str) and 0 < len(name) <= 80 and not any(ord(c) < 32 for c in name), "Invalid class name")
        require(name == " ".join(unicodedata.normalize("NFKC", name).split()) and name.lower() not in names, "Noncanonical class name")
        names.add(name.lower())
        require(isinstance(variety.get("images"), list) and len(variety["images"]) > 0, "Missing class images")
        for image in variety["images"]:
            require(valid_id(image.get("id")) and image["id"] not in ids, "Invalid image ID")
            ids.add(image["id"])
            require(isinstance(image.get("name"), str) and len(image["name"]) <= 512, "Invalid image name")
            require(image.get("type") in {"image/png", "image/jpeg", "image/webp"}, "Unsupported source type")
            require(type(image.get("size")) is int and 0 < image["size"] <= 10 * 1024 ** 2, "Invalid source size")
            require(all(type(image.get(k)) is int and 64 <= image[k] <= 8192 for k in ("width", "height")) and image["width"] * image["height"] <= 25_000_000, "Invalid source dimensions")
            require(isinstance(image.get("sha256"), str) and re.fullmatch(r"[0-9a-f]{64}", image["sha256"]), "Invalid source checksum")
            count += 1
            size += image["size"]
    require(count <= 500 and size <= 200 * 1024 ** 2, "Dataset exceeds source limits")
    require(website_manifest_hash(manifest) == metadata.get("manifestSha256"), "Source manifest checksum mismatch")
    return metadata


def load_decisions(decisions):
    if decisions is None:
        return {"images": {}, "pairs": {}, "groups": {}}
    if isinstance(decisions, (str, Path)):
        path = Path(decisions)
        require(path.stat().st_size <= 512 * 1024, "Oversized review decisions")
        decisions = json.loads(path.read_bytes())
    require(isinstance(decisions, dict) and set(decisions) <= {"images", "pairs", "groups"}, "Invalid review decisions")
    result = {key: decisions.get(key, {}) for key in ("images", "pairs", "groups")}
    require(all(isinstance(value, dict) for value in result.values()), "Review maps must be objects")
    require(all(valid_id(key) and value in ("accept", "reject") for key, value in result["images"].items()), "Invalid image decision")
    require(all(isinstance(value, str) and 0 < len(value) <= 128 for value in result["groups"].values()), "Invalid capture group")
    return result


def inspect_source(directory, metadata):
    records, decoded = [], {}
    extensions = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}
    formats = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}
    for index, variety in enumerate(metadata["manifest"]["varieties"]):
        for original in variety["images"]:
            path = safe(directory, "images", variety["id"], original["id"] + "." + extensions[original["type"]])
            require(path.is_file() and path.stat().st_size == original["size"], "Missing or changed original file")
            data = path.read_bytes()
            require(sha(data) == original["sha256"], "Original checksum mismatch")
            record = {"id": original["id"], "classId": variety["id"], "classIndex": index,
                      "originalFilename": original["name"], "sha256": original["sha256"], "status": "valid"}
            try:
                with Image.open(io.BytesIO(data)) as opened:
                    require(opened.format == formats[original["type"]] and getattr(opened, "n_frames", 1) == 1, "Unsupported image format or animation")
                    require(opened.width * opened.height <= 25_000_000, "Decoded image exceeds pixel limit")
                    oriented = ImageOps.exif_transpose(opened)
                    require(oriented.size == (original["width"], original["height"]), "Decoded dimensions differ from manifest")
                    oriented.load()
                    record["phash"] = phash(oriented)
                    record["flags"], record["qualityMetrics"] = quality_flags(oriented)
                    decoded[original["id"]] = standardize(oriented)
            except (OSError, ValueError, Image.DecompressionBombError, UnidentifiedImageError) as error:
                record.update(status="rejected", reason="decode_or_format_validation", detail=type(error).__name__)
            records.append(record)
    return records, decoded


def review(records, decisions, threshold):
    ids = {record["id"] for record in records}
    require(set(decisions["images"]) <= ids and set(decisions["groups"]) <= ids, "Review references unknown image")
    pairs = []
    for offset, left in enumerate(records):
        if left["status"] == "rejected":
            continue
        for right in records[offset + 1:]:
            if right["status"] == "rejected":
                continue
            distance = (int(left["phash"], 16) ^ int(right["phash"], 16)).bit_count()
            exact = left["sha256"] == right["sha256"]
            if exact or distance <= threshold:
                first, second = sorted((left["id"], right["id"]))
                pairs.append({"id": first + ":" + second, "left": first, "right": second,
                              "distance": distance, "threshold": threshold, "exact": exact,
                              "crossClass": left["classId"] != right["classId"]})
    require(set(decisions["pairs"]) <= {pair["id"] for pair in pairs}, "Review references unknown duplicate pair")
    by_id = {record["id"]: record for record in records}
    for record in records:
        if record["status"] != "rejected" and decisions["images"].get(record["id"]) == "reject":
            record.update(status="rejected", reason="human_review")
    for pair in pairs:
        decision = decisions["pairs"].get(pair["id"])
        require(decision in (None, "keep_grouped", "reject_left", "reject_right"), "Invalid duplicate decision")
        if decision in ("reject_left", "reject_right"):
            by_id[pair["left" if decision == "reject_left" else "right"]].update(status="rejected", reason="exact_duplicate" if pair["exact"] else "human_duplicate_review", pairId=pair["id"])
        pair["decision"] = decision
    unresolved = [record["id"] for record in records if record["status"] != "rejected" and decisions["images"].get(record["id"]) != "accept"]
    for pair in pairs:
        if any(by_id[key]["status"] == "rejected" for key in (pair["left"], pair["right"])):
            continue
        if pair["crossClass"] or pair["exact"] or pair["decision"] != "keep_grouped":
            unresolved.append(pair["id"])
    return pairs, unresolved


SPLIT_RATIOS = {"training": .70, "validation": .15, "testing": .15}


def class_folders(varieties):
    """Use readable labels without risking path collisions or Windows device names."""
    reserved = {"con", "prn", "aux", "nul", *(f"com{n}" for n in range(1, 10)), *(f"lpt{n}" for n in range(1, 10))}
    result, used = {}, set()
    for variety in varieties:
        label = re.sub(r"[^\w-]+", "_", variety["name"], flags=re.UNICODE).strip("._")[:60] or "variety"
        folder = label
        if folder.casefold() in used or folder.casefold() in reserved:
            folder = f"{label[:50]}-{variety['id'][:8]}"
        require(folder.casefold() not in used, "Class folder collision")
        used.add(folder.casefold())
        result[variety["id"]] = folder
    return result


def split_summary(records, classes):
    def counts(items):
        result = {split: sum(item.get("split") == split for item in items) for split in SPLIT_RATIOS}
        total = sum(result.values())
        return {"originals": result, "percent": {key: round(value * 100 / total, 2) if total else 0 for key, value in result.items()},
                "groups": {key: len({item["groupId"] for item in items if item.get("split") == key}) for key in SPLIT_RATIOS}}
    accepted = [item for item in records if item["status"] != "rejected"]
    return {"targetPercent": {key: int(value * 100) for key, value in SPLIT_RATIOS.items()},
            "overall": counts(accepted), "classes": {cls["id"]: counts([item for item in accepted if item["classId"] == cls["id"]]) for cls in classes}}


def split_originals(records, pairs, decisions, seed, class_names=None):
    accepted = [record for record in records if record["status"] != "rejected"]
    parent = {record["id"]: record["id"] for record in accepted}
    def root(key):
        while parent[key] != key:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key
    def union(left, right):
        parent[root(right)] = root(left)
    for pair in pairs:
        if pair["left"] in parent and pair["right"] in parent:
            union(pair["left"], pair["right"])
    sessions = {}
    for record in accepted:
        session = decisions["groups"].get(record["id"])
        if session:
            if session in sessions:
                require(record["classId"] == sessions[session]["classId"], "Capture groups cannot cross class labels")
                union(record["id"], sessions[session]["id"])
            sessions[session] = record
    grouped_classes = {}
    for class_id in dict.fromkeys(record["classId"] for record in records):
        originals = [record for record in accepted if record["classId"] == class_id]
        groups = {}
        for record in originals:
            groups.setdefault(root(record["id"]), []).append(record)
        grouped_classes[class_id] = (originals, groups)
    missing = [f"{(class_names or {}).get(class_id, class_id)} ({len(groups)})"
               for class_id, (_, groups) in grouped_classes.items() if len(groups) < 3]
    require(not missing, "At least three independent original groups are required per class for training, validation and testing; insufficient: " + ", ".join(missing))
    for class_id, (originals, groups) in grouped_classes.items():
        keys = sorted(groups)
        random.Random(f"{seed}:{class_id}").shuffle(keys)
        # Reserve the smallest independent groups for holdout; the others start
        # in training. Ties follow the seeded shuffle, not source file order.
        keys.sort(key=lambda key: len(groups[key]))
        assigned = {key: "training" for key in keys}
        assigned[keys[0]], assigned[keys[1]] = "validation", "testing"
        training_groups = len(keys) - 2
        sizes = {key: len(items) for key, items in groups.items()}
        totals = {split: sum(sizes[key] for key in keys if assigned[key] == split) for split in SPLIT_RATIOS}
        targets = {split: len(originals) * ratio for split, ratio in SPLIT_RATIOS.items()}
        def error():
            return sum((totals[split] - targets[split]) ** 2 for split in SPLIT_RATIOS)
        while True:
            current = error()
            best = None
            for key in keys:
                if assigned[key] != "training" or training_groups <= 1:
                    continue
                for destination in ("validation", "testing"):
                    totals["training"] -= sizes[key]
                    totals[destination] += sizes[key]
                    candidate = error()
                    totals["training"] += sizes[key]
                    totals[destination] -= sizes[key]
                    if candidate < current - 1e-9 and (best is None or candidate < best[0] - 1e-9):
                        best = (candidate, key, destination)
            if best is None:
                break
            _, key, destination = best
            assigned[key] = destination
            training_groups -= 1
            totals["training"] -= sizes[key]
            totals[destination] += sizes[key]
        for key, items in groups.items():
            for record in items:
                record.update(split=assigned[key], groupId=min(item["id"] for item in items))


def prepare_dataset(dataset_dir, output_root, *, seed=42, decisions=None, train_target=55,
                    phash_threshold=6):
    """Build a reviewed immutable dataset; IDs and manifest labels are authoritative.

    Decisions: images {UUID: accept|reject}; pairs {sortedUUID:UUID:
    keep_grouped|reject_left|reject_right}; groups {UUID: capture-session-name}.
    Subject and label correctness require human confirmation for every image.
    """
    require(type(seed) is int and 0 <= seed < 2 ** 63, "Invalid random seed")
    require(type(train_target) is int and 1 <= train_target <= 500, "Invalid training target")
    require(type(phash_threshold) is int and 0 <= phash_threshold <= 64, "Invalid pHash threshold")
    source, output = Path(dataset_dir).absolute(), Path(output_root).absolute()
    safe(source)
    safe(output)
    require(not output.resolve().is_relative_to(source.resolve()) and not source.resolve().is_relative_to(output.resolve()), "Source and output trees must be separate")
    output.mkdir(parents=True, exist_ok=True)
    lock = safe(output, ".preparation.lock")
    try:
        descriptor = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise PreparationError("A dataset build is already running; inspect stale lock before retrying") from None
    temporary = None
    try:
        os.close(descriptor)
        metadata = read_source(source)
        decisions = load_decisions(decisions)
        records, decoded = inspect_source(source, metadata)
        pairs, unresolved = review(records, decisions, phash_threshold)
        config = {"version": "fruitelligence-preparation-v2", "seed": seed, "trainTargetIncludingOriginals": train_target,
                  "splitTargetPercent": {key: int(value * 100) for key, value in SPLIT_RATIOS.items()}, "phashThreshold": phash_threshold,
                  "preprocessing": {"size": [224, 224], "mode": "RGB", "orientation": "exif_transpose", "resize": "aspect_fit_lanczos_black_pad", "dtype": "uint8"},
                  "normalization": {"appliedToPng": False, "modelWeightsMustConfirm": True, "mean": [.485, .456, .406], "std": [.229, .224, .225]},
                  "augmentation": {"implementation": "pillow-numpy-v1", "cropProbability": .3, "cropScale": [.85, 1], "cropRatio": [.9, 1.1], "horizontalFlipProbability": .5, "rotationProbability": .5, "rotationDegrees": [-15, 15], "brightnessContrastProbability": .4, "brightnessContrastFactor": [.85, 1.15], "hsvProbability": .2, "hsvLimitsOpenCVUnits": [4, 10, 10], "gaussian3x3Probability": .1},
                  "qualityThresholds": {"minSide": 128, "grayscaleStd": 5, "laplacianVariance": 20},
                  "libraries": {"Pillow": Image.__version__, "numpy": __import__("numpy").__version__}}
        fingerprint = sha(encode({"source": metadata, "config": config, "decisions": decisions}))
        review_path = safe(output, "review-" + fingerprint[:20] + ".json")
        report = {"sourceJobId": metadata["jobId"], "manifestSha256": metadata["manifestSha256"], "config": config,
                  "images": records, "pairs": pairs, "unresolved": unresolved, "decisions": decisions,
                  "notice": "Subject correctness, labels and flagged quality require human inspection; pHash is only a candidate detector."}
        review_path.write_bytes(encode(report))
        if unresolved:
            raise ReviewRequired(review_path)
        split_originals(records, pairs, decisions, seed,
                        {item["id"]: item["name"] for item in metadata["manifest"]["varieties"]})
        version = "dataset-" + fingerprint[:24]
        destination = safe(output, version)
        classes = [{"index": index, "id": item["id"], "name": item["name"]} for index, item in enumerate(metadata["manifest"]["varieties"])]
        folders = class_folders(metadata["manifest"]["varieties"])
        summary = split_summary(records, classes)
        if destination.exists():
            manifest_path = safe(output, version, "manifest.json")
            checksum_path = safe(output, version, "manifest.sha256")
            require(manifest_path.is_file() and manifest_path.stat().st_size <= 10 * 1024 ** 2
                    and checksum_path.is_file() and checksum_path.stat().st_size == 65,
                    "Existing dataset manifest checksum is missing or invalid")
            manifest_bytes = manifest_path.read_bytes()
            require(checksum_path.read_bytes() == (sha(manifest_bytes) + "\n").encode("ascii"),
                    "Existing dataset manifest checksum mismatch")
            existing = json.loads(manifest_bytes)
            require(existing.get("fingerprint") == fingerprint, "Existing dataset fingerprint mismatch")
            require(existing.get("classes") == classes and existing.get("config") == config
                    and existing.get("sourceManifest") == metadata["manifest"]
                    and existing.get("classFolderById") == folders and existing.get("splitSummary") == summary
                    and existing.get("source", {}).get("jobId") == metadata["jobId"]
                    and existing.get("source", {}).get("manifestSha256") == metadata["manifestSha256"],
                    "Existing dataset metadata differs from the reviewed source")
            for asset in existing["assets"]:
                path = safe(destination, *asset["path"].split("/"))
                require(path.is_file() and sha(path.read_bytes()) == asset["sha256"], "Existing dataset asset checksum mismatch")
            return manifest_path
        temporary = safe(output, ".building-" + str(uuid.uuid4()))
        temporary.mkdir()
        assets = []
        def save(record, image, filename, asset_seed=None, recipe=None):
            relative = "/".join((record["split"], folders[record["classId"]], filename))
            path = safe(temporary, *relative.split("/"))
            path.parent.mkdir(parents=True, exist_ok=True)
            require(image.size == (224, 224) and image.mode == "RGB", "Unexpected derived asset format")
            with path.open("xb") as handle:
                image.save(handle, format="PNG", optimize=False)
            assets.append({"id": str(uuid.uuid5(uuid.NAMESPACE_URL, fingerprint + ":" + relative)), "parentImageId": record["id"],
                           "classId": record["classId"], "classIndex": record["classIndex"], "split": record["split"],
                           "path": relative, "sha256": sha(path.read_bytes()), "seed": asset_seed, "recipe": recipe or {"deterministicPreprocessing": True}})
        for cls in classes:
            originals = [record for record in records if record["classId"] == cls["id"] and record["status"] != "rejected"]
            slug = folders[cls["id"]]
            for sequence, record in enumerate(originals, 1):
                record["canonicalFilename"] = f"{slug}_{sequence:03d}.png"
                save(record, decoded[record["id"]], record["canonicalFilename"])
            training = [record for record in originals if record["split"] == "training"]
            for index in range(max(0, train_target - len(training))):
                record = training[index % len(training)]
                view = index // len(training) + 1
                asset_seed = int(sha(f"{seed}:{record['id']}:{view}".encode())[:16], 16)
                augmented, recipe = augment(decoded[record["id"]], asset_seed)
                save(record, augmented, record["canonicalFilename"][:-4] + f"_aug_{view:03d}.png", asset_seed, recipe)
        manifest = {"version": 1, "datasetVersion": version, "fingerprint": fingerprint,
                    "source": {"jobId": metadata["jobId"], "manifestSha256": metadata["manifestSha256"], "draftId": metadata["manifest"]["draftId"], "revision": metadata["manifest"]["revision"]},
                    "sourceManifest": metadata["manifest"], "classes": classes, "classFolderById": folders, "splitSummary": summary,
                    "config": config, "review": {"decisions": decisions, "pairs": pairs}, "originals": records, "assets": assets,
                    "note": "Augmented views do not add independent evidence. Review representative generated images before training."}
        manifest_bytes = encode(manifest)
        safe(temporary, "manifest.json").write_bytes(manifest_bytes)
        safe(temporary, "manifest.sha256").write_bytes((sha(manifest_bytes) + "\n").encode("ascii"))
        os.rename(temporary, destination)
        temporary = None
        return destination / "manifest.json"
    finally:
        if temporary is not None and temporary.exists():
            # Only this function's UUID-named build directory, proven below the output root.
            require(temporary.parent == output and temporary.name.startswith(".building-"), "Unsafe temporary directory")
            shutil.rmtree(temporary)
        lock.unlink(missing_ok=True)
