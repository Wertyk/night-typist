export class Outage extends Error {
  readonly retryAfterMs: number;
  constructor(message: string, retryAfterMs = 0) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}
/** A write may have succeeded. Confirm it before doing anything else. */
export class Ambiguous extends Outage {
  override readonly name = "Ambiguous";
}
export class Misconfiguration extends Error {}
export class Unexpected extends Error {}
export class HttpFailure extends Unexpected {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function outagePause(run: number, error: Outage) {
  return Math.min(300000, Math.max(5000 * 2 ** run, error.retryAfterMs));
}
function limited(headers: Headers) {
  const after = headers.get("retry-after");
  if (after !== null)
    return Number.isFinite(Number(after))
      ? Number(after) * 1000
      : Date.parse(after) - Date.now() || 0;
  const reset = headers.get("x-ratelimit-reset");
  const left = headers.get("x-ratelimit-remaining");
  if (left === "0" || (!left && reset)) return Math.max(0, Number(reset) * 1000 - Date.now()) || 0;
  return null;
}
function responseFailure(
  service: string,
  { status, headers }: Response,
  ConnectionError: typeof Outage,
) {
  const message = `${service}: HTTP ${status}`;
  const retry = limited(headers);
  if (status >= 500 || status === 408) return new ConnectionError(message, retry ?? 0);
  if (status === 429 || (status === 403 && retry !== null)) return new Outage(message, retry ?? 0);
  if ([401, 403, 404].includes(status))
    return new Misconfiguration(`${message}. Check the project, credentials and permissions.`);
  return new HttpFailure(message, status);
}
export async function requestJson(
  service: string,
  url: string,
  init: RequestInit = {},
  allowMissing = false,
): Promise<unknown> {
  const write = init.method === "POST" || init.method === "PUT";
  const ConnectionError = write ? Ambiguous : Outage;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000), ...init });
    if (response.ok) return await response.json();
    await response.body?.cancel();
    if (response.status === 404 && allowMissing) return null;
    throw responseFailure(service, response, ConnectionError);
  } catch (error) {
    if (
      error instanceof TypeError ||
      (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name))
    )
      throw new ConnectionError(`${service}: connection failed or timed out`);
    if (error instanceof SyntaxError) {
      const Invalid = write ? Ambiguous : Unexpected;
      throw new Invalid(`${service}: invalid JSON`);
    }
    throw error;
  }
}
const gitOutages = [
  /failed to connect|couldn't connect|could not resolve|connection|timed? out|timeout|network/i,
  /remote end hung up|early eof|unexpected disconnect|unable to access/i,
  /(?:error:|http) (?:5\d\d|429)|curl \d+/i,
];
export function gitFailure(op: string, code: number, stderr: string) {
  const message = `git ${op} failed (${code})`;
  if (
    /authentication failed|permission denied|repository not found|could not read username|error: 40[13]|remote branch .* not found/i.test(
      stderr,
    )
  )
    return new Misconfiguration(`${message}. Check repository, branch and access rights.`);
  if (["clone", "fetch", "push"].includes(op) && gitOutages.some((pattern) => pattern.test(stderr)))
    return new Outage(message);
  return new Unexpected(message);
}
