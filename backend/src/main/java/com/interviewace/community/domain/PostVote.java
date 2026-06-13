package com.interviewace.community.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "post_vote")
@IdClass(PostVote.Key.class)
public class PostVote {

    @Id
    @Column(name = "post_id")
    private Long postId;

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "vote_value", nullable = false)
    private short voteValue;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public PostVote() {}

    public PostVote(Long postId, Long userId, short voteValue) {
        this.postId = postId;
        this.userId = userId;
        this.voteValue = voteValue;
    }

    public Long getPostId() { return postId; }
    public Long getUserId() { return userId; }
    public short getVoteValue() { return voteValue; }
    public void setVoteValue(short voteValue) { this.voteValue = voteValue; }
    public Instant getCreatedAt() { return createdAt; }

    public static class Key implements Serializable {
        private Long postId;
        private Long userId;

        public Key() {}
        public Key(Long postId, Long userId) { this.postId = postId; this.userId = userId; }

        @Override public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Key k)) return false;
            return Objects.equals(postId, k.postId) && Objects.equals(userId, k.userId);
        }
        @Override public int hashCode() { return Objects.hash(postId, userId); }
    }
}
