# Templify - Quick Setup Guide

## 🚀 Quick Start (5 minutes)

### 1. Install Dependencies
```bash
npm install
```

### 2. Set Up Database

**Option A: Local PostgreSQL**
```bash
# Create database
createdb templify

# Update .env with your connection string
DATABASE_URL="postgresql://postgres:password@localhost:5432/templify"
```

**Option B: Docker PostgreSQL**
```bash
docker run --name templify-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=templify \
  -p 5432:5432 \
  -d postgres:15
```

### 3. Run Migrations
```bash
npx prisma generate
npx prisma migrate dev --name init
```

### 4. Start Development Server
```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

## 📝 Create Test Files

### Sample Template (template.docx)
Create a Word document with:
```
Invoice for {{firstName}} {{lastName}}

Dear {{firstName}},

Your invoice amount is ${{amount}}.
Company: {{company}}

Thank you for your business!
```

### Sample Excel File (data.xlsx)
Create an Excel file with:

| First Name | Last Name | Amount | Company |
|------------|-----------|--------|---------|
| John       | Doe       | 150.00 | Acme    |
| Jane       | Smith     | 250.50 | TechCo  |
| Bob        | Johnson   | 99.99  | Widgets |

## ✅ Test the Workflow

### Step 1: Upload Template
1. Go to "Upload Files" tab
2. Enter "Invoice Template" as name
3. Upload your template.docx file
4. Click "Upload Template"
5. ✓ You should see extracted placeholders: firstName, lastName, amount, company

### Step 2: Upload Excel Data
1. In the same tab, upload your data.xlsx file
2. Click "Parse Excel File"
3. ✓ You should see columns detected: First Name, Last Name, Amount, Company

### Step 3: Map Placeholders
1. Click "Continue to Mapping" or go to "Map Data" tab
2. Review auto-suggested mappings (should already be correct)
3. Adjust any incorrect mappings using dropdowns
4. Enter a mapping name (e.g., "Invoice Mapping")
5. Click "Save Mapping" (optional)
6. Click "Continue to Generate"

### Step 4: Generate Documents
1. Review the generation summary
2. Click "Generate 3 Documents"
3. Wait for completion (~2-5 seconds)
4. ✓ Success: See statistics (3 generated, 100% success rate, 0 errors)
5. Click "Download All Documents (ZIP)"
6. Extract ZIP and verify documents

## 🛠️ Troubleshooting

### Database Connection Failed
```bash
# Check if PostgreSQL is running
pg_isready

# Test connection
psql -U postgres -d templify
```

### Upload Directory Errors
```bash
# Create upload directories
mkdir -p uploads/templates
mkdir -p uploads/excel
mkdir -p uploads/generated
```

### Prisma Client Not Found
```bash
# Regenerate Prisma client
npx prisma generate
```

### Port 3000 Already in Use
```bash
# Use different port
PORT=3001 npm run dev
```

## 📊 Database Management

### View Data (Prisma Studio)
```bash
npx prisma studio
```

### Reset Database
```bash
npx prisma migrate reset
```

### Create Backup
```bash
pg_dump templify > backup.sql
```

## 🧪 Testing

### Manual Testing Checklist
- [ ] Upload valid .docx template
- [ ] Upload valid .xlsx file
- [ ] Auto-mapping suggests correct columns
- [ ] Manual mapping adjustment works
- [ ] Save mapping creates database record
- [ ] Generate documents creates files
- [ ] ZIP download contains all files
- [ ] Error handling shows helpful messages

### Test with Invalid Files
- [ ] Upload .doc (old format) - should show error
- [ ] Upload Excel with no headers - should show error
- [ ] Upload template with no placeholders - should work
- [ ] Generate with unmapped placeholders - should show error

## 📁 File Locations

### Uploaded Files
- Templates: `./uploads/templates/`
- Excel files: `./uploads/excel/`
- Generated docs: `./uploads/generated/[jobId]/`

### Database
- Schema: `prisma/schema.prisma`
- Migrations: `prisma/migrations/`

### Components
- File Upload: `src/components/upload/`
- Mapping: `src/components/mapping/`
- Generation: `src/components/generation/`

## 🎯 Common Use Cases

### Invoice Generation
- Template: Invoice with customer details
- Excel: Customer list with amounts
- Output: Personalized invoices

### Certificate Generation
- Template: Certificate with name and achievement
- Excel: Graduate list with details
- Output: Individual certificates

### Letter Generation
- Template: Formal letter with placeholders
- Excel: Recipient information
- Output: Personalized letters

### Report Generation
- Template: Report template with metrics
- Excel: Data for each department
- Output: Department reports

## 🔒 Security Notes

### Production Deployment
1. Change default database password
2. Set proper CORS origins
3. Add file size limits
4. Implement user authentication
5. Use environment-specific configs
6. Enable HTTPS

### File Validation
- Only .docx and .xlsx files accepted
- 10MB file size limit (configurable)
- File type verification
- Malicious content scanning recommended for production

## 📖 Additional Resources

- [Prisma Documentation](https://www.prisma.io/docs)
- [Next.js Documentation](https://nextjs.org/docs)
- [docxtemplater Documentation](https://docxtemplater.com/docs)
- [ExcelJS Documentation](https://github.com/exceljs/exceljs)

## 🤝 Need Help?

Common issues and solutions are in the main README.md

For bugs or feature requests, create an issue in the repository.

---

**Setup Time**: ~5 minutes
**First Test**: ~2 minutes
**Total Time to Working System**: ~7 minutes
