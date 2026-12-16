const ORDER_STATUSES = ["Not Shipped", "Shipped", "Delivered", "Cancelled"];
let salesDebounceTimer = null;

function applyStatusBadgeClass(selectEl, status) {
    selectEl.classList.remove("pending", "cancelled");
    if (status === "Not Shipped") {
        selectEl.classList.add("pending");
    } else if (status === "Cancelled") {
        selectEl.classList.add("cancelled");
    }
}

function buildOrderDetailRow(order) {
    const detailTr = document.createElement("tr");
    detailTr.className = "order-detail-row";
    detailTr.hidden = true;

    const td = document.createElement("td");
    td.colSpan = 6;

    const box = document.createElement("div");
    box.className = "order-detail-box";

    // Customer & shipping summary
    const meta = document.createElement("div");
    meta.className = "order-meta";

    const emailSpan = document.createElement("span");
    emailSpan.textContent = `Email: ${order.customer_email || "N/A"}`;
    meta.appendChild(emailSpan);

    const addressParts = [
        order.shipping_street || order.street,
        order.shipping_city || order.city,
        order.shipping_province || order.province,
        order.shipping_postal_code || order.postal_code,
        order.shipping_country || order.country,
    ].filter(Boolean);

    const addressText = order.shipping_address || addressParts.join(", ") || "N/A";
    const addrSpan = document.createElement("span");
    addrSpan.textContent = `Shipping: ${addressText}`;
    meta.appendChild(addrSpan);

    if (order.card_masked || order.payment_method) {
        const paySpan = document.createElement("span");
        paySpan.textContent = `Payment: ${order.card_masked || order.payment_method}`;
        meta.appendChild(paySpan);
    }

    box.appendChild(meta);

    // Line items table
    const items = Array.isArray(order.items) ? order.items : [];
    if (items.length === 0) {
        const emptyNote = document.createElement("div");
        emptyNote.className = "muted";
        emptyNote.textContent = "No line items recorded for this order.";
        box.appendChild(emptyNote);
    } else {
        const subTable = document.createElement("table");
        subTable.className = "order-items-table";

        const thead = document.createElement("thead");
        const headRow = document.createElement("tr");
        for (const label of ["Product", "Brand", "Unit Price", "Qty", "Subtotal"]) {
            const th = document.createElement("th");
            th.textContent = label;
            headRow.appendChild(th);
        }
        thead.appendChild(headRow);
        subTable.appendChild(thead);

        const subBody = document.createElement("tbody");
        for (const item of items) {
            const row = document.createElement("tr");
            const unitPrice = Number(item.unit_price || 0);
            const qty = Number(item.quantity || 0);

            const cells = [
                item.product_name || item.item_id || "Unnamed Item",
                item.brand || "—",
                formatMoney(unitPrice),
                String(qty),
                formatMoney(unitPrice * qty),
            ];
            for (const text of cells) {
                const cell = document.createElement("td");
                cell.textContent = text;
                row.appendChild(cell);
            }
            subBody.appendChild(row);
        }
        subTable.appendChild(subBody);
        box.appendChild(subTable);
    }

    td.appendChild(box);
    detailTr.appendChild(td);
    return detailTr;
}

