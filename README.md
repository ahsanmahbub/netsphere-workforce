# NetSphereBD Workforce

An independent workforce management application with CEO and employee portals. It runs on Node.js with a persistent SQLite database or as a Cloudflare Worker with D1. The portal opens at company sign-in. The server selects the CEO or employee workspace from the authenticated account.

## Run locally

Install Node.js 24 or later, extract the project and open a terminal in its folder.

```sh
npm test
npm start
```

Open **http://localhost:3000**. To create the first CEO, open **http://localhost:3000/setup**, enter the one-time code printed in the terminal, and choose your name, email and password. Return to the dashboard and sign in. Use the same browser hostname throughout. Each database supports one CEO. You can restart with the same data directory to retain your accounts and records. The setup page rejects additional CEO accounts.

## First day

1. Open the employee directory as CEO and add a staff member with a job title, department, annual allowance and temporary password. Give the employee their credentials privately.
2. Assign a shift with office date, time and location. Create a project with a manager and team, then assign tasks and due dates.
3. Sign in as the employee in a different browser profile. Check the assigned shift, clock in, inspect the project and submit a leave request. Change the temporary password using the account controls.
4. Return to the CEO portal to review the request. The employee can see its decision and updated balance.
5. Add the monthly salary, allowances, deductions and planned payment date. Record payment after the actual transfer. The employee can see their own monthly record.

## Deploy on GitHub pushes

Connect the GitHub repository to a Render Blueprint once and review the paid service and disk in Render before confirming. The included render.yaml keeps SQLite on a persistent disk and deploys subsequent pushes after the GitHub Actions checks pass. Set a private SETUP_CODE at initial deployment. Open /setup on the new host and create your CEO account. Each host has its own database; existing hosted records are not copied. If using a custom domain set PUBLIC_ORIGIN to its full HTTPS origin.

## Hosting for your team

The private hosted preview is accessible to its owner. For staff access, deploy the source to your company host under HTTPS, or configure an appropriate site audience after setting up the CEO account. Application credentials and roles still apply. A GitHub repository stores source code. The app needs a running server and persistent database.

For a single-server deployment, use the included Dockerfile. Set the public HTTPS origin to the actual hostname routed by your TLS reverse proxy. Bind the backend port to loopback so clients use the proxy.

```sh
docker build -t netsphere-workforce .
docker volume create workforce-data
docker run -d --name workforce --restart unless-stopped \
  -p 127.0.0.1:3000:3000 -v workforce-data:/var/lib/workforce \
  -e PUBLIC_ORIGIN=https://staff.example.com netsphere-workforce
docker logs workforce
```

Open /setup through the HTTPS hostname with the terminal setup code. Restrict access to server logs. For manual Node hosting, set DATA_DIR to a durable directory, PORT to the listen port and HOST to the bind interface. Set PUBLIC_ORIGIN behind an HTTPS proxy. Keep the database, logs, account credentials and setup codes out of git. Back up the SQLite database using SQLite's online backup facility, or stop the service before copying the full data directory. Restore backups on a separate instance and verify attendance and payroll histories before relying on them.

For Worker hosting, run `npm run build`, bind D1 as `DB`, apply the SQL migration and set `SETUP_CODE` as a deployment secret. Use `dist/server/index.js` as the entry point. The Sites packaging workflow includes the D1 migration automatically. A fresh deployment has zero live employees and payslips.

## Operating assumptions

- All shifts use Dhaka office time. A shift starts and ends on the same date. The scheduling form supports one shift per employee per date.
- The leave model counts inclusive calendar days against an individual annual allowance. Requests spanning December and January must be split by year. Agree the company's weekend, holiday, carry-forward and leave-category rules before payroll use.
- Salaries use BDT. A payslip is base pay plus allowances minus the deductions entered by the CEO. A payment confirmation records an external payment. Tax calculation, bank transfers and automatic salary proration require separate integrations.
- Team members can see project colleagues and project tasks. Employee attendance, leave and salary records are scoped to the signed-in employee. A project manager assignment describes a project responsibility and does not grant CEO privileges.
- This release targets a single organization. The dashboard loads the role's visible records together. Benchmark with your expected volume before importing a large historical dataset.
- App acceptance testing should include a complete pay period using fictional figures, a backup restoration, and review of the company's actual leave and salary rules. No Oracle tenant, SuiteCloud deployment, finance ledger, or Oracle subscription is included.

## Research and implementation

See [Workflow design](docs/workflow-design.md) for the Oracle product sources, user journeys, and data model.
