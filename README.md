# useBankID React hook

[![npm version](https://badge.fury.io/js/bankid-react-hook.svg)](https://badge.fury.io/js/bankid-react-hook)

A React hook for using the Swedish BankID.
* Simplifies using the BankID API.
* No dependencies 
* Polls using correct intervals - 1s for qr code, 2s for collect.
* Supports animated QR code.
* Includes mocked API, demo and tests.
* Demo can be used to test a real API implementation

Adapt to your own backend implementation.

### Development
Needs Node.js 22.12 or later and pnpm. The versions used are in `.tool-versions`; with [asdf](https://asdf-vm.com), run `asdf install`.

### Running the demo
Uses vite for bundling, pnpm for package management.

```bash
pnpm install
pnpm demo
```

### Testing
Uses vitest for testing and MSW for mocking the API.

```bash
pnpm test
```
