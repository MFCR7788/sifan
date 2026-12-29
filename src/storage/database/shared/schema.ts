import { pgTable, varchar, text, timestamp, date, index, unique, jsonb, integer, foreignKey, boolean, doublePrecision } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import { createSchemaFactory } from "drizzle-zod"
import { z } from "zod"

// Zod schema factory with date coercion
const { createInsertSchema: createCoercedInsertSchema } = createSchemaFactory({
	coerce: { date: true },
})

export const contactMessages = pgTable("contact_messages", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	name: varchar({ length: 128 }).notNull(),
	phone: varchar({ length: 20 }).notNull(),
	email: varchar({ length: 255 }).notNull(),
	message: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const orders = pgTable("orders", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	orderNumber: varchar("order_number", { length: 32 }).notNull(),
	customerName: varchar("customer_name", { length: 128 }).notNull(),
	customerPhone: varchar("customer_phone", { length: 20 }).notNull(),
	customerEmail: varchar("customer_email", { length: 255 }).notNull(),
	platform: varchar({ length: 50 }).notNull(),
	serviceLevel: varchar("service_level", { length: 50 }),
	selectedFeatures: jsonb("selected_features").notNull(),
	valueServices: jsonb("value_services"),
	totalPrice: integer("total_price").notNull(),
	monthlyFee: integer("monthly_fee").default(0),
	status: varchar({ length: 50 }).default('pending').notNull(),
	paymentMethod: varchar("payment_method", { length: 50 }),
	paymentTime: timestamp("payment_time", { withTimezone: true, mode: 'string' }),
	notes: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("orders_order_number_idx").using("btree", table.orderNumber.asc().nullsLast().op("text_ops")),
	index("orders_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	unique("orders_order_number_key").on(table.orderNumber),
]);

export const members = pgTable("members", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	userId: varchar("user_id", { length: 36 }).notNull(),
	memberLevel: varchar("member_level", { length: 50 }).default('basic'),
	balance: integer().default(0).notNull(),
	points: integer().default(0).notNull(),
	totalRecharge: integer("total_recharge").default(0).notNull(),
	totalConsumption: integer("total_consumption").default(0).notNull(),
	memberStatus: varchar("member_status", { length: 50 }).default('active'),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }),
	metadata: jsonb(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "members_user_id_users_id_fk"
		}).onDelete("cascade"),
	unique("members_user_id_unique").on(table.userId),
]);

export const memberTransactions = pgTable("member_transactions", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	memberId: varchar("member_id", { length: 36 }).notNull(),
	transactionType: varchar("transaction_type", { length: 50 }).notNull(),
	amount: integer().notNull(),
	balanceBefore: integer("balance_before").notNull(),
	balanceAfter: integer("balance_after").notNull(),
	pointsBefore: integer("points_before").default(0).notNull(),
	pointsAfter: integer("points_after").default(0).notNull(),
	description: varchar({ length: 500 }),
	status: varchar({ length: 50 }).default('pending'),
	paymentMethod: varchar("payment_method", { length: 50 }),
	paymentTransactionId: varchar("payment_transaction_id", { length: 255 }),
	metadata: jsonb(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
	completedAt: timestamp("completed_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("member_transactions_member_id_idx").using("btree", table.memberId.asc().nullsLast().op("text_ops")),
	index("member_transactions_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("member_transactions_transaction_type_idx").using("btree", table.transactionType.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [members.id],
			name: "member_transactions_member_id_members_id_fk"
		}).onDelete("cascade"),
]);

// 支付订单表
export const paymentOrders = pgTable("payment_orders", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	orderNo: varchar("order_no", { length: 64 }).notNull().unique(),
	userId: varchar("user_id", { length: 36 }).notNull(),
	memberId: varchar("member_id", { length: 36 }),
	orderType: varchar("order_type", { length: 50 }).notNull(), // 'recharge' | 'membership' | 'points'
	amount: integer().notNull(), // 单位：分
	paymentMethod: varchar("payment_method", { length: 50 }).notNull(), // 'wechat' | 'alipay'
	status: varchar("status", { length: 50 }).default('pending').notNull(), // 'pending' | 'paid' | 'failed' | 'cancelled'
	tradeNo: varchar("trade_no", { length: 128 }), // 第三方支付平台的交易号
	transactionId: varchar("transaction_id", { length: 128 }), // 支付平台的订单号
	qrCodeUrl: varchar("qr_code_url", { length: 500 }), // 二维码链接
	description: varchar("description", { length: 255 }),
	metadata: jsonb(),
	paidAt: timestamp("paid_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("payment_orders_order_no_idx").using("btree", table.orderNo.asc().nullsLast().op("text_ops")),
	index("payment_orders_user_id_idx").using("btree", table.userId.asc().nullsLast().op("text_ops")),
	index("payment_orders_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "payment_orders_user_id_users_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [members.id],
			name: "payment_orders_member_id_members_id_fk"
		}).onDelete("set null"),
]);

export const users = pgTable("users", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	email: varchar({ length: 255 }),
	name: varchar({ length: 128 }).notNull(),
	password: text().notNull(),
	phone: varchar({ length: 20 }).notNull(),
	avatar: varchar({ length: 500 }),
	isActive: boolean().default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
	isAdmin: boolean("is_admin").default(false).notNull(),
	/**
	 * 角色（2026-12-28 引入，权限模型最小可用版）
	 *   admin  —— 管理员，全量访问
	 *   ops    —— 运营，内容与资源运营 + 工作台
	 *   member —— 普通会员，工作台工具 + 个人中心
	 * isAdmin 布尔字段保留兼容，role === 'admin' 时为 true。
	 */
	role: varchar({ length: 20 }).default('member').notNull(),
}, (table) => [
	index("users_email_idx").using("btree", table.email.asc().nullsLast().op("text_ops")),
	unique("users_email_unique").on(table.email),
	unique("users_phone_unique").on(table.phone),
	index("users_role_idx").using("btree", table.role.asc().nullsLast().op("text_ops")),
]);

