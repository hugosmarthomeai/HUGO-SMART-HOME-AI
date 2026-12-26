export type OtpPurpose = 'register' | 'reset_password' | 'change_phone' | 'mfa';

export interface OtpDeliveryResult {
  delivered: boolean;
  provider: string;
  dev_code?: string;
}

export interface OtpProvider {
  readonly name: string;
  send(phoneE164: string, code: string, purpose: OtpPurpose): Promise<OtpDeliveryResult>;
}

export function assertOtpProviderSafe(appEnv: string, otpProvider: string): void {
  if (otpProvider === 'mock' && appEnv !== 'development') {
    throw new Error('SECURITY_VIOLATION: mock OTP provider is strictly forbidden outside development');
  }
}

class MockOtpProvider implements OtpProvider {
  readonly name = 'mock';
  private readonly appEnv: string;

  constructor(appEnv: string) {
    this.appEnv = appEnv;
  }

  async send(_phoneE164: string, code: string, _purpose: OtpPurpose): Promise<OtpDeliveryResult> {
    assertOtpProviderSafe(this.appEnv, this.name);
    return {
      delivered: true,
      provider: this.name,
      dev_code: code,
    };
  }
}

class DisabledOtpProvider implements OtpProvider {
  readonly name = 'disabled';

  async send(): Promise<OtpDeliveryResult> {
    throw new Error('OTP_PROVIDER_NOT_CONFIGURED: Chưa kích hoạt nhà cung cấp OTP thật cho môi trường này');
  }
}

export function resolveOtpProvider(appEnv: string, otpProvider: string): OtpProvider {
  assertOtpProviderSafe(appEnv, otpProvider);
  if (otpProvider === 'mock') return new MockOtpProvider(appEnv);
  return new DisabledOtpProvider();
}
