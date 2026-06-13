package com.interviewace.stranger.dto;

public record QueueStatus(
    boolean queued,
    String domain,
    int queuePosition,
    int totalWaiting,
    Long sessionId,          // populated when matched
    String roomCode,         // populated when matched
    Long opponentUserId,     // populated when matched
    String opponentName,     // populated when matched
    String opponentAvatarUrl // populated when matched
) {
    public QueueStatus(boolean queued, String domain, int queuePosition, int totalWaiting,
                       Long sessionId, String roomCode) {
        this(queued, domain, queuePosition, totalWaiting, sessionId, roomCode, null, null, null);
    }
}