// 知识库表
export const knowledgeBase = pgTable("knowledge_base", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	category: varchar({ length: 100 }).notNull(), // 分类：产品、服务、技术、价格等
	question: text().notNull(), // 问题
	answer: text().notNull(), // 答案
	keywords: text(), // 关键词，用于搜索匹配
	priority: integer().default(0).notNull(), // 优先级，数字越大越优先匹配
	isActive: boolean("is_active").default(true).notNull(), // 是否启用
	viewCount: integer("view_count").default(0).notNull(), // 查看次数
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
	createdBy: varchar("created_by", { length: 36 }), // 创建人ID
}, (table) => [
	index("knowledge_base_category_idx").using("btree", table.category.asc().nullsLast().op("text_ops")),
	index("knowledge_base_is_active_idx").using("btree", table.isActive.asc().nullsLast().op("text_ops")),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "knowledge_base_created_by_users_id_fk"
	}).onDelete("set null"),
]);

// 资源分类表
export const resourceCategories = pgTable("resource_categories", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	name: varchar({ length: 100 }).notNull(), // 分类名称：前沿资讯、系统文档、魔法学院
	slug: varchar({ length: 100 }).notNull().unique(), // URL友好名称
	description: text(), // 分类描述
	icon: varchar({ length: 50 }), // 图标
	sortOrder: integer("sort_order").default(0).notNull(), // 排序
	isActive: boolean("is_active").default(true).notNull(), // 是否启用
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("resource_categories_slug_idx").using("btree", table.slug.asc().nullsLast().op("text_ops")),
	index("resource_categories_sort_order_idx").using("btree", table.sortOrder.asc().nullsLast().op("text_ops")),
]);

// 资源内容表
export const resources = pgTable("resources", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	categoryId: varchar("category_id", { length: 36 }).notNull(), // 分类ID
	title: varchar({ length: 255 }).notNull(), // 标题
	slug: varchar({ length: 255 }).notNull(), // URL友好名称
	content: text(), // 内容（Markdown格式）
	contentType: varchar("content_type", { length: 50 }).notNull(), // 内容类型：document, video
	videoUrl: varchar("video_url", { length: 500 }), // 视频URL
	thumbnail: varchar({ length: 500 }), // 缩略图
	summary: text(), // 摘要
	tags: text(), // 标签，逗号分隔
	viewCount: integer("view_count").default(0).notNull(), // 查看次数
	sortOrder: integer("sort_order").default(0).notNull(), // 排序
	isPublished: boolean("is_published").default(false).notNull(), // 是否发布
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'string' }), // 发布时间
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }),
	createdBy: varchar("created_by", { length: 36 }), // 创建人ID
}, (table) => [
	index("resources_category_id_idx").using("btree", table.categoryId.asc().nullsLast().op("text_ops")),
	index("resources_slug_idx").using("btree", table.slug.asc().nullsLast().op("text_ops")),
	index("resources_is_published_idx").using("btree", table.isPublished.asc().nullsLast().op("text_ops")),
	index("resources_sort_order_idx").using("btree", table.sortOrder.asc().nullsLast().op("text_ops")),
	foreignKey({
		columns: [table.categoryId],
		foreignColumns: [resourceCategories.id],
		name: "resources_category_id_resource_categories_id_fk"
	}).onDelete("cascade"),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "resources_created_by_users_id_fk"
	}).onDelete("set null"),
]);

// 封面图生成记录表
export const coverImages = pgTable("cover_images", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	userId: varchar("user_id", { length: 36 }).notNull(), // 生成用户ID
	userName: varchar("user_name", { length: 128 }).notNull(), // 用户姓名
	platform: varchar({ length: 50 }).notNull(), // 平台：抖音、小红书、公众号
	style: varchar({ length: 50 }), // 风格：简约、清新、商务等
	ratio: varchar({ length: 10 }), // 比例：16:9、9:16、1:1、4:3
	size: varchar({ length: 20 }), // 尺寸：1920x1080等
	prompt: text(), // 生图prompt
	inputText: text().notNull(), // 用户输入的文案内容
	imageUrl: varchar("image_url", { length: 1000 }).notNull(), // 生成的图片URL
	isPublic: boolean("is_public").default(false).notNull(), // 是否公开
	viewCount: integer("view_count").default(0).notNull(), // 查看次数
	downloadCount: integer("download_count").default(0).notNull(), // 下载次数
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("cover_images_user_id_idx").using("btree", table.userId.asc().nullsLast().op("text_ops")),
	index("cover_images_platform_idx").using("btree", table.platform.asc().nullsLast().op("text_ops")),
	index("cover_images_is_public_idx").using("btree", table.isPublic.asc().nullsLast().op("text_ops")),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "cover_images_user_id_users_id_fk"
	}).onDelete("cascade"),
]);

