package com.interviewace.settlement;

import com.interviewace.settlement.domain.Settlement;
import com.interviewace.settlement.domain.SettlementStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SettlementRepository extends JpaRepository<Settlement, Long> {

    Optional<Settlement> findBySessionId(Long sessionId);

    /** Friendly pre-check for UTR reuse; the DB UNIQUE constraint is the backstop. */
    boolean existsByUtrIgnoreCase(String utr);

    List<Settlement> findByProfessionalIdOrderByCreatedAtDesc(Long professionalId);

    List<Settlement> findByStatusInOrderByCreatedAtDesc(Collection<SettlementStatus> statuses);

    List<Settlement> findAllByOrderByCreatedAtDesc();

    long countByStatus(SettlementStatus status);

    @Query("SELECT COALESCE(SUM(s.netPaise), 0) FROM Settlement s WHERE s.professionalId = :pro AND s.status IN :statuses")
    long sumNetByProfessionalAndStatusIn(@Param("pro") Long professionalId,
                                         @Param("statuses") Collection<SettlementStatus> statuses);

    // NOTE: split into a bounded and an open-ended variant on purpose. The old
    // single method used `(:to IS NULL OR s.createdAt < :to)` so a null upper
    // bound meant "no upper bound" — but a bare parameter used only in
    // `:to IS NULL` gives PostgreSQL no type context, so it fails at runtime
    // with "could not determine data type of parameter" (H2 tolerates it, so
    // tests passed while production 500'd on the earnings/stats endpoint).
    @Query("""
        SELECT COALESCE(SUM(s.netPaise), 0) FROM Settlement s
        WHERE s.professionalId = :pro AND s.status IN :statuses
          AND s.createdAt >= :from AND s.createdAt < :to
        """)
    long sumNetByProfessionalAndStatusInBetween(@Param("pro") Long professionalId,
                                                @Param("statuses") Collection<SettlementStatus> statuses,
                                                @Param("from") Instant from,
                                                @Param("to") Instant to);

    /** Open-ended (no upper bound) counterpart — replaces passing a null `to`. */
    @Query("""
        SELECT COALESCE(SUM(s.netPaise), 0) FROM Settlement s
        WHERE s.professionalId = :pro AND s.status IN :statuses
          AND s.createdAt >= :from
        """)
    long sumNetByProfessionalAndStatusInSince(@Param("pro") Long professionalId,
                                              @Param("statuses") Collection<SettlementStatus> statuses,
                                              @Param("from") Instant from);

    @Query("SELECT COALESCE(SUM(s.grossPaise), 0) FROM Settlement s WHERE s.professionalId = :pro AND s.status IN :statuses")
    long sumGrossByProfessionalAndStatusIn(@Param("pro") Long professionalId,
                                           @Param("statuses") Collection<SettlementStatus> statuses);

    @Query("SELECT COALESCE(SUM(s.commissionPaise), 0) FROM Settlement s WHERE s.professionalId = :pro AND s.status IN :statuses")
    long sumCommissionByProfessionalAndStatusIn(@Param("pro") Long professionalId,
                                                @Param("statuses") Collection<SettlementStatus> statuses);

    long countByProfessionalIdAndStatusIn(Long professionalId, Collection<SettlementStatus> statuses);

    @Query("SELECT COALESCE(SUM(s.netPaise), 0) FROM Settlement s WHERE s.status IN :statuses")
    long sumNetByStatusIn(@Param("statuses") Collection<SettlementStatus> statuses);

    @Query("SELECT COALESCE(SUM(s.commissionPaise), 0) FROM Settlement s WHERE s.status = :status")
    long sumCommissionByStatus(@Param("status") SettlementStatus status);
}
