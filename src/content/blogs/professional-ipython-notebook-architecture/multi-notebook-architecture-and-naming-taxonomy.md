---
title: "Multi-Notebook Architecture: Decomposition, Scaling & Hierarchical Naming Taxonomy"
description: "Scaling IPython workflows from one file to 25+ notebooks: cell-vs-page reality, ideal length thresholds, decomposing classes and multi-model pipelines, why 'part' beats 'cont.', Multi-Zero (00a..00z) and Sub-Zero (03-0a -> 03-01) naming taxonomies, and one unified zz-Conclusion.ipynb."
date: 2026-12-27
category: "Software Engineering"
tags: ["notebook-architecture", "naming-conventions", "scalability", "multi-notebook", "ml-pipelines", "jupyter"]
thumbnail: ./_assets/cover-multi-notebook.jpg
order: 4
lang: en
---

A single notebook works cleanly for a quick analysis—until it crosses 120 cells, mixes raw ingestion with hyperparameter search, takes 45 minutes to re-execute, and becomes impossible for two engineers to edit without Git merge chaos.

Scaling cleanly does **not** mean avoiding multiple notebooks; it means treating notebooks like **chapters in a technical book**. Having 15 to 25 focused notebooks in an NLP, computer vision, or large-scale ETL repository is completely healthy—provided every file follows a predictable decomposition model and a sortable ==Hierarchical Naming Taxonomy=={terracotta text}.

> **Key Takeaways**
> - **One cell does not equal one page:** A cell is a logical unit of work, whereas a page is ~40–50 rendered lines; aim for **10–30 cells (3–7 printed pages / 2–5 sections)** per notebook, and split once a file approaches **~100 cells** or mixes distinct pipeline stages.
> - **Decompose by responsibility, not arbitrary line counts:** Split multi-stage pipelines (e.g., CNN `Data Prep → EDA → Training → Evaluation`), split coupled classes like `CreateDataset` vs. `ExpandDataset` when strategies grow complex, and choose per-model notebooks when architectures diverge sharply.
> - **Follow strict portable filename hygiene:** Use **all-lowercase with hyphens or underscores** (`03-feature-engineering.ipynb`), never spaces or brackets (`[]`, `()`, `{}`), and only standard domain abbreviations (`EDA`, `NLP`, `CV`, `ML`, `API`, `ETL`).
> - **Scale hierarchically with `00x` Multi-Zero and `NN-0x` Sub-Zero prefixes:** Reserve `00a..00e` (and `00z`) for top-level meta-indexes, use `part` (never ambiguous `cont.`) or `03-0a` → `03-01..03-04` when a stage expands into sub-notebooks, and preserve clean filesystem sorting everywhere.
> - **Multiple overviews are logical; conclusions must remain singular:** Pipelines benefit from local roadmap indexes (`00b-Preprocessing-Index`, `03-0a-LSTM-Overview`), but closure belongs in **one unified `zz-Conclusion.ipynb`** that always sorts last.

---

## 1. Cell vs. Page Reality & Notebook Length Thresholds

A **cell** is a semantic unit of logic or explanation; a **page** is a visual rendering unit (~40–50 lines in PDF/browser export). Five concise cells may fit on one page, while a single class definition or multi-panel plot may occupy half a page on its own.

Instead of optimizing for arbitrary page counts, evaluate notebook health by cell count, conceptual focus, and scroll fatigue:

| Notebook Size | Verdict | Engineering Action |
| :--- | :--- | :--- |
| **< 10 cells** (lacking context/outputs) | **Too Short** | Add narrative framing and observations, or merge into an adjacent stage notebook. |
| **10–30 cells** (2–5 major sections, ~3–7 PDF pages) | **Ideal** | Balanced readability, fast reruns, clean code review. |
| **30–100 cells** | **Acceptable** | Maintain strict ToC anchors and output curation; watch for scope creep. |
| **> 100 cells** (or >500–800 lines / >20 min scroll) | **Too Long** | Decompose into stage-focused notebooks linked via a **Zero-Notebook**. |

