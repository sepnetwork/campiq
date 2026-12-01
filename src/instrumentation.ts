export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startCatalogRefreshWorker } = await import("./lib/catalog-cache");
    startCatalogRefreshWorker();
    const { startProductEnrichmentWorker } = await import("./lib/product-enrichment-queue");
    startProductEnrichmentWorker();
    const { reconcileZibalPayments } = await import("./lib/zibal");
    const runtime = globalThis as typeof globalThis & { campiqPaymentTimer?: ReturnType<typeof setInterval> };
    if (!runtime.campiqPaymentTimer) {
      runtime.campiqPaymentTimer = setInterval(() => {
        void reconcileZibalPayments().catch(() => console.error("[Campiq] Could not reconcile Zibal payments."));
      }, 30_000);
      runtime.campiqPaymentTimer.unref();
    }
  }
}
