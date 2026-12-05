package com.ordera.config;

import com.ordera.common.context.TenantContext;
import com.ordera.modules.auth.application.port.TokenBlacklistPort;
import com.ordera.modules.auth.application.service.JwtTokenProviderService;
import com.ordera.modules.auth.domain.model.TokenPair;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("JwtAuthenticationFilter Unit Tests")
class JwtAuthenticationFilterTest {

    private static final String TEST_SECRET = "unit-test-secret-for-jwt-authentication-filter";
    private static final long ONE_HOUR_MS = 3_600_000L;
    private static final String ROLE_CUSTOMER = "CUSTOMER";

    private JwtTokenProviderService jwtTokenProviderService;
    private JwtAuthenticationFilter filter;
    private final UUID tenantId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        jwtTokenProviderService = new JwtTokenProviderService(TEST_SECRET, ONE_HOUR_MS, ONE_HOUR_MS);
        TokenBlacklistPort blacklist = mock(TokenBlacklistPort.class);
        when(blacklist.isBlacklisted(anyString())).thenReturn(false);
        filter = new JwtAuthenticationFilter(jwtTokenProviderService, blacklist);
        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        TenantContext.clear();
    }

    @Test
    @DisplayName("should ignore X-User-ID header and stay unauthenticated without Bearer token")
    void should_ignoreUserIdHeader_when_noBearerToken() throws Exception {
        // Arrange: client tự khai danh tính người khác
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-User-ID", UUID.randomUUID().toString());
        request.addHeader("X-Tenant-ID", tenantId.toString());

        // Act
        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());

        // Assert
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test
    @DisplayName("should authenticate subject of a valid Bearer token for the same tenant")
    void should_authenticate_when_tokenMatchesTenant() throws Exception {
        // Arrange
        TokenPair tokens = jwtTokenProviderService.generateTokenPair(userId, tenantId, ROLE_CUSTOMER);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + tokens.getAccessToken());
        request.addHeader("X-Tenant-ID", tenantId.toString());
        request.addHeader("X-User-ID", UUID.randomUUID().toString());

        // Act
        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());

        // Assert: danh tính lấy từ JWT, không phải X-User-ID
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        assertThat(authentication).isNotNull();
        assertThat(authentication.getName()).isEqualTo(userId.toString());
    }

    @Test
    @DisplayName("should reject token issued for another tenant")
    void should_rejectToken_when_tenantHeaderDiffers() throws Exception {
        // Arrange: token của tenant A dùng với X-Tenant-ID của tenant B
        TokenPair tokens = jwtTokenProviderService.generateTokenPair(userId, tenantId, ROLE_CUSTOMER);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + tokens.getAccessToken());
        request.addHeader("X-Tenant-ID", UUID.randomUUID().toString());

        // Act
        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());

        // Assert
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }
}
