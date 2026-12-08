import { Status } from "./types.js";

export enum ActionType {
  StartLogin = "StartLogin",
  ContinueLogin = "ContinueLogin",
  UpdateAuthenticationData = "UpdateAuthenticationData",
  UpdateQr = "UpdateQr",
  UserSign = "UserSign",
  UpdateUserData = "UpdateUserData",
  LoginFailed = "LoginFailed",
  Error = "Error",
  CancelLogin = "CancelLogin",
  LoginCancelled = "LoginCancelled",
  Reset = "Reset",
}

export type State = {
  status: Status;
  /** Backend URL, fixed when the login starts. */
  baseUrl?: string;
  orderRef?: string;
  qr?: string;
  /** True when the order was started here, so a QR code must be refreshed while waiting for the user. */
  withQr?: boolean;
  userData?: any;
  autoStartToken?: string;
  error?: any;
  errorMessage?: string;
  token?: string;
};

type Action =
  | { type: ActionType.StartLogin; baseUrl: string }
  | { type: ActionType.ContinueLogin; baseUrl: string; orderRef: string }
  | { type: ActionType.UpdateAuthenticationData; autoStartToken: string; orderRef: string; qr: string }
  | { type: ActionType.UpdateQr; qr: string }
  | { type: ActionType.UserSign }
  | { type: ActionType.UpdateUserData; data: any; token: any }
  | { type: ActionType.LoginFailed }
  | { type: ActionType.Error; error: any; errorMessage: string }
  | { type: ActionType.CancelLogin }
  | { type: ActionType.LoginCancelled }
  | { type: ActionType.Reset };

export function isCollecting(status: Status) {
  return status === Status.Polling || status === Status.UserSign;
}

// Responses can arrive after the login has moved on (cancelled, failed, completed, reset).
// Every action that comes from a response is applied only in the status that expects it.
export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case ActionType.StartLogin:
      return { status: Status.Starting, baseUrl: action.baseUrl };
    case ActionType.ContinueLogin:
      return { status: Status.Polling, baseUrl: action.baseUrl, orderRef: action.orderRef, withQr: false };
    case ActionType.UpdateAuthenticationData:
      if (state.status !== Status.Starting) return state;
      return {
        ...state,
        status: Status.Polling,
        autoStartToken: action.autoStartToken,
        orderRef: action.orderRef,
        qr: action.qr,
        withQr: true,
      };
    case ActionType.UpdateQr:
      if (state.status !== Status.Polling) return state;
      return { ...state, qr: action.qr };
    case ActionType.UserSign:
      if (state.status !== Status.Polling) return state;
      return { ...state, status: Status.UserSign, qr: undefined };
    case ActionType.UpdateUserData:
      if (!isCollecting(state.status)) return state;
      return {
        ...state,
        status: Status.Complete,
        qr: undefined,
        userData: { ...action.data, token: action.token },
        token: action.token,
      };
    case ActionType.LoginFailed:
      if (!isCollecting(state.status)) return state;
      return { ...state, status: Status.Failed, qr: undefined };
    case ActionType.Error:
      if (![Status.Starting, Status.Polling, Status.UserSign, Status.Cancelling].includes(state.status)) return state;
      return {
        ...state,
        status: Status.Failed,
        qr: undefined,
        error: action.error,
        errorMessage: action.errorMessage,
      };
    case ActionType.CancelLogin:
      // Without an orderRef there is no order to cancel at the backend; the authenticate request is aborted.
      if (state.status === Status.Starting) return { status: Status.Cancelled };
      if (!isCollecting(state.status)) return state;
      return { ...state, status: Status.Cancelling, qr: undefined };
    case ActionType.LoginCancelled:
      if (state.status !== Status.Cancelling) return state;
      return { ...state, status: Status.Cancelled };
    case ActionType.Reset:
      return { status: Status.None };
  }
}
