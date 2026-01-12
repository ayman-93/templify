import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FileText, Table2, Home, FileSpreadsheet, FileCheck, Settings, Menu, X } from 'lucide-react';
import { ModeToggle } from '@/components/ModeToggle';
import { LanguageToggle } from '@/components/LanguageToggle';

export default function Header() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    {
      href: '/',
      label: t('nav.home'),
      icon: Home,
      active: pathname === '/',
    },
    {
      href: '/templates',
      label: t('nav.templates'),
      icon: FileText,
      active: pathname === '/templates',
    },
    {
      href: '/mappings',
      label: t('nav.mappings'),
      icon: Table2,
      active: pathname === '/mappings',
    },
    {
      href: '/documents',
      label: t('nav.documents'),
      icon: FileCheck,
      active: pathname.startsWith('/documents'),
    },
    {
      href: '/excel',
      label: t('nav.excel'),
      icon: FileSpreadsheet,
      active: pathname === '/excel',
    },
    {
      href: '/settings',
      label: t('nav.settings'),
      icon: Settings,
      active: pathname === '/settings',
    },
  ];

  return (
    <header className="bg-background border-b border-border sticky top-0 z-50">
      <div className="container mx-auto px-4">
        <div className="flex items-center h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 me-8">
            <div className="h-8 w-8 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <FileText className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold text-foreground">{t('app.title')}</span>
          </Link>

          {/* Desktop Navigation - Nav Links */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} to={item.href}>
                  <Button
                    variant={item.active ? 'default' : 'ghost'}
                    size="sm"
                    className="flex items-center gap-2"
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Button>
                </Link>
              );
            })}
          </nav>

          {/* Desktop Utilities - pushed to end */}
          <div className="hidden md:flex items-center gap-1 ms-auto">
            <LanguageToggle />
            <ModeToggle />
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center gap-2 md:hidden">
            <LanguageToggle />
            <ModeToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </Button>
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-border py-2 px-2 bg-background">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Button
                      variant={item.active ? 'default' : 'ghost'}
                      size="sm"
                      className="w-full justify-start flex items-center gap-3"
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Button>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
