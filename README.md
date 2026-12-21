# Lucern Tasks

My90-style team to-do app for Lucern Capital Partners. It maps 1-to-1 to Frank Forte's **Lucern Team Tasks** Google Sheet (`Tasks` and `Closed` tabs).

## Sheet columns

`Task`, `Assignee`, `Property / Area`, `Status`, `Due Date`, `Notes`, `Updated By`, `Last Updated`

Dropdowns:

- Assignee: Frank, David, Amber, Anthony, Karen
- Property / Area: General, Laurel Commerce, Edmonston, Kirby, Innovation Park, Ardena, N Graham, Marathea, Kingspark, Old Alexandria
- Status: Open, In Progress, Closed

## Run locally

```bash
npm install
npm run dev
```

The app uses Postgres when `DATABASE_URL` is set, and a local PGlite database otherwise. Google Sheets sync is optional: set `GOOGLE_SERVICE_ACCOUNT_JSON` to a service account that can edit spreadsheet `1dKk1-4uqbEDeXO_s3bR-R6lNTIRrEcgpWZeNnSIJnZU`. Without that secret, the app runs on built-in server storage.

## Workflow

- Check a to-do to mark it done. It stays on the running list until archived.
- **Archive Done** moves completed items to Archived / Closed.
- **Restore** brings a closed item back to the running list.
- Import and export `.xlsx` / `.csv` files that match the sheet structure.
