package com.interviewace.community;

import com.interviewace.common.ApiException;
import com.interviewace.community.domain.Post;
import com.interviewace.community.domain.PostComment;
import com.interviewace.community.domain.PostType;
import com.interviewace.community.domain.PostVote;
import com.interviewace.community.dto.*;
import com.interviewace.notification.NotificationService;
import com.interviewace.notification.domain.NotificationType;
import com.interviewace.user.UserRepository;
import com.interviewace.user.domain.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class PostService {

    private final PostRepository posts;
    private final PostCommentRepository comments;
    private final PostVoteRepository votes;
    private final UserRepository users;
    private final NotificationService notifications;

    public PostService(PostRepository posts,
                       PostCommentRepository comments,
                       PostVoteRepository votes,
                       UserRepository users,
                       NotificationService notifications) {
        this.posts = posts;
        this.comments = comments;
        this.votes = votes;
        this.users = users;
        this.notifications = notifications;
    }

    /* ─────── Posts CRUD ─────── */

    public PostDetailDto create(Long authorId, CreatePostDto dto) {
        Post p = new Post();
        p.setAuthorId(authorId);
        p.setPostType(dto.type());
        p.setTitle(dto.title().trim());
        p.setBody(dto.body().trim());
        p.setTags(normalizeTags(dto.tags()));
        Post saved = posts.save(p);
        return toDetailDto(saved, authorId);
    }

    public PostDetailDto update(Long userId, Long postId, UpdatePostDto dto) {
        Post p = posts.findById(postId).orElseThrow(() -> ApiException.notFound("Post"));
        if (!p.getAuthorId().equals(userId)) {
            throw ApiException.forbidden("Not your post");
        }
        if (dto.title() != null) p.setTitle(dto.title().trim());
        if (dto.body() != null) p.setBody(dto.body().trim());
        if (dto.tags() != null) p.setTags(normalizeTags(dto.tags()));
        return toDetailDto(posts.save(p), userId);
    }

    public void delete(Long userId, Long postId) {
        Post p = posts.findById(postId).orElseThrow(() -> ApiException.notFound("Post"));
        if (!p.getAuthorId().equals(userId)) {
            throw ApiException.forbidden("Not your post");
        }
        posts.delete(p);
    }

    @Transactional(readOnly = true)
    public Page<PostSummaryDto> list(Long viewerId, PostType type, String tag, String sort, String q, int page, int size) {
        Pageable pg = PageRequest.of(page, size);
        Page<Post> result;
        if (q != null && !q.isBlank()) {
            result = posts.search(q.trim(), pg);
        } else if (tag != null && !tag.isBlank()) {
            result = posts.findByTag(tag, pg);
        } else if (type != null) {
            result = posts.findByPostTypeOrderByCreatedAtDesc(type, pg);
        } else if ("top".equalsIgnoreCase(sort)) {
            result = posts.findAllByOrderByUpvoteCountDescCreatedAtDesc(pg);
        } else {
            result = posts.findAllByOrderByCreatedAtDesc(pg);
        }
        return mapSummaries(result, viewerId);
    }

    @Transactional(readOnly = true)
    public PostDetailDto detail(Long viewerId, Long postId) {
        Post p = posts.findById(postId).orElseThrow(() -> ApiException.notFound("Post"));
        return toDetailDto(p, viewerId);
    }

    /* ─────── Comments ─────── */

    public CommentDto addComment(Long authorId, Long postId, CreateCommentDto dto) {
        Post p = posts.findById(postId).orElseThrow(() -> ApiException.notFound("Post"));
        PostComment c = comments.save(new PostComment(postId, authorId, dto.body().trim()));
        p.setCommentCount(p.getCommentCount() + 1);
        posts.save(p);
        if (!p.getAuthorId().equals(authorId)) {
            String replierName = users.findById(authorId).map(User::getName).orElse("Someone");
            notifications.notify(p.getAuthorId(), NotificationType.COMMUNITY_REPLY,
                "New reply on your post", replierName + " replied to \"" + p.getTitle() + "\"",
                "/community?post=" + postId);
        }
        return toCommentDto(c);
    }

    @Transactional(readOnly = true)
    public Page<CommentDto> listComments(Long postId, int page, int size) {
        return comments
            .findByPostIdOrderByCreatedAtAsc(postId, PageRequest.of(page, size))
            .map(this::toCommentDto);
    }

    /* ─────── Votes ─────── */

    public VoteResultDto vote(Long userId, Long postId, int value) {
        if (!posts.existsById(postId)) throw ApiException.notFound("Post");

        // The count is adjusted with an atomic UPDATE (delta applied in SQL)
        // rather than read-modify-write on the entity — two people voting on
        // the same post in the same instant must not lose an increment.
        int delta = 0;
        if (value == 0) {
            // clear vote
            var existing = votes.findByPostIdAndUserId(postId, userId).orElse(null);
            if (existing != null) {
                delta = -existing.getVoteValue();
                votes.delete(existing);
            }
        } else {
            var existing = votes.findByPostIdAndUserId(postId, userId).orElse(null);
            if (existing == null) {
                delta = value;
                votes.save(new PostVote(postId, userId, (short) value));
            } else if (existing.getVoteValue() == value) {
                // Voting the same way twice TOGGLES the vote off — one vote per
                // user, second click cancels. Enforced server-side so a stale
                // client can never stack votes.
                delta = -existing.getVoteValue();
                votes.delete(existing);
            } else {
                delta = value - existing.getVoteValue();
                existing.setVoteValue((short) value);
                votes.save(existing);
            }
        }
        if (delta != 0) posts.adjustUpvoteCount(postId, delta);

        Post fresh = posts.findById(postId).orElseThrow(() -> ApiException.notFound("Post"));
        Short myVote = votes.findByPostIdAndUserId(postId, userId)
            .map(v -> Short.valueOf(v.getVoteValue())).orElse(null);
        return new VoteResultDto(fresh.getId(), fresh.getUpvoteCount(), myVote);
    }

    /* ─────── Sidebar aggregates (computed from real activity, never static) ─────── */

    /** Tags ranked by how many posts used them in the last 14 days. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> trendingTags(int limit) {
        var since = java.time.Instant.now().minus(java.time.Duration.ofDays(14));
        return posts.trendingTags(since, PageRequest.of(0, Math.min(limit, 20))).stream()
            .map(row -> Map.<String, Object>of("tag", row[0], "count", row[1]))
            .toList();
    }

    /** Users ranked by activity in the last 7 days: posts ×10, comments ×5, upvotes received ×2. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> topContributors(int limit) {
        var since = java.time.Instant.now().minus(java.time.Duration.ofDays(7));
        Map<Long, Long> score = new HashMap<>();
        for (Object[] row : posts.authorActivity(since)) {
            Long uid = (Long) row[0];
            score.merge(uid, ((Number) row[1]).longValue() * 10 + ((Number) row[2]).longValue() * 2, Long::sum);
        }
        for (Object[] row : comments.commenterActivity(since)) {
            score.merge((Long) row[0], ((Number) row[1]).longValue() * 5, Long::sum);
        }
        var top = score.entrySet().stream()
            .sorted(Map.Entry.<Long, Long>comparingByValue().reversed())
            .limit(Math.min(limit, 10))
            .toList();
        Map<Long, User> userMap = users.findAllById(top.stream().map(Map.Entry::getKey).toList()).stream()
            .collect(Collectors.toMap(User::getId, u -> u));
        return top.stream()
            .map(e -> {
                User u = userMap.get(e.getKey());
                return Map.<String, Object>of(
                    "userId", e.getKey(),
                    "name", u == null ? "Member" : u.getName(),
                    "avatarUrl", u == null || u.getAvatarUrl() == null ? "" : u.getAvatarUrl(),
                    "role", u == null ? "" : u.getRole().name().toLowerCase(),
                    "points", e.getValue()
                );
            })
            .toList();
    }

    /* ─────────────── helpers ─────────────── */

    private Set<String> normalizeTags(Set<String> in) {
        if (in == null) return new HashSet<>();
        return in.stream()
            .filter(t -> t != null && !t.isBlank())
            .map(t -> t.trim().toLowerCase())
            .limit(6)
            .collect(Collectors.toCollection(HashSet::new));
    }

    private Page<PostSummaryDto> mapSummaries(Page<Post> page, Long viewerId) {
        List<Post> content = page.getContent();
        List<Long> authorIds = content.stream().map(Post::getAuthorId).distinct().toList();
        Map<Long, User> userMap = users.findAllById(authorIds).stream()
            .collect(Collectors.toMap(User::getId, u -> u));

        Map<Long, Short> myVotes = new HashMap<>();
        if (viewerId != null) {
            var vs = votes.findByUserIdAndPostIdIn(viewerId, content.stream().map(Post::getId).toList());
            for (PostVote v : vs) myVotes.put(v.getPostId(), v.getVoteValue());
        }

        List<PostSummaryDto> mapped = content.stream().map(p -> {
            User a = userMap.get(p.getAuthorId());
            return new PostSummaryDto(
                p.getId(), p.getAuthorId(),
                a == null ? null : a.getName(),
                a == null ? null : a.getAvatarUrl(),
                p.getPostType(), p.getTitle(),
                excerpt(p.getBody()),
                p.getUpvoteCount(), p.getCommentCount(),
                p.getTags(), p.getCreatedAt(),
                myVotes.get(p.getId())
            );
        }).toList();
        return new PageImpl<>(mapped, page.getPageable(), page.getTotalElements());
    }

    private PostDetailDto toDetailDto(Post p, Long viewerId) {
        User a = users.findById(p.getAuthorId()).orElse(null);
        Short myVote = (viewerId == null) ? null
            : votes.findByPostIdAndUserId(p.getId(), viewerId)
                .map(v -> Short.valueOf(v.getVoteValue())).orElse(null);
        return new PostDetailDto(
            p.getId(), p.getAuthorId(),
            a == null ? null : a.getName(),
            a == null ? null : a.getAvatarUrl(),
            p.getPostType(), p.getTitle(), p.getBody(),
            p.getUpvoteCount(), p.getCommentCount(),
            p.getTags(),
            p.getCreatedAt(), p.getUpdatedAt(),
            myVote
        );
    }

    private CommentDto toCommentDto(PostComment c) {
        User a = users.findById(c.getAuthorId()).orElse(null);
        return new CommentDto(
            c.getId(), c.getPostId(), c.getAuthorId(),
            a == null ? null : a.getName(),
            a == null ? null : a.getAvatarUrl(),
            c.getBody(), c.getCreatedAt()
        );
    }

    private static String excerpt(String body) {
        if (body == null) return "";
        String oneLine = body.replaceAll("\\s+", " ").trim();
        return oneLine.length() <= 180 ? oneLine : oneLine.substring(0, 180) + "…";
    }
}
