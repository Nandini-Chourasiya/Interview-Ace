package com.interviewace.security;

import com.interviewace.common.ApiException;
import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;

public final class CurrentUser {
    private CurrentUser() {}

    public static AuthenticatedPrincipal get() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof AuthenticatedPrincipal p)) {
            throw ApiException.unauthorized("Not authenticated");
        }
        return p;
    }

    public static Long id() { return get().id(); }
}
