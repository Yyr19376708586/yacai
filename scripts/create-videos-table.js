const mysql = require('mysql2/promise');
const fs = require('fs');
(async () => {
  const sql = fs.readFileSync('D:/雅彩网页项目-yacaiProjevt/sql/videos.sql', 'utf8');
  const conn = await mysql.createConnection({
    host: 'localhost', user: 'root', password: 'Yacai@2026',
    database: 'yacai', multipleStatements: true
  });
  await conn.query(sql);
  const [rows] = await conn.query("SHOW TABLES LIKE 'videos'");
  console.log('videos 表:', rows.length ? '已创建 ✅' : '创建失败');
  const [cols] = await conn.query('DESCRIBE videos');
  cols.forEach(c => console.log('  ' + c.Field.padEnd(12) + c.Type));
  await conn.end();
})().catch(e => { console.error('❌', e.message); process.exit(1); });