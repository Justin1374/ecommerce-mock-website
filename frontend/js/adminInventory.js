let inventoryDebounceTimer = null;
let editingProduct = null;
let pendingImageFile = null;

function createStockBadge(quantity) {
    const qty = Number(quantity || 0);
    const badge = document.createElement("span");
    badge.className = "status";
    if (qty <= 0) {
        badge.classList.add("out");
    } else if (qty <= 10) {
        badge.classList.add("low");
    }
    badge.textContent = String(qty);
    return badge;
}

function syncCategoryDropdowns(categories) {
    const filterSelect = document.getElementById("inventoryCategoryFilter");
    const formSelect = document.getElementById("productCategory");

    if (filterSelect) {
        const previous = filterSelect.value || "all";
        filterSelect.innerHTML = "";

        const allOpt = document.createElement("option");
        allOpt.value = "all";
        allOpt.textContent = "All Categories";
        filterSelect.appendChild(allOpt);

        for (const cat of categories) {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            if (cat === previous) opt.selected = true;
            filterSelect.appendChild(opt);
        }
    }

    if (formSelect) {
        const existingValues = new Set(Array.from(formSelect.options).map((o) => o.value));
        for (const cat of categories) {
            if (cat && !existingValues.has(cat)) {
                const opt = document.createElement("option");
                opt.value = cat;
                opt.textContent = cat;
                formSelect.appendChild(opt);
            }
        }
    }
}

async function adjustStock(product, delta) {
    const nextQty = Math.max(0, Number(product.quantity || 0) + delta);
    if (nextQty === Number(product.quantity || 0)) return;

    try {
        await adminFetch(`/inventory/${encodeURIComponent(product.item_id)}`, {
            method: "PATCH",
            body: JSON.stringify({ quantity: nextQty }),
        });
        await loadInventory();
    } catch (err) {
        alert(err.message || "Failed to update stock quantity.");
    }
}

async function deleteProduct(product) {
    const confirmed = window.confirm(`Delete "${product.name}" from inventory?`);
    if (!confirmed) return;

    try {
        await adminFetch(`/inventory/${encodeURIComponent(product.item_id)}`, {
            method: "DELETE",
        });
        await loadInventory();
    } catch (err) {
        alert(err.message || "Failed to delete product.");
    }
}

function renderInventoryTable(products) {
    const tbody = document.getElementById("inventoryTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (!products || products.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.className = "muted";
        td.textContent = "No products found.";
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    for (const product of products) {
        const tr = document.createElement("tr");

        // Product thumbnail + name
        const prodTd = document.createElement("td");
        const cellDiv = document.createElement("div");
        cellDiv.className = "product-cell";

        if (product.image_url) {
            const img = document.createElement("img");
            img.className = "product-image";
            img.src = resolveProductImageUrl(product.image_url);
            img.alt = product.name || "Product image";
            cellDiv.appendChild(img);
        } else {
            const placeholder = document.createElement("div");
            placeholder.className = "product-image";
            placeholder.textContent = "◇";
            cellDiv.appendChild(placeholder);
        }

        const nameSpan = document.createElement("span");
        nameSpan.textContent = product.name || "Unnamed Product";
        cellDiv.appendChild(nameSpan);
        prodTd.appendChild(cellDiv);
        tr.appendChild(prodTd);

        // Brand
        const brandTd = document.createElement("td");
        brandTd.textContent = product.brand || "—";
        tr.appendChild(brandTd);

        // Stock badge + quick -/+ buttons
        const stockTd = document.createElement("td");
        const stockWrap = document.createElement("div");
        stockWrap.className = "stock-controls";

        const decBtn = document.createElement("button");
        decBtn.type = "button";
        decBtn.className = "qty-btn";
        decBtn.title = "Decrease stock by 1";
        decBtn.textContent = "−";
        decBtn.disabled = Number(product.quantity || 0) <= 0;
        decBtn.addEventListener("click", () => adjustStock(product, -1));

        const badge = createStockBadge(product.quantity);

        const incBtn = document.createElement("button");
        incBtn.type = "button";
        incBtn.className = "qty-btn";
        incBtn.title = "Increase stock by 1";
        incBtn.textContent = "+";
        incBtn.addEventListener("click", () => adjustStock(product, 1));

        stockWrap.appendChild(decBtn);
        stockWrap.appendChild(badge);
        stockWrap.appendChild(incBtn);
        stockTd.appendChild(stockWrap);
        tr.appendChild(stockTd);

        // Price
        const priceTd = document.createElement("td");
        priceTd.textContent = formatMoney(product.price);
        tr.appendChild(priceTd);

        // Category
        const catTd = document.createElement("td");
        catTd.textContent = product.category || "—";
        tr.appendChild(catTd);

        // Edit & Delete actions
        const actionTd = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "action-group";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "small-button";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => openProductModal(product));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "danger-button";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => deleteProduct(product));

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        actionTd.appendChild(actions);
        tr.appendChild(actionTd);

        tbody.appendChild(tr);
    }
}

function setPreviewImage(url) {
    const preview = document.getElementById("productImagePreview");
    const icon = document.getElementById("uploadPlaceholderIcon");
    if (!preview || !icon) return;

    if (url) {
        preview.src = url;
        preview.classList.remove("hidden");
        icon.classList.add("hidden");
    } else {
        preview.removeAttribute("src");
        preview.classList.add("hidden");
        icon.classList.remove("hidden");
    }
}