// AI图像生成记录表
export const aiImages = pgTable("ai_images", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	userId: varchar("user_id", { length: 36 }).notNull(), // 生成用户ID
	userName: varchar("user_name", { length: 128 }).notNull(), // 用户姓名
	themeContent: text("theme_content").notNull(), // 主题内容
	style: varchar({ length: 50 }), // 风格：写实摄影、动漫风格等
	detailRequirement: text("detail_requirement"), // 细节要求
	quality: varchar({ length: 10 }), // 质量：2K、4K
	lighting: varchar({ length: 50 }), // 光照：自然光线、柔和光线等
	ratio: varchar({ length: 10 }), // 比例：16:9、9:16、1:1、4:3
	size: varchar({ length: 20 }), // 尺寸：1920x1080等
	prompt: text(), // 生图prompt
	imageUrl: varchar("image_url", { length: 1000 }).notNull(), // 生成的图片URL
	isPublic: boolean("is_public").default(false).notNull(), // 是否公开
	viewCount: integer("view_count").default(0).notNull(), // 查看次数
	downloadCount: integer("download_count").default(0).notNull(), // 下载次数
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ai_images_user_id_idx").using("btree", table.userId.asc().nullsLast().op("text_ops")),
	index("ai_images_style_idx").using("btree", table.style.asc().nullsLast().op("text_ops")),
	index("ai_images_is_public_idx").using("btree", table.isPublic.asc().nullsLast().op("text_ops")),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "ai_images_user_id_users_id_fk"
	}).onDelete("cascade"),
]);

// ==================== Zod Schemas ====================

// Contact Messages
export const insertContactMessageSchema = createCoercedInsertSchema(contactMessages)
export type InsertContactMessage = z.infer<typeof insertContactMessageSchema>
export type ContactMessage = typeof contactMessages.$inferSelect

// Orders
export const insertOrderSchema = createCoercedInsertSchema(orders).omit({
	id: true,
	orderNumber: true,
})
export type InsertOrder = z.infer<typeof insertOrderSchema>
export type Order = typeof orders.$inferSelect

// Members
export const insertMemberSchema = createCoercedInsertSchema(members)
export const updateMemberSchema = createCoercedInsertSchema(members).partial()
export type InsertMember = z.infer<typeof insertMemberSchema>
export type UpdateMember = z.infer<typeof updateMemberSchema>
export type Member = typeof members.$inferSelect

// Member Transactions
export const insertMemberTransactionSchema = createCoercedInsertSchema(memberTransactions)
export const updateMemberTransactionSchema = createCoercedInsertSchema(memberTransactions).partial()
export type InsertMemberTransaction = z.infer<typeof insertMemberTransactionSchema>
export type UpdateMemberTransaction = z.infer<typeof updateMemberTransactionSchema>
export type MemberTransaction = typeof memberTransactions.$inferSelect

// Payment Orders
export const insertPaymentOrderSchema = createCoercedInsertSchema(paymentOrders)
export const updatePaymentOrderSchema = createCoercedInsertSchema(paymentOrders).partial()
export type InsertPaymentOrder = z.infer<typeof insertPaymentOrderSchema>
export type UpdatePaymentOrder = z.infer<typeof updatePaymentOrderSchema>
export type PaymentOrder = typeof paymentOrders.$inferSelect

// Users
export const insertUserSchema = createCoercedInsertSchema(users).pick({
	phone: true,
	name: true,
	email: true,
	password: true,
	avatar: true,
	isAdmin: true,
	isActive: true,
})
export const updateUserSchema = createCoercedInsertSchema(users)
	.pick({
		email: true,
		name: true,
		avatar: true,
		phone: true,
	})
	.partial()
export const loginSchema = z.object({
	phone: z.string(),
	password: z.string(),
})
export type InsertUser = z.infer<typeof insertUserSchema>
export type UpdateUser = z.infer<typeof updateUserSchema>
export type User = typeof users.$inferSelect

// Knowledge Base
export const insertKnowledgeBaseSchema = createCoercedInsertSchema(knowledgeBase)
export const updateKnowledgeBaseSchema = createCoercedInsertSchema(knowledgeBase).partial()
export type InsertKnowledgeBase = z.infer<typeof insertKnowledgeBaseSchema>
export type UpdateKnowledgeBase = z.infer<typeof updateKnowledgeBaseSchema>
export type KnowledgeBase = typeof knowledgeBase.$inferSelect

// Resource Categories
export const insertResourceCategorySchema = createCoercedInsertSchema(resourceCategories)
export const updateResourceCategorySchema = createCoercedInsertSchema(resourceCategories).partial()
export type InsertResourceCategory = z.infer<typeof insertResourceCategorySchema>
export type UpdateResourceCategory = z.infer<typeof updateResourceCategorySchema>
export type ResourceCategory = typeof resourceCategories.$inferSelect

// Resources
export const insertResourceSchema = createCoercedInsertSchema(resources)
export const updateResourceSchema = createCoercedInsertSchema(resources).partial()
export type InsertResource = z.infer<typeof insertResourceSchema>
export type UpdateResource = z.infer<typeof updateResourceSchema>
export type Resource = typeof resources.$inferSelect

// Cover Images
export const insertCoverImageSchema = createCoercedInsertSchema(coverImages).pick({
	userId: true,
	userName: true,
	platform: true,
	style: true,
	ratio: true,
	size: true,
	prompt: true,
	inputText: true,
	imageUrl: true,
	isPublic: true,
})
export const updateCoverImageSchema = createCoercedInsertSchema(coverImages).partial()
export type InsertCoverImage = z.infer<typeof insertCoverImageSchema>
export type UpdateCoverImage = z.infer<typeof updateCoverImageSchema>
export type CoverImage = typeof coverImages.$inferSelect

// AI Images
export const insertAiImageSchema = createCoercedInsertSchema(aiImages).pick({
	userId: true,
	userName: true,
	themeContent: true,
	style: true,
	detailRequirement: true,
	quality: true,
	lighting: true,
	ratio: true,
	size: true,
	prompt: true,
	imageUrl: true,
	isPublic: true,
})
export const updateAiImageSchema = createCoercedInsertSchema(aiImages).partial()
export type InsertAiImage = z.infer<typeof insertAiImageSchema>
export type UpdateAiImage = z.infer<typeof updateAiImageSchema>
export type AiImage = typeof aiImages.$inferSelect

