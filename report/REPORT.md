<p align="center">
  <b>VIETNAM NATIONAL UNIVERSITY, HO CHI MINH CITY</b><br/>
  <b>UNIVERSITY OF SCIENCE - FACULTY OF INFORMATION TECHNOLOGY</b>
</p>

<p align="center">
  <img src="images/logo-hcmus.png" width="250"/>
</p>

<h1 align="center">ASSIGNMENT 2 REPORT</h1>
<h1 align="center">SCALABLE SYSTEM DESIGN & IMPLEMENTATION</h1>

<div align="center">
  <p>
    <b>Course:</b> Software Design<br/>
    <b>Instructor:</b> Pham Minh Tuan, Ngo Ngoc Dang Khoa
  </p>
  <p>
    <b>Performed by:</b><br/>
    <b>Le Tuan Loc</b> - ID: <b>23127404</b>
  </p>
  <p>Ho Chi Minh City, May 2026</p>
</div>

<div style="page-break-after: always;"></div>

<style>
  /* Tự động ngắt trang trước mỗi mục lớn (Mục 1, 2, 3...) */
  h2 {
    page-break-before: always;
    border-bottom: 2px solid #eee;
    padding-bottom: 10px;
  }
  /* Thu nhỏ font chữ của code blocks */
  pre {
    page-break-inside: auto !important;
    white-space: pre-wrap !important;
    word-break: break-word !important;
    font-size: 11px !important;
    line-height: 1.3 !important;
    background-color: #f8f9fa !important;
    border: 1px solid #ddd !important;
    border-radius: 4px !important;
  }
  code {
    white-space: pre-wrap !important;
    font-size: 11px !important;
  }
  /* Giảm khoảng cách giữa tiêu đề và code */
  h3, h4 {
    margin-bottom: 5px !important;
    margin-top: 15px !important;
  }
</style>

## 1. Evaluation Criteria
This project aims for the **Advanced Implementation** level with a full high-availability stack.

### 1.1 Implementation Levels
- **Advanced Implementation (2.0 pts):** Full system with Load Balancer + 2 API Nodes + Master-Slave Database Replication (Read/Write splitting). [**COMPLETED**]


### 1.2 Completion Checklist
| Criteria | Weight | Description | Status |
| :--- | :--- | :--- | :--- |
| **System Functionality** | 40% | Load balancer works; DB replication is active; API handles requests. | 100% |
| **Read/Write Splitting** | 20% | Correct routing of queries to Master vs. Slave. | 100% |
| **Fault Tolerance** | 10% | The system handles a single node failure gracefully. | 100% |
| **Documentation Quality** | 15% | Clear, concise, and technically accurate step-by-step guide. | 100% |
| **Video Presentation** | 15% | Professionalism, clarity of explanation, and successful live demo. | 100% |

---

## 2. System Architecture Diagram
The system is built on a 3-tier architecture designed for horizontal scalability and high availability.

<div align="center">

```mermaid
graph TD
    %% Professional Style Definitions
    classDef lb fill:#fce4ec,stroke:#f06292,stroke-width:2px,color:#880e4f;
    classDef app fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef master fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef slave fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef user fill:#f5f5f5,stroke:#9e9e9e,stroke-width:2px,color:#424242;

    %% Client Layer
    User([Internet Users]):::user -->|HTTP Requests| LB

    %% Load Balancing Layer
    subgraph LB_Layer [Load Balancing Layer]
        LB[Nginx Load Balancer]:::lb
    end

    %% Application Layer
    subgraph App_Layer [Application Layer]
        API_A[API Node A]:::app
        API_B[API Node B]:::app
    end

    %% Database Layer
    subgraph DB_Layer [Data Persistence Layer]
        direction LR
        DB_M[(PostgreSQL Master)]:::master -- "Sync" --> DB_S[(PostgreSQL Slave)]:::slave
    end

    %% Connections
    LB --> API_A
    LB --> API_B

    %% Write Paths (Master)
    API_A -- "Write" --> DB_M
    API_B -- "Write" --> DB_M

    %% Read Paths (Primary Slave)
    API_A ==>|Primary Read| DB_S
    API_B ==>|Primary Read| DB_S

    %% Fallback Paths (Master)
    API_A -.->|Fallback Read| DB_M
    API_B -.->|Fallback Read| DB_M

    %% Styling specific links
    linkStyle 4,5 stroke:#ff9800,stroke-width:2px;
    linkStyle 6,7 stroke:#4caf50,stroke-width:3px;
    linkStyle 8,9 stroke:#f44336,stroke-width:1px,stroke-dasharray: 5 5;
```

