# FYP visualizations

The original figure generators, outputs (including unapproved variants), and
output ZIP are preserved. Generators now find this repository from their own
location and write to this directory's `output` folder. External data remains in
its original sibling locations outside the repository; no external files were moved.

Run an individual generator from the repository root, for example:

```powershell
python research/visualizations/scripts/viz1_market_survey.py
```

These scripts need their existing scientific Python dependencies and source
datasets. They are not required to build or run either frontend.

Input availability checked on 2026-11-08 (paths relative to repository root):

| Input | Path | Availability |
| --- | --- | --- |
| Market survey: Water Pump | `../Date_Market_Survey_Karachi(Water Pump).xlsx` | Present |
| Market survey: Express Market | `../Dates_Market_Survey(Express Market).xlsx` | Present |
| Dataset directory | `../Dataset work` | Present |
| Training summaries | `../Model Training Summary` | Present |
| Gate evaluation | `../Model Training Summary/gate_evaluation_report.json` | Present |
| Grad-CAM summary | `../Model Training Summary/gradcam_results/gradcam_results_summary.json` | Present |
| Local gate configuration | `backend/Gate/gate_config.json` | Present |

All listed inputs were present during cleanup. Regeneration was not requested;
existing figure files and ZIP contents remain unchanged. Individual generators
may require additional files within the external training and dataset folders.
