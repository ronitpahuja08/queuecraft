import { describe, expect, it } from "vitest";

import { JobNotFoundError, JobService } from "../src/application/job-service.js";
import { InMemoryJobRepository } from "../src/infrastructure/in-memory-job-repository.js";

describe("JobService", () => {
  it("creates and persists a job through injected boundaries", async () => {
    const repository = new InMemoryJobRepository();
    const service = new JobService(
      repository,
      { now: () => "2026-11-13T13:00:00Z" },
      { next: () => "job-service-001" },
    );

    const created = await service.submit({ queue: "default", type: "demo" });

    expect(created.id).toBe("job-service-001");
    await expect(service.findById(created.id)).resolves.toBe(created);
  });

  it("returns undefined for an unknown job", async () => {
    const service = new JobService(
      new InMemoryJobRepository(),
      { now: () => "2026-11-13T13:00:00Z" },
      { next: () => "job-service-001" },
    );

    await expect(service.findById("missing")).resolves.toBeUndefined();
  });

  it("rejects invalid collection limits outside the HTTP API", async () => {
    const repository = new InMemoryJobRepository();
    for (const limit of [0, -1, 101, 1.5, Number.NaN]) {
      await expect(repository.list({ limit })).rejects.toThrow(
        "limit must be an integer between 1 and 100",
      );
    }
    await expect(repository.list({ limit: 1 })).resolves.toEqual([]);
  });

  it("lists jobs by queue or status in newest-first order", async () => {
    const repository = new InMemoryJobRepository();
    let index = 0;
    const service = new JobService(
      repository,
      { now: () => "2026-11-13T13:00:00Z" },
      { next: () => `job-list-${++index}` },
    );

    const first = await service.submit({ queue: "emails", type: "welcome" });
    const second = await service.submit({ queue: "reports", type: "daily" });

    await expect(service.list({ queue: "emails" })).resolves.toEqual([first]);
    await expect(service.list({ status: "queued" })).resolves.toEqual([second, first]);
  });

  it("transitions a persisted job and saves its updated state", async () => {
    const repository = new InMemoryJobRepository();
    const service = new JobService(
      repository,
      { now: () => "2026-11-13T13:05:00Z" },
      { next: () => "job-transition-001" },
    );
    const created = await service.submit({ queue: "emails", type: "welcome" });

    const started = await service.transition(created.id, { kind: "start" });

    expect(started).toMatchObject({ status: "running", attempts: 1, version: 2 });
    await expect(service.findById(created.id)).resolves.toBe(started);
  });

  it("rejects commands for unknown jobs", async () => {
    const service = new JobService(
      new InMemoryJobRepository(),
      { now: () => "2026-11-13T13:00:00Z" },
      { next: () => "job-service-001" },
    );

    await expect(service.transition("missing", { kind: "start" })).rejects.toBeInstanceOf(
      JobNotFoundError,
    );
  });
});
