import type React from 'react';

export const VINACORE_CONSENT_POLICY_VERSION: string;
export function validateVinaConsentState(consentProfileAndLogin: boolean): { valid: boolean; message: string | null };
export function submitVinaConsent(
  apiBase: string,
  payload: {
    userId?: string | null;
    email: string;
    fullName: string;
    phone?: string | null;
    role?: string | null;
    systemCode?: string | null;
    consentProfileAndLogin: boolean;
    consentPreferencesAndAiHistory: boolean;
    policyVersion?: string | null;
  }
): Promise<any>;

export function VinaConsentCheckbox(props: {
  consentProfileAndLogin?: boolean;
  consentPreferencesAndAiHistory?: boolean;
  onChangeTier1?: (checked: boolean) => void;
  onChangeTier2?: (checked: boolean) => void;
  onChange?: (val: { consentProfileAndLogin: boolean; consentPreferencesAndAiHistory: boolean }) => void;
  showError?: boolean;
  policyVersion?: string;
  disabled?: boolean;
}): React.ReactElement;

export function VinaCopilotDrawer(props: {
  apiBase?: string;
  botName?: string;
  roleLabel?: string;
  providerLabel?: string;
  suggestedPrompts?: string[];
  welcomeMessage?: string;
  authToken?: string | null;
  defaultOpen?: boolean;
  onActionConfirmed?: (data: any) => void;
}): React.ReactElement;
