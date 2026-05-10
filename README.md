# UiPath AI CoPilot

UiPath AI CoPilot is a local web application for turning UiPath automation packages and process inputs into delivery-ready documentation, diagrams, reviews, and intake artifacts. The app runs as a small Node/Express server with a single-page browser UI.

## Purpose

The process is designed to help RPA teams move from raw workflow files or SME inputs to structured delivery outputs:

1. Upload UiPath workflow packages, source files, or process descriptions.
2. Analyze the material locally in the browser where possible.
3. Generate PDDs, SDDs, workflow diagrams, review reports, code wiki summaries, or intake packs.
4. Optionally enrich generated outputs with Claude or OpenAI insights through the backend proxy.
5. Export results as HTML, Word-compatible documents, PDF print previews, SVG, PNG, or ZIP packages depending on the module.

## Main Modules

### Process Docs

Uploads `.xaml`, `.zip`, or `.nupkg` UiPath packages and generates a Process Definition Document. The module parses workflow activities, detects decisions, loops, subprocesses, variables, and application technologies, then builds a business-readable document with process maps.

### Solution Docs

Uses the same UiPath parser to generate a Solution Design Document. It focuses on architecture, workflow inventory, component interfaces, dependencies, configuration, exception handling, deployment, support, and non-functional design notes.

### Diagram Studio

Creates editable workflow diagrams from either uploaded `.docx` process documents or manually pasted workflow steps. Users can edit labels, drag nodes, draw arrows, add or delete nodes, auto-arrange diagrams, and export diagrams.

### Code Wiki

Analyzes uploaded source files, workflow files, or project archives to produce an offline code wiki. It summarizes languages, key files, entry points, internal references, architecture, and line-level explanations. If a UiPath package is detected, it can hand off directly into Process Docs.

### Reviewer Assistant

Runs an offline review over UiPath packages. It checks for delivery risks such as weak naming, hardcoded values, missing logging, missing exception handling, large workflows, and modularity issues, then generates a structured review report with scores and recommended actions.

### Project Intake

Captures SME answers and converts them into an automation intake pack. The output includes a mini business case, scope boundary, readiness summary, open questions, applications, volumes, pain points, and next-step guidance.

### Configuration

Stores Claude and OpenAI provider settings in browser `localStorage`. AI enrichment is optional; the offline parsers and generators can still run without API keys.

## Process Flow

```text
Input Material
  -> Browser-side parsing and analysis
  -> Structured model
  -> Document, diagram, review, wiki, or intake output
  -> Optional AI enrichment via /api/ai
  -> Export or copy final artifact
```

Typical UiPath documentation flow:

```text
UiPath package (.xaml / .zip / .nupkg)
  -> Offline workflow parser
  -> Process model
  -> PDD or SDD generator
  -> Process maps and document sections
  -> Export to HTML, Word-compatible .doc, or PDF print preview
```

Typical review flow:

```text
UiPath package
  -> Offline workflow parser
  -> Review rules
  -> Findings, scores, and risk categories
  -> Reviewer Assistant report
```

Typical discovery flow:

```text
Source files or project archive
  -> Offline source analyzer
  -> Language, key file, symbol, and reference extraction
  -> Architecture summary and code wiki
  -> Optional handoff to Process Docs when UiPath files are detected
```

## Project Structure

```text
.
+-- .env.example       # Example environment configuration
+-- .gitignore         # Ignored local files and dependencies
+-- package.json       # Node metadata, scripts, and dependencies
+-- server.js          # Express static server and AI proxy endpoints
+-- public/
    +-- index.html     # Full single-page UI, parser, generators, and self-tests
```

## Backend Endpoints

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/config` | `GET` | Returns basic app connectivity and version metadata. |
| `/api/ai` | `POST` | Streams Claude or OpenAI output back to the browser as Server-Sent Events. |
| `/api/ai/test` | `POST` | Tests a Claude or OpenAI API key and model combination. |

## Local Setup

Requirements:

- Node.js 18 or newer
- npm or a compatible package manager
- Optional Claude or OpenAI API key for AI enrichment

Install dependencies:

```bash
npm install
```

Start the app:

```bash
npm start
```

For development with Node watch mode:

```bash
npm run dev
```

Then open:

```text
http://localhost:3000
```

## Environment Variables

Copy `.env.example` to `.env` if you want to set local server configuration.

```text
PORT=3000
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
```

Current behavior: API keys are entered in the browser Configuration screen and sent to the backend per AI request. The `.env.example` file documents possible server-side key fields, but `server.js` currently only reads `PORT`.

## AI Enrichment

Most analysis and document generation runs locally in the browser. AI is used only as an optional enhancement layer for:

- PDD insights
- SDD architecture insights
- Reviewer analysis
- Intake feasibility assessment
- Code Wiki architecture summary
- Diagram Studio free-text step structuring

The browser calls `/api/ai`, and the Express server forwards the request to Anthropic or OpenAI.

## Built-In Self-Tests

The browser app includes hash-based self-tests:

```text
#selftest
#sdd-selftest
#sdd-layout-selftest
#integration-selftest
#discovery-selftest
#workflow-selftest
#workflow-visual-selftest
#workflow-settings-selftest
#collapsed-selftest
#review-selftest
#intake-selftest
```

Example:

```text
http://localhost:3000/#integration-selftest
```

## Notes For Maintainers

- The frontend is currently a large self-contained `public/index.html` file.
- The most important shared logic is the offline UiPath parser and document model builder.
- PDD, SDD, Code Wiki, and Reviewer Assistant reuse the same core workflow parsing model.
- API keys are stored in browser `localStorage`, so avoid using shared browsers for sensitive keys.
- There is no `package-lock.json` in the current folder, so dependency versions are not locked yet.
