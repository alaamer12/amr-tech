---
title: "Interactive Aside Notebooks & Governance: When .ipynb Beats .md"
description: "Designing auxiliary governance notebooks (Security, Roadmap, BiasAudit, Ethics, DataPolicy): flat naming outside numeric sequence, the .md vs. .ipynb decision gate, real Fairlearn BiasAudit code, Zero-Notebook indexing rules, and structuring logical stakeholder questionnaires."
date: 2026-12-27
category: "Software Engineering"
tags: ["governance", "fairlearn", "security", "bias-audit", "ipywidgets", "plotly", "documentation", "jupyter"]
thumbnail: ./_assets/cover-aside-governance.jpg
order: 7
lang: en
---

Serious data science and ML projects carry cross-cutting concerns—security vulnerability scans, demographic fairness audits, sprint roadmaps, PII retention rules, and ethical trade-offs—that do not belong inside `02-Preprocessing.ipynb` or `03-Modeling.ipynb`. Cramming governance into modeling notebooks bloats the technical pipeline; ignoring it leaves production systems unaudited.

The architectural solution is **Aside Notebooks**—dedicated auxiliary files living cleanly alongside the numbered pipeline. Yet a crucial question immediately follows: *why should an aside file be an `.ipynb` notebook at all instead of an ordinary `.md` file?*

> **Key Takeaways**
> - **Keep Aside files flat-named outside the numeric sequence:** Name them `Security.ipynb`, `BiasAudit.ipynb`, `Roadmap.ipynb`, `DataPolicy.md`, or `Ethics.md` (grouped optionally under `/meta` or `/docs`)—never force artificial numbers like `90-Security.ipynb`.
> - **Default to `.md`; promote to `.ipynb` *only* when executable interactivity earns it:** Static policies, governance text, and licenses belong in `.md` for clean Git diffs and static docs; use `.ipynb` strictly for **living, demo-able audit reports** running real scanners, fairness metrics, Gantt timelines, or interactive threshold sliders.
> - **Build realistic, executable audits—not toy demos:** A production `BiasAudit.ipynb` leverages real libraries (`scikit-learn`, `fairlearn.metrics.MetricFrame`, `demographic_parity_difference`, and `ipywidgets.interact`) to expose subgroup recall disparities and test threshold remediation live.
> - **Index Asides cleanly according to project scale:** In single-zero projects, add a brief `## Supplementary Notebooks` table at the end of `00-Overview.ipynb`; in multi-zero projects, keep main technical indexes pure and collect governance files inside **`00z-Asides-Index.ipynb`**.
> - **Structure embedded stakeholder/user feedback questionnaires logically:** Follow a progressive funnel (*Brief Demographics → Themed General-to-Specific Scales → Conditional Follow-Ups → Open-Ended Future Expectations → Thank You*).

---

## 1. The Decision Gate: Static `.md` vs. Interactive `.ipynb`

Every governance artifact starts at one clear architectural fork: **does this document execute live code or render dynamic diagnostics?**

![Split architectural decision diagram contrasting lightweight static slate-blue Markdown document sheets on the left against active multi-layered interactive notebook consoles with sliders, charts, and verification shields on the right](./_assets/diagram-aside-decision.jpg)

```mermaid
flowchart TD
    Doc["New Governance / Auxiliary Document<br/>(Security, Roadmap, Ethics, Bias, Policy)"] --> Q1{"Does it run live scans, compute metrics,<br/>render dynamic charts, or expose interactive widgets?"}
    Q1 -->|"No (Static Policy / Text)"| MD["Use Plain Markdown (.md)<br/>Clean Git diffs, lightweight, MkDocs/GitHub ready<br/>e.g., Ethics.md, DataPolicy.md, SECURITY.md"]
    Q1 -->|"Yes (Living Audit / Demo)"| NB["Use Interactive Aside Notebook (.ipynb)<br/>Executable verification & stakeholder transparency<br/>e.g., BiasAudit.ipynb, Security.ipynb, Roadmap.ipynb"]
```

### Practical Catalog of Interactive Aside Notebooks

| Aside File | Default Format | Justified `.ipynb` Interactivity (When Promoted to Notebook) |
| :--- | :---: | :--- |
| **`Security.ipynb`** | `.md` → `.ipynb` if live | Executes `bandit -r ./src`, dependency CVE checks (`safety`), `.env` schema audits, access-log heatmaps, and live `cryptography.fernet.Fernet` encryption demos. |
| **`Roadmap.ipynb`** | `.md` → `.ipynb` if visual | Renders dynamic **Gantt timelines** (`plotly.express.timeline`), queries live GitHub Issues sprint progress via API, and adds milestone filter widgets. |
| **`BiasAudit.ipynb`** | **`.ipynb`** *(Code-Driven)* | Computes disaggregated subgroup metrics via **`fairlearn`**, plots confusion matrices by demographic group, and simulates decision thresholds interactively. |
| **`Ethics.ipynb`** | `.md` *(default)* | Promoted to `.ipynb` only when pairing ethical risk tables with interactive `"What-if"` threshold sliders (`ipywidgets.interact`) illustrating false-positive harms. |
| **`DataPolicy.ipynb`** | `.md` *(default)* | Promoted to `.ipynb` when running live `jsonschema` policy checks, regex/`presidio` PII scans, or 90-day retention purge simulations. |

---

## 2. Production Blueprint: Realistic `BiasAudit.ipynb` with `fairlearn`