### When to Keep Two Classes Together vs. Split Into Two Notebooks

Suppose `01-CreateDataset.ipynb` defines `BaseDataset` (ingestion + schema validation) and `DatasetExpander` (augmentation strategies):
* **Keep them in one notebook** if expansion is compact, tightly coupled, and always executed sequentially with creation.
* **Split into `01-CreateDataset.ipynb` and `02-ExpandDataset.ipynb`** once expansion introduces multiple strategies, heavy outputs, or independent reuse/testing needs—handing off clean `.parquet` or `.pkl` checkpoints between them.

---

## 2. Decomposing Large Workflows & Multi-Model Pipelines

### The Zero-Notebook Pattern (`00-Overview.ipynb`)

The moment a project splits into multiple notebooks (for example, an image-classification CNN workflow spanning *Data Preparation → EDA → Model Training → Model Evaluation*), introduce a **Zero-Notebook** (`00-Project-Overview.ipynb`) at the front. It serves as the project's **control tower**: explaining the objective, folder layout, dependency setup, exact execution sequence, intermediate data artifacts (`.npy`, `.parquet`, `.h5`), and clickable links to every stage.

### Multi-Model Projects: One File per Model vs. One Unified Modeling File

| Project Type | Recommended Model Layout | Naming & Execution Rule |
| :--- | :--- | :--- |
| **Conceptually Distinct Models** *(Random Forest vs. XGBoost vs. LSTM)* or Academic/Teaching Projects | **One notebook per model** (`02-RandomForest-Model.ipynb`, `03-XGBoost-Model.ipynb`, `04-LSTM-Model.ipynb`, `05-Evaluation.ipynb`) | Always **increment sequence numbers uniquely**—never reuse `02-` across parallel models—and group them clearly in the Zero-Notebook table. |
| **Close Variants / GridSearch Benchmarks** or Fast Prototypes | **One unified `02-Modeling.ipynb`** with `## Model 1..N` + `## Comparison` | Keeps real-time side-by-side benchmarking effortless. |
| **Large Production ML Pipelines** *(Hybrid)* | Separate development notebooks per model + **one unified Evaluation/Comparison notebook** | Clean git ownership per engineer without sacrificing centralized benchmarking. |

### Splitting an Overgrown Stage (`03-LSTM`) & Why `part` Beats `cont.`

When a single modeling notebook like `03-LSTM-Model.ipynb` bloats past 500–700 lines across data reshaping, architecture, Optuna tuning, and error analysis, decompose it **inside stage `03`** using explicit semantic sub-stages:

* **Use `part` (`03-LSTM-part1-Prep.ipynb`, `03-LSTM-part2-Architecture.ipynb`) or lettered/numbered sub-stages (`03a-LSTM-Prep.ipynb` or `03-01-LSTM-Prep.ipynb`)** — clear, professional, and infinitely scalable.
* **Never use `cont.` (`03-cont-LSTM.ipynb`)** — ambiguous (*continuation? contribution? content?*) and hides what the notebook actually does.
* If even `03a-LSTM-Prep.ipynb` grows too large, extend hierarchically (`03a1-LSTM-Load.ipynb`, `03a2-LSTM-Clean.ipynb`, `03a3-LSTM-Tokenize.ipynb`) or promote `03-LSTM/` into its own subfolder.

---

## 3. Portable Filename Hygiene & Hierarchical Naming Taxonomy

Filenames must work seamlessly across Windows, Linux, macOS, GitHub URLs, CI pipelines, and terminal scripts:

