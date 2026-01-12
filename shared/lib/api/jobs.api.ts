/**
 * Jobs API Client
 *
 * IPC client for fetching generation jobs and their details.
 * Following Clean Architecture patterns.
 */

import { ipc } from '@/lib/ipc';
import type {
  JobListParams,
  JobListResponse,
  JobListItem,
} from '@shared/types';

export class JobsAPI {
  /**
   * Fetch paginated list of generation jobs
   */
  static async fetchJobs(params: JobListParams = {}): Promise<JobListResponse> {
    return ipc.jobs.list<JobListResponse>(params);
  }

  /**
   * Fetch specific job details with documents
   */
  static async fetchJobDetails(jobId: string): Promise<{
    job: JobListItem & {
      documents: Array<{
        id: string;
        rowIndex: number;
        fileName: string;
        fileSize: number | null;
        generatedAt: string;
      }>;
    };
  }> {
    return ipc.generation.status(jobId);
  }

  /**
   * Delete a generation job and its associated documents
   */
  static async deleteJob(jobId: string): Promise<{ deleted: boolean }> {
    return ipc.jobs.delete<{ deleted: boolean }>(jobId);
  }
}