Rather than leaving fairness as vague prose, an interactive `BiasAudit.ipynb` loads actual model predictions alongside a protected attribute (`gender`, `age_group`, etc.) and evaluates subgroup parity live:

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from ipywidgets import interact
from IPython.display import Markdown, display
from sklearn.metrics import accuracy_score, precision_score, recall_score
from fairlearn.metrics import (
    MetricFrame,
    selection_rate,
    demographic_parity_difference,
)

# 1. Evaluation frame containing ground truth, predicted probabilities, and sensitive attribute
df = pd.DataFrame({
    "y_true": [1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
    "y_prob": [0.90, 0.20, 0.85, 0.40, 0.30, 0.95, 0.10, 0.88, 0.50, 0.76],
    "gender": ["F", "M", "F", "F", "M", "F", "M", "M", "F", "M"],
})
df["y_pred"] = (df["y_prob"] >= 0.50).astype(int)

# 2. Disaggregated subgroup performance table
mf = MetricFrame(
    metrics={
        "accuracy": accuracy_score,
        "precision": precision_score,
        "recall": recall_score,
        "selection_rate": selection_rate,
    },
    y_true=df["y_true"],
    y_pred=df["y_pred"],
    sensitive_features=df["gender"],
)
display(mf.by_group)

# 3. Side-by-side visual audit
mf.by_group.T.plot(kind="bar", figsize=(9, 4.5), colormap="coolwarm")
plt.title("Disaggregated Model Metrics by Group")
plt.ylabel("Score")
plt.xticks(rotation=0)
plt.grid(axis="y", alpha=0.3)
plt.tight_layout()
plt.show()

# 4. Interactive threshold simulator for stakeholder fairness remediation
@interact(threshold=(0.10, 0.90, 0.05))
def simulate_threshold(threshold=0.50):
    adjusted = (df["y_prob"] >= threshold).astype(int)
    dp_diff = demographic_parity_difference(
        y_true=df["y_true"],
        y_pred=adjusted,
        sensitive_features=df["gender"],
    )
    mf_sim = MetricFrame(
        metrics={"recall": recall_score, "selection_rate": selection_rate},
        y_true=df["y_true"],
        y_pred=adjusted,
        sensitive_features=df["gender"],
    )
    display(mf_sim.by_group)
    display(Markdown(f"**Demographic Parity Difference at `t={threshold:.2f}`:** `{dp_diff:.3f}`"))
```

This single executable audit immediately proves why `.ipynb` wins here: reviewers can drag the decision threshold live, observe how subgroup recall and demographic parity shift, and record concrete remediation decisions in a closing summary cell.

---

## 3. Naming & Indexing Aside Files Across Project Scales

* **Naming Rule:** Never insert Aside files into the numbered execution sequence (`01-`, `02-`). Use clean flat titles (`Security.ipynb`, `BiasAudit.ipynb`, `Roadmap.ipynb`, `DataPolicy.md`) or an optional `Aside-` prefix / `/meta` subfolder if grouping helps.
* **Single Zero-Notebook Projects:** List Aside files **briefly** at the bottom of `00-Overview.ipynb` in a compact `## Supplementary Notebooks` table (*mention, don't explain*) so the overview stays technically focused.
* **Multi-Zero Projects (`00a..00e`):** Keep technical indexes (`00b-Preprocessing-Index`, `00c-Modeling-Index`) completely free of governance clutter, and route all Aside files into a dedicated **`00z-Asides-Index.ipynb`**.

---

## 4. Practical Note: Designing Logical Feedback Questionnaires for Research & Project Reviews

When a project includes a **user feedback survey, stakeholder evaluation form, or interactive research questionnaire** (embedded in an aside document or companion form), organize questions in a disciplined **six-stage funnel** to maximize response quality and completion rates:

| Stage | Purpose | Design Rule |
| :---: | :--- | :--- |
| **1. Brief Demographics** | Enable cohort filtering (role, experience level, region) | Keep short, non-intrusive, and optional where possible. |
| **2. Thematic Grouping** | Prevent mental context-switching | Cluster items by theme (*General Usage → Specific Features → Issues*). |
| **3. General to Specific** | Ease respondents into deeper critique | Lead with overall satisfaction (1–5 Likert scale) before drilling into edge cases; place multiple-choice/scales *before* open-ended prompts. |
| **4. Conditional Follow-Ups (Skip Logic)** | Avoid asking irrelevant questions | Surface root-cause text boxes only when triggered (e.g., only if respondent selects *"Unsatisfied"*). |
| **5. Forward-Looking Open Questions** | Capture qualitative signal & roadmap ideas | Close with requested features and recommendation rationale (*"Would you recommend this? Why?"*). |
| **6. Acknowledgement** | Respect the respondent's time | End cleanly with a thank-you note stating how feedback improves the project. |

---

## System Summary: The Complete Professional Notebook Stack

Every layer of this eight-part architecture reinforces the next: disciplined **`TC → CC → Observation TC`** cells keep individual scripts readable; **output curation and stream control** eliminate noise; **audience-aware narration and domain sections** earn stakeholder trust; **hierarchical naming (`00a..00z`, `03-0a → 03-01`, `zz-Conclusion`)** lets small experiments scale gracefully into 25-notebook pipelines; **shared `config.py`, `.env`, `Parquet`, `pytest`, and MIT licensing** harden day-to-day operations; and **executable Aside Notebooks** turn security, ethics, and fairness into verifiable engineering evidence.
