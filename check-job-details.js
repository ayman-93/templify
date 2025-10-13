const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function checkJobDetails() {
  try {
    const job = await prisma.generationJob.findFirst({
      where: { id: 'cmgnjnce10001olrdqbrde9d1' },
      include: {
        template: {
          select: { name: true, filePath: true }
        }
      }
    });

    if (job) {
      console.log('\n=== Job Details ===\n');
      console.log('Job ID:', job.id);
      console.log('Status:', job.status);
      console.log('Template Path:', job.template.filePath);
      console.log('\nOutput Files (first 5):');
      console.log(JSON.stringify(job.outputFiles.slice(0, 5), null, 2));
      console.log(`\nTotal Output Files: ${job.outputFiles.length}`);
      console.log('\nStorage Type Check:');
      console.log('Are URLs S3?', job.outputFiles[0]?.startsWith('s3://'));
      console.log('Are URLs Local?', job.outputFiles[0]?.startsWith('uploads/') || job.outputFiles[0]?.startsWith('./uploads/'));
    } else {
      console.log('Job not found');
    }

    await prisma.$disconnect();
  } catch (error) {
    console.error('Error:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

checkJobDetails();
