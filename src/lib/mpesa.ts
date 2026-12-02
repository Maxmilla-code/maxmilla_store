import "server-only";

import { readResultCode, type ResultOutcome } from "@/lib/order-model";

// Safaricom Daraja: OAuth, STK Push (M-Pesa Express) and STK Push Query. Server
// only. The credentials come from the environment (.env.local and the host's
// settings), are never prefixed NEXT_PUBLIC_, and are never logged or returned.
//
// Nothing here decides whether an order is paid. It sends requests and reports
// what Daraja answered; src/lib/orders.ts decides what that means.

const BASE_URLS = {
  sandbox: "https://sandbox.safaricom.co.ke",
  production: "https://api.safaricom.co.ke",
} as const;

const REQUEST_TIMEOUT_MS = 15_000;

export type MpesaConfig = {
  env: keyof typeof BASE_URLS;
  baseUrl: string;
  consumerKey: string;
  consumerSecret: string;
  shortcode: string;
  passkey: string;
  /** Public HTTPS origin Safaricom can reach, without a trailing slash. */
  callbackBaseUrl: string;
  callbackSecret: string;
};

export type ConfigResult =
  | { ok: true; config: MpesaConfig }
  | { ok: false; problems: string[] };

/**
 * Reads and checks the seven MPESA_* variables. Read on use, not at import, so
 * builds and unrelated pages never need them. `problems` names variables only,
 * never their values.
 */
export function getMpesaConfig(): ConfigResult {
  const env = process.env;
  const problems: string[] = [];

  const required = (name: string) => {
    const value = env[name]?.trim();
    if (!value) problems.push(`${name} is not set`);
    return value ?? "";
  };

  const mode = required("MPESA_ENV");
  const consumerKey = required("MPESA_CONSUMER_KEY");
  const consumerSecret = required("MPESA_CONSUMER_SECRET");
  const shortcode = required("MPESA_SHORTCODE");
  const passkey = required("MPESA_PASSKEY");
  const callbackBase = required("MPESA_CALLBACK_BASE_URL");
  const callbackSecret = required("MPESA_CALLBACK_SECRET");

  if (mode && mode !== "sandbox" && mode !== "production") {
    problems.push("MPESA_ENV must be sandbox or production");
  }
  if (shortcode && !/^\d{5,8}$/.test(shortcode)) {
    problems.push("MPESA_SHORTCODE must be 5 to 8 digits");
  }
  if (callbackSecret && !/^[A-Za-z0-9_-]{16,128}$/.test(callbackSecret)) {
    problems.push(
      "MPESA_CALLBACK_SECRET must be 16 to 128 letters, digits, - or _",
    );
  }

  let callbackBaseUrl = "";
  if (callbackBase) {
    try {
      const url = new URL(callbackBase);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (url.protocol !== "https:" || local) {
        problems.push(
          "MPESA_CALLBACK_BASE_URL must be a public https URL (Safaricom cannot reach localhost; use a tunnel)",
        );
      } else {
        callbackBaseUrl = url.origin + url.pathname.replace(/\/+$/, "");
      }
    } catch {
      problems.push("MPESA_CALLBACK_BASE_URL is not a valid URL");
    }
  }

  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    config: {
      env: mode as MpesaConfig["env"],
      baseUrl: BASE_URLS[mode as MpesaConfig["env"]],
      consumerKey,
      consumerSecret,
      shortcode,
      passkey,
      callbackBaseUrl,
      callbackSecret,
    },
  };
}

// ----------------------------------------------------------------- helpers --

/** yyyyMMddHHmmss in East Africa Time (UTC+3), the clock Daraja expects. */
export function darajaTimestamp(now: Date = new Date()): string {
  const eat = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return (
    pad(eat.getUTCFullYear(), 4) +
    pad(eat.getUTCMonth() + 1) +
    pad(eat.getUTCDate()) +
    pad(eat.getUTCHours()) +
    pad(eat.getUTCMinutes()) +
    pad(eat.getUTCSeconds())
  );
}

/** base64(shortcode + passkey + timestamp), as Daraja defines it. */
export const stkPassword = (
  config: Pick<MpesaConfig, "shortcode" | "passkey">,
  timestamp: string,
) =>
  Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString(
    "base64",
  );

