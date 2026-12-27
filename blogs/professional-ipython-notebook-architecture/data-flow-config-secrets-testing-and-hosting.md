---
title: "Data Flow, Shared Configuration, Secrets, Testing, Licensing & Gist Hosting"
description: "Operational engineering around IPython notebooks: passing processed datasets (CSV, Pickle, Parquet, Redis, papermill), centralizing config (config.py vs. %run pitfalls), .env secrets, inline assert vs. pytest, usage/install guides, MIT licensing vs. third-party data, and GitHub Gist hosting past 100 MB."
date: 2026-12-27
category: "Software Engineering"
tags: ["mlops", "configuration", "secrets", "testing", "licensing", "github-gist", "parquet", "papermill"]
thumbnail: ./_assets/cover-ops-hosting.jpg
order: 6
lang: en
---

Even cleanly written, beautifully narrated notebooks collapse in real projects when operational engineering is neglected: paths break on teammates' machines, identical configuration blocks drift across six files, API keys leak into Git history, datasets outgrow GitHub Gist limits, and third-party datasets get mislabeled under your own MIT license.

This chapter covers the **operational infrastructure surrounding a professional notebook system**: inter-notebook data handoffs, shared configuration without copy-paste drift, secret management, testing tiers, onboarding documentation, licensing hygiene, and external artifact hosting.

> **Key Takeaways**
> - **Persist explicit checkpoints between notebooks instead of recomputing:** Save intermediate datasets under `data/processed/` using **Parquet** (large tabular data), **Pickle** (Python objects), or **CSV** (small human-readable tables), and automate multi-notebook execution with **`papermill`** when pipelines mature.
> - **Never duplicate shared configuration across notebooks:** Prefer a standard **`config.py`** module over `%run 00_config.ipynb`—because `%run` requires the target file to exist at an exact path relative to the active session's working directory—and use `jupytext` / `nbconvert` if you edit config interactively.
> - **Keep credentials strictly in `.env` (gitignored), never in code or Markdown:** Load secrets via `python-dotenv` + `os.getenv()`, supply safe fallbacks/placeholders for public sharing, and adapt cleanly for Colab or JupyterHub secret mounts.
> - **Split testing into two tiers:** Keep fast data/sanity `assert` checks inline inside notebooks, and move comprehensive unit tests into `tests/` executed via **`pytest`** (or an optional `99-Tests.ipynb` runner).
> - **Understand licensing and hosting boundaries:** MIT licenses cover *your* code, prose, and generated plots—never third-party datasets or papers (link long papers rather than pasting them); group small (<10-notebook) pipelines in one GitHub Gist, and offload files exceeding **GitHub Gist's 100 MB cap** to Drive, S3, Hugging Face, DVC, or Git LFS.

---

## 1. Passing Processed Datasets Across Multi-Notebook Pipelines

When `01-Data-Loading.ipynb` produces a cleaned dataset consumed by `02-EDA.ipynb` and `03-Modeling.ipynb`, persist explicit versioned artifacts under a dedicated `data/processed/` directory and document every file dependency in your Zero-Notebook.

```mermaid
flowchart LR
    Env[".env (Gitignored)<br/>API Keys & Tokens"] --> Cfg["config.py<br/>Shared Paths & Constants"]
    Cfg --> NB1["01-Data-Loading.ipynb"]
    NB1 -->|"Write Checkpoint"| Disk["data/processed/<br/>Parquet / Pickle / CSV"]
    Disk -->|"Read Checkpoint"| NB2["02-Feature-Engineering.ipynb"]
    Cfg --> NB2
    NB2 -->|"Automated via papermill"| NB3["03-Model-Training.ipynb"]
    NB3 --> Tests["tests/ (pytest)<br/>+ Inline Sanity Asserts"]
```

### Choosing the Right Inter-Notebook Persistence Format

| Persistence Option | Best Used For | Strengths | Cautions |
| :--- | :--- | :--- | :--- |
| **Parquet** (`df.to_parquet()`) | Medium-to-large tabular datasets | Columnar compression, fast I/O, preserves exact dtypes | Binary format (not plain-text inspectable) |
| **Pickle** (`pickle.dump()`) | Arbitrary Python objects, fitted scalers, dicts | Zero conversion boilerplate | Python-version sensitive; never unpickle untrusted files |
| **CSV / JSONL** | Small datasets, cross-tool portability | Human-readable, universal | Slow on large data; loses exact dtypes (`datetime`, `category`) |
| **Redis / In-Memory Store** | Shared live servers, real-time streaming notebooks | Zero disk serialization latency | Requires running server infrastructure |
| **`papermill` Automation** | Programmatic batch execution across notebooks | Injects parameters/paths cleanly across `01 → 04` in CI | Adds lightweight orchestration dependency |

---

## 2. Shared Configuration (`config.py` vs. `%run`) & `.env` Secrets

### Why `config.py` Beats `%run 00_config.ipynb`

Never copy-paste identical constants or helper paths across `01_note.ipynb`, `02_note.ipynb`, and `03_note.ipynb`. You have two centralization patterns—with one important session pitfall:

