package com.interviewace.gd.dto;

import com.interviewace.gd.domain.GdTopic;

public record GdTopicDto(Long id, String title, String category) {
    public static GdTopicDto from(GdTopic t) {
        return new GdTopicDto(t.getId(), t.getTitle(), t.getCategory());
    }
}
