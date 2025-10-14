import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { JobStatus } from '@/shared/types';

// GET: Fetch all generation jobs with pagination
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;

    // Pagination parameters
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '10', 10);
    const skip = (page - 1) * limit;

    // Filtering parameters
    const statusFilter = searchParams.get('status') as JobStatus | null;

    // Sorting parameters
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') || 'desc';

    // Build where clause
    const where = statusFilter ? { status: statusFilter } : {};

    // Fetch jobs with pagination
    const [jobs, total] = await Promise.all([
      prisma.generationJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [sortBy]: sortOrder,
        },
        include: {
          template: {
            select: {
              id: true,
              name: true,
            },
          },
          mapping: {
            select: {
              id: true,
              name: true,
            },
          },
          excelFile: {
            select: {
              id: true,
              name: true,
              originalName: true,
            },
          },
          _count: {
            select: {
              documents: true,
            },
          },
        },
      }),
      prisma.generationJob.count({ where }),
    ]);

    // Calculate success rate for each job
    const jobsWithMetadata = await Promise.all(
      jobs.map(async (job) => {
        // Count successful documents
        const successfulDocs = await prisma.generatedDocument.count({
          where: {
            jobId: job.id,
          },
        });

        // Parse errors from errorMessage
        let errorCount = 0;
        if (job.errorMessage) {
          try {
            const errors = JSON.parse(job.errorMessage);
            errorCount = Array.isArray(errors) ? errors.length : 0;
          } catch {
            // Ignore parse errors
          }
        }

        const totalDocuments = job._count.documents;
        const successRate = totalDocuments > 0
          ? Math.round((successfulDocs / totalDocuments) * 100)
          : 0;

        return {
          id: job.id,
          status: job.status,
          createdAt: job.createdAt.toISOString(),
          completedAt: job.completedAt?.toISOString() || null,
          totalRows: job.totalRows,
          processedRows: job.processedRows,
          template: {
            id: job.template.id,
            name: job.template.name,
          },
          excelFile: job.excelFile ? {
            id: job.excelFile.id,
            name: job.excelFile.name,
          } : null,
          mapping: {
            id: job.mapping.id,
            name: job.mapping.name,
          },
          documentCount: totalDocuments,
          successfulDocs,
          errorCount,
          successRate,
        };
      })
    );

    // Calculate pagination metadata
    const totalPages = Math.ceil(total / limit);

    return NextResponse.json({
      jobs: jobsWithMetadata,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching jobs:', error);
    return NextResponse.json(
      { error: 'Failed to fetch jobs' },
      { status: 500 }
    );
  }
}
