import { All, Controller, Get, UseGuards } from '@nestjs/common';
import { FeatureFlagGuard, RequireFeatureFlag } from './guards/feature-flag.guard';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'sos-juriste-api',
      timestamp: new Date().toISOString(),
    };
  }

  @All('billing/ping')
  @UseGuards(FeatureFlagGuard)
  @RequireFeatureFlag('BILLING_ENABLED')
  billingPing() {
    return { ok: true, feature: 'BILLING_ENABLED' };
  }

  @All('credits/ping')
  @UseGuards(FeatureFlagGuard)
  @RequireFeatureFlag('CREDITS_ENABLED')
  creditsPing() {
    return { ok: true, feature: 'CREDITS_ENABLED' };
  }

  @All('escrow/ping')
  @UseGuards(FeatureFlagGuard)
  @RequireFeatureFlag('ESCROW_ENABLED')
  escrowPing() {
    return { ok: true, feature: 'ESCROW_ENABLED' };
  }
}
