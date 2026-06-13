package com.interviewace.community.dto;

public record VoteResultDto(
    Long postId,
    Integer upvoteCount,
    Short myVote
) {}
