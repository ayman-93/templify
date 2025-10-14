'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { FileText, Table2, Home, FileSpreadsheet, FileCheck } from 'lucide-react';
import { ModeToggle } from '@/components/mode-toggle';

export function Header() {
  const pathname = usePathname();

  const navItems = [
    {
      href: '/',
      label: 'Home',
      icon: Home,
      active: pathname === '/',
    },
    {
      href: '/templates',
      label: 'Templates',
      icon: FileText,
      active: pathname === '/templates',
    },
    {
      href: '/mappings',
      label: 'Mappings',
      icon: Table2,
      active: pathname === '/mappings',
    },
    {
      href: '/documents',
      label: 'Documents',
      icon: FileCheck,
      active: pathname.startsWith('/documents'),
    },
    {
      href: '/excel',
      label: 'Excel Files',
      icon: FileSpreadsheet,
      active: pathname === '/excel',
    },
  ];

  return (
    <header className="bg-background border-b border-border sticky top-0 z-50">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center space-x-2">
            <div className="h-8 w-8 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <FileText className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold text-foreground">Templify</span>
          </Link>

          {/* Navigation */}
          <nav className="flex items-center space-x-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href}>
                  <Button
                    variant={item.active ? 'default' : 'ghost'}
                    size="sm"
                    className="flex items-center space-x-2"
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Button>
                </Link>
              );
            })}
            <ModeToggle />
          </nav>
        </div>
      </div>
    </header>
  );
}
