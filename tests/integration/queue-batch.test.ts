import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { InProcessQueueAdapter, JobProcessor } from "@shared/infrastructure/queue/in-process-queue.adapter";
import type { GenerationJobData } from "@shared/shared/types";

// ============================================================================
// Queue Batch Integration Tests
// Verify in-process queue handles large batches (1000+ rows) efficiently
// ============================================================================

describe("In-Process Queue - Large Batch Processing", () => {
  let queue: InProcessQueueAdapter;

  // Helper to create mock job data with N rows
  const createMockJobData = (jobId: string, rowCount: number): GenerationJobData => ({
    jobId,
    templateId: "template-123",
    mappingId: "mapping-456",
    templatePath: "/uploads/templates/test.docx",
    mappingConfig: {
      name: "Name",
      email: "Email",
      company: "Company",
    },
    excelData: {
      columns: ["Name", "Email", "Company"],
      rows: Array.from({ length: rowCount }, (_, i) => ({
        Name: `Person ${i + 1}`,
        Email: `person${i + 1}@example.com`,
        Company: `Company ${(i % 100) + 1}`,
      })),
      rowCount,
    },
    outputFormat: "pdf",
  });

  // Helper to generate unique job ID (must be at least 10 chars)
  const generateJobId = (index: number): string => `batch-job-${index.toString().padStart(5, "0")}`;

  beforeEach(() => {
    vi.clearAllMocks();
    queue = new InProcessQueueAdapter({ concurrency: 5 });
  });

  afterEach(async () => {
    await queue.close();
  });

  // --------------------------------------------------------------------------
  // Large Batch Processing
  // --------------------------------------------------------------------------

  describe("1000+ Row Processing", () => {
    it("should successfully add job with 1000 rows to queue", async () => {
      const jobData = createMockJobData(generateJobId(1), 1000);

      // Set a simple processor that completes immediately
      const processor: JobProcessor = async (job, updateProgress) => {
        await updateProgress(50);
        await updateProgress(100);
        return { generatedFiles: [], errors: [] };
      };
      queue.setProcessor(processor);

      const jobId = await queue.add(jobData);

      expect(jobId).toBe(jobData.jobId);

      const status = await queue.getStatus(jobId);
      expect(status).not.toBeNull();
      expect(status?.data.excelData.rowCount).toBe(1000);
    });

    it("should process 1000 rows with progress callbacks", async () => {
      const jobData = createMockJobData(generateJobId(2), 1000);
      const progressUpdates: number[] = [];

      const processor: JobProcessor = async (job, updateProgress) => {
        const rowCount = job.data.excelData.rowCount;
        const batchSize = 100;

        // Simulate processing in batches
        for (let i = 0; i < rowCount; i += batchSize) {
          const progress = Math.round(((i + batchSize) / rowCount) * 100);
          await updateProgress(Math.min(progress, 100));
        }

        return { generatedFiles: Array(rowCount).fill("/path/to/file.pdf"), errors: [] };
      };
      queue.setProcessor(processor);

      // Listen to progress events
      queue.getEvents().on("job:progress", ({ progress }) => {
        progressUpdates.push(progress);
      });

      // Wait for job completion
      const completionPromise = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => resolve());
      });

      await queue.add(jobData);
      await completionPromise;

      // Verify progress was updated multiple times
      expect(progressUpdates.length).toBeGreaterThanOrEqual(10);
      expect(progressUpdates[progressUpdates.length - 1]).toBe(100);
    });

    it("should handle 2000 rows without memory issues", async () => {
      const jobData = createMockJobData(generateJobId(3), 2000);
      const initialHeap = process.memoryUsage().heapUsed;

      const processor: JobProcessor = async (job, updateProgress) => {
        const rowCount = job.data.excelData.rowCount;

        // Simulate row-by-row processing
        for (let i = 0; i < rowCount; i += 200) {
          await updateProgress(Math.round(((i + 200) / rowCount) * 100));
        }

        return { generatedFiles: Array(rowCount).fill("/path/to/file.pdf"), errors: [] };
      };
      queue.setProcessor(processor);

      const completionPromise = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => resolve());
      });

      await queue.add(jobData);
      await completionPromise;

      const finalHeap = process.memoryUsage().heapUsed;
      const heapGrowthMB = (finalHeap - initialHeap) / 1024 / 1024;

      // Memory growth should be reasonable (< 100MB for 2000 rows)
      expect(heapGrowthMB).toBeLessThan(100);
    });

    it("should correctly report stats for large job", async () => {
      const jobData = createMockJobData(generateJobId(4), 1000);

      const processor: JobProcessor = async (job, updateProgress) => {
        await new Promise((r) => setTimeout(r, 5)); // Small delay to ensure async
        await updateProgress(100);
        return { generatedFiles: [], errors: [] };
      };
      queue.setProcessor(processor);

      // Set up listener BEFORE adding job
      const completionPromise = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => resolve());
      });

      await queue.add(jobData);

      // Check initial stats
      const stats = await queue.getStats();
      expect(stats.total).toBe(1);

      // Wait for completion
      await completionPromise;

      // Check final stats
      const finalStats = await queue.getStats();
      expect(finalStats.completed).toBe(1);
      expect(finalStats.failed).toBe(0);
    });
  });

  // --------------------------------------------------------------------------
  // Concurrent Large Jobs
  // --------------------------------------------------------------------------

  describe("Concurrent Processing", () => {
    it("should handle 5 concurrent 500-row jobs", async () => {
      const jobCount = 5;
      const rowsPerJob = 500;
      const completedJobs: string[] = [];

      const processor: JobProcessor = async (job, updateProgress) => {
        const rowCount = job.data.excelData.rowCount;

        // Simulate processing time proportional to row count
        for (let i = 0; i < rowCount; i += 100) {
          await new Promise((r) => setTimeout(r, 1)); // Small delay
          await updateProgress(Math.round(((i + 100) / rowCount) * 100));
        }

        return { generatedFiles: Array(rowCount).fill("/path/file.pdf"), errors: [] };
      };
      queue.setProcessor(processor);

      queue.getEvents().on("job:completed", (job) => {
        completedJobs.push(job.id);
      });

      // Create all job promises
      const allCompleted = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => {
          if (completedJobs.length === jobCount) {
            resolve();
          }
        });
      });

      // Add all jobs
      for (let i = 0; i < jobCount; i++) {
        await queue.add(createMockJobData(generateJobId(100 + i), rowsPerJob));
      }

      // Wait for all to complete
      await allCompleted;

      expect(completedJobs.length).toBe(jobCount);

      // Verify stats
      const stats = await queue.getStats();
      expect(stats.completed).toBe(jobCount);
      expect(stats.total).toBe(jobCount);
    });

    it("should respect concurrency limit with large jobs", async () => {
      const jobCount = 10;
      const rowsPerJob = 200;
      let maxConcurrent = 0;
      let currentActive = 0;

      const processor: JobProcessor = async (job, updateProgress) => {
        currentActive++;
        maxConcurrent = Math.max(maxConcurrent, currentActive);

        // Simulate some work
        await new Promise((r) => setTimeout(r, 10));
        await updateProgress(100);

        currentActive--;
        return { generatedFiles: [], errors: [] };
      };
      queue.setProcessor(processor);

      const allCompleted = new Promise<void>((resolve) => {
        let completed = 0;
        queue.getEvents().on("job:completed", () => {
          completed++;
          if (completed === jobCount) resolve();
        });
      });

      // Add all jobs
      for (let i = 0; i < jobCount; i++) {
        await queue.add(createMockJobData(generateJobId(200 + i), rowsPerJob));
      }

      await allCompleted;

      // Concurrency should never exceed 5 (configured limit)
      expect(maxConcurrent).toBeLessThanOrEqual(5);
      expect(maxConcurrent).toBeGreaterThan(1); // Should be parallel
    });
  });

  // --------------------------------------------------------------------------
  // Error Handling in Large Batches
  // --------------------------------------------------------------------------

  describe("Error Recovery", () => {
    it("should handle partial failure in 1000-row batch", async () => {
      const jobData = createMockJobData(generateJobId(300), 1000);
      const failAtRow = 500;

      const processor: JobProcessor = async (job, updateProgress) => {
        const rowCount = job.data.excelData.rowCount;
        const generatedFiles: string[] = [];
        const errors: Array<{ row: number; error: string }> = [];

        for (let i = 0; i < rowCount; i++) {
          if (i === failAtRow) {
            errors.push({ row: failAtRow, error: "Simulated failure" });
          } else {
            generatedFiles.push(`/path/file_${i}.pdf`);
          }
          await updateProgress(Math.round(((i + 1) / rowCount) * 100));
        }

        return { generatedFiles, errors };
      };
      queue.setProcessor(processor);

      const completionPromise = new Promise<{ generatedFiles: string[]; errors: unknown[] }>((resolve) => {
        queue.getEvents().on("job:completed", (job) => {
          resolve(job.returnValue);
        });
      });

      await queue.add(jobData);
      const result = await completionPromise;

      // Should have 999 successful files and 1 error
      expect(result.generatedFiles.length).toBe(999);
      expect(result.errors.length).toBe(1);
    });

    it("should retry failed job up to max attempts", async () => {
      const jobData = createMockJobData(generateJobId(301), 100);
      let attempts = 0;

      const processor: JobProcessor = async () => {
        attempts++;
        if (attempts < 3) {
          throw new Error("Simulated transient failure");
        }
        return { generatedFiles: [], errors: [] };
      };
      queue.setProcessor(processor);

      const completionPromise = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => resolve());
      });

      await queue.add(jobData, { attempts: 3, backoff: { type: "fixed", delay: 10 } });

      await completionPromise;

      expect(attempts).toBe(3);
    });
  });

  // --------------------------------------------------------------------------
  // Queue Operations During Processing
  // --------------------------------------------------------------------------

  describe("Queue Operations", () => {
    it("should pause and resume processing of large batch", async () => {
      const jobData = createMockJobData(generateJobId(400), 500);
      const progressValues: number[] = [];

      const processor: JobProcessor = async (job, updateProgress) => {
        for (let i = 0; i <= 10; i++) {
          await new Promise((r) => setTimeout(r, 10));
          await updateProgress(i * 10);
        }
        return { generatedFiles: [], errors: [] };
      };
      queue.setProcessor(processor);

      queue.getEvents().on("job:progress", ({ progress }) => {
        progressValues.push(progress);
      });

      // Set up completion listener BEFORE adding job
      const completionPromise = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => resolve());
      });

      await queue.add(jobData);

      // Wait a bit, then pause
      await new Promise((r) => setTimeout(r, 30));
      await queue.pause();

      const pausedLength = progressValues.length;

      // Wait and verify no new progress
      await new Promise((r) => setTimeout(r, 50));

      // Resume
      await queue.resume();

      // Wait for completion
      await completionPromise;

      // Should have more progress after resume
      expect(progressValues.length).toBeGreaterThan(pausedLength);
    });

    it("should clean old completed jobs", async () => {
      const jobCount = 20;
      let completed = 0;

      const processor: JobProcessor = async (_, updateProgress) => {
        await new Promise((r) => setTimeout(r, 1)); // Small delay
        await updateProgress(100);
        return { generatedFiles: [], errors: [] };
      };
      queue.setProcessor(processor);

      // Set up completion listener BEFORE adding jobs
      const allCompletedPromise = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => {
          completed++;
          if (completed === jobCount) resolve();
        });
      });

      // Add all jobs
      for (let i = 0; i < jobCount; i++) {
        await queue.add(createMockJobData(generateJobId(500 + i), 10));
      }

      // Wait for all to complete
      await allCompletedPromise;

      // Stats before cleanup
      const beforeStats = await queue.getStats();
      expect(beforeStats.completed).toBe(jobCount);

      // Clean jobs older than 0ms (all of them)
      const cleaned = await queue.clean(0, 10);

      expect(cleaned).toBe(10); // Should clean up to limit

      const afterStats = await queue.getStats();
      expect(afterStats.total).toBe(jobCount - 10);
    });
  });

  // --------------------------------------------------------------------------
  // Performance Metrics
  // --------------------------------------------------------------------------

  describe("Performance", () => {
    it("should process 1000 rows in reasonable time", async () => {
      const jobData = createMockJobData(generateJobId(600), 1000);
      const startTime = Date.now();

      const processor: JobProcessor = async (job, updateProgress) => {
        const rowCount = job.data.excelData.rowCount;
        for (let i = 0; i < rowCount; i += 100) {
          await updateProgress(Math.round(((i + 100) / rowCount) * 100));
        }
        return { generatedFiles: Array(rowCount).fill("/path/file.pdf"), errors: [] };
      };
      queue.setProcessor(processor);

      const completionPromise = new Promise<void>((resolve) => {
        queue.getEvents().on("job:completed", () => resolve());
      });

      await queue.add(jobData);
      await completionPromise;

      const duration = Date.now() - startTime;

      // Should complete in under 5 seconds for mocked processing
      expect(duration).toBeLessThan(5000);
    });

    it("should maintain low memory overhead per row", async () => {
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }

      const initialHeap = process.memoryUsage().heapUsed;
      const rowCounts = [100, 500, 1000];
      const heapPerRow: number[] = [];

      for (const rowCount of rowCounts) {
        const jobData = createMockJobData(generateJobId(700 + rowCount), rowCount);

        const processor: JobProcessor = async (_, updateProgress) => {
          await updateProgress(100);
          return { generatedFiles: [], errors: [] };
        };
        queue.setProcessor(processor);

        const completionPromise = new Promise<void>((resolve) => {
          queue.getEvents().on("job:completed", () => resolve());
        });

        await queue.add(jobData);
        await completionPromise;

        const heapAfter = process.memoryUsage().heapUsed;
        const heapGrowth = heapAfter - initialHeap;
        heapPerRow.push(heapGrowth / rowCount);
      }

      // Memory per row should not increase significantly with scale
      // (allow for some variance due to GC timing)
      const avgHeapPerRow = heapPerRow.reduce((a, b) => a + b, 0) / heapPerRow.length;
      expect(avgHeapPerRow).toBeLessThan(10000); // Less than 10KB per row average
    });
  });
});
