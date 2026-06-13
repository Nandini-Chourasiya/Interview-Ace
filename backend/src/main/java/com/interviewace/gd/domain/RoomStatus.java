package com.interviewace.gd.domain;

public enum RoomStatus {
    WAITING,   // < 2 members, timer not started
    ACTIVE,    // discussion in progress, timer ticking
    ENDED      // timer expired or everyone left
}
