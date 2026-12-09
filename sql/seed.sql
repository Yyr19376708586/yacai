-- ==========================================================
-- 雅彩官网测试数据
-- 统一密码：普通用户 123456 / 管理员 admin123（admin 账号）
-- ==========================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------
-- 权限等级
-- ----------------------------------------------------------
INSERT INTO `admin_levels` (`id`,`code`,`name`,`can_write`,`can_delete`,`description`) VALUES
(1,'manage','管理',1,1,'可增删改查所有信息'),
(2,'edit','编辑',1,0,'可新增、编辑，不能删除'),
(3,'readonly','只读',0,0,'仅可阅览后端信息');

-- ----------------------------------------------------------
-- 前台用户（11，其中 admin 同时拥有后台管理权限）
-- ----------------------------------------------------------
INSERT INTO `users`
(`id`,`username`,`password_hash`,`nickname`,`phone`,`email`,`company`,`region`,`status`,`ban_type`,`ban_until`,`ban_reason`,`admin_note`,`wechat`,`google_id`,`activity`,`orders_count`,`total_amount`,`last_login_at`,`login_count`,`created_at`) VALUES
(1,'user01','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','张先生','13900000001','user01@example.com','上海某防水材料公司','上海',1,NULL,NULL,NULL,'老客户，年采购 200 吨，月结对账','zyc_001','g-1001',3,6,38600.00,'2026-11-29 09:02:00',18,'2026-03-01 10:00:00'),
(2,'user02','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','李女士','13900000002','user02@example.com','江苏某管材厂','江苏',1,NULL,NULL,NULL,'偏好微信沟通，回消息快','li_js01',NULL,3,4,21800.00,'2026-11-28 13:40:00',12,'2026-03-15 09:30:00'),
(3,'user03','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','王经理','13900000003','user03@example.com','浙江某包装公司','浙江',1,NULL,NULL,NULL,'价格敏感，需先给报价单',NULL,NULL,2,3,14900.00,'2026-11-27 10:05:00',9,'2026-04-02 14:20:00'),
(4,'user04','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','刘工','13900000004','user04@example.com','广东某注塑厂','广东',1,NULL,NULL,NULL,'技术型客户，常要 TDS 和检测报告','liu_gz','g-1004',2,2,8700.00,'2026-11-26 16:20:00',7,'2026-04-18 11:00:00'),
(5,'user05','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','陈小姐','13900000005','user05@example.com','外贸公司','福建',1,NULL,NULL,NULL,'外贸客户，只用邮件沟通','chen_trade',NULL,1,1,2600.00,'2026-11-25 09:15:00',5,'2026-05-06 08:40:00'),
(6,'user06','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','杨总','13900000006','user06@example.com','山东某建材公司','山东',1,NULL,NULL,NULL,'决策人，年底集中采购',NULL,NULL,1,1,9600.00,'2026-11-22 18:00:00',4,'2026-05-20 15:10:00'),
(7,'user07','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','黄先生','13900000007','user07@example.com','福建某塑料厂','福建',0,'permanent',NULL,'恶意刷单','多次恶意刷单，已永久限单',NULL,NULL,0,0,0.00,'2026-11-10 12:00:00',3,'2026-06-01 10:20:00'),
(8,'user08','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','周女士','13900000008','user08@example.com','上海某贸易公司','上海',1,NULL,NULL,NULL,'新客户，采购量小，可培育','zhou_sh',NULL,1,1,6500.00,'2026-11-18 09:30:00',2,'2026-06-15 13:00:00'),
(9,'user09','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','徐工','13900000009','user09@example.com','安徽某管业','安徽',0,'temp','2026-12-06','广告灌水','广告灌水账号，限时 7 天',NULL,NULL,0,0,0.00,'2026-11-05 08:10:00',1,'2026-07-02 09:00:00'),
(10,'user10','$2a$10$.n66EiZaPzTUTzMTeR8Zzeanx0ZiO9OknjEfovEn8LPjR9K1hESaW','何先生','13900000010','user10@example.com','河北某新材料','河北',1,NULL,NULL,NULL,'展会认识的客户，待跟进',NULL,NULL,1,1,12800.00,'2026-11-29 10:00:00',1,'2026-07-20 16:30:00'),
(11,'admin','$2a$10$mK6gVSNyXvasya6bmviYietR7PrJX91YnWJgeZxBcQAzo33kIdmLu','张总','13800000001','admin@yacai.cc','上海上雅塑料高分子材料有限公司','上海',1,NULL,NULL,NULL,'公司主账号，拥有后台管理权限',NULL,NULL,3,0,0.00,'2026-11-29 09:10:00',128,'2026-01-05 09:00:00');

