/** Actions outside the repository that must happen at most once per batch and commit. */
export type EffectAction = "push" | "open_pr" | "close_pr" | "reopen_pr" | "merge";

export type EffectKeyInput = {
  readonly batchId: string;
  readonly sha: string;
  readonly action: EffectAction;
};

export type EffectKeyErrorCode = "empty_batch_id" | "invalid_batch_id" | "invalid_sha";

export type EffectKeyError = {
  readonly code: EffectKeyErrorCode;
  readonly message: string;
};

export type EffectKeyResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: EffectKeyError };

const SHA_PATTERN = /^[0-9a-f]{40}$/;
const SHORT_SHA_LENGTH = 12;

function fail(code: EffectKeyErrorCode, message: string): EffectKeyResult {
  return { ok: false, error: { code, message } };
}

/**
 * Idempotency key for an external action, so a retried night shift cannot push a
 * second time, open a second pull request, or merge twice.
 */
export function effectKey(input: EffectKeyInput): EffectKeyResult {
  const { batchId, sha, action } = input;

  if (batchId.length === 0) {
    return fail("empty_batch_id", "batch id must not be empty");
  }

  if (/[\s@]/.test(batchId)) {
    return fail("invalid_batch_id", 'batch id must not contain whitespace or "@"');
  }

  if (!SHA_PATTERN.test(sha)) {
    return fail("invalid_sha", "sha must be 40 lowercase hexadecimal characters");
  }

  return { ok: true, value: `nt/${batchId}@${sha.slice(0, SHORT_SHA_LENGTH)}/${action}` };
}