/** Where Safaricom posts results. The secret is part of the path. */
export const callbackUrl = (
  config: Pick<MpesaConfig, "callbackBaseUrl" | "callbackSecret">,
) =>
  `${config.callbackBaseUrl}/api/mpesa/callback/${encodeURIComponent(config.callbackSecret)}`;

// Never log what was sent (it holds the password and the access token) or the
// phone number. Log only safe Daraja response fields so failures are visible.
function safeDarajaSummary(status: number, json: unknown): Record<string, unknown> {
  const data = (json && typeof json === "object" ? json : {}) as Record<
    string,
    unknown
  >;
  const pick = (key: string) =>
    typeof data[key] === "string" || typeof data[key] === "number"
      ? String(data[key]).slice(0, 200)
      : undefined;

  return {
    status,
    requestId: pick("requestId"),
    ResponseCode: pick("ResponseCode"),
    ResponseDescription: pick("ResponseDescription"),
    CustomerMessage: pick("CustomerMessage"),
    ResultCode: pick("ResultCode"),
    ResultDesc: pick("ResultDesc"),
    errorCode: pick("errorCode"),
    errorMessage: pick("errorMessage"),
  };
}

function logFailure(context: string, detail: Record<string, unknown> | string) {
  console.error(`M-Pesa ${context} failed:`, detail);
}

/** Turns a rejected STK Push response into a clear, safe message for the UI. */
function describeStkRejection(status: number, json: unknown): string {
  const data = (json && typeof json === "object" ? json : {}) as Record<
    string,
    unknown
  >;
  const raw = [data.errorMessage, data.ResponseDescription]
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .join(" ")
    .toLowerCase();

  if (
    raw.includes("wrong credentials") ||
    raw.includes("invalid access token") ||
    raw.includes("security credential")
  ) {
    return "M-Pesa rejected the payment request due to a store configuration error. Please try again later.";
  }
  if (raw.includes("already in process") || raw.includes("lock subscriber")) {
    return "Another M-Pesa request is already open on this phone. Finish or cancel it, then try again.";
  }
  if (raw.includes("callbackurl")) {
    return "M-Pesa rejected the payment callback configuration. Please try again later.";
  }
  if (raw.includes("phonenumber") || raw.includes("partya")) {
    return "M-Pesa could not reach this phone number. Check the number and try again.";
  }
  if (status >= 500) {
    return "M-Pesa is temporarily unavailable right now. Please try again in a moment.";
  }
  return "We could not reach M-Pesa to send the payment request. Please try again.";
}

async function postJson(
  url: string,
  token: string,
  body: unknown,
): Promise<{ status: number; json: unknown }> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    // Not JSON; the status code alone is reported.
  }
  return { status: response.status, json };
}

// ------------------------------------------------------------------- token --

let cachedToken: { value: string; expiresAt: number } | null = null;

/** An OAuth access token, reused until shortly before it expires. */
export async function getAccessToken(config: MpesaConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }

  const basic = Buffer.from(
    `${config.consumerKey}:${config.consumerSecret}`,
  ).toString("base64");

  const response = await fetch(
    `${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: { Authorization: `Basic ${basic}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      // Non-JSON OAuth error body.
    }
    logFailure("OAuth", safeDarajaSummary(response.status, json));
    throw new Error(`OAuth request returned ${response.status}`);
  }

  const data = (await response.json()) as {
    access_token?: unknown;
    expires_in?: unknown;
  };
  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new Error("OAuth response had no access token");
  }
  const seconds = Number(data.expires_in);
  const lifetime = Number.isFinite(seconds) && seconds > 120 ? seconds : 3000;

  // Refresh a minute early.
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + (lifetime - 60) * 1000,
  };
  return cachedToken.value;
}

// ---------------------------------------------------------------- STK Push --

export type StkPushResult =
  | { ok: true; merchantRequestId: string; checkoutRequestId: string }
  /** Daraja clearly rejected the request; safe to mark the payment failed. */
  | { ok: false; reason: "rejected"; message: string }
  /**
   * Transport/timeout: the push may still have been accepted. Do not mark the
   * payment failed or invent a CheckoutRequestID — leave it initiated.
   */
  | { ok: false; reason: "uncertain"; message: string };

