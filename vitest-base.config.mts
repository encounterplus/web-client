import { defineConfig } from 'vitest/config';

// Merged by the Angular unit-test builder (angular.json → test → runnerConfig).
export default defineConfig({
  test: {
    // Jasmine undid every spyOn after each test; keep that, so a stubbed Date.now can't leak into later tests
    restoreMocks: true,
  },
});
