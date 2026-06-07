const config: Record<string, any> = {
    middlewares: {
        // Disabled for the hello-world perf baseline: the limiter does a Redis
        // increment on every request (default 30 req / 60s) which would throttle
        // the k6 stress test and isn't comparable to bare Express.
        limiter: false,
        maintenance: false
    }
};

export default config;