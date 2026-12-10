/**
 * Features built ahead of the backend on SAMPLE data (taglines, place reviews, deal performance,
 * inventory history, event delete / via-deal sales, notification preferences, change password).
 *
 * They're hidden on integrated pages so merchants never see made-up figures. The code stays in place:
 * when a feature's endpoint ships (see docs/backend-endpoints-needed.md), wire its hook to the API and
 * drop the `SHOW_SAMPLE_FEATURES &&` guard around it. Set this to true to preview them all locally.
 */
export const SHOW_SAMPLE_FEATURES = false;

/**
 * One-time code before saving a new bank account, so nobody else can add an account to a merchant's
 * wallet. Built against routes the backend still has to add (see docs/backend-endpoints-needed.md):
 *   POST /bank-accounts/otp            emails the code
 *   POST /bank-accounts { …, otpCode } saves the account only with a valid code
 * Off until they ship: a code the server doesn't check would only look like protection.
 * Turn on with NEXT_PUBLIC_BANK_ACCOUNT_OTP=true (or flip the default here).
 */
export const BANK_ACCOUNT_OTP_ENABLED = process.env.NEXT_PUBLIC_BANK_ACCOUNT_OTP === "true";
