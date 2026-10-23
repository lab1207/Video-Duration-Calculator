# Security policy

## The short version

Reel Length is a static, browser-only app. Selected video files are read locally for metadata and are never uploaded by the app.

## Supported versions

The `main` branch is the supported version. Cloudflare Pages deployments are built from it.

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.

Use GitHub's private vulnerability reporting:

1. Go to the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Include a description, reproduction steps, affected files or endpoints, and the impact you believe is possible.

You can also open the form directly at <https://github.com/lab1207/Video-Duration-Calculator/security/advisories/new>.

Please redact tokens, cookies, file IDs, and personal data from logs or screenshots. A minimal reproduction with synthetic data is more useful than a live secret.

This is a small project maintained on a best-effort basis. I aim to acknowledge a report within seven days and will coordinate disclosure after a fix is available.

## Scope

- local file parsing and malformed-file handling
- output encoding of file names and metadata
- dependency or build issues with a security impact
- privacy regressions that introduce an upload or third-party media request

## Out of scope

- the accuracy of a container duration or codec support
- playback behavior outside the app
- reports that require attaching an unreleased client video

## Safe testing

- Use a local or test deployment.
- Never test with another person's token, account, files, or private links.
- Do not run denial-of-service, spam, or resource-exhaustion tests against the live deployment.
- Stop testing if you encounter real personal data and report the exposure instead of collecting it.
