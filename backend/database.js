const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

// Ensure the database directory exists
const dbDir = path.join(__dirname, '..', 'database');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'students.db');
const db = new Database(dbPath);

// Enable Write-Ahead Logging for better concurrency and performance
db.pragma('journal_mode = WAL');

// Create the students table
db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    student_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Seed sample records if the table is empty
const countStmt = db.prepare('SELECT COUNT(*) AS count FROM students');
const { count } = countStmt.get();

if (count === 0) {
  const insertSeed = db.prepare(`
    INSERT INTO students (student_id, name, department, email)
    VALUES (@student_id, @name, @department, @email)
  `);

  const sampleStudents = [
    { student_id: 'STU-101', name: 'Aarav Sharma', department: 'Computer Science', email: 'aarav.sharma@university.edu' },
    { student_id: 'STU-102', name: 'Diya Patel', department: 'Artificial Intelligence', email: 'diya.patel@university.edu' },
    { student_id: 'STU-103', name: 'Rohan Verma', department: 'Data Science', email: 'rohan.verma@university.edu' },
    { student_id: 'STU-104', name: 'Meera Nair', department: 'Electronics & Comm.', email: 'meera.nair@university.edu' }
  ];

  const seedMany = db.transaction((students) => {
    for (const s of students) insertSeed.run(s);
  });

  seedMany(sampleStudents);
}

module.exports = { db, dbPath };