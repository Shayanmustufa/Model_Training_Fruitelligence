"""
viz1_market_survey.py — Market Survey Analysis
Fig 1a: Price distribution box plots by variety (both markets combined)
Fig 1b: Variety × Market availability heatmap
"""

import sys
from pathlib import Path

# Allow importing viz_config from same directory
sys.path.insert(0, str(Path(__file__).parent))

import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import openpyxl

from viz_config import (
    apply_style, save_figure, setup_axes,
    WATER_PUMP_XLSX, EMPRESS_XLSX, OUTPUT_DIR,
    TEAL, AMBER, EMERALD, CORAL, SLATE_LIGHT, SLATE, SLATE_DARK,
    BG_DARK, BG_CARD, TEAL_LIGHT, AMBER_LIGHT, ORIGIN_COLORS,
)


def load_water_pump_data():
    """Load individual vendor price records from Water Pump survey."""
    wb = openpyxl.load_workbook(str(WATER_PUMP_XLSX), data_only=True)
    ws = wb["Survey Data"]
    records = []
    for row in ws.iter_rows(min_row=5, max_row=ws.max_row, values_only=True):
        shop, time, location, variety, origin, min_p, max_p = row[0], row[1], row[2], row[3], row[4], row[5], row[6]
        if variety is None:
            continue
        variety = str(variety).strip()
        origin = str(origin).strip() if origin else ""
        try:
            min_price = float(min_p) if min_p else None
            max_price = float(max_p) if max_p else None
        except (ValueError, TypeError):
            continue
        if min_price is not None:
            records.append({
                "shop": str(shop).strip() if shop else "",
                "variety": variety,
                "origin": origin,
                "price": min_price,
                "market": "Water Pump",
            })
        if max_price is not None and max_price != min_price:
            records.append({
                "shop": str(shop).strip() if shop else "",
                "variety": variety,
                "origin": origin,
                "price": max_price,
                "market": "Water Pump",
            })
    wb.close()
    return records


def load_empress_data():
    """Load individual vendor price records from Empress Market survey."""
    wb = openpyxl.load_workbook(str(EMPRESS_XLSX), data_only=True)
    ws = wb.active
    records = []
    for row in ws.iter_rows(min_row=5, max_row=ws.max_row, values_only=True):
        if row[0] is None:
            continue
        shop = str(row[0]).strip()
        origin = str(row[2]).strip() if row[2] else ""
        variety = str(row[3]).strip() if row[3] else ""
        price_raw = row[4]
        if not variety:
            continue
        # Normalize variety names
        name_map = {"Zahidi": "Zahedi", "Muzafati": "Mazafati", "Sukri": "Sukkari"}
        variety = name_map.get(variety, variety)
        # Handle prices like "400-600"
        try:
            price_str = str(price_raw).strip()
            if "-" in price_str:
                parts = price_str.split("-")
                for p in parts:
                    records.append({
                        "shop": shop, "variety": variety, "origin": origin,
                        "price": float(p.strip()), "market": "Empress Market",
                    })
            else:
                records.append({
                    "shop": shop, "variety": variety, "origin": origin,
                    "price": float(price_str), "market": "Empress Market",
                })
        except (ValueError, TypeError):
            continue
    wb.close()
    return records


def get_origin_for_variety(records, variety):
    """Get the most common origin for a variety."""
    origins = [r["origin"] for r in records if r["variety"] == variety and r["origin"]]
    if not origins:
        return "Unknown"
    from collections import Counter
    return Counter(origins).most_common(1)[0][0]


