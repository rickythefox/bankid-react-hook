export enum Status {
  None = "None",
  Starting = "Starting",
  /** @deprecated No longer set: after authenticate the status goes straight to Polling. */
  Started = "Started",
  /** @deprecated No longer set: a continued login goes straight to Polling. */
  Continuing = "Continuing",
  Polling = "Polling",
  UserSign = "UserSign",
  Complete = "Complete",
  Failed = "Failed",
  Cancelling = "Cancelling",
  Cancelled = "Cancelled",
}
