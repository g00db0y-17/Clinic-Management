# ClinicOS ERP — Deployment, Desktop Packaging, Backup & Testing Guide

## 1. Architecture Overview
- **Single Centralized Backend & Database**: Both the responsive Web App and the Windows Desktop App (Electron) connect over HTTPS to the same Express TypeScript backend (`server.ts`) and centralized PostgreSQL database (Cloud SQL via Drizzle ORM).
- **Authentication & RBAC**: Firebase Authentication verifies user identity on every `/api/*` request (except public booking/portal endpoints). Role permissions and branch-level isolation are enforced server-side in `src/middleware/auth.ts`.

## 2. Environment Variables
The platform injects Cloud SQL runtime credentials (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`) and admin migration credentials (`SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`) automatically. Never hardcode credentials in client code.

## 3. Running & Deploying Web Application
```bash
npm install
npm run build
NODE_ENV=production npm start
```
Apply Drizzle schema migrations against PostgreSQL:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

## 4. Packaging Windows Desktop Installer (.exe)
Install Electron build tools locally on a Windows or CI build host:
```bash
npm install -D electron electron-builder
CLINICOS_APP_URL="https://your-deployed-clinicos-url" npx electron-builder --win --config electron-builder.yml
```
The signed NSIS installer (`ClinicOS-ERP-Setup-*.exe`) is written to `release/` with desktop/start-menu shortcuts and auto-update support.

## 5. Database Backup & Recovery
- **Automated Cloud SQL Backups**: Enable automated daily backups and Point-in-Time Recovery (PITR) on the Cloud SQL PostgreSQL instance.
- **Logical Export from ERP**: Super Admins can export an audited JSON snapshot anytime from **Settings -> Backup & Recovery** (`GET /api/admin/backup-export`).
- **Restore Procedure**: Restore via Cloud SQL PITR or `pg_restore` into a staging instance, verify row counts and ledger checksums, then cut over DNS/service routing.

## 6. Verification Checklist
1. **Multi-Branch Isolation**: Sign in as Super Admin to create/manage Jessore, Dhaka, and new branches; assign a Branch Admin or Receptionist to Jessore and confirm Dhaka data is blocked with HTTP 403.
2. **Duplicate Patient Warning**: Register a patient with mobile `01711000001`, then type the same mobile in Add Patient — warning banner displays the existing patient profile.
3. **Clinician-Approved Prescriptions**: Select a disease (e.g., Piles), check template medicines, save as draft (`PENDING_APPROVAL`), and approve as Doctor/Super Admin (`APPROVED`).
4. **Billing & Partial Payments**: Create a ৳5,000 invoice with ৳200 discount (Final ৳4,800), collect ৳2,000 then ৳1,000 partial payments -> Due updates accurately to ৳1,800; cancel a payment with reason -> due recalculates and cancelled payment remains in audit history.
5. **Doctor Visit Accounting**: Record visit with ৳600 default fee, edit received to ৳450 -> Discount ৳150, doctor payable & clinic retained computed per doctor's compensation model without double counting revenue.
6. **Concurrent Random Serials**: Book appointments on `/book` or `/book/jessore` -> unique random token per branch + date enforced by PostgreSQL unique index `uq_serial_branch_date_num`; cancelling retires the token permanently.
