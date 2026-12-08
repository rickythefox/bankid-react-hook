/**
 * @vitest-environment jsdom
 */
import {
  authenticate401Error,
  authenticateJsonError,
  authenticateNetworkError,
  collect401Error,
  collectFailedResponse,
  collectNetworkError,
  COLLECTS_TO_COMPLETE,
  defaultHandlers,
  qr401Error,
  qrNetworkError,
  QRS_TO_GENERATE,
  resetCounts,
  setCollectedCount,
} from "../../../mocks/mockApi";
import { Status, useBankID } from "../src";
import { act, cleanup, renderHook } from "@testing-library/react";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, MockInstance, vi } from "vitest";

const BASE_URL = "https://foo.com/api";
const USER = {
  personalNumber: "191212121212",
  name: "Test Testsson",
  givenName: "Test",
  surname: "Testsson",
};

let server: ReturnType<typeof setupServer>;
let fetchSpy: MockInstance<Parameters<typeof fetch>, ReturnType<typeof fetch>>;

beforeAll(() => {
  server = setupServer(...defaultHandlers);
  server.listen();
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  // Only the hook's polling timers are fake; requests and vi.waitFor use real time.
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  fetchSpy = vi.spyOn(globalThis, "fetch");
  resetCounts();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  server.resetHandlers();
});

const requests = (endpoint: string) =>
  fetchSpy.mock.calls.map(([input]) => String(input)).filter((url) => url.includes(`/api/${endpoint}`));
const calls = (endpoint: string) => requests(endpoint).length;

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

type Hook = { current: ReturnType<typeof useBankID> };

function start(result: Hook, orderRef?: string) {
  let started = false;
  act(() => {
    started = result.current.start(orderRef);
  });
  return started;
}

async function startAndWaitForPolling(result: Hook) {
  expect(start(result)).toBe(true);
  await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.Polling));
}

