# Beetle UX Lab

Web-based dashboard for **CM-Beetle** — the Computing Infrastructure Migration sub-system of the [Cloud-Barista](https://github.com/cloud-barista) platform.

## Tech Stack

- **[Next.js 15](https://nextjs.org/docs)** (App Router) — framework and server-side API proxy
- **[TypeScript](https://www.typescriptlang.org/docs)** — type safety
- **[Tailwind CSS](https://tailwindcss.com/docs)** — utility-first CSS
- **[shadcn/ui](https://ui.shadcn.com/docs)** — UI component library
- **[Zustand](https://zustand-demo.pmnd.rs/)** — client-side state management
- **[React Flow](https://reactflow.dev/)** — topology visualization

## Architecture

The UI is a **standalone Next.js application** served separately from the Beetle Go backend.
Next.js API route handlers act as a server-side reverse proxy, forwarding browser requests to each backend service using environment variables for endpoint configuration.

```
Browser -> Next.js (port 3000)
             ├── /beetle/*           -> BEETLE_ENDPOINT (cm-beetle:8056)
             ├── /tumblebug/*        -> TUMBLEBUG_ENDPOINT (cb-tumblebug:1323)
             ├── /honeybee/*         -> HONEYBEE_ENDPOINT (cm-honeybee:8081)
             ├── /spider/*           -> SPIDER_ENDPOINT (cb-spider:1024)
             └── /api/probe/workload -> SSRF-hardened target workload verification probe
```

## Key Capabilities

- **4-Stage Guided Migration Pipeline**:
  1. **Source Extraction**: Import `OnpremInfra` JSON artifacts or fetch live source groups from CM-Honeybee, with GPU model/VRAM and runtime readiness (`NVIDIA Driver`, `CUDA`) badges.
  2. **Source Infra Refinement**: Inspect and refine heterogeneous multi-tier source nodes (e.g., Web/App CPU tiers + GPU AI tiers) and strategy insights (`rightSizeUp`, `dividing`).
  3. **2. Target Cloud Optimizer**: Compare multi-cloud candidate specs, pricing, regions, and `postScript` bootstrap phases across CSPs.
  4. **Migration Execution & Data Transfer (`transx`)**: Track live CB-Tumblebug sub-request steps (`GET /beetle/request/{reqId}?brief=true`) alongside per-node status/IP polling, then run encrypted SSH/S3 data transfers with symmetric 4-stage `preCmd` / `postCmd` hooks and automatic source recovery visibility.
- **Migrated Infra Operations & AI Workload Verification**:
  - Inspect `cm-*` artifact lineage (`Source Group -> Source Model -> Planning Model -> Target Model -> Deployed Cloud Infra`) and trigger 1-click **Re-Target to Another Cloud** workflows.
  - Verify migrated AI stacks (`Open WebUI` `:3000/:8080` + `Ollama` `:11434` model catalog, VRAM residency, and live prompt inference) directly from the browser via the SSRF-hardened `/api/probe/workload` route.

## Getting Started

### Prerequisites

- Node.js 20+

### Local Development

```bash
# Install dependencies
npm install

# Create local environment file
cp .env.example .env.local
# Edit .env.local with the actual backend service URLs

# Start dev server (http://localhost:3000)
npm run dev
```

### Production Build

```bash
npm run build
npm start
```

### Demo Video Recording (Playwright)

Automated demo videos can be captured at 1080p using Playwright and converted to MP4 via `ffmpeg`:

```bash
# Install Chromium browser binary once
npx playwright install chromium

# Record the default walkthrough against http://localhost:3000
npm run demo:record
```

Recorded videos are written to `ui/demo-videos/` (gitignored). You can customize the run with environment variables:

- `DEMO_BASE_URL` (default: `http://localhost:3000`)
- `DEMO_NAME` (default: `beetle-ux-lab-demo`)
- `DEMO_WIDTH` / `DEMO_HEIGHT` (default: `1920` / `1080`)
- Pass `--no-mp4` to keep the raw `.webm` file without `ffmpeg` conversion.

### Docker

```bash
docker build -t cm-beetle-ui .
docker run -p 3000:3000 \
  -e BEETLE_ENDPOINT=http://cm-beetle:8056 \
  -e TUMBLEBUG_ENDPOINT=http://cb-tumblebug:1323 \
  -e HONEYBEE_ENDPOINT=http://cm-honeybee:8081 \
  -e SPIDER_ENDPOINT=http://cb-spider:1024 \
  -e MAPUI_ENDPOINT=http://cb-mapui:1324 \
  cm-beetle-ui
```

## Environment Variables

| Variable             | Default                 | Description                          |
| -------------------- | ----------------------- | ------------------------------------ |
| `BEETLE_ENDPOINT`    | `http://localhost:8056` | CM-Beetle API server (v0.6.0)        |
| `TUMBLEBUG_ENDPOINT` | `http://localhost:1323` | CB-Tumblebug API server (v0.12.30)   |
| `HONEYBEE_ENDPOINT`  | `http://localhost:8081` | CM-Honeybee API server (v0.6.0)      |
| `SPIDER_ENDPOINT`    | `http://localhost:1024` | CB-Spider API server (v0.12.42)      |
| `MAPUI_ENDPOINT`     | `http://localhost:1324` | CB-MapUI Web Interface (v0.12.56)    |

## License

Apache License 2.0 — see the [LICENSE](../LICENSE) file for details.

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