</div>

*(Figure 1: High Availability System Architecture)*

---

## 3. Configuration Snippets
This section explains the core logic and configuration files required for the system to operate.

### 3.1 Infrastructure (Docker Compose)
The `docker-compose.yml` orchestrates all 5 components. Environment variables are managed directly within the file for a streamlined deployment.

```yaml
services:
  db-master:
    image: bitnami/postgresql:latest
    container_name: db-master
    environment:
      - TZ=Asia/Ho_Chi_Minh
      - POSTGRESQL_USERNAME=postgres
      - POSTGRESQL_PASSWORD=password
      - POSTGRESQL_DATABASE=products_db
      - POSTGRESQL_REPLICATION_MODE=master
      - POSTGRESQL_REPLICATION_USER=repl_user
      - POSTGRESQL_REPLICATION_PASSWORD=repl_password
    ports:
      - "5432:5432"
    volumes:
      - master_data:/bitnami/postgresql

  db-slave:
    image: bitnami/postgresql:latest
    container_name: db-slave
    depends_on:
      - db-master
    environment:
      - TZ=Asia/Ho_Chi_Minh
      - POSTGRESQL_MASTER_HOST=db-master
      - POSTGRESQL_MASTER_PORT_NUMBER=5432
      - POSTGRESQL_REPLICATION_MODE=slave
      - POSTGRESQL_REPLICATION_USER=repl_user
      - POSTGRESQL_REPLICATION_PASSWORD=repl_password
      - POSTGRESQL_PASSWORD=password
    ports:
      - "5433:5432"
    volumes:
      - slave_data:/bitnami/postgresql

  api-node-a:
    build: ./api
    image: scalable-api:latest
    container_name: api-node-a
    depends_on:
      - db-master
      - db-slave
    environment:
      - TZ=Asia/Ho_Chi_Minh
      - NODE_NAME=Node_A
      - DB_MASTER_HOST=db-master
      - DB_SLAVE_HOST=db-slave
      - DB_USER=postgres
      - DB_PASSWORD=password
      - DB_NAME=products_db
    ports:
      - "3001:3000"

  api-node-b:
    build: ./api
    image: scalable-api:latest
    container_name: api-node-b
    depends_on:
      - db-master
      - db-slave
    environment:
      - TZ=Asia/Ho_Chi_Minh
      - NODE_NAME=Node_B
      - DB_MASTER_HOST=db-master
      - DB_SLAVE_HOST=db-slave
      - DB_USER=postgres
      - DB_PASSWORD=password
      - DB_NAME=products_db
    ports:
      - "3002:3000"

  nginx:
    image: nginx:alpine
    container_name: load-balancer
    depends_on:
      - api-node-a
      - api-node-b
    ports:
      - "80:80"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro

volumes:
  master_data:
  slave_data:

```

### 3.2 API Logic Implementation
The API is written in Node.js, utilizing a clean and modular structure to handle complex infrastructure requirements.

#### 3.2.1 Configuration & Database Pools
We maintain two separate connection pools to implement Read/Write splitting. Configurations are loaded from environment variables defined in the orchestration layer.

```javascript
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
```

#### 3.2.2 Circuit Breaker Manager for Database layer
A dedicated manager monitors the health of the Slave database. It implements the standard **CLOSED**, **OPEN**, and **HALF-OPEN** states to prevent cascading failures.

