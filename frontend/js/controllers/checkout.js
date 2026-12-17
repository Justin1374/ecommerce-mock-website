import { API_BASE_URL } from "../config/api";

const AUTH_API = `${API_BASE_URL}/api/auth`;
const CART_API = `${API_BASE_URL}/api/cart`;
const ORDERS_API = `${API_BASE_URL}/api/orders`;

const TAX_RATE = 0.13;
const FREE_SHIPPING_THRESHOLD = 100.0;
const FLAT_SHIPPING_COST = 9.99;

let currentCart = { items: [], total_qty: 0, subtotal: 0 };
let saveDefaultsOnCheckout = sessionStorage.getItem("saveDefaultsOnCheckout") === "true";;

function getGuestSessionId() {
    let guestId = localStorage.getItem("guestSessionId");
    if (!guestId) {
        guestId = crypto.randomUUID
            ? crypto.randomUUID()
            : `guest_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        localStorage.setItem("guestSessionId", guestId);
    }
    return guestId;
}

function getHeaders(includeAuth = true) {
    const headers = {
        "Content-Type": "application/json",
        "X-Guest-Session-Id": getGuestSessionId(),
    };
    if (includeAuth) {
        const token = localStorage.getItem("authToken");
        if (token) headers.Authorization = `Bearer ${token}`;
    }
    return headers;
}

function getStatusBox() {
    let box = document.getElementById("checkoutStatus");
    if (!box) {
        box = document.createElement("div");
        box.id = "checkoutStatus";
        box.style.marginTop = "12px";
        box.style.fontSize = "0.95rem";
        document.getElementById("orderSummary")?.appendChild(box);
    }
    return box;
}

function showStatus(message, isError = true, showRetryQuit = false) {
    const box = getStatusBox();
    box.innerHTML = "";

    const msg = document.createElement("p");
    msg.textContent = message;
    msg.style.color = isError ? "#c62828" : "#2e7d32";
    msg.style.marginBottom = showRetryQuit ? "8px" : "0";
    box.appendChild(msg);

    if (showRetryQuit) {
        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "8px";

        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.textContent = "Try Again";
        // retryBtn.addEventListener("click", () => {
        //     box.innerHTML = "";
        //     document.getElementById("cardNumber")?.focus();
        // });
        retryBtn.addEventListener("click", handlePlaceOrder);

        const quitBtn = document.createElement("button");
        quitBtn.type = "button";
        quitBtn.textContent = "Quit to Cart";
        quitBtn.addEventListener("click", () => {
            window.location.href = "/cartView.html";
        });

        actions.append(retryBtn, quitBtn);
        box.appendChild(actions);
    }
}

function renderTotals(cart) {
    currentCart = cart;
    const subtotal = Number(cart.subtotal || 0);
    const shipping = subtotal === 0 ? 0 : (subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_COST);
    const taxes = +(subtotal * TAX_RATE).toFixed(2);
    const total = +(subtotal + shipping + taxes).toFixed(2);

    document.getElementById("subtotal").textContent = subtotal.toFixed(2);
    document.getElementById("shipping").textContent = shipping.toFixed(2);
    document.getElementById("taxes").textContent = taxes.toFixed(2);
    document.getElementById("total").textContent = total.toFixed(2);

    const checkoutBtn = document.getElementById("checkoutBtn");
    if (checkoutBtn) {
        checkoutBtn.disabled = !cart.items || cart.items.length === 0;
    }

    if (!cart.items || cart.items.length === 0) {
        showStatus("Your cart is empty. Add items before checking out.", true);
    }
}

async function mergeGuestCartIfLoggedIn() {
    const token = localStorage.getItem("authToken");
    const guestId = localStorage.getItem("guestSessionId");
    if (!token || !guestId) return;

    try {
        await fetch(`${CART_API}/merge`, {
            method: "POST",
            headers: getHeaders(true),
        });
    } catch (err) {
        console.error("Failed to merge guest cart:", err);
    }
}

async function loadCart() {
    try {
        const resp = await fetch(CART_API, { headers: getHeaders(true) });
        const data = await resp.json();
        if (resp.ok) renderTotals(data);
    } catch (err) {
        console.error("Failed to load cart:", err);
        showStatus("Could not load cart summary.", true);
    }
}

function prefillUserForm(user) {
    const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();
    document.getElementById("fullName").value = fullName;
    document.getElementById("streetAddress").value = user.street || "";
    document.getElementById("city").value = user.city || "";
    document.getElementById("postalCode").value = user.postal_code || "";

    const provinceSelect = document.getElementById("province");
    if (user.province) {
        const exists = Array.from(provinceSelect.options).some((opt) => opt.value === user.province);
        if (!exists) {
            const opt = document.createElement("option");
            opt.value = user.province;
            opt.textContent = user.province;
            provinceSelect.appendChild(opt);
        }
        provinceSelect.value = user.province;
    }

    document.getElementById("cardHolder").value = user.cardholder_name || fullName;
    document.getElementById("cardNumber").value =
        user.card_masked || (user.card_last4 ? `•••• •••• •••• ${user.card_last4}` : "");
}

function renderGuestAuthGate() {
    const userInfoSection = document.getElementById("userInfoSection");
    const checkoutForm = document.getElementById("checkoutForm");
    if (!userInfoSection || document.getElementById("guestAuthGate")) return;

    //Clear placeholder shipping/payment inputs so only the auth prompt shows
    userInfoSection.innerHTML = "";

    const gate = document.createElement("div");
    gate.id = "guestAuthGate";
    gate.style.marginBottom = "16px";
    gate.style.padding = "14px";
    gate.style.border = "1px solid #ccc";
    gate.style.borderRadius = "8px";
    gate.innerHTML = `
        <p class="sectionTitle" style="margin-top: 0;">Sign in or create an account to check out</p>
        <p style="font-size: 0.9rem; margin-bottom: 10px;">Your cart items will be saved when you sign in or register.</p>
        <div style="display: flex; gap: 8px; margin-bottom: 12px;">
            <button type="button" id="tabSignIn">Sign In</button>
            <button type="button" id="tabRegister">Create Account</button>
        </div>

        <div id="inlineSignIn">
            <div class="inputSectionSingle">
                <label>Email</label>
                <input id="loginEmail" type="email" placeholder="you@example.com">
            </div>
            <div class="inputSectionSingle">
                <label>Password</label>
                <input id="loginPassword" type="password" placeholder="Password">
            </div>
            <button type="button" id="inlineSignInBtn" style="margin-top: 8px;">Sign In & Continue</button>
        </div>

        <div id="inlineRegister" style="display: none;">
            <div class="inputSectionDouble">
                <input id="regFirstName" type="text" placeholder="First Name">
                <input id="regLastName" type="text" placeholder="Last Name">
            </div>
            <div class="inputSectionSingle" style="margin-top: 8px;">
                <label>Email</label>
                <input id="regEmail" type="email" placeholder="you@example.com">
            </div>
            <div class="inputSectionSingle">
                <label>Password</label>
                <input id="regPassword" type="password" placeholder="Create a password">
            </div>
            <p style="font-size: 0.85rem; margin: 8px 0;">
                Create your account here, then confirm your default shipping and payment info below.
            </p>
            <button type="button" id="inlineRegisterBtn">Create Account & Continue</button>
        </div>
        <p id="authGateStatus" style="color: #c62828; margin-top: 8px;"></p>
    `;

    userInfoSection.appendChild(gate);

    const signInPanel = gate.querySelector("#inlineSignIn");
    const regPanel = gate.querySelector("#inlineRegister");
    const statusEl = gate.querySelector("#authGateStatus");

    gate.querySelector("#tabSignIn").addEventListener("click", () => {
        signInPanel.style.display = "block";
        regPanel.style.display = "none";
        statusEl.textContent = "";
    });

    gate.querySelector("#tabRegister").addEventListener("click", () => {
        signInPanel.style.display = "none";
        regPanel.style.display = "block";
        statusEl.textContent = "";
    });

    gate.querySelector("#inlineSignInBtn").addEventListener("click", async () => {
        statusEl.textContent = "";
        try {
            const resp = await fetch(`${AUTH_API}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: document.getElementById("loginEmail").value.trim(),
                    password: document.getElementById("loginPassword").value,
                }),
            });
            const data = await resp.json();
            if (!resp.ok) {
                statusEl.textContent = data.error || "Sign in failed.";
                return;
            }
            localStorage.setItem("authToken", data.token);
            localStorage.setItem("currentUser", JSON.stringify(data.user));
            window.location.reload();
        } catch (err) {
            statusEl.textContent = "Could not connect to server.";
        }
    });

    gate.querySelector("#inlineRegisterBtn").addEventListener("click", async () => {
        statusEl.textContent = "";
        try {
            const resp = await fetch(`${AUTH_API}/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    first_name: document.getElementById("regFirstName").value.trim(),
                    last_name: document.getElementById("regLastName").value.trim(),
                    email: document.getElementById("regEmail").value.trim(),
                    password: document.getElementById("regPassword").value,
                }),
            });
            const data = await resp.json();
            if (!resp.ok) {
                statusEl.textContent = data.error || "Registration failed.";
                return;
            }
            localStorage.setItem("authToken", data.token);
            localStorage.setItem("currentUser", JSON.stringify(data.user));
            sessionStorage.setItem("saveDefaultsOnCheckout", "true");
            window.location.reload();
        } catch (err) {
            statusEl.textContent = "Could not connect to server.";
        }
    });
}

async function initCheckout() {
    const token = localStorage.getItem("authToken");
    if (token) {
        try {
            const resp = await fetch(`${AUTH_API}/me`, { headers: getHeaders(true) });
            if (resp.ok) {
                const { user } = await resp.json();
                localStorage.setItem("currentUser", JSON.stringify(user));
                await mergeGuestCartIfLoggedIn();
                prefillUserForm(user);
            } else {
                localStorage.removeItem("authToken");
                localStorage.removeItem("currentUser");
                renderGuestAuthGate();
                if (saveDefaultsOnCheckout) {
                    showStatus("Account created! Enter your default shipping and payment info below to place your order.", false);
                }
            }
        } catch (err) {
            console.error("Auth check failed:", err);
        }
    } else {
        renderGuestAuthGate();
    }

    await loadCart();
}

function renderOrderConfirmation(order) {
    const display = document.getElementById("checkoutDisplay");
    const pageDesc = document.getElementById("pageDesc");
    if (pageDesc) pageDesc.textContent = "Thank you for your purchase!";

    const itemsHtml = (order.items || [])
        .map(
            (item) => `
            <tr>
                <td style="padding: 6px 8px;">${item.product_name} (${item.brand})</td>
                <td style="padding: 6px 8px;">${item.quantity}</td>
                <td style="padding: 6px 8px;">$${Number(item.unit_price).toFixed(2)}</td>
                <td style="padding: 6px 8px;">$${(Number(item.unit_price) * Number(item.quantity)).toFixed(2)}</td>
            </tr>`
        )
        .join("");

    display.innerHTML = `
        <div style="width: 100%; padding: 20px; border: 1px solid #ccc; border-radius: 8px;">
            <p class="sectionTitle">Order Confirmed — #${order.id}</p>
            <p><strong>Status:</strong> ${order.status}</p>
            <p><strong>Ship To:</strong> ${order.shipping_name}, ${order.shipping_address}</p>
            <p><strong>Payment Method:</strong> ${order.payment_summary}</p>
            <hr>
            <table style="width: 100%; text-align: left; border-collapse: collapse; margin: 12px 0;">
                <thead>
                    <tr>
                        <th style="padding: 6px 8px;">Item</th>
                        <th style="padding: 6px 8px;">Qty</th>
                        <th style="padding: 6px 8px;">Unit Price</th>
                        <th style="padding: 6px 8px;">Line Total</th>
                    </tr>
                </thead>
                <tbody>${itemsHtml}</tbody>
            </table>
            <hr>
            <p>Subtotal: $${Number(order.subtotal).toFixed(2)}</p>
            <p>Shipping: $${Number(order.shipping_cost).toFixed(2)}</p>
            <p>Taxes: $${Number(order.tax).toFixed(2)}</p>
            <p><strong>Total Paid: $${Number(order.total).toFixed(2)}</strong></p>
            <div style="margin-top: 16px; display: flex; gap: 10px;">
                <button type="button" onclick="window.location.href='/account.html'">View Order History</button>
                <button type="button" onclick="window.location.href='/catalog.html'">Continue Shopping</button>
            </div>
        </div>
    `;
}

async function handlePlaceOrder() {
    const token = localStorage.getItem("authToken");
    if (!token) {
        renderGuestAuthGate();
        showStatus("Please sign in or create an account above before placing your order.", true);
        return;
    }

    if (!currentCart.items || currentCart.items.length === 0) {
        showStatus("Your cart is empty.", true);
        return;
    }

    const fullName = document.getElementById("fullName").value.trim();
    const street = document.getElementById("streetAddress").value.trim();
    const city = document.getElementById("city").value.trim();
    const province = document.getElementById("province").value.trim();
    const postalCode = document.getElementById("postalCode").value.trim();
    const cardHolder = document.getElementById("cardHolder").value.trim();
    const cardVal = document.getElementById("cardNumber").value.trim();
    const expiry = document.getElementById("cardExpiry").value.trim();
    const cvv = document.getElementById("cardCvv").value.trim();

    if (!fullName || !street || !city || !province || !postalCode) {
        showStatus("Please fill out all shipping address fields.", true);
        return;
    }

    const isMasked = cardVal.includes("*") || cardVal.includes("•");
    const rawDigits = cardVal.replace(/\D/g, "");
    if (!cardHolder || (!isMasked && rawDigits.length < 16)) {
        showStatus("Please enter a cardholder name and a valid 16-digit card number.", true);
        return;
    }

    if (!/^\d{2}\/\d{2}$/.test(expiry)) {
        showStatus("Please enter a valid expiration date (MM/YY).", true);
        return;
    }

    if (!/^\d{3}$/.test(cvv)) {
        showStatus("Please enter a valid 3 digit security code.", true);
        return;
    }

    const checkoutBtn = document.getElementById("checkoutBtn");
    checkoutBtn.disabled = true;
    showStatus("Processing payment...", false);

    // If user just registered on this page, save their shipping & payment details as account defaults
    if (saveDefaultsOnCheckout) {
        try {
            await fetch(`${AUTH_API}/me`, {
                method: "PATCH",
                headers: getHeaders(true),
                body: JSON.stringify({
                    cardholder_name: cardHolder,
                    card_last4: cardVal,
                    street,
                    city,
                    province,
                    country: "Canada",
                    postal_code: postalCode,
                }),
            });
            saveDefaultsOnCheckout = false;
            sessionStorage.removeItem("saveDefaultsOnCheckout");
        } catch (err) {
            console.error("Failed to save default profile info:", err);
        }
    }

    const shippingAddress = `${street}, ${city}, ${province}, ${postalCode}, Canada`;

    try {
        const resp = await fetch(ORDERS_API, {
            method: "POST",
            headers: getHeaders(true),
            body: JSON.stringify({
                shipping_name: fullName,
                shipping_address: shippingAddress,
                card_number: cardVal,
            }),
        });
        const data = await resp.json();

        if (resp.status === 402) {
            // Simulated payment rejection — cart and inventory remain untouched
            showStatus(data.error || "Credit Card Authorization Failed.", true, true);
            checkoutBtn.disabled = false;
            return;
        }

        if (!resp.ok) {
            showStatus(data.error || "Could not place order.", true);
            checkoutBtn.disabled = false;
            return;
        }

        renderOrderConfirmation(data.order);
    } catch (err) {
        console.error("Order submission error:", err);
        showStatus("Could not connect to server.", true);
        checkoutBtn.disabled = false;
    }
}

// Card, expiry, and CVV input formatting
function bindInputFormatting() {
    const cardInput = document.getElementById("cardNumber");
    const expiryInput = document.getElementById("cardExpiry");
    const cvvInput = document.getElementById("cardCvv");

    cardInput?.addEventListener("input", (e) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
        e.target.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
    });

    cardInput?.addEventListener("focus", (e) => {
        if (e.target.value.includes("*") || e.target.value.includes("•")) {
            e.target.dataset.previousMasked = e.target.value;
            e.target.value = "";
        }
    });

    cardInput?.addEventListener("blur", (e) => {
        if (!e.target.value.trim() && e.target.dataset.previousMasked) {
            e.target.value = e.target.dataset.previousMasked;
        }
    });

    // expiryInput?.addEventListener("input", (e) => {
    //     const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
    //     e.target.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    // });
    expiryInput?.addEventListener("input", (e) => {
        let digits = e.target.value.replace(/\D/g, "").slice(0, 4);

        if (digits.length === 1 && parseInt(digits, 10) > 1) {
            digits = `0${digits}`;
        } else if (digits.length >= 2) {
            let mm = digits.slice(0, 2);
            if (mm === "00") mm = "01";
            else if (parseInt(mm, 10) > 12) mm = "12";
            digits = mm + digits.slice(2);
        }

        e.target.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    });

    cvvInput?.addEventListener("input", (e) => {
        e.target.value = e.target.value.replace(/\D/g, "").slice(0, 3);
    });
}

document.addEventListener("DOMContentLoaded", () => {
    bindInputFormatting();
    initCheckout();

    document.getElementById("checkoutBtn")?.addEventListener("click", handlePlaceOrder);
    document.getElementById("checkoutForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        handlePlaceOrder();
    });
});