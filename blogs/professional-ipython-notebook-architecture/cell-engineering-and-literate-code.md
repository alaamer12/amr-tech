---
title: "Cell-Level Engineering: Code Folding, Modularity, Classes & Literate Documentation"
description: "Engineering individual IPython and Colab cells: code folding workarounds, Markdown-per-code thresholds, unified intro cells, function grouping vs. class boundaries, config variables, ?/?? docstrings, and handling massive inline docs like stb_image.h."
date: 2026-12-27
category: "Software Engineering"
tags: ["ipython", "code-folding", "clean-code", "literate-programming", "python-classes", "docstrings", "colab"]
thumbnail: ./_assets/cover-cell-engineering.jpg
order: 1
lang: en
---

Notebook quality is won or lost at the **cell boundary**. Even a brilliant model or pipeline feels chaotic when a 300-line class is jammed next to 200 lines of inline comments, when trivial one-liners drown under redundant prose, or when someone breaks a Python class across multiple cells trying to make it "shorter."

This chapter establishes the concrete engineering rules for **individual Text Cells (`TC`) and Code Cells (`CC`)**: how code folding behaves in Colab, when to split or keep Markdown cells together, how to organize functions, classes, and global variables, when to extract code into `.py` modules, and how to handle massive literate-style header documentation like C/C++'s `stb_image.h`.

> **Key Takeaways**
> - **Simulate code folding with headings and collapsible cells:** Colab lacks VS Code's native block folding, so rely on hierarchical Markdown headings (for sidebar TOC collapse), Colab's cell-collapse toggle, and HTML `<details>` blocks where supported.
> - **Never split a Python `class` across multiple code cells:** Indented methods in a later cell trigger an immediate `SyntaxError` because Python does not carry class scope across cells; keep the whole class in one well-commented `CC` or move it into an external `.py` module.
> - **Scale Markdown-above-code to your audience, and keep intro cells unified:** Always add a `TC` above small code cells (like `pd.read_csv`) in tutorials, Zero-Notebooks, and team pipelines, but skip it for obvious solo utilities; never shatter a coherent intro `TC` (Title + ToC + Overview + Context) into fragmented micro-cells.
> - **Abstract complex logic and expose documentation interactively:** Move large implementations into `.py` files when readers care about outcomes rather than internals, and rely on IPython's built-in `?` (docstring/signature) and `??` (source inspection) operators.
> - **Preserve third-party literate headers unchanged:** When adapting heavily documented source files like `stb_image.h` (200+ lines of top-of-file documentation), never edit or strip the original file—summarize key points in a concise `TC` and link to the official source.

---

## 1. Code Folding & Visual Focus in IPython / Colab

**Code folding** is the ability to collapse or expand blocks of code or prose so readers can focus on high-level flow without scrolling past implementation details. Because **Google Colab** does not offer native syntax-level block folding like VS Code, professional notebook authors achieve the same ergonomic focus through three mechanisms:

1. **Collapsible Hierarchical Headings (`#`, `##`, `###`):** Google Colab automatically builds a collapsible **Table of Contents (TOC)** sidebar and lets users collapse entire subsections under any Markdown heading.
2. **Manual Code-Cell Collapsing:** Clicking the collapse arrow on a Colab code cell hides the implementation while keeping its rendered output visible—ideal for plotting helpers or setup cells.
3. **HTML `<details>` / `<summary>` Blocks (Environment-Aware):** Useful for folding optional deep dives or long reference snippets in GitHub, JupyterLab, and HTML exports (note that Colab's Markdown renderer does not always honor `<details>` interactively inside live sessions, so never rely on it for critical instructions).

````markdown
<details>
  <summary>Click to view helper implementation</summary>

```python
def hidden_helper(x: float) -> float:
    return x * 2.0
```

</details>
````

---

## 2. Granularity of Text Cells (`TC`): Small Code Cells vs. Unified Intro Cells

Two opposite mistakes ruin notebook pacing: **under-documenting** every code block in a shared tutorial, or **over-fragmenting** a coherent narrative header into five tiny Markdown cells.

### When to Place a `TC` Above a Tiny Code Cell (e.g., `pd.read_csv`)

| Notebook Context | Add `TC` Above Small `CC`? | Recommended Practice |
| :--- | :---: | :--- |
| **Tutorial / Educational Notebook** | **Always** | Explain *what* is loaded, *why* now, and any path/schema gotchas. |
| **Zero-Notebook / Documentation** | **Always** | Keep every section skimmable and navigable via hierarchical headings (`###`, `####`). |
| **Collaborative / Production Pipeline** | **Preferably** | Eliminate ambiguity for teammates who didn't write the code. |
| **Personal Solo Exploration** | **Optional** | A crisp inline comment (`# Load housing dataset`) is faster and cleaner. |
| **Self-Evident Utility Call** | **Skip** | Don't add a paragraph above `random.seed(42)` or trivial loop setup. |

### Why You Should Keep the Intro `TC` Unified

When opening a structured notebook (for example, `01_fragment_ds_generator.ipynb` containing the Title, Table of Contents, Overview & Navigation, and Context & Purpose—with no code cells in between), **keep the entire opening orientation inside a single well-structured `TC`**:

* **Semantic Unity:** Title, ToC, Overview, and Purpose form one cohesive mental model that orients the reader before execution starts.
* **No Vertical Fragmentation:** Splitting prose with no intervening `CC` creates awkward cell borders and scrolling friction.
* **Internal Visual Breathing Room:** Use horizontal rules (`---`), consistent bolded labels (`**Purpose:**`, `**Objectives:**`, `**Context:**`), and optionally a `<details open>` wrapper around a long ToC inside that single cell. Split an intro cell *only* if a pipeline injects sections dynamically or inserts interactive prompts between paragraphs.

---

## 3. Function Granularity, Call Placement & Class Boundaries

### Functions: One per `CC` vs. Cohesive Grouping

* **Default to One Function per `CC`** when a function is non-trivial, independently testable, or central to the workflow—this improves debugging isolation and version-control clarity.
* **Group Closely Related Short Functions in One `CC`** when they form a single logical unit (e.g., `clean_data()`, `encode_data()`, and `scale_data()` inside one concise preprocessing cell) so the notebook avoids bloated one-liner clutter.
* **Inline One-Off Micro-Transforms:** If a transformation is a single clear line used only once, a direct expression (`df["clean"] = ...`) beats wrapping it in a throwaway function.

### Define-and-Call Immediately vs. Define Early

| Function Role | Where to Define & Call | Why |
| :--- | :--- | :--- |
| **One-off step in a linear walkthrough** | Define and call in the **same `CC` or immediately next `CC`** | Keeps logic and live output visually adjacent; zero scroll-back friction. |
| **Reusable utility / plotting helper** | Define once early in a dedicated **`## Utilities` section** (preceded by a `TC`), then call across downstream steps | Eliminates duplication while preserving strict top-to-bottom notebook execution order. |
| **Never do this** | Define a function and never call it, or call before defining | Signals dead code or breaks "Restart & Run All" reproducibility. |

### Why You Must Never Split a Python `class` Across Cells

Attempting to break a large class across multiple `CC`s by continuing indented methods in a subsequent cell **fails with a `SyntaxError`**—Python parses each cell as an independent compilation unit and does not carry class indentation scope across cells. Monkey-patching methods onto the class later breaks readability and debugging.

| Class Size & Complexity | Recommended Engineering Action |
| :--- | :--- |
| **Small to Medium Class** | Keep the **entire class in one `CC`**, organized with docstrings and `# --- Section ---` comments, preceded by a `TC` summarizing its responsibilities and public methods (e.g., `.fit()`, `.transform()`). |
| **Large / Reusable Class** | Extract the class into an external Python module (e.g., `src/preprocessing.py`) and import it cleanly (`from src.preprocessing import CustomPreprocessor`). |

---

## 4. Documenting Variables, Constants & Configuration Blocks

Hardcoded thresholds, file paths, and flags scattered across cells make notebooks brittle and untrustworthy. Group all tunable parameters into a dedicated **`## Configuration & Constants`** block near the top of the notebook (`TC` explaining the levers + `CC` defining `ALL_CAPS` constants):

```python
# --- Data Paths & Runtime Configuration ---
DATA_FILE = "./data/customer_churn.csv"
SEED = 42
DEBUG_MODE = False

# --- Modeling & Visualization Defaults ---
MAX_ITER = 1000
TOLERANCE = 1e-4
FIGSIZE = (12, 6)
COLOR_MAP = "viridis"
```

Reserve inline `# comments` for single-step variables (like `FEATURES = [...]`), and promote any variable that governs multiple downstream sections (such as a dynamic decision `THRESHOLD`) into a brief preceding `TC`.

---

## 5. Abstracting Heavy Source Code & Interactive Inspection (`?` / `??`)

Full implementation code inside a notebook is ideal when **teaching a concept step-by-step** or showcasing a small core utility. When building executive reports, analytical pipelines, or large systems where readers care primarily about **workflow and outcomes**, dumping hundreds of lines of implementation code distracts from the story.

1. **Move Heavy Implementation to `.py` Modules:** Place core classes in `utils.py`, `models.py`, or `pipeline.py` and import them cleanly—optionally linking directly to the source file (`[See full implementation](./models.py)`).
2. **Expose Documentation Interactively with `?` and `??`:** IPython natively inspects docstrings and signatures across **functions, classes, methods, and entire modules** without cluttering the notebook with raw source dumps:

```python
# Inspect docstring and call signature (works on functions, classes, methods, and modules)
CustomPreprocessor?
CustomPreprocessor.transform?

# Inspect full Python source code on demand (when available)
CustomPreprocessor??
```

---

## 6. Case Study: Handling Massive Inline Docs (`stb_image.h` Pattern)

Single-header C/C++ libraries and scientific modules—most famously Sean Barrett's **`stb_image.h`** (which opens with **200+ lines** of usage macros, format notes, revision history, and contributor credits inside a block comment)—represent classic **in-file literate programming**. When adapting such heavily documented code into a notebook environment, **do not paste 200 lines of comments into a Code Cell, and never edit or strip the official source file**.

| Scenario | Correct Engineering Handling |
| :--- | :--- |
| **Using the library in production or a clean demo** | **Keep the upstream file 100% unchanged** (downloaded intact via `curl`/`wget` or installed cleanly) so you never diverge from the trusted upstream release or break tools expecting its layout. |
| **Explaining usage & macros in the notebook** | Write a **concise summary `TC`** covering key supported formats, critical macros (`#define STB_IMAGE_IMPLEMENTATION`), memory-freeing rules (`stbi_image_free()`), and license attribution—then **link directly to the full official source** (e.g., [GitHub `stb_image.h`](https://github.com/nothings/stb/blob/master/stb_image.h)). |
| **Providing optional deep-dive reference** | Wrap extended excerpts inside a collapsible `<details>` block or mirror the header documentation into a companion `stb_image_docs.md` file rather than bloating any `CC`. |
| **Writing your own simplified custom port** | Rename the file clearly so it is never confused with the original library, keep inline `CC` comments under ~10–15 lines, and move architectural narrative into Markdown `TC`s. |

This single rule applies universally across languages: **keep code cells focused on executable logic and concise docstrings, summarize essential reference material in Markdown `TC`s, and link outward for exhaustive manuals.**
