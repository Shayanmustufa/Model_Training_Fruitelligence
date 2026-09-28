"""
viz_config.py — Shared configuration for all FYP visualization scripts.
Colors, fonts, paths, and helper functions.
"""

import json
import os
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
PROJECT_ROOT = Path(r"d:\FYP workings")
AGROVISOON = PROJECT_ROOT / "Agrovisoon"
TRAINING_DIR = PROJECT_ROOT / "Model Training Summary"
DATASET_DIR = PROJECT_ROOT / "Dataset work"
OUTPUT_DIR = AGROVISOON / "visualizations" / "output"
GRADCAM_DIR = TRAINING_DIR / "gradcam_results"

WATER_PUMP_XLSX = PROJECT_ROOT / "Date_Market_Survey_Karachi(Water Pump).xlsx"
EMPRESS_XLSX = PROJECT_ROOT / "Dates_Market_Survey(Express Market).xlsx"
GATE_EVAL_JSON = TRAINING_DIR / "gate_evaluation_report.json"
GATE_CONFIG_JSON = AGROVISOON / "FYP_Model_Progress_Demo" / "Gate" / "gate_config.json"
GRADCAM_JSON = GRADCAM_DIR / "gradcam_results_summary.json"

# ---------------------------------------------------------------------------
# Color palette  (publication-quality, colourblind-safe leaning)
# ---------------------------------------------------------------------------
TEAL        = "#0D9488"
TEAL_LIGHT  = "#5EEAD4"
TEAL_DARK   = "#115E59"
AMBER       = "#F59E0B"
AMBER_LIGHT = "#FDE68A"
AMBER_DARK  = "#92400E"
CORAL       = "#F43F5E"
CORAL_LIGHT = "#FDA4AF"
SLATE       = "#475569"
SLATE_LIGHT = "#94A3B8"
SLATE_DARK  = "#1E293B"
EMERALD     = "#10B981"
EMERALD_DARK = "#065F46"
GOLD        = "#EAB308"
SKY         = "#0EA5E9"
VIOLET      = "#8B5CF6"
BG_DARK     = "#0F172A"
BG_CARD     = "#1E293B"

# Ordered palette for bar charts (4 models)
MODEL_COLORS = [TEAL, AMBER, CORAL, VIOLET]
MODEL_NAMES  = ["EfficientNetV2-S", "ResNet-50", "VGG-19", "MobileViT"]

# Origin colours for market survey
ORIGIN_COLORS = {
    "Saudi Arabia": AMBER,
    "Iran": TEAL,
    "Pakistan": EMERALD,
    "Balochistan": EMERALD,
    "Balochistan, Pakistan": EMERALD,
    "Sukkur": EMERALD,
}

# Class names (canonical order)
CLASS_NAMES = ["Ajwa", "Amber", "Kalmi", "Mabroom", "Mazafati", "Rabbi", "Sagai", "Zahedi"]

# Per-class colours (8 distinct)
CLASS_COLORS = [TEAL, AMBER, CORAL, VIOLET, SKY, EMERALD, GOLD, SLATE]

# ---------------------------------------------------------------------------
# Matplotlib global defaults
# ---------------------------------------------------------------------------
def apply_style():
    """Apply publication-quality matplotlib style."""
    plt.rcParams.update({
        "figure.facecolor": BG_DARK,
        "axes.facecolor": BG_CARD,
        "axes.edgecolor": SLATE_LIGHT,
        "axes.labelcolor": "#E2E8F0",
        "axes.titlesize": 14,
        "axes.labelsize": 11,
        "xtick.color": SLATE_LIGHT,
        "ytick.color": SLATE_LIGHT,
        "xtick.labelsize": 9,
        "ytick.labelsize": 9,
        "text.color": "#E2E8F0",
        "font.family": "sans-serif",
        "font.size": 10,
        "legend.facecolor": BG_CARD,
        "legend.edgecolor": SLATE,
        "legend.fontsize": 9,
        "grid.color": SLATE_DARK,
        "grid.alpha": 0.4,
        "savefig.dpi": 300,
        "savefig.bbox": "tight",
        "savefig.facecolor": BG_DARK,
        "savefig.pad_inches": 0.3,
    })

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def save_figure(fig, name: str, dpi: int = 300):
    """Save figure to the output directory."""
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUTPUT_DIR / name
    if path.exists():
        try:
            path.unlink()
        except Exception:
            pass
    fig.savefig(str(path), dpi=dpi, bbox_inches="tight", facecolor=fig.get_facecolor())
    print(f"  [OK] Saved: {path}")
    plt.close(fig)


def load_cv_summary(architecture: str, training_round: int = 2) -> dict:
    """Load a cross-validation summary JSON."""
    prefix = "2nd_training_" if training_round == 2 else ""
    filename = f"{prefix}{architecture}_cv_summary.json"
    path = TRAINING_DIR / filename
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def setup_axes(ax, title: str = "", xlabel: str = "", ylabel: str = "", grid_axis: str = "x"):
    """Apply consistent styling to axes."""
    if title:
        ax.set_title(title, fontsize=13, fontweight="bold", pad=12, color="#F1F5F9")
    if xlabel:
        ax.set_xlabel(xlabel, fontsize=10, color="#CBD5E1")
    if ylabel:
        ax.set_ylabel(ylabel, fontsize=10, color="#CBD5E1")
    if grid_axis and grid_axis != "none":
        ax.grid(axis=grid_axis, alpha=0.3, color=SLATE_DARK)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)


if __name__ == "__main__":
    apply_style()
    print("viz_config loaded successfully.")
    print(f"  Output dir: {OUTPUT_DIR}")
    print(f"  Training dir: {TRAINING_DIR}")
    print(f"  Class names: {CLASS_NAMES}")
