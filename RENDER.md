# Leafmark | Render edition

This is a fresh deployment of Leafmark 3.1 for a small classroom demonstration. It runs independently of your laptop. Keep the original project and its Docker volumes as your backup. Existing users, passwords, books and saved drafts from your local database are **not** in the source archive. This version seeds its own catalogue. Never point it at the original database or copy an old master key into it.

**Keep the original files private.** This package keeps the original local application under web/ and api/, including the original Google login, MinIO, Qdrant, Docker Compose and production setup. The new root Dockerfile is specifically for Render. Do not copy your old .env into Render. The previous uploaded .env contained credentials. Rotate exposed provider tokens and protect your existing encryption key separately. A new master key will not open earlier encrypted books.

For the simplest deployment, keep the supplied render.yaml. If you already have an external database or want separate Qdrant and object storage, choose the corresponding option in section 2 before the first push.

## 1. Put the project on GitHub

1. Extract the ZIP in a new folder. Open **Leafmark** in VS Code. You should see Dockerfile, render.yaml, web/ and api/ together.
2. Choose **Source Control → Initialize Repository**. Review the file list, stage the files and commit. Press Ctrl+Shift+P, select **Publish to GitHub** and choose a new repository such as leafmark-full-render. Private is fine if Render can access it.
3. On GitHub, verify that Dockerfile and render.yaml are at the top level. Do not upload the ZIP itself, the parent folder, the original .git history or any .env file. Keep the previous repository and service while testing.

## 2. Choose one database option before deployment

- **Short evaluation**. Leave render.yaml as supplied. It requests free plans for one web service, Render Postgres and Key Value in Singapore. Render Free Postgres expires after 30 days, with a 1 GB limit and no automatic backups. Free instances can sleep or restart, and free workspace quotas apply. If a free database or cache already occupies your quota, do not delete it to force a deployment. Check your available plans before confirming.
- **Longer use or existing free database quota used**. Create a fresh empty PostgreSQL database with a provider you control. Use a TLS connection URL with sslmode=require or stricter for external connections. Copy deploy/external-postgres.yaml over the root render.yaml **before** publishing to GitHub. When Render prompts, provide DATABASE_URL privately. This option still provisions Render Key Value. The database provider sets its own retention, availability and charges. For an existing deployment, back up and migrate first. Changing a URL does not move data.

- **Remote Qdrant and MinIO/S3**. To use the original external storage design on Render, copy deploy/remote/blueprint.yaml over render.yaml before your first push. This option requires separately hosted services and can incur charges. Use an empty, dedicated Qdrant instance or cluster with a private API key, a fresh private S3-compatible bucket with read/write access and a new database. Supply QDRANT_URL (HTTPS REST base address without /collections), QDRANT_API_KEY, S3_URL (HTTPS endpoint), S3_USER (access key ID), S3_PASSWORD (secret access key) and S3_BUCKET. S3_REGION defaults to us-east-1. The object store must support path-style URLs. This profile uses a dedicated folio collection with 384-dimensional cosine vectors. Never switch a populated installation between storage profiles without migrating its objects and reindexing. This option uses Render Postgres with the same 30-day free limit.

## 3. Deploy the complete site

1. Go to https://dashboard.render.com and choose **New → Blueprint**. Connect the new repository and branch. Use the root render.yaml. If asked, name the Blueprint leafmark-demo.
2. Review plan and billing details. Do not accept a paid plan unless you intend to pay. Apply the Blueprint. It builds the frontend, fetches and verifies MiniLM, starts FastAPI and creates the tables and sample books.
3. Open the **leafmark-library** web service and use the HTTPS URL Render assigns. Do not use the existing web-only service, specify a web or frontend root directory, or supply a custom Docker command. All API calls use this same URL.
4. Visit /api/health on the new domain. Look for both "ready":true and "edition":"leafmark-render-3.1". Visit /api/account-options and check signup. For a Windows check, run the following from the project root, replacing the example URL.

       powershell -File .\deploy\check.ps1 -Url https://YOUR-SERVICE.onrender.com

5. Register a regular demo user. Search for moon, save a book, read a page, refresh and reopen My Shelf. Save a private draft, then publish a sample story. Test on another phone in a private window before submitting the new URL. The previous URL will continue to show the old deployment until separately reconfigured.

## 4. Set optional features on the web service

Open **Environment** on the new web service. Add only the values needed and save/redeploy. Keep keys out of GitHub and the frontend. Revoke and replace exposed API tokens before use.

