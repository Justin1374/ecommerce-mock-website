const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, val] of Object.entries(attrs)) {
        el.setAttribute(key, String(val));
    }
    return el;
}

function renderSalesChart(monthlySales) {
    const svg = document.getElementById("salesChart");
    if (!svg) return;
    svg.innerHTML = "";

    const data = Array.isArray(monthlySales) && monthlySales.length ? monthlySales : [];

    // Horizontal grid lines
    const gridGroup = svgEl("g", { stroke: "#e8e8e8", "stroke-width": 1 });
    for (const y of [25, 75, 125, 175]) {
        gridGroup.appendChild(svgEl("line", { x1: 45, y1: y, x2: 580, y2: y }));
    }
    svg.appendChild(gridGroup);

    if (data.length === 0) return;

    const maxTotal = Math.max(...data.map((m) => Number(m.total || 0)), 1);

    // Y-axis reference labels (max and $0)
    const yLabels = svgEl("g", { fill: "#777", "font-size": 11 });
    const topLabel = svgEl("text", { x: 4, y: 29 });
    topLabel.textContent = `$${Math.round(maxTotal)}`;
    const bottomLabel = svgEl("text", { x: 4, y: 179 });
    bottomLabel.textContent = "$0";
    yLabels.appendChild(topLabel);
    yLabels.appendChild(bottomLabel);
    svg.appendChild(yLabels);

    const startX = 55;
    const endX = 570;
    const stepX = data.length > 1 ? (endX - startX) / (data.length - 1) : 0;

    const coords = data.map((entry, idx) => {
        const total = Number(entry.total || 0);
        const x = Math.round(startX + idx * stepX);
        const y = Math.round(175 - (total / maxTotal) * 145);
        return { x, y, label: entry.label || "", total };
    });

    // Shaded area under curve
    const linePath = coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
    const areaPath = `${linePath} L${coords[coords.length - 1].x} 175 L${coords[0].x} 175 Z`;
    svg.appendChild(svgEl("path", { d: areaPath, fill: "#f36b32", opacity: ".14" }));

    // Line stroke
    svg.appendChild(svgEl("polyline", {
        points: coords.map((p) => `${p.x},${p.y}`).join(" "),
        fill: "none",
        stroke: "#f36b32",
        "stroke-width": 4,
    }));

    // Data points with hover tooltips + month labels
    const labelsGroup = svgEl("g", { fill: "#777", "font-size": 12, "text-anchor": "middle" });
    for (const pt of coords) {
        const dot = svgEl("circle", { cx: pt.x, cy: pt.y, r: 4.5, fill: "#f36b32" });
        const tip = svgEl("title");
        tip.textContent = `${pt.label}: ${formatMoney(pt.total)}`;
        dot.appendChild(tip);
        svg.appendChild(dot);

        const text = svgEl("text", { x: pt.x, y: 205 });
        text.textContent = pt.label;
        labelsGroup.appendChild(text);
    }
    svg.appendChild(labelsGroup);
}

async function loadDashboard() {
    try {
        const data = await adminFetch("/dashboard");
        if (!data) return;

        document.getElementById("statTotalSales").textContent = formatMoney(data.total_sales);
        document.getElementById("statTotalOrders").textContent = String(data.total_orders ?? 0);
        document.getElementById("statTotalCustomers").textContent = String(data.total_customers ?? 0);
        document.getElementById("statTotalProducts").textContent = String(data.total_products ?? 0);

        renderSalesChart(data.monthly_sales);

        const brands = Array.isArray(data.top_brands) ? data.top_brands : [];
        for (let i = 0; i < 3; i++) {
            const el = document.getElementById(`brand${i + 1}`);
            if (!el) continue;
            const entry = brands[i];
            if (entry) {
                el.textContent = `${i + 1}. ${entry.brand} — ${entry.units} sold (${formatMoney(entry.revenue)})`;
            } else {
                el.textContent = "N/A";
            }
        }
    } catch (err) {
        console.error("Failed to load dashboard:", err);
    }
}

document.addEventListener("DOMContentLoaded", loadDashboard);