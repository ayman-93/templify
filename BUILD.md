# Templify Build Guide

Complete guide for building Templify as a Windows desktop application.

## Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** 9+
- **Windows** for building (or Linux for development/testing)
- **LibreOffice Portable** (~150MB) for PDF conversion

## Project Structure

```
templify/
├── electron/           # Electron main process code
│   ├── main/          # Main process TypeScript
│   │   ├── ipc/       # IPC handlers (storage, templates, excel, generation, etc.)
│   │   ├── services/  # Database and other services
│   │   └── index.ts   # Main entry point
│   ├── preload/       # Preload script for secure IPC
│   └── tsconfig.json  # Electron-specific TypeScript config
├── renderer/          # Vite + React frontend
│   ├── src/           # React components, pages, hooks, stores
│   └── index.html     # HTML entry point
├── shared/            # Shared code (business logic, services)
│   ├── core/          # Domain entities, use cases, interfaces
│   ├── infrastructure/# Storage, queue, file processor adapters
│   ├── lib/           # Utilities (prisma, excel parser, docx processor)
│   └── shared/        # Config, errors, types, validators
├── tests/             # Test suites
│   ├── unit/          # Unit tests for use cases and stores
│   └── integration/   # Integration tests (queue, offline mode)
├── resources/         # Build resources
│   ├── icons/         # App icons (icon.ico, icon.png)
│   └── libreoffice-portable/  # Bundled LibreOffice
├── prisma/            # SQLite database schema
├── scripts/           # Build scripts
└── electron-builder.yml  # Builder configuration
```

## Architecture Overview

### Clean Architecture Layers

1. **Domain Layer** (`shared/core/domain/`)
   - Entities: `GenerationJobEntity`
   - Value Objects: `JobId`, `FilePath`, `Progress`

2. **Use Case Layer** (`shared/core/use-cases/`)
   - `GenerateDocumentsUseCase`: Creates generation jobs
   - `ProcessDocumentGenerationUseCase`: Processes documents

3. **Infrastructure Layer** (`shared/infrastructure/`)
   - Storage: `LocalStorageAdapter`, `S3StorageAdapter`
   - Queue: `InProcessQueueAdapter` (p-queue based)
   - File Processors: `DocxProcessor`, `PdfProcessor`, `ExcelParser`

4. **Presentation Layer** (`renderer/src/`)
   - React components with Zustand stores
   - IPC communication via preload scripts

### Key Design Decisions

- **Offline-First**: All operations work without network connectivity
- **Local Storage**: SQLite database with local file storage
- **In-Process Queue**: p-queue for document generation (no Redis)
- **Centralized Logging**: Structured logger with multiple namespaces

## Setup

### 1. Install Dependencies

```bash
npm install
```

This will automatically:
- Install all npm packages
- Rebuild native modules for Electron (`electron-builder install-app-deps`)
- Generate Prisma client (`prisma generate`)

### 2. Download LibreOffice Portable

LibreOffice Portable is required for offline PDF conversion (~150MB).