-- ----------------------------------------------------------
-- 后台管理授权（5）：账号即前台用户，这里只记录权限等级
-- ----------------------------------------------------------
INSERT INTO `admins` (`id`,`user_id`,`level_id`,`status`,`last_login_at`,`login_count`,`created_at`) VALUES
(1,11,1,1,'2026-11-29 09:10:00',128,'2026-01-05 09:00:00'),
(2,2,2,1,'2026-11-28 17:22:00',96,'2026-03-16 10:00:00'),
(3,3,2,1,'2026-11-27 11:05:00',54,'2026-04-03 10:00:00'),
(4,4,3,1,'2026-11-29 08:45:00',210,'2026-04-19 10:00:00'),
(5,5,3,1,'2026-11-20 10:00:00',12,'2026-05-07 10:00:00');

-- ----------------------------------------------------------
-- 分类字典
-- ----------------------------------------------------------
INSERT INTO `categories` (`id`,`type`,`name`,`sort`) VALUES
(1,'product','填充母粒',1),
(2,'product','白色/彩色母粒',2),
(3,'product','吹膜级',3),
(4,'product','注塑级',4),
(5,'product','功能母粒',5),
(6,'news','公司新闻',1),
(7,'news','行业资讯',2),
(8,'news','产品动态',3),
(9,'news','展会信息',4),
(10,'news','技术文章',5),
(11,'news','客户案例',6),
(12,'news','企业公告',7),
(13,'case','防水卷材',1),
(14,'case','管材',2),
(15,'case','注塑',3),
(16,'case','吹膜包装',4),
(17,'case','拉丝编织',5),
(18,'case','出口订单',6),
(19,'banner','首页首屏',1),
(20,'banner','首页中部',2),
(21,'banner','内页横幅',3);

-- ----------------------------------------------------------
-- 商品（8）+ 图集
-- ----------------------------------------------------------
INSERT INTO `products` (`id`,`category_id`,`title`,`subtitle`,`price`,`unit`,`cover`,`detail`,`status`,`sort`,`sales`,`created_at`) VALUES
(1,1,'防水卷材专用母粒','填充母粒 / 白色母粒',4200.00,'吨','assets/images/products/p1.jpg','<h3>产品说明</h3><p>以优质重钙为填料、PE 为载体树脂，经双螺杆挤出造粒，表面经过偶联处理，与基体树脂相容性好。</p><h3>适用场景</h3><ul><li>SBS 改性沥青防水卷材</li><li>APP 改性沥青防水卷材</li><li>自粘卷材隔离层</li></ul><h3>使用建议</h3><p>建议添加量 20%-35%，与基料一同加入即可，无需额外干燥。</p>',1,1,45,'2026-03-02 10:00:00'),
(2,2,'彩色母粒','按色卡定制',8800.00,'吨','assets/images/products/p2.png','<h3>产品说明</h3><p>可按 Pantone / RAL 色卡定制，色差 ΔE &lt; 1，颜料分散均匀，适用于注塑、吹膜、纺丝等多种工艺。</p>',1,2,32,'2026-03-02 10:05:00'),
(3,1,'通用填充母粒','碳酸钙 / 滑石粉体系',2600.00,'吨','assets/images/products/p3.jpg','<h3>产品说明</h3><p>碳酸钙基通用填充母粒，成本低、分散好，适用于注塑、挤出、吹塑等大多数热塑性塑料加工。</p>',1,3,88,'2026-03-02 10:10:00'),
(4,2,'高白度白色母粒','钛白粉 50%',9600.00,'吨','assets/images/products/p4.jpg','<h3>产品说明</h3><p>金红石型钛白粉含量 50%，白度 ≥ 97，遮盖力强，适用于对外观要求高的制品。</p>',1,4,26,'2026-03-02 10:15:00'),
(5,3,'吹膜级填充母粒','吹膜专用',3100.00,'吨','assets/images/products/p1.jpg','<h3>产品说明</h3><p>专为吹膜工艺设计，粒径分布窄，成膜均匀，破膜率低，适合包装膜、农膜等。</p>',1,5,19,'2026-03-02 10:20:00'),
(6,4,'注塑级填充母粒','注塑专用',2900.00,'吨','assets/images/products/p3.jpg','<h3>产品说明</h3><p>熔指高、流动性好，适合薄壁与长流程注塑件，制品翘曲率低、尺寸稳定。</p>',1,6,14,'2026-03-02 10:25:00'),
(7,5,'阻燃母粒','V0 级',12800.00,'吨','assets/images/products/p2.png','<h3>产品说明</h3><p>无卤阻燃体系，UL94 V0 级，添加量低，对力学性能影响小，低烟低毒。</p>',1,7,6,'2026-03-02 10:30:00'),
(8,5,'消光母粒','哑光效果',9800.00,'吨','assets/images/products/p4.jpg','<h3>产品说明</h3><p>赋予制品细腻哑光表面，光泽度可调，适用于 BOPP、CPP 薄膜与注塑外观件。</p>',0,8,4,'2026-03-02 10:35:00');

