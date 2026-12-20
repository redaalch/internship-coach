# Internship Coach

Internship Coach helps Al Akhawayn University students check whether an internship fits their schedule and put their own contributions on a CV. It pairs each requirement with supporting passages, flags missing evidence and lets the student decide what to include.

[Open the application](https://internship-coach.vercel.app/) · [Two-page project description](docs/Internship-Coach.pdf) · [Commit history](https://github.com/redaalch/internship-coach/commits/main/) · [Demo guide](docs/demo.md)

## Try it without an account

1. Open [Prepare my CV for this internship](https://internship-coach.vercel.app/prepare). Choose **Use a fictional example** to fill in both inputs and skip to step 3. To try manual entry, paste the [fictional Atlas Studio posting](https://raw.githubusercontent.com/redaalch/internship-coach/main/docs/example-posting.md) into **Posting text**.
2. In **What did you do?**, paste the following example.

   > My teammate built the API. I tested six endpoints and documented the failures. I plan to deploy it to AWS.

3. Choose **Prepare CV draft**. API testing has supporting evidence. AWS deployment remains a required gap because it is still a plan. Docker appears separately as preferred.
4. Choose **Edit draft** to change the wording, then **Update draft** and **Print or save PDF**. Check that the CV credits the student with testing the endpoints and leaves out the teammate’s work.

The [guided comparison](https://internship-coach.vercel.app/posting) lets you check dates and requirements before adding experience. Select **Clarify or correct** beside a requirement to revise your contribution and compare again. You can also [start with a CV](https://internship-coach.vercel.app/experience), identify your part in a group project and reuse confirmed experience in the same tab.

**Saving across visits** requires an account. Choose **Save internship** to sign in or register. If prompted, confirm your email before signing in. In [Saved internships](https://internship-coach.vercel.app/saved-internships), reopen a comparison, edit a decision, record an employer question or compare two roles side by side.

The separate [sample demo](https://internship-coach.vercel.app/demo) uses fictional data and simulates imports, accounts, AI suggestions and submission tracking. The [five walkthroughs](docs/demo.md) include reset instructions. Neither workspace submits an application to an employer.

## Architecture

![The React client reads PDFs and compares experience. Next.js routes on Vercel contact the posting providers, Gemini and Supabase.](docs/architecture.svg)

The project is a layered modular monolith. A single Next.js 16 app contains the React 19 interface, shared TypeScript models and server routes. A change to the evidence model can be checked across the editor, comparison and saved records in one build. The client and API ship together.

| Operation | Where it runs | Data used |
| --- | --- | --- |
| Read a CV and compare evidence | Browser on Vercel | PDF.js reads text. Tesseract.js handles English and French scans. The browser keeps drafts in the tab and uses local comparison rules. |
| Import a posting | `/api/posting-import` | Firecrawl receives a public URL. ZenRows provides a fallback. If a site blocks access, paste the posting. |
| Suggest posting fields | `/api/posting-review` | With permission, Gemini 3.5 Flash-Lite receives numbered posting lines. The server checks quoted evidence. The local parser works without Gemini. |
| Suggest CV sections | `/api/cv-structure` | With permission, Gemini receives item IDs, categories and generic cues. CV text, contact details and the file stay out of the request. The student approves moves. |
| Sign in and save | `/api/account` and `/api/saved-internships` | Supabase Auth manages accounts. Server routes use HTTP-only cookies. PostgreSQL row-level policies limit records to their owners. |

A saved record contains the posting, comparison evidence, attribution and decision. It excludes the original PDF, full CV and contact section. Saving the same posting again updates the existing record. Revision checks guard against overwriting newer edits.

## Repository layout

```text
src/
  app/                 Next.js pages, layouts and route-specific styles
    api/               Node.js route handlers for the backend
  components/          Shared account, comparison and CV controls
  features/demo/       Isolated sample journeys and fictional data
  hooks/               React hooks shared by the workspace
  lib/                 AI, auth, CV, postings, comparison and saved records
  styles/              Shared page styles
workers/ocr/           Python PDF reader for native installations
supabase/              Local settings and versioned PostgreSQL migrations
tests/
  unit/                Domain rules and API tests
  e2e/                 Playwright journeys and browser checks
  fixtures/            Fictional CVs, including mixed and scanned PDFs
scripts/               Browser PDF assets and report generation
docs/                  Report, architecture diagram, sample and demo guide
```

## Run the app

Use Node.js 22.18 or newer and npm. Run these commands from a fresh checkout.

```sh
git clone https://github.com/redaalch/internship-coach.git
cd internship-coach
npm ci
cp .env.example .env.local
NEXT_PUBLIC_PDF_READER=browser npm run dev
```

Open [localhost:3000](http://localhost:3000). The browser reader matches the hosted app. To keep using it, set `NEXT_PUBLIC_PDF_READER=browser` in `.env.local`. The development and build scripts copy the PDF and OCR assets from installed packages into `public/pdf-assets/`. Guest text entry, comparisons, editing, printing and the demo work without API keys.

### Native OCR

With `NEXT_PUBLIC_PDF_READER=native`, the browser sends the PDF to the local `/api/cv-ocr` route. Its Python worker uses Poppler and Tesseract and removes temporary files after processing. The full unit suite exercises this worker. On Debian or Ubuntu, install its dependencies with

```sh
sudo apt install poppler-utils tesseract-ocr tesseract-ocr-eng tesseract-ocr-fra python3 python3-numpy python3-pil
```

### Optional integrations

Add only the settings you need to `.env.local` and restart the server. Keep provider credentials on the server.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Accounts and saved comparisons. Use the project URL and publishable key. |
| `GEMINI_API_KEY` | Optional posting suggestions and CV section checks. |
| `FIRECRAWL_API_KEY` | Public URL imports. |
| `ZENROWS_API_KEY` | Fallback for public URL imports. |

For local accounts, start Docker and run `npx supabase start`. The local stack applies the [SQL migrations](supabase/migrations/) and allows immediate sign-in with fictional accounts. Copy its API URL and publishable key into the two Supabase settings above. For an existing local database, run `npx supabase migration up`. Check the running stack’s URL after switching checkouts or branches, as the port can change.

For a hosted deployment, apply the same migrations in order to a dedicated Supabase project, enable email authentication and set its site URL to the published application. Configure the five server variables in Vercel. Deploy from the repository root with the Next.js preset. Vercel uses `npm ci`, `npm run build` and the browser PDF reader.

## Verification

With the native dependencies installed, run the following from the project root.

```sh
npm run typecheck
npm test
npm run build
npm start -- --hostname 127.0.0.1 --port 3000
```

For browser checks, run `npx playwright install chromium` in a second terminal or set `CHROME_PATH` to an installed Chrome executable. The tests default to `http://127.0.0.1:3000`. Set `COACH_TEST_URL` to use a different local port.

| Command | Required setup and coverage |
| --- | --- |
| `npm run test:demo` | Local app and Poppler. Checks all five sample paths, keyboard focus, narrow screens, reset and PDF output. |
| `node tests/e2e/workspace.mjs` | App with Supabase configured. Checks the guest CV, guided comparison, evidence correction and sign-in screens at five widths. Set `COACH_CAPTURE_DIR` to keep screenshots. |
| `node tests/e2e/prepare-cv.local.mjs` | Native reader and local Supabase settings. Checks requirement gaps, editing, recovery, the sign-in prompt and printed text. |
| `node tests/e2e/saved-internships.local.mjs` | Running local Supabase and local app. Creates fictional accounts to check ownership, retries, revisions and saved order. |
| `node tests/e2e/browser-ocr.mjs` | App started or built with `NEXT_PUBLIC_PDF_READER=browser`. Checks four PDF fixtures while blocking uploads. |

### Usability and project report

Nine discovery interviews informed the guided flow. Separate feedback led to the one-step preparation page. Automated browser walkthroughs covered focus, mobile layouts and print output. A moderated test with students remains planned. The [project description](docs/Internship-Coach.pdf) explains the findings, test scope and team contributions.

Edit [project.html](docs/project.html) and [architecture.svg](docs/architecture.svg), then run `node scripts/project-pdf.mjs` with Playwright Chromium installed or `CHROME_PATH` set. The script checks the footer space and two-page limit before replacing the PDF.
