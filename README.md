# LedgerBridge

**A private, explainable invoice-to-payment reconciliation workbench.** Independent MIT-licensed prototype created for the AWS Amplify Your Ideas hackathon. It does not use TECHBIZ source code, connected bank accounts, customer records, or payment credentials. All demo records are fictional.

## Quick start

Requires Node.js 20.19+ or 22.12+.

```sh
npm ci
npm test
npm run build
npm run dev
```

Vite builds the static site into `dist/`. Open the displayed local address. No backend or account is needed to use the workbench. The app keeps imported files only in memory; reloading loses imported data and manual decisions. No external requests are needed for reconciliation.

## Workflow

1. Open the synthetic demo to explore exact matches, installments, a refund, partial settlements, an overpayment, missing and unknown references, and a currency mismatch.
2. Export invoices and payment records from your own accounting system as UTF-8 CSV. Replace **both** demo sources. Mixed demo/user export is disabled to avoid an accidental misleading audit.
3. Inspect the invoice ledger, currency totals and conservation equations. Review unassigned payments with a visible reason, then confirm or undo a manual assignment.
4. Export a formula-injection-protected CSV audit; amounts in the audit are integer minor units. The UI shows currency-formatted amounts.

### Required columns

```
invoice_id,date,currency,amount,customer
INV-001,2026-12-01,USD,100.00,Example buyer
```

```
payment_id,reference,date,currency,amount,description
PAY-001,INV-001,2026-12-02,USD,100.00,Example receipt
```

`customer` and `description` are optional. Dates are ISO YYYY-MM-DD, currency is an uppercase three-letter supported code; positive payment amounts represent receipts and negative amounts represent refunds. Maximum 2 MB and 2,000 records per file. Amount matching uses safe integer minor units and known zero-decimal currencies. The deterministic matching normalizes references (case, spaces, hyphens, underscores), requires a unique invoice reference and same currency, blocks duplicate IDs, and never silently assigns an amount-only candidate. Each manual assignment is explicit and reversible.

## Scope & limitations

A prototype for operational reconciliation, not accounting, tax, banking or legal advice. No live-bank integrations, multi-invoice splits, currency conversions, accounting journal writes, identity or payment execution. Source errors are flagged rather than silently dropped into a match; audit totals cover valid rows. Manual review does not certify settlement. Never publish real customer files in a hackathon demo.

## AWS Amplify Gen 3

Official AWS CLI 2.44.10 and AWS Agent Toolkit `aws-amplify` skill v3 were installed locally. AWS CLI generated `amplify.jsonc` via `aws amplifygen3 local init --type frontend-only`; Vite outputs `dist`. After eligible free-account setup and verification that Basic plan has no charges, verify credentials with `aws amplifygen3 app list`, check that the selected app name is new, then deploy the preview with `aws amplifygen3 deploy`. Local configuration is ready; cloud deployment and hackathon submission have **not** yet been verified.

## Tests

`npm test`: unit tests for CSV structure, input limits, exact arithmetic, duplicates, references, partial and overpayments, refunds, manual reconciliation, currency isolation, invalid input, CSV safety and conservation. `npm run build` verifies the production bundle. Optional own-app browser test: `test/browser_qa.py` using Python Playwright and Chromium_BINARY_PATH (or its default installed executable).

## License

MIT. Copyright (c) 2026 Umar Akhmedov. See LICENSE.
