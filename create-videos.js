const mysql = require("mysql2/promise");
const fs = require("fs");
const path = "D:/雅彩网页项目-yacaiProjevt/sql/videos.sql";
(async () => {
  console.log("读取 SQL:", fs.existsSync(path));
  const sql = fs.readFileSync(path, "utf8");
  const conn = await mysql.createConnection({ host: "127.0.0.1", user: "root", password: "Yacai@2026", database: "yacai", multipleStatements: true });
  console.log("已连接");
  await conn.query(sql);
  console.log("建表语句已执行");
  const [rows] = await conn.query("SHOW TABLES LIKE 'videos'");
  console.log("videos 表:", rows.length ? "OK" : "FAIL");
  await conn.end();
})().catch(e => { console.error("ERROR:", e && (e.message || e.code || JSON.stringify(e))); process.exit(1); });