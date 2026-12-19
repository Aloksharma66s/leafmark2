# Leafmark 3.1 | Render and local editions

**For a Render deployment start with [RENDER.md](RENDER.md).** Leave the Root Directory blank. The original desktop and self-hosted instructions follow.

# Leafmark 3.1

Read START-HERE.md first.

## Upgrade from 3.0 or 3.1 on Windows

1. Start Docker Desktop. Inside the original project folder in VS Code PowerShell, run `docker compose stop`. Keep that folder. Back up the .env file privately and take consistent backups of the pg, vectors and objects volumes. Never use `docker compose down -v` or delete those volumes.
2. Extract the ZIP to a separate folder. Copy the existing **.env** into the new **Leafmark** folder next to compose.yaml **before starting**. Keep all security values, including MASTER_KEY, unchanged. Your Groq settings carry over. No import or new API key is needed.
3. Use the same Docker context and Compose project (default folio-pro). If you used a custom project name, keep using it with -p. In the new folder run `docker compose up -d --build`. Check `docker compose ps` and `docker compose logs --tail 60 api`. The API applies additive database changes on startup. Allow time for builds and the embedding model.
4. Open http://127.0.0.1:3000 and press Ctrl+F5. Sign in, check an existing book and try a new Studio autosave. If your shelf is missing, stop and check your Docker project and volumes before creating any accounts. To roll back, stop 3.1 and use the original folder and coordinated pre-upgrade backups.

## What changed

- Search in the header or dock opens over your current page. Use the arrow keys and Enter for a book, Escape to dismiss, or View all results for full search. Recent searches are per username in this tab. Trending titles use readership data.
- Studio saves edits privately after a short pause. Wait for **Saved to Studio** before closing the tab. Recover partial work from **Studio → Private autosaves**. Only Publish or Update publication changes a live edition. Discard in the leave dialog drops the latest unsaved edits. Discard in Studio removes the stored recovery copy. Avoid simultaneous edits in multiple tabs. Failed autosaves need a working connection to retry.
- The first hosted AI request explains what is shared. Text and image permissions are separate and specific to the account, document, provider and tab. Use **Profile → Settings → Revoke AI permissions** to withdraw consent for subsequent requests. Signing out clears consent. A newly saved document can ask again under its permanent ID.
- Sign-in uses a browser session cookie with a 24-hour server limit. Remember me sets a cookie for up to 30 days. Redis restarts can sign you out. Use a private device for remembered sessions.

## Optional email verification and password recovery

No SMTP credentials are needed to keep using your existing username and password. Without mail configuration, username registration remains available locally and recovery by email is disabled. Configure a working mail service before relying on password reset.

Copy only the SMTP entries from .env.example into your private .env. Set SMTP_HOST and SMTP_FROM (verified sender), SMTP_USER and SMTP_PASSWORD as required by your provider. Use SMTP_SECURITY=starttls with SMTP_PORT=587 or SMTP_SECURITY=ssl with SMTP_PORT=465. Run `docker compose up -d --force-recreate api web`. Test delivery with a disposable account first. Check spam and server connectivity if codes do not arrive.

With mail enabled, new accounts need an emailed code. Existing users must sign in and link a verified address in Profile → Settings using their current password before they can use Forgot password. Codes expire in ten minutes and are single-use. Successful resets invalidate prior sessions. An existing account with no linked email and a lost password cannot use this flow.

See TESTING.md for verification limits and DEPLOYMENT.md for server installation.

## Windows 10/11 and VS Code

1. Install VS Code and Docker Desktop with the WSL 2 Linux container engine. Start Docker Desktop and wait for the engine. Close Leafmark v1 so port 8000 is free. Allow generous free disk and RAM for building MinIO, Next.js and the embedding model. A laptop with 16 GB RAM is preferable. No host Python or Node installation is needed for normal use.
2. Right-click the ZIP, choose Extract All and open the extracted Leafmark folder in VS Code. Avoid running from the ZIP or a cloud-synced folder. Keep the old project separate.
3. Double-click Start-Windows.bat or run the commands below from Terminal → New Terminal (PowerShell).

    docker version
    docker compose version
    .\Start-Windows.bat

