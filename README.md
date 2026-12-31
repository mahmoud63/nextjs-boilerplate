This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Coaching

Open **Coaching** in the signed-in navigation or go to `/coaching`. Any active account can coach multiple people and have one coach of its own. Generate a code and share it privately. The trainee uses **My coach → Check code**, checks the name and reviews the permissions before selecting **Connect & share**. Replace the code or turn off invites to prevent future joins with that code. Either person can disconnect. A new connection requires a new confirmation.

- **Workouts** shows the current plan and previous sessions, including sets, reps, weights and timed work. Pick one of your routines with exercises. **Assign and start** begins a new cycle. **Add to library** leaves the current cycle alone. Both make independent copies of the day schedule, exercise settings and notes. Uploaded media and exercise reference links are excluded. Previous routines and logs stay with the trainee.
- **Report** shows the latest saved training review. Viewing it does not call Gemini or share the trainee’s key.
- **Meals** shows food, quantities, calories and recorded macros. Targets can apply to one date or take effect going forward. A new ongoing target clears a one-day override on the same date. Later scheduled goals are preserved.
- **InBody** shows saved measurements and changes from the preceding scan. Meal notes, scan names, device details and free-text scan annotations are excluded.

The Prisma models use MongoDB's built-in document IDs to enforce one invite per coach and one incoming coaching link per trainee. Use a replica set or Atlas for transactions and regenerate Prisma Client after updating. The schema includes lookup indexes on the new collections. Use the project’s normal schema sync process to apply indexes. No new environment variables are required.

Run `npm run test:coaching` for the connection, data sharing, routine copying and target checks.

## Weekly meal planning

**Nutrition → Week plan** is your own calendar. For a client, open **Coaching → Trainee meal plans** and select a name, or click **Meal plan** beside a trainee. Pick a date and use **Custom meal** to assign a meal only to that person. You can repeat meals within a Monday–Sunday week. Copying forward to an empty week carries only your assignments when you are coaching.

**Coaching → Meal library** stores your private meals and weekly templates separately from every calendar. Create a reusable meal with its calories, optional portion and protein. Build a named week with saved or custom meals. Choose **Assign**, check the trainee and dates, then confirm. The app adds independent copies, preserves existing meals and skips identical entries. Editing or deleting a template leaves previous assignments intact. Each trainee can manage their own plan. A connected coach can edit only the unlogged meals they assigned. Disconnecting leaves the schedule with the trainee.

Regenerate Prisma Client after updating the schema. MealTemplate uses the existing MongoDB connection and a separate collection. Include its owner index in your normal deployment schema sync.

Only the person eating can use **Calories → Mark eaten** or **Swap meal**. A swap accepts a photo or manual entry. The diary counts the saved food once. Removing that entry from the diary makes its planned slot available again. The new PlannedMeal collection uses the existing MongoDB connection.

## Progress and navigation

Use the profile avatar to open **History** or **Strength & weight stats**. The five main destinations are Training, Routines, Nutrition, Explore and Coaching. In **Administration → Users**, expand or collapse coaches to show their trainees, including nested teams.

- Compare 4, 8 or 12 weeks ending today. [Training volume](https://pmc.ncbi.nlm.nih.gov/articles/PMC4215195/) sums external weight times repetitions. Strength tracks the highest weekly [Epley estimate](https://pmc.ncbi.nlm.nih.gov/articles/PMC7739658/) for sets of 2–10 reps or the recorded weight for a single. Higher reps contribute to volume only. Sets can differ in effort, so these are estimates. Skipped workouts and timed or known bodyweight movements do not contribute to weighted totals.
- To reduce the effect of [day-to-day fluctuations](https://pmc.ncbi.nlm.nih.gov/articles/PMC7192384/), each weekly average uses the last weigh-in per day, falling back to the latest InBody measurement that day. Calorie averages include only days with saved meals, which may include partial days. Goal differences use days with both meals and a target.

Run `npm run test:planning` to check plan validation, coaching permissions, diary logging, progress calculations and the admin tree.

## Training reports

Open **Profile → History → Training report** to review the last 4, 8 or 12 weeks. The report uses the Google key and models configured in Settings. Generation is on demand. The server sends exercise names, target muscles, current targets, logged dates, reps, loads, durations, distances, unlogged planned movements, training goal and computed progression options. Account information, photos, notes and body measurements are excluded. The newest validated report replaces the previous one. Resetting the training cycle preserves history. Wiping workout history removes the report.

The app matches historical logs by exercise name. Conflicting prescriptions or unrecognized movements are marked for review. One session is a baseline. The two most recent sessions must be on different UTC dates in the past three weeks with consistent loads and complete set counts for a load change. A fixed target requires an extra rep per set, and ranges require the top of the range. Increases use half-kilogram steps capped at 5%. These conservative app rules are informed by [ACSM progression guidance](https://pubmed.ncbi.nlm.nih.gov/11828249/). Compare performance within each exercise and review the suggestions before using them.

Run `npm run test:training` for the training rules, privacy boundaries and simulated model responses.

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
