"""
viz3_capture_conditions.py — Dataset Capture Conditions
Stacked horizontal bar chart + detailed heatmap of capture configurations.
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches

from viz_config import (
    apply_style, save_figure, setup_axes,
    TEAL, AMBER, CORAL, SLATE_LIGHT, SLATE_DARK, EMERALD,
    BG_DARK, BG_CARD, VIOLET, SKY,
)

# ---------------------------------------------------------------------------
# Data from Dataset Collection PDF — Page 1 Table (exact counts)
# ---------------------------------------------------------------------------
VARIETIES = ["Ajwa", "Amber", "Kalmi", "Sagai", "Rabbi", "Zahedi", "Mazafati", "Mabroom"]

CAPTURE_DATA = {
    #                    Individual  C3   C5   C7   C10  C12  w/oGloves  w/Gloves
    "Ajwa":     {"Individual": 266, "Cluster of 3": 5,  "Cluster of 5": 7,  "Cluster of 7": 5,  "Cluster of 10": 10, "Cluster of 12": 0,  "Cluster w/o Gloves": 5,  "Cluster w/ Gloves": 5},
    "Amber":    {"Individual": 208, "Cluster of 3": 5,  "Cluster of 5": 5,  "Cluster of 7": 10, "Cluster of 10": 0,  "Cluster of 12": 0,  "Cluster w/o Gloves": 10, "Cluster w/ Gloves": 10},
    "Kalmi":    {"Individual": 192, "Cluster of 3": 6,  "Cluster of 5": 6,  "Cluster of 7": 6,  "Cluster of 10": 10, "Cluster of 12": 12, "Cluster w/o Gloves": 5,  "Cluster w/ Gloves": 4},
    "Sagai":    {"Individual": 227, "Cluster of 3": 6,  "Cluster of 5": 5,  "Cluster of 7": 6,  "Cluster of 10": 6,  "Cluster of 12": 12, "Cluster w/o Gloves": 9,  "Cluster w/ Gloves": 13},
    "Rabbi":    {"Individual": 198, "Cluster of 3": 5,  "Cluster of 5": 3,  "Cluster of 7": 2,  "Cluster of 10": 1,  "Cluster of 12": 0,  "Cluster w/o Gloves": 0,  "Cluster w/ Gloves": 0},
    "Zahedi":   {"Individual": 230, "Cluster of 3": 8,  "Cluster of 5": 7,  "Cluster of 7": 7,  "Cluster of 10": 12, "Cluster of 12": 14, "Cluster w/o Gloves": 10, "Cluster w/ Gloves": 11},
    "Mazafati": {"Individual": 225, "Cluster of 3": 6,  "Cluster of 5": 7,  "Cluster of 7": 6,  "Cluster of 10": 20, "Cluster of 12": 13, "Cluster w/o Gloves": 17, "Cluster w/ Gloves": 13},
    "Mabroom":  {"Individual": 225, "Cluster of 3": 6,  "Cluster of 5": 5,  "Cluster of 7": 5,  "Cluster of 10": 10, "Cluster of 12": 11, "Cluster w/o Gloves": 0,  "Cluster w/ Gloves": 11},
}

CLUSTER_SURFACE_KEYS = ["Cluster of 3", "Cluster of 5", "Cluster of 7", "Cluster of 10", "Cluster of 12"]
CLUSTER_HAND_KEYS = ["Cluster w/o Gloves", "Cluster w/ Gloves"]
ALL_CONFIG_KEYS = ["Individual"] + CLUSTER_SURFACE_KEYS + CLUSTER_HAND_KEYS


def plot_capture_conditions():
    apply_style()

    fig, (ax_bar, ax_heat) = plt.subplots(1, 2, figsize=(18, 8),
                                           gridspec_kw={"width_ratios": [1.1, 1]})

    # --- Left: Stacked horizontal bar chart ---
    sorted_v = sorted(VARIETIES, key=lambda v: sum(CAPTURE_DATA[v].values()), reverse=True)
    y_pos = np.arange(len(sorted_v))

    ind_vals = [CAPTURE_DATA[v]["Individual"] for v in sorted_v]
    surface_vals = [sum(CAPTURE_DATA[v][k] for k in CLUSTER_SURFACE_KEYS) for v in sorted_v]
    hand_vals = [sum(CAPTURE_DATA[v][k] for k in CLUSTER_HAND_KEYS) for v in sorted_v]
    totals = [i + s + h for i, s, h in zip(ind_vals, surface_vals, hand_vals)]

    ax_bar.barh(y_pos, ind_vals, height=0.6, color=TEAL, alpha=0.85,
                edgecolor="#F1F5F9", linewidth=0.5, label="Individual")
    ax_bar.barh(y_pos, surface_vals, height=0.6, left=ind_vals,
                color=AMBER, alpha=0.85, edgecolor="#F1F5F9", linewidth=0.5,
                label="Cluster (Surface)")
    lefts = [i + s for i, s in zip(ind_vals, surface_vals)]
    ax_bar.barh(y_pos, hand_vals, height=0.6, left=lefts,
                color=CORAL, alpha=0.85, edgecolor="#F1F5F9", linewidth=0.5,
                label="Cluster (Hand-held)")

    for i, (v, total) in enumerate(zip(sorted_v, totals)):
        ax_bar.text(total + 4, i, str(total), va="center", fontsize=9,
                    fontweight="bold", color="#F1F5F9")

    # Annotate individual counts inside
    for i, val in enumerate(ind_vals):
        ax_bar.text(val / 2, i, str(val), va="center", ha="center",
                    fontsize=8, color="#0F172A", fontweight="bold")

    ax_bar.set_yticks(y_pos)
    ax_bar.set_yticklabels(sorted_v, fontsize=11, fontweight="bold")
    ax_bar.invert_yaxis()
    ax_bar.set_xlim(0, max(totals) + 40)
    setup_axes(ax_bar, title="Image Count by Capture Type",
               xlabel="Number of Images", grid_axis="x")
    ax_bar.legend(loc="lower right", framealpha=0.8, fontsize=9)

    # --- Right: Detailed heatmap (all 8 configs × 8 varieties) ---
    config_labels = ["Individual", "C3", "C5", "C7", "C10", "C12", "w/o Gloves", "w/ Gloves"]
    heat_data = np.zeros((len(ALL_CONFIG_KEYS), len(VARIETIES)))
    for j, v in enumerate(VARIETIES):
        for i, k in enumerate(ALL_CONFIG_KEYS):
            heat_data[i, j] = CAPTURE_DATA[v][k]

    im = ax_heat.imshow(heat_data, cmap="YlOrRd", aspect="auto", vmin=0)
    ax_heat.set_xticks(range(len(VARIETIES)))
    ax_heat.set_xticklabels(VARIETIES, fontsize=9, rotation=45, ha="right", fontweight="bold")
    ax_heat.set_yticks(range(len(config_labels)))
    ax_heat.set_yticklabels(config_labels, fontsize=9)

    for i in range(len(config_labels)):
        for j in range(len(VARIETIES)):
            val = int(heat_data[i, j])
            color = "#1E293B" if val > 50 else "#F1F5F9"
            ax_heat.text(j, i, str(val) if val > 0 else "—",
                         ha="center", va="center", fontsize=8, fontweight="bold", color=color)

    cbar = fig.colorbar(im, ax=ax_heat, shrink=0.7, label="Image Count")
    cbar.ax.yaxis.label.set_color("#CBD5E1")
    cbar.ax.tick_params(colors="#CBD5E1")

    # Horizontal line separating individual from clusters
    ax_heat.axhline(0.5, color="#F1F5F9", linewidth=1.5, alpha=0.5)
    # Horizontal line separating surface from hand
    ax_heat.axhline(5.5, color="#F1F5F9", linewidth=1, alpha=0.4, linestyle="--")

    setup_axes(ax_heat, title="Detailed Capture Configuration Matrix", grid_axis="none")

    fig.suptitle("Dataset Capture Conditions — Imaging Protocol Breakdown",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=1.0)
    plt.tight_layout(rect=[0, 0.02, 1, 0.96])
    save_figure(fig, "fig3_capture_conditions.png")


if __name__ == "__main__":
    print("Viz 3: Capture Conditions")
    plot_capture_conditions()
    print("  Done!")
