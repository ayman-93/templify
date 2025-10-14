/**
 * Jobs API Client
 *
 * API client for fetching generation jobs and their details.
 * Following Clean Architecture patterns.
 */

import type {
  JobListParams,
  JobListResponse,
  JobListItem,
} from '@/shared/types';

export class JobsAPI {
  /**
   * Fetch paginated list of generation jobs
   */
  static async fetchJobs(params: JobListParams = {}): Promise<JobListResponse> {
    const searchParams = new URLSearchParams();

    if (params.page) searchParams.set('page', params.page.toString());
    if (params.limit) searchParams.set('limit', params.limit.toString());
    if (params.status) searchParams.set('status', params.status);
    if (params.sortBy) searchParams.set('sortBy', params.sortBy);
    if (params.sortOrder) searchParams.set('sortOrder', params.sortOrder);

    const response = await fetch(`/api/jobs?${searchParams.toString()}`);

    if (!response.ok) {
      throw new Error('Failed to fetch jobs');
    }

    return response.json();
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
    const response = await fetch(`/api/generate/${jobId}`);

    if (!response.ok) {
      throw new Error('Failed to fetch job details');
    }

    return response.json();
  }
}
