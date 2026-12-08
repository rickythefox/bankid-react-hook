# useBankID React hook

[![npm version](https://badge.fury.io/js/bankid-react-hook.svg)](https://badge.fury.io/js/bankid-react-hook)

A React hook for logging in with the Swedish BankID through your own backend.

- Polls with the intervals BankID asks for: a new QR code every second, collect every 2 seconds.
- Supports the animated QR code and same-device login.
- No dependencies. Works with React 16.8 and later (16, 17, 18 and 19).
- Includes a mocked API, a demo and tests. The demo can also run against your real backend.

Installation, usage, the API and the backend endpoints the hook calls: see the [package README](packages/usebankid/README.md).

## Repository

| Folder               | Contents                                                    |
| -------------------- | ----------------------------------------------------------- |
| `packages/usebankid` | The `bankid-react-hook` package and its tests               |
| `apps/demo`          | Demo app (vite)                                             |
| `mocks`              | Mocked BankID backend (MSW), used by the tests and the demo |

## Development

Needs Node.js 22.22.2 or later on 22, 24.15.0 or later on 24, or 26 and later (the range jsdom, used by the tests, supports), and pnpm 12. The versions used are in `.tool-versions`; with [asdf](https://asdf-vm.com), run `asdf install`.

```bash
pnpm install
pnpm demo            # demo at http://localhost:5173, using the mocked backend
pnpm test            # vitest, with MSW mocking the backend
pnpm -r lint
pnpm build:package
```

To try your own backend, type its base URL in the demo's Base URL field.

## Releasing

1. Set the new version in `packages/usebankid/package.json` and merge it to `master`.
2. Create a GitHub release whose tag is that version (for example `0.3.0`).

The release runs `.github/workflows/publish.yaml`, which tests, builds and publishes to npm with [trusted publishing](https://docs.npmjs.com/trusted-publishers) (no npm token). If the publish run of a release failed, fix the cause and run the workflow by hand with that tag.
