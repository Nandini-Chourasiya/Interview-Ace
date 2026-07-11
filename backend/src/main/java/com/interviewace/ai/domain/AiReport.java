package com.interviewace.ai.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

@Entity
@Table(name = "ai_report")
public class AiReport {

    /** Shares PK with mock_session.id. */
    @Id
    @Column(name = "session_id")
    private Long sessionId;

    @Column(name = "overall_score", nullable = false)
    private int overallScore;

    @Column(name = "technical_score", nullable = false)
    private int technicalScore;

    @Column(name = "communication_score", nullable = false)
    private int communicationScore;

    @Column(name = "problem_score", nullable = false)
    private int problemScore;

    @Column(name = "confidence_score", nullable = false)
    private int confidenceScore;

    @Column(name = "structure_score", nullable = false)
    private int structureScore;

    @Column(nullable = false, length = 4000)
    private String summary;

    /** JSON-serialized list of strings. Stored as TEXT (portable across H2 + PostgreSQL). */
    @Column(name = "strengths_json", columnDefinition = "text")
    private String strengthsJson;

    @Column(name = "weaknesses_json", columnDefinition = "text")
    private String weaknessesJson;

    @Column(name = "roadmap_json", columnDefinition = "text")
    private String roadmapJson;

    @Column(name = "questions_json", columnDefinition = "text")
    private String questionsJson;

    /** JSON object of extended analytics (fluency, professionalism, grammar, pace, fillers…). */
    @Column(name = "metrics_json", columnDefinition = "text")
    private String metricsJson;

    @CreationTimestamp
    @Column(name = "generated_at", nullable = false, updatable = false)
    private Instant generatedAt;

    public Long getSessionId() { return sessionId; }
    public void setSessionId(Long sessionId) { this.sessionId = sessionId; }
    public int getOverallScore() { return overallScore; }
    public void setOverallScore(int overallScore) { this.overallScore = overallScore; }
    public int getTechnicalScore() { return technicalScore; }
    public void setTechnicalScore(int technicalScore) { this.technicalScore = technicalScore; }
    public int getCommunicationScore() { return communicationScore; }
    public void setCommunicationScore(int communicationScore) { this.communicationScore = communicationScore; }
    public int getProblemScore() { return problemScore; }
    public void setProblemScore(int problemScore) { this.problemScore = problemScore; }
    public int getConfidenceScore() { return confidenceScore; }
    public void setConfidenceScore(int confidenceScore) { this.confidenceScore = confidenceScore; }
    public int getStructureScore() { return structureScore; }
    public void setStructureScore(int structureScore) { this.structureScore = structureScore; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getStrengthsJson() { return strengthsJson; }
    public void setStrengthsJson(String strengthsJson) { this.strengthsJson = strengthsJson; }
    public String getWeaknessesJson() { return weaknessesJson; }
    public void setWeaknessesJson(String weaknessesJson) { this.weaknessesJson = weaknessesJson; }
    public String getRoadmapJson() { return roadmapJson; }
    public void setRoadmapJson(String roadmapJson) { this.roadmapJson = roadmapJson; }
    public String getQuestionsJson() { return questionsJson; }
    public void setQuestionsJson(String questionsJson) { this.questionsJson = questionsJson; }
    public String getMetricsJson() { return metricsJson; }
    public void setMetricsJson(String metricsJson) { this.metricsJson = metricsJson; }
    public Instant getGeneratedAt() { return generatedAt; }
}
