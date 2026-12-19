# Leafmark 3.1 | E-Book Management System

## Windows 11 with Docker Desktop

Extract the entire ZIP into a separate folder. Keep your previous working copy. Use the Leafmark folder containing compose.yaml. The launcher builds the web and API images from source. The first start requires internet access, free disk space and time for Docker downloads, the MinIO build and MiniLM weights.

### If you already ran the original 3.1 application

1. In PowerShell in the old project directory, run `docker compose stop`. Keep the old folder, private .env and a coordinated backup of database, object and vector volumes. Never run `docker compose down -v` on this installation.
2. Copy the original .env into the extracted Leafmark directory beside compose.yaml. Keep MASTER_KEY and passwords exactly as they are. The Docker project name folio-pro, database, object bucket, protected system author and some internal keys remain unchanged for compatibility. If you used a custom Docker project, use that same project name and Docker context.
3. Start Docker Desktop in Linux container mode. Double-click Start-Windows.bat. The browser should open at http://127.0.0.1:3000. Sign in with your existing username, refresh with Ctrl+F5 and verify a previously saved book before editing. If your account or library is missing, stop and verify the project and volumes. Do not create replacement keys.
4. A new sample story is added if absent. The old UI is not needed. Stored manuscripts and covers are not replaced by the included illustrations.

### First installation on a new computer

Start Docker Desktop and run Start-Windows.bat once. The launcher creates a private .env. Keep a secure backup. Create your own reader account using the registration form. Reader accounts can also write in Studio. The administrator account is admin with the initial ADMIN_PASSWORD from .env. There are no shared demo credentials. Use bwuuser as a demo username if available.

## AI text, covers and illustrations

Edit .env privately in VS Code. Preserve all existing settings. Update existing entries in place. Add only missing entries.

    WRITER=groq
    GROQ_API_KEY=
    ART_PROVIDER=cloudflare
    CLOUDFLARE_ACCOUNT_ID=
    CLOUDFLARE_API_TOKEN=

Use your own Groq key and an account-scoped Cloudflare Workers AI token. See README.md for links. No keys are included. Recreate the services after changes with `docker compose up -d --force-recreate api web`. Run Check-Windows.bat to check API health and credential presence. Its optional live test uses one short test prompt per configured provider, independent of application quotas. It may incur provider usage. It does not send your manuscript. Choose N to skip it.

1. Open Studio, create a manuscript and enter a title, genre, description and text. A sample text file is included for import.
2. Try the writing assistant and approve sharing only if the text is suitable. Groq handles text. Cloudflare receives a separate prompt built from up to 3,000 characters of your title, summary and story. It does not require Groq to generate an image.
3. Choose Generate cover or Generate illustration. The illustration appears on the opening page after publication. Save draft before leaving. Publish only when ready.
4. In Design a cover, choose Current cover to download your generated image with title and username, or choose a built-in background and apply it to the book. The app adds the lettering on the book card. Upload a background without lettering to avoid duplicate titles.
5. Without provider keys, use the built-in designs or upload artwork. These options use existing images and do not perform AI inference. Leafmark_Artwork.jpg previews the assets. The sample stories are short and the report illustrations show intended UI examples.

## When something does not start

Open a terminal in the extracted folder. Run `docker compose ps` and `docker compose logs --tail 60 api web`. A missing service may still be building. Reopen the launcher after a failed download. The local address is private to this computer. For a public installation use DEPLOYMENT.md with your server and DNS. Keep .env, .env.production and any real user data out of shared ZIPs.

## Verification for this package

The Next.js production build, TypeScript check, Python compilation, core tests and simulated AI provider tests passed during packaging. The Docker stack, Windows launcher, email, live inference, browser interactions and public deployment were not verified during this build. TESTING.md separates prior test records from the steps for your installation.
