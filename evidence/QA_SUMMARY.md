# Local QA record — 30 Dec 2026

- Official AWS CLI v2.44.10; official `aws-amplify` skill v3 installed through Agent Toolkit.
- CLI `aws amplifygen3 local init --type frontend-only` succeeded; static deployment settings generated; only the project name was subsequently normalized to `ledgerbridge-mit`.
- Production Vite bundle built successfully (5 transformed modules).
- 29/29 engine unit tests passed. 18/18 real headless Chromium UI checks passed (desktop 1440px, mobile 390px).
- Tested real file upload using synthetic data, invalid CSV rejection, mixed-data export safety, manual matching and undo, download, per-currency arithmetic and no external page requests.
- Desktop and mobile captures are actual rendered local prototype. No external company data, account credentials or paid services used.
- Public MIT repository created and all 13 initial source files verified against local originals. AWS cloud account, public Amplify deployment and contest entry are unconfirmed. USD spent: $0.
