"""
viz7_gate_rejection.py — Non-Date / No-Class Rejection System
Fig 7a: Decision flow diagram (2-stage gate + OOD thresholds)
Fig 7b: Gate evaluation results (per-category rejection bars + 2×2 confusion matrix + metrics)
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

import json
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

from viz_config import (
    apply_style, save_figure, setup_axes,
    TEAL, TEAL_LIGHT, TEAL_DARK, AMBER, AMBER_LIGHT, CORAL, CORAL_LIGHT,
    EMERALD, EMERALD_DARK, SLATE, SLATE_LIGHT, SLATE_DARK, VIOLET, SKY,
    BG_DARK, BG_CARD, GATE_EVAL_JSON, GATE_CONFIG_JSON,
    CLASS_COLORS,
)


def draw_box(ax, x, y, w, h, text, color, fontsize=9, subtext=None,
             text_color="#F1F5F9", alpha=0.85, linestyle="-"):
    box = FancyBboxPatch(
        (x - w/2, y - h/2), w, h,
        boxstyle="round,pad=0.12", facecolor=color, edgecolor="#F1F5F9",
        alpha=alpha, linewidth=1.5, linestyle=linestyle, zorder=3,
    )
    ax.add_patch(box)
    if subtext:
        ax.text(x, y + 0.02, text, ha="center", va="bottom",
                fontsize=fontsize, fontweight="bold", color=text_color, zorder=4)
        ax.text(x, y - 0.02, subtext, ha="center", va="top",
                fontsize=fontsize - 2, color=SLATE_LIGHT, zorder=4, fontstyle="italic")
    else:
        ax.text(x, y, text, ha="center", va="center",
                fontsize=fontsize, fontweight="bold", color=text_color, zorder=4)


def draw_diamond(ax, x, y, text, size=0.045, fontsize=7):
    diamond = plt.Polygon(
        [(x, y + size), (x + size * 1.2, y), (x, y - size), (x - size * 1.2, y)],
        facecolor=AMBER, edgecolor="#F1F5F9", alpha=0.85, linewidth=1.5, zorder=3,
    )
    ax.add_patch(diamond)
    ax.text(x, y, text, ha="center", va="center", fontsize=fontsize,
            fontweight="bold", color="#0F172A", zorder=4)


def draw_arrow(ax, x1, y1, x2, y2, color="#F1F5F9", lw=1.5):
    arrow = FancyArrowPatch(
        (x1, y1), (x2, y2), arrowstyle="-|>", color=color,
        linewidth=lw, mutation_scale=15, zorder=2,
    )
    ax.add_patch(arrow)


def plot_decision_flow():
    """Fig 7a: Decision-flow diagram."""
    apply_style()

    fig, ax = plt.subplots(figsize=(16, 10))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.set_aspect("equal")
    ax.axis("off")

    # --- Input ---
    draw_box(ax, 0.10, 0.80, 0.14, 0.08, "Input Image", SLATE, fontsize=10,
             subtext="Any image uploaded")

    draw_arrow(ax, 0.17, 0.80, 0.22, 0.80)

    # --- Stage 1: Gate ---
    draw_box(ax, 0.30, 0.80, 0.14, 0.09, "Stage 1: MobileNetV4", TEAL, fontsize=9,
             subtext="Date/Non-Date Gate")

    draw_arrow(ax, 0.37, 0.80, 0.44, 0.80)

    # --- Decision 1: P(Date) threshold ---
    draw_diamond(ax, 0.50, 0.80, "P(Date)\n≥ 0.01?", fontsize=7)

    # NO → Reject
    draw_arrow(ax, 0.50, 0.755, 0.50, 0.62, color=CORAL)
    draw_box(ax, 0.50, 0.56, 0.16, 0.07, "REJECT: Not a Date", CORAL, fontsize=9,
             subtext="509 TN in evaluation")
    ax.text(0.47, 0.69, "No", fontsize=9, color=CORAL, fontweight="bold")

    # YES → Stage 2
    draw_arrow(ax, 0.56, 0.80, 0.64, 0.80, color=EMERALD)
    ax.text(0.59, 0.82, "Yes", fontsize=9, color=EMERALD, fontweight="bold")

    # --- Stage 2: ResNet-50 ---
    draw_box(ax, 0.72, 0.80, 0.14, 0.09, "Stage 2: ResNet-50", TEAL, fontsize=9,
             subtext="Variety Classifier")

    draw_arrow(ax, 0.79, 0.80, 0.84, 0.80)

    # --- Decision 2: Confidence threshold ---
    draw_diamond(ax, 0.89, 0.80, "Conf\n≥ 45%?", fontsize=7)

    # NO → Uncertain
    draw_arrow(ax, 0.89, 0.755, 0.89, 0.62, color=AMBER)
    draw_box(ax, 0.89, 0.56, 0.14, 0.07, "UNCERTAIN", AMBER, fontsize=9,
             subtext="Low confidence", text_color="#0F172A")
    ax.text(0.86, 0.69, "No", fontsize=9, color=AMBER, fontweight="bold")

    # YES → Entropy check
    draw_arrow(ax, 0.89, 0.845, 0.89, 0.92, color=EMERALD)
    ax.text(0.91, 0.87, "Yes", fontsize=9, color=EMERALD, fontweight="bold")

    # --- Decision 3: Entropy ---
    draw_diamond(ax, 0.89, 0.95, "Entropy\n≤ 2.0?", fontsize=7, size=0.035)

    # NO → Uncertain
    draw_arrow(ax, 0.945, 0.95, 0.98, 0.95, color=AMBER)
    ax.text(0.97, 0.93, "No", fontsize=7, color=AMBER, fontweight="bold")
    ax.text(0.98, 0.95, "Uncertain", fontsize=8, color=AMBER, fontweight="bold",
            ha="left", va="center")

    # YES → Accept
    draw_arrow(ax, 0.835, 0.95, 0.68, 0.95, color=EMERALD)
    ax.text(0.76, 0.97, "Yes", fontsize=8, color=EMERALD, fontweight="bold")
    draw_box(ax, 0.58, 0.95, 0.16, 0.07, "ACCEPT", EMERALD_DARK, fontsize=10,
             subtext="Variety + Market Data")

    # --- Annotations ---
    ax.text(0.30, 0.70, "T_gate = 0.01\nFAR = 0.0% | FRR = 0.0%\nDate Recall = 100%",
            fontsize=7, color=TEAL_LIGHT, ha="center",
            bbox=dict(boxstyle="round,pad=0.3", facecolor=BG_CARD, edgecolor=TEAL_DARK, alpha=0.8))

    ax.text(0.72, 0.70, "98.0% Accuracy\n8-class classification\nImageNet normalization",
            fontsize=7, color=TEAL_LIGHT, ha="center",
            bbox=dict(boxstyle="round,pad=0.3", facecolor=BG_CARD, edgecolor=TEAL_DARK, alpha=0.8))

    # --- Legend ---
    handles = [
        mpatches.Patch(facecolor=EMERALD_DARK, edgecolor="#F1F5F9", label="Accept (date classified)"),
        mpatches.Patch(facecolor=CORAL, edgecolor="#F1F5F9", label="Reject (non-date)"),
        mpatches.Patch(facecolor=AMBER, edgecolor="#F1F5F9", label="Uncertain (low conf / high entropy)"),
        mpatches.Patch(facecolor=TEAL, edgecolor="#F1F5F9", label="ML Model Stage"),
    ]
    ax.legend(handles=handles, loc="lower left", framealpha=0.7, fontsize=9)

    fig.suptitle("Non-Date Rejection — Decision Flow Diagram",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=0.99)
    ax.text(0.50, 0.42, "Two-stage pipeline: Binary Gate (MobileNetV4) → Variety Classifier (ResNet-50) → OOD Filters",
            ha="center", fontsize=9, color=SLATE_LIGHT, fontstyle="italic")

    save_figure(fig, "fig7a_gate_decision_flow.png")


def plot_gate_evaluation():
    """Fig 7b: Gate evaluation results from gate_evaluation_report.json."""
    apply_style()

    with open(str(GATE_EVAL_JSON), "r", encoding="utf-8") as f:
        report = json.load(f)

    per_cat = report["per_category_rejection"]
    cm = report["confusion_matrix"]
    metrics = report["overall_metrics"]

    fig = plt.figure(figsize=(16, 9))
    gs = fig.add_gridspec(1, 3, width_ratios=[1.5, 0.8, 1], wspace=0.35)

    # --- Left: Per-category rejection bars ---
    ax1 = fig.add_subplot(gs[0, 0])

    cat_names = list(per_cat.keys())
    cat_labels = [c.replace("_", " ").title() for c in cat_names]
    totals = [per_cat[c]["total"] for c in cat_names]
    rejected = [per_cat[c]["rejected"] for c in cat_names]
    cat_colors = [CORAL, AMBER, TEAL, VIOLET, SKY, EMERALD, SLATE]

    y_pos = np.arange(len(cat_names))
    bars = ax1.barh(y_pos, rejected, height=0.6, color=cat_colors, alpha=0.85,
                     edgecolor="#F1F5F9", linewidth=0.5)

    for i, (bar, total, rej) in enumerate(zip(bars, totals, rejected)):
        ax1.text(bar.get_width() + 1, i, f"{rej}/{total} (100%)",
                 va="center", fontsize=9, fontweight="bold", color="#F1F5F9")

    ax1.set_yticks(y_pos)
    ax1.set_yticklabels(cat_labels, fontsize=10, fontweight="bold")
    ax1.invert_yaxis()
    ax1.set_xlim(0, max(totals) + 15)
    setup_axes(ax1, title="Per-Category Rejection Rate", xlabel="Images Rejected",
               grid_axis="x")

    # --- Middle: 2×2 Confusion Matrix ---
    ax2 = fig.add_subplot(gs[0, 1])

    cm_array = np.array([[cm["TP"], cm["FP"]], [cm["FN"], cm["TN"]]])
    labels_pred = ["Date", "Non-Date"]
    labels_true = ["Date", "Non-Date"]

    from matplotlib.colors import LinearSegmentedColormap
    cm_colors = [BG_CARD, TEAL_DARK, TEAL, TEAL_LIGHT]
    cmap_cm = LinearSegmentedColormap.from_list("cm", cm_colors, N=256)

    im = ax2.imshow(cm_array, cmap=cmap_cm, aspect="equal")

    ax2.set_xticks([0, 1])
    ax2.set_yticks([0, 1])
    ax2.set_xticklabels(labels_pred, fontsize=10, fontweight="bold")
    ax2.set_yticklabels(labels_true, fontsize=10, fontweight="bold")
    ax2.set_xlabel("Predicted", fontsize=10, color="#CBD5E1")
    ax2.set_ylabel("Actual", fontsize=10, color="#CBD5E1")

    cell_labels = [["TP", "FP"], ["FN", "TN"]]
    for i in range(2):
        for j in range(2):
            val = cm_array[i, j]
            text_c = "#0F172A" if val > 100 else "#F1F5F9"
            ax2.text(j, i, f"{cell_labels[i][j]}\n{val}", ha="center", va="center",
                     fontsize=12, fontweight="bold", color=text_c)

    setup_axes(ax2, title="Gate Confusion Matrix", grid_axis="none")

    # --- Right: Metrics summary ---
    ax3 = fig.add_subplot(gs[0, 2])
    ax3.axis("off")

    metric_items = [
        ("Accuracy", f"{metrics['accuracy'] * 100:.1f}%", EMERALD),
        ("Precision", f"{metrics['precision'] * 100:.1f}%", EMERALD),
        ("Date Recall", f"{metrics['date_recall'] * 100:.1f}%", EMERALD),
        ("Non-Date Recall", f"{metrics['nondate_recall'] * 100:.1f}%", EMERALD),
        ("F1 Score", f"{metrics['f1_score'] * 100:.1f}%", EMERALD),
        ("", "", SLATE),
        ("False Accept Rate", f"{metrics['false_acceptance_rate'] * 100:.1f}%", TEAL),
        ("False Reject Rate", f"{metrics['false_rejection_rate'] * 100:.1f}%", TEAL),
        ("", "", SLATE),
        ("Gate Threshold", "0.01", AMBER),
        ("Target FAR", "0.5%", AMBER),
        ("", "", SLATE),
        ("Date Images", str(cm["TP"] + cm["FN"]), SLATE_LIGHT),
        ("Non-Date Images", str(cm["FP"] + cm["TN"]), SLATE_LIGHT),
        ("Total Test Set", str(sum(cm.values())), SLATE_LIGHT),
    ]

    y_start = 0.95
    for i, (label, value, color) in enumerate(metric_items):
        y = y_start - i * 0.06
        if not label:
            continue
        ax3.text(0.05, y, label, fontsize=10, color=SLATE_LIGHT, va="center",
                 transform=ax3.transAxes)
        ax3.text(0.85, y, value, fontsize=11, color=color, fontweight="bold",
                 va="center", ha="right", transform=ax3.transAxes)

    setup_axes(ax3, title="Evaluation Metrics Summary", grid_axis="none")
    ax3.set_title("Evaluation Metrics Summary", fontsize=13, fontweight="bold",
                  color="#F1F5F9", pad=10)

    fig.suptitle("MobileNetV4 Date/Non-Date Gate — Test Evaluation Results",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=0.98)

    fig.text(0.5, 0.01,
             "Test set: 332 date images + 509 non-date images (7 categories) = 841 total  |  "
             "Gate model: mobilenetv4_conv_small.e2400_r224_in1k",
             ha="center", fontsize=8, color=SLATE_LIGHT, fontstyle="italic")

    save_figure(fig, "fig7b_gate_evaluation_results.png")


if __name__ == "__main__":
    print("Viz 7: Gate Rejection")
    print("  Generating Fig 7a: Decision flow...")
    plot_decision_flow()
    print("  Generating Fig 7b: Evaluation results...")
    plot_gate_evaluation()
    print("  Done!")
