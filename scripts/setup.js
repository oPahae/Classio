const path = require('node:path');
const fs = require('node:fs');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const { email, password } = require('../lib/validate');
const root = path.resolve(__dirname, '..');
require('@next/env').loadEnvConfig(root);

async function adminCredentials() {
  const address = email(process.env.ADMIN_EMAIL);
  const secret = password(process.env.ADMIN_PASSWORD);
  return [address, await bcrypt.hash(secret, 12)];
}

async function main() {
  const action = process.argv[2];
  const env = process.env;
  const name = env.DB_NAME;
  if (!['schema', 'upgrade', 'admin'].includes(action)) {
    throw Error('Utilisez npm run setup, npm run upgrade ou npm run admin.');
  }
  if (
    !name ||
    !/^[a-z0-9_]{1,64}$/i.test(name) ||
    /^(mysql|sys|information_schema|performance_schema|ndbinfo)$/i.test(name)
  ) {
    throw Error('DB_NAME manquant, invalide ou réservé. Vérifiez .env.local.');
  }

  let sql, credentials;
  if (action !== 'admin') {
    const source = fs.readFileSync(path.join(root, 'database', action + '.sql'), 'utf8');
    if (
      !/^USE classio;/m.test(source) ||
      (action === 'schema' &&
        (!/^CREATE DATABASE IF NOT EXISTS classio /i.test(source) ||
          !/CREATE TABLE IF NOT EXISTS users\b/i.test(source) ||
          !/CREATE VIEW subscriptions\b/i.test(source)))
    ) {
      throw Error('Fichier SQL inattendu ou incomplet. Aucune modification effectuée.');
    }
    sql = source.replace(/\bclassio\b/g, mysql.escapeId(name));
    if (action === 'schema') credentials = await adminCredentials();
  }

  const db = await mysql.createConnection({
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    multipleStatements: true,
  });
  try {
    if (action === 'schema') {
      console.log('Réinitialisation de ' + name + ' sur ' + (env.DB_HOST || 'localhost'));
      await db.query('DROP DATABASE IF EXISTS ??', [name]);
      await db.query(sql);
    } else if (action === 'upgrade') {
      const [tables] = await db.execute(
        "SELECT LOWER(table_name) AS t FROM information_schema.tables WHERE table_schema=? AND LOWER(table_name) IN ('centers','users')",
        [name],
      );
      if (tables.length !== 1 || tables[0].t !== 'users') {
        throw Error('La migration nécessite une base Classio V1.');
      }
      await db.query(sql);
    }

    await db.query('USE ??', [name]);
    if (action !== 'admin') await require('./migrate')(db);
    const [admins] = await db.query("SELECT id FROM users WHERE role='super_admin' LIMIT 1");
    if (!admins.length) {
      await db.execute(
        "INSERT INTO users(fullName,email,passwordHash,role) VALUES ('Administration',?,?,'super_admin')",
        credentials || (await adminCredentials()),
      );
    }
    console.log('Classio est prêt. Base : ' + name);
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
