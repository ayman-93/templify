import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET: Get mapping by ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const mapping = await prisma.mapping.findUnique({
      where: { id },
      include: {
        template: {
          select: {
            id: true,
            name: true,
            placeholders: true,
            filePath: true,
          },
        },
      },
    });

    if (!mapping) {
      return NextResponse.json(
        { error: 'Mapping not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ mapping });
  } catch (error) {
    console.error('Error fetching mapping:', error);
    return NextResponse.json(
      { error: 'Failed to fetch mapping' },
      { status: 500 }
    );
  }
}

// PATCH: Update mapping
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, mappingConfig, excelFilePath } = body;

    const mapping = await prisma.mapping.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(mappingConfig && { mappingConfig }),
        ...(excelFilePath !== undefined && { excelFilePath }),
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
      message: 'Mapping updated successfully',
    });
  } catch (error) {
    console.error('Error updating mapping:', error);
    return NextResponse.json(
      { error: 'Failed to update mapping' },
      { status: 500 }
    );
  }
}

// DELETE: Delete mapping
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.mapping.delete({
      where: { id },
    });

    return NextResponse.json({
      message: 'Mapping deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting mapping:', error);
    return NextResponse.json(
      { error: 'Failed to delete mapping' },
      { status: 500 }
    );
  }
}
