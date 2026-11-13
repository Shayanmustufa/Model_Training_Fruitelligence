"""Generated-image tests; run python -m unittest backend.model_workbench.preparation.test_preparation."""
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
import uuid
import numpy as np
from PIL import Image
from .images import augment, phash, standardize
from .pipeline import PreparationError, ReviewRequired, class_folders, encode, prepare_dataset, review, split_originals, website_manifest_hash


class PreparationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.source, self.output = self.root / "ready", self.root / "prepared"
        self.source.mkdir()
        self.manifest = {"version": 1, "draftId": str(uuid.uuid4()), "revision": 1, "varieties": []}
        self.metadata = {"jobId": str(uuid.uuid4()), "manifest": self.manifest}
        for cls in range(2):
            variety = {"id": str(uuid.uuid4()), "name": f"Variety {cls}", "images": []}
            self.manifest["varieties"].append(variety)
            for number in range(5):
                pixels = np.random.default_rng(cls * 100 + number).integers(0, 256, (180, 220, 3), dtype=np.uint8)
                self.add_image(variety, Image.fromarray(pixels))
        self.write_manifest()

    def tearDown(self):
        self.temp.cleanup()

    def add_image(self, variety, image, data=None, name="../../untrusted.png"):
        if data is None:
            buffer = io.BytesIO()
            image.save(buffer, format="PNG")
            data = buffer.getvalue()
        identifier = str(uuid.uuid4())
        directory = self.source / "images" / variety["id"]
        directory.mkdir(parents=True, exist_ok=True)
        (directory / (identifier + ".png")).write_bytes(data)
        variety["images"].append({"id": identifier, "name": name, "type": "image/png", "size": len(data),
                                 "width": image.width, "height": image.height, "sha256": hashlib.sha256(data).hexdigest()})
        return identifier

    def write_manifest(self):
        self.metadata["manifestSha256"] = website_manifest_hash(self.manifest)
        (self.source / "manifest.json").write_bytes(encode(self.metadata))

    def decisions(self):
        return {"images": {image["id"]: "accept" for variety in self.manifest["varieties"] for image in variety["images"]}}

    def build(self, **kwargs):
        options = {"decisions": self.decisions(), "phash_threshold": 0}
        options.update(kwargs)
        return prepare_dataset(self.source, self.output, **options)

    def test_default_requires_human_subject_confirmation(self):
        with self.assertRaises(ReviewRequired) as caught:
            prepare_dataset(self.source, self.output)
        report = json.loads(caught.exception.review_path.read_bytes())
        self.assertEqual(len(report["images"]), 10)
        self.assertTrue(report["unresolved"])
        self.assertFalse(list(self.output.glob("dataset-*")))

    def test_split_then_augment_labels_and_immutable_originals(self):
        before = {str(path): path.read_bytes() for path in self.source.rglob("*") if path.is_file()}
        path = self.build()
        manifest = json.loads(path.read_bytes())
        self.assertEqual([item["id"] for item in manifest["classes"]], [item["id"] for item in self.manifest["varieties"]])
        originals = {record["id"]: record for record in manifest["originals"]}
        for cls in manifest["classes"]:
            self.assertEqual(sum(asset["split"] == "training" and asset["classId"] == cls["id"] for asset in manifest["assets"]), 55)
            self.assertEqual({item["split"] for item in manifest["originals"] if item["classId"] == cls["id"]},
                             {"training", "validation", "testing"})
            self.assertEqual(manifest["classFolderById"][cls["id"]], cls["name"].replace(" ", "_"))
        for asset in manifest["assets"]:
            parent = originals[asset["parentImageId"]]
            self.assertEqual((parent["classId"], parent["split"]), (asset["classId"], asset["split"]))
            self.assertNotIn("..", asset["path"])
            self.assertEqual(asset["path"].split("/")[1], manifest["classFolderById"][asset["classId"]])
            if asset["seed"] is not None:
                self.assertEqual(asset["split"], "training")
            with Image.open(path.parent / asset["path"]) as image:
                self.assertEqual((image.size, image.mode), ((224, 224), "RGB"))
        self.assertEqual(before, {str(path): path.read_bytes() for path in self.source.rglob("*") if path.is_file()})
        self.assertEqual(self.build(), path)

    def test_checksum_tamper_rejected(self):
        image = self.manifest["varieties"][0]["images"][0]
        path = self.source / "images" / self.manifest["varieties"][0]["id"] / (image["id"] + ".png")
        data = bytearray(path.read_bytes())
        data[-1] ^= 1
        path.write_bytes(data)
        with self.assertRaisesRegex(PreparationError, "checksum"):
            self.build()

    def test_manifest_tamper_rejected(self):
        self.manifest["varieties"][0]["name"] = "Changed"
        (self.source / "manifest.json").write_bytes(encode(self.metadata))
        with self.assertRaisesRegex(PreparationError, "manifest checksum"):
            self.build()

    def test_unsafe_uuid_rejected(self):
        self.manifest["varieties"][0]["images"][0]["id"] = "../../escape"
        self.write_manifest()
        with self.assertRaisesRegex(PreparationError, "image ID"):
            self.build()

    def test_corrupt_file_recorded_not_silent(self):
        rejected = self.add_image(self.manifest["varieties"][0], Image.new("RGB", (180, 220)), b"not an image")
        self.write_manifest()
        manifest = json.loads(self.build().read_bytes())
        record = next(item for item in manifest["originals"] if item["id"] == rejected)
        self.assertEqual(record["status"], "rejected")
        self.assertEqual(record["reason"], "decode_or_format_validation")

    def test_near_duplicates_require_review_and_share_split(self):
        variety = self.manifest["varieties"][0]
        image = variety["images"][0]
        with Image.open(self.source / "images" / variety["id"] / (image["id"] + ".png")) as opened:
            near = self.add_image(variety, opened, name="copy.png")
        # Different PNG encoding but identical decoded pixels.
        path = self.source / "images" / variety["id"] / (near + ".png")
        with Image.open(path) as opened:
            buffer = io.BytesIO()
            opened.save(buffer, format="PNG", compress_level=1)
        data = buffer.getvalue()
        path.write_bytes(data)
        variety["images"][-1].update(size=len(data), sha256=hashlib.sha256(data).hexdigest())
        self.write_manifest()
        with self.assertRaises(ReviewRequired) as caught:
            self.build()
        pair = next(pair for pair in json.loads(caught.exception.review_path.read_bytes())["pairs"] if near in (pair["left"], pair["right"]))
        decisions = self.decisions()
        decisions["pairs"] = {pair["id"]: "keep_grouped"}
        manifest = json.loads(self.build(decisions=decisions).read_bytes())
        records = {record["id"]: record for record in manifest["originals"]}
        self.assertEqual(records[near]["split"], records[image["id"]]["split"])
        self.assertEqual(records[near]["groupId"], records[image["id"]]["groupId"])

    def test_capture_group_insufficient_independence_fails(self):
        decisions = self.decisions()
        decisions["groups"] = {image["id"]: variety["id"] for variety in self.manifest["varieties"] for image in variety["images"]}
        with self.assertRaisesRegex(PreparationError, "independent"):
            self.build(decisions=decisions)

    def test_two_groups_per_class_cannot_fake_three_way_split(self):
        decisions = self.decisions()
        decisions["groups"] = {image["id"]: variety["id"] + ("-cluster" if index < 4 else "-individual")
                               for variety in self.manifest["varieties"] for index, image in enumerate(variety["images"])}
        with self.assertRaisesRegex(PreparationError, "three independent"):
            self.build(decisions=decisions)

    def test_exact_70_15_15_on_twenty_independent_originals(self):
        class_id = str(uuid.uuid4())
        records = [{"id": str(uuid.uuid4()), "classId": class_id, "status": "valid"} for _ in range(20)]
        split_originals(records, [], {"groups": {}}, 42)
        self.assertEqual({split: sum(item["split"] == split for item in records)
                          for split in ("training", "validation", "testing")},
                         {"training": 14, "validation": 3, "testing": 3})

    def test_label_folders_are_readable_and_collision_safe(self):
        varieties = [{"id": str(uuid.uuid4()), "name": name} for name in ("Ajwa", "A B", "A_B", "CON")]
        result = class_folders(varieties)
        folders = list(result.values())
        self.assertEqual(folders[0], "Ajwa")
        self.assertEqual(folders[1], "A_B")
        self.assertTrue(folders[2].startswith("A_B-"))
        self.assertTrue(folders[3].startswith("CON-"))
        self.assertEqual(len({name.casefold() for name in folders}), len(folders))

    def test_exif_rgb_and_padding(self):
        image = Image.new("RGB", (160, 80), "red")
        exif = image.getexif()
        exif[274] = 6
        image.info["exif"] = exif.tobytes()
        result = standardize(image)
        self.assertEqual(result.getpixel((0, 112)), (0, 0, 0))
        self.assertEqual(result.getpixel((112, 0)), (255, 0, 0))
        self.assertEqual(standardize(Image.new("RGBA", (80, 160), (0, 0, 0, 0))).getpixel((112, 112)), (0, 0, 0))
        self.assertEqual(standardize(Image.new("L", (100, 100))).mode, "RGB")

    def test_phash_real_structure_and_reproducible_augmentation(self):
        data = np.random.default_rng(55).integers(0, 256, (224, 224, 3), dtype=np.uint8)
        image = Image.fromarray(data)
        self.assertEqual(len(phash(image)), 16)
        self.assertEqual(phash(image), phash(image.copy()))
        left, recipe1 = augment(image, 901)
        right, recipe2 = augment(image, 901)
        self.assertEqual(left.tobytes(), right.tobytes())
        self.assertEqual(recipe1, recipe2)
        other, _ = augment(image, 902)
        self.assertNotEqual(left.tobytes(), other.tobytes())

    def test_output_immutability_detects_asset_tamper(self):
        path = self.build()
        manifest = json.loads(path.read_bytes())
        (path.parent / manifest["assets"][0]["path"]).write_bytes(b"changed")
        with self.assertRaisesRegex(PreparationError, "asset checksum"):
            self.build()

    def test_cross_class_and_exact_duplicates_cannot_be_accepted_as_independent(self):
        left, right = sorted((str(uuid.uuid4()), str(uuid.uuid4())))
        pair_id = left + ":" + right
        def records(cross_class=False):
            return [{"id": left, "classId": "a", "status": "valid", "phash": "0000000000000000", "sha256": "same"},
                    {"id": right, "classId": "b" if cross_class else "a", "status": "valid", "phash": "0000000000000000", "sha256": "different" if cross_class else "same"}]
        decisions = {"images": {left: "accept", right: "accept"}, "pairs": {pair_id: "keep_grouped"}, "groups": {}}
        for cross_class in (False, True):
            items = records(cross_class)
            _, unresolved = review(items, decisions, 6)
            self.assertIn(pair_id, unresolved)
        decisions["pairs"][pair_id] = "reject_right"
        items = records()
        _, unresolved = review(items, decisions, 6)
        self.assertFalse(unresolved)
        self.assertEqual(items[1]["status"], "rejected")
        self.assertEqual(items[1]["reason"], "exact_duplicate")

    def test_completed_manifest_classes_and_asset_list_tamper_detected(self):
        path = self.build(train_target=5)
        original = path.read_bytes()
        for mutate in (lambda manifest: manifest["classes"].reverse(),
                       lambda manifest: manifest["assets"].clear()):
            manifest = json.loads(original)
            mutate(manifest)
            path.write_bytes(encode(manifest))
            with self.assertRaisesRegex(PreparationError, "manifest checksum mismatch"):
                self.build(train_target=5)
        path.write_bytes(original)
        self.assertEqual(self.build(train_target=5), path)

    def test_completed_asset_path_traversal_rejected_even_with_changed_sidecar(self):
        path = self.build(train_target=5)
        manifest = json.loads(path.read_bytes())
        manifest["assets"][0]["path"] = "../../outside.png"
        data = encode(manifest)
        path.write_bytes(data)
        path.with_name("manifest.sha256").write_bytes((hashlib.sha256(data).hexdigest() + "\n").encode("ascii"))
        with self.assertRaisesRegex(PreparationError, "Unsafe dataset path"):
            self.build(train_target=5)


if __name__ == "__main__":
    unittest.main()
