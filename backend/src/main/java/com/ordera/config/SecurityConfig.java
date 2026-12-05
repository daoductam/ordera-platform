package com.ordera.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ordera.common.api.ApiResponse;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.nio.charset.StandardCharsets;
import java.util.List;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    /** Dữ liệu cá nhân của hội viên: bắt buộc JWT hợp lệ (đặt trước PUBLIC_ENDPOINTS vì matcher khớp theo thứ tự) */
    private static final String[] MEMBER_ENDPOINTS = {
            "/api/v1/loyalty/members/**",
            "/api/v1/loyalty/claims/**",
            "/api/v1/rewards/my-wallet",
            "/api/v1/rewards/summary",
            "/api/v1/rewards/catalog",
            "/api/v1/rewards/vouchers/*/redeem",
            "/api/v1/rewards/gifts/*/redeem",
            "/api/v1/notifications/**",
            "/api/v1/support/**",
            "/api/v1/stores/favorites",
            "/api/v1/stores/*/favorite"
    };

    /** Khách vãng lai dùng được: xem cửa hàng/thực đơn, đăng nhập, giỏ hàng & checkout (giỏ xác định qua X-Cart-ID / cartId) */
    private static final String[] PUBLIC_ENDPOINTS = {
            "/api/v1/health",
            "/swagger-ui/**",
            "/swagger-ui.html",
            "/api-docs/**",
            "/api/v1/auth/**",
            "/api/v1/tenants/**",
            "/api/v1/stores/**",
            "/api/v1/categories/**",
            "/api/v1/products/**",
            "/api/v1/promotions/**",
            "/api/v1/loyalty/tiers",
            "/api/v1/cart/**",
            "/api/v1/orders/checkout",
            "/api/v1/orders/checkout/preview",
            "/api/v1/kiosk/**"
    };

    private static final String UNAUTHORIZED_CODE = "UNAUTHORIZED";
    private static final String UNAUTHORIZED_MESSAGE = "Vui lòng đăng nhập để thực hiện thao tác này.";

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ObjectMapper objectMapper;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(MEMBER_ENDPOINTS).authenticated()
                        .requestMatchers(PUBLIC_ENDPOINTS).permitAll()
                        .anyRequest().authenticated()
                )
                // Chưa đăng nhập -> 401 JSON cùng định dạng ApiResponse để FE tự refresh token / về màn đăng nhập
                .exceptionHandling(ex -> ex.authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                    objectMapper.writeValue(response.getOutputStream(),
                            ApiResponse.error(UNAUTHORIZED_CODE, UNAUTHORIZED_MESSAGE));
                }))
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(List.of("*"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}