function renderSalesTable(orders) {
    const tbody = document.getElementById("salesTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (!orders || orders.length === 0) {
        const emptyRow = document.createElement("tr");
        const emptyCell = document.createElement("td");
        emptyCell.colSpan = 6;
        emptyCell.className = "muted";
        emptyCell.textContent = "No orders match the selected filters.";
        emptyRow.appendChild(emptyCell);
        tbody.appendChild(emptyRow);
        return;
    }

    for (const order of orders) {
        const tr = document.createElement("tr");
        const detailTr = buildOrderDetailRow(order);

        // Order #
        const idTd = document.createElement("td");
        idTd.textContent = `#${order.id}`;
        tr.appendChild(idTd);

        // Customer
        const custTd = document.createElement("td");
        custTd.textContent = order.customer_name || "Unknown Customer";
        tr.appendChild(custTd);

        // Date
        const dateTd = document.createElement("td");
        dateTd.textContent = formatDate(order.created_at);
        tr.appendChild(dateTd);

        // Total
        const totalTd = document.createElement("td");
        totalTd.textContent = formatMoney(order.total);
        tr.appendChild(totalTd);

        // Status dropdown
        const statusTd = document.createElement("td");
        const statusSelect = document.createElement("select");
        statusSelect.className = "status-select";
        statusSelect.setAttribute("aria-label", `Order #${order.id} status`);

        const currentStatus = order.status || "Not Shipped";
        const optionsList = ORDER_STATUSES.includes(currentStatus)
            ? ORDER_STATUSES
            : [currentStatus, ...ORDER_STATUSES];

        for (const st of optionsList) {
            const opt = document.createElement("option");
            opt.value = st;
            opt.textContent = st;
            if (st === currentStatus) opt.selected = true;
            statusSelect.appendChild(opt);
        }
        applyStatusBadgeClass(statusSelect, currentStatus);

        statusSelect.addEventListener("change", async () => {
            const previous = order.status || "Not Shipped";
            const nextStatus = statusSelect.value;
            statusSelect.disabled = true;
            try {
                await adminFetch(`/sales/${order.id}/status`, {
                    method: "PATCH",
                    body: JSON.stringify({ status: nextStatus }),
                });
                order.status = nextStatus;
                applyStatusBadgeClass(statusSelect, nextStatus);
            } catch (err) {
                alert(err.message || "Failed to update order status.");
                statusSelect.value = previous;
                applyStatusBadgeClass(statusSelect, previous);
            } finally {
                statusSelect.disabled = false;
            }
        });

        statusTd.appendChild(statusSelect);
        tr.appendChild(statusTd);

        // Details toggle button
        const actionTd = document.createElement("td");
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "small-button";
        toggleBtn.textContent = "View Items";
        toggleBtn.addEventListener("click", () => {
            const isHidden = detailTr.hidden;
            detailTr.hidden = !isHidden;
            toggleBtn.textContent = isHidden ? "Hide Items" : "View Items";
        });
        actionTd.appendChild(toggleBtn);
        tr.appendChild(actionTd);

        tbody.appendChild(tr);
        tbody.appendChild(detailTr);
    }
}

async function loadSales() {
    const customer = document.getElementById("filterCustomer")?.value.trim() || "";
    const product = document.getElementById("filterProduct")?.value.trim() || "";
    const range = document.getElementById("filterRange")?.value || "all";
    const startDate = document.getElementById("filterStartDate")?.value || "";
    const endDate = document.getElementById("filterEndDate")?.value || "";

    const params = new URLSearchParams();
    if (customer) params.set("customer", customer);
    if (product) params.set("product", product);
    if (range) params.set("range", range);
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);

    try {
        const data = await adminFetch(`/sales?${params.toString()}`);
        if (!data) return;

        document.getElementById("statTotalRevenue").textContent = formatMoney(data.total_revenue);
        document.getElementById("statTotalOrders").textContent = String(data.total_orders ?? 0);
        renderSalesTable(data.orders || []);
    } catch (err) {
        console.error("Failed to load sales history:", err);
    }
}

function wireSalesFilters() {
    const scheduleReload = () => {
        clearTimeout(salesDebounceTimer);
        salesDebounceTimer = setTimeout(loadSales, 250);
    };

    document.getElementById("filterCustomer")?.addEventListener("input", scheduleReload);
    document.getElementById("filterProduct")?.addEventListener("input", scheduleReload);
    document.getElementById("filterRange")?.addEventListener("change", loadSales);
    document.getElementById("filterStartDate")?.addEventListener("change", loadSales);
    document.getElementById("filterEndDate")?.addEventListener("change", loadSales);

    document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
        document.getElementById("filterCustomer").value = "";
        document.getElementById("filterProduct").value = "";
        document.getElementById("filterRange").value = "all";
        document.getElementById("filterStartDate").value = "";
        document.getElementById("filterEndDate").value = "";
        loadSales();
    });
}

document.addEventListener("DOMContentLoaded", () => {
    wireSalesFilters();
    loadSales();
});