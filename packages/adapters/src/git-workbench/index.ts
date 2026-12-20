import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync } from "node:fs";
import fs from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import type {
  AttemptRef,
  Journal,
  TokenSpend,
  Workbench,
  Worktree,
} from "@night-typist/application";
import type { Batch } from "@night-typist/domain";
import { gitFailure } from "../failures.ts";
import { housekeeping, removeTemporary, sweepTemporary, whileLocked } from "../housekeeping.ts";
import { readJson, writeJson } from "../journal/index.ts";
import { command } from "../process.ts";

export async function gitOutput(cwd: string, token: string, args: string[]) {
  const env: Record<string, string> = {
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
  };
  if (token) {
    const auth = Buffer.from(`x-access-token:${token}`).toString("base64");
    Object.assign(env, {
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
      GIT_CONFIG_VALUE_0: `Authorization: Basic ${auth}`,
    });
  }
  const run = () => command("git", args, cwd, env);
  const result = await (args[0] === "push" ? run() : whileLocked(run));
  if (result.code !== 0) throw gitFailure(args[0] ?? "", result.code, result.stderr);
  return result.stdout;
}
export async function remoteGit(cwd: string, token: string, ...args: string[]) {
  return (await gitOutput(cwd, token, args)).trimEnd();
}
export function git(cwd: string, ...args: string[]) {
  return remoteGit(cwd, "", ...args);
}

// The workbench deals in immutable object ids, never user revision expressions.
export function gitObjectId(value: string) {
  if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i.test(value)) throw new Error("Invalid Git object id");
  return value;
}