1. **Recommended — Standard Python Module (`config.py`):** Import cleanly (`from config import DATA_DIR, SEED, Config`) from any notebook, test script, or CLI tool with full IDE autocomplete and zero session-coupling issues. If you prefer authoring configuration in a notebook, use `jupytext` or `nbconvert` to auto-sync it to `config.py`.
2. **Notebook Magic (`%run ../config/00_config.ipynb`):** Executes the config notebook inside the active kernel namespace—**but requires the file to physically exist at that exact relative path in the current session**. Always avoid hardcoded absolute paths (`/home/user/...`), use relative paths, and guard with `try/except FileNotFoundError` so collaborators get an actionable error instead of a cryptic traceback.

### Managing `.env` Variables & API Tokens Safely

1. Store all secrets in a root **`.env`** file and immediately add `.env` to **`.gitignore`**.
2. Load credentials exclusively inside Code Cells via `python-dotenv`:
```python
from dotenv import load_dotenv
import os

load_dotenv()
API_KEY = os.getenv("OPENAI_API_KEY") or "your-api-key-here"  # Safe placeholder for public sharing
```
3. Never print secrets to cell output or paste tokens into Markdown cells; in **Google Colab**, load secrets via Colab's Secrets manager or mounted private Drive config rather than committing keys; in **JupyterHub**, rely on host-mounted environment variables.

---

## 3. Two-Tier Testing Strategy for Notebooks

| Testing Layer | Where It Lives | Purpose & Pattern |
| :--- | :--- | :--- |
| **Tier 1: Fast Inline Sanity Checks** | Inside pipeline notebooks under a labeled `### Sanity Check` heading | Catch broken assumptions before expensive training runs using concise **`assert`** statements (`assert not df.isnull().any().any(), "Nulls found after cleaning"`)—never noisy debug `print()` walls. |
| **Tier 2: Formal Unit & Regression Tests** | External **`tests/` directory** (`tests/test_cleaning.py`) run with **`pytest`** (or optional `99-Tests.ipynb` using `%run`) | Thoroughly test extracted `.py` modules and edge cases automatically in CI without cluttering analytical notebooks. |

---

## 4. Onboarding Instructions, External Papers & Licensing Hygiene

### Where to Place Usage, Installation & Contribution Instructions
Always include onboarding instructions when sharing notebooks publicly or as reusable demos:
* **Top `TC` (Overview & Setup):** Explicit **How to Use** (*"Runtime → Run All; adjust `CONFIG`; check `./results/`"*), **How to Install** (`!pip install -r requirements.txt` + local virtualenv note), and a brief **How to Contribute** summary (fork → branch → PR).
* **Bottom `TC` (Extend / Contribute):** Concrete extension hooks (*"Add a new model under `ModelTraining` and open a PR"*) plus maintainer contact links.

### Long READMEs & Research Papers: Link vs. Summarize
Never paste a 15-page paper or an entire repository `README.md` into a Markdown cell. **Link directly** to full papers and READMEs for background reference, and **summarize only the exact methodology, equations, or findings** required to understand the code immediately below.

### Copyright, MIT Licensing & Third-Party Attribution
Notebooks do not inherit an open-source license automatically—you must declare one explicitly (in the top/bottom `TC`, as a header comment in the first `CC`, and via a repo-level `LICENSE` file for GitHub detection).
* **What Your MIT License Covers:** Your code cells, Markdown prose, and generated charts/outputs.
* **What It Does *Not* Cover:** Third-party datasets (e.g., IBM Telco Churn under `CC BY-NC-SA 4.0`) or adapted snippets—always cite their exact source URL and original license separately.

---

## 5. GitHub Gists & Handling Artifacts Beyond 100 MB

For lightweight, portable sharing (<10 tightly related notebooks), **grouping all project notebooks + `00-overview.ipynb` + `README.md` inside one GitHub Gist** beats scattering standalone Gists—use one Gist per notebook only when each file is completely independent. Name Gists and inner serialized files cleanly in lowercase with version/date tags (`processed_data-v1-2025-05-01.pkl`, `tokenizer_config.json`), include a short `README.md` showing load code, choose **Public** for citable work vs. **Secret** for prototypes, and cross-reference Gist URLs directly in consuming notebooks.

Because the [GitHub Gists API caps payload sizes at 100 MB](https://docs.github.com/en/rest/gists/gists?apiVersion=2022-11-28#create-a-gist--parameters), offload larger datasets and model checkpoints whenever you cross that threshold:

1. **External Cloud & ML Storage:** Host large files on **Google Drive** (Colab-friendly), **AWS S3 / GCS / Azure Blob**, **Hugging Face Datasets / Hub**, or **Zenodo / Kaggle** (academic datasets), and fetch them programmatically via `!wget` or a `download_data.py` helper documented in `download_links.md`.
2. **Upgrade to a Full GitHub Repository:** Use **GitHub Releases**, **DVC (Data Version Control)**, or **Git LFS** once datasets and notebooks outgrow Gist ergonomics.
3. **Compress & Shard:** Package subsets (`.zip`, `.tar.gz`, train/val/test splits) under 100 MB only when the dataset genuinely fits lightweight distribution.
