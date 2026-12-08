import { ActionType, isCollecting, reducer } from "./reducer.js";
import { Status } from "./types.js";
// Default import: in native Node ESM, early React 16 releases (16.8.0 tested) have no named exports.
import React from "react";

const COLLECT_INTERVAL_MS = 2000;
const QR_INTERVAL_MS = 1000;

async function fetchData(
  url: string,
  signal: AbortSignal | undefined,
  options?: RequestInit,
  searchParams?: Record<string, string>,
) {
  const res = await fetch(searchParams ? `${url}?${new URLSearchParams(searchParams).toString()}` : url, {
    ...options,
    signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`.trim());
  return res.json();
}

export function useBankID(baseUrl: string) {
  const startUrl = baseUrl.replace(/\/$/, "");
  const [state, dispatch] = React.useReducer(reducer, { status: Status.None });
  // Requests go to the URL the login was started with, so a later baseUrl change never sends this orderRef elsewhere.
  const { status, baseUrl: loginUrl = "", orderRef = "", qr, withQr, userData, autoStartToken, errorMessage } = state;

  const isStarting = status === Status.Starting;
  const collecting = isCollecting(status);
  const generatingQrCodes = status === Status.Polling && !!withQr;
  const isCancelling = status === Status.Cancelling;

  // Every effect below owns its timers and requests and stops them in its cleanup, so nothing keeps running
  // after the status moves on or the component unmounts.

  React.useEffect(() => {
    if (!isStarting) return;
    const controller = new AbortController();
    fetchData(`${loginUrl}/authenticate`, controller.signal, { method: "POST" })
      .then((data) => {
        if (controller.signal.aborted) return;
        dispatch({
          type: ActionType.UpdateAuthenticationData,
          orderRef: data.orderRef,
          autoStartToken: data.autoStartToken,
          qr: data.qr,
        });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        dispatch({ type: ActionType.Error, error, errorMessage: "Error when calling authenticate" });
      });
    return () => controller.abort();
  }, [loginUrl, isStarting]);

  React.useEffect(() => {
    if (!collecting) return;
    const controller = new AbortController();
    const interval = setInterval(() => {
      fetchData(`${loginUrl}/collect`, controller.signal, undefined, { orderRef })
        .then((data) => {
          if (controller.signal.aborted) return;
          if (data.status === "complete") {
            dispatch({ type: ActionType.UpdateUserData, data: data.completionData.user, token: data.token });
          } else if (data.status === "failed") {
            dispatch({ type: ActionType.LoginFailed });
          } else if (data.hintCode === "userSign") {
            dispatch({ type: ActionType.UserSign });
          }
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          dispatch({ type: ActionType.Error, error, errorMessage: "Error when calling collect" });
        });
    }, COLLECT_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [loginUrl, orderRef, collecting]);

  React.useEffect(() => {
    if (!generatingQrCodes) return;
    const controller = new AbortController();
    const interval = setInterval(() => {
      fetchData(`${loginUrl}/qr`, controller.signal, undefined, { orderRef })
        .then((data) => {
          if (controller.signal.aborted) return;
          dispatch({ type: ActionType.UpdateQr, qr: data.qr });
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          dispatch({ type: ActionType.Error, error, errorMessage: "Error when calling qr" });
        });
    }, QR_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [loginUrl, orderRef, generatingQrCodes]);

  React.useEffect(() => {
    if (!isCancelling) return;
    // Not aborted on cleanup: the order must be cancelled at the backend even if the component unmounts.
    // A response that arrives late is ignored by the reducer.
    fetchData(`${loginUrl}/cancel`, undefined, { method: "POST" }, { orderRef })
      .then(() => dispatch({ type: ActionType.LoginCancelled }))
      .catch((error) => dispatch({ type: ActionType.Error, error, errorMessage: "Error when calling cancel" }));
  }, [loginUrl, orderRef, isCancelling]);

  const canStart = [Status.None, Status.Failed, Status.Cancelled].includes(status);
  const start = React.useCallback(
    (initialOrderRef: string = "") => {
      if (!canStart) return false;

      if (initialOrderRef) {
        dispatch({ type: ActionType.ContinueLogin, baseUrl: startUrl, orderRef: initialOrderRef });
      } else {
        dispatch({ type: ActionType.StartLogin, baseUrl: startUrl });
      }
      return true;
    },
    [startUrl, canStart],
  );

  const canCancel = isStarting || collecting;
  const cancel = React.useCallback(() => {
    if (!canCancel) return false;

    dispatch({ type: ActionType.CancelLogin });
    return true;
  }, [canCancel]);

  const reset = React.useCallback(() => {
    dispatch({ type: ActionType.Reset });
  }, []);

  const data = React.useMemo(
    () => ({ orderRef: state.orderRef, qr, autoStartToken, userData }),
    [state.orderRef, qr, autoStartToken, userData],
  );

  return {
    data,
    start,
    cancel,
    reset,
    loginStatus: status,
    errorMessage: errorMessage,
  };
}
