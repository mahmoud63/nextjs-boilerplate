This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Nutrition and InBody

Set `DATABASE_URL` for Prisma, run `npm install`, and use `npx prisma generate` after schema changes. The MongoDB models for meals, targets, reports and Gemini preferences are additive. Include the declared indexes when applying the Prisma schema to a deployment.

For photo analysis, provision `TRACKER_KEY_ENCRYPTION_SECRET` as 32 random bytes encoded in 64 hexadecimal characters. Keep this value in server-side environment configuration, stable across restarts and all instances accessing the same database. Replacing it without migrating the encrypted records requires users to enter their Google keys again. Generate a new value for a fresh deployment with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.

Each signed-in user can manage their own API key, primary model and optional fallback in Settings → Google Gemini. Manual entry and JSON import work without a key. Scan requests send the selected image to Google's [Gemini Interactions API](https://ai.google.dev/gemini-api/docs/interactions) with `store: false`. The app stores the confirmed values. Google’s [data terms](https://ai.google.dev/gemini-api/terms) apply to submitted content. Use a paid project for private data. Each retry may incur charges.

Nutrition uses local calendar dates for meals. Daily goals apply from the selected date forward. Single-day overrides take precedence on their date. InBody measurements use the local time printed on the report. Exported JSON can contain personal identifiers and should be kept private. Import it through **InBody → Add report**. The recommendation in a report is only applied after explicitly saving a new target.

Run `npm run test:nutrition` to check date boundaries, food and report validation, response parsing and model fallback with simulated Google responses.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
