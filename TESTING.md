# Leafmark 3.1 verification

## Earlier 3.1 development records

The following historical checks describe the original application. See START-HERE.md for checks performed on this Leafmark package.

- Next.js production compilation and TypeScript checks with the existing Next.js 16 application.
- Python tests for encryption, tamper detection, expiry and scoping of reading passes, watermark distinction, pagination, hybrid ranking, TXT/PDF/EPUB conversion and image normalization.
- FastAPI integration with PostgreSQL, Redis, Qdrant and actual MiniLM vectors. Covered separate reader accounts, admin authorization, draft isolation, search, publication, recommendations, shelf state, reviews, private notes, moderation, ticket checks and logout. Moto emulated the S3 endpoint for these tests.
- Chromium with production Next.js and FastAPI on Linux. Verified signup, drawer, dashboard, grid/list toggle, book details, author publication and edits, search, multi-page reading, note persistence, resume, mobile Search → outside tap, Profile → Settings → Back, dark theme and mobile page width. Desktop viewport was 1440 by 960 and mobile was 390 by 844. The anonymous home request returns 401 before sign-in as expected.
- Controlled HTTP provider responses for Groq, OpenAI and Ollama, including 401 and 429 handling. Mocked Cloudflare and OpenAI image contracts. Browser checks used simulated provider traffic over the actual streaming path and asserted that formatted content appeared before generation finished. Checked headings, bold, numbered lists, follow-up, cancellation, retry, expansion, feedback, reader explanation, cover preview and regeneration. The assistant-test screenshot shows synthetic text. No provider fixtures ship inside the running service images.
- Both Compose files parsed with Docker Compose. No containers were built for this test. The archive excludes secrets, legacy data, caches, node_modules and build output.

- Started the API over the original 3.0 PostgreSQL schema with a synthetic username and book. Verified access to the account and catalog record after migration. Recovery tests covered private snapshots, cross-user rejection, unchanged saved text and cleanup. Search tests exercised suggestions for title, author, genre and a natural-language query.
- Simulated mail delivery in api/test_mail.py. Verified new registration, rejection of an incorrect code, single-use verification, password reset, rejection of the previous password, invalidation of an existing session and linking an address to the migrated account. This test expects a disposable 3.0 fixture with the synthetic account and book named in the test. Do not use it on your actual installation.
- Chromium exercised inline errors, password visibility, Remember me, desktop search focus, suggestions, keyboard selection, details, Escape, autosave, recovery, Save and leave, Discard, Continue writing, declined consent without an AI call, mobile logout, first-use chat consent and a follow-up without repeated consent. Source scan found no native alert, confirm or prompt calls in web/app.

## Not independently verified

Real SMTP delivery, mobile keyboards, other browser engines, Windows launcher and Docker image builds, actual MinIO, TLS issuance, cloud startup, browser clipboard permissions, voice playback and live provider inference, quota eligibility, image quality and billing. No load test, accessibility certification or security audit. No public URL has been created. Browser conversation history is tab-scoped. No cross-device chat sync, automatic cloud backup, payments or guaranteed screenshot prevention.

## Repeat on a disposable local installation

    docker compose exec api python test_core.py
    docker compose exec api python test_imports.py
    docker compose exec api python test_ai.py
    docker compose exec api python test_live.py
    docker compose exec web npm run check

Use a fresh test project with SMTP disabled and registration open. The live integration test adds accounts and a test manuscript. Keep test data out of a real library. For a basic browser smoke test from the Windows project root with the local containers running use the commands below. This creates a sample publication and updates previews.

    py -m pip install playwright
    py -m playwright install chromium
    py browser.py

The additional browser_drafts.py run covers leave options and declined consent using the same mock harness. The extended test in browser.py uses MOCK_TEST=1 only alongside the isolated mock_provider_test.py harness. It accepts provider confirmations automatically. Never enable MOCK_TEST against a live provider. To reproduce this isolated Linux test start the four backing services with disposable data, export the API environment with reachable internal service URLs, and run PYTHONPATH=. python ../mock_provider_test.py from api instead of starting the regular API. Build and start web locally without INTERNAL_API so it proxies to port 8000. Run MOCK_TEST=1 python browser.py at the root. The harness substitutes the upstream HTTP responses and uses the real application and storage paths.

## Live verification checklist

1. Configure your own restricted API credentials. Use an excerpt you can share.
2. Run Proofread and a follow-up. Verify chunks arrive incrementally. Stop a generation and retry. Test Copy in an HTTPS or local secure context.
3. Generate a cover and illustration, save the draft, reopen and publish. Read from another account.
4. Verify guest access is blocked, published pages show the current watermark and hiding a book prevents further page fetches.
5. Check the site from a second device and stop the development machine. Verify the hosted site remains functional and the host retains books after restart.


## Additional checks before rollout

- With real SMTP configured, link a disposable account, complete signup and reset, test expiry, and verify that previously signed-in sessions are rejected.
- Try Save and leave, Discard, a network interruption while saving and a tab close while unsaved. Check the last saved copy. Confirm that revoking AI permissions prompts on the next request. Declining should send no provider request.
- Verify bottom controls with a physical mobile keyboard open, large fonts and long titles. Review latency with your own catalog.