describe("useBankID", () => {
  it("normal flow works", async () => {
    const { result } = renderHook(() => useBankID(BASE_URL));

    expect(start(result)).toBe(true);
    expect(result.current.loginStatus).toBe(Status.Starting);

    // Can't start login while logging in
    expect(start(result)).toBe(false);

    // Gets an orderRef, autoStartToken and qr code
    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.Polling));
    expect(result.current.data).toEqual({
      orderRef: "orderref-123",
      autoStartToken: "token",
      qr: "qr-initial",
      userData: undefined,
    });

    // Waiting for the user: a new qr code every second, a collect every 2 seconds
    for (let second = 1; second < 2 * QRS_TO_GENERATE; second++) {
      await advance(1000);
      await vi.waitFor(() => expect(result.current.data.qr).toBe(`qr-${second}`));
      expect(calls("collect")).toBe(Math.floor(second / 2));
      expect(result.current.loginStatus).toBe(Status.Polling);
    }

    // The next collect says the user is signing, so the qr code is removed
    await advance(1000);
    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.UserSign));
    expect(calls("collect")).toBe(QRS_TO_GENERATE);
    expect(result.current.data.qr).toBeUndefined();

    // No more qr codes while the user signs
    const qrCalls = calls("qr");
    for (let collect = QRS_TO_GENERATE + 1; collect < COLLECTS_TO_COMPLETE; collect++) {
      await advance(2000);
      expect(calls("collect")).toBe(collect);
      expect(result.current.loginStatus).toBe(Status.UserSign);
      expect(result.current.data.userData).toBeUndefined();
    }
    expect(calls("qr")).toBe(qrCalls);

    // Gets user data with the JWT token
    await advance(2000);
    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.Complete));
    expect(result.current.data.userData).toEqual({ ...USER, token: "jwt" });
    expect(result.current.data.qr).toBeUndefined();

    // Polling has stopped
    await advance(10000);
    expect(calls("collect")).toBe(COLLECTS_TO_COMPLETE);
    expect(calls("qr")).toBe(qrCalls);

    // A completed login is reset before a new one
    expect(start(result)).toBe(false);
    act(() => result.current.reset());
    expect(result.current.loginStatus).toBe(Status.None);
    expect(result.current.data.userData).toBeUndefined();
    expect(start(result)).toBe(true);
  });

  it("continuation flow works", async () => {
    setCollectedCount(QRS_TO_GENERATE);

    const { result } = renderHook(() => useBankID(BASE_URL));

    expect(start(result, "orderref-123")).toBe(true);
    expect(result.current.loginStatus).toBe(Status.Polling);
    expect(result.current.data.orderRef).toBe("orderref-123");

    // Can't start login while logging in
    expect(start(result)).toBe(false);

    // The user is signing
    await advance(2000);
    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.UserSign));

    for (let collect = QRS_TO_GENERATE + 2; collect < COLLECTS_TO_COMPLETE; collect++) {
      await advance(2000);
      expect(result.current.data.userData).toBeUndefined();
    }

    // Gets user data with the JWT token
    await advance(2000);
    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.Complete));
    expect(result.current.data.userData).toEqual({ ...USER, token: "jwt" });

    // A continued login does not authenticate again and shows no qr code
    expect(calls("authenticate")).toBe(0);
    expect(calls("qr")).toBe(0);
  });

  it("failed login signals failure and stops polling", async () => {
    server.use(...collectFailedResponse);

    const { result } = renderHook(() => useBankID(BASE_URL));

    start(result, "orderref-123");
    await advance(2000);
    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.Failed));

    await advance(10000);
    expect(calls("collect")).toBe(1);

    // Can start again after a failure
    expect(start(result)).toBe(true);
  });

  it("can cancel login", async () => {
    const { result } = renderHook(() => useBankID(BASE_URL));

    await startAndWaitForPolling(result);
    const collectCalls = calls("collect");
    const qrCalls = calls("qr");

    let cancelled = false;
    act(() => {
      cancelled = result.current.cancel();
    });
    expect(cancelled).toBe(true);
    expect(result.current.loginStatus).toBe(Status.Cancelling);
    expect(result.current.data.qr).toBeUndefined();
    expect(result.current.cancel()).toBe(false);

    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.Cancelled));
    expect(requests("cancel")).toEqual([`${BASE_URL}/cancel?orderRef=orderref-123`]);

    // No more polling
    await advance(10000);
    expect(calls("collect")).toBe(collectCalls);
    expect(calls("qr")).toBe(qrCalls);
  });

  it("can cancel login before authenticate responds", async () => {
    const { result } = renderHook(() => useBankID(BASE_URL));

    start(result);
    let cancelled = false;
    act(() => {
      cancelled = result.current.cancel();
    });
    expect(cancelled).toBe(true);
    expect(result.current.loginStatus).toBe(Status.Cancelled);

    // The authenticate request is aborted and its response is ignored
    await fetchSpy.mock.results[0].value.catch(() => undefined);
    await advance(10000);
    expect(result.current.loginStatus).toBe(Status.Cancelled);
    expect(result.current.data.orderRef).toBeUndefined();
    expect(calls("cancel")).toBe(0);
    expect(calls("collect")).toBe(0);
    expect(calls("qr")).toBe(0);
  });

  it("stops polling on unmount", async () => {
    const { result, unmount } = renderHook(() => useBankID(BASE_URL));

    await startAndWaitForPolling(result);
    unmount();
    const callCount = fetchSpy.mock.calls.length;

    await advance(10000);
    expect(fetchSpy.mock.calls.length).toBe(callCount);
  });

  it("keeps using the start URL when baseUrl changes during login", async () => {
    const { result, rerender } = renderHook(({ url }) => useBankID(url), { initialProps: { url: BASE_URL } });

    await startAndWaitForPolling(result);
    rerender({ url: "https://other.example/api" });

    await advance(2000);
    expect(calls("collect")).toBe(1);
    expect(calls("qr")).toBe(2);

    act(() => void result.current.cancel());
    await vi.waitFor(() => expect(result.current.loginStatus).toBe(Status.Cancelled));

    const urls = fetchSpy.mock.calls.map(([input]) => String(input));
    expect(urls.filter((url) => !url.startsWith(`${BASE_URL}/`))).toEqual([]);
  });

  it.each([
    ["network error", authenticateNetworkError],
    ["401 response", authenticate401Error],
    ["error response with a JSON body", authenticateJsonError],
  ])("provides an error message on authenticate %s", async (_name, handlers) => {
    server.use(...handlers);

    const { result } = renderHook(() => useBankID(BASE_URL));

    start(result);

    await vi.waitFor(() => expect(result.current.errorMessage).toBe("Error when calling authenticate"));
    expect(result.current.loginStatus).toBe(Status.Failed);

    await advance(10000);
    expect(calls("collect")).toBe(0);
    expect(calls("qr")).toBe(0);
  });

  it.each([
    ["collect", "network error", collectNetworkError, 2000],
    ["collect", "401 response", collect401Error, 2000],
    ["qr", "network error", qrNetworkError, 1000],
    ["qr", "401 response", qr401Error, 1000],
  ] as const)("provides an error message on %s %s", async (endpoint, _name, handlers, interval) => {
    server.use(...handlers);

    const { result } = renderHook(() => useBankID(BASE_URL));

    await startAndWaitForPolling(result);
    await advance(interval);

    await vi.waitFor(() => expect(result.current.errorMessage).toBe(`Error when calling ${endpoint}`));
    expect(result.current.loginStatus).toBe(Status.Failed);
    expect(result.current.data.qr).toBeUndefined();

    // Polling has stopped
    const callCount = fetchSpy.mock.calls.length;
    await advance(10000);
    expect(fetchSpy.mock.calls.length).toBe(callCount);
  });
});
