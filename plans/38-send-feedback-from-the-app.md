# Send feedback from the app

Scope: project

Rasmus, 2026-12-22: bug reports and feature requests should be sendable from inside the app, before the apps are published. He chose, of four ways, a form in the app, a small relay at Cloudflare and issues on GitHub.

## What will change

- A feedback screen, reached from Settings: what kind, a text, send.
- A relay in `tools/feedback-relay`, a Cloudflare Worker that makes each report an issue in a private repository, `lagom-feedback`. The GitHub token is only there.
- Sent with the text: app version, update, system and phone model. Nothing from the log. Text only for now: GitHub's API does not take image attachments.

## How it is checked

Tests of the relay and the app's sending; then a real report from the phone.

## Needs Rasmus

Logging wrangler in to his Cloudflare account, and a fine-grained GitHub token (Issues: read and write, only `lagom-feedback`) set as the relay's secret.
