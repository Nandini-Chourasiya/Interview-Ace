package com.interviewace.community;

import com.interviewace.community.domain.PostVote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.Set;

public interface PostVoteRepository extends JpaRepository<PostVote, PostVote.Key> {
    Optional<PostVote> findByPostIdAndUserId(Long postId, Long userId);
    Set<PostVote> findByUserIdAndPostIdIn(Long userId, Iterable<Long> postIds);
}