4. The launcher checks Docker, generates a private .env if missing, builds six containers and opens http://127.0.0.1:3000 after the API responds. The first build needs internet access to Docker Hub, GitHub, Go modules, npm, PyPI and Hugging Face. MinIO compiles from pinned source with two parallel build jobs. Model download and compilation may take a while. Use another terminal to check progress.

    docker compose ps
    docker compose logs -f api
    docker compose logs --tail 60 web db minio redis qdrant

5. Create a reader account. Each reader also has an author studio. The separate username **admin** uses ADMIN_PASSWORD in the generated .env. Do not share that file. To import v1 data first, follow the migration section before registration. The folio account holds the thirteen sample stories and cannot log in.
6. Verify http://127.0.0.1:3000/api/health returns {"ready":true}. FastAPI documentation is at http://127.0.0.1:8000/docs. POST requests require X-Folio set to 1 and authenticated calls require a session cookie. Use the website for normal actions.

Stop and restart without deleting data

    docker compose stop
    docker compose start

After source changes run docker compose up -d --build. After .env changes run docker compose up -d --force-recreate api web. Never delete .env or run docker compose down -v on a library you want to keep. Do not commit secrets. The PowerShell launcher uses process-only execution policy settings. Inspect Start.ps1 before running. For manual setup copy .env.example to .env and replace all four GENERATE values with separate cryptographically random 64-character hex strings. Then run docker compose up -d --build.

## What to demonstrate

- Search for “a signal from outer space”. Save a title and clear the search. Discover now ranks by reading and save history. To demonstrate collaborative filtering, use a second account to save one common book and one different book.
- Studio → New manuscript. Type or import UTF-8 TXT, text-based PDF or unprotected EPUB. Title, genre and description are required. Try 3,000 characters to see multiple pages. Save draft, edit and publish. Check the autosave status before leaving. Unpublishing removes the live edition. Book length limit is 300,000 characters.
- Open an incognito window and register a reader. Open the publication, change font and brightness, advance, add a private note, save the bookmark, then resume via My shelf. Post one editable public review per title.
- Sign in as admin in another browser. Inspect unique reader counts, hide or restore a publication, suspend or restore members, and remove a review from the reader. Hiding blocks subsequent fetches, including with a previously issued ticket. It cannot recall content already displayed.

## Services and data

Next.js App Router + React + TypeScript sits in web/app. The Next.js rewrite proxies /api to FastAPI on the private Compose network. api/main.py handles routes and service startup. api/schema.sql creates members, books, shelf and reviews in PostgreSQL. A fresh database and user named folio are initialized by the PostgreSQL image. To inspect tables from PowerShell run

    docker compose exec db psql -U folio -d folio -c "\dt"

Redis holds opaque sessions, cached query embeddings, email challenges and AI rate counters. Restarting Redis signs users out. Qdrant collection folio uses 384-dimensional cosine vectors. FastEmbed runs MiniLM locally, combining metadata and the mean of 700-character text chunks at publication. Searches combine cosine similarity with literal metadata matches. A reading profile weights saves at 1 and opens at 0.35. Ranking uses 65% similarity and 35% normalized votes from readers with overlapping histories, with a penalty for previously encountered books. New accounts see recent publications. This is an implemented recommender, with no claim of measured recommendation accuracy.

MinIO uses the private folio bucket. Encrypted bodies, cover images and illustrations are object-store assets. The API encrypts with AES-256-GCM and authenticates the object name. Passwords use salted scrypt. The reader requests a three-minute HMAC ticket tied to session and book, receives one page per request, and displays a dated identity overlay plus a keyed, zero-width text fingerprint. The web client deters copy and context menus. This is application-level access control. It cannot prevent screenshots, copying by a determined reader or watermark removal. Encryption protects object data at rest. The local browser connection uses HTTP. Deploying remotely requires TLS, secure cookies, key management and further security work.

Back up the pg, vectors and objects volumes together while stopped and store .env separately in secure storage. Losing MASTER_KEY makes content unreadable. Changing DB_PASSWORD or ADMIN_PASSWORD in .env does not rotate an initialized database or existing admin password. Metadata, embeddings and notes are not individually encrypted. Old encrypted assets and stale vectors may persist after replacement or unpublishing. Search filters out nonpublic IDs. Storage cleanup, multi-service failure recovery, automated backups and commercial DRM are outside this build.

