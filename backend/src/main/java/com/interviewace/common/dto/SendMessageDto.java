package com.interviewace.common.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Chat message body for GD rooms and live sessions. The 2000-character cap
 * mirrors the gd_message.body VARCHAR(2000) column — without it an oversized
 * paste would fail at the database insert as a raw 500.
 */
public record SendMessageDto(@NotBlank @Size(max = 2000) String body) {}
