CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users (Customers & Admins)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(120) UNIQUE NOT NULL,
    username VARCHAR(60) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    first_name VARCHAR(60) NOT NULL DEFAULT '',
    last_name VARCHAR(60) NOT NULL DEFAULT '',
    role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
    street VARCHAR(150) DEFAULT '',
    city VARCHAR(80) DEFAULT '',
    province VARCHAR(20) DEFAULT 'ON',
    country VARCHAR(40) DEFAULT 'Canada',
    postal_code VARCHAR(20) DEFAULT '',
    phone VARCHAR(30) DEFAULT '',
    cardholder_name VARCHAR(100) DEFAULT '',
    card_last4 VARCHAR(4) DEFAULT '',
    card_masked VARCHAR(30) DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Products
CREATE TABLE IF NOT EXISTS products (
    item_id VARCHAR(30) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category VARCHAR(60) NOT NULL,
    brand VARCHAR(60) NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    image_url TEXT DEFAULT 'resources/images/productImg/blueHoodie.png',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Shopping Cart Items (Logged-in users & guests)
CREATE TABLE IF NOT EXISTS cart_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    guest_session_id VARCHAR(100),
    item_id VARCHAR(30) NOT NULL REFERENCES products(item_id) ON DELETE CASCADE,
    quantity INT NOT NULL CHECK (quantity > 0),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT cart_owner_check CHECK (user_id IS NOT NULL OR guest_session_id IS NOT NULL)
);

-- Purchase Orders
CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subtotal NUMERIC(10, 2) NOT NULL,
    shipping_cost NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    tax NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    total NUMERIC(10, 2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Confirmed',
    shipping_name VARCHAR(120) NOT NULL,
    shipping_address TEXT NOT NULL,
    payment_summary VARCHAR(80) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Purchase Order Line Items
CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    item_id VARCHAR(30) REFERENCES products(item_id) ON DELETE SET NULL,
    product_name VARCHAR(100) NOT NULL,
    brand VARCHAR(60) NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0)
);

-- Stateless-safe Payment Attempt Counter (for Cloudflare & multi-worker hosts)
CREATE TABLE IF NOT EXISTS payment_attempts (
    id SERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed starter products matching catalog.html
INSERT INTO products (item_id, name, description, category, brand, price, quantity, image_url) VALUES
('sw001', 'Classic Blue Hoodie', 'Heavyweight cotton fleece hoodie for everyday wear.', 'Sweaters', 'Brand1', 64.99, 35, 'resources/images/productImg/blueHoodie.png'),
('sw002', 'Forest Green Knit Sweater', 'Soft ribbed knit sweater built for cool weather.', 'Sweaters', 'Brand2', 79.99, 12, 'resources/images/productImg/greenSweater.png'),
('sw003', 'Heather Grey Crewneck', 'Minimalist brushed fleece crewneck pullover.', 'Sweaters', 'Brand1', 54.99, 4, 'resources/images/productImg/greySweater.png'),
('hw001', 'Structured Baseball Cap', 'Breathable cotton twill cap with adjustable clasp.', 'Headwear', 'Brand3', 29.99, 40, 'resources/images/productImg/blueHoodie.png'),
('ac001', 'Classic Leather Belt', 'Full-grain leather belt with brushed metal buckle.', 'Accessories', 'Brand2', 45.00, 0, 'resources/images/productImg/greySweater.png')
ON CONFLICT (item_id) DO NOTHING;