import type { JobListFilter, JobRepository } from "../application/job-service.js";
import type { Job } from "../domain/job.js";

export class InMemoryJobRepository implements JobRepository {
  readonly #jobs = new Map<string, Job>();

  public async save(job: Job): Promise<void> {
    this.#jobs.set(job.id, job);
  }

  public async findById(id: string): Promise<Job | undefined> {
    return this.#jobs.get(id);
  }

  public async list(filter: JobListFilter = {}): Promise<readonly Job[]> {
    if (
      filter.limit !== undefined &&
      (!Number.isInteger(filter.limit) || filter.limit < 1 || filter.limit > 100)
    ) {
      throw new RangeError("limit must be an integer between 1 and 100");
    }
    return [...this.#jobs.values()]
      .filter((job) => !filter.queue || job.queue === filter.queue)
      .filter((job) => !filter.status || job.status === filter.status)
      .sort(
        (left, right) =>
          right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id),
      )
      .slice(0, filter.limit);
  }
}