INSERT INTO `product_images` (`product_id`,`path`,`sort`) VALUES
(1,'assets/images/products/p1.jpg',1),(1,'assets/images/hero/hero-1.jpg',2),
(2,'assets/images/products/p2.png',1),(2,'assets/images/products/p4.jpg',2),
(3,'assets/images/products/p3.jpg',1),(3,'assets/images/news/n1.png',2),
(4,'assets/images/products/p4.jpg',1),(4,'assets/images/products/p1.jpg',2),
(5,'assets/images/products/p1.jpg',1),(5,'assets/images/products/p3.jpg',2),
(6,'assets/images/products/p3.jpg',1),(6,'assets/images/products/p2.png',2),
(7,'assets/images/products/p2.png',1),(7,'assets/images/products/p4.jpg',2),
(8,'assets/images/products/p4.jpg',1),(8,'assets/images/products/p2.png',2);

-- ----------------------------------------------------------
-- 订单（10）+ 明细 + 状态记录
-- ----------------------------------------------------------
INSERT INTO `orders` (`id`,`order_no`,`user_id`,`contact_name`,`phone`,`region`,`address`,`remark`,`amount`,`status`,`pay_method`,`created_at`) VALUES
(1,'YC20261125001',1,'张先生','13900000001','cn','上海市青浦区某某路 100 号','需要开专票',8400.00,3,'对公转账','2026-11-25 10:30:00'),
(2,'YC20261126002',2,'李女士','13900000002','cn','江苏省常州市武进区','',3100.00,2,'对公转账','2026-11-26 09:00:00'),
(3,'YC20261127003',3,'王经理','13900000003','cn','浙江省温州市瑞安市','先寄样品',8800.00,1,'在线支付','2026-11-27 14:20:00'),
(4,'YC20261128004',4,'刘工','13900000004','cn','广东省东莞市长安镇','',5800.00,0,'在线支付','2026-11-28 08:40:00'),
(5,'YC20261128005',5,'陈小姐','13900000005','intl','Ho Chi Minh City, Vietnam','FOB 报价',2600.00,5,'T/T','2026-11-28 11:00:00'),
(6,'YC20261129006',8,'周女士','13900000008','cn','上海市浦东新区','',6500.00,1,'在线支付','2026-11-29 09:00:00'),
(7,'YC20261129007',10,'何先生','13900000010','intl','Hamburg, Germany','需要 CE 声明',12800.00,0,'T/T','2026-11-29 10:30:00'),
(8,'YC20261120008',1,'张先生','13900000001','cn','上海市青浦区某某路 100 号','',4200.00,4,'对公转账','2026-11-20 09:00:00'),
(9,'YC20261115009',6,'杨总','13900000006','cn','山东省临沂市兰山区','',9600.00,4,'对公转账','2026-11-15 10:00:00'),
(10,'YC20261110010',3,'王经理','13900000003','cn','浙江省温州市瑞安市','',2900.00,5,'在线支付','2026-11-10 15:00:00');

