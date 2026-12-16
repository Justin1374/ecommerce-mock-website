let allUsers = [];

document.addEventListener("DOMContentLoaded", () => {
    if (typeof requireAdminSession === "function" && !requireAdminSession()) {
        return;
    }

    const logoutLink = document.getElementById("adminLogoutLink");
    if (logoutLink) {
        logoutLink.addEventListener("click", (e) => {
            e.preventDefault();
            localStorage.removeItem("authToken");
            localStorage.removeItem("currentUser");
            window.location.href = "../registration.html";
        });
    }

    document.getElementById("userSearchInput").addEventListener("input", renderFilteredUsers);
    document.getElementById("roleFilterSelect").addEventListener("change", renderFilteredUsers);
    document.getElementById("editUserForm").addEventListener("submit", handleSaveUser);

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
    });

    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) {
                overlay.classList.add("hidden");
            }
        });
    });

    loadUsers();
});

function getActiveAdminId() {
    try {
        const raw = localStorage.getItem("currentUser");
        const parsed = raw ? JSON.parse(raw) : null;
        return String(parsed?.id || "");
    } catch {
        return "";
    }
}

function showFeedback(message, isError = false) {
    const banner = document.getElementById("pageFeedback");
    banner.textContent = message;
    banner.classList.toggle("error", isError);
    banner.classList.remove("hidden");
}

function clearFeedback() {
    const banner = document.getElementById("pageFeedback");
    banner.classList.add("hidden");
    banner.textContent = "";
}

function formatMoney(value) {
    return `$${(Number(value) || 0).toFixed(2)}`;
}

