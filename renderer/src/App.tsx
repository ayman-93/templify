import { Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@/components/ThemeProvider';
import { Toaster } from '@/components/ui/sonner';
import Header from '@/components/navigation/Header';
import Footer from '@/components/navigation/Footer';
import { QuickApplyPanel } from '@/components/quick-apply';

// Pages
import Home from '@/pages/Home';
import Templates from '@/pages/Templates';
import Excel from '@/pages/Excel';
import Mappings from '@/pages/Mappings';
import Documents from '@/pages/Documents';
import DocumentDetail from '@/pages/DocumentDetail';
import Settings from '@/pages/Settings';

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <div className="min-h-screen flex flex-col">
        {/* Decorative Background Elements - applies to all pages */}
        <div className="fixed inset-0 bg-background overflow-hidden pointer-events-none z-0">
          <div className="absolute inset-0 opacity-50 dark:opacity-20">
            <div className="absolute -top-1/2 -right-1/2 w-full h-full bg-gradient-to-br from-purple-400/20 to-cyan-400/20 rounded-full blur-3xl"></div>
            <div className="absolute -bottom-1/2 -left-1/2 w-full h-full bg-gradient-to-tr from-indigo-400/20 to-purple-400/20 rounded-full blur-3xl"></div>
          </div>
        </div>

        <Header />
        <main className="flex-1 relative z-10">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/excel" element={<Excel />} />
            <Route path="/mappings" element={<Mappings />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/documents/:jobId" element={<DocumentDetail />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
        <QuickApplyPanel />
        <Footer />
      </div>
      <Toaster richColors closeButton position="top-right" />
    </ThemeProvider>
  );
}
