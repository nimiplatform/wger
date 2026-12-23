export interface WgerSessionLifecycleOptions {
  readonly onClearCredentials?: () => Promise<void> | void;
  readonly resetRenderer: () => void;
}

export interface WgerSessionLifecycleController {
  readonly onSessionInvalidated: () => void;
}

export function createWgerSessionLifecycleHandlers(
  options: WgerSessionLifecycleOptions,
): WgerSessionLifecycleController {
  return {
    onSessionInvalidated(): void {
      void Promise.resolve(options.onClearCredentials?.()).finally(() => {
        options.resetRenderer();
      });
    },
  };
}