INSERT INTO `order_items` (`order_id`,`product_id`,`title`,`price`,`qty_kg`,`subtotal`) VALUES
(1,1,'防水卷材专用母粒',4200.00,2000.00,8400.00),
(2,5,'吹膜级填充母粒',3100.00,1000.00,3100.00),
(3,2,'彩色母粒',8800.00,1000.00,8800.00),
(4,6,'注塑级填充母粒',2900.00,2000.00,5800.00),
(5,3,'通用填充母粒',2600.00,1000.00,2600.00),
(6,8,'消光母粒',6500.00,1000.00,6500.00),
(7,7,'阻燃母粒',12800.00,1000.00,12800.00),
(8,1,'防水卷材专用母粒',4200.00,1000.00,4200.00),
(9,4,'高白度白色母粒',9600.00,1000.00,9600.00),
(10,6,'注塑级填充母粒',2900.00,1000.00,2900.00);

INSERT INTO `order_status_logs` (`order_id`,`from_status`,`to_status`,`admin_id`,`remark`,`created_at`) VALUES
(1,0,1,1,'确认订单','2026-11-25 11:00:00'),
(1,1,2,1,'已发顺丰物流','2026-11-26 09:00:00'),
(1,2,3,1,'客户签收','2026-11-28 15:00:00'),
(2,0,1,1,'确认订单','2026-11-26 10:00:00'),
(2,1,2,1,'已发货','2026-11-27 09:30:00'),
(8,2,3,1,'客户签收','2026-11-22 14:00:00'),
(8,3,4,1,'款项到账','2026-11-25 10:00:00'),
(9,3,4,1,'款项到账','2026-11-20 09:00:00');