## AI settings

Use these entries in .env locally. Replace blank credential values privately. In production use .env.production on the server. Keep credentials out of web/, version control, screenshots and chat.

    WRITER=groq
    GROQ_MODEL=openai/gpt-oss-20b
    GROQ_API_KEY=
    ART_PROVIDER=cloudflare
    CLOUDFLARE_ACCOUNT_ID=
    CLOUDFLARE_API_TOKEN=
    AI_HOURLY_CAP=120

Get a server key at https://console.groq.com/keys. For image generation use a Cloudflare account ID and a restricted Workers AI API token for that account. See https://developers.cloudflare.com/workers-ai/get-started/rest-api/ and https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/. After editing the local file run `docker compose up -d --force-recreate api web`. Profile → Settings shows credential presence, not successful live generation.

- Groq is the default writer and reader provider. Requests stream through FastAPI. A user can make 20 AI requests per hour across text and artwork. AI_HOURLY_CAP is a shared app limit. These limits reset with Redis. Provider limits are separate. No automatic paid fallback is used.
- Cloudflare FLUX.1 Schnell is the default art provider. In Studio, enter the story and choose Generate cover or Generate illustration. Regenerate replaces the preview. Save PNG downloads the artwork. Save draft or Publish attaches the artwork to the manuscript. New upload ownership is stored in PostgreSQL. Provider output may be square, so the book card crops it to the cover area. Manual uploads remain available.
- Optional text providers use WRITER=ollama with OLLAMA_URL=http://host.docker.internal:11434 and OLLAMA_MODEL=llama3.2 for local inference, or WRITER=openai with OPENAI_API_KEY and TEXT_MODEL=gpt-4o-mini. Pull the Ollama model first, start the service and verify the API container can reach it. For paid OpenAI images use ART_PROVIDER=openai with OPENAI_API_KEY and IMAGE_MODEL=gpt-image-1. Only use IDs available to your account.
- External chat sends up to 12,000 characters of the manuscript opening or current page, the question, and up to four recent question/answer pairs trimmed to 4,800 characters. Artwork uses the first 3,000 characters of title, description and story. Only process content you have permission to share. Consistency advice covers the excerpt. The browser asks before the first hosted chat per document in a tab and separately before the first artwork request for that document and provider.
- The two assistants support Markdown, follow-ups, retries, cancellation, copy and feedback. History holds up to 20 exchanges per book in browser session storage. Use Clear or sign out in that tab to erase it. Feedback records the account, response identifier and vote in Redis for up to 30 days. Stopping the stream cannot reverse provider usage already incurred.
- Missing credentials disable external generation. Search, recommendation, reading, writing and manual artwork still work. MiniLM embeddings run in the API container without an API key after the initial model download.

## Navigation and files

The floating dock and hamburger menu work on desktop and mobile. Use the visible Back arrows to retrace in-app screens. The app uses client state, so browser reloads return to Home. Save before leaving. Theme persists on this device. Reading settings cover font and size. Read aloud depends on browser voices and may use a network service.

Import trusted UTF-8 TXT, text-based PDF or unprotected EPUB up to 8 MB and 300,000 characters. PDF text extraction handles up to 500 pages. EPUB follows the spine and requires valid XHTML. Original layout, illustrations and pagination are not imported. Scans need OCR elsewhere. Review the text before publishing. Cover and illustration uploads accept JPG, PNG or WebP up to 16 MP and 8 MB.

## Optional upgrade from Leafmark v1

Stop v1, back up its data folder, and copy the folder containing books.db and secret into Leafmark as legacy. Run this only against an unused new installation after the services are ready, before creating new accounts. It reads the copy without modifying v1.

    docker compose run --rm --no-deps -v "${PWD}/legacy:/legacy:ro" api python import_v1.py

Record printed username changes. Old passwords transfer, old admins become ordinary members and sessions do not transfer. Existing bookshelf entries count as opened. Page numbers may shift because pagination changed. Old manuscripts above 300,000 characters must be split before import. Keep legacy out of version control. Only the optional importer reads SQLite.

#   l e a f m a r k 2  
 