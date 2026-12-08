# WAQT — Deployment & Operations

## Target Production Stack
- **Source Control & CI:** GitHub (`main` branch + `.github/workflows/ci.yml`)
- **Web App:** Vercel (`vercel-build` runs `prisma generate && next build`)
- **Database:** Neon Serverless PostgreSQL (`?sslmode=require` pooled URL)
- **Object Storage:** Cloudinary (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) or Cloudflare R2
- **Cache/Queue (Optional):** Managed Redis (Upstash) for `workers/index.ts` BullMQ worker

## Cloud Setup Steps (GitHub + Neon + Cloudinary + Vercel)

1. **Neon PostgreSQL:**
   - Create a Neon project and copy the **Pooled connection string** (`?sslmode=require`) into `DATABASE_URL`.
   - Run initial production schema migration against Neon:
     ```bash
     DATABASE_URL="<neon-direct-or-pooled-url>" npx prisma migrate deploy
     ```
   - Optional demo seed:
     ```bash
     DATABASE_URL="<neon-url>" npm run db:seed
     ```

2. **Cloudinary:**
   - Copy **Cloud Name**, **API Key**, and **API Secret** from the Cloudinary Console into `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` (or set `CLOUDINARY_URL`).
   - Optionally set `CLOUDINARY_UPLOAD_FOLDER="waqt-attachments"`.

3. **GitHub:**
   - Create a new empty repository on GitHub (`waqt`), then push:
     ```bash
     git remote add origin https://github.com/<your-username>/waqt.git
     git push -u origin main
     ```

4. **Vercel:**
   - Import the GitHub repository in Vercel (Build Command automatically uses `npm run build` / `vercel-build` with `postinstall: prisma generate`).
   - Add environment variables in Vercel Project Settings:
     - `DATABASE_URL` (Neon connection string)
     - `AUTH_SECRET` (`openssl rand -base64 32`)
     - `AUTH_URL` and `NEXT_PUBLIC_APP_URL` (`https://<your-project>.vercel.app`)
     - `ENCRYPTION_KEY` (`openssl rand -hex 32`)
     - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
     - Optional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, AI provider keys.

## Backup & Recovery Strategy
- **PostgreSQL (Neon):** Enable automated point-in-time recovery (branching/history) plus periodic `pg_dump` exports.
- **User-Level Portability:** Users can export their complete workspace as JSON anytime via `Settings → Export All WAQT Data`.
