# Hosting Leafmark independently of a laptop

The production configuration targets one Linux server with Docker Engine, Compose v2, Python 3 and persistent disk. Anyone with the URL can reach the sign-in page. It uses seven containers including Caddy. Only ports 80 and 443 are published. Caddy routes /api directly to FastAPI, preserving streaming, and sends other traffic to Next.js. Redis, PostgreSQL, Qdrant, and MinIO use Docker networking. Groq and Cloudflare are contacted by the server. MiniLM runs on that server. No home machine, private tunnel or Ollama process is required.

## Budget and prerequisites

- A university Linux VM or eligible cloud credits can reduce cost. Budget for a persistent VM, domain or delegated subdomain, disk, backups and outbound traffic. A static site host cannot run this stack. Small free instances can sleep or lack storage and RAM. A starting estimate for a classroom trial is 4 vCPUs, 8 GB RAM and 35 GB disk, with extra space for builds and books. This is an estimate, not a benchmark.
- Groq lists this model under free plan limits. Check your organization limits at https://console.groq.com/docs/rate-limits. Cloudflare offers a daily free allocation subject to account and model restrictions. Check https://developers.cloudflare.com/workers-ai/platform/pricing/ before enabling a paid plan. Paid tiers or optional OpenAI usage may incur charges. Provider quotas can change. An API key does not guarantee a particular model is enabled.
- New production volumes start with a clean library. Never publish your local .env. If migrating real data, plan a coordinated offline restore of PostgreSQL, vectors, objects and the matching master key. Test the restore in isolation before switching traffic.

## Start a new server

1. Transfer the clean ZIP to the host, extract it, and enter Leafmark. Point a DNS hostname to the server. Allow inbound TCP 80/443 and restrict SSH to authorized operators. Use a direct DNS record during initial certificate issuance. Use a current Docker Compose v2 installation. Ensure the server can download images, dependencies and model weights.
2. Run the following commands in the extracted folder. The generator refuses to overwrite an existing file. Supply the public hostname only, without https or paths. Store the generated secrets in a secure backup.

       python3 init-production.py
       chmod 600 .env.production

3. Privately edit .env.production. Set GROQ_API_KEY, CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. Keep PRODUCTION=true and SECURE_COOKIE=true. The admin login is admin with the generated ADMIN_PASSWORD. Registration defaults to closed. For a controlled class signup window, set ALLOW_SIGNUP=true, recreate the API, register separate demo accounts, then set it back to false and recreate the API. Avoid sharing admin credentials.
4. Use the production file explicitly for every command. Run on the host, not on your laptop. The first build compiles MinIO and can be slow.

       docker compose --env-file .env.production -f compose.production.yaml config --quiet
       docker compose --env-file .env.production -f compose.production.yaml up -d --build
       docker compose --env-file .env.production -f compose.production.yaml ps
       docker compose --env-file .env.production -f compose.production.yaml logs --tail 60 edge api

5. Open https://YOUR-HOST/api/health, then the site. A ready response confirms startup. Verify a real login, one upload, publishing, search, a streamed response and both image actions. Check that browser network requests contain no provider credentials. Try from a phone with the laptop shut down. Confirm that site data survives a service restart.
6. To apply environment changes run the following. For a rollback restore the previous application code and compatible backup. Never delete the named volumes to troubleshoot startup.

       docker compose --env-file .env.production -f compose.production.yaml up -d --force-recreate api

## Operational limits

Treat this as a controlled demonstration deployment. Caddy manages certificates and imposes a 12 MB request-body limit. Login and registration attempts share a per-IP Redis limit in production. The host must be reachable by Caddy's certificate authorities. Avoid additional proxies that buffer responses. Credentials stay on the backend. Container health checks use loopback inside the container only.

The single-host deployment has no failover. Back up the database, MinIO and Qdrant together. Monitor disk growth, provider spending, container health and logs. Exercise restore procedures and audit provider retention settings. Review authentication, account recovery, parser isolation, unwanted uploads, abuse prevention, least-privilege storage credentials, dependency updates and key rotation before unrestricted public access. No live server, billing account or DNS registration is provisioned by this package.

## Version 3.1 upgrade

Stop writes and back up the database, objects, vectors and production secret file as a set. Retain the production project name and existing .env.production. Do not run the credential generator again. Use the production Compose command above with --build. Verify the existing library before reopening access. The schema update runs automatically.

To enable email verification and recovery, add the SMTP variables from .env.production.example using the TLS instructions in README.md. Verify the sender, outbound mail port and delivery with a test account. Mail services may have quotas or charges. Keep signups closed until tested. Redis holds short-lived challenges and sessions. Protect access to Redis and database backups. Recovery copies are encrypted in PostgreSQL and persist until discarded or saved to a book. Account email addresses are stored in PostgreSQL. Review retention and privacy obligations before public use.
