<div align="center">
  <h1>LazyHire</h1>
  <p>A private AI career workspace for Kerala job seekers, combining source-validated openings, explainable matching, and evidence-based CV tailoring.</p>
  <p>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs&amp;style=flat-square" alt="Next.js 16" width="100"></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-149eca?logo=react&amp;logoColor=white&amp;style=flat-square" alt="React 19" width="90"></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&amp;logoColor=white&amp;style=flat-square" alt="TypeScript 5.9" width="120"></a>
    <a href="https://orm.drizzle.team/"><img src="https://img.shields.io/badge/SQLite-Drizzle-003b57?logo=sqlite&amp;logoColor=white&amp;style=flat-square" alt="SQLite with Drizzle ORM" width="115"></a>
    <a href="https://playwright.dev/"><img src="https://img.shields.io/badge/E2E-Playwright-2ead33?logo=playwright&amp;logoColor=white&amp;style=flat-square" alt="Playwright browser test suite" width="120"></a>
  </p>
  <img src="portfolio-images/03-career-brief-search-workspace.png" alt="LazyHire career brief workspace with role, location, and source selection" width="900">
  <p>Set a career brief, search Kerala sources, and review matches in one workspace.</p>
  <p><a href="#demo">Demo</a> | <a href="docs/career-tutor.md">Docs</a> | <a href="#architecture">Architecture</a> | <a href="#getting-started">Quickstart</a></p>
  <p>Repository: <a href="https://github.com/vinayak533/lazyhire">github.com/vinayak533/lazyhire</a></p>
</div>

<details>
<summary>Contents</summary>

