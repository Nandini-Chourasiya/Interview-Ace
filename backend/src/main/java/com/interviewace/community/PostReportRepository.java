package com.interviewace.community;

import com.interviewace.community.domain.PostReport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PostReportRepository extends JpaRepository<PostReport, Long> {
    List<PostReport> findByStatusOrderByCreatedAtDesc(PostReport.Status status);
    List<PostReport> findAllByOrderByCreatedAtDesc();
    List<PostReport> findByPostIdAndStatus(Long postId, PostReport.Status status);
    List<PostReport> findByCommentIdAndStatus(Long commentId, PostReport.Status status);
}