-- ----------------------------------------------------------
-- 新闻（10）
-- ----------------------------------------------------------
INSERT INTO `news` (`id`,`category_id`,`title`,`cover`,`summary`,`content`,`status`,`is_top`,`views`,`published_at`,`created_at`) VALUES
(1,6,'公司参加 2026 国际橡塑展，展位 8.1A21','assets/images/news/n1.png','本届展会带来三条产品线，现场接待客户 200 余组。','<p>本届展会我们带来了<b>防水卷材专用母粒</b>、高白度白色母粒与阻燃母粒三条产品线，现场接待客户 200 余组。</p><h2>展会亮点</h2><ul><li>防水卷材专用母粒：填充比例 65%-75%</li><li>高白度白色母粒：钛白粉 50%，白度 ≥ 97</li><li>阻燃母粒：UL94 V0，添加量 12%-18%</li></ul><blockquote>展位号 8.1A21，欢迎新老客户莅临。</blockquote>',1,1,320,'2026-11-20','2026-11-20 09:00:00'),
(2,7,'2026 年母粒行业趋势：高填充与功能化','assets/images/news/n2.jpg','下游对降本与性能的双重要求，推动行业向高填充与功能化发展。','<p>下游对降本与性能的双重要求，推动填充母粒向高填充比、功能母粒向阻燃/抗菌/可降解方向发展。</p><h2>三个方向</h2><ol><li>高填充：65% → 70%</li><li>功能化：阻燃、抗菌、抗静电</li><li>可降解：PLA / PBAT 载体</li></ol>',1,0,210,'2026-11-15','2026-11-15 09:00:00'),
(3,8,'新一代防水卷材母粒上市，填充比例提升至 70%','assets/images/products/p1.jpg','在保持力学性能的前提下，填充比例从 65% 提升到 70%。','<p>在保持力学性能的前提下，填充比例从 65% 提升到 70%，帮助客户进一步降低成本。</p>',1,0,150,'2026-11-10','2026-11-10 09:00:00'),
(4,9,'2026 中国国际塑料展参展预告','assets/images/news/n1.png','11 月 18-21 日在上海举办。','<p>2026 中国国际塑料展将于 11 月 18-21 日在上海举办。</p>',1,0,98,'2026-11-05','2026-11-05 09:00:00'),
(5,7,'《塑料制品可回收设计指南》解读','assets/images/news/n2.jpg','对单一材质、易拆解、标识规范提出要求。','<p>指南对单一材质、易拆解、标识规范提出了具体要求。</p>',1,0,76,'2026-10-28','2026-10-28 09:00:00'),
(6,11,'某防水集团年采购 2000 吨合作案例','assets/images/cases/c1.jpg','合作进入第四年，累计供货超过 6000 吨。','<p>从样品测试到批量供货，双方合作已进入第四年，累计供货超过 6000 吨。</p>',1,0,64,'2026-10-20','2026-10-20 09:00:00'),
(7,10,'填充母粒分散性影响因素','assets/images/products/p3.jpg','粒径分布、表面处理与加工温度是核心变量。','<p>粒径分布、表面处理工艺与加工温度，是决定分散效果的核心变量。</p>',1,0,143,'2026-10-12','2026-10-12 09:00:00'),
(8,12,'中秋节放假通知','assets/images/news/n1.png','9 月 15 日至 17 日放假。','<p>9 月 15 日至 17 日放假，9 月 18 日正常上班。</p>',0,0,31,'2026-09-01','2026-09-01 09:00:00'),
(9,6,'公司通过 ISO 9001 年度复审','assets/images/news/n2.jpg','质量管理体系运行良好。','<p>审核组对公司质量管理体系给予肯定，无不符合项。</p>',1,0,52,'2026-08-18','2026-08-18 09:00:00'),
(10,10,'如何判断填充母粒的分散等级','assets/images/products/p2.png','三种常用检测方法对比。','<p>常用检测方法包括：挤出压片观察、过滤值测试、显微切片观察。</p>',1,0,88,'2026-08-02','2026-08-02 09:00:00');

-- ----------------------------------------------------------
-- 案例（8）
-- ----------------------------------------------------------
INSERT INTO `cases` (`id`,`category_id`,`title`,`client`,`cover`,`summary`,`content`,`status`,`views`,`sort`,`created_at`) VALUES
(1,13,'华东某防水集团年供 2000 吨','某防水集团','assets/images/cases/c1.jpg','连续三年稳定供货，填充比例 65%，复购率 100%。','<p>连续三年稳定供货，填充比例 65%，客户复购率 100%。</p>',1,420,1,'2026-02-10 09:00:00'),
(2,14,'江苏管材厂 PE 管专用母粒','江苏某管材厂','assets/images/cases/c2.jpg','耐压测试合格率 99.6%，成本下降 12%。','<p>耐压测试合格率 99.6%，替代进口原料，成本下降 12%。</p>',1,310,2,'2026-02-11 09:00:00'),
(3,15,'广东注塑厂薄壁件降本方案','广东某注塑厂','assets/images/cases/c3.jpg','单件成本下降 8%，翘曲率降低 30%。','<p>单件成本下降 8%，翘曲率降低 30%。</p>',1,280,3,'2026-02-12 09:00:00'),
(4,16,'浙江包装膜客户吹膜案例','浙江某包装公司','assets/images/cases/c2.jpg','破膜率由 3% 降至 0.8%，产能提升 15%。','<p>破膜率由 3% 降至 0.8%，产能提升 15%。</p>',1,190,4,'2026-02-13 09:00:00'),
(5,17,'山东编织袋拉丝项目','山东某塑编厂','assets/images/cases/c1.jpg','断丝率降低 40%，扁丝强度保持率 92%。','<p>断丝率降低 40%，扁丝强度保持率 92%。</p>',1,160,5,'2026-02-14 09:00:00'),
(6,18,'东南亚出口订单配套','某贸易商','assets/images/cases/c3.jpg','配套 FOB 报价与出口包装，连续 5 年无质量投诉。','<p>配套 FOB 报价与出口包装，连续 5 年无质量投诉。</p>',1,88,6,'2026-02-15 09:00:00'),
(7,13,'自粘卷材隔离层专用料','浙江某防水材料厂','assets/images/cases/c1.jpg','剥离强度稳定，耐候性通过 2000h 测试。','<p>剥离强度稳定，耐候性通过 2000h 测试。</p>',1,75,7,'2026-02-16 09:00:00'),
(8,15,'家电外壳高光免喷涂方案','合肥某家电配套厂','assets/images/cases/c3.jpg','表面光泽度提升至 85GU，取消喷涂工序。','<p>表面光泽度提升至 85GU，取消喷涂工序。</p>',1,64,8,'2026-02-17 09:00:00');