/**
 * Asks Safaricom to show the PIN prompt. `ok` only means the request was
 * accepted; the customer has not paid yet.
 */
export async function stkPush(
  config: MpesaConfig,
  input: {
    amountKes: number;
    /** 2547XXXXXXXX */
    phone: string;
    /** Shown on the customer's statement; 12 characters at most. */
    accountReference: string;
  },
): Promise<StkPushResult> {
  try {
    const token = await getAccessToken(config);
    const timestamp = darajaTimestamp();

    const { status, json } = await postJson(
      `${config.baseUrl}/mpesa/stkpush/v1/processrequest`,
      token,
      {
        BusinessShortCode: config.shortcode,
        Password: stkPassword(config, timestamp),
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: input.amountKes,
        PartyA: input.phone,
        PartyB: config.shortcode,
        PhoneNumber: input.phone,
        CallBackURL: callbackUrl(config),
        AccountReference: input.accountReference.slice(0, 12),
        TransactionDesc: "Maxmilla",
      },
    );

    const data = (json ?? {}) as Record<string, unknown>;
    if (
      status === 200 &&
      data.ResponseCode === "0" &&
      typeof data.CheckoutRequestID === "string" &&
      typeof data.MerchantRequestID === "string"
    ) {
      return {
        ok: true,
        merchantRequestId: data.MerchantRequestID,
        checkoutRequestId: data.CheckoutRequestID,
      };
    }

    // Log the sanitized Daraja response so failures are visible server-side
    // without ever logging keys, passkeys, tokens or phone numbers.
    logFailure("STK Push", safeDarajaSummary(status, json));
    return {
      ok: false,
      reason: "rejected",
      message: describeStkRejection(status, json),
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    logFailure("STK Push", {
      error: name,
      message: error instanceof Error ? error.message.slice(0, 200) : "unknown",
    });
    if (name === "TimeoutError" || name === "AbortError") {
      return {
        ok: false,
        reason: "uncertain",
        message:
          "M-Pesa took too long to respond. Wait for the prompt on your phone, or try again in a few minutes.",
      };
    }
    return {
      ok: false,
      reason: "uncertain",
      message:
        "We could not reach M-Pesa to send the payment request. Please try again shortly.",
    };
  }
}

// --------------------------------------------------------------- STK Query --

export type StkQueryResult =
  | { state: "answered"; outcome: ResultOutcome; resultCode: number; resultDesc: string }
  | { state: "pending" }
  | { state: "unavailable" };

/**
 * Asks Daraja how a push ended, server to server. This is how a success
 * callback is confirmed, and how a payment whose callback never came is settled.
 */
export async function stkQuery(
  config: MpesaConfig,
  checkoutRequestId: string,
): Promise<StkQueryResult> {
  try {
    const token = await getAccessToken(config);
    const timestamp = darajaTimestamp();

    const { status, json } = await postJson(
      `${config.baseUrl}/mpesa/stkpushquery/v1/query`,
      token,
      {
        BusinessShortCode: config.shortcode,
        Password: stkPassword(config, timestamp),
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId,
      },
    );

    const data = (json ?? {}) as Record<string, unknown>;

    // A finished push carries a ResultCode (as a string).
    const raw = data.ResultCode;
    const code =
      typeof raw === "string" && /^\d{1,6}$/.test(raw)
        ? Number(raw)
        : typeof raw === "number" && Number.isInteger(raw)
          ? raw
          : null;
    if (status === 200 && code !== null) {
      const reading = readResultCode(code);
      return {
        state: "answered",
        outcome: reading.outcome,
        resultCode: code,
        resultDesc:
          typeof data.ResultDesc === "string"
            ? data.ResultDesc.slice(0, 300)
            : "",
      };
    }

    // While the customer is still deciding Daraja answers with an error body.
    const message = String(data.errorMessage ?? "").toLowerCase();
    if (message.includes("being processed")) return { state: "pending" };

    logFailure("STK Query", safeDarajaSummary(status, json));
    return { state: "unavailable" };
  } catch (error) {
    logFailure("STK Query", {
      error: error instanceof Error ? error.name : "unknown",
      message: error instanceof Error ? error.message.slice(0, 200) : "unknown",
    });
    return { state: "unavailable" };
  }
}
