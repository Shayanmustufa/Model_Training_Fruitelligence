"""Fail a hosted build early when the inference assets are absent or LFS pointers."""
from pathlib import Path


def check_assets(root: Path) -> None:
    required = (
        "Classifier/mobilevit_fold4_stage2_best.pth",
        "Gate/mobilenetv4_gate.onnx",
        "Gate/gate_config.json",
        "FruitModels/ood_gate_best.pth",
        "FruitModels/fruit_quality_efficientnetv2_b0.onnx",
        "FruitModels/fruit_quality_class_names.json",
    )
    for relative in required:
        path = root / relative
        if not path.is_file() or path.stat().st_size == 0:
            raise SystemExit(f"Missing deployment model asset: {relative}")
        with path.open("rb") as stream:
            if stream.read(128).startswith(b"version https://git-lfs.github.com/spec/v1"):
                raise SystemExit(f"Unresolved Git LFS pointer: {relative}. Enable LFS checkout before building.")
    print("Required date and fruit inference assets are present.")


if __name__ == "__main__":
    check_assets(Path(__file__).resolve().parent.parent)
