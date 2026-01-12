import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Mail,
  Server,
  Lock,
  Save,
  TestTube,
  CheckCircle2,
  XCircle,
  Loader2,
  MessageCircle,
  Languages,
  HardDrive,
} from 'lucide-react';
import { useNotification } from '@/hooks/use-notification';
import { ipc } from '@/lib/ipc';
import { loggers } from '@shared/utils/logger';
import { WhatsAppSettings } from '@/components/settings/WhatsAppSettings';
import { StorageSettings } from '@/components/settings/StorageSettings';
import { useLanguageStore } from '@/store/language.store';
import { languages, type LanguageCode } from '@/i18n';

interface SmtpSettings {
  id?: string;
  name: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  fromEmail: string;
  fromName: string;
  isActive?: boolean;
  lastTestedAt?: string;
}

interface SmtpGetResponse {
  smtpSettings: SmtpSettings | null;
  configured: boolean;
}

interface SmtpTestResponse {
  success: boolean;
  message: string;
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguageStore();
  const [smtpSettings, setSmtpSettings] = useState<SmtpSettings>({
    name: 'Default SMTP',
    host: '',
    port: 587,
    secure: false,
    username: '',
    password: '',
    fromEmail: '',
    fromName: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [hasExistingSettings, setHasExistingSettings] = useState(false);

  const { success, error: showError } = useNotification();

  useEffect(() => {
    fetchSmtpSettings();
  }, []);

  const fetchSmtpSettings = async () => {
    setIsLoading(true);
    try {
      const data = await ipc.smtp.get<SmtpGetResponse>();
      if (data.smtpSettings) {
        setSmtpSettings({
          ...data.smtpSettings,
          password: '', // Don't populate password from server
        });
        setHasExistingSettings(true);
      }
    } catch {
      // No settings yet, use defaults
      loggers.settings.debug('No SMTP settings configured yet');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    // Validate required fields
    if (!smtpSettings.host || !smtpSettings.username || !smtpSettings.fromEmail) {
      showError('Please fill in all required fields');
      return;
    }

    // If updating, require password only if it's being changed
    if (!hasExistingSettings && !smtpSettings.password) {
      showError('Password is required');
      return;
    }

    setIsSaving(true);
    try {
      const dataToSave = {
        ...smtpSettings,
        id: smtpSettings.id,
      };

      // Only include password if it's provided (for updates)
      if (!smtpSettings.password) {
        delete dataToSave.password;
      }

      await ipc.smtp.save(dataToSave);
      success('SMTP settings saved successfully');
      setHasExistingSettings(true);
      // Refresh to get the ID
      await fetchSmtpSettings();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save SMTP settings');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (!smtpSettings.id) {
      showError('Please save settings before testing');
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await ipc.smtp.test<SmtpTestResponse>(smtpSettings.id);
      setTestResult(result);
      if (result.success) {
        success('Connection successful');
      } else {
        showError(result.message);
      }
    } catch (err) {
      setTestResult({
        success: false,
        message: err instanceof Error ? err.message : 'Connection test failed',
      });
    } finally {
      setIsTesting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">{t('settings.title')}</h1>
        <p className="text-muted-foreground mt-2">
          {t('settings.description')}
        </p>
      </div>

      <Tabs defaultValue="smtp" className="space-y-6">
        <TabsList>
          <TabsTrigger value="smtp" className="gap-2">
            <Mail className="h-4 w-4" />
            {t('settings.emailSmtp')}
          </TabsTrigger>
          <TabsTrigger value="whatsapp" className="gap-2">
            <MessageCircle className="h-4 w-4" />
            {t('settings.whatsapp')}
          </TabsTrigger>
          <TabsTrigger value="storage" className="gap-2">
            <HardDrive className="h-4 w-4" />
            {t('settings.storage')}
          </TabsTrigger>
          <TabsTrigger value="language" className="gap-2">
            <Languages className="h-4 w-4" />
            {t('settings.language')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="smtp">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-5 w-5" />
                {t('settings.smtp.title')}
              </CardTitle>
              <CardDescription>
                {t('settings.smtp.description')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Server Settings */}
              <div className="space-y-4">
                <h3 className="text-sm font-medium text-start">{t('settings.smtp.serverSettings')}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="host">{t('settings.smtp.host')} *</Label>
                    <Input
                      id="host"
                      placeholder="smtp.gmail.com"
                      value={smtpSettings.host}
                      onChange={(e) =>
                        setSmtpSettings({ ...smtpSettings, host: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="port">{t('settings.smtp.port')} *</Label>
                    <Input
                      id="port"
                      type="number"
                      placeholder="587"
                      value={smtpSettings.port}
                      onChange={(e) =>
                        setSmtpSettings({ ...smtpSettings, port: parseInt(e.target.value) || 587 })
                      }
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="secure"
                    checked={smtpSettings.secure}
                    onChange={(e) =>
                      setSmtpSettings({ ...smtpSettings, secure: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-gray-300"
                  />
                  <Label htmlFor="secure">{t('settings.smtp.secure')}</Label>
                </div>
              </div>

              <div className="border-t border-border" />

              {/* Authentication */}
              <div className="space-y-4">
                <h3 className="text-sm font-medium flex items-center gap-2 text-start">
                  <Lock className="h-4 w-4" />
                  {t('settings.smtp.authentication')}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="username">{t('settings.smtp.username')} *</Label>
                    <Input
                      id="username"
                      placeholder="your-email@gmail.com"
                      value={smtpSettings.username}
                      onChange={(e) =>
                        setSmtpSettings({ ...smtpSettings, username: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">
                      {t('settings.smtp.password')} {hasExistingSettings ? t('settings.smtp.leaveBlank') : '*'}
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      placeholder={hasExistingSettings ? '••••••••' : t('settings.smtp.enterPassword')}
                      value={smtpSettings.password}
                      onChange={(e) =>
                        setSmtpSettings({ ...smtpSettings, password: e.target.value })
                      }
                    />
                    <p className="text-xs text-muted-foreground text-start">
                      {t('settings.smtp.appPasswordHint')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-border" />

              {/* Sender Info */}
              <div className="space-y-4">
                <h3 className="text-sm font-medium text-start">{t('settings.smtp.senderInfo')}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="fromEmail">{t('settings.smtp.fromEmail')} *</Label>
                    <Input
                      id="fromEmail"
                      placeholder="noreply@yourcompany.com"
                      value={smtpSettings.fromEmail}
                      onChange={(e) =>
                        setSmtpSettings({ ...smtpSettings, fromEmail: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fromName">{t('settings.smtp.fromName')}</Label>
                    <Input
                      id="fromName"
                      placeholder={t('settings.smtp.fromNamePlaceholder')}
                      value={smtpSettings.fromName}
                      onChange={(e) =>
                        setSmtpSettings({ ...smtpSettings, fromName: e.target.value })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-border" />

              {/* Test Result */}
              {testResult && (
                <div
                  className={`p-4 rounded-lg flex items-center gap-3 ${
                    testResult.success
                      ? 'bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300'
                      : 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <XCircle className="h-5 w-5" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-3">
                <Button onClick={handleSave} disabled={isSaving}>
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 me-2 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 me-2" />
                  )}
                  {t('settings.smtp.save')}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleTest}
                  disabled={isTesting || !smtpSettings.id}
                >
                  {isTesting ? (
                    <Loader2 className="h-4 w-4 me-2 animate-spin" />
                  ) : (
                    <TestTube className="h-4 w-4 me-2" />
                  )}
                  {t('settings.smtp.test')}
                </Button>
              </div>

              {/* Quick Setup Guide */}
              <div className="mt-6 p-4 bg-muted rounded-lg text-start">
                <h4 className="font-medium mb-2">{t('settings.smtp.quickSetup')}</h4>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>
                    <strong>{t('settings.smtp.gmail')}:</strong> {t('settings.smtp.gmailSettings')}{' '}
                    <a href="https://support.google.com/accounts/answer/185833" target="_blank" rel="noopener noreferrer" className="text-primary underline">{t('settings.smtp.appPassword')}</a>.
                  </p>
                  <p>
                    <strong>{t('settings.smtp.outlook')}:</strong> {t('settings.smtp.outlookSettings')}
                  </p>
                  <p>
                    <strong>{t('settings.smtp.yahoo')}:</strong> {t('settings.smtp.yahooSettings')}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="whatsapp">
          <WhatsAppSettings />
        </TabsContent>

        <TabsContent value="storage">
          <StorageSettings />
        </TabsContent>

        <TabsContent value="language">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Languages className="h-5 w-5" />
                {t('settings.selectLanguage')}
              </CardTitle>
              <CardDescription>
                {t('settings.languageDescription')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 max-w-md">
                {(Object.keys(languages) as LanguageCode[]).map((langCode) => (
                  <button
                    key={langCode}
                    onClick={() => setLanguage(langCode)}
                    className={`flex items-center justify-between p-4 rounded-lg border transition-colors ${
                      language === langCode
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:bg-muted'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">
                        {langCode === 'ar' ? '🇸🇦' : '🇬🇧'}
                      </span>
                      <div className="text-start">
                        <p className="font-medium">{languages[langCode].nativeName}</p>
                        <p className="text-sm text-muted-foreground">{languages[langCode].name}</p>
                      </div>
                    </div>
                    {language === langCode && (
                      <CheckCircle2 className="h-5 w-5 text-primary" />
                    )}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
