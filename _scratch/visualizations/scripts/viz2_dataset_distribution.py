"""
viz2_dataset_distribution.py — Date Dataset Class Distribution
Horizontal bar chart showing per-class image counts with Individual vs Cluster split.
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches

from viz_config import (
    apply_style, save_figure, setup_axes,
    TEAL, TEAL_LIGHT, AMBER, AMBER_LIGHT, SLATE_LIGHT, SLATE_DARK,
    BG_DARK, BG_CARD, CLASS_COLORS, EMERALD,
)

# ---------------------------------------------------------------------------
# Data from Dataset Collection PDF (exact counts)
# ---------------------------------------------------------------------------
VARIETIES = ["Ajwa", "Amber", "Kalmi", "Sagai", "Rabbi", "Zahedi", "Mazafati", "Mabroom"]

INDIVIDUAL = {"Ajwa": 266, "Amber": 208, "Kalmi": 192, "Sagai": 227,
              "Rabbi": 198, "Zahedi": 230, "Mazafati": 225, "Mabroom": 225}

CLUSTERS   = {"Ajwa": 37,  "Amber": 40,  "Kalmi": 49,  "Sagai": 57,
              "Rabbi": 11,  "Zahedi": 69,  "Mazafati": 82,  "Mabroom": 48}

TOTALS     = {v: INDIVIDUAL[v] + CLUSTERS[v] for v in VARIETIES}
GRAND_TOTAL = sum(TOTALS.values())  # 2164


def plot_dataset_distribution():
    apply_style()

    # Sort by total descending
    sorted_v = sorted(VARIETIES, key=lambda v: TOTALS[v], reverse=True)

    fig, ax = plt.subplots(figsize=(12, 7))

    y_pos = np.arange(len(sorted_v))
    ind_vals = [INDIVIDUAL[v] for v in sorted_v]
    clu_vals = [CLUSTERS[v] for v in sorted_v]
    tot_vals = [TOTALS[v] for v in sorted_v]

    # Individual segment
    bars_ind = ax.barh(y_pos, ind_vals, height=0.6, color=TEAL, alpha=0.85,
                       edgecolor="#F1F5F9", linewidth=0.5, label="Individual Shots")

    # Cluster segment (stacked)
    bars_clu = ax.barh(y_pos, clu_vals, height=0.6, left=ind_vals,
                       color=AMBER, alpha=0.85, edgecolor="#F1F5F9", linewidth=0.5,
                       label="Cluster Photos")

    # Annotate totals
    for i, (v, total) in enumerate(zip(sorted_v, tot_vals)):
        pct = total / GRAND_TOTAL * 100
        ax.text(total + 5, i, f"{total}  ({pct:.1f}%)",
                va="center", fontsize=9, fontweight="bold", color="#F1F5F9")

    # Annotate individual count inside bar
    for i, val in enumerate(ind_vals):
        if val > 40:
            ax.text(val / 2, i, str(val), va="center", ha="center",
                    fontsize=8, color="#0F172A", fontweight="bold")

    # Annotate cluster count inside bar
    for i, (ind, clu) in enumerate(zip(ind_vals, clu_vals)):
        if clu > 20:
            ax.text(ind + clu / 2, i, str(clu), va="center", ha="center",
                    fontsize=8, color="#0F172A", fontweight="bold")

    # Mean reference line
    mean_val = GRAND_TOTAL / len(VARIETIES)
    ax.axvline(mean_val, color=EMERALD, linestyle="--", linewidth=1.5, alpha=0.7)
    ax.text(mean_val + 3, len(sorted_v) - 0.3, f"Mean: {mean_val:.0f}",
            fontsize=8, color=EMERALD, fontstyle="italic")

    ax.set_yticks(y_pos)
    ax.set_yticklabels(sorted_v, fontsize=11, fontweight="bold")
    ax.invert_yaxis()
    ax.set_xlim(0, max(tot_vals) + 60)

    setup_axes(ax, title="Image Count per Date Variety",
               xlabel="Number of Images", grid_axis="x")
    ax.legend(loc="lower right", framealpha=0.8)

    # Dataset metadata box
    meta_text = (
        "Location: Lee Market, Karachi  |  Camera: Redmi Note 14 (108 MP)\n"
        f"Date: 30-07-2026  |  Total Images: {GRAND_TOTAL:,}  |  8 Varieties"
    )
    fig.text(0.5, 0.01, meta_text, ha="center", fontsize=8,
             color=SLATE_LIGHT, fontstyle="italic")

    fig.suptitle("Date Variety Dataset — Class Distribution",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=0.98)
    save_figure(fig, "fig2_dataset_class_distribution.png")


if __name__ == "__main__":
    print("Viz 2: Dataset Distribution")
    print(f"  Total images: {GRAND_TOTAL}")
    plot_dataset_distribution()
    print("  Done!")
