import { API_BASE_URL } from "/api.js";

const ADMIN_API_BASE = `${API_BASE_URL}/api/admin`;
const AUTH_API_BASE = `${API_BASE_URL}/api/auth`;

// Hide page content until server-side admin verification succeeds
document.documentElement.style.visibility = "hidden";

function clearSessionAndRedirect() {
    localStorage.removeItem("authToken");
    localStorage.removeItem("currentUser");
    window.location.replace("../registration.html");
}

function requireAdminSession() {
    const token = localStorage.getItem("authToken");
    let user = null;
    try {
        user = JSON.parse(localStorage.getItem("currentUser") || "null");
    } catch {
        user = null;
    }

    if (!token || !user || (user.role || "").toLowerCase() !== "admin") {
        clearSessionAndRedirect();
        return null;
    }
    return { token, user };
}

async function verifyAdminWithServer() {
    const session = requireAdminSession();
    if (!session) return null;

    try {
        const resp = await fetch(`${AUTH_API_BASE}/me`, {
            headers: { Authorization: `Bearer ${session.token}` },
        });
        if (!resp.ok) {
            clearSessionAndRedirect();
            return null;
        }

        const data = await resp.json();
        const serverUser = data.user;
        if (!serverUser || (serverUser.role || "").toLowerCase() !== "admin") {
            clearSessionAndRedirect();
            return null;
        }

        // Overwrite localStorage with genuine server user data and reveal page
        localStorage.setItem("currentUser", JSON.stringify(serverUser));
        document.documentElement.style.visibility = "visible";
        return serverUser;
    } catch {
        clearSessionAndRedirect();
        return null;
    }
}

async function adminFetch(path, options = {}) {
    const session = requireAdminSession();
    if (!session) return null;

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${session.token}`);

    if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
    }

    const resp = await fetch(`${ADMIN_API_BASE}${path}`, {
        ...options,
        headers,
    });

    if (resp.status === 401 || resp.status === 403) {
        clearSessionAndRedirect();
        return null;
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
        throw new Error(data.error || `Request failed (${resp.status})`);
    }
    return data;
}

function wireAdminLogout() {
    const logoutLink = document.querySelector(".sidebar .logout");
    if (!logoutLink) return;

    logoutLink.addEventListener("click", (e) => {
        e.preventDefault();
        clearSessionAndRedirect();
    });
}

function formatMoney(value) {
    return `$${Number(value || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatDate(isoString) {
    if (!isoString) return "N/A";
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "N/A";
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

window.ADMIN_API_BASE = ADMIN_API_BASE;
window.AUTH_API_BASE = AUTH_API_BASE;
window.adminFetch = adminFetch;
window.formatMoney = formatMoney;
window.formatDate = formatDate;
window.requireAdminSession = requireAdminSession;
window.verifyAdminWithServer = verifyAdminWithServer;

document.addEventListener("DOMContentLoaded", () => {
    wireAdminLogout();
    verifyAdminWithServer();
});