| Feature | Settings |
| --- | --- |
| Google sign-in | GOOGLE_CLIENT_ID from a Web application OAuth client. In Google Auth Platform add the exact new HTTPS origin under Authorised JavaScript origins without a path. This uses a popup callback. Check test audience access. |
| Writing Partner | GROQ_API_KEY and, if needed, GROQ_MODEL. Default is openai/gpt-oss-20b. Check availability in your provider account. |
| Covers and illustrations | CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN with Workers AI access. Uses FLUX.1 Schnell. |
| Email registration and reset | RESEND_API_KEY and SMTP_FROM set to your verified sender address. The Render Free service blocks common SMTP ports, so this uses HTTPS. Test delivery before opening registration. Without mail the app uses username and password, with email reset disabled. |

If using alternative providers, the original server code supports WRITER=openai with OPENAI_API_KEY and TEXT_MODEL, or ART_PROVIDER=openai with OPENAI_API_KEY and IMAGE_MODEL. Change Blueprint-managed values in render.yaml. Local Ollama remains supported in the original Docker setup. Render cannot use a model running on your laptop via host.docker.internal. AI_HOURLY_CAP controls the shared AI limit. Never place API tokens in render.yaml.

Google creates a separate account on first sign-in. An email already linked to a password account requires the original sign-in. Test Google in a normal browser on the new origin. AI calls need active accounts and quotas. Start with sample data only.

**Access and backups.** Render generates MASTER_KEY and ADMIN_PASSWORD on first creation. Securely save both from the web service's Environment tab. The admin username is admin. The initial password seeds the database only once. Never change MASTER_KEY on an existing library. Keep a private database export and a separate protected copy of that key. Redis restarts may sign users out. ALLOW_SIGNUP starts as true. Set it to "false" in render.yaml and redeploy after creating demo users to stop new registrations and reduce API quota exposure. Existing accounts retain access. Do not share admin credentials.

## How it runs

- web/ holds the Next.js and TypeScript interface. The Docker build exports it to static HTML, JS, CSS and artwork.
- api/ is the unchanged local backend. deploy/runtime/ supplies the Render entry point, auth adapter, production requirements, schema and embeddings. The build shares the original AI, core, file import and catalogue modules. Together they provide FastAPI, authentication, database schema, AI providers, file imports and the recommendation engine. FastAPI serves the compiled UI after the API routes, including streaming chat. One public port uses Render's PORT value. No internal api:8000 DNS name is needed.
- PostgreSQL stores accounts, shelves, encrypted manuscripts and images, draft recovery and 384-dimensional book vectors. Render Key Value handles sessions, rate limits and temporary codes. This build replaces separate MinIO and Qdrant services with PostgreSQL object storage and in-process cosine scoring over the visible catalogue. It uses quantized MiniLM, so rankings can differ slightly from the original. Full catalogue scans suit small libraries. Large uploads, heavy concurrent use and long manuscripts may exceed free CPU, memory or disk limits.
- deploy/ contains the optional database blueprint, model downloader and Windows helpers. tests/ contains checks for an isolated development environment.

## Local preview and troubleshooting

On Windows with Docker Desktop running, stop any old web container using port 3000 without removing its volumes. From this new folder run powershell -File .\deploy\local-setup.ps1 once, then docker compose --env-file .env.preview -f compose.render.yaml up -d --build. Open http://localhost:3000. The local setup uses its own named database volume, and optional settings go in the new private .env.preview. Use docker compose --env-file .env.preview -f compose.render.yaml logs app to inspect startup.

If an old login page says Reconnect, check the new service address and /api/health. If the Dockerfile is missing, confirm repository root and Blueprint path. If startup logs mention data services, check database and Key Value readiness and environment references. A changed master key must be restored. A failed model download needs outbound access to Hugging Face during build. A sleeping instance can take time to wake up.

## Verification

The default build was tested locally with PostgreSQL, Redis, the pinned MiniLM weights and a Chromium browser. Tests covered account registration, sign-in, search, reading, publishing, notes, draft recovery, image access and administration. Google token checks, provider responses and email delivery were simulated. Docker image construction, external storage and actual Render deployment still require live verification. Run python tests/check_layout.py to compare route coverage. See tests/README.md for further details.

For evaluation, describe this version's actual storage and search implementation. Use the new URL only after verifying access. Review the current service limits before relying on it beyond the demo.

[Render Blueprints](https://render.com/docs/blueprint-spec) · [Free limits](https://render.com/docs/free) · [Google sign-in](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) · [Model source](https://huggingface.co/Xenova/all-MiniLM-L6-v2) · [Resend](https://resend.com/docs/api-reference/emails/send-email)
