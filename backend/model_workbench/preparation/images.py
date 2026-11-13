"""Pillow equivalents of the report's conservative uint8 operations.

HSV offsets use OpenCV units (H=0..179, S/V=0..255). Gaussian blur is
an exact separable 3x3 [1,2,1] kernel rather than Pillow's unbounded radius.
"""
import math
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps


def standardize(image):
    image = ImageOps.exif_transpose(image)
    if image.mode in ("RGBA", "LA") or "transparency" in image.info:
        rgba = image.convert("RGBA")
        background = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
        image = Image.alpha_composite(background, rgba).convert("RGB")
    else:
        image = image.convert("RGB")
    return ImageOps.pad(image, (224, 224), method=Image.Resampling.LANCZOS,
                        color=(0, 0, 0), centering=(0.5, 0.5))


def phash(image):
    pixels = np.asarray(image.convert("L").resize((32, 32), Image.Resampling.LANCZOS), dtype=float)
    x, k = np.arange(32), np.arange(8)[:, None]
    basis = np.cos(np.pi * (2 * x + 1) * k / 64)
    basis[0] /= math.sqrt(2)
    coefficients = (basis @ pixels @ basis.T).ravel()
    bits = coefficients > np.median(coefficients[1:])
    return f"{sum(int(bit) << (63 - i) for i, bit in enumerate(bits)):016x}"


def quality_flags(image):
    gray = np.asarray(image.convert("L"), dtype=float)
    small = min(image.size) < 128
    laplacian = (gray[:-2, 1:-1] + gray[2:, 1:-1] + gray[1:-1, :-2]
                 + gray[1:-1, 2:] - 4 * gray[1:-1, 1:-1])
    metrics = {"grayscaleStd": float(gray.std()), "laplacianVariance": float(laplacian.var())}
    flags = ["subject_and_label_confirmation"]
    if small:
        flags.append("small")
    if metrics["grayscaleStd"] < 5:
        flags.append("blank_or_low_contrast")
    if metrics["laplacianVariance"] < 20:
        flags.append("blur_candidate")
    return flags, metrics


def augment(image, seed):
    rng = np.random.default_rng(seed)
    image = image.copy()
    recipe = {"implementation": "pillow-numpy-v1", "order": ["crop", "flip", "rotation", "brightness_contrast", "hsv", "gaussian3x3"]}
    if rng.random() < .3:
        # Bounded rejection sampling, matching RandomResizedCrop's area/ratio intent.
        box = (0, 0, 224, 224)
        for _ in range(10):
            scale, ratio = float(rng.uniform(.85, 1)), float(rng.uniform(.9, 1.1))
            w, h = round(math.sqrt(224 ** 2 * scale * ratio)), round(math.sqrt(224 ** 2 * scale / ratio))
            if w <= 224 and h <= 224:
                x, y = int(rng.integers(225 - w)), int(rng.integers(225 - h))
                box = (x, y, x + w, y + h)
                break
        image = image.crop(box).resize((224, 224), Image.Resampling.BICUBIC)
        recipe["cropBox"] = list(box)
    if rng.random() < .5:
        image = ImageOps.mirror(image)
        recipe["horizontalFlip"] = True
    if rng.random() < .5:
        angle = float(rng.uniform(-15, 15))
        image = image.rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor="black")
        recipe["rotationDegrees"] = angle
    if rng.random() < .4:
        brightness, contrast = float(rng.uniform(.85, 1.15)), float(rng.uniform(.85, 1.15))
        image = ImageEnhance.Brightness(image).enhance(brightness)
        image = ImageEnhance.Contrast(image).enhance(contrast)
        recipe["brightnessFactor"], recipe["contrastFactor"] = brightness, contrast
    if rng.random() < .2:
        hue, saturation, value = float(rng.uniform(-4, 4)), float(rng.uniform(-10, 10)), float(rng.uniform(-10, 10))
        hsv = np.asarray(image.convert("HSV"), dtype=float).copy()
        hsv[:, :, 0] = (hsv[:, :, 0] + hue * 255 / 180) % 256
        hsv[:, :, 1] = np.clip(hsv[:, :, 1] + saturation, 0, 255)
        hsv[:, :, 2] = np.clip(hsv[:, :, 2] + value, 0, 255)
        image = Image.fromarray(hsv.astype(np.uint8), mode="HSV").convert("RGB")
        recipe["hsvOffsetsOpenCVUnits"] = [hue, saturation, value]
    if rng.random() < .1:
        image = image.filter(ImageFilter.Kernel((3, 3), [1, 2, 1, 2, 4, 2, 1, 2, 1], scale=16))
        recipe["gaussianKernel"] = [[1, 2, 1], [2, 4, 2], [1, 2, 1]]
    return image, recipe
