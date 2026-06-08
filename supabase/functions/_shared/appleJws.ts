// deno-lint-ignore-file no-explicit-any
import {
  SignedDataVerifier,
  Environment,
} from "npm:@apple/app-store-server-library@1.4.0";
import { Buffer } from "node:buffer";

/**
 * Apple JWS verification — shared by validate-iap-receipt and apple-iap-webhook.
 *
 * SECURITY: This replaces the previous "base64-decode the payload and trust it"
 * approach, which let anyone forge a receipt granting Hobio Pro. The official
 * `@apple/app-store-server-library` `SignedDataVerifier`:
 *   1. Verifies the JWS ES256 signature against the certificate in its `x5c`
 *      header.
 *   2. Validates that the certificate chains up to a PINNED Apple root CA
 *      (embedded below) — this is what prevents an attacker from signing a
 *      forged receipt with their own self-issued certificate.
 *   3. Asserts the decoded `bundleId` equals `com.hobio.app`, and (for
 *      production) the `appAppleId`.
 *
 * Apple Root CA - G3 (the anchor for App Store Server JWS). Verified out-of-band:
 *   subject/issuer = "Apple Root CA - G3, Apple Inc."
 *   SHA-256 fingerprint =
 *     63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79
 * (matches Apple's published value at apple.com/certificateauthority).
 */
const APPLE_ROOT_CA_G3_B64 =
  "MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==";

const APPLE_ROOT_CERTS = [Buffer.from(APPLE_ROOT_CA_G3_B64, "base64")];

export const HOBIO_BUNDLE_ID = "com.hobio.app";

// Numeric App Store ID of the app. Required by the library to build a
// PRODUCTION verifier; optional for SANDBOX (TestFlight). Set as a secret once
// the app has an App Store ID. Until then, only sandbox verification runs.
const APP_APPLE_ID = (() => {
  const v = Deno.env.get("APPLE_APP_APPLE_ID");
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
})();

// Online checks make OCSP calls to Apple to test cert revocation. We disable
// them: the anti-forgery guarantee (signature + chain to the pinned root) holds
// regardless, and this avoids a hard dependency on Apple's OCSP availability /
// extra latency. Revocation of an Apple intermediate is vanishingly rare.
const ENABLE_ONLINE_CHECKS = false;

function makeVerifier(env: Environment): SignedDataVerifier {
  return new SignedDataVerifier(
    APPLE_ROOT_CERTS,
    ENABLE_ONLINE_CHECKS,
    env,
    HOBIO_BUNDLE_ID,
    APP_APPLE_ID,
  );
}

// Lazily build verifiers. Production is only attempted if APP_APPLE_ID is set
// (the library requires it for prod). TestFlight receipts verify against sandbox.
let _verifiers: SignedDataVerifier[] | null = null;
function verifiers(): SignedDataVerifier[] {
  if (_verifiers) return _verifiers;
  const list: SignedDataVerifier[] = [];
  if (APP_APPLE_ID !== undefined) {
    try {
      list.push(makeVerifier(Environment.PRODUCTION));
    } catch {
      /* prod verifier unavailable without a valid appAppleId — skip */
    }
  }
  list.push(makeVerifier(Environment.SANDBOX));
  _verifiers = list;
  return list;
}

/** Verify + decode a signed transaction JWS. Throws if no environment accepts it. */
export async function verifyTransaction(jws: string): Promise<any> {
  let lastErr: unknown;
  for (const v of verifiers()) {
    try {
      return await v.verifyAndDecodeTransaction(jws);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("transaction_verification_failed");
}

/** Verify + decode a signed renewal-info JWS. */
export async function verifyRenewalInfo(jws: string): Promise<any> {
  let lastErr: unknown;
  for (const v of verifiers()) {
    try {
      return await v.verifyAndDecodeRenewalInfo(jws);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("renewal_verification_failed");
}

/** Verify + decode an App Store Server Notification (signedPayload). */
export async function verifyNotification(signedPayload: string): Promise<any> {
  let lastErr: unknown;
  for (const v of verifiers()) {
    try {
      return await v.verifyAndDecodeNotification(signedPayload);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("notification_verification_failed");
}