def plot_price_boxplots(all_records):
    """Fig 1a: Price distribution box plots."""
    apply_style()

    # Group prices by variety
    from collections import defaultdict
    variety_prices = defaultdict(list)
    variety_market_prices = defaultdict(lambda: defaultdict(list))
    for r in all_records:
        variety_prices[r["variety"]].append(r["price"])
        variety_market_prices[r["variety"]][r["market"]].append(r["price"])

    # Sort by median price descending
    sorted_varieties = sorted(variety_prices.keys(), key=lambda v: np.median(variety_prices[v]), reverse=True)

    fig, ax = plt.subplots(figsize=(12, 8))

    positions = list(range(len(sorted_varieties)))
    bp_data = [variety_prices[v] for v in sorted_varieties]

    # Box plots
    bp = ax.boxplot(
        bp_data,
        positions=positions,
        vert=False,
        patch_artist=True,
        widths=0.55,
        showfliers=True,
        flierprops=dict(marker="o", markersize=4, alpha=0.5, markerfacecolor=SLATE_LIGHT),
        medianprops=dict(color="#F1F5F9", linewidth=2),
        whiskerprops=dict(color=SLATE_LIGHT, linewidth=1),
        capprops=dict(color=SLATE_LIGHT, linewidth=1),
    )

    # Color boxes by origin
    for i, (variety, box) in enumerate(zip(sorted_varieties, bp["boxes"])):
        origin = get_origin_for_variety(all_records, variety)
        color = ORIGIN_COLORS.get(origin, SLATE)
        box.set_facecolor(color)
        box.set_alpha(0.65)
        box.set_edgecolor("#F1F5F9")
        box.set_linewidth(1)

    # Overlay scatter points with market distinction
    for i, variety in enumerate(sorted_varieties):
        for market, marker, alpha in [("Water Pump", "D", 0.7), ("Empress Market", "o", 0.7)]:
            prices = variety_market_prices[variety].get(market, [])
            if prices:
                jitter = np.random.default_rng(42).uniform(-0.15, 0.15, len(prices))
                ax.scatter(
                    prices, [i + j for j in jitter],
                    marker=marker, s=25, alpha=alpha,
                    edgecolors="#F1F5F9", linewidths=0.5,
                    color=TEAL_LIGHT if market == "Water Pump" else AMBER_LIGHT,
                    zorder=5,
                )

    # Annotate medians
    for i, variety in enumerate(sorted_varieties):
        med = int(np.median(variety_prices[variety]))
        ax.annotate(
            f"₨{med:,}", xy=(med, i), xytext=(12, 0),
            textcoords="offset points", fontsize=8, color="#F1F5F9",
            fontweight="bold", va="center",
        )

    ax.set_yticks(positions)
    ax.set_yticklabels(sorted_varieties, fontsize=10, fontweight="bold")
    ax.invert_yaxis()
    setup_axes(ax, title="Market Price Distribution by Date Variety",
               xlabel="Price (PKR / kg)", grid_axis="x")

    # Origin legend
    handles = [
        mpatches.Patch(color=AMBER, alpha=0.65, label="Saudi Arabia"),
        mpatches.Patch(color=TEAL, alpha=0.65, label="Iran"),
        mpatches.Patch(color=EMERALD, alpha=0.65, label="Pakistan"),
        plt.Line2D([], [], marker="D", color=TEAL_LIGHT, linestyle="", markersize=6, label="Water Pump Market"),
        plt.Line2D([], [], marker="o", color=AMBER_LIGHT, linestyle="", markersize=6, label="Empress Market"),
    ]
    ax.legend(handles=handles, loc="lower right", framealpha=0.8)

    fig.suptitle("Karachi Dates Market Survey — Price Analysis",
                 fontsize=16, fontweight="bold", color="#F8FAFC", y=0.98)
    save_figure(fig, "fig1a_market_price_boxplots.png")


def plot_availability_heatmap(all_records):
    """Fig 1b: Variety × Market availability heatmap."""
    apply_style()

    from collections import defaultdict
    # Count unique shops per variety per market
    variety_market_shops = defaultdict(lambda: defaultdict(set))
    for r in all_records:
        variety_market_shops[r["variety"]][r["market"]].add(r["shop"])

    markets = ["Water Pump", "Empress Market"]
    all_varieties = sorted(set(r["variety"] for r in all_records),
                           key=lambda v: sum(len(variety_market_shops[v][m]) for m in markets), reverse=True)

    data = np.zeros((len(all_varieties), len(markets)))
    for i, v in enumerate(all_varieties):
        for j, m in enumerate(markets):
            data[i, j] = len(variety_market_shops[v][m])

    fig, ax = plt.subplots(figsize=(8, 9))
    im = ax.imshow(data, cmap="YlOrRd", aspect="auto", vmin=0)

    ax.set_xticks(range(len(markets)))
    ax.set_xticklabels(markets, fontsize=11, fontweight="bold")
    ax.set_yticks(range(len(all_varieties)))
    ax.set_yticklabels(all_varieties, fontsize=10)

    # Annotate cells
    for i in range(len(all_varieties)):
        for j in range(len(markets)):
            val = int(data[i, j])
            color = "#1E293B" if val > 4 else "#F1F5F9"
            ax.text(j, i, str(val) if val > 0 else "—",
                    ha="center", va="center", fontsize=11, fontweight="bold", color=color)

    cbar = fig.colorbar(im, ax=ax, shrink=0.6, label="# Shops Reporting")
    cbar.ax.yaxis.label.set_color("#CBD5E1")
    cbar.ax.tick_params(colors="#CBD5E1")

    # Highlight the 8 model-classified varieties
    model_varieties = {"Ajwa", "Amber", "Kalmi", "Mabroom", "Mazafati", "Rabbi", "Sagai", "Zahedi"}
    for i, v in enumerate(all_varieties):
        if v in model_varieties:
            ax.get_yticklabels()[i].set_color(TEAL_LIGHT)
            ax.get_yticklabels()[i].set_fontweight("bold")

    setup_axes(ax, title="Date Variety Availability Across Karachi Markets",
               grid_axis="none")
    ax.set_xlabel("")
    ax.set_ylabel("")

    # Add note about highlighted varieties
    ax.annotate("Highlighted = 8 model-classified varieties",
                xy=(0.5, -0.06), xycoords="axes fraction",
                ha="center", fontsize=9, color=TEAL_LIGHT, fontstyle="italic")

    fig.suptitle("Vendor Availability Heatmap",
                 fontsize=15, fontweight="bold", color="#F8FAFC", y=0.97)
    save_figure(fig, "fig1b_market_availability_heatmap.png")


if __name__ == "__main__":
    print("Viz 1: Market Survey Analysis")
    print("  Loading Water Pump data...")
    wp = load_water_pump_data()
    print(f"    {len(wp)} records")
    print("  Loading Empress Market data...")
    em = load_empress_data()
    print(f"    {len(em)} records")
    all_records = wp + em
    print(f"  Total: {len(all_records)} records")

    print("  Generating Fig 1a: Price box plots...")
    plot_price_boxplots(all_records)
    print("  Generating Fig 1b: Availability heatmap...")
    plot_availability_heatmap(all_records)
    print("  Done!")
