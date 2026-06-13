package com.interviewace.session.dto;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Generic WebRTC signaling envelope. `type` is one of "offer", "answer", "ice".
 * `to` is the recipient userId. `payload` is the raw SDP or ICE candidate.
 */
public record SignalingMessage(
    String type,
    Long fromUserId,
    Long toUserId,
    JsonNode payload
) {}