function openProductModal(product = null) {
    editingProduct = product;
    pendingImageFile = null;

    const backdrop = document.getElementById("productModalBackdrop");
    const title = document.getElementById("productModalTitle");
    const saveBtn = document.getElementById("saveProductBtn");
    const form = document.getElementById("productForm");

    form.reset();

    if (product) {
        title.textContent = "Edit Product";
        saveBtn.textContent = "Update Product";
        document.getElementById("productName").value = product.name || "";
        document.getElementById("productBrand").value = product.brand || "";

        const catSelect = document.getElementById("productCategory");
        if (product.category && !Array.from(catSelect.options).some((o) => o.value === product.category)) {
            const opt = document.createElement("option");
            opt.value = product.category;
            opt.textContent = product.category;
            catSelect.appendChild(opt);
        }
        catSelect.value = product.category || "";

        document.getElementById("productPrice").value = product.price ?? "";
        document.getElementById("productQuantity").value = product.quantity ?? 0;
        document.getElementById("productDescription").value = product.description || "";
        setPreviewImage(resolveProductImageUrl(product.image_url));
    } else {
        title.textContent = "Add Product";
        saveBtn.textContent = "Save Product";
        document.getElementById("productQuantity").value = 0;
        setPreviewImage("");
    }

    backdrop.classList.remove("hidden");
}

function closeProductModal() {
    editingProduct = null;
    pendingImageFile = null;
    document.getElementById("productModalBackdrop")?.classList.add("hidden");
}

async function handleProductSubmit(e) {
    e.preventDefault();
    const saveBtn = document.getElementById("saveProductBtn");
    saveBtn.disabled = true;

    try {
        let imageUrl = editingProduct ? editingProduct.image_url || null : null;

        if (pendingImageFile) {
            const formData = new FormData();
            formData.append("image", pendingImageFile);
            const uploadRes = await adminFetch("/upload", {
                method: "POST",
                body: formData,
            });
            if (!uploadRes) return;
            imageUrl = uploadRes.image_url;
        }

        const payload = {
            name: document.getElementById("productName").value.trim(),
            brand: document.getElementById("productBrand").value.trim(),
            category: document.getElementById("productCategory").value.trim(),
            price: parseFloat(document.getElementById("productPrice").value),
            quantity: parseInt(document.getElementById("productQuantity").value, 10),
            description: document.getElementById("productDescription").value.trim(),
            image_url: imageUrl,
        };

        if (editingProduct) {
            await adminFetch(`/inventory/${encodeURIComponent(editingProduct.item_id)}`, {
                method: "PATCH",
                body: JSON.stringify(payload),
            });
        } else {
            await adminFetch("/inventory", {
                method: "POST",
                body: JSON.stringify(payload),
            });
        }

        closeProductModal();
        await loadInventory();
    } catch (err) {
        alert(err.message || "Failed to save product.");
    } finally {
        saveBtn.disabled = false;
    }
}

async function loadInventory() {
    const search = document.getElementById("inventorySearch")?.value.trim() || "";
    const category = document.getElementById("inventoryCategoryFilter")?.value || "all";

    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (category && category !== "all") params.set("category", category);

    try {
        const data = await adminFetch(`/inventory?${params.toString()}`);
        if (!data) return;

        const stats = data.stats || {};
        document.getElementById("statTotalProducts").textContent = String(stats.total ?? 0);
        document.getElementById("statLowStock").textContent = String(stats.low_stock ?? 0);
        document.getElementById("statOutOfStock").textContent = String(stats.out_of_stock ?? 0);

        syncCategoryDropdowns(data.categories || []);
        renderInventoryTable(data.products || []);
    } catch (err) {
        console.error("Failed to load inventory:", err);
    }
}

function wireInventoryEvents() {
    document.getElementById("openAddProductBtn")?.addEventListener("click", () => openProductModal(null));
    document.getElementById("cancelProductModalBtn")?.addEventListener("click", closeProductModal);
    document.getElementById("closeProductModalIcon")?.addEventListener("click", closeProductModal);

    document.getElementById("productModalBackdrop")?.addEventListener("click", (e) => {
        if (e.target.id === "productModalBackdrop") closeProductModal();
    });

    document.getElementById("productForm")?.addEventListener("submit", handleProductSubmit);

    const fileInput = document.getElementById("productImageInput");
    const uploadArea = document.getElementById("uploadArea");

    fileInput?.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        pendingImageFile = file;
        setPreviewImage(URL.createObjectURL(file));
    });

    if (uploadArea) {
        uploadArea.addEventListener("dragover", (e) => {
            e.preventDefault();
            uploadArea.classList.add("drag-over");
        });
        uploadArea.addEventListener("dragleave", () => {
            uploadArea.classList.remove("drag-over");
        });
        uploadArea.addEventListener("drop", (e) => {
            e.preventDefault();
            uploadArea.classList.remove("drag-over");
            const file = e.dataTransfer?.files?.[0];
            if (file && file.type.startsWith("image/")) {
                pendingImageFile = file;
                setPreviewImage(URL.createObjectURL(file));
            }
        });
    }

    document.getElementById("inventorySearch")?.addEventListener("input", () => {
        clearTimeout(inventoryDebounceTimer);
        inventoryDebounceTimer = setTimeout(loadInventory, 250);
    });

    document.getElementById("inventoryCategoryFilter")?.addEventListener("change", loadInventory);
}

function resolveProductImageUrl(url) {
    if (!url) return "";
    const trimmed = String(url).trim();
    if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) {
        return trimmed;
    }
    if (trimmed.startsWith("../")) {
        return trimmed;
    }
    if (trimmed.startsWith("./")) {
        return `../${trimmed.slice(2)}`;
    }
    if (trimmed.startsWith("/")) {
        return `..${trimmed}`;
    }
    return `../${trimmed}`;
}

document.addEventListener("DOMContentLoaded", () => {
    wireInventoryEvents();
    loadInventory();
});