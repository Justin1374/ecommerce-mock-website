import { API_BASE_URL } from "../config/api";

const AUTH_API = `${API_BASE_URL}/api/auth`;
const ORDERS_API = `${API_BASE_URL}/api/orders`;

let currentView = null;

const infoDisplay = document.getElementById("infoDisplay");
const signOut = document.getElementById("signOut");

const overview = document.getElementById("overview");
const personalInfo = document.getElementById("personalInfo");
const orderHistory = document.getElementById("orderHistory");
const paymentInfo = document.getElementById("paymentInfo");

overview.addEventListener("click", switchToOverview);
personalInfo.addEventListener("click", switchToPersonalInfo);
orderHistory.addEventListener("click", switchToOrderHistory);
paymentInfo.addEventListener("click", switchToPaymentInfo);

function switchToOverview(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("overview")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

function switchToPersonalInfo(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("personalInfo")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

function switchToOrderHistory(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("orderHistory")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

function switchToPaymentInfo(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("paymentInfo")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

//Fill out personal info & overview greeting
function fillPersonalInfo(user){
    const greeting = document.getElementById("greeting");
    if (greeting) {
        greeting.innerHTML = `Welcome back, <span id="username">${user.first_name || user.username}</span>!`;
    }
    document.getElementById("editUsername").value = user.username || "";
    document.getElementById("editFirstName").value = user.first_name || "";
    document.getElementById("editLastName").value = user.last_name || "";
}

//Fill out payment & shipping info
function fillPaymentInfo(user){
    document.getElementById("cardHolder").value = user.cardholder_name || "";
    document.getElementById("paymentMethod").value = user.card_last4 ? `•••• •••• •••• ${user.card_last4}` : "";
    document.getElementById("shippingAddress").value = user.street || "";
    document.getElementById("shippingCity").value = user.city || "";
    document.getElementById("shippingProvince").value = user.province || "";
    document.getElementById("shippingCountry").value = user.country || "";
    document.getElementById("shippingPostalCode").value = user.postal_code || "";
}

//Load current user on page open
async function loadAccount(){
    const token = localStorage.getItem("authToken");
    if (!token) return;

    try {
        const resp = await fetch(`${AUTH_API}/me`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) {
            localStorage.removeItem("authToken");
            localStorage.removeItem("currentUser");
            console.error("Failed to fetch orders:", resp.status, await resp.text());
            return;
        }
        const { user } = await resp.json();
        localStorage.setItem("currentUser", JSON.stringify(user));
        fillPersonalInfo(user);
        fillPaymentInfo(user);
        await loadOrders();
    } catch (err) {
        console.error("Failed to load account:", err);
    }
}

//Save edits via PATCH /api/auth/me
async function saveProfile(payload, statusEl){
    const token = localStorage.getItem("authToken");
    if (!token) {
        if (statusEl) statusEl.textContent = "Please sign in first.";
        return;
    }

    try {
        const resp = await fetch(`${AUTH_API}/me`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok) {
            if (statusEl) statusEl.textContent = data.error || "Update failed.";
            return;
        }
        localStorage.setItem("currentUser", JSON.stringify(data.user));
        fillPersonalInfo(data.user);
        fillPaymentInfo(data.user);
        if (statusEl) statusEl.textContent = "Saved!";
    } catch (err) {
        console.error("Update error:", err);
        if (statusEl) statusEl.textContent = "Could not connect to server.";
    }
}

document.getElementById("savePersonalInfo")?.addEventListener("click", () => {
    saveProfile(
        {
            username: document.getElementById("editUsername").value,
            first_name: document.getElementById("editFirstName").value,
            last_name: document.getElementById("editLastName").value,
        },
        document.getElementById("personalStatus")
    );
});

document.getElementById("savePaymentInfo")?.addEventListener("click", () => {
    const cardVal = document.getElementById("paymentMethod").value;
    const isMasked = cardVal.includes("*") || cardVal.includes("•");
    const rawDigits = cardVal.replace(/\D/g, "");

    if (cardVal && !isMasked && rawDigits.length < 16) {
        document.getElementById("paymentStatus").textContent = "Please enter a valid 16-digit card number.";
        return;
    }
    saveProfile(
        {
            cardholder_name: document.getElementById("cardHolder").value,
            card_last4: document.getElementById("paymentMethod").value,
            street: document.getElementById("shippingAddress").value,
            city: document.getElementById("shippingCity").value,
            province: document.getElementById("shippingProvince").value,
            country: document.getElementById("shippingCountry").value,
            postal_code: document.getElementById("shippingPostalCode").value,
        },
        document.getElementById("paymentStatus")
    );
});

signOut?.addEventListener("click", () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("currentUser");
    window.location.href = "/registration.html";
});


//Card number input verification
const paymentMethodInput = document.getElementById("paymentMethod");

paymentMethodInput?.addEventListener("input", (e) => {
    //Remove non-digits and restrict length to 16 digits
    const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
    //Format as "1234 5678 1234 5678"
    e.target.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
});

paymentMethodInput?.addEventListener("focus", (e) => {
    if (e.target.value.includes("*") || e.target.value.includes("•")) {
        e.target.dataset.previousMasked = e.target.value;
        e.target.value = "";
    }
});

paymentMethodInput?.addEventListener("blur", (e) => {
    if (!e.target.value.trim() && e.target.dataset.previousMasked) {
        e.target.value = e.target.dataset.previousMasked;
    }
});

document.addEventListener("DOMContentLoaded", loadAccount);

//Load user's order history and overview stats
async function loadOrders(){
    const token = localStorage.getItem("authToken");
    if (!token) return;

    try {
        const resp = await fetch(ORDERS_API, {
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) return;

        const { orders = [] } = await resp.json();
        const ordersBody = document.getElementById("ordersBody");
        const orderCount = document.getElementById("orderCount");
        const totalSpent = document.getElementById("totalSpent");

        if (ordersBody) {
            ordersBody.innerHTML = "";
            if (orders.length === 0) {
                ordersBody.innerHTML = `<tr><td colspan="4">No orders yet.</td></tr>`;
            }
        }

        let spent = 0;
        for (const order of orders) {
            spent += Number(order.total || 0);
            const dateStr = order.created_at
                ? new Date(order.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                })
                : "N/A";

            if (ordersBody) {
                const fragment = createOrderCard(order, dateStr);
                ordersBody.appendChild(fragment);
                // const card = await createOrderCard({
                //     orderNum: order.id,
                //     date: dateStr,
                //     total: Number(order.total || 0).toFixed(2),
                //     status: order.status || "Not Shipped",
                // });
                // ordersBody.appendChild(card);
            }
        }

        if (orderCount) orderCount.textContent = orders.length;
        if (totalSpent) totalSpent.textContent = `$${spent.toFixed(2)}`;
    } catch (err) {
        console.error("Failed to load orders:", err);
    }
}

//Create order card
function createOrderCard(orderObject, dateStr){
    const fragment = document.createDocumentFragment();

    const card = document.createElement("tr");
    card.classList.add("orderCardRow");
    card.innerHTML = `
        <td class="orderNum">#1024</td>
        <td class="date" >Nov 20, 2025</td>
        <td class="total">$263.97</td>
        <td>
            <span class="status">Shipped</span>
        </td>
    `

    card.querySelector(".orderNum").textContent = "#" + (orderObject.id || "N/A");
    card.querySelector(".date").textContent = dateStr || "N/A";
    card.querySelector(".total").textContent = "$" + (orderObject.total || 0.00);
    const status = card.querySelector(".status");
    status.textContent = orderObject.status || "N/A";

    if (status.textContent.includes("Not Shipped")) {
        status.style.color = "red";
    } else {
        status.style.color = "green";
    }

    // 2. Expandable details row
    const detailsRow = document.createElement("tr");
    detailsRow.classList.add("orderDetailsRow", "hidden");
    detailsRow.innerHTML = `
        <td colspan="4">
            <div class="orderDetailsPanel">
                <p class="orderDetailsHeading">Items in this order</p>
                <ul class="orderItemsList"></ul>
                <div class="orderMeta">
                    <span><strong>Shipping:</strong> <span class="metaShipping"></span></span>
                    <span><strong>Payment:</strong> <span class="metaPayment"></span></span>
                    <span>
                        <strong>Subtotal:</strong> <span class="metaSubtotal"></span> |
                        <strong>Shipping:</strong> <span class="metaShippingCost"></span> |
                        <strong>Tax:</strong> <span class="metaTax"></span>
                    </span>
                </div>
            </div>
        </td>
    `;

    // Populate itemized list using .textContent
    const itemsList = detailsRow.querySelector(".orderItemsList");
    const items = Array.isArray(orderObject.items) ? orderObject.items : [];

    if (items.length === 0) {
        const emptyLi = document.createElement("li");
        emptyLi.classList.add("orderItemEntry");
        emptyLi.textContent = "No item details recorded for this order.";
        itemsList.appendChild(emptyLi);
    } else {
        for (const item of items) {
            const qty = Number(item.quantity || 0);
            const unitPrice = Number(item.unit_price || 0);
            const lineTotal = (qty * unitPrice).toFixed(2);

            const li = document.createElement("li");
            li.classList.add("orderItemEntry");
            li.innerHTML = `
                <span class="orderItemName"></span>
                <span class="orderItemPricing"><span class="itemCalc"></span><strong class="itemLineTotal"></strong></span>
            `;

            const brandText = item.brand ? ` (${item.brand})` : "";
            li.querySelector(".orderItemName").textContent = `${item.product_name || ""}${brandText}`;
            li.querySelector(".itemCalc").textContent = `${qty} × $${unitPrice.toFixed(2)} = `;
            li.querySelector(".itemLineTotal").textContent = `$${lineTotal}`;

            itemsList.appendChild(li);
        }
    }

    // Populate order metadata using .textContent
    const shippingParts = [orderObject.shipping_name, orderObject.shipping_address].filter(Boolean);
    detailsRow.querySelector(".metaShipping").textContent = shippingParts.length ? shippingParts.join(" — ") : "N/A";
    detailsRow.querySelector(".metaPayment").textContent = orderObject.payment_summary || "N/A";
    detailsRow.querySelector(".metaSubtotal").textContent = `$${Number(orderObject.subtotal || 0).toFixed(2)}`;
    detailsRow.querySelector(".metaShippingCost").textContent = `$${Number(orderObject.shipping_cost || 0).toFixed(2)}`;
    detailsRow.querySelector(".metaTax").textContent = `$${Number(orderObject.tax || 0).toFixed(2)}`;

    // Toggle visibility when clicking the order row
    const toggleIcon = card.querySelector(".orderToggle");
    card.addEventListener("click", () => {
        const isNowHidden = detailsRow.classList.toggle("hidden");
        toggleIcon.textContent = isNowHidden ? "▸" : "▾";
    });

    fragment.appendChild(card);
    fragment.appendChild(detailsRow);
    return fragment;

    // return card;
}