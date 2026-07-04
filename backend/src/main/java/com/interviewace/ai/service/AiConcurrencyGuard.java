package com.interviewace.ai.service;

import com.interviewace.common.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * Bounds how many request threads may be parked in blocking AI-provider
 * calls at once (each call can block for up to 45s). Without this cap a
 * burst of concurrent interviews could exhaust Tomcat's whole thread pool
 * and take down unrelated endpoints. Beyond the cap, callers get a fast
 * 503 with backpressure instead of queueing indefinitely.
 */
@Component
public class AiConcurrencyGuard {

    private final Semaphore permits;
    private final long acquireWaitMs;

    public AiConcurrencyGuard(
            @Value("${interviewace.ai.max-concurrent-calls:32}") int maxConcurrent,
            @Value("${interviewace.ai.acquire-wait-ms:2000}") long acquireWaitMs) {
        this.permits = new Semaphore(maxConcurrent, true);
        this.acquireWaitMs = acquireWaitMs;
    }

    public <T> T run(Supplier<T> call) {
        boolean acquired;
        try {
            acquired = permits.tryAcquire(acquireWaitMs, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw ApiException.serviceUnavailable("The AI interviewer is busy — please retry in a moment.");
        }
        if (!acquired) {
            throw ApiException.serviceUnavailable("The AI interviewer is at capacity — please retry in a moment.");
        }
        try {
            return call.get();
        } finally {
            permits.release();
        }
    }
}
