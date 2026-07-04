package com.interviewace.security;

import com.interviewace.security.JwtService.AuthenticatedPrincipal;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final com.interviewace.common.PresenceTracker presence;

    public JwtAuthFilter(JwtService jwtService, com.interviewace.common.PresenceTracker presence) {
        this.jwtService = jwtService;
        this.presence = presence;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            try {
                AuthenticatedPrincipal p = jwtService.principalFromToken(token);
                var auth = new UsernamePasswordAuthenticationToken(
                    p,
                    null,
                    List.of(new SimpleGrantedAuthority("ROLE_" + p.role().name()))
                );
                auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(req));
                SecurityContextHolder.getContext().setAuthentication(auth);
                presence.touch(p.id()); // real-time "online now" tracking
            } catch (JwtException | IllegalArgumentException ex) {
                // invalid token — leave context anonymous; security rules decide.
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(req, res);
    }
}
