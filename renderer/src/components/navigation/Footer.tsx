import { useTranslation } from 'react-i18next';
import { Mail, Phone } from 'lucide-react';

export default function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="bg-background border-t border-border py-4 mt-auto  relative z-10">
      <div className="container mx-auto px-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-muted-foreground">
          {/* Developer Credit */}
          <p>
            {t('footer.developedBy')}{' '}
            <span className="font-medium text-foreground">Ayman Almatrudi</span>
          </p>

          {/* Contact Links */}
          <div className="flex items-center gap-4">
            <a
              href="mailto:aymanfaisal.cs@gmail.com"
              className="flex items-center gap-1.5 hover:text-violet-600 transition-colors"
              title={t('footer.email')}
            >
              <Mail className="h-4 w-4" />
              <span className="hidden sm:inline">aymanfaisal.cs@gmail.com</span>
            </a>
            <a
              href="tel:+966582012212"
              className="flex items-center gap-1.5 hover:text-violet-600 transition-colors"
              title={t('footer.phone')}
            >
              <Phone className="h-4 w-4" />
              <span className="hidden sm:inline">0503886224</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
