"""
viz6_confusion_matrix_gradcam.py — Classification Performance & Explainability
Fig 6a: Aggregated confusion matrix heatmap (ResNet-50, 2nd round, all 5 folds)
Fig 6b: Grad-CAM head vs finetuned comparison (accuracy bars + confidence + per-class heatmap)
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

import json
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.colors import LinearSegmentedColormap

from viz_config import (
    apply_style, save_figure, setup_axes, load_cv_summary,
    CLASS_NAMES, TEAL, TEAL_LIGHT, TEAL_DARK, AMBER, CORAL,
    SLATE, SLATE_LIGHT, SLATE_DARK, EMERALD, BG_CARD, BG_DARK,
    GRADCAM_JSON, TRAINING_DIR, VIOLET,
)


def plot_confusion_matrix():
    """Fig 6a: Aggregated confusion matrix from 2nd training ResNet-50."""
    apply_style()

    summary = load_cv_summary("resnet50", training_round=2)
    folds = summary["folds"]

    # Sum confusion matrices across all 5 folds
    n = len(CLASS_NAMES)
    agg_cm = np.zeros((n, n), dtype=int)
    for fold in folds:
        cm = np.array(fold["performance"]["confusion_matrix"])
        agg_cm += cm

    # Row-normalized version for percentages
    row_sums = agg_cm.sum(axis=1, keepdims=True)
    norm_cm = agg_cm / row_sums * 100

    # Custom colormap (dark → teal)
    colors_cmap = ["#0F172A", "#115E59", "#0D9488", "#5EEAD4", "#F0FDFA"]
    cmap = LinearSegmentedColormap.from_list("teal_seq", colors_cmap, N=256)

    fig, ax = plt.subplots(figsize=(10, 9))
    im = ax.imshow(norm_cm, cmap=cmap, aspect="equal", vmin=0, vmax=100)

    ax.set_xticks(range(n))
    ax.set_yticks(range(n))
    ax.set_xticklabels(CLASS_NAMES, fontsize=10, rotation=45, ha="right", fontweight="bold")
    ax.set_yticklabels(CLASS_NAMES, fontsize=10, fontweight="bold")

    # Annotate cells: count + percentage
    for i in range(n):
        for j in range(n):
            count = agg_cm[i, j]
            pct = norm_cm[i, j]
            if i == j:
                text_color = "#0F172A" if pct > 60 else "#F1F5F9"
                ax.text(j, i, f"{count}\n({pct:.1f}%)", ha="center", va="center",
                        fontsize=8, fontweight="bold", color=text_color)
                # Accent border for diagonal
                rect = plt.Rectangle((j - 0.5, i - 0.5), 1, 1, fill=False,
                                     edgecolor=EMERALD, linewidth=2.5, zorder=5)
                ax.add_patch(rect)
            elif count > 0:
                ax.text(j, i, f"{count}\n({pct:.1f}%)", ha="center", va="center",
                        fontsize=7, color=CORAL, fontweight="bold")
            else:
                ax.text(j, i, "0", ha="center", va="center",
                        fontsize=7, color=SLATE_DARK)

    cbar = fig.colorbar(im, ax=ax, shrink=0.75, label="Row-Normalized (%)")
    cbar.ax.yaxis.label.set_color("#CBD5E1")
    cbar.ax.tick_params(colors="#CBD5E1")

    # Overall accuracy
    total_correct = sum(agg_cm[i, i] for i in range(n))
    total_samples = agg_cm.sum()
    overall_acc = total_correct / total_samples * 100

    setup_axes(ax, title=f"Aggregated Confusion Matrix — ResNet-50, 2nd Training (5 Folds)\n"
                         f"Overall Accuracy: {overall_acc:.2f}% ({total_correct}/{total_samples})",
               xlabel="Predicted Label", ylabel="True Label", grid_axis="none")

    save_figure(fig, "fig6a_confusion_matrix_resnet50.png")


def plot_gradcam_comparison():
    """Fig 6b: Grad-CAM head vs finetuned accuracy + confidence + per-class heatmap."""
    apply_style()

    with open(str(GRADCAM_JSON), "r", encoding="utf-8") as f:
        gc_data = json.load(f)

    folds = [1, 2, 3, 4, 5]
    head_accuracies = [gc_data[f"fold{f}_head"]["accuracy"] for f in folds]
    ft_accuracies = [gc_data[f"fold{f}_finetuned"]["accuracy"] for f in folds]

    # Per-class accuracy matrix (head vs finetuned averaged across folds)
    head_class_acc = {c: [] for c in CLASS_NAMES}
    ft_class_acc = {c: [] for c in CLASS_NAMES}
    head_confidences = []
    ft_confidences = []

    for f in folds:
        head_pca = gc_data[f"fold{f}_head"].get("per_class_accuracy", {})
        ft_pca = gc_data[f"fold{f}_finetuned"].get("per_class_accuracy", {})
        for c in CLASS_NAMES:
            head_class_acc[c].append(head_pca.get(c, 0))
            ft_class_acc[c].append(ft_pca.get(c, 0))
        for pred in gc_data[f"fold{f}_head"]["predictions"]:
            head_confidences.append(pred["confidence"])
        for pred in gc_data[f"fold{f}_finetuned"]["predictions"]:
            ft_confidences.append(pred["confidence"])

    fig = plt.figure(figsize=(16, 10))
    gs = fig.add_gridspec(2, 2, hspace=0.35, wspace=0.3)

    # --- Top left: Accuracy per fold ---
    ax1 = fig.add_subplot(gs[0, 0])
    x = np.arange(len(folds))
    bar_w = 0.35
    b1 = ax1.bar(x - bar_w/2, head_accuracies, bar_w, color=SLATE, alpha=0.8,
                  edgecolor="#F1F5F9", linewidth=0.5, label="Head-Only")
    b2 = ax1.bar(x + bar_w/2, ft_accuracies, bar_w, color=TEAL, alpha=0.85,
                  edgecolor="#F1F5F9", linewidth=0.5, label="Fine-Tuned")

    for bars in [b1, b2]:
        for bar in bars:
            ax1.text(bar.get_x() + bar.get_width()/2, bar.get_height() + 0.5,
                     f"{bar.get_height():.1f}%", ha="center", va="bottom",
                     fontsize=8, fontweight="bold", color="#F1F5F9")

    ax1.set_xticks(x)
    ax1.set_xticklabels([f"Fold {f}" for f in folds], fontsize=10)
    ax1.set_ylim(80, 105)
    setup_axes(ax1, title="Grad-CAM Accuracy: Head vs Fine-Tuned", ylabel="Accuracy (%)", grid_axis="y")
    ax1.legend(loc="lower left", framealpha=0.8)

    # --- Top right: Confidence distribution ---
    ax2 = fig.add_subplot(gs[0, 1])
    bins = np.linspace(0, 100, 25)
    ax2.hist(head_confidences, bins=bins, alpha=0.6, color=SLATE, edgecolor="#F1F5F9",
             linewidth=0.5, label=f"Head (avg: {np.mean(head_confidences):.1f}%)")
    ax2.hist(ft_confidences, bins=bins, alpha=0.6, color=TEAL, edgecolor="#F1F5F9",
             linewidth=0.5, label=f"Fine-Tuned (avg: {np.mean(ft_confidences):.1f}%)")
    setup_axes(ax2, title="Confidence Distribution (All Folds)",
               xlabel="Confidence (%)", ylabel="Count", grid_axis="y")
    ax2.legend(loc="upper left", framealpha=0.8)

    # --- Bottom: Per-class accuracy heatmap (head vs finetuned) ---
    ax3 = fig.add_subplot(gs[1, :])

    # Build matrix: 2 rows (head, finetuned) × 8 classes
    heat = np.zeros((2, len(CLASS_NAMES)))
    for j, c in enumerate(CLASS_NAMES):
        heat[0, j] = np.mean(head_class_acc[c])
        heat[1, j] = np.mean(ft_class_acc[c])

    colors_cmap = ["#7F1D1D", "#DC2626", "#F59E0B", "#10B981", "#0D9488"]
    cmap = LinearSegmentedColormap.from_list("acc_cmap", colors_cmap, N=256)
    im = ax3.imshow(heat, cmap=cmap, aspect="auto", vmin=30, vmax=100)

    ax3.set_xticks(range(len(CLASS_NAMES)))
    ax3.set_xticklabels(CLASS_NAMES, fontsize=10, fontweight="bold")
    ax3.set_yticks([0, 1])
    ax3.set_yticklabels(["Head-Only", "Fine-Tuned"], fontsize=11, fontweight="bold")

    for i in range(2):
        for j in range(len(CLASS_NAMES)):
            val = heat[i, j]
            color = "#0F172A" if val > 80 else "#F1F5F9"
            ax3.text(j, i, f"{val:.1f}%", ha="center", va="center",
                     fontsize=10, fontweight="bold", color=color)

    cbar = fig.colorbar(im, ax=ax3, shrink=0.5, label="Avg Accuracy (%)", orientation="vertical")
    cbar.ax.yaxis.label.set_color("#CBD5E1")
    cbar.ax.tick_params(colors="#CBD5E1")
    setup_axes(ax3, title="Per-Class Accuracy: Head-Only vs Fine-Tuned (Averaged Across 5 Folds)",
               grid_axis="none")

    fig.suptitle("Classification Explainability — Grad-CAM Analysis",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=0.98)

    fig.text(0.5, 0.01,
             "24 test samples per fold (3 per variety) × 5 folds = 240 total  |  "
             "See gradcam_results/ for side-by-side Original → Overlay → Heatmap images",
             ha="center", fontsize=8, color=SLATE_LIGHT, fontstyle="italic")

    save_figure(fig, "fig6b_gradcam_head_vs_finetuned.png")


if __name__ == "__main__":
    print("Viz 6: Confusion Matrix + Grad-CAM")
    print("  Generating Fig 6a: Confusion matrix...")
    plot_confusion_matrix()
    print("  Generating Fig 6b: Grad-CAM comparison...")
    plot_gradcam_comparison()
    print("  Done!")