-- ----------------------------------------------------------
-- 轮播（5）
-- ----------------------------------------------------------
INSERT INTO `banners` (`id`,`title`,`position`,`image`,`link`,`sort`,`active`) VALUES
(1,'防水卷材专用母粒','首页首屏','assets/images/hero/hero-1.jpg','products.html',1,1),
(2,'填充母粒 年产 5 万吨','首页首屏','assets/images/login/slide-2.jpg','products.html',2,1),
(3,'工程案例','首页中部','assets/images/login/slide-3.jpg','cases.html',3,1),
(4,'在线预约','首页中部','assets/images/login/slide-1.jpg','appointment.html',4,1),
(5,'关于我们','内页横幅','assets/images/hero/hero-1.jpg','about.html',5,0);

-- ----------------------------------------------------------
-- 媒体库（14）
-- ----------------------------------------------------------
INSERT INTO `media_folders` (`id`,`name`,`sort`) VALUES
(1,'产品图',1),
(2,'新闻配图',2),
(3,'案例图',3),
(4,'轮播图',4),
(5,'品牌与资质',5);

INSERT INTO `media` (`id`,`name`,`folder_id`,`path`,`type`,`size`,`uploaded_by`,`created_at`) VALUES
(1,'hero-1.jpg',4,'assets/images/hero/hero-1.jpg','image',482000,1,'2026-01-10 09:00:00'),
(2,'slide-1.jpg',4,'assets/images/login/slide-1.jpg','image',356000,1,'2026-01-10 09:01:00'),
(3,'slide-2.jpg',4,'assets/images/login/slide-2.jpg','image',341000,1,'2026-01-10 09:02:00'),
(4,'slide-3.jpg',4,'assets/images/login/slide-3.jpg','image',298000,1,'2026-01-10 09:03:00'),
(5,'p1.jpg',1,'assets/images/products/p1.jpg','image',126000,1,'2026-01-10 09:04:00'),
(6,'p2.png',1,'assets/images/products/p2.png','image',208000,1,'2026-01-10 09:05:00'),
(7,'p3.jpg',1,'assets/images/products/p3.jpg','image',118000,1,'2026-01-10 09:06:00'),
(8,'p4.jpg',1,'assets/images/products/p4.jpg','image',132000,1,'2026-01-10 09:07:00'),
(9,'c1.jpg',3,'assets/images/cases/c1.jpg','image',142000,1,'2026-01-10 09:08:00'),
(10,'c2.jpg',3,'assets/images/cases/c2.jpg','image',138000,1,'2026-01-10 09:09:00'),
(11,'c3.jpg',3,'assets/images/cases/c3.jpg','image',151000,1,'2026-01-10 09:10:00'),
(12,'n1.png',2,'assets/images/news/n1.png','image',96000,1,'2026-01-10 09:11:00'),
(13,'n2.jpg',2,'assets/images/news/n2.jpg','image',88000,1,'2026-01-10 09:12:00'),
(14,'logo.png',5,'assets/images/brand/logo.png','image',42000,1,'2026-01-10 09:13:00');

