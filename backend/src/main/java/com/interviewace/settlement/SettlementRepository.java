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

    @Query("""
        SELECT COALESCE(SUM(s.netPaise), 0) FROM Settlement s
        WHERE s.professionalId = :pro AND s.status IN :statuses
          AND s.createdAt >= :from AND (:to IS NULL OR s.createdAt < :to)
        """)
    long sumNetByProfessionalAndStatusInBetween(@Param("pro") Long professionalId,
                                                @Param("statuses") Collection<SettlementStatus> statuses,
                                                @Param("from") Instant from,
                                                @Param("to") Instant to);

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
