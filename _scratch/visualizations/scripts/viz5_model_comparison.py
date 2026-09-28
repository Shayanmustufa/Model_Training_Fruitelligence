"""
viz5_model_comparison.py — Deep Learning Model Comparison
Fig 5a: Accuracy/Precision/Recall/F1 grouped bars (2nd round, 1st round delta)
Fig 5b: Efficiency metrics 2×2 grid (params, checkpoint, VRAM, throughput)
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

import json
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches

from viz_config import (
    apply_style, save_figure, setup_axes, load_cv_summary,
    MODEL_COLORS, MODEL_NAMES, TEAL, AMBER, CORAL, VIOLET,
    SLATE_LIGHT, SLATE_DARK, EMERALD, BG_CARD, BG_DARK,
    CLASS_NAMES, TRAINING_DIR,
)

ARCH_KEYS = ["efficientnetv2s", "resnet50", "vgg19", "mobilevit"]


def load_all_summaries():
    """Load all 8 JSON summaries (4 archs × 2 rounds)."""
    data = {}
    for arch in ARCH_KEYS:
        for round_num in [1, 2]:
            key = f"{arch}_r{round_num}"
            data[key] = load_cv_summary(arch, round_num)
    return data


def extract_cv_metrics(summary):
    """Extract cross-validation metrics."""
    cv = summary["cross_validation"]
    return {
        "accuracy": cv["accuracy"]["mean"] * 100,
        "accuracy_std": cv["accuracy"]["std"] * 100,
        "precision": cv["precision_macro"]["mean"] * 100,
        "precision_std": cv["precision_macro"]["std"] * 100,
        "recall": cv["recall_macro"]["mean"] * 100,
        "recall_std": cv["recall_macro"]["std"] * 100,
        "f1": cv["macro_f1"]["mean"] * 100,
        "f1_std": cv["macro_f1"]["std"] * 100,
    }


def extract_efficiency(summary):
    """Extract efficiency metrics averaged across folds."""
    folds = summary["folds"]
    total_params = folds[0]["efficiency"]["total_params"]
    checkpoint_mb = np.mean([f["efficiency"]["checkpoint_mb"] for f in folds])
    peak_gpu_mb = np.mean([f["efficiency"]["peak_gpu_mb"] for f in folds])
    throughput = np.mean([f["efficiency"]["throughput_img_s"] for f in folds])
    latency = np.mean([f["efficiency"]["latency_ms"] for f in folds])
    train_time = np.mean([f["efficiency"]["total_train_s"] for f in folds])
    return {
        "params_m": total_params / 1e6,
        "checkpoint_mb": checkpoint_mb,
        "peak_gpu_mb": peak_gpu_mb,
        "throughput": throughput,
        "latency_ms": latency,
        "train_time_s": train_time,
    }


def plot_accuracy_comparison(all_data):
    """Fig 5a: Grouped bar chart of Accuracy, Precision, Recall, Macro F1."""
    apply_style()

    metrics = ["accuracy", "precision", "recall", "f1"]
    metric_labels = ["Accuracy", "Precision", "Recall", "Macro F1"]
    n_metrics = len(metrics)
    n_models = len(ARCH_KEYS)

    fig, ax = plt.subplots(figsize=(14, 7))

    bar_width = 0.17
    x = np.arange(n_metrics)

    for i, (arch, name, color) in enumerate(zip(ARCH_KEYS, MODEL_NAMES, MODEL_COLORS)):
        r2 = extract_cv_metrics(all_data[f"{arch}_r2"])
        r1 = extract_cv_metrics(all_data[f"{arch}_r1"])
        vals = [r2[m] for m in metrics]
        errs = [r2[f"{m}_std"] for m in metrics]
        deltas = [r2[m] - r1[m] for m in metrics]

        positions = x + i * bar_width - (n_models - 1) * bar_width / 2
        bars = ax.bar(positions, vals, bar_width, color=color, alpha=0.85,
                       edgecolor="#F1F5F9", linewidth=0.5, label=name,
                       yerr=errs, capsize=3, error_kw=dict(color=SLATE_LIGHT, lw=1))

        # Annotate values and deltas
        for j, (bar, val, delta) in enumerate(zip(bars, vals, deltas)):
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + errs[j] + 0.3,
                    f"{val:.2f}%", ha="center", va="bottom", fontsize=7,
                    fontweight="bold", color="#F1F5F9")
            if abs(delta) > 0.01:
                sign = "+" if delta > 0 else ""
                delta_color = EMERALD if delta > 0 else CORAL
                ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + errs[j] + 1.2,
                        f"{sign}{delta:.2f}%", ha="center", va="bottom", fontsize=6,
                        color=delta_color, fontstyle="italic")

    # Star the best per metric
    for j, m in enumerate(metrics):
        best_val = max(extract_cv_metrics(all_data[f"{arch}_r2"])[m] for arch in ARCH_KEYS)
        for i, arch in enumerate(ARCH_KEYS):
            val = extract_cv_metrics(all_data[f"{arch}_r2"])[m]
            if abs(val - best_val) < 0.01:
                pos = x[j] + i * bar_width - (n_models - 1) * bar_width / 2
                ax.plot(pos, val + 2.5, marker="*", markersize=12,
                        color="#F59E0B", zorder=5)

    ax.set_xticks(x)
    ax.set_xticklabels(metric_labels, fontsize=12, fontweight="bold")
    ax.set_ylim(90, 102)
    setup_axes(ax, title="5-Fold Cross-Validation Performance (2nd Training Round)",
               ylabel="Score (%)", grid_axis="y")
    ax.legend(loc="lower left", framealpha=0.8, fontsize=10)

    # Footnote
    fig.text(0.5, 0.01, "Δ values show improvement from 1st → 2nd training round  |  ★ = best per metric",
             ha="center", fontsize=8, color=SLATE_LIGHT, fontstyle="italic")

    fig.suptitle("Deep Learning Architecture Comparison — Classification Metrics",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=0.98)
    save_figure(fig, "fig5a_model_accuracy_comparison.png")


def plot_efficiency_comparison(all_data):
    """Fig 5b: 2×2 grid of efficiency metrics."""
    apply_style()

    fig, axes = plt.subplots(2, 2, figsize=(14, 9))
    axes = axes.flatten()

    eff_data = {}
    for arch in ARCH_KEYS:
        eff_data[arch] = extract_efficiency(all_data[f"{arch}_r2"])

    configs = [
        ("params_m", "Parameters (M)", "{:.1f}M"),
        ("checkpoint_mb", "Checkpoint Size (MB)", "{:.0f} MB"),
        ("peak_gpu_mb", "Peak GPU VRAM (MB)", "{:.0f} MB"),
        ("throughput", "Throughput (img/s)", "{:.0f}"),
    ]

    for idx, (key, title, fmt) in enumerate(configs):
        ax = axes[idx]
        vals = [eff_data[arch][key] for arch in ARCH_KEYS]
        bars = ax.bar(range(len(ARCH_KEYS)), vals, color=MODEL_COLORS, alpha=0.85,
                      edgecolor="#F1F5F9", linewidth=0.5, width=0.6)

        for bar, val in zip(bars, vals):
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + max(vals) * 0.02,
                    fmt.format(val), ha="center", va="bottom", fontsize=9,
                    fontweight="bold", color="#F1F5F9")

        # Highlight ResNet-50 (production model)
        bars[1].set_edgecolor(EMERALD)
        bars[1].set_linewidth(2.5)

        ax.set_xticks(range(len(ARCH_KEYS)))
        ax.set_xticklabels(MODEL_NAMES, fontsize=9, fontweight="bold")

        # Use log scale for checkpoint (VGG19 = 1516 vs MobileViT = 51)
        if key == "checkpoint_mb":
            ax.set_yscale("log")

        setup_axes(ax, title=title, grid_axis="y")

    plt.tight_layout(rect=[0, 0.03, 1, 0.94])

    fig.text(0.5, 0.01, "Green border = Production model (ResNet-50)  |  Data from 2nd training round, averaged across 5 folds",
             ha="center", fontsize=8, color=SLATE_LIGHT, fontstyle="italic")
    fig.suptitle("Model Efficiency & Resource Comparison",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=0.98)
    save_figure(fig, "fig5b_model_efficiency_comparison.png")


if __name__ == "__main__":
    print("Viz 5: Model Comparison")
    all_data = load_all_summaries()
    print("  Loaded 8 JSON summaries")
    print("  Generating Fig 5a: Accuracy comparison...")
    plot_accuracy_comparison(all_data)
    print("  Generating Fig 5b: Efficiency comparison...")
    plot_efficiency_comparison(all_data)
    print("  Done!")
