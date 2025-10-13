import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET: List all mappings
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const templateId = searchParams.get('templateId');

    const where = templateId ? { templateId } : {};

    const mappings = await prisma.mapping.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        template: {
          select: {
            id: true,
            name: true,
            placeholders: true,
          },
        },
      },
    });

    return NextResponse.json({ mappings });
  } catch (error) {
    console.error('Error fetching mappings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch mappings' },
      { status: 500 }
    );
  }
}

// POST: Create new mapping
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, templateId, mappingConfig } = body;

    if (!name || !templateId || !mappingConfig) {
      return NextResponse.json(
        { error: 'Name, templateId, and mappingConfig are required' },
        { status: 400 }
      );
    }

    // Verify template exists
    const template = await prisma.template.findUnique({
      where: { id: templateId },
    });

    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    // Validate that all placeholders are mapped
    const mappedPlaceholders = Object.keys(mappingConfig);
    const missingPlaceholders = template.placeholders.filter(
      (p: string) => !mappedPlaceholders.includes(p)
    );

    if (missingPlaceholders.length > 0) {
      return NextResponse.json(
        {
          error: `Missing mappings for placeholders: ${missingPlaceholders.join(', ')}`,
        },
        { status: 400 }
      );
    }

    // Create mapping
    const mapping = await prisma.mapping.create({
      data: {
        name,
        templateId,
        mappingConfig,
      },
      include: {
        template: {
          select: {
            id: true,
            name: true,
            placeholders: true,
          },
        },
      },
    });

    return NextResponse.json({
      mapping,
      message: 'Mapping created successfully',
    });
  } catch (error) {
    console.error('Error creating mapping:', error);
    return NextResponse.json(
      { error: 'Failed to create mapping' },
      { status: 500 }
    );
  }
}