```javascript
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
```

#### 3.2.3 Read/Write Splitting & Fallback Mechanism
- **Write Operations (POST):** Routed exclusively to the `writePool` (Master DB) to ensure data integrity and immediate consistency.
- **Read Operations (GET):** Routed to `readPool` (Slave DB) by default. If the Slave is unavailable, the system automatically falls back to `writePool` (Master DB) to maintain high availability.

```javascript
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
```

### 3.3 Load Balancer (Nginx)
The Load Balancer acts as the entry point, providing high availability for the application layer through two key mechanisms:
- **Passive Health Checks:** Nginx monitors server responses in real-time. If a node fails to respond or returns an error, it is temporarily marked as unavailable.
- **Automatic Failover:** When a request hits a failing node, Nginx automatically retries the request on the next available node in the `upstream` group. The **2s timeout** ensures this transition is nearly invisible to the end user.

```nginx
worker_processes 1;

events {
    worker_connections 1024;
}

http {
    upstream backend {
        # Minimalist upstream
        server api-node-a:3000;
        server api-node-b:3000;
    }

    server {
        listen 80;

        location / {
            proxy_pass http://backend;
            
            proxy_connect_timeout 6s;
            proxy_read_timeout 6s;
            
            # Pass headers
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        }
    }
}

```

---

## 4. Setup Guide
Follow these steps to reproduce the environment.

### Step 0: Clone the Repository
Start by cloning the project to your local machine:
```bash
git clone https://github.com/KidCute1412/SoftwareDesign_Assignment-2.git
cd SoftwareDesign_Assignment-2
```

### Step 1: Deployment
No external `.env` file is needed as configurations are bundled. Run the following command:
```bash
docker compose up --build -d
```
> **Evidence:** Screenshot of the terminal showing all 5 containers successfully created and started.
![Docker Start Screenshot](images/docker-start-result.png)

### Step 2: Infrastructure Status Check
Verify that all 5 containers are up and healthy.
```bash
docker compose ps
```
> **Evidence:** Screenshot of `docker compose ps` showing all containers in "Up" status.
![Docker Status](images/docker-verify.png)

### Step 3: Core Infrastructure Verification
#### A. Database Replication Sync
To ensure the Master is successfully replicating data to the Slave, we check the record count on the Slave node after an insertion.
```bash
# Check replication status on Master to see connected Slaves
docker exec -e PGPASSWORD=password db-master psql -U postgres -d products_db -c "SELECT client_addr, state, sync_state FROM pg_stat_replication;"
```
> **Evidence:** Screenshot of the Slave database showing the same record count as the Master.
![DB Sync Check](images/db-sync-verify.png)

#### B. Nginx Round Robin Load Balancing
Call the API multiple times to verify that Nginx alternates requests between `Node_A` and `Node_B`.
```bash
# Consecutive calls to observe Round Robin
curl.exe -s http://localhost/products
```
> **Evidence:** Screenshot of responses showing different `processed_by` values.
![Round Robin Check](images/nginx-verify.png)

---

## 5. API Functional Testing (Normal State)
Verifying standard API behavior when all components are healthy.

### 5.1 Write Operation (POST /products)
#### **1st time**
- **Request:** `POST http://localhost/products`
- **Body:** `{ "name": "Lok 1", "price": 1412 }`
- **Response JSON:**
```json
{
    "message": "Success",
    "source": "Master Database (172.24.0.2)",
    "data": {
        "id": 1,
        "name": "Lok 1",
        "price": "1412",
        "created_at": "2026-05-09T01:40:28.923Z"
    },
    "processed_by": "Node_A"
}
```
#### **2nd time**
- **Request:** `POST http://localhost/products`
- **Body:** `{ "name": "Lok 2", "price": 100 }`
- **Response JSON:**
```json
{
    "message": "Success",
    "source": "Master Database (172.24.0.2)",
    "data": {
        "id": 2,
        "name": "Lok 2",
        "price": "100",
        "created_at": "2026-05-09T01:41:39.231Z"
    },
    "processed_by": "Node_B"
}
```


