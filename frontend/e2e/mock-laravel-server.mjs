import http from "node:http";

const PORT = 4010;
const VALID_HASH = "a".repeat(40);

function createInitialState() {
  return {
    users: [
      {
        id: 1,
        full_name: "Demo Player",
        username: "demo_player",
        email: "player@example.com",
        password: "Password123",
        profile_picture: null,
        account_status: "active",
        email_verified_at: "2026-12-13T10:00:00+00:00",
        roles: [{ id: 1, slug: "player", name: "Player" }],
        developer_profile: null,
        created_at: "2026-12-13T10:00:00+00:00",
      },
    ],
    tokens: new Map(),
    nextId: 2,
    tokenSeq: 1,
  };
}

let state = createInitialState();

function sanitizeUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    username: user.username,
    email: user.email,
    profile_picture: user.profile_picture,
    account_status: user.account_status,
    email_verified_at: user.email_verified_at,
    roles: user.roles,
    developer_profile: user.developer_profile,
    created_at: user.created_at,
  };
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function resolveBearerUser(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) {
    return null;
  }
  const token = auth.slice(7);
  const userId = state.tokens.get(token);
  if (!userId) {
    return null;
  }
  return state.users.find((u) => u.id === userId) || null;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  const pathname = reqUrl.pathname;

  if (req.method === "GET" && pathname === "/api/v1/health") {
    return sendJson(res, 200, { status: "ok", service: "mock-laravel" });
  }

  if (req.method === "POST" && pathname === "/__test/reset") {
    state = createInitialState();
    return sendJson(res, 200, { reset: true, verify_hash: VALID_HASH });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/register") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || "").trim();

    if (state.users.some((u) => u.email === email)) {
      return sendJson(res, 422, {
        message: "The email has already been taken.",
        errors: { email: ["The email has already been taken."] },
      });
    }

    const user = {
      id: state.nextId++,
      full_name: String(body.full_name || ""),
      username,
      email,
      password: String(body.password || ""),
      profile_picture: null,
      account_status: "active",
      email_verified_at: null,
      roles: [{ id: 1, slug: "player", name: "Player" }],
      developer_profile: null,
      created_at: new Date().toISOString(),
    };
    state.users.push(user);

    return sendJson(res, 201, {
      message: "Registration successful. Please verify your email address.",
      data: { user: sanitizeUser(user) },
    });
  }

  const verifyMatch = pathname.match(/^\/api\/v1\/auth\/verify-email\/(\d+)\/([a-f0-9]+)$/i);
  if (req.method === "GET" && verifyMatch) {
    const userId = Number(verifyMatch[1]);
    const hash = verifyMatch[2];
    const expires = reqUrl.searchParams.get("expires");
    const signature = reqUrl.searchParams.get("signature");

    if (!expires || !signature || hash !== VALID_HASH) {
      return sendJson(res, 403, {
        message: "Invalid signature.",
        code: "INVALID_VERIFICATION_HASH",
      });
    }

    const user = state.users.find((u) => u.id === userId);
    if (!user) {
      return sendJson(res, 404, { message: "User not found." });
    }

    user.email_verified_at = new Date().toISOString();
    return sendJson(res, 200, {
      message: "Email address verified successfully.",
      data: { verified: true },
    });
  }

  if (
    req.method === "POST" &&
    (pathname === "/api/v1/auth/email/verification-notification" ||
      pathname === "/api/v1/auth/forgot-password")
  ) {
    return sendJson(res, 200, {
      message: "If your account qualifies, instructions have been sent.",
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/reset-password") {
    const body = await readBody(req);
    if (body.token === "invalid-token") {
      return sendJson(res, 422, {
        message: "This password reset token is invalid.",
        errors: { token: ["This password reset token is invalid."] },
      });
    }
    return sendJson(res, 200, {
      message: "Your password has been reset successfully.",
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/login") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const user = state.users.find((u) => u.email === email);

    if (!user || user.password !== body.password) {
      return sendJson(res, 401, {
        message: "Invalid email or password.",
        code: "INVALID_CREDENTIALS",
      });
    }

    if (user.account_status === "suspended") {
      return sendJson(res, 403, {
        message: "Your account has been suspended.",
        code: "ACCOUNT_SUSPENDED",
      });
    }

    if (!user.email_verified_at) {
      return sendJson(res, 403, {
        message: "Please verify your email address before logging in.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    const token = `mock-token-${state.tokenSeq++}`;
    state.tokens.set(token, user.id);

    return sendJson(res, 200, {
      message: "Login successful.",
      data: {
        token,
        token_type: "Bearer",
        user: sanitizeUser(user),
      },
    });
  }

  if (req.method === "GET" && pathname === "/api/v1/auth/me") {
    const user = resolveBearerUser(req);
    if (!user) {
      return sendJson(res, 401, {
        message: "Unauthenticated.",
        code: "UNAUTHENTICATED",
      });
    }
    return sendJson(res, 200, {
      message: "Authenticated user retrieved.",
      data: sanitizeUser(user),
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/logout") {
    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) {
      state.tokens.delete(auth.slice(7));
    }
    return sendJson(res, 200, { message: "Logged out successfully." });
  }

  if (req.method === "PATCH" && pathname === "/api/v1/profile") {
    const user = resolveBearerUser(req);
    if (!user) {
      return sendJson(res, 401, { message: "Unauthenticated." });
    }
    const body = await readBody(req);
    user.full_name = String(body.full_name || user.full_name);
    if (Object.prototype.hasOwnProperty.call(body, "profile_picture")) {
      user.profile_picture = body.profile_picture;
    }
    return sendJson(res, 200, {
      message: "Profile updated successfully.",
      data: sanitizeUser(user),
    });
  }

  if (req.method === "PUT" && pathname === "/api/v1/profile/password") {
    const user = resolveBearerUser(req);
    if (!user) {
      return sendJson(res, 401, { message: "Unauthenticated." });
    }
    const body = await readBody(req);
    if (body.current_password !== user.password) {
      return sendJson(res, 422, {
        message: "The current password is incorrect.",
        errors: { current_password: ["The current password is incorrect."] },
      });
    }
    user.password = String(body.password || user.password);
    return sendJson(res, 200, { message: "Password updated successfully." });
  }

  return sendJson(res, 404, { message: "Not Found." });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Mock Laravel API listening on http://127.0.0.1:${PORT}`);
});

function shutdown() {
  server.closeAllConnections?.();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 200).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
