# Contributing to Agent Toolroom

English and Russian contributions are welcome. Use GitHub Issues to report
bugs or propose changes. For a vulnerability, follow the
[security policy](SECURITY.md).

## Develop locally

Install the Node.js version pinned in [`.node-version`](.node-version) and
npm 10 or later.

```sh
npm ci
git config --local core.hooksPath .githooks
npm start
```

Use synthetic files to reproduce discovery and installation problems. Share
the app version, platform, editor and the smallest fixture that reproduces
the issue. Remove credentials, private paths and personal inventories from
anything you publish.

## Send a pull request

1. For a product behavior change, update the relevant [task
   specification](docs/tasks/) with the expected behavior and acceptance
   scenarios.
2. Run `npm run check`. For renderer and desktop changes, also run
   `npm run check:react` and `npm run test:desktop`. The [development workflow](docs/workflow.md)
   describes the quality checks and local Sonar setup.
3. Open a focused pull request with a short explanation of the behavior and
   the checks you ran. Include screenshots for relevant UI changes.

See the [architecture](docs/architecture.md) for process boundaries and the
[maintainer release guide](docs/releases.md) for distribution and updates.
