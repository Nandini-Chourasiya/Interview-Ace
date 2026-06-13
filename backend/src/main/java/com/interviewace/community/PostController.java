package com.interviewace.community;

import com.interviewace.community.domain.PostType;
import com.interviewace.community.dto.*;
import com.interviewace.security.CurrentUser;
import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/posts")
public class PostController {

    private final PostService posts;

    public PostController(PostService posts) {
        this.posts = posts;
    }

    /** Public list. Optional auth gives back `myVote` per row. */
    @GetMapping
    public ResponseEntity<Page<PostSummaryDto>> list(@RequestParam(required = false) PostType type,
                                                     @RequestParam(required = false) String tag,
                                                     @RequestParam(required = false) String sort,
                                                     @RequestParam(required = false) String q,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "20") int size) {
        if (size > 100) size = 100;
        return ResponseEntity.ok(posts.list(viewerId(), type, tag, sort, q, page, size));
    }

    /** Tags ranked by recent post activity — drives the Trending tags sidebar. */
    @GetMapping("/trending-tags")
    public ResponseEntity<java.util.List<java.util.Map<String, Object>>> trendingTags(
            @RequestParam(defaultValue = "8") int limit) {
        return ResponseEntity.ok(posts.trendingTags(limit));
    }

    /** Users ranked by recent community activity — drives Top contributors. */
    @GetMapping("/top-contributors")
    public ResponseEntity<java.util.List<java.util.Map<String, Object>>> topContributors(
            @RequestParam(defaultValue = "5") int limit) {
        return ResponseEntity.ok(posts.topContributors(limit));
    }

    @GetMapping("/{id}")
    public ResponseEntity<PostDetailDto> detail(@PathVariable Long id) {
        return ResponseEntity.ok(posts.detail(viewerId(), id));
    }

    @PostMapping
    public ResponseEntity<PostDetailDto> create(@Valid @RequestBody CreatePostDto dto) {
        return ResponseEntity.ok(posts.create(CurrentUser.id(), dto));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PostDetailDto> update(@PathVariable Long id,
                                                @Valid @RequestBody UpdatePostDto dto) {
        return ResponseEntity.ok(posts.update(CurrentUser.id(), id, dto));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        posts.delete(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/comments")
    public ResponseEntity<Page<CommentDto>> comments(@PathVariable Long id,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "50") int size) {
        if (size > 200) size = 200;
        return ResponseEntity.ok(posts.listComments(id, page, size));
    }

    @PostMapping("/{id}/comments")
    public ResponseEntity<CommentDto> addComment(@PathVariable Long id,
                                                 @Valid @RequestBody CreateCommentDto dto) {
        return ResponseEntity.ok(posts.addComment(CurrentUser.id(), id, dto));
    }

    @PostMapping("/{id}/vote")
    public ResponseEntity<VoteResultDto> vote(@PathVariable Long id,
                                              @Valid @RequestBody VoteRequestDto dto) {
        return ResponseEntity.ok(posts.vote(CurrentUser.id(), id, dto.value()));
    }

    /** Returns the viewer id if authenticated, else null (public list still works). */
    private Long viewerId() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) return null;
        Object p = auth.getPrincipal();
        return (p instanceof AuthenticatedPrincipal ap) ? ap.id() : null;
    }
}
