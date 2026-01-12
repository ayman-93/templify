/**
 * WhatsApp Settings Component
 *
 * Handles WhatsApp authentication via QR code scanning and connection status.
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  MessageCircle,
  QrCode,
  CheckCircle2,
  XCircle,
  Loader2,
  LogOut,
  Send,
  Phone,
  RefreshCw,
} from 'lucide-react';
import { useNotification } from '@/hooks/use-notification';
import { ipc } from '@/lib/ipc';
import { loggers } from '@shared/utils/logger';

// ============================================================================
// Types
// ============================================================================

interface WhatsAppStatus {
  isConnected: boolean;
  phoneNumber: string | null;
  qrCode: string | null;
  isInitializing: boolean;
}

type ConnectionState = 'idle' | 'scanning' | 'connected' | 'error';

// ============================================================================
// Component
// ============================================================================

export function WhatsAppSettings() {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [isLoading, setIsLoading] = useState(true);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const { t } = useTranslation();
  const { success, error: showError } = useNotification();

  // Fetch initial status
  const fetchStatus = useCallback(async () => {
    try {
      const data = await ipc.whatsapp.getStatus<WhatsAppStatus>();
      setStatus(data);

      if (data.isConnected) {
        setConnectionState('connected');
      } else if (data.isInitializing || data.qrCode) {
        setConnectionState('scanning');
      } else {
        setConnectionState('idle');
      }
    } catch (err) {
      loggers.whatsapp.error('Failed to get WhatsApp status', { error: err });
      setConnectionState('error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Subscribe to WhatsApp events
  useEffect(() => {
    // QR code received
    const unsubQR = ipc.events.onWhatsAppQR((data) => {
      setStatus((prev) => (prev ? { ...prev, qrCode: data.qrCode } : null));
      setConnectionState('scanning');
    });

    // Connected
    const unsubConnected = ipc.events.onWhatsAppConnected((data) => {
      setStatus((prev) =>
        prev
          ? { ...prev, isConnected: true, phoneNumber: data.phoneNumber, qrCode: null, isInitializing: false }
          : null
      );
      setConnectionState('connected');
      success(t('settings.whatsappConnected'));
    });

    // Disconnected
    const unsubDisconnected = ipc.events.onWhatsAppDisconnected((data) => {
      setStatus((prev) =>
        prev
          ? { ...prev, isConnected: false, phoneNumber: null, qrCode: null, isInitializing: false }
          : null
      );
      setConnectionState('idle');
      if (data.reason !== 'manual') {
        showError(`WhatsApp disconnected: ${data.reason}`);
      }
    });

    return () => {
      unsubQR();
      unsubConnected();
      unsubDisconnected();
    };
  }, [success, showError, t]);

  // Start authentication
  const handleStartAuth = async () => {
    setConnectionState('scanning');
    setTestResult(null);
    try {
      await ipc.whatsapp.startAuth();
    } catch (err) {
      setConnectionState('error');
      showError(err instanceof Error ? err.message : t('settings.authError'));
    }
  };

  // Disconnect
  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    try {
      await ipc.whatsapp.disconnect();
      setStatus((prev) =>
        prev
          ? { ...prev, isConnected: false, phoneNumber: null, qrCode: null }
          : null
      );
      setConnectionState('idle');
      success(t('settings.whatsappDisconnected'));
    } catch (err) {
      showError(err instanceof Error ? err.message : t('settings.disconnectError'));
    } finally {
      setIsDisconnecting(false);
    }
  };

  // Send test message
  const handleTestSend = async () => {
    if (!testPhone.trim()) {
      showError(t('settings.enterPhone'));
      return;
    }

    setIsSendingTest(true);
    setTestResult(null);
    try {
      await ipc.whatsapp.testSend<{ message: string }>(testPhone);
      setTestResult({ success: true, message: t('settings.testMessageSent') });
      success(t('settings.testMessageSent'));
    } catch (err) {
      const message = err instanceof Error ? err.message : t('settings.testMessageError');
      setTestResult({ success: false, message });
      showError(message);
    } finally {
      setIsSendingTest(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Connection Status Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            {t('settings.whatsappConnection')}
          </CardTitle>
          <CardDescription>
            {t('settings.whatsappDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Status Display */}
          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
            <div className="flex items-center gap-3">
              {connectionState === 'connected' ? (
                <>
                  <div className="h-3 w-3 rounded-full bg-green-500 animate-pulse" />
                  <div>
                    <p className="font-medium">{t('common.connected')}</p>
                    <p className="text-sm text-muted-foreground">
                      {status?.phoneNumber ? `+${status.phoneNumber}` : t('settings.phoneNumber')}
                    </p>
                  </div>
                </>
              ) : connectionState === 'scanning' ? (
                <>
                  <div className="h-3 w-3 rounded-full bg-yellow-500 animate-pulse" />
                  <div>
                    <p className="font-medium">{t('settings.waitingForScan')}</p>
                    <p className="text-sm text-muted-foreground">
                      {t('settings.scanQrCode')}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="h-3 w-3 rounded-full bg-gray-400" />
                  <div>
                    <p className="font-medium">{t('common.notConnected')}</p>
                    <p className="text-sm text-muted-foreground">
                      {t('settings.clickToConnect')}
                    </p>
                  </div>
                </>
              )}
            </div>
            <Badge
              variant={connectionState === 'connected' ? 'default' : 'secondary'}
              className={connectionState === 'connected' ? 'bg-green-500' : ''}
            >
              {connectionState === 'connected' ? t('common.online') : connectionState === 'scanning' ? t('common.scanning') : t('common.offline')}
            </Badge>
          </div>

          {/* QR Code Display */}
          {connectionState === 'scanning' && status?.qrCode && (
            <div className="flex flex-col items-center p-6 border rounded-lg bg-white">
              <QrCode className="h-6 w-6 mb-4 text-muted-foreground" />
              <img
                src={status.qrCode}
                alt={t('settings.qrCodeAlt')}
                className="w-64 h-64"
              />
              <p className="mt-4 text-sm text-muted-foreground text-center">
                {t('settings.openWhatsappScan')}
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={fetchStatus}
              >
                <RefreshCw className="h-4 w-4 me-2" />
                {t('settings.refreshQrCode')}
              </Button>
            </div>
          )}

          {/* Waiting for QR */}
          {connectionState === 'scanning' && !status?.qrCode && (
            <div className="flex flex-col items-center p-6 border rounded-lg">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mb-4" />
              <p className="text-sm text-muted-foreground">
                {t('settings.generatingQrCode')}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3">
            {connectionState === 'connected' ? (
              <Button
                variant="destructive"
                onClick={handleDisconnect}
                disabled={isDisconnecting}
              >
                {isDisconnecting ? (
                  <Loader2 className="h-4 w-4 me-2 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4 me-2" />
                )}
                {t('common.disconnect')}
              </Button>
            ) : connectionState === 'scanning' ? (
              <Button
                variant="outline"
                onClick={() => {
                  setConnectionState('idle');
                  setStatus((prev) =>
                    prev ? { ...prev, qrCode: null, isInitializing: false } : null
                  );
                }}
              >
                {t('common.cancel')}
              </Button>
            ) : (
              <Button onClick={handleStartAuth}>
                <QrCode className="h-4 w-4 me-2" />
                {t('whatsapp.connectWhatsapp')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Test Message Card - Only show when connected */}
      {connectionState === 'connected' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="h-5 w-5" />
              {t('settings.testConnectionTitle')}
            </CardTitle>
            <CardDescription>
              {t('settings.testConnectionDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-3">
              <div className="flex-1">
                <Label htmlFor="testPhone" className="sr-only">
                  {t('settings.phoneNumber')}
                </Label>
                <div className="relative">
                  <Phone className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="testPhone"
                    placeholder={t('settings.phoneNumberPlaceholder')}
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    className="ps-9"
                  />
                </div>
              </div>
              <Button
                onClick={handleTestSend}
                disabled={isSendingTest || !testPhone.trim()}
              >
                {isSendingTest ? (
                  <Loader2 className="h-4 w-4 me-2 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 me-2" />
                )}
                {t('settings.sendTest')}
              </Button>
            </div>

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

            <p className="text-xs text-muted-foreground">
              {t('settings.phoneNumberHelp')}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Help Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('whatsapp.howItWorks')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
            <li>{t('whatsapp.step1Desc')}</li>
            <li>{t('whatsapp.step2Desc')}</li>
            <li>{t('whatsapp.step3Desc')}</li>
            <li>{t('settings.step4')}</li>
          </ol>
          <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-950 rounded-lg">
            <p className="text-sm text-yellow-700 dark:text-yellow-300">
              <strong>{t('common.info')}:</strong> {t('settings.sessionNote')}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
