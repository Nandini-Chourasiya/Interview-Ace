package com.interviewace.community;

import com.interviewace.community.domain.PostComment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostCommentRepository extends JpaRepository<PostComment, Long> {
    Page<PostComment> findByPostIdOrderByCreatedAtAsc(Long postId, Pageable pageable);
    long countByPostId(Long postId);

    /** [authorId, commentCount] since the cutoff — feeds Top contributors. */
    @org.springframework.data.jpa.repository.Query("""
        SELECT c.authorId, COUNT(c) FROM PostComment c
        WHERE c.createdAt > :since
        GROUP BY c.authorId
        """)
    java.util.List<Object[]> commenterActivity(@org.springframework.data.repository.query.Param("since") java.time.Instant since);
}