1. Download from [PortableApps.com](https://portableapps.com/apps/office/libreoffice_portable)
2. Run the installer and extract to `resources/libreoffice-portable/`
3. Verify the structure:
   ```
   resources/libreoffice-portable/
   └── App/
       └── libreoffice/
           └── program/
               └── soffice.exe
   ```

**Note:** LibreOffice Portable is not included in the repository due to its size.

## Development

### Run in Development Mode

```bash
# Start Vite dev server and Electron together
npm run electron:dev
```

This will:
1. Compile TypeScript for Electron
2. Start Vite development server
3. Launch Electron when the server is ready

### Compile TypeScript Only

```bash
npm run electron:compile
```

### Run Tests

```bash
# Run all tests (82 tests)
npm run test:run

# Run tests in watch mode
npm test

# Run with coverage
npm run test:coverage
```

**Test Suites:**
- Unit tests: Use cases, stores (54 tests)
- Integration tests: Queue batch (1000+ rows), offline generation (28 tests)

### Lint Code

```bash
npm run lint
```

## Building

### Build Windows Installer

```bash
npm run electron:build
```

This will:
1. Compile Electron TypeScript code
2. Build the Vite renderer
3. Create Windows installer (NSIS) and ZIP

**Output:** `dist-electron/Templify-Setup-{version}.exe`

### Build Unpacked (for testing)

```bash
npm run electron:build:dir
```

Creates an unpacked build in `dist-electron/win-unpacked/` for testing without installation.

### Cross-Platform Build Notes

Building on Linux for Windows is supported with limitations:
- Uses `signAndEditExecutable: false` in electron-builder.yml
- A beforeBuild hook creates placeholder directories for sharp optional dependencies
- Native modules (better-sqlite3, sharp) are rebuilt for Windows target

## Build Output

After a successful build:

```
dist-electron/
├── Templify-Setup-0.1.0.exe    # Windows NSIS installer (~250-300MB)
├── Templify-0.1.0-win.zip      # Portable ZIP version
├── win-unpacked/               # Unpacked app (when using :dir)
└── builder-effective-config.yaml
```

## Installer Features

- **NSIS Installer** with custom installation directory
- **Desktop shortcut** and Start Menu entry
- **Bundled LibreOffice** for offline PDF conversion
- **SQLite database** stored in user's AppData
- **Offline operation** - no internet required

## Testing the Build

### Automated Tests (Pre-build)

```bash
# Verify all tests pass before building
npm run test:run
```

**Expected:** 82 tests passing

### Manual Testing Checklist

#### Fresh Install
- [ ] Run installer on clean Windows machine (no Node.js/Office)
- [ ] Verify installation completes without errors
- [ ] Check desktop and Start Menu shortcuts

#### Core Functionality
- [ ] App launches successfully
- [ ] Upload DOCX template
- [ ] Upload Excel file (XLSX)
- [ ] Create placeholder mapping
- [ ] Generate documents (DOCX output)
- [ ] PDF conversion works (LibreOffice integration)
- [ ] Download generated documents

#### Offline Mode
- [ ] Disconnect network
- [ ] Create new template (upload DOCX)
- [ ] Create new Excel file
- [ ] Create mapping
- [ ] Generate documents
- [ ] Verify all PDFs created correctly

#### Performance
- [ ] Test with 100+ row Excel file
- [ ] Test with 1000+ row Excel file
- [ ] Monitor memory usage during large batch

#### Cleanup
- [ ] Uninstaller removes all files
- [ ] AppData directory cleaned up

## Troubleshooting

### Build Fails with Native Module Errors

```bash
# Rebuild native modules for Electron
npm run postinstall

# Or manually rebuild
npx electron-builder install-app-deps
```

### LibreOffice Not Found

Ensure LibreOffice Portable is extracted correctly:
```bash
# Windows
dir resources\libreoffice-portable\App\libreoffice\program\soffice.exe

# Linux (for verification)
ls resources/libreoffice-portable/App/libreoffice/program/soffice.exe
```

### TypeScript Compilation Errors

```bash
# Check for Electron TypeScript errors
npx tsc -p electron/tsconfig.json --noEmit

# Check for shared code errors
npx tsc --noEmit
```

### Vite/Renderer Build Errors

```bash
# Build renderer separately to see errors
npm run build:renderer

# Check for lint errors
npm run lint
```

### Tests Failing

```bash
# Run specific test file
npm run test:run -- tests/unit/use-cases/generate-documents.test.ts

# Run with verbose output
npm test -- --reporter=verbose
```

### Database Issues

```bash
# Regenerate Prisma client
npx prisma generate

# Reset database (development only)
rm -rf ~/.config/Templify/  # Linux
# or
del %APPDATA%\Templify\     # Windows
```

## Environment Variables

For development, you can configure:

| Variable | Description | Default |
|----------|-------------|---------|
| `LIBREOFFICE_PATH` | Path to LibreOffice (dev only) | System installation |
| `DATABASE_PATH` | SQLite database location | AppData/Templify |
| `UPLOAD_DIR` | File storage location | AppData/Templify/storage |
| `LOG_LEVEL` | Logging verbosity | `info` |

## Logging

The application uses a centralized logging system with namespaces:

- `api`: API/IPC handler operations
- `db`: Database operations
- `storage`: File storage operations
- `queue`: Job queue operations
- `generation`: Document generation
- `ui`: Frontend operations

Logs are written to:
- Console (development)
- `%APPDATA%/Templify/logs/` (production)

## Database

Uses SQLite via Prisma:

```bash
# View schema
cat prisma/schema.prisma

# Create migration (after schema changes)
npx prisma migrate dev --name description

# Generate client
npx prisma generate
```

**Tables:**
- `Template`: DOCX templates with placeholders
- `Mapping`: Placeholder to Excel column mappings
- `ExcelFile`: Uploaded Excel files
- `GenerationJob`: Document generation jobs
- `GeneratedDocument`: Generated PDF/DOCX files
- `NotificationQueue`: Pending email notifications

## Future Enhancements

- [ ] Auto-updater (electron-updater)
- [ ] Code signing (Windows Authenticode)
- [ ] macOS and Linux builds
- [ ] Installer branding and EULA
- [ ] Dark mode support
- [ ] Multi-language support
