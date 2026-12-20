import { createHash } from "node:crypto";
import type { Batch, Certificate, Issue, Survey } from "@night-typist/domain";
import type {
  AttemptRecord,
  AttemptRef,
  BatchStore,
  Branch,
  Clock,
  CodeTypist,
  CommitResult,
  EffectLedger,
  Forge,
  GateCheck,
  Hasher,
  Journal,
  JournalEvent,
  LedgerEntry,
  PullRequest,
  QualityGate,
  Shift,
  StoredBatch,
  Surveyor,
  TokenUsage,
  TypistResult,
  WitnessBench,
  Workbench,
  Worktree,
} from "../../src/index.ts";

export const SHA = (n: number): string => n.toString(16).padStart(12, "0") + "0".repeat(28);

export function makeCertificate(verdict: Certificate["verdict"], headSha: string): Certificate {
  return {
    schemaVersion: 1,
    verdict,
    file: "lib/thing.py",
    headSha,
    baseSha: SHA(0),
    astSha256: "a".repeat(64),
    fileSha256: "b".repeat(64),
    minPython: "3.7",
    anyCount: 0,
    tools: {},
    reasons:
      verdict === "certified"
        ? []
        : verdict === "rejected"
          ? [{ code: "logic_changed", message: "Undo logic change", line: 4, function: "f" }]
          : [{ code: "needs_human", message: "Ambiguous change", line: null, function: null }],
    functions: [{ qualname: "f", line: 4, annotated: true, witnessed: verdict === "certified" }],
    checks: [
      "scope",
      "syntax",
      "same_program",
      "comments",
      "tests",
      "mypy",
      "runtime_evidence",
    ].map((name) => ({ name, status: "passed" })),
  };
}

export class FakeSurveyor implements Surveyor {
  private readonly value: Survey;

  constructor(value: Survey) {
    this.value = value;
  }

  async survey(): Promise<Survey> {
    return this.value;
  }
}

export class FakeWorkbench implements Workbench {
  async mergeTree(): ReturnType<Workbench["mergeTree"]> {
    return { same: true } as const;
  }
  readonly commits: { worktree: string; file: string }[] = [];
  cleaned: string[] = [];
  changed = true;
  readonly created: string[] = [];
  readonly active = new Map<string, Worktree>();
  readonly committed = new Map<string, CommitResult>();
  readonly bases = new Map<string, string>();

  async findAttempt({ batchId, attempt }: AttemptRef) {
    const worktree = this.active.get(`${batchId}/${attempt}`);
    return worktree ? { worktree, commit: this.committed.get(worktree.path) ?? null } : null;
  }
  async create(baseSha: string, batch: Batch, attempt: number): Promise<Worktree> {
    const path = `/wt/${batch.batchId}/${this.created.length + 1}`;
    this.created.push(path);
    this.bases.set(path, baseSha);
    this.active.set(`${batch.batchId}/${attempt}`, { path });
    return { path };
  }
  async commit(
    worktree: Worktree,
    file: string,
    tokensUsed: number,
    _omissions?: CommitResult["omissions"],
    usage?: TokenUsage,
  ): Promise<CommitResult> {
    this.commits.push({ worktree: worktree.path, file });
    const commit = {
      headSha: SHA(this.commits.length),
      changed: this.changed,
      tokensUsed,
      ...(usage ? { usage } : {}),
    };
    if (commit.changed) this.committed.set(worktree.path, commit);
    return commit;
  }
  async cleanup(worktree: Worktree): Promise<void> {
    this.cleaned.push(worktree.path);
    for (const [key, active] of this.active) {
      if (active.path === worktree.path) this.active.delete(key);
    }
  }
}

export class FakeTypist implements CodeTypist {
  result: TypistResult = { kind: "complete", message: "done", tokensUsed: 15 };
  readonly runs: string[] = [];
  stopped: string[] = [];

  async run(_brief: string, worktree: Worktree): Promise<TypistResult> {
    this.runs.push(worktree.path);
    return this.result;
  }
  async stop(worktree: Worktree): Promise<void> {
    this.stopped.push(worktree.path);
  }
}

export class FakeWitness implements WitnessBench {
  verdict: Certificate["verdict"] = "certified";

  private readonly bases: ReadonlyMap<string, string>;

  constructor(bases: ReadonlyMap<string, string>) {
    this.bases = bases;
  }
  async certify(worktree: Worktree, file: string, headSha: string): Promise<Certificate> {
    const baseSha = this.bases.get(worktree.path);
    if (!baseSha) throw new Error("unknown worktree");
    return { ...makeCertificate(this.verdict, headSha), file, baseSha };
  }
}

export class FakeForge implements Forge {
  readonly branches = new Map<string, Branch>();
  readonly prs = new Map<string, PullRequest>();
  baseHead = SHA(0);
  private prCounter = 1;
  merged: string[] = [];

