const express = require('express');
const router = express.Router();
const { db, dbPath } = require('../database');

// In-memory telemetry counters for the Connection Monitor
const telemetry = {
  selectCount: 0,
  insertCount: 0,
  updateCount: 0,
  deleteCount: 0,
  playgroundCount: 0,
  lastQuery: 'SELECT COUNT(*) FROM students',
  lastExecutionMs: 0
};

// 1. Health & Connection Telemetry
router.get('/status', (req, res) => {
  const start = performance.now();
  try {
    const totalRow = db.prepare('SELECT COUNT(*) AS total FROM students').get();
    const deptRows = db.prepare('SELECT department, COUNT(*) AS count FROM students GROUP BY department').all();
    const duration = +(performance.now() - start).toFixed(2);

    res.json({
      connected: true,
      engine: 'SQLite 3 (better-sqlite3)',
      dbFile: dbPath,
      totalRecords: totalRow.total,
      departmentBreakdown: deptRows,
      telemetry,
      pingMs: duration
    });
  } catch (err) {
    res.status(500).json({ connected: false, error: err.message });
  }
});

// 2. READ / SEARCH all students
router.get('/students', (req, res) => {
  const start = performance.now();
  const { q } = req.query;

  try {
    let sql = 'SELECT * FROM students ORDER BY created_at DESC';
    let rows;

    if (q && q.trim() !== '') {
      sql = `
        SELECT * FROM students
        WHERE student_id LIKE ? OR name LIKE ? OR department LIKE ? OR email LIKE ?
        ORDER BY created_at DESC
      `;
      const term = `%${q.trim()}%`;
      rows = db.prepare(sql).all(term, term, term, term);
    } else {
      rows = db.prepare(sql).all();
    }

    const duration = +(performance.now() - start).toFixed(2);
    telemetry.selectCount++;
    telemetry.lastQuery = sql.replace(/\s+/g, ' ').trim();
    telemetry.lastExecutionMs = duration;

    res.json({
      success: true,
      sqlExecuted: telemetry.lastQuery,
      executionMs: duration,
      data: rows
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. INSERT a new student
router.post('/students', (req, res) => {
  const start = performance.now();
  const { student_id, name, department, email } = req.body;

  if (!student_id || !name || !department || !email) {
    return res.status(400).json({ success: false, error: 'All fields (student_id, name, department, email) are required.' });
  }

  const sql = 'INSERT INTO students (student_id, name, department, email) VALUES (?, ?, ?, ?)';
  try {
    db.prepare(sql).run(student_id.trim(), name.trim(), department.trim(), email.trim());
    const duration = +(performance.now() - start).toFixed(2);

    telemetry.insertCount++;
    telemetry.lastQuery = `INSERT INTO students VALUES ('${student_id}', '${name}', '${department}', '${email}')`;
    telemetry.lastExecutionMs = duration;

    res.status(201).json({
      success: true,
      message: `Student ${student_id} inserted successfully.`,
      sqlExecuted: telemetry.lastQuery,
      executionMs: duration
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 4. UPDATE an existing student
router.put('/students/:id', (req, res) => {
  const start = performance.now();
  const { id } = req.params;
  const { name, department, email } = req.body;

  if (!name || !department || !email) {
    return res.status(400).json({ success: false, error: 'Name, department, and email are required.' });
  }

  const sql = 'UPDATE students SET name = ?, department = ?, email = ? WHERE student_id = ?';
  try {
    const info = db.prepare(sql).run(name.trim(), department.trim(), email.trim(), id);
    const duration = +(performance.now() - start).toFixed(2);

    if (info.changes === 0) {
      return res.status(404).json({ success: false, error: `Student ID '${id}' not found.` });
    }

    telemetry.updateCount++;
    telemetry.lastQuery = `UPDATE students SET name='${name}', department='${department}', email='${email}' WHERE student_id='${id}'`;
    telemetry.lastExecutionMs = duration;

    res.json({
      success: true,
      message: `Student ${id} updated successfully.`,
      sqlExecuted: telemetry.lastQuery,
      executionMs: duration
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 5. DELETE a student
router.delete('/students/:id', (req, res) => {
  const start = performance.now();
  const { id } = req.params;
  const sql = 'DELETE FROM students WHERE student_id = ?';

  try {
    const info = db.prepare(sql).run(id);
    const duration = +(performance.now() - start).toFixed(2);

    if (info.changes === 0) {
      return res.status(404).json({ success: false, error: `Student ID '${id}' not found.` });
    }

    telemetry.deleteCount++;
    telemetry.lastQuery = `DELETE FROM students WHERE student_id = '${id}'`;
    telemetry.lastExecutionMs = duration;

    res.json({
      success: true,
      message: `Student ${id} deleted.`,
      sqlExecuted: telemetry.lastQuery,
      executionMs: duration
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. SQL QUERY PLAYGROUND
router.post('/playground', (req, res) => {
  const start = performance.now();
  const { query } = req.body;

  if (!query || !query.trim()) {
    return res.status(400).json({ success: false, error: 'SQL query cannot be empty.' });
  }

  const trimmed = query.trim();
  const upper = trimmed.toUpperCase();

  // Safety guard: block destructive schema/database commands in demo mode
  const forbidden = ['DROP ', 'ALTER ', 'ATTACH ', 'DETACH ', 'PRAGMA ', 'VACUUM'];
  if (forbidden.some((kw) => upper.includes(kw))) {
    return res.status(403).json({
      success: false,
      error: 'DDL/Administrative commands (DROP, ALTER, ATTACH, PRAGMA) are disabled in this demo playground.'
    });
  }

  try {
    const stmt = db.prepare(trimmed);
    let resultData = [];
    let rowsAffected = 0;

    if (stmt.reader) {
      // SELECT or RETURNING query
      resultData = stmt.all();
      telemetry.selectCount++;
    } else {
      // INSERT, UPDATE, or DELETE query
      const info = stmt.run();
      rowsAffected = info.changes;
      if (upper.startsWith('INSERT')) telemetry.insertCount++;
      else if (upper.startsWith('UPDATE')) telemetry.updateCount++;
      else if (upper.startsWith('DELETE')) telemetry.deleteCount++;
    }

    const duration = +(performance.now() - start).toFixed(2);
    telemetry.playgroundCount++;
    telemetry.lastQuery = trimmed.replace(/\s+/g, ' ');
    telemetry.lastExecutionMs = duration;

    res.json({
      success: true,
      isReader: stmt.reader,
      rows: resultData,
      rowsAffected,
      executionMs: duration
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;