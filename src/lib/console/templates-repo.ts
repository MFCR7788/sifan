/**
 * 内容中台 · M1-3 排期周模板 数据访问层（自定义模板，存 content_schedule_templates）
 * 内置模板在 schedule-templates.ts 的 TEMPLATE_PRESETS，不入库。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { asc, eq, sql } from 'drizzle-orm';
import {
  contentScheduleTemplates,
  type ContentScheduleTemplate,
  type ScheduleSlot,
} from '@/storage/database/shared/schema';

export async function listTemplates(limit = 50): Promise<ContentScheduleTemplate[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(contentScheduleTemplates)
    .orderBy(asc(contentScheduleTemplates.createdAt))
    .limit(Math.min(limit, 100));
  return rows as ContentScheduleTemplate[];
}

export async function getTemplate(id: string): Promise<ContentScheduleTemplate | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(contentScheduleTemplates)
    .where(eq(contentScheduleTemplates.id, id))
    .limit(1);
  return (row ?? null) as ContentScheduleTemplate | null;
}

export async function createTemplate(
  data: { name: string; slots: ScheduleSlot[]; note?: string | null },
  userId: string
): Promise<ContentScheduleTemplate> {
  const db = await getDb();
  const [row] = await db
    .insert(contentScheduleTemplates)
    .values({
      name: data.name,
      slots: data.slots,
      note: data.note ?? null,
      createdBy: userId,
    })
    .returning();
  return row as ContentScheduleTemplate;
}

export async function deleteTemplate(id: string): Promise<boolean> {
  const db = await getDb();
  const out = await db
    .delete(contentScheduleTemplates)
    .where(eq(contentScheduleTemplates.id, id))
    .returning({ id: contentScheduleTemplates.id });
  return out.length > 0;
}

export async function touchTemplate(id: string) {
  const db = await getDb();
  await db
    .update(contentScheduleTemplates)
    .set({ updatedAt: sql`now()` })
    .where(eq(contentScheduleTemplates.id, id));
}