* **Case & Separators:** Prefer **all-lowercase with hyphens or underscores** (`03-feature-engineering.ipynb` or `03_feature_engineering.ipynb`); hyphens are the cleanest default for web/GitHub ecosystems.
* **Zero Spaces or Special Characters:** Never use spaces, parentheses, brackets, or commas (`Data Analysis (2023).ipynb`, `Model[v2].ipynb` break CLI quoting, URLs, and cross-OS paths).
* **Disciplined Abbreviations:** Allow universally recognized domain acronyms (`EDA`, `NLP`, `CV`, `RNN`, `YOLO`, `API`, `ETL`, `ML`) and define any project-specific terms in a glossary; reject cryptic shorthand like `03-df-hndl-stff.ipynb`.

### Scaling Meta-Indexes: Multi-Zero (`00a..00z`) & Sub-Zero (`03-0a → 03-01`)

Once a repository reaches **15–25+ notebooks**, cramming the entire map into one `00-Overview.ipynb` becomes overwhelming—yet naming multiple files `00-Preprocessing-Index.ipynb` and `00-Modeling-Index.ipynb` breaks numeric sorting. Two clean extensions solve both levels simultaneously:

![Architectural taxonomy map showing top-level 00a-00z amber index tiles feeding into sequential slate-blue stage pillars, branching into nested sage-green sub-stage notebooks, terminating in one terracotta zz-Conclusion monolith, with unnumbered governance plates docked below](./_assets/diagram-notebook-taxonomy.jpg)

1. **Multi-Zero Meta-Index Band (`00a..00z`):** Keep every global/section homepage inside the `00x-` band so they sort cleanly at the very top without colliding with workflow numbers (`01-`, `02-`, ...):
   * `00a-Project-Overview.ipynb` *(Master Wiki Homepage)*
   * `00b-Preprocessing-Index.ipynb`
   * `00c-Modeling-Index.ipynb`
   * `00d-Evaluation-Index.ipynb`
   * `00e-Deployment-Index.ipynb`
   * `00z-Asides-Index.ipynb` *(or `00z-References.ipynb`)*
2. **Sub-Zero Section Indexes (`NN-00` / `NN-0a..0c` → `NN-01..`):** Inside a complex decomposed stage (like `03-LSTM`), avoid awkward names like `030-` or ambiguous `03-LSTM-Overview`. Reserve **`03-0a`, `03-0b`, `03-0c`** for local orientation/theory/metrics notebooks and **`03-01`, `03-02`, ...** for executable stage notebooks:

```mermaid
flowchart TD
    Root["00a-Project-Overview.ipynb<br/>(Master Index)"] --> PreIdx["00b-Preprocessing-Index.ipynb"]
    Root --> ModIdx["00c-Modeling-Index.ipynb"]
    Root --> AsideIdx["00z-Asides-Index.ipynb"]
    ModIdx --> Sub0a["03-0a-LSTM-Overview.ipynb<br/>(Sub-Zero Index)"]
    ModIdx --> Sub0b["03-0b-LSTM-Background.ipynb"]
    Sub0a --> S1["03-01-LSTM-Prep.ipynb"]
    S1 --> S2["03-02-LSTM-Architecture.ipynb"]
    S2 --> S3["03-03-LSTM-Tuning.ipynb"]
    S3 --> S4["03-04-LSTM-Evaluation.ipynb"]
    S4 --> End["zz-Conclusion.ipynb<br/>(Single Unified Closure)"]
```

---

## 4. The Unified Closure Rule: One `zz-Conclusion.ipynb`

While **multiple overview/index notebooks are logical** (because orientation is navigational and scoped to pipelines), **multiple conclusion notebooks dilute synthesis and break narrative closure**.

Every multi-notebook project should terminate in **exactly one holistic conclusion notebook**—named **`zz-Conclusion.ipynb`** (or `99-Conclusion.ipynb` in strict numeric-only repos, or `zz-Final-Report.ipynb` for research submissions)—so it **always sorts dead last** in GitHub, JupyterLab, and file explorers. Inside `zz-Conclusion.ipynb`, bring the entire project together in one stakeholder-ready artifact: *Summary of Objectives → Cross-Model Final Comparison Table → Lessons Learned → Limitations & Assumptions → Future Work & Deployment Next Steps → Reproducibility Notes*.
