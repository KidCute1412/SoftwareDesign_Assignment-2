const express = require('express');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
app.use(express.json());

// Configuration Constants
const CONFIG = {
  PORT: process.env.PORT || 3000,
  NODE_NAME: process.env.NODE_NAME || 'Unknown_Node',
  RECOVERY_THRESHOLD: 30000,
  DB: {
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_NAME || 'products_db',
    port: 5432,
  }
};

// Database Connection Pools
const poolConfig = { ...CONFIG.DB };
const writePool = new Pool({ ...poolConfig, host: process.env.DB_MASTER_HOST || 'db-master' });
const readPool = new Pool({ 
  ...poolConfig, 
  host: process.env.DB_SLAVE_HOST || 'db-slave', 
  connectionTimeoutMillis: 3000,
  statement_timeout: 3000
});

// Circuit Breaker Manager for Slave Database
const SlaveCircuitBreaker = {
  isAvailable: true,
  lastErrorTime: 0,

  getState() {
    if (this.isAvailable) return "CLOSED";
    const elapsed = Date.now() - this.lastErrorTime;
    return elapsed > CONFIG.RECOVERY_THRESHOLD ? "HALF-OPEN" : "OPEN";
  },

  onSuccess() { this.isAvailable = true; },
  onFailure() {
    this.isAvailable = false;
    this.lastErrorTime = Date.now();
  }
};

// Database Operations Helper
const db = {
  async getMetadata(pool) {
    const { rows } = await pool.query('SELECT pg_is_in_recovery() as is_slave, inet_server_addr() as ip');
    const { is_slave, ip } = rows[0];
    return `${is_slave ? 'Slave' : 'Master'} Database (${ip})`;
  },

  async getAllProducts(pool) {
    const { rows } = await pool.query('SELECT * FROM products ORDER BY created_at DESC');
    return rows;
  },

  async init() {
    const query = `
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        price DECIMAL NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;
    while (true) {
      try {
        await writePool.query(query);
        console.log('Database initialized successfully');
        break;
      } catch (e) {
        console.log('DB Connection failed, retrying in 2 seconds...');
        await new Promise(res => setTimeout(res, 2000));
      }
    }
  }
};

// Initialize Database Table
db.init();

// --- Routes ---

app.get('/health', (req, res) => res.json({ status: 'UP', node: CONFIG.NODE_NAME }));

app.post('/products', async (req, res) => {
  const { name, price } = req.body;
  if (!name || !price) return res.status(400).json({ error: 'Name and price required' });
  try {
    const { rows } = await writePool.query('INSERT INTO products (name, price) VALUES ($1, $2) RETURNING *', [name, price]);
    const source = await db.getMetadata(writePool);
    res.status(201).json({ message: 'Success', source, data: rows[0], processed_by: CONFIG.NODE_NAME });
  } catch (err) { res.status(500).json({ error: 'Write failed' }); }
});

app.get('/products', async (req, res) => {
  let state = SlaveCircuitBreaker.getState();
  if (state !== "OPEN") {
    try {
      const [source, data] = await Promise.all([db.getMetadata(readPool), db.getAllProducts(readPool)]);
      SlaveCircuitBreaker.onSuccess();
      return res.json({ source, state, data, processed_by: CONFIG.NODE_NAME });
    } catch (err) {
      SlaveCircuitBreaker.onFailure();
      state = state === "HALF-OPEN" ? "HALF-OPEN (Failed)" : "OPEN (Just Tripped)";
    }
  }
  try {
    const [source, data] = await Promise.all([db.getMetadata(writePool), db.getAllProducts(writePool)]);
    res.json({ source: `${source} (Fallback)`, state, data, processed_by: CONFIG.NODE_NAME });
  } catch (err) { res.status(500).json({ error: 'All database nodes down' }); }
});

app.listen(CONFIG.PORT, () => console.log(`API [${CONFIG.NODE_NAME}] running on ${CONFIG.PORT}`));
