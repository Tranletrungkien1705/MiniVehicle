import type React from 'react';

export function VinaWorkflowMap(props: any): React.ReactElement;

export function VinaPageExportProvider(props: { children: React.ReactNode }): React.ReactElement;
export function useVinaPageExportContext(): { exportConfig: any; setExportConfig: (c: any) => void };
export function useVinaPageExport(config: any, deps?: any[]): void;

export function VinaCopilotDrawer(props: {
  apiBase?: string;
  botName?: string;
  roleLabel?: string;
  providerLabel?: string;
  suggestedPrompts?: string[];
  welcomeMessage?: string;
  authToken?: string | null;
  ssoLoginUrl?: string | null;
  defaultOpen?: boolean;
  onActionConfirmed?: (data: any) => void;
}): React.ReactElement;

export function VinaI18nProvider(props: { children?: React.ReactNode; ssoOrigin?: string; defaultLang?: 'vi' | 'en' }): JSX.Element;
export function useVinaI18n(): { lang: 'vi' | 'en'; setLang: (l: 'vi' | 'en') => void; t: (key: string, fallback?: string) => string; config: Record<string, any>; refreshI18n: () => Promise<void> };
export function VinaLanguageSwitcher(props: { style?: React.CSSProperties | null }): JSX.Element;

export function VinaAppRail(props: { activeKey?: string; userInitial?: string; onAvatarClick?: (() => void) | null }): JSX.Element;
export function VinaAppSwitcherButton(): JSX.Element;
export function VinaNotifBell(): JSX.Element;
export function VinaRowDetailHost(): JSX.Element | null;

export function VinaAvatar(props: { src?: string; name?: string; size?: number; shape?: 'circle' | 'rounded' | 'square'; bg?: string; className?: string }): JSX.Element;
export function VinaImageUploader(props: {
  value?: string; onChange?: ((url: string, json?: any) => void) | null; label?: string; placeholder?: string;
  shape?: 'circle' | 'rounded'; size?: number; maxWidth?: number; uploadEndpoint?: string; ownerType?: string;
  ownerId?: string; headers?: Record<string, string>; disabled?: boolean;
}): JSX.Element;
