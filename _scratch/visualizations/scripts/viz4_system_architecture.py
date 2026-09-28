"""
viz4_system_architecture.py — Proposed FYP System Architecture Flowchart
Draws a 2-stage pipeline: MobileNetV4 Gate → ResNet-50 Classifier + future extensions.
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

from viz_config import (
    apply_style, save_figure,
    TEAL, TEAL_LIGHT, TEAL_DARK, AMBER, AMBER_LIGHT, CORAL,
    EMERALD, EMERALD_DARK, SLATE, SLATE_LIGHT, SLATE_DARK,
    BG_DARK, BG_CARD, SKY, VIOLET,
)


def draw_box(ax, x, y, w, h, text, color, alpha=0.85, fontsize=9,
             style="round,pad=0.15", linestyle="-", text_color="#F1F5F9",
             subtext=None):
    """Draw a styled box with text."""
    box = FancyBboxPatch(
        (x - w/2, y - h/2), w, h,
        boxstyle=style,
        facecolor=color, edgecolor="#F1F5F9",
        alpha=alpha, linewidth=1.5, linestyle=linestyle,
        transform=ax.transData, zorder=3,
    )
    ax.add_patch(box)
    if subtext:
        ax.text(x, y + 0.015, text, ha="center", va="bottom",
                fontsize=fontsize, fontweight="bold", color=text_color, zorder=4)
        ax.text(x, y - 0.02, subtext, ha="center", va="top",
                fontsize=fontsize - 2, color=SLATE_LIGHT, zorder=4, fontstyle="italic")
    else:
        ax.text(x, y, text, ha="center", va="center",
                fontsize=fontsize, fontweight="bold", color=text_color, zorder=4)
    return box


def draw_arrow(ax, x1, y1, x2, y2, color="#F1F5F9", style="-|>", lw=1.5):
    """Draw an arrow between two points."""
    arrow = FancyArrowPatch(
        (x1, y1), (x2, y2),
        arrowstyle=style, color=color,
        linewidth=lw, mutation_scale=15, zorder=2,
    )
    ax.add_patch(arrow)


def draw_decision(ax, x, y, text, fontsize=8):
    """Draw a diamond decision node."""
    size = 0.055
    diamond = plt.Polygon(
        [(x, y + size), (x + size, y), (x, y - size), (x - size, y)],
        facecolor=AMBER, edgecolor="#F1F5F9", alpha=0.85, linewidth=1.5, zorder=3,
    )
    ax.add_patch(diamond)
    ax.text(x, y, text, ha="center", va="center", fontsize=fontsize,
            fontweight="bold", color="#0F172A", zorder=4)


def plot_architecture():
    apply_style()

    fig, ax = plt.subplots(figsize=(18, 10))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.set_aspect("equal")
    ax.axis("off")

    # ─── Row 1: Current Pipeline (y ≈ 0.75) ───
    row_y = 0.72

    # Input
    draw_box(ax, 0.08, row_y, 0.12, 0.08, "Input Image", SLATE, fontsize=10,
             subtext="JPG / PNG / WebP")

    draw_arrow(ax, 0.14, row_y, 0.18, row_y)

    # Preprocessing
    draw_box(ax, 0.24, row_y, 0.10, 0.08, "Preprocessing", TEAL_DARK, fontsize=9,
             subtext="224×224, Normalize")

    draw_arrow(ax, 0.29, row_y, 0.34, row_y)

    # Stage 1: Gate
    draw_box(ax, 0.42, row_y, 0.14, 0.10, "Stage 1: MobileNetV4", TEAL, fontsize=9,
             subtext="Date/Non-Date Gate")

    # Decision diamond
    draw_arrow(ax, 0.49, row_y, 0.55, row_y)
    draw_decision(ax, 0.58, row_y, "P(Date)\n≥ 0.01?", fontsize=7)

    # Reject path (down)
    draw_arrow(ax, 0.58, row_y - 0.055, 0.58, row_y - 0.14, color=CORAL)
    draw_box(ax, 0.58, row_y - 0.20, 0.12, 0.07, "REJECT", CORAL, fontsize=9,
             subtext='"Not a Date"')
    ax.text(0.55, row_y - 0.10, "No", fontsize=8, color=CORAL, fontweight="bold")

    # Accept path (right)
    draw_arrow(ax, 0.635, row_y, 0.69, row_y, color=EMERALD)
    ax.text(0.66, row_y + 0.02, "Yes", fontsize=8, color=EMERALD, fontweight="bold")

    # Stage 2: ResNet-50
    draw_box(ax, 0.77, row_y, 0.14, 0.10, "Stage 2: ResNet-50", TEAL, fontsize=9,
             subtext="8-Class Classifier")

    draw_arrow(ax, 0.84, row_y, 0.89, row_y)

    # Output
    draw_box(ax, 0.94, row_y, 0.10, 0.09, "Classification\nReport", EMERALD_DARK, fontsize=9,
             subtext="Variety + Price")

    # ─── Annotation boxes ───
    # Gate stats
    ax.text(0.42, row_y + 0.08, "Threshold: 0.01  |  FAR: 0.0%  |  FRR: 0.0%  |  Recall: 100%",
            ha="center", fontsize=7, color=TEAL_LIGHT, fontstyle="italic",
            bbox=dict(boxstyle="round,pad=0.3", facecolor=BG_CARD, edgecolor=TEAL_DARK, alpha=0.8))

    # ResNet stats
    ax.text(0.77, row_y + 0.08, "98.0% CV Accuracy  |  204 MB  |  8 Classes",
            ha="center", fontsize=7, color=TEAL_LIGHT, fontstyle="italic",
            bbox=dict(boxstyle="round,pad=0.3", facecolor=BG_CARD, edgecolor=TEAL_DARK, alpha=0.8))

    # ─── Row 2: Current pipeline label ───
    ax.text(0.5, 0.90, "CURRENT IMPLEMENTED PIPELINE",
            ha="center", fontsize=13, fontweight="bold", color=EMERALD,
            bbox=dict(boxstyle="round,pad=0.4", facecolor=BG_CARD, edgecolor=EMERALD, alpha=0.7))

    # ─── Row 3: Future Extensions (y ≈ 0.30), dashed ───
    future_y = 0.30
    ax.text(0.5, 0.45, "PROPOSED FUTURE EXTENSIONS",
            ha="center", fontsize=13, fontweight="bold", color=SKY,
            bbox=dict(boxstyle="round,pad=0.4", facecolor=BG_CARD, edgecolor=SKY, alpha=0.5, linestyle="--"))

    future_items = [
        (0.12, "Quality\nAssessment", "Grade A / B / C"),
        (0.30, "Defect & Disease\nDetection", "Mold / Pest / Rot"),
        (0.48, "NIR / Sensor\nIntegration", "Sugar & Moisture"),
        (0.66, "Agricultural\nIntelligence", "Yield Prediction"),
        (0.84, "Inventory &\nSupply Chain", "Automated Tracking"),
    ]

    for i, (fx, label, sub) in enumerate(future_items):
        draw_box(ax, fx, future_y, 0.14, 0.09, label, SLATE_DARK, fontsize=8,
                 linestyle="--", subtext=sub, alpha=0.6)
        if i < len(future_items) - 1:
            next_x = future_items[i + 1][0]
            draw_arrow(ax, fx + 0.07, future_y, next_x - 0.07, future_y,
                       color=SKY, lw=1, style="-|>")

    # Connector from current pipeline down to future
    draw_arrow(ax, 0.94, row_y - 0.045, 0.94, 0.42, color=SKY, lw=1.2, style="-|>")
    draw_arrow(ax, 0.94, 0.42, 0.12, 0.36, color=SKY, lw=1.2, style="-|>")

    # ─── Legend ───
    handles = [
        mpatches.Patch(facecolor=EMERALD_DARK, edgecolor="#F1F5F9", label="Implemented"),
        mpatches.Patch(facecolor=SLATE_DARK, edgecolor="#F1F5F9", label="Proposed (Future)",
                       linestyle="--"),
        mpatches.Patch(facecolor=TEAL, edgecolor="#F1F5F9", label="ML Model Stage"),
        mpatches.Patch(facecolor=CORAL, edgecolor="#F1F5F9", label="Rejection Path"),
    ]
    ax.legend(handles=handles, loc="lower left", framealpha=0.7, fontsize=9)

    fig.suptitle("Fruitelligence — System Architecture",
                 fontsize=18, fontweight="bold", color="#F8FAFC", y=0.97)
    ax.text(0.5, 0.05, "2-Stage Pipeline: MobileNetV4 Date Verification Gate → ResNet-50 Variety Classifier",
            ha="center", fontsize=10, color=SLATE_LIGHT, fontstyle="italic")

    save_figure(fig, "fig4_system_architecture.png")


if __name__ == "__main__":
    print("Viz 4: System Architecture")
    plot_architecture()
    print("  Done!")
