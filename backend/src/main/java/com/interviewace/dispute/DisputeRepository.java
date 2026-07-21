package com.interviewace.dispute;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DisputeRepository extends JpaRepository<Dispute, Long> {
    List<Dispute> findByStatusOrderByCreatedAtDesc(Dispute.Status status);
    List<Dispute> findAllByOrderByCreatedAtDesc();
    List<Dispute> findByRaisedByIdOrderByCreatedAtDesc(Long raisedById);
    boolean existsBySessionIdAndRaisedByIdAndStatusIn(Long sessionId, Long raisedById, List<Dispute.Status> statuses);
}
