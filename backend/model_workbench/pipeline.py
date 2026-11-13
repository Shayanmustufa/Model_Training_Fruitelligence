"""Fetch, prepare and publish candidate workbench models; training is external.

Heavy image/model dependencies are imported only by their respective commands.
The existing production date classifier is never modified by this CLI.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

from connector import Connector, ConnectorError, load_settings, safe_path, valid_id, validate_manifest


class PipelineError(Exception):
    """An operational failure whose details must not expose credentials."""


def read_json(path, limit):
    """Bound local inputs and reject links in every existing ancestor."""
    path = Path(path).absolute()
    for candidate in (path, *path.parents):
        if candidate.is_symlink() or (hasattr(candidate, "is_junction") and candidate.is_junction()):
            raise PipelineError("Unsafe local input.")
    if not path.is_file() or path.stat().st_size > limit:
        raise PipelineError("Invalid local input.")
    with path.open("rb") as handle:
        encoded = handle.read(limit + 1)
    if len(encoded) > limit:
        raise PipelineError("Invalid local input.")
    value = json.loads(encoded)
    if not isinstance(value, dict):
        raise PipelineError("Expected a JSON object.")
    return value


def ready_dataset(root, submission):
    if not valid_id(submission):
        raise PipelineError("Submission must be a canonical UUID.")
    root = Path(root).absolute()
    for candidate in (root, *root.parents):
        if candidate.is_symlink() or (hasattr(candidate, "is_junction") and candidate.is_junction()):
            raise PipelineError("Unsafe dataset directory.")
    directory = safe_path(root, "ready", submission)
    receipt = read_json(safe_path(root, "ready", submission, "receipt.json"), 4096)
    if receipt.get("jobId") != submission or receipt.get("received") is not True:
        raise PipelineError("Dataset receipt is missing or incomplete.")
    metadata = read_json(safe_path(root, "ready", submission, "manifest.json"), 512 * 1024)
    if metadata.get("jobId") != submission:
        raise PipelineError("Dataset does not match the submission.")
    validate_manifest(metadata.get("manifest"))
    return directory


def parser():
    result = argparse.ArgumentParser(description="Workbench dataset and candidate-model pipeline. Training runs externally.")
    commands = result.add_subparsers(dest="command", required=True)
    fetch = commands.add_parser("fetch", help="Attempt one connector handoff and exit.")
    fetch.add_argument("--config", metavar="FILE", help="Dedicated connector configuration; environment overrides apply.")
    prepare = commands.add_parser("prepare", help="Prepare a verified submission using report processing rules.")
    prepare.add_argument("--config", metavar="FILE")
    prepare.add_argument("--submission", required=True, help="Received submission UUID.")
    prepare.add_argument("--output", type=Path, help="Prepared dataset root; defaults to the configured runtime/prepared.")
    prepare.add_argument("--decisions", type=Path, help="Explicit review decisions JSON. Never automatically accepts flagged images.")
    prepare.add_argument("--seed", type=int, default=42)
    prepare.add_argument("--train-target", type=int, default=55, help="Target training examples per class, including augmentations.")
    prepare.add_argument("--phash-threshold", type=int, default=6)
    prepare.add_argument("--test-fraction", type=float, default=0)
    package = commands.add_parser("package", help="Package externally trained candidate weights with preparation metadata.")
    package.add_argument("--prepared", required=True, type=Path, help="Prepared manifest JSON.")
    package.add_argument("--weights", required=True, type=Path, help="Externally trained weights.")
    package.add_argument("--output", type=Path, help="Artifact root; defaults to backend/.workbench-runtime/artifacts.")
    publish = commands.add_parser("publish", help="Publish a validated package to the private candidate receiver.")
    publish.add_argument("--package", required=True, type=Path, dest="package_path")
    publish.add_argument("--receiver", help="HTTPS receiver origin; loopback HTTP is allowed.")
    publish.add_argument("--candidate-config", type=Path, help="Dedicated candidate token JSON.")
    return result


def main(argv=None):
    args = parser().parse_args(argv)
    default_root = Path(__file__).resolve().parents[1] / ".workbench-runtime"
    try:
        if args.command == "fetch":
            connector = Connector(*load_settings(args.config))
            received = connector.once()
            if received:
                print("Dataset received and verified. Available received submission IDs:")
                ready = safe_path(connector.root, "ready")
                for entry in sorted(ready.iterdir(), key=lambda item: item.name):
                    if valid_id(entry.name):
                        try:
                            ready_dataset(connector.root, entry.name)
                        except Exception:
                            continue
                        print(entry.name)
            else:
                print("No queued dataset is available. No training was started.")
        elif args.command == "prepare":
            if not valid_id(args.submission) or not 1 <= args.train_target <= 500:
                raise PipelineError("Invalid preparation arguments.")
            _, _, data_dir = load_settings(args.config)
            directory = ready_dataset(Path(data_dir), args.submission)
            decisions = read_json(args.decisions, 1024 * 1024) if args.decisions else None
            from preparation import ReviewRequired, prepare_dataset
            try:
                manifest = prepare_dataset(directory, args.output or Path(data_dir) / "prepared",
                                           seed=args.seed, decisions=decisions, train_target=args.train_target,
                                           phash_threshold=args.phash_threshold, test_fraction=args.test_fraction)
            except ReviewRequired as review:
                print("Human review is required. Supply explicit decisions before preparing training data.", file=sys.stderr)
                print(str(review.review_path), file=sys.stderr)
                return 2
            print("Prepared manifest:")
            print(str(manifest))
        elif args.command == "package":
            from publishing import package_model
            package_path = package_model(args.prepared, args.weights, args.output or default_root / "artifacts")
            print("Candidate package:")
            print(str(package_path))
        elif args.command == "publish":
            from publishing import publish_model
            publish_model(args.package_path, args.receiver, args.candidate_config)
            print("Candidate model published and activated for the admin workbench classifier.")
        return 0
    except KeyboardInterrupt:
        print("Pipeline interrupted.", file=sys.stderr)
        return 130
    except (PipelineError, ConnectorError):
        print("Pipeline failed. Check submission receipt, local inputs, connector configuration and storage.", file=sys.stderr)
        return 1
    except Exception as error:
        if (type(error).__name__ == "PreparationError" and type(error).__module__ == "preparation.pipeline") or (
                type(error).__name__ == "PublishingError" and type(error).__module__ == "publishing"):
            print(str(error), file=sys.stderr)
        else:
            print("Pipeline failed. Check dependencies, local inputs and service availability. Training has not been started.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
