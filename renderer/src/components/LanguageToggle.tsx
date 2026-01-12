import { Languages } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLanguageStore } from '@/store/language.store';
import { languages, type LanguageCode } from '@/i18n';

export function LanguageToggle() {
  const { language, setLanguage } = useLanguageStore();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-9 w-9 px-0">
          <Languages className="h-4 w-4" />
          <span className="sr-only">Toggle language</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {(Object.keys(languages) as LanguageCode[]).map((langCode) => (
          <DropdownMenuItem
            key={langCode}
            onClick={() => setLanguage(langCode)}
            className={language === langCode ? 'bg-accent' : ''}
          >
            <span className="me-2">{languages[langCode].nativeName}</span>
            {language === langCode && (
              <span className="ms-auto text-xs text-muted-foreground">
                ✓
              </span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
