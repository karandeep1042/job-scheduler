export function injectFault(point, context = {}) {

    // Never enable fault injection outside development.
    if (process.env.NODE_ENV !== "development") {
        return;
    }

    const configuredPoint = process.env.FAULT_POINT;

    if (!configuredPoint) {
        return;
    }

    if (configuredPoint !== point) {
        return;
    }

    console.error(
        `[Fault Injector] Simulating crash at: ${point}`
    );

    console.error(
        "[Fault Injector] Context:",
        context
    );

    process.exit(1);
}