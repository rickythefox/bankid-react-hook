# useBankID React hook

A React hook for logging in with the Swedish BankID through your own backend.

- Polls with the intervals BankID asks for: a new QR code every second, collect every 2 seconds.
- Supports the animated QR code and same-device login (`autoStartToken`).
- Can continue a login that was started earlier, for example before a page reload.
- Stops polling when the login ends or the component unmounts.
- No dependencies. Works with React 16.8 and later (16, 17, 18 and 19).
- Needs `fetch` and `AbortController` in the browser.

## Install

```bash
npm install bankid-react-hook
```

## Usage

```tsx
import { Status, useBankID } from "bankid-react-hook";
import QRCode from "react-qr-code";

export function BankIDLogin() {
  const { data, start, cancel, reset, loginStatus, errorMessage } = useBankID("https://example.com/api/bankid");

  return (
    <>
      {data.qr && <QRCode value={data.qr} />}
      {loginStatus === Status.UserSign && <p>Sign in the BankID app</p>}
      {loginStatus === Status.Complete && <p>Logged in as {data.userData.name}</p>}
      {errorMessage && <p>{errorMessage}</p>}
      <button onClick={() => start()}>Log in with BankID</button>
      <button onClick={() => cancel()}>Cancel</button>
      <button onClick={() => reset()}>Reset</button>
    </>
  );
}
```

## API

`useBankID(baseUrl: string)` returns:

| Field                 | Description                                                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start(orderRef?)`    | Starts a login and returns `true`. With an `orderRef`, it continues that order instead (collect only, no QR code). Returns `false` unless the status is `None`, `Failed` or `Cancelled`. |
| `cancel()`            | Cancels the login and returns `true`. Returns `false` unless the status is `Starting`, `Polling` or `UserSign`.                                                                          |
| `reset()`             | Sets the status back to `None` and clears all data. Call it after `Complete` before a new login.                                                                                         |
| `loginStatus`         | The current `Status` (see below).                                                                                                                                                        |
| `data.orderRef`       | The BankID order reference.                                                                                                                                                              |
| `data.qr`             | The current QR code data. Empty when no QR code should be shown.                                                                                                                         |
| `data.autoStartToken` | Token for starting the BankID app on the same device.                                                                                                                                    |
| `data.userData`       | `completionData.user` from the completed order, plus `token` from your backend.                                                                                                          |
| `errorMessage`        | Set when a backend call fails, for example `Error when calling collect`.                                                                                                                 |

`baseUrl` is read when `start()` is called. A login keeps using that URL even if `baseUrl` changes later.

### Status

| Status       | Meaning                                                                        |
| ------------ | ------------------------------------------------------------------------------ |
| `None`       | No login.                                                                      |
| `Starting`   | Waiting for `/authenticate`.                                                   |
| `Polling`    | Waiting for the user to open BankID. The QR code is refreshed every second.    |
| `UserSign`   | The user is signing in the BankID app. The QR code is removed.                 |
| `Complete`   | The login is done. `data.userData` is set.                                     |
| `Failed`     | BankID reported a failed order, or a backend call failed (see `errorMessage`). |
| `Cancelling` | Waiting for `/cancel`.                                                         |
| `Cancelled`  | The login was cancelled.                                                       |

`Started` and `Continuing` still exist in the enum but are no longer used.

## Backend

The hook calls four endpoints under `baseUrl`. Your backend calls the BankID API and returns JSON. A response that is not 2xx fails the login.

| Call                      | When                                          | Response                                      |
| ------------------------- | --------------------------------------------- | --------------------------------------------- |
| `POST /authenticate`      | `start()`                                     | `{ orderRef, autoStartToken, qr }`            |
| `GET /qr?orderRef=…`      | Every second while `Polling`                  | `{ qr }`                                      |
| `GET /collect?orderRef=…` | Every 2 seconds while `Polling` or `UserSign` | `{ status, hintCode, completionData, token }` |
| `POST /cancel?orderRef=…` | `cancel()`                                    | Any JSON, for example `{}`                    |

From `/collect`, `status: "complete"` completes the login, `status: "failed"` fails it, and `hintCode: "userSign"` moves the status to `UserSign`.

## Source and demo

https://github.com/rickythefox/bankid-react-hook
