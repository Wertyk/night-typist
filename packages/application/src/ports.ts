import type {
  Batch,
  BatchState,
  Certificate,
  Decision,
  Issue,
  Survey,
  SurveyFunction,
} from "@night-typist/domain";

/**
 * Ports named after what the crew needs, never after a vendor. The adapters in the next brief
 * implement these against Omega, Git and SonarQube; here they are only interfaces and fakes.
 */

export type Shift = {
  readonly id: string;
  readonly startedAt: string;
};

export type AttemptRecord = {
  readonly number: number;
  readonly baseSha: string;
  readonly headSha: string | null;
  readonly certificate: Certificate | null;
  readonly reason: string | null;
};

export type StoredBatch = {
  readonly batchId: string;
  readonly file: string;
  readonly functions: readonly SurveyFunction[];
  readonly state: BatchState;
  readonly attempts: readonly AttemptRecord[];
  readonly pullRequest: PullRequest | null;
  readonly decision: Decision | null;
  readonly note: string | null;
};

export interface Surveyor {
  survey(): Promise<Survey>;
}

export type Worktree = {
  readonly path: string;
};

export type CommitResult = {
  readonly headSha: string;
  readonly changed: boolean;
};

export interface Workbench {
  create(baseSha: string, batch: Batch): Promise<Worktree>;
  commit(worktree: Worktree, file: string): Promise<CommitResult>;
  diffSummary(worktree: Worktree, file: string): Promise<string>;
  cleanup(worktree: Worktree): Promise<void>;
}

export type TypistResult =
  | { readonly kind: "complete"; readonly message: string }
  | { readonly kind: "incomplete"; readonly message: string };

export interface CodeTypist {
  run(brief: string, worktree: Worktree): Promise<TypistResult>;
  stop(worktree: Worktree): Promise<void>;
}

export interface WitnessBench {
  certify(worktree: Worktree, file: string, headSha: string): Promise<Certificate>;
}

export type Branch = {
  readonly name: string;
  readonly headSha: string;
};

export type PullRequest = {
  readonly url: string;
  readonly number: number;
  readonly state: "open" | "closed" | "merged";
  readonly baseSha: string;
  readonly headSha: string;
};

export interface Forge {
  findBranch(branchName: string): Promise<Branch | null>;
  push(branchName: string, headSha: string): Promise<Branch>;
  findPullRequest(branchName: string): Promise<PullRequest | null>;
  openPullRequest(branchName: string, baseSha: string, headSha: string): Promise<PullRequest>;
  merge(pullRequest: PullRequest, headSha: string): Promise<string>;
  headOfBaseBranch(): Promise<string>;
}

export type GateCheck = {
  readonly status: "passed" | "failed" | "timeout";
  readonly issues: readonly Issue[];
};

export interface QualityGate {
  baselineIssues(file: string): Promise<readonly Issue[]>;
  gate(pullRequest: PullRequest, headSha: string, timeoutMs: number): Promise<GateCheck>;
}

export type LedgerEntry = {
  readonly key: string;
  readonly intent: boolean;
  readonly receipt: unknown | null;
};

export interface EffectLedger {
  lookup(key: string): Promise<LedgerEntry | null>;
  recordIntent(key: string): Promise<void>;
  recordOutcome(key: string, receipt: unknown): Promise<void>;
}

export interface BatchStore {
  load(batchId: string): Promise<StoredBatch | null>;
  save(batch: StoredBatch): Promise<void>;
  list(): Promise<readonly StoredBatch[]>;
}

export type JournalEvent = {
  readonly type: string;
  readonly batch: string | null;
  readonly attempt: number | null;
  readonly step: string;
  readonly outcome: string;
  readonly evidence: Readonly<Record<string, string>>;
};

export interface Journal {
  append(event: JournalEvent): Promise<void>;
  list(): Promise<readonly JournalEvent[]>;
}

export interface Clock {
  now(): string;
}

export interface Hasher {
  hash(text: string): string;
}