// ============================================================================
// 内容中台（M1 内容排期 / M2 内容工坊）—— 2026-12-28
//
// 三张表的关系：
//   content_topics（周主题）
//        └─ content_masters（母版：一个选题的核心内容，结构化字段）
//               └─ content_entries（内容条目：1 母版 × N 平台，含排期时间与状态）
//
// 为什么母版与条目拆两张表：
//   一个母版要适配 9 个平台，钩子 / 参数 / FAQ 是共用资产。若合成一张表，
//   同一段核心文案会复制 9 份，改一处要改 9 处；拆开后改母版即全局生效，
//   平台差异只落在 entry 的 title / body / hashtags 上。
//
// 多品牌预留：content_masters.brand 默认 'lunai'，本期只用单一品牌。
// ============================================================================

/** 母版结构化字段：可验证参数 */
export interface ContentKeyDataItem {
	label: string
	value: string
}

/** 母版结构化字段：FAQ */
export interface ContentFaqItem {
	q: string
	a: string
}

export const contentTopics = pgTable("content_topics", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	/** 周主题归属周的周一（YYYY-MM-DD）；NULL = 通用主题，不绑定具体周 */
	weekStart: date("week_start", { mode: "string" }),
	title: varchar({ length: 128 }).notNull(),
	/** 本周内容角度 / 主推理由 */
	angle: text(),
	/** 主推产品（型号或系列名） */
	mainProduct: varchar("main_product", { length: 128 }),
	/** 默认团购档位（4 档键值） */
	couponTier: varchar("coupon_tier", { length: 32 }),
	isActive: boolean("is_active").default(true).notNull(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("content_topics_week_start_idx").using("btree", table.weekStart.asc().nullsLast().op("date_ops")),
	unique("content_topics_week_start_unique").on(table.weekStart),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "content_topics_created_by_users_id_fk",
	}).onDelete("set null"),
]);

export const contentMasters = pgTable("content_masters", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	/** 多品牌预留，本期固定 'lunai' */
	brand: varchar({ length: 32 }).default('lunai').notNull(),
	title: varchar({ length: 200 }).notNull(),
	/** 核心钩子（≤80 中文字，1-2 句直答） */
	hook: text(),
	/** 关键数据：3-5 条可验证参数 [{label,value}] */
	keyData: jsonb("key_data").$type<ContentKeyDataItem[]>(),
	/** 使用场景：3-5 个 */
	scenarios: jsonb().$type<string[]>(),
	/** FAQ：≥3 条决策疑虑 [{q,a}] */
	faqs: jsonb().$type<ContentFaqItem[]>(),
	/** 品牌锚点：3 必带（+ 3 必避约束由适配引擎校验） */
	brandAnchors: jsonb("brand_anchors").$type<string[]>(),
	/** 母版正文（Markdown），GEO 巡检以此为准 */
	body: text(),
	topicId: varchar("topic_id", { length: 36 }),
	/** 关联产品 SKU（可选，来自 src/lib/products.ts） */
	productSku: varchar("product_sku", { length: 64 }),
	/** draft 草稿 / ready 可适配 / archived 归档 */
	status: varchar({ length: 20 }).default('draft').notNull(),
	/** 最近一次 GEO 巡检得分（0-100） */
	geoScore: integer("geo_score"),
	/** 最近一次 GEO 巡检 8 项明细快照 */
	geoDetail: jsonb("geo_detail"),
	geoCheckedAt: timestamp("geo_checked_at", { withTimezone: true, mode: "string" }),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("content_masters_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("content_masters_topic_id_idx").using("btree", table.topicId.asc().nullsLast().op("text_ops")),
	index("content_masters_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
	foreignKey({
		columns: [table.topicId],
		foreignColumns: [contentTopics.id],
		name: "content_masters_topic_id_content_topics_id_fk",
	}).onDelete("set null"),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "content_masters_created_by_users_id_fk",
	}).onDelete("set null"),
]);

export const contentEntries = pgTable("content_entries", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	masterId: varchar("master_id", { length: 36 }).notNull(),
	/** 平台键（见 src/lib/console/platforms.ts） */
	platform: varchar({ length: 32 }).notNull(),
	/** 平台适配后的标题 */
	title: varchar({ length: 200 }),
	/** 平台适配后的正文 */
	body: text(),
	/** 话题标签（不含 # 号） */
	hashtags: jsonb().$type<string[]>(),
	/** 引用素材 id（M3 素材库未建，先留空数组） */
	mediaIds: jsonb("media_ids").$type<string[]>(),
	/** 团购档位（4 档键值） */
	couponTier: varchar("coupon_tier", { length: 32 }),
	/**
	 * 发布状态机（与 M4 发布闸门共用）：
	 *   draft 草稿 → pending_review 待审 → approved 已审 → notified 已提醒
	 *   → publishing 发布中 → published 已发布 | failed 失败；cancelled 已取消
	 */
	status: varchar({ length: 24 }).default('draft').notNull(),
	/** 计划发布时间（M1 周排期网格的定位坐标） */
	plannedAt: timestamp("planned_at", { withTimezone: true, mode: "string" }),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: "string" }),
	publishedUrl: varchar("published_url", { length: 500 }),
	/** 该平台稿的 GEO 得分（平台适配会改变文本，须单独评） */
	geoScore: integer("geo_score"),
	geoDetail: jsonb("geo_detail"),
	geoCheckedAt: timestamp("geo_checked_at", { withTimezone: true, mode: "string" }),
	/** 负责人（排期看板按人筛选） */
	ownerId: varchar("owner_id", { length: 36 }),
	notes: text(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("content_entries_master_id_idx").using("btree", table.masterId.asc().nullsLast().op("text_ops")),
	index("content_entries_platform_planned_at_idx").using("btree", table.platform.asc().nullsLast().op("text_ops"), table.plannedAt.asc().nullsLast().op("timestamptz_ops")),
	index("content_entries_planned_at_idx").using("btree", table.plannedAt.asc().nullsLast().op("timestamptz_ops")),
	index("content_entries_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	foreignKey({
		columns: [table.masterId],
		foreignColumns: [contentMasters.id],
		name: "content_entries_master_id_content_masters_id_fk",
	}).onDelete("cascade"),
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "content_entries_owner_id_users_id_fk",
	}).onDelete("set null"),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "content_entries_created_by_users_id_fk",
	}).onDelete("set null"),
]);

