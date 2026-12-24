const mysql = require('mysql2/promise');

function getPool() {
  if (!global.classioPool) {
    const pool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'classio',
      waitForConnections: true,
      connectionLimit: 10,
      charset: 'utf8mb4',
      dateStrings:true, timezone: 'Z'
    });
    pool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });
    global.classioPool = pool;
  }
  return global.classioPool;
}

async function query(sql, params) {
  const [rows] = await getPool().query(sql, params || []);
  return rows;
}

async function queryOne(sql, params) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function withTransaction(work) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { getPool, query, queryOne, withTransaction };
