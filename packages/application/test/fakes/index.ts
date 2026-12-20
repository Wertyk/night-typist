import { createHash } from "node:crypto";
import type { Batch, Certificate, Issue, Survey } from "@night-typist/domain";
import type {
  AttemptRecord,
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
  StoredBatch,
  Surveyor,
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
    checks: [{ name: "ast", status: "passed" }],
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
  readonly commits: { worktree: string; file: string }[] = [];
  cleaned: string[] = [];
  changed = true;
  private counter = 1;

  async create(_baseSha: string, batch: Batch): Promise<Worktree> {
    return { path: `/wt/${batch.batchId}` };
  }
  async commit(worktree: Worktree, file: string): Promise<CommitResult> {
    this.commits.push({ worktree: worktree.path, file });
    return { headSha: SHA(this.counter++), changed: this.changed };
  }
  async diffSummary(_worktree: Worktree, _file: string): Promise<string> {
    return "diff";
  }
  async cleanup(worktree: Worktree): Promise<void> {
    this.cleaned.push(worktree.path);
  }
}

export class FakeTypist implements CodeTypist {
  result: TypistResult = { kind: "complete", message: "done" };
  stopped: string[] = [];

  async run(_brief: string, _worktree: Worktree): Promise<TypistResult> {
    return this.result;
  }
  async stop(worktree: Worktree): Promise<void> {
    this.stopped.push(worktree.path);
  }
}

export class FakeWitness implements WitnessBench {
  verdict: Certificate["verdict"] = "certified";

  async certify(_worktree: Worktree, _file: string, headSha: string): Promise<Certificate> {
    return makeCertificate(this.verdict, headSha);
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
    return branch;
  }
  async findPullRequest(branchName: string): Promise<PullRequest | null> {
    return this.prs.get(branchName) ?? null;
  }
  async openPullRequest(
    branchName: string,
    baseSha: string,
    headSha: string,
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
  async merge(pullRequest: PullRequest, _headSha: string): Promise<string> {
    const updated: PullRequest = { ...pullRequest, state: "merged" };
    for (const [name, pr] of this.prs) {
      if (pr.number === pullRequest.number) this.prs.set(name, updated);
    }
    this.merged.push(pullRequest.url);
    return `merge-${pullRequest.number}`;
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
  async recordIntent(key: string): Promise<void> {
    this.calls.push({ op: "intent", key });
    this.entries.set(key, { key, intent: true, receipt: this.entries.get(key)?.receipt ?? null });
  }
  async recordOutcome(key: string, receipt: unknown): Promise<void> {
    this.calls.push({ op: "outcome", key });
    this.entries.set(key, { key, intent: true, receipt });
  }
}

export class FakeBatchStore implements BatchStore {
  readonly batches = new Map<string, StoredBatch>();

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
