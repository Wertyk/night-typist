/** A uniform error shape for the application layer's use cases. */
export type Failure = {
  readonly code: string;
  readonly message: string;
};

export type Result<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Failure };

export function failure<T = never>(code: string, message: string): Result<T> {
  return { ok: false, error: { code, message } };
}

export function success<T>(value: T): Result<T> {
  return { ok: true, value };
}