- [Problem and Solution](#problem-and-solution)
- [Key Features](#key-features)
- [Demo / Screenshots](#demo)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Engineering Highlights](#engineering-highlights)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Testing and Quality](#testing-and-quality)
- [Roadmap](#roadmap)
- [Author](#author)
- [License and Acknowledgements](#license-and-acknowledgements)

</details>

<a id="problem-and-solution"></a>

## Problem and Solution

Kerala job discovery spans multiple sources with duplicate postings, missing dates, and links that may lead only to company homepages.
LazyHire validates application paths, merges duplicates, and ranks openings against a candidate brief with visible fit explanations.

PDF/DOCX review, guarded AI tailoring, application tracking, and Career OS connect discovery to preparation and follow-through.
The career assistant retrieves authored knowledge before optional LLM fallback; unavailable sources and uncertain answers remain explicit.

<a id="key-features"></a>

## Key Features

- **Source-aware discovery and deduplication:** search Technopark, Infopark, UL CyberPark, Evanios Jobs, Indeed India fallback, Kerala Knowledge Mission, JobsNEAR.in, Internshala Kerala, and web discovery; canonical URLs, company, normalized title, and location collapse repeated listings.
- **Validated application paths:** show `Apply` for credible posting or applicant-tracking URLs, label generic pages `Company Website`, and confirm external navigation so candidates can distinguish application routes from weak signals.
- **Explainable match ranking:** combine freshness, source quality, location, role fit, skills overlap, and candidate preferences to make each ranking inspectable.
- **Application tracking:** move opportunities through `Saved`, `Applied`, `Interview`, and `Rejected` states to keep follow-up work in the same workspace.
- **Private CV analysis:** parse PDF and DOCX uploads, score writing quality, highlight issues, and store extracted text privately so candidates can review the evidence behind suggestions.
- **Guarded AI review and tailoring:** optionally sharpen existing CV evidence while rejecting invented experience, metrics, tools, or credentials.
- **Evidence-driven Career OS:** combine target role, CV evidence, saved applications, skill gaps, roadmap blocks, simulations, and next actions into a readiness snapshot.
- **Context-controlled career assistant:** retain session history and feedback, accept CV uploads inside chat, and group verified YouTube, official, and learning resources; privacy preferences control profile use and external AI fallback.

<p align="center">
  <img src="portfolio-images/04-ranked-job-matches.png" alt="Ranked job matches with source status, fit explanations, and application actions" width="900">
</p>

Matches expose their sources and application actions; missing dates, slow providers, and unavailable sources are disclosed.

<a id="demo"></a>

## Demo / Screenshots

All 12 showcase images are checked into `portfolio-images/`, so the product can be reviewed without a live deployment. The search workspace and ranked matches appear above; the remaining screens are below.

| Secure onboarding | Private access |
| --- | --- |
| <img src="portfolio-images/01-signup-secure-onboarding.png" alt="LazyHire signup screen for secure onboarding" width="360"> | <img src="portfolio-images/02-login-private-access.png" alt="LazyHire login screen for private account access" width="360"> |
| Create a candidate account. | Sign in to the private workspace. |

| Job detail | Application pipeline |
| --- | --- |
| <img src="portfolio-images/05-job-detail-and-apply-actions.png" alt="Job detail screen with posting information and application actions" width="360"> | <img src="portfolio-images/06-application-pipeline.png" alt="Application pipeline showing tracked job opportunities" width="360"> |
| Inspect posting and application routes. | Track applications across stages. |

| CV review | CV tailoring |
| --- | --- |
| <img src="portfolio-images/07-cv-review-score-and-suggestions.png" alt="CV review score with writing issues and suggestions" width="360"> | <img src="portfolio-images/08-cv-tailoring-match-score.png" alt="CV tailoring match score and side-by-side draft comparison" width="360"> |
| Review writing quality and suggested changes. | Compare the tailored draft with existing evidence. |

| Career OS | AI Career Assistant |
| --- | --- |
| <img src="portfolio-images/09-career-os-dashboard.png" alt="Career OS dashboard showing readiness, roadmap, and next actions" width="360"> | <img src="portfolio-images/10-ai-career-assistant-resources.png" alt="AI Career Assistant response with grouped learning resources" width="360"> |
| Plan next actions from the candidate snapshot. | Read answers alongside grouped resources. |

| Account privacy | Design system |
| --- | --- |
| <img src="portfolio-images/11-account-privacy-controls.png" alt="Account settings with privacy controls" width="360"> | <img src="portfolio-images/12-design-system-components.png" alt="LazyHire design system preview with reusable UI components" width="360"> |
| Manage account and privacy preferences. | Inspect shared interface components. |

<a id="architecture"></a>

## Architecture

```mermaid
flowchart TD
    UI["Candidate workspace · app/ + components/"] --> Gate["Session, privacy, and CSRF checks"]
    Gate --> Jobs["Source-specific job discovery"]
    Jobs --> Validate["Posting and apply-link validation"]
    Validate --> Merge["Merge duplicates and check freshness"]
    Merge --> Rank["Deterministic fit ranking and explanations"]
    Rank --> Pipeline["Application pipeline"]
    Gate --> CV["PDF/DOCX parsing and writing review"]
    CV --> Tailor["Optional AI review and guarded tailoring"]
    Pipeline --> OS["Career OS evidence snapshot"]
    CV --> OS
    Gate --> Tutor["Career assistant retrieval"]
    OS --> Tutor
    KB["Authored knowledge · knowledge/career/"] --> Tutor
    Tutor --> Answer["Knowledge answer or optional LLM fallback"]
    Answer --> Resources["Response and resource grouping"]
    LLM["Groq / OpenRouter fallback chain"] --> Tailor
    LLM --> Answer
    CV --> Store["SQLite / Drizzle · encrypted private records"]
    Pipeline --> Store
    Resources --> Store
```

- **Separate discovery from ranking:** source-specific retrieval, validation, merging, and deterministic scoring keep posting evidence distinct from candidate fit.
- **Prefer partial results to hidden failures:** independent source deadlines and warnings expose blocked or unavailable providers; a SQLite cache uses a documented 45-minute TTL.
- **Retrieve before generating:** the assistant uses authored knowledge and optional local embeddings before configured LLM fallback, with privacy preferences gating external AI use.
- **Keep private state behind server checks:** sessions, CSRF protection, encrypted persistence, and no-store responses protect candidate and conversation data.
- **Same SQL locally and in production:** a local SQLite file keeps development offline, while production points the same libSQL client at a hosted Turso database so stateless serverless functions (Netlify) share one persistent store.

The assistant is documented as a functioning pilot. The 4,000-entry content gate, broader expert review, and independent release evaluation remain incomplete; see [implementation notes and limits](docs/career-tutor.md).

<a id="tech-stack"></a>

## Tech Stack

| Layer | Tools | Purpose |
| --- | --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript 5.9 | Typed pages, components, and workspace interactions |
| Frontend | Tailwind CSS, local Inter font, shadcn-style primitives, Radix Slot, lucide-react | Shared styling, typography, and UI components |
| Backend | Next.js route handlers, Node.js | Authentication, search, CV, application, and assistant APIs |
| Backend | pdf-parse, mammoth | PDF and DOCX text extraction with upload checks |
| AI/ML | Provider chain: Groq, OpenRouter (free-model fallbacks), optional DeepSeek | CV review, tailoring, application drafts and the career assistant |
| AI/ML | Authored tutor corpus, Transformers.js, local MiniLM embeddings | Knowledge retrieval and local semantic encoding |
| Data | SQLite / Turso (libSQL), Drizzle ORM, FTS5 | Local or hosted records, migrations, full-text retrieval, and encrypted private persistence |
| Infra | Netlify (OpenNext adapter), Turso, local model cache | Serverless hosting with a shared persistent database; offline local development |
| DevOps | Node test runner, Playwright, ESLint, TypeScript checks | Backend/browser coverage and static checks |

<a id="engineering-highlights"></a>

## Engineering Highlights

| Problem | Approach | Result |
| --- | --- | --- |
| Duplicate postings and unreliable application links | Canonical URL and company/title/location deduplication; posting and apply-link validation | Repeated listings are merged; generic homepages are labelled `Company Website`; uncertain source signals remain visible. |
| AI tailoring can introduce unsupported CV claims | Evidence-constrained prompts and `lib/cv/tailor-guardrails.ts` | Guardrails reject fabricated numbers, unsupported requirements, and untraceable changes. Drafts may reorganize existing evidence without inventing credentials. |
| Career answers can be irrelevant or unverifiable | Authored retrieval with relevance gates; optional provider fallback with source/excerpt validation | Knowledge answers avoid generation calls; unsupported current-data claims receive uncertainty and official resources. |
| CV uploads and private sessions expose sensitive data | `proxy.ts` session checks, `secureFetch` CSRF protection for state-changing requests, per-request CSP nonce, rate limits, audit events, and upload scanning | Uploads are checked for size, type, parseability, and unsafe payloads before storage; sensitive CV/account data is encrypted and private responses use no-store headers. The CSP nonce permits hydration without blanket inline scripts. |
| Assistant context and browser state can outlive user intent | Profile-use preferences, session-scoped conversations, and storage cleanup | Preferences control profile context; session clearing removes current and legacy browser storage keys. |

<a id="getting-started"></a>

## Getting Started

### Prerequisites and install

Use Node.js `20.9` or newer and npm, with Windows PowerShell, a macOS terminal, or a Linux shell.

```bash
git clone https://github.com/vinayak533/lazyhire.git
cd lazyhire
npm install
```

### Configure

Copy the tracked environment example to `.env.local`:

```bash
cp .env.local.example .env.local
```

Local development can run without live AI, search, or email keys. Configure integrations using the variable names in [.env.local.example](.env.local.example); credentials remain server-only and must never use the `NEXT_PUBLIC_` prefix.

| Purpose | Environment variables |
| --- | --- |
| Indeed search fallback | `SERPAPI_KEY` |
| AI providers | `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODELS`, `AI_PROVIDER`, `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` |
| Email verification | `RESEND_API_KEY`, `APP_BASE_URL`, `EMAIL_FROM` |
| Optional SMTP delivery | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` |
| Development email outbox | `EMAIL_DEV_OUTBOX` |
| Authentication and encryption | `AUTH_SECRET`, `AUTH_HMAC_SECRET`, `DATA_ENCRYPTION_KEY` |
| Hosted database (production) | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` |
| Local storage | `DATABASE_PATH`, `TUTOR_MODEL_CACHE` |

Production requires independent 32+ character auth/encryption secrets and email verification configuration. When `TURSO_DATABASE_URL` is set the app uses that Turso database; otherwise it uses the local file `./data/orvio.sqlite`. The default model cache is `./data/models`.

### Initialize and run

Apply migrations and import authored career knowledge:

```bash
npm run db:migrate
npm run kb:import
```

Optionally populate the local embedding cache for semantic retrieval:

```bash
npm run kb:embed
```

Start development:

```bash
npm run dev
```

Open `http://127.0.0.1:3000`. See [career tutor setup and maintenance](docs/career-tutor.md) for model caching, corpus audits, retention, and deployment constraints.

<details>
<summary>Application and maintenance commands</summary>

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local Next.js development server |
| `npm run build` | Build the production app |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript checks |
| `npm run test` | Run the Node test suite |
| `npm run test:e2e` | Run Playwright browser tests |
| `npm run db:migrate` | Apply migrations (to Turso when `TURSO_DATABASE_URL` is set, else the local file) |
| `npm run db:check` | Verify database connectivity |
| `npm run kb:import` | Import authored career tutor knowledge |
| `npm run kb:embed` | Build the local embedding cache |
| `npm run brand:assets` | Regenerate LazyHire brand assets |

</details>

### Deploy to Netlify

The repository includes a `netlify.toml`; Netlify detects Next.js and applies its adapter automatically. API routes run as serverless functions, whose disk is read-only and not shared, so production data lives in Turso.

1. **Create the database token** (the database itself already exists): `turso db tokens create <db-name>`.
2. **Migrate Turso once from your machine.** Put `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in `.env.local`, then run `npm run db:migrate` and `npm run db:check`. Run `npm run kb:import` as well if you turn Career OS on.
3. **Import the repository in Netlify** (Add new site → Import an existing project). The build command and publish directory come from `netlify.toml`.
4. **Set environment variables** in Site configuration → Environment variables:
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `AUTH_SECRET`, `AUTH_HMAC_SECRET`, `DATA_ENCRYPTION_KEY`: new random values of 32+ characters each. Keep them stable, because changing them makes stored data unreadable.
   - `APP_BASE_URL` (your Netlify URL), plus `EMAIL_FROM` and `RESEND_API_KEY` or the SMTP settings
   - the AI and job-source keys you use (`GROQ_API_KEY`, `OPENROUTER_API_KEY`, `SERPAPI_KEY`, `AI_PROVIDER`, ...)
   - `NEXT_PUBLIC_CAREER_OS=false`. `NEXT_PUBLIC_` values are inlined at build time, so redeploy after changing it.
5. **Deploy**, then sign up on the live site to confirm the account persists across requests.

Run `npm run db:migrate` against Turso again whenever a new file appears in `drizzle/`. Local embeddings (`kb:embed`) are not deployed; the career tutor falls back to keyword search on Netlify.

<a id="project-structure"></a>

## Project Structure

```text
job-hunter/
├── app/                   # App Router pages and API route handlers
├── components/            # App shell, job cards, CV workspace, Career OS, UI
├── lib/
│   ├── auth/              # Sessions and password authentication
│   ├── career/            # Candidate brief, ranking, application state
│   ├── jobs/              # Search, validation, merging, freshness, apply links
│   ├── sources/           # Source-specific discovery adapters
│   ├── cv/                # Parsing, scoring, storage, tailoring guardrails
│   ├── career-os/         # Evidence-driven snapshot engine
│   ├── career-tutor/      # Retrieval, authored knowledge, chat persistence
│   ├── db/                # libSQL (SQLite/Turso) connection and Drizzle schema
│   └── security/          # Rate limits, crypto, audit, uploads, HTTP helpers
├── knowledge/career/      # Authored assistant corpus and resource registry
├── drizzle/               # SQLite migrations
├── scripts/               # Database, knowledge, evaluation, and asset tooling
├── tests/                 # Node tests and Playwright browser coverage
├── docs/                  # Tutor implementation and phase checkpoints
├── portfolio-images/      # All 12 repository showcase screenshots
└── proxy.ts               # Private-route session checks and request CSP nonce
```

Authentication endpoints under `app/api/auth/` include MFA setup/enable, password reset, email verification, and session revocation.

<a id="testing-and-quality"></a>

## Testing and Quality

The repository includes Node tests and Playwright browser coverage. The commands below are the documented verification workflow.

```bash
npm run lint
npm run typecheck
npm run build
npm run db:check
npm run test
npm run test:e2e
```

| Coverage | Scope |
| --- | --- |
| Node tests | Backend, job discovery, security, assistant retrieval/resources, and smoke coverage |
| Browser tests | Auth flows, discovery states, apply-link behavior, CV analysis/tailoring, Career OS, assistant resources, and privacy boundaries |
| Static and build checks | ESLint, TypeScript, production build, and database connectivity |

[Tutor evaluation notes](docs/career-tutor.md) document calibration and abstention checks, along with the independent benchmark and broader accessibility/load testing still required before release.

<a id="roadmap"></a>

## Roadmap

- [ ] Expand the authored Career Assistant corpus toward the 4,000-entry release gate.
- [ ] Add more first-party employer and campus placement sources.
- [ ] Improve source health telemetry and historical provider reliability tracking.
- [ ] Add import/export flows for application history.

<a id="author"></a>

## Author

**Vinayak K V** · AI/ML Engineer at AMnova Technologies

[GitHub](https://github.com/vinayak533) · [LinkedIn](https://linkedin.com/in/vinayak-kv-ds) · [Email](mailto:vinayakkvjob@gmail.com)

Building production multi-agent AI systems. Open to technical discussions and collaboration.

<a id="license-and-acknowledgements"></a>

## License and Acknowledgements

No license file is currently included. Treat this repository as all-rights-reserved until a license is added.

Local semantic retrieval uses `Xenova/all-MiniLM-L6-v2` through Transformers.js with CPU quantized ONNX inference, as documented in [the career tutor implementation](docs/career-tutor.md).
