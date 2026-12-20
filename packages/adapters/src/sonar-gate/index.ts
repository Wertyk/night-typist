import { setTimeout as wait } from "node:timers/promises";
import type { GateCheck, QualityGate } from "@night-typist/application";
import type { Issue } from "@night-typist/domain";
import { z } from "zod";
import { Outage, outagePause, requestJson, Unexpected } from "../failures.ts";

const page = z.object({
  paging: z.object({ total: z.number() }),
  issues: z.array(
    z.object({
      component: z.string(),
      rule: z.string(),
      message: z.string(),
      line: z.number().optional(),
    }),
  ),
});
const pulls = z.object({
  pullRequests: z.array(
    z.object({ key: z.string(), commit: z.object({ sha: z.string() }).nullish() }),
  ),
});
const gate = z.object({ projectStatus: z.object({ status: z.string() }) });

class Deadline extends Error {}
export function sonarGate(
  project: string,
  branch: string,
  api = "https://sonarcloud.io/api",
  sleep: (ms: number) => Promise<void> = wait,
  retryInShift = false,
): QualityGate {
  async function get(path: string, params: Record<string, string>, end: number) {
    const url = `${api}/${path}?${new URLSearchParams(params)}`;
    const request = () =>
      requestJson(`SonarQube ${path}`, url, {
        signal: AbortSignal.timeout(Math.max(1, Math.min(30000, end - Date.now()))),
      });
    if (retryInShift) return request(); // The shift repeats the whole step, including the head check.
    let retries = 0;
    while (Date.now() < end) {
      try {
        return await request();
      } catch (error) {
        if (!(error instanceof Outage) || end === Infinity) throw error;
        await sleep(Math.min(outagePause(retries, error), Math.max(0, end - Date.now())));
        retries++;
      }
    }
    throw new Deadline();
  }
  async function issues(params: Record<string, string>, end: number) {
    const all: Issue[] = [];
    for (let p = 1; ; p++) {
      const result = page.parse(
        await get("issues/search", { ...params, resolved: "false", ps: "500", p: String(p) }, end),
      );
      for (const issue of result.issues) {
        const { rule, message, line, component } = issue;
        const file = component.startsWith(`${project}:`)
          ? component.slice(project.length + 1)
          : component;
        all.push(line === undefined ? { rule, file, message } : { rule, file, message, line });
      }
      if (all.length >= result.paging.total) return all;
      if (!result.issues.length) throw new Unexpected("Incomplete issue page");
    }
  }
  async function listed(pullRequest: string, end: number) {
    const data = pulls.parse(await get("project_pull_requests/list", { project }, end));
    return data.pullRequests.find((pr) => pr.key === pullRequest);
  }
  async function readGate(
    pullRequest: string,
    headSha: string,
    end: number,
  ): Promise<GateCheck | null> {
    const data = gate.parse(
      await get("qualitygates/project_status", { projectKey: project, pullRequest }, end),
    );
    const found = await issues({ componentKeys: project, pullRequest }, end);
    if ((await listed(pullRequest, end))?.commit?.sha !== headSha) return null;
    return { status: data.projectStatus.status === "OK" ? "passed" : "failed", issues: found };
  }
  return {
    baselineIssues: (file) => issues({ componentKeys: `${project}:${file}`, branch }, Infinity),
    async gate(pr, headSha, timeoutMs): Promise<GateCheck> {
      const end = Date.now() + timeoutMs,
        pullRequest = String(pr.number);
      // An outage alone is not evidence that the project cannot see the PR.
      let seen: boolean | undefined;
      try {
        while (Date.now() < end) {
          const row = await listed(pullRequest, end);
          seen ||= !!row;
          if (row?.commit?.sha === headSha) {
            const result = await readGate(pullRequest, headSha, end);
            if (result) return result;
          }
          await sleep(Math.max(0, Math.min(5000, end - Date.now())));
        }
      } catch (error) {
        if (!(error instanceof Deadline)) throw error;
      }
      return { status: seen === false ? "blind" : "timeout", issues: [] };
    },
  };
}