-- ----------------------------------------------------------
-- 在线预约（10）
-- ----------------------------------------------------------
INSERT INTO `appointments` (`id`,`name`,`phone`,`company`,`content`,`source`,`status`,`handled_by`,`created_at`) VALUES
(1,'张先生','13900000001','上海某防水材料公司','咨询防水卷材母粒 65% 填充方案，月需 200 吨。','web',2,'王客服','2026-11-24 09:00:00'),
(2,'李女士','13900000002','江苏某管材厂','需要 PE 管母粒样品。','web',1,'王客服','2026-11-26 10:00:00'),
(3,'王经理','13900000003','浙江某包装公司','询问吹膜母粒价格。','contact',0,NULL,'2026-11-27 11:00:00'),
(4,'刘工','13900000004','广东某注塑厂','需要阻燃母粒 V0 报告。','web',1,'王客服','2026-11-27 16:00:00'),
(5,'陈小姐','13900000005','外贸公司','出口东南亚，问 FOB 报价。','web',0,NULL,'2026-11-28 09:00:00'),
(6,'杨总','13900000006','山东某建材公司','年采购 500 吨，想签框架协议。','web',2,'张运营','2026-11-21 14:00:00'),
(7,'周女士','13900000008','上海某贸易公司','需要黑色母粒样品 1kg。','web',1,'王客服','2026-11-18 09:40:00'),
(8,'何先生','13900000010','河北某新材料','咨询功能母粒定制。','web',0,NULL,'2026-11-29 10:05:00'),
(9,'徐工','13900000009','安徽某管业','询问白色母粒最小起订量。','contact',3,'王客服','2026-11-12 15:20:00'),
(10,'黄先生','13900000007','福建某塑料厂','需要样品报价单。','web',3,'张运营','2026-11-08 10:30:00');

-- ----------------------------------------------------------
-- 联系通道（8）
-- ----------------------------------------------------------
INSERT INTO `contact_channels` (`id`,`type`,`title`,`channel_value`,`icon`,`visible`,`sort`) VALUES
(1,'phone','全国统一咨询热线','021-59214896/7/8','assets/images/icons/phone.svg',1,1),
(2,'mobile','销售手机','13800000000','assets/images/icons/mobile.svg',1,2),
(3,'email','邮箱','info@yacai.cc','assets/images/icons/mail.svg',1,3),
(4,'wechat','微信','yacai-service','assets/images/icons/wechat.svg',1,4),
(5,'official','微信公众号','上海上雅塑料','assets/images/icons/wechat.svg',1,5),
(6,'address','公司地址','上海市青浦区某某路 100 号','assets/images/icons/location.svg',1,6),
(7,'hours','工作时间','周一至周六 8:30-17:30','assets/images/icons/clock.svg',1,7),
(8,'fax','传真','021-59214899','assets/images/icons/fax.svg',0,8);

-- ----------------------------------------------------------
-- 站点配置
-- ----------------------------------------------------------
INSERT INTO `settings` (`skey`,`svalue`) VALUES
('site_name','上海上雅塑料高分子材料有限公司'),
('site_short','上雅塑料'),
('site_phone','021-59214896/7/8'),
('site_email','info@yacai.cc'),
('site_address','上海市青浦区某某路 100 号'),
('site_icp','沪ICP备00000000号'),
('site_whatsapp','8613800000000'),
('seo_keywords','母粒,填充母粒,白色母粒,防水卷材母粒'),
('seo_description','上海上雅塑料高分子材料有限公司，专注母粒研发与生产。'),
('order_limit_cn','500'),
('order_limit_intl','100'),
('footer_about','专注塑料母粒研发与生产 23 年，自有 2 万㎡ 生产基地与 12 条双螺杆产线，年产能 5 万吨，服务 300+ 家塑料制品企业，产品出口 20 多个国家和地区。'),
('footer_hours','周一至周六 8:30 - 17:30'),
('footer_fax','021-59214899'),
('footer_copyright','上海上雅塑料高分子材料有限公司'),
('footer_police',''),
('footer_qr',''),
('footer_badges','ISO 9001|RoHS|REACH|SGS 报告');

