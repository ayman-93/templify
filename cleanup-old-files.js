const fs = require('fs/promises');
const path = require('path');

async function cleanupOldGeneratedFiles() {
  const generatedDir = './uploads/generated';

  try {
    const entries = await fs.readdir(generatedDir, { withFileTypes: true });
    let totalSize = 0;
    let deletedDirs = 0;

    console.log('\n=== Cleaning up old generated files ===\n');

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const dirPath = path.join(generatedDir, entry.name);

        // Get directory size
        const files = await fs.readdir(dirPath);
        let dirSize = 0;

        for (const file of files) {
          const stats = await fs.stat(path.join(dirPath, file));
          dirSize += stats.size;
        }

        totalSize += dirSize;
        const sizeMB = (dirSize / (1024 * 1024)).toFixed(2);

        console.log(`Deleting: ${entry.name} (${files.length} files, ${sizeMB} MB)`);

        await fs.rm(dirPath, { recursive: true, force: true });
        deletedDirs++;
      }
    }

    const totalMB = (totalSize / (1024 * 1024)).toFixed(2);
    console.log(`\n✅ Cleanup complete!`);
    console.log(`   Deleted: ${deletedDirs} job directories`);
    console.log(`   Freed: ${totalMB} MB disk space`);
    console.log(`\n💡 Future generations will auto-cleanup after S3 upload.\n`);

  } catch (error) {
    console.error('Error during cleanup:', error);
    process.exit(1);
  }
}

cleanupOldGeneratedFiles();