  async findBranch(branchName: string): Promise<Branch | null> {
    return this.branches.get(branchName) ?? null;
  }
  async push(branchName: string, headSha: string): Promise<Branch> {
    const branch: Branch = { name: branchName, headSha };
    this.branches.set(branchName, branch);
    const pr = this.prs.get(branchName);
    if (pr) this.prs.set(branchName, { ...pr, headSha });
    return branch;
  }
  async findPullRequest(branchName: string): Promise<PullRequest | null> {
    return this.prs.get(branchName) ?? null;
  }
  async openPullRequest(
    branchName: string,
    baseSha: string,
    headSha: string,
    _description: Parameters<Forge["openPullRequest"]>[3],
  ): Promise<PullRequest> {
    const pr: PullRequest = {
      url: `https://forge.example/pr/${this.prCounter}`,
      number: this.prCounter++,
      state: "open",
      baseSha,
      headSha,
    };
    this.prs.set(branchName, pr);
    return pr;
  }
  async setPullRequestState(pr: PullRequest, state: "open" | "closed"): Promise<PullRequest> {
    const updated = { ...pr, state };
    for (const [name, current] of this.prs) {
      if (pr.number === current.number) this.prs.set(name, updated);
    }
    return updated;
  }
  async merge(pullRequest: PullRequest, _headSha: string, baseSha: string) {
    if (this.baseHead !== baseSha) return { state: "base_moved", baseSha: this.baseHead } as const;
    const mergeReceipt = `merge-${pullRequest.number}`;
    const updated: PullRequest = {
      ...pullRequest,
      state: "merged",
      mergeReceipt,
      mergedBy: "crew",
    };
    this.baseHead = SHA(99);
    for (const [name, pr] of this.prs) {
      if (pr.number === pullRequest.number) this.prs.set(name, updated);
    }
    this.merged.push(pullRequest.url);
    return mergeReceipt;
  }
  async headOfBaseBranch(): Promise<string> {
    return this.baseHead;
  }
}

export class FakeQualityGate implements QualityGate {
  baseline: readonly Issue[] = [];
  check: GateCheck = { status: "passed", issues: [] };

  async baselineIssues(_file: string): Promise<readonly Issue[]> {
    return this.baseline;
  }
  async gate(_pullRequest: PullRequest, _headSha: string, _timeoutMs: number): Promise<GateCheck> {
    return this.check;
  }
}

export class FakeLedger implements EffectLedger {
  readonly entries = new Map<string, LedgerEntry>();
  calls: { op: "intent" | "outcome" | "lookup"; key: string }[] = [];

  async lookup(key: string): Promise<LedgerEntry | null> {
    this.calls.push({ op: "lookup", key });
    return this.entries.get(key) ?? null;
  }
  async releaseIntent(key: string): Promise<void> {
    if (this.entries.get(key)?.receipt === null) this.entries.delete(key);
  }
  async recordIntent(key: string): Promise<void> {
    this.calls.push({ op: "intent", key });
    this.entries.set(key, { key, intent: true, receipt: this.entries.get(key)?.receipt ?? null });
  }
  async recordMergeEvidence(key: string, confirmed: PullRequest) {
    const prior = this.entries.get(key)?.receipt as PullRequest | undefined;
    if (
      prior?.mergeReceipt &&
      prior.mergeReceipt === confirmed.mergeReceipt &&
      prior.headSha === confirmed.headSha &&
      (!prior.tree || prior.tree === "unverified")
    )
      this.entries.set(key, { key, intent: true, receipt: confirmed });
  }
  async recordOutcome(key: string, receipt: unknown): Promise<void> {
    this.calls.push({ op: "outcome", key });
    this.entries.set(key, { key, intent: true, receipt });
  }
}

export class FakeBatchStore implements BatchStore {
  readonly batches = new Map<string, StoredBatch>();
  private shift: Shift | null = null;

  async loadPlan(shiftId: string): Promise<Shift | null> {
    return this.shift?.id === shiftId ? this.shift : null;
  }
  async savePlan(shift: Shift, batches: readonly StoredBatch[]): Promise<void> {
    this.shift = shift;
    for (const batch of batches) this.seed(batch);
  }

  async load(batchId: string): Promise<StoredBatch | null> {
    return this.batches.get(batchId) ?? null;
  }
  async save(batch: StoredBatch): Promise<void> {
    this.batches.set(batch.batchId, batch);
  }
  async list(): Promise<readonly StoredBatch[]> {
    return [...this.batches.values()];
  }
  seed(batch: StoredBatch): void {
    this.batches.set(batch.batchId, batch);
  }
}

export class FakeJournal implements Journal {
  readonly events: JournalEvent[] = [];

  async append(event: JournalEvent): Promise<void> {
    this.events.push(event);
  }
  async list(): Promise<readonly JournalEvent[]> {
    return [...this.events];
  }
}

export class FixedClock implements Clock {
  private readonly value: string;

  constructor(value: string) {
    this.value = value;
  }

  now(): string {
    return this.value;
  }
}

export class Sha256Hasher implements Hasher {
  hash(text: string): string {
    return createHash("sha256").update(text).digest("hex");
  }
}

export function fakeCrew(survey: Survey = { sha: SHA(0), files: [] }) {
  const workbench = new FakeWorkbench();
  return {
    store: new FakeBatchStore(),
    forge: new FakeForge(),
    ledger: new FakeLedger(),
    journal: new FakeJournal(),
    workbench,
    typist: new FakeTypist(),
    witness: new FakeWitness(workbench.bases),
    qualityGate: new FakeQualityGate(),
    surveyor: new FakeSurveyor(survey),
    clock: new FixedClock("2024-01-01T00:00:00Z"),
    hasher: new Sha256Hasher(),
  };
}

export function plannedBatch(
  overrides: Partial<StoredBatch> & { batchId: string; file: string },
): StoredBatch {
  return {
    functions: [{ qualname: "f", line: 4, annotated: false, complexity: 3 }],
    state: "planned",
    attempts: [] as AttemptRecord[],
    pullRequest: null,
    decision: null,
    note: null,
    ...overrides,
  };
}
