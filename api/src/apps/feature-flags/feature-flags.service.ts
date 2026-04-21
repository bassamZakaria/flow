import { Injectable } from '@nestjs/common';
import { getEnv } from '@/environments';
import { FLAG_CATALOGUE } from './flag-catalogue';

@Injectable()
export class FeatureFlagsService {
  getEffective(): Record<string, boolean> {
    const env = getEnv();
    return Object.fromEntries(
      FLAG_CATALOGUE.map((f) => {
        const raw = (env as unknown as Record<string, unknown>)[f.envVar];
        const value = typeof raw === 'boolean' ? raw : f.defaultValue;
        return [f.key, value];
      }),
    );
  }

  getGoogleClientId(): string | undefined {
    const env = getEnv();
    return env.FEATURE_AUTH_ENABLED ? env.GOOGLE_CLIENT_ID || undefined : undefined;
  }
}