// 内容中台 Zod / 类型导出
export const insertContentTopicSchema = createCoercedInsertSchema(contentTopics)
export const updateContentTopicSchema = createCoercedInsertSchema(contentTopics).partial()
export type InsertContentTopic = z.infer<typeof insertContentTopicSchema>
export type UpdateContentTopic = z.infer<typeof updateContentTopicSchema>
export type ContentTopic = typeof contentTopics.$inferSelect

export const insertContentMasterSchema = createCoercedInsertSchema(contentMasters)
export const updateContentMasterSchema = createCoercedInsertSchema(contentMasters).partial()
export type InsertContentMaster = z.infer<typeof insertContentMasterSchema>
export type UpdateContentMaster = z.infer<typeof updateContentMasterSchema>
export type ContentMaster = typeof contentMasters.$inferSelect

export const insertContentEntrySchema = createCoercedInsertSchema(contentEntries)
export const updateContentEntrySchema = createCoercedInsertSchema(contentEntries).partial()
export type InsertContentEntry = z.infer<typeof insertContentEntrySchema>
export type UpdateContentEntry = z.infer<typeof updateContentEntrySchema>
export type ContentEntry = typeof contentEntries.$inferSelect

/**
 * M4 发布闸门 · 平台账号绑定
 *
 * 只存账号标识与发布后台入口（账号 ID + 后台 URL + 备注），
 * 明确不存登录密码 / Cookie / Token —— 发布动作由人工在平台后台完成，
 * 中台只负责「到点提醒 + 一键复制文案 + 跳转发布」。
 */
export const platformAccounts = pgTable("platform_accounts", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	/** 平台键（见 src/lib/console/platforms.ts） */
	platform: varchar({ length: 32 }).notNull(),
	/** 账号显示名，如「路耐户外官方号」 */
	label: varchar({ length: 100 }).notNull(),
	/** 平台侧账号标识（抖音号 / 小红书号 / 公众号原始 ID 等，便于人工核对） */
	accountId: varchar("account_id", { length: 120 }),
	/** 该账号的发布后台入口（覆盖平台默认发布地址时填写） */
	publishUrl: varchar("publish_url", { length: 500 }),
	/** 是否该平台默认账号 */
	isDefault: boolean("is_default").default(false).notNull(),
	note: text(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("platform_accounts_platform_idx").using("btree", table.platform.asc().nullsLast().op("text_ops")),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "platform_accounts_created_by_users_id_fk",
	}).onDelete("set null"),
]);

/**
 * M3 素材库 · 素材登记
 *
 * 两种来源：
 *   1. 上传文件：落盘到 <cwd>/uploads/assets/<id>.<ext>，通过 /api/console/content/assets/:id/file 读取
 *   2. 外链登记：url 直接存外部地址（官网图片 / 飞书图片链接等）
 *
 * 分类用平铺字段（kind / product / color / scene / platform）+ tags 数组，
 * 不做多级分类树 —— 分类树对 5 人团队是负担，搜索 + 标签已够用。
 */
export const contentAssets = pgTable("content_assets", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	/** image 图片 / video 视频 / doc 文档 */
	kind: varchar({ length: 16 }).default("image").notNull(),
	title: varchar({ length: 200 }).notNull(),
	/** 外链地址（上传类素材为空，读 /api/console/content/assets/:id/file） */
	url: varchar("url", { length: 1000 }),
	/** 上传文件的磁盘文件名（uuid.ext）；外链素材为 NULL */
	storageKey: varchar("storage_key", { length: 200 }),
	mime: varchar({ length: 100 }),
	sizeBytes: integer("size_bytes"),
	width: integer(),
	height: integer(),
	/** 关联产品（SKU 或系列名，自由文本） */
	product: varchar({ length: 64 }),
	/** 主色（4 色口径：黑 / 米白 / 军绿 / 藏青等） */
	color: varchar({ length: 32 }),
	/** 场景（地铁通勤 / 周末徒步 / 门店等） */
	scene: varchar({ length: 64 }),
	/** 适用平台（可空 = 通用素材） */
	platform: varchar({ length: 32 }),
	/** 自由标签 */
	tags: jsonb().$type<string[]>(),
	note: text(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("content_assets_kind_idx").using("btree", table.kind.asc().nullsLast().op("text_ops")),
	index("content_assets_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
	index("content_assets_product_idx").using("btree", table.product.asc().nullsLast().op("text_ops")),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "content_assets_created_by_users_id_fk",
	}).onDelete("set null"),
]);

