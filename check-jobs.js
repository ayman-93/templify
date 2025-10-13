const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function checkJobs() {
  try {
    const jobs = await prisma.generationJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        template: {
          select: { id: true, name: true, filePath: true }
        }
      }
    });

    console.log('\n=== Recent Generation Jobs ===\n');

    jobs.forEach((job, index) => {
      console.log(`Job ${index + 1}:`);
      console.log(`  ID: ${job.id}`);
      console.log(`  Status: ${job.status}`);
      console.log(`  Template: ${job.template.name}`);
      console.log(`  Template Path: ${job.template.filePath}`);
      console.log(`  Processed Rows: ${job.processedRows} / ${job.totalRows}`);
      console.log(`  Error: ${job.errorMessage || 'None'}`);
      console.log(`  Created: ${job.createdAt}`);
      console.log(`  Completed: ${job.completedAt || 'Not yet'}`);
      console.log('');
    });

    await prisma.$disconnect();
  } catch (error) {
    console.error('Error:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

checkJobs();
