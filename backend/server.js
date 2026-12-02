const express = require('express');
const cors = require('cors');
const path = require('path');
const studentRoutes = require('./routes/students');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve static frontend files
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// Mount API routes
app.use('/api', studentRoutes);

// Fallback to index.html for root route
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(`  JS Database Connectivity Server is Running!`);
  console.log(`  Dashboard URL : http://localhost:${PORT}`);
  console.log(`  API Base URL  : http://localhost:${PORT}/api`);
  console.log(`==================================================\n`);
});