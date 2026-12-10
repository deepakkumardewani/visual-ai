import { test as playwrightTest, expect } from '@playwright/test';

import { API_URL } from '../support/env';
import {
  createCloudinaryRecorder,
  installCloudinaryMock,
  type CloudinaryRecorder,
} from '../support/cloudinaryMock';
import {
  createPaidCallRecorder,
  guardApiRequest,
  installPaidCallRouteGuard,
  paidCallMessage,
  type PaidCallRecorder,
} from '../support/paidCallGuard';

type BaseFixtures = {
  /** Auto fixture: mocks Cloudinary and fails the test if a request reaches the real network. */
  cloudinaryMock: CloudinaryRecorder;
  /** Auto fixture: blocks and fails the test on un-stubbed paid generation requests. */
  paidCallGuard: PaidCallRecorder;
  /** Auto fixture: fulfills POST /logs so no spec ever forwards events to the real API / Axiom. */
  remoteLogsStub: void;
};

type BaseOptions = {
  /** Opt out of the mock and guard, for tests that deliberately talk to real Cloudinary. */
  allowRealCloudinary: boolean;
  /**
   * Opt out of the paid-call guard. Only for tests whose real request is rejected before a job is
   * enqueued (403/validation); explain why in a comment next to the opt-in.
   */
  allowRealPaidCalls: boolean;
};

export const test = playwrightTest.extend<BaseFixtures & BaseOptions>({
  allowRealCloudinary: [false, { option: true }],
  allowRealPaidCalls: [false, { option: true }],

  paidCallGuard: [
    async ({ context, allowRealPaidCalls }, use) => {
      const recorder = createPaidCallRecorder();
      if (allowRealPaidCalls) {
        await use(recorder);
        return;
      }
      await installPaidCallRouteGuard(context, recorder);
      guardApiRequest(context.request, recorder);
      await use(recorder);
      expect(recorder.hits, paidCallMessage(recorder.hits)).toEqual([]);
    },
    { auto: true },
  ],

  // The standalone `request` fixture is its own context, separate from page.request.
  request: async ({ request, paidCallGuard, allowRealPaidCalls }, use) => {
    if (!allowRealPaidCalls) guardApiRequest(request, paidCallGuard);
    await use(request);
  },

  // Context-level, so a spec's own page.route for /logs (page routes win) still takes precedence.
  remoteLogsStub: [
    async ({ context }, use) => {
      await context.route(`${API_URL}/logs`, (route) =>
        route.fulfill({
          status: 204,
          headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
        }),
      );
      await use();
    },
    { auto: true },
  ],

  cloudinaryMock: [
    async ({ context, allowRealCloudinary }, use) => {
      const recorder = createCloudinaryRecorder();
      if (allowRealCloudinary) {
        await use(recorder);
        return;
      }
      await installCloudinaryMock(context, recorder);
      await use(recorder);
      expect(
        recorder.networkHits,
        `Cloudinary requests reached the network:\n${recorder.networkHits.join('\n')}`,
      ).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
