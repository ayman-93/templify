import { Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import Header from '@/components/navigation/header';

// Pages
import Home from '@/pages/Home';
import Templates from '@/pages/Templates';
import Excel from '@/pages/Excel';
import Mappings from '@/pages/Mappings';
import Documents from '@/pages/Documents';
import DocumentDetail from '@/pages/DocumentDetail';

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <div className="min-h-screen bg-background">
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/excel" element={<Excel />} />
          <Route path="/mappings" element={<Mappings />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/documents/:jobId" element={<DocumentDetail />} />
        </Routes>
      </div>
      <Toaster richColors closeButton position="top-right" />
    </ThemeProvider>
  );
}