export const insertPlatformAccountSchema = createCoercedInsertSchema(platformAccounts)
export const updatePlatformAccountSchema = createCoercedInsertSchema(platformAccounts).partial()
export type PlatformAccount = typeof platformAccounts.$inferSelect

export const insertContentAssetSchema = createCoercedInsertSchema(contentAssets)
export const updateContentAssetSchema = createCoercedInsertSchema(contentAssets).partial()
export type ContentAsset = typeof contentAssets.$inferSelect

/**
 * M1-3 · 排期周模板
 *
 * slots = 一周的固定时段安排 [{day:1-7(周一=1), time:'HH:MM', platform, note?}]。
 * 一键铺排时按 slots 顺序把「母版池」轮流分配进去，生成 content_entries。
 * 内置模板（不走库）定义在 src/lib/console/schedule-templates.ts。
 */
export interface ScheduleSlot {
	/** 1=周一 … 7=周日 */
	day: number
	/** 北京时间 HH:MM */
	time: string
	/** 平台键（platforms.ts） */
	platform: string
	/** 可选说明，如「主推款」 */
	note?: string
}

export const contentScheduleTemplates = pgTable("content_schedule_templates", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	name: varchar({ length: 100 }).notNull(),
	slots: jsonb().$type<ScheduleSlot[]>().notNull(),
	note: text(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("content_schedule_templates_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
	foreignKey({
		columns: [table.createdBy],
		foreignColumns: [users.id],
		name: "content_schedule_templates_created_by_users_id_fk",
	}).onDelete("set null"),
]);

/**
 * M9 通知中心 · 通知记录（站内 + 飞书推送结果）
 *
 * dedupeKey 唯一：同一事件（如「条目 X 在 T 时间的到点提醒」）只生成一条，
 * 调度器每分钟重跑也不会重复推送。feishuStatus: skipped(未配置) / sent / failed。
 */
export const consoleNotifications = pgTable("console_notifications", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	/** due_reminder / overdue / publish_failed / import_missing / geo_alert / test */
	kind: varchar({ length: 32 }).notNull(),
	/** info / warn / danger */
	level: varchar({ length: 16 }).default('info').notNull(),
	title: varchar({ length: 200 }).notNull(),
	body: text(),
	/** 点击跳转的中台路径，如 /console/publish */
	link: varchar({ length: 300 }),
	entryId: varchar("entry_id", { length: 36 }),
	dedupeKey: varchar("dedupe_key", { length: 160 }).notNull(),
	feishuStatus: varchar("feishu_status", { length: 16 }).default('skipped').notNull(),
	feishuError: text("feishu_error"),
	readAt: timestamp("read_at", { withTimezone: true, mode: "string" }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
	unique("console_notifications_dedupe_key_unique").on(table.dedupeKey),
	index("console_notifications_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
	index("console_notifications_kind_idx").using("btree", table.kind.asc().nullsLast().op("text_ops")),
]);

/** M9 通知中心 · 中台配置（键值：当前只有 feishu_webhook） */
export const consoleSettings = pgTable("console_settings", {
	key: varchar({ length: 64 }).primaryKey().notNull(),
	value: text(),
	updatedBy: varchar("updated_by", { length: 36 }),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
});

/**
 * M11 数据导入 · 每日平台指标
 *
 * 一行 = 一天 × 一个平台。同一天同平台重复导入走 UPSERT（覆盖，不叠加），
 * 避免手工改一个数就得先删。
 */
export const contentMetricsDaily = pgTable("content_metrics_daily", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	statDate: date("stat_date", { mode: "string" }).notNull(),
	platform: varchar({ length: 32 }).notNull(),
	/** 曝光 / 展现 */
	impressions: integer().default(0).notNull(),
	/** 播放 / 阅读 */
	views: integer().default(0).notNull(),
	likes: integer().default(0).notNull(),
	comments: integer().default(0).notNull(),
	shares: integer().default(0).notNull(),
	saves: integer().default(0).notNull(),
	/** 涨粉 */
	followers: integer().default(0).notNull(),
	/** 线索（私信 / 留资 / 到店咨询） */
	leads: integer().default(0).notNull(),
	/** 订单（团购成交） */
	orders: integer().default(0).notNull(),
	/** 核销 */
	redemptions: integer().default(0).notNull(),
	/** 营收（元） */
	revenue: doublePrecision().default(0).notNull(),
	note: text(),
	batchId: varchar("batch_id", { length: 36 }),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	unique("content_metrics_daily_date_platform_unique").on(table.statDate, table.platform),
	index("content_metrics_daily_date_idx").using("btree", table.statDate.desc().nullsLast().op("date_ops")),
	index("content_metrics_daily_platform_idx").using("btree", table.platform.asc().nullsLast().op("text_ops")),
]);

/** M11 数据导入 · 导入批次记录 */
export const importBatches = pgTable("import_batches", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	kind: varchar({ length: 32 }).default('metrics').notNull(),
	filename: varchar({ length: 200 }),
	totalRows: integer("total_rows").default(0).notNull(),
	inserted: integer().default(0).notNull(),
	updated: integer().default(0).notNull(),
	failed: integer().default(0).notNull(),
	errors: jsonb().$type<{ row: number; message: string }[]>(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
	index("import_batches_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
]);

export type ContentScheduleTemplate = typeof contentScheduleTemplates.$inferSelect
export type ConsoleNotification = typeof consoleNotifications.$inferSelect
export type ContentMetricsDaily = typeof contentMetricsDaily.$inferSelect
export type ImportBatch = typeof importBatches.$inferSelect

/**
 * M8 权限管理 · 角色表
 *
 * 内置三角色（admin / ops / member）以 isSystem=true 入库，不可删除；
 * 自定义角色可新建 / 复制 / 改名 / 删。users.role 存的就是这里的 key。
 *   level   1=会员 2=运营 3=管理员（决定工作台与 /admin 的门槛）
 *   modules 可访问的中台模块 id（M1、M2…），admin 恒为全部
 */
export const consoleRoles = pgTable("console_roles", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	key: varchar({ length: 20 }).notNull(),
	name: varchar({ length: 64 }).notNull(),
	description: text(),
	level: integer().default(2).notNull(),
	modules: jsonb().$type<string[]>().notNull(),
	isSystem: boolean("is_system").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	unique("console_roles_key_unique").on(table.key),
]);

/** M8 权限管理 · 人员例外授权（按人临时追加模块，不动角色） */
export const consoleRoleGrants = pgTable("console_role_grants", {
	userId: varchar("user_id", { length: 36 }).primaryKey().notNull(),
	extraModules: jsonb("extra_modules").$type<string[]>().notNull(),
	note: text(),
	updatedBy: varchar("updated_by", { length: 36 }),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
});

/** M8 权限管理 · 变更审计（旧值 / 新值快照） */
export const consoleAuditLogs = pgTable("console_audit_logs", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	actorId: varchar("actor_id", { length: 36 }),
	actorName: varchar("actor_name", { length: 100 }),
	/** role.create / role.update / role.delete / grant.set / template.update / brand.update … */
	action: varchar({ length: 64 }).notNull(),
	/** 被操作对象描述，如「角色：内容运营」 */
	target: varchar({ length: 200 }),
	before: jsonb().$type<unknown>(),
	after: jsonb().$type<unknown>(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
	index("console_audit_logs_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
]);

/**
 * M8 权限管理 · 平台模板配置（每个平台一份规格，M2 适配引擎读它）
 * 空值表示沿用 platforms.ts 的默认 spec。
 */
export const platformTemplates = pgTable("platform_templates", {
	platform: varchar({ length: 32 }).primaryKey().notNull(),
	titleMax: integer("title_max"),
	bodyMax: integer("body_max"),
	hashtagMax: integer("hashtag_max"),
	imageSpec: varchar("image_spec", { length: 200 }),
	notes: text(),
	updatedBy: varchar("updated_by", { length: 36 }),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
});

/** M2-8 品牌变量库（{{key}} 在母版拼文 / 平台适配时替换） */
export const brandVariables = pgTable("brand_variables", {
	key: varchar({ length: 64 }).primaryKey().notNull(),
	label: varchar({ length: 100 }).notNull(),
	value: text().notNull(),
	category: varchar({ length: 40 }).default('通用').notNull(),
	sort: integer().default(0).notNull(),
	updatedBy: varchar("updated_by", { length: 36 }),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
});

/** M3 素材包（把常用素材打成一组，挂到条目时一次引用） */
export const assetPacks = pgTable("asset_packs", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	assetIds: jsonb("asset_ids").$type<string[]>().notNull(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	index("asset_packs_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
]);

/** M10 客户裂变 · 分享短链（带渠道参数，跳 /r/<code> 记访问再 302 到目标） */
export const referralLinks = pgTable("referral_links", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	code: varchar({ length: 16 }).notNull(),
	entryId: varchar("entry_id", { length: 36 }),
	platform: varchar({ length: 32 }),
	/** 渠道：staff=员工转发 / customer=客户转介绍 / store=门店物料 */
	channel: varchar({ length: 32 }).default('staff').notNull(),
	title: varchar({ length: 200 }).notNull(),
	targetUrl: varchar("target_url", { length: 500 }).notNull(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
	unique("referral_links_code_unique").on(table.code),
	index("referral_links_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
]);

/** M10 客户裂变 · 访问事件（每次扫码/点击记一条，统计来源与去重访客） */
export const referralEvents = pgTable("referral_events", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	linkId: varchar("link_id", { length: 36 }).notNull(),
	/** 访客指纹（IP+UA 的 hash，不存明文 IP） */
	visitorKey: varchar("visitor_key", { length: 64 }),
	ua: varchar({ length: 300 }),
	referer: varchar("referer", { length: 300 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
	index("referral_events_link_id_idx").using("btree", table.linkId.asc().nullsLast().op("text_ops")),
	index("referral_events_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
	foreignKey({
		columns: [table.linkId],
		foreignColumns: [referralLinks.id],
		name: "referral_events_link_id_referral_links_id_fk",
	}).onDelete("cascade"),
]);

/** M6 GEO 监测 · 问法关键词库（每日探测的问题清单） */
export const geoKeywords = pgTable("geo_keywords", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	keyword: varchar({ length: 200 }).notNull(),
	/** 分组：品牌词 / 品类词 / 加盟词 / 竞品词 */
	category: varchar({ length: 40 }).default('品类词').notNull(),
	weight: integer().default(1).notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	createdBy: varchar("created_by", { length: 36 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
}, (table) => [
	unique("geo_keywords_keyword_unique").on(table.keyword),
]);

/** M6 GEO 监测 · 探测结果（一次 run × 问法 × 平台 = 一行） */
export const geoProbes = pgTable("geo_probes", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	runId: varchar("run_id", { length: 36 }).notNull(),
	runDate: date("run_date", { mode: "string" }).notNull(),
	keyword: varchar({ length: 200 }).notNull(),
	/** 被问的 AI 平台：deepseek / doubao / kimi / yuanbao / minimax … */
	platform: varchar({ length: 32 }).notNull(),
	model: varchar({ length: 64 }),
	answer: text(),
	/** 回答中是否引用/提及路耐 */
	cited: boolean().default(false).notNull(),
	/** 提及到的竞品/同名品牌名 */
	competitors: jsonb().$type<string[]>(),
	/** 是否出现同名干扰（路耐汽车科技 / Lunai Bioworks 等） */
	confused: boolean().default(false).notNull(),
	latencyMs: integer("latency_ms"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
	index("geo_probes_run_date_idx").using("btree", table.runDate.desc().nullsLast().op("date_ops")),
	index("geo_probes_keyword_idx").using("btree", table.keyword.asc().nullsLast().op("text_ops")),
]);

/** AI 员工产出的母版结构（与 content_masters 字段同形，落库时直接映射） */
export interface AiReviewMaster {
  title: string;
  hook: string;
  keyData: { label: string; value: string }[];
  scenarios: string[];
  faqs: { q: string; a: string }[];
  brandAnchors: string[];
  body: string;
  productSku: string | null;
}

/** 单个平台的适配稿 */
export interface AiReviewEntry {
  platform: string;
  label: string;
  title: string;
  body: string;
  hashtags: string[];
  /** 计划发布时间（ISO，北京时间语义） */
  plannedAt: string;
  warnings: string[];
}

/** 待审产物快照 */
export interface AiReviewPayload {
  master: AiReviewMaster;
  entries: AiReviewEntry[];
  /** 生成时使用的模型名（可审计：谁写的、用的什么） */
  model: string;
  /** 事实卡摘要（喂给模型的原文，便于审核人核对依据） */
  factCard: string;
  /** 适配告警汇总 */
  warnings: string[];
}

/**
 * AI 员工 · 待审队列（2026-12-29）
 *
 * AI 员工每天自动产出内容（选题 → 写稿 → GEO 巡检 → 平台适配 → 排期），
 * 但**不直接进正式内容库**：一律先落这张表，等 BOSS 在 /console/review 审核通过后，
 * 才由 applyApprovedReview 写入 content_masters / content_entries。
 *
 * 这样做的理由：
 *   1) AI 产错不会污染正式内容与既有排期；
 *   2) 审核是唯一的质量闸门，且审核动作本身有审计痕迹；
 *   3) 事实越界（生成文里出现事实源之外的数字）可以被机器标出，人工只需看标红项。
 */
export const aiReviewItems = pgTable("ai_review_items", {
  id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
  /** 产出日期（北京时间日） */
  runDate: date("run_date", { mode: "string" }).notNull(),
  /** 选题来源类型：geo_miss 未命中问法 / geo_audit 官网低分页 / product 产品轮换 */
  sourceType: varchar("source_type", { length: 32 }).notNull(),
  /** 来源引用（问法文本 / 页面路径 / 产品名） */
  sourceRef: varchar("source_ref", { length: 200 }),
  /** 选题理由（人话，写给审核人看） */
  sourceNote: text("source_note"),
  /** 待审标题 */
  title: varchar({ length: 200 }).notNull(),
  /** 待审产物快照：母版结构 + 各平台适配稿 + 巡检明细 */
  payload: jsonb("payload").$type<AiReviewPayload>(),
  /** 母版 GEO 巡检得分（0-100） */
  geoScore: integer("geo_score"),
  /** GEO 8 项明细 */
  geoDetail: jsonb("geo_detail"),
  /** 事实越界检查：生成文里出现、但不在事实源白名单中的量纲数字 */
  factIssues: jsonb("fact_issues").$type<string[]>(),
  /** pending 待审 / approved 已通过 / rejected 已驳回 / applied 已落库 */
  status: varchar({ length: 16 }).default('pending').notNull(),
  reviewedBy: varchar("reviewed_by", { length: 36 }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "string" }),
  reviewNote: text("review_note"),
  /** 落库后回填的母版/条目 id */
  appliedRefs: jsonb("applied_refs"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
  index("ai_review_items_run_date_idx").using("btree", table.runDate.desc().nullsLast().op("date_ops")),
  index("ai_review_items_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
  index("ai_review_items_created_at_idx").using("btree", table.createdAt.desc().nullsLast().op("timestamptz_ops")),
]);

/** AI 员工 · 每日汇报（每天一行，唯一键 report_date） */
export const aiDailyReports = pgTable("ai_daily_reports", {
  id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
  reportDate: date("report_date", { mode: "string" }).notNull(),
  /** 一句话结论（推送给 BOSS 的首行） */
  summary: text(),
  /** 关键指标（选题数/成稿数/巡检均分/待审数/引用率） */
  metrics: jsonb("metrics"),
  /** 汇报正文明细（分节：今日产出 / 待你审 / 风险提示 / GEO 现状） */
  detail: jsonb("detail"),
  /** 是否已推送（站内/飞书） */
  notified: boolean("notified").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow().notNull(),
}, (table) => [
  unique("ai_daily_reports_report_date_unique").on(table.reportDate),
]);

export type ConsoleRole = typeof consoleRoles.$inferSelect
export type ConsoleRoleGrant = typeof consoleRoleGrants.$inferSelect
export type ConsoleAuditLog = typeof consoleAuditLogs.$inferSelect
export type PlatformTemplate = typeof platformTemplates.$inferSelect
export type BrandVariable = typeof brandVariables.$inferSelect
export type AssetPack = typeof assetPacks.$inferSelect
export type ReferralLink = typeof referralLinks.$inferSelect
export type ReferralEvent = typeof referralEvents.$inferSelect
export type GeoKeyword = typeof geoKeywords.$inferSelect
export type GeoProbe = typeof geoProbes.$inferSelect
export type AiReviewItem = typeof aiReviewItems.$inferSelect
export type AiDailyReport = typeof aiDailyReports.$inferSelect
