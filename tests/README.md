# Checks

Use a disposable database and a separate Redis instance. Tests create users, drafts and publications. Never run these tests against a public deployment.

From the project root with Python 3.12 and deploy/runtime/requirements.txt installed, set PYTHONPATH to the absolute path of an assembled API folder, created by copying api/core.py, api/ai.py, api/imports.py, api/stories.txt and all files from deploy/runtime/ into a scratch folder. Run python tests/test_core.py, python tests/test_ai.py and python tests/test_imports.py. AI provider tests use mock responses.

For integration testing, use a fresh local preview. Set API to http://localhost:3000 and ADMIN_PASSWORD to the generated local value in your private test environment. Run python tests/test_live.py. Leave email delivery disabled for this test.

For the TestClient suites, use a local Python process with DATABASE_URL, REDIS_URL, MASTER_KEY, ADMIN_PASSWORD, STATIC_DIR and MODEL_DIR pointing to the disposable data services, matching secrets, the frontend export built with deploy/next.config.mjs and downloaded model directory. Run from the assembled folder (place it next to tests/) after initialising the test schema. Use python ../tests/test_render.py and python ../tests/test_mail.py. These tests simulate Google token verification and email delivery. They do not use real provider credentials.

The release check used a production Next.js export, a local Uvicorn process, PostgreSQL 16, Redis and the pinned quantized model. Core, import, provider contract, live API, mocked Google and email, encrypted image and browser registration/search tests passed. Both Blueprint YAML files passed the Render JSON schema check. Docker image build and live cloud deployment still require verification.