type Run = TokenSpend & {
  worktree: Worktree;
  batch: Batch;
  attempt: number;
  baseSha: string;
  suspended?: string;
  omissions?: Readonly<Record<string, string>>;
  anyReasons?: Readonly<Record<string, string>>;
};
export async function gitWorkbench(
  state: string,
  remote: string,
  base: string,
  email: string,
  token = "",
  journal?: Journal,
) {
  const repo = resolve(state, "repo"),
    trees = resolve(state, "trees"),
    runs = resolve(state, "attempts");
  mkdirSync(trees, { recursive: true });
  mkdirSync(runs, { recursive: true });
  await sweepTemporary(state, /^cloning(?:-[a-zA-Z0-9]{6})?$/, journal);
  if (!existsSync(repo)) {
    const tmp = mkdtempSync(resolve(state, "cloning-"));
    try {
      await remoteGit(state, token, "clone", `--branch=${base}`, "--", remote, tmp);
      renameSync(tmp, repo);
    } finally {
      await removeTemporary(tmp, journal);
    }
  }
  const meta = (tree: Worktree) => join(runs, `${basename(tree.path)}.json`);
  function entries() {
    return readdirSync(runs)
      .filter((p) => p.endsWith(".json"))
      .map((p) => readJson<Run>(join(runs, p)));
  }
  function removeTree(tree: Worktree) {
    return housekeeping(
      tree.path,
      async () => {
        if (existsSync(join(tree.path, ".git")))
          await git(repo, "worktree", "remove", "--force", "--", resolve(tree.path));
        else await fs.rm(tree.path, { recursive: true, force: true });
      },
      journal,
    );
  }
  async function cleanup(tree: Worktree) {
    await removeTree(tree);
    // Retire the attempt even if its disposable files are still busy. A later
    // run of this attempt must never pick up the abandoned tree's edits.
    await removeTemporary(meta(tree), journal);
  }
  for (const entry of readdirSync(trees, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/-\d+-[a-f0-9-]{36}$/.test(entry.name)) continue;
    const tree = { path: join(trees, entry.name) };
    if (!existsSync(meta(tree))) await removeTree(tree);
  }
  // Detached commits must outlive removal of the tree, including while a
  // failed gate waits for a new attempt or a stopped shift waits for a restart.
  async function retain(run: Run, head: string) {
    await git(
      repo,
      "update-ref",
      `refs/night-typist/${run.batch.batchId}/${run.attempt}`,
      gitObjectId(head),
    );
  }
  async function suspend() {
    for (const run of entries()) {
      if (run.suspended) continue;
      if (!existsSync(join(run.worktree.path, ".git"))) {
        await cleanup(run.worktree);
        continue;
      }
      const head = await git(run.worktree.path, "rev-parse", "HEAD");
      if (head === run.baseSha) {
        await cleanup(run.worktree);
        continue;
      }
      await retain(run, head);
      writeJson(meta(run.worktree), { ...run, suspended: head });
      await removeTree(run.worktree);
    }
  }
  async function restore() {
    for (const { suspended, ...run } of entries()) {
      if (!suspended) continue;
      await removeTree(run.worktree);
      await git(
        repo,
        "worktree",
        "add",
        "--detach",
        "--",
        resolve(run.worktree.path),
        gitObjectId(suspended),
      );
      writeJson(meta(run.worktree), run);
    }
  }
  async function findAttempt(ref: AttemptRef) {
    const run = entries().find((r) => r.batch.batchId === ref.batchId && r.attempt === ref.attempt);
    if (!run) return null;
    const { worktree, baseSha, tokensUsed } = run;
    if (!existsSync(join(worktree.path, ".git"))) return { worktree, commit: null };
    const headSha = await git(worktree.path, "rev-parse", "HEAD");
    if (headSha === baseSha) return { worktree, commit: null };
    await retain(run, headSha);
    return {
      worktree,
      commit: {
        headSha,
        tokensUsed,
        changed: true,
        ...(run.usage ? { usage: run.usage } : {}),
        ...(run.omissions ? { omissions: run.omissions } : {}),
        ...(run.anyReasons && { anyReasons: run.anyReasons }),
      },
    };
  }
  const bench = {
    async mergeTree(head, merge) {
      if (![head, merge].every((sha) => /^[a-f0-9]{40}$/.test(sha))) return null;
      if ((await command("git", ["cat-file", "-e", merge], repo)).code !== 0)
        await remoteGit(repo, token, "fetch", "--", "origin", base);
      // Even if base advanced again, compare the two immutable objects, not FETCH_HEAD.
      const args = ["rev-parse", `${head}^{tree}`, `${merge}^{tree}`, `${merge}^`, "--"];
      const result = await command("git", args, repo);
      if (result.code !== 0) {
        if (
          /bad (?:revision|object)|unknown revision|not a valid object|corrupt|unable to read tree|invalid object/i.test(
            result.stderr,
          )
        )
          return null;
        throw gitFailure("rev-parse", result.code, result.stderr);
      }
      const [expected, actual, parent] = result.stdout.split("\n");
      if (!expected || !actual || !parent) return null;
      if (expected === actual) return { same: true };
      // The Witness checks the checkout's HEAD, not just the two object ids.
      // This is the private survey clone; refresh resets it before the next batch.
      await git(repo, "checkout", "--detach", merge);
      return { same: false, parent, worktree: { path: repo } };
    },
    cleanup,
    findAttempt,
    async create(baseSha, batch, attempt) {
      gitObjectId(baseSha);
      const worktree = { path: join(trees, `${batch.batchId}-${attempt}-${randomUUID()}`) };
      writeJson(meta(worktree), { worktree, batch, attempt, baseSha, tokensUsed: 0 });
      if ((await command("git", ["cat-file", "-e", baseSha], repo)).code !== 0)
        await remoteGit(repo, token, "fetch", "--", "origin", base);
      await git(repo, "worktree", "add", "--detach", "--", worktree.path, baseSha);
      return worktree;
    },
    async commit(tree, file, tokensUsed, omissions?, usage?, anyReasons?) {
      const spend = usage ? { tokensUsed, usage } : { tokensUsed };
      const info = readJson<Run>(meta(tree));
      const { batch, attempt, baseSha } = info;
      // Stage the entire tree. A forbidden second file must reach certification.
      await git(tree.path, "add", "-A");
      const index = await git(tree.path, "write-tree");
      if (index === (await git(repo, "rev-parse", `${gitObjectId(baseSha)}^{tree}`)))
        return { changed: false, headSha: baseSha, ...spend };
      writeJson(meta(tree), { ...info, ...spend, omissions, anyReasons });
      const names = batch.functions.map((fn) => fn.qualname).join(", ");
      const message = `Annotate ${names} in ${file}\n\nBatch: ${batch.batchId}\nAttempt: ${attempt}`;
      await git(
        tree.path,
        "-c",
        "user.name=Night Typist",
        "-c",
        `user.email=${email}`,
        "commit",
        "-m",
        message,
      );
      const headSha = await git(tree.path, "rev-parse", "HEAD");
      await retain(info, headSha);
      return { changed: true, headSha, ...spend };
    },
  } satisfies Workbench;
  return {
    ...bench,
    suspend,
    restore,
    repo,
    entries,
    async refresh() {
      await remoteGit(repo, token, "fetch", "--", "origin", base);
      await git(repo, "checkout", "--detach", "FETCH_HEAD");
      return git(repo, "rev-parse", "HEAD");
    },
    async diff(baseSha: string, headSha: string) {
      return git(repo, "diff", gitObjectId(baseSha), gitObjectId(headSha), "--");
    },
    async cleanupAll() {
      for (const { worktree } of entries()) await cleanup(worktree);
      await housekeeping(
        "worktree-prune",
        async () => {
          await git(repo, "worktree", "prune", "--expire", "now");
        },
        journal,
      );
    },
  };
}
