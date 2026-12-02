const API_BASE = '/api';

// Navigation switching
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`view-${btn.dataset.view}`).classList.add('active');
  });
});

// Theme Toggle
document.getElementById('themeToggle').addEventListener('click', () => {
  const html = document.documentElement;
  html.setAttribute('data-theme', html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
});

// Update top SQL execution banner
function updateSqlBanner(sql, ms) {
  if (sql) document.getElementById('lastSqlBanner').textContent = sql;
  if (ms !== undefined) document.getElementById('lastSqlTime').textContent = `${ms} ms`;
}

// 1. Fetch Connection Status & Telemetry
async function loadDashboardStatus() {
  const badge = document.getElementById('connectionBadge');
  const text = document.getElementById('connectionText');

  try {
    const res = await fetch(`${API_BASE}/status`);
    const data = await res.json();

    if (data.connected) {
      badge.className = 'status-pill connected';
      text.textContent = 'Connected to SQLite Database';
      document.getElementById('engineLabel').textContent = data.engine;
      document.getElementById('latencyLabel').textContent = `${data.pingMs} ms`;

      document.getElementById('kpiTotal').textContent = data.totalRecords;
      document.getElementById('kpiSelect').textContent = data.telemetry.selectCount;
      document.getElementById('kpiWrite').textContent =
        data.telemetry.insertCount + data.telemetry.updateCount;
      document.getElementById('kpiDelete').textContent = data.telemetry.deleteCount;

      updateSqlBanner(data.telemetry.lastQuery, data.telemetry.lastExecutionMs);

      const deptContainer = document.getElementById('deptBreakdown');
      deptContainer.innerHTML = data.departmentBreakdown.length
        ? data.departmentBreakdown
            .map(
              (d) => `
              <div class="dept-row">
                <span>${d.department}</span>
                <strong>${d.count}</strong>
              </div>`
            )
            .join('')
        : '<p class="muted">No records available.</p>';
    } else {
      throw new Error(data.error);
    }
  } catch (err) {
    badge.className = 'status-pill disconnected';
    text.textContent = 'Database Disconnected';
  }
}

// 2. Load & Render Students Table
async function loadStudents(searchQuery = '') {
  try {
    const url = searchQuery
      ? `${API_BASE}/students?q=${encodeURIComponent(searchQuery)}`
      : `${API_BASE}/students`;

    const res = await fetch(url);
    const result = await res.json();

    if (result.success) {
      updateSqlBanner(result.sqlExecuted, result.executionMs);
      const tbody = document.getElementById('studentsTableBody');

      if (result.data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No student records found.</td></tr>';
        return;
      }

      tbody.innerHTML = result.data
        .map(
          (s) => `
          <tr>
            <td><strong>${s.student_id}</strong></td>
            <td>${s.name}</td>
            <td>${s.department}</td>
            <td>${s.email}</td>
            <td>${s.created_at}</td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="openEditModal('${s.student_id}', '${escapeHtml(s.name)}', '${escapeHtml(s.department)}', '${escapeHtml(s.email)}')">Edit</button>
              <button class="btn btn-danger btn-sm" onclick="deleteStudent('${s.student_id}')">Delete</button>
            </td>
          </tr>`
        )
        .join('');
    }
  } catch (err) {
    console.error('Error loading students:', err);
  }
}

function escapeHtml(str) {
  return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

// 3. Insert Student Form
document.getElementById('insertForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('insertFeedback');

  const payload = {
    student_id: document.getElementById('studentId').value,
    name: document.getElementById('studentName').value,
    department: document.getElementById('studentDept').value,
    email: document.getElementById('studentEmail').value
  };

  try {
    const res = await fetch(`${API_BASE}/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    feedback.classList.remove('hidden', 'success', 'error');
    if (data.success) {
      feedback.classList.add('success');
      feedback.textContent = `✅ ${data.message} (${data.executionMs} ms)`;
      e.target.reset();
      await syncAll();
    } else {
      feedback.classList.add('error');
      feedback.textContent = `❌ SQL Error: ${data.error}`;
    }
  } catch (err) {
    feedback.classList.remove('hidden');
    feedback.classList.add('error');
    feedback.textContent = `❌ Network Error: ${err.message}`;
  }
});

// 4. Edit Modal & Update Student
window.openEditModal = (id, name, dept, email) => {
  document.getElementById('editStudentId').value = id;
  document.getElementById('editIdDisplay').textContent = id;
  document.getElementById('editName').value = name;
  document.getElementById('editDept').value = dept;
  document.getElementById('editEmail').value = email;
  document.getElementById('editModal').classList.remove('hidden');
};

document.getElementById('closeModalBtn').addEventListener('click', () => {
  document.getElementById('editModal').classList.add('hidden');
});

document.getElementById('editForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('editStudentId').value;
  const payload = {
    name: document.getElementById('editName').value,
    department: document.getElementById('editDept').value,
    email: document.getElementById('editEmail').value
  };

  const res = await fetch(`${API_BASE}/students/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();

  if (data.success) {
    document.getElementById('editModal').classList.add('hidden');
    await syncAll();
  } else {
    alert(`Update failed: ${data.error}`);
  }
});

// 5. Delete Student
window.deleteStudent = async (id) => {
  if (!confirm(`Execute DELETE FROM students WHERE student_id = '${id}'?`)) return;

  const res = await fetch(`${API_BASE}/students/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
  const data = await res.json();

  if (data.success) {
    await syncAll();
  } else {
    alert(`Delete failed: ${data.error}`);
  }
};

// 6. Live Search Input
document.getElementById('searchInput').addEventListener('input', (e) => {
  loadStudents(e.target.value);
});

// 7. SQL Query Playground
document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('sqlEditor').value = btn.dataset.sql;
  });
});

document.getElementById('runSqlBtn').addEventListener('click', async () => {
  const query = document.getElementById('sqlEditor').value;
  const outputDiv = document.getElementById('playgroundOutput');
  const metaSpan = document.getElementById('playgroundMeta');

  try {
    const res = await fetch(`${API_BASE}/playground`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });
    const data = await res.json();

    if (!data.success) {
      metaSpan.textContent = '';
      outputDiv.innerHTML = `<div class="feedback-box error">❌ SQLite Error: ${data.error}</div>`;
      return;
    }

    metaSpan.textContent = `Executed in ${data.executionMs} ms`;
    await loadDashboardStatus();
    await loadStudents(document.getElementById('searchInput').value);

    if (data.isReader) {
      if (data.rows.length === 0) {
        outputDiv.innerHTML = '<p>Query executed successfully. 0 rows returned.</p>';
        return;
      }
      const cols = Object.keys(data.rows[0]);
      const headerHtml = cols.map((c) => `<th>${c}</th>`).join('');
      const bodyHtml = data.rows
        .map((row) => `<tr>${cols.map((c) => `<td>${row[c]}</td>`).join('')}</tr>`)
        .join('');

      outputDiv.innerHTML = `
        <div class="table-responsive">
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${bodyHtml}</tbody>
          </table>
        </div>`;
    } else {
      outputDiv.innerHTML = `<div class="feedback-box success">✅ Query executed successfully. Rows affected: <strong>${data.rowsAffected}</strong></div>`;
    }
  } catch (err) {
    outputDiv.innerHTML = `<div class="feedback-box error">❌ Request failed: ${err.message}</div>`;
  }
});

// Sync everything
async function syncAll() {
  await loadDashboardStatus();
  await loadStudents(document.getElementById('searchInput').value);
}

document.getElementById('refreshAllBtn').addEventListener('click', syncAll);

// Initial load
syncAll();