-- ----------------------------------------------------------
-- 访问日志（60 条 / 近 7 天 / 12 个访客）
-- ----------------------------------------------------------
INSERT INTO `page_views` (`visitor_id`,`path`,`referrer`,`ua`,`ip`,`is_bot`,`created_at`)
SELECT
  CONCAT('seed-visitor-', LPAD((n % 12), 2, '0')),
  ELT(1 + (n % 4), '/index.html', '/products.html', '/news.html', '/contact.html'),
  CASE WHEN n % 5 = 0 THEN 'https://www.google.com/' ELSE NULL END,
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  CONCAT('203.0.113.', 1 + (n % 30)),
  0,
  DATE_SUB(CURDATE(), INTERVAL (n % 7) DAY) + INTERVAL ((n * 37) % 600) MINUTE
FROM (
  SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
  UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14
  UNION ALL SELECT 15 UNION ALL SELECT 16 UNION ALL SELECT 17 UNION ALL SELECT 18 UNION ALL SELECT 19
  UNION ALL SELECT 20 UNION ALL SELECT 21 UNION ALL SELECT 22 UNION ALL SELECT 23 UNION ALL SELECT 24
  UNION ALL SELECT 25 UNION ALL SELECT 26 UNION ALL SELECT 27 UNION ALL SELECT 28 UNION ALL SELECT 29
  UNION ALL SELECT 30 UNION ALL SELECT 31 UNION ALL SELECT 32 UNION ALL SELECT 33 UNION ALL SELECT 34
  UNION ALL SELECT 35 UNION ALL SELECT 36 UNION ALL SELECT 37 UNION ALL SELECT 38 UNION ALL SELECT 39
  UNION ALL SELECT 40 UNION ALL SELECT 41 UNION ALL SELECT 42 UNION ALL SELECT 43 UNION ALL SELECT 44
  UNION ALL SELECT 45 UNION ALL SELECT 46 UNION ALL SELECT 47 UNION ALL SELECT 48 UNION ALL SELECT 49
  UNION ALL SELECT 50 UNION ALL SELECT 51 UNION ALL SELECT 52 UNION ALL SELECT 53 UNION ALL SELECT 54
  UNION ALL SELECT 55 UNION ALL SELECT 56 UNION ALL SELECT 57 UNION ALL SELECT 58 UNION ALL SELECT 59
) AS nums;
-- ----------------------------------------------------------
-- 短信 / 邮件模板
-- ----------------------------------------------------------
INSERT INTO `message_templates` (`channel`,`code`,`name`,`subject`,`body`,`provider_template`,`enabled`,`remark`) VALUES
('sms','verify_code','注册/找回密码验证码',NULL,'您的验证码是 {{code}}，{{minutes}} 分钟内有效，请勿泄露给他人。','SMS_000000000',1,'注册、找回密码时发送'),
('sms','order_created','订单提交成功',NULL,'您的订单 {{orderNo}} 已提交，金额 {{amount}} 元，我们会尽快与您联系。','SMS_000000001',0,'用户下单后发送（需先在服务商申请模板）'),
('email','verify_code','邮箱验证码','【雅彩】您的验证码','<p>您好，</p><p>您正在注册或重置密码，验证码：</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;color:#2f7f39;">{{code}}</p><p>{{minutes}} 分钟内有效，请勿转发给他人。</p>',NULL,1,'注册、找回密码时发送'),
('email','welcome','注册欢迎','【雅彩】欢迎注册','<p>{{nickname}}，您好：</p><p>感谢注册上海上雅塑料高分子材料有限公司官网。</p><p>如需人工服务，请致电 021-59214896。</p>',NULL,1,'注册成功后发送'),
('email','appointment','预约提交成功','【雅彩】已收到您的预约','<p>{{name}}，您好：</p><p>我们已收到您的预约需求，销售会在 1 个工作日内与您联系。</p>',NULL,1,'在线预约提交后发送'),
('email','order_created','订单提交成功','【雅彩】订单已提交','<p>您的订单已提交：</p><p>订单号：<b>{{orderNo}}</b><br>产品：{{product}}<br>数量：{{qty}} kg<br>金额：{{amount}} 元</p>',NULL,1,'用户下单后发送');