import { API_BASE_URL } from "../config/api";
const CART_API = `${API_BASE_URL}/api/cart`;

function getGuestSessionId() {
    let guestId = localStorage.getItem("guestSessionId");
    if (!guestId) {
        guestId = crypto.randomUUID ? crypto.randomUUID() : `guest_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        localStorage.setItem("guestSessionId", guestId);
    }
    return guestId;
}

function getCartHeaders() {
    const headers = {
        "Content-Type": "application/json",
        "X-Guest-Session-Id": getGuestSessionId(),
    };
    const token = localStorage.getItem("authToken");
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    return headers;
}

function renderCart(cart) {
    const cartDisplay = document.getElementById("cartDisplay");
    const totalQtyEl = document.getElementById("totalQty");
    const totalPriceEl = document.getElementById("totalPrice");
    const checkoutBtn = document.getElementById("checkout");

    cartDisplay.innerHTML = "";
    totalQtyEl.textContent = cart.total_qty ?? 0;
    totalPriceEl.textContent = Number(cart.subtotal ?? 0).toFixed(2);

    if (!cart.items || cart.items.length === 0) {
        cartDisplay.innerHTML = `<p style="padding: 20px;">Your cart is empty.</p>`;
        if (checkoutBtn) checkoutBtn.disabled = true;
        return;
    }

    if (checkoutBtn) checkoutBtn.disabled = false;

    for (const item of cart.items) {
        const card = document.createElement("div");
        card.className = "cartItem";
        card.innerHTML = `
            <div class="imgContainer itemSection">
                <img class="itemImg" src="${item.image || "resources/images/productImg/blueHoodie.png"}">
            </div>

            <div class="itemInfo">
                <p id="cartItemName"></p>
                <p id="cartItemBrand"></p>
                <p id="cartItemPrice"></p>
            </div>

            <div class="quantitySelectContainer itemSection">
                <button type="button" id="quantityDown">−</button>
                <input class="quantitySelect" type="number" min="1" max="${item.stock || 100}" value="${item.quantity}">
                <button type="button" id="quantityUp">+</button>
            </div>

            <div class="removeItemContainer itemSection">
                <button type="button">Remove</button>
            </div>
        `;

        const cartItemName = card.querySelector("#cartItemName");
        const cartItemBrand = card.querySelector("#cartItemBrand");
        const cartItemPrice = card.querySelector("#cartItemPrice");

        cartItemName.textContent = item.name;
        cartItemBrand.textContent = item.brand;
        cartItemPrice.textContent = "$" + Number(item.price).toFixed(2);

        const downBtn = card.querySelector("#quantityDown");
        const upBtn = card.querySelector("#quantityUp");
        const qtyInput = card.querySelector(".quantitySelect");
        const removeBtn = card.querySelector(".removeItemContainer button");

        downBtn.addEventListener("click", () => updateItemQuantity(item.item_id, item.quantity - 1));
        upBtn.addEventListener("click", () => updateItemQuantity(item.item_id, item.quantity + 1));
        qtyInput.addEventListener("change", () => {
            const val = parseInt(qtyInput.value, 10);
            if (!isNaN(val)) updateItemQuantity(item.item_id, val);
        });
        removeBtn.addEventListener("click", () => removeItem(item.item_id));

        cartDisplay.appendChild(card);
    }
}

async function loadCart() {
    try {
        const resp = await fetch(CART_API, { headers: getCartHeaders() });
        const data = await resp.json();
        if (!resp.ok) {
            alert(data.error || "Failed to load cart.");
            return;
        }
        renderCart(data);
    } catch (err) {
        console.error("Failed to load cart:", err);
    }
}

async function updateItemQuantity(itemId, newQty) {
    try {
        const resp = await fetch(`${CART_API}/items/${encodeURIComponent(itemId)}`, {
            method: "PATCH",
            headers: getCartHeaders(),
            body: JSON.stringify({ quantity: newQty }),
        });
        const data = await resp.json();
        if (!resp.ok) {
            alert(data.error || "Could not update quantity.");
            loadCart();
            return;
        }
        renderCart(data);
    } catch (err) {
        console.error("Failed to update cart item:", err);
    }
}

async function removeItem(itemId) {
    try {
        const resp = await fetch(`${CART_API}/items/${encodeURIComponent(itemId)}`, {
            method: "DELETE",
            headers: getCartHeaders(),
        });
        const data = await resp.json();
        if (resp.ok) renderCart(data);
    } catch (err) {
        console.error("Failed to remove cart item:", err);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadCart();
    document.getElementById("catalog")?.addEventListener("click", () => {
        window.location.href = "/catalog.html";
    });
});