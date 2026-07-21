package com.interviewace.community;

import com.interviewace.community.domain.Post;
import com.interviewace.community.domain.PostType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PostRepository extends JpaRepository<Post, Long> {

    /**
     * Atomic vote-count adjustment (clamped at 0). Concurrent votes on the
     * same post serialise on the row instead of racing a read-modify-write
     * through the entity and silently losing increments.
     */
    // flushAutomatically is REQUIRED: vote() saves the PostVote row and then
    // calls this. Without flushing first, clearAutomatically discards the
    // still-pending vote INSERT — the count would rise but no vote row would
    // persist, so the one-vote-per-user toggle could never find it and every
    // like just stacked the count.
    @org.springframework.data.jpa.repository.Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("UPDATE Post p SET p.upvoteCount = CASE WHEN p.upvoteCount + :delta < 0 THEN 0 ELSE p.upvoteCount + :delta END WHERE p.id = :id")
    int adjustUpvoteCount(@Param("id") Long id, @Param("delta") int delta);

    Page<Post> findByPostTypeOrderByCreatedAtDesc(PostType type, Pageable pageable);

    Page<Post> findAllByOrderByUpvoteCountDescCreatedAtDesc(Pageable pageable);

    Page<Post> findAllByOrderByCreatedAtDesc(Pageable pageable);

    @Query("""
        SELECT p FROM Post p JOIN p.tags t
        WHERE lower(t) = lower(:tag)
        ORDER BY p.createdAt DESC
        """)
    Page<Post> findByTag(@Param("tag") String tag, Pageable pageable);

    Page<Post> findByAuthorIdOrderByCreatedAtDesc(Long authorId, Pageable pageable);

    @Query("""
        SELECT p FROM Post p
        WHERE lower(p.title) LIKE lower(concat('%', :q, '%'))
           OR lower(p.body)  LIKE lower(concat('%', :q, '%'))
        ORDER BY p.createdAt DESC
        """)
    Page<Post> search(@Param("q") String q, Pageable pageable);

    /** [tag, postCount] pairs for posts since the cutoff — feeds Trending tags. */
    @Query("""
        SELECT t, COUNT(p) FROM Post p JOIN p.tags t
        WHERE p.createdAt > :since
        GROUP BY t ORDER BY COUNT(p) DESC
        """)
    java.util.List<Object[]> trendingTags(@Param("since") java.time.Instant since, Pageable pageable);

    /** [authorId, postCount, upvotesReceived] since the cutoff — feeds Top contributors. */
    @Query("""
        SELECT p.authorId, COUNT(p), COALESCE(SUM(p.upvoteCount), 0) FROM Post p
        WHERE p.createdAt > :since
        GROUP BY p.authorId
        """)
    java.util.List<Object[]> authorActivity(@Param("since") java.time.Instant since);
}
