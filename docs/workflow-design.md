# Workforce workflow design

## Evidence and assumptions

The requirements come from the NetSphereBD project brief. The workflows below map those requirements to public Oracle NetSuite documentation. They are design research based on primary documentation. No interviews or usability studies with NetSphereBD employees were conducted.

| User need | Oracle product reference | Implementation decision |
| --- | --- | --- |
| See personal information on arrival | [Employee Center](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/article_1105111655.html) distinguishes employee self-service from manager views. | Use one identity system with two role-specific portals, and enforce permissions on every write. |
| Find pay, time off and team information quickly | [Employee Center Portlets](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/subsect_1519407120.html) places these jobs in dashboard sections. | Pair dashboard summaries with dedicated attendance, leave, project and payroll views. Use original NetSphereBD branding. |
| Understand remaining time off | [Viewing Time-Off Balances](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4762829717.html) distinguishes pending requests, booked time and balance. | Store an annual allowance and dated requests. Track request status explicitly so approval and remaining allowance can be checked together. |
| Find a decision after applying | [Viewing Time-Off Requests](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4762829575.html) lists status and date range. | Show the request in both the CEO review queue and the employee's history. |
| Coordinate attendance, projects and time off | [Time-Off Management Overview](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1519931238.html) describes allocation conflicts with approved leave. | Keep shifts and approved leave available to scheduling logic. Record project membership separately from shifts. |
| Identify the project manager and team | [Resource Allocations](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_3746701142.html) describes staffing and availability. | Make the manager, team, project type, tasks, assignees and deadlines visible within each assigned project. |

## Data model and access

Employees own attendance, shifts, leave applications and monthly salary records. Each project has a manager and member list. Each task belongs to a project and has one assignee. Server-side session records associate a sign-in with an employee. SQLite constraints prevent duplicate shifts for a person and date, duplicate monthly salary records, duplicate same-day check-ins and multiple CEO accounts.

| Activity | CEO | Employee |
| --- | --- | --- |
| Directory | Manage workforce accounts | See self and relevant project colleagues |
| Attendance and shifts | Review staff and assign shifts | See own shift and clock activity |
| Leave | Review and decide requests | Apply and check personal balance and decisions |
| Projects | Create projects, assign team and tasks | See assigned projects, manager, colleagues and tasks |
| Payroll | Prepare salary sheets and record external payment | View personal salary history |

## Pilot walkthrough

A CEO provisions two fictional staff accounts, assigns different salaries and schedules a project. Each employee signs in independently. Ask each person to identify their next shift, manager and expected net salary without instructions. Have one employee request two days of leave and the CEO approve it. Compare the employee balance before and after approval, then inspect the other employee's account for accidental disclosure. Repeat the same-day check-in and salary-entry actions to verify duplicate handling. Record completion time, errors and any terms staff misunderstood. These are proposed acceptance exercises, not measured results.