### 4.2 Read Operation (GET /products)

#### **1st time**
- **Request:** `GET http://localhost/products`
- **Response JSON:**
```json
{
    "source": "Slave Database (172.24.0.3)",
    "state": "CLOSED",
    "data": [
        {
            "id": 2,
            "name": "Lok 2",
            "price": "100",
            "created_at": "2026-05-09T01:41:39.231Z"
        },
        {
            "id": 1,
            "name": "Lok 1",
            "price": "1412",
            "created_at": "2026-05-09T01:40:28.923Z"
        }
    ],
    "processed_by": "Node_A"
}
```
#### **2nd time**
- **Request:** `GET http://localhost/products`
- **Response JSON:**
```json
{
    "source": "Slave Database (172.24.0.3)",
    "state": "CLOSED",
    "data": [
        {
            "id": 2,
            "name": "Lok 2",
            "price": "100",
            "created_at": "2026-05-09T01:41:39.231Z"
        },
        {
            "id": 1,
            "name": "Lok 1",
            "price": "1412",
            "created_at": "2026-05-09T01:40:28.923Z"
        }
    ],
    "processed_by": "Node_B"
}
```




---

## 6. Chaos Testing & Fault Tolerance
Demonstrating the system's resilience by simulating failures.

### 5.1 API Node Failure (Nginx Failover)
**Scenario:** Stop `api-node-b` while traffic is active.
- **Before:** Requests are distributed between Node A and Node B.
- **Action:** `docker stop api-node-b` + call GET `localhost/products`
- **After:** 100% of requests are handled by `api-node-a` with zero downtime.

**Response Example (After stopping Node B):**
```json
{
    "source": "Slave Database (172.24.0.3)",
    "state": "CLOSED",
    "data": [
        {
            "id": 2,
            "name": "Lok 2",
            "price": "100",
            "created_at": "2026-05-09T01:41:39.231Z"
        },
        {
            "id": 1,
            "name": "Lok 1",
            "price": "1412",
            "created_at": "2026-05-09T01:40:28.923Z"
        }
    ],
    "processed_by": "Node_A"
}
```


### 5.2 Slave Database Failure (Circuit Breaker)
**Scenario:** Stop `db-slave` during Read operations.
- **Action:** `docker stop db-slave`
- **Result:** The API detects the failure, trips the Circuit Breaker, and redirects reads to the Master (Fallback).

#### **Case A: State = OPEN (Immediately after failure)**
The API skips the Slave connection entirely to protect the system.
```json
{
    "source": "Master Database (172.24.0.2) (Fallback)",
    "state": "OPEN",
    "data": [
        {
            "id": 2,
            "name": "Lok 2",
            "price": "100",
            "created_at": "2026-05-09T01:41:39.231Z"
        },
        {
            "id": 1,
            "name": "Lok 1",
            "price": "1412",
            "created_at": "2026-05-09T01:40:28.923Z"
        }
    ],
    "processed_by": "Node_A"
}
```

#### **Case B: State = HALF-OPEN (After 30s recovery threshold)**
The API attempts to "probe" the Slave again to see if it has recovered.
```json
{
    "source": "Master Database (172.24.0.2) (Fallback)",
    "state": "HALF-OPEN (Failed)",
    "data": [
        {
            "id": 2,
            "name": "Lok 2",
            "price": "100",
            "created_at": "2026-05-09T01:41:39.231Z"
        },
        {
            "id": 1,
            "name": "Lok 1",
            "price": "1412",
            "created_at": "2026-05-09T01:40:28.923Z"
        }
    ],
    "processed_by": "Node_B"
}
```



---

## 7. Reference
- **GitHub Repository:** https://github.com/KidCute1412/SoftwareDesign_Assignment-2
- **Demo Video:** https://www.youtube.com/watch?v=mURkjqVRa88