function formatDate(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatUserName(user) {
    const full = `${user.first_name || ""} ${user.last_name || ""}`.trim();
    return full || user.username || user.email || "Unnamed User";
}

function formatShippingAddress(user) {
    if (user.shipping_address && String(user.shipping_address).trim()) {
        return String(user.shipping_address).trim();
    }
    const parts = [user.street, user.city, user.province || user.state, user.postal_code, user.country]
        .map((p) => (p ? String(p).trim() : ""))
        .filter(Boolean);
    return parts.length ? parts.join(", ") : "—";
}

async function loadUsers() {
    try {
        const data = await adminFetch("/users");
        allUsers = Array.isArray(data) ? data : (data.users || []);

        const customerCount =
            typeof data.total_customers === "number"
                ? data.total_customers
                : allUsers.filter((u) => (u.role || "customer").toLowerCase() !== "admin").length;

        const orderingCount = allUsers.filter((u) => Number(u.order_count || 0) > 0).length;
        const totalSpend = allUsers.reduce((sum, u) => sum + (Number(u.total_spent) || 0), 0);

        document.getElementById("statTotalCustomers").textContent = String(customerCount);
        document.getElementById("statTotalAccounts").textContent = String(allUsers.length);
        document.getElementById("statOrderingCustomers").textContent = String(orderingCount);
        document.getElementById("statTotalSpend").textContent = formatMoney(totalSpend);

        renderFilteredUsers();
    } catch (err) {
        showFeedback(err.message || "Failed to load customer accounts.", true);
        const tbody = document.getElementById("usersTableBody");
        tbody.innerHTML = "";
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 5;
        td.className = "muted";
        td.style.textAlign = "center";
        td.textContent = "Unable to load customer accounts.";
        tr.appendChild(td);
        tbody.appendChild(tr);
    }
}

function renderFilteredUsers() {
    const query = document.getElementById("userSearchInput").value.trim().toLowerCase();
    const roleFilter = document.getElementById("roleFilterSelect").value;

    const filtered = allUsers.filter((user) => {
        const role = (user.role || "customer").toLowerCase();
        if (roleFilter !== "all" && role !== roleFilter) {
            return false;
        }
        if (!query) return true;

        const searchable = [
            formatUserName(user),
            user.username || "",
            user.email || "",
            formatShippingAddress(user),
        ]
            .join(" ")
            .toLowerCase();

        return searchable.includes(query);
    });

    renderUsersTable(filtered);
}

function renderUsersTable(users) {
    const tbody = document.getElementById("usersTableBody");
    tbody.innerHTML = "";

    if (!users.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 5;
        td.className = "muted";
        td.style.textAlign = "center";
        td.style.padding = "28px";
        td.textContent = "No matching accounts found.";
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    const activeAdminId = getActiveAdminId();

    users.forEach((user) => {
        const tr = document.createElement("tr");
        const role = (user.role || "customer").toLowerCase();
        const isSelf = String(user.id) === activeAdminId;

        // 1. Customer Name + Username/Email
        const nameTd = document.createElement("td");
        const primaryDiv = document.createElement("div");
        primaryDiv.className = "customer-primary";
        primaryDiv.textContent = formatUserName(user);

        const secondaryDiv = document.createElement("div");
        secondaryDiv.className = "customer-secondary";
        const subParts = [user.username ? `@${user.username}` : "", user.email || ""].filter(Boolean);
        secondaryDiv.textContent = subParts.join(" · ");

        nameTd.appendChild(primaryDiv);
        nameTd.appendChild(secondaryDiv);

        // 2. Shipping Address
        const addressTd = document.createElement("td");
        addressTd.className = "address-cell";
        addressTd.textContent = formatShippingAddress(user);

        // 3. Orders & Spend
        const ordersTd = document.createElement("td");
        const count = Number(user.order_count || 0);
        ordersTd.textContent = `${count} ${count === 1 ? "order" : "orders"} · ${formatMoney(user.total_spent)}`;

        // 4. Role Badge
        const roleTd = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = `status ${role === "admin" ? "admin-role" : ""}`;
        badge.textContent = role === "admin" ? "Admin" : "Customer";
        roleTd.appendChild(badge);

        // 5. Actions (View History, Edit, Remove)
        const actionsTd = document.createElement("td");
        const btnWrap = document.createElement("div");
        btnWrap.className = "action-buttons";

        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "small-button";
        viewBtn.textContent = "Details";
        viewBtn.addEventListener("click", () => openDetailModal(user.id));

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "secondary-button";
        editBtn.style.padding = "7px 13px";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => openEditModal(user));

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "danger-button";
        deleteBtn.textContent = "Remove";
        deleteBtn.disabled = isSelf;
        if (isSelf) {
            deleteBtn.title = "You cannot delete your own admin account.";
        }
        deleteBtn.addEventListener("click", () => handleDeleteUser(user));

        btnWrap.appendChild(viewBtn);
        btnWrap.appendChild(editBtn);
        btnWrap.appendChild(deleteBtn);
        actionsTd.appendChild(btnWrap);

        tr.appendChild(nameTd);
        tr.appendChild(addressTd);
        tr.appendChild(ordersTd);
        tr.appendChild(roleTd);
        tr.appendChild(actionsTd);

        tbody.appendChild(tr);
    });
}

async function openDetailModal(userId) {
    const profileGrid = document.getElementById("detailProfileGrid");
    const ordersBody = document.getElementById("detailOrdersBody");
    profileGrid.innerHTML = "<p class='muted'>Loading customer details...</p>";
    ordersBody.innerHTML = "";
    openModal("userDetailModal");

    try {
        const data = await adminFetch(`/users/${encodeURIComponent(userId)}`);
        const user = data.user || {};
        const orders = data.orders || [];

        document.getElementById("detailModalTitle").textContent = `${formatUserName(user)} — Account Details`;

        const fields = [
            { label: "Full Name", value: formatUserName(user) },
            { label: "Username", value: user.username ? `@${user.username}` : "—" },
            { label: "Email", value: user.email || "—" },
            { label: "Phone", value: user.phone || "—" },
            { label: "Role", value: (user.role || "customer").toUpperCase() },
            { label: "Joined", value: formatDate(user.created_at) },
            { label: "Shipping Address", value: formatShippingAddress(user) },
        ];

        profileGrid.innerHTML = "";
        fields.forEach((f) => {
            const cell = document.createElement("div");
            cell.className = "detail-cell";
            const lbl = document.createElement("span");
            lbl.textContent = f.label;
            const val = document.createElement("strong");
            val.textContent = f.value;
            cell.appendChild(lbl);
            cell.appendChild(val);
            profileGrid.appendChild(cell);
        });

        ordersBody.innerHTML = "";
        if (!orders.length) {
            const tr = document.createElement("tr");
            const td = document.createElement("td");
            td.colSpan = 5;
            td.className = "muted";
            td.style.textAlign = "center";
            td.textContent = "No orders placed by this customer yet.";
            tr.appendChild(td);
            ordersBody.appendChild(tr);
            return;
        }

        orders.forEach((order) => {
            const tr = document.createElement("tr");
            const itemsSummary = Array.isArray(order.items) && order.items.length
                ? order.items.map((it) => `${it.product_name || it.item_id} (x${it.quantity || 1})`).join(", ")
                : "—";

            [
                `#${order.id}`,
                formatDate(order.created_at),
                order.status || "Not Shipped",
                itemsSummary,
                formatMoney(order.total),
            ].forEach((text) => {
                const td = document.createElement("td");
                td.textContent = text;
                tr.appendChild(td);
            });

            ordersBody.appendChild(tr);
        });
    } catch (err) {
        profileGrid.innerHTML = "";
        const errP = document.createElement("p");
        errP.className = "feedback-banner error";
        errP.textContent = err.message || "Could not load customer details.";
        profileGrid.appendChild(errP);
    }
}

function openEditModal(user) {
    document.getElementById("editUserId").value = user.id;
    document.getElementById("editFirstName").value = user.first_name || "";
    document.getElementById("editLastName").value = user.last_name || "";
    document.getElementById("editUsername").value = user.username || "";
    document.getElementById("editPhone").value = user.phone || "";
    document.getElementById("editStreet").value = user.street || "";
    document.getElementById("editCity").value = user.city || "";
    document.getElementById("editProvince").value = user.province || "";
    document.getElementById("editPostalCode").value = user.postal_code || "";
    document.getElementById("editCountry").value = user.country || "";
    document.getElementById("editRole").value = (user.role || "customer").toLowerCase();

    const errEl = document.getElementById("editFormError");
    errEl.textContent = "";
    errEl.classList.add("hidden");

    openModal("editUserModal");
}

async function handleSaveUser(event) {
    event.preventDefault();
    clearFeedback();

    const userId = document.getElementById("editUserId").value;
    const errEl = document.getElementById("editFormError");
    const saveBtn = document.getElementById("saveUserBtn");

    errEl.classList.add("hidden");
    saveBtn.disabled = true;

    const payload = {
        first_name: document.getElementById("editFirstName").value.trim(),
        last_name: document.getElementById("editLastName").value.trim(),
        username: document.getElementById("editUsername").value.trim(),
        phone: document.getElementById("editPhone").value.trim(),
        street: document.getElementById("editStreet").value.trim(),
        city: document.getElementById("editCity").value.trim(),
        province: document.getElementById("editProvince").value.trim(),
        postal_code: document.getElementById("editPostalCode").value.trim(),
        country: document.getElementById("editCountry").value.trim(),
        role: document.getElementById("editRole").value,
    };

    try {
        await adminFetch(`/users/${encodeURIComponent(userId)}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        });
        closeModal("editUserModal");
        showFeedback("Customer account updated successfully.");
        await loadUsers();
    } catch (err) {
        errEl.textContent = err.message || "Failed to update account.";
        errEl.classList.remove("hidden");
    } finally {
        saveBtn.disabled = false;
    }
}

async function handleDeleteUser(user) {
    clearFeedback();
    const label = formatUserName(user);
    const confirmed = window.confirm(
        `Remove account for ${label} (${user.email || user.username})? This cannot be undone.`
    );
    if (!confirmed) return;

    try {
        await adminFetch(`/users/${encodeURIComponent(user.id)}`, {
            method: "DELETE",
        });
        showFeedback(`Removed account for ${label}.`);
        await loadUsers();
    } catch (err) {
        // Displays backend 400/409 errors cleanly (e.g., if the user has existing orders)
        showFeedback(err.message || "Unable to remove customer account.", true);
    }
}

function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove("hidden");
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add("hidden");
}