CREATE TABLE IF NOT EXISTS employees (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 role TEXT NOT NULL CHECK(role IN ('ceo','employee')), department TEXT NOT NULL,
 title TEXT NOT NULL, quota INTEGER NOT NULL CHECK(quota BETWEEN 0 AND 366),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 salt TEXT NOT NULL, hash TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS single_ceo ON employees(role) WHERE role='ceo';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,employeeId TEXT NOT NULL REFERENCES employees,expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS session_owner ON sessions(employeeId);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS attendance(id TEXT PRIMARY KEY,employeeId TEXT NOT NULL REFERENCES employees,date TEXT NOT NULL,
 clockIn TEXT NOT NULL,clockOut TEXT, UNIQUE(employeeId,date));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS open_clock ON attendance(employeeId) WHERE clockOut IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS leaves(id TEXT PRIMARY KEY,employeeId TEXT NOT NULL REFERENCES employees,type TEXT NOT NULL,
 start TEXT NOT NULL,end TEXT NOT NULL,days INTEGER NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS leave_dates ON leaves(employeeId,start,end,status);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS shifts(id TEXT PRIMARY KEY,employeeId TEXT NOT NULL REFERENCES employees,date TEXT NOT NULL,
 start TEXT NOT NULL,end TEXT NOT NULL,location TEXT NOT NULL, UNIQUE(employeeId,date));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL,managerId TEXT NOT NULL REFERENCES employees,
 members TEXT NOT NULL CHECK(json_valid(members)),status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed')));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects,employeeId TEXT NOT NULL REFERENCES employees,
 title TEXT NOT NULL,due TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS project_tasks ON tasks(projectId);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS payroll(id TEXT PRIMARY KEY, employeeId TEXT NOT NULL REFERENCES employees,month TEXT NOT NULL,
 base INTEGER NOT NULL,allowance INTEGER NOT NULL,deduction INTEGER NOT NULL,net INTEGER NOT NULL CHECK(net>=0),payDate TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','paid')),paidAt TEXT, UNIQUE(employeeId,month));
