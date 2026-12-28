import { NextRequest, NextResponse } from 'next/server';
import { getPool } from 'coze-coding-dev-sdk';
import { requireSelfOrAdmin, requireUser } from '@/lib/api-auth';

// GET - 获取AI图像列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // 用户私有数据：仅本人或管理员可查（userId 参数不再可越权指定他人）
    const guard = await requireSelfOrAdmin(request, searchParams.get('userId'));
    if (!guard.ok) return guard.response;
    const effectiveUserId = guard.user.isAdmin ? searchParams.get('userId') : guard.user.id;
    const style = searchParams.get('style');
    const userId = effectiveUserId;
    const isPublic = searchParams.get('public');

    const pool = await getPool();

    // 构建查询条件
    const conditions: string[] = [];
    const params: (string | number | boolean)[] = [];
    let paramIndex = 1;

    // 如果指定了 userId，查询该用户的所有图片（不管是否公开）
    // 否则只查询公开的图片
    if (userId) {
      conditions.push(`user_id = $${paramIndex}`);
      params.push(userId);
      paramIndex++;
    } else if (isPublic === 'true') {
      conditions.push(`is_public = true`);
    }

    if (style) {
      conditions.push(`style = $${paramIndex}`);
      params.push(style);
      paramIndex++;
    }

    // 构建完整 SQL
    let sql = 'SELECT * FROM ai_images';
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY created_at DESC LIMIT 50';

    const result = await pool.query(sql, params);
    const images = result.rows;

    return NextResponse.json({
      success: true,
      data: images,
    });
  } catch (error) {
    console.error('获取AI图像列表失败:', error);
    return NextResponse.json(
      { error: '获取失败，请重试' },
      { status: 500 }
    );
  }
}

// POST - 保存AI图像
export async function POST(request: NextRequest) {
  try {
    // 身份只认签名 token；归属用户一律取会话用户，不再接受 body / header 传入
    const guard = await requireUser(request);
    if (!guard.ok) return guard.response;
    const finalUserId = guard.user.id;

    const body = await request.json();
    const {
      userName,
      themeContent,
      style,
      detailRequirement,
      quality,
      lighting,
      ratio,
      size,
      prompt,
      imageUrl,
      isPublic
    } = body;

    if (!userName && !guard.user.name) {
      return NextResponse.json(
        { error: '缺少用户名参数，请重新登录' },
        { status: 400 }
      );
    }

    if (!themeContent) {
      return NextResponse.json(
        { error: '缺少主题内容参数' },
        { status: 400 }
      );
    }

    if (!imageUrl) {
      return NextResponse.json(
        { error: '缺少图片URL参数' },
        { status: 400 }
      );
    }

    const finalUserName = guard.user.name || userName;

    const pool = await getPool();

    // 使用 pool.query 插入数据
    const insertSql = `
      INSERT INTO ai_images (user_id, user_name, theme_content, style, detail_requirement, quality, lighting, ratio, size, prompt, image_url, is_public)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `;

    const params = [
      finalUserId,
      finalUserName,
      themeContent,
      style || null,
      detailRequirement || null,
      quality || null,
      lighting || null,
      ratio || null,
      size || null,
      prompt || null,
      imageUrl,
      isPublic || false,
    ];

    const result = await pool.query(insertSql, params);
    const image = result.rows[0];

    return NextResponse.json({
      success: true,
      data: image,
    });
  } catch (error) {
    console.error('保存AI图像失败:', error);
    return NextResponse.json(
      { error: '保存失败，请重试' },
      { status: 500 }
    );
  }
}
