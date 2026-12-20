import type {
  Batch,
  BatchState,
  Certificate,
  Decision,
  GateResult,
  Issue,
  Survey,
  SurveyFunction,
} from "@night-typist/domain";
import type { TokenSpend, TokenUsage } from "./tokens.ts";

/**
 * Ports named after what the crew needs, never after a vendor. The adapters in the next brief
 * implement these against Omega, Git and SonarQube; here they are only interfaces and fakes.
 */

export type Shift = {
  readonly id: string;
  readonly startedAt: string;
  readonly baseSha?: string;
  /** Older shifts did not retain the opening survey. */
  readonly survey?: { readonly before: number; readonly total: number };
  readonly planned: number;
  readonly parked: number;
};

export type AttemptRef = { readonly batchId: string; readonly attempt: number };

export type Annotation =
  | { readonly kind: "annotated"; readonly worktree: Worktree }
  | { readonly kind: "rejected" }
  | { readonly kind: "unavailable"; readonly nextRun: number; readonly retryAfterMs?: number };

export type Publication = {
  readonly pullRequest: PullRequest;
  readonly branch: Branch;
};

type MergeEvidence = {
  readonly tree?: "certified" | "moved" | "unverified";
  readonly parent?: string;
  readonly verification?: Certificate | "witness_error";
};
export type MergeResult = MergeEvidence & {
  readonly receipt: string | null;
  readonly decision: Decision;
};

type Explanations = {
  readonly omissions?: Readonly<Record<string, string>>;
  readonly anyReasons?: Readonly<Record<string, string>>;
};
export type AttemptRecord = Explanations &
  TokenSpend & {
    readonly number: number;
    readonly baseSha: string;
    readonly headSha: string | null;
    readonly certificate: Certificate | null;
    readonly reason: string | null;
    // An absent receipt means this step has not finished for this attempt.
    readonly annotation?: Annotation;
    readonly publication?: Publication;
    /** Null when the forge reported a terminal PR instead of waiting for a gate. */
    readonly gate?: GateResult | null;
    readonly decision?: Decision;
    readonly merge?: MergeResult;
    readonly parkReason?: string;
  };

export type StoredBatch = {
  readonly batchId: string;
  readonly file: string;
  readonly functions: readonly SurveyFunction[];
  readonly state: BatchState;
  /** Only the first unexpected crew park is eligible for a last turn. */
  readonly retryFrom?: BatchState;
  readonly attempts: readonly AttemptRecord[];
  /** Certified work awaiting a visible gate, not a spent attempt. */
  readonly pendingGate?: AttemptRecord;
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

export type CommitResult = Explanations &
  TokenSpend & {
    readonly headSha: string;
    readonly changed: boolean;
  };

export interface Workbench {
  /** Null means an absent or broken Git object, never a transport failure. */
  mergeTree(
    head: string,
    merge: string,
  ): Promise<{ same: true } | { same: false; parent: string; worktree: Worktree } | null>;
  /** A committed worktree must be recoverable even before the next batch save. */
  findAttempt(
    ref: AttemptRef,
  ): Promise<{ readonly worktree: Worktree; readonly commit: CommitResult | null } | null>;
  create(baseSha: string, batch: Batch, attempt: number): Promise<Worktree>;
  commit(
    worktree: Worktree,
    file: string,
    tokensUsed: number,
    omissions?: Explanations["omissions"],
    usage?: TokenUsage,
    anyReasons?: Explanations["anyReasons"],
  ): Promise<CommitResult>;
  cleanup(worktree: Worktree): Promise<void>;
}

export type TypistResult = TokenSpend &
  (
    | (Explanations & {
        readonly kind: "complete" | "incomplete";
        readonly message: string;
      })
    | { readonly kind: "unavailable"; readonly retryAfterMs?: number }
  );

export interface CodeTypist {
  run(brief: string, worktree: Worktree, file?: string): Promise<TypistResult>;
  stop(worktree: Worktree): Promise<void>;
}

export interface WitnessBench {
  certify(worktree: Worktree, file: string, headSha: string): Promise<Certificate>;
}

export type Branch = {
  readonly name: string;
  readonly headSha: string;
};

export type PullDescription = { title: string; body: string };
export type PullRequest = MergeEvidence & {
  readonly description?: PullDescription;
  readonly url: string;
  readonly number: number;
  readonly state: "open" | "closed" | "merged";
  /** The forge returns these on a crew merge, including after a lost response. */
  readonly mergeReceipt?: string;
  readonly mergedBy?: "crew" | "human";
  readonly baseSha: string;
  readonly headSha: string;
};

export type BaseMoved = { readonly state: "base_moved"; readonly baseSha: string };

export interface Forge {
  findBranch(branchName: string): Promise<Branch | null>;
  push(branchName: string, headSha: string): Promise<Branch>;
  /** A pending POST/PUT needs more than a single negative observation. */
  findPullRequest(branchName: string, pending?: "open" | PullRequest): Promise<PullRequest | null>;
  openPullRequest(
    branchName: string,
    baseSha: string,
    headSha: string,
    description: PullDescription,
  ): Promise<PullRequest>;
  updatePullRequest?(pr: PullRequest, description: PullDescription): Promise<void>;
  setPullRequestState(pr: PullRequest, state: "open" | "closed"): Promise<PullRequest>;
  /** Pin the head. Some forges cannot also pin the base; verify the resulting tree. */
  merge(pullRequest: PullRequest, headSha: string, baseSha: string): Promise<string | BaseMoved>;
  headOfBaseBranch(): Promise<string>;
}

export type GateCheck = {
  readonly status: GateResult["status"] | "blind";
  readonly feedback?: readonly string[];
  readonly issues: readonly Issue[];
};

export interface QualityGate {
  baselineIssues(file: string): Promise<readonly Issue[]>;
  gate(pullRequest: PullRequest, headSha: string, timeoutMs: number): Promise<GateCheck>;
}

export type LedgerEntry = {
  readonly key: string;
  readonly intent: boolean;
  /** Null until the outcome is recorded. */
  readonly receipt: unknown;
};

export interface EffectLedger {
  lookup(key: string): Promise<LedgerEntry | null>;
  recordIntent(key: string): Promise<void>;
  /** Release an unfulfilled intent after the outside lookup confirmed absence. */
  releaseIntent(key: string): Promise<void>;
  recordOutcome(key: string, receipt: unknown): Promise<void>;
  /** Enrich only the matching, already recorded merge; never replace an effect. */
  recordMergeEvidence(key: string, confirmed: PullRequest): Promise<void>;
}

/** Scoped to one shift. The initial plan and all its batches are one atomic write. */
export interface BatchStore {
  loadPlan(shiftId: string): Promise<Shift | null>;
  savePlan(shift: Shift, batches: readonly StoredBatch[]): Promise<void>;
  load(batchId: string): Promise<StoredBatch | null>;
  save(batch: StoredBatch): Promise<void>;
  list(): Promise<readonly StoredBatch[]>;
}

export type JournalEvent = {
  readonly at?: string;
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
